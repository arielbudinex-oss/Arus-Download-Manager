import * as THREE from 'three';
import { RectAreaLightUniformsLib } from './vendor/RectAreaLightUniformsLib.js';

const DEG = Math.PI / 180;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const MODEL = {
  width: 3.126,
  depth: 2.062,
  baseHeight: 0.108,
  lidHeight: 0.042,
  cornerRadius: 0.115,
  hingeInset: 0.012,
  hingeLift: 0.016,
  glassInset: 0.01,
  bezel: 0.046
};

const KEY = { width: 2.76, depth: 1.15, back: 0.12, inset: 0.02, radius: 0.055 };
const UNIT = 2.72 / 14.5;

const THEME_NIGHT = { environment: 0.5, light: 1, streaks: 1, shadow: 0 };
const THEME_DAY = { environment: 0.85, light: 0.3, streaks: 0.9, shadow: 0.42 };

// Reference screen average is a warm sunrise; our wallpaper is a darker blue,
// so the spill needs a gain to land on the reference deck luminance.
const LIGHT_GAIN = 2.6;

const NIGHT_FINISH = {
  body: 1711135, pad: 1645342, keys: 657932, well: 197380,
  legend: 0xffffff, legendOpacity: 0.3, roughness: 0.5, glare: 0.35, sheen: 1, mirror: 1
};
const DAY_FINISH = {
  body: 0xb3b7bd, pad: 0xbcc0c5, keys: 0xc6cacf, well: 0x7c8288,
  legend: 0x23282a, legendOpacity: 0.72, roughness: 0.4, glare: 0.08, sheen: 0.55, mirror: 0.3
};

const FONT = '"Geist", "Segoe UI", system-ui, sans-serif';

function characters(str) {
  return Array.from(str, (ch) => [1, ch]);
}

const ROWS = [
  [[1.5, 'esc'], ...Array.from({ length: 12 }, (_, i) => [1, `F${i + 1}`]), [1, '']],
  [...characters('`1234567890-='), [1.5, 'delete']],
  [[1.5, 'tab'], ...characters('QWERTYUIOP[]\\')],
  [[1.75, 'caps lock'], ...characters("ASDFGHJKL;'"), [1.75, 'return']],
  [[2.25, 'shift'], ...characters('ZXCVBNM,./'), [2.25, 'shift']],
  [[1, 'fn'], [1, 'control'], [1, 'option'], [1.25, 'command'], [5, ''], [1.25, 'command'], [1, 'option']]
];

const ARROW_ROTATION = { left: Math.PI, up: -Math.PI / 2, down: Math.PI / 2, right: 0 };

const STREAK_VERT = `
attribute vec4 aSeed;
uniform float uTravel;
uniform float uLength;
uniform float uSize;
uniform float uTime;
uniform vec2 uAxis;
uniform vec2 uResolution;
varying vec2 vLocal;
varying float vSpan;
varying float vRadius;
varying float vFade;
varying float vTone;

const float NEAR = 1.6;
const float RANGE = 58.0;

void main() {
  float pace = 0.6 + aSeed.w * 0.8;
  float depth = NEAR + mod(aSeed.z * RANGE + uTravel * pace, RANGE);
  float trail = max(depth - uLength * pace, NEAR * 0.6);
  vec4 clipHead =
    projectionMatrix * vec4(aSeed.xy + uAxis * depth, -depth, 1.0);
  vec4 clipTail =
    projectionMatrix * vec4(aSeed.xy + uAxis * trail, -trail, 1.0);
  vec3 ndcHead = clipHead.xyz / clipHead.w;
  vec3 ndcTail = clipTail.xyz / clipTail.w;
  vec2 pixelHead = ndcHead.xy * uResolution * 0.5;
  vec2 pixelTail = ndcTail.xy * uResolution * 0.5;
  vec2 span = pixelHead - pixelTail;
  float extent = length(span);
  float reach = min(extent, uResolution.y * 0.3);
  vec2 along = extent > 0.001 ? span / extent : vec2(0.0, 1.0);
  vec2 across = vec2(-along.y, along.x);

  float radius =
    uSize * (0.5 + aSeed.w * 0.8) * clamp(9.0 / depth, 0.3, 1.3);
  float pad = radius * 2.6;
  float offset = mix(-pad, reach + pad, position.x);
  vec2 pixel =
    pixelHead - along * (reach - offset) + across * position.y * pad;
  float share = clamp(offset / max(reach, 0.001), 0.0, 1.0);
  gl_Position = vec4(
    pixel / (uResolution * 0.5),
    mix(ndcTail.z, ndcHead.z, share),
    1.0
  );

  vLocal = vec2(offset, position.y * pad);
  vSpan = reach;
  vRadius = radius;
  float twinkle =
    0.86 + 0.14 * sin(uTime * (1.1 + aSeed.w * 2.0) + aSeed.z * 40.0);
  vFade =
    smoothstep(NEAR, NEAR + 3.0, depth) *
    (1.0 - smoothstep(RANGE * 0.42, RANGE * 0.9, depth)) *
    twinkle;
  vTone = fract(aSeed.w * 7.31);
}
`;

const STREAK_FRAG = `
uniform float uOpacity;
uniform vec3 uCore;
uniform vec3 uTint;
uniform vec3 uWarm;
varying vec2 vLocal;
varying float vSpan;
varying float vRadius;
varying float vFade;
varying float vTone;

void main() {
  float t = clamp(vLocal.x / max(vSpan, 0.001), 0.0, 1.0);
  float stretched = smoothstep(0.0, vRadius * 3.0, vSpan);
  float width = vRadius * mix(1.0, mix(0.2, 1.0, pow(t, 0.7)), stretched);
  float beyond = vLocal.x - clamp(vLocal.x, 0.0, vSpan);
  float d = length(vec2(beyond, vLocal.y)) / width;
  float core = exp(-d * d * 2.4);
  float halo = exp(-d * d * 0.42);
  float lead = mix(1.0, pow(t, 1.7), stretched);
  float side = clamp(vLocal.y / width, -1.6, 1.6);
  vec3 fringe = mix(uTint, uWarm, smoothstep(-0.5, 1.4, side) * 0.55);
  float glow = halo * 0.5 + core * 1.15;
  vec3 tone =
    (fringe * halo * 0.5 + mix(fringe, uCore, 0.8) * core * 1.15) /
    max(glow, 0.0001);
  float strength = lead * vFade * uOpacity * (0.5 + vTone * 0.6);
  float alpha = clamp(glow * strength, 0.0, 1.0);
  gl_FragColor = vec4(tone * alpha, alpha);
}
`;

const SHADOW_VERT = `
varying vec2 vPoint;
void main() {
  vPoint = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHADOW_FRAG = `
