// Weapons registry: melee weapons (held in the right hand, built along +Y from the grip) and bows (built in the
// bow's local YZ plane: limbs along ±Y, the belly toward +Z; the string runs between the two tips).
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

export const DEFAULT_WEAPON = 'tulwar', DEFAULT_BOW = 'recurve';
