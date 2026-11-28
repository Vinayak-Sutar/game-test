// Code-built asset kit for the Style Lab. Every generator takes a style profile `P` so the SAME
// asset can come out faceted, smooth/sculpted, painterly or graphic. No external files.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, lerp, clamp, sstep } from '../core/util.js';

// 3D value noise (deterministic) for displacing rocks/canopies.
const h3 = (x, y, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
function n3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t, c = (i, j, k) => h3(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
export const fbm3 = (x, y, z, o = 3) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += n3(x * f, y * f, z * f) * a; n += a; a *= 0.5; f *= 2.1; } return s / n; };

// Bake per-vertex colour: base colour with value noise, height gradient and fake cavity darkening.
function paint(geo, fn) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i), i); c.set([col.r, col.g, col.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
// Flat styles get per-face normals; smooth styles keep the (already smooth) normals of their parts.
const finish = (geo, P) => { if (P.flat) { geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals(); } return geo; };
// Weld a displaced polyhedron so it shades smoothly, then restore a uv attribute (needed for merging).
function smoothify(g) { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g.toNonIndexed(); }
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

/* ---------- terrain: a floating island chunk ---------- */
export function islandGeo(P, C) {
  const res = P.flat ? 34 : 110, S = 36, geo = new THREE.PlaneGeometry(S, S, res, res); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const height = (x, z) => {
    const r = Math.hypot(x, z) + fbm3(x * 0.15, 0, z * 0.15) * 2.2;
    let h = fbm3(x * 0.09 + 3, 0, z * 0.09) * 0.9 + Math.max(0, 1 - Math.hypot(x + 6, z + 4) / 6) * 1.6;   // a mound under the rocks
    h -= Math.max(0, 1 - Math.hypot(x - 5, z - 5) / 3.2) * 0.9;                                        // pond hollow
    const edge = sstep(13.5, 15.5, r); return lerp(h, -9 + fbm3(x * 0.3, 1, z * 0.3) * 3, edge);
  };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z)); }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  paint(geo, (col, x, y, z, i) => {
    const slope = 1 - nrm.getY(i), v = fbm3(x * 0.35, 5, z * 0.35) * 0.5 + 0.5, path = sstep(1.6, 0.6, Math.abs(z - x * 0.35 - 1.5)) * sstep(14, 4, Math.hypot(x, z));
    if (y < -0.4 || slope > 0.45) col.copy(shade(C.cliff, 0.75 + v * 0.35)).lerp(shade(C.cliffDark, 1), clamp(-y / 9, 0, 1));
    else col.copy(shade(C.grass, 0.85 + v * 0.3)).lerp(new THREE.Color(C.grassLight), sstep(0.55, 0.95, v) * 0.6).lerp(new THREE.Color(C.dirt), path * 0.85);
  });
  return { geo: finish(geo, P), height };
}

/* ---------- rocks ---------- */
export function rockGeo(P, C, seed, size = 1) {
  const r = rng(seed); let g = new THREE.IcosahedronGeometry(1, P.smooth ? 5 : P.flat ? 1 : 3); const p = g.attributes.position, v = new THREE.Vector3();
  const sx = 0.9 + r() * 0.6, sy = 0.6 + r() * 0.5, sz = 0.8 + r() * 0.5, o = r() * 100;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const d = 1 + fbm3(v.x * 1.3 + o, v.y * 1.3, v.z * 1.3) * (P.smooth ? 0.18 : 0.32);
    v.multiplyScalar(d); v.set(v.x * sx, Math.max(v.y * sy, -0.25), v.z * sz).multiplyScalar(size); p.setXYZ(i, v.x, v.y, v.z);
  }
  if (P.flat) g.computeVertexNormals(); else g = smoothify(g);
  const nrm = g.attributes.normal;
  paint(g, (col, x, y, z, i) => { const t = fbm3(x * 2 + o, y * 2, z * 2) * 0.5 + 0.5, up = nrm.getY(i); col.copy(shade(C.rock, 0.75 + t * 0.4)); if (up > 0.6 && C.moss) col.lerp(new THREE.Color(C.moss), sstep(0.6, 0.9, up) * 0.85); if (y < 0) col.multiplyScalar(0.7); });
  return finish(g, P);
}

