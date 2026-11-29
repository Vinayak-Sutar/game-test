// Modular armour for the Knight: four slots (head, body, arms, legs), each variant a few bold, sculpted pieces
// (Elden Ring-style readable forms: tall helms and hoods, broad pauldrons, long tabards and capes) with Indian
// motifs carried by silhouette rather than small details. Themes recolour the shared materials (weathered,
// muted; the aura colour is the only accent). Weapons and bows live in weapons.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MELEE, BOWS, DEFAULT_WEAPON, DEFAULT_BOW } from './weapons.js';
export { MELEE, BOWS };

const V2 = (x, y) => new THREE.Vector2(x, y);
const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); return g; };
const merge = list => { const g = mergeGeometries(list.map(x => (x.index ? x.toNonIndexed() : x)), false); g.computeVertexNormals(); return g; };
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), seg);

export function sabatonGeo() {
  const g = new RoundedBoxGeometry(0.15, 0.085, 0.3, 2, 0.03), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i), t = Math.max(0, z / 0.15);
    p.setX(i, p.getX(i) * (1 - 0.38 * t)); p.setY(i, y < 0 ? y : y * (1 - 0.55 * t) + (z < -0.02 ? 0.012 : 0)); }
  g.computeVertexNormals(); return g;
}
const foot = () => merge([T(sabatonGeo(), 0, -0.035, 0.05), T(new THREE.ConeGeometry(0.03, 0.1, 6), 0, -0.035, 0.225, -Math.PI / 2 + 0.7, 0, 0)]);   // every foot shares this sole height (ankle y ≈ -0.078)
const torsoShell = (sz = 0.8) => T(lathe([[0.2, -0.05], [0.25, 0.08], [0.3, 0.3], [0.315, 0.4], [0.28, 0.52], [0.18, 0.6], [0.11, 0.64]], 18), 0, 0, 0, 0, 0, 0, 1, 1, sz);
const gorget = () => new THREE.CylinderGeometry(0.15, 0.235, 0.11, 18);

// ---- Ashen Warden helpers (after Ashfall's Ashen Warden: blackened plate cracked by an inner fire) ----
const WARDEN_SHELL = [[0.21, -0.05], [0.27, 0.08], [0.325, 0.28], [0.34, 0.4], [0.305, 0.52], [0.2, 0.6], [0.12, 0.645]], WARDEN_Z = 0.82;
const shellR = y => { const P = WARDEN_SHELL; for (let i = 1; i < P.length; i++) if (y <= P[i][1]) { const [r0, y0] = P[i - 1], [r1, y1] = P[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return P[P.length - 1][0]; };
// a glowing crack laid on the front of the cuirass: a polyline of thin ember bars that follow the curved surface
function crackGeo(pts) {
  const list = [], onShell = (x, y) => WARDEN_Z * Math.sqrt(Math.max(0, shellR(y) ** 2 - x * x));
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2, my = (y0 + y1) / 2, L = Math.hypot(x1 - x0, y1 - y0);
    list.push(T(new THREE.BoxGeometry(0.013, L + 0.01, 0.012), mx, my, onShell(mx, my) + 0.002, 0, Math.atan2(mx, onShell(mx, my)) * 0.9, Math.atan2(x0 - x1, y1 - y0)));
  }
  return merge(list);
}
// a laminated plate band (open arc of a cone) centred on the front; arc = radians covered
const band = (rTop, rBot, h, arc = Math.PI * 2, seg = 20) => new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true, -arc / 2, arc);


