'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Store } = require('./store');
const { DownloadEngine } = require('./downloader');
const { scanPage } = require('./scan');
const pkg = require('../package.json');

const HOST = '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const ASSETS_DIR = path.join(__dirname, '..', 'assets');
const EXTENSION_DIR = process.env.ARUS_EXTENSION_DIR || path.join(__dirname, '..', 'extension');
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
};

function setCommonHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

function isExtensionOrigin(origin) {
  return /^(chrome|moz|safari-web)-extension:\/\/[a-z0-9._-]+$/i.test(origin || '');
}

function isAllowedOrigin(req, origin) {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'chrome-extension:' || parsed.protocol === 'moz-extension:' || parsed.protocol === 'safari-web-extension:') {
      return true;
    }
    return parsed.host.toLowerCase() === String(req.headers.host || '').toLowerCase();
  } catch {
    return false;
  }
}

function setCors(res, origin) {
  if (!origin) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function hostnameOfHeader(value) {
  const host = String(value || '').trim().toLowerCase();
  if (!host) return '';
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    return end === -1 ? host : host.slice(1, end);
  }
  return host.replace(/:\d+$/, '');
}

function extensionMayUse(method, pathname) {
  if (method === 'GET' && pathname === '/api/meta') return true;
  if (method === 'POST' && (pathname === '/api/capture' || pathname === '/api/scan')) return true;
  if (method === 'OPTIONS' && (pathname === '/api/capture' || pathname === '/api/scan')) return true;
  return false;
}

