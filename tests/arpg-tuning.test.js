import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE_DEFS, defaults, clampTune, loadTune, saveTune, isDefault, takenK, tuneLabel } from '../arpg/src/game/tuning.js';

const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; };

test('defaults: every multiplier 1, flasks 4', () => {
  const T = defaults();
  for (const d of TUNE_DEFS) assert.equal(T[d.id], d.abs ? d.def : 1);
  assert.equal(T.flasks, 4); assert.ok(isDefault(T));
});
test('values are clamped to range and step', () => {
  assert.equal(clampTune('hp', 99), 4); assert.equal(clampTune('hp', 0), 0.25);
  assert.equal(clampTune('flasks', 6.4), 6); assert.equal(clampTune('taken', 0), 0);
  assert.equal(clampTune('dmg', 'x'), 1);
});
test('save and load round-trip; junk is ignored', () => {
  const s = mem(), T = defaults(); T.hp = 2; T.bossDmg = 0.5; saveTune(s, T);
  const L = loadTune(s); assert.equal(L.hp, 2); assert.equal(L.bossDmg, 0.5); assert.ok(!isDefault(L));
  s.setItem('rw.tune', '{bad'); assert.ok(isDefault(loadTune(s)));
  s.setItem('rw.tune', JSON.stringify({ hp: 50, nope: 3 })); const J = loadTune(s); assert.equal(J.hp, 4); assert.ok(!('nope' in J));
});
test('damage taken: by source, times the overall multiplier', () => {
  const T = defaults(); T.taken = 0.5; T.bossDmg = 2; T.enemyDmg = 0;
  assert.equal(takenK(T, true), 1); assert.equal(takenK(T, false), 0);
});
test('labels', () => { assert.equal(tuneLabel('hp', 1.5), '×1.50'); assert.equal(tuneLabel('flasks', 6), '6'); });
