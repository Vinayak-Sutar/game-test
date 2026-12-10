// Fitted armour sets, built around the measured body (fitarmour.js).
//
// Eight original sets, light to heavy (see the light and medium section for Drifter, Duelist, Outrider and Brigand). Avowed, Elden Ring and God of War were references for quality and feel only (strong silhouettes,
// layered build-up, material contrast, restrained trim, wear):
//  · Bastion: heavy knight plate. Sallet with a bevor, a big left pauldron with a raised neck guard, a fluted
//    breastplate over a gambeson and mail, a half-cape over the left shoulder, a cloth tabard.
//  · Magister: battle-mage. A long coat open at the front with split tails, plated shoulders and bracers, a sash with
//    a book and a focus charm, a hood with a circlet. Inlaid marks glow with the attuned element.
//  · Pathfinder: ranger. Layered leather, a fur mantle, a quiver strap and pouches, arm and shin wraps, a hood with a
//    face scarf whose ends trail behind.
//  · Revenant: dark warrior. Blackened plate with worn-bright edges, a crowned and horned helm, a tall jagged collar,
//    spiked couters and knees, torn cloth and a tattered cape (the Embered body adds glowing seams).
//
// How a set is built:
//  · Under layers (gambeson, mail, trousers, boots, gloves) follow the skin and bend with it (c.shell).
//  · Plates are rigid, ride on the bones, and are swept around the body's own cross-sections with a small gap. Plate
//    edges are rolled and worn bright (m.edge); gilt is kept for a few rivets and buckles.
//  · Cloth that should move (tabards, half-cape, coat tails, scarf ends, torn skirts) is a simulated strip (c.cloth,
//    cloth.js); fur is shell fur (furShells).
//  · Every variant builds nothing until the body mesh has loaded (c.fit); the Knight rebuilds the armour then, and
//    again whenever the body shape changes.
import * as THREE from 'three';
import { sweep, rim, span, at, ridgeFx, fxs, flareFx, surf, ring, furShells } from './fitarmour.js';

const PI = Math.PI;
const BLK = new THREE.MeshBasicMaterial({ color: '#050406' });   // the dark behind a closed visor
const HS = F => F.head.map(s => ({ ...s, rad: null }));   // head sections as plain ellipses (helms are smooth shells, not face-shaped)
// a container on the left or right bone; right-side pieces are the left-side geometry mirrored
const side = (c, bone, sd) => { const g = c.at(bone + (sd > 0 ? 'L' : 'R')); if (sd < 0) g.scale.x = -1; return g; };
const SIDES = [1, -1];
const V3 = a => new THREE.Vector3(...a);
const tube = (pts, r, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V3(p)), closed), Math.max(8, pts.length * 8), r, 6, closed);
// a tube that tapers from r0 to r1 (horns, spikes, crown tines)
function taper(pts, r0, r1, seg = 14, rad = 7) {
  const cur = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V3(p))), g = new THREE.TubeGeometry(cur, seg, 1, rad, false), p = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { cur.getPointAt(i / seg, c); const k = r0 + (r1 - r0) * i / seg; for (let j = 0; j <= rad; j++) { const v = i * (rad + 1) + j; p.setXYZ(v, c.x + (p.getX(v) - c.x) * k, c.y + (p.getY(v) - c.y) * k, c.z + (p.getZ(v) - c.z) * k); } }
  g.computeVertexNormals(); return g;
}
const dot = (c, g, p, r, mat) => c.mesh(new THREE.SphereGeometry(r, 7, 5), mat, g, p.x, p.y, p.z);
// a box turned to face outward at angle a round the body (buckles, pouches, plaques)
const facing = (w, h, d, p, a) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateY(a); b.translate(p.x, p.y, p.z); return b; };
// a plate: the sweep plus rolled edges at the chosen ends (0 = first section, 1 = last)
function plate(c, g, secs, o, mat, edge, ends = [1], r = 0.0045) { c.mesh(sweep(secs, o), mat, g); for (const u of ends) c.mesh(rim(secs[u ? secs.length - 1 : 0], { ...o, u }, r), edge, g); }
// the two open sides of an arc plate, edged
function sideEdges(c, g, secs, o, edge, r = 0.004) {
  for (const s of [-1, 1]) { const a = (o.dir ?? 0) + s * ((o.arc ?? 2 * PI) / 2 - 0.004), pts = []; for (let i = 0; i <= 8; i++) pts.push(surf(secs, o, i / 8, a, -(o.th ?? 0.008) / 2)); c.mesh(tube(pts, r), edge, g); }
}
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
// a point round the waist (hips-bone space) at angle a, `cl` off the body
const waistPt = (F, y, a, cl) => surf(span(F.torso, y - 0.01, y + 0.01, 2, 0), { clear: cl, th: 0 }, 0.5, a);
// a cloth strip hanging from the waist between angles a0 and a1 (n points along the top)
function waistStrip(c, F, a0, a1, n, o) {
  const top = []; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / (n - 1), p = waistPt(F, o.y ?? 0.03, a, o.cl ?? 0.05); top.push([p.x, p.y, p.z]); }
  const am = (a0 + a1) / 2, out = o.out ?? 0.2;
  return c.cloth('hips', { rows: 8, pin: 2, drop: [Math.sin(am) * out, -1, Math.cos(am) * out], pad: 0.03, ...o, top });
}

/* ===================================================================================== shared plate pieces */

// shoulder guard: a domed cap and lames stepping down the outside of the arm.
// st: { metal, edge, size, lames, flare (lames widen as they go down), haute (a raised guard at the neck side), spikes, rivet }
function pauldron(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'armUp', sd), A = at(F.armUp, -0.03), cz = (A.zf + A.zb) / 2, sz = st.size || 1, hk = 1 + 0.35 * (sz - 1);
  const rx0 = A.rx + 0.028 * sz, rz0 = (A.zf - A.zb) / 2 + 0.022 * sz, M = m[st.metal], E = m[st.edge || 'edge'];
  const o = { clear: 0, th: 0.008, sup: 2.1, arc: 3.5 + 0.35 * (sz - 1), dir: PI / 2 - 0.15 };
  const cap = [0.1, 0.09, 0.072, 0.05, 0.026].map((y, i) => ring(y * hk + 0.008 * sz, 0.01, cz, rx0 * [0.35, 0.68, 0.88, 0.98, 1.02][i], rz0 * [0.35, 0.66, 0.86, 0.96, 1.0][i]));
  c.mesh(sweep(cap, { ...o, arc: 4.2 }), M, g); c.mesh(rim(cap[cap.length - 1], { ...o, arc: 4.2 }, 0.006), E, g);
  let last = null;
  for (let i = 0; i < st.lames; i++) {
    const y0 = (0.036 - i * 0.038) * hk, k = 1 + i * (st.flare ?? -0.05), secs = [ring(y0, 0.012, cz, rx0 * k * 0.97, rz0 * k * 0.97), ring(y0 - 0.05 * hk, 0.018, cz, rx0 * k * 1.05, rz0 * k * 1.03)];
    c.mesh(sweep(secs, o), M, g); c.mesh(rim(secs[1], { ...o, u: 1 }, 0.0042), E, g); last = secs[1];
    if (st.rivet) dot(c, g, surf(secs, o, 0.4, PI / 2 - 0.15, 0.002), 0.0055, m.trim);
  }
  const capTop = cap[0].y;
  if (st.haute) {   // a curved guard standing up off the cap on the neck side
    const hs = [ring(capTop - 0.035, 0.01, cz, rx0 * 0.86, rz0 * 0.95), ring(capTop + 0.035 * sz, 0.0, cz, rx0 * 0.92, rz0 * 1.05)], ho = { clear: 0, th: 0.007, sup: 2, arc: 2.0, dir: -PI / 2 };
    plate(c, g, hs, ho, M, E, [1], 0.005);
  }
  if (st.spikes) for (const [a, y, len, lean] of st.spikes) {   // swept-back spikes off the cap
    const b = surf(cap, { ...o, arc: 4.2 }, y, a, -0.004), out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const tip = b.clone().addScaledVector(out, len * 0.55).add(new THREE.Vector3(0, len * 0.7, -len * lean));
    const mid = b.clone().lerp(tip, 0.5).addScaledVector(out, len * 0.12);
    c.mesh(taper([b, mid, tip], 0.016 * sz, 0.0015), M, g);
  }
  return { g, cap, last, rx0, rz0, cz };
}

// elbow cup with a fan on the outside (spike: a blade pointing back off the elbow)
function couter(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'armLo', sd), A = at(F.armLo, 0), cz = (A.zf + A.zb) / 2 - 0.006, r = Math.max(A.rx, (A.zf - A.zb) / 2), M = m[st.metal], E = m[st.edge || 'edge'];
  const cup = [0.055, 0.025, -0.005, -0.04].map((y, i) => ring(y, 0, cz, r * [0.72, 1.02, 1.08, 0.9][i] + 0.012, r * [0.75, 1.05, 1.1, 0.9][i] + 0.012));
  plate(c, g, cup, { clear: 0.004, th: 0.006, arc: 3.4, dir: PI }, M, E, [0, 3], 0.004);
  const fan = [ring(0.05, 0, cz, r + 0.022, r + 0.03), ring(0.0, 0, cz, r + 0.05, r + 0.045), ring(-0.05, 0, cz, r + 0.026, r + 0.03)];
  c.mesh(sweep(fan, { clear: 0, th: 0.005, arc: 1.5, dir: PI / 2 + 0.4 }), M, g);
  c.mesh(rim(fan[1], { clear: 0, th: 0.005, arc: 1.5, dir: PI / 2 + 0.4 }, 0.0045), E, g);
  if (st.spike) c.mesh(taper([[0, 0.0, cz - r - 0.02], [0, 0.03, cz - r - 0.07], [0, 0.07, cz - r - 0.13]], 0.02, 0.0015), M, g);
}

// knee cup with a fan on the outside (spike: forward)
function poleyn(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'shin', sd), T = at(F.thigh, -F.K.thigh + 0.02), r = Math.max(T.rx, (T.zf - T.zb) / 2), cz = (T.zf + T.zb) / 2 + 0.006, M = m[st.metal], E = m[st.edge || 'edge'];
  const cup = [0.075, 0.035, 0.0, -0.04, -0.07].map((y, i) => ring(y, 0, cz, r * [0.8, 1.02, 1.06, 0.98, 0.82][i] + 0.01, r * [0.78, 1.02, 1.08, 1.0, 0.84][i] + 0.01));
  plate(c, g, cup, { clear: 0.004, th: 0.007, arc: 2.9, dir: 0 }, M, E, [0, 4], 0.0055);
  if (st.fan !== false) {
    const fan = [ring(0.055, 0, cz, r + 0.022, r + 0.022), ring(0.0, 0, cz, r + 0.045, r + 0.04), ring(-0.055, 0, cz, r + 0.022, r + 0.022)];
    c.mesh(sweep(fan, { clear: 0, th: 0.005, arc: 1.3, dir: PI / 2 + 0.2 }), M, g);
    c.mesh(rim(fan[1], { clear: 0, th: 0.005, arc: 1.3, dir: PI / 2 + 0.2 }, 0.005), E, g);
  }
  if (st.spike) c.mesh(taper([[0, 0.0, cz + r + 0.012], [0, 0.012, cz + r + 0.05], [0, 0.035, cz + r + 0.085]], 0.016, 0.0015), M, g);
}

