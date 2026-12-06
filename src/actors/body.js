// The character creator's options and the details built on the base body. The body itself is the realistic MakeHuman
// mesh (human.js, skinned in knight.js); here are the options, the materials, and the eyes, brows, hair, beard,
// markings and loincloth built in code. Armour slots hide the body parts they cover (knight.js), so taking a piece off
// shows what is underneath. An appearance is plain JSON, saved per character (ui/roster.js).
// Units are metres in each bone's own frame (the Knight faces +z, his left is +x).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz))); return g; };
const smerge = list => mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)), false);

// ---------------------------------------------------------------- options
export const BODY_TYPES = {
  a: { name: 'Type A', height: 1 },
  b: { name: 'Type B', height: 0.955 },
};
// [key, label, min, max, step]; sliders without numbers run -1…1
export const BODY_SLIDERS = [['height', 'Height', 0.92, 1.08, 0.005], ['build', 'Build (lean ↔ heavy)'], ['muscle', 'Muscle', 0, 1, 0.02], ['shoulders', 'Shoulders'],
  ['waist', 'Waist'], ['hips', 'Hips'], ['headSize', 'Head size'], ['neck', 'Neck']];
export const FACE_SLIDERS = [['faceW', 'Face width'], ['faceL', 'Face length'], ['jaw', 'Jaw'], ['chin', 'Chin'], ['cheek', 'Cheekbones'], ['brow', 'Brow ridge'],
  ['eyeSize', 'Eye size'], ['eyeGap', 'Eye spacing'], ['eyeTilt', 'Eye tilt'], ['noseLen', 'Nose length'], ['noseW', 'Nose width'], ['noseBridge', 'Nose bridge'],
  ['lips', 'Lips'], ['mouthW', 'Mouth width'], ['ears', 'Ears']];
export const FACE_PRESETS = {
  plain: { name: 'Plain' },
  weathered: { name: 'Weathered', jaw: 0.4, chin: 0.2, cheek: 0.5, brow: 0.6, noseLen: 0.3, noseBridge: 0.5, lips: -0.4, eyeSize: -0.3 },
  sharp: { name: 'Sharp', faceW: -0.4, faceL: 0.4, jaw: -0.3, chin: 0.5, cheek: 0.8, noseLen: 0.4, noseW: -0.5, eyeTilt: 0.5, lips: -0.2, mouthW: -0.3 },
  broad: { name: 'Broad', faceW: 0.7, faceL: -0.3, jaw: 0.9, chin: -0.2, brow: 0.8, noseW: 0.7, noseLen: -0.2, lips: 0.3, mouthW: 0.4, ears: 0.4 },
  gaunt: { name: 'Gaunt', faceW: -0.6, faceL: 0.6, jaw: 0.2, chin: 0.3, cheek: 1, brow: 0.5, eyeSize: -0.5, noseLen: 0.6, noseBridge: 0.8, lips: -0.7 },
  young: { name: 'Youthful', faceW: -0.1, faceL: -0.4, jaw: -0.5, chin: -0.4, cheek: -0.2, brow: -0.7, eyeSize: 0.6, noseLen: -0.5, noseW: -0.3, lips: 0.4 },
  stern: { name: 'Stern', jaw: 0.6, chin: 0.6, brow: 1, eyeSize: -0.6, eyeTilt: -0.4, noseBridge: 0.3, lips: -0.5, mouthW: 0.2 },
};
export const HAIR_STYLES = { bald: 'Bald', buzz: 'Buzzed', short: 'Short', swept: 'Swept back', long: 'Long', topknot: 'Top knot', braid: 'Braid', crest: 'Crest' };
export const BEARD_STYLES = { none: 'None', stubble: 'Stubble', short: 'Short', full: 'Full', goatee: 'Goatee', moustache: 'Moustache', long: 'Long' };
export const MARKS = { none: 'None', scarEye: 'Scar (eye)', scarCheek: 'Scar (cheek)', band: 'Paint band', stripes: 'Paint stripes', halfmask: 'Paint half-mask' };
export const UNDER_STYLES = { shorts: 'Shorts', loin: 'Loincloth', wraps: 'Wraps' };
export const SKIN_TONES = ['#f3d4c0', '#e8b998', '#d7a07c', '#c08a64', '#a56c4a', '#87553a', '#6a3f29', '#4a2c1d', '#a9a39c', '#8c9aa6'];
export const HAIR_COLOURS = ['#14110f', '#2b1d14', '#553723', '#7a3218', '#a5562b', '#c99f68', '#b8ad94', '#8c8984', '#e3dfd6', '#3a3f5a'];
export const EYE_COLOURS = ['#4a2f1c', '#7a5a2a', '#4f7a3a', '#3f6fa8', '#7c8794', '#c08a2a', '#9fd6ff', '#a02020'];
export const UNDER_COLOURS = ['#cfc2a4', '#7a7066', '#5c4433', '#24211f', '#6b1c22', '#28355e', '#3b4a33'];
export const PAINT_COLOURS = ['#7a1a1a', '#1d1d22', '#e8e2d8', '#2a4a7a', '#b07a2a', '#3d5f3a'];

