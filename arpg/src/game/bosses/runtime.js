// The boss runtime: runs a boss's moves (data in gatekeeper.js / witch.js / ravager.js / colossus.js) on the pure
// engine's timelines, and turns them into telegraphs, hits, waves, fire and animation.
//   per hit: { t, shape: 'cone' | 'line' | 'circle', r, arc, len, w, off, yawOff, target (a circle on the player),
//              kind: 'n' | 'gold' | 'red', dmg, kb, lunge (m/s just before the hit), lungeT, leap (s airborne before it),
//              wave (a ground ring of this radius after it), fire (leaves burning ground), lead (telegraph time),
//              aoe (an area blast: the Ward can't stop it), fn }
//   per move: start(e, B, X), update(e, B, dt, X), pose (animation), make(phase, rand) → a variant (variable strings)
import * as THREE from 'three';
import { timeline, tracking, dueHits, select, follow, newState, tick, PHASE2 } from './engine.js';
import { partsTick, lostParts } from './parts.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function createBossRuntime(X) {
  const { G, fx, tele, face, KIND_COL, sfx, canMove, head } = X;
  const P = () => G.P;

  function init(e) {
    const D = e.T.def;
    e.B = { st: newState(), tl: null, m: null, t: 0, phase: 1, behindT: 0, closeT: 0, waves: [], hazards: [], trans: 0, idleT: 1.4, air: 0, strafe: 1, D };
    if (D.parts) X.spawnParts(e);
    if (D.untargetable) e.untargetable = true; if (D.anchor) e.anchor = true;
    D.init && D.init(e, e.B, X);
    return e.B;
  }
  const ctxOf = (e, B, d) => ({ d, phase: B.phase, flask: !!(P().action && P().action.flask) && d < 11, cast: !!P().casting && d < 8, behindT: B.behindT, closeT: B.closeT, lost: B.parts ? lostParts(B.parts) : null });

  /* ---------------- starting, ending a move */
  function begin(e, m0) {
    const B = e.B, m = m0.make ? { ...m0, ...m0.make(B.phase, Math.random, e, B) } : m0;
    B.m = m; B.tl = timeline(m); B.t = 0; B.aim = null; B.leap = null; e.teles = []; e.state = 'wind'; e.t = 0; e.move = m.id;
    const k0 = m.hits && m.hits[0] ? m.hits[0].kind || 'n' : 'n'; e.mv = { id: m.id, kind: k0, wind: B.tl.firstAt };
    if (k0 === 'red') redFlash(e); else if (k0 === 'gold') sfx('goldwind', 80);
    m.start && m.start(e, B, X);
  }
  function abort(e) { const B = e.B; for (const T of e.teles || []) T.cancel = true; e.teles = []; if (B.m && B.m.end) B.m.end(e, B, X); B.tl = null; B.m = null; B.leap = null; B.idleT = rnd(0.5, 1); }
  function redFlash(e) { const H = head(e); fx.P.flash(e.x, H * 0.95, e.z, '#ff1a10', 2.6, 0.4); fx.P.add({ x: e.x, y: H * 0.95, z: e.z, life: 0.45, size: 1.6, size1: 3.4, tile: 3, col: '#ff2a10', k: 4, fadeIn: 0.02 }); sfx('redflare', 80); }

  /* ---------------- geometry */
  const fwd = a => [Math.sin(a), Math.cos(a)];
  function origin(e, B, h) { if (h.target) return h.tp || { x: P().x, z: P().z }; const f = fwd(e.yaw + (h.yawOff || 0)); return { x: e.x + f[0] * (h.off || 0), z: e.z + f[1] * (h.off || 0) }; }
  function inside(e, B, h, px, pz, pad = 0.35) {
    const o = origin(e, B, h), dx = px - o.x, dz = pz - o.z, d = Math.hypot(dx, dz), yaw = e.yaw + (h.yawOff || 0);
    if (h.shape === 'cone') return d < h.r + pad && Math.abs(angDiff(Math.atan2(dx, dz), yaw)) < h.arc / 2 + pad / Math.max(1, d);
    if (h.shape === 'line') { const f = fwd(yaw), al = dx * f[0] + dz * f[1], pe = Math.abs(dx * f[1] - dz * f[0]); return al > -0.5 && al < h.len + pad && pe < h.w / 2 + pad; }
    if (h.shape === 'circle') return d < h.r + pad * 0.6;
    return false;
  }
  function makeTele(e, B, h) {
    const o = origin(e, B, h), yaw = e.yaw + (h.yawOff || 0), col = KIND_COL[h.kind || 'n'], dur = Math.max(0.15, h.at - B.t);
    // weapon blows show nothing on the ground (read the pose); a blow that lands on your spot casts a shadow, a spell a glyph
    const cue = h.cue || (h.target ? (h.aoe ? 'glyph' : 'shadow') : 'none'), cc = cue === 'glyph' ? B.D.accent || col : col;
    const T = h.shape === 'circle' ? tele(o.x, o.z, { r: h.r, dur, col: cc, cue }) : tele(o.x, o.z, { shape: h.shape, r: h.r, arc: h.arc, len: h.len, w: h.w, yaw, dur, col: cc, cue });
    h.tele = T; e.teles.push(T);
    if (h.i > 0 && h.kind === 'red') redFlash(e); else if (h.i > 0 && h.kind === 'gold') sfx('goldwind', 80);
  }
  function syncTele(e, B, h) { const T = h.tele; if (!T || T.cancel) return; const o = origin(e, B, h); T.g.position.x = o.x; T.g.position.z = o.z; if (h.shape !== 'circle') { T.o.yaw = e.yaw + (h.yawOff || 0); T.g.rotation.y = T.o.yaw; } }

  /* ---------------- a hit lands */
  function land(e, B, h) {
    const p = P(), o = origin(e, B, h), yaw = e.yaw + (h.yawOff || 0), red = h.kind === 'red', col = red ? '#ff3a2a' : h.kind === 'gold' ? '#ffa030' : (B.D.slashCol || '#ff7a3a');
    if (h.tele) { h.tele.cancel = true; h.tele = null; }
    if (h.shape === 'cone') { fx.slash(o.x, (h.y ?? 1.3) * e.scale, o.z, { yaw, r: h.r, arc: h.arc + 0.1, col, k: 2, dur: 0.26, flip: h.i % 2 === 1, inner: 0.2 }); sfx('swing', 50); fx.shake(0.12 + (h.dmg || 0) / 300); }
    if (h.shape === 'line') { const f = fwd(yaw); fx.slash(o.x + f[0] * h.len * 0.3, 1.2, o.z + f[1] * h.len * 0.3, { yaw, r: h.len * 0.7, arc: 2.0, col, k: 2.2, dur: 0.25, chop: true, flip: true }); fx.P.debris(o.x + f[0] * h.len * 0.5, 0.2, o.z + f[1] * h.len * 0.5, '#5a5046', 10, 5); sfx('swing', 50); fx.shake(0.2); }
    if (h.shape === 'circle') { X.slamFx(o.x, o.z, h.r, red ? '#ff2a1a' : B.D.accent || '#ff7a2a'); }
    if (h.shape && h.dmg && inside(e, B, h, p.x, p.z) && Math.abs(p.y - (e.y || 0)) < 1.7 && !(h.ground && G.pAbove() > 0.45)) {
      G.hurtPlayer(Math.round(h.dmg * (B.phase === 2 ? B.D.p2dmg ?? 1.1 : 1)), { x: o.x, z: o.z, kb: h.kb ?? 4, red, src: e, grab: h.grab, ground: h.ground, aoe: h.aoe }); }
    if (h.wave) wave(o.x, o.z, h.wave, h.waveDmg ?? Math.round((h.dmg || 20) * 0.5), h.waveSpeed);
    if (h.fire || B.phase === 2 && B.D.fireTrail && h.shape && h.shape !== 'circle') burn(o.x, o.z, yaw, h.shape === 'line' ? h.len : h.r, h.fireW ?? 1.3, h.fireT ?? 1.8);
    h.fn && h.fn(e, B, X, h);
  }
  // an expanding ring along the ground: jump it
  function wave(x, z, R, dmg, speed = 8, o = {}) { fx.ring(x, z, { r: R, col: o.col ?? '#ffa060', k: o.k ?? 1.7, dur: R / speed, w: Math.min(0.05, 0.7 / R), ease: k => k }); fx.ripple(x, 0, z, 0.04, 0.5, 0.3); X.B.waves.push({ x, z, R, dmg, speed, r: 0, hit: false }); }
  // burning ground along a line (the Gatekeeper's lit blade)
  function burn(x, z, yaw, len, w, t) { const f = fwd(yaw); X.B.hazards.push({ x, z, f, len, w, t, tick: 0 });
    for (let k = 0; k < len; k += 1.2) fx.decal(x + f[0] * k, z + f[1] * k, 'scorch', { r: 1.1, a: 0.6, dur: t + 1 }); }
  function updHazards(dt) {
    const p = P(), H = X.B;
    for (let i = H.waves.length - 1; i >= 0; i--) { const w = H.waves[i]; w.r += w.speed * dt; const d = Math.hypot(p.x - w.x, p.z - w.z);
      if (!w.hit && Math.abs(d - w.r) < 0.5) { w.hit = true; G.hurtPlayer(w.dmg, { x: w.x, z: w.z, kb: 6, ground: true }); }
      if (w.r > w.R) H.waves.splice(i, 1); }
    for (let i = H.hazards.length - 1; i >= 0; i--) { const z = H.hazards[i]; z.t -= dt; z.tick -= dt;
      if (Math.random() < dt * 30) { const k = Math.random() * z.len; fx.P.fire(z.x + z.f[0] * k, 0.2, z.z + z.f[1] * k, 0.4, { n: 1 }); }
      const dx = p.x - z.x, dz = p.z - z.z, al = dx * z.f[0] + dz * z.f[1], pe = Math.abs(dx * z.f[1] - dz * z.f[0]);
      if (z.tick <= 0 && al > 0 && al < z.len && pe < z.w / 2 && G.pAbove() < 0.5) { z.tick = 0.4; G.hurtPlayer(6, { x: p.x, z: p.z }); }
      if (z.t <= 0) H.hazards.splice(i, 1); }
  }
  X.B = { waves: [], hazards: [] };

  /* ---------------- per frame */
  function step(e, dt, d, toP) {
    const B = e.B || init(e), D = B.D, p = P();
    if (!e.intro) { e.intro = true; G.bossIntro(e); }
    if (B.tl && e.state !== 'wind' && e.state !== 'act') abort(e);   // staggered, stunned or interrupted
    tick(B.st, dt); updHazards(dt); if (B.parts) partsTick(B.parts, dt);
    const rel = Math.abs(angDiff(toP, e.yaw)); B.behindT = rel > 2.0 && d < 8 ? B.behindT + dt : 0; B.closeT = d < e.T.r + 1.7 ? B.closeT + dt : 0;
    // phase 2 at 55%: a roar and a push-back wave, then new moves
    if (B.phase === 1 && e.hp / e.maxHp <= PHASE2) { abort(e); B.phase = 2; B.trans = 2; e.state = 'act'; e.mv = { kind: 'n' };
      fx.shake(0.6); sfx('roar'); G.num(e.x, head(e) + 1.2, e.z, 'PHASE II', { txt: true, col: '#ff8a5a' });
      setTimeout(() => { if (!e.dead) { wave(e.x, e.z, 10, 10, 11); fx.pillar(e.x, e.z, { r: 2.2, h: 14, col: D.accent || '#ff7a2a', k: 3, dur: 1.2 }); } }, 600);
      D.onPhase2 && D.onPhase2(e, B, X); }
    if (B.trans > 0) { B.trans -= dt; if (B.trans <= 0) { e.state = 'chase'; B.idleT = 0.4; } return 0; }
    const spd = B.phase === 2 ? D.p2speed ?? 1.15 : 1, ctx = ctxOf(e, B, d);
    if (!B.tl) {
      if (p.dead) return 0;
      const turn = canMove(e.c) ? 1 : 0; face(e, toP, dt * turn, D.turn ?? 3);
      let mv = 0, strafe = 0; if (D.anchor) { /* rooted in place */ } else if (d > (D.keep ?? 3) + 0.6) mv = 1; else if (d < (D.keep ?? 3) - 1.8 && D.backoff) mv = -0.7; else strafe = B.strafe * 0.5;
      if (Math.random() < dt * 0.4) B.strafe *= -1;
      B.idleT -= dt * spd;
      if (B.idleT <= 0 && turn) { const m = select(D.moves, ctx, B.st); if (m) begin(e, m); else B.idleT = 0.25; }
      if (!B.tl && turn) { const sp = e.T.speed * spd * X.speedK(e.c); e.x += Math.sin(e.yaw) * sp * mv * dt; e.z += Math.cos(e.yaw) * sp * mv * dt;
        if (strafe) { const a = e.yaw + Math.PI / 2; e.x += Math.sin(a) * sp * 0.45 * strafe * dt; e.z += Math.cos(a) * sp * 0.45 * strafe * dt; } }
      return mv || strafe * 0.6;
    }
    // running a move
    const tl = B.tl, m = B.m, t0 = B.t; B.t += dt * spd; e.t = B.t;
    const canTurn = canMove(e.c), trk = tracking(tl, B.t);
    if (trk && canTurn) face(e, toP, dt, m.track ?? 4);
    for (const h of tl.hits) {
      if (h.done) continue;
      const lead = h.lead ?? (h.i === 0 ? Math.min(tl.firstAt, 1.6) : 0.55);
      if (!h.tele && h.shape && B.t >= h.at - lead) makeTele(e, B, h);
      if (!h.gl && h.shape && B.t >= h.at - 0.2) { h.gl = true; X.glint(e, h.kind || 'n'); }   // the moment to Ward or dash
      if (h.target && !h.tp && !trk) h.tp = { x: p.x, z: p.z };   // a target circle stops following once the boss locks
      if (h.tele && (trk || !h.target && !h.tp)) syncTele(e, B, h);
      // lunges and leaps just before the hit
      if (h.lunge && canTurn && B.t > h.at - (h.lungeT ?? 0.22) && B.t <= h.at) { const f = fwd(e.yaw); e.x += f[0] * h.lunge * dt * spd; e.z += f[1] * h.lunge * dt * spd; }
      if (h.leap && canTurn && B.t > h.at - h.leap && B.t <= h.at) { if (!B.leap) { const to = h.tp || { x: p.x, z: p.z }; B.leap = { x0: e.x, z0: e.z, x1: to.x, z1: to.z, t0: h.at - h.leap, T: h.leap }; fx.P.smoke(e.x, 0.2, e.z, '#4a4038', 8, { size: 1.2 }); }
        const k = Math.min(1, (B.t - B.leap.t0) / B.leap.T); e.x = B.leap.x0 + (B.leap.x1 - B.leap.x0) * k; e.z = B.leap.z0 + (B.leap.z1 - B.leap.z0) * k; B.air = Math.sin(k * Math.PI) * (h.leapH ?? 4); }
    }
    for (const h of dueHits(tl, t0, B.t)) { h.done = true; if (h.leap) { B.air = 0; B.leap = null; if (h.target && h.tp) { e.x = h.tp.x; e.z = h.tp.z; } } land(e, B, h);
      const nx = tl.hits.find(q => !q.done); e.mv = { id: m.id, kind: nx ? nx.kind || 'n' : 'n', wind: nx ? nx.at : tl.firstAt }; e.state = nx && nx.kind === 'gold' ? 'wind' : 'act'; }
    m.update && m.update(e, B, dt * spd, X);
    if (B.t >= tl.end) {
      const nx = follow(m, ctx); if (m.end) m.end(e, B, X); B.tl = null; B.m = null;
      const N = nx && D.moves.find(q => q.id === nx);
      if (N && !p.dead) begin(e, N); else { e.state = 'chase'; B.idleT = rnd(...(D.gap || [0.5, 1.2])) / spd; }
    }
    return 0;
  }
  return { step, begin, abort, wave, burn, land, redFlash, inside };
}