uniform float uOpacity;
uniform float uSpread;
uniform float uRadius;
uniform vec2 uHalf;
varying vec2 vPoint;
void main() {
  vec2 q = abs(vPoint) - (uHalf - uRadius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float shade = 1.0 - smoothstep(-0.14, uSpread, d);
  gl_FragColor = vec4(0.0, 0.0, 0.0, shade * shade * uOpacity);
}
`;

const MIRROR_VERT_DECL = `
varying vec3 vMirrorPosition;
`;

const MIRROR_VERT_BODY = `
vMirrorPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const MIRROR_FRAG_DECL = `
varying vec3 vMirrorPosition;
uniform sampler2D uScreenMap;
uniform mat4 uLidInverse;
uniform vec4 uDisplayRect;
uniform vec4 uMirror;
`;

const MIRROR_FRAG_BODY = `
{
  vec3 surface = inverseTransformDirection(normal, viewMatrix);
  vec3 gaze = normalize(vMirrorPosition - cameraPosition);
  vec3 bounce = reflect(gaze, surface);
  vec3 from = (uLidInverse * vec4(vMirrorPosition, 1.0)).xyz;
  vec3 along = (uLidInverse * vec4(bounce, 0.0)).xyz;
  if (along.y > 0.0001 && from.y < 0.0) {
    float reach = -from.y / along.y;
    vec2 hit = (from.xz + along.xz * reach - uDisplayRect.xy) / uDisplayRect.zw;
    vec2 edge = smoothstep(vec2(1.04), vec2(0.8), abs(hit));
    float inside = edge.x * edge.y;
    if (inside > 0.0) {
      float soft = uMirror.y + reach * uMirror.z + roughnessFactor * 3.0;
      vec3 image = textureLod(uScreenMap, hit * 0.5 + 0.5, soft).rgb;
      float grazing = pow(1.0 - max(dot(-gaze, surface), 0.0), 2.4);
      float amount = uMirror.x * mix(0.1, 1.0, grazing) * inside;
      totalEmissiveRadiance += image * amount / (1.0 + reach * reach * uMirror.w);
    }
  }
}
`;

class SlabBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.indices = [];
  }

  vertex(x, y, z, nx, ny, nz, u, v) {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }

  addSlab(spec) {
    const {
      width, depth, height, radius, bottomEdge, topEdge,
      x: ox = 0, y: oy = 0, z: oz = 0,
      cornerSegments = 8, edgeSegments = 4
    } = spec;
    const hw = width / 2;
    const hd = depth / 2;

    const profile = [];
    for (let i = 0; i <= edgeSegments; i += 1) {
      const a = (i / edgeSegments) * Math.PI * 0.5;
      profile.push({ inset: bottomEdge * (1 - Math.sin(a)), y: bottomEdge * (1 - Math.cos(a)) });
    }
    for (let i = 0; i <= edgeSegments; i += 1) {
      const a = (i / edgeSegments) * Math.PI * 0.5;
      profile.push({ inset: topEdge * (1 - Math.cos(a)), y: height - topEdge + topEdge * Math.sin(a) });
    }

    const pointsPerRow = 4 * (cornerSegments + 1);
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    const ring = (inset, cb) => {
      const r = Math.max(radius - inset, 1e-4);
      const ex = hw - inset - r;
      const ez = hd - inset - r;
      corners.forEach(([cx, cz], cornerIndex) => {
        for (let i = 0; i <= cornerSegments; i += 1) {
          const a = (cornerIndex + i / cornerSegments) * Math.PI * 0.5;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          cb(cx * ex + cos * r, cz * ez + sin * r, cos, sin);
        }
      });
    };

    const rowStarts = [];
    profile.forEach((row, rowIndex) => {
      const prev = profile[Math.max(rowIndex - 1, 0)] || row;
      const next = profile[Math.min(rowIndex + 1, profile.length - 1)] || row;
      const dy = next.y - prev.y;
      const dInset = next.inset - prev.inset;
      rowStarts.push(this.positions.length / 3);
      ring(row.inset, (px, pz, nx, nz) => {
        this.vertex(ox + px, oy + row.y, oz + pz, nx * dy, dInset, nz * dy, px / width + 0.5, pz / depth + 0.5);
      });
    });

    for (let rowIndex = 0; rowIndex < rowStarts.length - 1; rowIndex += 1) {
      const a = rowStarts[rowIndex] || 0;
      const b = rowStarts[rowIndex + 1] || 0;
      for (let i = 0; i < pointsPerRow; i += 1) {
        const j = (i + 1) % pointsPerRow;
        this.indices.push(a + i, b + i, a + j);
        this.indices.push(a + j, b + i, b + j);
      }
    }

    const cap = (row, dir) => {
      const center = this.vertex(ox, oy + row.y, oz, 0, dir, 0, 0.5, 0.5);
      const start = this.positions.length / 3;
      ring(row.inset, (px, pz) => {
        this.vertex(ox + px, oy + row.y, oz + pz, 0, dir, 0, px / width + 0.5, pz / depth + 0.5);
      });
      for (let i = 0; i < pointsPerRow; i += 1) {
        const j = (i + 1) % pointsPerRow;
        if (dir === 1) {
          this.indices.push(center, start + j, start + i);
        } else {
          this.indices.push(center, start + i, start + j);
        }
      }
    };
    const first = profile[0];
    const last = profile[profile.length - 1];
    if (first) cap(first, -1);
    if (last) cap(last, 1);
    return this;
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    return geo;
  }
}

