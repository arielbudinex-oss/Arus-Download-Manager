'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const PAYLOAD = Buffer.alloc(3 * 1024 * 1024 + 9137);
{
  let seed = 0x2026_116;
  for (let i = 0; i < PAYLOAD.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    PAYLOAD[i] = seed & 0xff;
  }
}

const HLS_KEY = Buffer.from('0123456789abcdef');
const HLS_SEGMENTS = [
  Buffer.from('arus hls segment one, decrypted bytes.\n'),
  Buffer.from('arus hls segment two, decrypted bytes.\n'),
  Buffer.from('arus hls segment three, decrypted bytes.\n')
];
const HLS_PAYLOAD = Buffer.concat(HLS_SEGMENTS);

const DASH_INIT = Buffer.from('arus dash initialization segment\n');
const DASH_SEGMENTS = [
  Buffer.from('arus dash video segment one\n'),
  Buffer.from('arus dash video segment two\n'),
  Buffer.from('arus dash video segment three\n')
];
const DASH_PAYLOAD = Buffer.concat([DASH_INIT, ...DASH_SEGMENTS]);

const DASH_AUDIO_INIT = Buffer.from('arus dash audio init\n');
const DASH_AUDIO_SEGMENTS = [
  Buffer.from('arus dash audio one\n'),
  Buffer.from('arus dash audio two\n')
];
const DASH_AUDIO_PAYLOAD = Buffer.concat([DASH_AUDIO_INIT, ...DASH_AUDIO_SEGMENTS]);

const DASH_LIST_INIT = Buffer.from('arus-dash-list-init');
const DASH_LIST_SEGMENTS = [
  Buffer.from('arus-dash-list-0000'),
  Buffer.from('arus-dash-list-0001')
];
const DASH_LIST_PAYLOAD = Buffer.concat([DASH_LIST_INIT, ...DASH_LIST_SEGMENTS]);

const DASH_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT12S" minBufferTime="PT2S" profiles="urn:mpeg:dash:profile:isoff-live:2011">
  <Period id="1" start="PT0S" duration="PT12S">
    <AdaptationSet mimeType="video/mp4" segmentAlignment="true" startWithSAP="1">
      <Representation id="v1" bandwidth="1200000" width="1280" height="720" codecs="avc1.4d401f">
        <SegmentTemplate timescale="1000" duration="4000" startNumber="1" initialization="$RepresentationID$-init.mp4" media="$RepresentationID$-$Number%03d$.m4s" />
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

const DASH_SEPARATE_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT8S">
  <Period duration="PT8S">
    <AdaptationSet mimeType="video/mp4">
      <Representation id="video" bandwidth="900000" width="960" height="540" codecs="avc1.4d401f">
        <SegmentTemplate timescale="1000" duration="4000" startNumber="1" initialization="$RepresentationID$-init.mp4" media="$RepresentationID$-$Number$.m4s" />
      </Representation>
    </AdaptationSet>
    <AdaptationSet mimeType="audio/mp4" lang="en">
      <Representation id="audio" bandwidth="128000" codecs="mp4a.40.2">
        <SegmentTemplate timescale="1000" duration="4000" startNumber="1" initialization="$RepresentationID$-init.mp4" media="$RepresentationID$-$Number$.m4s" />
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

const DASH_TIMELINE_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT12S">
  <Period duration="PT12S">
    <AdaptationSet mimeType="video/mp4">
      <Representation id="v1" bandwidth="700000" width="854" height="480" codecs="avc1.4d401e">
        <SegmentTemplate timescale="1000" initialization="$RepresentationID$-init.mp4" media="$RepresentationID$-$Time$.m4s">
          <SegmentTimeline>
            <S t="0" d="4000" r="2" />
          </SegmentTimeline>
        </SegmentTemplate>
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

const DASH_AUDIO_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT8S">
  <Period duration="PT8S">
    <AdaptationSet mimeType="audio/mp4" lang="en">
      <Representation id="a1" bandwidth="128000" codecs="mp4a.40.2" audioSamplingRate="48000">
        <SegmentTemplate timescale="1000" duration="4000" startNumber="1" initialization="$RepresentationID$-init.mp4" media="$RepresentationID$-$Number$.m4s" />
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

const DASH_DRM_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT4S">
  <Period duration="PT4S">
    <AdaptationSet mimeType="video/mp4">
      <ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc" />
      <Representation id="v1" bandwidth="500000" width="640" height="360" codecs="avc1.4d401e">
        <SegmentTemplate timescale="1000" duration="4000" startNumber="1" initialization="$RepresentationID$-init.mp4" media="$RepresentationID$-$Number$.m4s" />
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

