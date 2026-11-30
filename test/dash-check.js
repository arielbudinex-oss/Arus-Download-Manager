'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const { Store } = require('../server/store');
const { DownloadEngine } = require('../server/downloader');
const { parseDashManifest } = require('../server/dash');
const { createFixtureServer } = require('./serve-file');

async function setup(t) {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'arus-dash-'));
  const downloadsDir = path.join(root, 'downloads');
  const dataDir = path.join(root, 'data');
  await fsp.mkdir(downloadsDir, { recursive: true });

  const fixture = await createFixtureServer();
  const store = new Store(dataDir, { downloadDir: downloadsDir, maxConcurrent: 2, connections: 4 });
  const engine = new DownloadEngine({ store, dataDir });

  t.after(async () => {
    for (const controller of engine.controllers.values()) controller.abort();
    await delay(50);
    await fixture.close();
    await fsp.rm(root, { recursive: true, force: true });
  });

  return { downloadsDir, fixture, engine };
}

async function waitFor(check, label, timeout = 30000) {
  const started = Date.now();
  for (;;) {
    const value = check();
    if (value) return value;
    if (Date.now() - started > timeout) throw new Error(`Timed out waiting for ${label}`);
    await delay(50);
  }
}

async function readManifest(fixture, name) {
  const res = await fetch(`${fixture.url}/dash/${name}`);
  assert.equal(res.status, 200);
  return { text: await res.text(), url: res.url };
}

test('template manifests expand numbers into segment urls', async (t) => {
  const { fixture } = await setup(t);
  const source = await readManifest(fixture, 'manifest.mpd');
  const manifest = parseDashManifest(source.text, source.url);

  assert.equal(manifest.duration, 12);
  assert.equal(manifest.outputExt, 'mp4');
  assert.equal(manifest.needsMux, false);
  assert.equal(manifest.video.id, 'v1');
  assert.equal(manifest.video.bandwidth, 1200000);
  assert.equal(manifest.video.resolution, '1280x720');
  assert.equal(manifest.video.init.url, `${fixture.url}/dash/v1-init.mp4`);
  assert.equal(manifest.video.segments.length, 3);
  assert.equal(manifest.video.segments[0].url, `${fixture.url}/dash/v1-001.m4s`);
  assert.equal(manifest.video.segments[2].url, `${fixture.url}/dash/v1-003.m4s`);
  assert.equal(manifest.audio, null);
  assert.equal(manifest.variants.length, 1);
});

test('separate video and audio adaptations request a mux', async (t) => {
  const { fixture } = await setup(t);
  const source = await readManifest(fixture, 'separate.mpd');
  const manifest = parseDashManifest(source.text, source.url);

  assert.equal(manifest.needsMux, true);
  assert.equal(manifest.duration, 8);
  assert.equal(manifest.video.resolution, '960x540');
  assert.equal(manifest.video.segments.length, 2);
  assert.equal(manifest.video.segments[1].url, `${fixture.url}/dash/video-2.m4s`);
  assert.equal(manifest.audio.id, 'audio');
  assert.equal(manifest.audio.lang, 'en');
  assert.equal(manifest.audio.codecs, 'mp4a.40.2');
  assert.equal(manifest.audio.segments.length, 2);
});

test('segment timelines expand time and repeat values', async (t) => {
  const { fixture } = await setup(t);
  const source = await readManifest(fixture, 'timeline.mpd');
  const manifest = parseDashManifest(source.text, source.url);

  assert.equal(manifest.video.segments.length, 3);
  assert.equal(manifest.video.segments[0].url, `${fixture.url}/dash/v1-0.m4s`);
  assert.equal(manifest.video.segments[1].url, `${fixture.url}/dash/v1-4000.m4s`);
  assert.equal(manifest.video.segments[2].url, `${fixture.url}/dash/v1-8000.m4s`);
  assert.equal(manifest.video.segments.reduce((sum, segment) => sum + segment.duration, 0), 12);
});

test('audio-only manifests select an m4a output', async (t) => {
  const { fixture } = await setup(t);
  const source = await readManifest(fixture, 'audio.mpd');
  const manifest = parseDashManifest(source.text, source.url);

  assert.equal(manifest.video, null);
  assert.equal(manifest.audio.id, 'a1');
  assert.equal(manifest.audio.segments.length, 2);
  assert.equal(manifest.outputExt, 'm4a');
  assert.equal(manifest.needsMux, false);
});

test('segment lists keep init and media byte ranges', async (t) => {
  const { fixture } = await setup(t);
  const source = await readManifest(fixture, 'segmentlist.mpd');
  const manifest = parseDashManifest(source.text, source.url);

  assert.deepEqual(manifest.video.init.range, { offset: 0, length: 19 });
  assert.deepEqual(manifest.video.segments[0].range, { offset: 19, length: 19 });
  assert.deepEqual(manifest.video.segments[1].range, { offset: 38, length: 19 });
  assert.equal(manifest.video.single, false);
  assert.equal(manifest.duration, 8);
});

test('DRM and live manifests are rejected', async (t) => {
  const { fixture } = await setup(t);

  const drm = await readManifest(fixture, 'drm.mpd');
  assert.throws(() => parseDashManifest(drm.text, drm.url), /DRM-protected DASH/);

  const live = await readManifest(fixture, 'live.mpd');
  assert.throws(() => parseDashManifest(live.text, live.url), /Live DASH/);
});

test('engine downloads a template DASH stream into one MP4', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/dash/manifest.mpd` });
  await waitFor(() => {
    if (dl.status === 'failed') throw new Error(dl.error);
    return dl.status === 'completed';
  }, 'DASH download');

  assert.equal(dl.kind, 'dash');
  assert.equal(dl.category, 'video');
  assert.equal(dl.mediaKind, 'video');
  assert.equal(dl.dash.totalSegments, 3);
  assert.equal(dl.dash.completedSegments, 3);
  assert.equal(dl.dash.muxed, false);
  assert.equal(dl.dash.outputExt, 'mp4');
  assert.equal(dl.dash.video.id, 'v1');
  assert.equal(dl.size, fixture.dashPayload.length);
  assert.equal(path.extname(dl.savePath), '.mp4');
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.dashPayload));
});

test('engine downloads an audio-only DASH stream as m4a', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/dash/audio.mpd` });
  await waitFor(() => {
    if (dl.status === 'failed') throw new Error(dl.error);
    return dl.status === 'completed';
  }, 'DASH audio download');

  assert.equal(dl.kind, 'dash');
  assert.equal(dl.category, 'audio');
  assert.equal(dl.mediaKind, 'audio');
  assert.equal(path.extname(dl.savePath), '.m4a');
  assert.equal(dl.dash.totalSegments, 2);
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.dashAudioPayload));
});

test('engine assembles ranged segment lists through HTTP ranges', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/dash/segmentlist.mpd` });
  await waitFor(() => {
    if (dl.status === 'failed') throw new Error(dl.error);
    return dl.status === 'completed';
  }, 'DASH segment list download');

  assert.equal(dl.kind, 'dash');
  assert.equal(dl.dash.totalSegments, 2);
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.dashListPayload));
});
