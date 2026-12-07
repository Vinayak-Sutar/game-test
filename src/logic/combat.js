// Combat rules (pure, Node-testable): stamina, how an incoming attack resolves against what the player is doing,
// enemy balance (posture) and poise, critical multipliers, and elemental backfires.
//
// Every enemy and boss attack is one of five kinds, each with one consistent tell and one best answer:
//   strike — a normal swing or bite. Tell: a white glint. Best: DEFLECT (guard pressed just before impact); guard and dodge work.
//   sweep  — low and wide. Tell: dust at the feet. Best: JUMP over it (then a Vault Stomp); guarding it knocks you down.
//   thrust — lunge, charge, dive. Tell: a blue glint. Best: PIERCE STEP (dash into it); guarding lets 30% through.
//   slam   — overhead or ground burst. Tell: a long held pose and tremor dust. Best: DODGE; a deflect only halves it.
//   peril  — grab or unblockable. Tell: one red flare on the body. Only a dodge (or a jump, if it is low) avoids it.
import { FIRE, FROST, SPORE, GLOW } from './elements.js';

export const KINDS = ['strike', 'sweep', 'thrust', 'slam', 'peril'];   // (+ 'touch' and 'dot': contact and hazard damage)

// ---------------------------------------------------------------- stamina
export const STAM = {
  max: 100, regen: 45, delay: 0.5, guardRegenK: 0.4, windT: 1.0,
  dash: 20, sprint: 12, swing: 7, swing3: 12, heavy: 20, air: 7, jump: 6, skill: 10, guardK: 0.8, deflectRefund: 10,
};
export const createStamina = () => ({ v: STAM.max, max: STAM.max, wait: 0, winded: 0 });
// Souls rule: anything is allowed while there is some stamina left, and it may run the bar down to 0.
export const canAct = s => s.v > 0 && s.winded <= 0;
export function spend(s, cost) {
  if (!canAct(s)) return false;
  s.v = Math.max(0, s.v - cost); s.wait = STAM.delay;
  if (s.v <= 0) s.winded = STAM.windT;
  return true;
}
export function refund(s, n) { s.v = Math.min(s.max, s.v + n); if (s.v > 0) s.winded = 0; }
export function tickStamina(s, dt, guarding = false, k = 1) {
  if (s.winded > 0) { s.winded = Math.max(0, s.winded - dt); s.wait = Math.max(0, s.wait - dt); return; }
  if (s.wait > 0) { s.wait = Math.max(0, s.wait - dt); return; }
  s.v = Math.min(s.max, s.v + STAM.regen * (guarding ? STAM.guardRegenK : 1) * k * dt);
}

// ---------------------------------------------------------------- deflect window (with an anti-mash rule)
// The window is generous for a clean press and shrinks while guard is spammed; the spam count decays when you stop.
export const DEFLECT = { win: 0.18, min: 0.07, step: 0.035, decay: 2.2, perfectDodge: 0.15, pierce: 0.2 };
export const createGuard = () => ({ on: false, age: 99, spam: 0 });
export function guardPress(g) { if (g.age < 0.6) g.spam = Math.min(4, g.spam + 1); g.on = true; g.age = 0; }   // age = time since the last press
export function guardRelease(g) { g.on = false; }
export function tickGuard(g, dt) { g.age += dt; if (g.age > 0.6) g.spam = Math.max(0, g.spam - DEFLECT.decay * dt); }
// base: the guard item's own window (logic/gear.js GUARDS: a buckler's is wide, a tower shield's narrow)
export const deflectWindow = (g, base = DEFLECT.win) => Math.max(DEFLECT.min, base - DEFLECT.step * Math.floor(g.spam));

// ---------------------------------------------------------------- resolving a hit on the player
// atk: { kind, dmg, el? }   d: { dashing, dashAge, dashToward, airH, guarding, guardAge, win, stamina, front, guard? }
// d.guard: a guard profile from logic/gear.js GUARDS (what the hands block with); without one, a lone blade.
// → { out, dmg (taken), stam (stamina spent), catch? (element the blade takes), parry?, stagger? }
//   out: 'pierce' | 'perfectDodge' | 'dodged' | 'jumped' | 'deflect' | 'guard' | 'guardBreak' | 'knockdown' | 'hit'
//   parry: the deflect was a shield parry (the foe is left open for a riposte) · stagger: blocked, with a stumble
export const GB = { cost: 2.5, boss: 1.5 };   // guard-breaker stamina multiplier · how much more a boss's blow weighs on a guard
const BLADE = { cost: STAM.guardK, chip: { thrust: 0.3 }, win: DEFLECT.win, sweep: 'knockdown', slam: 'knockdown', slamK: 0.7 };
export function resolveHit(atk, d) {
  const k = atk.kind || 'strike', dmg = atk.dmg || 0;
  // 'touch' (walking into a thorny or burning body) and 'dot' (standing in fire): no counters, a dash just avoids them
  if (k === 'touch' || k === 'dot') return d.dashing ? { out: 'dodged', dmg: 0, stam: 0 } : { out: 'hit', dmg, stam: 0 };
  if (d.dashing) {
    if (k === 'thrust' && d.dashToward && d.dashAge <= DEFLECT.pierce) return { out: 'pierce', dmg: 0, stam: 0 };
    return { out: d.dashAge <= DEFLECT.perfectDodge ? 'perfectDodge' : 'dodged', dmg: 0, stam: 0 };
  }
  if ((d.airH || 0) > 0.7 && (k === 'sweep' || atk.low)) return { out: 'jumped', dmg: 0, stam: 0 };
  if (d.guarding && d.front !== false && k !== 'peril') {
    const G = d.guard || BLADE, deflecting = d.guardAge <= (d.win ?? G.win);
    if (deflecting && (k === 'strike' || k === 'thrust')) return { out: 'deflect', dmg: 0, stam: -STAM.deflectRefund, catch: G.shield ? null : atk.el ?? null, parry: !!G.shield };
    const how = k === 'sweep' ? G.sweep : k === 'slam' ? G.slam : 'guard';
    if (how === 'knockdown') return { out: 'knockdown', dmg: Math.round(dmg * (deflecting ? 0.5 : k === 'slam' ? G.slamK : 1)), stam: 0 };
    // atk.heavy: a big body's blows weigh on the guard (bosses ×1.5) · atk.gb: a guard-breaker (×2.5, staggers any guard)
    const heavy = (k === 'slam' ? 1.5 : 1) * (atk.heavy || 1) * (atk.gb ? GB.cost : 1), cost = dmg * G.cost * heavy, st = d.stamina ?? STAM.max;
    if (cost >= st) return { out: 'guardBreak', dmg: Math.round(dmg * 0.5), stam: st };
    const chip = (G.chip[k] || 0) + (G.shield && atk.el != null ? 0.2 : 0);
    const r = { out: 'guard', dmg: Math.round(dmg * chip), stam: cost };
    if (how === 'stagger' || atk.gb) r.stagger = true;
    return r;
  }
  return { out: k === 'slam' || k === 'sweep' ? 'knockdown' : 'hit', dmg, stam: 0 };
}