const DASH_LIVE_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="dynamic" minimumUpdatePeriod="PT2S" availabilityStartTime="2026-01-01T00:00:00Z">
  <Period start="PT0S">
    <AdaptationSet mimeType="video/mp4">
      <Representation id="v1" bandwidth="500000" width="640" height="360" codecs="avc1.4d401e">
        <SegmentTemplate timescale="1000" duration="4000" startNumber="1" initialization="$RepresentationID$-init.mp4" media="$RepresentationID$-$Number$.m4s" />
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

const DASH_LIST_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT8S">
  <Period duration="PT8S">
    <AdaptationSet mimeType="video/mp4">
      <Representation id="v1" bandwidth="500000" width="640" height="360" codecs="avc1.4d401e">
        <BaseURL>combined.bin</BaseURL>
        <SegmentList timescale="1000" duration="4000">
          <Initialization sourceURL="combined.bin" range="0-${DASH_LIST_INIT.length - 1}" />
          <SegmentURL media="combined.bin" mediaRange="${DASH_LIST_INIT.length}-${DASH_LIST_INIT.length + DASH_LIST_SEGMENTS[0].length - 1}" />
          <SegmentURL media="combined.bin" mediaRange="${DASH_LIST_INIT.length + DASH_LIST_SEGMENTS[0].length}-${DASH_LIST_PAYLOAD.length - 1}" />
        </SegmentList>
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

function encryptSegment(buffer, sequence) {
  const iv = Buffer.alloc(16);
  iv.writeBigUInt64BE(BigInt(sequence), 8);
  const cipher = crypto.createCipheriv('aes-128-cbc', HLS_KEY, iv);
  return Buffer.concat([cipher.update(buffer), cipher.final()]);
}

const MEDIA_PLAYLIST = [
  '#EXTM3U',
  '#EXT-X-VERSION:3',
  '#EXT-X-TARGETDURATION:4',
  '#EXT-X-MEDIA-SEQUENCE:0',
  '#EXT-X-KEY:METHOD=AES-128,URI="/hls/key.bin"',
  ...HLS_SEGMENTS.flatMap((_, i) => [`#EXTINF:4.0,`, `seg-${i}.ts`]),
  '#EXT-X-ENDLIST',
  ''
].join('\n');

const MASTER_PLAYLIST = [
  '#EXTM3U',
  '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360',
  'low.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=2400000,RESOLUTION=1280x720',
  'high.m3u8',
  ''
].join('\n');

const HTML_PAGE = `<!doctype html>
<html><head>
<meta property="og:video" content="/media/trailer.mp4?token=abc">
<script>window.__DATA__ = {"streamUrl":"/stream/live.m3u8","src":"/media/from-json.mp4","contentUrl":"https:\\/\\/cdn.example.com\\/escaped.mp4"};</script>
</head><body>
<video src="/media/movie.mp4" controls></video>
<video><source src="/media/clip.webm" type="video/webm"></video>
<a href="/hls/master.m3u8">playlist</a>
<a href="/dash/manifest.mpd">dash</a>
<a href="/files/payload.bin">not media</a>
</body></html>`;

