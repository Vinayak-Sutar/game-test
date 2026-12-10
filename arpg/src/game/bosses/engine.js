// The boss engine's pure core (no three.js; unit-tested in tests/arpg-bosses.test.js).
// A boss move is data:
//   { id, range: [min, max], weight, cd, phase (1 = always, 2 = phase 2 only), read ('flask' | 'cast' | 'behind' | 'hug'),
//     windup, hold: [min, max] (a random delay after the windup, to punish panic dodges), track (turn rate while tracking),
//     lockAt (it stops turning this long before each hit), hits: [{ t (after windup + hold), shape, kind, dmg, … }],
//     rec (recovery after the last hit: the punish window), next: [{ id, p, if: 'near' | 'far' | 'p2' }] (strings) }
// Principles: delayed strikes, variable strings, uneven rhythms, tracking then a late lock, recovery matching the
// commitment, reads on a cooldown, anti-turtle / anti-backstab moves, phase 2 at 55%.

export const PHASE2 = 0.55;
export const READ_CD = 7;          // a flask / cast read fires at most this often
export const DEFAULT_LOCK = 0.25;

export const phaseOf = (hpK, at = PHASE2) => (hpK <= at ? 2 : 1);

// a seeded random source (tests, replays)
export function rng(seed = 1) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// the timeline of one move: when each hit lands, when the boss stops turning, when it is done
export function timeline(move, rand = Math.random) {
  const hold = move.hold ? move.hold[0] + (move.hold[1] - move.hold[0]) * rand() : 0;
  const start = move.windup + hold;
  const hits = (move.hits || []).map((h, i) => ({ ...h, i, at: start + (h.t || 0), done: false }));
  const last = hits.length ? hits[hits.length - 1].at : start;
  return { move, hold, start, hits, end: last + (move.rec ?? 0.8), firstAt: hits.length ? hits[0].at : start };
}
// still turning toward the player at time t? (until `lock` seconds before the next hit lands)
export function tracking(tl, t) {
  const next = tl.hits.find(h => h.at > t);
  if (!next) return false;
  return t < next.at - (next.lock ?? tl.move.lockAt ?? DEFAULT_LOCK);
}
// the hits that land between t0 (exclusive) and t1 (inclusive)
export const dueHits = (tl, t0, t1) => tl.hits.filter(h => h.at > t0 && h.at <= t1);

// read conditions (ctx: d distance, phase, flask / cast this moment, behindT / closeT seconds)
const READS = { flask: c => c.flask, cast: c => c.cast, behind: c => c.behindT > 1, hug: c => c.closeT > 0.8 };
const timedRead = r => r === 'flask' || r === 'cast';

// needs: a body part the move uses (a severed head's moves are gone: ctx.lost)
const usable = (m, ctx, st) => (m.phase || 1) <= ctx.phase && !(m.maxPhase && ctx.phase > m.maxPhase) && !m.chainOnly && !(st.cds[m.id] > 0) && !(m.needs && ctx.lost && ctx.lost.has(m.needs))
  && ctx.d >= (m.range ? m.range[0] : 0) && ctx.d <= (m.range ? m.range[1] : 99);

// choose the next move: a read whose condition holds wins (flask / cast reads share a cooldown); otherwise weighted
export function select(moves, ctx, st, rand = Math.random) {
  for (const m of moves) {
    if (!m.read || !READS[m.read](ctx) || !usable(m, ctx, st)) continue;
    if (timedRead(m.read)) { if (st.readCd > 0) continue; st.readCd = READ_CD; }
    st.cds[m.id] = m.cd ?? 0; return m;
  }
  const pool = moves.filter(m => !m.read && usable(m, ctx, st)); if (!pool.length) return null;
  let W = 0; for (const m of pool) W += m.weight ?? 1;
  let r = rand() * W; let pick = pool[pool.length - 1];
  for (const m of pool) { if ((r -= m.weight ?? 1) <= 0) { pick = m; break; } }
  st.cds[pick.id] = pick.cd ?? 0; return pick;
}
// a string's next link (or null): the first `next` whose condition holds and whose roll succeeds
export function follow(move, ctx, rand = Math.random) {
  for (const n of move.next || []) {
    if (n.if === 'near' && ctx.d > 4.5) continue;
    if (n.if === 'far' && ctx.d <= 4.5) continue;
    if (n.if === 'p2' && ctx.phase < 2) continue;
    if (n.if === 'p1' && ctx.phase > 1) continue;
    if (rand() < (n.p ?? 1)) return n.id;
  }
  return null;
}
// for animation: where are we in the move? (the next hit, how far through its windup or hold, time since the last hit)
export function poseInfo(tl, t) {
  if (!tl) return null;
  const next = tl.hits.find(h => h.at > t), prev = [...tl.hits].reverse().find(h => h.at <= t);
  const from = prev ? prev.at : 0, windK = next ? Math.min(1, (t - from) / Math.max(0.05, next.at - from)) : 1;
  const holdK = !prev && tl.hold > 0 && t > tl.move.windup ? Math.min(1, (t - tl.move.windup) / tl.hold) : 0;
  return { next, prev, windK, holdK, since: prev ? t - prev.at : -1, pose: (next || prev || {}).pose || tl.move.pose };
}
export function newState() { return { cds: {}, readCd: 3 }; }
export function tick(st, dt) { st.readCd -= dt; for (const k in st.cds) st.cds[k] -= dt; }
