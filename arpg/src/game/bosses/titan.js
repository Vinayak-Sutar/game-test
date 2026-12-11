// The Drowned Titan: a giant torso risen from a lake beside a stone pier. You can't reach its body.
//   Hand Slam      delayed: a hand rises over you, hangs, and slams (the circle locks late). The hand then rests on the
//                  pier for ~2 s: strike it. Break a hand's poise and the Titan slumps and lays its head on the
//                  pier: strike the head (a riposte there is the big hit)
//   Lake Sweep     an arm sweeps low across the pier: jump it
//   Surge          it slaps the lake: a wave rolls over the pier, jump it
//   Spat Stones    rocks fall around you
//   phase 2        the lake rises: parts of the pier flood (step off them); Drowning Grasp (red): a hand drags along a
//                  line toward you
// Weak to storm (wet), resists frost.
import * as THREE from 'three';
import { poseInfo } from './engine.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const DOWN = 2.4, SLUMP = 5;

const slam = side => ({ id: 'slam' + side, range: [0, 40], weight: 3, cd: 2.5, windup: 1.0, hold: [0.2, 0.8], track: 3, lockAt: 0.4, pose: 'slam' + side,
  hits: [{ t: 0, shape: 'circle', target: true, r: 2.7, dmg: 40, kb: 7, lead: 1.4, side, wave: 4.5, waveDmg: 10,
    fn: (e, B, X, h) => { const tp = h.tp || { x: X.G.P.x, z: X.G.P.z }; B.handAt[side] = { x: tp.x, z: tp.z }; B.down[side] = DOWN; X.fx.shake(0.5); X.sfx('slam'); X.fx.P.debris(tp.x, 0.3, tp.z, '#6a6258', 16, 6); } }],
  rec: DOWN });
function rocks(e, B, X) {
  const p = X.G.P, n = B.phase === 2 ? 6 : 4; B.rocks = [];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, rr = i === 0 ? 0 : rnd(1.5, 6), x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
    const T = X.tele(x, z, { r: 2.0, dur: 1.3 + i * 0.15, col: '#ff7a2a', cue: 'shadow' }); e.teles.push(T); B.rocks.push(T); }
}
// phase 2: two of the pier's quarters flood for a while
function floodStart(e, B, X) {
  const pier = X.G.level.rooms.find(r => r.id === 'pier') || X.G.level.rooms[0], q = [0, 1, 2, 3].sort(() => Math.random() - 0.5).slice(0, 2), R = pier.r * 0.5;
  B.floodNext = q.map(i => { const a = i * Math.PI / 2 + Math.PI / 4; return { x: pier.x + Math.cos(a) * R, z: pier.z + Math.sin(a) * R, r: pier.r * 0.48 }; });
  for (const f of B.floodNext) { const T = X.tele(f.x, f.z, { r: f.r, dur: B.tl.firstAt, col: '#4a9ad8', cue: 'water' }); e.teles.push(T); }
}
function floodLand(e, B, X) {
  const scene = X.G.level.scene;
  for (const f of B.floodNext || []) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(f.r, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1e4a5a', roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.0, depthWrite: false }));
    mesh.position.set(f.x, 0.06, f.z); mesh.renderOrder = 3; scene.add(mesh); B.floods.push({ ...f, t: 6, tick: 0, mesh });
    X.fx.P.smoke(f.x, 0.3, f.z, '#2a3a40', 5, { size: 1.2, a: 0.22 }); }
  X.sfx('boom', 40); B.floodNext = null;
}

