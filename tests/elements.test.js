import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRE, FROST, SPORE, GLOW, newStatus, applyElement, physicalHit, tickStatus, moveMul, canAct } from '../src/logic/elements.js';

test('three frost stacks freeze, a physical hit shatters', () => {
  const s = newStatus();
  assert.equal(applyElement(s, FROST), null); assert.equal(applyElement(s, FROST), null);
  assert.equal(applyElement(s, FROST), 'freeze'); assert.ok(s.frozen > 0); assert.equal(canAct(s), false); assert.equal(moveMul(s), 0);
  assert.equal(physicalHit(s), 'shatter'); assert.equal(s.frozen, 0);
});

test('fire meets frost (either order) = steam', () => {
  const a = newStatus(); applyElement(a, FROST); assert.equal(applyElement(a, FIRE), 'steam');
  const b = newStatus(); applyElement(b, FIRE); assert.equal(applyElement(b, FROST), 'steam'); assert.equal(b.burn, 0);
});

test('fire + spore = toxic blast, glow + fire = flare', () => {
  const a = newStatus(); applyElement(a, SPORE); assert.equal(applyElement(a, FIRE), 'toxic');
  const b = newStatus(); applyElement(b, FIRE); assert.equal(applyElement(b, SPORE), 'toxic');
  const c = newStatus(); applyElement(c, GLOW); assert.equal(applyElement(c, FIRE), 'flare');
  const d = newStatus(); applyElement(d, FIRE); assert.equal(applyElement(d, GLOW), 'flare');
});

test('burn and poison deal damage over time, chill wears off', () => {
  const s = newStatus(); applyElement(s, FIRE); let dmg = 0; for (let i = 0; i < 20; i++) dmg += tickStatus(s, 0.1);
  assert.ok(dmg >= 12, 'burn ticks: ' + dmg);
  const p = newStatus(); applyElement(p, SPORE); applyElement(p, SPORE); let pd = 0; for (let i = 0; i < 12; i++) pd += tickStatus(p, 0.1); assert.ok(pd >= 8, "poison ticks: " + pd);
  const c = newStatus(); applyElement(c, FROST); assert.ok(moveMul(c) < 1); for (let i = 0; i < 40; i++) tickStatus(c, 0.1); assert.equal(c.chill, 0);
});
