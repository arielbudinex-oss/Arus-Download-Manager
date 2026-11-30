'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { setTimeout: delay } = require('node:timers/promises');

const { start } = require('../server/index');
const { createFixtureServer } = require('./serve-file');

const EXTENSION_ORIGIN = 'chrome-extension://abcdefghijklmnop';

function request(port, { method = 'GET', path: route = '/api/state', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: route,
        headers: {
          Connection: 'close',
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers
        }
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
      }
    );
    req.on('error', reject);
    req.end(payload || undefined);
  });
}

async function setup(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arus-api-'));
  const downloadsDir = path.join(root, 'downloads');
  const fixture = await createFixtureServer();
  const app = await start({ dataDir: path.join(root, 'data'), downloadsDir, port: 0 });
  t.after(async () => {
    app.server.closeAllConnections?.();
    await app.close();
    await fixture.close();
    await fs.rm(root, { recursive: true, force: true });
  });
  return { app, fixture, downloadsDir, root };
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

test('local API rejects non-loopback hosts and unknown origins', async (t) => {
  const { app } = await setup(t);
  const loopbackHost = `127.0.0.1:${app.port}`;

  const badHost = await request(app.port, { headers: { Host: 'evil.example' } });
  assert.equal(badHost.status, 403);

  const lookalikeHost = await request(app.port, { headers: { Host: `127.0.0.1.evil.example:${app.port}` } });
  assert.equal(lookalikeHost.status, 403);

  const badOrigin = await request(app.port, { headers: { Host: loopbackHost, Origin: 'https://evil.example' } });
  assert.equal(badOrigin.status, 403);

  const extensionOnState = await request(app.port, {
    headers: { Host: loopbackHost, Origin: EXTENSION_ORIGIN }
  });
  assert.equal(extensionOnState.status, 403);

  const sameOrigin = await request(app.port, {
    headers: { Host: loopbackHost, Origin: `http://${loopbackHost}` }
  });
  assert.equal(sameOrigin.status, 200);
  assert.equal(sameOrigin.headers['access-control-allow-origin'], `http://${loopbackHost}`);

  const noOrigin = await request(app.port, { headers: { Host: loopbackHost } });
  assert.equal(noOrigin.status, 200);
  assert.equal(noOrigin.headers['access-control-allow-origin'], undefined);
});

test('extension CORS is limited to metadata and capture', async (t) => {
  const { app } = await setup(t);
  const host = `127.0.0.1:${app.port}`;

  const preflight = await request(app.port, {
    method: 'OPTIONS',
    path: '/api/capture',
    headers: { Host: host, Origin: EXTENSION_ORIGIN, 'Access-Control-Request-Method': 'POST' }
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers['access-control-allow-origin'], EXTENSION_ORIGIN);
  assert.match(preflight.headers['access-control-allow-methods'], /POST/);

  const meta = await request(app.port, {
    path: '/api/meta',
    headers: { Host: host, Origin: EXTENSION_ORIGIN }
  });
  assert.equal(meta.status, 200);
  assert.equal(meta.headers['access-control-allow-origin'], EXTENSION_ORIGIN);

  const settings = await request(app.port, {
    method: 'PATCH',
    path: '/api/settings',
    headers: { Host: host, Origin: EXTENSION_ORIGIN },
    body: { theme: 'light' }
  });
  assert.equal(settings.status, 403);
});

test('downloads API validates startAt and keeps scheduled items queued', async (t) => {
  const { app, fixture } = await setup(t);
  const url = `${fixture.url}/files/payload.bin`;

  const invalid = await request(app.port, { method: 'POST', path: '/api/downloads', body: { url, startAt: 'later' } });
  assert.equal(invalid.status, 400);
  assert.match(JSON.parse(invalid.body).error, /startAt/);

  const startAt = Date.now() + 60 * 60 * 1000;
  const scheduled = await request(app.port, { method: 'POST', path: '/api/downloads', body: { url, startAt } });
  assert.equal(scheduled.status, 201);
  const record = JSON.parse(scheduled.body);
  assert.equal(record.startAt, startAt);
  assert.equal(record.status, 'queued');
});

test('capture downloads browser media with headers', async (t) => {
  const { app, fixture, downloadsDir } = await setup(t);
  const host = `127.0.0.1:${app.port}`;

  const missing = await request(app.port, {
    method: 'POST',
    path: '/api/capture',
    headers: { Host: host, Origin: EXTENSION_ORIGIN },
    body: {}
  });
  assert.equal(missing.status, 400);

  const capture = await request(app.port, {
    method: 'POST',
    path: '/api/capture',
    headers: { Host: host, Origin: EXTENSION_ORIGIN },
    body: {
      url: `${fixture.url}/files/payload.bin`,
      pageUrl: 'https://example.com/watch',
      referer: 'https://example.com/watch',
      cookie: 'session=abc',
      userAgent: 'ArusTest/1.0'
    }
  });
  assert.equal(capture.status, 201);
  assert.equal(capture.headers['access-control-allow-origin'], EXTENSION_ORIGIN);
  const record = JSON.parse(capture.body);
  assert.equal(record.kind, 'file');
  assert.equal(record.headers, undefined, 'headers must not leak to clients');

  const dl = await waitFor(() => {
    const item = app.engine.list().find((entry) => entry.id === record.id);
    if (!item) return null;
    if (item.status === 'failed') throw new Error(item.error);
    return item.status === 'completed' ? item : null;
  }, 'capture download');

  const saved = await fs.readFile(dl.savePath);
  assert.ok(saved.equals(fixture.payload));
  assert.equal(dl.savePath.startsWith(downloadsDir), true);
  assert.equal(dl.headers.cookie, 'session=abc');
  assert.equal(dl.headers.referer, 'https://example.com/watch');
});

test('capture accepts DASH manifests from the extension', async (t) => {
  const { app, fixture } = await setup(t);
  const host = `127.0.0.1:${app.port}`;

  const capture = await request(app.port, {
    method: 'POST',
    path: '/api/capture',
    headers: { Host: host, Origin: EXTENSION_ORIGIN },
    body: {
      url: `${fixture.url}/dash/manifest.mpd`,
      kind: 'dash',
      pageUrl: 'https://example.com/watch',
      referer: 'https://example.com/watch'
    }
  });
  assert.equal(capture.status, 201);
  assert.equal(capture.headers['access-control-allow-origin'], EXTENSION_ORIGIN);
  const record = JSON.parse(capture.body);
  assert.equal(record.kind, 'dash');

  const dl = await waitFor(() => {
    const item = app.engine.list().find((entry) => entry.id === record.id);
    if (!item) return null;
    if (item.status === 'failed') throw new Error(item.error);
    return item.status === 'completed' ? item : null;
  }, 'DASH capture download');

  assert.equal(dl.dash.totalSegments, 3);
  assert.ok((await fs.readFile(dl.savePath)).equals(fixture.dashPayload));
});
