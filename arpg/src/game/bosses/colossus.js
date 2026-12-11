// The Ruin Colossus (rework): a giant. Teaches positioning, jumping waves and breaking weak points.
//   weak points    each leg has its own poise: hit it from that side. Break one and it kneels: strike the core (riposte)
//   Stomp          a slam at its feet and a ground wave to jump
//   Hammer Fist    delayed (0.3–0.9 s), on you; then two aftershock lines
//   Sweep          gold: a wide arc. Spark interrupts
//   Rock Rain      stones fall around you
//   Charge         red: it runs you down
//   phase 2        the core opens (it takes more damage): Core Beam sweeps the arena at waist height (jump or dash
//                  through it); Quake breaks the floor in a pattern with safe tiles
import * as THREE from 'three';

const LEG = 170;
const rnd = (a, b) => a + Math.random() * (b - a);

function rain(e, B, X) {
  const p = X.G.P, n = B.phase === 2 ? 7 : 5; B.rocks = [];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, rr = i === 0 ? 0 : rnd(1.5, 7), x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
    const T = X.tele(x, z, { r: 2.2, dur: 1.3 + i * 0.14, col: '#ff7a2a', cue: 'shadow' }); e.teles.push(T); B.rocks.push(T); }
}
function beamStart(e, B, X) {
  const yaw0 = e.yaw; B.beam = { yaw0, mesh: null, tick: 0 };
  X.sfx('goldwind', 80);
}
function beamUpdate(e, B, dt, X) {
  const b = B.beam; if (!b) return; const t = B.t - B.tl.firstAt;
  if (t < 0) {   // the wind-up: heat gathers into the core, brighter and faster toward the sweep (no mark on the ground)
    const k = 1 + t / B.tl.firstAt, H = X.head(e) * 0.55, f = [Math.sin(e.yaw), Math.cos(e.yaw)];
    if (Math.random() < 0.4 + k) X.fx.P.gather(e.x + f[0] * 1.3, H, e.z + f[1] * 1.3, '#ff6a2a', 1.6 + k, 1);
    if (e.M.core) e.M.core.scale.setScalar(1.2 + k * 1.4 + Math.sin(X.G.time * 30) * 0.15 * k); return; }
  const k = Math.min(1, t / 2.2), yaw = b.yaw0 - 1.6 + 3.2 * k;
  if (!b.mesh) { const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a2a').multiplyScalar(3), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    b.mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 15).translate(0, 0, 7.5), mat); X.G.scene.add(b.mesh); b.L = X.fx.heldLight('#ff5a2a', 30, 16); X.fx.shake(0.4); X.sfx('thunder', 80); }
  b.mesh.position.set(e.x, 0.9, e.z); b.mesh.rotation.y = yaw; b.L.set(e.x + Math.sin(yaw) * 6, 1.2, e.z + Math.cos(yaw) * 6);
  if (Math.random() < 0.7) { const q = Math.random() * 15; X.fx.P.fire(e.x + Math.sin(yaw) * q, 0.9, e.z + Math.cos(yaw) * q, 0.5, { n: 1 }); }
  const p = X.G.P, dx = p.x - e.x, dz = p.z - e.z, al = dx * Math.sin(yaw) + dz * Math.cos(yaw), pe = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
  b.tick -= dt; if (b.tick <= 0 && al > 0 && al < 15 && pe < 0.8 && X.G.pAbove() < 0.55) { b.tick = 0.5; X.G.hurtPlayer(32, { x: e.x, z: e.z, kb: 7, red: true, src: e }); }
  if (k >= 1) beamEnd(e, B);
}
function beamEnd(e, B) { const b = B.beam; if (b && b.mesh) { b.mesh.parent && b.mesh.parent.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); b.L.release(0.3); } B.beam = null; }
function quakeStart(e, B, X) {
  const G = X.G, sp = 3.2, safe = Math.random() < 0.5 ? 0 : 1; B.tiles = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { if ((i + j + 8) % 2 === safe) continue; const x = e.x + i * sp, z = e.z + j * sp; if (Math.hypot(i, j) > 4.6 || !G.level.walkable(x, z, 0)) continue;
    const T = X.tele(x, z, { r: 1.55, dur: B.tl.firstAt, col: '#ff7a2a', cue: 'embers' }); e.teles.push(T); B.tiles.push({ x, z }); }
}

