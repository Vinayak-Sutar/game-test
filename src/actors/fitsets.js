// Fitted armour sets, built around the measured body (fitarmour.js).
//
// The designs are original. Elden Ring was a reference for feel only: weathered, layered and readable from a
// distance, with cloth under the plate.
//  · Vanguard: articulated steel plate over a quilted gambeson.
//  · Sentinel: blackened iron over mail, cracked by an inner ember glow.
//  · Wanderer: leather and cloth.
//
// How a set is built:
//  · Under layers (gambeson, mail, trousers, boots, gloves) follow the skin and bend with it (c.shell).
//  · Plates are rigid, ride on the bones, and are swept around the body's own cross-sections with a small gap.
//  · Every variant builds nothing until the body mesh has loaded (c.fit); the Knight rebuilds the armour then, and
//    again whenever the body shape changes.
import * as THREE from 'three';
import { sweep, rim, span, at, ridgeFx, fxs, flareFx, surf, ring } from './fitarmour.js';

const PI = Math.PI;
const HS = F => F.head.map(s => ({ ...s, rad: null }));   // head sections as plain ellipses (helms are smooth shells, not face-shaped)
// a container on the left or right bone; right-side pieces are the left-side geometry mirrored
const side = (c, bone, sd) => { const g = c.at(bone + (sd > 0 ? 'L' : 'R')); if (sd < 0) g.scale.x = -1; return g; };
const SIDES = [1, -1];
const tube = (pts, r, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), Math.max(8, pts.length * 8), r, 6, closed);
// body landmarks (rest pose, body space, metres)
const LM = K => ({ hip: K.hipY, sh: K.shY, neck: K.headY - 0.035, elbow: K.shY - K.upArm, wrist: K.shY - K.upArm - K.wrist, knee: K.hipY - K.thigh, ankle: K.hipY - K.thigh - K.shin });
// skin regions: signed distance in metres, > 0 inside (the shells' hems sit where it crosses 0)
const band = (y, top, bot) => Math.min(top - y, y - bot);
const R = {
  torso: (top, bot) => (p, x, y) => (p === 'torso' ? band(y, top, bot) : -1),
  arm: (top, bot) => (p, x, y) => (p === 'armUp' || p === 'armLo' ? band(y, top, bot) : -1),
  hand: () => p => (p === 'hand' ? 0.03 : -1),
  leg: (top, bot) => (p, x, y) => (p === 'thigh' || p === 'shin' ? band(y, top, bot) : -1),
  foot: () => p => (p === 'foot' ? 0.03 : -1),
};
const un = (...fs) => (p, x, y, z) => Math.max(...fs.map(f => f(p, x, y, z)));

// a cloth panel hanging from the belt on a hinge; the Knight swings it with the legs (front / back)
function flapPanel(c, which, w, h, z, mat, trim, o = {}) {
  const g = new THREE.Group(); g.position.set(0, o.y ?? 0.04, z); g.userData.flap = which; c.at('hips').add(g);
  const geo = new THREE.BoxGeometry(w, h, 0.012, 8, 10, 1), p = geo.attributes.position, dz = which === 'front' ? 1 : -1;   // cloth with a thickness (a bare plane edge-on catches the rim light)
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - h / 2; p.setY(i, y); p.setZ(i, p.getZ(i) + dz * (0.0 - (x * x) * 1.1));
    if (o.taper) p.setX(i, x * (1 - o.taper * (-y / h))); }
  if (o.point) for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); if (y < -h + 0.001) p.setY(i, y - o.point * (1 - Math.abs(x) / (w / 2))); }   // pointed hem
  geo.computeVertexNormals(); c.mesh(geo, mat, g);
  if (trim) { const pts = []; for (let k = 0; k <= 8; k++) { const x = -w / 2 + w * k / 8, xx = o.taper ? x * (1 - o.taper) : x; pts.push(new THREE.Vector3(xx, -h - (o.point ? o.point * (1 - Math.abs(x) / (w / 2)) : 0) + 0.006, dz * (0.004 - xx * xx * 1.1))); }
    c.mesh(tube(pts, 0.006), trim, g); }
  return g;
}

/* ===================================================================================== shared plate pieces */

