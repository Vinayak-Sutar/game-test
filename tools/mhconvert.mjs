// Packs the MakeHuman base body (CC0) into assets/human/: one binary with the body mesh, its skin weights folded onto the
// Knight's 13 bones, the joint markers, and the shape targets the character creator uses.
//   node tools/mhconvert.mjs <path to makehuman/data>
// Source: https://github.com/makehumancommunity/makehuman (makehuman/data: 3dobjs/base.obj, rigs/default.mhskel,
// rigs/default_weights.mhw, targets/*). Units stay MakeHuman decimetres; src/actors/human.js scales and fits them.
import fs from 'fs';
import path from 'path';

const D = process.argv[2];
if (!D) { console.error('usage: node tools/mhconvert.mjs <makehuman/data>'); process.exit(1); }
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..', 'assets', 'human');
fs.mkdirSync(OUT, { recursive: true });

// ---- base mesh
const V = [], groups = {}; let g = null;
for (const l of fs.readFileSync(path.join(D, '3dobjs/base.obj'), 'utf8').split('\n')) {
  if (l.startsWith('v ')) { const [, x, y, z] = l.trim().split(/\s+/); V.push([+x, +y, +z]); }
  else if (l.startsWith('g ')) { g = l.slice(2).trim(); groups[g] ??= []; }
  else if (l.startsWith('f ')) groups[g].push(l.slice(2).trim().split(/\s+/).map(s => +s.split('/')[0] - 1));
}
const faces = groups.body; const NB = 1 + Math.max(...faces.flat());   // the body uses vertices 0…NB-1
if (faces.some(f => f.length !== 4)) throw new Error('expected quads');

// ---- joints: each is the mean of a few vertices (cube helpers, or a body vertex)
const sk = JSON.parse(fs.readFileSync(path.join(D, 'rigs/default.mhskel'), 'utf8'));
const LR = n => n.includes('*') ? [n.replace('*', 'L'), n.replace('*', 'R')] : [n];
const JOINTS = ['upperleg01.*:head', 'lowerleg01.*:head', 'foot.*:head', 'foot.*:tail', 'upperarm01.*:head', 'lowerarm01.*:head', 'wrist.*:head', 'finger3-1.*:head',
  'finger1-1.*:head', 'shoulder01.*:head', 'clavicle.*:head', 'breast.*:tail', 'eye.*:head', 'eye.*:tail', 'neck01:head', 'neck02:head', 'neck03:head', 'head:head', 'head:tail',
  'spine04:head', 'spine03:head', 'spine02:head', 'jaw:tail', 'oris03.*:head', 'oris04.*:head', 'oris05:head', 'oris06.*:head', 'special04:head', 'root:head']
  .flatMap(s => { const [b, e] = s.split(':'); return LR(b).map(n => `${n}:${e}`); });
const extra = [], remap = new Map(); for (let i = 0; i < NB; i++) remap.set(i, i);
const joints = {};
for (const j of JOINTS) {
  const [b, e] = j.split(':'), ids = sk.joints[sk.bones[b][e]];
  joints[j] = ids.map(i => { if (!remap.has(i)) { remap.set(i, NB + extra.length); extra.push(i); } return remap.get(i); });
}
const N = NB + extra.length, srcOf = i => (i < NB ? i : extra[i - NB]);

// ---- targets (sparse: index dx dy dz per line)
const tgtRaw = f => { const m = new Map(); for (const l of fs.readFileSync(path.join(D, 'targets', f), 'utf8').split('\n')) { if (!l || l[0] === '#') continue; const [i, x, y, z] = l.trim().split(/\s+/); m.set(+i, [+x, +y, +z]); } return m; };
const tgt = f => { const m = new Map(); for (const [i, d] of tgtRaw(f)) if (remap.has(i)) m.set(remap.get(i), d); return m; };   // kept vertices only, renumbered
const sum = (list) => { const m = new Map(); for (const [t, w] of list) for (const [i, d] of t) { const a = m.get(i) || [0, 0, 0]; m.set(i, a.map((v, k) => v + d[k] * w)); } return m; };

