import test from 'node:test';
import assert from 'node:assert/strict';
import { STAM, createStamina, canAct, spend, refund, tickStamina, DEFLECT, createGuard, guardPress, tickGuard, deflectWindow, resolveHit,
  createBalance, addBalance, tickBalance, flinches, backfires, BREAK_T } from '../src/logic/combat.js';
import { FIRE, FROST, SPORE, GLOW } from '../src/logic/elements.js';

const idle = { dashing: false, airH: 0, guarding: false, stamina: 100 };
const guard = (age, extra = {}) => ({ ...idle, guarding: true, guardAge: age, win: DEFLECT.win, ...extra });
const dash = (age, toward = false) => ({ ...idle, dashing: true, dashAge: age, dashToward: toward });

test('stamina: actions run it down, at 0 you are winded, it regenerates after a pause (slower while guarding)', () => {
  const s = createStamina();
  for (let i = 0; i < 5; i++) assert.ok(spend(s, STAM.dash));
  assert.equal(s.v, 0); assert.ok(s.winded > 0); assert.equal(canAct(s), false); assert.equal(spend(s, 1), false);
  tickStamina(s, 0.9); assert.equal(s.v, 0);                     // still winded: no regen
  tickStamina(s, 0.2); tickStamina(s, 1); assert.ok(s.v > 0);   // regen resumes
  const a = createStamina(), b = createStamina(); spend(a, 50); spend(b, 50);
  for (let i = 0; i < 20; i++) { tickStamina(a, 0.05); tickStamina(b, 0.05, true); }
  assert.ok(a.v > b.v, 'guarding regenerates slower');
  const c = createStamina(); spend(c, 99); assert.ok(canAct(c)); assert.ok(spend(c, 30)); assert.equal(c.v, 0);   // souls rule: allowed with any stamina left
  refund(c, 10); assert.equal(c.v, 10); assert.equal(c.winded, 0);
});

test('the deflect window shrinks while guard is spammed and recovers when you stop', () => {
  const g = createGuard(); guardPress(g); assert.equal(deflectWindow(g), DEFLECT.win);
  for (let i = 0; i < 5; i++) { tickGuard(g, 0.1); guardPress(g); }
  assert.ok(deflectWindow(g) < DEFLECT.win); assert.ok(deflectWindow(g) >= DEFLECT.min);
  for (let i = 0; i < 40; i++) tickGuard(g, 0.1);
  guardPress(g); assert.equal(deflectWindow(g), DEFLECT.win);
});

test('resolveHit: each kind has its answer', () => {
  // strike
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, guard(0.1)).out, 'deflect');
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, guard(0.5)).out, 'guard');
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, guard(0.5)).dmg, 0);
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, guard(0.5, { stamina: 10 })).out, 'guardBreak');
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, dash(0.1)).out, 'perfectDodge');
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, dash(0.2)).out, 'dodged');
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, idle).out, 'hit');
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, guard(0.1, { front: false })).out, 'hit');   // guard faces forward only
  // sweep: jump; guarding it knocks you down
  assert.equal(resolveHit({ kind: 'sweep', dmg: 20 }, { ...idle, airH: 1 }).out, 'jumped');
  assert.equal(resolveHit({ kind: 'sweep', dmg: 20 }, guard(0.1)).out, 'knockdown');
  assert.equal(resolveHit({ kind: 'sweep', dmg: 20 }, idle).out, 'knockdown');
  // thrust: pierce step (dash toward it), guard chips
  assert.equal(resolveHit({ kind: 'thrust', dmg: 20 }, dash(0.1, true)).out, 'pierce');
  assert.equal(resolveHit({ kind: 'thrust', dmg: 20 }, dash(0.1, false)).out, 'perfectDodge');
  assert.equal(resolveHit({ kind: 'thrust', dmg: 20 }, guard(0.5)).dmg, 6);
  assert.equal(resolveHit({ kind: 'thrust', dmg: 20 }, guard(0.1)).out, 'deflect');
  // slam: dodge; a deflect only halves it
  assert.deepEqual([resolveHit({ kind: 'slam', dmg: 30 }, guard(0.1)).out, resolveHit({ kind: 'slam', dmg: 30 }, guard(0.1)).dmg], ['knockdown', 15]);
  assert.equal(resolveHit({ kind: 'slam', dmg: 30 }, dash(0.05)).out, 'perfectDodge');
  // peril: guard and deflect fail
  assert.equal(resolveHit({ kind: 'peril', dmg: 30 }, guard(0.05)).out, 'hit');
  assert.equal(resolveHit({ kind: 'peril', dmg: 30 }, dash(0.18)).out, 'dodged');
  assert.equal(resolveHit({ kind: 'strike', dmg: 30 }, { ...idle, airH: 1 }).out, 'hit');   // jumping doesn't clear a strike
});