// shoulder guard on one upper arm: a domed cap and lames stepping down the outside of the arm
function pauldron(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'armUp', sd), A = at(F.armUp, -0.03), cz = (A.zf + A.zb) / 2, rx0 = A.rx + 0.028 * st.size, rz0 = (A.zf - A.zb) / 2 + 0.02 * st.size;
  const o = { clear: 0, th: 0.007, sup: 2, arc: 3.5, dir: PI / 2 - 0.15 };
  // cap: a dome over the top of the shoulder
  const cap = [0.1, 0.09, 0.072, 0.05, 0.026].map((y, i) => ring(y + 0.008 * st.size, 0.01, cz, rx0 * [0.35, 0.68, 0.88, 0.98, 1.02][i], rz0 * [0.35, 0.66, 0.86, 0.96, 1.0][i]));
  c.mesh(sweep(cap, { ...o, arc: 4.2 }), m[st.metal], g);
  c.mesh(rim(cap[cap.length - 1], { ...o, arc: 4.2 }, 0.0065), m[st.trim], g);
  for (let i = 0; i < st.lames; i++) {
    const y0 = 0.036 - i * 0.04, k = 1.0 - i * 0.05, secs = [ring(y0, 0.012, cz, rx0 * k * 0.97, rz0 * k * 0.97), ring(y0 - 0.052, 0.018, cz, rx0 * k * 1.04, rz0 * k * 1.02)];
    c.mesh(sweep(secs, o), m[st.metal], g); if (i === st.lames - 1) c.mesh(rim(secs[1], { ...o, u: 1 }, 0.005), m[st.trim], g);
  }
  if (st.fin) {   // a raised ridge over the cap, sweeping back (Sentinel)
    const pts = [[0.02, 0.095, cz + rz0 * 0.7], [0.05, 0.135, cz + 0.1 * rz0], [0.06, 0.14, cz - 0.4 * rz0], [0.045, 0.095, cz - rz0 * 0.95]].map(p => new THREE.Vector3(...p));
    const fin = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 5, false); fin.scale(0.5, 1, 1); c.mesh(fin, m[st.metal], g);
  }
}

// elbow cup with a fan on the outside
function couter(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'armLo', sd), A = at(F.armLo, 0), cz = (A.zf + A.zb) / 2 - 0.006, r = Math.max(A.rx, (A.zf - A.zb) / 2);
  const cup = [0.055, 0.025, -0.005, -0.04].map((y, i) => ring(y, 0, cz, r * [0.72, 1.02, 1.08, 0.9][i] + 0.012, r * [0.75, 1.05, 1.1, 0.9][i] + 0.012));
  c.mesh(sweep(cup, { clear: 0.004, th: 0.006, arc: 3.4, dir: PI }), m[st.metal], g);
  const fan = [ring(0.05, 0, cz, r + 0.022, r + 0.03), ring(0.0, 0, cz, r + 0.05, r + 0.045), ring(-0.05, 0, cz, r + 0.026, r + 0.03)];
  c.mesh(sweep(fan, { clear: 0, th: 0.005, arc: 1.5, dir: PI / 2 + 0.4 }), m[st.metal], g);
  c.mesh(rim(fan[1], { clear: 0, th: 0.005, arc: 1.5, dir: PI / 2 + 0.4 }, 0.0045), m[st.trim], g);
}

// knee cup with a fan on the outside
function poleyn(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'shin', sd), T = at(F.thigh, -F.K.thigh + 0.02), r = Math.max(T.rx, (T.zf - T.zb) / 2), cz = (T.zf + T.zb) / 2 + 0.006;
  const cup = [0.075, 0.035, 0.0, -0.04, -0.07].map((y, i) => ring(y, 0, cz, r * [0.8, 1.02, 1.06, 0.98, 0.82][i] + 0.01, r * [0.78, 1.02, 1.08, 1.0, 0.84][i] + 0.01));
  c.mesh(sweep(cup, { clear: 0.004, th: 0.007, arc: 2.9, dir: 0 }), m[st.metal], g);
  c.mesh(rim(cup[4], { clear: 0.004, th: 0.007, arc: 2.9, dir: 0 }, 0.006), m[st.trim], g);
  const fan = [ring(0.055, 0, cz, r + 0.022, r + 0.022), ring(0.0, 0, cz, r + 0.045, r + 0.04), ring(-0.055, 0, cz, r + 0.022, r + 0.022)];
  c.mesh(sweep(fan, { clear: 0, th: 0.005, arc: 1.3, dir: PI / 2 + 0.2 }), m[st.metal], g);
  c.mesh(rim(fan[1], { clear: 0, th: 0.005, arc: 1.3, dir: PI / 2 + 0.2 }, 0.0055), m[st.trim], g);
  if (st.spike) { const sp = new THREE.ConeGeometry(0.014, 0.06, 6); sp.rotateX(PI / 2); c.mesh(sp, m[st.metal], g, 0, 0.0, cz + r * 1.12 + 0.05); }
}

