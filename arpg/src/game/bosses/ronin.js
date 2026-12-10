// The Crimson Ronin: a swift swordsman in red lacquered armour. Teaches patience.
//   Iaido           from a held stance he draws and cuts through you in one dash; the hold varies (0.3–1.4 s)
//   Quick Cuts      2–4 fast cuts on an uneven rhythm
//   Crossing Dash   he dashes across the arena, cutting along the line (sometimes twice)
//   Counter Stance  gold: he waits, blade low. Strike him and he parries and cuts back at once.
//                   Wait it out (he cuts when it ends), or Spark him to break it.
//   Turning Cut     if you stay behind him
//   phase 2         afterimages: each cut is replayed by a red ghost 0.4 s later; quicker draws; Crimson Flurry
// Weak to frost; resists fire.
import * as THREE from 'three';
import { posed, echo } from './kit.js';

const ghost = (e, B, X, h) => { if (B.phase === 2) echo(e, X, h, 0.4); };
function quick(phase, rand) {
  const n = 2 + Math.floor(rand() * 3), hits = []; let t = 0;
  for (let i = 0; i < n; i++) { hits.push({ t, shape: 'cone', r: 3.4, arc: 1.8, dmg: 20, kb: 2.5, lunge: 8, lungeT: 0.14, pose: i % 2 ? 'cutL' : 'cutR', lead: 0.36, fn: ghost }); t += 0.26 + (rand() < 0.35 ? 0.4 : 0.06); }
  return { hits };
}
function iaido(phase) {
  return { hold: phase === 2 ? [0.15, 1.0] : [0.3, 1.4], hits: [{ t: 0, shape: 'line', len: 9, w: 1.7, dmg: 42, kb: 6, lunge: 38, lungeT: 0.2, pose: 'draw', lead: 0.7, fn: ghost }] };
}
function flurry(phase, rand) {
  const hits = []; let t = 0;
  for (let i = 0; i < 5; i++) { hits.push({ t, shape: 'cone', r: 3.6, arc: 2.0, dmg: 16, kb: 2, lunge: 7, lungeT: 0.12, pose: i % 2 ? 'cutL' : 'cutR', lead: 0.3 }); t += 0.22; }
  t += 0.5 + rand() * 0.6;
  hits.push({ t, shape: 'line', len: 10, w: 1.8, dmg: 40, kb: 7, lunge: 40, lungeT: 0.2, pose: 'draw', lead: 0.8, fn: ghost });
  return { hits };
}
// he parries a sword stroke during the Counter Stance and answers with a fast cut
const COUNTER = { id: 'counter', chainOnly: true, windup: 0.24, track: 10, lockAt: 0.1, pose: 'cutR', hits: [{ t: 0, shape: 'cone', r: 3.8, arc: 2.2, dmg: 34, kb: 8, lunge: 6, lungeT: 0.12, fn: ghost }], rec: 0.6 };

