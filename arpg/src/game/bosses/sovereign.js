// The Storm Sovereign: a crowned rider on a white war elephant, calling down lightning.
// Mounted (phase 1): the elephant is the body. Its forelegs are targets; the rider sits out of sword reach.
//   Trample Charge  gold: the elephant charges in a long line (Spark the rider to stop it)
//   Stomp           it rears and stomps: a blast around it, then a ground wave (jump)
//   Trunk Sweep     a wide sweep in front
//   Rear Kick       if you stay behind it
//   Sky Bolts       the rider calls lightning onto you, three strikes in a row (area: keep moving)
//   Thunder Bolts   the rider hurls bolts (perfect-Ward them back: they strike the rider)
//   Break a foreleg and the elephant kneels: the rider comes within reach of the sword (riposte him).
//   Spells and reflected bolts reach the rider at any time.
// Phase 2: the rider leaps down, the elephant leaves, and he fights on foot with a thunderbolt weapon:
//   Thunder Cuts (2–3), Lightning Dash (gold), storm strikes that follow you, Storm Nova (area, then a wave).
// Weak to frost; resists storm (more so on foot).
import * as THREE from 'three';
import { posed } from './kit.js';

const BOLT = '#b8d8ff';
const V3 = THREE.Vector3;
function sky(X, x, z) { X.fx.beam(new V3(x + (Math.random() - 0.5) * 2, 16, z + (Math.random() - 0.5) * 2), new V3(x, 0.1, z), { col: BOLT, w: 0.7, dur: 0.28, branches: 2, amp: 1.2, k: 1.8 });
  X.fx.P.flash(x, 0.6, z, BOLT, 1.4, 0.16); X.fx.P.sparks(x, 0.3, z, '#e0ecff', 14, 7, { size: 0.05 }); X.sfx('zap', 60); X.fx.shake(0.15); }
function strikes(n, gap) {
  return () => { const hits = []; for (let i = 0; i < n; i++) hits.push({ t: i * gap, shape: 'circle', target: true, r: 2.2, dmg: 22, kb: 5, aoe: true, lead: 0.95, pose: 'call', fn: (e, B, X, h) => sky(X, h.tp ? h.tp.x : X.G.P.x, h.tp ? h.tp.z : X.G.P.z) }); return { hits }; };
}
function vajra(e, B, X) {   // two bolts thrown from the rider
  const p = X.G.P, y = B.mounted ? 4.6 : 1.7, a0 = Math.atan2(p.x - e.x, p.z - e.z);
  for (const s of [-0.12, 0.12]) { const a = a0 + s; X.shoot(e.x + Math.sin(a) * 0.8, y, e.z + Math.cos(a) * 0.8, Math.sin(a), Math.cos(a), { speed: 17, life: 2.4, dmg: 22, col: BOLT, src: e, r: 0.5 }); }
  X.sfx('zap', 50);
}
function cuts(phase, rand) {
  const n = 2 + (rand() < 0.5 ? 1 : 0), hits = []; let t = 0;
  for (let i = 0; i < n; i++) { hits.push({ t, shape: 'cone', r: 3.8, arc: 2.0, dmg: 26, kb: 4, lunge: 8, lungeT: 0.16, pose: i % 2 ? 'cutL' : 'cutR', lead: 0.45,
    fn: (e, B, X) => { const f = [Math.sin(e.yaw), Math.cos(e.yaw)]; X.fx.beam(new V3(e.x, 1.6, e.z), new V3(e.x + f[0] * 3.5, 0.4, e.z + f[1] * 3.5), { col: BOLT, w: 0.35, dur: 0.15 }); } });
    t += 0.42 + rand() * 0.25; }
  return { hits };
}