// plate shoes sized to the measured foot (the bare foot is hidden under them)
function sabaton(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'foot', sd), f = F.foot, z0 = Math.min(...f.map(s => s.zb)), z1 = Math.max(...f.map(s => s.zf)), w = Math.max(...f.map(s => s.rx)) + 0.012;
  const L = z1 - z0 + 0.03, H = 0.09, geo = new THREE.BoxGeometry(w * 2, H, L, 6, 3, 10), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {   // round it into a shoe: tapered toe, sloped instep, flat sole
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = z / L + 0.5, toe = Math.max(0, (t - 0.55) / 0.45);
    const top = y > 0 ? 1 - 0.62 * toe : 1, ax = 1 - 0.32 * toe * toe;
    p.setX(i, x * ax * (y > 0 ? 0.92 : 1)); p.setY(i, y > 0 ? y * top : y);
    const k = Math.abs(x) / w; p.setY(i, p.getY(i) - (y > 0 ? 0.012 * k * k : 0));
  }
  geo.translate(0, -0.078 + H / 2, (z0 + z1) / 2 + 0.005); geo.computeVertexNormals(); c.mesh(geo, m.dark, g);
  for (let k = 0; k < 3; k++) {   // lames over the instep
    const zz = z0 + (z1 - z0) * (0.52 + k * 0.11), t = (zz - (z0 + z1) / 2 - 0.005) / L + 0.5, toe = Math.max(0, (t - 0.55) / 0.45), yy = -0.078 + H * (1 - 0.62 * toe) + 0.002, ww = w * (1 - 0.32 * toe * toe) * 0.95;
    const pts = []; for (let a = 0; a <= 8; a++) { const q = -1 + 2 * a / 8; pts.push(new THREE.Vector3(q * ww, yy - 0.03 * q * q - 0.02 * (q * q) ** 2, zz)); }
    c.mesh(tube(pts, 0.0045), m[st.trim], g);
  }
}

/* ===================================================================================== plate sets */

const VANGUARD = { metal: 'iron', trim: 'trim', under: 'cloth', sup: 2.3, ridge: 0.016, lames: 3, size: 1 };
const SENTINEL = { metal: 'dark', trim: 'iron', under: 'mail', sup: 2.7, ridge: 0.009, lames: 2, size: 1.25, fin: true, ember: true, spike: true };

