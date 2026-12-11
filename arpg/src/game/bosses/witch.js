// The Lantern Witch: a floating caster with a lantern staff. Teaches interrupting, reflecting, and binding.
//   Seeker Orbs    3–5 orbs hover 0.6–1.2 s, then fly at you one by one: each can be perfect-Warded back
//   Glyph Field    a grid of circles fills row by row: walk the gaps
//   Blink          when you get close (4 s cooldown); she lands visibly, and Frost Bind on her stops the next blink
//   Lantern Swipe  fast and small, up close
//   Grand Rite     gold: she channels for 2 s; Spark interrupts it, or jump the wave that fills the arena
//   phase 2        two decoys (one hit shatters one), spiral orbs, a faster Glyph Field
import { poseInfo } from './engine.js';

const rnd = (a, b) => a + Math.random() * (b - a);

function seekers(e, B, X, n) {
  const G = X.G;
  for (let i = 0; i < n; i++) { const a = e.yaw + Math.PI / 2 + (i / Math.max(1, n - 1) - 0.5) * 2.6, x = e.x + Math.sin(a) * 1.6, z = e.z + Math.cos(a) * 1.6;
    X.shoot(x, 1.8, z, 0, 0, { speed: 10, dmg: 16, col: '#ffd27a', src: e, delay: 0.6 + i * 0.22 + Math.random() * 0.2, life: 3.2 }); }
  X.sfx('spit');
}
function spiral(e, X) {
  for (let i = 0; i < 10; i++) { const a = e.yaw + i / 10 * Math.PI * 2; X.shoot(e.x + Math.sin(a) * 1.2, 1.6, e.z + Math.cos(a) * 1.2, Math.sin(a + 0.5), Math.cos(a + 0.5), { speed: 6.5, dmg: 14, col: '#ff9a4a', src: e, delay: i * 0.08, aimed: false, life: 3.5 }); }
}
function blinkAway(e, B, X) {
  const G = X.G, p = G.P; if (e.c.rooted > 0) { G.num(e.x, X.head(e) + 0.4, e.z, 'BOUND', { txt: true, col: '#bfe8ff', small: true }); return; }
  for (let k = 0; k < 12; k++) { const a = Math.atan2(e.x - p.x, e.z - p.z) + rnd(-1.4, 1.4), x = p.x + Math.sin(a) * rnd(7, 10), z = p.z + Math.cos(a) * rnd(7, 10);
    if (G.level.walkable(x, z, 1)) { X.fx.P.smoke(e.x, 1, e.z, '#2a2034', 10, { size: 0.9 }); X.fx.P.flash(e.x, 1.6, e.z, '#ffd27a', 1.6, 0.2); e.x = x; e.z = z; X.fx.P.flash(x, 1.6, z, '#ffd27a', 1.6, 0.2); X.fx.ring(x, z, { r: 2.2, col: '#ffd27a', k: 2, dur: 0.4 }); X.sfx('blink', 60); return; } }
}
function glyphs(e, B, X) {
  const G = X.G, p = G.P, fast = B.phase === 2 ? 0.72 : 1, sp = 3.1, cells = [];
  const ox = p.x, oz = p.z, safe = Math.floor(Math.random() * 3);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { if ((i + j + 6) % 3 === safe) continue; const x = ox + i * sp, z = oz + j * sp; if (!G.level.walkable(x, z, 0)) continue;
    const dur = (0.9 + (j + 2) * 0.38) * fast; const T = X.tele(x, z, { r: 1.45, dur, col: '#ff9a1e', cue: 'glyph' }); e.teles.push(T); cells.push({ x, z, T, at: dur, done: false }); }
  B.glyph = { cells, t: 0 };
}

