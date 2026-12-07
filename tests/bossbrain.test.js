import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrain, observe, tick, level, pick, weights, holdT, idleK, wantsCloser } from '../src/logic/bossbrain.js';
import { resolveHit, GB } from '../src/logic/combat.js';
import { GUARDS } from '../src/logic/gear.js';

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('brain: habits rise with evidence and fade', () => {
  const b = createBrain();
  for (let i = 0; i < 50; i++) tick(b, 0.1, { guarding: true, dist: 3 });
  assert.ok(b.h.turtle > 0.6, 'guarding up close for 5 s reads as turtling: ' + b.h.turtle);
  for (let i = 0; i < 100; i++) tick(b, 0.1, { guarding: false, dist: 3 });
  assert.ok(b.h.turtle < 0.3, 'and fades once you stop: ' + b.h.turtle);
  for (let i = 0; i < 50; i++) tick(b, 0.1, { dist: 12 });
  assert.ok(b.h.range > 0.6, 'staying far reads as range: ' + b.h.range);
  observe(b, 'parry'); observe(b, 'parry'); assert.ok(b.h.parry >= 0.6);
  const p0 = b.h.passive; observe(b, 'melee'); assert.ok(b.h.passive < p0 && b.h.pressure > 0);
});

test('brain: the gear sets a floor', () => {
  const b = createBrain(); tick(b, 0.01, { dist: 4, gear: { guard: 'tower', ranged: true } });
  assert.ok(level(b, 'turtle') >= 0.3 && level(b, 'range') >= 0.2);
  tick(b, 0.01, { dist: 4, gear: { guard: 'sword' } });
  assert.ok(level(b, 'turtle') < 0.05);
});

test('brain: picks lean toward the answer to a habit', () => {
  const moves = [{ id: 'combo', w: 1 }, { id: 'kick', w: 0.4, vs: { turtle: 4 } }, { id: 'thrust', w: 0.6, vs: { range: 3 }, when: c => c.d > 3 }];
  const calm = createBrain(), turt = createBrain();
  turt.h.turtle = 0.9;
  const share = (b, id, ctx) => { const ws = weights(b, moves, ctx), t = ws.reduce((s, x) => s + x.w, 0); return (ws.find(x => x.m.id === id)?.w || 0) / t; };
  assert.ok(share(turt, 'kick', { d: 5 }) > share(calm, 'kick', { d: 5 }) * 2);
  assert.equal(share(calm, 'thrust', { d: 2 }), 0, 'when() rules a move out');
});

test('brain: never the same move three times running, cooldowns hold', () => {
  const b = createBrain(), moves = [{ id: 'a', w: 100 }, { id: 'b', w: 1 }];
  const got = []; for (let i = 0; i < 6; i++) got.push(pick(b, moves, {}, seq(0)));
  for (let i = 2; i < got.length; i++) assert.ok(!(got[i] === got[i - 1] && got[i] === got[i - 2]), got.join(''));
  const c = createBrain(), m2 = [{ id: 'x', w: 100, cd: 5 }, { id: 'y', w: 1 }];
  assert.equal(pick(c, m2, {}, seq(0)), 'x'); assert.equal(pick(c, m2, {}, seq(0)), 'y');
  tick(c, 6); assert.equal(pick(c, m2, {}, seq(0)), 'x');
});

test('brain: delayed swings, pressing the passive, flask pressure', () => {
  const b = createBrain();
  assert.equal(holdT(b, () => 0.5), 0, 'no parry habit: no delay');
  b.h.parry = 0.9; const t = holdT(b, () => 0.1); assert.ok(t > 0.2 && t <= 0.35);
  b.h.passive = 1; assert.ok(idleK(b) <= 0.6 + 1e-9);
  observe(b, 'heal'); assert.equal(wantsCloser(b), true); assert.equal(wantsCloser(b), false, 'spent once used');
});

test('guard pressure: boss blows and guard-breakers', () => {
  const g = (guard, st = 100) => ({ guarding: true, guardAge: 0.5, front: true, guard, stamina: st });
  const tower = GUARDS.tower;
  const plain = resolveHit({ kind: 'strike', dmg: 20 }, g(tower)), boss = resolveHit({ kind: 'strike', dmg: 20, heavy: GB.boss }, g(tower));
  assert.equal(plain.out, 'guard'); assert.ok(Math.abs(boss.stam - plain.stam * GB.boss) < 1e-9);
  const gb = resolveHit({ kind: 'strike', dmg: 20, gb: true }, g(tower));
  assert.equal(gb.out, 'guard'); assert.ok(gb.stagger, 'a guard-breaker staggers even a tower shield'); assert.ok(gb.stam > plain.stam * 2);
  assert.equal(resolveHit({ kind: 'strike', dmg: 20, gb: true }, g(tower, 10)).out, 'guardBreak');
  assert.equal(resolveHit({ kind: 'strike', dmg: 20, gb: true }, { ...g(tower), guardAge: 0.05 }).out, 'deflect', 'timing still beats it');
  assert.equal(resolveHit({ kind: 'peril', dmg: 20 }, g(tower)).out, 'hit', 'perils stay unblockable');
});