function plateBody(c, st) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso'), M = m[st.metal], Tr = m[st.trim];
  c.shell(un(R.torso(L.neck - 0.02, K.hipY - 0.1), R.arm(K.shY + 0.3, K.shY - 0.11)), st.under === 'mail' ? 0.007 : 0.011, m[st.under], { uvK: st.under === 'mail' ? 1 : 1.4 });
  // breastplate and backplate (open under the arms, where the gambeson / mail shows), ridged down the middle
  const B = span(F.torso, 0.1, 0.445, 12, 2), cl = u => 0.026 + 0.008 * Math.sin(u * PI);
  const front = { clear: cl, th: 0.008, sup: st.sup, arc: 2.5, dir: 0, fx: ridgeFx(st.ridge, 0.6, 0.0, 1.0) }, back = { clear: cl, th: 0.008, sup: st.sup, arc: 2.3, dir: PI };
  c.mesh(sweep(B, front), M, t); c.mesh(sweep(B, back), M, t);
  for (const o of [front, back]) c.mesh(rim(B[B.length - 1], { ...o, u: 1 }, 0.0055), Tr, t);
  // plackart: a second plate over the belly, rising to a point
  const Pk = span(F.torso, 0.05, 0.2, 6, 1), pk = { clear: u => 0.036 + 0.004 * u, th: 0.007, sup: st.sup, arc: 2.2, dir: 0, fx: fxs(ridgeFx(st.ridge * 0.8, 0.6), (p, u, a) => { const d = Math.abs(a); p.y += 0.0 - (u > 0.6 ? (u - 0.6) * 0.25 * Math.min(1, d / 0.9) : 0); }) };
  c.mesh(sweep(Pk, pk), M, t); c.mesh(rim(Pk[0], { ...pk, u: 0 }, 0.006), Tr, t);
  // faulds (front) and culet (back): lames stepping out over the hips
  const W = at(F.torso, 0.02);
  for (let i = 0; i < st.lames; i++) {
    const y0 = 0.07 - i * 0.05, secs = [{ ...W, y: y0 }, { ...W, y: y0 - 0.068 }], cli = u => 0.03 + i * 0.011 + u * 0.022;
    for (const [arc, dir] of [[2.7, 0], [2.3, PI]]) { const o = { clear: cli, th: 0.007, sup: st.sup, arc, dir }; c.mesh(sweep(secs, o), M, t); if (i === st.lames - 1) c.mesh(rim(secs[1], { ...o, u: 1 }, 0.005), Tr, t); }
  }
  // gorget: two lames round the base of the neck
  for (const [y0, y1, cl2] of [[0.548, 0.6, 0.03], [0.592, 0.64, 0.022]]) {
    const secs = span(F.neck, y0, y1, 4, 1), o = { clear: cl2, th: 0.007, sup: 2.1 };
    c.mesh(sweep(secs, o), M, t); if (y0 > 0.58) c.mesh(rim(secs[secs.length - 1], { ...o, u: 1 }, 0.0045), Tr, t);
  }
  for (const sd of SIDES) pauldron(c, sd, st);
  // tabard (Vanguard) / mail skirt (Sentinel) on hinges
  const hw = W.rx, zf = W.zf + 0.06 + st.lames * 0.012, zb = W.zb - 0.05 - st.lames * 0.012;
  if (st.under === 'mail') { flapPanel(c, 'front', hw * 0.8, 0.46, zf, m.leather, M, { taper: 0.2, point: 0.07 }); flapPanel(c, 'back', hw * 1.0, 0.5, zb, m.leather, M, { taper: 0.15, point: 0.07 }); }
  else { flapPanel(c, 'front', hw * 0.95, 0.5, zf, m.cloth, Tr, { point: 0.05, taper: 0.1 }); flapPanel(c, 'back', hw * 1.1, 0.52, zb, m.cloth, Tr, { point: 0.05, taper: 0.1 }); }
  if (st.ember) {   // cracks of inner fire across the breastplate
    for (const path of [[[0.12, -0.35], [0.3, -0.18], [0.42, -0.26], [0.6, -0.05], [0.78, -0.12], [0.95, 0.02]], [[0.42, -0.26], [0.5, -0.5], [0.62, -0.62]], [[0.6, -0.05], [0.66, 0.22], [0.8, 0.35]]])
      c.mesh(tube(path.map(([u, a]) => surf(B, front, u, a, 0.0012)), 0.0042), m.ember, t);
  }
}

function plateArms(c, st) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), M = m[st.metal], Tr = m[st.trim];
  c.shell(R.arm(K.shY + 0.3, L.wrist + 0.012), st.under === 'mail' ? 0.0065 : 0.009, m[st.under], { uvK: 1.4 });
  c.shell(R.hand(), 0.0045, m.leather);
  for (const sd of SIDES) {
    const up = side(c, 'armUp', sd), lo = side(c, 'armLo', sd);
    // rerebrace round the upper arm
    const U = span(F.armUp, -0.1, -0.265, 6, 1), uo = { clear: 0.024, th: 0.007, sup: 2.1 };
    c.mesh(sweep(U, uo), M, up);
    couter(c, sd, st);
    // vambrace, ridged along the outside, ending in a flared cuff over the glove
    const Lo = span(F.armLo, -0.065, -0.228, 8, 1), lo2 = { clear: 0.021, th: 0.007, sup: 2.1, fx: ridgeFx(0.008, 0.7, 0, 1, PI / 2) };
    c.mesh(sweep(Lo, lo2), M, lo);
    const Cf = [at(F.armLo, -0.222), at(F.armLo, -0.25), at(F.armLo, -0.278)], co = { clear: u => 0.024 + 0.026 * u * u, th: 0.006, sup: 2.1 };
    c.mesh(sweep(Cf, co), M, lo); c.mesh(rim(Cf[2], { ...co, u: 1 }, 0.0045), Tr, lo);
    if (st.ember) c.mesh(tube([0.2, 0.5, 0.8].map(u => surf(Lo, lo2, u, PI / 2 + 0.25 * Math.sin(u * 9), 0.0012)), 0.0036), m.ember, lo);
    // lames over the back of the hand
    for (let k = 0; k < 3; k++) { const y0 = -0.29 - k * 0.032, secs = [at(F.hand, y0), at(F.hand, y0 - 0.038)], o = { clear: 0.011, th: 0.005, arc: 1.9, dir: PI / 2 - 0.25 }; c.mesh(sweep(secs, o), M, lo); }
  }
}

