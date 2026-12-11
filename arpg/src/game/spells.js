// The starting spells. Each has a role in a fight: Control → Setup → Payoff, plus an Answer.
//   Frost Bind (Control): tap = ice grips the soft-locked foe's feet; hold = place a circle, everyone inside is rooted
//   Ember Bolt (Payoff):  tap = a quick bolt that curves into the target; hold = charge it, aim a line, release a heavy
//                         straight bolt that bursts (bigger with charge). Fire on a rooted / frostbitten foe = Thaw (×2.5)
//   Ward (Defense):     held on its slot: the seal held out blocks 70% from the front (stamina per hit). Raised just as a
//                         blow lands = perfect: no damage, poise damage to the attacker, projectiles fly back, mana back.
//   Spark (Answer):       near-instant, short range. On a gold (interruptible) windup it cancels the attack and hits
//                         poise ×3. Builds Charged; Spark on a Burning foe = Flashfire.
// start(id, ctx) returns an action the player runs: a windup (castT, interruptible), release(), then recovery.
//   ctx: { target (foe or null), x, z (aim point), yaw, deliberate (held cast), charge (0..1) }
import * as THREE from 'three';
import { PS, phase } from './poses.js';
import { sfx } from '../engine/audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const V = new THREE.Vector3();

export const SPELLS = {
  frostbind: { name: 'Frost Bind', el: 'cold', role: 'Control', cost: 25, cd: 7, castT: 0.35, range: 10, shape: 'circle', r: 2, hold: true, rootT: 2.5,
    desc: 'Ice grips a foe\'s feet: it can\'t walk or turn for 2.5 s (it can still strike what\'s in front of it). Hold to place a circle instead and root everything inside.',
    icon: ['#d8f4ff', '#1a4a8a', 'bind'] },
  emberbolt: { name: 'Ember Bolt', el: 'fire', role: 'Payoff', cost: 12, costMax: 22, cd: 0, castT: 0.25, range: 15, shape: 'line', hold: true, chargeT: 1,
    desc: 'A quick bolt that curves into your target. Hold to charge it, aim, and release a heavy bolt that bursts. Fire on a rooted or frostbitten foe: Thaw (×2.5).',
    icon: ['#ffb050', '#a0200a', 'orb'] },
  spark: { name: 'Spark', el: 'light', role: 'Answer', cost: 10, cd: 0.6, castT: 0.12, range: 6.5, hold: false,
    desc: 'A near-instant zap at close range. Cast it while a foe\'s attack glows gold to cancel it and break its poise. On a burning foe: Flashfire.',
    icon: ['#e0ecff', '#2a3a9a', 'bolt'] },
  ward: { name: 'Ward', el: 'holy', role: 'Defense', cost: 5, cd: 0, castT: 0, hold: false, guard: true,
    desc: 'Hold to raise the seal: it blocks 70% of a blow from the front, costing stamina. Raise it just as the blow lands for a perfect Ward: no damage, the attacker reels, projectiles fly back, and you gain mana. Red-flare attacks go straight through.',
    icon: ['#ffe8a0', '#5a4410', 'ward'] },
};
export const SPELL_ORDER = ['frostbind', 'emberbolt', 'spark', 'ward'];

