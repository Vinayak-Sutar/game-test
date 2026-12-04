// Base body for the character creator: skin, face, eyes, hair, beard, markings and underclothes, all built in code on
// the Knight's bones (no textures, no imported models). Armour slots hide the body parts they cover (knight.js), so
// taking a piece off shows what is underneath. An appearance is plain JSON, saved per character (ui/roster.js).
// Units are metres in each bone's own frame (the Knight faces +z, his left is +x).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const G = (dx, dy, rx, ry) => Math.exp(-(dx * dx) / (rx * rx) - (dy * dy) / (ry * ry));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz))); return g; };
const smerge = list => mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)), false);

// ---------------------------------------------------------------- options
export const BODY_TYPES = {
  a: { name: 'Type A', sh: 0.285, chest: 0.198, waist: 0.156, hip: 0.165, pec: 0.017, bust: 0, girth: 1, leg: 1, height: 1, jaw: 0.15, brow: 0.3, neck: 1, apple: 1 },
  b: { name: 'Type B', sh: 0.262, chest: 0.172, waist: 0.128, hip: 0.182, pec: 0.005, bust: 0.034, girth: 0.86, leg: 0.95, height: 0.955, jaw: -0.3, brow: -0.45, neck: 0.84, apple: 0 },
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
const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
// A smooth tube through cross-section keys [y, halfWidth, frontDepth (+z), backDepth (-z), cx, cz], Catmull-Rom
// interpolated (`div` rings per key). bump(a, y, x, z) pushes the surface outward (a: angle round the ring, 0 = front).
// grow thickens it (clothes over skin); y0…y1 keeps just a band of it. The seam runs down the back.
function loft(keys0, { seg = 32, div = 4, grow = 0, y0 = -Infinity, y1 = Infinity, bump = null, caps = true } = {}) {
  const K = keys0.map(k => [k[0], k[1], k[2], k[3], k[4] || 0, k[5] || 0]), R = [];
  for (let i = 0; i < K.length - 1; i++) for (let s = 0; s < div; s++) R.push(K[0].map((_, j) => cr(K[Math.max(0, i - 1)][j], K[i][j], K[i + 1][j], K[Math.min(K.length - 1, i + 2)][j], s / div)));
  R.push(K[K.length - 1]);
  const lo = Math.min(y0, y1), hi = Math.max(y0, y1), rings = R.filter(r => r[0] >= lo - 1e-6 && r[0] <= hi + 1e-6), n = rings.length;
  const pos = [], uv = [], idx = [], P = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a, b, c, d) => { const A = P(a), n2 = P(b).sub(A).cross(P(c).sub(A)); if (n2.dot(d) < 0) idx.push(a, c, b); else idx.push(a, b, c); };
  for (let i = 0; i < n; i++) { const [y, w0, f0, b0, cx, cz] = rings[i], w = w0 + grow, f = f0 + grow, b = b0 + grow;
    for (let j = 0; j <= seg; j++) { const a = Math.PI + j / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), d = c >= 0 ? f : b; let x = w * s, z = d * c;
      if (bump) { const nx = s / w, nz = c / d, nl = Math.hypot(nx, nz) || 1, k = bump(a, y, x, z); x += nx / nl * k; z += nz / nl * k; }
      pos.push(cx + x, y, cz + z); uv.push(j / seg, i / Math.max(1, n - 1)); } }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1, out = P(a).sub(V(rings[i][4], rings[i][0], rings[i][5])); out.y = 0;
    tri(a, b, a + 1, out); tri(b, b + 1, a + 1, out); }
  if (caps) for (const [ri, nb] of [[0, 1], [n - 1, n - 2]]) { const r = rings[ri], ci = pos.length / 3; pos.push(r[4], r[0], r[5]); uv.push(0.5, ri ? 1 : 0);
    const d = V(0, Math.sign(r[0] - rings[nb][0]) || 1, 0); for (let j = 0; j < seg; j++) tri(ci, ri * (seg + 1) + j, ri * (seg + 1) + j + 1, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const nr = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * (seg + 1), b = a + seg; const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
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

// ---------------------------------------------------------------- the head
const HC = 0.165, HW = 64, HH = 48;   // head centre above the head bone (the base of the neck); sphere resolution
const HAIRLINE = [[0, 0.56], [0.35, 0.53], [0.62, 0.4], [0.9, 0.3], [1.25, 0.18], [1.7, 0.1], [2.15, -0.22], [2.6, -0.5], [3.15, -0.58]];
const tab = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
const HAIR_DEF = {
  buzz: { mat: 'stubble', off: 0.0018 }, short: { off: 0.008, vol: 0.004 }, swept: { off: 0.015, vol: 0.012, back: 0.014, nape: -0.74 },
  long: { off: 0.013, vol: 0.006, nape: -0.76, ears: -0.32, curtain: true }, topknot: { off: 0.006, bun: true }, braid: { off: 0.006, nape: -0.66, braid: true },
  crest: { mat: 'stubble', off: 0.0018, crest: true },
};
const BEARD_DEF = { stubble: { mat: 'stubble', off: 0.0013 }, short: { off: 0.0055 }, full: { off: 0.008, chin: 0.018 }, goatee: { off: 0.006, goatee: true },
  moustache: { off: 0.005, stache: true }, long: { off: 0.008, chin: 0.016, point: true } };

function headFns(ap) {
  const F = ap.face, TY = BODY_TYPES[ap.type];
  const RX = 0.084 * (1 + 0.055 * F.faceW), RY = 0.127 * (1 + 0.045 * F.faceL), RZ = 0.106;
  const jawK = 0.3 - 0.1 * (F.jaw + TY.jaw), eyeX = 0.031 + 0.0045 * F.eyeGap, browK = F.brow + TY.brow;
  // unit sphere point → head surface (metres, relative to the head centre)
  function P(u, v, w, o) {
    let x = u * RX, y = v * RY, z = w * RZ;
    const low = sm(0.1, -1, v), fr = sm(-0.3, 0.5, w), bk = sm(0.1, -0.9, w);
    x *= 1 - low * jawK * (0.35 + 0.65 * fr);                       // the lower face narrows to the jaw
    z *= 1 - 0.4 * low * bk;                                           // the skull curves in under the back into the neck
    if (w < 0) z *= 1 + 0.07 * sm(-0.5, 0.6, v);                      // fuller back of the skull
    if (v > 0.25 && w > 0) z -= 0.012 * sm(0.25, 1, v) * w;          // the forehead slopes back
    const ff = sm(0.2, 0.7, w), ax = Math.abs(x), sx = Math.sign(x) || 1;
    z += ff * Math.max(0.0005, 0.004 + 0.0045 * browK) * G(ax - 0.03, y - 0.026, 0.038, 0.011);   // brow ridge
    z -= ff * 0.0105 * G(ax - eyeX, y - 0.002, 0.021, 0.013);                                       // eye sockets
    const cb = (0.0035 + 0.0035 * F.cheek) * G(ax - 0.056, y + 0.024, 0.026, 0.016) * sm(-0.1, 0.5, w); x += sx * cb; z += cb * 0.5;   // cheekbones
    z += ff * 0.0065 * G(x, y + 0.072, 0.03, 0.026);                                                // round the mouth
    z += ff * (0.005 + 0.005 * F.chin) * G(x, y + 0.112, 0.021 + 0.005 * F.jaw, 0.017);            // chin
    y -= 0.008 * F.chin * sm(-0.55, -0.95, v) * fr;
    x -= sx * 0.0025 * G(ax - 0.078, y - 0.035, 0.02, 0.025);                                     // temples
    return o.set(x, y, z);
  }
  // A shell over the head: depth(u, v, w, p) is a signed distance into the covered area (metres, < 0 outside), thick(d, …)
  // its extra thickness. Near the edge the shell dips under the skin in proportion to the distance, so its edge is where it
  // meets the skin (a clean line, not the stair-step of whole triangles). base = the lift over the skin inside.
  function shell(depth, thick, base = 0.0016, extra) {
    const g = new THREE.SphereGeometry(1, HW, HH, -Math.PI / 2), p = g.attributes.position, U = Float32Array.from(p.array), o = V(0, 0, 0), q = V(0, 0, 0), D = depth ? new Float32Array(p.count) : null;
    for (let i = 0; i < p.count; i++) { const u = U[i * 3], v = U[i * 3 + 1], w = U[i * 3 + 2]; P(u, v, w, o);
      if (D) { const d = D[i] = depth(u, v, w, o), off = d >= 0 ? Math.min(d * 0.6, base) + (thick ? thick(d, u, v, w, o) : 0) : Math.max(d * 0.6, -0.004);
        q.set(u / RX, v / RY, w / RZ).normalize(); o.addScaledVector(q, off); if (extra) extra(u, v, w, o, d); }
      p.setXYZ(i, o.x, o.y + HC, o.z); }
    if (D) { const ix = g.index.array, out = []; for (let t = 0; t < ix.length; t += 3) if (D[ix[t]] > 0 || D[ix[t + 1]] > 0 || D[ix[t + 2]] > 0) out.push(ix[t], ix[t + 1], ix[t + 2]); g.setIndex(out); }
    g.computeVertexNormals(); fixSphere(g, HW, HH); return g;
  }
  return { P, shell, RX, RY, RZ, eyeX, F, TY };
}

function buildHead(c, ap, D) {
  const m = c.m, box = c.at('head', 'head'), H = headFns(ap), F = ap.face, mesh = (g, mat) => c.mesh(g, mat, box);
  const skull = H.shell(null); mesh(skull, m.skin);
  const ray = new THREE.Raycaster(), probe = new THREE.Mesh(skull, new THREE.MeshBasicMaterial()), dn = V(0, 0, -1);
  const zAt = (x, y) => { ray.set(V(x, y + HC, 0.4), dn); const h = ray.intersectObject(probe, false)[0]; return h ? h.point.z : 0.09; };
  // neck (with an Adam's apple on type A)
  const nk = D.nk, apple = H.TY.apple;
  mesh(loft([[-0.08, 0.085 * nk, 0.066 * nk, 0.075 * nk, 0, -0.008], [-0.02, 0.064 * nk, 0.056 * nk, 0.062 * nk, 0, -0.01], [0.04, 0.056 * nk, 0.052 * nk, 0.056 * nk, 0, -0.012], [0.12, 0.054 * nk, 0.05 * nk, 0.055 * nk, 0, -0.018], [0.17, 0.05 * nk, 0.045 * nk, 0.05 * nk, 0, -0.026]],
    { seg: 24, div: 3, bump: (a, y) => apple * 0.006 * G(Math.sin(a) * 3, y - 0.085, 0.5, 0.014) * Math.max(0, Math.cos(a)) }), m.skin);
  const hd = HAIR_DEF[ap.hair];
  // ears (long hair covers them)
  if (!(hd && hd.ears)) { const ek = 1 + 0.2 * F.ears;
    mesh(smerge([-1, 1].flatMap(sd => [T(new THREE.SphereGeometry(1, 16, 12), sd * (H.RX + 0.003), HC - 0.006, -0.01, 0, -sd * 0.4, sd * 0.12, 0.011, 0.029 * ek, 0.019 * ek),
      T(new THREE.SphereGeometry(1, 10, 8), sd * (H.RX + 0.006), HC - 0.028 * ek, -0.006, 0, -sd * 0.4, 0, 0.008, 0.01, 0.011)])), m.skin); }
  // eyes: ball, iris and pupil caps, lids, a dark lash line
  const er = 0.0118 * (1 + 0.1 * F.eyeSize), tilt = 0.14 * F.eyeTilt;
  for (const sd of [-1, 1]) {
    const ex = sd * H.eyeX, zs = zAt(ex, 0.002), eg = new THREE.Group(); eg.position.set(ex, HC + 0.002, zs - er * 0.42); eg.rotation.z = sd * tilt; box.add(eg);
    c.mesh(new THREE.SphereGeometry(er, 20, 14), m.eyeW, eg);
    c.mesh(T(new THREE.SphereGeometry(er * 1.004, 20, 6, 0, Math.PI * 2, 0, 0.6), 0, 0, 0, Math.PI / 2), m.iris, eg);
    c.mesh(T(new THREE.SphereGeometry(er * 1.008, 14, 4, 0, Math.PI * 2, 0, 0.26), 0, 0, 0, Math.PI / 2), m.pupil, eg);
    const up = new THREE.Group(), lo = new THREE.Group(); up.rotation.x = 0.4; lo.rotation.x = -0.3; eg.add(up, lo);
    c.mesh(new THREE.SphereGeometry(er * 1.1, 22, 10, 0, Math.PI * 2, 0, 0.88), m.skin, up);
    c.mesh(new THREE.SphereGeometry(er * 1.08, 22, 8, 0, Math.PI * 2, Math.PI - 0.9, 0.9), m.skin, lo);
    const lash = []; for (let k = 0; k <= 10; k++) { const ph = Math.PI / 2 - 1.25 + k / 10 * 2.5, th = 0.88, r = er * 1.11; lash.push(V(-r * Math.cos(ph) * Math.sin(th), r * Math.cos(th), r * Math.sin(ph) * Math.sin(th))); }
    c.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lash), 16, 0.0011, 5), m.pupil, up);
  }
  // brows
  const bt = 0.0026 + 0.0036 * ap.brows;
  mesh(smerge([-1, 1].map(sd => taper([[0.012, 0.025], [0.027, 0.031], [0.044, 0.031], [0.058, 0.022]].map(([x, y]) => V(sd * x, y + HC, zAt(sd * x, y) + bt * 0.5)), bt, bt * 0.45, 14, 6))), m.hair);
  // nose: bridge, tip, wings, nostrils
  const nw = 1 + 0.18 * F.noseW, tipY = -0.043 - 0.007 * F.noseLen, proj = 0.02 + 0.005 * F.noseLen, zt = zAt(0, tipY);
  mesh(smerge([taper([V(0, 0.016 + HC, zAt(0, 0.016) - 0.001), V(0, -0.006 + HC, zAt(0, -0.006) + 0.007 + 0.0035 * F.noseBridge), V(0, tipY + 0.01 + HC, zAt(0, tipY + 0.01) + proj * 0.82)], 0.0042 * nw, 0.0075 * nw, 12, 10),
    T(new THREE.SphereGeometry(0.0085 * nw, 16, 12), 0, tipY + 0.005 + HC, zt + proj - 0.007, 0, 0, 0, 1, 0.95, 0.9),
    ...[-1, 1].map(sd => T(new THREE.SphereGeometry(0.0062 * nw, 14, 10), sd * 0.0102 * nw, tipY + 0.002 + HC, zt + 0.004, 0, 0, 0, 1, 0.75, 1.15))]), m.skin);
  mesh(smerge([-1, 1].map(sd => T(new THREE.SphereGeometry(0.0028, 8, 6), sd * 0.0052 * nw, tipY - 0.0035 + HC, zt + proj * 0.62, 0, 0, 0, 1.3, 0.6, 1))), m.mouth);
  // mouth: lips bent round the face, a dark line between
  const my = -0.074, mw = 0.021 * (1 + 0.16 * F.mouthW), lk = 1 + 0.35 * F.lips, zm = zAt(0, my), bend = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 * 7.5); g.computeVertexNormals(); return g; };
  mesh(bend(smerge([T(new THREE.SphereGeometry(1, 24, 12), 0, my + 0.0038 * lk + HC, zm - 0.0025, 0, 0, 0, mw, 0.0042 * lk, 0.0065), T(new THREE.SphereGeometry(1, 24, 12), 0, my - 0.0048 * lk + HC, zm - 0.003, 0, 0, 0, mw * 0.9, 0.005 * lk, 0.007)])), m.lip);
  mesh(bend(new THREE.BoxGeometry(mw * 1.75, 0.0012, 0.006, 8, 1, 1).translate(0, my + HC, zm - 0.0005)), m.mouth);
  // markings
  const mk = ap.marks, aOf = (u, w) => Math.abs(Math.atan2(u, w));
  if (mk === 'scarEye') mesh(smerge([[[0.019, 0.056], [0.026, 0.04], [0.031, 0.024]], [[0.04, -0.016], [0.047, -0.032], [0.055, -0.05]]].map(seg => taper(seg.map(([x, y]) => V(x, y + HC, zAt(x, y) + 0.0008)), 0.0024, 0.0014, 10, 6))), m.scar);
  if (mk === 'scarCheek') mesh(taper([[-0.034, -0.018], [-0.048, -0.034], [-0.058, -0.058], [-0.054, -0.086]].map(([x, y]) => V(x, y + HC, zAt(x, y) + 0.0008)), 0.0026, 0.0014, 14, 6), m.scar);
  const mn = (...a) => Math.min(...a), mx = (...a) => Math.max(...a), side = (u, w, lim) => (lim - aOf(u, w)) * 0.05;   // signed-distance helpers
  const paint = { band: (u, v, w, p) => mn(0.016 - Math.abs(p.y - 0.004), side(u, w, 1.65)),
    stripes: (u, v, w, p) => mn((w - 0.3) * 0.05, mx(mn(0.005 - Math.abs(Math.abs(p.x) - H.eyeX), -0.008 - p.y, p.y + 0.07), mn(0.0045 - Math.abs(p.x), p.y - 0.032, 0.1 - p.y))),
    halfmask: (u, v, w, p) => mn(tipY + 0.004 - p.y, side(u, w, 1.7)) }[mk];
  if (paint) mesh(H.shell(paint, null, 0.0008), m.paint);
  // hair
  if (hd) {
    const hl = (u, v, w) => { const a = aOf(u, w); let h = tab(HAIRLINE, a); if (hd.nape) h = lerp(h, hd.nape, sm(2.2, 3.1, a)); if (hd.ears) h = lerp(h, hd.ears, sm(1.15, 1.45, a) * (1 - sm(2.3, 2.9, a))); return h; };
    const hd0 = (u, v, w) => (v - hl(u, v, w)) * 0.127;   // metres above the hairline
    const thick = (d, u, v) => hd.off * sm(0, 0.04, d) + (hd.vol || 0) * sm(0.2, 1, v);
    const extra = hd.back ? (u, v, w, o, d) => { if (d > 0) { o.z -= hd.back * sm(0.1, 1, v); o.y += 0.004 * sm(0.5, 1, v); } } : null;
    if (hd.crest) { mesh(H.shell((u, v, w) => mn(hd0(u, v, w), (Math.abs(u) - 0.2) * 0.1), null, 0.0018), m.stubble);
      mesh(H.shell((u, v, w) => mn(hd0(u, v, w) + 0.006, (0.24 - Math.abs(u)) * 0.1), (d, u, v) => 0.03 * sm(0.24, 0.05, Math.abs(u)) * sm(-0.3, 0.6, v)), m.hair); }
    else mesh(H.shell(hd0, hd.mat ? null : thick, hd.mat ? hd.off : 0.0016, extra), m[hd.mat || 'hair']);
    if (hd.curtain) { const g = new THREE.CylinderGeometry(0.098, 0.165, 0.21, 28, 6, true, Math.PI - 1.7, 3.4), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.095) p.setY(i, y + 0.014 * Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 9)); }
      g.computeVertexNormals(); mesh(T(g, 0, HC - 0.115, -0.014), m.hair); }
    if (hd.bun) mesh(smerge([T(new THREE.SphereGeometry(0.036, 18, 12), 0, HC + 0.104, -0.064, 0, 0, 0, 1, 0.9, 1), T(new THREE.TorusGeometry(0.026, 0.006, 6, 18), 0, HC + 0.084, -0.052, -0.9)]), m.hair);
    if (hd.braid) mesh(smerge([...Array.from({ length: 7 }, (_, k) => { const t = k / 6; return T(new THREE.SphereGeometry(0.019 - t * 0.007, 12, 10), (k % 2 ? 1 : -1) * 0.003, HC - 0.085 - t * 0.23, -0.104 - t * 0.04, 0.15, 0, 0, 1, 1.4, 0.9); }),
      T(new THREE.TorusGeometry(0.011, 0.004, 6, 14), 0, HC - 0.33, -0.146, Math.PI / 2)]), m.hair);
  }
  // beard
  const bd = BEARD_DEF[ap.beard];
  if (bd) {
    const depth = (u, v, w, p) => {   // signed distance into the beard (metres)
      const a = aOf(u, w), ax = Math.abs(p.x), y = p.y;
      const lips = (Math.hypot(ax / (mw + 0.004), (y - my) / 0.009) - 1) * 0.008;   // the lips stay clear
      const stache = mn((w - 0.45) * 0.05, mw + 0.008 - ax, y - my, tipY - 0.003 - y);
      let r;
      if (bd.stache) r = mx(stache, mn((w - 0.45) * 0.05, ax - mw + 0.002, mw + 0.01 - ax, my + 0.004 - y, y - my + 0.03));
      else if (bd.goatee) r = mx(stache, mn((w - 0.2) * 0.05, mw + 0.006 - ax, my - y));
      else { const cl = lerp(tipY - 0.004, 0.01, sm(0.02, 0.085, ax)), face = cl - y, sideB = 0.012 - 0.06 * sm(1.0, 1.75, a) - y;
        r = mn(lerp(face, sideB, sm(0.8, 1.2, a)), side(u, w, 1.75), (0.14 - v) * 0.05); }   // below the cheek line (mouth corner → sideburn → under the jaw)
      return mn(r, lips);
    };
    mesh(H.shell(depth, bd.mat ? null : d => bd.off * sm(0, 0.012, d), bd.mat ? bd.off : 0.0014,
      bd.chin ? (u, v, w, o, d) => { if (d <= 0) return; const k = sm(-0.55, -0.98, v) * sm(-0.2, 0.6, w); o.y -= bd.chin * k; o.z += bd.chin * 0.4 * k; } : null), m[bd.mat || 'hair']);
    if (bd.point) { const z0 = zAt(0, -0.11); mesh(taper([V(0, HC - 0.112, z0 - 0.004), V(0, HC - 0.16, z0 + 0.004), V(0, HC - 0.215, z0 + 0.014)], 0.026, 0.005, 14, 10), m.hair); }
  }
}

