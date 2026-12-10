// The Blade-Jaw Wolf: a lean ash-black wolf with an ember mane, fighting with a curved blade held in its jaws.
// Fast and mobile: it circles you and strikes from angles.
//   Jaw Slash     2–3 head-swung slashes on an uneven rhythm
//   Spin          it whirls the blade round itself; a short hold before it sometimes
//   Leaping Cleave  delayed: it rises, hangs, then chops where you stood (target circle locks late)
//   Backflip Lunge  it flips away, then lunges back (gold: Spark it)
//   Tail-cut      if you stay behind it: a spin that starts toward you
//   phase 2       the blade glows: slashes send a cutting wind ahead (perfect-Ward it back); Triple Spin ends in a
//                 delayed cleave
// Weak to fire, resists frost.
import { poseInfo } from './engine.js';

function jawSlash(phase, rand) {
  const n = 2 + (rand() < 0.5 ? 1 : 0), hits = []; let t = 0;
  for (let i = 0; i < n; i++) { hits.push({ t, shape: 'cone', r: 3.6, arc: 2.0, dmg: 22, kb: 3, lunge: 9, lungeT: 0.16, yawOff: i % 2 ? -0.3 : 0.3, lead: 0.42, pose: i % 2 ? 'slashL' : 'slashR', wind: true, fn: (e, B, X, h) => windCut(e, B, X, h) }); t += i % 2 ? 0.48 : 0.3; }
  return { hits };
}
function tripleSpin(phase, rand) {
  const hits = []; let t = 0;
  for (let i = 0; i < 3; i++) { hits.push({ t, shape: 'circle', r: 3.9, dmg: 20, kb: 4, lead: 0.4, pose: 'spin' }); t += 0.42; }
  t += 0.35 + rand() * 0.55;
  hits.push({ t, shape: 'circle', target: true, r: 2.6, dmg: 36, kb: 8, leap: 0.5, leapH: 4, lead: 0.9, pose: 'cleave' });
  return { hits };
}
// phase 2: a slash sends a blade of wind along its line
function windCut(e, B, X, h) {
  if (B.phase !== 2 || !h.wind) return; const a = e.yaw + (h.yawOff || 0);
  X.shoot(e.x + Math.sin(a) * 1.2, 1.0, e.z + Math.cos(a) * 1.2, Math.sin(a), Math.cos(a), { speed: 13, life: 1.1, dmg: 14, col: '#ff8a4a', src: e, r: 0.6 });
}