// plate shoes sized to the measured foot (the bare foot is hidden under them); toe: a pointed extension
function sabaton(c, sd, st) {
  const F = c.fit, m = c.m, g = side(c, 'foot', sd), f = F.foot, z0 = Math.min(...f.map(s => s.zb)), z1 = Math.max(...f.map(s => s.zf)) + (st.toe || 0), w = Math.max(...f.map(s => s.rx)) + 0.012;
  const L = z1 - z0 + 0.03, H = 0.09, geo = new THREE.BoxGeometry(w * 2, H, L, 6, 3, 10), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {   // round it into a shoe: tapered toe, sloped instep, flat sole
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = z / L + 0.5, toe = Math.max(0, (t - 0.55) / 0.45);
    const top = y > 0 ? 1 - 0.62 * toe : 1, ax = 1 - (st.toe ? 0.6 : 0.32) * toe * toe;
    p.setX(i, x * ax * (y > 0 ? 0.92 : 1)); p.setY(i, y > 0 ? y * top : y);
    const k = Math.abs(x) / w; p.setY(i, p.getY(i) - (y > 0 ? 0.012 * k * k : 0));
  }
  geo.translate(0, -0.078 + H / 2, (z0 + z1) / 2 + 0.005); geo.computeVertexNormals(); c.mesh(geo, m[st.metal], g);
  for (let k = 0; k < 3; k++) {   // lames over the instep
    const zz = z0 + (z1 - z0) * (0.5 + k * 0.1), t = (zz - (z0 + z1) / 2 - 0.005) / L + 0.5, toe = Math.max(0, (t - 0.55) / 0.45), yy = -0.078 + H * (1 - 0.62 * toe) + 0.002, ww = w * (1 - 0.32 * toe * toe) * 0.95;
    const pts = []; for (let a = 0; a <= 8; a++) { const q = -1 + 2 * a / 8; pts.push(V3([q * ww, yy - 0.03 * q * q - 0.02 * (q * q) ** 2, zz])); }
    c.mesh(tube(pts, 0.0045), m[st.edge || 'edge'], g);
  }
}

// gauntlet: lames over the back of the hand and a knuckle plate (knuckles: small spikes on it)
function gauntletHand(c, sd, st) {
  const F = c.fit, m = c.m, lo = side(c, 'armLo', sd), M = m[st.metal], E = m[st.edge || 'edge'];
  for (let k = 0; k < 3; k++) { const y0 = -0.29 - k * 0.03, secs = [at(F.hand, y0), at(F.hand, y0 - 0.036)], o = { clear: 0.011, th: 0.005, arc: 1.9, dir: PI / 2 - 0.25 }; c.mesh(sweep(secs, o), M, lo); c.mesh(rim(secs[1], { ...o, u: 1 }, 0.003), E, lo); }
  if (st.knuckles) { const secs = [at(F.hand, -0.38), at(F.hand, -0.4)], o = { clear: 0.016, th: 0.005, arc: 1.6, dir: PI / 2 - 0.25 };
    for (let k = 0; k < 4; k++) { const a = PI / 2 - 0.25 - 0.6 + k * 0.4, b = surf(secs, o, 0.5, a, 0), out = new THREE.Vector3(Math.sin(a), -0.3, Math.cos(a)).normalize(); c.mesh(taper([b, b.clone().addScaledVector(out, 0.022)], 0.006, 0.001, 4, 5), M, lo); } }
}

// plate arms shared by Bastion and Revenant
function plateArms(c, st) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), M = m[st.metal], E = m[st.edge || 'edge'];
  c.shell(R.arm(K.shY + 0.3, L.wrist + 0.012), 0.0065, m.mail, { uvK: 1.4 });
  c.shell(R.hand(), 0.0045, m.leather);
  for (const sd of SIDES) {
    const up = side(c, 'armUp', sd), lo = side(c, 'armLo', sd);
    const U = span(F.armUp, -0.11, -0.262, 6, 1), uo = { clear: 0.024, th: 0.007, sup: 2.1 };   // rerebrace
    plate(c, up, U, uo, M, E, [0, 1], 0.004);
    couter(c, sd, st);
    // vambrace, ridged along the outside, then a flared cuff over the glove
    const Lo = span(F.armLo, -0.065, -0.226, 8, 1), lo2 = { clear: 0.021, th: 0.007, sup: 2.1, fx: ridgeFx(st.ridge ?? 0.008, 0.7, 0, 1, PI / 2) };
    plate(c, lo, Lo, lo2, M, E, [0], 0.0042);
    const Cf = [at(F.armLo, -0.222), at(F.armLo, -0.25), at(F.armLo, -0.278)], co = { clear: u => 0.024 + 0.03 * u * u, th: 0.006, sup: 2.1,
      fx: st.jagged ? (p, u, a) => { if (u > 0.99) p.y -= 0.016 * Math.abs(Math.sin(a * 4)); } : null };
    plate(c, lo, Cf, co, M, E, st.jagged ? [] : [1], 0.0045);
    if (st.ember) c.mesh(tube([0.2, 0.5, 0.8].map(u => surf(Lo, lo2, u, PI / 2 + 0.25 * Math.sin(u * 9), 0.0012)), 0.0032), m.ember, lo);
    gauntletHand(c, sd, st);
  }
}

// plate legs shared by Bastion and Revenant
function plateLegs(c, st) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), M = m[st.metal], E = m[st.edge || 'edge'];
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle + 0.03)), 0.009, m[st.under || 'quilt'], { uvK: 1.4 });
  for (const sd of SIDES) {
    const th = side(c, 'thigh', sd), sh = side(c, 'shin', sd);
    // cuisse: a top lame, then the main plate down to the knee
    const T0 = span(F.thigh, -0.04, -0.1, 3, 1), T = span(F.thigh, -0.09, -0.385, 9, 2), to = { clear: 0.026, th: 0.007, sup: 2.1, arc: 3.4, dir: 0.15, fx: ridgeFx((st.ridge ?? 0.014) * 0.8, 0.5) };
    plate(c, th, T0, { ...to, clear: 0.03, fx: null }, M, E, [1], 0.004); plate(c, th, T, to, M, E, [1], 0.0045);
    if (st.rivet) for (const a of [-0.9, 0.9]) dot(c, th, surf(T, to, 0.15, 0.15 + a, 0.001), 0.005, m.trim);
    poleyn(c, sd, st);
    // greave: closed round the shin, ridged down the front
    const S = span(F.shin, -0.075, -0.405, 10, 2), so = { clear: 0.022, th: 0.007, sup: 2.1, fx: ridgeFx((st.ridge ?? 0.014) * 0.9, 0.55) };
    plate(c, sh, S, so, M, E, [0, 1], 0.0045);
    if (st.ember) c.mesh(tube([0.15, 0.4, 0.6, 0.85].map((u, i) => surf(S, so, u, 0.15 * (i % 2 ? 1 : -1), 0.0012)), 0.0032), m.ember, sh);
    sabaton(c, sd, st);
  }
}

// helm sections: the measured head from y0 up to yBrow, then a dome over the crown
function helmSecs(F, y0, yBrow, clear, n = 7) {
  const H = F.head.map(s => ({ ...s, rad: null })), top = F.HM.C.y + F.HM.RY + 0.012, base = span(H, y0, yBrow, n, 2), b = base[base.length - 1], cz = (b.zf + b.zb) / 2, hz = (b.zf - b.zb) / 2;
  const dome = [1, 2, 3, 4, 5].map(k => { const ph = k / 5 * PI / 2, cph = Math.cos(ph), y = yBrow + (top - yBrow + clear) * Math.sin(ph);
    return { y, cx: 0, rx: Math.max(0.001, (b.rx + clear) * cph - clear), zf: cz + (hz + clear) * cph - clear, zb: cz - (hz + clear) * cph + clear }; });
  return { base, dome, all: [...base, ...dome], top, cz };
}

// a hood: closed over the crown with a peak at the back, open round the face (the hair is hidden, the face shows)
function hood(c, mat, o = {}) {
  const F = c.fit, m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y, CL = o.clear ?? 0.034;
  const { base, all } = helmSecs(F, -0.02, ey + 0.065, CL, 7);
  const crown = all.filter(s => s.y >= ey + 0.06), peak = o.peak ?? 0.05;
  c.mesh(sweep(crown, { clear: CL, th: 0.006, sup: 2, seg: 40, fx: (p, u, a) => { const b = Math.max(0, -Math.cos(a)); p.z -= peak * u * u * (0.4 + 0.6 * b); p.y += 0.012 * u; } }), mat, h);
  const so = { clear: u => CL + 0.016 * (1 - u), th: 0.006, sup: 2, arc: 2 * PI - 1.9, dir: PI, fx: (p, u, a) => { const b = Math.max(0, -Math.cos(a)); p.z -= 0.02 * (1 - u) * b; } };
  c.mesh(sweep(base, so), mat, h);
  c.mesh(rim(base[base.length - 1], { ...so, u: 1 }, 0.008), mat, h);   // the thick rolled edge round the face
  sideEdges(c, h, base, so, mat, 0.008);
  return { h, base, so, CL };
}

/* ===================================================================================== BASTION (heavy plate) */

const BAST = { metal: 'iron', edge: 'edge', ridge: 0.014, rivet: true, under: 'quilt' };