function roundedPlane(width, depth, radius, segments = 10) {
  const positions = [0, 0, 0];
  const normals = [0, 1, 0];
  const uvs = [0.5, 0.5];
  const indices = [];
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw, hd);
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], cornerIndex) => {
    for (let i = 0; i <= segments; i += 1) {
      const a = (cornerIndex + i / segments) * Math.PI * 0.5;
      const px = sx * (hw - r) + Math.cos(a) * r;
      const pz = sz * (hd - r) + Math.sin(a) * r;
      positions.push(px, 0, pz);
      normals.push(0, 1, 0);
      uvs.push(px / width + 0.5, pz / depth + 0.5);
    }
  });
  const count = 4 * (segments + 1);
  for (let i = 0; i < count; i += 1) {
    indices.push(0, 1 + ((i + 1) % count), 1 + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function noise(ctx, w, h, alpha) {
  const size = 128;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  const img = tctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.random() * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = Math.random() * alpha * 255;
  }
  tctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function makeScreenTexture(appImage) {
  const W = 2048, H = 1322;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#040d18');
  sky.addColorStop(0.35, '#071a2e');
  sky.addColorStop(0.58, '#0b3054');
  sky.addColorStop(0.78, '#0a2340');
  sky.addColorStop(1, '#050e19');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = 'screen';
  const aura = (x, y, r, color, alpha) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('ALPHA', alpha));
    g.addColorStop(1, color.replace('ALPHA', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  aura(W * 0.52, H * 0.34, W * 0.5, 'rgba(64,148,255,ALPHA)', '0.30');
  aura(W * 0.24, H * 0.52, W * 0.36, 'rgba(120,196,255,ALPHA)', '0.12');
  aura(W * 0.82, H * 0.26, W * 0.4, 'rgba(38,102,200,ALPHA)', '0.22');
  ctx.globalCompositeOperation = 'source-over';

  const mist = ctx.createLinearGradient(0, H * 0.44, 0, H * 0.62);
  mist.addColorStop(0, 'rgba(150,205,255,0)');
  mist.addColorStop(0.55, 'rgba(150,205,255,0.10)');
  mist.addColorStop(1, 'rgba(150,205,255,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, H * 0.42, W, H * 0.24);

  const hill = (pts, grad) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      const [px, py] = pts[i];
      ctx.lineTo(px, py);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  };

  const backGrad = ctx.createLinearGradient(0, H * 0.48, 0, H * 0.9);
  backGrad.addColorStop(0, '#2f6f9f');
  backGrad.addColorStop(0.5, '#194f7c');
  backGrad.addColorStop(1, '#0c2c4c');
  hill([[0, H * 0.66], [W * 0.18, H * 0.60], [W * 0.4, H * 0.63], [W * 0.58, H * 0.56], [W * 0.78, H * 0.58], [W, H * 0.52], [W, H * 0.62], [1, H * 0.66]], backGrad);

  const dune = ctx.createLinearGradient(W * 0.55, H * 0.5, W * 0.95, H * 0.9);
  dune.addColorStop(0, '#a9d2f4');
  dune.addColorStop(0.42, '#6ea9e2');
  dune.addColorStop(1, '#2b5f96');
  hill([[W * 0.56, H * 0.80], [W * 0.66, H * 0.62], [W * 0.78, H * 0.56], [W * 0.9, H * 0.60], [W, H * 0.67], [W, H * 0.86], [W * 0.7, H * 0.9]], dune);

  const frontGrad = ctx.createLinearGradient(0, H * 0.66, 0, H);
  frontGrad.addColorStop(0, '#123a5c');
  frontGrad.addColorStop(0.55, '#0a2136');
  frontGrad.addColorStop(1, '#040d17');
  hill([[0, H * 0.80], [W * 0.16, H * 0.72], [W * 0.34, H * 0.76], [W * 0.52, H * 0.68], [W * 0.7, H * 0.76], [W * 0.86, H * 0.72], [W, H * 0.78], [W, H], [0, H]], frontGrad);

  ctx.strokeStyle = 'rgba(160,214,255,0.30)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.665);
  ctx.bezierCurveTo(W * 0.2, H * 0.60, W * 0.42, H * 0.64, W * 0.58, H * 0.565);
  ctx.bezierCurveTo(W * 0.72, H * 0.52, W * 0.88, H * 0.55, W, H * 0.525);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(180,224,255,0.18)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(W * 0.58, H * 0.80);
  ctx.bezierCurveTo(W * 0.68, H * 0.64, W * 0.8, H * 0.58, W * 0.9, H * 0.615);
  ctx.stroke();

  if (appImage) {
    const winW = W * 0.625;
    const winH = winW * 9 / 14.4;
    const winX = (W - winW) / 2;
    const winY = H * 0.475 - winH * 0.52;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 90;
    ctx.shadowOffsetY = 34;
    ctx.fillStyle = 'rgba(8,12,18,0.92)';
    roundRectPath(ctx, winX, winY, winW, winH, 26);
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRectPath(ctx, winX, winY, winW, winH, 26);
    ctx.clip();
    ctx.drawImage(appImage, winX, winY, winW, winH);
    const glass = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
    glass.addColorStop(0, 'rgba(255,255,255,0.05)');
    glass.addColorStop(0.4, 'rgba(255,255,255,0)');
    ctx.fillStyle = glass;
    ctx.fillRect(winX, winY, winW, winH);
    ctx.restore();
    ctx.strokeStyle = 'rgba(170,215,255,0.16)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, winX, winY, winW, winH, 26);
    ctx.stroke();
  }

  const dockY = H - 96;
  const icons = [
    ['rgba(47,127,255,0.95)', 'flow'],
    ['rgba(232,240,250,0.9)', 'folder'],
    ['rgba(96,150,220,0.9)', 'chart'],
    ['rgba(58,68,84,0.95)', 'gear'],
    ['rgba(120,196,255,0.9)', 'shield'],
    ['rgba(90,106,255,0.9)', 'globe']
  ];
  const size = 62;
  const gap = 18;
  let dx = W / 2 - (icons.length * size + (icons.length - 1) * gap) / 2;
  for (const [color, kind] of icons) {
    ctx.fillStyle = color;
    roundRectPath(ctx, dx, dockY, size, size, 15);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(8,14,22,0.85)';
    ctx.strokeStyle = 'rgba(8,14,22,0.85)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    if (kind === 'flow') {
      ctx.beginPath();
      ctx.moveTo(dx + size / 2, dockY + 15);
      ctx.lineTo(dx + size / 2, dockY + size - 17);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dx + 19, dockY + size - 27);
      ctx.lineTo(dx + size / 2, dockY + size - 16);
      ctx.lineTo(dx + size - 19, dockY + size - 27);
      ctx.stroke();
    } else if (kind === 'folder') {
      roundRectPath(ctx, dx + 14, dockY + 22, size - 28, size - 38, 5);
      ctx.stroke();
    } else if (kind === 'chart') {
      ctx.beginPath();
      ctx.moveTo(dx + 16, dockY + size - 18);
      ctx.lineTo(dx + 16, dockY + 30);
      ctx.moveTo(dx + 26, dockY + size - 18);
      ctx.lineTo(dx + 26, dockY + 20);
      ctx.moveTo(dx + 36, dockY + size - 18);
      ctx.lineTo(dx + 36, dockY + 34);
      ctx.moveTo(dx + 46, dockY + size - 18);
      ctx.lineTo(dx + 46, dockY + 26);
      ctx.stroke();
    } else if (kind === 'gear') {
      ctx.beginPath();
      ctx.arc(dx + size / 2, dockY + size / 2, 9, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'shield') {
      ctx.beginPath();
      ctx.moveTo(dx + size / 2, dockY + 14);
      ctx.lineTo(dx + size - 16, dockY + 24);
      ctx.lineTo(dx + size - 18, dockY + 40);
      ctx.lineTo(dx + size / 2, dockY + size - 13);
      ctx.lineTo(dx + 18, dockY + 40);
      ctx.lineTo(dx + 16, dockY + 24);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(dx + size / 2, dockY + size / 2, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(dx + size / 2, dockY + size / 2, 7, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    dx += size + gap;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 30px ${FONT}`;
  ctx.fillStyle = 'rgba(224,236,250,0.82)';
  ctx.fillText('Arus', 54, H - 74);
  ctx.font = `400 21px ${FONT}`;
  ctx.fillStyle = 'rgba(200,220,244,0.42)';
  ctx.fillText('Unduhan aktif', 54, H - 44);
  ctx.textAlign = 'right';
  ctx.font = `400 21px ${FONT}`;
  ctx.fillStyle = 'rgba(200,220,244,0.42)';
  ctx.fillText('Ctrl+J', W - 54, H - 74);
  ctx.fillStyle = 'rgba(224,236,250,0.62)';
  ctx.fillText('14:32', W - 54, H - 44);

  const vig = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.3, W / 2, H * 0.5, H * 0.98);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,4,10,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  noise(ctx, W, H, 0.05);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function averageCanvasColor(source) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [128, 128, 128];
  ctx.drawImage(source, 0, 0, 8, 8);
  const data = ctx.getImageData(0, 0, 8, 8).data;
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2];
  }
  const n = data.length / 4;
  return [sum[0] / n, sum[1] / n, sum[2] / n];
}

async function loadAppImage() {
  const img = new Image();
  img.src = 'assets/app-main.png';
  try { await img.decode(); return img; } catch { return null; }
}

function buildKeys() {
  const keys = [];
  const x0 = -(14.5 * UNIT) / 2;
  const z0 = -MODEL.depth / 2 + KEY.back + KEY.inset;
  const halfArrow = (0.159 - 0.018) / 2;
  ROWS.forEach((row, rowIndex) => {
    const z = z0 + 0.185 * (rowIndex + 0.5);
    let x = x0;
    row.forEach(([units, label]) => {
      const width = units * UNIT;
      keys.push({ x: x + width / 2, z, width: width - 0.026, depth: 0.159, label });
      x += width;
    });
    if (rowIndex !== ROWS.length - 1) return;
    const leftZ = z + 0.0795 - halfArrow / 2;
    const arrowWidth = UNIT - 0.026;
    const arrow = (col, zz, label) => {
      keys.push({ x: x + UNIT * (col + 0.5), z: zz, width: arrowWidth, depth: halfArrow, label });
    };
    arrow(0, leftZ, 'left');
    arrow(1, z - 0.0795 + halfArrow / 2, 'up');
    arrow(1, leftZ, 'down');
    arrow(2, leftZ, 'right');
  });
  return keys;
}

function applyMirror(material, screenTexture, lidInverse, displayRect, strength, mirrorVectors) {
  const amount = 0.4 * strength;
  const mirrorUniform = new THREE.Vector4(amount, 2.4, 1.9, 0.7);
  mirrorVectors.push({ vector: mirrorUniform, strength: amount });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uScreenMap = { value: screenTexture };
    shader.uniforms.uLidInverse = { value: lidInverse };
    shader.uniforms.uDisplayRect = { value: displayRect };
    shader.uniforms.uMirror = { value: mirrorUniform };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + MIRROR_VERT_DECL)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + MIRROR_VERT_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + MIRROR_FRAG_DECL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + MIRROR_FRAG_BODY);
  };
  return material;
}

function paintLegend(canvas, keys, origin, fontFamily) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = canvas.width / KEY.width;
  const half = KEY.width / 2;
  const base = origin - KEY.depth / 2;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  keys.forEach(({ x, z, width, depth, label }) => {
    if (!label) return;
    const px = (x + half) * scale;
    const pz = (z - base) * scale;
    const pw = width * scale;
    const ph = depth * scale;
    const rotation = ARROW_ROTATION[label];
    if (rotation !== undefined) {
      const size = 0.2 * Math.min(pw, ph);
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(rotation);
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-(0.7 * size), -(0.85 * size));
      ctx.lineTo(-(0.7 * size), 0.85 * size);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    if (label.length === 1) {
      ctx.font = `500 ${0.36 * ph}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(label, px, pz + 0.13 * ph);
      return;
    }
    const isFKey = /^F\d+$/.test(label);
    ctx.font = `500 ${ph * (isFKey ? 0.2 : 0.19)}px ${fontFamily}`;
    if (isFKey) {
      ctx.textAlign = 'center';
      ctx.fillText(label, px, pz + 0.34 * ph);
      return;
    }
    const margin = 0.15 * ph;
    ctx.textAlign = x < 0 ? 'left' : 'right';
    ctx.fillText(label, x < 0 ? px - pw / 2 + margin : px + pw / 2 - margin, pz + 0.34 * ph);
  });
}

function buildModel({ screenTexture, anisotropy }) {
  const { width, depth, baseHeight, lidHeight, cornerRadius, hingeInset, hingeLift, glassInset, bezel } = MODEL;
  const lidDepth = depth - hingeInset;
  const screenWidth = width - 2 * bezel;
  const screenHeight = lidDepth - 2 * bezel;
  const lidCenter = lidDepth / 2;
  const deckZ = -depth / 2 + KEY.back + KEY.depth / 2;
  const keys = buildKeys();

  const geometries = [];
  const materials = [];
  const geometry = (geo) => { geometries.push(geo); return geo; };
  const material = (mat) => { materials.push(mat); return mat; };

  const lidInverse = new THREE.Matrix4();
  const displayRect = new THREE.Vector4(0, lidCenter, screenWidth / 2, screenHeight / 2);
  const mirrorVectors = [];
  const mirror = (mat, strength) => applyMirror(mat, screenTexture, lidInverse, displayRect, strength, mirrorVectors);

  const group = new THREE.Group();

  const body = material(mirror(new THREE.MeshStandardMaterial({ color: NIGHT_FINISH.body, metalness: 0.78, roughness: 0.5 }), NIGHT_FINISH.mirror));
  const keyMaterial = material(mirror(new THREE.MeshStandardMaterial({ color: NIGHT_FINISH.keys, metalness: 0, roughness: 0.58 }), 0.7));
  const well = material(new THREE.MeshStandardMaterial({
    color: NIGHT_FINISH.well, metalness: 0, roughness: 0.9,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8
  }));
  const glass = material(new THREE.MeshStandardMaterial({
    color: 131587, metalness: 0, roughness: 0.1,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8
  }));
  const pad = material(mirror(new THREE.MeshStandardMaterial({
    color: NIGHT_FINISH.pad, metalness: 0.7, roughness: 0.4,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16
  }), 1.15));
  const cameraDot = material(new THREE.MeshStandardMaterial({
    color: 724760, metalness: 0.4, roughness: 0.08,
    polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24
  }));
  const screen = material(new THREE.MeshStandardMaterial({
    color: 0, metalness: 0, roughness: 0.16,
    emissive: 0xffffff, emissiveMap: screenTexture, emissiveIntensity: 1,
    envMapIntensity: 0.35, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16
  }));

  const base = new THREE.Mesh(geometry(new SlabBuilder().addSlab({
    width, depth, height: baseHeight, radius: cornerRadius,
    bottomEdge: 0.038, topEdge: 0.005, cornerSegments: 14, edgeSegments: 6
  }).build()), body);
  group.add(base);

  const keyBed = new THREE.Mesh(geometry(roundedPlane(KEY.width, KEY.depth, KEY.radius)), well);
  keyBed.position.set(0, baseHeight + 5e-4, deckZ);
  group.add(keyBed);

  const capBuilder = new SlabBuilder();
  keys.forEach(({ x, z, width: kw, depth: kd }) => {
    capBuilder.addSlab({
      width: kw, depth: kd, height: 0.012, radius: 0.022,
      bottomEdge: 2e-4, topEdge: 0.0035,
      x, y: baseHeight + 5e-4, z, cornerSegments: 3, edgeSegments: 2
    });
  });
  const caps = new THREE.Mesh(geometry(capBuilder.build()), keyMaterial);
  group.add(caps);

  const legendCanvas = document.createElement('canvas');
  legendCanvas.width = Math.round(760 * KEY.width);
  legendCanvas.height = Math.round(760 * KEY.depth);
  const legendTexture = new THREE.CanvasTexture(legendCanvas);
  legendTexture.colorSpace = THREE.SRGBColorSpace;
  legendTexture.flipY = false;
  legendTexture.minFilter = THREE.LinearMipmapLinearFilter;
  legendTexture.generateMipmaps = true;
  legendTexture.anisotropy = anisotropy;

  const legendMaterial = material(new THREE.MeshBasicMaterial({
    map: legendTexture, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16
  }));
  const legends = new THREE.Mesh(geometry(roundedPlane(KEY.width, KEY.depth, KEY.radius)), legendMaterial);
  legends.position.set(0, baseHeight + 0.012 + 0.0011, deckZ);
  legends.renderOrder = 2;
  group.add(legends);

  const padZ = depth / 2 - 0.06 - 0.35;
  const padWell = new THREE.Mesh(geometry(roundedPlane(1.3, 0.7, 0.05)), well);
  padWell.position.set(0, baseHeight + 4e-4, padZ);
  group.add(padWell);

  const touchpad = new THREE.Mesh(geometry(roundedPlane(1.292, 0.692, 0.046)), pad);
  touchpad.position.set(0, baseHeight + 8e-4, padZ);
  group.add(touchpad);

  const hinge = new THREE.Vector3(0, baseHeight + hingeLift, -depth / 2 + hingeInset);
  const hingeBar = new THREE.Mesh(
    geometry(new THREE.CylinderGeometry(0.034, 0.034, width - 0.08, 28, 1)),
    well
  );
  hingeBar.rotation.z = Math.PI / 2;
  hingeBar.position.set(0, hinge.y - 0.006, hinge.z + 0.006);
  group.add(hingeBar);

  const seamFiller = new THREE.Mesh(geometry(new SlabBuilder().addSlab({
    width: width - 0.02, depth: 0.008, height: 0.022, radius: 0.008,
    bottomEdge: 0.002, topEdge: 0.002, z: depth / 2 - 0.011, cornerSegments: 6, edgeSegments: 2
  }).build()), material(new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0, roughness: 1, envMapIntensity: 0.05 })));
  seamFiller.position.y = baseHeight - 0.004;
  group.add(seamFiller);

  const lid = new THREE.Group();
  lid.position.copy(hinge);
  group.add(lid);

  const lidShell = new THREE.Mesh(geometry(new SlabBuilder().addSlab({
    width, depth: lidDepth, height: lidHeight, radius: cornerRadius,
    bottomEdge: 0.004, topEdge: 0.016, z: lidDepth / 2, cornerSegments: 14, edgeSegments: 6
  }).build()), body);
  lid.add(lidShell);

  const bezelPlane = new THREE.Mesh(geometry(roundedPlane(width - 2 * glassInset, lidDepth - 2 * glassInset, cornerRadius - glassInset, 16)), glass);
  bezelPlane.rotation.z = Math.PI;
  bezelPlane.position.set(0, -4e-4, lidDepth / 2);
  lid.add(bezelPlane);

  const screenGeo = geometry(roundedPlane(screenWidth, screenHeight, cornerRadius - bezel, 16));
  const screenUV = screenGeo.getAttribute('uv');
  for (let i = 0; i < screenUV.count; i += 1) screenUV.setX(i, 1 - screenUV.getX(i));
  const screenPlane = new THREE.Mesh(screenGeo, screen);
  screenPlane.rotation.z = Math.PI;
  screenPlane.position.set(0, -9e-4, lidCenter);
  lid.add(screenPlane);

  const dot = new THREE.Mesh(geometry(new THREE.CircleGeometry(0.009, 24)), cameraDot);
  dot.rotation.x = Math.PI / 2;
  dot.position.set(0, -0.0012, lidDepth - bezel / 2);
  lid.add(dot);

  const screenLight = new THREE.RectAreaLight(0xffffff, 1, screenWidth, screenHeight);
  screenLight.position.set(0, -0.004, lidCenter);
  screenLight.rotation.x = -Math.PI / 2;
  lid.add(screenLight);

  const shadowMaterial = material(new THREE.ShaderMaterial({
    vertexShader: SHADOW_VERT,
    fragmentShader: SHADOW_FRAG,
    uniforms: {
      uOpacity: { value: 0 },
      uSpread: { value: 0.85 },
      uRadius: { value: cornerRadius },
      uHalf: { value: new THREE.Vector2(width / 2, depth / 2) }
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    toneMapped: false
  }));
  const shadow = new THREE.Mesh(geometry(roundedPlane(width + 2.2, depth + 2.2, 1.1)), shadowMaterial);
  shadow.position.y = 5e-4;
  shadow.renderOrder = -1;

  let finish = NIGHT_FINISH;
  let mirrorScale = 1;
  let legendBase = NIGHT_FINISH.legendOpacity;
  let legendScale = 1;
  const applyMirrorStrengths = () => {
    mirrorVectors.forEach(({ vector, strength }) => { vector.x = strength * finish.mirror * mirrorScale; });
  };
  const setFinish = (day) => {
    const t = day ? DAY_FINISH : NIGHT_FINISH;
    finish = t;
    legendBase = t.legendOpacity;
    body.color.setHex(t.body);
    body.roughness = t.roughness;
    pad.color.setHex(t.pad);
    keyMaterial.color.setHex(t.keys);
    keyMaterial.envMapIntensity = t.sheen;
    well.color.setHex(t.well);
    glass.envMapIntensity = t.sheen;
    screen.envMapIntensity = t.glare;
    legendMaterial.color.setHex(t.legend);
    legendMaterial.opacity = legendBase * legendScale;
    applyMirrorStrengths();
  };

  return {
    group,
    shadow,
    lid,
    light: screenLight,
    hinge,
    lidTop: new THREE.Vector3(0, lidHeight / 2, lidDepth),
    keys,
    keyOrigin: deckZ,
    setAngle: (angle) => {
      lid.rotation.x = -angle;
      group.updateMatrixWorld(true);
      lidInverse.copy(lid.matrixWorld).invert();
    },
    setFinish,
    setMirrorScale: (factor) => {
      if (factor === mirrorScale) return;
      mirrorScale = factor;
      applyMirrorStrengths();
    },
    setLegendScale: (factor) => {
      if (factor === legendScale) return;
      legendScale = factor;
      legendMaterial.opacity = legendBase * legendScale;
    },
    setShadow: (opacity) => { shadowMaterial.uniforms.uOpacity.value = opacity; },
    paintLegends: (fontFamily) => {
      paintLegend(legendCanvas, keys, deckZ, fontFamily);
      legendTexture.needsUpdate = true;
    },
    dispose: () => {
      legendTexture.dispose();
      geometries.forEach((geo) => geo.dispose());
      materials.forEach((mat) => mat.dispose());
    }
  };
}

function buildEnvironment(renderer, { ambient, key, fill }) {
  const scene = new THREE.Scene();
  const cleanup = [];
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16),
    new THREE.MeshBasicMaterial({ color: ambient, side: THREE.BackSide })
  );
  scene.add(sphere);
  cleanup.push(sphere.geometry, sphere.material);
  [
    { position: [0, 34, -8], size: [70, 46], color: key, power: 1.5 },
    { position: [0, 16, -44], size: [90, 30], color: fill, power: 2.4 },
    { position: [-42, 8, 6], size: [26, 34], color: key, power: 0.9 },
    { position: [42, 8, 6], size: [26, 34], color: key, power: 0.9 },
    { position: [0, 10, 46], size: [60, 20], color: key, power: 0.35 }
  ].forEach(({ position, size, color, power }) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(power), toneMapped: false })
    );
    panel.position.set(position[0], position[1], position[2]);
    panel.lookAt(0, 0, 0);
    scene.add(panel);
    cleanup.push(panel.geometry, panel.material);
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.05).texture;
  pmrem.dispose();
  cleanup.forEach((item) => item.dispose());
  return texture;
}

