import test from 'node:test';
import assert from 'node:assert/strict';
import { createFoe, resolveHit, root, tickFoe, canAct, canMove, inFront, STAGGER_T, COMBO, COMBO_MANA, RIPOSTE_K,
  createStamina, spendStamina, hasStamina, tickStamina, STAM, wardHit, WARD, blockCost, interruptRefund } from '../arpg/src/game/combat.js';

test('build-up triggers its status at 100, then resets', () => {
  const c = createFoe({ poise: 999 });
  let r = resolveHit(c, { amt: 10, el: 'fire', build: 60 }); assert.deepEqual(r.procs, []); assert.equal(c.burning, 0);
  r = resolveHit(c, { amt: 10, el: 'fire', build: 60 }); assert.deepEqual(r.procs, ['fire']); assert.ok(c.burning > 0); assert.equal(c.build.fire, 0);
  resolveHit(c, { amt: 1, el: 'cold', build: 100 }); assert.ok(c.frostbite > 0);
  resolveHit(c, { amt: 1, el: 'light', build: 100 }); assert.ok(c.charged > 0);
});

test('Thaw: fire on a rooted foe hits ×2.5, adds poise damage and ends the root', () => {
  const a = createFoe({ poise: 999 }), b = createFoe({ poise: 999 });
  root(b, 2.5); assert.ok(b.rooted > 0); assert.equal(canMove(b), false);
  const plain = resolveHit(a, { amt: 20, el: 'fire' }), thaw = resolveHit(b, { amt: 20, el: 'fire' });
  assert.equal(thaw.dmg, Math.round(20 * COMBO.thaw.mult)); assert.equal(plain.dmg, 20);
  assert.deepEqual(thaw.combos, ['thaw']); assert.equal(b.rooted, 0); assert.ok(thaw.poise >= COMBO.thaw.poise);
  assert.equal(thaw.mana, COMBO_MANA);
  assert.deepEqual(resolveHit(b, { amt: 20, el: 'fire' }).combos, [], 'the root was used up');
});

test('combos only fire on their own trigger', () => {
  const c = createFoe({ poise: 999 });
  assert.deepEqual(resolveHit(c, { amt: 5, el: 'light' }).combos, [], 'no Flashfire without Burning');
  c.burning = 3; const f = resolveHit(c, { amt: 10, el: 'light' }); assert.deepEqual(f.combos, ['flashfire']); assert.equal(c.burning, 0);
  assert.deepEqual(resolveHit(c, { amt: 5, el: 'phys', sword: true }).combos, [], 'no Discharge without Charged');
  c.charged = 4; const d = resolveHit(c, { amt: 10, el: 'phys', sword: true }); assert.deepEqual(d.combos, ['discharge']);
  assert.equal(d.mana, COMBO_MANA + COMBO.discharge.mana); assert.ok(c.stun > 0); assert.equal(canAct(c), false);
  const s = createFoe({ poise: 100 }); root(s, 2); assert.deepEqual(resolveHit(s, { amt: 10, sword: true }).combos, [], 'a light hit does not Shatter');
  const sh = resolveHit(s, { amt: 10, sword: true, heavy: true }); assert.deepEqual(sh.combos, ['shatter']); assert.ok(sh.staggered, 'Shatter breaks poise at once');
});

test('poise breaks into a stagger, which recovers; a riposte on a staggered foe hits ×3 and ends the stagger', () => {
  const c = createFoe({ poise: 30 });
  assert.equal(resolveHit(c, { amt: 10, poise: 20 }).staggered, false);
  const r = resolveHit(c, { amt: 10, poise: 20 }); assert.ok(r.staggered); assert.equal(c.stagger, STAGGER_T); assert.equal(canAct(c), false);
  const rip = resolveHit(c, { amt: 40, riposte: true }); assert.equal(rip.dmg, 40 * RIPOSTE_K); assert.equal(c.stagger, 0);
  // poise recovers only after a pause without poise damage
  const p = createFoe({ poise: 100 }); resolveHit(p, { amt: 1, poise: 60 }); tickFoe(p, 1); assert.equal(p.poise, 40);
  tickFoe(p, 1.5); assert.ok(p.poise > 40);
});

test('Spark on a gold windup interrupts and hits poise ×3', () => {
  const husk = createFoe({ poise: 30 }), brute = createFoe({ poise: 140 });
  const a = resolveHit(husk, { amt: 10, el: 'light', poise: 20, spark: true, windGold: true }); assert.ok(a.interrupted); assert.ok(a.staggered);
  const b = resolveHit(brute, { amt: 10, el: 'light', poise: 20, spark: true, windGold: true }); assert.ok(b.interrupted); assert.equal(b.staggered, false); assert.equal(brute.poise, 80);
  const c = resolveHit(createFoe({ poise: 30 }), { amt: 10, el: 'light', poise: 20, spark: true }); assert.equal(c.interrupted, false, 'no windup, no interrupt');
});

