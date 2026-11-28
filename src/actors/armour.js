// Modular armour for the Knight (see docs/CHARACTER.md). Every slot swaps on its own; every variant is built
// from code onto the Knight's skeleton bones; themes recolour the shared materials. Repeated details (scales,
// studs, manes, wraps) are merged into single meshes to keep draw calls low on phones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
// transform a geometry in place (position, euler rotation, scale) and return it, for merging
const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(m); return g;
};
const merge = list => { const n = list.map(g => g.index ? g : g); const out = mergeGeometries(n.map(g => (g.index ? g.toNonIndexed() : g)), false); out.computeVertexNormals(); return out; };

export function sabatonGeo() {
  const g = new RoundedBoxGeometry(0.15, 0.085, 0.3, 2, 0.03), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i), t = Math.max(0, z / 0.15);
    p.setX(i, p.getX(i) * (1 - 0.38 * t)); p.setY(i, y < 0 ? y : y * (1 - 0.55 * t) + (z < -0.02 ? 0.012 : 0)); }
  g.computeVertexNormals(); return g;
}
// curled toe (jutti / sabaton tip), sits on the same sole height as every foot (sole at ankle y ≈ -0.078)
const curlToe = () => T(new THREE.ConeGeometry(0.032, 0.11, 6), 0, -0.03, 0.235, -Math.PI / 2 + 0.75, 0, 0);

// ---------------------------------------------------------------- themes
export const THEMES = {
  damascus: { name: 'Damascus', metal: '#8d96a3', dark: '#20242b', trim: '#d6a548', cloth: '#2d3a7c', leather: '#3a2a22', blade: '#cfd6e0', aura: '#38e0cf' },
  chola:    { name: 'Chola Bronze', metal: '#b5824e', dark: '#2a1f18', trim: '#ecc874', cloth: '#7d1e2c', leather: '#3d261b', blade: '#d9cfc0', aura: '#ff9a2e' },
  kali:     { name: 'Kali Iron', metal: '#3c3c45', dark: '#121216', trim: '#c3c5cf', cloth: '#8f1426', leather: '#241a18', blade: '#b9bec8', aura: '#ff3c64' },
  lapis:    { name: 'Himalayan Lapis', metal: '#d8dadf', dark: '#283040', trim: '#2f60bd', cloth: '#e3a23a', leather: '#4a3426', blade: '#e6ebf2', aura: '#82cbff' },
  jade:     { name: 'Yaksha Jade', metal: '#5f8c78', dark: '#1c2723', trim: '#dbb55c', cloth: '#ebe3cf', leather: '#3c2c20', blade: '#d3dcd6', aura: '#6cffb2' },
};