function createStreaks() {
  let seed = 71;
  const random = () => (seed = (1664525 * seed + 0x3c6ef35f) % 0x100000000) / 0x100000000;
  const seeds = new Float32Array(140 * 4);
  for (let i = 0; i < 140; i += 1) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 24; tries += 1) {
      x = (2 * random() - 1) * 9;
      y = (2 * random() - 1) * 5.4;
      if (!(Math.abs(x) > 1.8) && !(y > 1.25)) break;
    }
    seeds[4 * i] = x;
    seeds[4 * i + 1] = y;
    seeds[4 * i + 2] = random();
    seeds[4 * i + 3] = random();
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = 140;
  const material = new THREE.ShaderMaterial({
    vertexShader: STREAK_VERT,
    fragmentShader: STREAK_FRAG,
    uniforms: {
      uTravel: { value: 0 },
      uLength: { value: 0 },
      uSize: { value: 4.4 },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uAxis: { value: new THREE.Vector2(0, 0) },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uCore: { value: new THREE.Color(1, 1, 1) },
      uTint: { value: new THREE.Color(0.4, 0.9, 0.7) },
      uWarm: { value: new THREE.Color(1, 0.8, 0.62) }
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    premultipliedAlpha: true,
    toneMapped: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return {
    mesh,
    material,
    uniform: (name) => material.uniforms[name].value,
    resize: (w, h, ratio) => {
      material.uniforms.uResolution.value.set(w, h);
      const scale = clamp(w / ratio / 1500, 0.62, 1.25);
      material.uniforms.uSize.value = 4.4 * ratio * scale;
    },
    setColors: (core, tint, warm) => {
      material.uniforms.uCore.value.copy(core);
      material.uniforms.uTint.value.copy(tint);
      material.uniforms.uWarm.value.copy(warm);
    },
    dispose: () => {
      geo.dispose();
      material.dispose();
    }
  };
}

function parseColorComponents(raw) {
  const value = (raw || '').trim();
  if (!value) return [0, 0, 0];
  if (value.startsWith('#')) {
    let hex = value.slice(1);
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16) / 255,
        parseInt(hex.slice(2, 4), 16) / 255,
        parseInt(hex.slice(4, 6), 16) / 255
      ];
    }
  }
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (match) {
    const parts = match[1].split(',').map((p) => parseFloat(p));
    return [(parts[0] || 0) / 255, (parts[1] || 0) / 255, (parts[2] || 0) / 255];
  }
  return [0, 0, 0];
}