function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!match) return null;
  const start = match[1] === '' ? size - Number(match[2]) : Number(match[1]);
  const end = match[2] === '' || match[1] === '' ? size - 1 : Number(match[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

function createFixtureServer() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = url.pathname;

    if (pathname === '/hls/master.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end(MASTER_PLAYLIST);
      return;
    }
    if (pathname === '/hls/high.m3u8' || pathname === '/hls/low.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end(MEDIA_PLAYLIST);
      return;
    }
    if (pathname === '/hls/key.bin') {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      res.end(HLS_KEY);
      return;
    }
    const segmentMatch = /^\/hls\/seg-(\d+)\.ts$/.exec(pathname);
    if (segmentMatch) {
      const index = Number(segmentMatch[1]);
      const encrypted = encryptSegment(HLS_SEGMENTS[index], index);
      res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Content-Length': encrypted.length });
      res.end(encrypted);
      return;
    }
    if (pathname === '/stream/live.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end(MEDIA_PLAYLIST);
      return;
    }

    const dashManifests = {
      '/dash/manifest.mpd': DASH_MANIFEST,
      '/dash/separate.mpd': DASH_SEPARATE_MANIFEST,
      '/dash/timeline.mpd': DASH_TIMELINE_MANIFEST,
      '/dash/audio.mpd': DASH_AUDIO_MANIFEST,
      '/dash/drm.mpd': DASH_DRM_MANIFEST,
      '/dash/live.mpd': DASH_LIVE_MANIFEST,
      '/dash/segmentlist.mpd': DASH_LIST_MANIFEST
    };
    if (dashManifests[pathname]) {
      res.writeHead(200, { 'Content-Type': 'application/dash+xml' });
      res.end(dashManifests[pathname]);
      return;
    }
    if (pathname === '/dash/v1-init.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': DASH_INIT.length });
      res.end(DASH_INIT);
      return;
    }
    const dashSegmentMatch = /^\/dash\/v1-(\d+)\.m4s$/.exec(pathname);
    if (dashSegmentMatch) {
      const value = Number(dashSegmentMatch[1]);
      const index = value >= 4000 ? value / 4000 : value - 1;
      const segment = DASH_SEGMENTS[index];
      if (segment) {
        res.writeHead(200, { 'Content-Type': 'video/iso.segment', 'Content-Length': segment.length });
        res.end(segment);
        return;
      }
    }
    if (pathname === '/dash/a1-init.mp4') {
      res.writeHead(200, { 'Content-Type': 'audio/mp4', 'Content-Length': DASH_AUDIO_INIT.length });
      res.end(DASH_AUDIO_INIT);
      return;
    }
    const dashAudioMatch = /^\/dash\/a1-(\d+)\.m4s$/.exec(pathname);
    if (dashAudioMatch) {
      const segment = DASH_AUDIO_SEGMENTS[Number(dashAudioMatch[1]) - 1];
      if (segment) {
        res.writeHead(200, { 'Content-Type': 'audio/iso.segment', 'Content-Length': segment.length });
        res.end(segment);
        return;
      }
    }
    if (pathname === '/dash/combined.bin') {
      const range = parseRange(req.headers.range, DASH_LIST_PAYLOAD.length);
      if (!range) {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': DASH_LIST_PAYLOAD.length,
          'Accept-Ranges': 'bytes'
        });
        res.end(req.method === 'HEAD' ? undefined : DASH_LIST_PAYLOAD);
        return;
      }
      const chunk = DASH_LIST_PAYLOAD.subarray(range.start, range.end + 1);
      res.writeHead(206, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': chunk.length,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${range.start}-${range.end}/${DASH_LIST_PAYLOAD.length}`
      });
      res.end(chunk);
      return;
    }

    if (pathname === '/page.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(HTML_PAGE);
      return;
    }

    if (pathname === '/files/no-range.bin') {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': PAYLOAD.length
      });
      res.end(req.method === 'HEAD' ? undefined : PAYLOAD);
      return;
    }

    if (pathname === '/files/payload.bin') {
      if (req.method === 'HEAD') {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': PAYLOAD.length,
          'Accept-Ranges': 'bytes'
        });
        res.end();
        return;
      }
      const range = parseRange(req.headers.range, PAYLOAD.length);
      if (!range) {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': PAYLOAD.length,
          'Accept-Ranges': 'bytes'
        });
        res.end(PAYLOAD);
        return;
      }
      const chunk = PAYLOAD.subarray(range.start, range.end + 1);
      res.writeHead(206, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': chunk.length,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${range.start}-${range.end}/${PAYLOAD.length}`
      });
      if (url.searchParams.has('slow')) {
        const step = 32 * 1024;
        for (let offset = 0; offset < chunk.length; offset += step) {
          if (res.destroyed || res.writableEnded) return;
          res.write(chunk.subarray(offset, offset + step));
          await delay(35);
        }
        res.end();
        return;
      }
      res.end(chunk);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${port}`,
        payload: PAYLOAD,
        hlsPayload: HLS_PAYLOAD,
        hlsSegments: HLS_SEGMENTS.length,
        dashPayload: DASH_PAYLOAD,
        dashAudioPayload: DASH_AUDIO_PAYLOAD,
        dashListPayload: DASH_LIST_PAYLOAD,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          })
      });
    });
  });
}

module.exports = { createFixtureServer, PAYLOAD, HLS_PAYLOAD, HLS_SEGMENTS, HTML_PAGE };

if (require.main === module) {
  createFixtureServer().then((fixture) => {
    console.log(`fixture server: ${fixture.url}`);
    console.log(`  ${fixture.url}/files/payload.bin`);
    console.log(`  ${fixture.url}/hls/master.m3u8`);
    console.log(`  ${fixture.url}/page.html`);
  });
}