export const ronin = {
  id: 'ronin', name: 'The Crimson Ronin', accent: '#ff4a3a', hp: 1600, speed: 4.6, r: 0.8, xp: 380, mass: 24, keep: 3.4,
  foe: { poise: 150, weak: { cold: 1.35 }, resist: { fire: 0.6 }, rootK: 0.5, burnDps: 12 }, turn: 5, gap: [0.35, 0.9], slashCol: '#ff9a8a', p2speed: 1.2,
  backoff: true,
  moves: [
    { id: 'iaido', range: [0, 8], weight: 2.6, cd: 2, windup: 0.45, hold: [0.3, 1.4], track: 4, lockAt: 0.25, pose: 'draw', make: iaido, hits: [], rec: 1.1 },
    { id: 'quick', range: [0, 3.8], weight: 3, cd: 0.6, windup: 0.32, track: 7, lockAt: 0.16, pose: 'cutR', make: quick, hits: [], rec: 0.7 },
    { id: 'dash', range: [6, 30], weight: 2, cd: 4, windup: 0.5, track: 5, lockAt: 0.2, pose: 'draw',
      hits: [{ t: 0, shape: 'line', len: 14, w: 1.6, dmg: 30, kb: 6, lunge: 46, lungeT: 0.3, fn: ghost }], rec: 0.6, next: [{ id: 'dash2', p: 0.5 }] },
    { id: 'dash2', chainOnly: true, windup: 0.4, track: 8, lockAt: 0.15, pose: 'draw',
      hits: [{ t: 0, shape: 'line', len: 14, w: 1.6, dmg: 30, kb: 6, lunge: 46, lungeT: 0.3, fn: ghost }], rec: 1.0 },
    { id: 'stance', range: [0, 6], weight: 1.5, cd: 8, windup: 1.8, track: 3, lockAt: 0.3, pose: 'stance',
      start: (e, B, X) => { B.counter = true; X.G.num(e.x, X.head(e) + 0.7, e.z, 'COUNTER STANCE', { txt: true, col: '#ffd27a', small: true }); },
      end: (e, B) => { B.counter = false; },
      hits: [{ t: 0, shape: 'cone', r: 3.6, arc: 2.4, dmg: 22, kb: 5, kind: 'gold', fn: (e, B) => { B.counter = false; } }], rec: 0.8 },
    { id: 'turn', read: 'behind', range: [0, 6], cd: 4, windup: 0.36, track: 14, lockAt: 0.1, pose: 'cutL',
      hits: [{ t: 0, shape: 'cone', r: 3.8, arc: 3.2, dmg: 20, kb: 6 }], rec: 0.6 },
    { id: 'flurry', phase: 2, range: [0, 6], weight: 3.4, cd: 6, windup: 0.45, track: 6, lockAt: 0.2, pose: 'cutR', make: flurry, hits: [], rec: 1.3 },
    COUNTER,
  ],
  init(e, B, X) { B.X = X; B.counter = false; },
  // a sword stroke into the Counter Stance is parried (a Spark still breaks it)
  onHit(e, h, r) {
    const B = e.B; if (!B || !B.counter || e.state !== 'wind' || !B.m || B.m.id !== 'stance' || h.spark || !h.sword) return;
    r.dmg = 0; r.blocked = true; r.interrupted = false; r.staggered = false; e.c.stagger = 0; e.c.poise = Math.max(e.c.poise, 1); r.procs = []; r.combos = []; r.mana = 0;
    B.counter = false; const X = B.X; X.rt.abort(e); X.rt.begin(e, COUNTER);
    X.G.num(e.x, X.head(e) + 0.6, e.z, 'COUNTERED', { txt: true, col: '#ff6a4a' }); X.fx.hitstop(0.08); X.sfx('parry', 60);
    X.fx.P.sparks(e.x + Math.sin(e.yaw) * 0.7, 1.4, e.z + Math.cos(e.yaw) * 0.7, '#ffd8a0', 20, 7, { size: 0.05 });
  },

  model(accent, H) {
    const { enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const lac = enemyMat('#8a1c18', { metalness: 0.3, roughness: 0.4 }), dark = enemyMat('#1e1a1c'), cord = enemyMat('#c8a050'), cloth = enemyMat('#2a2426'), eye = glowMat(accent, 3);
    const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.26, 1.1, 0); body.add(p); m(cyl(0.2, 0.16, 1.1, 6), cloth, 0, -0.5, 0, p); m(new THREE.BoxGeometry(0.26, 0.16, 0.42), dark, 0, -1.04, 0.06, p); return p; });
    const torso = new THREE.Group(); torso.position.y = 1.15; body.add(torso);
    const chest = m(ico(0.5, 1), lac, 0, 0.62, 0, torso); chest.scale.set(1.05, 1.1, 0.75);
    for (let i = 0; i < 3; i++) m(new THREE.BoxGeometry(0.95 - i * 0.04, 0.1, 0.62), i % 2 ? cord : lac, 0, 0.3 - i * 0.16, 0, torso);   // laced plates
    for (const s of [-1, 1]) { const sode = m(new THREE.BoxGeometry(0.5, 0.06, 0.5), lac, s * 0.66, 0.98, 0, torso); sode.rotation.z = s * 0.5; m(new THREE.BoxGeometry(0.06, 0.55, 0.45), lac, s * 0.82, 0.08, 0, torso); }
    const headG = new THREE.Group(); headG.position.set(0, 1.4, 0.02); torso.add(headG);
    const helm = m(ico(0.28, 1), lac, 0, 0.04, 0, headG); helm.scale.set(1.1, 0.9, 1.1);
    m(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 10), lac, 0, -0.08, -0.02, headG);   // the neck guard brim
    m(new THREE.BoxGeometry(0.34, 0.2, 0.08), dark, 0, -0.06, 0.24, headG);              // the mask
    m(new THREE.BoxGeometry(0.22, 0.03, 0.04), eye, 0, 0.0, 0.29, headG);
    for (const s of [-1, 1]) { const horn = m(new THREE.BoxGeometry(0.05, 0.5, 0.05), cord, s * 0.16, 0.36, 0.18, headG); horn.rotation.z = -s * 0.55; }
    const armL = new THREE.Group(); armL.position.set(-0.66, 0.95, 0); torso.add(armL); m(cyl(0.11, 0.13, 0.9, 5), cloth, 0, -0.42, 0, armL);
    const armR = new THREE.Group(); armR.position.set(0.66, 0.95, 0); torso.add(armR); m(cyl(0.11, 0.13, 0.9, 5), cloth, 0, -0.42, 0, armR);
    const sheath = m(new THREE.BoxGeometry(0.08, 0.08, 1.3), dark, -0.42, -0.05, 0.1, torso); sheath.rotation.y = 0.35; sheath.rotation.x = 0.25;
    const blade = new THREE.Group(); blade.position.set(0, -0.9, 0.08); armR.add(blade);
    m(new THREE.BoxGeometry(0.07, 0.36, 0.07), dark, 0, 0.05, 0, blade); m(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 8), cord, 0, -0.14, 0, blade);
    const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#d0ccc8') }); const edge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.12), edgeMat); edge.position.set(0, -0.9, 0.04); edge.rotation.x = 0.06; edge.castShadow = true; blade.add(edge);
    // [armR.x, armR.z, torso.y, blade.x, armL.x, torso.x, body.y]
    const POSES = {
      idle: [[-0.5, 0.15, 0, -1.4, -0.3, 0.05, 0]],
      cutR: [[-1.4, -1.3, 0.8, -1.2, -0.4, 0.1, 0], [-1.3, 1.1, -0.9, -1.45, -0.4, 0.2, 0]], cutL: [[-1.3, 1.1, -0.9, -1.45, -0.4, 0.1, 0], [-1.4, -1.3, 0.8, -1.2, -0.4, 0.2, 0]],
      draw: [[0.25, 0.9, -0.9, -2.6, 0.3, 0.35, -0.25], [-1.5, -1.2, 0.9, -1.4, -0.9, 0.2, -0.1]],
      stance: [[0.1, 0.5, -0.4, -2.2, 0.1, 0.2, -0.3], [-1.3, 1.1, -0.9, -1.45, -0.4, 0.2, 0]],
    };
    const cur = POSES.idle[0].slice();
    function anim(e, dt) {
      const B = e.B, info = posed(B, POSES, cur, dt);
      armR.rotation.x = cur[0]; armR.rotation.z = cur[1]; torso.rotation.y = cur[2]; blade.rotation.x = cur[3]; armL.rotation.x = cur[4]; torso.rotation.x = cur[5]; body.position.y = cur[6];
      // the blade gathers light through a held draw; a pale gleam in the Counter Stance
      const hk = info ? info.holdK : 0, st = B && B.counter;
      edgeMat.color.setRGB(0.82 + hk * 1.4 + (st ? 0.6 : 0), 0.8 + hk * 0.5 + (st ? 0.5 : 0), 0.78 + hk * 0.3 + (st ? 0.2 : 0));
      if (B && B.air) g.position.y += B.air;
    }
    return { g, body, mats, legs, arms: null, head: helm, h: 2.7, anim };
  },
};