export const DEFAULT_APPEARANCE = { type: 'a', height: 1, build: 0, muscle: 0.5, shoulders: 0, waist: 0, hips: 0, headSize: 0, neck: 0, face: {},
  skin: '#c08a64', eyes: '#4a2f1c', hair: 'short', beard: 'short', hairCol: '#3a2617', brows: 0.5, marks: 'none', markCol: '#7a1a1a', under: 'shorts', underCol: '#5c4433', top: false };

const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d);
const col = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const pick = (v, opts, d) => (v in opts ? v : d);
// a clean, complete appearance from anything (old saves, imports, hand edits)
export function normAppearance(o = {}) {
  const D = DEFAULT_APPEARANCE, ap = { type: o.type === 'b' ? 'b' : 'a' };
  ap.height = num(o.height, 0.92, 1.08, 1);
  for (const [k] of BODY_SLIDERS) if (k !== 'height') ap[k] = num(o[k], k === 'muscle' ? 0 : -1, 1, D[k]);
  ap.face = {}; for (const [k] of FACE_SLIDERS) ap.face[k] = num(o.face && o.face[k], -1, 1, 0);
  ap.skin = col(o.skin, D.skin); ap.eyes = col(o.eyes, D.eyes); ap.hairCol = col(o.hairCol, D.hairCol); ap.markCol = col(o.markCol, D.markCol); ap.underCol = col(o.underCol, D.underCol);
  ap.hair = pick(o.hair, HAIR_STYLES, D.hair); ap.beard = pick(o.beard, BEARD_STYLES, D.beard); ap.marks = pick(o.marks, MARKS, D.marks); ap.under = pick(o.under, UNDER_STYLES, D.under);
  ap.brows = num(o.brows, 0, 1, D.brows); ap.top = typeof o.top === 'boolean' ? o.top : ap.type === 'b';
  return ap;
}
export function defaultAppearance(type = 'a') {
  return normAppearance(type === 'b' ? { ...DEFAULT_APPEARANCE, type: 'b', beard: 'none', hair: 'long', hairCol: '#553723', muscle: 0.35, brows: 0.3, top: true } : DEFAULT_APPEARANCE);
}
const rnd = (a, b) => a + Math.random() * (b - a), any = a => a[Math.floor(Math.random() * a.length)];
export function randomFace() { const f = {}; for (const [k] of FACE_SLIDERS) f[k] = +(rnd(-1, 1) * Math.random()).toFixed(2); return f; }
export function randomAppearance(type = Math.random() < 0.5 ? 'a' : 'b') {
  const ap = defaultAppearance(type);
  Object.assign(ap, { height: +rnd(0.94, 1.06).toFixed(3), build: +rnd(-0.7, 0.7).toFixed(2), muscle: +rnd(0.1, 0.9).toFixed(2), shoulders: +rnd(-0.6, 0.6).toFixed(2),
    waist: +rnd(-0.6, 0.6).toFixed(2), hips: +rnd(-0.6, 0.6).toFixed(2), neck: +rnd(-0.5, 0.5).toFixed(2), face: randomFace(),
    skin: any(SKIN_TONES.slice(0, 8)), eyes: any(EYE_COLOURS.slice(0, 6)), hairCol: any(HAIR_COLOURS.slice(0, 9)), brows: +rnd(0.2, 0.9).toFixed(2),
    hair: any(Object.keys(HAIR_STYLES)), beard: type === 'a' ? any(Object.keys(BEARD_STYLES)) : 'none', marks: Math.random() < 0.7 ? 'none' : any(Object.keys(MARKS)),
    markCol: any(PAINT_COLOURS), under: any(Object.keys(UNDER_STYLES)), underCol: any(UNDER_COLOURS) });
  return normAppearance(ap);
}

