'use strict';

const MAX_SEGMENTS = 20000;

function decodeXml(value) {
  return String(value || '').replace(/&(?:(#\d+)|(#x[0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (match, dec, hex, name) => {
    if (dec) {
      const code = Number(dec.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (hex) {
      const code = Number.parseInt(hex.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name.toLowerCase()];
  });
}

function localName(name) {
  const index = String(name || '').indexOf(':');
  return index === -1 ? String(name || '') : String(name).slice(index + 1);
}

function parseXml(text) {
  const root = { name: '#document', local: '#document', attrs: {}, children: [], text: '' };
  const stack = [root];
  const tagRe =
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\s*(\/?)\s*([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let last = 0;
  let match;

  const addText = (value) => {
    if (!value || stack.length < 2) return;
    stack[stack.length - 1].text += decodeXml(value);
  };

  while ((match = tagRe.exec(text))) {
    addText(text.slice(last, match.index));
    last = tagRe.lastIndex;
    const [token, closing, name, attrText, selfClosing] = match;
    if (!name) continue;
    if (closing) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].name === name || stack[i].local === localName(name)) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const attrs = {};
    if (attrText) {
      const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let attr;
      while ((attr = attrRe.exec(attrText))) {
        attrs[attr[1]] = decodeXml(attr[2] !== undefined ? attr[2] : attr[3]);
      }
    }
    const node = { name, local: localName(name), attrs, children: [], text: '' };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) stack.push(node);
  }
  addText(text.slice(last));
  return root;
}

function childrenBy(node, name) {
  return node ? node.children.filter((child) => child.local === name) : [];
}

function firstChild(node, name) {
  return childrenBy(node, name)[0] || null;
}

function textOf(node) {
  return node ? node.text.trim() : '';
}

function resolveUrl(ref, base) {
  try {
    return new URL(ref, base).toString();
  } catch {
    return ref;
  }
}

function parseIsoDuration(value) {
  const match =
    /^P(?:([\d.]+)Y)?(?:([\d.]+)M)?(?:([\d.]+)D)?(?:T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?)?$/.exec(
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

function positiveInt(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function rangeFrom(value) {
  const match = /^(\d+)-(\d+)$/.exec(String(value || '').trim());
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return { offset: start, length: end - start + 1 };
}

function hasProtection(node) {
  return childrenBy(node, 'ContentProtection').length > 0;
}

function applyBase(node, base) {
  const element = firstChild(node, 'BaseURL');
  const value = textOf(element);
  return value ? resolveUrl(value, base) : base;
}

function fillTemplate(template, values) {
  return String(template)
    .replace(/\$(RepresentationID|Bandwidth|Number|Time|ID)(?:%0?(\d+)d)?\$/g, (match, key, width) => {
      const value = values[key];
      if (value === undefined || value === null) return match;
      return width ? String(value).padStart(Number(width), '0') : String(value);
    })
    .replace(/\$\$/g, '$');
}

function collect(nodes, name) {
  const out = [];
  for (const node of nodes) out.push(...childrenBy(node, name));
  return out;
}

function templateInfo(nodes) {
  const templates = collect(nodes, 'SegmentTemplate');
  if (!templates.length) return null;
  const attrs = {};
  let timeline = null;
  for (const template of templates) {
    Object.assign(attrs, template.attrs);
    const candidate = firstChild(template, 'SegmentTimeline');
    if (candidate) timeline = candidate;
  }
  return { attrs, timeline };
}

function timelineEntries(timeline, timescale, periodDuration) {
  const entries = [];
  let cursor = 0;
  for (const point of childrenBy(timeline, 'S')) {
    const duration = Number(point.attrs.d);
    if (!Number.isFinite(duration) || duration <= 0) continue;
    let time = point.attrs.t !== undefined ? Number(point.attrs.t) : cursor;
    if (!Number.isFinite(time)) time = cursor;
    let repeat = point.attrs.r !== undefined ? Number(point.attrs.r) : 0;
    if (!Number.isFinite(repeat)) repeat = 0;
    if (repeat < 0) {
      repeat =
        periodDuration > 0
          ? Math.max(0, Math.ceil((periodDuration * timescale - time) / duration) - 1)
          : 0;
    }
    for (let index = 0; index <= repeat; index += 1) {
      entries.push({ time, duration: duration / timescale });
      time += duration;
      if (entries.length > MAX_SEGMENTS) throw new Error('DASH manifest has too many segments');
    }
    cursor = time;
  }
  return entries;
}

function templateTrack(template, rep, repBase, periodDuration) {
  const attrs = template.attrs;
  if (!attrs.media) return null;
  const timescale = positiveInt(attrs.timescale, 1);
  const startNumber = Number.isFinite(Number(attrs.startNumber)) ? Number(attrs.startNumber) : 1;
  const durationUnits = Number(attrs.duration) || 0;
  let entries = [];

  if (template.timeline) {
    entries = timelineEntries(template.timeline, timescale, periodDuration);
  } else if (durationUnits > 0) {
    let count = 0;
    if (periodDuration > 0) {
      count = Math.ceil((periodDuration * timescale) / durationUnits - 1e-7);
    } else if (attrs.endNumber !== undefined) {
      count = Number(attrs.endNumber) - startNumber + 1;
    }
    count = Math.max(0, Math.min(MAX_SEGMENTS, count));
    for (let index = 0; index < count; index += 1) {
      entries.push({ time: index * durationUnits, duration: durationUnits / timescale });
    }
  }
  if (!entries.length) return null;

  const values = {
    RepresentationID: rep.id,
    ID: rep.id,
    Bandwidth: rep.bandwidth,
    Number: startNumber,
    Time: entries[0].time
  };
  const init = attrs.initialization
    ? { url: resolveUrl(fillTemplate(attrs.initialization, values), repBase), range: null }
    : null;
  const segments = entries.map((entry, index) => ({
    url: resolveUrl(
      fillTemplate(attrs.media, {
        ...values,
        Number: startNumber + index,
        Time: entry.time
      }),
      repBase
    ),
    range: null,
    duration: entry.duration
  }));
  return { init, segments, single: false };
}

function segmentListTrack(nodes, repBase) {
  const lists = collect(nodes, 'SegmentList');
  if (!lists.length) return null;
  const attrs = Object.assign({}, ...lists.map((list) => list.attrs));
  let init = null;
  for (const list of lists) {
    const element = firstChild(list, 'Initialization');
    if (element && element.attrs.sourceURL) {
      init = {
        url: resolveUrl(element.attrs.sourceURL, repBase),
        range: rangeFrom(element.attrs.range)
      };
    }
  }
  const urls = childrenBy(lists[lists.length - 1], 'SegmentURL');
  if (!urls.length) return null;
  const timescale = positiveInt(attrs.timescale, 1);
  const fallbackDuration = Number(attrs.duration) > 0 ? Number(attrs.duration) / timescale : 0;
  let timeline = null;
  for (const list of lists) {
    const candidate = firstChild(list, 'SegmentTimeline');
    if (candidate) timeline = candidate;
  }
  const durations = timeline ? timelineEntries(timeline, timescale, 0) : [];
  const segments = urls
    .filter((item) => item.attrs.media)
    .map((item, index) => ({
      url: resolveUrl(item.attrs.media, repBase),
      range: rangeFrom(item.attrs.mediaRange),
      duration: durations[index]?.duration || fallbackDuration
    }));
  if (!segments.length) return null;
  return { init, segments, single: false };
}

function segmentBaseTrack(rep, repBase) {
  if (!firstChild(rep, 'BaseURL')) return null;
  try {
    if (new URL(repBase).pathname.endsWith('/')) return null;
  } catch {
    return null;
  }
  return {
    init: null,
    segments: [{ url: repBase, range: null, duration: 0 }],
    single: true
  };
}

function mediaType(rep, adaptation) {
  const mime = String(rep.attrs.mimeType || adaptation.attrs.mimeType || '').toLowerCase();
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  const contentType = String(rep.attrs.contentType || adaptation.attrs.contentType || '').toLowerCase();
  if (contentType === 'video' || contentType === 'audio') return contentType;
  const codecs = String(rep.attrs.codecs || adaptation.attrs.codecs || '').toLowerCase();
  if (/^(avc|hev|hvc|av01|vp0?8|vp0?9|dvh)/.test(codecs)) return 'video';
  if (/^(mp4a|ac-3|ec-3|opus|vorbis|flac|dts)/.test(codecs)) return 'audio';
  return null;
}

function bestTrack(tracks) {
  return [...tracks].sort(
    (a, b) =>
      b.bandwidth - a.bandwidth ||
      (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0)
  )[0] || null;
}

function buildTrack(rep, adaptation, period, periodBase, periodDuration, inheritedDrm) {
  const type = mediaType(rep, adaptation);
  if (!type) return { type: null, track: null };
  const repBase = applyBase(rep, applyBase(adaptation, periodBase));
  const nodes = [period, adaptation, rep];
  const id = rep.attrs.id || `${type}-${rep.attrs.bandwidth || 'source'}`;
  const bandwidth = Number(rep.attrs.bandwidth) || 0;
  const drm = inheritedDrm || hasProtection(adaptation) || hasProtection(rep);
  const context = {
    id,
    bandwidth,
    type,
    drm
  };

  let built = null;
  const template = templateInfo(nodes);
  if (template) built = templateTrack(template, context, repBase, periodDuration);
  if (!built) built = segmentListTrack(nodes, repBase);
  if (!built) built = segmentBaseTrack(rep, repBase);
  if (!built) return { type, track: null };

  const width = Number(rep.attrs.width) || Number(adaptation.attrs.width) || 0;
  const height = Number(rep.attrs.height) || Number(adaptation.attrs.height) || 0;
  const duration = built.segments.reduce((sum, segment) => sum + (segment.duration || 0), 0);
  return {
    type,
    track: {
      id,
      type,
      bandwidth,
      codecs: rep.attrs.codecs || adaptation.attrs.codecs || null,
      lang: adaptation.attrs.lang || null,
      width: width || null,
      height: height || null,
      resolution: width && height ? `${width}x${height}` : null,
      init: built.init,
      segments: built.segments,
      single: Boolean(built.single),
      duration,
      drm
    }
  };
}

function parseDashManifest(text, manifestUrl) {
  const document = parseXml(text);
  const root = document.children.find((child) => child.local === 'MPD');
  if (!root) throw new Error('DASH manifest is missing the MPD element');
  if (String(root.attrs.type || '').toLowerCase() === 'dynamic') {
    throw new Error('Live DASH streams are not supported');
  }

  const periods = childrenBy(root, 'Period');
  if (!periods.length) throw new Error('DASH manifest has no periods');
  const playable = periods.filter((period) => childrenBy(period, 'AdaptationSet').length);
  if (playable.length > 1) throw new Error('Multi-period DASH manifests are not supported');
  const period = playable[0] || periods[0];

  const totalDuration = parseIsoDuration(root.attrs.mediaPresentationDuration);
  const periodStart = parseIsoDuration(period.attrs.start);
  const periodDuration =
    parseIsoDuration(period.attrs.duration) ||
    (totalDuration > 0 ? Math.max(0, totalDuration - periodStart) : 0);

  const mpdBase = applyBase(root, manifestUrl);
  const periodBase = applyBase(period, mpdBase);
  const inheritedDrm = hasProtection(root) || hasProtection(period);

  const videos = [];
  const audios = [];
  let sawVideo = false;
  let sawAudio = false;
  let videoDrm = false;
  let audioDrm = false;
  let parseFailure = null;

  for (const adaptation of childrenBy(period, 'AdaptationSet')) {
    for (const rep of childrenBy(adaptation, 'Representation')) {
      let result;
      try {
        result = buildTrack(rep, adaptation, period, periodBase, periodDuration, inheritedDrm);
      } catch (err) {
        parseFailure = err;
        continue;
      }
      if (!result.type) continue;
      if (result.type === 'video') {
        sawVideo = true;
        if (result.track?.drm || inheritedDrm || hasProtection(adaptation)) videoDrm = true;
        if (result.track) videos.push(result.track);
      } else {
        sawAudio = true;
        if (result.track?.drm || inheritedDrm || hasProtection(adaptation)) audioDrm = true;
        if (result.track) audios.push(result.track);
      }
    }
  }

  const clearVideos = videos.filter((track) => !track.drm);
  const clearAudios = audios.filter((track) => !track.drm);
  const video = bestTrack(clearVideos);
  const audio = bestTrack(clearAudios);

  if (sawVideo && !video) {
    if (videoDrm) throw new Error('DRM-protected DASH streams are not supported');
    throw new Error(`DASH video track could not be parsed${parseFailure ? `: ${parseFailure.message}` : ''}`);
  }
  if (sawAudio && !audio) {
    if (audioDrm) throw new Error('DRM-protected DASH streams are not supported');
    throw new Error(`DASH audio track could not be parsed${parseFailure ? `: ${parseFailure.message}` : ''}`);
  }
  if (!video && !audio) throw new Error('DASH manifest has no playable tracks');

  return {
    duration: periodDuration || video?.duration || audio?.duration || 0,
    outputExt: video ? 'mp4' : 'm4a',
    needsMux: Boolean(video && audio),
    video,
    audio,
    variants: [...clearVideos]
      .sort((a, b) => b.bandwidth - a.bandwidth)
      .slice(0, 8)
      .map((track) => ({
        bandwidth: track.bandwidth,
        resolution: track.resolution,
        codecs: track.codecs,
        id: track.id
      }))
  };
}

module.exports = { parseDashManifest, parseXml, parseIsoDuration, resolveUrl };