function bastionBody(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso'), hp = c.at('hips'), M = m.iron, E = m.edge;
  c.shell(R.torso(L.neck - 0.02, K.hipY - 0.04), 0.011, m.quilt, { uvK: 1.4 });                                   // gambeson
  c.shell(un(R.torso(K.hipY + 0.02, K.hipY - 0.22), R.leg(K.hipY + 0.2, K.hipY - 0.17)), 0.016, m.mail, { uvK: 1 });   // mail skirt
  // breastplate: rounded and swelling at the chest, fluted in a fan up from the waist, a stop-rib under the neck
  const B = span(F.torso, 0.1, 0.47, 12, 2), cl = u => 0.026 + 0.014 * Math.sin(u * PI);
  const flutes = (p, u, a) => { if (u > 0.6 || Math.abs(a) > 1.05) return; const k = 0.009 * (1 - u / 0.6) * Math.pow(Math.max(0, Math.cos(a * 7)), 6) * (1 - Math.abs(a) / 1.05); p.x += Math.sin(a) * k; p.z += Math.cos(a) * k; };
  const front = { clear: cl, th: 0.008, sup: 2.3, arc: 2.5, dir: 0, fx: fxs(ridgeFx(0.012, 0.5, 0.0, 1.0), flutes) }, back = { clear: cl, th: 0.008, sup: 2.3, arc: 2.3, dir: PI };
  plate(c, t, B, front, M, E, [1], 0.0055); sideEdges(c, t, B, front, E, 0.0042);
  plate(c, t, B, back, M, E, [1], 0.0055); sideEdges(c, t, B, back, E, 0.0042);
  c.mesh(tube([[-1.0, 0.92], [-0.5, 0.86], [0, 0.82], [0.5, 0.86], [1.0, 0.92]].map(([a, u]) => surf(B, front, u, a, 0.002)), 0.0055), E, t);   // stop-rib
  // plackart over the belly, rising to a point
  const Pk = span(F.torso, 0.05, 0.2, 6, 1), pk = { clear: u => 0.04 + 0.004 * u, th: 0.007, sup: 2.3, arc: 2.2, dir: 0, fx: fxs(ridgeFx(0.01, 0.6), (p, u, a) => { if (u > 0.55) p.y -= (u - 0.55) * 0.3 * Math.min(1, Math.abs(a) / 0.9); }) };
  plate(c, t, Pk, pk, M, E, [0, 1], 0.005);
  // faulds (front) and culet (back): lames stepping out over the hips, riveted at the ends
  const W = at(F.torso, 0.02);
  for (let i = 0; i < 3; i++) {
    const y0 = 0.07 - i * 0.048, secs = [{ ...W, y: y0 }, { ...W, y: y0 - 0.064 }], cli = u => 0.034 + i * 0.012 + u * 0.022;
    for (const [arc, dir] of [[2.7, 0], [2.3, PI]]) { const o = { clear: cli, th: 0.007, sup: 2.3, arc, dir }; plate(c, hp, secs, o, M, E, [1], 0.0042); for (const s of [-1, 1]) dot(c, hp, surf(secs, o, 0.4, dir + s * (arc / 2 - 0.06), 0.001), 0.005, m.trim); }
  }
  // belt over the faulds: leather, a brass buckle off-centre
  const Bt = span(F.torso, 0.055, 0.09, 3, 0), bo = { clear: 0.05, th: 0.007, sup: 2.3 }; c.mesh(sweep(Bt, bo), m.leather, hp);
  const bk = surf(Bt, bo, 0.5, 0.35, 0.002); c.mesh(facing(0.042, 0.04, 0.008, bk, 0.35), m.trim, hp); c.mesh(facing(0.026, 0.024, 0.012, bk, 0.35), m.leather, hp);
  // gorget: three lames round the base of the neck
  for (const [y0, y1, cl2] of [[0.5, 0.56, 0.038], [0.55, 0.6, 0.03], [0.59, 0.635, 0.022]]) { const secs = span(F.neck, y0, y1, 4, 1); plate(c, t, secs, { clear: cl2, th: 0.007, sup: 2.1 }, M, E, [1], 0.0042); }
  // shoulders: a big left pauldron with a raised neck guard, a smaller right one with a round guard over the armpit
  pauldron(c, 1, { metal: 'iron', size: 1.5, lames: 4, flare: 0.03, haute: true, rivet: true });
  pauldron(c, -1, { metal: 'iron', size: 1.0, lames: 3, rivet: true });
  { const g = side(c, 'armUp', -1), A = at(F.armUp, -0.03), z = A.zf + 0.035, disc = new THREE.CylinderGeometry(0.05, 0.05, 0.006, 22); disc.rotateX(PI / 2); c.mesh(disc, M, g, 0.0, -0.03, z);
    c.mesh(new THREE.TorusGeometry(0.05, 0.004, 6, 24), E, g, 0, -0.03, z + 0.002); const boss = new THREE.ConeGeometry(0.014, 0.022, 10); boss.rotateX(PI / 2); c.mesh(boss, M, g, 0, -0.03, z + 0.012); }
  // half-cape: from the left shoulder across the back, falling long on the left; a brooch at the left collar
  const sh = F.shX ?? 0.2, bz = at(F.torso, 0.5).zb;
  c.cloth('torso', { top: [[sh * 0.7, 0.6, 0.085], [sh * 1.0, 0.67, 0.0], [sh * 0.85, 0.65, bz * 0.55], [sh * 0.45, 0.6, bz - 0.03], [sh * 0.0, 0.56, bz - 0.04]],
    rows: 10, len: 0.74, lens: [0.75, 0.95, 1.0, 1.05, 0.95], pad: 0.08, drag: 0.965, mat: m.cloth, pin: 2, drop: [0.35, -1, -0.15] });
  { const p = V3([sh * 0.5, 0.58, at(F.torso, 0.5).zf + 0.045]), br = new THREE.CylinderGeometry(0.022, 0.022, 0.01, 16); br.rotateX(PI / 2); c.mesh(br, m.trim, t, p.x, p.y, p.z); c.mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 18), m.edge, t, p.x, p.y, p.z + 0.004); }
  // tabard: front and back panels from the belt, riding over the legs
  waistStrip(c, F, -0.42, 0.42, 4, { cl: 0.085, len: 0.5, mat: m.cloth, out: 0.3 });
  waistStrip(c, F, PI - 0.5, PI + 0.5, 4, { cl: 0.08, len: 0.55, mat: m.cloth, out: 0.25 });
}
const bastionArms = c => plateArms(c, BAST);
const bastionLegs = c => plateLegs(c, BAST);

// sallet: a rounded skull sweeping into a tail over the nape, a bevor over the chin and mouth, a dark eye slit between
function bastionHelm(c) {
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y, CL = 0.022, slitT = ey + 0.01, slitB = ey - 0.012;
  const { base, dome, top, cz } = helmSecs(F, -0.035, slitT, CL, 6);
  c.mesh(sweep([base[base.length - 1], ...dome], { clear: CL, th: 0.008, sup: 2.1, seg: 40 }), m.iron, h);
  const tail = (p, u, a) => { const b = Math.pow(Math.max(0, -Math.cos(a)), 1.5), k = 0.06 * Math.pow(1 - u, 1.6) * b, dx = p.x, dz = p.z - cz, d = Math.hypot(dx, dz) || 1; p.x += dx / d * k; p.z += dz / d * k; p.y -= 0.03 * (1 - u) * (1 - u) * b; };
  const so = { clear: CL, th: 0.008, sup: 2.1, arc: 2 * PI - 1.9, dir: PI, fx: tail };
  plate(c, h, base, so, m.iron, m.edge, [0], 0.0055); sideEdges(c, h, base, so, m.edge, 0.0045);
  // brow over the slit: a thicker band, its lower edge rolled
  const bw = span(HS(F), slitT, slitT + 0.032, 3, 1), bo = { clear: CL + 0.006, th: 0.008, sup: 2.1, arc: 2.5, dir: 0, fx: ridgeFx(0.01, 0.8) };
  plate(c, h, bw, bo, m.iron, m.edge, [0], 0.0055);
  // dark liner behind the slit
  const ln = span(HS(F), ey - 0.035, ey + 0.035, 3, 1); c.mesh(sweep(ln, { clear: 0.008, th: 0.004, arc: 2.4, dir: 0 }), m.dark, h);
  // bevor: from under the chin up to the slit, drawn to a prow
  const bv = span(HS(F), -0.08, slitB, 7, 2), vo = { clear: u => CL + 0.02 - 0.008 * u, th: 0.008, sup: 2.1, arc: 2.8, dir: 0, fx: ridgeFx(0.024, 0.8, 0, 1.05) };
  plate(c, h, bv, vo, m.iron, m.edge, [0, 1], 0.0055);
  for (const sd of SIDES) for (let r = 0; r < 4; r++) { const p = surf(bv, vo, 0.38 + r * 0.1, sd * 0.5, -0.002); c.mesh(facing(0.016, 0.005, 0.01, p, sd * 0.5), m.dark, h); }   // breaths
  for (const sd of SIDES) dot(c, h, surf(base, so, 0.55, sd * PI / 2 * 0.98, 0.001), 0.0075, m.trim);   // pivots
  // a low comb from the brow over the crown
  const zf = base[base.length - 1].zf + CL, zb = base[base.length - 1].zb - CL;
  c.mesh(tube([[0, slitT + 0.04, zf + 0.004], [0, top + CL - 0.012, cz + 0.06], [0, top + CL + 0.004, cz - 0.02], [0, top + CL - 0.025, zb + 0.01]], 0.007), m.edge, h);
}

/* ===================================================================================== MAGISTER (battle-mage) */

function magisterBody(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso'), hp = c.at('hips');
  // doublet under a long coat, the coat open in a deep V to the sash
  const yV = K.hipY + 0.14, w = y => 0.016 + Math.max(0, y - yV) / (L.neck - yV) * 0.065;
  c.shell(un(R.torso(L.neck - 0.015, K.hipY - 0.06), R.arm(K.shY + 0.3, K.shY - 0.16)), 0.009, m.quilt, { uvK: 1.6 });
  const coatR = (p, x, y, z) => p === 'torso' ? Math.min(band(y, L.neck - 0.035, K.hipY - 0.05), z <= 0 ? 1 : Math.abs(x) - w(y)) : p === 'armUp' ? band(y, K.shY + 0.3, K.shY - 0.2) : -1;
  c.shell(coatR, 0.017, m.cloth, { ramp: 0.008, uvK: 1.4 });
  // lapels: a dark facing edged with an inlaid glowing line
  const lap = span(F.torso, 0.14, 0.545, 9, 1), lo = { clear: 0.02, th: 0, sup: 2 };
  for (const sd of SIDES) {
    const pts = lap.map((s, i) => surf(lap, lo, i / (lap.length - 1), sd * Math.asin(Math.min(0.9, w(s.y + K.hipY) / Math.max(0.08, s.zf))), 0.004));
    c.mesh(tube(pts, 0.0075), m.cloth2, t); c.mesh(tube(pts.map(p => p.clone().add(new THREE.Vector3(sd * 0.007, 0, 0.004))), 0.0026), m.rune, t);
  }
  // standing collar, open at the front, flaring
  const Cn = span(F.neck, 0.55, 0.665, 4, 1), co = { clear: u => 0.032 + 0.035 * u, th: 0.006, sup: 2, arc: 2 * PI - 1.15, dir: PI };
  c.mesh(sweep(Cn, co), m.cloth, t); c.mesh(rim(Cn[Cn.length - 1], { ...co, u: 1 }, 0.006), m.cloth2, t); c.mesh(rim(Cn[1], { ...co, u: 1 / 3, clear: u => 0.032 + 0.035 * u + 0.002 }, 0.0022), m.rune, t);
  // plated shoulders: three lames on a cap, a glowing line round the cap
  for (const sd of SIDES) {
    const P = pauldron(c, sd, { metal: 'iron', size: 1.05, lames: 2, flare: 0.02 });
    const ro = { clear: 0, th: 0.008, sup: 2.1, arc: 3.3, dir: PI / 2 - 0.15 };
    c.mesh(tube(Array.from({ length: 9 }, (_, i) => surf(P.cap, ro, 0.55, PI / 2 - 0.15 - 1.4 + i * 0.35, 0.0015)), 0.0026), m.rune, P.g);
  }
  // sash wound twice round the waist, the knot on the left hip with two ends
  const S1 = span(F.torso, 0.02, 0.13, 4, 1), s1 = { clear: 0.03, th: 0.008, sup: 2.2, fx: (p, u, a) => { p.y += 0.006 * Math.sin(a * 3 + u * 2); } };
  c.mesh(sweep(S1, s1), m.cloth2, hp); c.mesh(rim(S1[0], { ...s1, u: 0 }, 0.004), m.cloth2, hp);
  const kn = waistPt(F, 0.07, 1.2, 0.05); c.mesh(new THREE.SphereGeometry(0.03, 10, 8).scale(1, 0.8, 0.7), m.cloth2, hp, kn.x, kn.y, kn.z);
  c.cloth('hips', { top: [[kn.x - 0.015, kn.y - 0.01, kn.z + 0.012], [kn.x + 0.015, kn.y - 0.01, kn.z]], rows: 6, len: 0.32, pin: 1, pad: 0.04, mat: m.cloth2, drop: [0.2, -1, 0.1] });
  c.cloth('hips', { top: [[kn.x + 0.01, kn.y - 0.015, kn.z - 0.01], [kn.x + 0.035, kn.y - 0.015, kn.z - 0.025]], rows: 6, len: 0.24, pin: 1, pad: 0.04, mat: m.cloth2, drop: [0.3, -1, -0.1] });
  // coat tails: split at the back and the sides, open at the front; the hem band carries the glowing marks
  for (const [a0, a1] of [[PI - 0.85, PI - 0.06], [PI + 0.06, PI + 0.85], [0.55, 1.45], [-1.45, -0.55]])
    waistStrip(c, F, a0, a1, 4, { y: 0.0, cl: 0.06, len: 0.66, rows: 9, mat: m.coat, out: 0.28, drag: 0.968 });
  // a book on the right hip, strapped; a focus charm hanging at the left front
  { const p = waistPt(F, -0.01, -1.75, 0.07), a = -1.75, book = facing(0.13, 0.15, 0.04, p, a); c.mesh(book, m.leather, hp);
    const pg = facing(0.12, 0.14, 0.03, p.clone().add(new THREE.Vector3(Math.sin(a) * 0.006, 0, Math.cos(a) * 0.006)), a); c.mesh(pg, m.quilt, hp);
    for (const dy of [-0.06, 0.06]) c.mesh(facing(0.138, 0.02, 0.046, p.clone().add(new THREE.Vector3(0, dy, 0)), a), m.trim, hp);
    const pr = p.clone().add(new THREE.Vector3(Math.sin(a) * 0.024, 0.0, Math.cos(a) * 0.024)), gem = new THREE.OctahedronGeometry(0.013); c.mesh(gem, m.rune, hp, pr.x, pr.y, pr.z); }
  { const p = waistPt(F, 0.03, 0.55, 0.045), q = p.clone().add(new THREE.Vector3(0.01, -0.11, 0.02)); c.mesh(tube([p, p.clone().lerp(q, 0.5).add(new THREE.Vector3(0, 0, 0.012)), q], 0.0018), m.trim, hp);
    const g2 = new THREE.OctahedronGeometry(0.018); g2.scale(0.7, 1.4, 0.7); c.mesh(g2, m.rune, hp, q.x, q.y - 0.022, q.z); c.mesh(new THREE.TorusGeometry(0.012, 0.003, 5, 12), m.trim, hp, q.x, q.y, q.z); }
}