function plateLegs(c, st) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), M = m[st.metal], Tr = m[st.trim];
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle + 0.03)), st.under === 'mail' ? 0.0065 : 0.009, m[st.under], { uvK: 1.4 });
  for (const sd of SIDES) {
    const th = side(c, 'thigh', sd), sh = side(c, 'shin', sd);
    const T = span(F.thigh, -0.07, -0.385, 9, 2), to = { clear: 0.025, th: 0.007, sup: 2.1, arc: 3.6, dir: 0.15, fx: ridgeFx(st.ridge * 0.8, 0.5) };
    c.mesh(sweep(T, to), M, th); c.mesh(rim(T[T.length - 1], { ...to, u: 1 }, 0.0045), Tr, th);
    poleyn(c, sd, st);
    const S = span(F.shin, -0.075, -0.405, 10, 2), so = { clear: 0.022, th: 0.007, sup: 2.1, fx: ridgeFx(st.ridge * 0.7, 0.55) };
    c.mesh(sweep(S, so), M, sh); c.mesh(rim(S[0], { ...so, u: 0 }, 0.0045), Tr, sh);
    if (st.ember) c.mesh(tube([0.15, 0.4, 0.6, 0.85].map((u, i) => surf(S, so, u, 0.15 * (i % 2 ? 1 : -1), 0.0012)), 0.0036), m.ember, sh);
    sabaton(c, sd, st);
  }
}

/* ===================================================================================== helmets */

// head sections for a helm: the measured head from y0 up to the brow, then a dome over the crown
function helmSecs(F, y0, yBrow, clear, n = 7) {
  const H = F.head.map(s => ({ ...s, rad: null })), top = F.HM.C.y + F.HM.RY + 0.012, base = span(H, y0, yBrow, n, 2), b = base[base.length - 1], cz = (b.zf + b.zb) / 2, hz = (b.zf - b.zb) / 2;
  const dome = [1, 2, 3, 4, 5].map(k => { const ph = k / 5 * PI / 2, cph = Math.cos(ph), y = yBrow + (top - yBrow + clear) * Math.sin(ph);
    return { y, cx: 0, rx: Math.max(0.001, (b.rx + clear) * cph - clear), zf: cz + (hz + clear) * cph - clear, zb: cz - (hz + clear) * cph + clear }; });
  return { base, dome, all: [...base, ...dome] };
}

function vanguardHelm(c) {
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y, CL = 0.02;
  const { base, all } = helmSecs(F, 0.0, ey + 0.035, CL);
  const yb = base[base.length - 1].y;
  // skull: closed over the crown, open at the face below the brow
  const crown = all.filter(s => s.y >= ey + 0.03);
  c.mesh(sweep(crown, { clear: CL, th: 0.008, sup: 2.1, seg: 40 }), m.iron, h);
  c.mesh(sweep(base, { clear: CL, th: 0.008, sup: 2.1, arc: 2 * PI - 2.3, dir: PI }), m.iron, h);
  c.mesh(rim(base[0], { clear: CL, th: 0.008, sup: 2.1, arc: 2 * PI - 2.3, dir: PI }, 0.0065), m.trim, h);
  // a dark liner behind the eye slit (the face is hidden under a closed helm)
  const ln = span(HS(F), ey - 0.04, ey + 0.04, 3, 1), lo = { clear: 0.008, th: 0.004, arc: 2.4, dir: 0 };
  c.mesh(sweep(ln, lo), m.dark, h);
  for (const sd of SIDES) { const p = surf(ln, lo, 0.55, sd * 0.3, 0.002); c.mesh(new THREE.SphereGeometry(0.008, 10, 8), m.eye, h, p.x, p.y, p.z); }
  // visor: from the chin to just under the eyes, drawn to a sparrow-beak point
  const vis = span(HS(F), -0.005, ey - 0.012, 6, 2), vo = { clear: CL + 0.006, th: 0.008, sup: 2.1, arc: 2.5, dir: 0, fx: ridgeFx(0.03, 0.85, 0, 1.05) };
  c.mesh(sweep(vis, vo), m.iron, h); c.mesh(rim(vis[vis.length - 1], { ...vo, u: 1 }, 0.005), m.trim, h);
  // breaths: rows of slots on both cheeks
  for (const sd of SIDES) for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) {
    const p = surf(vis, vo, 0.25 + r * 0.17, sd * (0.42 + k * 0.17), -0.002), b = new THREE.BoxGeometry(0.02, 0.006, 0.012); b.rotateY(Math.atan2(p.x, p.z)); b.translate(p.x, p.y, p.z); c.mesh(b, m.dark, h);
  }
  // brow plate over the slit
  const bw = span(HS(F), ey + 0.016, ey + 0.05, 3, 1), bo = { clear: CL + 0.008, th: 0.008, sup: 2.1, arc: 2.7, dir: 0, fx: ridgeFx(0.012, 0.8) };
  c.mesh(sweep(bw, bo), m.iron, h); c.mesh(rim(bw[0], { ...bo, u: 0 }, 0.0055), m.trim, h);
  // crown ridge and a crest of horsehair sweeping back
  const top = HM.C.y + HM.RY + CL + 0.012, zc = (base[base.length - 1].zf + base[base.length - 1].zb) / 2;
  c.mesh(tube([[0, ey + 0.07, base[base.length - 1].zf + CL - 0.005], [0, top - 0.01, zc + 0.04], [0, top, zc - 0.03], [0, ey + 0.08, base[base.length - 1].zb - CL + 0.005]].map(p => new THREE.Vector3(...p)), 0.008), m.trim, h);
  const strands = []; for (let i = 0; i < 9; i++) { const t = i / 8, z0 = zc + 0.07 - t * 0.15, y0 = top - Math.abs(t - 0.45) * 0.03;
    const g = tube([[0, y0, z0], [0, y0 + 0.06 - t * 0.02, z0 - 0.05], [0, y0 + 0.04 - t * 0.05, z0 - 0.14], [0, y0 - 0.05 - t * 0.1, z0 - 0.22]].map(p => new THREE.Vector3(...p)), 0.014 - t * 0.004); g.scale(0.5, 1, 1); strands.push(g); }
  for (const g of strands) c.mesh(g, m.cloth, h);
}