// ---- sculpted (smooth) armour helpers: the Knight set is built with these. Smooth normals are kept: geometry is merged
// without recomputing normals, profiles are spline-smoothed, plates have real thickness, edges are rolled (gilded) tubes.
const smerge = list => mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)), false);
const slathe = (pts, seg = 36, div = 3, phiStart = 0, phiLen = Math.PI * 2) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => V2(r, y))).getPoints(pts.length * div), seg, phiStart, phiLen);
// a plate with thickness: the outer profile [[r, y]...] and the same profile `th` further in, swept around Y (an arc centred on +z)
const plate = (outer0, th = 0.012, seg = 32, arc = Math.PI * 2) => {
  const outer = outer0.slice().sort((a, b) => a[1] - b[1]);   // bottom → top outside, top → bottom inside: faces point outward
  const pts = [...outer, ...outer.slice().reverse().map(([r, y]) => [r - th, y]), outer[0]].map(([r, y]) => V2(r, y));
  const g = new THREE.LatheGeometry(pts, seg, -arc / 2, arc); g.computeVertexNormals(); return g;
};
class ArcCurve extends THREE.Curve { constructor(r, arc) { super(); this.r = r; this.arc = arc; } getPoint(t, o = new THREE.Vector3()) { const a = -this.arc / 2 + t * this.arc; return o.set(this.r * Math.sin(a), 0, this.r * Math.cos(a)); } }
// a rolled edge: a thin tube along a horizontal circle (or arc centred on +z)
const roll = (r, tube = 0.009, arc = Math.PI * 2) => new THREE.TubeGeometry(new ArcCurve(r, arc), Math.max(10, Math.round(40 * arc / (Math.PI * 2))), tube, 6, arc >= Math.PI * 2 - 1e-3);
// a tube along points whose radius tapers from r0 to r1 (crest strands, ridges)
function taper(points, r0, r1, seg = 24, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, seg, 1, radial, false), pos = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i <= seg; i++) { const c = curve.getPointAt(i / seg), r = r0 + (r1 - r0) * (i / seg); for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; pos.setXYZ(k, c.x + n.getX(k) * r, c.y + n.getY(k) * r, c.z + n.getZ(k) * r); } }
  g.computeVertexNormals(); return g;
}
// raise a medial ridge down the front (z > 0) of a shell: the classic crease of a gothic breastplate / visor
function ridge(g, amp, halfW, y0, y1, fade = 0.08) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z <= 0) continue;
    const w = Math.max(0, 1 - Math.abs(x) / halfW), fy = Math.min(1, Math.max(0, (y - y0) / fade)) * Math.min(1, Math.max(0, (y1 - y) / fade)); p.setZ(i, z + amp * w * w * fy * Math.min(1, z / 0.05)); }
  g.computeVertexNormals(); return g;
}
const scaleZ = (g, k) => { g.scale(1, 1, k); return g; };
const CUIRASS = [[0.205, -0.06], [0.235, 0.04], [0.27, 0.16], [0.315, 0.3], [0.335, 0.4], [0.32, 0.48], [0.27, 0.555], [0.19, 0.605], [0.13, 0.625]], CZ = 0.8;
const cuirassR = y => { const P = CUIRASS; for (let i = 1; i < P.length; i++) if (y <= P[i][1]) { const [r0, y0] = P[i - 1], [r1, y1] = P[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return P[P.length - 1][0]; };

// a hanging cloth panel on a hinge at the belt; knight.js swings it with the legs (no clipping through thighs)
function flap(c, side, w, h, mat, trim) {
  const g = new THREE.Group(); g.position.set(0, 0.02, side === 'front' ? 0.215 : -0.205); g.userData.flap = side; c.at('hips').add(g);
  c.mesh(new THREE.BoxGeometry(w, h, 0.02), mat, g, 0, -h / 2, 0);
  if (trim) c.mesh(new THREE.BoxGeometry(w + 0.01, 0.03, 0.026), trim, g, 0, -h + 0.02, 0);
  return g;
}

// ---------------------------------------------------------------- themes (weathered, muted; one aura accent)
export const THEMES = {
  knight:    { name: 'Knight Steel', metal: '#6a6f77', dark: '#26282d', trim: '#a8823f', cloth: '#6a1c22', leather: '#3a2a20', blade: '#d6dae2', aura: '#ffcf7a' },
  warden:    { name: 'Ashen Warden', metal: '#4a474e', dark: '#1c1a1f', trim: '#8a868e', cloth: '#4a3527', leather: '#2a211c', blade: '#bfc2ca', aura: '#ff8a3a', singed: true },
  ashen:     { name: 'Ashen Steel', metal: '#7e828a', dark: '#24262b', trim: '#a68c58', cloth: '#454b5a', leather: '#3a2f27', blade: '#c9ccd2', aura: '#5fe0d0' },
  indigo:    { name: 'Damascus Indigo', metal: '#8a92a0', dark: '#20242b', trim: '#b8924a', cloth: '#283563', leather: '#3a2a22', blade: '#cfd6e0', aura: '#47d6ff' },
  bronze:    { name: 'Chola Bronze', metal: '#8c6a48', dark: '#2a2119', trim: '#c9a35e', cloth: '#6b2a2a', leather: '#3a2a1e', blade: '#d2c8b8', aura: '#ffad4a' },
  blackiron: { name: 'Kali Black Iron', metal: '#3b3c42', dark: '#16161a', trim: '#8e9099', cloth: '#5c1a1f', leather: '#221a17', blade: '#b6bac2', aura: '#ff4d6a' },
  ivory:     { name: 'Ascetic Ivory', metal: '#9e978a', dark: '#34302a', trim: '#7d6036', cloth: '#a2967a', leather: '#4f3d2b', blade: '#d6d2c8', aura: '#ffd27a' },
  verdigris: { name: 'Yaksha Verdigris', metal: '#56796a', dark: '#1e2824', trim: '#b59a55', cloth: '#2d3b33', leather: '#33291f', blade: '#c8d1cb', aura: '#73ffb8' },
};

// ---------------------------------------------------------------- slots
// build(c): c.at(bone) → a fresh container on that bone ('head' | 'torso' | 'hips' | 'armUpR' | 'armLoR' |
// 'armUpL' | 'armLoL' | 'thighR' | 'shinR' | 'footR' | 'thighL' | …); c.mesh(geo, mat, parent, x, y, z); c.m = materials.
export const SLOTS = {
  head: { name: 'Head', variants: {

    armet: { name: 'Knight Armet', build(c) {   // Elden Ring armet: smooth skull, pointed visor under a brow plate (the slit is the gap), crown ridge, rondel; a Titan Quest crest
      const h = c.at('head'), m = c.m;
      const skull = [[0.152, -0.02], [0.16, 0.02], [0.172, 0.08], [0.182, 0.16], [0.183, 0.25], [0.168, 0.33], [0.13, 0.39], [0.07, 0.418], [0.001, 0.425]];
      c.mesh(scaleZ(slathe(skull, 36), 1.1), m.iron, h);
      const skR = y => { for (let i = 1; i < skull.length; i++) if (y <= skull[i][1]) { const [r0, y0] = skull[i - 1], [r1, y1] = skull[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return 0.07; };
      // the eye slit: a dark band set back between the visor and the brow plate
      c.mesh(scaleZ(plate([[skR(0.222) + 0.006, 0.222], [skR(0.262) + 0.006, 0.262]], 0.008, 32, 2.4), 1.1), m.dark, h);
      // visor: a thick shell over the face drawn to a point (sparrow beak), with rows of breaths on both cheeks
      const VA = 0.065, VW = 0.14, vz = (x, y) => Math.sqrt(Math.max(0, (skR(y) + 0.018) ** 2 - x * x)) * 1.1 + VA * Math.max(0, 1 - Math.abs(x) / VW) ** 2;
      const vis = scaleZ(plate([0.0, 0.05, 0.1, 0.16, 0.2, 0.222].map(y => [skR(y) + 0.018, y]), 0.012, 36, 2.7), 1.1);
      c.mesh(ridge(vis, VA, VW, -0.01, 0.23, 0.05), m.iron, h);
      c.mesh(scaleZ(plate([[skR(0.262) + 0.02, 0.262], [skR(0.288) + 0.022, 0.288], [skR(0.31) + 0.014, 0.31]], 0.012, 36, 2.8), 1.1), m.iron, h);   // brow plate
      c.mesh(T(roll(skR(0.262) + 0.021, 0.007, 2.8), 0, 0.262, 0, 0, 0, 0, 1, 1, 1.1), m.trim, h);
      c.mesh(smerge([-1, 1].flatMap(sd => [0, 1, 2, 3].flatMap(k => [0.06, 0.095].map(ax => { const x = sd * ax, y = 0.05 + k * 0.032;
        return T(new THREE.BoxGeometry(0.026, 0.008, 0.02), x, y, vz(x, y) - 0.004, 0, Math.atan2(x, vz(x, y)), 0); })))), m.dark, h);
      c.mesh(taper([[0, 0.31, 0.19], [0, 0.4, 0.12], [0, 0.432, 0], [0, 0.4, -0.13], [0, 0.31, -0.2]], 0.014, 0.014, 32, 8), m.iron, h);   // crown ridge
      // crest: a fan of horsehair strands rising from the ridge and sweeping back
      c.mesh(smerge(Array.from({ length: 9 }, (_, i) => { const t = i / 8, z0 = 0.1 - t * 0.22, y0 = 0.42 - Math.abs(t - 0.45) * 0.06;
        return taper([[0, y0, z0], [0, y0 + 0.08 - t * 0.02, z0 - 0.06], [0, y0 + 0.06 - t * 0.06, z0 - 0.17], [0, y0 - 0.06 - t * 0.12, z0 - 0.26]], 0.024, 0.006, 16, 6); })), m.cloth, h).scale.x = 0.55;
      c.mesh(T(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 28), 0, 0.12, -0.215, Math.PI / 2 - 0.25, 0, 0), m.trim, h);   // rondel
      c.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), m.trim, h, 0, 0.12, -0.19).rotation.x = Math.PI / 2;
      // gorget: two lames with gilded edges
      c.mesh(smerge([T(plate([[0.158, 0.0], [0.2, -0.06]], 0.012, 32), 0, 0, 0), T(plate([[0.2, -0.055], [0.252, -0.115]], 0.012, 32), 0, 0, 0)]), m.iron, h);
      c.mesh(smerge([T(roll(0.2, 0.008), 0, -0.06, 0), T(roll(0.252, 0.009), 0, -0.115, 0)]), m.trim, h);
      for (const sd of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.014, 12, 10), m.eye, h, sd * 0.06, 0.242, skR(0.242) * 1.1 - 0.002);
    } },
    ashhelm: { name: 'Ashen Great Helm', build(c) {   // closed flat-topped bucket, cross visor, ember stripe up the brow, breaths, layered gorget
      const h = c.at('head'), m = c.m;
      c.mesh(lathe([[0, -0.01], [0.158, -0.01], [0.174, 0.05], [0.182, 0.2], [0.178, 0.32], [0.158, 0.382], [0.085, 0.406], [0, 0.41]], 20), m.iron, h).scale.z = 1.1;
      c.mesh(band(0.184, 0.184, 0.04, Math.PI * 2, 20), m.trim, h, 0, 0.012, 0).scale.z = 1.1;                       // rim band
      c.mesh(merge([T(new THREE.BoxGeometry(0.27, 0.028, 0.05), 0, 0.236, 0.18), T(new THREE.BoxGeometry(0.03, 0.13, 0.05), 0, 0.158, 0.192)]), m.dark, h);   // cross visor
      c.mesh(new THREE.BoxGeometry(0.28, 0.034, 0.045), m.trim, h, 0, 0.268, 0.178).rotation.x = -0.12;                 // brow ridge over the slit
      c.mesh(new THREE.BoxGeometry(0.03, 0.036, 0.37), m.iron, h, 0, 0.404, 0);                                        // crown ridge
      c.mesh(new THREE.BoxGeometry(0.018, 0.115, 0.02), m.ember, h, 0, 0.34, 0.184).rotation.x = -0.32;                 // ember stripe up the brow
      c.mesh(merge([0, 1, 2].flatMap(i => [0, 1].map(j => T(new THREE.SphereGeometry(0.011, 6, 4), 0.075 + i * 0.026, 0.13 + j * 0.03, 0.172 - i * 0.022)))), m.dark, h);   // breaths
      c.mesh(new THREE.CylinderGeometry(0.16, 0.25, 0.12, 18), m.iron, h, 0, -0.035, 0);                                // gorget
      c.mesh(band(0.235, 0.29, 0.06, Math.PI * 2, 18), m.dark, h, 0, -0.1, 0);
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.017, 8, 6), m.eye, h, s * 0.058, 0.236, 0.168);
    } },
    warden: { name: 'Warden Helm', build(c) {   // great helm: tall bucket, cross-slit visor, crest ridge
      const h = c.at('head'), m = c.m;
      c.mesh(lathe([[0, -0.0], [0.15, 0.0], [0.168, 0.06], [0.176, 0.2], [0.168, 0.3], [0.13, 0.375], [0.06, 0.41], [0, 0.415]]), m.iron, h).scale.z = 1.08;
      c.mesh(merge([T(new THREE.BoxGeometry(0.22, 0.03, 0.05), 0, 0.235, 0.17), T(new THREE.BoxGeometry(0.032, 0.13, 0.05), 0, 0.16, 0.178)]), m.dark, h);
      c.mesh(new THREE.BoxGeometry(0.03, 0.05, 0.38), m.trim, h, 0, 0.405, 0);
      c.mesh(gorget(), m.iron, h, 0, -0.03, 0);
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.018, 8, 6), m.eye, h, s * 0.05, 0.235, 0.16);
    } },
    garuda: { name: 'Garuda Helm', build(c) {   // raptor helm: hooked beak visor, feathered crest sweeping back
      const h = c.at('head'), m = c.m;
      c.mesh(lathe([[0, 0.06], [0.16, 0.06], [0.172, 0.17], [0.155, 0.3], [0.09, 0.37], [0, 0.39]]), m.iron, h);
      c.mesh(T(new THREE.ConeGeometry(0.1, 0.3, 4), 0, 0, 0, 0, Math.PI / 4, 0, 1, 1, 0.75), m.trim, h, 0, 0.2, 0.2).rotation.x = 2.15;
      c.mesh(merge([-2, -1, 0, 1, 2].map(k => T(new THREE.ConeGeometry(0.045, 0.36, 4), k * 0.035, 0.42, -0.1 - Math.abs(k) * 0.02, -1.0 - Math.abs(k) * 0.12, 0, k * 0.22, 1, 1, 0.35))), m.cloth, h);
      c.mesh(new THREE.SphereGeometry(0.13, 10, 8), m.dark, h, 0, 0.18, 0.05);
      c.mesh(gorget(), m.iron, h, 0, -0.03, 0);
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.018, 8, 6), m.eye, h, s * 0.06, 0.245, 0.16);
    } },
    hood: { name: 'Ascetic Hood', build(c) {   // deep cloth hood over a half mask, cowl on the shoulders
      const h = c.at('head'), m = c.m;
      c.mesh(new THREE.SphereGeometry(0.2, 18, 12, Math.PI / 2 + 0.62, Math.PI * 2 - 1.24, 0, 2.3), m.cloth, h, 0, 0.21, -0.01).scale.set(1, 1.18, 1.12);
      c.mesh(new THREE.ConeGeometry(0.1, 0.32, 8), m.cloth, h, 0, 0.2, -0.22).rotation.x = 1.95;
      c.mesh(new THREE.CylinderGeometry(0.17, 0.3, 0.15, 18), m.cloth, h, 0, -0.04, 0);
      c.mesh(new THREE.SphereGeometry(0.14, 10, 8), m.dark, h, 0, 0.18, 0.03);
      c.mesh(new RoundedBoxGeometry(0.2, 0.11, 0.1, 2, 0.03), m.iron, h, 0, 0.11, 0.1);
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.018, 8, 6), m.eye, h, s * 0.05, 0.21, 0.14);
    } },
    kula: { name: 'Kula Khud', build(c) {   // spiked dome, nasal bar, mail curtain
      const h = c.at('head'), m = c.m;
      c.mesh(lathe([[0, 0.12], [0.168, 0.12], [0.174, 0.18], [0.16, 0.27], [0.11, 0.345], [0.04, 0.38], [0, 0.385]]), m.iron, h);
      c.mesh(merge([T(new THREE.ConeGeometry(0.032, 0.24, 8), 0, 0.5, 0), T(new THREE.BoxGeometry(0.03, 0.26, 0.025), 0, 0.12, 0.178), T(new THREE.TorusGeometry(0.17, 0.016, 6, 24), 0, 0.125, 0, Math.PI / 2)]), m.trim, h);
      c.mesh(new THREE.CylinderGeometry(0.172, 0.26, 0.26, 20, 1, true, 0.6, Math.PI * 2 - 1.2), m.mail, h, 0, 0.0, 0);
      c.mesh(new THREE.SphereGeometry(0.13, 10, 8), m.dark, h, 0, 0.19, 0.03);
      for (const s of [-1, 1]) c.mesh(new THREE.SphereGeometry(0.019, 8, 6), m.eye, h, s * 0.052, 0.21, 0.152);
    } },
  } },
  body: { name: 'Body', variants: {

    cuirass: { name: 'Knight Cuirass', cape: true, build(c) {   // heroic ridged breastplate, plackart, gilded edges, layered faulds, heavy layered pauldrons, tabard, cape
      const t = c.at('torso'), hp = c.at('hips'), m = c.m;
      c.mesh(ridge(scaleZ(slathe(CUIRASS, 40), CZ), 0.03, 0.15, 0.04, 0.58), m.iron, t);
      const pl = [0.0, 0.08, 0.16, 0.24].map(y => [cuirassR(y) + 0.014, y]);   // plackart over the belly
      c.mesh(ridge(scaleZ(plate(pl, 0.012, 32, 2.6), CZ + 0.01), 0.03, 0.15, -0.02, 0.26, 0.06), m.iron, t);
      c.mesh(smerge([T(roll(cuirassR(0.24) + 0.016, 0.009, 2.6), 0, 0.242, 0, 0, 0, 0, 1, 1, CZ + 0.01), T(roll(0.142, 0.011), 0, 0.617, 0, 0, 0, 0, 1, 1, 0.86), T(roll(0.208, 0.01), 0, -0.058, 0, 0, 0, 0, 1, 1, CZ)]), m.trim, t);
      // belt and buckle
      c.mesh(T(new THREE.TorusGeometry(0.218, 0.028, 12, 36), 0, -0.035, 0, Math.PI / 2, 0, 0, 1, 1, 0.86), m.leather, t);
      c.mesh(new RoundedBoxGeometry(0.07, 0.065, 0.03, 3, 0.01), m.trim, t, 0, -0.035, 0.195);
      // faulds: two lames over the hips, gilded lower edges
      c.mesh(smerge([T(plate([[0.222, -0.05], [0.25, -0.125]], 0.012, 36), 0, 0, 0, 0, 0, 0, 1, 1, 0.86), T(plate([[0.245, -0.115], [0.275, -0.19]], 0.012, 36), 0, 0, 0, 0, 0, 0, 1, 1, 0.86)]), m.iron, hp);
      c.mesh(smerge([T(roll(0.25, 0.008), 0, -0.125, 0, 0, 0, 0, 1, 1, 0.86), T(roll(0.275, 0.009), 0, -0.19, 0, 0, 0, 0, 1, 1, 0.86)]), m.trim, hp);
      // pauldrons: domed cap, three overlapping lames rolling down over the arm, gilded rims, an upright guard toward the neck
      for (const sd of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(sd * 0.345, 0.5, 0); g.rotation.set(0, 0, -sd * 0.42); g.scale.set(1.05, 0.9, 1.18); t.add(g);
        c.mesh(new THREE.SphereGeometry(0.17, 32, 14, 0, Math.PI * 2, 0, 1.2), m.iron, g);
        c.mesh(T(roll(0.17 * Math.sin(1.2), 0.009), 0, 0.17 * Math.cos(1.2), 0), m.trim, g);
        for (let k = 0; k < 3; k++) { const yt = 0.07 - k * 0.055, rt = 0.165 + k * 0.012;
          c.mesh(plate([[rt, yt], [rt + 0.022, yt - 0.065]], 0.01, 36), m.iron, g);
          c.mesh(T(roll(rt + 0.022, 0.008), 0, yt - 0.065, 0), m.trim, g); }
        c.mesh(T(new THREE.CylinderGeometry(0.13, 0.13, 0.085, 28, 1, true, sd > 0 ? -Math.PI / 2 - 0.75 : Math.PI / 2 - 0.75, 1.5), 0, 0.2, 0), m.iron, g).material = m.iron;   // haute-piece
        c.mesh(T(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const a = (sd > 0 ? -Math.PI / 2 : Math.PI / 2) - 0.75 + i / 8 * 1.5; return new THREE.Vector3(0.13 * Math.sin(a), 0, 0.13 * Math.cos(a)); })), 16, 0.008, 6), 0, 0.243, 0), m.trim, g);
      }
      // tabard: a long front fall with a gilded border and a simple sword emblem, hinged at the belt (swings with the legs)
      const fl = new THREE.Group(); fl.position.set(0, -0.06, 0.262); fl.userData.flap = 'front'; hp.add(fl);
      const sh = new THREE.Shape(); sh.moveTo(-0.12, 0); sh.lineTo(0.12, 0); sh.lineTo(0.13, -0.46); sh.lineTo(0, -0.56); sh.lineTo(-0.13, -0.46); sh.lineTo(-0.12, 0);
      c.mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 2 }), m.cloth, fl, 0, 0, -0.006);
      const bd = new THREE.CatmullRomCurve3([[-0.12, 0], [-0.13, -0.46], [0, -0.56], [0.13, -0.46], [0.12, 0]].map(([x, y]) => new THREE.Vector3(x * 0.93, y * 0.95 - 0.01, 0.012)), false, 'catmullrom', 0);
      c.mesh(new THREE.TubeGeometry(bd, 48, 0.008, 6), m.trim, fl);
      c.mesh(smerge([T(new THREE.BoxGeometry(0.018, 0.25, 0.006), 0, -0.25, 0.012), T(new THREE.BoxGeometry(0.09, 0.016, 0.006), 0, -0.165, 0.012), T(new THREE.SphereGeometry(0.014, 12, 8), 0, -0.13, 0.012)]), m.trim, fl);
    } },
    ashplate: { name: 'Ashen Plate', cape: true, build(c) {   // broad blackened cuirass cracked by ember, laminated waist, spiked pauldrons, long cloak
      const t = c.at('torso'), hp = c.at('hips'), m = c.m;
      c.mesh(T(lathe(WARDEN_SHELL, 20), 0, 0, 0, 0, 0, 0, 1, 1, WARDEN_Z), m.iron, t);
      c.mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), m.iron, t, 0, 0.34, WARDEN_Z * 0.335).rotation.x = 0.06;            // keel ridge
      // ember cracks: one long fracture from the left breast down past the keel, branching; a short one on the right
      c.mesh(merge([crackGeo([[-0.15, 0.56], [-0.11, 0.5], [-0.125, 0.455], [-0.06, 0.41], [-0.075, 0.36], [-0.02, 0.31], [0.04, 0.27], [0.025, 0.215]]),
        crackGeo([[-0.06, 0.41], [-0.13, 0.37], [-0.16, 0.32]]), crackGeo([[-0.02, 0.31], [-0.055, 0.25]]),
        crackGeo([[0.17, 0.52], [0.13, 0.475], [0.15, 0.43], [0.115, 0.395]]), crackGeo([[0.19, 0.27], [0.15, 0.245], [0.165, 0.215]])]), m.ember, t);
      // laminated lower torso (the plackart lames) and the faulds over the hips
      c.mesh(merge([0.2, 0.15, 0.1].map(y => T(band(shellR(y) + 0.008, shellR(y - 0.02) + 0.012, 0.022, Math.PI * 1.2), 0, y, 0, 0, 0, 0, 1, 1, WARDEN_Z + 0.01))), m.dark, t);
      c.mesh(merge([T(band(0.25, 0.27, 0.075, Math.PI * 1.25), 0, -0.07, 0), T(band(0.265, 0.29, 0.07, Math.PI * 1.25), 0, -0.13, 0)]), m.iron, hp).scale.z = 0.92;
      c.mesh(merge([T(band(0.272, 0.272, 0.014, Math.PI * 1.25), 0, -0.108, 0), T(band(0.292, 0.292, 0.014, Math.PI * 1.25), 0, -0.166, 0)]), m.trim, hp).scale.z = 0.92;
      // spiked pauldrons over the shoulder joint (±0.33, 0.47): a dome over two lames, worn-steel lips, two tall spikes
      c.mesh(merge([-1, 1].flatMap(sd => [
        T(new THREE.SphereGeometry(0.175, 16, 10, 0, Math.PI * 2, 0, 1.3), sd * 0.345, 0.5, 0, 0, 0, -sd * 0.4, 1.12, 0.95, 1.2),
        T(band(0.172, 0.186, 0.062), sd * 0.382, 0.405, 0, 0, 0, -sd * 0.46, 1, 1, 1.16),
        T(band(0.162, 0.176, 0.056), sd * 0.41, 0.343, 0, 0, 0, -sd * 0.52, 1, 1, 1.12)])), m.iron, t);
      c.mesh(merge([-1, 1].flatMap(sd => [T(band(0.188, 0.188, 0.013), sd * 0.395, 0.376, 0, 0, 0, -sd * 0.46, 1, 1, 1.16), T(band(0.178, 0.178, 0.013), sd * 0.423, 0.317, 0, 0, 0, -sd * 0.52, 1, 1, 1.12)])), m.trim, t);
      c.mesh(merge([-1, 1].flatMap(sd => [-1, 1].map(k => T(new THREE.ConeGeometry(0.036, 0.25, 6), sd * 0.4, 0.69, k * 0.07, k * 0.12, 0, -sd * 0.5)))), m.trim, t);
      // belt with a buckle, and a black cloth fall in front (the cloak covers the back)
      c.mesh(new THREE.TorusGeometry(0.235, 0.034, 8, 22), m.leather, t, 0, 0.035, 0).rotation.x = Math.PI / 2;
      c.mesh(new RoundedBoxGeometry(0.075, 0.06, 0.03, 2, 0.008), m.trim, t, 0, 0.035, 0.235);
      const fl = flap(c, 'front', 0.25, 0.36, m.iron, m.trim); c.mesh(new THREE.BoxGeometry(0.025, 0.3, 0.03), m.iron, fl, 0, -0.17, 0.012);   // plate tasset with a centre ridge
    } },
    knight: { name: 'Banner Knight', build(c) {   // plate cuirass, broad pauldrons, long tabard front and back
      const t = c.at('torso'), m = c.m;
      c.mesh(torsoShell(), m.iron, t);
      c.mesh(merge([-1, 1].flatMap(s => [T(new THREE.SphereGeometry(0.21, 16, 8, 0, Math.PI * 2, 0, 1.35), s * 0.34, 0.5, 0, 0, 0, -s * 0.45, 1.15, 0.85, 1.1),
        T(new THREE.CylinderGeometry(0.205, 0.225, 0.07, 16, 1, true), s * 0.4, 0.39, 0, 0, 0, -s * 0.5, 1, 1, 1.05)])), m.iron, t);
      c.mesh(merge([-1, 1].map(s => T(new THREE.TorusGeometry(0.215, 0.014, 5, 24), s * 0.415, 0.355, 0, Math.PI / 2, 0, -s * 0.5, 1, 1.05, 1))), m.trim, t);
      c.mesh(new THREE.TorusGeometry(0.225, 0.038, 8, 22), m.leather, t, 0, 0.06, 0).rotation.x = Math.PI / 2;
      flap(c, 'front', 0.24, 0.62, m.cloth, m.trim); flap(c, 'back', 0.3, 0.66, m.cloth, m.trim);
    } },
    mantle: { name: 'Wolf Mantle', cape: true, build(c) {   // dark cuirass under a heavy cloth mantle and fur collar, with a cape
      const t = c.at('torso'), m = c.m;
      c.mesh(torsoShell(), m.dark, t);
      c.mesh(T(lathe([[0.13, 0.67], [0.3, 0.62], [0.42, 0.5], [0.45, 0.38], [0.43, 0.33]], 20), 0, 0, 0, 0, 0, 0, 1, 1, 0.82), m.cloth, t);
      c.mesh(new THREE.TorusGeometry(0.22, 0.075, 8, 20), m.leather, t, 0, 0.62, -0.01).scale.set(1.15, 1.15, 0.9);
      c.mesh(new THREE.TorusGeometry(0.225, 0.04, 8, 22), m.leather, t, 0, 0.06, 0).rotation.x = Math.PI / 2;
      flap(c, 'front', 0.22, 0.42, m.cloth, null);
    } },
    ascetic: { name: 'Ascetic Wraps', build(c) {   // light: wrapped chest, crossing sash, scarf trailing, one shoulder guard
      const t = c.at('torso'), m = c.m;
      c.mesh(torsoShell(0.76), m.cloth, t);
      c.mesh(merge([T(new THREE.BoxGeometry(0.08, 0.78, 0.03), 0, 0.3, 0.235, 0, 0, 0.68), T(new THREE.BoxGeometry(0.08, 0.78, 0.03), 0, 0.3, -0.22, 0, 0, -0.68), T(new THREE.TorusGeometry(0.225, 0.05, 8, 22), 0, 0.06, 0, Math.PI / 2)]), m.leather, t);
      c.mesh(T(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, 1.3), 0.34, 0.5, 0, 0, 0, -0.45, 1.15, 0.85, 1.1), m.iron, t);
      c.mesh(new THREE.BoxGeometry(0.15, 0.5, 0.03), m.cloth, t, -0.2, 0.42, 0.12).rotation.set(0.15, 0, 0.35);
      flap(c, 'front', 0.2, 0.46, m.cloth, m.trim); flap(c, 'back', 0.16, 0.58, m.cloth, null);
    } },
    kavach: { name: 'Sun Kavach', build(c) {   // golden sculpted cuirass, sun boss, layered pauldrons, loincloth
      const t = c.at('torso'), m = c.m;
      c.mesh(torsoShell(), m.trim, t);
      c.mesh(merge([T(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20), 0, 0.36, 0.25, Math.PI / 2), ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return T(new THREE.ConeGeometry(0.022, 0.1, 4), Math.sin(a) * 0.14, 0.36 + Math.cos(a) * 0.14, 0.24, Math.PI / 2, 0, -a, 1, 1, 0.4); })]), m.iron, t);
      c.mesh(new THREE.SphereGeometry(0.035, 10, 8), m.ember, t, 0, 0.36, 0.27);
      c.mesh(merge([-1, 1].flatMap(s => [0, 1, 2].map(k => T(new THREE.CylinderGeometry(0.17 + k * 0.03, 0.17 + k * 0.03, 0.08, 16, 1, true, -Math.PI / 2, Math.PI), s * (0.32 + k * 0.02), 0.52 - k * 0.075, 0, 0, 0, Math.PI / 2 - s * 0.55, 1, 1, 1.1)))), m.iron, t);
      c.mesh(new THREE.TorusGeometry(0.225, 0.04, 8, 22), m.leather, t, 0, 0.06, 0).rotation.x = Math.PI / 2;
      flap(c, 'front', 0.2, 0.5, m.cloth, m.trim); flap(c, 'back', 0.24, 0.52, m.cloth, m.trim);
    } },
  } },
  arms: { name: 'Arms', variants: {

    knightarms: { name: 'Knight Arms', build(c) {   // mail sleeve, rerebrace, fanned couter, ridged vambrace, flared gauntlet
      const m = c.m;
      for (const i of [0, 1]) {
        const u = c.at(i ? 'armUpL' : 'armUpR'), f = c.at(i ? 'armLoL' : 'armLoR'), out = i ? 1 : -1;
        c.mesh(new THREE.CapsuleGeometry(0.074, 0.2, 5, 14), m.mail, u, 0, -0.16, 0);
        c.mesh(plate([[0.094, -0.07], [0.1, -0.15], [0.092, -0.25]], 0.012, 32), m.iron, u);
        c.mesh(T(roll(0.094, 0.008), 0, -0.07, 0), m.trim, u);
        c.mesh(new THREE.SphereGeometry(0.084, 20, 12), m.iron, f, 0, 0, -0.005);
        c.mesh(T(new THREE.SphereGeometry(0.08, 20, 6, 0, Math.PI * 2, 0, 0.62), out * 0.06, 0, -0.012, 0, 0, -out * Math.PI / 2, 1, 0.45, 1), m.iron, f);   // fan
        c.mesh(T(roll(0.08 * Math.sin(0.62), 0.006), out * (0.06 + 0.08 * Math.cos(0.62) * 0.45), 0, -0.012, 0, 0, -out * Math.PI / 2), m.trim, f);
        c.mesh(ridge(plate([[0.086, -0.06], [0.085, -0.15], [0.072, -0.24]], 0.012, 32), 0.012, 0.05, -0.08, -0.22, 0.04), m.iron, f);
        c.mesh(plate([[0.074, -0.232], [0.088, -0.262], [0.106, -0.29]], 0.01, 32), m.iron, f);   // flared cuff
        c.mesh(T(roll(0.106, 0.008), 0, -0.29, 0), m.trim, f);
        c.mesh(new RoundedBoxGeometry(0.1, 0.12, 0.11, 4, 0.032), m.iron, f, 0, -0.33, 0);
        c.mesh(new RoundedBoxGeometry(0.106, 0.03, 0.04, 3, 0.012), m.trim, f, 0, -0.355, 0.045);
      }
    } },
    ashgauntlets: { name: 'Ashen Gauntlets', build(c) {   // heavy rerebrace, finned couter, broad vambrace, flared cuff, knuckled plate hand
      const m = c.m;
      for (const i of [0, 1]) {
        const u = c.at(i ? 'armUpL' : 'armUpR'), f = c.at(i ? 'armLoL' : 'armLoR');
        c.mesh(new THREE.CapsuleGeometry(0.075, 0.2, 4, 8), m.mail, u, 0, -0.16, 0);
        c.mesh(merge([T(new THREE.CylinderGeometry(0.102, 0.094, 0.2, 10), 0, -0.13, 0), T(band(0.106, 0.106, 0.016, Math.PI * 2, 10), 0, -0.035, 0)]), m.iron, u);
        c.mesh(merge([T(new THREE.SphereGeometry(0.088, 10, 8), 0, 0.01, -0.01), T(new THREE.ConeGeometry(0.05, 0.16, 4), 0, 0.02, -0.085, -Math.PI * 0.62, 0, 0, 1, 1, 0.5),
          T(new THREE.CylinderGeometry(0.092, 0.076, 0.22, 10), 0, -0.12, 0), T(new THREE.CylinderGeometry(0.074, 0.112, 0.11, 12, 1, true), 0, -0.255, 0),
          T(new RoundedBoxGeometry(0.105, 0.125, 0.115, 2, 0.026), 0, -0.33, 0)]), m.iron, f);
        c.mesh(merge([T(band(0.114, 0.114, 0.014, Math.PI * 2, 12), 0, -0.31, 0), T(new THREE.BoxGeometry(0.11, 0.024, 0.03), 0, -0.36, 0.05)]), m.trim, f);
      }
    } },
    gauntlet: { name: 'Plate Gauntlets', build(c) {   // rerebrace, couter, vambrace with a flared cuff, plate hand
      const m = c.m;
      for (const i of [0, 1]) {
        const u = c.at(i ? 'armUpL' : 'armUpR'), f = c.at(i ? 'armLoL' : 'armLoR');
        c.mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 8), m.mail, u, 0, -0.16, 0);
        c.mesh(new THREE.CylinderGeometry(0.088, 0.08, 0.17, 10), m.iron, u, 0, -0.12, 0);
        c.mesh(merge([T(new THREE.SphereGeometry(0.078, 10, 8), 0, 0.01, -0.01), T(new THREE.CylinderGeometry(0.08, 0.068, 0.22, 10), 0, -0.12, 0), T(new THREE.CylinderGeometry(0.068, 0.1, 0.1, 12, 1, true), 0, -0.25, 0), T(new RoundedBoxGeometry(0.1, 0.12, 0.11, 2, 0.025), 0, -0.33, 0)]), m.iron, f);
      }
    } },
    wraps: { name: 'Wrapped Bracers', build(c) {   // cloth sleeves, leather bracers, wrapped hands
      const m = c.m;
      for (const i of [0, 1]) {
        const u = c.at(i ? 'armUpL' : 'armUpR'), f = c.at(i ? 'armLoL' : 'armLoR');
        c.mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.3, 10), m.cloth, u, 0, -0.15, 0);
        c.mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.26, 10), m.cloth, f, 0, -0.13, 0);
        c.mesh(merge([T(new THREE.CylinderGeometry(0.078, 0.07, 0.13, 10), 0, -0.19, 0), T(new RoundedBoxGeometry(0.09, 0.11, 0.1, 2, 0.025), 0, -0.32, 0)]), m.leather, f);
      }
    } },
    dastana: { name: 'Dastana', build(c) {   // long vambraces with elbow fins and flared hand guards
      const m = c.m;
      for (const i of [0, 1]) {
        const u = c.at(i ? 'armUpL' : 'armUpR'), f = c.at(i ? 'armLoL' : 'armLoR');
        c.mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 8), m.mail, u, 0, -0.16, 0);
        c.mesh(merge([T(new THREE.CylinderGeometry(0.08, 0.064, 0.28, 10), 0, -0.14, 0), T(new THREE.ConeGeometry(0.04, 0.17, 5), 0, 0.02, -0.08, -Math.PI * 0.62, 0, 0), T(new THREE.ConeGeometry(0.095, 0.13, 10, 1, true), 0, -0.3, 0, Math.PI)]), m.iron, f);
        c.mesh(new THREE.BoxGeometry(0.09, 0.11, 0.1), m.dark, f, 0, -0.33, 0);
      }
    } },
  } },
  legs: { name: 'Legs', variants: {

    knightlegs: { name: 'Knight Legs', build(c) {   // mail, cuisses, tassets, fanned poleyns, sculpted ridged greaves, laminated sabatons
      const m = c.m;
      for (const i of [0, 1]) {
        const th = c.at(i ? 'thighL' : 'thighR'), sh = c.at(i ? 'shinL' : 'shinR'), ft = c.at(i ? 'footL' : 'footR'), out = i ? 1 : -1;
        c.mesh(new THREE.CapsuleGeometry(0.1, 0.24, 5, 14), m.mail, th, 0, -0.2, 0);
        c.mesh(plate([[0.124, -0.1], [0.13, -0.22], [0.112, -0.37]], 0.012, 32, 3.6), m.iron, th);   // cuisse (front)
        const ts = plate([[0.158, -0.08], [0.17, -0.18], [0.172, -0.25]], 0.01, 32, 2.4); ts.rotateY(out * 0.55); c.mesh(ts, m.iron, th);   // tasset (front-outside)
        c.mesh(T(roll(0.172, 0.008, 2.4), 0, -0.25, 0, 0, out * 0.55, 0), m.trim, th);
        c.mesh(T(new THREE.SphereGeometry(0.102, 20, 12), 0, 0, 0.03, 0, 0, 0, 1, 1, 0.92), m.iron, sh);   // poleyn
        c.mesh(T(new THREE.SphereGeometry(0.085, 20, 6, 0, Math.PI * 2, 0, 0.6), out * 0.075, 0, 0.015, 0, 0, -out * Math.PI / 2, 1, 0.42, 1), m.iron, sh);
        c.mesh(T(roll(0.085 * Math.sin(0.6), 0.006), out * (0.075 + 0.085 * Math.cos(0.6) * 0.42), 0, 0.015, 0, 0, -out * Math.PI / 2), m.trim, sh);
        c.mesh(ridge(scaleZ(slathe([[0.068, -0.375], [0.082, -0.28], [0.1, -0.16], [0.098, -0.09], [0.092, -0.05]], 40), 1.1), 0.014, 0.045, -0.36, -0.06, 0.05), m.iron, sh);   // greave
        c.mesh(T(roll(0.07, 0.008), 0, -0.37, 0, 0, 0, 0, 1, 1, 1.1), m.trim, sh);
        c.mesh(foot(), m.iron, ft);
        c.mesh(smerge([0, 1, 2].map(k => T(plate([[0.07 - k * 0.004, 0.0], [0.074 - k * 0.004, -0.028]], 0.008, 32, 2.6), 0, -0.02 - k * 0.012, 0.06 + k * 0.045, 0.9, 0, 0, 1, 0.6, 1))), m.iron, ft);   // instep lames
      }
    } },
    ashgreaves: { name: 'Ashen Greaves', build(c) {   // cuisses, big knee cops with side fans, ridged greaves, laminated sabatons
      const m = c.m;
      for (const i of [0, 1]) {
        const th = c.at(i ? 'thighL' : 'thighR'), sh = c.at(i ? 'shinL' : 'shinR'), ft = c.at(i ? 'footL' : 'footR'), out = i ? 1 : -1;
        c.mesh(new THREE.CapsuleGeometry(0.1, 0.26, 4, 10), m.mail, th, 0, -0.2, 0);
        c.mesh(new THREE.CylinderGeometry(0.125, 0.108, 0.32, 12, 1, true, -1.45, 2.9), m.iron, th, 0, -0.2, 0);
        c.mesh(merge([T(new THREE.SphereGeometry(0.102, 10, 8), 0, 0, 0.035), T(new THREE.ConeGeometry(0.075, 0.03, 10), out * 0.085, 0, 0.02, 0, 0, -out * Math.PI / 2, 1, 1, 1.3),
          T(new THREE.CapsuleGeometry(0.094, 0.24, 4, 10), 0, -0.2, 0), T(new THREE.BoxGeometry(0.024, 0.26, 0.03), 0, -0.2, 0.09)]), m.iron, sh);
        c.mesh(T(new THREE.ConeGeometry(0.03, 0.1, 4), 0, 0.03, 0.12, Math.PI / 2 - 0.3, Math.PI / 4, 0, 1, 1, 0.5), m.trim, sh);
        c.mesh(foot(), m.iron, ft);
        c.mesh(merge([0, 1].map(k => T(new THREE.BoxGeometry(0.15 - k * 0.02, 0.012, 0.022), 0, -0.002 - k * 0.008, 0.11 + k * 0.05, 0.5, 0, 0))), m.trim, ft);
      }
    } },
    plate: { name: 'Plate Greaves', build(c) {   // cuisses, big knee cops, greaves, sabatons
      const m = c.m;
      for (const i of [0, 1]) {
        const th = c.at(i ? 'thighL' : 'thighR'), sh = c.at(i ? 'shinL' : 'shinR'), ft = c.at(i ? 'footL' : 'footR');
        c.mesh(new THREE.CapsuleGeometry(0.095, 0.26, 4, 10), m.mail, th, 0, -0.2, 0);
        c.mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.3, 12, 1, true, -1.3, 2.6), m.iron, th, 0, -0.2, 0.0);
        c.mesh(merge([T(new THREE.SphereGeometry(0.095, 10, 8), 0, 0, 0.035), T(new THREE.ConeGeometry(0.05, 0.12, 4), 0, 0.0, 0.11, Math.PI / 2, Math.PI / 4, 0, 1, 1, 0.5), T(new THREE.CapsuleGeometry(0.088, 0.24, 4, 10), 0, -0.2, 0)]), m.iron, sh);
        c.mesh(foot(), m.iron, ft);
      }
    } },
    trousers: { name: 'War Trousers', build(c) {   // full cloth trousers, wrapped shins, leather boots
      const m = c.m;
      for (const i of [0, 1]) {
        const th = c.at(i ? 'thighL' : 'thighR'), sh = c.at(i ? 'shinL' : 'shinR'), ft = c.at(i ? 'footL' : 'footR');
        c.mesh(lathe([[0.11, 0.02], [0.13, -0.12], [0.125, -0.3], [0.1, -0.44]], 12), m.cloth, th);
        c.mesh(merge([T(new THREE.CylinderGeometry(0.08, 0.066, 0.3, 10), 0, -0.18, 0), ...[0, 1, 2].map(k => T(new THREE.TorusGeometry(0.078 - k * 0.004, 0.013, 4, 14), 0, -0.08 - k * 0.09, 0, Math.PI / 2 + (k % 2 ? 0.22 : -0.22), 0, 0))]), m.leather, sh);
        c.mesh(foot(), m.leather, ft);
      }
    } },
    tassets: { name: 'Tasset Legs', build(c) {   // great curved thigh plates over cloth, leather greaves
      const m = c.m;
      for (const i of [0, 1]) {
        const th = c.at(i ? 'thighL' : 'thighR'), sh = c.at(i ? 'shinL' : 'shinR'), ft = c.at(i ? 'footL' : 'footR');
        c.mesh(new THREE.CapsuleGeometry(0.095, 0.26, 4, 10), m.cloth, th, 0, -0.2, 0);
        c.mesh(new THREE.CylinderGeometry(0.135, 0.15, 0.32, 14, 1, true, -1.7, 3.4), m.iron, th, 0, -0.15, 0);
        c.mesh(new THREE.CylinderGeometry(0.142, 0.157, 0.03, 14, 1, true, -1.7, 3.4), m.trim, th, 0, -0.3, 0);
        c.mesh(new THREE.CapsuleGeometry(0.085, 0.24, 4, 10), m.leather, sh, 0, -0.2, 0);
        c.mesh(foot(), m.leather, ft);
      }
    } },
  } },
};

export const DEFAULT_LOOK = { head: 'armet', body: 'cuirass', arms: 'knightarms', legs: 'knightlegs', weapon: DEFAULT_WEAPON, bow: DEFAULT_BOW, theme: 'knight' };

export function applyTheme(m, th) {
  const T2 = THEMES[th] || THEMES.ashen;
  m.iron.color.set(T2.metal); m.dark.color.set(T2.dark); m.mail.color.set(T2.dark).lerp(new THREE.Color(T2.metal), 0.25);
  m.trim.color.set(T2.trim); m.cloth.color.set(T2.cloth); m.leather.color.set(T2.leather); m.blade.color.set(T2.blade);
  m.ember.emissive.set(T2.aura); m.eye.emissive.set(T2.aura).lerp(new THREE.Color('#ffffff'), 0.25);
  return T2;
}
