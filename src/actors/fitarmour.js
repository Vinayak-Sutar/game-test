// Fitted armour: measure the body mesh, then build plates around those measurements.
//
// measureBody() slices the MakeHuman body (rest pose, Knight body space) along each bone and records the
// cross-sections:
//  · each slice stores its half width, its front and back depth, and its centre
//  · torso slices are taken along y from the hip joint
//  · limb slices are taken down the bone from the joint
// The plate builders below take a run of slices, add a clearance and a thickness, and sweep a shell around them,
// so the armour follows the real chest, waist and limb shapes of whatever body the creator made.
// Everything here is plain geometry; armour.js composes it into sets.
import * as THREE from 'three';

const PARTS = ['head', 'torso', 'armUp', 'armLo', 'hand', 'thigh', 'shin', 'foot'];

// ---------------------------------------------------------------- measuring
const NS = 32;
// fill empty directions, then bridge hollows (a plate spans the groove between muscles) and smooth
function cleanRad(r) {
  const n = r.length, o = Float32Array.from(r);
  for (let k = 0; k < n; k++) if (!o[k]) { let a = 1, b = 1; while (!r[(k - a + n) % n] && a < n) a++; while (!r[(k + b) % n] && b < n) b++; o[k] = (r[(k - a + n) % n] * b + r[(k + b) % n] * a) / (a + b) || 0; }
  let d = o.map((_, k) => Math.max(o[(k - 1 + n) % n], o[k], o[(k + 1) % n]));
  for (let it = 0; it < 2; it++) d = d.map((_, k) => Math.max(d[k] * 0.9, (d[(k - 1 + n) % n] + d[k] * 2 + d[(k + 1) % n]) / 4));
  return Float32Array.from(d);
}
export function radAt(rad, a) { const n = rad.length, f = ((a / (2 * Math.PI)) * n % n + n) % n, i = Math.floor(f), t = f - i; return rad[i] * (1 - t) + rad[(i + 1) % n] * t; }
const mixRad = (A, B, t) => (A && B ? A.map((v, k) => v + (B[k] - v) * t) : A || B);
export function measureBody(H, Hd, K) {
  const NB = Hd.NB, pos = H.pos, vPart = new Int8Array(NB).fill(-1);
  for (let q = 0; q < Hd.Q; q++) for (let k = 0; k < 4; k++) { const v = Hd.quads[q * 4 + k]; if (vPart[v] < 0) vPart[v] = H.qPart[q]; }
  const R = H.rest;
  // sample points per part: the vertices plus the midpoints of the quad edges and the quad centres (a denser cloud,
  // so thin slices don't fall between vertex rings)
  const pts = PARTS.map(() => []);
  for (let i = 0; i < NB; i++) if (vPart[i] >= 0) pts[vPart[i]].push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (let q = 0; q < Hd.Q; q++) {
    const L2 = pts[H.qPart[q]], v = [0, 1, 2, 3].map(k => Hd.quads[q * 4 + k]);
    for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; L2.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2); }
    L2.push(...[0, 1, 2].map(c => (pos[v[0] * 3 + c] + pos[v[1] * 3 + c] + pos[v[2] * 3 + c] + pos[v[3] * 3 + c]) / 4));
  }
  // cross-sections of `parts` in a frame at `o`, from y0 to y1 (either direction), each over a window ±win;
  // sideX: only that side of the body, mirrored to +x
  function slices(parts, o, y0, y1, step, sideX, win = 0.022) {
    const n = Math.max(2, Math.round(Math.abs(y1 - y0) / step) + 1), out = [];
    for (let i = 0; i < n; i++) out.push({ y: y0 + (y1 - y0) * i / (n - 1), x0: 1e9, x1: -1e9, zf: -1e9, zb: 1e9, c: 0 });
    for (const part of parts) { const L2 = pts[PARTS.indexOf(part)];
      for (let i = 0; i < L2.length; i += 3) {
        let x = L2[i] - o[0]; const y = L2[i + 1] - o[1], z = L2[i + 2] - o[2];
        if (sideX != null) { if (Math.sign(L2[i]) !== sideX) continue; if (sideX < 0) x = -x; }
        for (const s of out) { if (Math.abs(y - s.y) > win) continue; s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x); s.zf = Math.max(s.zf, z); s.zb = Math.min(s.zb, z); s.c++; }
      } }
    const ok = out.filter(s => s.c > 4);
    for (const s of out) if (s.c <= 4) { const nb = ok.reduce((a, b) => (Math.abs(b.y - s.y) < Math.abs(a.y - s.y) ? b : a), ok[0]); Object.assign(s, { x0: nb.x0, x1: nb.x1, zf: nb.zf, zb: nb.zb, src: nb }); }
    // second pass: the outline all the way round (NS directions from the section's centre), so a plate follows the real
    // shape (a chest is flatter and wider than an ellipse) instead of cutting into it
    for (const s of out) { s.cx = (s.x0 + s.x1) / 2; s.cz = (s.zf + s.zb) / 2; s.rad = new Float32Array(NS); }
    for (const part of parts) { const L2 = pts[PARTS.indexOf(part)];
      for (let i = 0; i < L2.length; i += 3) {
        let x = L2[i] - o[0]; const y = L2[i + 1] - o[1], z = L2[i + 2] - o[2];
        if (sideX != null) { if (Math.sign(L2[i]) !== sideX) continue; if (sideX < 0) x = -x; }
        for (const s of out) { if (s.c <= 4 || Math.abs(y - s.y) > win) continue; const dx = x - s.cx, dz = z - s.cz, k = ((Math.round(Math.atan2(dx, dz) / (2 * Math.PI) * NS) % NS) + NS) % NS; s.rad[k] = Math.max(s.rad[k], Math.hypot(dx, dz)); }
      } }
    for (const s of out) { if (s.c <= 4 && s.src) { s.rad = s.src.rad; s.cx = s.src.cx; s.cz = s.src.cz; continue; } s.rad = cleanRad(s.rad); }
    if (sideX == null) for (const s of out) { for (let k = 1; k < NS / 2; k++) { const m = Math.max(s.rad[k], s.rad[NS - k]); s.rad[k] = s.rad[NS - k] = m; } }   // the torso is symmetric
    return out.map(s => ({ y: s.y, cx: s.cx, rx: (s.x1 - s.x0) / 2, zf: s.zf, zb: s.zb, cz: s.cz, rad: s.rad }));
  }
  const torsoW = slices(['torso'], R.torso, -0.2, 0.62, 0.02, null);
  // the torso's own width (the shoulders join the arms): symmetric about x = 0
  for (const s of torsoW) { s.rx = Math.max(Math.abs(s.cx - s.rx), Math.abs(s.cx + s.rx)); s.cx = 0; }
  const L = (part, bone, len) => slices([part], R[bone + 'L'], 0, -len, 0.02, 1);
  return {
    torso: torsoW,
    armUp: L('armUp', 'armUp', K.upArm), armLo: L('armLo', 'armLo', K.wrist), hand: slices(['hand'], R.armLoL, -K.wrist + 0.02, -K.wrist - 0.2, 0.02, 1),
    thigh: L('thigh', 'thigh', K.thigh), shin: L('shin', 'shin', K.shin), foot: slices(['foot'], R.footL, 0.02, -0.1, 0.02, 1),
    head: slices(['head'], R.head, -0.13, 0.32, 0.02, null), neck: slices(['torso'], R.torso, 0.5, 0.68, 0.02, null),
    shX: H.shX, HM: H.HM, K, vPart,
  };
}

