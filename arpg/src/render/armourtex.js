// Procedural surface detail for the Knight's armour, made once at start (no image files):
// - metal: a normal map of soft hammer dents and fine brushed streaks, and a roughness map with polished and dull patches,
//   so plate catches light unevenly like worked steel instead of reading as flat plastic;
// - mail: riveted rings (colour + normal), tiled small;
// - cloth: a woven twill normal; leather: a grain normal.
// Normal maps are built from height fields with a simple slope filter. Everything tiles.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// height field (Float32Array, n×n, tiling) → tangent-space normal map texture
function normalTex(h, n, strength) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data;
  const H = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return tex(c, false);
}
function tex(c, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
// tiling value noise (sum of octaves)
function noise(n, oct, seed) {
  const r = rng(seed), out = new Float32Array(n * n);
  for (let o = 0; o < oct; o++) {
    const cells = 4 << o, amp = 1 / (1 << o), grid = Array.from({ length: cells * cells }, () => r());
    const G = (x, y) => grid[((y + cells) % cells) * cells + ((x + cells) % cells)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x / n * cells, fy = y / n * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      out[y * n + x] += amp * ((G(ix, iy) * (1 - sx) + G(ix + 1, iy) * sx) * (1 - sy) + (G(ix, iy + 1) * (1 - sx) + G(ix + 1, iy + 1) * sx) * sy);
    }
  }
  return out;
}

export function armourTextures() {
  const N = 256;
  // metal: hammer dents (soft round pits) + brushed streaks along one axis + a little noise
  const r = rng(7), hm = new Float32Array(N * N), base = noise(N, 4, 11);
  for (let k = 0; k < 140; k++) {
    const cx = r() * N, cy = r() * N, rad = 6 + r() * 14, dep = 0.4 + r() * 0.6;
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const q = (x * x + y * y) / (rad * rad); if (q > 1) continue; const px = ((Math.round(cx + x) % N) + N) % N, py = ((Math.round(cy + y) % N) + N) % N; hm[py * N + px] -= dep * (1 - q) * (1 - q); }
  }
  for (let y = 0; y < N; y++) { const streak = rng(1000 + y)() * 0.25; for (let x = 0; x < N; x++) hm[y * N + x] += streak * (0.6 + 0.4 * Math.sin(x * 0.7 + y)) * 0.3 + base[y * N + x] * 0.35; }
  for (let k = 0; k < 60; k++) {   // scratches: short thin gouges at random angles (battle wear)
    let x = r() * N, y = r() * N; const a = r() * Math.PI, L = 10 + r() * 40, dep = 0.25 + r() * 0.35;
    for (let s = 0; s < L; s++) { x += Math.cos(a); y += Math.sin(a); const px = ((Math.round(x) % N) + N) % N, py = ((Math.round(y) % N) + N) % N; hm[py * N + px] -= dep * (1 - s / L * 0.5); }
  }
  const metalN = normalTex(hm, N, 2.2);
  // roughness: polished and dull patches (G channel is what three.js reads)
  const rc = document.createElement('canvas'); rc.width = rc.height = N; { const g = rc.getContext('2d'), img = g.createImageData(N, N), n2 = noise(N, 5, 23);
    for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(255, (0.62 + (n2[i] - 0.9) * 0.55 + (hm[i] < -0.15 ? 0.12 : 0)) * 255)); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); }
  const metalR = tex(rc, false);

  // mail: offset rows of rings
  const M = 128, mh = new Float32Array(M * M), mc = document.createElement('canvas'); mc.width = mc.height = M; const mg = mc.getContext('2d');
  mg.fillStyle = '#2a2c30'; mg.fillRect(0, 0, M, M);
  const ring = (cx, cy) => { for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const d = Math.hypot(x, y); if (d < 4.2 || d > 8.2) continue; const v = Math.sin((d - 4.2) / 4 * Math.PI), px = ((cx + x) % M + M) % M, py = ((cy + y) % M + M) % M; mh[py * M + px] = Math.max(mh[py * M + px], v); } };
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) ring(col * 16 + (row % 2 ? 8 : 0), row * 16);
  { const img = mg.getImageData(0, 0, M, M); for (let i = 0; i < M * M; i++) { const v = mh[i]; if (v > 0) { const c = 70 + v * 150; img.data[i * 4] = c; img.data[i * 4 + 1] = c * 1.02; img.data[i * 4 + 2] = c * 1.08; } } mg.putImageData(img, 0, 0); }
  const mailMap = tex(mc, true), mailN = normalTex(mh, M, 3);

  // cloth: twill weave
  const C = 128, ch = new Float32Array(C * C), cn = noise(C, 3, 5);
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) ch[y * C + x] = 0.5 + 0.5 * Math.sin((x + y) * 0.9) * Math.sin((x - y) * 0.45) + cn[y * C + x] * 0.4;
  const clothN = normalTex(ch, C, 1.4);
  // leather: grain
  const lh = noise(C, 5, 77); for (let i = 0; i < C * C; i++) lh[i] = Math.pow(lh[i], 2);
  const leatherN = normalTex(lh, C, 3);
  // quilting (gambeson, padded coats): stitched diamond grooves with puffed cells between
  const qh = new Float32Array(C * C), Pq = 32;
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const a = ((x + y) / Pq) % 1, b = ((x - y + C) / Pq) % 1, d = Math.min(Math.abs(a - 0.5), Math.abs(b - 0.5)) * 2; qh[y * C + x] = Math.pow(Math.min(1, d * 1.6), 0.6) + cn[y * C + x] * 0.15; }
  const quiltN = normalTex(qh, C, 3.2);
  // fur strands: a value per strand cell, clumped by low noise (the fur shells discard where it is below their height)
  const F = 128, fc = document.createElement('canvas'); fc.width = fc.height = F; { const g = fc.getContext('2d'), img = g.createImageData(F, F), fr = rng(41), lo = noise(F, 3, 9);
    for (let i = 0; i < F * F; i++) { const v = Math.min(1, Math.pow(fr(), 0.55) * (0.55 + 0.6 * lo[i] / 1.75)); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v * 255; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); }
  const furMap = tex(fc, false); furMap.magFilter = THREE.NearestFilter;
  // torn hem for ragged cloth strips (alpha in green; v = 0 is the bottom of a strip): a ragged bottom edge, notched sides, a few holes
  const T = document.createElement('canvas'); T.width = 64; T.height = 256; { const g = T.getContext('2d'), tr = rng(5); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 256); g.fillStyle = '#000';
    for (let x = 0; x < 64; x += 2) { const d = 6 + tr() * 34 * (0.5 + 0.5 * Math.abs(Math.sin(x * 0.17))); g.fillRect(x, 256 - d, 2 + tr() * 2, d); }
    for (let k = 0; k < 7; k++) { const y = 120 + tr() * 110, h = 6 + tr() * 18, w = 2 + tr() * 6; g.fillRect(tr() < 0.5 ? 0 : 64 - w, y, w, h); }
    for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(8 + tr() * 48, 150 + tr() * 80, 1.5 + tr() * 3, 3 + tr() * 6, tr(), 0, 7); g.fill(); } }
  const tatter = tex(T, false); tatter.wrapS = tatter.wrapT = THREE.ClampToEdgeWrapping;
  // coat-tail cloth: a darker hem band (map) with a row of glyphs in it that glow (emissive map), for strips (uv 0..1)
  const B = document.createElement('canvas'); B.width = 128; B.height = 256; const E = document.createElement('canvas'); E.width = 128; E.height = 256;
  { const g = B.getContext('2d'), e = E.getContext('2d'), br = rng(13); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 256); e.fillStyle = '#000'; e.fillRect(0, 0, 128, 256);
    g.fillStyle = '#5a5a5a'; g.fillRect(0, 214, 128, 34); g.fillStyle = '#c8c0b0'; g.fillRect(0, 214, 128, 2); g.fillRect(0, 246, 128, 2);
    for (const cx of [g, e]) { cx.strokeStyle = cx === g ? '#e8dcc0' : '#fff'; cx.lineWidth = 1.6; cx.lineCap = 'round'; }
    for (let x = 6; x < 124; x += 15) {   // abstract marks: a stem and two or three strokes off it (no real script)
      const strokes = [[0, -7, 0, 7]]; for (let k = 0; k < 2 + (br() * 2 | 0); k++) { const y = -6 + br() * 12, s = br() < 0.5 ? -1 : 1; strokes.push([0, y, s * (3 + br() * 3), y + (br() - 0.5) * 8]); }
      for (const cx of [g, e]) { cx.beginPath(); for (const [a, b2, c2, d] of strokes) { cx.moveTo(x + a, 231 + b2); cx.lineTo(x + c2, 231 + d); } cx.stroke(); } }
    for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${br() < 0.5 ? '255,255,255' : '0,0,0'},.06)`; g.fillRect(br() * 128, br() * 256, 1, 2); } }
  const bandMap = tex(B, true), glyphMap = tex(E, true); for (const t of [bandMap, glyphMap]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  return { metalN, metalR, mailMap, mailN, clothN, leatherN, quiltN, furMap, tatter, bandMap, glyphMap };
}