function magisterArms(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(R.arm(K.shY + 0.3, L.wrist + 0.03), 0.012, m.cloth, { uvK: 1.4 });   // coat sleeves
  c.shell(R.hand(), 0.0045, m.leather);
  for (const sd of SIDES) {
    const lo = side(c, 'armLo', sd);
    // steel bracer closed round the forearm, edged, a glowing line down the outside; a turned-back cuff at the elbow
    const Lo = span(F.armLo, -0.075, -0.235, 7, 1), o = { clear: 0.02, th: 0.007, sup: 2.2, fx: ridgeFx(0.006, 0.6, 0, 1, PI / 2) };
    plate(c, lo, Lo, o, c.m.iron, c.m.edge, [0, 1], 0.0045);
    c.mesh(tube([0.1, 0.35, 0.6, 0.9].map(u => surf(Lo, o, u, PI / 2, 0.0035)), 0.0024), m.rune, lo);
    for (const u of [0.25, 0.75]) c.mesh(rim(Lo[Math.round(u * (Lo.length - 1))], { clear: 0.02, th: 0.007, sup: 2.2, arc: 2.2, dir: -PI / 2 }, 0.0035), m.leather, lo);   // straps on the inside
    const cf = span(F.armLo, -0.02, -0.075, 3, 1), cuff = { clear: u => 0.032 - 0.012 * u, th: 0.006, sup: 2 };
    c.mesh(sweep(cf, cuff), m.cloth2, lo); c.mesh(rim(cf[0], { ...cuff, u: 0 }, 0.004), m.cloth2, lo);
    const hand = span(F.hand, -0.29, -0.33, 2, 0), ho = { clear: 0.01, th: 0.004, arc: 1.8, dir: PI / 2 - 0.25 }; c.mesh(sweep(hand, ho), m.leather, lo);   // glove back
  }
}

function magisterLegs(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle)), 0.007, m.cloth2, { uvK: 1.6 });   // trousers
  c.shell(R.leg(L.knee - 0.06, L.ankle - 0.3), 0.013, m.leather, { ramp: 0.006 });                        // tall boots
  shoes(c);
  for (const sd of SIDES) {
    const sh = side(c, 'shin', sd), cf = [at(F.shin, -0.05), at(F.shin, -0.1)], o = { clear: u => 0.02 + 0.012 * (1 - u), th: 0.006, sup: 2 };
    c.mesh(sweep(cf, o), m.leather, sh); c.mesh(rim(cf[0], { ...o, u: 0 }, 0.006), m.leather, sh);   // folded cuff
    for (const y of [-0.2, -0.32]) { const s = [at(F.shin, y), at(F.shin, y - 0.018)], so = { clear: 0.016, th: 0.004, sup: 2 }; c.mesh(sweep(s, so), m.cloth2, sh); c.mesh(facing(0.02, 0.022, 0.008, surf(s, so, 0.5, PI / 2, 0.002), PI / 2), m.trim, sh); }
    poleyn(c, sd, { metal: 'iron', fan: false });
  }
}

function magisterHood(c) {
  const F = c.fit; if (!F) return; const m = c.m, HM = F.HM, ey = HM.C.y;
  const { h, CL } = hood(c, m.cloth, { peak: 0.07 });
  // circlet: a thin band across the brow under the hood's edge, a glowing stone at the front
  const bs = span(HS(F), ey + 0.05, ey + 0.062, 2, 0), bo = { clear: 0.006, th: 0.004, sup: 2, arc: 2.4, dir: 0 };
  c.mesh(sweep(bs, bo), m.trim, h); const g = surf(bs, bo, 0.5, 0, 0.004), gem = new THREE.OctahedronGeometry(0.011); gem.scale(0.8, 1.2, 0.6); c.mesh(gem, m.rune, h, g.x, g.y + 0.004, g.z);
  // the hood's lining shows round the face
  const ln = span(HS(F), 0.0, ey + 0.06, 5, 1); c.mesh(sweep(ln, { clear: CL - 0.004, th: 0.003, sup: 2, arc: 2 * PI - 1.9, dir: PI }), m.cloth2, h);
}

/* ===================================================================================== PATHFINDER (ranger) */

function pathfinderBody(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso'), hp = c.at('hips');
  c.shell(un(R.torso(L.neck - 0.015, K.hipY - 0.12), R.arm(K.shY + 0.3, K.shY - 0.2)), 0.006, m.cloth2, { uvK: 1.6 });   // tunic
  c.shell(R.torso(K.shY - 0.01, K.hipY - 0.09), 0.015, m.leather, { ramp: 0.006 });                                         // jerkin
  // laced front: a thong crossing between two rows of eyelets
  const J = span(F.torso, 0.08, 0.44, 9, 1), jo = { clear: 0.016, th: 0, sup: 2 }, lace = [];
  for (let i = 0; i <= 8; i++) { const u = i / 8, s = i % 2 ? 1 : -1; lace.push(surf(J, jo, u, s * 0.13, 0.002)); for (const s2 of [-1, 1]) dot(c, t, surf(J, jo, u, s2 * 0.13, 0.0015), 0.004, m.trim); }
  c.mesh(tube(lace, 0.0028), m.cloth2, t);
  // fur mantle round the neck and over the shoulders, open at the throat, a leather base under the fur
  const nk = at(F.neck, 0.6), nr = (nk.zf - nk.zb) / 2, ncz = (nk.zf + nk.zb) / 2, tz = at(F.torso, 0.42), tr = (tz.zf - tz.zb) / 2, tcz = (tz.zf + tz.zb) / 2, sh = F.shX ?? 0.2;
  const ms = [[0.645, nk.rx + 0.03, nr + 0.03, ncz], [0.6, 0.15, tr * 0.8 + 0.035, (ncz + tcz) / 2], [0.545, sh + 0.065, tr + 0.055, tcz], [0.48, sh + 0.09, tr + 0.075, tcz - 0.005], [0.42, sh + 0.085, tr + 0.08, tcz - 0.01]].map(([y, rx, rz, cz]) => ring(y, 0, cz, rx, rz));
  const mo = { clear: 0, th: 0.006, sup: 2.4, arc: 2 * PI - 0.75, dir: PI, seg: 44 };
  c.mesh(sweep(ms, { ...mo, clear: -0.004 }), m.leather, t);
  c.mesh(furShells(sweep(ms, { ...mo, outer: true }), { n: 14, len: 0.06, droop: 1.1, back: 0.3 }), m.fur, t);
  for (const sd of SIDES) { const p = surf(ms, mo, 0.25, sd * (PI - (2 * PI - 0.75) / 2 + 0.05), 0.01); c.mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 12), m.trim, t, p.x, p.y, p.z); }   // clasp rings
  // quiver strap: right shoulder to left hip, front and back, a buckle on the chest
  const C = span(F.torso, 0.06, 0.52, 10, 2), co = { clear: 0.032, th: 0, sup: 2.1 };
  const fr = [[0.98, -0.42], [0.8, -0.22], [0.56, 0.02], [0.32, 0.26], [0.1, 0.5]].map(([u, a]) => surf(C, co, u, a, 0.002)), bk2 = [[0.98, -0.42], [0.85, -PI + 0.6], [0.55, -PI + 0.15], [0.3, PI - 0.3], [0.1, PI - 0.6]].map(([u, a]) => surf(C, co, u, a, 0.002));
  c.mesh(tube(fr, 0.009).scale(1, 1, 1), m.leather, t); c.mesh(tube(bk2, 0.009), m.leather, t);
  { const p = surf(C, co, 0.56, 0.02, 0.008); c.mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 4), m.trim, t, p.x, p.y, p.z).rotation.z = PI / 4; }
  // left shoulder: layered leather scales
  pauldron(c, 1, { metal: 'leather', edge: 'leather', size: 1.1, lames: 3, flare: 0.04 });
  // belt with pouches and a knife across the back
  const Bt = span(F.torso, 0.05, 0.095, 3, 0), bo = { clear: 0.03, th: 0.008, sup: 2.2 }; c.mesh(sweep(Bt, bo), m.leather, hp);
  { const b = surf(Bt, bo, 0.5, 0, 0.002); c.mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 4), m.trim, hp, b.x, b.y, b.z).rotation.z = PI / 4; }
  for (const [a, w2, h2] of [[0.85, 0.07, 0.08], [-0.75, 0.06, 0.07], [-1.5, 0.05, 0.09]]) { const p = surf(Bt, bo, 0.2, a, 0.022); c.mesh(facing(w2, h2, 0.04, p.clone().add(new THREE.Vector3(0, -0.03, 0)), a), m.leather, hp); c.mesh(facing(w2 + 0.006, 0.026, 0.044, p.clone().add(new THREE.Vector3(0, 0.0, 0)), a), m.leather, hp); }
  { const a = PI, p = surf(Bt, bo, 0.3, a, 0.02); c.mesh(tube([[p.x - 0.12, p.y + 0.02, p.z - 0.01], [p.x + 0.08, p.y - 0.03, p.z - 0.01]], 0.014), m.leather, hp); c.mesh(tube([[p.x + 0.08, p.y - 0.03, p.z - 0.012], [p.x + 0.17, p.y - 0.055, p.z - 0.012]], 0.009), m.wood, hp); }
  // leather skirt strips (hips) and a ragged cloth front
  for (const [a0, a1] of [[0.25, 1.15], [-1.15, -0.25], [PI - 1.1, PI - 0.15], [PI + 0.15, PI + 1.1]]) waistStrip(c, F, a0, a1, 3, { cl: 0.055, len: 0.26, rows: 5, mat: m.leather, drag: 0.94, out: 0.25 });
  waistStrip(c, F, -0.24, 0.24, 3, { cl: 0.06, len: 0.42, rows: 7, mat: m.rag, out: 0.25 });
}

