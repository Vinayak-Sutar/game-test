import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, fits, itemsFor, GUARDS, guardOf, spellK, SEAL, sealHand, DEFAULT_HANDS, handsOf, validate, active, stowed, swap, bringOut, has } from '../src/logic/gear.js';
import { resolveHit, DEFLECT, deflectWindow, createGuard } from '../src/logic/combat.js';

test('hands: what fits where', () => {
  assert.ok(fits('tulwar', 'r') && fits('tulwar', 'l'));
  assert.ok(fits('recurve', 'l') && !fits('recurve', 'r'));
  assert.ok(fits('round', 'l') && !fits('round', 'r'));
  assert.ok(fits('emberSeal', 'r') && fits('emberSeal', 'l'));
  assert.ok(!itemsFor('r').some(id => ITEMS[id].fam === 'bow' || ITEMS[id].fam === 'shield'));
});

test('old saves migrate to sword + bow with a shield one swap away', () => {
  const h = handsOf({ weapon: 'gada', bow: 'longbow' });
  assert.deepEqual(active(h), { R: 'gada', L: 'longbow' });
  assert.equal(stowed(h).L, 'round');
  assert.deepEqual(active(handsOf({})), { R: DEFAULT_HANDS.r[0], L: DEFAULT_HANDS.l[0] });
});

test('validate: wrong hands emptied, one bow, the right hand never empty, empty active slot skipped', () => {
  const h = validate({ r: ['recurve', 'round'], l: ['longbow', 'greatbow'], ri: 0, li: 0 });
  assert.equal(h.r[0], DEFAULT_HANDS.r[0]); assert.equal(h.r[1], 'none');
  assert.equal(h.l[1], 'none');
  const e = validate({ r: ['none', 'khanda'], l: ['none', 'none'], ri: 0, li: 0 });
  assert.equal(active(e).R, 'khanda');
});

test('swap flips a hand, skips an empty slot; bringOut pulls a family out', () => {
  const h = validate({ r: ['tulwar', 'none'], l: ['recurve', 'buckler'], ri: 0, li: 0 });
  assert.equal(swap(h, 'r'), false); assert.equal(active(h).R, 'tulwar');
  assert.equal(swap(h, 'l'), true); assert.equal(active(h).L, 'buckler');
  assert.equal(bringOut(h, 'l', 'bow'), true); assert.equal(active(h).L, 'recurve');
  assert.equal(bringOut(h, 'l', 'seal'), false);
  assert.ok(has(h, 'shield') && !has(h, 'seal'));
});

test('guardOf: shield > crossed blades > one blade > bare', () => {
  assert.equal(guardOf('tulwar', 'tower'), 'tower');
  assert.equal(guardOf('emberSeal', 'buckler'), 'buckler');
  assert.equal(guardOf('tulwar', 'khanda'), 'dual');
  assert.equal(guardOf('tulwar', 'recurve'), 'sword');
  assert.equal(guardOf('emberSeal', 'none'), 'bare');
});

test('spellK: no seal weaker and dearer, own school stronger, two seals +10%', () => {
  assert.deepEqual(spellK('tulwar', 'recurve', 'pyro'), SEAL.bare);
  assert.equal(spellK('tulwar', 'rimeSeal', 'pyro').power, 1);
  assert.equal(spellK('emberSeal', 'none', 'pyro').power, SEAL.school);
  assert.ok(spellK('emberSeal', 'none', 'pyro').cost < 1);
  assert.ok(Math.abs(spellK('emberSeal', 'rimeSeal', 'frost').power - SEAL.school * SEAL.pair) < 1e-9);
  assert.equal(sealHand('tulwar', 'rimeSeal'), 'l'); assert.equal(sealHand('emberSeal', 'recurve'), 'r'); assert.equal(sealHand('tulwar', 'none'), null);
});

const guard = (g, age = 1, st = 100) => ({ dashing: false, airH: 0, guarding: true, guardAge: age, stamina: st, front: true, guard: GUARDS[g], win: GUARDS[g].win });
test('guard profiles: tower blocks sweeps and slams, round staggers, others knock down', () => {
  assert.equal(resolveHit({ kind: 'sweep', dmg: 20 }, guard('tower')).out, 'guard');
  assert.equal(resolveHit({ kind: 'slam', dmg: 20 }, guard('tower')).out, 'guard');
  const r = resolveHit({ kind: 'sweep', dmg: 20 }, guard('round')); assert.equal(r.out, 'guard'); assert.ok(r.stagger);
  assert.equal(resolveHit({ kind: 'sweep', dmg: 20 }, guard('buckler')).out, 'knockdown');
  assert.equal(resolveHit({ kind: 'sweep', dmg: 20 }, guard('dual')).out, 'knockdown');
});

test('guard profiles: stamina cost and chip get worse from tower to bare', () => {
  const cost = g => resolveHit({ kind: 'strike', dmg: 20 }, guard(g)).stam;
  assert.ok(cost('tower') < cost('round') && cost('round') < cost('buckler') && cost('dual') < cost('sword') && cost('sword') < cost('bare'));
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, guard('dual')).dmg, 2);
  assert.equal(resolveHit({ kind: 'strike', dmg: 20 }, guard('sword')).dmg, 0);
  assert.equal(resolveHit({ kind: 'thrust', dmg: 20 }, guard('tower')).dmg, 0);
  assert.equal(resolveHit({ kind: 'strike', dmg: 20, el: 1 }, guard('tower')).dmg, 4);   // elemental chips through shields
});

test('parry windows: buckler wide, tower narrow; a shield deflect is a parry and catches no element', () => {
  const at = (g, age) => resolveHit({ kind: 'strike', dmg: 20, el: 0 }, guard(g, age));
  assert.equal(at('buckler', 0.22).out, 'deflect'); assert.ok(at('buckler', 0.22).parry); assert.equal(at('buckler', 0.22).catch, null);
  assert.equal(at('tower', 0.15).out, 'guard');
  assert.equal(at('sword', 0.1).catch, 0); assert.ok(!at('sword', 0.1).parry);
  assert.equal(resolveHit({ kind: 'peril', dmg: 20 }, guard('tower')).out, 'hit');
  const g = createGuard(); assert.equal(deflectWindow(g, GUARDS.buckler.win), GUARDS.buckler.win); assert.equal(deflectWindow(g), DEFLECT.win);
});