function forbid(res, message) {
  const body = JSON.stringify({ error: message });
  res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readJson(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function serializeDownload(dl) {
  const { headers, hls, dash, finalUrl, ...rest } = dl;
  return {
    ...rest,
    host: hostOf(finalUrl || dl.url),
    hls: hls
      ? {
          totalSegments: hls.totalSegments,
          completedSegments: hls.completedSegments,
          duration: hls.duration,
          variant: hls.variant,
          variants: Array.isArray(hls.variants) ? hls.variants.slice(0, 8) : [],
          outputExt: hls.outputExt
        }
      : null,
    dash: dash
      ? {
          totalSegments: dash.totalSegments,
          completedSegments: dash.completedSegments,
          duration: dash.duration,
          outputExt: dash.outputExt,
          muxed: Boolean(dash.muxed),
          video: dash.video
            ? {
                id: dash.video.id,
                bandwidth: dash.video.bandwidth,
                resolution: dash.video.resolution,
                codecs: dash.video.codecs
              }
            : null,
          audio: dash.audio
            ? {
                id: dash.audio.id,
                bandwidth: dash.audio.bandwidth,
                codecs: dash.audio.codecs,
                lang: dash.audio.lang
              }
            : null,
          variants: Array.isArray(dash.variants) ? dash.variants.slice(0, 8) : []
        }
      : null
  };
}

function revealInExplorer(target) {
  if (process.platform === 'win32') {
    spawn('explorer.exe', [`/select,${target}`], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (process.platform === 'darwin') {
    spawn('open', ['-R', target], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  spawn('xdg-open', [path.dirname(target)], { detached: true, stdio: 'ignore' }).unref();
}

function openFolder(target) {
  if (process.platform === 'win32') {
    spawn('explorer.exe', [target], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (process.platform === 'darwin') {
    spawn('open', [target], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  spawn('xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
}

function openFile(target) {
  if (process.platform === 'win32') {
    spawn('cmd.exe', ['/c', 'start', '', target], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    }).unref();
    return;
  }
  if (process.platform === 'darwin') {
    spawn('open', [target], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  spawn('xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
}

function createApp({ dataDir, downloadsDir, port = 4477 } = {}) {
  const store = new Store(dataDir, downloadsDir ? { downloadDir: downloadsDir } : {});
  const clients = new Set();
  let broadcastTimer = null;

  const snapshot = () => {
    const downloads = store.data.downloads;
    const lifetime = store.data.stats || { completed: 0, failed: 0, bytes: 0, since: Date.now() };
    const stats = {
      active: downloads.filter((d) => d.status === 'downloading').length,
      queued: downloads.filter((d) => d.status === 'queued').length,
      paused: downloads.filter((d) => d.status === 'paused').length,
      completed: downloads.filter((d) => d.status === 'completed').length,
      failed: downloads.filter((d) => d.status === 'failed').length,
      scheduled: downloads.filter((d) => d.status === 'queued' && d.startAt > Date.now()).length,
      savedBytes: downloads
        .filter((d) => d.status === 'completed')
        .reduce((sum, d) => sum + (Number(d.size) || 0), 0),
      totalSpeed: downloads.reduce((sum, d) => sum + (d.status === 'downloading' ? d.speed || 0 : 0), 0),
      lifetime
    };
    return {
      version: pkg.version,
      settings: store.data.settings,
      downloads: downloads.map(serializeDownload),
      stats,
      capabilities: { ffmpeg: require('./downloader').FFMPEG_AVAILABLE }
    };
  };

  const send = (event, data) => {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) client.write(frame);
  };

  const broadcast = () => {
    if (broadcastTimer) return;
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      if (!clients.size) return;
      send('state', snapshot());
    }, 150);
    broadcastTimer.unref?.();
  };

  const engine = new DownloadEngine({ store, dataDir, onChange: broadcast });
  engine.onComplete = (dl) => {
    send('completed', { id: dl.id, filename: dl.filename, savePath: dl.savePath });
    broadcast();
  };

  const server = http.createServer(async (req, res) => {
    setCommonHeaders(res);
    let url;
    try {
      url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad request');
      return;
    }

    if (!LOOPBACK_HOSTS.has(hostnameOfHeader(req.headers.host))) {
      forbid(res, 'Loopback host required');
      return;
    }

    const origin = req.headers.origin;
    if (origin) {
      if (!isAllowedOrigin(req, origin)) {
        forbid(res, 'Origin is not allowed');
        return;
      }
      if (isExtensionOrigin(origin) && !extensionMayUse(req.method, url.pathname)) {
        forbid(res, 'Extension origin cannot use this endpoint');
        return;
      }
    }

    if (url.pathname.startsWith('/api/')) {
      const corsOrigin = origin && isAllowedOrigin(req, origin) ? origin : null;
      setCors(res, corsOrigin);
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
    }

    try {
      if (url.pathname === '/api/state' && req.method === 'GET') {
        return json(res, 200, snapshot());
      }

      if (url.pathname === '/api/events' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        res.write(`retry: 1500\n\n`);
        res.write(`event: state\ndata: ${JSON.stringify(snapshot())}\n\n`);
        clients.add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 15000);
        ping.unref?.();
        req.on('close', () => {
          clearInterval(ping);
          clients.delete(res);
        });
        return;
      }

      if (url.pathname === '/api/meta' && req.method === 'GET') {
        return json(res, 200, {
          name: 'Arus',
          version: pkg.version,
          ffmpeg: require('./downloader').FFMPEG_AVAILABLE,
          extensionPath: EXTENSION_DIR,
          extensionExists: fs.existsSync(path.join(EXTENSION_DIR, 'manifest.json'))
        });
      }

      if (url.pathname === '/api/downloads' && req.method === 'POST') {
        const body = await readJson(req);
        if (!body.url) return json(res, 400, { error: 'url is required' });
        if (body.startAt !== undefined && body.startAt !== null && body.startAt !== '') {
          const startAt = Number(body.startAt);
          if (!Number.isFinite(startAt)) return json(res, 400, { error: 'startAt must be an epoch timestamp' });
          body.startAt = startAt;
        }
        const dl = await engine.add(body);
        return json(res, 201, serializeDownload(dl));
      }

      if (url.pathname === '/api/downloads/pause-all' && req.method === 'POST') {
        engine.pauseAll();
        return json(res, 200, { ok: true });
      }

      if (url.pathname === '/api/downloads/resume-all' && req.method === 'POST') {
        engine.resumeAll();
        return json(res, 200, { ok: true });
      }

      const actionMatch =
        /^\/api\/downloads\/([^/]+)\/(pause|resume|retry|remove|open-folder|open-file|hash|again|start-now|priority)$/.exec(
          url.pathname
        );
      if (actionMatch) {
        const [, id, action] = actionMatch;
        const dl = store.data.downloads.find((d) => d.id === id);
        if (!dl) return json(res, 404, { error: 'Download not found' });
        if (action === 'pause') engine.pause(id);
        if (action === 'resume' || action === 'retry') engine.resume(id);
        if (action === 'start-now') engine.startNow(id);
        if (action === 'priority') {
          const body = await readJson(req).catch(() => ({}));
          engine.setPriority(id, body.priority);
        }
        if (action === 'again') {
          const copy = await engine.again(id);
          return json(res, 201, serializeDownload(copy));
        }
        if (action === 'remove') {
          const body = req.method === 'POST' ? await readJson(req) : {};
          engine.remove(id, { deleteFile: Boolean(body.deleteFile) });
        }
        if (action === 'open-folder') {
          if (dl.savePath) revealInExplorer(dl.savePath);
          else openFolder(dl.folder || store.data.settings.downloadDir);
        }
        if (action === 'open-file') {
          if (!dl.savePath) return json(res, 400, { error: 'File is not ready' });
          openFile(dl.savePath);
        }
        if (action === 'hash') {
          if (!dl.savePath) return json(res, 400, { error: 'File is not ready' });
          const result = await engine.computeHash(id);
          return json(res, 200, result);
        }
        return json(res, 200, { ok: true });
      }

      if (url.pathname === '/api/settings' && req.method === 'PATCH') {
        const body = await readJson(req);
        engine.updateSettings(body);
        return json(res, 200, snapshot().settings);
      }

      if (url.pathname === '/api/scan' && req.method === 'POST') {
        const body = await readJson(req);
        if (!body.url) return json(res, 400, { error: 'url is required' });
        const result = await scanPage(body.url);
        return json(res, 200, result);
      }

      if (url.pathname === '/api/capture' && req.method === 'POST') {
        const body = await readJson(req);
        if (!body.url) return json(res, 400, { error: 'url is required' });
        const headers = {};
        if (body.referer || body.pageUrl) headers.referer = body.referer || body.pageUrl;
        if (body.cookie) headers.cookie = body.cookie;
        if (body.userAgent) headers['user-agent'] = body.userAgent;
        if (body.origin) headers.origin = body.origin;
        const dl = await engine.add({
          url: body.url,
          filename: body.filename,
          kind: body.kind,
          headers,
          pageUrl: body.pageUrl || null
        });
        return json(res, 201, serializeDownload(dl));
      }

      if (url.pathname === '/api/open-extension-folder' && req.method === 'POST') {
        if (!fs.existsSync(EXTENSION_DIR)) return json(res, 404, { error: 'Extension folder is missing' });
        openFolder(EXTENSION_DIR);
        return json(res, 200, { ok: true });
      }

      if (url.pathname === '/api/open-downloads-folder' && req.method === 'POST') {
        const folder = store.data.settings.downloadDir;
        fs.mkdirSync(folder, { recursive: true });
        openFolder(folder);
        return json(res, 200, { ok: true });
      }

      if (url.pathname.startsWith('/assets/')) {
        const name = path.basename(decodeURIComponent(url.pathname));
        return serveFile(res, path.join(ASSETS_DIR, name));
      }

      if (url.pathname === '/' || url.pathname === '/index.html') {
        return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
      }

      if (/^\/(app\.js|i18n\.js|styles\.css|theme\.css)$/.test(url.pathname)) {
        return serveFile(res, path.join(PUBLIC_DIR, url.pathname.slice(1)));
      }

      // public/index.html:1183-1185 memuat /vendor/qrcode.js, /vendor/qris.js,
      // dan /i18n.js. UI disajikan lewat server ini (electron/main.js:111), jadi
      // berkas yang tidak ada di daftar di atas berakhir 404: terjemahan dan
      // berbagi/QR diam-diam mati. Rust-nya sudah melayani keduanya
      // (rust-native/src/server.rs:105-111).
      if (/^\/vendor\/[A-Za-z0-9._-]+\.js$/.test(url.pathname)) {
        return serveFile(res, path.join(PUBLIC_DIR, 'vendor', path.basename(url.pathname)));
      }

      return json(res, 404, { error: 'Not found' });
    } catch (err) {
      if (!res.headersSent) json(res, 500, { error: err?.message || String(err) });
      else res.end();
    }
  });

  server.on('clientError', (err, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });

  return {
    server,
    engine,
    store,
    snapshot,
    port,
    extensionPath: EXTENSION_DIR,
    closeClients: () => {
      for (const client of clients) client.end();
      clients.clear();
    }
  };
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

async function listen(server, port, host) {
  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function start({ dataDir, downloadsDir, port = 4477, host = HOST } = {}) {
  const app = createApp({ dataDir, downloadsDir, port });
  if (port === 0) {
    await listen(app.server, 0, host);
  } else {
    let lastError = null;
    let bound = false;
    for (let offset = 0; offset < 10; offset++) {
      try {
        await listen(app.server, port + offset, host);
        bound = true;
        break;
      } catch (err) {
        lastError = err;
        if (err.code !== 'EADDRINUSE') throw err;
      }
    }
    if (!bound) throw lastError || new Error('No available port');
  }
  const address = app.server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  return {
    ...app,
    port: actualPort,
    url: `http://${host}:${actualPort}`,
    close: () =>
      new Promise((resolve) => {
        app.closeClients();
        app.server.close(() => resolve());
      })
  };
}

if (require.main === module) {
  const dataDir = process.env.ARUS_DATA || path.join(__dirname, '..', 'data');
  const downloadsDir = process.env.ARUS_DOWNLOADS || undefined;
  const port = Number(process.env.PORT) || 4477;
  start({ dataDir, downloadsDir, port }).then((app) => {
    console.log(`Arus ${pkg.version} running at ${app.url}`);
    console.log(`Downloads: ${app.store.data.settings.downloadDir}`);
  });
}

module.exports = { createApp, start, PUBLIC_DIR, ASSETS_DIR, EXTENSION_DIR };
