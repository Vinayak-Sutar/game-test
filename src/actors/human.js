// The realistic base body: the MakeHuman mesh (CC0; packed by tools/mhconvert.mjs into assets/human/). An appearance
// picks the body type (MakeHuman male / female), mixes the muscle × weight shapes and adds the face and body detail
// targets; the result is then fitted onto the Knight's skeleton: every vertex is carried by the Knight bones it is
// weighted to (each bone maps its MakeHuman segment onto the Knight's, keeping girth), so the mesh lines up with the
// rest pose and is skinned to the bones (knight.js), moving with every animation.
import * as THREE from 'three';

let D = null, loading = null;
export const humanData = () => D;
export function loadHuman() {
  if (!loading) loading = Promise.all([
    fetch(new URL('../../assets/human/human.json', import.meta.url)).then(r => r.json()),
    fetch(new URL('../../assets/human/human.bin', import.meta.url)).then(r => r.arrayBuffer()),
  ]).then(([m, buf]) => (D = unpack(m, buf)));
  return loading;
}
function unpack(m, buf) {
  const sp = t => ({ n: t.n, idx: new Uint16Array(buf, t.idx, t.n), d: new Int16Array(buf, t.d, t.n * 3), s: t.s });
  const types = {};
  for (const [k, T] of Object.entries(m.types)) types[k] = { base: new Int16Array(buf, T.base, m.N * 3), qs: T.qs, macro: Object.fromEntries(Object.entries(T.macro).map(([c, t]) => [c, sp(t)])) };
  const quads = new Uint16Array(buf, m.faces, m.quads * 4);
  return { N: m.N, NB: m.NB, Q: m.quads, quads, joints: m.joints, bones: m.bones, types,
    targets: Object.fromEntries(Object.entries(m.targets).map(([k, [a, b]]) => [k, [sp(a), sp(b)]])),
    skinIdx: new Uint8Array(buf, m.skinIdx, m.NB * 4), skinW: new Uint8Array(buf, m.skinW, m.NB * 4) };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MIX = ['min', 'average', 'max'];
const mix3 = v => (v < 0.5 ? [(0.5 - v) * 2, 1 - (0.5 - v) * 2, 0] : [0, 1 - (v - 0.5) * 2, (v - 0.5) * 2]);
function addSparse(P, t, w) { const k = t.s * w, { idx, d } = t; for (let j = 0; j < t.n; j++) { const i = idx[j] * 3; P[i] += d[j * 3] * k; P[i + 1] += d[j * 3 + 1] * k; P[i + 2] += d[j * 3 + 2] * k; } }
export const PARTS = ['head', 'torso', 'armUp', 'armLo', 'hand', 'thigh', 'shin', 'foot'];
const V3 = () => new THREE.Vector3();

// Maps a MakeHuman limb segment a→b onto a Knight segment A→B: `ref` fixes the twist (the elbow's hinge, or +x),
// the length stretches to the Knight's between the joints, girth (and anything past the ends) scales by s.
function limb(a, b, ref, A, B, refK, s, rigid = false) {
  const u = V3().subVectors(b, a), L = u.length(); u.divideScalar(L);
  const e2 = ref.clone().addScaledVector(u, -ref.dot(u)).normalize(), e3 = V3().crossVectors(u, e2);
  const U = V3().subVectors(B, A), LK = U.length(); U.divideScalar(LK);
  const E2 = refK.clone().addScaledVector(U, -refK.dot(U)).normalize(), E3 = V3().crossVectors(U, E2);
  const st = rigid ? s : LK / L;
  return (x, y, z, o) => {
    const dx = x - a.x, dy = y - a.y, dz = z - a.z, t = dx * u.x + dy * u.y + dz * u.z, r2 = (dx * e2.x + dy * e2.y + dz * e2.z) * s, r3 = (dx * e3.x + dy * e3.y + dz * e3.z) * s;
    const tt = rigid || (t >= 0 && t <= L) ? t * st : t < 0 ? t * s : LK + (t - L) * s;
    o[0] = A.x + U.x * tt + E2.x * r2 + E3.x * r3; o[1] = A.y + U.y * tt + E2.y * r2 + E3.y * r3; o[2] = A.z + U.z * tt + E2.z * r2 + E3.z * r3;
  };
}

// K: the Knight's rest skeleton { hipX, hipY, thigh, shin, shY, upArm, wrist, headY, headS }.
// Returns canonical rest positions (Knight body space), the rest bone positions, part / material per quad and the
// head landmarks body.js builds the face details from.
export function buildHuman(ap, K) {
  const T = D.types[ap.type] || D.types.a, N = D.N, NB = D.NB, P = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) P[i] = T.base[i] * T.qs;
  const mm = mix3(clamp(ap.muscle, 0, 1)), ww = mix3(clamp(0.5 + 0.5 * ap.build, 0, 1));
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const w = mm[a] * ww[b]; if (w > 1e-4 && !(a === 1 && b === 1)) addSparse(P, T.macro[`${MIX[a]}-${MIX[b]}`], w); }
  const det = (k, v) => { if (v && D.targets[k]) addSparse(P, D.targets[k][v < 0 ? 0 : 1], Math.min(1, Math.abs(v))); };
  for (const k of Object.keys(ap.face || {})) det(k, ap.face[k]);
  for (const k of ['shoulders', 'waist', 'hips', 'neck']) det(k, ap[k]);
  const J = n => { const ids = D.joints[n], v = V3(); for (const i of ids) { v.x += P[i * 3]; v.y += P[i * 3 + 1]; v.z += P[i * 3 + 2]; } return v.divideScalar(ids.length); };
  const S = { L: {}, R: {} };
  for (const sd of ['L', 'R']) for (const [k, n] of [['hip', 'upperleg01'], ['knee', 'lowerleg01'], ['ankle', 'foot'], ['sh', 'upperarm01'], ['elbow', 'lowerarm01'], ['wrist', 'wrist'], ['eye', 'eye'], ['nip', 'breast']])
    S[sd][k] = J(`${n}.${sd}:${k === 'nip' ? 'tail' : 'head'}`);
  const neck = J('neck02:head'), avg = (k, c) => (S.L[k][c] + S.R[k][c]) / 2;
  const s = (K.thigh + K.shin) / ((S.L.hip.distanceTo(S.L.ankle) + S.R.hip.distanceTo(S.R.ankle)) / 2);
  const z0 = avg('hip', 'z'), yH = avg('hip', 'y'), yS = avg('sh', 'y'), yN = neck.y, sc = s / K.headS;
  const shX = s * (Math.abs(S.L.sh.x) + Math.abs(S.R.sh.x)) / 2;
  // torso + hips: straight scale across, a piecewise vertical fit (hip joints → shoulders → neck)
  const fy = y => (y < yH ? K.hipY + (y - yH) * s : y < yS ? K.hipY + (y - yH) * (K.shY - K.hipY) / (yS - yH) : y < yN ? K.shY + (y - yS) * (K.headY - K.shY) / (yN - yS) : K.headY + (y - yN) * s);
  const torso = (x, y, z, o) => { o[0] = x * s; o[1] = fy(y); o[2] = (z - z0) * s; };
  const headZ = (neck.z - z0) * s;
  const head = (x, y, z, o) => { o[0] = (x - neck.x) * sc; o[1] = K.headY + (y - neck.y) * sc; o[2] = headZ + (z - neck.z) * sc; };
  const rest = { hips: [0, K.hipY, 0], torso: [0, K.hipY, 0], head: [0, K.headY, 0] }, F = { hips: torso, torso, head };
  const X = V3().set(1, 0, 0), NX = V3().set(-1, 0, 0), tmp = [0, 0, 0];
  for (const [sd, sx] of [['L', 1], ['R', -1]]) {
    const Q = S[sd], hipK = V3().set(sx * K.hipX, K.hipY, (Q.hip.z - z0) * s), kneeK = hipK.clone().setY(K.hipY - K.thigh), ankK = kneeK.clone().setY(K.hipY - K.thigh - K.shin);
    F['thigh' + sd] = limb(Q.hip, Q.knee, X, hipK, kneeK, X, s); F['shin' + sd] = limb(Q.knee, Q.ankle, X, kneeK, ankK, X, s);
    F['foot' + sd] = limb(Q.ankle, V3().subVectors(Q.ankle, Q.knee).add(Q.ankle), X, ankK, V3().subVectors(ankK, kneeK).add(ankK), X, s, true);
    const u = V3().subVectors(Q.elbow, Q.sh), f = V3().subVectors(Q.wrist, Q.elbow), hinge = V3().crossVectors(u, f).normalize();
    const shK = V3().set(sx * shX, K.shY, (Q.sh.z - z0) * s), elK = shK.clone().setY(K.shY - K.upArm), wrK = elK.clone().setY(K.shY - K.upArm - K.wrist);
    F['armUp' + sd] = limb(Q.sh, Q.elbow, hinge, shK, elK, NX, s); F['armLo' + sd] = limb(Q.elbow, Q.wrist, hinge, elK, wrK, NX, s);
    Object.assign(rest, { ['thigh' + sd]: [sx * K.hipX, K.hipY, 0], ['shin' + sd]: [sx * K.hipX, K.hipY - K.thigh, 0], ['foot' + sd]: [sx * K.hipX, K.hipY - K.thigh - K.shin, 0],
      ['armUp' + sd]: [sx * shX, K.shY, 0], ['armLo' + sd]: [sx * shX, K.shY - K.upArm, 0] });
    Q.fdir = f.normalize();
  }
  const FB = D.bones.map(n => F[n]), pos = new Float32Array(NB * 3), { skinIdx, skinW } = D;
  for (let i = 0; i < NB; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let ox = 0, oy = 0, oz = 0;
    for (let k = 0; k < 4; k++) { const w = skinW[i * 4 + k] / 255; if (!w) continue; FB[skinIdx[i * 4 + k]](x, y, z, tmp); ox += tmp[0] * w; oy += tmp[1] * w; oz += tmp[2] * w; }
    pos[i * 3] = ox; pos[i * 3 + 1] = oy; pos[i * 3 + 2] = oz;
  }

  // ---- parts (what armour hides) per quad; underclothes as signed distances (metres, > 0 inside: cloth shells in
  // knight.js sit on the skin there and dip under it outside, so their edges are clean lines); lip tint per vertex
  const vPart = new Uint8Array(NB), cloth = new Float32Array(NB), trim = new Float32Array(NB), lip = new Float32Array(NB);
  const thighLen = (S.L.hip.y - S.L.knee.y), shinLen = (S.L.knee.y - S.L.ankle.y), top = yH + 0.85, nipY = (S.L.nip.y + S.R.nip.y) / 2, loin = ap.under === 'loin';
  const mc = [J('oris03.L:head'), J('oris03.R:head')], mY = (mc[0].y + mc[1].y) / 2, mX = (Math.abs(mc[0].x) + Math.abs(mc[1].x)) / 2 * 1.06, mZ = (mc[0].z + mc[1].z) / 2, lk = 1 + 0.3 * ((ap.face && ap.face.lips) || 0);
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let i = 0; i < NB; i++) {
    const b = D.bones[skinIdx[i * 4]], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], sd = x >= 0 ? 'L' : 'R', Q = S[sd];
    const tw = (x - Q.wrist.x) * Q.fdir.x + (y - Q.wrist.y) * Q.fdir.y + (z - Q.wrist.z) * Q.fdir.z;
    let part = b === 'hips' || b === 'torso' ? 'torso' : b === 'head' ? 'head' : b.slice(0, -1);
    if (part === 'armLo' && tw > 0.12) part = 'hand';
    vPart[i] = PARTS.indexOf(part);
    let c = -1, t = -1;
    if (part === 'torso' || part === 'thigh') {
      c = loin ? Math.min(top - 0.2 - y, y - (yH - 0.75 + 0.62 * (Math.abs(x) - 0.25)))   // briefs: the leg opening runs from the crotch up to the outer hip
        : part === 'torso' ? top - y : Math.min(top - y, y - (yH - 0.38 * thighLen));
      if (part === 'torso') t = Math.min(top + (loin ? -0.16 : 0.05) - y, y - (top - (loin ? 0.36 : 0.17)));   // waistband / belt
    }
    if (ap.top && part === 'torso') c = Math.max(c, Math.min(y - (nipY - 0.7), nipY + 0.55 - y));
    if (ap.under === 'wraps') {
      if (part === 'armLo' || part === 'hand') c = Math.max(c, Math.min(tw + 1.3, 0.05 - tw));
      if (part === 'shin' || part === 'foot') c = Math.max(c, Math.min(y - (Q.ankle.y + 0.08 * shinLen), Q.ankle.y + 0.5 * shinLen - y));
    }
    cloth[i] = c * s; trim[i] = t * s;
    if (part === 'head') { const ey = (y - mY) / ((y > mY ? 0.13 : 0.15) * lk), ex = x / mX; lip[i] = (1 - sm(0.65, 1.05, ex * ex + ey * ey)) * sm(mZ - 0.16, mZ - 0.08, z); }
  }
  const Qn = D.Q, qPart = new Uint8Array(Qn), cnt = new Uint8Array(8);
  for (let q = 0; q < Qn; q++) { cnt.fill(0); for (let k = 0; k < 4; k++) cnt[vPart[D.quads[q * 4 + k]]]++; let bp = 0; for (let p = 1; p < 8; p++) if (cnt[p] > cnt[bp]) bp = p; qPart[q] = bp; }

  // ---- head landmarks, in the head bone's frame (unscaled; the bone's own scale applies on top)
  const hl = (v, o = V3()) => o.set((v.x - neck.x) * sc, (v.y - neck.y) * sc, headZ + (v.z - neck.z) * sc);
  const eyeY = (S.L.eye.y + S.R.eye.y) / 2;
  let zF = -1e9, zB = 1e9, top2 = -1e9, rx = 0, noseZ = -1e9, noseY = 0;
  for (let i = 0; i < NB; i++) {
    if (vPart[i] !== 0) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (Math.abs(x) < 0.3 && y > eyeY + 0.25 && y < eyeY + 0.9) zF = Math.max(zF, z);
    if (y > eyeY - 0.3 && y < eyeY + 0.6) zB = Math.min(zB, z);
    if (y > eyeY + 0.35 && y < eyeY + 1.0) rx = Math.max(rx, Math.abs(x));
    top2 = Math.max(top2, y);
    if (Math.abs(x) < 0.05 && y > mY + 0.15 && y < eyeY - 0.15 && z > noseZ) { noseZ = z; noseY = y; }
  }
  const C = hl(V3().set(0, eyeY, (zF + zB) / 2));
  const rel = v => hl(v).sub(C);
  const HM = {
    C, RX: rx * sc, RY: (top2 - eyeY) * sc, RZ: (zF - zB) / 2 * sc,
    eyes: [S.R.eye, S.L.eye].map(e => rel(e)), eyeR: 0.158 * sc * (1 + 0.12 * ((ap.face && ap.face.eyeSize) || 0)),
    mouthY: rel(V3().set(0, mY, mZ)).y, mouthW: mX / 1.06 * sc, noseY: rel(V3().set(0, noseY, noseZ)).y,
  };
  // head surface for the face details: vertices + triangles of the head part, relative to the head centre
  const hv = [], map = new Int32Array(NB).fill(-1);
  for (let i = 0; i < NB; i++) if (vPart[i] === 0) { map[i] = hv.length / 3; hv.push(pos[i * 3] - C.x, pos[i * 3 + 1] - K.headY - C.y, pos[i * 3 + 2] - C.z); }
  const ht = []; for (let q = 0; q < Qn; q++) { const a = D.quads[q * 4], b = D.quads[q * 4 + 1], c = D.quads[q * 4 + 2], d = D.quads[q * 4 + 3]; if (map[a] < 0 || map[b] < 0 || map[c] < 0 || map[d] < 0) continue; ht.push(map[a], map[b], map[c], map[a], map[c], map[d]); }
  Object.assign(HM, headSurface(new Float32Array(hv), ht));
  // loincloth flaps hang from the hips bone: front / back of the waist
  let fz = -1e9, bz = 1e9; for (let i = 0; i < NB; i++) { if (vPart[i] !== 1) continue; const y = pos[i * 3 + 1]; if (Math.abs(y - (K.hipY + 0.02)) < 0.03 && Math.abs(pos[i * 3]) < 0.06) { fz = Math.max(fz, pos[i * 3 + 2]); bz = Math.min(bz, pos[i * 3 + 2]); } }
  return { pos, rest, shX, qPart, cloth, trim, lip, HM, flapZ: [fz, bz] };
}