// a cross-section at height y, interpolated between slices
export function at(sl, y) {
  const up = sl[0].y > sl[sl.length - 1].y, a = up ? sl.slice().reverse() : sl;
  if (y <= a[0].y) return { ...a[0], y }; if (y >= a[a.length - 1].y) return { ...a[a.length - 1], y };
  for (let i = 1; i < a.length; i++) if (y <= a[i].y) { const p = a[i - 1], q = a[i], t = (y - p.y) / (q.y - p.y); return { y, cx: p.cx + (q.cx - p.cx) * t, rx: p.rx + (q.rx - p.rx) * t, zf: p.zf + (q.zf - p.zf) * t, zb: p.zb + (q.zb - p.zb) * t, cz: (p.cz ?? 0) + ((q.cz ?? 0) - (p.cz ?? 0)) * t, rad: mixRad(p.rad, q.rad, t) }; }
  return { ...a[a.length - 1], y };
}
// n evenly spaced sections from y0 to y1, with the bumps smoothed out (a plate bridges the hollows between muscles)
export function span(sl, y0, y1, n = 10, smooth = 1) {
  let s = Array.from({ length: n }, (_, i) => at(sl, y0 + (y1 - y0) * i / (n - 1)));
  for (let it = 0; it < smooth; it++) s = s.map((c, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(n - 1, i + 1)], m = k => Math.max(c[k], (a[k] + c[k] * 2 + b[k]) / 4);
    return { ...c, rx: m('rx'), zf: m('zf'), zb: Math.min(c.zb, (a.zb + c.zb * 2 + b.zb) / 4), rad: c.rad && a.rad && b.rad ? c.rad.map((v, k) => Math.max(v, (a.rad[k] + v * 2 + b.rad[k]) / 4)) : c.rad }; });
  return s;
}