// ---------------------------------------------------------------- body
export function bodyDims(ap) {
  const TY = BODY_TYPES[ap.type], b = ap.build, mu = ap.muscle;
  return { TY, mu, b, g: TY.girth * (1 + 0.1 * b + 0.08 * (mu - 0.35)), shX: TY.sh + 0.022 * ap.shoulders,
    chest: TY.chest * (1 + 0.07 * b + 0.06 * (mu - 0.35)), waist: TY.waist * (1 + 0.17 * b + 0.09 * ap.waist), hip: TY.hip * (1 + 0.07 * b + 0.08 * ap.hips),
    belly: Math.max(0, b) * 0.028, pec: TY.pec * (0.5 + 1.4 * mu), bust: TY.bust, nk: (1 + 0.12 * ap.neck) * TY.neck };
}
function buildTorso(c, ap, D) {
  const m = c.m, t = c.at('torso', 'torso'), hp = c.at('hips', 'hips'), sx = D.shX;
  const keys = [[-0.06, D.hip * 0.96, 0.098, 0.108], [0.03, lerp(D.hip, D.waist, 0.6), 0.094 + D.belly * 0.5, 0.094], [0.12, D.waist, 0.094 + D.belly, 0.09],
    [0.22, lerp(D.waist, D.chest, 0.5), 0.1 + D.belly * 0.6, 0.098], [0.32, D.chest * 0.98, 0.11, 0.104], [0.39, D.chest, 0.114, 0.106], [0.44, lerp(D.chest, sx, 0.45), 0.106, 0.1],
    [0.495, sx - 0.055, 0.085, 0.09], [0.535, 0.16 * D.nk, 0.066, 0.074], [0.57, 0.112 * D.nk, 0.056, 0.064], [0.605, 0.074 * D.nk, 0.05, 0.057], [0.64, 0.056 * D.nk, 0.047, 0.052]];
  const bump = (a, y, x) => { const c2 = Math.cos(a), fr = Math.max(0, c2), bk = Math.max(0, -c2), ax = Math.abs(x);
    let k = D.pec * G(ax - 0.075, y - 0.385, 0.055, 0.04) * fr;
    if (D.bust) k += D.bust * G(ax - 0.078, y - 0.37, 0.048, 0.042) * fr ** 1.5;
    k += 0.007 * G(ax - 0.085, y - 0.4, 0.05, 0.06) * bk - 0.005 * G(x, y - 0.3, 0.014, 0.2) * bk;   // shoulder blades, spine
    k += D.belly * 0.6 * G(x, y - 0.1, 0.12, 0.07) * fr - 0.003 * D.mu * G(x, y - 0.38, 0.012, 0.06) * fr;   // belly, breastbone
    k += 0.005 * D.mu * G(ax - 0.12, y - 0.3, 0.05, 0.1) * (1 - Math.abs(c2));   // lats
    if (!D.bust) for (const ay of [0.13, 0.19, 0.25]) k += 0.0028 * D.mu * G(ax - 0.026, y - ay, 0.016, 0.022) * fr * fr;   // abdominals
    return k; };
  c.mesh(loft(keys, { seg: 40, bump }), m.skin, t);
  const pelvis = [[0.02, D.hip * 0.97, 0.097, 0.108], [-0.05, D.hip, 0.098, 0.118], [-0.11, D.hip * 0.97, 0.094, 0.118], [-0.16, D.hip * 0.8, 0.08, 0.1], [-0.2, 0.07, 0.05, 0.06]];
  c.mesh(loft(pelvis, { seg: 32 }), m.skin, hp);
  // underclothes
  if (ap.top) c.mesh(loft(keys, { seg: 40, bump, grow: 0.005, y0: 0.3, y1: 0.45 }), m.under, t);
  c.mesh(loft(pelvis, { seg: 32, grow: ap.under === 'loin' ? 0.003 : 0.006, y0: ap.under === 'loin' ? -0.07 : -0.21, y1: 0.03 }), m[ap.under === 'loin' ? 'underDark' : 'under'], hp);
  c.mesh(loft(pelvis, { seg: 32, grow: 0.011, y0: -0.012, y1: 0.022 }), m.underDark, hp);   // waistband / belt
  if (ap.under === 'loin') for (const [side, z] of [['front', 0.106], ['back', -0.122]]) {
    const f = new THREE.Group(); f.position.set(0, -0.005, z); f.userData.flap = side; hp.add(f);
    const g = new THREE.BoxGeometry(0.17, 0.34, 0.008, 4, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.15) p.setX(i, p.getX(i) * (1 - (-0.15 - y) * 1.2)); }
    g.computeVertexNormals(); c.mesh(g, m.under, f, 0, -0.17, 0);
  }
}
function buildArms(c, ap, D) {
  const m = c.m, g = D.g, mu = D.mu;
  for (const i of [0, 1]) {
    const sd = i ? 1 : -1, u = c.at(i ? 'armUpL' : 'armUpR', 'armUp'), f = c.at(i ? 'armLoL' : 'armLoR', 'armLo'), h = c.at(i ? 'armLoL' : 'armLoR', 'hand');
    const dk = g * (1 + 0.18 * (mu - 0.5));   // deltoid: a rounded cap over the joint that flows into the arm
    c.mesh(loft([[0.06, 0.02, 0.02, 0.02, sd * 0.006], [0.045, 0.05 * dk, 0.052 * dk, 0.05 * dk, sd * 0.01], [0.015, 0.066 * dk, 0.066 * dk, 0.064 * dk, sd * 0.012], [-0.03, 0.068 * dk, 0.066 * dk, 0.064 * dk, sd * 0.012],
      [-0.1, 0.06 * g, 0.064 * g, 0.06 * g, sd * 0.006], [-0.17, 0.054 * g, 0.062 * g, 0.057 * g], [-0.25, 0.048 * g, 0.052 * g, 0.052 * g], [-0.31, 0.044 * g, 0.046 * g, 0.048 * g], [-0.35, 0.041 * g, 0.042 * g, 0.048 * g], [-0.375, 0.03 * g, 0.03 * g, 0.034 * g]],
      { seg: 24, bump: (a, y) => { const c2 = Math.cos(a); return 0.009 * mu * G(0, y + 0.15, 1, 0.07) * Math.max(0, c2) + 0.006 * mu * G(0, y + 0.12, 1, 0.08) * Math.max(0, -c2); } }), m.skin, u);
    const fk = [[0.06, 0.026 * g, 0.028 * g, 0.03 * g], [0.03, 0.044 * g, 0.046 * g, 0.049 * g], [-0.05, 0.05 * g, 0.052 * g, 0.049 * g], [-0.13, 0.043 * g, 0.044 * g, 0.042 * g], [-0.22, 0.033 * g, 0.031 * g, 0.031 * g], [-0.29, 0.029 * g, 0.027 * g, 0.028 * g]];
    c.mesh(loft(fk, { seg: 24 }), m.skin, f);
    if (ap.under === 'wraps') c.mesh(loft(fk, { seg: 24, grow: 0.004, y0: -0.27, y1: -0.12 }), m.under, f);
    const hk = Math.sqrt(g);   // fist: palm block, knuckle ridge, thumb
    c.mesh(smerge([T(new RoundedBoxGeometry(0.062, 0.082, 0.08, 3, 0.022), 0, -0.322, 0.008, 0, 0, 0, hk, 1, hk),
      T(new THREE.CapsuleGeometry(0.014, 0.05, 4, 10), 0, -0.358, 0.03, 0, 0, Math.PI / 2, 1, hk, 1),
      T(new THREE.CapsuleGeometry(0.0115, 0.026, 4, 8), -sd * 0.022, -0.305, 0.044, 0.5, 0, sd * 0.3)]), m.skin, h);
  }
}
function buildLegs(c, ap, D) {
  const m = c.m, g = D.g * D.TY.leg, mu = D.mu;
  for (const i of [0, 1]) {
    const th = c.at(i ? 'thighL' : 'thighR', 'thigh'), sh = c.at(i ? 'shinL' : 'shinR', 'shin'), ft = c.at(i ? 'footL' : 'footR', 'foot');
    const tk = [[0.07, 0.1, 0.098, 0.104], [-0.06, 0.104, 0.11, 0.108], [-0.18, 0.094, 0.102, 0.094], [-0.32, 0.078, 0.084, 0.074], [-0.43, 0.062, 0.066, 0.058], [-0.5, 0.055, 0.058, 0.054], [-0.53, 0.036, 0.038, 0.034]].map(([y, w, f, b]) => [y, w * g, f * g, b * g]);
    const tb = (a, y) => 0.007 * mu * G(0, y + 0.2, 1, 0.1) * Math.max(0, Math.cos(a));
    c.mesh(loft(tk, { seg: 28, bump: tb }), m.skin, th);
    if (ap.under !== 'loin') { c.mesh(loft(tk, { seg: 28, bump: tb, grow: 0.007, y0: -0.17, y1: 0.06 }), m.under, th); c.mesh(loft(tk, { seg: 28, bump: tb, grow: 0.01, y0: -0.175, y1: -0.155, caps: false }), m.underDark, th); }
    const sk = [[0.07, 0.034, 0.036, 0.034], [0.04, 0.055, 0.058, 0.054], [-0.03, 0.054, 0.052, 0.062], [-0.11, 0.056, 0.047, 0.078], [-0.2, 0.05, 0.042, 0.066], [-0.31, 0.038, 0.035, 0.04], [-0.41, 0.032, 0.032, 0.033], [-0.47, 0.034, 0.037, 0.035]].map(([y, w, f, b]) => [y, w * g, f * g, b * g]);
    c.mesh(loft(sk, { seg: 24 }), m.skin, sh);
    c.mesh(T(new THREE.SphereGeometry(0.026 * g, 14, 10), 0, 0.01, 0.04 * g, 0, 0, 0, 1, 1.2, 0.6), m.skin, sh);   // kneecap
    if (ap.under === 'wraps') c.mesh(loft(sk, { seg: 24, grow: 0.004, y0: -0.42, y1: -0.2 }), m.under, sh);
    // foot: lofted heel → toes (loft axis turned to +z; "front" depth = below the centre line)
    const fk = [[-0.088, 0.024, 0.024, 0.026, 0, 0.052], [-0.07, 0.036, 0.03, 0.04, 0, 0.048], [-0.03, 0.04, 0.032, 0.052, 0, 0.046], [0.03, 0.043, 0.033, 0.04, 0, 0.045],
      [0.09, 0.048, 0.032, 0.024, 0, 0.048], [0.15, 0.05, 0.028, 0.017, 0, 0.053], [0.185, 0.044, 0.023, 0.013, 0, 0.057], [0.205, 0.032, 0.016, 0.009, 0, 0.061], [0.214, 0.014, 0.007, 0.004, 0, 0.064]];
    c.mesh(loft(fk, { seg: 20 }).rotateX(Math.PI / 2), m.skin, ft);
  }
}

// The body is rebuilt per group; a group is rebuilt only when the settings it depends on change.
export const BODY_GROUPS = ['head', 'torso', 'arms', 'legs'];
export function groupKey(g, p) {
  return JSON.stringify({ head: [p.type, p.face, p.hair, p.beard, p.brows, p.marks, p.neck], torso: [p.type, p.build, p.muscle, p.shoulders, p.waist, p.hips, p.neck, p.under, p.top],
    arms: [p.type, p.build, p.muscle, p.under], legs: [p.type, p.build, p.muscle, p.under] }[g]);
}
// c = { at(bone, part) → container, mesh(geo, mat, parent, x, y, z), m: materials }
export function buildBody(group, c, ap) { ({ head: buildHead, torso: buildTorso, arms: buildArms, legs: buildLegs })[group](c, ap, bodyDims(ap)); }
// which body parts each armour slot covers (a variant may override with `covers: [...]`)
export const COVERS = { head: ['head'], body: ['torso'], arms: ['armUp', 'armLo', 'hand'], legs: ['thigh', 'shin', 'foot'] };