// ---------------------------------------------------------------- slots + variants
// build(c): c.at(bone) gives a fresh container on that bone ('head' | 'torso' | 'hips' | 'legL'… see knight.js);
// c.mesh(geo, mat, parent, x, y, z) adds a mesh; c.m = materials (iron, dark, trim, cloth, leather, blade, ember, eye)
export const SLOTS = {
  helm: { name: 'Helm', variants: {
    kula: { name: 'Kula Khud', build(c) {
      const h = c.at('head'), m = c.m;
      c.mesh(new THREE.LatheGeometry([[0, 0.12], [0.166, 0.12], [0.173, 0.17], [0.163, 0.25], [0.13, 0.32], [0.07, 0.364], [0, 0.378]].map(([x, y]) => V2(x, y)), 20), m.iron, h);
      c.mesh(merge([T(new THREE.TorusGeometry(0.168, 0.014, 6, 24), 0, 0.125, 0, Math.PI / 2), T(new THREE.ConeGeometry(0.03, 0.22, 8), 0, 0.48, 0), T(new THREE.SphereGeometry(0.036, 8, 6), 0, 0.375, 0),
        T(new THREE.BoxGeometry(0.026, 0.25, 0.022), 0, 0.12, 0.178), ...[-1, 1].map(s => T(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 6), s * 0.065, 0.3, 0.125, -0.35, 0, s * 0.15))]), m.trim, h);
      c.mesh(merge([-1, 1].map(s => T(new THREE.ConeGeometry(0.03, 0.26, 6), s * 0.085, 0.45, 0.09, -0.45, 0, s * 0.35))), m.cloth, h);   // plumes
      c.mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.23, 20, 1, true, 0.55, Math.PI * 2 - 1.1), m.mail, h, 0, 0.02, 0);                  // camail, open at the face
      c.mesh(new THREE.SphereGeometry(0.13, 10, 8), m.dark, h, 0, 0.19, 0.03);
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.02, 8, 6), m.eye, h, s * 0.052, 0.21, 0.152);
    } },
    mukut: { name: 'Mukut', build(c) {
      const h = c.at('head'), m = c.m;
      c.mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), m.iron, h, 0, 0.2, -0.02);
      c.mesh(new RoundedBoxGeometry(0.25, 0.24, 0.14, 2, 0.045), m.iron, h, 0, 0.19, 0.07);
      c.mesh(merge([T(new THREE.BoxGeometry(0.29, 0.04, 0.06), 0, 0.27, 0.125, -0.25),
        T(new THREE.TorusGeometry(0.15, 0.022, 6, 22), 0, 0.33, 0, Math.PI / 2), T(new THREE.TorusGeometry(0.115, 0.02, 6, 20), 0, 0.385, 0, Math.PI / 2), T(new THREE.TorusGeometry(0.08, 0.018, 6, 18), 0, 0.43, 0, Math.PI / 2),
        ...[-0.95, -0.48, 0, 0.48, 0.95].map(a => T(new THREE.ConeGeometry(0.045, 0.15, 4), Math.sin(a) * 0.14, 0.43 - Math.abs(a) * 0.03, Math.cos(a) * 0.14, -0.35 * Math.cos(a), 0, 0.35 * Math.sin(a), 1, 1, 0.45)),
        T(new THREE.ConeGeometry(0.035, 0.14, 6), 0, 0.53, 0), T(new THREE.SphereGeometry(0.03, 8, 6), 0, 0.47, 0),
        ...[-1, 1].map(s => T(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14), s * 0.168, 0.16, 0.01, 0, 0, Math.PI / 2))]), m.trim, h);
      for (const s of [-1, 1]) { c.mesh(new THREE.BoxGeometry(0.065, 0.018, 0.02), m.eye, h, s * 0.055, 0.215, 0.142).rotation.z = -s * 0.18; c.mesh(new THREE.SphereGeometry(0.018, 8, 6), m.ember, h, s * 0.18, 0.16, 0.01); }
      c.mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 12), m.dark, h, 0, 0.02, 0);
    } },
    pagri: { name: 'Pagri', build(c) {
      const h = c.at('head'), m = c.m;
      c.mesh(merge([[0.2, 0.155, 0.15, 0.1], [0.25, 0.15, -0.12, 0.6], [0.3, 0.14, 0.14, 1.2], [0.34, 0.125, -0.1, 1.9]].map(([y, r, tx, rz]) => T(new THREE.TorusGeometry(r, 0.05, 8, 22), 0, y, 0, Math.PI / 2 + tx, 0, rz)).concat([
        T(new THREE.SphereGeometry(0.13, 12, 8), 0, 0.33, 0, 0, 0, 0, 1, 0.7, 1), T(new THREE.BoxGeometry(0.08, 0.3, 0.02), 0.06, 0.09, -0.16, 0.25, 0, 0.1)])), m.cloth, h);
      c.mesh(merge([T(new THREE.OctahedronGeometry(0.05, 0), 0, 0.31, 0.165, 0, 0, 0, 1, 1.5, 0.45), T(new THREE.ConeGeometry(0.014, 0.3, 5), 0.02, 0.48, 0.12, -0.35, 0, -0.2),
        T(new THREE.ConeGeometry(0.01, 0.22, 5), -0.03, 0.45, 0.13, -0.25, 0, 0.3)]), m.trim, h);
      c.mesh(new THREE.SphereGeometry(0.022, 8, 6), m.ember, h, 0, 0.31, 0.19);
      c.mesh(new THREE.SphereGeometry(0.13, 10, 8), m.dark, h, 0, 0.17, 0.02);
      c.mesh(new THREE.BoxGeometry(0.2, 0.1, 0.12), m.dark, h, 0, 0.1, 0.08);
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.019, 8, 6), m.eye, h, s * 0.05, 0.2, 0.135);
      c.mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.14, 16, 1, true, 0.6, Math.PI * 2 - 1.2), m.mail, h, 0, 0.06, 0);
    } },
  } },
  chest: { name: 'Chest', variants: {
    charaina: { name: 'Char Aina', build(c) {
      const t = c.at('torso'), m = c.m;
      c.mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.5, 14), m.mail, t, 0, 0.3, 0);
      c.mesh(new THREE.SphereGeometry(0.29, 18, 12), m.dark, t, 0, 0.33, 0.02).scale.set(1, 1.02, 0.74);
      const plate = (z, ry) => { c.mesh(new RoundedBoxGeometry(0.37, 0.33, 0.035, 2, 0.015), m.trim, t, 0, 0.33, z * 0.97).rotation.y = ry; c.mesh(new RoundedBoxGeometry(0.33, 0.29, 0.045, 2, 0.015), m.iron, t, 0, 0.33, z).rotation.y = ry; };
      plate(0.225, 0); plate(-0.2, Math.PI);
      for (const s of [-1, 1]) { c.mesh(new RoundedBoxGeometry(0.04, 0.24, 0.18, 2, 0.012), m.trim, t, s * 0.285, 0.3, 0.01); c.mesh(new RoundedBoxGeometry(0.045, 0.2, 0.14, 2, 0.012), m.iron, t, s * 0.29, 0.3, 0.01); }
      c.mesh(merge([T(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 18), 0, 0.34, 0.255, Math.PI / 2), ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return T(new THREE.BoxGeometry(0.012, 0.05, 0.01), Math.sin(a) * 0.09, 0.34 + Math.cos(a) * 0.09, 0.25, 0, 0, -a); })]), m.trim, t);
      c.mesh(new THREE.SphereGeometry(0.03, 10, 8), m.ember, t, 0, 0.34, 0.275);
      c.mesh(merge([-1, 1].map(s => T(new THREE.BoxGeometry(0.05, 0.03, 0.42), s * 0.16, 0.585, 0.01))), m.leather, t);
      belt(c, t);
    } },
    kavach: { name: 'Kavach', build(c) {
      const t = c.at('torso'), m = c.m;
      c.mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.5, 14), m.dark, t, 0, 0.3, 0);
      const sc = [];
      for (let r = 0; r < 9; r++) for (let i = 0; i < 24; i++) {
        const a = (i + (r % 2) * 0.5) / 24 * Math.PI * 2, y = 0.1 + r * 0.052, rad = 0.228 + 0.055 * Math.sin(Math.min(1, (y - 0.06) / 0.46) * Math.PI);
        sc.push(T(new THREE.BoxGeometry(0.068, 0.06, 0.012), Math.sin(a) * rad, y, Math.cos(a) * rad * 0.82, -0.1, a, 0));
      }
      c.mesh(merge(sc), m.trim, t);
      c.mesh(merge([T(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 20), 0, 0.36, 0.245, Math.PI / 2), ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return T(new THREE.ConeGeometry(0.014, 0.07, 4), Math.sin(a) * 0.1, 0.36 + Math.cos(a) * 0.1, 0.24, Math.PI / 2, 0, -a, 1, 1, 0.4); }),
        T(new THREE.TorusGeometry(0.17, 0.03, 8, 22), 0, 0.565, 0, Math.PI / 2)]), m.iron, t);
      c.mesh(new THREE.SphereGeometry(0.034, 10, 8), m.ember, t, 0, 0.36, 0.262);
      belt(c, t);
    } },
    bagtar: { name: 'Bagtar', build(c) {
      const t = c.at('torso'), m = c.m;
      c.mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.45, 16), m.cloth, t, 0, 0.32, 0);
      c.mesh(new THREE.CylinderGeometry(0.25, 0.33, 0.4, 16, 1, true, 0.45, Math.PI * 2 - 0.9), m.cloth, t, 0, -0.05, 0);   // open at the front
      const st = [];
      for (let r = 0; r < 9; r++) for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, y = -0.22 + r * 0.085, rad = y > 0.1 ? 0.27 - (y - 0.1) * 0.06 + 0.005 : 0.255 + (0.1 - y) * 0.3; st.push(T(new THREE.SphereGeometry(0.013, 5, 4), Math.sin(a) * rad, y, Math.cos(a) * rad)); }
      c.mesh(merge(st), m.trim, t);
      c.mesh(merge([-1, 1].map(s => T(new THREE.BoxGeometry(0.06, 0.7, 0.025), 0, 0.3, 0.255, 0, 0, s * 0.62)).concat([T(new THREE.TorusGeometry(0.19, 0.04, 8, 20), 0, 0.555, 0, Math.PI / 2)])), m.leather, t);
      c.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), m.iron, t, 0, 0.3, 0.27).rotation.x = Math.PI / 2;
      c.mesh(new THREE.SphereGeometry(0.026, 10, 8), m.ember, t, 0, 0.3, 0.29);
      belt(c, t, true);
    } },
  } },
  shoulders: { name: 'Shoulders', variants: {
    simha: { name: 'Simha', build(c) {
      const t = c.at('torso'), m = c.m;
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * 0.33, 0.5, 0); g.rotation.z = -s * 0.38; t.add(g);
        c.mesh(new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.iron, g).scale.set(1.15, 0.9, 1.1);
        c.mesh(merge(Array.from({ length: 11 }, (_, i) => { const a = i / 11 * Math.PI * 2; return T(new THREE.ConeGeometry(0.032, 0.11, 5), Math.sin(a) * 0.19, -0.01, Math.cos(a) * 0.18, Math.cos(a) * 1.25, 0, -Math.sin(a) * 1.25); })), m.trim, g);
        c.mesh(new THREE.SphereGeometry(0.055, 10, 8), m.trim, g, s * 0.13, 0.05, 0).scale.set(0.6, 1, 1);
      }
    } },
    tiered: { name: 'Tiered', build(c) {
      const t = c.at('torso'), m = c.m;
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * 0.32, 0.52, 0); g.rotation.z = -s * 0.55; t.add(g);
        const pl = [], tr = [];
        for (let k = 0; k < 3; k++) { const r = 0.15 + k * 0.025, y = -k * 0.07; pl.push(T(new THREE.CylinderGeometry(r, r, 0.075, 14, 1, true, -Math.PI / 2, Math.PI), 0, y, 0, 0, 0, Math.PI / 2 * 0 , 1, 1, 1.05)); tr.push(T(new THREE.TorusGeometry(r + 0.004, 0.009, 4, 16, Math.PI), 0, y - 0.035, 0, Math.PI / 2, 0, -Math.PI / 2)); }
        c.mesh(merge(pl), m.iron, g); c.mesh(merge(tr), m.trim, g);
        c.mesh(new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), m.dark, g).scale.set(1.1, 0.8, 1.05);
      }
    } },
    mantle: { name: 'Mantle', build(c) {
      const t = c.at('torso'), m = c.m;
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.cloth, t, s * 0.27, 0.47, 0).scale.set(1.25, 0.75, 1.2);
      c.mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 22), m.trim, t, 0, 0.56, 0).rotation.x = Math.PI / 2;
    } },
  } },
  arms: { name: 'Arms', variants: {
    dastana: { name: 'Dastana', build(c) {
      const m = c.m;
      for (const i of [0, 1]) {
        const u = c.at(i ? 'armUpL' : 'armUpR'), f = c.at(i ? 'armLoL' : 'armLoR');
        c.mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 8), m.mail, u, 0, -0.16, 0);
        c.mesh(new THREE.CylinderGeometry(0.085, 0.078, 0.12, 10), m.iron, u, 0, -0.08, 0);
        c.mesh(new THREE.CylinderGeometry(0.078, 0.062, 0.27, 10), m.iron, f, 0, -0.14, 0);
        c.mesh(merge([T(new THREE.TorusGeometry(0.078, 0.012, 5, 14), 0, -0.02, 0, Math.PI / 2), T(new THREE.TorusGeometry(0.064, 0.011, 5, 14), 0, -0.265, 0, Math.PI / 2),
          T(new THREE.ConeGeometry(0.035, 0.14, 5), 0, 0.01, -0.07, -Math.PI * 0.62, 0, 0), T(new THREE.BoxGeometry(0.014, 0.24, 0.012), 0, -0.14, 0.076)]), m.trim, f);
        c.mesh(new THREE.ConeGeometry(0.085, 0.13, 10, 1, true), m.iron, f, 0, -0.3, 0).rotation.x = Math.PI;
        c.mesh(new THREE.BoxGeometry(0.09, 0.11, 0.1), m.dark, f, 0, -0.32, 0);
      }
    } },
    bazuband: { name: 'Bazuband', build(c) {
      const m = c.m;
      for (const i of [0, 1]) {
        const u = c.at(i ? 'armUpL' : 'armUpR'), f = c.at(i ? 'armLoL' : 'armLoR');
        c.mesh(new THREE.CapsuleGeometry(0.068, 0.2, 4, 8), m.dark, u, 0, -0.16, 0);
        c.mesh(merge([T(new THREE.TorusGeometry(0.078, 0.02, 6, 16), 0, -0.1, 0, Math.PI / 2), T(new THREE.TorusGeometry(0.076, 0.012, 6, 16), 0, -0.15, 0, Math.PI / 2)]), m.trim, u);
        c.mesh(new THREE.SphereGeometry(0.022, 8, 6), m.ember, u, (i ? 1 : -1) * 0.08, -0.12, 0);
        c.mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.26, 10), m.cloth, f, 0, -0.14, 0);
        c.mesh(merge([0, 1, 2, 3].map(k => T(new THREE.TorusGeometry(0.068 - k * 0.003, 0.011, 4, 14), 0, -0.04 - k * 0.065, 0, Math.PI / 2 + 0.25, 0, 0))), m.leather, f);
        c.mesh(new THREE.TorusGeometry(0.06, 0.014, 5, 14), m.trim, f, 0, -0.27, 0).rotation.x = Math.PI / 2;
        c.mesh(new THREE.BoxGeometry(0.088, 0.1, 0.095), m.leather, f, 0, -0.32, 0);
      }
    } },
  } },
  legs: { name: 'Legs', variants: {
    greaves: { name: 'Greaves', build(c) {
      const m = c.m;
      for (const i of [0, 1]) {
        const th = c.at(i ? 'thighL' : 'thighR'), sh = c.at(i ? 'shinL' : 'shinR'), ft = c.at(i ? 'footL' : 'footR');
        c.mesh(new THREE.CapsuleGeometry(0.095, 0.26, 4, 10), m.mail, th, 0, -0.2, 0);
        c.mesh(new RoundedBoxGeometry(0.17, 0.22, 0.035, 2, 0.012), m.iron, th, 0, -0.13, 0.095).rotation.x = -0.1;
        c.mesh(new THREE.BoxGeometry(0.175, 0.02, 0.03), m.trim, th, 0, -0.025, 0.1);
        c.mesh(new THREE.SphereGeometry(0.088, 10, 8), m.iron, sh, 0, 0, 0.03);
        c.mesh(merge([T(new THREE.ConeGeometry(0.03, 0.09, 5), 0, 0.0, 0.12, Math.PI / 2), T(new THREE.BoxGeometry(0.02, 0.3, 0.02), 0, -0.19, 0.088)]), m.trim, sh);
        c.mesh(new THREE.CapsuleGeometry(0.087, 0.24, 4, 10), m.iron, sh, 0, -0.2, 0);
        c.mesh(sabatonGeo(), m.iron, ft, 0, -0.035, 0.05); c.mesh(curlToe(), m.trim, ft);
        c.mesh(new THREE.SphereGeometry(0.062, 8, 6), m.dark, ft, 0, 0, -0.01).scale.set(1.15, 0.8, 1.1);
      }
    } },
    dhoti: { name: 'Dhoti', build(c) {
      const m = c.m, hp = c.at('hips');
      c.mesh(new THREE.BoxGeometry(0.17, 0.36, 0.016), m.cloth, hp, 0, -0.16, 0.24).rotation.x = 0.06;
      c.mesh(new THREE.BoxGeometry(0.2, 0.025, 0.02), m.trim, hp, 0, -0.33, 0.25);
      for (const i of [0, 1]) {
        const th = c.at(i ? 'thighL' : 'thighR'), sh = c.at(i ? 'shinL' : 'shinR'), ft = c.at(i ? 'footL' : 'footR');
        c.mesh(new THREE.CylinderGeometry(0.115, 0.15, 0.38, 12, 1, true), m.cloth, th, 0, -0.2, 0);
        c.mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), m.cloth, th, 0, -0.03, 0);
        c.mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.32, 10), m.cloth, sh, 0, -0.19, 0);
        c.mesh(merge([0, 1, 2, 3, 4].map(k => T(new THREE.TorusGeometry(0.074 - k * 0.003, 0.011, 4, 14), 0, -0.05 - k * 0.065, 0, Math.PI / 2 + (k % 2 ? 0.25 : -0.25), 0, 0))), m.leather, sh);
        c.mesh(sabatonGeo(), m.leather, ft, 0, -0.035, 0.05); c.mesh(curlToe(), m.leather, ft);
        c.mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 14), m.trim, ft, 0, 0.02, 0).rotation.x = Math.PI / 2;
      }
    } },
  } },
  back: { name: 'Back', variants: {
    dhal: { name: 'Dhal shield', build(c) {
      const t = c.at('torso'), m = c.m, g = new THREE.Group(); g.position.set(0, 0.34, -0.25); g.rotation.set(0.1, 0, 0.25); t.add(g);
      const R0 = 0.42, cap = 0.62;   // sphere cap: rim radius R0·sin(cap) ≈ 0.24, depth ≈ 0.077
      c.mesh(new THREE.SphereGeometry(R0, 24, 6, 0, Math.PI * 2, 0, cap), m.leather, g, 0, 0, R0 * Math.cos(cap)).rotation.x = -Math.PI / 2;
      c.mesh(merge([T(new THREE.TorusGeometry(R0 * Math.sin(cap), 0.017, 6, 32), 0, 0, 0), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => T(new THREE.SphereGeometry(0.03, 8, 6), a * 0.07, b * 0.07, -0.065)),
        T(new THREE.SphereGeometry(0.04, 10, 8), 0, 0, -0.08), T(new THREE.TorusGeometry(0.16, 0.008, 4, 28), 0, 0, -0.045)]), m.trim, g);
      c.mesh(new THREE.BoxGeometry(0.05, 0.62, 0.02), m.leather, t, 0, 0.3, -0.23).rotation.z = 0.7;
    } },
    cape: { name: 'Cape', cape: true, build() {} },
    none: { name: 'None', build() {} },
  } },
  weapon: { name: 'Weapon', variants: {
    tulwar: { name: 'Tulwar', build(c) {
      const w = c.at('sword'), m = c.m, sh = new THREE.Shape(), N = 14, pts = [];
      for (let i = 0; i <= N; i++) { const t = i / N, y = 0.14 + t * 1.06, cx = 0.11 * t * t, wd = t < 0.82 ? 0.056 * (1 - 0.12 * t) * (t > 0.6 ? 1 + (t - 0.6) * 0.8 : 1) : 0.062 * (1 - (t - 0.82) / 0.18); pts.push([cx, y, wd]); }
      sh.moveTo(pts[0][0] - pts[0][2] / 2, pts[0][1]); for (const [cx, y, wd] of pts) sh.lineTo(cx + wd * 0.55, y); for (let i = N; i >= 0; i--) { const [cx, y, wd] = pts[i]; sh.lineTo(cx - wd * 0.45, y); }
      const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }); bg.translate(0, 0, -0.006); bg.rotateY(Math.PI / 2);
      c.mesh(bg, m.blade, w);
      c.mesh(merge([T(new THREE.BoxGeometry(0.2, 0.03, 0.05), 0, 0.12, 0), ...[-1, 1].map(s => T(new THREE.SphereGeometry(0.024, 8, 6), s * 0.1, 0.12, 0)), T(new THREE.CylinderGeometry(0.052, 0.052, 0.016, 16), 0, -0.045, 0), T(new THREE.ConeGeometry(0.014, 0.05, 6), 0, -0.08, 0, Math.PI)]), m.trim, w);
      c.mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.15, 8), m.leather, w, 0, 0.035, 0);
    } },
    khanda: { name: 'Khanda', build(c) {
      const w = c.at('sword'), m = c.m, sh = new THREE.Shape();
      sh.moveTo(-0.032, 0.14); sh.lineTo(-0.045, 0.85); sh.quadraticCurveTo(-0.06, 1.1, -0.01, 1.22); sh.lineTo(0.01, 1.22); sh.quadraticCurveTo(0.06, 1.1, 0.045, 0.85); sh.lineTo(0.032, 0.14); sh.lineTo(-0.032, 0.14);
      const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }); bg.translate(0, 0, -0.006); bg.rotateY(Math.PI / 2);
      c.mesh(bg, m.blade, w);
      c.mesh(merge([...[-1, 1].map(s => T(new THREE.BoxGeometry(0.02, 0.36, 0.05), s * 0.012, 0.32, 0)), T(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.1, 0, Math.PI), T(new THREE.ConeGeometry(0.02, 0.1, 6), 0, -0.1, 0, Math.PI), T(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 14), 0, -0.04, 0)]), m.trim, w);
      c.mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.14, 8), m.leather, w, 0, 0.03, 0);
    } },
    straight: { name: 'Straight blade', build(c) {
      const w = c.at('sword'), m = c.m;
      const bl = new THREE.CylinderGeometry(0.014, 0.06, 1.08, 4, 1); bl.rotateY(Math.PI / 4); bl.scale(1, 1, 0.32); bl.translate(0, 0.68, 0); c.mesh(bl, m.blade, w);
      c.mesh(merge([T(new THREE.BoxGeometry(0.24, 0.04, 0.06), 0, 0.12, 0), T(new THREE.SphereGeometry(0.035, 6, 4), 0, -0.06, 0)]), m.trim, w);
      c.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6), m.leather, w, 0, 0.03, 0);
    } },
  } },
};

