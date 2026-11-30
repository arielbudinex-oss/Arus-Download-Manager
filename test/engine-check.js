'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const { Store } = require('../server/store');
const { DownloadEngine } = require('../server/downloader');
const { scanPage } = require('../server/scan');
const { createFixtureServer } = require('./serve-file');

async function setup(t) {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'arus-engine-'));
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

  return { root, downloadsDir, fixture, store, engine };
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

function onlyDownload(engine) {
  const downloads = engine.list();
  assert.equal(downloads.length, 1, 'expected exactly one download');
  return downloads[0];
}

async function waitForStatus(engine, status, label) {
  return waitFor(() => {
    const dl = onlyDownload(engine);
    if (dl.status === 'failed') throw new Error(`Download failed: ${dl.error}`);
    return dl.status === status ? dl : null;
  }, label || `status ${status}`);
}

test('segmented file download assembles the exact bytes', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/files/payload.bin`, connections: 4 });
  await waitForStatus(engine, 'completed');

  assert.equal(dl.status, 'completed');
  assert.equal(dl.kind, 'file');
  assert.equal(dl.resumable, true);
  assert.equal(dl.segments.length, 4);
  for (const segment of dl.segments) {
    assert.equal(segment.downloaded, segment.end - segment.start + 1);
  }
  assert.equal(dl.received, fixture.payload.length);
  assert.equal(dl.size, fixture.payload.length);

  const saved = await fsp.readFile(dl.savePath);
  assert.ok(saved.equals(fixture.payload), 'saved file must match the source bytes');
  assert.equal(path.basename(dl.savePath), 'payload.bin');
  assert.equal(dl.savePath.startsWith(engine.store.data.settings.downloadDir), true);
});

test('pause keeps partial segments and resume completes the file', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/files/payload.bin?slow=1`, connections: 4 });

  await waitFor(
    () => dl.status === 'downloading' && dl.segments.some((seg) => seg.downloaded > 0),
    'partial segment progress'
  );
  engine.pause(dl.id);
  await waitFor(() => dl.status === 'paused' && !engine.active.has(dl.id), 'paused download');
  const pausedBytes = dl.segments.reduce((sum, seg) => sum + seg.downloaded, 0);
  assert.ok(pausedBytes > 0, 'expected bytes downloaded before pause');
  assert.ok(pausedBytes < fixture.payload.length, 'download should not already be complete');
  assert.equal(dl.savePath, null);

  engine.resume(dl.id);
  await waitForStatus(engine, 'completed');
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.payload));
});

test('scheduled downloads wait for their start time', async (t) => {
  const { engine, fixture } = await setup(t);
  const startAt = Date.now() + 800;
  const dl = await engine.add({ url: `${fixture.url}/files/payload.bin`, startAt });

  assert.equal(dl.status, 'queued');
  assert.equal(dl.startAt, startAt);
  await delay(250);
  assert.equal(dl.status, 'queued', 'must stay queued before the start time');

  await waitForStatus(engine, 'completed');
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.payload));
});

test('past start times start immediately and invalid ones are rejected', async (t) => {
  const { engine, fixture } = await setup(t);
  await assert.rejects(
    () => engine.add({ url: `${fixture.url}/files/payload.bin?bad=1`, startAt: 'soon' }),
    /Invalid start time/
  );

  const dl = await engine.add({ url: `${fixture.url}/files/payload.bin`, startAt: Date.now() - 5000 });
  assert.equal(dl.startAt, null);
  await waitForStatus(engine, 'completed');
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.payload));
});

test('unfinished downloads start automatically after a restart', async (t) => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'arus-restart-'));
  const downloadsDir = path.join(root, 'downloads');
  const dataDir = path.join(root, 'data');
  await fsp.mkdir(downloadsDir, { recursive: true });

  const fixture = await createFixtureServer();
  const seed = new Store(dataDir, { downloadDir: downloadsDir, maxConcurrent: 2, connections: 2 });
  const record = (suffix, status) => ({
    id: crypto.randomUUID(),
    url: `${fixture.url}/files/payload.bin?${suffix}`,
    finalUrl: null,
    kind: 'file',
    pageUrl: null,
    filename: null,
    folder: downloadsDir,
    savePath: null,
    size: null,
    received: 0,
    contentType: null,
    resumable: null,
    status,
    error: null,
    connections: 2,
    headers: {},
    category: 'other',
    mediaKind: null,
    segments: [],
    hls: null,
    dash: null,
    startAt: null,
    createdAt: Date.now(),
    completedAt: null,
    speed: 0,
    eta: null
  });
  seed.data.downloads.push(record('was-downloading', 'downloading'), record('was-queued', 'queued'));
  seed.flush();

  const reloaded = new Store(dataDir);
  const engine = new DownloadEngine({ store: reloaded, dataDir });
  t.after(async () => {
    for (const controller of engine.controllers.values()) controller.abort();
    await delay(50);
    await fixture.close();
    await fsp.rm(root, { recursive: true, force: true });
  });

  await waitFor(
    () => reloaded.data.downloads.every((dl) => dl.status === 'completed'),
    'restart auto-start'
  );
  for (const dl of reloaded.data.downloads) {
    assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.payload));
  }
});

