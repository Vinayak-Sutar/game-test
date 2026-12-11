// Combat rules for Riftwalk, kept pure (no three.js) so they can be unit-tested (tests/arpg-combat.test.js).
//   · status build-up: each elemental hit fills a meter on the foe; at 100 it triggers Burning / Frostbite / Charged
//   · combos: a hit of a different kind on a status cashes it in (Thaw, Flashfire, Discharge, Shatter)
//   · poise: hits wear it down; broken poise = staggered (open to a riposte); it recovers after a pause
//   · blocking: foes with a front guard (the Shieldbearer) shrug off hits from the front, except heavies and lightning
//   · the player's stamina and Ward (tap = perfect window, hold = barrier)
// Elements use the game's keys: fire, cold (frost), light (storm), phys.

export const BUILD_MAX = 100;
export const STATUS_T = { fire: 6, cold: 6, light: 8 };            // Burning · Frostbite · Charged
export const STATUS_NAME = { fire: 'BURNING', cold: 'FROSTBITE', light: 'CHARGED' };
export const STAGGER_T = 2.5, POISE_DELAY = 2, POISE_REGEN = 0.5;   // regen: fraction of max per second
export const COMBO = {
  thaw: { name: 'THAW', col: '#ffb27a', mult: 2.5, poise: 50 },
  flashfire: { name: 'FLASHFIRE', col: '#ffcf6a', mult: 1.5, spread: 60, r: 3 },
  discharge: { name: 'DISCHARGE', col: '#a8c8ff', stun: 0.8, mana: 10 },
  shatter: { name: 'SHATTER', col: '#bfe8ff', mult: 1.5 },
};
export const COMBO_MANA = 5;
export const SPARK_WINDUP_K = 3;     // Spark's poise damage on a gold (interruptible) windup
export const RIPOSTE_K = 3;
export const FROSTBITE_DMG = 1.2, FROSTBITE_SLOW = 0.6;

// per-foe combat state. def: { poise, weak:{el:k}, resist:{el:k}, blockArc, noRoot, rootK, burnDps }
export function createFoe(def = {}) {
  return { def, build: { fire: 0, cold: 0, light: 0 }, buildT: 0, burning: 0, frostbite: 0, charged: 0, rooted: 0,
    poise: def.poise ?? 30, poiseT: 99, stagger: 0, stun: 0, known: new Set(), burnAcc: 0 };
}

// is the attacker inside the foe's guarded front arc? (yaw: foe facing; ax,az: attacker relative to foe)
export function inFront(yaw, dx, dz, arc) {
  const a = Math.atan2(dx, dz), d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw));
  return Math.abs(d) < arc / 2;
}

// Resolve one hit on a foe. hit: { amt, el, poise, build, sword, heavy, spark, riposte, noCombo, front (attacker in front arc),
// windGold (foe is in an interruptible windup) }. Mutates c, returns what happened.
export function resolveHit(c, hit) {
  const D = c.def, el = hit.el || 'phys', out = { dmg: 0, poise: 0, combos: [], procs: [], blocked: false, interrupted: false, staggered: false, mana: 0, stun: 0, weak: 0 };
  let k = 1, poise = hit.poise || 0, build = hit.build || 0;
  // a front guard: heavies break through, lightning conducts through the shield (and rattles it)
  if (D.blockArc && hit.front && !hit.heavy && !hit.riposte && c.stagger <= 0) {
    if (el === 'light') poise *= 2;
    else { out.blocked = true; k *= 0.1; poise *= 0.5; build = 0; }
  }
  if (hit.heavy && D.blockArc && hit.front) poise *= 1.5;
  // weakness / resistance (learned by the player on contact)
  const wk = (D.weak && D.weak[el]) || (D.resist && D.resist[el]) || 1;
  if (wk !== 1 && !out.blocked) { k *= wk; out.weak = wk; c.known.add(el); }
  if (c.frostbite > 0) k *= FROSTBITE_DMG;
  // combos cash in the state that triggers them
  if (!hit.noCombo && !out.blocked) {
    const frosty = c.rooted > 0 || c.frostbite > 0;
    if (el === 'fire' && frosty) { k *= COMBO.thaw.mult; poise += COMBO.thaw.poise; c.rooted = 0; c.frostbite = 0; c.build.cold = 0; out.combos.push('thaw'); }
    else if (hit.heavy && hit.sword && frosty) { k *= COMBO.shatter.mult; poise = Math.max(poise, c.poise + 1); c.rooted = 0; c.frostbite = 0; c.build.cold = 0; out.combos.push('shatter'); }
    if (el === 'light' && c.burning > 0) { k *= COMBO.flashfire.mult; c.burning = 0; out.combos.push('flashfire'); }
    if (hit.sword && c.charged > 0) { c.charged = 0; out.stun = COMBO.discharge.stun; out.mana += COMBO.discharge.mana; out.combos.push('discharge'); }
    out.mana += out.combos.length * COMBO_MANA;
  }
  // a Spark on a gold windup: the attack is cancelled, and the poise hit is tripled
  if (hit.spark && hit.windGold && !out.blocked) { out.interrupted = true; poise *= SPARK_WINDUP_K; }
  if (hit.riposte && c.stagger > 0) { k *= RIPOSTE_K; c.stagger = 0; }
  // build-up → statuses
  if (build > 0 && c.build[el] != null) {
    c.build[el] += build; c.buildT = 0;
    if (c.build[el] >= BUILD_MAX) { c.build[el] = 0; out.procs.push(el);
      if (el === 'fire') c.burning = STATUS_T.fire; if (el === 'cold') c.frostbite = STATUS_T.cold; if (el === 'light') c.charged = STATUS_T.light; }
  }
  // poise (staggered foes take no poise damage; their next big moment is the riposte)
  if (poise > 0 && c.stagger <= 0 && !hit.riposte) {
    c.poise -= poise; c.poiseT = 0; out.poise = poise;
    if (c.poise <= 0) { c.stagger = STAGGER_T; c.poise = D.poise ?? 30; out.staggered = true; out.interrupted = true; }
  }
  if (out.stun) c.stun = Math.max(c.stun, out.stun);
  out.dmg = Math.max(out.blocked ? 0 : 1, Math.round((hit.amt || 0) * k));
  return out;
}