// ---------------------------------------------------------------- balance (posture) and poise
export const SIZE = { small: { bal: 40, poise: 0 }, medium: { bal: 70, poise: 1 }, big: { bal: 110, poise: 2 }, boss: { bal: 240, poise: 3 } };
// balance damage of the player's actions
export const BAL = { light: 8, third: 16, heavy: 26, air: 10, plunge: 30, arrow: 5, skill: 22, spell: 14, deflect: 22, deflectThrust: 28, parry: 40, gcounter: 30, stomp: 45, pierce: 35, backfire: 999 };
// hit weight of an action: 0 light · 1 third / heavy / skill · 2 counter (deflect, stomp, pierce) · 3 critical
export const WEIGHT = { light: 0, air: 0, arrow: 0, spell: 0, third: 1, heavy: 1, skill: 1, plunge: 1, deflect: 2, stomp: 2, pierce: 2, crit: 3 };
export const BREAK_T = 2.5;
// balance damage and hit weight of one hit, from the meta the player's attacks pass to target.hit()
// (meta.bal / meta.counter override: counters set them; meta.swing: 1 | 2 | 3 | 'heavy' | 'air' | 'plunge')
export function hitBalance(meta = {}) {
  if (meta.bal != null) return { amt: meta.bal * (meta.balK || 1), w: meta.counter ? (WEIGHT[meta.counter] ?? 2) : 1 };
  const s = meta.swing;
  const key = meta.power != null ? 'arrow' : s === 'heavy' ? 'heavy' : s === 3 ? 'third' : s === 'air' ? 'air' : s === 'plunge' ? 'plunge'
    : meta.skill ? 'skill' : meta.reaction ? 'skill' : meta.melee ? (meta.heavy ? 'heavy' : 'light') : meta.el != null ? 'spell' : 'light';
  return { amt: BAL[key] * (meta.balK || 1), w: meta.crit ? WEIGHT.crit : WEIGHT[key] };   // balK: the weapon's balance damage (logic/gear.js)
}
export const createBalance = (size = 'small') => ({ v: 0, max: (SIZE[size] || SIZE.small).bal, t: 0, broken: 0, size });
// → 'break' when it fills
export function addBalance(b, amt, o = {}) {
  if (b.broken > 0) return null;
  b.v += amt * (o.frost ? 1.4 : 1) * (o.behind ? 1.3 : 1) * (o.burning && o.burnK ? o.burnK : 1); b.t = 2;
  if (b.v >= b.max) { b.v = 0; b.broken = BREAK_T; return 'break'; }
  return null;
}
export function tickBalance(b, dt, spore = false) {
  if (b.broken > 0) { b.broken = Math.max(0, b.broken - dt); return; }
  if (b.t > 0) { b.t = Math.max(0, b.t - dt); return; }
  b.v = Math.max(0, b.v - b.max * 0.25 * (spore ? 0.4 : 1) * dt);
}
// does a hit of this weight make a foe of this size flinch (interrupt its attack)?
// small: any hit · medium: thirds, heavies, skills and counters · big and bosses: never (only a Break stops them)
export const flinches = (size, weight) => { const p = (SIZE[size] || SIZE.small).poise; return p <= 1 && weight >= p; };

// ---------------------------------------------------------------- criticals
export const CRIT = { riposte: 3, riposteBoss: 4, backstab: 2.5, afterDodge: 1.5, afterDodgeT: 1.5, pierceT: 1.2 };

// ---------------------------------------------------------------- elemental backfire: the right element into a charge blows it up
const COUNTER = { [FIRE]: FROST, [FROST]: FIRE, [SPORE]: GLOW, [GLOW]: SPORE };
export const backfires = (chargeEl, hitEl) => chargeEl != null && hitEl != null && COUNTER[chargeEl] === hitEl;

// ---------------------------------------------------------------- flasks
export const FLASK = { n: 3, heal: 45, drink: 0.9, slow: 0.35 };