/* ---------- tree ---------- */
export function treeGeo(P, C, seed) {
  const r = rng(seed), parts = [];
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 3.4, P.flat ? 6 : 12, 6); trunk.translate(0, 1.7, 0);
  const tp = trunk.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + Math.sin(y * 0.9) * 0.18 * y / 3); } trunk.computeVertexNormals();
  paint(trunk, col => col.copy(shade(C.bark, 0.8 + r() * 0.3)));
  parts.push(trunk);
  for (let b = 0; b < 3; b++) { const br = new THREE.CylinderGeometry(0.05, 0.12, 1.5, P.flat ? 5 : 8); br.translate(0, 0.75, 0); br.rotateZ((b % 2 ? 1 : -1) * (0.6 + r() * 0.4)); br.rotateY(b * 2.1); br.translate(0, 2.2 + b * 0.35, 0); paint(br, col => col.copy(shade(C.bark, 0.75))); parts.push(br); }
  // canopy: clustered blobs, lighter on top, darker underneath and inside (baked AO)
  const blobs = P.smooth ? 6 : 9, ctr = new THREE.Vector3(0, 4.4, 0);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + r(), rad = i === 0 ? 0 : 1.1 + r() * 0.5, rr = i === 0 ? 1.7 : 1.05 + r() * 0.5;
    let g = new THREE.IcosahedronGeometry(rr, P.smooth ? 4 : P.flat ? 1 : 2); const p = g.attributes.position, v = new THREE.Vector3(), o = r() * 50;
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); v.multiplyScalar(1 + fbm3(v.x * 1.5 + o, v.y * 1.5, v.z * 1.5) * (P.smooth ? 0.08 : 0.22)); v.y *= 0.82; p.setXYZ(k, v.x, v.y, v.z); }
    if (!P.flat) g = smoothify(g);
    g.translate(Math.cos(a) * rad, 4.4 + (i === 0 ? 0.4 : (r() - 0.4) * 1.1), Math.sin(a) * rad);
    paint(g, (col, x, y, z) => { const up = sstep(3.2, 6.2, y), inner = sstep(2.6, 0.8, Math.hypot(x, y - 4.4, z)); col.copy(shade(C.leaf, 0.62 + up * 0.5)).lerp(new THREE.Color(C.leafLight), sstep(0.6, 1, up) * 0.5).multiplyScalar(1 - inner * 0.35); });
    parts.push(g);
  }
  return finish(mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g))), P);
}

/* ---------- grass tuft (instanced) ---------- */
export function tuftGeo(P, C) {
  const r = rng(7), parts = [], n = P.smooth ? 5 : P.flat ? 4 : 9;
  for (let b = 0; b < n; b++) {
    let g;
    if (P.smooth) { g = new THREE.ConeGeometry(0.07, 0.42 + r() * 0.2, 6, 3); g.translate(0, 0.22, 0); }
    else { const H = 0.3 + r() * 0.3, W = P.flat ? 0.12 : 0.05; g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-W, 0, 0, W, 0, 0, 0.04, H, 0.06], 3)); g.setIndex([0, 1, 2]); }
    g.rotateZ((r() - 0.5) * 0.5); g.rotateY(r() * Math.PI * 2); g.translate((r() - 0.5) * 0.45, 0, (r() - 0.5) * 0.45);
    paint(g, (col, x, y) => col.copy(shade(C.grass, 0.7)).lerp(new THREE.Color(C.grassLight), clamp(y / 0.5, 0, 1)));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  const m = mergeGeometries(parts); m.computeVertexNormals();
  const nn = m.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, nn.getX(i) * 0.3, 1, nn.getZ(i) * 0.3); nn.needsUpdate = true; m.normalizeNormals();
  return m;
}

/* ---------- ruin pieces ---------- */
export function blockGeo(P, C, w, h, d, tone = 1) {
  const g = P.flat ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, P.smooth ? 5 : 2, Math.min(w, h, d) * (P.smooth ? 0.22 : 0.08));
  return finish(paint(g, (col, x, y, z) => { const t = fbm3(x * 3, y * 3, z * 3) * 0.5 + 0.5; col.copy(shade(C.stone, (0.82 + t * 0.3) * tone)); if (y < -h * 0.3 && C.moss) col.lerp(new THREE.Color(C.moss), 0.35); }), P);
}
export function columnGeo(P, C, h) {
  const seg = P.flat ? 8 : 20, shaft = new THREE.CylinderGeometry(0.36, 0.42, h, seg, P.flat ? 2 : 10);
  if (!P.flat) { const sp = shaft.attributes.position; for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getZ(i), sp.getX(i)), k = 1 - 0.07 * Math.max(0, Math.cos(a * 10)); sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); } }
  shaft.computeVertexNormals(); shaft.translate(0, h / 2 + 0.28, 0);
  const base = P.flat ? new THREE.BoxGeometry(1.0, 0.28, 1.0) : new RoundedBoxGeometry(1.0, 0.28, 1.0, 2, 0.05); base.translate(0, 0.14, 0);
  const parts = [shaft, base].map(g => paint(g.index ? g.toNonIndexed() : g, (col, x, y, z) => { const t = fbm3(x * 2.5, y * 2.5, z * 2.5) * 0.5 + 0.5; col.copy(shade(C.stone, 0.85 + t * 0.25)); if (y < 0.8 && C.moss) col.lerp(new THREE.Color(C.moss), sstep(0.8, 0.1, y) * 0.6); }));
  parts.forEach(g => { if (g.attributes.uv == null) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); });
  return finish(mergeGeometries(parts.map(g => { const c = g.clone(); for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) c.deleteAttribute(k); return c; })), P);
}

/* ---------- brazier ---------- */
export function brazierGeo(P, C) {
  const seg = P.flat ? 7 : 18;
  const stand = new THREE.CylinderGeometry(0.1, 0.18, 0.9, seg); stand.translate(0, 0.45, 0);
  const bowl = new THREE.CylinderGeometry(0.55, 0.28, 0.4, seg, 1, false); bowl.translate(0, 1.05, 0);
  const coal = new THREE.CylinderGeometry(0.47, 0.47, 0.06, seg); coal.translate(0, 1.22, 0);
  const parts = [paint(stand, c => c.set(C.metal)), paint(bowl, c => c.set(C.metal)), paint(coal, c => c.set('#2a1208'))].map(g => g.toNonIndexed());
  return finish(mergeGeometries(parts), P);
}
