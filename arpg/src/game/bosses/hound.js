// The Threefold Hound: a huge three-headed hound. Each head is a body part with its own health (bosses/parts.js):
// sever one and the moves it makes are gone; sever all three and the Hound falls.
//   Left head     Snap: a bite, then (often) a lunging bite
//   Right head    Seize: red, a lunging grab
//   Centre head   Roar (a push-back blast and a ground wave to jump) · Spit (fire orbs; perfect-Ward them back)
//   whole body    Pounce (gold: Spark it) · Tail Sweep if you stay behind it
//   phase 2       the heads enrage: Threefold Bite (a string of bites from the living heads) and, while the centre
//                 head lives, a Fire Sweep across the front
// Resists fire, weak to frost. The body takes less damage than a head.
import { poseInfo } from './engine.js';

const HEADS = { headL: -0.55, headC: 0, headR: 0.55 };
const bite = (head, t, o = {}) => ({ t, shape: 'cone', r: 3.4, arc: 1.2, off: 0.6, yawOff: HEADS[head] * 0.8, dmg: 22, kb: 3, lunge: 6, lungeT: 0.16, lead: 0.45, pose: head, ...o });

function threefold(phase, rand, e, B) {
  const lost = B && B.parts ? B.parts.filter(p => p.severed).map(p => p.id) : [];
  const alive = Object.keys(HEADS).filter(h => !lost.includes(h)); const hits = []; let t = 0;
  const n = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) { hits.push(bite(alive[i % alive.length], t, { dmg: 20 })); t += i % 2 ? 0.42 : 0.26; }
  t += 0.3 + rand() * 0.45; hits.push(bite(alive[Math.floor(rand() * alive.length)], t, { r: 4.2, arc: 1.6, dmg: 32, kb: 7, lunge: 9, lead: 0.6 }));
  return { hits };
}
function fireSweep() {
  const hits = []; for (let i = 0; i < 7; i++) hits.push({ t: i * 0.16, shape: 'cone', r: 6.5, arc: 0.55, yawOff: -1.1 + i * 0.37, dmg: 14, kb: 2, fire: true, fireW: 1.2, fireT: 2.2, lead: i ? 0.3 : 1.0, pose: 'headC' });
  return { hits };
}
function spit(e, B, X) {
  const p = X.G.P, n = B.phase === 2 ? 5 : 3;
  for (let i = 0; i < n; i++) { const a = e.yaw + (i - (n - 1) / 2) * 0.3, hx = e.x + Math.sin(e.yaw) * 2.2, hz = e.z + Math.cos(e.yaw) * 2.2;
    X.shoot(hx, 1.8, hz, Math.sin(a), Math.cos(a), { speed: 11, life: 2.4, dmg: 16, col: '#ff7a2a', src: e, delay: 0.15 + i * 0.12, aimed: i === Math.floor(n / 2) }); }
  X.sfx('fireCast', 60);
}

