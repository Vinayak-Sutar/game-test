// The Ravager: a big four-legged beast. Teaches dodge timing against roll-catches, and Binding its rushes.
//   Pounce          gold: crouches 0.6 s (sometimes holds to 1.0 s), then leaps 10 m. Spark interrupts; Bind stops the leap
//   Rending Flurry  2–5 claws on an uneven rhythm (0.28 / 0.45 s), then a delayed swipe
//   Tail Whip       if you stay behind it for over a second: 270°
//   Maul            red: a lunging bite that pins you
//   phase 2         a Howl (push-back wave), flurries get two more claws, a pounce chains into a flurry
// Weak to frost (Bind holds it 1.2 s; Frostbite slows it a lot); resists storm.
import { poseInfo } from './engine.js';

function flurry(phase, rand) {
  const n = 2 + Math.floor(rand() * 4) + (phase === 2 ? 2 : 0), hits = []; let t = 0;
  for (let i = 0; i < n; i++) { hits.push({ t, shape: 'cone', r: 3.2, arc: 1.7, dmg: 15, kb: 2, lunge: 6, lungeT: 0.14, yawOff: i % 2 ? 0.35 : -0.35, lead: 0.4, pose: i % 2 ? 'clawL' : 'clawR' }); t += i % 2 ? 0.45 : 0.28; }
  t += 0.35 + rand() * 0.5;   // the delayed swipe
  hits.push({ t, shape: 'cone', r: 4.2, arc: 2.4, dmg: 30, kb: 7, lunge: 4, lead: 0.7, pose: 'swipe' });
  return { hits };
}

