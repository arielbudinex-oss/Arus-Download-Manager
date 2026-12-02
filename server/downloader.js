'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { parseDashManifest } = require('./dash');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Arus/1.0';
const MIN_SEGMENT = 1024 * 1024;
const MAX_RETRIES = 4;
const ALLOWED_HEADERS = new Set([
  'referer',
  'origin',
  'cookie',
  'user-agent',
  'accept',
  'accept-language',
  'authorization'
]);

const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFMPEG_AVAILABLE = (() => {
  try {
    return spawnSync(FFMPEG, ['-version'], { stdio: 'ignore', timeout: 5000 }).status === 0;
  } catch {
    return false;
  }
})();

const CATEGORY_BY_EXT = new Map([
  ...['mp4', 'mkv', 'avi', 'mov', 'wmv', 'webm', 'flv', 'm4v', 'ts', 'mpg', 'mpeg', '3gp'].map((x) => [x, 'video']),
  ...['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'opus', 'wma'].map((x) => [x, 'audio']),
  ...['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'epub', 'csv', 'rtf', 'md'].map((x) => [x, 'document']),
  ...['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'cab'].map((x) => [x, 'archive']),
  ...['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'apk', 'appx', 'msix', 'bat', 'cmd'].map((x) => [x, 'program']),
  ...['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico', 'tif', 'tiff', 'avif'].map((x) => [x, 'image'])
]);

const MIME_EXT = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/x-msdownload': 'exe',
  'application/vnd.apple.mpegurl': 'm3u8',
  'application/x-mpegurl': 'm3u8',
  'application/dash+xml': 'mpd'
};

function abortError() {
  const err = new Error('aborted');
  err.name = 'AbortError';
  return err;
}

function isAbort(err) {
  return err && (err.name === 'AbortError' || err.code === 'ABORT_ERR');
}

function intHeader(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function cleanHeaders(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [key, value] of Object.entries(input)) {
    const name = String(key).toLowerCase();
    if (!ALLOWED_HEADERS.has(name)) continue;
    if (typeof value !== 'string' || !value || value.length > 8192) continue;
    if (/[\r\n]/.test(value)) continue;
    out[name] = value;
  }
  return out;
}

function requestHeaders(dl, extra = {}) {
  return { 'user-agent': USER_AGENT, ...dl.headers, ...extra };
}

function sanitizeFilename(name) {
  let out = String(name || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  if (!out) out = 'download';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(out)) out = `_${out}`;
  return out.slice(0, 160);
}

function extensionOf(name) {
  const ext = path.extname(String(name || '')).slice(1).toLowerCase();
  return ext || null;
}

function categoryFor(name, kind) {
  if (kind === 'hls') return 'video';
  const ext = extensionOf(name);
  if (kind === 'dash') return (ext && CATEGORY_BY_EXT.get(ext)) === 'audio' ? 'audio' : 'video';
  return (ext && CATEGORY_BY_EXT.get(ext)) || 'other';
}

function mediaKindFor(category) {
  if (category === 'video' || category === 'audio') return category;
  return null;
}

const PRIORITY_RANK = { high: 2, normal: 1, low: 0 };

function normalizePriority(value) {
  return value === 'high' || value === 'low' ? value : 'normal';
}

const CATEGORY_FOLDER = {
  video: 'Video',
  audio: 'Audio',
  document: 'Documents',
  archive: 'Archives',
  program: 'Programs',
  image: 'Images',
  other: 'Other'
};

function dispositionFilename(value) {
  if (!value) return null;
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(value);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
    } catch {
      /* fall through */
    }
  }
  const plain = /filename=("([^"]+)"|([^;]+))/i.exec(value);
  if (plain) return (plain[2] || plain[3] || '').trim();
  return null;
}

function deriveName(url, contentType) {
  try {
    const parsed = new URL(url);
    const base = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || '');
    if (base) {
      if (base.includes('.')) return sanitizeFilename(base);
      const ext = MIME_EXT[String(contentType || '').split(';')[0].trim()];
      return sanitizeFilename(ext ? `${base}.${ext}` : base);
    }
  } catch {
    /* ignore */
  }
  const ext = MIME_EXT[String(contentType || '').split(';')[0].trim()] || 'bin';
  return `download.${ext}`;
}

function normalizeStartAt(value) {
  if (value === undefined || value === null || value === '') return null;
  const time = Number(value);
  if (!Number.isFinite(time)) throw new Error('Invalid start time');
  return time > Date.now() ? time : null;
}

function validateUrl(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch {
    throw new Error('Invalid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported');
  }
  return url.toString();
}

// Batas produk: Arus tidak mengunduh video YouTube, termasuk lewat berkas
// googlevideo.com. Guard yang sama sudah ada di extension/background.js:70 dan
// rust-native/src/model.rs:15; mesin JS ini dipakai aplikasi Electron
// (electron/main.js:111 memuat UI dari server ini), jadi tanpa guard di sini
// tautan YouTube masih bisa masuk lewat tempel-URL di jendela utama.
const PROTECTED_VIDEO_MESSAGE =
  'YouTube video streams are protected and cannot be downloaded by Arus. Send a direct video, HLS, or DASH link instead.';

function isProtectedVideoUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/\.+$/, '').replace(/^www\./, '');
    return (
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com') ||
      host === 'googlevideo.com' ||
      host.endsWith('.googlevideo.com')
    );
  } catch {
    return false;
  }
}