function pathfinderArms(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(R.arm(K.shY + 0.3, L.wrist + 0.01), 0.006, m.cloth2, { uvK: 1.6 });   // sleeves
  c.shell(R.hand(), 0.0042, m.leather);                                          // gloves
  for (const sd of SIDES) {
    const lo = side(c, 'armLo', sd), up = side(c, 'armUp', sd);
    // wraps spiralling up the forearm
    const W = span(F.armLo, -0.02, -0.24, 10, 1), wo = { clear: 0.01, th: 0, sup: 2 }, sp = [];
    for (let i = 0; i <= 40; i++) sp.push(surf(W, wo, i / 40, i / 40 * PI * 2 * 4.5, 0.002)); c.mesh(tube(sp, 0.004), m.quilt, lo);
    // bracer: long on the bow arm, short on the sword arm, laced on the inside
    const L2 = sd > 0 ? span(F.armLo, -0.06, -0.25, 7, 1) : span(F.armLo, -0.14, -0.245, 5, 1), o = { clear: 0.018, th: 0.009, sup: 2.1, arc: sd > 0 ? 4.6 : 4.2, dir: PI / 2 };
    c.mesh(sweep(L2, o), m.leather, lo); for (const u of [0, 1]) c.mesh(rim(L2[u ? L2.length - 1 : 0], { ...o, u }, 0.004), m.leather, lo);
    for (let k = 0; k < (sd > 0 ? 4 : 2); k++) { const u = (k + 0.5) / (sd > 0 ? 4 : 2); c.mesh(tube([surf(L2, o, u, -PI / 2 + 0.6, 0.002), surf(L2, o, u + 0.08, -PI / 2, 0.006), surf(L2, o, u, -PI / 2 - 0.6, 0.002)], 0.0025), m.cloth2, lo); }
    if (sd > 0) for (let k = 0; k < 3; k++) dot(c, lo, surf(L2, o, 0.2 + k * 0.3, PI / 2, 0.001), 0.005, m.trim);
    // a strap round the upper arm
    const U = span(F.armUp, -0.14, -0.16, 2, 0); c.mesh(sweep(U, { clear: 0.012, th: 0.005, sup: 2 }), m.leather, up);
  }
}

function pathfinderLegs(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle)), 0.007, m.cloth2, { uvK: 1.6 });   // trousers
  c.shell(R.leg(L.ankle + 0.1, L.ankle - 0.3), 0.012, m.leather, { ramp: 0.006 });                        // boots
  shoes(c, 'cloth2');
  for (const sd of SIDES) {
    const sh = side(c, 'shin', sd), th = side(c, 'thigh', sd);
    // shin wraps from the boot to under the knee, crossed bindings over them
    const W = span(F.shin, -0.12, -0.36, 9, 1), wo = { clear: 0.012, th: 0.005, sup: 2 }; c.mesh(sweep(W, wo), m.quilt, sh);
    for (let k = 0; k < 7; k++) { const u = k / 6; c.mesh(rim({ ...at(F.shin, -0.12 - u * 0.24) }, { clear: 0.013, th: 0.005, sup: 2 }, 0.0028), m.quilt, sh); }
    const xs = []; for (let i = 0; i <= 24; i++) xs.push(surf(W, wo, i / 24, (i % 2 ? 1 : -1) * 0.5, 0.003)); c.mesh(tube(xs, 0.0025), m.leather, sh);
    // knee pad and a strap on the thigh
    const T = at(F.thigh, -F.K.thigh + 0.02), r = Math.max(T.rx, (T.zf - T.zb) / 2), cz = (T.zf + T.zb) / 2;
    const pad = [0.05, 0.0, -0.05].map((y, i) => ring(y, 0, cz, r * [0.85, 1.05, 0.85][i] + 0.014, r * [0.85, 1.08, 0.88][i] + 0.014));
    c.mesh(sweep(pad, { clear: 0.004, th: 0.009, arc: 2.2, dir: 0 }), m.leather, sh); c.mesh(rim(pad[1], { clear: 0.004, th: 0.009, arc: 2 * PI }, 0.004), m.leather, sh);
    const ts = span(F.thigh, -0.2, -0.225, 2, 0); c.mesh(sweep(ts, { clear: 0.01, th: 0.005, sup: 2 }), m.leather, th);
  }
}

function pathfinderHood(c) {
  const F = c.fit; if (!F) return; const m = c.m, HM = F.HM;
  const { h } = hood(c, m.cloth, { peak: 0.04, clear: 0.032 });
  // face scarf over the nose and mouth, its ends trailing from a knot at the back
  const mask = span(HS(F), -0.035, HM.C.y + HM.noseY + 0.022, 5, 1), mo = { clear: u => 0.014 - 0.004 * u, th: 0.005, arc: 3.4, dir: 0, fx: (p, u, a) => { p.y += 0.006 * Math.sin(a * 5) * (1 - u); } };
  c.mesh(sweep(mask, mo), m.cloth2, h); c.mesh(rim(mask[mask.length - 1], { ...mo, u: 1 }, 0.005), m.cloth2, h);
  const nk = at(HS(F), -0.03), kz = nk.zb - 0.045;
  c.mesh(new THREE.SphereGeometry(0.022, 10, 8).scale(1.2, 0.8, 0.8), m.cloth2, h, 0, -0.03, kz);
  c.cloth('head', { top: [[-0.03, -0.035, kz - 0.005], [-0.005, -0.04, kz - 0.01]], rows: 7, len: 0.42, pad: 0.06, mat: m.cloth2, drop: [-0.15, -1, -0.35], drag: 0.96 });
  c.cloth('head', { top: [[0.005, -0.04, kz - 0.01], [0.03, -0.035, kz - 0.005]], rows: 6, len: 0.32, pad: 0.06, mat: m.cloth2, drop: [0.2, -1, -0.35], drag: 0.96 });
}

/* ===================================================================================== REVENANT (dark warrior) */

const REV = { metal: 'dark', edge: 'iron', ridge: 0.022, spike: true, knuckles: true, jagged: true, toe: 0.035, under: 'mail' };

function revenantBody(c, ember) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso'), hp = c.at('hips'), M = m.dark, E = m.iron;
  c.shell(un(R.torso(L.neck - 0.02, K.hipY - 0.22), R.arm(K.shY + 0.3, K.shY - 0.11), R.leg(K.hipY + 0.2, K.hipY - 0.15)), 0.009, m.mail, { uvK: 1 });
  // breastplate: boxy, a sharp keel down the middle; three lames over the belly below it
  const B = span(F.torso, 0.24, 0.45, 8, 2), cl = u => 0.03 + 0.008 * Math.sin(u * PI);
  const front = { clear: cl, th: 0.009, sup: 3, arc: 2.5, dir: 0, fx: ridgeFx(0.03, 0.35, 0, 1.05) }, back = { clear: cl, th: 0.009, sup: 3, arc: 2.3, dir: PI };
  plate(c, t, B, front, M, E, [0, 1], 0.005); sideEdges(c, t, B, front, E, 0.004);
  const Bk = span(F.torso, 0.08, 0.45, 10, 2); plate(c, t, Bk, back, M, E, [0, 1], 0.005); sideEdges(c, t, Bk, back, E, 0.004);
  for (let i = 0; i < 3; i++) {
    const y1 = 0.25 - i * 0.055, secs = span(F.torso, y1 - 0.062, y1, 3, 1), o = { clear: 0.032 + i * 0.002, th: 0.008, sup: 3, arc: 2.4, dir: 0, fx: ridgeFx(0.016, 0.3) };
    plate(c, t, secs, o, M, E, [0], 0.0045);
    if (ember) c.mesh(tube(Array.from({ length: 9 }, (_, k) => surf(secs, o, 0.04, -1.1 + k * 0.275, -0.003)), 0.0026), m.ember, t);
  }
  if (ember) c.mesh(tube([[0.05, 0.0], [0.35, 0.06], [0.6, -0.03], [0.95, 0.02]].map(([u, a]) => surf(B, front, u, a, 0.0008)), 0.0028), m.ember, t);
  // tall collar flaring up round the neck, jagged along the top
  const Cn = span(F.neck, 0.525, 0.7, 5, 1), co = { clear: u => 0.03 + 0.075 * u * u, th: 0.008, sup: 2.4, arc: 2 * PI - 0.8, dir: PI, seg: 48, fx: (p, u, a) => { if (u > 0.99) p.y += 0.03 * Math.pow(Math.abs(Math.cos(a * 4.5)), 3); } };
  c.mesh(sweep(Cn, co), M, t); sideEdges(c, t, Cn, co, E, 0.004);
  // pauldrons: the left big and spiked, the right with a raised guard
  pauldron(c, 1, { metal: 'dark', edge: 'iron', size: 1.55, lames: 3, flare: 0.02, spikes: [[0.9, 0.35, 0.13, 0.5], [1.5, 0.3, 0.17, 0.6], [2.1, 0.35, 0.12, 0.7]] });
  pauldron(c, -1, { metal: 'dark', edge: 'iron', size: 1.25, lames: 3, flare: 0.0, haute: true });
  // belt of iron plaques; torn cloth front and back
  const Bt = span(F.torso, 0.04, 0.1, 3, 0), bo = { clear: 0.036, th: 0.008, sup: 2.4 }; c.mesh(sweep(Bt, bo), m.leather, hp);
  for (let k = -3; k <= 3; k++) { const a = k * 0.42, p = surf(Bt, bo, 0.5, a, 0.003); c.mesh(facing(0.045, 0.05, 0.008, p, a), k ? M : m.iron, hp); }
  waistStrip(c, F, -0.3, 0.3, 3, { cl: 0.06, len: 0.56, mat: m.rag, out: 0.25, lens: [0.9, 1, 0.85] });
  waistStrip(c, F, PI - 0.75, PI - 0.02, 3, { cl: 0.06, len: 0.68, mat: m.rag, out: 0.2, lens: [1, 0.85, 1] });
  waistStrip(c, F, PI + 0.02, PI + 0.75, 3, { cl: 0.06, len: 0.6, mat: m.rag, out: 0.2, lens: [0.9, 1, 0.8] });
  // faulds at the sides (two lames)
  const W = at(F.torso, 0.02);
  for (let i = 0; i < 2; i++) { const y0 = 0.06 - i * 0.05, secs = [{ ...W, y: y0 }, { ...W, y: y0 - 0.07 }]; for (const sd of SIDES) plate(c, hp, secs, { clear: u => 0.045 + i * 0.012 + u * 0.024, th: 0.008, sup: 2.4, arc: 1.1, dir: sd * PI / 2 }, M, E, [1], 0.004); }
}
const revenantArms = c => plateArms(c, REV);
const revenantLegs = c => plateLegs(c, REV);