test('a perfect deflect of an elemental attack lets the blade catch the element and refunds stamina', () => {
  const r = resolveHit({ kind: 'strike', dmg: 12, el: FIRE }, guard(0.05));
  assert.equal(r.catch, FIRE); assert.ok(r.stam < 0);
});

test('balance fills to a Break, drains when left alone (slower when poisoned); frost and back hits fill faster', () => {
  const b = createBalance('small');
  assert.equal(addBalance(b, 20), null); assert.equal(addBalance(b, 25), 'break'); assert.equal(b.broken, BREAK_T);
  assert.equal(addBalance(b, 99), null);   // already broken
  const a = createBalance('medium'), c = createBalance('medium'); addBalance(a, 30); addBalance(c, 30);
  for (let i = 0; i < 60; i++) { tickBalance(a, 0.05); tickBalance(c, 0.05, true); }
  assert.ok(a.v < c.v, 'spore slows recovery');
  const f = createBalance('big'), n = createBalance('big'); addBalance(f, 10, { frost: true, behind: true }); addBalance(n, 10);
  assert.ok(f.v > n.v * 1.7);
});

test('poise: small foes flinch at anything, medium only at weighty hits, big foes and bosses never', () => {
  assert.ok(flinches('small', 0)); assert.ok(!flinches('medium', 0)); assert.ok(flinches('medium', 1));
  assert.ok(!flinches('big', 3)); assert.ok(!flinches('boss', 3));
});

test('backfires: the opposite element blows up a charge', () => {
  assert.ok(backfires(FIRE, FROST)); assert.ok(backfires(FROST, FIRE)); assert.ok(backfires(SPORE, GLOW)); assert.ok(backfires(GLOW, SPORE));
  assert.ok(!backfires(FIRE, FIRE)); assert.ok(!backfires(FIRE, SPORE)); assert.ok(!backfires(null, FROST));
});

test('hitBalance maps attacks to balance damage and weight', async () => {
  const { hitBalance, BAL, WEIGHT } = await import('../src/logic/combat.js');
  assert.deepEqual(hitBalance({ melee: true, swing: 1 }), { amt: BAL.light, w: WEIGHT.light });
  assert.deepEqual(hitBalance({ melee: true, swing: 3, finisher: true }), { amt: BAL.third, w: WEIGHT.third });
  assert.deepEqual(hitBalance({ melee: true, heavy: true, swing: 'heavy' }), { amt: BAL.heavy, w: WEIGHT.heavy });
  assert.equal(hitBalance({ melee: true, swing: 'plunge' }).amt, BAL.plunge);
  assert.equal(hitBalance({ power: 0.8 }).amt, BAL.arrow);
  assert.equal(hitBalance({ melee: true, heavy: true, skill: 'wave' }).amt, BAL.skill);
  assert.equal(hitBalance({ el: 1 }).amt, BAL.spell);
  assert.equal(hitBalance({ melee: true, swing: 1, crit: true }).w, WEIGHT.crit);
  assert.deepEqual(hitBalance({ bal: 45, counter: 'stomp' }), { amt: 45, w: WEIGHT.stomp });
});