test('global speed limit throttles the whole transfer', async (t) => {
  const { engine, fixture } = await setup(t);
  engine.updateSettings({ speedLimit: 4 * 1024 * 1024 });

  const started = Date.now();
  const dl = await engine.add({ url: `${fixture.url}/files/payload.bin`, connections: 4 });
  await waitForStatus(engine, 'completed');
  const elapsed = Date.now() - started;

  assert.ok(elapsed >= 500, `expected throttling, transfer finished in ${elapsed}ms`);
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.payload));
});

test('SHA-256 matches the saved bytes and is cached', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/files/payload.bin` });
  await waitForStatus(engine, 'completed');

  const expected = crypto.createHash('sha256').update(fixture.payload).digest('hex');
  const first = await engine.computeHash(dl.id);
  assert.equal(first.sha256, expected);
  assert.equal(first.size, fixture.payload.length);
  assert.equal(first.cached, false);
  assert.equal(dl.sha256, expected);

  const second = await engine.computeHash(dl.id);
  assert.equal(second.sha256, expected);
  assert.equal(second.cached, true);
});

test('servers without range support fall back to a single stream', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/files/no-range.bin`, connections: 8 });
  await waitForStatus(engine, 'completed');

  assert.equal(dl.resumable, false);
  assert.equal(dl.segments.length, 0);
  assert.equal(dl.received, fixture.payload.length);
  assert.ok((await fsp.readFile(dl.savePath)).equals(fixture.payload));
});

test('HLS picks the best variant and decrypts AES-128 segments', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/hls/master.m3u8` });
  await waitForStatus(engine, 'completed');

  assert.equal(dl.kind, 'hls');
  assert.equal(dl.hls.totalSegments, fixture.hlsSegments);
  assert.equal(dl.hls.completedSegments, fixture.hlsSegments);
  assert.equal(dl.hls.duration, 12);
  assert.equal(dl.hls.variant.bandwidth, 2400000);
  assert.equal(dl.hls.variants.length, 2);
  assert.equal(dl.category, 'video');
  assert.equal(dl.mediaKind, 'video');
  assert.equal(dl.size, fixture.hlsPayload.length);

  const saved = await fsp.readFile(dl.savePath);
  assert.ok(saved.equals(fixture.hlsPayload), 'concatenated HLS output must match decrypted segments');
});

test('page scanner reports media, HLS, and DASH candidates', async (t) => {
  const { fixture } = await setup(t);
  const result = await scanPage(`${fixture.url}/page.html`);
  const urls = result.candidates.map((item) => item.url);

  assert.equal(result.pageUrl, `${fixture.url}/page.html`);
  for (const expected of [
    '/media/movie.mp4',
    '/media/clip.webm',
    '/media/trailer.mp4?token=abc',
    '/media/from-json.mp4',
    '/escaped.mp4',
    '/stream/live.m3u8',
    '/hls/master.m3u8',
    '/dash/manifest.mpd'
  ]) {
    assert.ok(
      urls.some((item) => item === `${fixture.url}${expected}` || item === `https://cdn.example.com${expected}`),
      `expected candidate ${expected} in ${urls.join(', ')}`
    );
  }
  assert.equal(urls.some((item) => item.endsWith('/files/payload.bin')), false);
  const hls = result.candidates.find((item) => item.url.endsWith('/hls/master.m3u8'));
  assert.equal(hls.kind, 'hls');
  assert.equal(hls.supported, true);
  const dash = result.candidates.find((item) => item.url.endsWith('/dash/manifest.mpd'));
  assert.equal(dash.kind, 'dash');
  assert.equal(dash.supported, true);
  assert.equal(result.candidates.every((item) => item.supported !== undefined), true);

  const direct = await scanPage(`${fixture.url}/hls/master.m3u8`);
  assert.equal(direct.candidates.length, 1);
  assert.equal(direct.candidates[0].kind, 'hls');
  assert.equal(direct.candidates[0].source, 'direct');

  const directDash = await scanPage(`${fixture.url}/dash/manifest.mpd`);
  assert.equal(directDash.candidates.length, 1);
  assert.equal(directDash.candidates[0].kind, 'dash');
  assert.equal(directDash.candidates[0].source, 'direct');
  assert.equal(directDash.candidates[0].supported, true);
});

test('concurrent finishes with the same name save to different files', async (t) => {
  const { engine, fixture } = await setup(t);
  const first = await engine.add({
    url: `${fixture.url}/files/payload.bin?same=1`,
    filename: 'same.bin',
    connections: 8
  });
  const second = await engine.add({
    url: `${fixture.url}/files/payload.bin?same=2`,
    filename: 'same.bin',
    connections: 8
  });

  await waitFor(
    () => first.status === 'completed' && second.status === 'completed' && first.savePath && second.savePath,
    'both downloads'
  );
  assert.notEqual(first.savePath, second.savePath);
  assert.deepEqual([path.basename(first.savePath), path.basename(second.savePath)].sort(), [
    'same (1).bin',
    'same.bin'
  ]);
  assert.ok((await fsp.readFile(first.savePath)).equals(fixture.payload));
  assert.ok((await fsp.readFile(second.savePath)).equals(fixture.payload));
});

test('remove with deleteFile drops the record and the saved file', async (t) => {
  const { engine, fixture } = await setup(t);
  const dl = await engine.add({ url: `${fixture.url}/files/no-range.bin` });
  await waitForStatus(engine, 'completed');
  const savePath = dl.savePath;
  assert.equal(fs.existsSync(savePath), true);

  engine.remove(dl.id, { deleteFile: true });
  await waitFor(() => engine.list().length === 0, 'record removal');
  await waitFor(() => !fs.existsSync(savePath), 'file removal');
});
