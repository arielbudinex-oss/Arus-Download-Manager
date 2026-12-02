'use strict';

// Serves the app UI with stubbed engine APIs so the auto-install card can be
// checked in a browser without touching a running Arus instance.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json'
};

const browserExt = {
  supported: true,
  storeReady: true,
  browsers: [
    { id: 'chrome', name: 'Chrome', detected: true, storeReady: true, enabled: false },
    { id: 'edge', name: 'Edge', detected: true, storeReady: true, enabled: false }
  ]
};

const appState = { downloads: [], settings: { theme: 'dark' }, clipboard: null };

function sendJson(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const pathname = url.pathname;

  if (pathname === '/api/meta') {
    sendJson(res, {
      name: 'Arus',
      version: '1.1.5',
      engine: 'Rust',
      ffmpeg: true,
      os: 'windows',
      arch: 'x64',
      dataDir: 'C:\\UI stub\\data',
      stateFile: 'C:\\UI stub\\data\\state.json',
      extensionPath: 'C:\\UI stub\\extension',
      extensionExists: true,
      extensionConnected: false,
      extensionSeenAt: 0
    });
    return;
  }
  if (pathname === '/api/state') {
    sendJson(res, appState);
    return;
  }
  if (pathname === '/api/update-check') {
    sendJson(res, { current: '1.1.5', latest: null, available: false, url: '', checkedAt: Date.now(), error: null });
    return;
  }
  if (pathname === '/api/browser-integration') {
    sendJson(res, browserExt);
    return;
  }
  if (pathname === '/api/browser-integration/enable' || pathname === '/api/browser-integration/disable') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      let body = {};
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        body = {};
      }
      const browser = browserExt.browsers.find((item) => item.id === body.browser);
      if (!browser) {
        sendJson(res, { error: 'browser is required' }, 400);
        return;
      }
      const enabling = pathname.endsWith('enable');
      const changed = browser.enabled !== enabling;
      browser.enabled = enabling;
      sendJson(res, { ok: true, changed, ...browserExt });
    });
    return;
  }
  if (pathname === '/api/events') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (pathname === '/stub-desktop.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    res.end(`window.arus = { isDesktop: true };
const params = new URLSearchParams(location.search);
const drive = params.get('drive') || '';
if (drive.startsWith('capture')) {
  try { localStorage.setItem('arus.setup.v1', 'done'); } catch {}
}
window.addEventListener('load', () => {
  if (!drive.startsWith('capture')) return;
  setTimeout(async () => {
    if (drive === 'capture-installed') {
      await fetch('/api/browser-integration/enable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ browser: 'chrome' })
      }).catch(() => {});
    }
    document.querySelector('#settings-btn')?.click();
    setTimeout(() => document.querySelector('[data-settings-tab=capture]')?.click(), 250);
  }, 500);
});
`);
    return;
  }

  const file = pathname === '/' ? 'index.html' : pathname.slice(1);
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT)) {
    res.writeHead(403);
    res.end();
    return;
  }
  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    let body = data;
    if (file === 'index.html') {
      body = Buffer.from(
        data
          .toString('utf8')
          .replace('<script src="/i18n.js"', '<script src="/stub-desktop.js"></script>\n<script src="/i18n.js"')
      );
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
    res.end(body);
  });
});

server.listen(5183, '127.0.0.1', () => {
  console.log('auto-ext stub on http://127.0.0.1:5183');
});