export const witch = {
  id: 'witch', name: 'The Lantern Witch', accent: '#ffd27a', hp: 1100, speed: 2.8, r: 0.6, xp: 260, mass: 6, keep: 7, backoff: true,
  foe: { poise: 90, weak: { fire: 1.4 }, burnDps: 14 }, turn: 5, gap: [0.6, 1.2], slashCol: '#ffd27a',
  moves: [
    { id: 'seekers', range: [2.5, 30], weight: 3, cd: 2.5, windup: 0.7, track: 5, pose: 'raise', hits: [{ t: 0, fn: (e, B, X) => seekers(e, B, X, B.phase === 2 ? 5 : 3 + Math.floor(Math.random() * 3)) }], rec: 0.9 },
    { id: 'glyph', range: [0, 30], weight: 2, cd: 7, windup: 0.6, pose: 'raise', hits: [], rec: 2.6, start: glyphs,
      update(e, B, dt, X) { const Gl = B.glyph; if (!Gl) return; Gl.t += dt; const p = X.G.P;
        for (const c of Gl.cells) if (!c.done && Gl.t >= c.at) { c.done = true; X.fx.P.flash(c.x, 0.4, c.z, '#ffd27a', 1.2, 0.15); X.fx.ring(c.x, c.z, { r: 1.6, col: '#ffcf6a', k: 2.4, dur: 0.3 });
          if (Math.hypot(p.x - c.x, p.z - c.z) < 1.5) X.G.hurtPlayer(22, { x: c.x, z: c.z, kb: 3 }); } },
      end(e, B) { B.glyph = null; } },
    { id: 'blink', read: 'hug', range: [0, 3.5], cd: 4, windup: 0.25, track: 0, pose: 'raise', hits: [{ t: 0, fn: blinkAway }], rec: 0.5, next: [{ id: 'seekers', p: 0.6 }] },
    { id: 'swipe', range: [0, 2.8], weight: 2, cd: 1.5, windup: 0.42, track: 7, lockAt: 0.15, pose: 'swipe', hits: [{ t: 0, shape: 'cone', r: 2.9, arc: 2.0, dmg: 20, kb: 6 }], rec: 0.5, next: [{ id: 'blink', p: 0.5 }] },
    { id: 'rite', range: [0, 40], weight: 1.2, cd: 14, windup: 2.0, track: 0, pose: 'rite',
      hits: [{ t: 0, kind: 'gold', fn: (e, B, X) => { X.rt.wave(e.x, e.z, 18, 36, 9); X.fx.pillar(e.x, e.z, { r: 2, h: 16, col: '#ffd27a', k: 3, dur: 1 }); X.fx.shake(0.5); } }], rec: 1.4,
      start(e, B, X) { e.mv.kind = 'gold'; X.sfx('goldwind'); },
      update(e, B, dt, X) { if (B.t < B.tl.firstAt && Math.random() < 0.8) X.fx.P.gather(e.x, 2.2, e.z, '#ffd27a', 2.4, 1); } },
    { id: 'spiral', phase: 2, range: [0, 30], weight: 2, cd: 6, windup: 0.6, pose: 'raise', hits: [{ t: 0, fn: (e, B, X) => spiral(e, X) }], rec: 0.8 },
  ],
  onPhase2(e, B, X) {
    for (const s of [-1, 1]) { const a = e.yaw + s * 1.6, x = e.x + Math.sin(a) * 4, z = e.z + Math.cos(a) * 4; if (!X.G.level.walkable(x, z, 0.6)) continue;
      const d = X.spawn('witchDecoy', x, z, { yaw: e.yaw }); d.state = 'chase'; d.spawnT = 0; X.fx.P.flash(x, 1.5, z, '#ffd27a', 1.6, 0.25); }
  },

  model(accent, H) {
    const { THREE, enemyMat, glowMat, kit, ico, cyl } = H;
    const { g, body, m, mats } = kit(); const robe = enemyMat('#2e2436'), trim = enemyMat('#6a5434'), mask = enemyMat('#d8ccb4'), core = glowMat(accent, 4);
    const cloak = m(new THREE.ConeGeometry(0.62, 2.0, 8, 1, true), robe, 0, 1.3, 0); cloak.material.side = THREE.DoubleSide;
    m(cyl(0.64, 0.64, 0.08, 8), trim, 0, 0.32, 0);
    const hood = m(new THREE.ConeGeometry(0.34, 0.7, 7), robe, 0, 2.55, -0.04);
    const head = m(ico(0.21, 0), mask, 0, 2.3, 0.1); head.scale.set(0.9, 1.2, 0.8);
    m(new THREE.OctahedronGeometry(0.04), core, -0.07, 2.33, 0.27); m(new THREE.OctahedronGeometry(0.04), core, 0.07, 2.33, 0.27);
    const armR = new THREE.Group(); armR.position.set(0.42, 2.0, 0.05); body.add(armR); m(cyl(0.06, 0.09, 0.75, 4), robe, 0, -0.34, 0, armR);
    const staff = new THREE.Group(); staff.position.set(0, -0.7, 0.05); armR.add(staff); m(cyl(0.035, 0.035, 2.4, 5), trim, 0, 0.5, 0, staff);
    const lantern = m(ico(0.2, 1), core, 0, 1.75, 0, staff); const cage = m(new THREE.OctahedronGeometry(0.3), trim, 0, 1.75, 0, staff); cage.material.wireframe = true;
    const armL = new THREE.Group(); armL.position.set(-0.42, 2.0, 0.05); body.add(armL); m(cyl(0.06, 0.09, 0.75, 4), robe, 0, -0.34, 0, armL);
    const cur = [0, 0];
    function anim(e, dt) {
      const B = e.B, info = B && B.tl ? poseInfo(B.tl, B.t) : null, pose = B && B.m ? B.m.pose : 'idle';
      let tR = -0.2, tL = 0.2; if (info && info.next) { if (pose === 'raise') { tR = -2.4 * info.windK; tL = -0.8 * info.windK; } if (pose === 'swipe') tR = -1.4; if (pose === 'rite') { tR = -2.9; tL = -2.9; } } else if (info && info.since < 0.2) { tR = pose === 'swipe' ? 0.6 : -1.2; }
      cur[0] += (tR - cur[0]) * Math.min(1, dt * 10); cur[1] += (tL - cur[1]) * Math.min(1, dt * 8); armR.rotation.x = cur[0]; armL.rotation.x = cur[1];
      lantern.scale.setScalar(1 + (info && info.next ? info.windK * 0.9 : 0) + Math.sin(H.G.time * 6) * 0.08);
      if (pose === 'rite' && info && info.next) g.position.y += info.windK * 1.2;
    }
    return { g, body, mats, legs: [], arms: null, head, h: 2.8, float: true, anim };
  },
};
