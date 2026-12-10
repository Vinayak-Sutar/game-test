// Weapons registry: melee weapons (held in a hand, built along +Y from the grip), bows (built in the bow's local YZ
// plane: limbs along ±Y, the belly toward +Z; the string runs between the two tips), shields and spell seals.
// Which hand takes what, and the stats, live in logic/gear.js under the same ids.
// Adding a weapon = adding one entry. `stats` are placeholders for the dynamics pass (unused for now).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); return g; };
const merge = list => { const g = mergeGeometries(list.map(x => (x.index ? x.toNonIndexed() : x)), false); g.computeVertexNormals(); return g; };
const bladeFrom = (shape, thick = 0.012) => { const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }); g.translate(0, 0, -thick / 2); g.rotateY(Math.PI / 2); return g; };

// c: { m: materials, mesh(geo, mat, parent, x, y, z) }  ·  tip: blade tip height (swing trails + effects)
export const MELEE = {
  tulwar: { name: 'Tulwar', tip: 1.18, sheath: { len: 1.1, curve: 0.11 }, stats: { kind: 'curved sword' }, build(c, w) {
    const m = c.m, sh = new THREE.Shape(), N = 14, pts = [];
    for (let i = 0; i <= N; i++) { const t = i / N, y = 0.14 + t * 1.06, cx = 0.11 * t * t, wd = t < 0.82 ? 0.058 * (1 - 0.1 * t) * (t > 0.6 ? 1 + (t - 0.6) * 0.8 : 1) : 0.064 * (1 - (t - 0.82) / 0.18); pts.push([cx, y, wd]); }
    sh.moveTo(pts[0][0] - pts[0][2] / 2, pts[0][1]); for (const [cx, y, wd] of pts) sh.lineTo(cx + wd * 0.55, y); for (let i = N; i >= 0; i--) { const [cx, y, wd] = pts[i]; sh.lineTo(cx - wd * 0.45, y); }
    c.mesh(bladeFrom(sh), m.blade, w);
    c.mesh(merge([T(new THREE.BoxGeometry(0.2, 0.032, 0.05), 0, 0.12, 0), ...[-1, 1].map(s => T(new THREE.SphereGeometry(0.026, 8, 6), s * 0.1, 0.12, 0)), T(new THREE.CylinderGeometry(0.055, 0.055, 0.018, 16), 0, -0.045, 0), T(new THREE.ConeGeometry(0.015, 0.05, 6), 0, -0.08, 0, Math.PI)]), m.trim, w);
    c.mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.15, 8), m.leather, w, 0, 0.035, 0);
  } },
  khanda: { name: 'Khanda', tip: 1.2, sheath: { len: 1.12, curve: 0, wide: 1.3 }, stats: { kind: 'broad sword' }, build(c, w) {
    const m = c.m, sh = new THREE.Shape();
    sh.moveTo(-0.034, 0.14); sh.lineTo(-0.048, 0.85); sh.quadraticCurveTo(-0.066, 1.1, -0.012, 1.24); sh.lineTo(0.012, 1.24); sh.quadraticCurveTo(0.066, 1.1, 0.048, 0.85); sh.lineTo(0.034, 0.14); sh.lineTo(-0.034, 0.14);
    c.mesh(bladeFrom(sh, 0.014), m.blade, w);
    c.mesh(merge([...[-1, 1].map(s => T(new THREE.BoxGeometry(0.022, 0.38, 0.05), s * 0.013, 0.33, 0)), T(new THREE.SphereGeometry(0.075, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.1, 0, Math.PI), T(new THREE.ConeGeometry(0.022, 0.11, 6), 0, -0.1, 0, Math.PI), T(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 14), 0, -0.04, 0)]), m.trim, w);
    c.mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.14, 8), m.leather, w, 0, 0.03, 0);
  } },
  longsword: { name: 'Longsword', tip: 1.2, sheath: { len: 1.12, curve: 0 }, stats: { kind: 'straight sword' }, build(c, w) {
    const m = c.m, sh = new THREE.Shape();
    sh.moveTo(-0.03, 0.14); sh.lineTo(-0.026, 1.06); sh.lineTo(0, 1.24); sh.lineTo(0.026, 1.06); sh.lineTo(0.03, 0.14); sh.lineTo(-0.03, 0.14);
    c.mesh(bladeFrom(sh, 0.014), m.blade, w);
    c.mesh(merge([T(new THREE.BoxGeometry(0.28, 0.035, 0.05), 0, 0.12, 0), T(new THREE.OctahedronGeometry(0.045, 0), 0, -0.07, 0, 0, 0, 0, 1, 1.3, 1)]), m.trim, w);
    c.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8), m.leather, w, 0, 0.03, 0);
  } },
  gada: { name: 'Gada', tip: 1.05, sheath: false, stats: { kind: 'mace' }, build(c, w) {
    const m = c.m;
    c.mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.86, 8), m.leather, w, 0, 0.45, 0);
    const head = [T(new THREE.SphereGeometry(0.15, 14, 10), 0, 0.98, 0), ...Array.from({ length: 8 }, (_, i) => T(new THREE.BoxGeometry(0.03, 0.22, 0.05), Math.sin(i / 8 * Math.PI * 2) * 0.15, 0.98, Math.cos(i / 8 * Math.PI * 2) * 0.15, 0, i / 8 * Math.PI * 2, 0))];
    c.mesh(merge(head), m.iron, w);
    c.mesh(merge([T(new THREE.ConeGeometry(0.05, 0.14, 8), 0, 1.17, 0), T(new THREE.TorusGeometry(0.05, 0.016, 6, 14), 0, 0.82, 0, Math.PI / 2), T(new THREE.TorusGeometry(0.04, 0.014, 6, 14), 0, 0.12, 0, Math.PI / 2), T(new THREE.SphereGeometry(0.045, 10, 8), 0, -0.02, 0)]), m.trim, w);
  } },
};