export const ravager = {
  id: 'ravager', name: 'The Ravager', accent: '#ff5a3a', hp: 1800, speed: 4.4, r: 1.4, xp: 300, mass: 40, keep: 2.6,
  foe: { poise: 200, weak: { cold: 1.4 }, resist: { light: 0.6 }, rootK: 0.48, burnDps: 14 }, turn: 3.5, gap: [0.35, 0.9], slashCol: '#ff8a6a', p2speed: 1.18,
  moves: [
    { id: 'pounce', range: [4.5, 15], weight: 3, cd: 3, windup: 0.6, hold: [0, 0.4], track: 5, lockAt: 0.45, pose: 'crouch',
      hits: [{ t: 0.45, shape: 'circle', target: true, r: 2.3, dmg: 34, kind: 'gold', kb: 8, leap: 0.45, leapH: 3, lead: 1.2 }], rec: 1.1,
      next: [{ id: 'flurry', p: 0.8, if: 'p2' }] },
    { id: 'flurry', range: [0, 3.6], weight: 3, cd: 2, windup: 0.45, track: 6, lockAt: 0.16, pose: 'clawR', make: flurry, hits: [], rec: 1.0 },
    { id: 'tail', read: 'behind', range: [0, 6], cd: 3, windup: 0.45, track: 0, pose: 'tail', hits: [{ t: 0, shape: 'cone', r: 4.8, arc: 4.7, yawOff: Math.PI, dmg: 26, kb: 9 }], rec: 0.7 },
    { id: 'maul', range: [0, 4.2], weight: 1.3, cd: 6, windup: 0.75, track: 4, lockAt: 0.3, pose: 'crouch', hits: [{ t: 0, shape: 'line', len: 4.4, w: 1.8, dmg: 55, kind: 'red', kb: 10, lunge: 12, lungeT: 0.2, grab: true }], rec: 1.4 },
    { id: 'howl', phase: 2, range: [0, 6], weight: 1, cd: 12, windup: 0.6, track: 0, pose: 'howl', hits: [{ t: 0, wave: 9, waveDmg: 12, fn: (e, B, X) => { X.sfx('roar'); X.fx.shake(0.4); } }], rec: 0.6 },
  ],

  model(accent, H) {
    const { THREE, enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const hide = enemyMat('#4a3a36'), dark = enemyMat('#221a1a'), bone = enemyMat('#c8b89a'), eye = glowMat(accent, 5);
    const trunk = new THREE.Group(); trunk.position.y = 1.35; body.add(trunk);
    const torso = m(ico(0.9, 1), hide, 0, 0, 0, trunk); torso.scale.set(1.05, 0.85, 1.7);
    for (let i = 0; i < 5; i++) { const sp = m(new THREE.ConeGeometry(0.12, 0.6, 4), bone, 0, 0.75, 0.9 - i * 0.45, trunk); sp.rotation.x = -0.5; }
    const headG = new THREE.Group(); headG.position.set(0, 0.15, 1.45); trunk.add(headG);
    const skull = m(ico(0.48, 0), dark, 0, 0, 0.25, headG); skull.scale.set(1, 0.8, 1.3);
    const jaw = new THREE.Group(); jaw.position.set(0, -0.2, 0.2); headG.add(jaw); const jw = m(new THREE.BoxGeometry(0.6, 0.14, 0.8), bone, 0, 0, 0.35, jaw);
    m(new THREE.OctahedronGeometry(0.07), eye, -0.2, 0.12, 0.72, headG); m(new THREE.OctahedronGeometry(0.07), eye, 0.2, 0.12, 0.72, headG);
    for (const s of [-1, 1]) { const hn = m(new THREE.ConeGeometry(0.09, 0.6, 4), bone, s * 0.3, 0.35, 0.1, headG); hn.rotation.x = -0.9; hn.rotation.z = -s * 0.4; }
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => { const p = new THREE.Group(); p.position.set(s * 0.65, 1.1, f * 0.9); body.add(p); m(cyl(0.13, 0.2, 1.1, 5), hide, 0, -0.55, 0, p); m(new THREE.ConeGeometry(0.16, 0.3, 4), bone, 0, -1.15, 0.12, p).rotation.x = Math.PI * 0.6; return p; });
    const tail = new THREE.Group(); tail.position.set(0, 0.2, -1.4); trunk.add(tail);
    let seg = tail; for (let i = 0; i < 4; i++) { const t = new THREE.Group(); t.position.z = i ? -0.5 : 0; seg.add(t); m(cyl(0.16 - i * 0.03, 0.12 - i * 0.025, 0.55, 5), hide, 0, 0, -0.25, t).rotation.x = Math.PI / 2; seg = t; }
    const cur = { y: 1.35, head: 0, jaw: 0, tail: 0 };
    function anim(e, dt) {
      const B = e.B, info = B && B.tl ? poseInfo(B.tl, B.t) : null, pose = info ? info.pose : 'idle';
      let y = 1.35, hd = 0, jw = 0.05, tl = Math.sin(H.G.time * 3) * 0.25, rate = 8;
      if (info && info.next) { const k = info.windK;
        if (pose === 'crouch') { y = 1.35 - 0.45 * k; hd = 0.25 * k; jw = 0.5 * k; }
        if (pose === 'clawR' || pose === 'clawL') { hd = -0.2; }
        if (pose === 'swipe') { y = 1.2; hd = -0.3 * k; }
        if (pose === 'tail') { tl = -1.4 * k; }
        if (pose === 'howl') { hd = -0.6 * k; jw = 0.7 * k; } }
      else if (info && info.since >= 0 && info.since < 0.25) { rate = 25; if (pose === 'tail') tl = 2.2; else { hd = 0.35; jw = pose === 'howl' ? 0.8 : 0.1; } }
      cur.y += (y - cur.y) * Math.min(1, dt * rate); cur.head += (hd - cur.head) * Math.min(1, dt * rate); cur.jaw += (jw - cur.jaw) * Math.min(1, dt * rate); cur.tail += (tl - cur.tail) * Math.min(1, dt * rate);
      trunk.position.y = cur.y; headG.rotation.x = cur.head; jaw.rotation.x = cur.jaw; tail.rotation.y = cur.tail;
      if (B && B.air) g.position.y += B.air;
    }
    return { g, body, mats, legs, arms: null, head: skull, h: 2.4, anim };
  },
};