const chunks = [], meta = { N, NB, quads: faces.length, joints, types: {}, targets: {}, bones: null };
let off = 0;
const push = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); const o = off; off += b.length + pad; return o; };
const sparse = (m) => {   // → { n, idx, d, s } with Int16 deltas scaled by s
  const ent = [...m].filter(([, d]) => Math.max(...d.map(Math.abs)) > 2e-4).sort((a, b) => a[0] - b[0]);
  const mx = Math.max(1e-6, ...ent.flatMap(([, d]) => d.map(Math.abs))), s = mx / 32767;
  const idx = new Uint16Array(ent.map(e => e[0])), d = new Int16Array(ent.length * 3); ent.forEach(([, v], k) => v.forEach((x, c) => { d[k * 3 + c] = Math.round(x / s); }));
  return { n: ent.length, idx: push(idx), d: push(d), s };
};
// The base hands are open and spread; the Knight's are closed round a grip. Fingers curl toward the palm, each joint
// turning the rest of its finger (linear blend over the MakeHuman finger weights).
const mhw = JSON.parse(fs.readFileSync(path.join(D, 'rigs/default_weights.mhw'), 'utf8')).weights;
function curlHands(P) {
  const jp = (b, e) => { const ids = sk.joints[sk.bones[b][e]], v = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) v[k] += P[i][k] / ids.length; return v; };
  const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rot = (v, a, t) => { const c = Math.cos(t), s2 = Math.sin(t), d = dot(a, v), x = cross(a, v); return v.map((q, k) => q * c + x[k] * s2 + a[k] * d * (1 - c)); };
  const moved = new Map();
  for (const sd of ['L', 'R']) {
    const w = jp(`wrist.${sd}`, 'head'), ix = jp(`finger2-1.${sd}`, 'head'), pk = jp(`finger5-1.${sd}`, 'head');
    let n = nrm(cross(sub(ix, w), sub(pk, w))); if (n[1] > 0) n = n.map(x => -x);   // toward the palm (the rest pose's palms face down)
    for (let f = 1; f <= 5; f++) {
      const ang = f === 1 ? [0.2, 0.35, 0.3] : [0.85, 1.25, 0.7].map(a => a * (f === 2 ? 0.9 : 1));
      const js = [1, 2, 3].map(k => jp(`finger${f}-${k}.${sd}`, 'head')), dir = nrm(sub(jp(`finger${f}-1.${sd}`, 'tail'), js[0])), ax = nrm(cross(dir, n));
      // chain transform of bone k: turn about joint k by ang[k], then about each earlier joint
      const T = k => p => { let q = p; for (let j = k; j >= 0; j--) q = rot(sub(q, js[j]), ax, ang[j]).map((x, c) => x + js[j][c]); return q; };
      for (let k = 0; k < 3; k++) { const b = `finger${f}-${k + 1}.${sd}`, tf = T(k); for (const [i, wt] of mhw[b] || []) { const q = tf(P[i]), m = moved.get(i) || [0, 0, 0]; moved.set(i, m.map((x, c) => x + (q[c] - P[i][c]) * wt)); } }
    }
  }
  for (const [i, d] of moved) for (let k = 0; k < 3; k++) P[i][k] += d[k];
}
// two body types: type A = MakeHuman male, type B = female (race mix even), age 25; muscle × weight deltas on top
const QS = 1 / 2000;
for (const [type, gender] of [['a', 'male'], ['b', 'female']]) {
  const race = sum(['african', 'asian', 'caucasian'].map(r => [tgtRaw(`macrodetails/${r}-${gender}-young.target`), 1 / 3]));   // every vertex (the hand curl needs all joint markers)
  const P = V.map((v, i) => { const r = race.get(i) || [0, 0, 0]; return [v[0] + r[0], v[1] + r[1], v[2] + r[2]]; });
  curlHands(P);
  const base = new Int16Array(N * 3);
  for (let i = 0; i < N; i++) { const v = P[srcOf(i)]; for (let k = 0; k < 3; k++) base[i * 3 + k] = Math.round(v[k] / QS); }
  const T = { base: push(base), qs: QS, macro: {} };
  for (const m of ['min', 'average', 'max']) for (const w of ['min', 'average', 'max']) {
    if (m === 'average' && w === 'average') continue;
    T.macro[`${m}-${w}`] = sparse(tgt(`macrodetails/universal-${gender}-young-${m}muscle-${w}weight.target`));
  }
  meta.types[type] = T;
}
// detail sliders: [key, decr target(s), incr target(s)]
const LRt = (f) => [f.replace('*', 'l'), f.replace('*', 'r')];
const DETAIL = {
  faceW: ['head/head-scale-horiz-decr', 'head/head-scale-horiz-incr'], faceL: ['head/head-scale-vert-decr', 'head/head-scale-vert-incr'],
  jaw: ['chin/chin-bones-decr', 'chin/chin-bones-incr'], chin: ['chin/chin-prominent-decr', 'chin/chin-prominent-incr'],
  cheek: [LRt('cheek/*-cheek-bones-decr'), LRt('cheek/*-cheek-bones-incr')], brow: ['eyebrows/eyebrows-trans-backward', 'eyebrows/eyebrows-trans-forward'],
  eyeSize: [LRt('eyes/*-eye-scale-decr'), LRt('eyes/*-eye-scale-incr')], eyeGap: [LRt('eyes/*-eye-trans-in'), LRt('eyes/*-eye-trans-out')],
  eyeTilt: [LRt('eyes/*-eye-corner2-down'), LRt('eyes/*-eye-corner2-up')], noseLen: ['nose/nose-scale-vert-decr', 'nose/nose-scale-vert-incr'],
  noseW: ['nose/nose-scale-horiz-decr', 'nose/nose-scale-horiz-incr'], noseBridge: ['nose/nose-hump-decr', 'nose/nose-hump-incr'],
  lips: [['mouth/mouth-upperlip-volume-decr', 'mouth/mouth-lowerlip-volume-decr'], ['mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr']],
  mouthW: ['mouth/mouth-scale-horiz-decr', 'mouth/mouth-scale-horiz-incr'], ears: [LRt('ears/*-ear-scale-decr'), LRt('ears/*-ear-scale-incr')],
  shoulders: ['measure/measure-shoulder-dist-decr', 'measure/measure-shoulder-dist-incr'], waist: ['measure/measure-waist-circ-decr', 'measure/measure-waist-circ-incr'],
  hips: ['measure/measure-hips-circ-decr', 'measure/measure-hips-circ-incr'], neck: ['measure/measure-neck-circ-decr', 'measure/measure-neck-circ-incr'],
  chest: ['torso/torso-muscle-pectoral-decr', 'torso/torso-muscle-pectoral-incr'], belly: ['stomach/stomach-pregnant-decr', 'stomach/stomach-pregnant-incr'],
};
for (const [k, [dec, inc]] of Object.entries(DETAIL)) {
  const one = (fs2) => sum([fs2].flat().map(f => [tgt(f + '.target'), 1]));
  meta.targets[k] = [sparse(one(dec)), sparse(one(inc))];
}
// ---- quads
meta.faces = push(new Uint16Array(faces.flat()));
// ---- skin weights folded onto the Knight's bones (MakeHuman bone → [[knight bone, share], …])
const BONES = ['hips', 'torso', 'head', 'armUpR', 'armLoR', 'armUpL', 'armLoL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL'];
meta.bones = BONES;
const fold = (b) => {
  const s = b.endsWith('.L') ? 'L' : b.endsWith('.R') ? 'R' : '';
  if (/^(root|spine05|pelvis)/.test(b)) return [['hips', 1]];
  if (b === 'spine04') return [['hips', 0.5], ['torso', 0.5]];
  if (/^(spine0[123]|breast|clavicle|neck01)/.test(b)) return [['torso', 1]];
  if (/^shoulder01/.test(b)) return [['torso', 0.55], ['armUp' + s, 0.45]];
  if (b === 'neck02') return [['torso', 0.5], ['head', 0.5]];
  if (/^upperarm/.test(b)) return [['armUp' + s, 1]];
  if (/^(lowerarm|wrist|metacarpal|finger)/.test(b)) return [['armLo' + s, 1]];
  if (/^upperleg/.test(b)) return [['thigh' + s, 1]];
  if (/^lowerleg/.test(b)) return [['shin' + s, 1]];
  if (/^(foot|toe)/.test(b)) return [['foot' + s, 1]];
  return [['head', 1]];   // neck03, head, jaw, eyes, tongue and the face muscles
};
const W = Array.from({ length: NB }, () => new Map());
for (const [b, list] of Object.entries(mhw)) for (const [kb, share] of fold(b)) { const bi = BONES.indexOf(kb); for (const [i, w] of list) if (i < NB) W[i].set(bi, (W[i].get(bi) || 0) + w * share); }
const sIdx = new Uint8Array(NB * 4), sW = new Uint8Array(NB * 4); let bare = 0;
for (let i = 0; i < NB; i++) {
  let e = [...W[i]].sort((a, b) => b[1] - a[1]).slice(0, 4); if (!e.length) { e = [[0, 1]]; bare++; }
  const t = e.reduce((a, x) => a + x[1], 0); let rest = 255;
  e.forEach(([bi, w], k) => { const q = k === e.length - 1 ? rest : Math.round(w / t * 255); sIdx[i * 4 + k] = bi; sW[i * 4 + k] = q; rest -= q; });
}
meta.skinIdx = push(sIdx); meta.skinW = push(sW);
const bin = Buffer.concat(chunks);
fs.writeFileSync(path.join(OUT, 'human.bin'), bin);
fs.writeFileSync(path.join(OUT, 'human.json'), JSON.stringify(meta));
console.log(`vertices ${N} (${NB} body), quads ${faces.length}, unweighted ${bare}, bin ${(bin.length / 1024).toFixed(0)} KB`);
