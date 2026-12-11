// The Gatekeeper: a tall armoured duelist with a greatblade. Teaches delayed swings and reading strings.
//   Measured Cuts   1–4 cuts on an uneven rhythm, often ending in a delayed overhead (held 0.4–0.9 s)
//   Lunging Thrust  gold, 8 m: Spark interrupts it; a whiff leaves him open for 1.3 s
//   Rising Cleave   held low 0.6–1.0 s, then a wide upward cut
//   Shoulder Check  if you hug him: fast, small, knocks you back
//   Turning Cut     if you stay behind him: he spins and cuts
//   Charge          when you keep your distance
//   reads           drinking a flask within reach draws the Thrust
//   phase 2         the blade ignites (resists fire): cuts leave burning ground; Leaping Slam (red) with a shockwave to jump
import { poseInfo } from './engine.js';

const cut = (id, windup, yawOff, next, o = {}) => ({ id, chainOnly: true, windup, track: 5, lockAt: 0.22, pose: yawOff > 0 ? 'cutL' : 'cutR',
  hits: [{ t: 0, shape: 'cone', r: 3.8, arc: 1.9, dmg: 26, kb: 3, lunge: 7, lungeT: 0.18 }], rec: o.rec ?? 0.5, next });

export const gatekeeper = {
  id: 'gatekeeper', name: 'The Gatekeeper', accent: '#ffb860', hp: 1400, speed: 3.1, r: 0.9, xp: 260, mass: 30, keep: 3.0,
  foe: { poise: 160, weak: { light: 1.4 }, rootK: 0.5, burnDps: 14 }, turn: 4, gap: [0.45, 1.0], slashCol: '#ffd8a0', fireTrail: true,
  moves: [
    { id: 'cuts', range: [0, 3.8], weight: 3, windup: 0.55, hold: [0, 0.15], track: 5, lockAt: 0.22, pose: 'cutR',
      hits: [{ t: 0, shape: 'cone', r: 3.8, arc: 1.9, dmg: 26, kb: 3, lunge: 7, lungeT: 0.18 }], rec: 0.55,
      next: [{ id: 'cut2', p: 0.75, if: 'near' }, { id: 'over', p: 0.4 }] },
    cut('cut2', 0.35, 1, [{ id: 'cut3', p: 0.6, if: 'near' }, { id: 'over', p: 0.6 }]),
    cut('cut3', 0.28, -1, [{ id: 'cut4', p: 1, if: 'p2' }, { id: 'over', p: 0.7 }]),          // the quick one: catches a roll
    cut('cut4', 0.45, 1, [{ id: 'over', p: 1 }]),
    { id: 'over', chainOnly: true, windup: 0.5, hold: [0.4, 0.9], track: 4, lockAt: 0.3, pose: 'over',
      hits: [{ t: 0, shape: 'line', len: 4.8, w: 1.7, dmg: 38, kb: 5, lunge: 5, lungeT: 0.15 }], rec: 1.4 },
    { id: 'thrust', range: [3.4, 9], weight: 2, cd: 3, windup: 0.85, track: 3, lockAt: 0.3, pose: 'thrust',
      hits: [{ t: 0, shape: 'line', len: 8.5, w: 1.5, dmg: 30, kind: 'gold', kb: 6, lunge: 20, lungeT: 0.3 }], rec: 1.3 },
    { id: 'thrustRead', read: 'flask', range: [0, 10], windup: 0.6, track: 6, lockAt: 0.2, pose: 'thrust',
      hits: [{ t: 0, shape: 'line', len: 9, w: 1.5, dmg: 32, kind: 'gold', kb: 6, lunge: 22, lungeT: 0.32 }], rec: 1.3 },
    { id: 'cleave', range: [0, 5], weight: 1.6, cd: 4, windup: 0.5, hold: [0.6, 1.0], track: 3.5, lockAt: 0.3, pose: 'low',
      hits: [{ t: 0, shape: 'cone', r: 5, arc: 2.1, dmg: 34, kb: 6, lunge: 4 }], rec: 1.2 },
    { id: 'shove', read: 'hug', range: [0, 2.8], cd: 4, windup: 0.36, track: 8, lockAt: 0.1, pose: 'shove',
      hits: [{ t: 0, shape: 'cone', r: 2.8, arc: 2.4, dmg: 14, kb: 12, y: 1.1 }], rec: 0.4, next: [{ id: 'over', p: 0.5 }] },
    { id: 'turn', read: 'behind', range: [0, 6], cd: 5, windup: 0.42, track: 14, lockAt: 0.12, pose: 'cutL',
      hits: [{ t: 0, shape: 'cone', r: 4, arc: 3.2, dmg: 24, kb: 6 }], rec: 0.7 },
    { id: 'charge', range: [8, 40], weight: 2, cd: 5, windup: 0.7, track: 4, lockAt: 0.3, pose: 'thrust',
      hits: [{ t: 0, shape: 'line', len: 12, w: 2, dmg: 30, kb: 8, lunge: 24, lungeT: 0.45 }], rec: 1.1, next: [{ id: 'cuts', p: 0.5, if: 'near' }] },
    { id: 'leap', phase: 2, range: [4, 15], weight: 2.2, cd: 6, windup: 0.6, hold: [0, 0.4], track: 4, lockAt: 0.45, pose: 'over',
      hits: [{ t: 1.0, shape: 'circle', target: true, r: 2.8, dmg: 48, kind: 'red', kb: 8, leap: 1.0, leapH: 6, wave: 8, waveDmg: 18, lead: 1.4 }], rec: 1.6 },
  ],
  onPhase2(e, B) { e.c.def = { ...e.c.def, resist: { fire: 0.5 } }; B.lit = true; },

  model(accent, H) {
    const { THREE, enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const plate = enemyMat('#6c6670'), dark = enemyMat('#2a262c'), cloth = enemyMat('#5a2a24'), eye = glowMat(accent, 5);
    const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.32, 1.35, 0); body.add(p); m(cyl(0.16, 0.22, 1.35, 6), plate, 0, -0.62, 0, p); m(new THREE.BoxGeometry(0.34, 0.2, 0.5), dark, 0, -1.28, 0.08, p); return p; });
    const torso = new THREE.Group(); torso.position.y = 1.4; body.add(torso);
    const chest = m(ico(0.62, 1), plate, 0, 0.75, 0, torso); chest.scale.set(1.1, 1.15, 0.75);
    m(new THREE.ConeGeometry(0.75, 1.1, 6, 1, true), cloth, 0, 0.05, 0, torso).material.side = THREE.DoubleSide;
    for (const s of [-1, 1]) { const pa = m(ico(0.34, 0), plate, s * 0.72, 1.25, 0, torso); pa.scale.set(1.2, 0.7, 1); }
    const headG = new THREE.Group(); headG.position.set(0, 1.62, 0.05); torso.add(headG);
    const helm = m(cyl(0.26, 0.3, 0.55, 6), dark, 0, 0, 0, headG); m(new THREE.BoxGeometry(0.06, 0.4, 0.55), plate, 0, 0.32, 0, headG);
    m(new THREE.BoxGeometry(0.3, 0.05, 0.05), eye, 0, 0.02, 0.27, headG);
    const armL = new THREE.Group(); armL.position.set(-0.78, 1.15, 0); torso.add(armL); m(cyl(0.13, 0.16, 1.05, 5), plate, 0, -0.5, 0, armL);
    const armR = new THREE.Group(); armR.position.set(0.78, 1.15, 0); torso.add(armR); m(cyl(0.13, 0.16, 1.05, 5), plate, 0, -0.5, 0, armR);
    const blade = new THREE.Group(); blade.position.set(0, -1.05, 0.1); armR.add(blade);
    m(new THREE.BoxGeometry(0.12, 0.5, 0.12), dark, 0, 0, 0, blade); m(new THREE.BoxGeometry(0.6, 0.1, 0.14), plate, 0, -0.25, 0, blade);
    const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#b8b0a8') }); const edge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.34), edgeMat); edge.position.set(0, -1.6, 0); edge.castShadow = true; blade.add(edge);
    blade.rotation.x = -1.35;   // held forward
    const POSES = {   // [armR.x, armR.z, torso.y, blade.x] for windup and strike
      idle: [[-0.35, 0.1, 0, -1.35]],
      cutR: [[-1.3, -1.25, 0.7, -1.2], [-1.3, 1.0, -0.8, -1.4]], cutL: [[-1.3, 1.0, -0.8, -1.4], [-1.3, -1.25, 0.7, -1.2]],
      over: [[-3.0, 0.1, 0.1, -0.4], [-0.5, 0.0, 0, -1.6]], low: [[0.5, -0.3, 0.5, -1.9], [-2.7, 0.3, -0.4, -0.6]],
      thrust: [[-0.9, 0.05, 0.6, -1.6], [-1.6, 0.0, -0.2, -1.57]], shove: [[-0.2, 0.0, -0.6, -1.35], [-0.6, 0.2, 0.5, -1.35]],
    };
    const cur = [-0.35, 0.1, 0, -1.35];
    function anim(e, dt) {
      const B = e.B; let tgt = POSES.idle[0], rate = 5;
      const info = B && B.tl ? poseInfo(B.tl, B.t) : null;
      if (info) { const P = POSES[B.m.pose] || POSES.idle; if (info.next && !(info.since >= 0 && info.since < 0.12)) { tgt = P[0]; rate = 3 + info.windK * 6; } else { tgt = P[1] || P[0]; rate = 28; } }
      for (let i = 0; i < 4; i++) cur[i] += (tgt[i] - cur[i]) * Math.min(1, dt * rate);
      armR.rotation.x = cur[0]; armR.rotation.z = cur[1]; torso.rotation.y = cur[2]; blade.rotation.x = cur[3];
      armL.rotation.x = -0.3 - (info && info.next ? info.windK * 0.4 : 0);
      // the blade gathers light through a delayed hold; burns in phase 2
      const hk = info ? info.holdK : 0, lit = B && B.lit;
      edgeMat.color.setRGB(0.72 + hk * 1.6 + (lit ? 1.6 : 0), 0.69 + hk * 1.2 + (lit ? 0.6 : 0), 0.66 + hk * 0.5 + (lit ? 0.1 : 0));
      if (lit && Math.random() < 0.6) { const p = new THREE.Vector3(); edge.getWorldPosition(p); H.fx.P.fire(p.x + (Math.random() - 0.5) * 0.6, p.y + (Math.random() - 0.5) * 1.2, p.z + (Math.random() - 0.5) * 0.6, 0.3, { n: 1 }); }
      if (B && B.air) g.position.y += B.air;
    }
    return { g, body, mats, legs, arms: null, head: helm, h: 3.4, anim };
  },
};