export const sovereign = {
  id: 'sovereign', name: 'The Storm Sovereign', accent: '#9ac8ff', hp: 2600, speed: 3.2, r: 2.3, xp: 520, mass: 120, keep: 5,
  foe: { poise: 9999, weak: { cold: 1.3 }, resist: { light: 0.6 }, rootK: 0.3, burnDps: 14 }, turn: 2.2, gap: [0.6, 1.2], slashCol: '#c8e0ff', p2speed: 1.15,
  untargetable: true,
  poiseK: e => { const B = e.B; if (!B || !B.mounted) return e.c ? Math.max(0, e.c.poise) / 170 : 1; return Math.min(...B.parts.filter(q => q.poiseMax).map(q => q.poise / q.poiseMax)); },   // mounted: the weaker foreleg
  parts: [
    { id: 'legL', label: 'Left foreleg', node: 'legL', poise: 170, dmgK: 0.6, r: 1.0, ripostable: false, exposed: e => !!(e.B && e.B.mounted) },
    { id: 'legR', label: 'Right foreleg', node: 'legR', poise: 170, dmgK: 0.6, r: 1.0, ripostable: false, exposed: e => !!(e.B && e.B.mounted) },
    { id: 'rider', label: 'The rider', node: 'rider', dmgK: 1.5, r: 1.0, swordOk: e => !!(e.B && e.B.kneel > 0), exposed: e => !!(e.B && e.B.mounted) },
  ],
  moves: [
    { id: 'charge', maxPhase: 1, range: [7, 40], weight: 2, cd: 5, windup: 0.95, track: 3, lockAt: 0.35, pose: 'charge',
      hits: [{ t: 0, shape: 'line', len: 16, w: 3.2, dmg: 36, kind: 'gold', kb: 12, lunge: 24, lungeT: 0.55 }], rec: 1.4 },
    { id: 'stomp', maxPhase: 1, range: [0, 6], weight: 2.2, cd: 3, windup: 0.85, track: 2, lockAt: 0.3, pose: 'rear',
      hits: [{ t: 0, shape: 'circle', r: 4.8, dmg: 30, kb: 10, wave: 10, waveDmg: 16 }], rec: 1.2 },
    { id: 'trunk', maxPhase: 1, range: [0, 7.5], weight: 2.6, cd: 1, windup: 0.6, track: 6, lockAt: 0.2, pose: 'trunk',
      hits: [{ t: 0, shape: 'cone', r: 6.5, arc: 2.2, dmg: 26, kb: 11 }], rec: 0.8, next: [{ id: 'stomp', p: 0.3, if: 'near' }] },
    { id: 'kick', maxPhase: 1, read: 'behind', range: [0, 7], cd: 4, windup: 0.5, track: 0, pose: 'kick', hits: [{ t: 0, shape: 'cone', r: 5, arc: 1.8, yawOff: Math.PI, dmg: 24, kb: 12 }], rec: 0.7 },
    { id: 'bolts', range: [0, 40], weight: 2, cd: 5, windup: 0.7, track: 0, pose: 'call', make: strikes(3, 0.55), hits: [], rec: 0.8 },
    { id: 'vajra', range: [5, 40], weight: 1.8, cd: 3, windup: 0.75, track: 6, lockAt: 0.15, pose: 'throw', hits: [{ t: 0, fn: vajra }], rec: 0.6 },
    // on foot
    { id: 'vcuts', phase: 2, range: [0, 4.2], weight: 3, cd: 0.5, windup: 0.45, hold: [0, 0.2], track: 6, lockAt: 0.2, pose: 'cutR', make: cuts, hits: [], rec: 0.7 },
    { id: 'vdash', phase: 2, range: [4, 14], weight: 2, cd: 4, windup: 0.6, track: 4, lockAt: 0.25, pose: 'thrust',
      hits: [{ t: 0, shape: 'line', len: 12, w: 1.8, dmg: 30, kind: 'gold', kb: 7, lunge: 40, lungeT: 0.26, fn: (e, B, X) => X.fx.P.sparks(e.x, 1, e.z, BOLT, 20, 8, { size: 0.05 }) }], rec: 0.9 },
    { id: 'strikes', phase: 2, range: [0, 40], weight: 2.6, cd: 6, windup: 0.6, track: 0, pose: 'call', make: strikes(5, 0.42), hits: [], rec: 0.8 },
    { id: 'nova', phase: 2, range: [0, 6], weight: 2.2, cd: 7, windup: 1.0, track: 0, pose: 'call',
      start: (e, B, X) => X.fx.pillar(e.x, e.z, { r: 1.2, h: 12, col: BOLT, k: 1.4, dur: 1.0 }),
      hits: [{ t: 0, shape: 'circle', r: 5, dmg: 30, kb: 9, aoe: true, wave: 11, waveDmg: 16, fn: (e, B, X) => { for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; sky(X, e.x + Math.sin(a) * 3, e.z + Math.cos(a) * 3); } } }], rec: 1.1 },
    { id: 'turn', phase: 2, read: 'behind', range: [0, 6], cd: 4, windup: 0.4, track: 14, lockAt: 0.12, pose: 'cutL', hits: [{ t: 0, shape: 'cone', r: 3.8, arc: 3.2, dmg: 22, kb: 6 }], rec: 0.6 },
  ],
  init(e, B) { B.mounted = true; B.kneel = 0; B.down = 0; },
  // a broken foreleg: the elephant kneels and the rider comes within reach
  onPartBreak(e, id, kind, X) {
    const B = e.B; if (!B.mounted || !id.startsWith('leg') || kind !== 'poise') return;
    X.rt.abort(e); B.kneel = 5; e.c.stagger = 5; e.state = 'stagger';
    X.G.num(e.x, 3.2, e.z, 'IT KNEELS: STRIKE THE RIDER', { txt: true, col: '#ffd860' }); X.fx.shake(0.4); X.sfx('slam', 80);
  },
  // phase 2: the rider leaps down; the elephant leaves
  onPhase2(e, B, X) {
    B.mounted = false; B.kneel = 0; B.down = 1; e.untargetable = false; e.c.stagger = 0;
    e.T = { ...e.T, r: 0.8, speed: 4.4, mass: 26 }; e.c.def = { ...e.c.def, poise: 170, resist: { light: 0.4 } }; e.c.poise = 170;
    X.G.num(e.x, 3, e.z, 'HE DISMOUNTS', { txt: true, col: '#c8e0ff' });
  },

  model(accent, H) {
    const { enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const hide = enemyMat('#d8d4cc'), hideD = enemyMat('#a8a49c'), ivory = enemyMat('#f0e8d8'), gold = enemyMat('#c8962a', { metalness: 0.6, roughness: 0.35 }),
      cloth = enemyMat('#2a3a7a'), robe = enemyMat('#e8e4dc'), skin = enemyMat('#b88a64'), eye = glowMat(accent, 2.5);
    // ---- the elephant
    const ele = new THREE.Group(); body.add(ele);
    const trunkG = new THREE.Group(); trunkG.position.y = 2.6; ele.add(trunkG);
    const barrel = m(ico(1.5, 1), hide, 0, 0, 0, trunkG); barrel.scale.set(1.1, 1.0, 1.55);
    const legG = (x, z, front) => { const p = new THREE.Group(); p.position.set(x, 2.0, z); ele.add(p); m(cyl(0.42, 0.46, 2.0, 7), hide, 0, -1.0, 0, p); m(cyl(0.5, 0.5, 0.18, 8), hideD, 0, -1.95, 0, p); return p; };
    const fl = legG(-0.85, 1.4, true), fr = legG(0.85, 1.4, true), bl = legG(-0.85, -1.5), br = legG(0.85, -1.5);
    const headG = new THREE.Group(); headG.position.set(0, 0.7, 2.2); trunkG.add(headG);
    const skull = m(ico(0.9, 1), hide, 0, 0, 0, headG); skull.scale.set(1, 1.05, 0.95);
    for (const s of [-1, 1]) { const ear = m(new THREE.CircleGeometry(0.95, 10), hideD, s * 0.95, 0.05, -0.2, headG); ear.rotation.y = s * 1.2; ear.material.side = THREE.DoubleSide;
      const tusk = m(new THREE.ConeGeometry(0.11, 1.2, 6), ivory, s * 0.42, -0.6, 0.65, headG); tusk.rotation.x = 1.9; m(new THREE.OctahedronGeometry(0.07), eye, s * 0.42, 0.18, 0.78, headG); }
    m(new THREE.BoxGeometry(1.2, 0.5, 0.06), gold, 0, 0.55, 0.62, headG);   // the gold brow-plate
    const trunk = []; let seg = new THREE.Group(); seg.position.set(0, -0.4, 0.75); headG.add(seg);
    for (let i = 0; i < 6; i++) { const t = new THREE.Group(); t.position.y = i ? -0.36 : 0; seg.add(t); m(cyl(0.26 - i * 0.03, 0.22 - i * 0.03, 0.4, 6), hide, 0, -0.18, 0, t); trunk.push(t); seg = t; }
    // the howdah: a cloth-draped seat with a gold rim
    m(new THREE.BoxGeometry(2.2, 0.12, 2.6), cloth, 0, 1.45, -0.1, trunkG); m(new THREE.BoxGeometry(1.4, 0.5, 1.4), gold, 0, 1.75, -0.2, trunkG);
    for (const s of [-1, 1]) m(new THREE.BoxGeometry(0.06, 1.3, 2.4), cloth, s * 1.15, 0.9, -0.1, trunkG);
    const tail = m(cyl(0.06, 0.04, 1.2, 4), hideD, 0, -0.2, -2.3, trunkG); tail.rotation.x = 0.4;
    // ---- the rider (stays with the boss when the elephant leaves)
    const rider = new THREE.Group(); rider.position.set(0, 4.6, -0.2); body.add(rider);
    const rLegs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.18, 0.95, 0); rider.add(p); m(cyl(0.1, 0.12, 0.95, 5), robe, 0, -0.45, 0, p); return p; });
    const rt = new THREE.Group(); rt.position.y = 0.95; rider.add(rt);
    m(ico(0.36, 1), robe, 0, 0.45, 0, rt).scale.set(1.05, 1.2, 0.75); m(new THREE.TorusGeometry(0.3, 0.05, 5, 12), gold, 0, 0.72, 0.02, rt).rotation.x = 1.3;
    const rHead = new THREE.Group(); rHead.position.set(0, 0.98, 0); rt.add(rHead);
    m(ico(0.2, 1), skin, 0, 0, 0, rHead); m(new THREE.BoxGeometry(0.16, 0.025, 0.03), eye, 0, 0.02, 0.19, rHead);
    m(new THREE.CylinderGeometry(0.17, 0.22, 0.3, 8), gold, 0, 0.24, 0, rHead);   // the tall crown
    m(new THREE.ConeGeometry(0.14, 0.3, 8), gold, 0, 0.52, 0, rHead);
    const rArmL = new THREE.Group(); rArmL.position.set(-0.36, 0.7, 0); rt.add(rArmL); m(cyl(0.07, 0.08, 0.75, 5), skin, 0, -0.36, 0, rArmL);
    const rArmR = new THREE.Group(); rArmR.position.set(0.36, 0.7, 0); rt.add(rArmR); m(cyl(0.07, 0.08, 0.75, 5), skin, 0, -0.36, 0, rArmR);
    // the thunderbolt weapon: a short grip with pronged heads at both ends
    const vj = new THREE.Group(); vj.position.set(0, -0.78, 0.05); rArmR.add(vj); const vglow = glowMat(BOLT, 1.8);
    m(cyl(0.05, 0.05, 0.4, 6), gold, 0, 0, 0, vj);
    for (const s of [-1, 1]) { m(ico(0.09, 0), gold, 0, s * 0.24, 0, vj); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28, pr = m(new THREE.ConeGeometry(0.035, 0.32, 4), i ? gold : vglow, Math.sin(a) * 0.07, s * 0.42, Math.cos(a) * 0.07, vj); pr.rotation.x = s < 0 ? Math.PI : 0; } }
    vj.rotation.x = -1.2;
    const legs = [fl, fr, bl, br];
    // [rArmR.x, rArmR.z, rArmL.x, rt.y, rt.x, ele pitch (rear), trunk curl, rider drop]
    const POSES = {
      idle: [[-0.4, 0.1, -0.3, 0, 0.05, 0, 0.15, 0]],
      charge: [[-0.6, 0.2, -0.6, 0, 0.3, 0.05, 0.6, 0], [-0.6, 0.2, -0.6, 0, 0.3, 0.1, -0.2, 0]],
      rear: [[-2.6, 0.2, -2.4, 0, -0.2, -0.45, -0.8, 0], [-0.8, 0.2, -0.8, 0, 0.3, 0.12, 0.4, 0]],
      trunk: [[-0.4, 0.1, -0.3, 0, 0.05, 0, -1.2, 0], [-0.4, 0.1, -0.3, 0, 0.05, 0.05, 1.0, 0]],
      kick: [[-0.4, 0.1, -0.3, 0, 0.05, 0.25, 0.15, 0], [-0.4, 0.1, -0.3, 0, 0.05, -0.15, 0.15, 0]],
      call: [[-2.9, 0.2, -2.7, 0, -0.2, 0, 0.15, 0], [-2.4, 0.2, -2.2, 0, -0.1, 0, 0.15, 0]],
      throw: [[-2.8, -0.3, -0.6, 0.5, -0.1, 0, 0.15, 0], [-1.0, 0.2, -0.6, -0.4, 0.2, 0, 0.15, 0]],
      cutR: [[-1.4, -1.2, -0.4, 0.7, 0.1, 0, 0, 0], [-1.3, 1.0, -0.4, -0.8, 0.2, 0, 0, 0]], cutL: [[-1.3, 1.0, -0.4, -0.8, 0.1, 0, 0, 0], [-1.4, -1.2, -0.4, 0.7, 0.2, 0, 0, 0]],
      thrust: [[-0.9, 0.05, -0.5, 0.6, 0.3, 0, 0, 0], [-1.6, 0.0, -0.5, -0.2, 0.3, 0, 0, 0]],
    };
    const cur = POSES.idle[0].slice(); let left = false, drop = 0;
    const M = { g, body, mats, legs, arms: null, head: skull, h: 5.4, parts: { legL: fl, legR: fr, rider: rt } };
    M.anim = (e, dt) => {
      const B = e.B, info = posed(B, POSES, cur, dt);
      rArmR.rotation.x = cur[0]; rArmR.rotation.z = cur[1]; rArmL.rotation.x = cur[2]; rt.rotation.y = cur[3]; rt.rotation.x = cur[4];
      trunk.forEach((t, i) => (t.rotation.x = cur[6] * 0.3 + Math.sin(H.G.time * 1.5 + i * 0.6) * 0.06));
      if (!B) return;
      B.kneel = Math.max(0, (B.kneel || 0) - dt);
      if (B.mounted) {   // kneeling: the forelegs fold and the rider comes down within reach
        const k = B.kneel > 0 ? 1 : 0; drop += (k - drop) * Math.min(1, dt * 4);
        trunkG.rotation.x = cur[5] + drop * 0.32; trunkG.position.y = 2.6 - drop * 0.9; fl.rotation.x = fr.rotation.x = -drop * 1.1; fl.position.y = fr.position.y = 2.0 - drop * 0.7;
        rider.position.y = 4.6 - drop * 2.0; rider.position.z = -0.2 + drop * 0.9; rider.rotation.x = drop * 0.32;
      } else if (!left) {   // the dismount: the elephant walks off into the storm, the rider drops to the ground
        left = true; H.G.level.scene.attach(ele); const yaw = e.yaw, sx = ele.position.x, sz = ele.position.z;
        H.fx.every(3.2, (d, t) => { ele.position.x = sx + Math.sin(yaw + 2.6) * t * 5; ele.position.z = sz + Math.cos(yaw + 2.6) * t * 5; ele.rotation.y = yaw + 2.6; ele.position.y = t > 2.2 ? -(t - 2.2) * 4 : 0;
          if (t > 3.1) H.G.level.scene.remove(ele); });
        legs.splice(0, legs.length, ...rLegs); M.h = 2.6; M.head = rHead.children[0]; rider.position.set(0, 4.6, 0); rider.rotation.x = 0;
      }
      if (!B.mounted) { rider.position.y += (0 - rider.position.y) * Math.min(1, dt * 6); rider.position.z += (0 - rider.position.z) * Math.min(1, dt * 6); }
      vglow.color && B.phase === 2 && Math.random() < 0.3 && H.fx.P.add({ x: e.x + (Math.random() - 0.5), y: 1.6, z: e.z + (Math.random() - 0.5), life: 0.3, size: 0.08, tile: 1, col: BOLT, k: 1.6 });
      if (B.air) g.position.y += B.air;
    };
    return M;
  },
};