// tips: [y, z] of the upper tip (the lower tip mirrors it); the string attaches there and rests at z = tips[1]
export const BOWS = {
  longbow: { name: 'Longbow', tips: [0.74, -0.1], stats: { kind: 'longbow' }, build(c, b) {
    const m = c.m, curve = new THREE.CatmullRomCurve3([[0, 0.74, -0.1], [0, 0.4, 0.02], [0, 0, 0.06], [0, -0.4, 0.02], [0, -0.74, -0.1]].map(p => new THREE.Vector3(...p)));
    c.mesh(new THREE.TubeGeometry(curve, 24, 0.022, 6), m.wood, b);
    c.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), m.leather, b, 0, 0, 0.06);
    c.mesh(merge([-1, 1].map(s => T(new THREE.ConeGeometry(0.02, 0.06, 6), 0, s * 0.76, -0.1, s < 0 ? Math.PI : 0))), m.trim, b);
  } },
  recurve: { name: 'Recurve', tips: [0.66, -0.02], stats: { kind: 'composite recurve' }, build(c, b) {   // Indian composite bow: limbs sweep back, tips curl forward
    const m = c.m, half = s => new THREE.CatmullRomCurve3([[0, 0, 0.06], [0, 0.22 * s, 0.0], [0, 0.45 * s, -0.12], [0, 0.6 * s, -0.12], [0, 0.66 * s, -0.02], [0, 0.69 * s, 0.07]].map(p => new THREE.Vector3(...p)));
    for (const s of [1, -1]) c.mesh(new THREE.TubeGeometry(half(s), 22, 0.021, 6), m.dark, b);
    c.mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 8), m.leather, b, 0, 0, 0.06);
    c.mesh(merge([...[-1, 1].map(s => T(new THREE.SphereGeometry(0.026, 8, 6), 0, s * 0.69, 0.07)), ...[-1, 1].map(s => T(new THREE.TorusGeometry(0.026, 0.008, 4, 12), 0, s * 0.3, 0.015, 0, Math.PI / 2, 0))]), m.trim, b);
  } },
  greatbow: { name: 'Greatbow', tips: [0.9, -0.14], stats: { kind: 'greatbow' }, build(c, b) {
    const m = c.m, curve = new THREE.CatmullRomCurve3([[0, 0.9, -0.14], [0, 0.5, 0.0], [0, 0, 0.07], [0, -0.5, 0.0], [0, -0.9, -0.14]].map(p => new THREE.Vector3(...p)));
    c.mesh(new THREE.TubeGeometry(curve, 28, 0.03, 6), m.wood, b);
    c.mesh(merge([T(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 8), 0, 0, 0.07), ...[-1, 1].map(s => T(new THREE.BoxGeometry(0.05, 0.16, 0.04), 0, s * 0.5, 0.0, s * 0.38, 0, 0))]), m.iron, b);
    c.mesh(merge([-1, 1].map(s => T(new THREE.ConeGeometry(0.03, 0.09, 6), 0, s * 0.93, -0.14, s < 0 ? Math.PI : 0))), m.trim, b);
  } },
};

