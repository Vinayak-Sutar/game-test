import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTRS, newAttrs, derive, levelOf, levelCost, manaRegen, MANA, manaDrop, splitFlasks } from '../arpg/src/game/stats.js';

test('base attributes give the base character', () => {
  const a = newAttrs(); assert.equal(ATTRS.length, 5); assert.equal(levelOf(a), 1);
  const d = derive(a); assert.equal(d.maxHp, 200); assert.equal(d.maxMana, 100); assert.equal(d.maxStam, 100); assert.equal(d.swordK, 1); assert.equal(d.spellK, 1);
});
test('attributes raise their stats, with diminishing returns', () => {
  const a = newAttrs(); a.vigor = 20; assert.equal(derive(a).maxHp, 350); assert.equal(levelOf(a), 11);
  const b = newAttrs(); b.vigor = 40; const c = newAttrs(); c.vigor = 30;
  assert.ok(derive(b).maxHp - derive(c).maxHp < derive(c).maxHp - derive(a).maxHp, 'later points are worth less');
  const m = newAttrs(); m.mind = 15; assert.equal(derive(m).maxMana, 130);
  const s = newAttrs(); s.strength = 20; assert.ok(Math.abs(derive(s).swordK - 1.4) < 1e-9);
});
test('each level costs more than the last', () => { for (let l = 1; l < 40; l++) assert.ok(levelCost(l + 1) > levelCost(l)); assert.ok(levelCost(1) > 0); });
test('mana regen stops at the floor and never in a fight', () => {
  assert.equal(manaRegen(10, 100, 1, true), 10, 'no regen in combat');
  assert.equal(manaRegen(10, 100, 1, false), 10 + MANA.regen);
  assert.equal(manaRegen(28, 100, 1, false), 30, 'capped at 30%');
  assert.equal(manaRegen(80, 100, 1, false), 80, 'never takes mana away');
  assert.equal(manaDrop(12, 0.5), 8, 'a Husk drops 8'); assert.equal(manaDrop(12, 0.85), 0, '20% of kills drop nothing');
  assert.equal(manaDrop(0, 0), 0, 'training foes drop nothing'); assert.ok(manaDrop(400, 0) <= 25, 'capped');
});
test('flask split keeps the pool', () => {
  assert.deepEqual(splitFlasks(4, 3), { hp: 3, mp: 1 }); assert.deepEqual(splitFlasks(4, 9), { hp: 4, mp: 0 }); assert.deepEqual(splitFlasks(4, -2), { hp: 0, mp: 4 });
});
