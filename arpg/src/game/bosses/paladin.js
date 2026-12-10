// The Oathbound Paladin: a plated knight with a sword and a tower shield, and spells of light.
//   Oath Cuts       1–3 sword cuts on an uneven rhythm; a shield bash if you hug him
//   Radiant Spear   he hurls a spear of light (perfect-Ward it back at him)
//   Hallowed Ground circles of light rise under you, one after another (area: step out; the Ward can't stop it)
//   Prayer          gold: he kneels and prays; Spark him or he heals 8%
//   Shield Charge   when you keep away: he charges behind the shield
//   phase 2         the sword is wreathed in light (longer reach); Crossing Blades: light blades from both sides;
//                   three Hallowed circles; a volley of spears
// Resists storm; weak to fire.
import * as THREE from 'three';
import { posed } from './kit.js';

const LIGHT = '#ffe2a0';
function cuts(phase, rand, e, B) {
  const n = 1 + Math.floor(rand() * 3), R = phase === 2 ? 5.2 : 3.8, hits = []; let t = 0;
  for (let i = 0; i < n; i++) { hits.push({ t, shape: 'cone', r: R, arc: 1.9, dmg: 26, kb: 3, lunge: 6, lungeT: 0.16, pose: i % 2 ? 'cutL' : 'cutR', lead: 0.45 }); t += i % 2 ? 0.62 : 0.4 + rand() * 0.3; }
  return { hits, pose: 'cutR' };
}
function spearAt(e, B, X, yawOff = 0) {
  const p = X.G.P, a = Math.atan2(p.x - e.x, p.z - e.z) + yawOff, s = e.scale;
  X.shoot(e.x + Math.sin(a) * 1.1 * s, 2.0 * s, e.z + Math.cos(a) * 1.1 * s, Math.sin(a), Math.cos(a), { speed: 19, life: 2.2, dmg: 24, col: LIGHT, src: e, r: 0.5 });
  X.sfx('zap', 60);
}
function hallowed(n) {
  return (phase, rand) => { const hits = []; const k = phase === 2 ? n + 1 : n;
    for (let i = 0; i < k; i++) hits.push({ t: i * 0.55, shape: 'circle', target: true, r: 3.0, dmg: 26, kb: 5, aoe: true, lead: 1.1, pose: 'cast',
      fn: (e, B, X, h) => X.fx.pillar(h.tp ? h.tp.x : X.G.P.x, h.tp ? h.tp.z : X.G.P.z, { r: 1.6, h: 9, col: LIGHT, k: 1.6, dur: 0.5 }) });
    return { hits };
  };
}
function blades(e, B, X) {   // two blades of light gather at your sides, then fly in
  const p = X.G.P, a = Math.random() * Math.PI;
  for (const s of [-1, 1]) { const x = p.x + Math.cos(a) * 7 * s, z = p.z + Math.sin(a) * 7 * s;
    X.shoot(x, 1.2, z, 0, 0, { speed: 15, life: 2, dmg: 22, col: LIGHT, src: e, r: 0.55, delay: 0.75, aimed: true }); }
}