// belt (kamarbandh) with hanging sash ends, shared by the chest pieces; long = coat-length (bagtar)
function belt(c, t, long) {
  const m = c.m;
  if (!long) {   // hanging panels instead of a skirt: front and back flaps, narrower side lames (tapered waist)
    c.mesh(merge([T(new THREE.BoxGeometry(0.17, 0.27, 0.02), 0, -0.1, 0.225, 0.12), T(new THREE.BoxGeometry(0.2, 0.25, 0.02), 0, -0.09, -0.22, -0.12),
      ...[-1, 1].map(s => T(new THREE.BoxGeometry(0.02, 0.2, 0.14), s * 0.24, -0.06, 0, 0, 0, s * 0.18))]), m.leather, t);
    c.mesh(merge([T(new THREE.BoxGeometry(0.175, 0.02, 0.025), 0, -0.235, 0.24, 0.12), T(new THREE.BoxGeometry(0.205, 0.02, 0.025), 0, -0.215, -0.235, -0.12)]), m.trim, t);
  }
  c.mesh(new THREE.TorusGeometry(0.24, 0.042, 8, 22), m.cloth, t, 0, 0.06, 0).rotation.x = Math.PI / 2;
  c.mesh(merge([T(new THREE.BoxGeometry(0.08, 0.3, 0.018), 0.1, -0.1, 0.235, 0.08, 0, 0.12), T(new THREE.BoxGeometry(0.07, 0.24, 0.018), 0.19, -0.06, 0.2, 0.08, 0.5, 0.2)]), m.cloth, t);
  c.mesh(new THREE.BoxGeometry(0.07, 0.06, 0.03), m.trim, t, 0, 0.06, 0.255);
}

export const DEFAULT_LOOK = { helm: 'kula', chest: 'charaina', shoulders: 'simha', arms: 'dastana', legs: 'greaves', back: 'dhal', weapon: 'tulwar', theme: 'damascus' };

export function applyTheme(m, th) {
  const T2 = THEMES[th] || THEMES.damascus;
  m.iron.color.set(T2.metal); m.dark.color.set(T2.dark); m.mail.color.set(T2.dark).lerp(new THREE.Color(T2.metal), 0.25);
  m.trim.color.set(T2.trim); m.cloth.color.set(T2.cloth); m.leather.color.set(T2.leather); m.blade.color.set(T2.blade);
  m.ember.emissive.set(T2.aura); m.eye.emissive.set(T2.aura).lerp(new THREE.Color('#ffffff'), 0.25);
  return T2;
}