// a point round a section at angle a (0 = front, +z), `cl` out from the body: the measured outline when there is one,
// else a superellipse through the section's width and depths
function secPoint(s, a, cl, e, p) {
  const sa = Math.sin(a), ca = Math.cos(a);
  if (s.rad) { const r = radAt(s.rad, a) + cl; return p.set(s.cx + r * sa, s.y, s.cz + r * ca); }
  const X = s.rx + cl, Z = ca >= 0 ? s.zf + cl : -s.zb + cl;
  return p.set(s.cx + X * Math.sign(sa) * Math.abs(sa) ** e, s.y, Z * Math.sign(ca) * Math.abs(ca) ** e);
}

// ---------------------------------------------------------------- shells
// Sweep a plate around a run of sections.
//  · o.clear: gap off the body. A number, or a function of the height fraction u (0 at the first section, 1 at the last).
//  · o.th: plate thickness.
//  · o.arc: how far round it goes (2π is closed); o.dir: where the arc is centred (0 is the front, +z).
//  · o.sup: superellipse exponent (2 is an ellipse; higher reads as a flatter, boxier plate).
//  · o.fx(p, u, a): deforms each outer point p (a Vector3) at height fraction u and angle a (ridges, flutes, flares).
//  · o.seg: segments round the arc.
// Returns an indexed BufferGeometry with an outer surface, an inner surface, and the rims closing them.
export function sweep(secs, o = {}) {
  const arc = o.arc ?? Math.PI * 2, dir = o.dir ?? 0, seg = o.seg ?? Math.max(8, Math.round(40 * arc / (Math.PI * 2))), th = o.th ?? 0.008, sup = o.sup ?? 2;
  const closed = arc >= Math.PI * 2 - 1e-4, cols = closed ? seg : seg + 1, rows = secs.length, e = 2 / sup;
  const clear = typeof o.clear === 'function' ? o.clear : () => o.clear ?? 0.015;
  const P = [], UV = [], p = new THREE.Vector3(), q = new THREE.Vector3();
  const layers = o.outer ? 1 : 2;   // o.outer: the outer surface only (a base for fur shells)
  for (let layer = 0; layer < layers; layer++) for (let r = 0; r < rows; r++) {
    let along = 0;   // u: metres round the section (textures keep their scale on every piece); v: metres up
    const s = secs[r], u = rows > 1 ? r / (rows - 1) : 0, cl = clear(u) + (layer ? 0 : th);
    for (let c = 0; c < cols; c++) {
      const a = dir - arc / 2 + arc * c / seg; secPoint(s, a, cl, e, p);
      if (o.fx) o.fx(p, u, a, layer);
      if (c) along += p.distanceTo(q); q.copy(p);
      P.push(p.x, p.y, p.z); UV.push(along, p.y);
    }
  }
  const idx = [], V = (l, r, c) => l * rows * cols + r * cols + (c % cols), cmax = closed ? cols : cols - 1;
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cmax; c++) {
    const a = V(0, r, c), b = V(0, r, c + 1), d = V(0, r + 1, c), f = V(0, r + 1, c + 1); idx.push(a, d, b, b, d, f);   // outer (faces out)
    if (layers < 2) continue;
    const a2 = V(1, r, c), b2 = V(1, r, c + 1), d2 = V(1, r + 1, c), f2 = V(1, r + 1, c + 1); idx.push(a2, b2, d2, b2, f2, d2);   // inner
  }
  if (layers > 1) for (const r of [0, rows - 1]) for (let c = 0; c < cmax; c++) {   // top / bottom rims
    const a = V(0, r, c), b = V(0, r, c + 1), a2 = V(1, r, c), b2 = V(1, r, c + 1);
    if (r === 0) idx.push(a, b, a2, b, b2, a2); else idx.push(a, a2, b, b, a2, b2);
  }
  if (!closed && layers > 1) for (const c of [0, cols - 1]) for (let r = 0; r < rows - 1; r++) {   // the open edges
    const a = V(0, r, c), d = V(0, r + 1, c), a2 = V(1, r, c), d2 = V(1, r + 1, c);
    if (c === 0) idx.push(a, a2, d, d, a2, d2); else idx.push(a, d, a2, d, d2, a2);
  }
  // (sections may run top → bottom: flip the winding then)
  if (secs.length > 1 && secs[1].y < secs[0].y) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// a rolled edge (gilded rim) round one section at height fraction u of the same sweep settings