// closed helm: a rounded skull, a narrow T-shaped opening with glowing eyes, a crown of uneven tines, two horns sweeping back
function revenantHelm(c) {
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y, CL = 0.024;
  const { all, top, cz, base } = helmSecs(F, -0.07, ey + 0.03, CL, 8);
  const ho = { clear: CL, th: 0.009, sup: 2.4, seg: 44, fx: ridgeFx(0.012, 0.35, 0, 0.75) };
  c.mesh(sweep(all, ho), m.dark, h); c.mesh(rim(all[0], { ...ho, u: 0 }, 0.006), m.iron, h);
  const zf = Math.max(...base.map(s => s.zf)) + CL + 0.009;
  c.mesh(new THREE.BoxGeometry(0.15, 0.016, 0.03), m.dark, h, 0, ey + 0.004, zf - 0.012);   // the T opening, recessed
  c.mesh(new THREE.BoxGeometry(0.02, 0.07, 0.03), m.dark, h, 0, ey - 0.036, zf - 0.012);
  const blk = BLK; c.mesh(new THREE.BoxGeometry(0.13, 0.011, 0.012), blk, h, 0, ey + 0.004, zf - 0.002); c.mesh(new THREE.BoxGeometry(0.011, 0.06, 0.012), blk, h, 0, ey - 0.036, zf - 0.002);
  for (const e of HM.eyes) c.mesh(new THREE.BoxGeometry(0.022, 0.005, 0.006), m.eye, h, e.x * 1.05, ey + 0.004, zf - 0.001);   // eyes: thin glints in the slit
  // crown: tines round the top, tallest at the front
  const yc = top + CL - 0.035, rs = at(all, yc), crz = (rs.zf + rs.zb) / 2;
  for (let k = 0; k < 9; k++) {
    const a = -PI + (k + 0.5) * 2 * PI / 9, f = Math.max(0, Math.cos(a)), len = 0.04 + 0.075 * f * f + 0.015 * (k % 2), rx = rs.rx + CL + 0.004, rz = (rs.zf - rs.zb) / 2 + CL + 0.004;
    const b = V3([Math.sin(a) * rx, yc, crz + Math.cos(a) * rz]), out = V3([Math.sin(a), 0, Math.cos(a)]);
    c.mesh(taper([b.clone().addScaledVector(out, -0.004).add(V3([0, -0.012, 0])), b.clone().add(V3([0, len * 0.6, 0])).addScaledVector(out, 0.008), b.clone().add(V3([0, len, 0])).addScaledVector(out, 0.016)], 0.011, 0.0012, 8, 5), m.dark, h);
  }
  c.mesh(rim(rs, { clear: CL, th: 0.009, sup: 2.4 }, 0.007), m.iron, h);   // the crown's band
  // horns from the temples, back and up
  for (const sd of SIDES) {
    const s = at(all, ey + 0.06), x0 = sd * (s.rx + CL), z0 = (s.zf + s.zb) / 2 - 0.01;
    c.mesh(taper([[x0, ey + 0.06, z0], [x0 + sd * 0.07, ey + 0.09, z0 - 0.03], [x0 + sd * 0.11, ey + 0.16, z0 - 0.1], [x0 + sd * 0.1, ey + 0.25, z0 - 0.17]], 0.022, 0.002, 18, 8), m.dark, h);
  }
}

/* ===================================================================================== light and medium sets */

// a flat strap through points over the body (sashes, baldrics): width w, thickness th, its face turned away from the
// body's axis (x = 0, z = cz)
function ribbon(pts, w, th = 0.004, cz = 0) {
  const n = pts.length, P = [], idx = [];
  const frame = i => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = b.clone().sub(a).normalize(), o = new THREE.Vector3(pts[i].x, 0, pts[i].z - cz).normalize(); return { o, s: t.clone().cross(o).normalize().multiplyScalar(w / 2) }; };
  for (let i = 0; i < n; i++) { const { o, s: sv } = frame(i); for (const [k, l] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const p = pts[i].clone().addScaledVector(sv, k).addScaledVector(o, l * th); P.push(p.x, p.y, p.z); } }
  for (let i = 0; i < n - 1; i++) for (let q = 0; q < 4; q++) { const a = i * 4 + q, b = i * 4 + (q + 1) % 4; idx.push(a, a + 4, b, b, a + 4, b + 4); }
  // wind the faces outward: check the top face of the first quad against the outward direction
  const v = k => new THREE.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]), A = v(2), B = v(6), C = v(3), nrm = B.clone().sub(A).cross(C.clone().sub(A));
  if (nrm.dot(frame(0).o) < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, k) => k % 3 !== 2).map(v => v * 4), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// the two edges of a front opening that is w(y) wide (body-space y), as points `cl` off the body (torso space)
function openingEdges(F, y0, y1, w, cl, n = 9) {
  const K = F.K, sec = span(F.torso, y0, y1, n, 1), o = { clear: cl, th: 0, sup: 2 };
  return SIDES.map(sd => sec.map((q, i) => surf(sec, o, i / (n - 1), sd * Math.asin(Math.min(0.9, w(q.y + K.hipY) / Math.max(0.08, q.zf))), 0)));
}
const openFront = (top, bot, w) => (p, x, y, z) => (p === 'torso' ? Math.min(band(y, top, bot), z <= 0 ? 1 : Math.abs(x) - w(y)) : -1);
// a short band round a limb: sweep plus rolled edges
function cuff(c, g, sl, y0, y1, cl, th, mat, edge = mat, r = 0.004) { const S = span(sl, y0, y1, 3, 1), o = { clear: cl, th, sup: 2 }; c.mesh(sweep(S, o), mat, g); for (const u of [0, 1]) c.mesh(rim(S[u ? 2 : 0], { ...o, u }, r), edge, g); return { S, o }; }
// a belt round the waist with a buckle at angle a
function belt(c, F, y0, y1, cl, a = 0, mat) { const hp = c.at('hips'), B = span(F.torso, y0, y1, 3, 0), o = { clear: cl, th: 0.007, sup: 2.2 }; c.mesh(sweep(B, o), mat || c.m.leather, hp);
  const p = surf(B, o, 0.5, a, 0.001); c.mesh(new THREE.TorusGeometry(0.016, 0.0035, 6, 4).rotateZ(PI / 4).rotateY(a), c.m.trim, hp, p.x, p.y, p.z); return { hp, B, o }; }
// leather shoes (light boots)
const shoes = (c, edge = 'leatherS') => { for (const sd of SIDES) sabaton(c, sd, { metal: 'leatherS', edge }); };   // no rim light: it washes out their flat tops

/* ---------------------------------------------------------------- DRIFTER (light): a linen shirt and a leather vest */
function drifterBody(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso');
  // linen shirt, the collar open, the sleeves rolled to just under the elbow
  const shirtR = (p, x, y, z) => p === 'torso' ? Math.min(band(y, L.neck - 0.008, K.hipY - 0.02), z <= 0 || y < L.neck - 0.1 ? 1 : Math.abs(x) - 0.026) : p === 'armUp' || p === 'armLo' ? band(y, K.shY + 0.3, L.elbow - 0.06) : -1;
  c.shell(shirtR, 0.0045, m.linen, { uvK: 1.6 });
  for (const sd of SIDES) cuff(c, side(c, 'armLo', sd), F.armLo, -0.035, -0.07, 0.012, 0.009, m.linen, m.linen, 0.0055);
  const Cn = span(F.neck, 0.565, 0.6, 3, 1), co = { clear: u => 0.006 + 0.012 * u, th: 0.004, sup: 2, arc: 2 * PI - 1.2, dir: PI };
  c.mesh(sweep(Cn, co), m.linen, t); c.mesh(rim(Cn[2], { ...co, u: 1 }, 0.004), m.linen, t);
  // leather vest: no sleeves, open down the front to a point at the belt
  const w = y => 0.016 + Math.max(0, y - (K.hipY + 0.26)) * 0.3;
  c.shell(openFront(L.neck - 0.035, K.hipY - 0.07, w), 0.01, m.leather, { ramp: 0.006, uvK: 1.4 });
  const ed = openingEdges(F, -0.04, L.neck - 0.045 - K.hipY, w, 0.015);
  for (const e of ed) c.mesh(tube(e, 0.0042), m.cloth2, t);
  for (let k = 0; k < 4; k++) { const p = ed[0][2 + k]; dot(c, t, p.clone().add(new THREE.Vector3(0.012, 0, 0.002)), 0.0055, m.trim); }
  const { hp, B, o } = belt(c, F, 0.035, 0.065, 0.024, 0.0);
  { const a = -1.2, p = surf(B, o, 0.2, a, 0.018); c.mesh(facing(0.06, 0.07, 0.035, p.clone().add(new THREE.Vector3(0, -0.03, 0)), a), m.leather, hp); }
}
function drifterArms(c) {
  const F = c.fit; if (!F) return; const m = c.m;
  for (const sd of SIDES) {   // a short laced bracer on the bow arm, a wristband on the other
    const lo = side(c, 'armLo', sd);
    if (sd > 0) { const { S, o } = cuff(c, lo, F.armLo, -0.12, -0.25, 0.01, 0.008, m.leather); for (let k = 0; k < 3; k++) c.mesh(tube([surf(S, o, 0.2 + k * 0.3, -PI / 2 + 0.5, 0.002), surf(S, o, 0.3 + k * 0.3, -PI / 2, 0.004), surf(S, o, 0.2 + k * 0.3, -PI / 2 - 0.5, 0.002)], 0.0022), m.cloth2, lo); }
    else cuff(c, lo, F.armLo, -0.205, -0.25, 0.009, 0.007, m.leather);
  }
}
function drifterLegs(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle)), 0.008, m.cloth2, { uvK: 1.6 });   // trousers
  c.shell(R.leg(L.ankle + 0.17, L.ankle - 0.3), 0.011, m.leather, { ramp: 0.006 });                                     // low boots
  for (const sd of SIDES) cuff(c, side(c, 'shin', sd), F.shin, -0.255, -0.285, u => 0.015 - 0.003 * u, 0.006, m.leather, m.leather, 0.004);
  shoes(c);
}
function drifterHead(c) {   // a cloth band round the brow, knotted at the back, the ends loose
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), ey = F.HM.C.y, S = span(HS(F), ey + 0.052, ey + 0.074, 3, 0), o = { clear: 0.024, th: 0.004, sup: 2 };
  c.mesh(sweep(S, o), m.cloth, h); for (const u of [0, 1]) c.mesh(rim(S[u ? 2 : 0], { ...o, u }, 0.003), m.cloth, h);
  const k = surf(S, o, 0.5, PI, 0.006); c.mesh(new THREE.SphereGeometry(0.014, 8, 6).scale(1.3, 0.9, 0.8), m.cloth, h, k.x, k.y, k.z);
  c.cloth('head', { top: [[k.x - 0.014, k.y - 0.004, k.z - 0.004], [k.x + 0.002, k.y - 0.006, k.z - 0.006]], rows: 5, len: 0.18, pad: 0.03, mat: m.cloth, drop: [-0.2, -1, -0.5] });
  c.cloth('head', { top: [[k.x + 0.002, k.y - 0.006, k.z - 0.006], [k.x + 0.016, k.y - 0.004, k.z - 0.004]], rows: 5, len: 0.14, pad: 0.03, mat: m.cloth, drop: [0.25, -1, -0.5] });
}