function sentinelHelm(c) {
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y, CL = 0.026;
  // a closed bucket: the head's widest section carried straight up, a shallow dome on top
  const H = span(HS(F), -0.005, ey + 0.09, 6, 2), wide = H.reduce((a, s) => ({ rx: Math.max(a.rx, s.rx), zf: Math.max(a.zf, s.zf), zb: Math.min(a.zb, s.zb) }), { rx: 0, zf: -1, zb: 1 });
  const top = HM.C.y + HM.RY + 0.01, secs = [-0.01, 0.06, ey, ey + 0.08, top - 0.02].map((y, i) => ({ y, cx: 0, rx: wide.rx * [0.94, 0.99, 1, 0.99, 0.95][i], zf: wide.zf * [0.95, 1, 1, 0.98, 0.93][i], zb: wide.zb * [0.97, 1, 1, 1, 0.95][i] }));
  const o = { clear: CL, th: 0.009, sup: 3.2, seg: 40 };
  c.mesh(sweep(secs, o), m.dark, h);
  const capS = secs[secs.length - 1], cz = (capS.zf + capS.zb) / 2, hz = (capS.zf - capS.zb) / 2;
  const dome = [0, 1, 2, 3].map(k => { const ph = k / 3 * PI / 2, cp = Math.cos(ph); return { y: capS.y + 0.035 * Math.sin(ph), cx: 0, rx: Math.max(0.001, (capS.rx + CL) * cp - CL), zf: cz + (hz + CL) * cp - CL, zb: cz - (hz + CL) * cp + CL }; });
  c.mesh(sweep(dome, { ...o, sup: 3 }), m.dark, h);
  c.mesh(rim(secs[0], { ...o, u: 0 }, 0.008), m.iron, h); c.mesh(rim(capS, { ...o, u: 1 }, 0.007), m.iron, h);
  // cross visor (dark slots), glowing eyes, an ember stripe up the brow, breaths
  const fz = wide.zf + CL + 0.009;
  c.mesh(new THREE.BoxGeometry(0.16, 0.022, 0.03), m.dark, h, 0, ey + 0.004, fz - 0.008);
  c.mesh(new THREE.BoxGeometry(0.024, 0.1, 0.03), m.dark, h, 0, ey - 0.045, fz - 0.008);
  c.mesh(new THREE.BoxGeometry(0.18, 0.016, 0.02), m.iron, h, 0, ey + 0.026, fz);
  for (const e of HM.eyes) c.mesh(new THREE.SphereGeometry(0.011, 10, 8), m.eye, h, e.x * 1.1, ey + 0.004, fz + 0.004);
  c.mesh(new THREE.BoxGeometry(0.012, 0.08, 0.01), m.ember, h, 0, ey + 0.08, fz - 0.002).rotation.x = -0.15;
  for (const sd of SIDES) for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) c.mesh(new THREE.SphereGeometry(0.0065, 6, 4), m.ember, h, sd * (0.05 + k * 0.022), ey - 0.06 + r * 0.022, fz - 0.006 - k * 0.006);
  c.mesh(new THREE.BoxGeometry(0.02, 0.024, (wide.zf - wide.zb) + CL * 2), m.iron, h, 0, top + 0.03, (wide.zf + wide.zb) / 2);   // crown ridge
}