function isHlsUrl(url) {
  return /\.m3u8(?:[?#]|$)/i.test(url);
}

function isDashUrl(url) {
  return /\.mpd(?:[?#]|$)/i.test(url);
}

function resolveUrl(ref, base) {
  try {
    return new URL(ref, base).toString();
  } catch {
    return ref;
  }
}

async function copyInto(handle, file) {
  const stream = fs.createReadStream(file);
  for await (const chunk of stream) await handle.write(chunk);
}

async function moveFile(source, target) {
  try {
    await fsp.rename(source, target);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    const out = await fsp.open(target, 'w');
    try {
      await copyInto(out, source);
    } finally {
      await out.close();
    }
    await fsp.rm(source, { force: true });
  }
}

function parseAttributes(line) {
  const attrs = {};
  const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  let match;
  while ((match = re.exec(line))) {
    let value = match[2];
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    attrs[match[1]] = value;
  }
  return attrs;
}

function parseByteRange(value, fallback) {
  if (!value) return null;
  const [lengthRaw, offsetRaw] = String(value).split('@');
  const length = Number(lengthRaw);
  if (!Number.isFinite(length)) return null;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : fallback;
  return { length, offset: Number.isFinite(offset) ? offset : 0 };
}

function parseMasterPlaylist(text, baseUrl) {
  const lines = text.split(/\r?\n/);
  const variants = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
    const attrs = parseAttributes(line.slice(line.indexOf(':') + 1));
    let j = i + 1;
    while (j < lines.length && (!lines[j].trim() || lines[j].trim().startsWith('#'))) j++;
    if (j >= lines.length) continue;
    variants.push({
      url: resolveUrl(lines[j].trim(), baseUrl),
      bandwidth: Number(attrs.BANDWIDTH) || 0,
      resolution: attrs.RESOLUTION || null,
      codecs: attrs.CODECS || null
    });
  }
  return variants;
}

function parseMediaPlaylist(text, baseUrl) {
  const lines = text.split(/\r?\n/);
  const segments = [];
  const lastEnd = new Map();
  let duration = 0;
  let init = null;
  let pendingDuration = 0;
  let key = null;
  let byteRange = null;
  let sequence = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
      sequence = Number(line.slice(line.indexOf(':') + 1)) || 0;
    } else if (line.startsWith('#EXT-X-MAP:')) {
      const attrs = parseAttributes(line.slice(line.indexOf(':') + 1));
      if (attrs.URI) {
        const range = parseByteRange(attrs.BYTERANGE, 0);
        init = { url: resolveUrl(attrs.URI, baseUrl), range };
      }
    } else if (line.startsWith('#EXT-X-KEY:')) {
      const attrs = parseAttributes(line.slice(line.indexOf(':') + 1));
      if (!attrs.METHOD || attrs.METHOD === 'NONE') {
        key = null;
      } else if (attrs.METHOD === 'AES-128' && attrs.URI) {
        key = { method: 'AES-128', url: resolveUrl(attrs.URI, baseUrl), iv: attrs.IV || null };
      }
    } else if (line.startsWith('#EXT-X-BYTERANGE:')) {
      byteRange = parseByteRange(line.slice(line.indexOf(':') + 1), 0);
    } else if (line.startsWith('#EXTINF:')) {
      pendingDuration = Number.parseFloat(line.slice(8)) || 0;
    } else if (!line.startsWith('#')) {
      const url = resolveUrl(line, baseUrl);
      const range = byteRange ? { ...byteRange } : null;
      if (range) {
        lastEnd.set(url, range.offset + range.length);
      }
      segments.push({
        url,
        duration: pendingDuration,
        key,
        range,
        seq: sequence + segments.length
      });
      duration += pendingDuration;
      pendingDuration = 0;
      byteRange = null;
    }
  }

  return {
    segments,
    duration,
    init,
    ended: text.includes('#EXT-X-ENDLIST')
  };
}

function parseIsoDuration(value) {
  const match = /^P(?:([\d.]+)Y)?(?:([\d.]+)M)?(?:([\d.]+)D)?(?:T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?)?$/.exec(
    value || ''
  );
  if (!match) return 0;
  return (
    (Number(match[1]) || 0) * 31536000 +
    (Number(match[2]) || 0) * 2592000 +
    (Number(match[3]) || 0) * 86400 +
    (Number(match[4]) || 0) * 3600 +
    (Number(match[5]) || 0) * 60 +
    (Number(match[6]) || 0)
  );
}

class RateLimiter {
  constructor(getRate) {
    this.getRate = getRate;
    this.nextAt = 0;
  }

  reset() {
    this.nextAt = 0;
  }

  async consume(bytes, signal) {
    const rate = Math.max(0, Number(this.getRate()) || 0);
    if (!rate || !Number.isFinite(bytes) || bytes <= 0) return;
    if (signal?.aborted) throw abortError();
    const now = Date.now();
    const startAt = Math.max(now, this.nextAt);
    this.nextAt = startAt + (bytes / rate) * 1000;
    const wait = startAt - now;
    if (wait <= 0) return;
    await delay(wait, undefined, { signal }).catch(() => {
      throw abortError();
    });
  }
}

class DownloadEngine {
  constructor({ store, dataDir, onChange }) {
    this.store = store;
    this.dataDir = dataDir;
    this.tempDir = path.join(dataDir, 'temp');
    this.onChange = onChange || (() => {});
    this.limiter = new RateLimiter(() => this.store.data.settings.speedLimit);
    this.controllers = new Map();
    this.active = new Set();
    this.samples = new Map();
    this.hashJobs = new Map();
    this.reservedPaths = new Set();
    this.lastEmit = 0;
    this.scheduled = false;
    this.onComplete = null;

    fs.mkdirSync(this.tempDir, { recursive: true });
    for (const dl of this.store.data.downloads) {
      if (dl.status === 'downloading') dl.status = 'queued';
      dl.speed = 0;
      dl.eta = null;
      if (dl.segments) for (const seg of dl.segments) seg.downloaded = seg.downloaded || 0;
    }
    this.store.flush();
    this.schedule();
    setInterval(() => this.tick(), 500).unref?.();
  }

  list() {
    return this.store.data.downloads;
  }

  bumpStat(key, amount = 1) {
    const stats =
      this.store.data.stats ||
      (this.store.data.stats = { completed: 0, failed: 0, bytes: 0, since: Date.now() });
    stats[key] = (Number(stats[key]) || 0) + amount;
  }

  emit(force = false) {
    const now = Date.now();
    if (!force && now - this.lastEmit < 220) return;
    this.lastEmit = now;
    this.onChange();
  }

  tick() {
    const now = Date.now();
    let dirty = false;
    for (const dl of this.store.data.downloads) {
      if (dl.status === 'downloading') {
        let bytes = dl.received;
        if (dl.kind === 'file' && dl.resumable && dl.segments?.length) {
          bytes = dl.segments.reduce((sum, seg) => sum + (seg.downloaded || 0), 0);
        }
        const prev = this.samples.get(dl.id);
        if (!prev) {
          this.samples.set(dl.id, { at: now, bytes });
        } else if (now - prev.at >= 400) {
          const instant = Math.max(0, (bytes - prev.bytes) / ((now - prev.at) / 1000));
          dl.speed = dl.speed ? dl.speed * 0.55 + instant * 0.45 : instant;
          dl.received = bytes;
          if (dl.size && dl.speed > 1) dl.eta = Math.max(0, (dl.size - bytes) / dl.speed);
          else dl.eta = null;
          this.samples.set(dl.id, { at: now, bytes });
          dirty = true;
        }
      } else if (dl.speed || dl.eta) {
        dl.speed = 0;
        dl.eta = null;
        dirty = true;
      }
    }
    if (dirty) {
      this.emit();
      this.store.save();
    }
    if (
      this.store.data.downloads.some(
        (d) =>
          d.status === 'queued' &&
          ((d.startAt && d.startAt <= now) || (d.retryAt && d.retryAt <= now))
      )
    ) {
      this.schedule();
    }
  }

  async add(input) {
    const url = validateUrl(input.url);
    if (isProtectedVideoUrl(url)) throw new Error(PROTECTED_VIDEO_MESSAGE);
    const startAt = normalizeStartAt(input.startAt);
    const duplicate = this.store.data.downloads.find(
      (d) => d.url === url && ['queued', 'downloading', 'paused'].includes(d.status)
    );
    if (duplicate) {
      if (duplicate.status === 'paused') {
        duplicate.status = 'queued';
        duplicate.error = null;
        this.emit(true);
        this.store.save();
        this.schedule();
      }
      return duplicate;
    }

    const kind =
      input.kind === 'hls' || isHlsUrl(url)
        ? 'hls'
        : input.kind === 'dash' || isDashUrl(url)
          ? 'dash'
          : 'file';
    const dl = {
      id: crypto.randomUUID(),
      url,
      finalUrl: null,
      kind,
      pageUrl: input.pageUrl || null,
      filename: input.filename ? sanitizeFilename(input.filename) : null,
      folder: input.folder || this.store.data.settings.downloadDir,
      savePath: null,
      size: null,
      received: 0,
      contentType: null,
      resumable: kind === 'file' ? null : true,
      status: 'queued',
      error: null,
      connections: Math.max(1, Math.min(32, Number(input.connections) || this.store.data.settings.connections || 8)),
      headers: cleanHeaders(input.headers),
      category: 'other',
      mediaKind: null,
      segments: [],
      hls: null,
      dash: null,
      priority: normalizePriority(input.priority),
      attempts: 0,
      retryAt: null,
      startAt,
      createdAt: Date.now(),
      completedAt: null,
      speed: 0,
      eta: null
    };

    if (dl.filename) {
      dl.category = categoryFor(dl.filename, kind);
      dl.mediaKind = mediaKindFor(dl.category);
    }

    this.store.data.downloads.unshift(dl);
    this.emit(true);
    this.store.save();
    this.schedule();
    return dl;
  }

  schedule() {
    if (this.scheduled) return;
    this.scheduled = true;
    setImmediate(() => {
      this.scheduled = false;
      const limit = Math.max(1, Math.min(8, Number(this.store.data.settings.maxConcurrent) || 3));
      while (this.active.size < limit) {
        const now = Date.now();
        const queued = this.store.data.downloads.filter(
          (d) =>
            d.status === 'queued' &&
            (!d.startAt || d.startAt <= now) &&
            (!d.retryAt || d.retryAt <= now)
        );
        queued.sort((a, b) => {
          const byPriority =
            PRIORITY_RANK[normalizePriority(b.priority)] -
            PRIORITY_RANK[normalizePriority(a.priority)];
          if (byPriority) return byPriority;
          return (a.createdAt || 0) - (b.createdAt || 0);
        });
        const next = queued[0];
        if (!next) break;
        this.start(next);
      }
    });
  }

  async start(dl) {
    if (this.active.has(dl.id) || dl.status !== 'queued') return;
    this.active.add(dl.id);
    dl.status = 'downloading';
    dl.error = null;
    dl.speed = 0;
    dl.eta = null;
    const controller = new AbortController();
    this.controllers.set(dl.id, controller);
    this.emit(true);
    this.store.save();

    try {
      if (dl.kind === 'hls') {
        await this.runHls(dl, controller.signal);
      } else if (dl.kind === 'dash') {
        await this.runDash(dl, controller.signal);
      } else {
        await this.runFile(dl, controller.signal);
      }
      if (controller.signal.aborted) throw abortError();
      finishRecord(dl);
      this.bumpStat('completed');
      this.bumpStat('bytes', dl.size || dl.received || 0);
      this.emit(true);
      this.store.save();
      if (this.onComplete) this.onComplete(dl);
    } catch (err) {
      if (controller.signal.aborted || isAbort(err)) {
        if (dl.status !== 'canceled') dl.status = 'paused';
        dl.speed = 0;
        dl.eta = null;
        dl.retryAt = null;
      } else {
        const message = err?.message || String(err);
        const match = /(?:HTTP|returned)\s+(\d{3})/i.exec(message);
        const status = match ? Number(match[1]) : 0;
        const retryable = !(status >= 400 && status < 500 && status !== 408 && status !== 429);
        const limit = Math.max(0, Math.min(5, Number(this.store.data.settings.autoRetry) || 0));
        const attempts = Number(dl.attempts) || 0;
        dl.speed = 0;
        dl.eta = null;
        if (retryable && attempts < limit) {
          dl.attempts = attempts + 1;
          dl.status = 'queued';
          dl.error = message;
          dl.retryAt = Date.now() + Math.min(60000, 1500 * 2 ** attempts);
        } else {
          dl.status = 'failed';
          dl.error = message;
          dl.retryAt = null;
          this.bumpStat('failed');
        }
      }
      this.emit(true);
      this.store.save();
    } finally {
      this.controllers.delete(dl.id);
      this.active.delete(dl.id);
      this.samples.delete(dl.id);
      this.schedule();
    }
  }

  async runFile(dl, signal) {
    await this.prepareFile(dl, signal);
    const dir = path.join(this.tempDir, dl.id);
    await fsp.mkdir(dir, { recursive: true });

    if (dl.resumable) {
      await this.hydrateFileSegments(dl);
      await this.transferSegments(dl, dir, signal);
      await this.mergeFileSegments(dl, dir);
    } else {
      await this.transferSingle(dl, dir, signal);
      await this.finish(dl, path.join(dir, 'single'));
    }
  }

  async prepareFile(dl, signal) {
    const meta = await this.probe(dl, signal);
    dl.finalUrl = meta.finalUrl;
    dl.size = meta.size;
    dl.contentType = meta.contentType;
    dl.resumable = meta.resumable;
    dl.filename = sanitizeFilename(dl.filename || meta.filename || deriveName(dl.finalUrl, meta.contentType));
    dl.category = categoryFor(dl.filename, dl.kind);
    dl.mediaKind = mediaKindFor(dl.category);

    if (dl.resumable && dl.size && !dl.segments?.length) {
      const count = Math.max(1, Math.min(dl.connections, Math.ceil(dl.size / MIN_SEGMENT)));
      dl.segments = splitSegments(dl.size, count);
    }
    if (!dl.resumable) dl.segments = [];
    this.emit(true);
    this.store.save();
  }

  async probe(dl, signal) {
    const meta = {
      finalUrl: dl.url,
      size: null,
      contentType: null,
      resumable: false,
      filename: null
    };

    let head = null;
    try {
      head = await fetch(dl.url, {
        method: 'HEAD',
        headers: requestHeaders(dl),
        redirect: 'follow',
        signal
      });
    } catch (err) {
      if (isAbort(err)) throw err;
    }

    if (head && head.ok) {
      meta.finalUrl = head.url || dl.url;
      meta.size = intHeader(head.headers.get('content-length'));
      meta.contentType = head.headers.get('content-type');
      meta.filename = dispositionFilename(head.headers.get('content-disposition'));
      const ranges = (head.headers.get('accept-ranges') || '').toLowerCase();
      meta.resumable = ranges.includes('bytes') && !!meta.size;
    }

    if (!meta.resumable || meta.size === null) {
      const res = await fetch(dl.url, {
        headers: requestHeaders(dl, { range: 'bytes=0-0' }),
        redirect: 'follow',
        signal
      });
      if (res.status === 206) {
        const match = /\/(\d+)\s*$/.exec(res.headers.get('content-range') || '');
        if (match) meta.size = Number(match[1]);
        meta.resumable = !!meta.size;
        meta.finalUrl = res.url || meta.finalUrl;
        meta.contentType ||= res.headers.get('content-type');
        meta.filename ||= dispositionFilename(res.headers.get('content-disposition'));
        await res.body?.cancel().catch(() => {});
      } else if (res.ok) {
        meta.contentType ||= res.headers.get('content-type');
        meta.filename ||= dispositionFilename(res.headers.get('content-disposition'));
        if (!meta.size) meta.size = intHeader(res.headers.get('content-length'));
        meta.resumable = false;
        meta.finalUrl = res.url || meta.finalUrl;
        await res.body?.cancel().catch(() => {});
      } else {
        await res.body?.cancel().catch(() => {});
        throw new Error(`HTTP ${res.status}`);
      }
    }

    if (!meta.filename) meta.filename = deriveName(meta.finalUrl, meta.contentType);
    return meta;
  }

  async hydrateFileSegments(dl) {
    const dir = path.join(this.tempDir, dl.id);
    for (const seg of dl.segments) {
      const file = path.join(dir, `part-${seg.index}`);
      let size = 0;
      try {
        size = (await fsp.stat(file)).size;
      } catch {
        /* missing */
      }
      seg.downloaded = Math.min(size, seg.end - seg.start + 1);
    }
  }

  async transferSegments(dl, dir, signal) {
    const pending = dl.segments.filter((seg) => seg.downloaded < seg.end - seg.start + 1);
    let cursor = 0;
    const worker = async () => {
      for (;;) {
        if (signal.aborted) throw abortError();
        const index = cursor++;
        if (index >= pending.length) return;
        await this.runSegment(dl, pending[index], dir, signal);
      }
    };
    const workers = Math.max(1, Math.min(dl.connections, pending.length || 1));
    const results = await Promise.allSettled(Array.from({ length: workers }, worker));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  }

  async runSegment(dl, seg, dir, signal) {
    const partPath = path.join(dir, `part-${seg.index}`);
    const length = seg.end - seg.start + 1;
    let position = seg.start + Math.min(seg.downloaded || 0, length);
    let attempt = 0;

    while (position <= seg.end) {
      if (signal.aborted) throw abortError();
      try {
        const res = await fetch(dl.finalUrl || dl.url, {
          headers: requestHeaders(dl, { range: `bytes=${position}-${seg.end}` }),
          redirect: 'follow',
          signal
        });
        if (res.status !== 206) {
          await res.body?.cancel().catch(() => {});
          throw new Error(`Server returned ${res.status} for a range request`);
        }
        const handle = await fsp.open(partPath, 'a');
        try {
          for await (const chunk of res.body) {
            if (signal.aborted) throw abortError();
            await this.limiter.consume(chunk.length, signal);
            await handle.write(chunk);
            position += chunk.length;
            seg.downloaded = Math.min(length, position - seg.start);
          }
        } finally {
          await handle.close();
        }
        if (position <= seg.end) throw new Error('Segment ended early');
        seg.downloaded = length;
      } catch (err) {
        if (signal.aborted || isAbort(err)) throw err;
        attempt += 1;
        if (attempt > MAX_RETRIES) throw err;
        await delay(Math.min(8000, 500 * 2 ** attempt), undefined, { signal }).catch(() => {
          throw abortError();
        });
        let size = 0;
        try {
          size = (await fsp.stat(partPath)).size;
        } catch {
          /* missing */
        }
        seg.downloaded = Math.min(size, length);
        position = seg.start + seg.downloaded;
      }
    }
  }

  async transferSingle(dl, dir, signal) {
    const res = await fetch(dl.finalUrl || dl.url, {
      headers: requestHeaders(dl),
      redirect: 'follow',
      signal
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new Error(`HTTP ${res.status}`);
    }
    dl.received = 0;
    const handle = await fsp.open(path.join(dir, 'single'), 'w');
    try {
      for await (const chunk of res.body) {
        if (signal.aborted) throw abortError();
        await this.limiter.consume(chunk.length, signal);
        await handle.write(chunk);
        dl.received += chunk.length;
        if (!dl.size) dl.size = null;
      }
    } finally {
      await handle.close();
    }
    if (dl.size && dl.received < dl.size) throw new Error('Transfer ended early');
  }

  async mergeFileSegments(dl, dir) {
    const merged = path.join(dir, 'merged');
    const handle = await fsp.open(merged, 'w');
    try {
      for (const seg of [...dl.segments].sort((a, b) => a.index - b.index)) {
        await copyInto(handle, path.join(dir, `part-${seg.index}`));
      }
    } finally {
      await handle.close();
    }
    dl.size = (await fsp.stat(merged)).size;
    dl.received = dl.size;
    await this.finish(dl, merged);
  }

  async runHls(dl, signal) {
    const playlist = await this.loadHls(dl, signal);
    dl.hls = playlist;
    dl.category = 'video';
    dl.mediaKind = 'video';
    if (!dl.filename) {
      const guessed = streamName(dl.url);
      const ext = playlist.init ? 'mp4' : 'ts';
      dl.filename = sanitizeFilename(`${guessed}.${ext}`);
    }
    this.emit(true);
    this.store.save();

    const dir = path.join(this.tempDir, dl.id);
    await fsp.mkdir(dir, { recursive: true });
    await this.downloadHlsSegments(dl, playlist, dir, signal);
    const output = await this.concatHls(dl, playlist, dir);
    await this.finish(dl, output);
  }

  async runDash(dl, signal) {
    const manifest = await this.loadDash(dl, signal);
    dl.dash = manifest;
    dl.category = manifest.video ? 'video' : 'audio';
    dl.mediaKind = manifest.video ? 'video' : 'audio';
    this.emit(true);
    this.store.save();

    const dir = path.join(this.tempDir, dl.id);
    await fsp.mkdir(dir, { recursive: true });
    await this.downloadDashSegments(dl, manifest, dir, signal);

    const videoFile = manifest.video
      ? await this.concatDashTrack(dl, manifest.video, 'v', dir, 'mp4')
      : null;
    const audioFile = manifest.audio
      ? await this.concatDashTrack(dl, manifest.audio, 'a', dir, 'm4a')
      : null;
    let output = videoFile || audioFile;
    if (videoFile && audioFile) output = await this.muxDash(videoFile, audioFile, dir);
    if (!output) throw new Error('DASH download produced no tracks');
    await this.finish(dl, output);
  }

  async loadDash(dl, signal) {
    const resource = await fetchTextResource(dl.url, requestHeaders(dl), signal);
    if (!resource.text.trim()) throw new Error('DASH manifest is empty');
    const manifest = parseDashManifest(resource.text, resource.url);
    if (manifest.needsMux && !FFMPEG_AVAILABLE) {
      throw new Error('DASH video and audio tracks require ffmpeg to combine');
    }
    dl.finalUrl = resource.url;
    dl.size = null;
    dl.received = 0;
    if (!dl.filename) {
      dl.filename = sanitizeFilename(`${streamName(dl.url)}.${manifest.outputExt}`);
    }
    return {
      ...manifest,
      muxed: manifest.needsMux,
      totalSegments:
        (manifest.video?.segments.length || 0) + (manifest.audio?.segments.length || 0),
      completedSegments: 0
    };
  }

  async downloadDashSegments(dl, manifest, dir, signal) {
    const tracks = [];
    if (manifest.video) tracks.push({ key: 'v', track: manifest.video });
    if (manifest.audio) tracks.push({ key: 'a', track: manifest.audio });

    let completed = 0;
    let bytes = 0;
    for (const { key, track } of tracks) {
      if (track.init) {
        const initPath = path.join(dir, `${key}-init`);
        if (!fs.existsSync(initPath)) {
          await this.fetchDashResource(dl, track.init.url, track.init.range, initPath, signal, `${key} init`);
        }
        try {
          bytes += (await fsp.stat(initPath)).size;
        } catch {
          /* the init file vanished */
        }
      }
      for (let index = 0; index < track.segments.length; index += 1) {
        const segmentPath = path.join(dir, dashFileName(key, index));
        if (!fs.existsSync(segmentPath)) continue;
        completed += 1;
        try {
          bytes += (await fsp.stat(segmentPath)).size;
        } catch {
          /* the segment file vanished */
        }
      }
    }
    manifest.completedSegments = completed;
    dl.received = bytes;

    const tasks = [];
    for (const { key, track } of tracks) {
      for (let index = 0; index < track.segments.length; index += 1) {
        if (!fs.existsSync(path.join(dir, dashFileName(key, index)))) {
          tasks.push({ key, track, index });
        }
      }
    }

    let cursor = 0;
    const worker = async () => {
      for (;;) {
        if (signal.aborted) throw abortError();
        const taskIndex = cursor;
        cursor += 1;
        if (taskIndex >= tasks.length) return;
        const task = tasks[taskIndex];
        const segment = task.track.segments[task.index];
        const target = path.join(dir, dashFileName(task.key, task.index));
        await this.fetchDashResource(
          dl,
          segment.url,
          segment.range,
          target,
          signal,
          `DASH segment ${task.index}`
        );
        manifest.completedSegments = Math.min(
          manifest.totalSegments,
          manifest.completedSegments + 1
        );
        try {
          bytes += (await fsp.stat(target)).size;
        } catch {
          /* the segment file vanished */
        }
        dl.received = bytes;
        this.emit();
      }
    };
    const workers = Math.max(1, Math.min(dl.connections, tasks.length || 1));
    const results = await Promise.allSettled(Array.from({ length: workers }, worker));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;

    manifest.completedSegments = manifest.totalSegments;
    this.emit(true);
  }

  async fetchDashResource(dl, url, range, target, signal, label) {
    const temp = `${target}.part`;
    let attempt = 0;

    for (;;) {
      if (signal.aborted) throw abortError();
      try {
        await fsp.rm(temp, { force: true });
        const headers = requestHeaders(dl);
        if (range) headers.range = `bytes=${range.offset}-${range.offset + range.length - 1}`;
        const res = await fetch(url, { headers, redirect: 'follow', signal });
        if (!res.ok) {
          await res.body?.cancel().catch(() => {});
          throw new Error(`HTTP ${res.status} for ${label}`);
        }
        if (range && res.status !== 206) {
          await res.body?.cancel().catch(() => {});
          throw new Error(`Server ignored the byte range for ${label}`);
        }
        if (!res.body) throw new Error(`Empty response for ${label}`);
        const handle = await fsp.open(temp, 'w');
        try {
          for await (const chunk of res.body) {
            if (signal.aborted) throw abortError();
            await this.limiter.consume(chunk.length, signal);
            await handle.write(chunk);
          }
        } finally {
          await handle.close();
        }
        await fsp.rename(temp, target);
        return;
      } catch (err) {
        if (signal.aborted || isAbort(err)) throw err;
        attempt += 1;
        if (attempt > MAX_RETRIES) throw err;
        await delay(Math.min(8000, 500 * 2 ** attempt), undefined, { signal }).catch(() => {
          throw abortError();
        });
      }
    }
  }

  async concatDashTrack(dl, track, key, dir, ext) {
    const output = path.join(dir, `${key}-track.${ext}`);
    const handle = await fsp.open(output, 'w');
    try {
      if (track.init) await copyInto(handle, path.join(dir, `${key}-init`));
      for (let index = 0; index < track.segments.length; index += 1) {
        await copyInto(handle, path.join(dir, dashFileName(key, index)));
      }
    } finally {
      await handle.close();
    }
    return output;
  }

  async muxDash(videoFile, audioFile, dir) {
    const output = path.join(dir, 'dash-output.mp4');
    await fsp.rm(output, { force: true });
    const ok = await runFfmpeg([
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      videoFile,
      '-i',
      audioFile,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      output
    ]);
    if (!ok) throw new Error('ffmpeg could not mux the DASH video and audio tracks');
    return output;
  }

  async loadHls(dl, signal) {
    const master = await fetchTextResource(dl.url, requestHeaders(dl), signal);
    let playlistUrl = master.url;
    let mediaText = master.text;
    let variants = [];

    if (master.text.includes('#EXT-X-STREAM-INF')) {
      variants = parseMasterPlaylist(master.text, playlistUrl);
      if (!variants.length) throw new Error('HLS master playlist has no variants');
      variants.sort((a, b) => b.bandwidth - a.bandwidth);
      const best = variants[0];
      const media = await fetchTextResource(best.url, requestHeaders(dl), signal);
      playlistUrl = media.url;
      mediaText = media.text;
      dl.hlsVariant = best;
    }

    const media = parseMediaPlaylist(mediaText, playlistUrl);
    if (!media.segments.length) throw new Error('HLS playlist has no segments');
    if (!media.ended) throw new Error('Live HLS streams are not supported');

    dl.size = null;
    dl.received = 0;
    dl.finalUrl = playlistUrl;
    const totalDuration = media.duration || 0;
    return {
      totalSegments: media.segments.length,
      completedSegments: 0,
      duration: totalDuration,
      init: media.init,
      segments: media.segments,
      variant: variants.length ? variants[0] : null,
      variants: variants.map((v) => ({ bandwidth: v.bandwidth, resolution: v.resolution, url: v.url })),
      outputExt: media.init ? 'mp4' : 'ts'
    };
  }

  async downloadHlsSegments(dl, playlist, dir, signal) {
    const pending = playlist.segments
      .map((seg, index) => ({ seg, index }))
      .filter(({ index }) => !fs.existsSync(path.join(dir, `hls-${String(index).padStart(5, '0')}`)));
    playlist.completedSegments = playlist.segments.length - pending.length;
    let bytes = 0;
    for (let i = 0; i < playlist.segments.length; i++) {
      try {
        bytes += (await fsp.stat(path.join(dir, `hls-${String(i).padStart(5, '0')}`))).size;
      } catch {
        /* segment not downloaded yet */
      }
    }
    dl.received = bytes;
    let cursor = 0;
    const keyCache = new Map();
    const worker = async () => {
      for (;;) {
        if (signal.aborted) throw abortError();
        const index = cursor++;
        if (index >= pending.length) return;
        const { seg, index: segmentIndex } = pending[index];
        await this.fetchHlsSegment(dl, seg, segmentIndex, dir, keyCache, signal);
        playlist.completedSegments = Math.min(
          playlist.segments.length,
          playlist.segments.length - pending.length + index + 1
        );
        try {
          bytes += (await fsp.stat(path.join(dir, `hls-${String(segmentIndex).padStart(5, '0')}`))).size;
        } catch {
          /* the segment file vanished */
        }
        dl.received = bytes;
        this.emit();
      }
    };
    const workers = Math.max(1, Math.min(dl.connections, pending.length || 1));
    const results = await Promise.allSettled(Array.from({ length: workers }, worker));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;

    playlist.completedSegments = playlist.segments.length;
    this.emit(true);
  }

  async fetchHlsSegment(dl, seg, index, dir, keyCache, signal) {
    const target = path.join(dir, `hls-${String(index).padStart(5, '0')}`);
    const temp = `${target}.part`;
    let attempt = 0;

    for (;;) {
      if (signal.aborted) throw abortError();
      try {
        await fsp.rm(temp, { force: true });
        const headers = requestHeaders(dl);
        if (seg.range) headers.range = `bytes=${seg.range.offset}-${seg.range.offset + seg.range.length - 1}`;
        const res = await fetch(seg.url, { headers, redirect: 'follow', signal });
        if (!res.ok) {
          await res.body?.cancel().catch(() => {});
          throw new Error(`HTTP ${res.status} for HLS segment ${index}`);
        }
        let buffer = Buffer.from(await res.arrayBuffer());
        await this.limiter.consume(buffer.length, signal);
        if (seg.key) buffer = await decryptHlsSegment(buffer, seg, keyCache, signal, requestHeaders(dl));
        await fsp.writeFile(temp, buffer);
        await fsp.rename(temp, target);
        return;
      } catch (err) {
        if (signal.aborted || isAbort(err)) throw err;
        attempt += 1;
        if (attempt > MAX_RETRIES) throw err;
        await delay(Math.min(8000, 500 * 2 ** attempt), undefined, { signal }).catch(() => {
          throw abortError();
        });
      }
    }
  }

  async concatHls(dl, playlist, dir) {
    const isFmp4 = Boolean(playlist.init);
    let output = path.join(dir, isFmp4 ? 'output.mp4' : 'output.ts');
    const handle = await fsp.open(output, 'w');
    try {
      if (playlist.init) {
        const initPath = path.join(dir, 'hls-init');
        if (!fs.existsSync(initPath)) {
          await this.fetchHlsInit(dl, playlist, dir);
        }
        await copyInto(handle, initPath);
      }
      for (let i = 0; i < playlist.segments.length; i++) {
        await copyInto(handle, path.join(dir, `hls-${String(i).padStart(5, '0')}`));
      }
    } finally {
      await handle.close();
    }

    if (!isFmp4 && FFMPEG_AVAILABLE) {
      const mp4 = path.join(dir, 'output-remux.mp4');
      const ok = await runFfmpeg([
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        output,
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        mp4
      ]);
      if (ok) {
        await fsp.rm(output, { force: true });
        output = mp4;
      }
    }
    return output;
  }

  async fetchHlsInit(dl, playlist, dir) {
    const init = playlist.init;
    const headers = requestHeaders(dl);
    if (init.range) headers.range = `bytes=${init.range.offset}-${init.range.offset + init.range.length - 1}`;
    const res = await fetch(init.url, { headers, redirect: 'follow' });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new Error(`HTTP ${res.status} for HLS init segment`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    await fsp.writeFile(path.join(dir, 'hls-init'), buffer);
  }

  async allocatePath(dir, name) {
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    for (let index = 0; ; index += 1) {
      const candidate = path.join(dir, index === 0 ? name : `${base} (${index})${ext}`);
      if (this.reservedPaths.has(candidate)) continue;
      let exists = true;
      try {
        await fsp.access(candidate);
      } catch {
        exists = false;
      }
      if (exists || this.reservedPaths.has(candidate)) continue;
      this.reservedPaths.add(candidate);
      return candidate;
    }
  }

  async finish(dl, tempFile) {
    const baseFolder = dl.folder || this.store.data.settings.downloadDir;
    const folder = this.store.data.settings.organizeByCategory
      ? path.join(baseFolder, CATEGORY_FOLDER[dl.category] || CATEGORY_FOLDER.other)
      : baseFolder;
    await fsp.mkdir(folder, { recursive: true });
    const tempExt = path.extname(tempFile);
    const nameExt = path.extname(dl.filename || '');
    const ext = tempExt || nameExt;
    const base = sanitizeFilename(
      path.basename(dl.filename || path.basename(tempFile, ext), nameExt) || 'download'
    );
    const target = await this.allocatePath(folder, `${base}${ext}`);
    try {
      await moveFile(tempFile, target);
    } finally {
      this.reservedPaths.delete(target);
    }
    dl.savePath = target;
    dl.filename = path.basename(target);
    dl.size = (await fsp.stat(target)).size;
    dl.received = dl.size;
    dl.category = categoryFor(dl.filename, dl.kind);
    dl.mediaKind = mediaKindFor(dl.category);
    await fsp.rm(path.join(this.tempDir, dl.id), { recursive: true, force: true });
  }

  pause(id) {
    const dl = this.store.data.downloads.find((d) => d.id === id);
    if (!dl) return;
    if (dl.status === 'downloading') {
      dl.status = 'paused';
      if (dl.kind === 'file' && dl.resumable && dl.segments?.length) {
        dl.received = dl.segments.reduce((sum, seg) => sum + (seg.downloaded || 0), 0);
      }
      this.controllers.get(id)?.abort();
    } else if (dl.status === 'queued') {
      dl.status = 'paused';
    } else {
      return;
    }
    dl.speed = 0;
    dl.eta = null;
    dl.retryAt = null;
    this.emit(true);
    this.store.save();
    this.schedule();
  }

  resume(id) {
    const dl = this.store.data.downloads.find((d) => d.id === id);
    if (!dl || !['paused', 'failed'].includes(dl.status)) return;
    dl.status = 'queued';
    dl.error = null;
    dl.attempts = 0;
    dl.retryAt = null;
    this.emit(true);
    this.store.save();
    this.schedule();
  }

  retry(id) {
    const dl = this.store.data.downloads.find((d) => d.id === id);
    if (!dl) return;
    dl.error = null;
    dl.status = 'queued';
    dl.attempts = 0;
    dl.retryAt = null;
    this.emit(true);
    this.store.save();
    this.schedule();
  }

  startNow(id) {
    const dl = this.store.data.downloads.find((d) => d.id === id);
    if (!dl || dl.status === 'downloading' || dl.status === 'completed') return;
    dl.status = 'queued';
    dl.startAt = null;
    dl.retryAt = null;
    dl.attempts = 0;
    dl.error = null;
    this.emit(true);
    this.store.save();
    this.start(dl);
  }

  setPriority(id, priority) {
    const dl = this.store.data.downloads.find((d) => d.id === id);
    if (!dl) return;
    dl.priority = normalizePriority(priority);
    this.emit(true);
    this.store.save();
    this.schedule();
  }

  async again(id) {
    const dl = this.store.data.downloads.find((d) => d.id === id);
    if (!dl) return null;
    return this.add({
      url: dl.url,
      filename: dl.filename || undefined,
      pageUrl: dl.pageUrl || undefined,
      headers: dl.headers,
      connections: dl.connections,
      priority: dl.priority,
      folder: dl.folder || undefined
    });
  }

  async computeHash(id) {
    const dl = this.store.data.downloads.find((d) => d.id === id);
    if (!dl) return null;
    if (!dl.savePath) throw new Error('The file is not ready yet');
    if (this.hashJobs.has(id)) return this.hashJobs.get(id);
    const job = this.hashFile(dl).finally(() => this.hashJobs.delete(id));
    this.hashJobs.set(id, job);
    return job;
  }

  async hashFile(dl) {
    const stat = await fsp.stat(dl.savePath);
    const mtimeMs = Math.round(stat.mtimeMs);
    if (dl.sha256 && dl.hashSize === stat.size && dl.hashMtimeMs === mtimeMs) {
      return { sha256: dl.sha256, size: stat.size, cached: true };
    }
    const hash = crypto.createHash('sha256');
    await new Promise((resolve, reject) => {
      const stream = fs.createReadStream(dl.savePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('error', reject);
      stream.on('end', resolve);
    });
    const sha256 = hash.digest('hex');
    dl.sha256 = sha256;
    dl.hashSize = stat.size;
    dl.hashMtimeMs = mtimeMs;
    this.emit(true);
    this.store.save();
    return { sha256, size: stat.size, cached: false };
  }

  remove(id, { deleteFile = false } = {}) {
    const index = this.store.data.downloads.findIndex((d) => d.id === id);
    if (index === -1) return;
    const dl = this.store.data.downloads[index];
    this.controllers.get(id)?.abort();
    this.store.data.downloads.splice(index, 1);
    fsp.rm(path.join(this.tempDir, id), { recursive: true, force: true }).catch(() => {});
    if (deleteFile && dl.savePath) fsp.rm(dl.savePath, { force: true }).catch(() => {});
    this.emit(true);
    this.store.save();
    this.schedule();
  }

  pauseAll() {
    for (const dl of this.store.data.downloads) {
      if (dl.status === 'downloading' || dl.status === 'queued') this.pause(dl.id);
    }
  }

  resumeAll() {
    for (const dl of this.store.data.downloads) {
      if (dl.status === 'paused') this.resume(dl.id);
    }
  }

  updateSettings(patch) {
    const settings = this.store.data.settings;
    if (typeof patch.downloadDir === 'string' && patch.downloadDir.trim()) {
      settings.downloadDir = patch.downloadDir.trim();
    }
    if (patch.maxConcurrent !== undefined) {
      settings.maxConcurrent = Math.max(1, Math.min(8, Number(patch.maxConcurrent) || 3));
    }
    if (patch.connections !== undefined) {
      settings.connections = Math.max(1, Math.min(32, Number(patch.connections) || 8));
    }
    if (patch.speedLimit !== undefined) {
      const limit = Number(patch.speedLimit);
      settings.speedLimit = Number.isFinite(limit) && limit > 0 ? Math.min(limit, 1024 * 1024 * 1024) : 0;
      this.limiter.reset();
    }
    if (patch.autoRetry !== undefined) {
      settings.autoRetry = Math.max(0, Math.min(5, Number(patch.autoRetry) || 0));
    }
    if (patch.organizeByCategory !== undefined) {
      settings.organizeByCategory = Boolean(patch.organizeByCategory);
    }
    for (const key of ['clipboardWatch', 'notifications', 'minimizeToTray', 'launchAtLogin']) {
      if (patch[key] !== undefined) settings[key] = Boolean(patch[key]);
    }
    if (patch.theme === 'dark' || patch.theme === 'light') settings.theme = patch.theme;
    this.emit(true);
    this.store.save();
    this.schedule();
  }
}

function splitSegments(size, count) {
  const base = Math.floor(size / count);
  const remainder = size % count;
  const parts = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const length = base + (i < remainder ? 1 : 0);
    if (length <= 0) continue;
    parts.push({ index: parts.length, start: offset, end: offset + length - 1, downloaded: 0 });
    offset += length;
  }
  return parts;
}

function streamName(url) {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || 'video');
    return name.replace(/\.(m3u8|mpd)$/i, '') || 'video';
  } catch {
    return 'video';
  }
}

function dashFileName(key, index) {
  return `${key}-${String(index).padStart(6, '0')}`;
}

async function fetchTextResource(url, headers, signal) {
  const res = await fetch(url, { headers, redirect: 'follow', signal });
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new Error(`HTTP ${res.status}`);
  }
  return { text: await res.text(), url: res.url || url };
}