test('a front guard blocks spells and light hits from the front, not heavies, lightning, or the back', () => {
  const def = { poise: 70, blockArc: 2.0 }, yaw = 0;   // facing +z
  assert.ok(inFront(yaw, 0, 3, def.blockArc)); assert.equal(inFront(yaw, 0, -3, def.blockArc), false);
  const f = resolveHit(createFoe(def), { amt: 40, el: 'fire', build: 50, front: true }); assert.ok(f.blocked); assert.ok(f.dmg <= 4);
  const back = resolveHit(createFoe(def), { amt: 40, el: 'fire', front: false }); assert.equal(back.blocked, false); assert.equal(back.dmg, 40);
  const heavy = resolveHit(createFoe(def), { amt: 40, sword: true, heavy: true, poise: 35, front: true }); assert.equal(heavy.blocked, false); assert.ok(heavy.poise > 35);
  const zap = resolveHit(createFoe(def), { amt: 10, el: 'light', poise: 20, front: true }); assert.equal(zap.blocked, false); assert.equal(zap.poise, 40);
});

test('weaknesses and resistances scale damage and are learned on contact', () => {
  const c = createFoe({ poise: 99, weak: { fire: 1.5 }, resist: { cold: 0.5 } });
  assert.equal(resolveHit(c, { amt: 20, el: 'fire' }).dmg, 30); assert.equal(resolveHit(c, { amt: 20, el: 'cold' }).dmg, 10);
  assert.ok(c.known.has('fire') && c.known.has('cold'));
  const w = createFoe({ noRoot: true }); assert.equal(root(w, 2.5), 0); assert.equal(w.rooted, 0);
  const b = createFoe({ rootK: 0.5 }); assert.equal(root(b, 2.5), 1.25);
});

test('burning deals damage over time; frostbite adds damage taken', () => {
  const c = createFoe({ poise: 99, burnDps: 10 }); c.burning = 2; let sum = 0; for (let i = 0; i < 20; i++) sum += tickFoe(c, 0.1);
  assert.ok(sum >= 19 && sum <= 20); assert.equal(c.burning, 0);
  const f = createFoe({ poise: 99 }); f.frostbite = 3; assert.equal(resolveHit(f, { amt: 10 }).dmg, 12);
});

test('stamina: souls rule, exhaustion, regen after a pause', () => {
  const s = createStamina(); for (let i = 0; i < 4; i++) assert.ok(spendStamina(s, STAM.dash));
  assert.equal(s.v, 0); assert.equal(hasStamina(s), false); assert.equal(spendStamina(s, 1), false);
  tickStamina(s, 0.4); assert.equal(s.v, 0); tickStamina(s, 0.7); tickStamina(s, 0.5); assert.ok(s.v > 0);
  const t = createStamina(); spendStamina(t, 99); assert.ok(spendStamina(t, 30), 'allowed with any stamina left'); assert.equal(t.v, 0);
});

test('ward: perfect window, block, guard break, unblockable red attacks; interrupt refund', () => {
  assert.ok(wardHit(0.1, 0, 30, false, 100).perfect);
  assert.ok(wardHit(WARD.perfect - 0.01, 1.8, 30, false, 100).perfect, 'the perfect window covers a wide cone');
  const b = wardHit(0.5, 0.3, 30, false, 100); assert.ok(b.blocked && !b.perfect); assert.equal(b.taken, 0, 'a block costs no health');
  assert.equal(b.stamina, blockCost(30)); assert.ok(blockCost(40) > blockCost(10), 'bigger hits cost more stamina');
  const br = wardHit(0.5, 0, 30, false, 10); assert.ok(br.broken && br.taken === 0, 'a broken guard still stops the blow');
  assert.equal(wardHit(0.1, 0, 30, true, 100).taken, 30, 'red and area attacks ignore the ward');
  assert.equal(wardHit(0.5, 2.0, 30, false, 100).taken, 30, 'hits from behind ignore the ward');
  assert.equal(wardHit(0.5, null, 30, false, 100).taken, 30, 'hits with no source ignore the ward');
  assert.equal(wardHit(null, 0, 30, false, 100).taken, 30);
  assert.equal(interruptRefund(22), 11);
});