// Shields: built in the shield's own frame, face toward +Z, up along +Y (the forearm runs along Y; the straps sit
// behind, at z < 0). The knight mounts the frame on the left forearm (and on the back when stowed).
const ring = (r, t, seg = 28) => new THREE.TorusGeometry(r, t, 6, seg);
export const SHIELDS = {
  buckler: { name: 'Buckler', build(c, g) {
    const m = c.m;
    c.mesh(T(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 24), 0, 0, 0, Math.PI / 2), m.iron, g);
    c.mesh(T(new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0, 0.012, Math.PI / 2), m.trim, g);
    c.mesh(T(ring(0.2, 0.014), 0, 0, 0.004), m.trim, g);
    c.mesh(T(new THREE.BoxGeometry(0.03, 0.16, 0.03), 0, 0, -0.03), m.leather, g);
  } },
  round: { name: 'Round Shield', build(c, g) {
    const m = c.m, planks = [];
    for (let i = -3; i <= 3; i++) { const w = 0.1, x = i * w, h = 2 * Math.sqrt(Math.max(0.0001, 0.35 * 0.35 - x * x)); planks.push(T(new THREE.BoxGeometry(w * 0.96, h, 0.03), x, 0, 0)); }
    c.mesh(merge(planks), m.wood, g);
    c.mesh(T(ring(0.355, 0.02, 36), 0, 0, 0.002), m.iron, g);
    c.mesh(T(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0, 0.015, Math.PI / 2), m.iron, g);
    c.mesh(merge([0, 1].map(k => T(new THREE.BoxGeometry(0.62, 0.035, 0.008), 0, 0, 0.018, 0, 0, Math.PI / 4 + k * Math.PI / 2))), m.dark, g);
    c.mesh(merge([T(new THREE.BoxGeometry(0.035, 0.22, 0.03), 0, 0, -0.035), T(new THREE.BoxGeometry(0.2, 0.035, 0.03), 0, 0.12, -0.035)]), m.leather, g);
  } },
  tower: { name: 'Tower Shield', build(c, g) {
    const m = c.m, sh = new THREE.Shape(), w = 0.36, top = 0.62, bot = -0.5;
    sh.moveTo(-w, bot + 0.08); sh.lineTo(-w, top - 0.06); sh.quadraticCurveTo(0, top + 0.08, w, top - 0.06); sh.lineTo(w, bot + 0.08); sh.quadraticCurveTo(0, bot - 0.08, -w, bot + 0.08);
    const face = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 1 }); face.translate(0, 0, -0.02);
    c.mesh(face, m.iron, g);
    c.mesh(merge([T(new THREE.BoxGeometry(0.07, 1.04, 0.02), 0, 0.06, 0.03), T(new THREE.BoxGeometry(0.66, 0.06, 0.02), 0, 0.22, 0.03), ...[-1, 1].flatMap(sx => [-1, 1].map(sy => T(new THREE.SphereGeometry(0.025, 8, 6), sx * 0.3, 0.06 + sy * 0.48, 0.035)))]), m.trim, g);
    c.mesh(merge([T(new THREE.BoxGeometry(0.035, 0.24, 0.03), 0, 0, -0.045), T(new THREE.BoxGeometry(0.22, 0.035, 0.03), 0, 0.14, -0.045)]), m.leather, g);
  } },
};

// Spell seals: palm-sized sigil discs on a short haft, held like a sword hilt (built along +Y from the grip).
// The glyph glows in the colour of the school the seal favours.
const sealMat = {};
const glyphMat = col => sealMat[col] || (sealMat[col] = new THREE.MeshStandardMaterial({ color: '#1a1410', emissive: col, emissiveIntensity: 2.2, roughness: 0.4 }));
const seal = (name, col, spokes) => ({ name, col, sheath: false, tip: 0.3, build(c, g0) {
  const m = c.m, g = new THREE.Group(); g.scale.setScalar(0.78); g0.add(g);
  c.mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.16, 8), m.leather, g, 0, 0.04, 0);
  c.mesh(merge([T(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), 0, 0.13, 0), T(new THREE.SphereGeometry(0.028, 8, 6), 0, -0.05, 0)]), m.trim, g);
  c.mesh(T(new THREE.CylinderGeometry(0.11, 0.11, 0.022, 24), 0, 0.26, 0, Math.PI / 2), m.dark, g);
  c.mesh(T(ring(0.11, 0.012), 0, 0.26, 0), m.trim, g);
  const gm = glyphMat(col), parts = [T(ring(0.07, 0.007, 20), 0, 0.26, 0.013), T(ring(0.07, 0.007, 20), 0, 0.26, -0.013)];
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; for (const z of [0.013, -0.013]) parts.push(T(new THREE.BoxGeometry(0.008, 0.06, 0.004), Math.sin(a) * 0.035, 0.26 + Math.cos(a) * 0.035, z, 0, 0, -a)); }
  c.mesh(merge(parts), gm, g);
} });
export const SEALS = {
  emberSeal: seal('Ember Seal', '#ff7a3a', 3), rimeSeal: seal('Rime Seal', '#8fd8ff', 6), orbitSeal: seal('Orbit Seal', '#b48cff', 4),
  thornSeal: seal('Thorn Seal', '#9be36b', 5), sparkSeal: seal('Spark Seal', '#ffe27a', 8),
};

export const DEFAULT_WEAPON = 'tulwar', DEFAULT_BOW = 'recurve';
