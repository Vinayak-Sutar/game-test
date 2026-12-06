import test from 'node:test';
import assert from 'node:assert/strict';
import { SPELLS, SPELL_ORDER, DEFAULT_SPELLS, SCHOOLS, createEssence, comboFor, fallDamage, FIRE, FROST, GLOW } from '../src/logic/spells.js';
import { newStatus, applyElement, tickStatus, moveMul, canAct, root, suspend, soak } from '../src/logic/elements.js';
import { normLoadout, assign, find, WHEEL_N } from '../src/logic/loadout.js';

test('catalogue: every spell is complete and ordered', () => {
  assert.equal(SPELL_ORDER.length, Object.keys(SPELLS).length);
  for (const id of SPELL_ORDER) { const s = SPELLS[id]; assert.ok(s.name && s.desc && SCHOOLS[s.school] && s.cost > 0 && s.cd > 0 && s.shape, id); assert.ok(['quick', 'charge', 'channel', 'self'].includes(s.cast), id); if (s.cast === 'channel') assert.ok(s.drain > 0, id); }
  for (const id of DEFAULT_SPELLS) assert.ok(SPELLS[id]);
});

test('essence: spend, wait, regen, drain, boost', () => {
  const e = createEssence({ max: 100, regen: 10, delay: 1 });
  assert.ok(e.spend(30)); assert.equal(e.val, 70); assert.equal(e.spend(80), false); assert.equal(e.val, 70);
  e.step(0.5); assert.equal(e.val, 70);   // still in the pause
  e.step(0.5); e.step(1); assert.equal(e.val, 80);
  e.boost = 2; e.step(1); assert.equal(e.val, 100);
  assert.ok(e.drain(60)); assert.equal(e.drain(60), false); assert.equal(e.val, 0);
  e.gain(500); assert.equal(e.val, 100);
});

test('control statuses: rooted can strike, suspended cannot, both stop movement; timers run out', () => {
  const s = newStatus(); root(s, 4); assert.equal(moveMul(s), 0); assert.equal(canAct(s), true);
  tickStatus(s, 4.1); assert.equal(moveMul(s), 1);
  assert.ok(suspend(s, 3, 2.5)); assert.equal(canAct(s), false); assert.equal(s.suspH, 2.5);
  tickStatus(s, 3.1); assert.equal(canAct(s), true);
  const b = newStatus(); assert.equal(suspend(b, 3, 2, true), false); root(b, 4, true); assert.equal(b.root, 1);   // bosses
});

test('soaked: frost freezes at once, fire only dries', () => {
  const s = newStatus(); soak(s); assert.equal(applyElement(s, FROST), 'freeze'); assert.ok(s.frozen > 0);
  const f = newStatus(); soak(f, 6); assert.equal(applyElement(f, FIRE), null); assert.equal(f.burn, 0); assert.equal(f.soak, 4);
  const g = newStatus(); applyElement(g, FIRE); soak(g); assert.equal(g.burn, 0);   // water puts a fire out
});

test('combos', () => {
  const s = newStatus(); suspend(s, 3);
  assert.equal(comboFor(s, { arrow: true }).id, 'skewer'); assert.equal(comboFor(s, { arrow: true }).mul, 2);
  const d = comboFor(s, { slam: true, height: 2 }); assert.equal(d.id, 'downfall'); assert.ok(Math.abs(d.mul - 1.7) < 1e-9);
  const r = newStatus(); root(r, 4);
  assert.equal(comboFor(r, { area: true, el: FIRE }).id, 'wildfire');
  assert.equal(comboFor(r, { area: true, el: FROST }).id, 'caught');
  assert.equal(comboFor(r, { melee: true }), null);   // a plain sword hit is no combo
  const w = newStatus(); soak(w); assert.equal(comboFor(w, { spell: true, el: GLOW }).id, 'conduct');
  assert.equal(comboFor(newStatus(), { spell: true, el: GLOW, area: true }), null);
  assert.equal(fallDamage(0.5), 0); assert.equal(fallDamage(2), 20);
});

const AB = { a: { type: 'skill' }, b: { type: 'skill' }, c: { type: 'skill' }, d: { type: 'skill' }, e: { type: 'skill' }, s1: { type: 'spell' }, s2: { type: 'spell' }, s3: { type: 'spell' }, s4: { type: 'spell' }, s5: { type: 'spell' } };
const DEF = { skills: ['a', 'b', 'c', 'd'], spells: ['s1', 's2', 's3', 's4'] };

test('loadout: migrate the old 4-skill save, drop junk and duplicates', () => {
  const lo = normLoadout(['d', 'c', 'zzz', 'a'], AB, DEF);
  assert.deepEqual(lo.skills, ['d', 'c', 'b', 'a']); assert.deepEqual(lo.spells, DEF.spells); assert.equal(lo.wheel.length, WHEEL_N);
  const l2 = normLoadout({ skills: ['a', 'a', 'b', 'c'], spells: ['s1', 's1', 's2', 's3'], wheel: ['e', 's1', 'nope'] }, AB, DEF);
  assert.equal(new Set(l2.skills).size, 4); assert.equal(new Set(l2.spells).size, 4); assert.equal(l2.wheel[0], 'e'); assert.equal(l2.wheel[1], null); assert.equal(l2.wheel[2], null);
});

test('loadout: assign swaps, types are kept, quick slots never empty', () => {
  const lo = normLoadout(null, AB, DEF);
  assert.equal(assign(lo, 'skills', 0, 's1', AB), false);           // a spell can't go in a skill slot
  assert.ok(assign(lo, 'wheel', 0, 'e', AB)); assert.deepEqual(find(lo, 'e'), ['wheel', 0]);
  assert.ok(assign(lo, 'skills', 0, 'e', AB)); assert.equal(lo.skills[0], 'e'); assert.equal(lo.wheel[0], 'a');   // swapped
  assert.ok(assign(lo, 'skills', 1, 'e', AB)); assert.equal(lo.skills[1], 'e'); assert.equal(lo.skills[0], 'b');  // moved within the bar
  assert.equal(assign(lo, 'wheel', 5, 's2', AB), false);            // would leave a spell slot empty
  assert.ok(assign(lo, 'wheel', 5, 's5', AB)); assert.ok(assign(lo, 'spells', 2, 's5', AB)); assert.equal(lo.wheel[5], 's3');
});