const AURORA_VERT = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const AURORA_FRAG = `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform vec2 uCss;
uniform float uTime;
uniform float uOriginX;
uniform float uOriginY;
uniform float uProgress;
uniform vec3 uFloor;
uniform vec3 uBase;
uniform vec3 uMid;
uniform vec3 uGlow;
uniform vec3 uHaze;

out vec4 outColor;

vec2 hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash(cell), f);
  float b = dot(hash(cell + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash(cell + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash(cell + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec2 flow(vec2 p, float t) {
  return vec2(
    noise(p + vec2(0.0, -t * 0.21)) + 0.5 * noise(p * 2.03 + vec2(7.1, t * 0.16)),
    noise(p + vec2(31.7 + t * 0.17, 9.2)) + 0.5 * noise(p * 1.97 - vec2(t * 0.14, 3.3))
  );
}

float arc(vec2 px, vec2 center, float radius) {
  float edge = abs(length(px - center) - radius);
  return 1.0 - smoothstep(0.0, 1.3, edge);
}

void main() {
  vec2 px = gl_FragCoord.xy * (uCss / uRes);
  vec2 uv = px / uCss;
  float unit = uCss.y;
  vec2 origin = vec2(uOriginX, uCss.y - uOriginY);
  vec2 p = (px - origin) / unit;
  float t = uTime;
  float open = uProgress;

  float anchor = smoothstep(0.0, 0.55, length(p));
  vec2 q = p + flow(p * 1.05 + 2.3, t) * 0.5 * anchor;
  q += flow(q * 2.1 - 5.7, t * 1.35) * 0.12 * anchor;
  float r = length(q);
  float lift = q.y / (r + 0.0001);
  float up = smoothstep(-0.7, 0.5, lift);
  float angle = atan(q.x, q.y);
  float crown = 1.0 - open * 0.62 * exp(-pow(angle / 0.6, 2.0));

  float cone = mix(
    1.0,
    exp(-pow(angle / mix(0.74, 1.1, open), 2.0)),
    smoothstep(0.0, 0.34, r)
  );
  float reach = mix(0.58, 0.42, open);
  float bloom =
    exp(-pow(r / reach, 1.6)) * mix(0.25, 1.0, cone) * mix(0.8, 0.3, open);

  float phase =
    r * 2.3 - t * 0.3 - open * 1.3 +
    noise(q * 1.2 + vec2(0.0, -t * 0.1)) * 1.6;
  float band = 0.5 + 0.5 * sin(phase * 3.14159265);
  float veil =
    pow(band, 3.6) * exp(-r * 1.2) * up * crown * smoothstep(0.1, 0.46, r);

  float sway = noise(vec2(uv.x * 2.2 + t * 0.08, t * 0.06 + 1.7));
  float ceiling =
    smoothstep(
      0.7,
      1.14,
      uv.y + sway * 0.16 + abs(uv.x - 0.5) * 0.14 + (uv.x - 0.5) * 0.1
    ) * 0.9;

  float ray = noise(vec2(angle * 6.5, t * 0.2));
  ray =
    pow(clamp(ray * 1.5 + 0.3, 0.0, 1.0), 2.4) *
    exp(-r * 1.5) * smoothstep(0.05, 0.32, r) * up * 0.3;

  float light =
    1.0 -
    (1.0 - min(bloom, 0.95)) *
    (1.0 - min(veil * 0.95, 0.95)) *
    (1.0 - ceiling) *
    (1.0 - ray);
  light *= mix(0.94, 1.06, open);
  float corner =
    smoothstep(0.55, 0.0, uv.y) * smoothstep(0.16, 0.56, abs(uv.x - 0.5));
  light *= 1.0 - corner * 0.85;

  vec3 color = uBase;
  color = mix(color, uMid, smoothstep(0.0, 0.36, light));
  color = mix(color, uGlow, smoothstep(0.26, 0.7, light));
  color = mix(color, uHaze, smoothstep(0.68, 1.0, light) * 0.62);
  color = mix(uFloor, color, smoothstep(0.0, 0.2, uv.y));

  vec2 pivot = vec2(uCss.x * 1.08, uCss.y * 1.32);
  float lines =
    arc(px, pivot, unit * 0.62) * 0.5 +
    arc(px, pivot, unit * 0.86) * 0.75 +
    arc(px, vec2(uCss.x * -0.1, uCss.y * 1.6), unit * 0.98) * 0.4;
  color = mix(color, uHaze, lines * 0.1 * smoothstep(0.35, 1.0, uv.y));

  float dither = fract(
    52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))
  );
  color += (dither - 0.5) / 160.0;
  outColor = vec4(color, 1.0);
}`;