function cowl(c) {
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y, CL = 0.034;
  const { base, all } = helmSecs(F, 0.0, ey + 0.06, CL, 7);
  const crown = all.filter(s => s.y >= ey + 0.055);
  // hood: closed over the crown with a soft peak at the back, an oval opening round the face
  c.mesh(sweep(crown, { clear: CL, th: 0.006, sup: 2, seg: 40, fx: (p, u) => { p.z -= 0.035 * u * u; p.y += 0.01 * u; } }), m.cloth, h);
  c.mesh(sweep(base, { clear: u => CL + 0.01 * (1 - u), th: 0.006, sup: 2, arc: 2 * PI - 2.0, dir: PI }), m.cloth, h);
  c.mesh(rim(base[base.length - 1], { clear: CL, th: 0.006, arc: 2 * PI - 2.0, dir: PI, u: 1 }, 0.007), m.cloth, h);
  // face wrap over the nose and mouth
  const mask = span(HS(F), 0.0, HM.C.y + HM.noseY + 0.02, 4, 1), mo = { clear: 0.009, th: 0.004, arc: 2.9, dir: 0 };
  c.mesh(sweep(mask, mo), m.leather, h); c.mesh(rim(mask[mask.length - 1], { ...mo, u: 1 }, 0.004), m.leather, h);
  // drape round the neck and onto the shoulders (rides on the chest, not the head)
  const t = c.at('torso'), N = span(F.neck, 0.6, 0.5, 5, 1), no = { clear: u => 0.03 + 0.03 * u, th: 0.006, sup: 2, fx: (p, u) => { p.y -= 0.02 * u; } };
  c.mesh(sweep(N, no), m.cloth, t); c.mesh(rim(N[N.length - 1], { ...no, u: 1 }, 0.006), m.cloth, t);
}

/* ===================================================================================== Wanderer (leather and cloth) */