export const colossus = {
  id: 'colossus', name: 'The Ruin Colossus', accent: '#ff7a2a', hp: 3000, speed: 2.0, r: 2.0, xp: 400, mass: 50, keep: 4,
  foe: { poise: 9999, rootK: 0.3, burnDps: 20 }, turn: 2.2, gap: [0.8, 1.5], slashCol: '#ffb070', p2dmg: 1.1,
  moves: [
    { id: 'stomp', range: [0, 6.5], weight: 2, cd: 3, windup: 1.0, track: 0, pose: 'raise', hits: [{ t: 0, shape: 'circle', r: 3.6, dmg: 30, kb: 8, wave: 8.5, waveDmg: 20 }], rec: 1.0 },
    { id: 'hammer', range: [0, 10], weight: 2.5, cd: 3, windup: 0.8, hold: [0.3, 0.9], track: 3, lockAt: 0.35, pose: 'raise',
      hits: [{ t: 0, shape: 'circle', target: true, r: 3.4, dmg: 40, kb: 6 },
        { t: 0.5, shape: 'line', len: 10, w: 1.7, dmg: 22, kb: 5, yawOff: 0.45, lead: 0.5 }, { t: 0.5, shape: 'line', len: 10, w: 1.7, dmg: 22, kb: 5, yawOff: -0.45, lead: 0.5 }], rec: 1.4 },
    { id: 'sweep', range: [0, 9], weight: 2, cd: 4, windup: 1.0, track: 2.5, lockAt: 0.35, pose: 'sweep', hits: [{ t: 0, shape: 'cone', r: 8, arc: 2.3, dmg: 36, kind: 'gold', kb: 7, y: 1.4 }], rec: 1.1 },
    { id: 'rain', range: [0, 40], weight: 1.5, cd: 7, windup: 0.4, pose: 'raise', hits: [], rec: 2.4, start: rain,
      update(e, B, dt, X) { for (const T of B.rocks || []) if (!T.fired && T.t >= T.dur - 0.45) { T.fired = true; X.meteorRock(T); } } },
    { id: 'charge', range: [7, 40], weight: 2, cd: 6, windup: 0.9, track: 3, lockAt: 0.3, pose: 'charge', hits: [{ t: 0, shape: 'line', len: 16, w: 3.6, dmg: 45, kind: 'red', kb: 10, lunge: 26, lungeT: 0.55 }], rec: 1.4 },
    { id: 'beam', phase: 2, range: [0, 40], weight: 2, cd: 9, windup: 1.1, track: 2, pose: 'core', hits: [], rec: 2.6, start: beamStart, update: beamUpdate, end: beamEnd },
    { id: 'quake', phase: 2, range: [0, 40], weight: 1.5, cd: 11, windup: 1.6, pose: 'raise',
      hits: [{ t: 0, fn: (e, B, X) => { const p = X.G.P; X.fx.shake(0.7); X.sfx('slam');
        for (const c of B.tiles || []) { X.slamFx(c.x, c.z, 1.5, '#ff7a2a'); if (Math.hypot(p.x - c.x, p.z - c.z) < 1.6) X.G.hurtPlayer(30, { x: c.x, z: c.z, kb: 5 }); } } }], rec: 1.1, start: quakeStart },
  ],
  init(e, B, X) {
    B.legs = [LEG, LEG];
    e.M.anim = (e2, dt) => { const b = e2.B; if (!b) return; const pose = b.m && b.m.pose, k = b.tl ? Math.min(1, b.t / Math.max(0.1, b.tl.firstAt)) : 0;
      const target = b.tl && b.t < b.tl.firstAt && (pose === 'raise' || pose === 'sweep') ? k : 0; e2.raise = (e2.raise || 0) + (target - (e2.raise || 0)) * Math.min(1, dt * (target ? 4 : 10));
      if (e2.M.core && !(b.beam && b.tl && b.t < b.tl.firstAt)) e2.M.core.scale.setScalar(b.phase === 2 ? 1.5 + Math.sin(X.G.time * 8) * 0.3 : 0.7 + Math.sin(X.G.time * 4) * 0.3); };
  },
  // a hit on a leg: from the side you stand on. Break one: it kneels
  onHit(e, h, r) {
    const B = e.B; if (!B || !B.legs || r.blocked || h.riposte) return null;
    const side = Math.sin(e.yaw) * ((h.fromZ ?? 0) - e.z) - Math.cos(e.yaw) * ((h.fromX ?? 0) - e.x) > 0 ? 0 : 1;
    B.legs[side] -= (h.poise ?? (h.amt || 0) * 0.3) * (h.sword ? 1.25 : 1);
    if (B.legs[side] <= 0) { B.legs = [LEG, LEG]; return 'kneel'; }
    return null;
  },
  onPhase2(e) { e.c.def = { ...e.c.def, weak: { fire: 1.25, cold: 1.25, light: 1.25 } }; },
  legsK: e => (e.B && e.B.legs ? Math.min(...e.B.legs) / LEG : 1),
};