const AURORA_COLORS = [
  ['uFloor', '--stage-floor'],
  ['uBase', '--stage-base'],
  ['uMid', '--stage-mid'],
  ['uGlow', '--stage-glow'],
  ['uHaze', '--stage-haze']
];

const AURORA_LINKS = {
  hero: { progress: 0, originX: -1, originY: -1 },
  final: { progress: 0, originX: -1, originY: -1 }
};

let auroraProbe = null;

function sampleCssColor(value, out, offset) {
  if (!auroraProbe) {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    auroraProbe = probe.getContext('2d', { willReadFrequently: true });
  }
  if (!auroraProbe) return;
  auroraProbe.clearRect(0, 0, 1, 1);
  auroraProbe.fillStyle = '#000';
  auroraProbe.fillStyle = value.trim();
  auroraProbe.fillRect(0, 0, 1, 1);
  const data = auroraProbe.getImageData(0, 0, 1, 1).data;
  out[offset] = (data[0] ?? 0) / 255;
  out[offset + 1] = (data[1] ?? 0) / 255;
  out[offset + 2] = (data[2] ?? 0) / 255;
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function mountAurora(host, link, reduced) {
  if (!host || host.dataset.aurora === 'ready') return;
  const canvas = document.createElement('canvas');
  canvas.className = 'aurora-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power'
  });
  if (!gl) return;

  const vertex = compileShader(gl, gl.VERTEX_SHADER, AURORA_VERT);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, AURORA_FRAG);
  const program = gl.createProgram();
  if (vertex && fragment && program) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
  }
  if (!vertex || !fragment || !program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return;
  }
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, 'uRes');
  const uCss = gl.getUniformLocation(program, 'uCss');
  const uTime = gl.getUniformLocation(program, 'uTime');
  const colorLocations = AURORA_COLORS.map(([name]) => gl.getUniformLocation(program, name));
  const target = new Float32Array(AURORA_COLORS.length * 3);
  const current = new Float32Array(AURORA_COLORS.length * 3);
  const FPS = 1000 / 60;
  const SPEED = 0.7;
  const DPR_CAP = 1.25;
  const live = [
    {
      location: gl.getUniformLocation(program, 'uOriginX'),
      read: () => (link && link.originX >= 0 ? link.originX : host.clientWidth / 2),
      value: NaN
    },
    {
      location: gl.getUniformLocation(program, 'uOriginY'),
      read: () => (link && link.originY >= 0 ? link.originY : host.clientHeight * (link ? 0.93 : 1.04)),
      value: NaN
    },
    {
      location: gl.getUniformLocation(program, 'uProgress'),
      read: () => (link ? link.progress : 0),
      value: NaN
    }
  ];

  let cssWidth = 1;
  let cssHeight = 1;
  let still = 4.2;
  let visible = false;
  let rafId = 0;
  let lastFrame = 0;
  let lastStamp = 0;
  let resizeId = 0;

  function readColors() {
    const style = getComputedStyle(host);
    AURORA_COLORS.forEach(([, token], index) => {
      sampleCssColor(style.getPropertyValue(token), target, index * 3);
    });
  }

  function draw() {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform2f(uCss, cssWidth, cssHeight);
    gl.uniform1f(uTime, still);
    for (let i = 0; i < colorLocations.length; i++) {
      gl.uniform3f(colorLocations[i], current[i * 3] ?? 0, current[i * 3 + 1] ?? 0, current[i * 3 + 2] ?? 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function syncLive() {
    let changed = false;
    for (const item of live) {
      const value = item.read();
      if (value !== item.value) {
        item.value = value;
        gl.uniform1f(item.location, value);
        changed = true;
      }
    }
    return changed;
  }

  function smoothColors(dt) {
    const k = 1 - Math.pow(0.9, dt / (1000 / 60));
    let changed = false;
    for (let i = 0; i < target.length; i++) {
      const t = target[i] ?? 0;
      const c = current[i] ?? 0;
      if (Math.abs(t - c) > 0.002) {
        current[i] = c + (t - c) * k;
        changed = true;
      } else {
        current[i] = t;
      }
    }
    return changed;
  }

  function step(now) {
    rafId = requestAnimationFrame(step);
    const raw = now - lastFrame;
    if (raw < FPS - 1) return;
    lastFrame = now - Math.min(Math.max(raw - FPS, 0), FPS);
    const dt = Math.min(now - lastStamp, 50);
    lastStamp = now;
    const colorsChanged = smoothColors(dt);
    const liveChanged = syncLive();
    if (reduced) {
      if (colorsChanged || liveChanged) draw();
      return;
    }
    still += 0.001 * dt * SPEED;
    draw();
  }

  function play() {
    if (visible && !document.hidden) {
      if (!rafId) {
        lastStamp = lastFrame = performance.now();
        rafId = requestAnimationFrame(step);
      }
    } else {
      cancelAnimationFrame(rafId);
      rafId = 0;
      current.set(target);
      syncLive();
      draw();
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    cssWidth = Math.max(1, host.clientWidth);
    cssHeight = Math.max(1, host.clientHeight);
    const width = Math.round(cssWidth * dpr);
    const height = Math.round(cssHeight * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      syncLive();
      draw();
    }
  }

  readColors();
  current.set(target);
  host.appendChild(canvas);
  host.dataset.aurora = 'ready';
  resize();
  canvas.style.opacity = '1';

  const resizeObserver = new ResizeObserver(() => {
    cancelAnimationFrame(resizeId);
    resizeId = requestAnimationFrame(resize);
  });
  resizeObserver.observe(host);

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry ? entry.isIntersecting : false;
    play();
  }, { rootMargin: '160px' });
  intersection.observe(host);

  const repaintObserver = new MutationObserver(() => {
    readColors();
    if (!rafId) {
      current.set(target);
      draw();
    }
  });
  repaintObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'data-accent', 'style']
  });

  document.addEventListener('visibilitychange', play);
}