export const titan = {
  id: 'titan', name: 'The Drowned Titan', accent: '#6ac8e8', hp: 2600, speed: 0, r: 4.0, xp: 420, mass: 999, keep: 0,
  foe: { poise: 99999, weak: { light: 1.3 }, resist: { cold: 0.5 }, rootK: 0, noRoot: true, burnDps: 8 }, turn: 1.6, gap: [0.6, 1.3], slashCol: '#9ad8f0', p2speed: 1.1,
  untargetable: true, anchor: true,
  parts: [
    { id: 'handL', label: 'Left hand', poise: 150, dmgK: 0.8, r: 1.4, ripostable: false, exposed: e => !!(e.B && e.B.down.L > 0) },
    { id: 'handR', label: 'Right hand', poise: 150, dmgK: 0.8, r: 1.4, ripostable: false, exposed: e => !!(e.B && e.B.down.R > 0) },
    { id: 'head', label: 'Head', dmgK: 2.2, r: 1.7, exposed: e => !!(e.B && e.B.slump > 0) },
  ],
  moves: [
    slam('L'), slam('R'),
    { id: 'sweep', range: [0, 40], weight: 1.6, cd: 6, windup: 1.1, track: 2, lockAt: 0.5, pose: 'sweep',
      hits: [{ t: 0, shape: 'cone', r: 24, arc: 1.5, dmg: 28, kb: 8, ground: true, y: 0.6, lead: 1.1 }], rec: 1.0 },
    { id: 'surge', range: [0, 40], weight: 1.3, cd: 8, windup: 0.9, track: 0, pose: 'surge',
      hits: [{ t: 0, wave: 34, waveDmg: 22, waveSpeed: 10, fn: (e, B, X) => { X.fx.shake(0.4); X.sfx('boom'); X.fx.P.smoke(e.x, 0.3, e.z, '#2a3a40', 8, { size: 1.6, a: 0.25 }); } }], rec: 1.2 },
    { id: 'stones', range: [0, 40], weight: 1.2, cd: 7, windup: 0.6, pose: 'surge', hits: [], rec: 2.4, start: rocks,
      update(e, B, dt, X) { for (const T of B.rocks || []) if (!T.fired && T.t >= T.dur - 0.45) { T.fired = true; X.meteorRock(T); } } },
    { id: 'flood', phase: 2, range: [0, 40], weight: 3, cd: 9, windup: 1.5, track: 0, pose: 'surge', start: floodStart, hits: [{ t: 0, fn: floodLand }], rec: 0.8 },
    { id: 'grasp', phase: 2, range: [0, 40], weight: 2.8, cd: 7, windup: 0.9, track: 3, lockAt: 0.35, pose: 'slamR',
      hits: [{ t: 0, shape: 'line', len: 22, w: 2.4, dmg: 46, kind: 'red', kb: 9, grab: true, lead: 0.9 }], rec: 1.0 },
  ],
  init(e, B, X) { B.down = { L: 0, R: 0 }; B.handAt = { L: null, R: null }; B.slump = 0; B.floods = []; },
  onPartBreak(e, id, kind, X) {   // a broken hand: it slumps, head on the pier
    if (kind !== 'poise' || !id.startsWith('hand')) return;
    const B = e.B; B.down.L = B.down.R = 0; B.slump = SLUMP; e.c.stagger = Math.max(e.c.stagger, SLUMP); X.rt.abort(e);
    X.fx.shake(0.7); X.sfx('roar', 40); X.G.num(e.x, 6, e.z, 'IT SLUMPS: STRIKE THE HEAD', { txt: true, col: '#ffd860' });
  },
  poiseK: e => { const p = e.B && e.B.parts; if (!p) return 1; return Math.min(...p.filter(q => q.poiseMax).map(q => q.poise / q.poiseMax)); },

  model(accent, H) {
    const { enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const skin = enemyMat('#3a4a4c'), dark = enemyMat('#1e2a2c'), weed = enemyMat('#2a4a32'), stone = enemyMat('#5a5a56'), eye = glowMat(accent, 2);
    const pivot = new THREE.Group(); body.add(pivot);   // the slump tilts this forward
    const torso = m(ico(2.4, 1), skin, 0, 3.2, 0, pivot); torso.scale.set(1.25, 1.35, 0.9);
    const chest = m(ico(1.8, 1), dark, 0, 4.6, 0.5, pivot); chest.scale.set(1.5, 0.9, 0.8);
    for (let i = 0; i < 9; i++) { const w = m(new THREE.ConeGeometry(0.18, 1.6, 4), weed, (i - 4) * 0.5, 2.6 + (i % 3) * 0.7, 1.5, pivot); w.rotation.x = Math.PI; }
    for (let i = 0; i < 6; i++) { const b = m(ico(0.4, 0), stone, (i - 2.5) * 0.9, 5.4 + Math.sin(i) * 0.3, -0.6, pivot); b.scale.y = 0.6; }
    const headG = new THREE.Group(); headG.position.set(0, 6.6, 0.6); pivot.add(headG);
    const skull = m(ico(1.15, 1), dark, 0, 0, 0, headG); skull.scale.set(1, 0.9, 1.05);
    m(new THREE.BoxGeometry(1.4, 0.35, 0.9), stone, 0, -0.75, 0.5, headG);
    for (const s of [-1, 1]) m(new THREE.OctahedronGeometry(0.2), eye, s * 0.45, 0.15, 1.0, headG);
    const crown = m(cyl(0.9, 1.2, 0.5, 7), weed, 0, 0.9, 0, headG);
    // arms: shoulder → elbow → hand, posed every frame toward where the hand should be
    const arms = {};
    for (const [side, s] of [['L', -1], ['R', 1]]) {
      const shoulder = new THREE.Group(); shoulder.position.set(s * 3.0, 5.2, 0.2); pivot.add(shoulder);
      const upper = m(cyl(0.55, 0.7, 1, 6), skin, 0, 0, 0, body), lower = m(cyl(0.45, 0.6, 1, 6), skin, 0, 0, 0, body);
      const hand = new THREE.Group(); body.add(hand); const palm = m(ico(0.95, 0), dark, 0, 0, 0, hand); palm.scale.set(1.2, 0.55, 1.4);
      for (let f = 0; f < 4; f++) { const fg = m(cyl(0.16, 0.22, 1.0, 5), skin, (f - 1.5) * 0.42 * s, -0.1, 1.2, hand); fg.rotation.x = Math.PI / 2 - 0.3; }
      arms[side] = { s, shoulder, upper, lower, hand, cur: new THREE.Vector3(s * 4.2, 1.8, 2.6) };
    }
    const V = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), E = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const limb = (mesh, a, b, thick) => { mesh.position.copy(a).add(b).multiplyScalar(0.5); V.subVectors(b, a); const L = V.length(); mesh.scale.set(thick, L, thick); mesh.quaternion.setFromUnitVectors(UP, V.normalize()); };
    const toLocal = (x, y, z) => body.worldToLocal(V.set(x, y, z)).clone();
    let tilt = 0, rise = 0;
    function anim(e, dt) {
      const B = e.B, t = H.G.time; if (!B) return;
      for (const k of ['L', 'R']) B.down[k] = Math.max(0, B.down[k] - dt);
      B.slump = Math.max(0, B.slump - dt);
      // floods: hurt while standing in them, then drain
      const p = H.G.P;
      for (let i = B.floods.length - 1; i >= 0; i--) { const f = B.floods[i]; f.t -= dt; f.tick -= dt; f.mesh.material.opacity = Math.min(0.75, (6 - f.t) * 2, f.t * 0.8);
        if (f.tick <= 0 && f.t > 0.4 && Math.hypot(p.x - f.x, p.z - f.z) < f.r && H.G.pAbove() < 0.4) { f.tick = 0.5; H.G.hurtPlayer(8, { x: f.x, z: f.z, aoe: true }); }
        if (f.t <= 0) { f.mesh.parent && f.mesh.parent.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh.material.dispose(); B.floods.splice(i, 1); } }
      if (e.dead) return;
      rise += (1 - rise) * Math.min(1, dt * 0.8); pivot.position.y = -6 * (1 - rise) + Math.sin(t * 0.9) * 0.15;
      tilt += ((B.slump > 0 ? 1.15 : 0) - tilt) * Math.min(1, dt * (B.slump > 0 ? 2.5 : 1.5)); pivot.rotation.x = tilt;
      body.rotation.x = 0;
      body.updateMatrixWorld(true);
      const info = B.tl ? poseInfo(B.tl, B.t) : null, pose = info ? info.pose : 'idle';
      for (const side of ['L', 'R']) { const a = arms[side];
        let goal = V.set(a.s * 4.4, 1.2 + Math.sin(t * 0.8 + a.s) * 0.3, 2.8).clone(), rate = 3;
        if (B.down[side] > 0 && B.handAt[side]) { goal = toLocal(B.handAt[side].x, 0.45, B.handAt[side].z); rate = 30; }
        else if (pose === 'slam' + side && info && info.next) { const h = info.next, tp = h.tp || { x: p.x, z: p.z }, k = info.windK;
          const over = toLocal(tp.x, 7.5, tp.z), raised = V.set(a.s * 3.6, 9.5, 1.0).clone(); goal = raised.lerp(over, Math.min(1, k * 1.4)); rate = 4 + k * 6; }
        else if (pose === 'slamR' && side === 'R' && info && info.since >= 0 && B.m && B.m.id === 'grasp') { goal = toLocal(p.x, 0.5, p.z); rate = 12; }
        else if (pose === 'sweep' && info) { const k = info.next ? info.windK : 1; goal = V.set(-a.s * 6 * (info.next ? -1 : 1), 0.8, 5 + k * 3).clone(); rate = info.next ? 3 : 14; }
        else if (pose === 'surge' && info && info.next) { goal = V.set(a.s * 3.5, 8.5 * info.windK + 1, 2.5).clone(); rate = 6; }
        if (B.slump > 0) { goal = V.set(a.s * 5, 0.2, 4.5).clone(); rate = 4; }
        a.cur.lerp(goal, Math.min(1, dt * rate));
        a.shoulder.getWorldPosition(A); body.worldToLocal(A); Bv.copy(a.cur);
        E.copy(A).add(Bv).multiplyScalar(0.5); E.y += 1.6; E.x += a.s * 1.2;
        limb(a.upper, A, E, 1.9); limb(a.lower, E, Bv, 1.6); a.hand.position.copy(Bv); a.hand.rotation.y = Math.atan2(Bv.x - A.x, Bv.z - A.z) * 0.3;
      }
    }
    return { g, body, mats, legs: [], arms: null, head: skull, h: 7.5, anim, parts: { handL: arms.L.hand, handR: arms.R.hand, head: headG } };
  },
};
