// Procedural VFX textures, drawn once on canvases (no image files).
// ATLAS: a 4×4 grid of particle sprites (white, tinted by the particle colour). DECALS: ground stamps.
import * as THREE from 'three';

const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, srgb = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// small value noise for canvas work
function noise2(w, h, scale, oct = 4) {
  const g = new Float32Array(w * h), grid = {};
  const at = (i, j) => { const k = i * 7919 + j * 104729; return grid[k] ?? (grid[k] = rnd()); };
  for (let o = 0, a = 1, f = scale, tot = 0; o < oct; o++, a *= 0.5, f *= 2) {
    tot += a;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = x / w * f, fy = y / h * f, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      const n = (at(i % f, j % f) * (1 - su) + at((i + 1) % f, j % f) * su) * (1 - sv) + (at(i % f, (j + 1) % f) * (1 - su) + at((i + 1) % f, (j + 1) % f) * su) * sv;
      g[y * w + x] += n * a;
    }
    if (o === oct - 1) for (let k = 0; k < g.length; k++) g[k] /= tot;
  }
  return g;
}

export const TILE = { glow: 0, spark: 1, smoke: 2, star: 3, ember: 4, ring: 5, shard: 6, flame: 7, smoke2: 8, bolt: 9, mote: 10, flare: 11, leaf: 12, wisp: 13, rune: 14, dot: 15 };