function jerkin(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso');
  c.shell(un(R.torso(L.neck - 0.015, K.hipY - 0.12), R.arm(K.shY + 0.3, K.shY - 0.13)), 0.006, m.cloth, { uvK: 1.6 });   // tunic
  c.shell(R.torso(K.shY - 0.03, K.hipY - 0.02), 0.014, m.leather, { ramp: 0.006 });                                          // leather jerkin
  // belt and buckle
  const W = span(F.torso, 0.045, 0.1, 3, 0), wo = { clear: 0.02, th: 0.007, sup: 2.2 };
  c.mesh(sweep(W, wo), m.leather, t); const bk = surf(W, wo, 0.5, 0, 0.002); c.mesh(new THREE.BoxGeometry(0.05, 0.045, 0.012), m.trim, t, bk.x, bk.y, bk.z);
  // a strap across the chest, shoulder to hip, with a pouch on the back
  const C = span(F.torso, 0.08, 0.5, 10, 2), co = { clear: 0.02, th: 0.0, sup: 2.1 };
  c.mesh(tube([[0.95, 0.42], [0.78, 0.22], [0.55, 0.02], [0.32, -0.2], [0.12, -0.42]].map(([u, a]) => surf(C, co, u, a, 0.002)), 0.008), m.leather, t);
  c.mesh(tube([[0.95, 0.42], [0.85, PI - 0.6], [0.55, PI - 0.1], [0.3, PI + 0.4], [0.12, PI + 0.6]].map(([u, a]) => surf(C, co, u, a, 0.002)), 0.008), m.leather, t);
  const pp = surf(C, co, 0.25, PI + 0.3, 0.02); c.mesh(new THREE.BoxGeometry(0.09, 0.07, 0.04), m.leather, t, pp.x, pp.y, pp.z);
  // tunic skirt front and back
  const hw = at(F.torso, 0.02);
  flapPanel(c, 'front', hw.rx * 1.1, 0.34, hw.zf + 0.03, m.cloth, m.leather, { taper: -0.1 }); flapPanel(c, 'back', hw.rx * 1.3, 0.36, hw.zb - 0.03, m.cloth, m.leather, { taper: -0.1 });
}
function bracers(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(R.arm(K.shY + 0.3, L.wrist + 0.01), 0.006, m.cloth, { uvK: 1.6 });
  c.shell(R.hand(), 0.004, m.cloth, { uvK: 2 });
  for (const sd of SIDES) {
    const lo = side(c, 'armLo', sd), Lo = span(F.armLo, -0.1, -0.262, 7, 1), o = { clear: 0.014, th: 0.008, sup: 2.1 };
    c.mesh(sweep(Lo, o), m.leather, lo); c.mesh(rim(Lo[0], { ...o, u: 0 }, 0.005), m.leather, lo); c.mesh(rim(Lo[Lo.length - 1], { ...o, u: 1 }, 0.005), m.leather, lo);
    for (let k = 0; k < 4; k++) { const p = surf(Lo, o, 0.15 + k * 0.23, -PI / 2, 0.002); c.mesh(new THREE.SphereGeometry(0.006, 6, 4), m.trim, lo, p.x, p.y, p.z); }   // lacing studs (inside)
  }
}
function riders(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle)), 0.006, m.underDark || m.leather, { uvK: 1.6 });   // trousers
  c.shell(un(R.leg(L.knee - 0.09, L.ankle - 0.3), R.foot()), 0.012, m.leather, { ramp: 0.006 });                // tall boots
  for (const sd of SIDES) {
    const sh = side(c, 'shin', sd), top = [at(F.shin, -0.085), at(F.shin, -0.125)], o = { clear: u => 0.018 + 0.008 * (1 - u), th: 0.006, sup: 2 };
    c.mesh(sweep(top, o), m.leather, sh); c.mesh(rim(top[0], { ...o, u: 0 }, 0.006), m.leather, sh);   // folded boot cuff
    const T = at(F.thigh, -F.K.thigh + 0.02), r = Math.max(T.rx, (T.zf - T.zb) / 2), cz = (T.zf + T.zb) / 2;
    const pad = [0.05, 0.0, -0.05].map((y, i) => ring(y, 0, cz, r * [0.85, 1.05, 0.85][i] + 0.012, r * [0.85, 1.08, 0.88][i] + 0.012));
    c.mesh(sweep(pad, { clear: 0.004, th: 0.008, arc: 2.2, dir: 0 }), m.leather, sh);   // knee pad
  }
}

/* ===================================================================================== the variants */

export const FIT_HEAD = {
  vanguard: { name: 'Vanguard Helm', covers: ['head'], build: vanguardHelm },
  sentinel: { name: 'Sentinel Great Helm', covers: ['head'], build: sentinelHelm },
  cowl: { name: 'Wanderer Cowl', covers: [], build: cowl },
};
export const FIT_BODY = {
  vanguard: { name: 'Vanguard Plate', cape: true, covers: [], build: c => plateBody(c, VANGUARD) },
  sentinel: { name: 'Sentinel Plate', cape: true, covers: [], build: c => plateBody(c, SENTINEL) },
  jerkin: { name: 'Wanderer Jerkin', covers: [], build: jerkin },
};
export const FIT_ARMS = {
  vanguard: { name: 'Vanguard Gauntlets', covers: [], build: c => plateArms(c, VANGUARD) },
  sentinel: { name: 'Sentinel Gauntlets', covers: [], build: c => plateArms(c, SENTINEL) },
  bracers: { name: 'Wanderer Bracers', covers: [], build: bracers },
};
export const FIT_LEGS = {
  vanguard: { name: 'Vanguard Greaves', covers: ['foot'], build: c => plateLegs(c, VANGUARD) },
  sentinel: { name: 'Sentinel Greaves', covers: ['foot'], build: c => plateLegs(c, SENTINEL) },
  riders: { name: 'Wanderer Boots', covers: [], build: riders },
};
// saved characters from before the fitted sets: old piece → the closest new one
export const LEGACY = {
  head: { armet: 'vanguard', garuda: 'vanguard', ashhelm: 'sentinel', warden: 'sentinel', hood: 'cowl', kula: 'cowl' },
  body: { cuirass: 'vanguard', knight: 'vanguard', kavach: 'vanguard', ashplate: 'sentinel', mantle: 'jerkin', ascetic: 'jerkin' },
  arms: { knightarms: 'vanguard', gauntlet: 'vanguard', dastana: 'vanguard', ashgauntlets: 'sentinel', wraps: 'bracers' },
  legs: { knightlegs: 'vanguard', plate: 'vanguard', tassets: 'vanguard', ashgreaves: 'sentinel', trousers: 'riders' },
};
