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
  return { metalN, metalR, mailMap, mailN, clothN, leatherN };
}