export const hound = {
  id: 'hound', name: 'The Threefold Hound', accent: '#ff6a2a', hp: 2200, speed: 4.0, r: 1.7, xp: 360, mass: 45, keep: 3.4,
  foe: { poise: 230, weak: { cold: 1.3 }, resist: { fire: 0.6 }, rootK: 0.45, burnDps: 10 }, turn: 3.2, gap: [0.45, 1.0], slashCol: '#ff9a6a', p2speed: 1.15,
  untargetable: true,   // you hit its heads and body (the parts below), not the boss itself
  parts: [
    { id: 'headL', label: 'Left head', hp: 380, dmgK: 1.25, ownerPoise: 1, r: 0.9 },
    { id: 'headC', label: 'Centre head', hp: 450, dmgK: 1.25, ownerPoise: 1, r: 1.0 },
    { id: 'headR', label: 'Right head', hp: 380, dmgK: 1.25, ownerPoise: 1, r: 0.9 },
    { id: 'body', label: 'Body', node: 'torso', dmgK: 0.75, ownerPoise: 1, r: 1.7 },
  ],
  moves: [
    { id: 'snap', needs: 'headL', range: [0, 4.2], weight: 3, cd: 1.5, windup: 0.45, hold: [0, 0.2], track: 6, lockAt: 0.18, pose: 'headL',
      hits: [bite('headL', 0)], rec: 0.6, next: [{ id: 'snapLunge', p: 0.6 }] },
    { id: 'snapLunge', needs: 'headL', chainOnly: true, windup: 0.35, hold: [0, 0.35], track: 6, lockAt: 0.2, pose: 'headL',
      hits: [{ t: 0, shape: 'line', len: 5.5, w: 1.6, yawOff: -0.15, dmg: 26, kb: 5, lunge: 16, lungeT: 0.22, pose: 'headL' }], rec: 0.9 },
    { id: 'seize', needs: 'headR', range: [0, 5], weight: 1.6, cd: 6, windup: 0.75, track: 4, lockAt: 0.3, pose: 'headR',
      hits: [{ t: 0, shape: 'line', len: 5, w: 1.7, yawOff: 0.15, dmg: 50, kind: 'red', kb: 10, lunge: 13, lungeT: 0.22, grab: true, pose: 'headR' }], rec: 1.3 },
    { id: 'roar', needs: 'headC', read: 'hug', range: [0, 4], cd: 7, windup: 0.6, track: 0, pose: 'headC',
      hits: [{ t: 0, shape: 'circle', r: 3.6, dmg: 12, kb: 12, wave: 8, waveDmg: 14, fn: (e, B, X) => { X.sfx('roar'); X.fx.shake(0.45); } }], rec: 0.8 },
    { id: 'spit', needs: 'headC', range: [5, 18], weight: 2, cd: 4, windup: 0.7, track: 4, pose: 'headC', hits: [{ t: 0, fn: spit }], rec: 0.9 },
    { id: 'pounce', range: [5, 15], weight: 2.2, cd: 4, windup: 0.65, hold: [0, 0.45], track: 5, lockAt: 0.45, pose: 'crouch',
      hits: [{ t: 0.5, shape: 'circle', target: true, r: 2.8, dmg: 36, kind: 'gold', kb: 9, leap: 0.5, leapH: 3.2, lead: 1.2, pose: 'crouch' }], rec: 1.2,
      next: [{ id: 'threefold', p: 0.6, if: 'p2' }] },
    { id: 'tail', read: 'behind', range: [0, 6.5], cd: 3, windup: 0.5, track: 0, pose: 'tail', hits: [{ t: 0, shape: 'cone', r: 5.2, arc: 4.4, yawOff: Math.PI, dmg: 26, kb: 9 }], rec: 0.7 },
    { id: 'threefold', phase: 2, range: [0, 4.4], weight: 3, cd: 3, windup: 0.4, track: 6, lockAt: 0.16, pose: 'headC', make: threefold, hits: [], rec: 1.1 },
    { id: 'firesweep', phase: 2, needs: 'headC', range: [0, 7], weight: 1.4, cd: 9, windup: 0.9, track: 3, lockAt: 0.3, pose: 'headC', make: fireSweep, hits: [], rec: 1.2 },
  ],
  onPartBreak(e, id, kind, X) {
    if (kind !== 'sever') return;
    e.c.stagger = Math.max(e.c.stagger, 2.2); X.sfx('roar', 40);
    const left = e.B.parts.filter(p => p.id.startsWith('head') && !p.severed).length;
    if (left === 0) X.G.enemies.damage(e, 99999, {});   // no heads left: it falls
  },
  poiseK: e => (e.c ? Math.max(0, e.c.poise) / 230 : 1),

  model(accent, H) {
    const { THREE, enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const hide = enemyMat('#3a2c2a'), dark = enemyMat('#1c1616'), bone = enemyMat('#b8a890'), eye = glowMat(accent, 4);
    const trunk = new THREE.Group(); trunk.position.y = 1.7; body.add(trunk);
    const torso = m(ico(1.15, 1), hide, 0, 0, 0, trunk); torso.scale.set(1.2, 0.95, 1.75);
    const chest = m(ico(0.95, 1), dark, 0, 0.1, 1.2, trunk); chest.scale.set(1.35, 1.05, 0.9);
    for (let i = 0; i < 5; i++) { const sp = m(new THREE.ConeGeometry(0.14, 0.7, 4), bone, 0, 0.95, 0.9 - i * 0.5, trunk); sp.rotation.x = -0.6; }
    const heads = {}, jaws = {}, necks = {};
    for (const [id, a] of Object.entries(HEADS)) {
      const neck = new THREE.Group(); neck.position.set(a * 1.5, 0.45, 1.55); neck.rotation.y = a * 0.55; trunk.add(neck); necks[id] = neck;
      m(cyl(0.34, 0.45, 1.0, 6), hide, 0, 0.2, 0.35, neck).rotation.x = 1.0;
      const hg = new THREE.Group(); hg.position.set(0, 0.55, 0.95); neck.add(hg); heads[id] = hg;
      const sk = m(ico(0.5, 0), dark, 0, 0, 0.2, hg); sk.scale.set(1, 0.8, 1.35);
      const snout = m(new THREE.BoxGeometry(0.5, 0.3, 0.6), dark, 0, -0.05, 0.75, hg);
      const jaw = new THREE.Group(); jaw.position.set(0, -0.22, 0.3); hg.add(jaw); m(new THREE.BoxGeometry(0.46, 0.12, 0.85), bone, 0, 0, 0.35, jaw); jaws[id] = jaw;
      for (const s of [-1, 1]) { m(new THREE.OctahedronGeometry(0.07), eye, s * 0.2, 0.14, 0.62, hg); const ear = m(new THREE.ConeGeometry(0.12, 0.45, 4), hide, s * 0.28, 0.42, 0.0, hg); ear.rotation.z = -s * 0.35; }
      if (id === 'headC') { const mane = m(new THREE.ConeGeometry(0.5, 0.8, 6, 1, true), bone, 0, 0.1, -0.3, hg); mane.rotation.x = -Math.PI / 2; mane.material.side = THREE.DoubleSide; }
    }
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => { const p = new THREE.Group(); p.position.set(s * 0.95, 1.4, f * 1.15); body.add(p); m(cyl(0.2, 0.28, 1.4, 6), hide, 0, -0.7, 0, p); m(new THREE.ConeGeometry(0.22, 0.4, 4), bone, 0, -1.45, 0.15, p).rotation.x = Math.PI * 0.6; return p; });
    const tail = new THREE.Group(); tail.position.set(0, 0.3, -1.8); trunk.add(tail);
    let seg = tail; for (let i = 0; i < 5; i++) { const t = new THREE.Group(); t.position.z = i ? -0.55 : 0; seg.add(t); m(cyl(0.22 - i * 0.035, 0.16 - i * 0.03, 0.6, 5), hide, 0, 0, -0.28, t).rotation.x = Math.PI / 2; seg = t; }
    const cur = { y: 1.7, tail: 0, hd: { headL: 0, headC: 0, headR: 0 }, jw: { headL: 0, headC: 0, headR: 0 }, fw: { headL: 0, headC: 0, headR: 0 } };
    function anim(e, dt) {
      const B = e.B, info = B && B.tl ? poseInfo(B.tl, B.t) : null, pose = info ? info.pose : 'idle', t = H.G.time;
      let y = 1.7, tl = Math.sin(t * 2.5) * 0.3, rate = 8; const hd = {}, jw = {}, fw = {};
      for (const id in HEADS) { hd[id] = Math.sin(t * 1.7 + HEADS[id] * 4) * 0.08; jw[id] = 0.08 + Math.max(0, Math.sin(t * 3 + HEADS[id] * 5)) * 0.1; fw[id] = 0; }
      if (info && info.next) { const k = info.windK;
        if (pose === 'crouch') { y = 1.7 - 0.55 * k; for (const id in HEADS) hd[id] = 0.3 * k; }
        else if (pose === 'tail') tl = -1.5 * k;
        else if (HEADS[pose] !== undefined) { hd[pose] = -0.45 * k; jw[pose] = 0.75 * k; fw[pose] = -0.35 * k; } }
      else if (info && info.since >= 0 && info.since < 0.25) { rate = 25; if (pose === 'tail') tl = 2.2; else if (HEADS[pose] !== undefined) { hd[pose] = 0.35; jw[pose] = 0.1; fw[pose] = 0.6; } }
      const r = Math.min(1, dt * rate);
      cur.y += (y - cur.y) * r; cur.tail += (tl - cur.tail) * r; trunk.position.y = cur.y; tail.rotation.y = cur.tail;
      for (const id in HEADS) { cur.hd[id] += (hd[id] - cur.hd[id]) * r; cur.jw[id] += (jw[id] - cur.jw[id]) * r; cur.fw[id] += (fw[id] - cur.fw[id]) * r;
        heads[id].rotation.x = cur.hd[id]; jaws[id].rotation.x = cur.jw[id]; heads[id].position.z = 0.95 + cur.fw[id]; }
      if (B && B.air) g.position.y += B.air;
    }
    return { g, body, mats, legs, arms: null, head: heads.headC, h: 3.2, anim, parts: { ...heads, torso } };
  },
};