export function rim(sec, o = {}, tube = 0.007) {
  const arc = o.arc ?? Math.PI * 2, dir = o.dir ?? 0, seg = o.seg ?? Math.max(10, Math.round(44 * arc / (Math.PI * 2))), sup = o.sup ?? 2, e = 2 / sup;
  const cl = (typeof o.clear === 'function' ? o.clear(o.u ?? 0) : o.clear ?? 0.015) + (o.th ?? 0.008) + tube * 0.4, closed = arc >= Math.PI * 2 - 1e-4;
  const pts = [];
  for (let c = 0; c <= seg; c++) { const a = dir - arc / 2 + arc * c / seg, p = secPoint(sec, a, cl, e, new THREE.Vector3()); if (o.fx) o.fx(p, o.u ?? 0, a, 0); pts.push(p); }
  if (closed) pts.pop();
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg * 2, tube, 6, closed);
}

// a ridge raised down the front (angle 0) of a plate: amp metres at the centre line, fading over halfW radians
export const ridgeFx = (amp, halfW, u0 = 0, u1 = 1, dir = 0) => (p, u, a) => {
  const d = Math.abs(Math.atan2(Math.sin(a - dir), Math.cos(a - dir))); if (d > halfW || u < u0 || u > u1) return;
  const w = 1 - d / halfW, f = Math.min(1, (u - u0) / 0.15, (u1 - u) / 0.15);
  const k = amp * w * w * Math.max(0, f); p.x += Math.sin(a) * k; p.z += Math.cos(a) * k;
};
// combine several deformers
export const fxs = (...list) => (p, u, a, l) => { for (const f of list) if (f) f(p, u, a, l); };
// push the surface outward by k(u, a)
export const flareFx = k => (p, u, a) => { const d = k(u, a); p.x += Math.sin(a) * d; p.z += Math.cos(a) * d; };

// a point on the outer surface of a sweep at height fraction u and angle a, lifted `lift` further out (straps, cracks)
export function surf(secs, o, u, a, lift = 0) {
  const f = u * (secs.length - 1), i = Math.min(secs.length - 2, Math.floor(f)), t = f - i, A = secs[i], B = secs[i + 1] || A;
  const s = { y: A.y + (B.y - A.y) * t, cx: A.cx + (B.cx - A.cx) * t, rx: A.rx + (B.rx - A.rx) * t, zf: A.zf + (B.zf - A.zf) * t, zb: A.zb + (B.zb - A.zb) * t, cz: (A.cz ?? 0) + ((B.cz ?? 0) - (A.cz ?? 0)) * t, rad: mixRad(A.rad, B.rad, t) };
  const e = 2 / (o.sup ?? 2), cl = (typeof o.clear === 'function' ? o.clear(u) : o.clear ?? 0.015) + (o.th ?? 0.008) + lift, p = secPoint(s, a, cl, e, new THREE.Vector3());
  if (o.fx) o.fx(p, u, a, 0); return p;
}
// a section from a centre and radii (for pieces that aren't a body cross-section: shoulder caps, knee and elbow cups)
export const ring = (y, cx, cz, rx, rz = rx) => ({ y, cx, rx, zf: cz + rz, zb: cz - rz });

// Shell fur: n copies of a surface pushed out along its normals, drooping with gravity toward the tips. The vertex colour
// carries the shell's height (0.55 at the root .. 1 at the tips); the fur material darkens the roots by it and cuts the
// shells away between strands (knight.js). One merged mesh, one draw call.
export function furShells(geo, o = {}) {
  const n = o.n ?? 10, len = o.len ?? 0.03, droop = o.droop ?? 0.5, back = o.back ?? 0;
  const g = geo.index ? geo : geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, nv = P.count, ix = g.index ? g.index.array : Array.from({ length: nv }, (_, i) => i);
  const pos = new Float32Array(nv * 3 * (n + 1)), nor = new Float32Array(nv * 3 * (n + 1)), uv = new Float32Array(nv * 2 * (n + 1)), col = new Float32Array(nv * 3 * (n + 1)), idx = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, off = k * nv, sh = 0.55 + 0.45 * t;
    for (let i = 0; i < nv; i++) {
      const j = (off + i) * 3, nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      pos[j] = P.getX(i) + nx * len * t; pos[j + 1] = P.getY(i) + ny * len * t - droop * len * t * t; pos[j + 2] = P.getZ(i) + nz * len * t - back * len * t * t;
      nor[j] = nx; nor[j + 1] = ny; nor[j + 2] = nz; col[j] = col[j + 1] = col[j + 2] = sh;
      if (U) { uv[(off + i) * 2] = U.getX(i); uv[(off + i) * 2 + 1] = U.getY(i); }
    }
    for (let q = 0; q < ix.length; q++) idx.push(ix[q] + off);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(idx);
  return out;
}
