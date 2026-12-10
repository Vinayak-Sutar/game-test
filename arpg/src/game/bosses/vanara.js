// The Vanara Champion: a giant ape warrior in a gold crown, swinging a great mace (a gada). Heavy and acrobatic.
//   Gada Swings     2–3 heavy swings; the last sometimes delayed
//   Leaping Pound   red: he bounds high and pounds where you stood; a ground wave follows (jump it)
//   Whirling Gada   gold to start (Spark it): he spins the mace and walks you down
//   Hurled Boulder  he tears up a rock and throws it at you (two in phase 2)
//   Seize and Throw red: a lunging grab
//   phase 2         he grows (to 1.5×): slower, far longer reach; Earth-Splitter: two pounds, each with a wide wave
// Weak to storm; resists fire.
import * as THREE from 'three';
import { posed, lob } from './kit.js';

// every reach grows with him
const big = fn => (phase, rand, e, B) => { const o = fn(phase, rand, e, B), k = e.scale;
  return { ...o, hits: o.hits.map(h => ({ ...h, r: h.r && h.r * k, len: h.len && h.len * k, w: h.w && h.w * k, wave: h.wave && h.wave * k, lunge: h.lunge && h.lunge * Math.sqrt(k) })) }; };
const fixed = hits => () => ({ hits });

function swings(phase, rand) {
  const n = 2 + (rand() < 0.5 ? 1 : 0), hits = []; let t = 0;
  for (let i = 0; i < n; i++) { const last = i === n - 1; if (last && rand() < 0.5) t += 0.5;
    hits.push({ t, shape: 'cone', r: 4.2, arc: 2.2, dmg: 30, kb: 6, lunge: 7, lungeT: 0.18, pose: i % 2 ? 'swingL' : 'swingR', lead: last ? 0.7 : 0.5 }); t += 0.72; }
  return { hits };
}
function spin() {
  const hits = []; for (let i = 0; i < 5; i++) hits.push({ t: i * 0.42, shape: 'circle', r: 3.6, dmg: 18, kb: 5, pose: 'spin', kind: i === 0 ? 'gold' : 'n', lead: i === 0 ? 0.8 : 0.35 });
  return { hits };
}
function rock(X) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), new THREE.MeshStandardMaterial({ color: '#5a5048', roughness: 0.95, flatShading: true })); m.castShadow = true; return () => m; }
function hurl(e, B, X) {
  const p = X.G.P, n = B.phase === 2 ? 2 : 1;
  for (let i = 0; i < n; i++) { const to = i === 0 ? { x: p.x, z: p.z } : { x: p.x + (p.x - e.x) * 0.25 + (Math.random() - 0.5) * 3, z: p.z + (p.z - e.z) * 0.25 + (Math.random() - 0.5) * 3 };
    lob(e, X, to, { mesh: rock(X), r: 2.4 * Math.sqrt(e.scale), dmg: 30, dur: 0.95 + i * 0.25, arc: 5, col: '#c89a5a' }); }
  X.sfx('slam', 60);
}
function splitter() {
  return { hits: [
    { t: 0.9, shape: 'circle', target: true, r: 3.2, dmg: 44, kind: 'red', kb: 8, leap: 0.9, leapH: 7, wave: 13, waveDmg: 20, lead: 1.3, pose: 'pound' },
    { t: 2.6, shape: 'circle', target: true, r: 3.2, dmg: 44, kind: 'red', kb: 8, leap: 0.9, leapH: 7, wave: 13, waveDmg: 20, lead: 1.2, pose: 'pound' }] };
}

