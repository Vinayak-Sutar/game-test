import test from 'node:test';
import assert from 'node:assert/strict';
import { timeline, tracking, dueHits, select, follow, phaseOf, newState, tick, rng, READ_CD, PHASE2 } from '../arpg/src/game/bosses/engine.js';
import { createParts, partHit, partsTick, lostParts, weakestPoise } from '../arpg/src/game/bosses/parts.js';

const ctx = (o = {}) => ({ d: 3, phase: 1, flask: false, cast: false, behindT: 0, closeT: 0, ...o });
const M = {
  cut: { id: 'cut', range: [0, 4], weight: 1, cd: 2, windup: 0.5, hits: [{ t: 0, shape: 'cone' }], rec: 0.6, next: [{ id: 'cut2', p: 1, if: 'near' }] },
  thrust: { id: 'thrust', range: [3, 9], weight: 1, cd: 4, windup: 0.8, hits: [{ t: 0 }], rec: 1.2 },
  slam: { id: 'slam', range: [0, 6], weight: 1, phase: 2, windup: 1, hits: [{ t: 0 }] },
  punish: { id: 'punish', range: [0, 12], read: 'flask', windup: 0.4, hits: [{ t: 0 }] },
  shove: { id: 'shove', range: [0, 3], read: 'hug', cd: 3, windup: 0.3, hits: [{ t: 0 }] },
  delayed: { id: 'delayed', windup: 0.6, hold: [0.3, 1.0], lockAt: 0.25, hits: [{ t: 0 }, { t: 0.45 }], rec: 1.5 },
};

test('moves are picked by range, phase and cooldown', () => {
  const st = newState(), all = [M.cut, M.thrust, M.slam];
  for (let i = 0; i < 20; i++) { const s = newState(); const m = select(all, ctx({ d: 2 }), s, rng(i + 1)); assert.equal(m.id, 'cut'); }   // thrust out of range, slam is phase 2
  assert.equal(select(all, ctx({ d: 8 }), st).id, 'thrust');
  assert.equal(select(all, ctx({ d: 8 }), st), null, 'thrust is on cooldown');
  tick(st, 4.1); assert.equal(select(all, ctx({ d: 8 }), st).id, 'thrust');
  const s2 = newState(), seen = new Set(); const r = rng(7); for (let i = 0; i < 40; i++) { s2.cds = {}; seen.add(select(all, ctx({ d: 3.5, phase: 2 }), s2, r).id); }
  assert.deepEqual([...seen].sort(), ['cut', 'slam', 'thrust']);
});

test('a flask read fires only on its cooldown; positional reads need their condition', () => {
  const st = newState(); st.readCd = 0; const all = [M.cut, M.punish, M.shove];
  assert.equal(select(all, ctx({ flask: true }), st).id, 'punish');
  assert.equal(st.readCd, READ_CD);
  assert.notEqual(select(all, ctx({ flask: true }), st).id, 'punish', 'read on cooldown');
  st.cds = {}; tick(st, READ_CD + 0.1); assert.equal(select(all, ctx({ flask: true }), st).id, 'punish');
  st.cds = {}; assert.equal(select(all, ctx({ closeT: 1 }), st).id, 'shove');
  st.cds = {}; assert.equal(select([M.shove], ctx({ closeT: 0.2 }), st), null, 'no hug, no shove');
});

test('delayed strikes hold within their bounds, and the boss stops turning before each hit', () => {
  const r = rng(3);
  for (let i = 0; i < 200; i++) { const tl = timeline(M.delayed, r); assert.ok(tl.hold >= 0.3 && tl.hold <= 1.0); assert.ok(Math.abs(tl.firstAt - (0.6 + tl.hold)) < 1e-9); assert.ok(Math.abs(tl.end - (tl.hits[1].at + 1.5)) < 1e-9); }
  const tl = timeline(M.delayed, () => 0.5);   // hold 0.65 → hits at 1.25 and 1.70
  assert.equal(tracking(tl, 0.9), true); assert.equal(tracking(tl, 1.05), false);      // locked 0.25 s before the first hit
  assert.equal(tracking(tl, 1.3), true); assert.equal(tracking(tl, 1.5), false);       // tracks again between hits, then locks
  assert.equal(tracking(tl, 1.8), false);
  assert.deepEqual(dueHits(tl, 1.2, 1.3).map(h => h.i), [0]); assert.deepEqual(dueHits(tl, 1.3, 2).map(h => h.i), [1]);
});

test('strings branch on distance, phase and chance', () => {
  assert.equal(follow(M.cut, ctx({ d: 2 }), () => 0.1), 'cut2');
  assert.equal(follow(M.cut, ctx({ d: 6 }), () => 0.1), null, 'too far for the next cut');
  const m = { next: [{ id: 'a', p: 0.5 }, { id: 'b', p: 1, if: 'p2' }] };
  assert.equal(follow(m, ctx(), () => 0.4), 'a'); assert.equal(follow(m, ctx(), () => 0.6), null); assert.equal(follow(m, ctx({ phase: 2 }), () => 0.6), 'b');
});

test('phase 2 starts at 55%', () => {
  assert.equal(PHASE2, 0.55); assert.equal(phaseOf(0.56), 1); assert.equal(phaseOf(0.55), 2); assert.equal(phaseOf(0.1), 2);
});

test('parts: damage goes to the boss scaled, poise breaks and refills, a head with health is severed once', () => {
  const [hand, head] = createParts([{ id: 'hand', poise: 100, dmgK: 0.5 }, { id: 'head', hp: 50, dmgK: 2 }]);
  assert.equal(partHit(hand, 40, 60).dmg, 20, 'a hand takes half');
  assert.equal(partHit(hand, 40, 60).broke, 'poise'); assert.equal(hand.poise, 100, 'poise refills after a break');
  partHit(hand, 10, 30); partsTick([hand], 2); assert.equal(hand.poise, 70, 'no regen within 3 s');
  partsTick([hand], 2); assert.ok(hand.poise > 70, 'regen after 3 s idle');
  assert.equal(partHit(head, 20, 0).broke, null); assert.equal(head.hp, 10);
  assert.equal(partHit(head, 20, 0).broke, 'sever'); assert.equal(partHit(head, 20, 0).broke, null, 'severed only once');
  assert.ok(lostParts([hand, head]).has('head')); assert.ok(weakestPoise([hand, head]) <= 1);
});
test('a severed part removes the moves that need it', () => {
  const moves = [{ id: 'bite', needs: 'headL', range: [0, 9] }, { id: 'pounce', range: [0, 9] }];
  const st = newState(); const ctx = { d: 3, phase: 1, lost: new Set(['headL']) };
  for (let i = 0; i < 20; i++) { st.cds = {}; assert.equal(select(moves, ctx, st).id, 'pounce'); }
});

test('maxPhase: a mounted move is never chosen after the dismount (phase 2)', () => {
  const moves = [{ id: 'charge', maxPhase: 1, range: [0, 40], weight: 1 }, { id: 'cut', phase: 2, range: [0, 40], weight: 1 }];
  const p1 = new Set(), p2 = new Set();
  for (let i = 0; i < 40; i++) { p1.add(select(moves, ctx({ phase: 1 }), newState()).id); const m = select(moves, ctx({ phase: 2 }), newState()); p2.add(m.id); }
  assert.deepEqual([...p1], ['charge']); assert.deepEqual([...p2], ['cut']);
});