/* ---------------------------------------------------------------- DUELIST (light): a fitted doublet, gloves, tall boots, a hat */
function duelistBody(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso'), hp = c.at('hips');
  c.shell(un(R.torso(L.neck - 0.012, K.hipY + 0.01), R.arm(K.shY + 0.3, L.wrist + 0.02)), 0.008, m.cloth, { uvK: 1.4 });
  // a placket down the front with a row of small buttons
  const P = span(F.torso, 0.03, 0.53, 10, 1), po = { clear: 0.008, th: 0.003, sup: 2, arc: 0.16, dir: 0 }; c.mesh(sweep(P, po), m.cloth2, t);
  for (let k = 0; k < 9; k++) dot(c, t, surf(P, po, 0.06 + k * 0.11, 0, 0.002), 0.0048, m.trim);
  // short standing collar
  const Cn = span(F.neck, 0.56, 0.615, 3, 1), co = { clear: u => 0.01 + 0.005 * u, th: 0.004, sup: 2, arc: 2 * PI - 0.32, dir: PI };
  c.mesh(sweep(Cn, co), m.cloth, t); c.mesh(rim(Cn[2], { ...co, u: 1 }, 0.003), m.cloth2, t);
  // a short flared skirt from the waist, split at the front
  const Bq = span(F.torso, 0.03, -0.065, 4, 0), bo = { clear: u => 0.012 + 0.035 * u * u, th: 0.004, sup: 2, arc: 2 * PI - 0.32, dir: PI }; c.mesh(sweep(Bq, bo), m.cloth, hp); c.mesh(rim(Bq[3], { ...bo, u: 1 }, 0.003), m.cloth2, hp);
  // a sash from the right shoulder across to the left hip, knotted there
  const S = span(F.torso, -0.02, 0.5, 10, 2), so = { clear: 0.013, th: 0, sup: 2 };
  const fr = [[0.98, -0.5], [0.8, -0.3], [0.56, -0.02], [0.32, 0.3], [0.14, 0.62], [0.08, 0.9]].map(([u, a]) => surf(S, so, u, a, 0.001));
  const bk = [[0.98, -0.5], [0.86, -PI + 0.55], [0.6, -PI + 0.15], [0.35, PI - 0.35], [0.16, PI - 0.85], [0.08, 1.3]].map(([u, a]) => surf(S, so, u, a, 0.001));
  c.mesh(ribbon(fr, 0.05, 0.004, (S[5].zf + S[5].zb) / 2), m.cloth2, t); c.mesh(ribbon(bk, 0.05, 0.004, (S[5].zf + S[5].zb) / 2), m.cloth2, t);
  const kn = waistPt(F, 0.0, 1.05, 0.03); c.mesh(new THREE.SphereGeometry(0.022, 8, 6).scale(1, 1.2, 0.7), m.cloth2, hp, kn.x, kn.y, kn.z);
  c.cloth('hips', { top: [[kn.x - 0.012, kn.y - 0.015, kn.z + 0.01], [kn.x + 0.02, kn.y - 0.015, kn.z]], rows: 6, len: 0.3, pad: 0.035, mat: m.cloth2, drop: [0.25, -1, 0.15] });
  belt(c, F, 0.025, 0.05, 0.02, 0.0);
}
function duelistArms(c) {
  const F = c.fit; if (!F) return; const m = c.m;
  c.shell(R.hand(), 0.004, m.leather);
  for (const sd of SIDES) {   // gloves with wide flaring cuffs
    const lo = side(c, 'armLo', sd), S = span(F.armLo, -0.175, -0.26, 4, 1), o = { clear: u => 0.036 - 0.026 * u, th: 0.004, sup: 2 };
    c.mesh(sweep(S, o), m.leather, lo); c.mesh(rim(S[0], { ...o, u: 0 }, 0.003), m.trim, lo);
  }
}
function duelistLegs(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle)), 0.007, m.cloth2, { uvK: 1.6 });
  c.shell(R.leg(L.knee - 0.02, L.ankle - 0.3), 0.01, m.leather, { ramp: 0.006 });   // tall boots
  for (const sd of SIDES) cuff(c, side(c, 'shin', sd), F.shin, -0.0, -0.06, u => 0.032 - 0.016 * u, 0.006, m.leather, m.leather, 0.005);
  shoes(c);
}
function duelistHat(c) {   // a low crown with a band and a wide brim, turned up on the left
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y;
  const yb = ey + 0.06, b = at(HS(F), yb), cz = (b.zf + b.zb) / 2, rx = b.rx + 0.016, rz = (b.zf - b.zb) / 2 + 0.016, top = HM.C.y + HM.RY + 0.045;
  const crown = [0, 0.3, 0.6, 0.85, 1].map((k, i) => ring(yb + (top - yb) * k, 0, cz - 0.005 * k, rx * [1, 0.99, 0.95, 0.86, 0.5][i], rz * [1, 0.99, 0.95, 0.86, 0.5][i]));
  crown.push(ring(top + 0.006, 0, cz - 0.005, 0.001, 0.001));
  c.mesh(sweep(crown, { clear: 0, th: 0.005, sup: 2.2, seg: 36 }), m.cloth2, h);
  c.mesh(sweep([crown[0], ring(yb + 0.022, 0, cz, rx * 1.0, rz * 1.0)], { clear: 0.002, th: 0.003, sup: 2.2, seg: 36 }), m.cloth, h);   // band
  const N = 48, P = [], idx = [];
  for (let i = 0; i <= N; i++) { const a = i / N * 2 * PI, sa = Math.sin(a), ca = Math.cos(a), up = 0.05 * Math.pow(Math.max(0, sa), 3), wB = 0.085 + 0.01 * ca;
    for (const [r2, th] of [[0, 0], [1, 0], [1, 0.006], [0, 0.006]]) { const ex = (rx + r2 * wB) * sa, ez = cz + (rz + r2 * wB) * ca; P.push(ex, yb + th + up * r2 * r2 - 0.012 * r2 * (1 - Math.max(0, sa)), ez); } }
  for (let i = 0; i < N; i++) for (let q = 0; q < 4; q++) { const a = i * 4 + q, b2 = i * 4 + (q + 1) % 4; idx.push(a, b2, a + 4, b2, b2 + 4, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, k) => k % 3 !== 1).map(v => v * 4), 2)); g.setIndex(idx); g.computeVertexNormals(); c.mesh(g, m.cloth2S || m.cloth2, h);
}

/* ---------------------------------------------------------------- BRIGANDINE (medium): a riveted vest over a mail shirt */
function brigandineBody(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso');
  c.shell(un(R.torso(L.neck - 0.02, K.hipY + 0.0), R.arm(K.shY + 0.3, L.elbow + 0.04)), 0.007, m.mail, { uvK: 1 });
  { const hp = c.at('hips'), Sk = span(F.torso, 0.05, -0.15, 5, 0); for (const sd of SIDES) c.mesh(sweep(Sk, { clear: u => 0.02 + 0.07 * u * u, th: 0.004, sup: 2.1, arc: PI - 0.22, dir: sd * PI / 2 }), m.mail, hp); }
  c.shell(R.torso(L.neck - 0.05, K.hipY + 0.02), 0.018, m.cloth, { ramp: 0.008, uvK: 1.2 });   // the cloth-covered plates
  // rivets in staggered rows, front and back
  const S = span(F.torso, -0.02, 0.48, 8, 1), so = { clear: 0.02, th: 0, sup: 2.2 };
  for (let r = 0; r < 8; r++) for (let k = -6; k <= 6; k++) { const a = k * 0.19 + (r % 2 ? 0.095 : 0); if (Math.abs(a) > 1.2) continue; dot(c, t, surf(S, so, 0.06 + r * 0.125, a, 0), 0.0042, m.trim); dot(c, t, surf(S, so, 0.06 + r * 0.125, PI + a, 0), 0.0042, m.trim); }
  // side buckles and straps
  for (const sd of SIDES) for (const u of [0.35, 0.68]) { const a = sd * PI / 2, p = surf(S, so, u, a, 0.002); c.mesh(facing(0.016, 0.022, 0.006, p, a), m.leather, t); c.mesh(new THREE.TorusGeometry(0.009, 0.0025, 5, 4).rotateZ(PI / 4).rotateY(a), m.trim, t, p.x + Math.sin(a) * 0.004, p.y, p.z); }
  // one small plate on the left shoulder
  pauldron(c, 1, { metal: 'iron', size: 0.85, lames: 2, flare: 0.02 });
  belt(c, F, 0.04, 0.075, 0.03, 0.2);
}
function brigandineArms(c) {
  const F = c.fit; if (!F) return; const m = c.m;
  c.shell(R.hand(), 0.0045, m.leather);
  for (const sd of SIDES) {   // leather vambraces with steel splints, a small elbow cup
    const lo = side(c, 'armLo', sd), { S, o } = cuff(c, lo, F.armLo, -0.07, -0.24, 0.012, 0.007, m.leather);
    for (const a of [PI / 2 - 0.42, PI / 2, PI / 2 + 0.42]) { const sp = span(F.armLo, -0.08, -0.225, 5, 1); c.mesh(sweep(sp, { clear: 0.019, th: 0.004, sup: 2, arc: 0.2, dir: a }), m.iron, lo); }
    const A = at(F.armLo, 0), cz = (A.zf + A.zb) / 2 - 0.006, r = Math.max(A.rx, (A.zf - A.zb) / 2);
    plate(c, lo, [0.04, 0.012, -0.015, -0.035].map((y, i) => ring(y, 0, cz, r * [0.75, 1.02, 1.05, 0.9][i] + 0.012, r * [0.78, 1.05, 1.08, 0.9][i] + 0.012)), { clear: 0.004, th: 0.005, arc: 2.6, dir: PI }, m.iron, m.edge, [0, 3], 0.0035);
  }
}
function brigandineLegs(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle)), 0.01, m.quilt, { uvK: 1.4 });   // padded trousers
  c.shell(R.leg(L.ankle + 0.14, L.ankle - 0.3), 0.012, m.leather, { ramp: 0.006 });
  for (const sd of SIDES) {
    const sh = side(c, 'shin', sd), S = span(F.shin, -0.08, -0.3, 6, 1), o = { clear: 0.016, th: 0.008, sup: 2, arc: 2.6, dir: 0 };   // leather greave over the shin
    plate(c, sh, S, o, m.leather, m.leather, [0, 1], 0.004);
    for (const u of [0.2, 0.8]) c.mesh(rim(S[Math.round(u * 5)], { clear: 0.014, th: 0.006, sup: 2 }, 0.003), m.leather, sh);
    poleyn(c, sd, { metal: 'iron', fan: false });
  }
  shoes(c);
}
function brigandineHelm(c) {   // an open helm with a nose guard and mail hanging round the neck
  const F = c.fit; if (!F) return; const m = c.m, h = c.at('head'), HM = F.HM, ey = HM.C.y, CL = 0.02;
  const { base, dome } = helmSecs(F, ey + 0.04, ey + 0.05, CL, 2);
  const skull = [base[0], ...dome], so = { clear: CL, th: 0.007, sup: 2.1, seg: 40, fx: (p, u) => { p.y += 0.03 * u * u * u; } };
  plate(c, h, skull, so, m.iron, m.edge, [0], 0.006);
  c.mesh(tube([[0, ey + 0.045, skull[0].zf + CL + 0.006], [0, HM.C.y + HM.RY + CL + 0.035, (skull[0].zf + skull[0].zb) / 2 - 0.01], [0, ey + 0.05, skull[0].zb - CL - 0.004]], 0.0055), m.edge, h);   // crest band
  const nz = at(HS(F), HM.C.y + HM.noseY).zf + 0.012, tz = skull[0].zf + CL + 0.004;
  c.mesh(taper([[0, ey + 0.05, tz], [0, ey + 0.0, (tz + nz) / 2 + 0.006], [0, HM.C.y + HM.noseY + 0.01, nz]], 0.011, 0.007, 8, 6).scale(1, 1, 0.5), m.iron, h);   // nasal
  // aventail: mail from the helm's rim down round the sides and back onto the shoulders
  const Av = span(HS(F), -0.11, ey + 0.04, 7, 1), ao = { clear: u => CL + 0.004 + 0.04 * (1 - u) * (1 - u), th: 0.005, sup: 2, arc: 2 * PI - 1.75, dir: PI };
  c.mesh(sweep(Av, ao), m.mail, h);
}