async function decryptHlsSegment(buffer, seg, keyCache, signal, headers = {}) {
  let key = keyCache.get(seg.key.url);
  if (!key) {
    const res = await fetch(seg.key.url, { headers, signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for HLS key`);
    key = Buffer.from(await res.arrayBuffer());
    if (key.length !== 16) throw new Error('Invalid HLS AES-128 key');
    keyCache.set(seg.key.url, key);
  }
  let iv;
  if (seg.key.iv) {
    iv = Buffer.from(seg.key.iv.replace(/^0x/i, ''), 'hex');
  } else {
    iv = Buffer.alloc(16);
    iv.writeBigUInt64BE(BigInt(seg.seq || 0), 8);
  }
  if (iv.length !== 16) throw new Error('Invalid HLS IV');
  const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
  try {
    return Buffer.concat([decipher.update(buffer), decipher.final()]);
  } catch {
    const fallback = crypto.createDecipheriv('aes-128-cbc', key, iv);
    fallback.setAutoPadding(false);
    return Buffer.concat([fallback.update(buffer), fallback.final()]);
  }
}

function runFfmpeg(args) {
  return new Promise((resolve) => {
    const child = spawn(FFMPEG, args, { windowsHide: true, stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
    setTimeout(() => {
      child.kill();
      resolve(false);
    }, 10 * 60 * 1000).unref?.();
  });
}

function finishRecord(dl) {
  dl.status = 'completed';
  dl.completedAt = Date.now();
  dl.speed = 0;
  dl.eta = 0;
  if (dl.kind === 'file') dl.received = dl.size || dl.received;
  dl.error = null;
}

module.exports = {
  DownloadEngine,
  validateUrl,
  sanitizeFilename,
  categoryFor,
  isHlsUrl,
  isDashUrl,
  FFMPEG_AVAILABLE,
  cleanHeaders
};