export function makeAtlas() {
  const S = 128, [c, g] = cv(S * 4);
  const cell = (i, fn) => { const x = (i % 4) * S, y = Math.floor(i / 4) * S; g.save(); g.beginPath(); g.rect(x, y, S, S); g.clip(); g.translate(x, y); fn(g); g.restore(); };
  const radial = (g, cx, cy, r, stops) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); for (const [o, col] of stops) gr.addColorStop(o, col); g.fillStyle = gr; g.fillRect(0, 0, S, S); };
  const putNoise = (g, fn) => { const id = g.getImageData(0, 0, S, S), n = noise2(S, S, 4, 5); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, a = fn(x, y, n[k]); id.data[k * 4] = id.data[k * 4 + 1] = id.data[k * 4 + 2] = 255; id.data[k * 4 + 3] = Math.max(0, Math.min(255, a * 255)); } g.putImageData(id, 0, 0); };
  // 0 glow: gaussian-ish
  cell(TILE.glow, g => radial(g, 64, 64, 64, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.7)'], [0.45, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']]));
  // 1 spark: a thin soft streak (stretched along velocity in the shader: long axis = y)
  cell(TILE.spark, g => { const gr = g.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr;
    g.beginPath(); g.ellipse(64, 64, 9, 62, 0, 0, Math.PI * 2); g.fill(); radial(g, 64, 64, 30, [[0, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]); });
  // 2 smoke: a soft noisy puff
  cell(TILE.smoke, g => putNoise(g, (x, y, n) => { const d = Math.hypot(x - 64, y - 64) / 60; return Math.max(0, 1 - d * d) * (0.25 + n * 1.1) * Math.max(0, 1 - d) * 1.3; }));
  // 3 star: four-point flare
  cell(TILE.star, g => { radial(g, 64, 64, 40, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    for (const a of [0, Math.PI / 2]) { g.save(); g.translate(64, 64); g.rotate(a); const gr = g.createLinearGradient(-64, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 64, 3.5, 0, 0, Math.PI * 2); g.fill(); g.restore(); } });
  // 4 ember: hot dot with a halo
  cell(TILE.ember, g => radial(g, 64, 64, 64, [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,1)'], [0.22, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]));
  // 5 ring
  cell(TILE.ring, g => { radial(g, 64, 64, 64, [[0, 'rgba(255,255,255,0)'], [0.72, 'rgba(255,255,255,0)'], [0.84, 'rgba(255,255,255,1)'], [0.93, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']]); });
  // 6 shard: a sharp diamond with a bright edge
  cell(TILE.shard, g => { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.moveTo(64, 4); g.lineTo(88, 70); g.lineTo(64, 124); g.lineTo(44, 64); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); });
  // 7 flame: teardrop with noisy tongues (tip up)
  cell(TILE.flame, g => putNoise(g, (x, y, n) => { const u = (x - 64) / 64, v = (y - 20) / 100; if (v < 0) return 0; const w = Math.pow(Math.min(1, v * 1.25), 0.65) * (1 - Math.pow(Math.max(0, v - 0.55) / 0.45, 2)) * 0.62;
    const e = 1 - Math.abs(u) / Math.max(0.02, w + (n - 0.5) * 0.35); return Math.max(0, Math.min(1, e * 2.2)) * (0.55 + n * 0.7) * Math.min(1, (1.02 - v) * 4); }));
  // 8 smoke2: wispy, rounder blobs
  cell(TILE.smoke2, g => putNoise(g, (x, y, n) => { const d = Math.hypot(x - 64, y - 64) / 62; return Math.max(0, (n * 1.5 - 0.35)) * Math.max(0, 1 - d * d) * 1.6; }));
  // 9 bolt: a jagged little crackle
  cell(TILE.bolt, g => { g.strokeStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 8;
    for (let b = 0; b < 3; b++) { g.lineWidth = b ? 2 : 4; g.beginPath(); let x = 64, y = 8; g.moveTo(x, y); while (y < 120) { x = 64 + (rnd() - 0.5) * (b ? 70 : 40); y += 10 + rnd() * 14; g.lineTo(x, y); } g.stroke(); } });
  // 10 mote: tiny crisp point with soft falloff
  cell(TILE.mote, g => radial(g, 64, 64, 30, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]));
  // 11 flare: wide horizontal lens streak
  cell(TILE.flare, g => { radial(g, 64, 64, 34, [[0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]); const gr = g.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(64, 64, 64, 6, 0, 0, Math.PI * 2); g.fill(); });
  // 12 leaf/flake: an irregular flake (frost, ash)
  cell(TILE.leaf, g => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, r = 22 + rnd() * 36; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.globalAlpha = 0.85; g.fill(); });
  // 13 wisp: a curved soft streak
  cell(TILE.wisp, g => { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 14; g.lineWidth = 7; g.beginPath(); g.arc(64, 120, 90, -Math.PI * 0.78, -Math.PI * 0.22); g.stroke(); });
  // 14 rune: a small geometric glyph
  cell(TILE.rune, g => { g.strokeStyle = '#fff'; g.lineWidth = 6; g.shadowColor = '#fff'; g.shadowBlur = 10; g.beginPath(); g.moveTo(64, 14); g.lineTo(104, 96); g.lineTo(24, 96); g.closePath(); g.moveTo(64, 40); g.lineTo(64, 116); g.moveTo(40, 64); g.lineTo(88, 64); g.stroke(); });
  // 15 dot: hard round dot (debris, coins)
  cell(TILE.dot, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.fill(); });
  return tex(c);
}

// ---------------------------------------------------------------- ground decals (white/greyscale; tinted in the material)
const decal = (S, fn) => { const [c, g] = cv(S); fn(g, S); return tex(c); };
export const DECALS = {};
export function makeDecals() {
  // scorch: dark burnt splat (alpha = darkness), ragged edge
  DECALS.scorch = decal(256, (g, S) => { const id = g.createImageData(S, S), n = noise2(S, S, 5, 5);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, a = Math.atan2(y - 128, x - 128), d = Math.hypot(x - 128, y - 128) / 128;
      const edge = 0.72 + n[k] * 0.35 + Math.sin(a * 9) * 0.04; const v = Math.max(0, Math.min(1, (edge - d) * 4)) * (0.55 + n[k] * 0.6);
      id.data[k * 4] = id.data[k * 4 + 1] = id.data[k * 4 + 2] = 255; id.data[k * 4 + 3] = v * 255; } g.putImageData(id, 0, 0); });
  // cracks: radial glowing fissures (emissive layer)
  DECALS.cracks = decal(512, (g, S) => { g.strokeStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = '#fff';
    const branch = (x, y, a, len, w, depth) => { g.lineWidth = w; g.shadowBlur = w * 3; g.beginPath(); g.moveTo(x, y); let px = x, py = y;
      for (let s = 0; s < len; s += 9) { a += (rnd() - 0.5) * 0.7; px += Math.cos(a) * 9; py += Math.sin(a) * 9; g.lineTo(px, py); if (depth < 2 && rnd() < 0.06) { g.stroke(); branch(px, py, a + (rnd() < 0.5 ? 0.8 : -0.8), len * 0.4, w * 0.6, depth + 1); g.lineWidth = w; g.beginPath(); g.moveTo(px, py); } }
      g.stroke(); };
    for (let i = 0; i < 11; i++) branch(256, 256, i / 11 * Math.PI * 2 + rnd() * 0.4, 120 + rnd() * 110, 5, 0);
    const gr = g.createRadialGradient(256, 256, 0, 256, 256, 90); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); });
  // frost: crystalline rime splat
  DECALS.frost = decal(256, (g, S) => { const id = g.createImageData(S, S), n = noise2(S, S, 6, 5);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, d = Math.hypot(x - 128, y - 128) / 128; const v = Math.max(0, Math.min(1, (0.8 + n[k] * 0.3 - d) * 3)) * (0.35 + n[k] * 0.8);
      id.data[k * 4] = id.data[k * 4 + 1] = id.data[k * 4 + 2] = 255; id.data[k * 4 + 3] = v * 255; } g.putImageData(id, 0, 0);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5; for (let i = 0; i < 40; i++) { const a = rnd() * 6.28, r0 = rnd() * 40, r1 = r0 + 20 + rnd() * 60; g.beginPath(); g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); g.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); g.stroke(); } });
  // magic circle: concentric rings, ticks and polygon lattice (neutral geometric design)
  DECALS.circle = decal(512, (g, S) => { const c = 256; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6;
    const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); };
    ring(244, 6); ring(228, 2); ring(160, 3); ring(88, 4); ring(70, 1.5);
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, r0 = i % 6 ? 230 : 214; g.lineWidth = i % 6 ? 1.5 : 3; g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * 242, c + Math.sin(a) * 242); g.stroke(); }
    const poly = (n, r, rot, w) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= n; i++) { const a = rot + i / n * Math.PI * 2; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.stroke(); };
    poly(6, 160, 0, 2.5); poly(6, 160, Math.PI / 6, 2.5); poly(3, 88, -Math.PI / 2, 2); poly(3, 88, Math.PI / 2, 2);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; const x = c + Math.cos(a) * 196, y = c + Math.sin(a) * 196; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 20, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, x = c + Math.cos(a) * 124, y = c + Math.sin(a) * 124; g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-1.5, -9, 3, 18); if (i % 2) g.fillRect(-7, -1.5, 14, 3); g.restore(); } });
  // swirl: spiral arms (void)
  DECALS.swirl = decal(256, (g, S) => { const id = g.createImageData(S, S), n = noise2(S, S, 4, 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, dx = x - 128, dy = y - 128, d = Math.hypot(dx, dy) / 128, a = Math.atan2(dy, dx);
      const arm = 0.5 + 0.5 * Math.sin(a * 3 + d * 12 + n[k] * 3); const v = Math.pow(arm, 3) * Math.max(0, 1 - d) * Math.min(1, d * 4);
      id.data[k * 4] = id.data[k * 4 + 1] = id.data[k * 4 + 2] = 255; id.data[k * 4 + 3] = v * 255; } g.putImageData(id, 0, 0); });
  // soft ground glow (fake light pool)
  DECALS.pool = decal(128, (g, S) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); });
  // danger telegraph: a filled disc with a crisp rim
  DECALS.tele = decal(256, (g, S) => { const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.86, 'rgba(255,255,255,.35)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(0.97, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); });
  return DECALS;
}

// noise texture for shaders (tileable value noise, RGBA = 4 octaves at different offsets)
export function makeNoiseTex(S = 128) {
  const [c, g] = cv(S), id = g.createImageData(S, S), ch = [noise2(S, S, 4, 4), noise2(S, S, 8, 3), noise2(S, S, 3, 5), noise2(S, S, 12, 2)];
  for (let k = 0; k < S * S; k++) for (let i = 0; i < 4; i++) id.data[k * 4 + i] = ch[i][k] * 255;
  g.putImageData(id, 0, 0); const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