export const bladewolf = {
  id: 'bladewolf', name: 'The Blade-Jaw Wolf', accent: '#ff7a3a', hp: 1700, speed: 5.6, r: 1.1, xp: 320, mass: 30, keep: 3.8,
  foe: { poise: 170, weak: { fire: 1.35 }, resist: { cold: 0.6 }, rootK: 0.5, burnDps: 14 }, turn: 5, gap: [0.3, 0.8], slashCol: '#ffb08a', p2speed: 1.2,
  backoff: true,
  moves: [
    { id: 'slash', range: [0, 4.2], weight: 3, cd: 1, windup: 0.4, hold: [0, 0.15], track: 7, lockAt: 0.18, pose: 'slashR', make: jawSlash, hits: [], rec: 0.6,
      next: [{ id: 'spin', p: 0.35, if: 'near' }] },
    { id: 'spin', range: [0, 3.6], weight: 2, cd: 3, windup: 0.5, hold: [0, 0.45], track: 0, pose: 'spin', hits: [{ t: 0, shape: 'circle', r: 3.9, dmg: 28, kb: 6, pose: 'spin' }], rec: 0.9 },
    { id: 'cleave', range: [3, 12], weight: 2.5, cd: 3, windup: 0.55, hold: [0.2, 0.8], track: 5, lockAt: 0.3, pose: 'cleave',
      hits: [{ t: 0.55, shape: 'circle', target: true, r: 2.5, dmg: 38, kb: 8, leap: 0.55, leapH: 4.5, lead: 1.0, pose: 'cleave' }], rec: 1.2 },
    { id: 'flip', range: [0, 5], weight: 2, cd: 5, windup: 0.25, track: 4, lockAt: 0.3, pose: 'flip',
      hits: [{ t: 0, lunge: -16, lungeT: 0.3, fn: (e, B, X) => X.fx.P.smoke(e.x, 0.2, e.z, '#4a4038', 6, { size: 0.9 }), pose: 'flip' },
        { t: 0.75, shape: 'line', len: 8, w: 1.6, dmg: 34, kind: 'gold', kb: 7, lunge: 30, lungeT: 0.26, lead: 0.7, pose: 'lunge' }], rec: 1.3 },
    { id: 'tailcut', read: 'behind', range: [0, 5], cd: 3, windup: 0.4, track: 0, pose: 'spin', hits: [{ t: 0, shape: 'circle', r: 3.8, dmg: 24, kb: 6, pose: 'spin' }], rec: 0.6 },
    { id: 'triple', phase: 2, range: [0, 4.5], weight: 2.8, cd: 6, windup: 0.5, track: 3, lockAt: 0.25, pose: 'spin', make: tripleSpin, hits: [], rec: 1.3 },
  ],

  model(accent, H) {
    const { THREE, enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const fur = enemyMat('#26201e'), dark = enemyMat('#141010'), mane = enemyMat('#6a2a18'), steel = enemyMat('#9a948c'), eye = glowMat(accent, 4);
    const trunk = new THREE.Group(); trunk.position.y = 1.15; body.add(trunk);
    const torso = m(ico(0.62, 1), fur, 0, 0, 0, trunk); torso.scale.set(0.85, 0.8, 1.9);
    for (let i = 0; i < 7; i++) { const sp = m(new THREE.ConeGeometry(0.12, 0.55, 4), mane, 0, 0.5, 0.95 - i * 0.28, trunk); sp.rotation.x = -0.9; }
    const headG = new THREE.Group(); headG.position.set(0, 0.35, 1.25); trunk.add(headG);
    const skull = m(ico(0.36, 0), dark, 0, 0, 0.15, headG); skull.scale.set(0.9, 0.8, 1.3);
    m(new THREE.BoxGeometry(0.26, 0.2, 0.55), dark, 0, -0.06, 0.6, headG);
    for (const s of [-1, 1]) { m(new THREE.OctahedronGeometry(0.055), eye, s * 0.15, 0.1, 0.48, headG); const ear = m(new THREE.ConeGeometry(0.09, 0.4, 4), fur, s * 0.18, 0.36, 0.05, headG); ear.rotation.z = -s * 0.2; }
    // the blade, held crosswise in the jaws: a long curved edge out to the right
    const blade = new THREE.Group(); blade.position.set(0, -0.05, 0.62); headG.add(blade);
    m(new THREE.BoxGeometry(0.5, 0.09, 0.09), dark, 0, 0, 0, blade);
    const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#c8c0b8') }); blade.userData.edge = edgeMat;
    for (let i = 0; i < 5; i++) { const seg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.16), edgeMat); seg.position.set(0.45 + i * 0.38, 0, -i * i * 0.035); seg.rotation.y = i * 0.09; seg.castShadow = true; blade.add(seg); }
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => { const p = new THREE.Group(); p.position.set(s * 0.42, 0.95, f * 0.85); body.add(p); m(cyl(0.09, 0.13, 0.95, 5), fur, 0, -0.47, 0, p); return p; });
    const tail = new THREE.Group(); tail.position.set(0, 0.15, -1.15); trunk.add(tail);
    let seg = tail; for (let i = 0; i < 4; i++) { const t = new THREE.Group(); t.position.z = i ? -0.38 : 0; seg.add(t); m(cyl(0.12 - i * 0.02, 0.08 - i * 0.015, 0.42, 5), i > 1 ? mane : fur, 0, 0, -0.2, t).rotation.x = Math.PI / 2 + 0.3; seg = t; }
    const cur = { y: 1.15, head: 0, hy: 0, spin: 0, pitch: 0 };
    function anim(e, dt) {
      const B = e.B, info = B && B.tl ? poseInfo(B.tl, B.t) : null, pose = info ? info.pose : 'idle';
      let y = 1.15, hd = 0, hy = 0, pitch = 0, rate = 9;
      if (info && info.next) { const k = info.windK;
        if (pose === 'slashR') { hy = 0.9 * k; } if (pose === 'slashL') { hy = -0.9 * k; }
        if (pose === 'spin') { y = 1.0; hy = 0.6 * k; }
        if (pose === 'cleave') { y = 1.15 - 0.35 * k; hd = -0.5 * k; }
        if (pose === 'flip' || pose === 'lunge') { y = 1.0; hd = 0.3 * k; } }
      else if (info && info.since >= 0 && info.since < 0.3) { rate = 26;
        if (pose === 'slashR') hy = -0.9; if (pose === 'slashL') hy = 0.9; if (pose === 'cleave') hd = 0.6;
        if (pose === 'spin') cur.spin = info.since / 0.3 * Math.PI * 2;
        if (pose === 'flip') pitch = -Math.sin(info.since / 0.3 * Math.PI) * 2.6; }
      if (!(pose === 'spin' && info && info.since >= 0 && info.since < 0.3)) cur.spin = 0;
      const r = Math.min(1, dt * rate); cur.y += (y - cur.y) * r; cur.head += (hd - cur.head) * r; cur.hy += (hy - cur.hy) * r; cur.pitch += (pitch - cur.pitch) * Math.min(1, dt * 20);
      trunk.position.y = cur.y; headG.rotation.x = cur.head; headG.rotation.y = cur.hy; body.rotation.y = cur.spin; body.rotation.x = cur.pitch;
      tail.rotation.y = Math.sin(H.G.time * 4) * 0.3;
      edgeMat.color.set(B && B.phase === 2 ? '#ffb070' : '#c8c0b8'); if (B && B.phase === 2) edgeMat.color.multiplyScalar(1.6);
      if (B && B.air) g.position.y += B.air;
    }
    return { g, body, mats, legs, arms: null, head: skull, h: 2.0, anim };
  },
};