let ltcReady = false;

function createStage(canvas, shared) {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true,
    stencil: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance'
  });
  if (!context) return null;

  if (!ltcReady) {
    RectAreaLightUniformsLib.init();
    ltcReady = true;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  canvas.style.opacity = '0';
  canvas.style.transition = 'opacity 1s';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 240);

  const model = buildModel({
    screenTexture: shared.screenTexture,
    anisotropy: renderer.capabilities.getMaxAnisotropy()
  });
  scene.add(model.group);
  scene.add(model.shadow);

  model.group.traverse((node) => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((entry) => {
      entry.stencilWrite = true;
      entry.stencilRef = 1;
      entry.stencilFunc = THREE.AlwaysStencilFunc;
      entry.stencilZPass = THREE.ReplaceStencilOp;
    });
  });

  const streaks = createStreaks();
  scene.add(streaks.mesh);

  const section = canvas.closest('[data-stage],[data-final]');
  const isFinal = canvas.getAttribute('data-laptop-canvas') === 'final';

  let theme = THEME_NIGHT;
  let environment = null;
  let P = 1;
  let L = 1;
  let camN = 8;
  let camI = 0.765;
  let display = 0;
  let speedBase = 0;
  let speed = 0;
  let travel = 0;
  let timeAcc = 0;
  let tiltX = 0;
  let tiltY = 0;
  let tiltXT = 0;
  let tiltYT = 0;
  let visible = false;
  let running = false;
  let contextLost = false;
  let painted = false;
  let poseDirty = true;
  let firstFrame = true;
  let rafId = 0;
  let lastTick = 0;
  let resizeId = 0;

  const target = new THREE.Vector3(0, MODEL.baseHeight, -MODEL.depth / 2);
  const scratch = new THREE.Vector3();
  const project = (v, out) => {
    out.copy(v).project(camera);
    out.x = (0.5 * out.x + 0.5) * P;
    out.y = (0.5 - 0.5 * out.y) * L;
    return out;
  };
  const projected = new THREE.Vector3();

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function readComponents(name) {
    return parseColorComponents(getComputedStyle(section).getPropertyValue(name));
  }

  function srgbColor(name) {
    const [r, g, b] = readComponents(name);
    return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
  }

  function rawColor(name) {
    const [r, g, b] = readComponents(name);
    return new THREE.Color().setRGB(r, g, b);
  }

  function repaint() {
    const fontFamily = getComputedStyle(document.body).fontFamily;
    model.paintLegends(fontFamily);
    const [lr, lg, lb] = averageCanvasColor(shared.screenTexture.image);
    model.light.color.setRGB(lr / 255, lg / 255, lb / 255, THREE.SRGBColorSpace);
    const day = getComputedStyle(section).getPropertyValue('--stage-day').trim() === '1';
    theme = day ? THEME_DAY : THEME_NIGHT;
    model.setFinish(day);
    model.setShadow(theme.shadow);
    const haze = srgbColor('--stage-haze');
    const glow = srgbColor('--stage-glow');
    if (environment) environment.dispose();
    environment = buildEnvironment(renderer, day
      ? {
          ambient: new THREE.Color(0.46, 0.47, 0.47),
          key: new THREE.Color(1, 1, 1),
          fill: new THREE.Color(1, 1, 1).lerp(glow, 0.35)
        }
      : {
          ambient: haze.clone().multiplyScalar(0.035),
          key: haze,
          fill: glow
        });
    scene.environment = environment;
    scene.environmentIntensity = theme.environment;
    const tint = rawColor('--stage-streak');
    streaks.setColors(rawColor('--stage-core'), tint, day ? tint : new THREE.Color(1, 0.8, 0.62));
    poseDirty = true;
  }

  function applyPose(s) {
    model.group.rotation.set(tiltX * DEG, tiltY * DEG, 0);
    model.setAngle(mix(5.4, 93, s) * DEG);
    model.setMirrorScale(1);
    model.setLegendScale(1);
    model.light.intensity = 8 * mix(1.8, 0.6, s) * theme.light * LIGHT_GAIN;
    scene.environmentIntensity = theme.environment;

    const o = mix(4.3, 17.5, s) * DEG;
    const dist = camN * mix(1.25, 1, s);
    const frac = mix(0.935, camI, s);
    camera.position.set(0, target.y + Math.sin(o) * dist, target.z + Math.cos(o) * dist);
    camera.near = Math.max(0.1, 0.0125 * dist);
    camera.updateProjectionMatrix();
    camera.rotation.set(Math.atan((frac - 0.5) * 2 * Math.tan(15.5 * DEG)) - o, 0, 0);
    camera.updateMatrixWorld();

    if (!section || !canvas.clientWidth || !canvas.clientHeight) return;

    const top = project(model.lid.localToWorld(scratch.copy(model.lidTop)), projected);
    const lidX = top.x;
    const lidY = top.y;
    const edge = project(model.lid.localToWorld(scratch.set(MODEL.width / 2, model.lidTop.y, model.lidTop.z)), projected);
    const lidW = 2 * Math.abs(edge.x - lidX);
    const hingeY = project(model.group.localToWorld(scratch.copy(model.hinge)), projected).y;
    const deck = project(model.group.localToWorld(scratch.set(0, MODEL.baseHeight, MODEL.depth * 0.22)), projected);
    const fadeProbe = (t) => project(model.group.localToWorld(scratch.set(0, MODEL.baseHeight, MODEL.depth * (t - 0.5))), projected).y;
    const fadeFrom = fadeProbe(0.3);
    const fadeTo = Math.max(fadeProbe(0.72), fadeFrom + 1);

    const spread = Math.tan(15.5 * DEG);
    const originY = mix(hingeY, lidY, 0.5);
    streaks.material.uniforms.uAxis.value.set(
      ((lidX / P) * 2 - 1) * spread * camera.aspect,
      (1 - (originY / L) * 2) * spread
    );

    if (shared.link) {
      shared.link.progress = s;
      shared.link.originX = lidX;
      shared.link.originY = originY;
    }

    section.style.setProperty('--lid-x', lidX.toFixed(1) + 'px');
    section.style.setProperty('--lid-y', lidY.toFixed(1) + 'px');
    section.style.setProperty('--lid-w', lidW.toFixed(1) + 'px');
    section.style.setProperty('--deck-y', deck.y.toFixed(1) + 'px');
    section.style.setProperty('--fade-from', fadeFrom.toFixed(1) + 'px');
    section.style.setProperty('--fade-span', (fadeTo - fadeFrom).toFixed(1) + 'px');
    poseDirty = false;
  }

  function calibrate() {
    P = Math.max(canvas.clientWidth, 1);
    L = Math.max(canvas.clientHeight, 1);
    const ratio = clamp(Math.sqrt(6e6 / (P * L)), 1, Math.min(window.devicePixelRatio || 1, 2));
    renderer.setPixelRatio(ratio);
    renderer.setSize(P, L, false);
    camera.aspect = P / L;
    camera.updateProjectionMatrix();
    streaks.resize(P * ratio, L * ratio, ratio);
    const focus = mix(0.9, 0.437, clamp((P - 480) / 800, 0, 1));
    const n = (MODEL.depth - MODEL.hingeInset) / MODEL.width;
    const r = Math.min(focus, (0.53 * L) / (n * P));
    camN = MODEL.width / (2 * r * Math.tan(15.5 * DEG) * camera.aspect);
    camI = 0.51 + (0.5 * r * P * n) / L;
    poseDirty = true;
  }

  function markLive() {
    if (section) section.classList.add('laptop-gl');
    canvas.style.opacity = '1';
    if (section) section.dataset.scene = 'ready';
  }

  function markFallback() {
    if (section) section.classList.remove('laptop-gl');
    canvas.style.opacity = '0';
    if (section) section.removeAttribute('data-scene');
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (contextLost) return;
    const dt = Math.min(now - lastTick, 50);
    lastTick = now;

    if (Math.abs(tiltXT - tiltX) > 0.002 || Math.abs(tiltYT - tiltY) > 0.002) {
      const k = 1 - Math.exp(-dt / 320);
      tiltX += (tiltXT - tiltX) * k;
      tiltY += (tiltYT - tiltY) * k;
      poseDirty = true;
    }

    const previous = display;
    const rush = clamp((Math.abs(previous - speedBase) / Math.max(dt, 1)) * 900, 0, 240);
    speedBase = previous;
    speed += (rush - speed) * (1 - Math.exp(-dt / 260));

    const ease = reduceMotion ? 1 : smoothstep(0.24, 0.96, previous);
    const opacity = reduceMotion ? (isFinal ? 0.35 : 0.85) : smoothstep(0.16, 0.78, previous);
    const drift = reduceMotion ? 0 : mix(0.7, 6, ease * ease) + 9 * speed;
    const uniforms = streaks.material.uniforms;
    let active = false;
    if (opacity > 0.001) {
      travel += drift * dt * 0.001;
      timeAcc += 0.001 * dt;
      uniforms.uTravel.value = travel;
      uniforms.uTime.value = timeAcc;
      uniforms.uLength.value = 2.3 * mix(0.1, 1, ease) + 1.4 * speed;
      active = true;
    }
    uniforms.uOpacity.value = opacity * theme.streaks;

    if (state.open !== display) {
      display = state.open;
      poseDirty = true;
    }
    if (!poseDirty && !active && !firstFrame) return;
    if (!visible) return;

    applyPose(display);
    poseDirty = false;
    renderer.render(scene, camera);
    firstFrame = false;
    if (!painted) {
      painted = true;
      markLive();
    }
  }

  const state = { open: 0 };

  function startLoop() {
    if (running || !visible) return;
    if (document.hidden) return;
    running = true;
    lastTick = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  const resizeObserver = new ResizeObserver(() => {
    cancelAnimationFrame(resizeId);
    resizeId = requestAnimationFrame(() => {
      if (contextLost) return;
      calibrate();
      applyPose(display);
      renderer.render(scene, camera);
    });
  });
  resizeObserver.observe(canvas);

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry ? entry.isIntersecting : false;
    if (visible) startLoop();
    else stopLoop();
  }, { rootMargin: '120px' });
  intersection.observe(section || canvas);

  const repaintObserver = new MutationObserver(() => repaint());
  repaintObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-accent'] });

  const onPointer = (event) => {
    if (event.pointerType !== 'mouse' || reduceMotion) return;
    tiltY = (event.clientX / window.innerWidth - 0.5) * 4.8;
    tiltX = (event.clientY / window.innerHeight - 0.5) * 2.2;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  const onVisibility = () => {
    if (visible && !document.hidden) startLoop();
    else stopLoop();
  };
  document.addEventListener('visibilitychange', onVisibility);

  canvas.addEventListener('webglcontextlost', function (event) {
    event.preventDefault();
    contextLost = true;
    stopLoop();
    markFallback();
  });

  canvas.addEventListener('webglcontextrestored', function () {
    contextLost = false;
    calibrate();
    repaint();
    applyPose(display);
    try {
      renderer.render(scene, camera);
      painted = true;
      markLive();
    } catch {
      markFallback();
    }
    if (visible) startLoop();
  });

  calibrate();
  repaint();
  applyPose(0);
  try {
    renderer.render(scene, camera);
    firstFrame = false;
    painted = true;
    markLive();
  } catch {
    markFallback();
  }
  document.fonts.ready.then(() => repaint());

  return {
    setState(next) {
      state.open = clamp(next.open, 0, 1);
      if (!running && visible) startLoop();
    },
    dispose() {
      stopLoop();
      resizeObserver.disconnect();
      intersection.disconnect();
      repaintObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointer);
      model.dispose();
      streaks.dispose();
      if (environment) environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
  };
}

