// The Ash Ascetic: a gaunt, ash-smeared sorcerer of the burning steps, with a bone staff and a small hand drum.
// A caster who keeps his distance.
//   Ember Bolts     three bolts in a fan (perfect-Ward them back)
//   Drum Rhythm     he beats the drum: a ground wave on every beat (jump in time); in phase 2 the last beat comes late
//   Ash Cloud       ash fills the air and your view closes in for a while; he slips away through it
//   Summoning       gold: he chants up ash wraiths (Spark him to stop it); at most three at a time
//   Staff Sweep     if you hug him: a sweep that knocks you back, then he blinks away
//   phase 2         the Pyre Ring: fire closes in from the edge of the steps (get close to him); Smoke Step: he
//                   vanishes and strikes from behind you
// Weak to frost; resists fire.
import * as THREE from 'three';
import { posed } from './kit.js';

const EMBER = '#ff8a4a';
function spot(X, x, z, dmin, dmax) {   // a walkable spot dmin..dmax from (x, z)
  for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28, d = dmin + Math.random() * (dmax - dmin), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (X.G.level.walkable(px, pz, 1)) return { x: px, z: pz }; }
  return null;
}
function blink(e, X, to) {
  if (!to) return; X.fx.P.smoke(e.x, 0.6, e.z, '#3a3634', 8, { size: 1.0, a: 0.35 });
  e.x = to.x; e.z = to.z; X.fx.P.smoke(e.x, 0.6, e.z, '#3a3634', 6, { size: 0.8, a: 0.3 }); X.sfx('blink', 60);
}
function bolts(e, B, X) {
  const p = X.G.P, a0 = Math.atan2(p.x - e.x, p.z - e.z), n = B.phase === 2 ? 5 : 3;
  for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.22;
    X.shoot(e.x + Math.sin(a) * 0.8, 1.7, e.z + Math.cos(a) * 0.8, Math.sin(a), Math.cos(a), { speed: 12, life: 2.6, dmg: 16, col: EMBER, src: e, r: 0.45 }); }
}
function drum(phase, rand) {
  const n = phase === 2 ? 5 : 4, hits = []; let t = 0;
  for (let i = 0; i < n; i++) { hits.push({ t, pose: i % 2 ? 'drumL' : 'drumR', fn: (e, B, X) => { X.rt.wave(e.x, e.z, 13, 14, 9, { k: 0.6, col: '#e88a58' }); X.sfx('slam', 40); X.fx.P.smoke(e.x, 0.2, e.z, '#3a3634', 3, { size: 0.8, a: 0.3 }); } });   // dim rings: several overlap
    t += i === n - 2 && phase === 2 ? 0.95 : 0.62; }   // phase 2: the last beat comes late
  return { hits };
}
function summon(e, B, X) {
  const alive = X.list.filter(o => o.ashAdd && !o.dead).length;
  for (let i = 0; i < Math.min(2, 3 - alive); i++) { const s = spot(X, e.x, e.z, 2, 4); if (!s) continue;
    const w = X.spawn('husk', s.x, s.z, { accent: '#d8cfc0', hpK: 0.6, scale: 0.85 }); w.ashAdd = true; X.fx.P.smoke(s.x, 0.4, s.z, '#3a3634', 10, { size: 1 }); }
  X.G.num(e.x, X.head(e) + 0.6, e.z, 'ASH WRAITHS', { txt: true, col: '#d8cfc0', small: true });
}
// phase 2: a ring of fire closes in from the edge of the steps; outside it, you burn
function pyre(e, B, X) {
  const c = X.G.level.rooms[0], R0 = c.r - 1, R1 = 6.5, T = 8, fx = X.fx, G = X.G; let tick = 0;
  B.pyre = true;
  fx.every(T, (dt, t) => {
    const k = t < 4 ? t / 4 : t < 6.5 ? 1 : 1 - (t - 6.5) / 1.5, R = R0 + (R1 - R0) * Math.max(0, k);
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; fx.P.fire(c.x + Math.sin(a) * R, 0.3, c.z + Math.cos(a) * R, 0.8, { n: 1 }); }
    tick -= dt; const p = G.P;
    if (tick <= 0 && !e.dead && Math.hypot(p.x - c.x, p.z - c.z) > R && G.pAbove() < 0.5) { tick = 0.45; G.hurtPlayer(8, { x: p.x, z: p.z, aoe: true }); }
    if (t >= T - 0.05) B.pyre = false;
  });
}