// ---------------------------------------------------------------- materials
function streakTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 520; i++) { const v = Math.round(rnd(120, 255)); g.fillStyle = `rgba(${v},${v},${v},${rnd(0.25, 0.7).toFixed(2)})`; g.fillRect(Math.random() * 256, 0, rnd(0.5, 1.8), 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 1); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function bodyMats() {
  const S = o => new THREE.MeshStandardMaterial({ metalness: 0, ...o });
  return {
    skin: S({ color: '#c08a64', roughness: 0.56 }), lip: S({ color: '#9a5a4a', roughness: 0.42 }), scar: S({ color: '#d29a86', roughness: 0.45 }),
    eyeW: S({ color: '#ebe5da', roughness: 0.22 }), mouth: S({ color: '#1a0c0a', roughness: 1 }), iris: S({ color: '#4a2f1c', roughness: 0.18 }), pupil: S({ color: '#070606', roughness: 0.3 }),
    hair: S({ color: '#2b1d14', roughness: 0.66, map: streakTexture(), side: THREE.DoubleSide }), stubble: S({ color: '#6a4a38', roughness: 0.85 }),
    under: S({ color: '#5c4433', roughness: 0.92, side: THREE.DoubleSide }), underDark: S({ color: '#2a1f17', roughness: 0.75 }),
    paint: S({ color: '#7a1a1a', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
}
export function applyBodyColours(m, ap) {
  const skin = new THREE.Color(ap.skin), hair = new THREE.Color(ap.hairCol);
  m.skin.color.copy(skin); m.lip.color.copy(skin).multiply(new THREE.Color(0.84, 0.6, 0.58)); m.scar.color.copy(skin).lerp(new THREE.Color('#e9b4a4'), 0.45);
  m.hair.color.copy(hair); m.stubble.color.copy(skin).lerp(hair, 0.5);
  m.iris.color.set(ap.eyes); m.under.color.set(ap.underCol); m.underDark.color.set(ap.underCol).multiplyScalar(0.42); m.paint.color.set(ap.markCol);
}

// ---------------------------------------------------------------- geometry helpers
// a tube along points whose radius tapers from r0 to r1 (brows, scars, a pointed beard)
function taper(points, r0, r1, seg = 16, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, radial, false), pos = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i <= seg; i++) { const c = curve.getPointAt(i / seg), r = lerp(r0, r1, i / seg) * Math.min(1, 0.4 + i / 2) * Math.min(1, 0.4 + (seg - i) / 2);   // rounded ends
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; pos.setXYZ(k, c.x + n.getX(k) * r, c.y + n.getY(k) * r, c.z + n.getZ(k) * r); } }
  g.computeVertexNormals(); return g;
}
// average the normals across a SphereGeometry's seam column and at its poles (no shading crease)
function fixSphere(g, W, H) {
  const n = g.attributes.normal, row = W + 1, acc = (list) => { let x = 0, y = 0, z = 0; for (const i of list) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const l = Math.hypot(x, y, z) || 1; for (const i of list) n.setXYZ(i, x / l, y / l, z / l); };
  for (let iy = 0; iy <= H; iy++) acc(iy === 0 || iy === H ? Array.from({ length: row }, (_, k) => iy * row + k) : [iy * row, iy * row + W]);
}

// ---------------------------------------------------------------- the head details
// The skin itself is the MakeHuman mesh (human.js); here: eyes, brows, hair, beard and markings, in the head bone's
// frame. HM = head landmarks from human.js: C (head centre), RX/RY/RZ (rough radii), rad(dir) (skin distance from the
// centre per direction), zAt(x, y) (skin depth seen from the front), eyes, eyeR, mouthY, mouthW, noseY — all relative to C.
const HW = 64, HH = 48;   // shell sphere resolution
const HAIRLINE = [[0, 0.56], [0.35, 0.53], [0.62, 0.4], [0.9, 0.3], [1.25, 0.18], [1.7, 0.1], [2.15, -0.22], [2.6, -0.5], [3.15, -0.58]];
const tab = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
const HAIR_DEF = {
  buzz: { mat: 'stubble', off: 0.0018 }, short: { off: 0.008, vol: 0.004 }, swept: { off: 0.015, vol: 0.012, back: 0.014, nape: -0.74 },
  long: { off: 0.013, vol: 0.006, nape: -0.76, ears: -0.32, curtain: true }, topknot: { off: 0.006, bun: true }, braid: { off: 0.006, nape: -0.66, braid: true },
  crest: { mat: 'stubble', off: 0.0018, crest: true },
};
const BEARD_DEF = { stubble: { mat: 'stubble', off: 0.0013 }, short: { off: 0.0055 }, full: { off: 0.008, chin: 0.018 }, goatee: { off: 0.006, goatee: true },
  moustache: { off: 0.005, stache: true }, long: { off: 0.008, chin: 0.016, point: true } };

function headFns(HM) {
  const { RX, RY, RZ, C } = HM;
  if (!HM.skinR) {   // where each shell-sphere direction leaves the skin (rays from the centre; misses filled from neighbours)
    const U = Float32Array.from(new THREE.SphereGeometry(1, HW, HH, -Math.PI / 2).attributes.position.array), n = U.length / 3, R = new Float32Array(n), d = V(0, 0, 0), row = HW + 1;
    for (let i = 0; i < n; i++) { d.set(U[i * 3] * RX, U[i * 3 + 1] * RY, U[i * 3 + 2] * RZ).normalize(); R[i] = HM.ray(d.x, d.y, d.z); }
    for (let it = 0; it < 200; it++) { let miss = 0; const R2 = R.slice();
      for (let i = 0; i < n; i++) { if (R[i] >= 0) continue; const ix = i % row, iy = (i / row) | 0; let s2 = 0, c = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const y = iy + dy; if (y < 0 || y > HH) continue; const j = y * row + (((ix + dx) % HW) + HW) % HW; if (R[j] >= 0) { s2 += R[j]; c++; } }
        if (c) R2[i] = s2 / c; else miss++; }
      R.set(R2); for (let y = 0; y <= HH; y++) R[y * row + HW] = R[y * row]; if (!miss) break; }
    HM.skinR = { U, R };
  }
  // shell-sphere vertex i → the skin (metres, relative to the head centre)
  function P(i, o) { const { U, R } = HM.skinR; return o.set(U[i * 3] * RX, U[i * 3 + 1] * RY, U[i * 3 + 2] * RZ).normalize().multiplyScalar(R[i] > 0 ? R[i] : (RX + RY + RZ) / 3); }
  // A shell over the head: depth(u, v, w, p) is a signed distance into the covered area (metres, < 0 outside), thick(d, …)
  // its extra thickness. Near the edge the shell dips under the skin in proportion to the distance, so its edge is where it
  // meets the skin (a clean line, not the stair-step of whole triangles). base = the lift over the skin inside.
  function shell(depth, thick, base = 0.0016, extra) {
    const g = new THREE.SphereGeometry(1, HW, HH, -Math.PI / 2), p = g.attributes.position, U = Float32Array.from(p.array), o = V(0, 0, 0), q = V(0, 0, 0), D = depth ? new Float32Array(p.count) : null;
    for (let i = 0; i < p.count; i++) { const u = U[i * 3], v = U[i * 3 + 1], w = U[i * 3 + 2]; P(i, o);
      if (D) { const d = D[i] = depth(u, v, w, o), off = d >= 0 ? Math.min(d * 0.6, base) + (thick ? thick(d, u, v, w, o) : 0) : Math.max(d * 0.6, -0.004);
        q.copy(o).normalize().lerp(q.set(u / RX, v / RY, w / RZ).normalize(), 0.5).normalize(); o.addScaledVector(q, off); if (extra) extra(u, v, w, o, d); }
      p.setXYZ(i, o.x + C.x, o.y + C.y, o.z + C.z); }
    if (D) {
      // edge vertices slide to where the covered area ends (between them and their deepest covered neighbour), just under
      // the skin: the edge follows the true outline instead of the shell's triangles
      const row = HW + 1;
      for (let i = 0; i < p.count; i++) {
        if (D[i] > 0) continue; const ix = i % row, iy = (i / row) | 0; let bj = -1, bd = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const y = iy + dy; if (y < 0 || y > HH) continue; const j = y * row + (((ix + dx) % HW) + HW) % HW; if (D[j] > bd) { bd = D[j]; bj = j; } }
        if (bj < 0) continue;
        const t = D[i] / (D[i] - bd); q.set(lerp(U[i * 3], U[bj * 3], t), lerp(U[i * 3 + 1], U[bj * 3 + 1], t), lerp(U[i * 3 + 2], U[bj * 3 + 2], t)).normalize();
        const u = q.x, v = q.y, w = q.z; o.set(u * RX, v * RY, w * RZ).normalize(); const r = HM.ray(o.x, o.y, o.z), R = HM.skinR.R;
        o.multiplyScalar(r > 0 ? r : lerp(R[i], R[bj], t)); q.set(u / RX, v / RY, w / RZ).normalize(); o.addScaledVector(q, -0.0006); p.setXYZ(i, o.x + C.x, o.y + C.y, o.z + C.z);
      }
      const ix = g.index.array, out = []; for (let t = 0; t < ix.length; t += 3) if (D[ix[t]] > 0 || D[ix[t + 1]] > 0 || D[ix[t + 2]] > 0) out.push(ix[t], ix[t + 1], ix[t + 2]); g.setIndex(out);
    }
    g.computeVertexNormals(); fixSphere(g, HW, HH); return g;
  }
  return { P, shell };
}

