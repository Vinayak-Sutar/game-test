// The ability wheel: 8 sectors (logic/tools.js flick maths) and the loadout's wheel slots (logic/loadout.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlick, sectorFor, sectorAngle } from '../src/logic/tools.js';
import { normLoadout, assign, clearSlot, WHEEL_N } from '../src/logic/loadout.js';

test('8 sectors: up is 0, clockwise, centred on their angle', () => {
  assert.equal(sectorFor(0, -100, 8), 0);
  assert.equal(sectorFor(100, 0, 8), 2);
  assert.equal(sectorFor(0, 100, 8), 4);
  assert.equal(sectorFor(-100, 0, 8), 6);
  assert.equal(sectorFor(70, -70, 8), 1);
  assert.equal(sectorFor(5, -5, 8), -1);   // inside the dead zone
  for (let i = 0; i < 8; i++) { const a = sectorAngle(i, 8); assert.equal(sectorFor(Math.sin(a) * 80, -Math.cos(a) * 80, 8), i); }
});

test('a flick picks from the first pixel past the dead zone; a quick still tap is a tap (recast)', () => {
  const f = createFlick({ n: 8 });
  f.start(); f.update(0.03); f.move(0, -40); assert.equal(f.sel, 0); f.move(60, 40); assert.equal(f.sel, 2);
  assert.deepEqual(f.end(), { pick: 2, tap: false });
  f.start(); f.update(0.1); assert.deepEqual(f.end(), { pick: -1, tap: true });
  f.start(); f.update(0.5); assert.deepEqual(f.end(), { pick: -1, tap: false });   // held open, nothing picked: no cast
  f.start(); f.set(0, -50); f.set(3, -4); assert.equal(f.end().pick, 0);   // back in the middle keeps the last pick
});

test('wheel slots take skills and spells, can be emptied, never duplicate', () => {
  const A = { a: { type: 'skill' }, b: { type: 'skill' }, c: { type: 'skill' }, d: { type: 'skill' }, e: { type: 'skill' }, s1: { type: 'spell' }, s2: { type: 'spell' }, s3: { type: 'spell' }, s4: { type: 'spell' }, s5: { type: 'spell' } };
  const lo = normLoadout(null, A, { skills: ['a', 'b', 'c', 'd'], spells: ['s1', 's2', 's3', 's4'] });
  assert.equal(lo.wheel.length, WHEEL_N);
  assert.ok(assign(lo, 'wheel', 0, 'e', A)); assert.ok(assign(lo, 'wheel', 1, 's5', A));
  assert.ok(assign(lo, 'wheel', 3, 'e', A)); assert.equal(lo.wheel[0], null); assert.equal(lo.wheel[3], 'e');   // moved, not copied
  assert.equal(assign(lo, 'wheel', 4, 's1', A), false);   // would leave a spell quick slot empty
  assert.ok(assign(lo, 'spells', 0, 's5', A)); assert.equal(lo.spells[0], 's5'); assert.equal(lo.wheel[1], 's1');   // swapped
  clearSlot(lo, 'wheel', 1); assert.equal(lo.wheel[1], null);
  clearSlot(lo, 'spells', 0); assert.equal(lo.spells[0], 's5');   // quick slots are never emptied
});