export const ascetic = {
  id: 'ascetic', name: 'The Ash Ascetic', accent: '#ff8a4a', hp: 1800, speed: 2.7, r: 0.7, xp: 420, mass: 18, keep: 7,
  foe: { poise: 140, weak: { cold: 1.35 }, resist: { fire: 0.5 }, rootK: 0.6, burnDps: 10 }, turn: 4, gap: [0.6, 1.2], slashCol: '#ffb08a',
  backoff: true,
  moves: [
    { id: 'bolts', range: [3, 30], weight: 2.6, cd: 1.5, windup: 0.7, track: 6, lockAt: 0.15, pose: 'cast', hits: [{ t: 0, fn: bolts }], rec: 0.7 },
    { id: 'drum', range: [0, 14], weight: 2.2, cd: 6, windup: 0.6, track: 0, pose: 'drumR', make: drum, hits: [], rec: 0.8 },
    { id: 'ash', range: [0, 40], weight: 1.4, cd: 16, windup: 0.8, track: 0, pose: 'cast',
      hits: [{ t: 0, fn: (e, B, X) => { X.G.ashT = 6; X.fx.P.smoke(e.x, 1, e.z, '#4a4644', 40, { size: 3, a: 0.45 }); X.G.num(e.x, X.head(e) + 0.6, e.z, 'ASH CLOUD', { txt: true, col: '#c8c0b8', small: true });
        blink(e, X, spot(X, X.G.P.x, X.G.P.z, 8, 12)); } }], rec: 0.5 },
    { id: 'summon', range: [0, 40], weight: 1.6, cd: 16, windup: 1.4, track: 0, pose: 'chant', hits: [{ t: 0, kind: 'gold', fn: summon }], rec: 0.6 },
    { id: 'staff', read: 'hug', range: [0, 3], cd: 3, windup: 0.36, track: 8, lockAt: 0.1, pose: 'sweep',
      hits: [{ t: 0, shape: 'cone', r: 3, arc: 2.4, dmg: 18, kb: 10 }], rec: 0.3, next: [{ id: 'away', p: 1 }] },
    { id: 'away', chainOnly: true, windup: 0.15, track: 0, pose: 'cast', hits: [{ t: 0, fn: (e, B, X) => blink(e, X, spot(X, X.G.P.x, X.G.P.z, 7, 10)) }], rec: 0.4 },
    { id: 'turn', read: 'behind', range: [0, 5], cd: 5, windup: 0.4, track: 14, lockAt: 0.12, pose: 'sweep', hits: [{ t: 0, shape: 'cone', r: 3.2, arc: 3.2, dmg: 16, kb: 8 }], rec: 0.5 },
    { id: 'pyre', phase: 2, range: [0, 40], weight: 2.6, cd: 14, windup: 1.0, track: 0, pose: 'chant', hits: [{ t: 0, fn: pyre }], rec: 0.8 },
    { id: 'smokestep', phase: 2, range: [0, 30], weight: 2.4, cd: 5, windup: 0.3, track: 0, pose: 'cast',
      start: (e, B, X) => { X.fx.P.smoke(e.x, 0.8, e.z, '#3a3634', 10, { size: 1.2, a: 0.4 }); e.M.g.visible = false; e.untargetable = true; },
      end: (e) => { e.M.g.visible = true; e.untargetable = false; },
      hits: [{ t: 0.6, fn: (e, B, X) => { const p = X.G.P, a = p.yaw + Math.PI, x = p.x + Math.sin(a) * 2.2, z = p.z + Math.cos(a) * 2.2; blink(e, X, X.G.level.walkable(x, z, 0.8) ? { x, z } : spot(X, p.x, p.z, 2, 3));
          e.yaw = Math.atan2(p.x - e.x, p.z - e.z); e.M.g.visible = true; e.untargetable = false; } },
        { t: 1.05, shape: 'cone', r: 3.2, arc: 2.2, dmg: 26, kb: 7, lead: 0.42, pose: 'sweep' }], rec: 0.8 },
  ],

  model(accent, H) {
    const { enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const skin = enemyMat('#a8a49e'), ashD = enemyMat('#6a6660'), hair = enemyMat('#2a2420'), cloth = enemyMat('#3a2a26'), bone = enemyMat('#d8d0bc'), bead = enemyMat('#4a2a1a'), eye = glowMat(accent, 3);
    const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.18, 1.0, 0); body.add(p); m(cyl(0.08, 0.1, 1.0, 5), skin, 0, -0.48, 0, p); return p; });
    const torso = new THREE.Group(); torso.position.y = 1.0; body.add(torso);
    m(new THREE.CylinderGeometry(0.34, 0.3, 0.4, 7), cloth, 0, 0.05, 0, torso);                 // the loincloth
    const chest = m(ico(0.32, 1), skin, 0, 0.6, 0, torso); chest.scale.set(1.05, 1.35, 0.7);    // gaunt
    for (let i = 0; i < 3; i++) m(new THREE.TorusGeometry(0.3 - i * 0.02, 0.03, 5, 14), bead, 0, 0.86 - i * 0.12, 0.03, torso).rotation.x = 1.2;   // strings of beads
    const headG = new THREE.Group(); headG.position.set(0, 1.18, 0.02); torso.add(headG);
    const head = m(ico(0.2, 1), skin, 0, 0, 0, headG); head.scale.set(0.95, 1.1, 1);
    m(new THREE.BoxGeometry(0.16, 0.025, 0.03), eye, 0, 0.02, 0.19, headG);
    const bun = m(ico(0.17, 1), hair, 0, 0.26, -0.04, headG); bun.scale.set(1, 1.3, 1);              // matted locks, piled high
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, lk = m(cyl(0.04, 0.025, 0.6, 4), hair, Math.sin(a) * 0.16, -0.18, Math.cos(a) * 0.16 - 0.04, headG); lk.rotation.x = Math.cos(a) * 0.2; }
    m(ico(0.12, 1), ashD, 0, -0.12, 0.08, headG).scale.set(1.1, 0.9, 0.8);                           // the beard
    const armL = new THREE.Group(); armL.position.set(-0.4, 0.92, 0); torso.add(armL); m(cyl(0.06, 0.07, 0.95, 5), skin, 0, -0.45, 0, armL);
    const drumG = new THREE.Group(); drumG.position.set(0, -0.95, 0.1); armL.add(drumG);   // the small hand drum
    for (const s of [-1, 1]) { const c = m(new THREE.ConeGeometry(0.13, 0.16, 8), cloth, 0, s * 0.08, 0, drumG); c.rotation.x = s > 0 ? Math.PI : 0; }
    const armR = new THREE.Group(); armR.position.set(0.4, 0.92, 0); torso.add(armR); m(cyl(0.06, 0.07, 0.95, 5), skin, 0, -0.45, 0, armR);
    const staff = new THREE.Group(); staff.position.set(0, -0.92, 0.05); armR.add(staff);
    m(cyl(0.035, 0.04, 2.6, 5), bone, 0, 0.2, 0, staff); m(ico(0.12, 0), bone, 0, 1.55, 0, staff);
    const ember = glowMat(EMBER, 2.2); const fire = m(ico(0.08, 0), ember, 0, 1.72, 0, staff);
    staff.rotation.x = -0.1;
    // [armR.x, armR.z, armL.x, armL.z, torso.x, torso.y]
    const POSES = {
      idle: [[-0.2, 0.1, -0.5, -0.2, 0.15, 0]],
      cast: [[-1.9, 0.1, -0.4, -0.2, -0.1, 0], [-1.4, 0.05, -0.4, -0.2, 0.15, 0]],
      chant: [[-2.6, 0.4, -2.5, -0.4, -0.25, 0]],
      drumR: [[-0.4, 0.1, -1.6, 0.6, 0.1, 0.3], [-0.4, 0.1, -1.0, 0.2, 0.2, -0.2]], drumL: [[-0.4, 0.1, -1.0, 0.2, 0.1, -0.2], [-0.4, 0.1, -1.6, 0.6, 0.2, 0.3]],
      sweep: [[-1.2, -1.2, -0.5, -0.2, 0.1, 0.8], [-1.2, 1.1, -0.5, -0.2, 0.25, -0.8]],
    };
    const cur = POSES.idle[0].slice();
    function anim(e, dt) {
      const B = e.B; posed(B, POSES, cur, dt);
      armR.rotation.x = cur[0]; armR.rotation.z = cur[1]; armL.rotation.x = cur[2]; armL.rotation.z = cur[3]; torso.rotation.x = cur[4]; torso.rotation.y = cur[5];
      body.position.y = Math.sin(H.G.time * 1.6) * 0.04;
      if (Math.random() < 0.3 && g.visible) { const p = new THREE.Vector3(); fire.getWorldPosition(p); H.fx.P.fire(p.x, p.y, p.z, 0.18, { n: 1 }); }
      if (g.visible && Math.random() < 0.12) H.fx.P.alpha({ x: e.x + (Math.random() - 0.5) * 0.8, y: 0.3, z: e.z + (Math.random() - 0.5) * 0.8, vy: 0.5, life: 1.6, size: 0.5, size1: 1.2, tile: 2, col: '#5a5654', a: 0.25 });
    }
    return { g, body, mats, legs, arms: null, head, h: 2.5, anim };
  },
};