async function init() {
  const wide = window.matchMedia('(min-width: 981px)');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  for (const section of document.querySelectorAll('[data-stage],[data-final]')) {
    const host = section.querySelector('.stage-aurora, .final-aurora');
    if (!host) continue;
    const link = section.hasAttribute('data-final') ? AURORA_LINKS.final : AURORA_LINKS.hero;
    mountAurora(host, link, reduce.matches);
  }

  if (!wide.matches || reduce.matches) {
    wide.addEventListener('change', function retry(e) {
      if (e.matches && !reduce.matches) {
        wide.removeEventListener('change', retry);
        init();
      }
    });
    return;
  }
  const canvases = Array.from(document.querySelectorAll('[data-laptop-canvas]'));
  if (!canvases.length) return;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { return; }

  try { await document.fonts.ready; } catch {}
  const appImage = await loadAppImage();
  const screenTexture = makeScreenTexture(appImage);

  const stages = {};
  for (const canvas of canvases) {
    const name = canvas.getAttribute('data-laptop-canvas');
    const link = name === 'final' ? AURORA_LINKS.final : AURORA_LINKS.hero;
    let stage = null;
    try { stage = createStage(canvas, { screenTexture, link }); } catch { stage = null; }
    if (stage) stages[name] = stage;
  }

  window.ArusLaptopUpdate = function (states) {
    if (!states) return;
    if (states.hero && stages.hero) stages.hero.setState(states.hero);
    if (states.final && stages.final) stages.final.setState(states.final);
  };
  window.dispatchEvent(new Event('scroll'));
}

init();