/* ---------------------------------------------------------------- OUTRIDER (medium): a long padded gambeson with a mail collar */
function outriderBody(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K), t = c.at('torso');
  c.shell(un(R.torso(L.neck - 0.015, K.hipY - 0.1), R.arm(K.shY + 0.3, L.wrist + 0.03)), 0.017, m.quilt, { ramp: 0.008, uvK: 1.2 });
  // the closure: a strip down the front, off to one side, with toggles
  const P = span(F.torso, 0.0, 0.53, 10, 1), po = { clear: 0.017, th: 0.003, sup: 2, arc: 0.12, dir: 0.32 }; c.mesh(sweep(P, po), m.cloth2, t);
  for (let k = 0; k < 6; k++) { const p = surf(P, po, 0.08 + k * 0.17, 0.32, 0.004); c.mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.026, 6).rotateZ(PI / 2).rotateY(0.32), m.wood, t, p.x, p.y, p.z); }
  // quilted skirt in four panels to mid-thigh
  for (const [a0, a1] of [[0.1, 1.35], [-1.35, -0.1], [PI - 1.3, PI - 0.05], [PI + 0.05, PI + 1.3]]) waistStrip(c, F, a0, a1, 3, { y: -0.04, cl: 0.03, len: 0.27, rows: 5, mat: m.quilt, drag: 0.93, out: 0.22 });
  // a short mail collar over the shoulders
  const nk = at(F.neck, 0.6), nr = (nk.zf - nk.zb) / 2, ncz = (nk.zf + nk.zb) / 2, tz = at(F.torso, 0.44), tr = (tz.zf - tz.zb) / 2, tcz = (tz.zf + tz.zb) / 2, sh = F.shX ?? 0.2;
  const ms = [[0.625, nk.rx + 0.025, nr + 0.025, ncz], [0.585, 0.14, tr * 0.8 + 0.03, (ncz + tcz) / 2], [0.53, sh + 0.05, tr + 0.045, tcz], [0.48, sh + 0.065, tr + 0.055, tcz]].map(([y, rx, rz, cz]) => ring(y, 0, cz, rx, rz));
  const mo = { clear: 0, th: 0.006, sup: 2.4, arc: 2 * PI, seg: 44 }; c.mesh(sweep(ms, mo), m.mail, t); c.mesh(rim(ms[3], { ...mo, u: 1 }, 0.004), m.leather, t);
  // baldric from the left shoulder to the right hip, a belt with a pouch
  const S = span(F.torso, -0.02, 0.5, 10, 2), so = { clear: 0.022, th: 0, sup: 2 }, cz = (S[5].zf + S[5].zb) / 2;
  c.mesh(ribbon([[0.98, 0.5], [0.78, 0.25], [0.55, -0.05], [0.3, -0.4], [0.12, -0.75]].map(([u, a]) => surf(S, so, u, a, 0)), 0.032, 0.005, cz), m.leather, t);
  c.mesh(ribbon([[0.98, 0.5], [0.85, PI - 0.55], [0.6, PI - 0.1], [0.35, -PI + 0.35], [0.12, -PI + 0.8]].map(([u, a]) => surf(S, so, u, a, 0)), 0.032, 0.005, cz), m.leather, t);
  const { hp, B, o } = belt(c, F, 0.04, 0.075, 0.03, -0.25);
  { const a = 1.3, p = surf(B, o, 0.2, a, 0.02); c.mesh(facing(0.07, 0.075, 0.04, p.clone().add(new THREE.Vector3(0, -0.035, 0)), a), m.leather, hp); }
}
function outriderArms(c) {
  const F = c.fit; if (!F) return; const m = c.m;
  c.shell(R.hand(), 0.0045, m.leather);
  for (const sd of SIDES) {
    const lo = side(c, 'armLo', sd), { S, o } = cuff(c, lo, F.armLo, -0.09, -0.245, 0.02, 0.008, m.leather);
    for (const u of [0.25, 0.75]) { const p = surf(S, o, u, PI / 2, 0.002); c.mesh(facing(0.018, 0.012, 0.006, p, PI / 2), m.trim, lo); }
    const A = at(F.armLo, 0), cz = (A.zf + A.zb) / 2 - 0.006, r = Math.max(A.rx, (A.zf - A.zb) / 2) + 0.016;   // leather elbow pad
    c.mesh(sweep([0.035, 0.0, -0.035].map((y, i) => ring(y, 0, cz, r * [0.85, 1.05, 0.85][i] + 0.008, r * [0.85, 1.08, 0.88][i] + 0.008)), { clear: 0.004, th: 0.007, arc: 2.2, dir: PI }), m.leather, lo);
  }
}
function outriderLegs(c) {
  const F = c.fit; if (!F) return; const m = c.m, K = F.K, L = LM(K);
  c.shell(un(R.torso(K.hipY + 0.07, K.hipY - 0.3), R.leg(K.hipY + 0.2, L.ankle)), 0.008, m.cloth2, { uvK: 1.6 });
  c.shell(R.leg(L.knee - 0.05, L.ankle - 0.3), 0.012, m.leather, { ramp: 0.006 });   // knee boots
  for (const sd of SIDES) {
    const sh = side(c, 'shin', sd);
    for (const y of [-0.16, -0.3]) { const s2 = [at(F.shin, y), at(F.shin, y - 0.016)], so = { clear: 0.016, th: 0.004, sup: 2 }; c.mesh(sweep(s2, so), m.leather, sh); const p = surf(s2, so, 0.5, PI / 2, 0.002); c.mesh(new THREE.TorusGeometry(0.008, 0.0025, 5, 4).rotateZ(PI / 4).rotateY(PI / 2), m.trim, sh, p.x, p.y, p.z); }
    const T = at(F.thigh, -F.K.thigh + 0.02), r = Math.max(T.rx, (T.zf - T.zb) / 2), cz = (T.zf + T.zb) / 2;
    c.mesh(sweep([0.05, 0.0, -0.05].map((y, i) => ring(y, 0, cz, r * [0.85, 1.05, 0.85][i] + 0.014, r * [0.85, 1.08, 0.88][i] + 0.014)), { clear: 0.004, th: 0.009, arc: 2.2, dir: 0 }), m.leather, sh);
  }
  shoes(c);
}
function outriderCoif(c) {   // a mail hood, the face open, a leather band at the brow
  const F = c.fit; if (!F) return; const m = c.m, ey = F.HM.C.y;
  const { h } = hood(c, m.mail, { peak: 0.0, clear: 0.024 });
  const S = span(HS(F), ey + 0.07, ey + 0.085, 2, 0); c.mesh(sweep(S, { clear: 0.03, th: 0.004, sup: 2, arc: 2 * PI - 1.9, dir: PI }), m.leather, h);
}

/* ===================================================================================== the variants */

export const FIT_HEAD = {
  drifter: { name: 'Drifter Headband', weight: 'light', covers: [], build: drifterHead },
  duelist: { name: 'Duelist Hat', weight: 'light', covers: ['hair'], build: duelistHat },
  magister: { name: 'Magister Hood', weight: 'light', covers: ['hair'], build: magisterHood },
  pathfinder: { name: 'Pathfinder Hood', weight: 'light', covers: ['hair'], build: pathfinderHood },
  outrider: { name: 'Outrider Mail Coif', weight: 'medium', covers: ['hair'], build: outriderCoif },
  brigandine: { name: 'Brigand Nasal Helm', weight: 'medium', covers: ['hair'], build: brigandineHelm },
  bastion: { name: 'Bastion Sallet', weight: 'heavy', covers: ['head', 'hair'], build: bastionHelm },
  revenant: { name: 'Revenant Crown', weight: 'heavy', covers: ['head', 'hair'], build: revenantHelm },
};
export const FIT_BODY = {
  drifter: { name: 'Drifter Shirt & Vest', weight: 'light', covers: [], build: drifterBody },
  duelist: { name: 'Duelist Doublet', weight: 'light', covers: [], build: duelistBody },
  outrider: { name: 'Outrider Gambeson', weight: 'medium', covers: [], build: outriderBody },
  brigandine: { name: 'Brigandine & Mail', weight: 'medium', covers: [], build: brigandineBody },
  pathfinder: { name: 'Pathfinder Leathers', weight: 'medium', covers: [], build: pathfinderBody },
  magister: { name: 'Magister Coat', weight: 'medium', covers: [], build: magisterBody },
  bastion: { name: 'Bastion Plate', weight: 'heavy', covers: [], build: bastionBody },
  revenant: { name: 'Revenant Plate', weight: 'heavy', cape: true, covers: [], build: c => revenantBody(c, false) },
  embered: { name: 'Revenant Plate (Embered)', weight: 'heavy', cape: true, covers: [], build: c => revenantBody(c, true) },
};
export const FIT_ARMS = {
  drifter: { name: 'Drifter Wristbands', weight: 'light', covers: [], build: drifterArms },
  duelist: { name: 'Duelist Gloves', weight: 'light', covers: [], build: duelistArms },
  outrider: { name: 'Outrider Bracers', weight: 'medium', covers: [], build: outriderArms },
  brigandine: { name: 'Splinted Vambraces', weight: 'medium', covers: [], build: brigandineArms },
  pathfinder: { name: 'Pathfinder Wraps', weight: 'medium', covers: [], build: pathfinderArms },
  magister: { name: 'Magister Bracers', weight: 'medium', covers: [], build: magisterArms },
  bastion: { name: 'Bastion Gauntlets', weight: 'heavy', covers: [], build: bastionArms },
  revenant: { name: 'Revenant Gauntlets', weight: 'heavy', covers: [], build: revenantArms },
};
export const FIT_LEGS = {
  drifter: { name: 'Drifter Boots', weight: 'light', covers: ['foot'], build: drifterLegs },
  duelist: { name: 'Duelist Boots', weight: 'light', covers: ['foot'], build: duelistLegs },
  outrider: { name: 'Outrider Boots', weight: 'medium', covers: ['foot'], build: outriderLegs },
  brigandine: { name: 'Brigand Greaves', weight: 'medium', covers: ['foot'], build: brigandineLegs },
  pathfinder: { name: 'Pathfinder Boots', weight: 'medium', covers: ['foot'], build: pathfinderLegs },
  magister: { name: 'Magister Boots', weight: 'medium', covers: ['foot'], build: magisterLegs },
  bastion: { name: 'Bastion Greaves', weight: 'heavy', covers: ['foot'], build: bastionLegs },
  revenant: { name: 'Revenant Greaves', weight: 'heavy', covers: ['foot'], build: revenantLegs },
};
// whole sets for the Armoury's one-tap row (light → heavy)
export const FIT_SETS = [
  ['drifter', 'Drifter', 'light'], ['duelist', 'Duelist', 'light'], ['outrider', 'Outrider', 'medium'], ['brigandine', 'Brigand', 'medium'],
  ['pathfinder', 'Pathfinder', 'medium'], ['magister', 'Magister', 'medium'], ['bastion', 'Bastion', 'heavy'], ['revenant', 'Revenant', 'heavy'],
].map(([id, name, weight]) => ({ id, name, weight, look: { head: id, body: id, arms: id, legs: id } }));
// saved characters from before these sets: old piece → the closest new one
export const LEGACY = {
  head: { vanguard: 'bastion', sentinel: 'revenant', cowl: 'pathfinder', armet: 'bastion', garuda: 'bastion', ashhelm: 'revenant', warden: 'revenant', hood: 'pathfinder', kula: 'pathfinder' },
  body: { vanguard: 'bastion', sentinel: 'revenant', jerkin: 'pathfinder', cuirass: 'bastion', knight: 'bastion', kavach: 'bastion', ashplate: 'revenant', mantle: 'pathfinder', ascetic: 'pathfinder' },
  arms: { vanguard: 'bastion', sentinel: 'revenant', bracers: 'pathfinder', knightarms: 'bastion', gauntlet: 'bastion', dastana: 'bastion', ashgauntlets: 'revenant', wraps: 'pathfinder' },
  legs: { vanguard: 'bastion', sentinel: 'revenant', riders: 'pathfinder', knightlegs: 'bastion', plate: 'bastion', tassets: 'bastion', ashgreaves: 'revenant', trousers: 'pathfinder' },
};