export const vanara = {
  id: 'vanara', name: 'The Vanara Champion', accent: '#ffb040', hp: 2300, speed: 3.6, r: 1.2, xp: 420, mass: 50, keep: 3.8,
  foe: { poise: 220, weak: { light: 1.35 }, resist: { fire: 0.6 }, rootK: 0.4, burnDps: 14 }, turn: 3.5, gap: [0.5, 1.1], slashCol: '#ffc890', p2speed: 0.95, p2dmg: 1.2,
  moves: [
    { id: 'swings', range: [0, 4.6], weight: 3, cd: 0.6, windup: 0.6, hold: [0, 0.2], track: 4, lockAt: 0.25, pose: 'swingR', make: big(swings), hits: [], rec: 0.9 },
    { id: 'pound', range: [4, 16], weight: 2.2, cd: 5, windup: 0.55, hold: [0, 0.4], track: 4, lockAt: 0.45, pose: 'pound',
      make: big(fixed([{ t: 1.0, shape: 'circle', target: true, r: 3.0, dmg: 46, kind: 'red', kb: 8, leap: 1.0, leapH: 7, wave: 9, waveDmg: 18, lead: 1.4, pose: 'pound' }])), hits: [], rec: 1.6 },
    { id: 'spin', range: [0, 6], weight: 1.8, cd: 6, windup: 0.7, track: 3, lockAt: 0.2, pose: 'spin', make: big(spin), hits: [], rec: 1.4,
      update: (e, B, dt, X) => { if (B.t < B.tl.firstAt) return; const p = X.G.P, a = Math.atan2(p.x - e.x, p.z - e.z), sp = 2.6 * dt; e.x += Math.sin(a) * sp; e.z += Math.cos(a) * sp; } },
    { id: 'hurl', range: [6, 30], weight: 2, cd: 4, windup: 0.9, track: 6, lockAt: 0.2, pose: 'hurl', hits: [{ t: 0, fn: hurl }], rec: 0.9 },
    { id: 'seize', range: [0, 5], weight: 1.3, cd: 7, windup: 0.75, track: 5, lockAt: 0.3, pose: 'seize',
      make: big(fixed([{ t: 0, shape: 'line', len: 5, w: 1.9, dmg: 40, kind: 'red', grab: true, kb: 14, lunge: 12, lungeT: 0.22, pose: 'seize' }])), hits: [], rec: 1.2 },
    { id: 'turn', read: 'behind', range: [0, 6], cd: 5, windup: 0.5, track: 12, lockAt: 0.15, pose: 'swingL', make: big(fixed([{ t: 0, shape: 'cone', r: 4.4, arc: 3.2, dmg: 24, kb: 7 }])), hits: [], rec: 0.8 },
    { id: 'quake', phase: 2, range: [0, 18], weight: 3.2, cd: 7, windup: 0.6, track: 4, lockAt: 0.4, pose: 'pound', make: big(splitter), hits: [], rec: 1.8 },
  ],
  init(e, B) { B.grow = 1; },
  onPhase2(e, B, X) { B.grow = 1.5; X.G.num(e.x, X.head(e) + 1.6, e.z, 'HE GROWS', { txt: true, col: '#ffb040' }); },

  model(accent, H) {
    const { enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const fur = enemyMat('#9a5a26'), furD = enemyMat('#6a3a18'), face = enemyMat('#b84a2a'), gold = enemyMat('#c8962a', { metalness: 0.6, roughness: 0.35 }), cloth = enemyMat('#8a1e1a'), eye = glowMat(accent, 3);
    const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.45, 1.0, -0.1); body.add(p); m(cyl(0.26, 0.2, 1.0, 6), fur, 0, -0.48, 0, p); m(new THREE.BoxGeometry(0.4, 0.18, 0.62), furD, 0, -0.95, 0.12, p); return p; });
    const torso = new THREE.Group(); torso.position.y = 1.05; body.add(torso);
    const belly = m(ico(0.7, 1), fur, 0, 0.55, 0.05, torso); belly.scale.set(1.15, 1.0, 0.95);
    const chest = m(ico(0.78, 1), fur, 0, 1.35, 0.15, torso); chest.scale.set(1.45, 1.0, 1.0);
    m(new THREE.CylinderGeometry(0.85, 0.75, 0.32, 10), cloth, 0, 0.1, 0, torso);   // the waist sash
    m(new THREE.TorusGeometry(0.55, 0.08, 6, 12), gold, 0, 1.75, 0.2, torso).rotation.x = 1.3;   // a gold collar
    const headG = new THREE.Group(); headG.position.set(0, 1.95, 0.55); torso.add(headG);
    const skull = m(ico(0.42, 1), fur, 0, 0, 0, headG); skull.scale.set(1.05, 1.0, 1.0);
    const muzzle = m(ico(0.3, 1), face, 0, -0.14, 0.3, headG); muzzle.scale.set(1.2, 0.85, 0.8);
    for (const s of [-1, 1]) { m(new THREE.OctahedronGeometry(0.06), eye, s * 0.15, 0.08, 0.36, headG); m(ico(0.12, 0), face, s * 0.42, 0.02, 0, headG); }
    // the crown: a gold band with points
    m(new THREE.CylinderGeometry(0.4, 0.44, 0.16, 10), gold, 0, 0.32, -0.02, headG);
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.45; const pt = m(new THREE.ConeGeometry(0.07, 0.3, 4), gold, Math.sin(a) * 0.4, 0.52, Math.cos(a) * 0.4 - 0.02, headG); pt.rotation.x = 0.1; }
    const arm = s => { const a = new THREE.Group(); a.position.set(s * 1.1, 1.55, 0.1); torso.add(a); m(cyl(0.26, 0.2, 1.25, 6), fur, 0, -0.6, 0, a);
      const fore = new THREE.Group(); fore.position.y = -1.2; a.add(fore); m(cyl(0.2, 0.17, 1.1, 6), fur, 0, -0.5, 0, fore); m(ico(0.22, 0), furD, 0, -1.08, 0, fore); m(new THREE.TorusGeometry(0.2, 0.05, 5, 10), gold, 0, -0.2, 0, fore).rotation.x = Math.PI / 2; return { a, fore }; };
    const L = arm(-1), R = arm(1);
    // the gada: a long shaft and a great ribbed head
    const gada = new THREE.Group(); gada.position.set(0, -1.1, 0.05); R.fore.add(gada);
    m(cyl(0.07, 0.08, 2.3, 6), gold, 0, -0.75, 0, gada);
    const knob = m(ico(0.62, 1), gold, 0, -2.1, 0, gada); knob.scale.set(1, 1.15, 1);
    for (let i = 0; i < 3; i++) m(new THREE.TorusGeometry(0.62 - i * 0.12, 0.05, 5, 12), furD, 0, -1.9 - i * 0.22, 0, gada).rotation.x = Math.PI / 2;
    m(new THREE.ConeGeometry(0.12, 0.35, 5), gold, 0, -2.85, 0, gada).rotation.x = Math.PI;
    gada.rotation.x = -0.4;
    const tail = new THREE.Group(); tail.position.set(0, 0.35, -0.7); torso.add(tail);
    let seg = tail; for (let i = 0; i < 6; i++) { const t = new THREE.Group(); t.position.y = i ? 0.32 : 0; seg.add(t); m(cyl(0.1 - i * 0.01, 0.12 - i * 0.01, 0.36, 5), i > 3 ? furD : fur, 0, 0.16, 0, t); t.rotation.x = -0.35; seg = t; }
    // [R.a.x, R.a.z, R.fore.x, torso.y, torso.x, L.a.x, gada.x, body.y]
    const POSES = {
      idle: [[-0.3, 0.15, -0.3, 0, 0.35, -0.2, -0.4, 0]],
      swingR: [[-2.4, -0.9, -0.6, 0.8, 0.25, -0.3, -0.3, 0], [-1.0, 1.1, -0.2, -0.9, 0.5, -0.5, -0.6, -0.1]],
      swingL: [[-1.0, 1.1, -0.2, -0.9, 0.3, -0.3, -0.6, 0], [-2.2, -1.0, -0.5, 0.8, 0.5, -0.5, -0.3, -0.1]],
      pound: [[-3.0, 0.2, -0.4, 0, -0.2, -2.8, 0.1, 0.1], [-0.9, 0.1, -0.1, 0, 0.7, -1.0, -1.4, -0.35]],
      spin: [[-1.5, 1.4, 0, 0, 0.2, -1.5, -1.5, 0]],
      hurl: [[-0.5, 0.1, -0.2, 0.6, 0.8, -2.8, -0.4, -0.3], [-0.3, 0.1, -0.3, -0.6, -0.1, -2.2, -0.4, 0]],
      seize: [[-0.3, 0.15, -0.3, 0.3, 0.2, -1.2, -0.4, 0], [-1.5, 0.3, -0.1, 0, 0.6, -1.6, -0.4, -0.2]],
    };
    const cur = POSES.idle[0].slice(); let spinA = 0;
    function anim(e, dt) {
      const B = e.B, info = posed(B, POSES, cur, dt);
      R.a.rotation.x = cur[0]; R.a.rotation.z = cur[1]; R.fore.rotation.x = cur[2]; torso.rotation.y = cur[3]; torso.rotation.x = cur[4]; L.a.rotation.x = cur[5]; gada.rotation.x = cur[6]; body.position.y = cur[7];
      L.fore.rotation.x = -0.3;
      const spinning = info && info.pose === 'spin' && !info.next || B && B.m && B.m.id === 'spin' && B.t >= B.tl.firstAt;
      spinA = spinning ? spinA + dt * 15 : 0; body.rotation.y = spinA;
      tail.rotation.z = Math.sin(H.G.time * 2.2) * 0.25;
      if (B) { const k = B.grow ?? 1; if (Math.abs(e.scale - k) > 0.002) { e.scale += (k - e.scale) * Math.min(1, dt * 1.2); } g.scale.setScalar(e.scale); }
      if (B && B.air) g.position.y += B.air;
    }
    return { g, body, mats, legs, arms: null, head: skull, h: 3.6, anim };
  },
};