export function createSpells(G) {
  const { fx, enemies } = G, projs = [];
  const P = () => G.P;
  const dmg = (base, el) => base * G.dmgK(el), bk = n => n * (G.stats.buildK || 1);
  // the casting hand, as a height above the floor under it (effects add the floor back); gy: the floor at a point
  const gy = (x, z) => G.level.groundAt(x, z);
  const hand = () => { G.knight.handL(V); return { x: V.x, y: V.y - gy(V.x, V.z), z: V.z }; };
  const pose = (set, t, w, s, hold, r, extra = {}) => ({ kind: 'skill', pose: set, ph: phase(t, w, s, hold, r), charge: 0, upper: true, ...extra });
  const clampTo = (x, z, max) => { const p = P(), dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); return l <= max ? { x, z } : { x: p.x + dx / l * max, z: p.z + dz / l * max }; };
  const alive = e => e && !e.dead;

  /* ================================================================ FROST BIND */
  function frostbind(ctx) {
    const S = SPELLS.frostbind, cast = S.castT; let done = false;
    const tgt = ctx.deliberate ? clampTo(ctx.x, ctx.z, S.range) : alive(ctx.target) ? { x: ctx.target.x, z: ctx.target.z } : clampTo(ctx.x, ctx.z, S.range);
    const R = ctx.deliberate ? S.r : alive(ctx.target) ? 0 : 1.2;
    sfx('ice', 60); const mark = fx.circle(tgt.x, tgt.z, { r: Math.max(1, R), col: '#9fdcff', k: 1.6, dur: cast + 0.5, spin: 2 });
    return { castT: cast, dur: cast + 0.3, moveK: 0.3, spell: 'frostbind',
      atk: t => pose(PS.raise, t, cast, 0.1, 0.05, 0.2, { glow: 0.6 }),
      update(dt, t) {
        if (t < cast) { const h = hand(); fx.P.gather(h.x, h.y, h.z, '#bfe8ff', 0.8, 2); if (Math.random() < 0.5) fx.P.add({ x: tgt.x + rnd(-1, 1) * Math.max(1, R), y: 0.1, z: tgt.z + rnd(-1, 1) * Math.max(1, R), vy: 0.6, life: 0.5, size: 0.08, tile: 10, col: '#cfefff', k: 3 }); }
      },
      release() {
        if (done) return; done = true; const p = P(), h = hand();
        fx.P.flash(h.x, h.y, h.z, '#bfe8ff', 1, 0.15);
        if (alive(ctx.target) && !ctx.deliberate) {
          // a frost line races along the ground to the target, then grips it
          const e = ctx.target, sx = p.x, sz = p.z; const L = Math.hypot(e.x - sx, e.z - sz), T = Math.min(0.22, L / 45);
          fx.every(T + 0.01, (dt, t) => { const u = Math.min(1, t / T), x = sx + (e.x - sx) * u, z = sz + (e.z - sz) * u;
            for (let i = 0; i < 3; i++) fx.P.add({ x: x + rnd(-0.3, 0.3), y: 0.1, z: z + rnd(-0.3, 0.3), vy: rnd(0.5, 1.5), life: 0.5, size: rnd(0.1, 0.2), tile: 6, col: '#cfefff', k: 2.5, rotV: rnd(-6, 6) });
            if (u >= 1 && !e.bindDone) { e.bindDone = true; bindHit(e); } });
          e.bindDone = false; sfx('ice');
        } else {
          // the held cast: a warning circle, then everything inside is gripped
          const r = R, x = tgt.x, z = tgt.z;
          fx.decal(x, z, 'frost', { r: r * 1.1, a: 0.8, dur: 3.5, grow: 0.4 }); fx.circle(x, z, { r: r * 1.05, col: '#bfe8ff', k: 2.2, dur: 0.6, spin: -3 });
          fx.every(0.4, (dt, t) => { if (Math.random() < 0.8) { const a = Math.random() * 6.28, rr = r * Math.sqrt(Math.random()); fx.P.add({ x: x + Math.cos(a) * rr, y: 0.05, z: z + Math.sin(a) * rr, vy: rnd(0.5, 2), life: 0.5, size: rnd(0.06, 0.12), tile: 1, stretch: 0.03, col: '#cfefff', k: 3 }); } });
          setTimeout(() => {
            for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; fx.spike(x + Math.cos(a) * r * 0.95, z + Math.sin(a) * r * 0.95, { s: 0.4, hold: 0.6, away: [Math.cos(a), Math.sin(a)] }); }
            fx.ring(x, z, { r: r * 1.6, col: '#bfe8ff', k: 2.4, dur: 0.35 }); fx.P.sparks(x, 0.3, z, '#cfefff', 18, 5, { size: 0.05, g: 6 }); sfx('ice'); fx.shake(0.08);
            for (const e of enemies.inRadius(x, z, r, gy(x, z))) bindHit(e);
          }, 400);
          sfx('ice', 60);
        }
      },
      end() { mark.dead = true; },
    };
  }
  function bindHit(e) { if (!alive(e)) return; enemies.hit(e, { amt: dmg(8, 'cold'), el: 'cold', build: bk(40), poise: 5 }); if (!e.dead) enemies.root(e, SPELLS.frostbind.rootT); }

  /* ================================================================ EMBER BOLT */
  function emberbolt(ctx) {
    const S = SPELLS.emberbolt, c = ctx.deliberate ? Math.max(0, Math.min(1, ctx.charge || 0)) : -1, cast = ctx.deliberate ? 0.1 : S.castT; let fired = false;
    sfx('fireCast', 60);
    return { castT: cast, dur: cast + 0.22, moveK: 0.35, spell: 'emberbolt',
      atk: t => pose(PS.thrust, t, cast, 0.08, 0.04, 0.15, { glow: 0.5 + Math.max(0, c) }),
      update(dt, t) { if (t < cast) { const h = hand(); fx.P.gather(h.x, h.y, h.z, '#ff9a3a', 0.6, 1); fx.P.fire(h.x, h.y - 0.1, h.z, 0.25 + Math.max(0, c) * 0.3, { n: 1 }); } },
      release() {
        if (fired) return; fired = true; const p = P(), h = hand();
        fx.P.flash(h.x, h.y, h.z, '#ff8a3a', 0.9 + Math.max(0, c), 0.12); fx.light(h.x, h.y, h.z, '#ff7a2a', 12, 8, 0.15);
        const yaw = ctx.deliberate ? ctx.yaw : alive(ctx.target) ? Math.atan2(ctx.target.x - p.x, ctx.target.z - p.z) : ctx.yaw;
        bolt(h.x, p.y + 1.3, h.z, yaw, c, ctx.deliberate ? null : ctx.target);   // y: world height
        if (c >= 0.98) { fx.ring(p.x, p.z, { r: 2, col: '#ffb050', k: 2.2, dur: 0.3 }); fx.shake(0.1); }
        sfx(c > 0.5 ? 'boom' : 'fireCast', 40);
      },
    };
  }
  function bolt(x, y, z, yaw, c, homing) {
    const heavy = c >= 0, sp = heavy ? 24 : 18, sc = heavy ? 0.8 + c * 0.7 : 0.7;
    const s = { x, y, z, vx: Math.sin(yaw) * sp, vz: Math.cos(yaw) * sp, vy: 0, t: 0, done: false, scale: sc };
    // toward a foe on another floor (an archer on the wall): the bolt climbs or drops to its chest
    if (homing && alive(homing)) { const d = Math.hypot(homing.x - x, homing.z - z), dy = (homing.part ? homing.owner.y : homing.y || 0) + 1.2 - y; if (Math.abs(dy) > 0.6) s.vy = dy / Math.max(0.1, d / sp); }
    fx.core(s, { col: '#ff6a10', r: 0.3, hot: '#fff4c8', hk: 5 }); fx.trail(s, { col: '#ff5a10', w: 0.45 * sc, life: 0.16, k: 2.4 }); const L = fx.heldLight('#ff7a2a', 7 + (heavy ? c * 8 : 0), 7);
    projs.push({ update(dt) {
      s.t += dt;
      if (homing && alive(homing)) { const want = Math.atan2(homing.x - s.x, homing.z - s.z), cur = Math.atan2(s.vx, s.vz), na = cur + Math.max(-5 * dt, Math.min(5 * dt, angDiff(want, cur))); s.vx = Math.sin(na) * sp; s.vz = Math.cos(na) * sp; }
      s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt; L.set(s.x, s.y, s.z);
      for (let i = 0; i < 2; i++) fx.P.add({ abs: true, x: s.x + rnd(-0.1, 0.1), y: s.y + rnd(-0.1, 0.1), z: s.z + rnd(-0.1, 0.1), vx: -s.vx * 0.08 + rnd(-0.5, 0.5), vy: rnd(0.3, 1.4), vz: -s.vz * 0.08 + rnd(-0.5, 0.5), life: rnd(0.2, 0.35), size: rnd(0.3, 0.45) * sc, size1: 0.05, tile: 7, col: '#ffd27a', col1: '#ff2a08', k: 2.4, k1: 1 });
      if (Math.random() < 0.4) fx.P.add({ abs: true, x: s.x, y: s.y, z: s.z, vx: rnd(-2, 2), vy: rnd(0, 2), vz: rnd(-2, 2), life: rnd(0.4, 0.8), size: 0.05, tile: 4, col: '#ffb050', k: 4, turb: 5, g: 2 });
      const e = enemies.nearest(s.x, s.z, 0.5, null, s.y - 1.3), wall = G.level.solidAt(s.x, s.y, s.z, 0.3);
      if (e || wall || s.t > (heavy ? 0.75 : 1.0)) { s.done = true; L.release(0.1); impact(s.x, s.z, c, e); return false; }
      return true; } });
  }
  function impact(x, z, c, struck) {
    const heavy = c >= 0, from = { fromX: G.P.x, fromZ: G.P.z };
    if (!heavy) { fx.P.flash(x, 1.1, z, '#ff7a2a', 1.3, 0.18); fx.P.sparks(x, 1.1, z, '#ffb050', 12, 6, { size: 0.05 }); fx.light(x, 1.3, z, '#ff7a2a', 16, 6, 0.2); sfx('hit', 40);
      if (struck) enemies.hit(struck, { amt: dmg(22, 'fire'), el: 'fire', build: bk(35), poise: 8, kb: 1.5, ...from }); return; }
    const R = 1 + c * 1.1;
    fx.P.flash(x, 1.0, z, '#ff7a2a', 1.8 + c * 1.4, 0.25); fx.light(x, 1.5, z, '#ff7a2a', 24 + c * 24, 10, 0.35);
    fx.ring(x, z, { r: R * 1.7, col: '#ff8a3a', k: 3, dur: 0.4, w: 0.13 });
    for (let i = 0; i < 14 + c * 16; i++) { const a = Math.random() * 6.28, sp = rnd(2, 6 + c * 3), el = rnd(0, 1.2); fx.P.add({ x, y: 1, z, vx: Math.cos(a) * Math.cos(el) * sp, vy: Math.sin(el) * sp, vz: Math.sin(a) * Math.cos(el) * sp, life: rnd(0.3, 0.6), size: rnd(0.4, 0.8), size1: 0.1, tile: 7, col: '#ffe0a0', col1: '#ff2a08', k: 2.6, k1: 1, drag: 4, rot: rnd(-3, 3) }); }
    fx.P.sparks(x, 1, z, '#ffb050', 16, 8, { size: 0.06 }); fx.P.smoke(x, 0.8, z, '#2a1c16', 5, { size: 0.8, sp: 1.4 });
    fx.decal(x, z, 'scorch', { r: R * 0.9, a: 0.7, dur: 6 }); fx.decal(x, z, 'cracks', { r: R * 0.8, add: true, col: '#ffb050', k: 1.6, dur: 1.4 });
    fx.shake(0.1 + c * 0.15); fx.ripple(x, 1, z, 0.01 + c * 0.012, 0.35, 0.12); sfx('boom', 40);
    if (struck) enemies.hit(struck, { amt: dmg(30 + 30 * c, 'fire'), el: 'fire', build: bk(45 + 25 * c), poise: 12 + 18 * c, kb: 3 + c * 2, ...from });
    for (const e of enemies.inRadius(x, z, R, gy(x, z))) if (e !== struck) enemies.hit(e, { amt: dmg((30 + 30 * c) * 0.5, 'fire'), el: 'fire', build: bk(25 + 15 * c), poise: 6 + 8 * c, kb: 2.5, fromX: x, fromZ: z });
  }

  /* ================================================================ SPARK */
  function spark(ctx) {
    const S = SPELLS.spark, cast = S.castT, p = P(); let done = false;
    // the soft-locked foe if it's in reach, else the nearest foe roughly ahead
    let e = alive(ctx.target) && Math.hypot(ctx.target.x - p.x, ctx.target.z - p.z) < S.range + ctx.target.T.r * ctx.target.scale + 0.5 ? ctx.target : null;
    if (e && !G.level.los(p.x, p.y + 1.3, p.z, e.x, (e.y || 0) + 1.2, e.z)) e = null;   // no sparks through stone
    if (!e) { let bd = S.range + 0.5; for (const o of enemies.inRadius(p.x, p.z, S.range + 0.5, p.y)) { if (!G.level.los(p.x, p.y + 1.3, p.z, o.x, (o.y || 0) + 1.2, o.z)) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (Math.abs(angDiff(Math.atan2(o.x - p.x, o.z - p.z), ctx.yaw)) < 1.1 && d < bd) { bd = d; e = o; } } }
    return { castT: cast, dur: cast + 0.16, moveK: 0.6, spell: 'spark', target: e,
      atk: t => pose(PS.thrust, t, cast, 0.06, 0.04, 0.1, { glow: 0.8 }),
      update(dt, t) { if (t < cast) { const h = hand(); fx.P.add({ x: h.x, y: h.y, z: h.z, life: 0.08, size: 0.5, tile: 9, col: '#c8dcff', k: 4, rot: Math.random() * 6 }); } },
      release() {
        if (done) return; done = true; const h = hand(), a = new THREE.Vector3(h.x, h.y + gy(h.x, h.z), h.z);
        if (alive(e)) { const H = enemies.head(e) * 0.6, b = new THREE.Vector3(e.x, H + gy(e.x, e.z), e.z);
          fx.beam(a, b, { col: '#9ab8ff', w: 0.45, dur: 0.2, branches: 2, amp: 1.2 }); fx.P.flash(e.x, H, e.z, '#c8dcff', 1.3, 0.15); fx.P.sparks(e.x, H, e.z, '#c8dcff', 14, 7, { size: 0.05 }); fx.light(e.x, H, e.z, '#9ab8ff', 18, 7, 0.2);
          enemies.hit(e, { amt: dmg(10, 'light'), el: 'light', build: bk(45), poise: 20, spark: true, kb: 1 }); sfx('zap'); }
        else { const yaw = ctx.yaw, b = new THREE.Vector3(p.x + Math.sin(yaw) * S.range, p.y + 1.0, p.z + Math.cos(yaw) * S.range);
          fx.beam(a, b, { col: '#9ab8ff', w: 0.3, dur: 0.14, amp: 1.6 }); fx.P.sparks(b.x, 1.0, b.z, '#c8dcff', 6, 4, { size: 0.04 }); sfx('zap', 40); }
      },
    };
  }

  const START = { frostbind, emberbolt, spark };
  return {
    start(id, ctx) { return START[id](ctx); },
    update(dt) { for (let i = projs.length - 1; i >= 0; i--) if (!projs[i].update(dt)) projs.splice(i, 1); },
  };
}