// c = { at(bone, part) → container, mesh(geo, mat, parent, x, y, z), m: materials }
export function buildHead(c, ap, HM) {
  const m = c.m, box = c.at('head', 'head'), H = headFns(HM), C = HM.C, mesh = (g, mat) => c.mesh(g, mat, box), zAt = HM.zAt;
  const at = (x, y, z) => V(x + C.x, y + C.y, z + C.z), aOf = (u, w) => Math.abs(Math.atan2(u, w));
  // eyes: ball with iris and pupil caps, set in the skin's sockets
  const er = HM.eyeR, tilt = 0.1 * ap.face.eyeTilt;
  HM.eyes.forEach((e, k) => { const sd = k ? 1 : -1, eg = new THREE.Group(); eg.position.copy(at(e.x, e.y, e.z)); eg.rotation.set(0.04, sd * 0.06, sd * tilt); box.add(eg);
    c.mesh(new THREE.SphereGeometry(er, 24, 16), m.eyeW, eg);
    c.mesh(T(new THREE.SphereGeometry(er * 1.004, 24, 6, 0, Math.PI * 2, 0, 0.4), 0, 0, 0, Math.PI / 2), m.iris, eg);
    c.mesh(T(new THREE.SphereGeometry(er * 1.008, 16, 4, 0, Math.PI * 2, 0, 0.17), 0, 0, 0, Math.PI / 2), m.pupil, eg); });
  const ex = Math.abs(HM.eyes[1].x), ey = HM.eyes[1].y, eu = er * 0.95;
  // brows along the brow ridge
  const bt = 0.0022 + 0.003 * ap.brows;
  mesh(smerge([-1, 1].map(sd => taper([[-1.25, 1.55], [-0.2, 1.85], [0.95, 1.8], [1.75, 1.2]].map(([x, y]) => { const px = sd * (ex + x * eu), py = ey + y * eu; return at(px, py, zAt(px, py) + bt * 0.35); }), bt, bt * 0.45, 14, 6))), m.hair);
  const my = HM.mouthY, mw = HM.mouthW, tipY = HM.noseY;
  // markings
  const mk = ap.marks;
  if (mk === 'scarEye') mesh(smerge([[[ex - 0.012, ey + 0.05], [ex - 0.005, ey + 0.034], [ex, ey + 0.02]], [[ex + 0.009, ey - 0.02], [ex + 0.016, ey - 0.036], [ex + 0.024, ey - 0.054]]].map(seg => taper(seg.map(([x, y]) => at(x, y, zAt(x, y) + 0.0008)), 0.0024, 0.0014, 10, 6))), m.scar);
  if (mk === 'scarCheek') mesh(taper([[-ex - 0.003, ey - 0.02], [-ex - 0.017, ey - 0.036], [-ex - 0.027, ey - 0.06], [-ex - 0.023, ey - 0.088]].map(([x, y]) => at(x, y, zAt(x, y) + 0.0008)), 0.0026, 0.0014, 14, 6), m.scar);
  const mn = (...a) => Math.min(...a), mx = (...a) => Math.max(...a), side = (u, w, lim) => (lim - aOf(u, w)) * 0.05;   // signed-distance helpers
  const paint = { band: (u, v, w, p) => mn(0.016 - Math.abs(p.y - ey - 0.002), side(u, w, 1.65)),
    stripes: (u, v, w, p) => mn((w - 0.3) * 0.05, mx(mn(0.005 - Math.abs(Math.abs(p.x) - ex), ey - 0.01 - p.y, p.y - ey + 0.072), mn(0.0045 - Math.abs(p.x), p.y - ey - 0.03, ey + 0.098 - p.y))),
    halfmask: (u, v, w, p) => mn(tipY + 0.004 - p.y, side(u, w, 1.7)) }[mk];
  if (paint) mesh(H.shell(paint, null, 0.0009), m.paint);
  // hair (its own part: a hood hides the hair but not the face)
  const hd = HAIR_DEF[ap.hair];
  if (hd) {
    const hbox = c.at('head', 'hair'), mesh = (g, mat) => c.mesh(g, mat, hbox);
    const hl = (u, v, w) => { const a = aOf(u, w); let h = tab(HAIRLINE, a); if (hd.nape) h = lerp(h, hd.nape, sm(2.2, 3.1, a)); if (hd.ears) h = lerp(h, hd.ears, sm(1.15, 1.45, a) * (1 - sm(2.3, 2.9, a))); return h; };
    const hd0 = (u, v, w) => (v - hl(u, v, w)) * 0.127;   // metres above the hairline
    const thick = (d, u, v) => hd.off * sm(0, 0.04, d) + (hd.vol || 0) * sm(0.2, 1, v);
    const extra = hd.back ? (u, v, w, o, d) => { if (d > 0) { o.z -= hd.back * sm(0.1, 1, v); o.y += 0.004 * sm(0.5, 1, v); } } : null;
    if (hd.crest) { mesh(H.shell((u, v, w) => mn(hd0(u, v, w), (Math.abs(u) - 0.2) * 0.1), null, 0.0018), m.stubble);
      mesh(H.shell((u, v, w) => mn(hd0(u, v, w) + 0.006, (0.24 - Math.abs(u)) * 0.1), (d, u, v) => 0.03 * sm(0.24, 0.05, Math.abs(u)) * sm(-0.3, 0.6, v)), m.hair); }
    else mesh(H.shell(hd0, hd.mat ? null : thick, hd.mat ? hd.off : 0.0016, extra), m[hd.mat || 'hair']);
    const back = -HM.RZ, wide = HM.RX;
    if (hd.curtain) { const g = new THREE.CylinderGeometry(wide * 1.12, wide * 1.85, 0.21, 28, 6, true, Math.PI - 1.7, 3.4), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.095) p.setY(i, y + 0.014 * Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 9)); }
      g.computeVertexNormals(); mesh(T(g, C.x, C.y - 0.115, C.z - 0.016), m.hair); }
    if (hd.bun) mesh(smerge([T(new THREE.SphereGeometry(0.036, 18, 12), C.x, C.y + HM.RY * 0.8, C.z + back * 0.62, 0, 0, 0, 1, 0.9, 1), T(new THREE.TorusGeometry(0.026, 0.006, 6, 18), C.x, C.y + HM.RY * 0.64, C.z + back * 0.5, -0.9)]), m.hair);
    if (hd.braid) mesh(smerge([...Array.from({ length: 7 }, (_, k) => { const t = k / 6; return T(new THREE.SphereGeometry(0.019 - t * 0.007, 12, 10), C.x + (k % 2 ? 1 : -1) * 0.003, C.y - 0.085 - t * 0.23, C.z + back * 0.98 - t * 0.04, 0.15, 0, 0, 1, 1.4, 0.9); }),
      T(new THREE.TorusGeometry(0.011, 0.004, 6, 14), C.x, C.y - 0.33, C.z + back * 0.98 - 0.042, Math.PI / 2)]), m.hair);
  }
  // beard
  const bd = BEARD_DEF[ap.beard];
  if (bd) {
    const depth = (u, v, w, p) => {   // signed distance into the beard (metres)
      const a = aOf(u, w), ax = Math.abs(p.x), y = p.y;
      const lips = (Math.hypot(ax / (mw + 0.004), (y - my) / 0.01) - 1) * 0.008;   // the lips stay clear
      const stache = mn((w - 0.45) * 0.05, mw + 0.008 - ax, y - my, tipY - 0.006 - y);
      let r;
      if (bd.stache) r = mx(stache, mn((w - 0.45) * 0.05, ax - mw + 0.002, mw + 0.01 - ax, my + 0.004 - y, y - my + 0.03));
      else if (bd.goatee) r = mx(stache, mn((w - 0.2) * 0.05, mw + 0.006 - ax, my - y));
      else { const cl = lerp(tipY - 0.006, ey - 0.03, sm(0.02, 0.085, ax)), face = cl - y, sideB = ey - 0.02 - 0.06 * sm(1.0, 1.75, a) - y;
        r = mn(lerp(face, sideB, sm(0.8, 1.2, a)), side(u, w, 1.75), (0.14 - v) * 0.05); }   // below the cheek line (mouth corner → sideburn → under the jaw)
      return mn(r, lips);
    };
    mesh(H.shell(depth, bd.mat ? null : d => bd.off * sm(0, 0.012, d), bd.mat ? bd.off : 0.0014,
      bd.chin ? (u, v, w, o, d) => { if (d <= 0) return; const k = sm(-0.55, -0.98, v) * sm(-0.2, 0.6, w); o.y -= bd.chin * k; o.z += bd.chin * 0.4 * k; } : null), m[bd.mat || 'hair']);
    if (bd.point) { const cy = my - 0.04, z0 = zAt(0, cy); mesh(taper([at(0, cy, z0 - 0.004), at(0, cy - 0.05, z0 + 0.004), at(0, cy - 0.105, z0 + 0.014)], 0.026, 0.005, 14, 10), m.hair); }
  }
}
// loincloth: a cloth flap front and back, hanging from the hips bone (they swing; knight.js animates `userData.flap`)
export function buildFlaps(c, ap, flapZ) {
  if (ap.under !== 'loin') return;
  const hp = c.at('hips', 'torso');
  for (const [side, z] of [['front', flapZ[0] + 0.006], ['back', flapZ[1] - 0.006]]) {
    const f = new THREE.Group(); f.position.set(0, 0.02, z); f.userData.flap = side; hp.add(f);
    const g = new THREE.BoxGeometry(0.17, 0.34, 0.008, 4, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.15) p.setX(i, p.getX(i) * (1 - (-0.15 - y) * 1.2)); }
    g.computeVertexNormals(); c.mesh(g, c.m.under, f, 0, -0.17, 0);
  }
}
// which body parts each armour slot covers (a variant may override with `covers: [...]`)
export const COVERS = { head: ['head', 'hair'], body: ['torso'], arms: ['armUp', 'armLo', 'hand'], legs: ['thigh', 'shin', 'foot'] };
