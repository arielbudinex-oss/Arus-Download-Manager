'use strict';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Arus/1.0';

const VIDEO_EXT = new Set(['mp4', 'webm', 'mkv', 'mov', 'm4v', 'avi', 'ts', 'flv', 'wmv', 'mpg', 'mpeg']);
const AUDIO_EXT = new Set(['mp3', 'm4a', 'aac', 'flac', 'ogg', 'wav', 'opus', 'wma']);
const MEDIA_RE = /\.(mp4|webm|mkv|mov|m4v|avi|ts|flv|wmv|mpg|mpeg|mp3|m4a|aac|flac|ogg|wav|opus|wma|m3u8|mpd)(?:[?#]|$)/i;

function decodeEntities(value) {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2f;/gi, '/');
}

function cleanUrl(value) {
  let out = decodeEntities(String(value || '').trim());
  out = out.replace(/\\\//g, '/').replace(/^['"]|['"]$/g, '');
  return out;
}

function extensionOf(url) {
  try {
    const name = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
    return (name.split('.').pop() || '').toLowerCase();
  } catch {
    return '';
  }
}

function describe(url) {
  const ext = extensionOf(url);
  if (ext === 'm3u8') return { kind: 'hls', media: 'video', supported: true, label: 'HLS stream' };
  if (ext === 'mpd') return { kind: 'dash', media: 'video', supported: true, label: 'DASH stream' };
  if (VIDEO_EXT.has(ext)) return { kind: 'file', media: 'video', supported: true, label: 'Video file' };
  if (AUDIO_EXT.has(ext)) return { kind: 'file', media: 'audio', supported: true, label: 'Audio file' };
  if (MEDIA_RE.test(url)) return { kind: 'file', media: 'video', supported: true, label: 'Media file' };
  return null;
}

function qualityOf(url) {
  const match = /(2160p|1440p|1080p|720p|480p|360p|240p)|\b(4k|uhd|hd)\b/i.exec(url);
  return match ? match[0] : null;
}

function nameOf(url) {
  try {
    const parsed = new URL(url);
    const base = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || '');
    return base || parsed.hostname;
  } catch {
    return url;
  }
}

async function scanPage(pageUrl, { timeout = 20000 } = {}) {
  let parsed;
  try {
    parsed = new URL(pageUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported');
  }

  const res = await fetch(parsed.toString(), {
    headers: {
      'user-agent': USER_AGENT,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.8'
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout)
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new Error(`HTTP ${res.status}`);
  }

  const finalUrl = res.url || parsed.toString();
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const candidates = [];
  const seen = new Set();

  const add = (raw, source) => {
    const cleaned = cleanUrl(raw);
    if (!cleaned) return;
    let absolute;
    try {
      absolute = new URL(cleaned, finalUrl).toString();
    } catch {
      return;
    }
    if (!/^https?:/i.test(absolute)) return;
    const info = describe(absolute);
    if (!info) return;
    const key = absolute.split('#')[0];
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({
      url: key,
      kind: info.kind,
      media: info.media,
      supported: info.supported,
      label: info.label,
      name: nameOf(key),
      quality: qualityOf(key),
      source
    });
  };

  const directExt = extensionOf(finalUrl);
  if (directExt === 'm3u8' || directExt === 'mpd') {
    add(finalUrl, 'direct');
    return { pageUrl: finalUrl, candidates };
  }

  if (!contentType.includes('html') && !contentType.includes('xml')) {
    add(finalUrl, 'direct');
    return { pageUrl: finalUrl, candidates };
  }

  const html = (await res.text()).slice(0, 4_000_000);

  for (const match of html.matchAll(/<(?:video|audio|source)\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    add(match[1], match[0].startsWith('<source') ? 'source-tag' : 'media-tag');
  }

  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/(og:video|og:audio|twitter:player:stream)/i.test(tag)) continue;
    const content = /\bcontent\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (content) add(content[1], 'meta');
  }

  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)) {
    if (MEDIA_RE.test(match[1])) add(match[1], 'link');
  }

  for (const match of html.matchAll(/https?:\/\/[^\s"'<>\\]+/gi)) {
    if (MEDIA_RE.test(match[0])) add(match[0], 'markup');
  }

  for (const match of html.matchAll(/https?:\\\/\\\/[^\s"'<>]+/gi)) {
    if (MEDIA_RE.test(match[0])) add(match[0], 'script');
  }

  for (const match of html.matchAll(
    /"(?:contentUrl|contentURL|streamUrl|stream_url|videoUrl|video_url|hlsUrl|hls_url|dashUrl|dash_url|mpdUrl|mpd_url|src)"\s*:\s*"([^"]+)"/gi
  )) {
    add(match[1], 'json');
  }

  return { pageUrl: finalUrl, candidates: candidates.slice(0, 120) };
}

module.exports = { scanPage, describe, decodeEntities };