export const paladin = {
  id: 'paladin', name: 'The Oathbound Paladin', accent: '#ffd27a', hp: 1900, speed: 3.0, r: 0.95, xp: 380, mass: 34, keep: 3.2,
  foe: { poise: 190, weak: { fire: 1.3 }, resist: { light: 0.55 }, rootK: 0.5, burnDps: 14 }, turn: 4, gap: [0.5, 1.1], slashCol: '#ffd8a0',
  moves: [
    { id: 'cuts', range: [0, 4.2], weight: 3, cd: 0.5, windup: 0.5, hold: [0, 0.2], track: 5, lockAt: 0.22, make: cuts, hits: [], rec: 0.7,
      next: [{ id: 'bash', p: 0.25, if: 'near' }] },
    { id: 'bash', read: 'hug', range: [0, 2.8], cd: 4, windup: 0.32, track: 8, lockAt: 0.1, pose: 'bash',
      hits: [{ t: 0, shape: 'cone', r: 2.8, arc: 2.4, dmg: 14, kb: 13, y: 1.1 }], rec: 0.5, next: [{ id: 'cuts', p: 0.5 }] },
    { id: 'spear', range: [4, 30], weight: 2.2, cd: 3, windup: 0.85, track: 6, lockAt: 0.15, pose: 'throw',
      hits: [{ t: 0, fn: (e, B, X) => { if (B.phase === 2) { spearAt(e, B, X, -0.22); spearAt(e, B, X, 0); spearAt(e, B, X, 0.22); } else spearAt(e, B, X); } }], rec: 0.8 },
    { id: 'hallowed', range: [0, 30], weight: 1.8, cd: 6, windup: 0.6, track: 0, pose: 'cast', make: hallowed(2), hits: [], rec: 0.9 },
    { id: 'prayer', range: [4, 40], weight: 2, cd: 14, windup: 1.7, track: 0, pose: 'pray',
      start: (e, B, X) => { X.fx.pillar(e.x, e.z, { r: 1.4, h: 10, col: LIGHT, k: 1.4, dur: 1.7 }); X.G.num(e.x, X.head(e) + 0.8, e.z, 'PRAYER', { txt: true, col: '#ffd27a', small: true }); },
      hits: [{ t: 0, kind: 'gold', fn: (e, B, X) => { const amt = Math.round(e.maxHp * 0.08); e.hp = Math.min(e.maxHp, e.hp + amt);
        X.G.num(e.x, X.head(e) + 0.6, e.z, '+' + amt, { txt: true, col: '#ffe08a' }); X.fx.ring(e.x, e.z, { r: 3, col: LIGHT, k: 1.6, dur: 0.6 }); X.sfx('level', 60); } }], rec: 0.6 },
    { id: 'charge', range: [7, 40], weight: 1.8, cd: 5, windup: 0.75, track: 4, lockAt: 0.3, pose: 'bash',
      hits: [{ t: 0, shape: 'line', len: 12, w: 2.2, dmg: 30, kb: 10, lunge: 26, lungeT: 0.45 }], rec: 1.1, next: [{ id: 'cuts', p: 0.5, if: 'near' }] },
    { id: 'turn', read: 'behind', range: [0, 6], cd: 5, windup: 0.42, track: 14, lockAt: 0.12, pose: 'cutL',
      hits: [{ t: 0, shape: 'cone', r: 4, arc: 3.2, dmg: 22, kb: 6 }], rec: 0.7 },
    { id: 'blades', phase: 2, range: [0, 30], weight: 2.4, cd: 5, windup: 0.5, track: 0, pose: 'cast', hits: [{ t: 0, fn: blades }, { t: 0.5, fn: blades }], rec: 1.0 },
  ],
  onPhase2(e, B) { B.lit = true; },

  model(accent, H) {
    const { enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const plate = enemyMat('#b8b4ac', { metalness: 0.5, roughness: 0.45 }), dark = enemyMat('#3a3640'), gold = enemyMat('#b88a3a', { metalness: 0.6, roughness: 0.4 }), cloth = enemyMat('#e8e0d0'), eye = glowMat(accent, 3);
    const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.32, 1.3, 0); body.add(p); m(cyl(0.17, 0.22, 1.3, 6), plate, 0, -0.6, 0, p); m(new THREE.BoxGeometry(0.34, 0.2, 0.5), dark, 0, -1.24, 0.08, p); return p; });
    const torso = new THREE.Group(); torso.position.y = 1.35; body.add(torso);
    const chest = m(ico(0.6, 1), plate, 0, 0.72, 0, torso); chest.scale.set(1.15, 1.15, 0.78);
    m(new THREE.TorusGeometry(0.2, 0.045, 6, 14), gold, 0, 0.85, 0.47, torso); m(new THREE.CircleGeometry(0.1, 10), gold, 0, 0.85, 0.48, torso);   // the oath-sign: a sun disc
    const tabard = m(new THREE.BoxGeometry(0.62, 1.0, 0.05), cloth, 0, -0.15, 0.38, torso); tabard.rotation.x = 0.08;
    const cape = m(new THREE.BoxGeometry(1.1, 1.9, 0.05), enemyMat('#7a2a24'), 0, 0.15, -0.45, torso); cape.rotation.x = 0.12;
    for (const s of [-1, 1]) { const pa = m(ico(0.36, 0), plate, s * 0.72, 1.2, 0, torso); pa.scale.set(1.2, 0.75, 1.05); m(new THREE.BoxGeometry(0.5, 0.06, 0.4), gold, s * 0.72, 1.42, 0, torso); }
    const headG = new THREE.Group(); headG.position.set(0, 1.62, 0.04); torso.add(headG);
    const helm = m(cyl(0.25, 0.28, 0.58, 8), plate, 0, 0, 0, headG); m(new THREE.BoxGeometry(0.3, 0.04, 0.05), eye, 0, 0.04, 0.26, headG);
    m(new THREE.BoxGeometry(0.05, 0.4, 0.4), gold, 0, 0.36, 0, headG);
    const armL = new THREE.Group(); armL.position.set(-0.8, 1.12, 0); torso.add(armL); m(cyl(0.13, 0.16, 1.0, 5), plate, 0, -0.48, 0, armL);
    const shield = new THREE.Group(); shield.position.set(-0.12, -0.7, 0.35); armL.add(shield);
    m(new THREE.BoxGeometry(1.0, 1.5, 0.12), plate, 0, 0, 0, shield); m(new THREE.BoxGeometry(1.08, 1.58, 0.06), gold, 0, 0, -0.05, shield);
    m(new THREE.TorusGeometry(0.26, 0.05, 6, 16), gold, 0, 0.1, 0.08, shield); m(new THREE.CircleGeometry(0.14, 12), gold, 0, 0.1, 0.09, shield);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, ray = m(new THREE.BoxGeometry(0.05, 0.14, 0.04), gold, Math.sin(a) * 0.4, 0.1 + Math.cos(a) * 0.4, 0.08, shield); ray.rotation.z = -a; }
    const armR = new THREE.Group(); armR.position.set(0.8, 1.12, 0); torso.add(armR); m(cyl(0.13, 0.16, 1.0, 5), plate, 0, -0.48, 0, armR);
    const blade = new THREE.Group(); blade.position.set(0, -1.0, 0.1); armR.add(blade);
    m(new THREE.BoxGeometry(0.1, 0.4, 0.1), dark, 0, 0, 0, blade); m(new THREE.BoxGeometry(0.56, 0.09, 0.12), gold, 0, -0.2, 0, blade);
    const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#c8c4bc') }); const edge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.1, 0.26), edgeMat); edge.position.set(0, -1.25, 0); edge.castShadow = true; blade.add(edge);
    // [armR.x, armR.z, torso.y, blade.x, armL.x, torso.x (lean), body.y (kneel)]
    const POSES = {
      idle: [[-0.35, 0.1, 0, -1.35, -0.5, 0, 0]],
      cutR: [[-1.3, -1.25, 0.7, -1.2, -0.5, 0, 0], [-1.3, 1.0, -0.8, -1.4, -0.5, 0.1, 0]], cutL: [[-1.3, 1.0, -0.8, -1.4, -0.5, 0, 0], [-1.3, -1.25, 0.7, -1.2, -0.5, 0.1, 0]],
      bash: [[-0.3, 0.1, -0.5, -1.35, -1.4, 0.2, 0], [-0.3, 0.1, 0.4, -1.35, -1.6, 0.35, 0]],
      throw: [[-2.9, -0.3, 0.5, -0.3, -0.6, -0.1, 0], [-1.2, 0.2, -0.4, -1.4, -0.6, 0.2, 0]],
      cast: [[-2.6, 0.3, 0, -0.2, -0.6, -0.15, 0], [-2.9, 0.1, 0, -0.1, -0.6, -0.2, 0]],
      pray: [[-1.2, -0.6, 0, -2.9, -1.2, 0.35, -0.5]],
    };
    const cur = POSES.idle[0].slice();
    function anim(e, dt) {
      const B = e.B, info = posed(B, POSES, cur, dt);
      armR.rotation.x = cur[0]; armR.rotation.z = cur[1]; torso.rotation.y = cur[2]; blade.rotation.x = cur[3]; armL.rotation.x = cur[4]; torso.rotation.x = cur[5]; body.position.y = cur[6];
      const hk = info ? info.holdK : 0, lit = B && B.lit;
      edgeMat.color.setRGB(0.78 + hk * 1.2 + (lit ? 0.9 : 0), 0.77 + hk * 1.0 + (lit ? 0.75 : 0), 0.74 + hk * 0.6 + (lit ? 0.35 : 0));
      edge.scale.y = lit ? 1.45 : 1; edge.position.y = lit ? -1.7 : -1.25;
      if (lit && Math.random() < 0.4) { const p = new THREE.Vector3(); edge.getWorldPosition(p); H.fx.P.add({ x: p.x + (Math.random() - 0.5) * 0.5, y: p.y + (Math.random() - 0.5) * 1.4, z: p.z + (Math.random() - 0.5) * 0.5, vy: 0.8, life: 0.5, size: 0.12, size1: 0.02, tile: 0, col: LIGHT, k: 1.6 }); }
      if (B && B.air) g.position.y += B.air;
    }
    return { g, body, mats, legs, arms: null, head: helm, h: 3.3, anim };
  },
};