// The head surface for the face details: rays from the head centre (hair / beard / paint shells sit on the skin where
// each ray leaves it; brows and scars find the skin's depth the same way). Triangles are bucketed by direction, so a ray only
// tests the few it can hit.
function headSurface(v, tri) {
  const BW = 72, BH = 36, bins = Array.from({ length: BW * BH }, () => []), nt = tri.length / 3, nv = v.length / 3;
  const th = (x, z) => Math.atan2(x, z), ph = (x, y, z) => Math.acos(clamp(y / (Math.hypot(x, y, z) || 1), -1, 1));
  const TH = new Float32Array(nv), PH = new Float32Array(nv); for (let i = 0; i < nv; i++) { TH[i] = th(v[i * 3], v[i * 3 + 2]); PH[i] = ph(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); }
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    const t0 = Math.min(TH[a], TH[b], TH[c]), t1 = Math.max(TH[a], TH[b], TH[c]), p0 = Math.min(PH[a], PH[b], PH[c]), p1 = Math.max(PH[a], PH[b], PH[c]);
    const y0 = clamp(Math.floor(p0 / Math.PI * BH) - 1, 0, BH - 1), y1 = clamp(Math.floor(p1 / Math.PI * BH) + 1, 0, BH - 1);
    const all = t1 - t0 > Math.PI || p0 < 0.12 || p1 > Math.PI - 0.12, x0 = all ? 0 : Math.floor((t0 + Math.PI) / (2 * Math.PI) * BW) - 1, x1 = all ? BW - 1 : Math.floor((t1 + Math.PI) / (2 * Math.PI) * BW) + 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) bins[y * BW + ((x + BW) % BW)].push(t);
  }
  // farthest hit along the unit direction (dx, dy, dz) from the centre, -1 if none (Möller–Trumbore)
  const ray = (dx, dy, dz) => {
    const bx = Math.floor((th(dx, dz) + Math.PI) / (2 * Math.PI) * BW) % BW, by = clamp(Math.floor(ph(dx, dy, dz) / Math.PI * BH), 0, BH - 1); let best = -1;
    for (const t of bins[by * BW + bx]) {
      const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
      const e1x = v[b] - v[a], e1y = v[b + 1] - v[a + 1], e1z = v[b + 2] - v[a + 2], e2x = v[c] - v[a], e2y = v[c + 1] - v[a + 1], e2z = v[c + 2] - v[a + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
      const f = 1 / det, sx = -v[a], sy = -v[a + 1], sz = -v[a + 2], u = (sx * px + sy * py + sz * pz) * f; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) * f; if (w < 0 || u + w > 1) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) * f; if (d > best) best = d;
    }
    return best;
  };
  // skin depth seen from the front at (x, y): march the centre ray onto the point's line of sight
  const zAt = (x, y) => { let z = 0.09; for (let k = 0; k < 4; k++) { const l = Math.hypot(x, y, z), r = ray(x / l, y / l, z / l); if (r < 0) break; z = z / l * r; } return z; };
  return { ray, zAt };
}