// Frost Bind: roots the foe (unless it floats); its rootK shortens the hold. Returns the root time applied.
export function root(c, t) { if (c.def.noRoot) return 0; const r = t * (c.def.rootK ?? 1); c.rooted = Math.max(c.rooted, r); return r; }

// per-frame: timers, poise recovery, build-up decay, burn damage. Returns the burn damage dealt this frame.
export function tickFoe(c, dt) {
  const D = c.def;
  c.stagger = Math.max(0, c.stagger - dt); c.stun = Math.max(0, c.stun - dt); c.rooted = Math.max(0, c.rooted - dt);
  c.frostbite = Math.max(0, c.frostbite - dt); c.charged = Math.max(0, c.charged - dt);
  c.poiseT += dt; if (c.poiseT > POISE_DELAY && c.stagger <= 0) c.poise = Math.min(D.poise ?? 30, c.poise + (D.poise ?? 30) * POISE_REGEN * dt);
  c.buildT += dt; if (c.buildT > 3) for (const k in c.build) c.build[k] = Math.max(0, c.build[k] - 15 * dt);
  let burn = 0;
  if (c.burning > 0) { c.burning = Math.max(0, c.burning - dt); c.burnAcc += (D.burnDps ?? 8) * dt; if (c.burnAcc >= 1) { burn = Math.floor(c.burnAcc); c.burnAcc -= burn; } }
  return burn;
}
export const canAct = c => c.stagger <= 0 && c.stun <= 0;
export const canMove = c => canAct(c) && c.rooted <= 0;
export const speedK = c => (c.frostbite > 0 ? FROSTBITE_SLOW : 1);

/* ---------------------------------------------------------------- the player's stamina */
export const STAM = { max: 100, regen: 40, delay: 0.5, dash: 25, light: 12, heavy: 28, cast: 8, jump: 10, wardPerS: 10, exhaust: 1 };
export function createStamina(max = STAM.max) { return { v: max, max, t: 99, ex: 0 }; }
// souls rule: an action is allowed with any stamina left (it can go to 0), not while exhausted
export const hasStamina = s => s.v > 0 && s.ex <= 0;
export function spendStamina(s, n) { if (!hasStamina(s)) return false; s.v = Math.max(0, s.v - n * (s.costK ?? 1)); s.t = 0; if (s.v <= 0) s.ex = STAM.exhaust; return true; }
export function drainStamina(s, n) { s.v = Math.max(0, s.v - n * (s.costK ?? 1)); s.t = 0; if (s.v <= 0 && s.ex <= 0) s.ex = STAM.exhaust; }
export function tickStamina(s, dt, holding = false) { s.ex = Math.max(0, s.ex - dt); s.t += dt; if (s.t > STAM.delay && !holding) s.v = Math.min(s.max, s.v + STAM.regen * (s.regenK ?? 1) * dt); }

/* ---------------------------------------------------------------- the player's Ward */
// Ward is a real shield: a blocked hit costs stamina, never health. Area attacks (ground waves, burning
// ground, falling rocks), red attacks and hits from behind go through it.
// perfect: seconds after raising it that count as a perfect Ward; arc / perfectArc: the cone it covers (radians)
export const WARD = { perfect: 0.25, arc: 3.2, perfectArc: 4.0, perfectPoise: 40 };
export const blockCost = dmg => Math.round(10 + dmg * 0.6);
// wardAge: seconds since it was raised (null: not raised) · off: |angle| between facing and the hit (null: no source)
export function wardHit(wardAge, off, dmg, unblockable, stamina) {
  const none = { taken: dmg, perfect: false, blocked: false, broken: false, stamina: 0 };
  if (wardAge == null || unblockable || off == null) return none;
  if (wardAge <= WARD.perfect && off < WARD.perfectArc / 2) return { taken: 0, perfect: true, blocked: true, broken: false, stamina: 0 };
  if (off >= WARD.arc / 2) return none;
  const cost = blockCost(dmg);
  return { taken: 0, perfect: false, blocked: true, broken: stamina < cost, stamina: cost };   // a broken guard still stops the blow, but leaves you reeling
}
// an interrupted cast refunds half of its mana
export const interruptRefund = cost => Math.floor(cost / 2);
