// Boss brain (pure, Node-testable): a short, fading memory of how the player fights, used to weight a boss's next
// attack toward the answer to that habit. It never reacts mid-attack to a button press: it only shapes the next pick.
//
// Habits (0..1): turtle (guarding up close) · parry (deflects and parries) · range (keeping away, arrows and spells) ·
// dodge (dashing, dodging its blows) · heal (a flask drunk in reach) · pressure (relentless melee) · passive (not
// hitting it at all). Each decays toward 0 (a few seconds after you change style the boss notices). What the hands
// hold sets a floor: a tower shield is a turtle from the first second, a bow or a seal keeps you at range.

export const HABITS = ['turtle', 'parry', 'range', 'dodge', 'heal', 'pressure', 'passive'];
// half-life of each habit, seconds
export const HALF = { turtle: 6, parry: 10, range: 6, dodge: 6, heal: 4, pressure: 2.5, passive: 6 };
// continuous evidence: rise per second (scaled by 1 - value, so it eases toward 1)
export const RISE = { turtle: 0.45, range: 0.3, passive: 0.18 };
// one-off events: which habit they feed and by how much
export const EVENTS = {
  block: ['turtle', 0.16], guard: ['turtle', 0.12], parry: ['parry', 0.3], deflect: ['parry', 0.24],
  dodge: ['dodge', 0.14], dash: ['dodge', 0.07], heal: ['heal', 0.7], melee: ['pressure', 0.14], ranged: ['range', 0.08],
};
// the floor a loadout sets
export const FLOOR = { tower: 0.3, round: 0.18, buckler: 0.1, ranged: 0.2 };

const clamp01 = v => Math.max(0, Math.min(1, v));

export function createBrain() {
  const zero = () => Object.fromEntries(HABITS.map(k => [k, 0]));
  return { h: zero(), floor: zero(), last: [], cd: {}, now: 0, picks: {} };
}
// a habit's effective level: what it has seen, or the gear floor
export const level = (b, k) => Math.max(b.h[k], b.floor[k] || 0);

export function observe(b, ev, amt = 1) {
  const e = EVENTS[ev]; if (!e) return;
  const [k, n] = e; b.h[k] = clamp01(b.h[k] + n * amt);
  if (ev === 'melee' || ev === 'ranged') b.h.passive = Math.max(0, b.h.passive - 0.35);   // hitting it at all isn't passive
  if (ev === 'melee') b.h.range = Math.max(0, b.h.range - 0.05);
}

// s: { guarding, dist, gear: { guard: 'tower' | 'round' | 'buckler' | …, ranged: bool } }
export function tick(b, dt, s = {}) {
  b.now += dt;
  for (const k of HABITS) b.h[k] *= Math.pow(0.5, dt / HALF[k]);
  const d = s.dist ?? 5;
  if (s.guarding && d < 6) b.h.turtle += RISE.turtle * dt * (1 - b.h.turtle);
  if (d > 8) b.h.range += RISE.range * dt * (1 - b.h.range);
  b.h.passive += RISE.passive * dt * (1 - b.h.passive);
  const g = s.gear || {};
  b.floor.turtle = FLOOR[g.guard] || 0;
  b.floor.range = g.ranged ? FLOOR.ranged : 0;
}

// moves: [{ id, w, when?(ctx), vs?: { habit: k }, cd? }] → the id picked.
// weight = w × (1 + Σ vs[h] × level(h)); never the same move three times running; cd: seconds before it may come again.
export function weights(b, moves, ctx = {}) {
  const ok = m => !m.when || m.when(ctx);
  const tri = m => b.last.length >= 2 && b.last[0] === m.id && b.last[1] === m.id;
  let pool = moves.filter(m => ok(m) && !((b.cd[m.id] || 0) > b.now) && !tri(m));
  if (!pool.length) pool = moves.filter(ok);
  if (!pool.length) pool = moves.slice(0, 1);
  return pool.map(m => { let k = 1; for (const h in m.vs || {}) k += m.vs[h] * level(b, h); return { m, w: Math.max(0, m.w * k) }; });
}
export function pick(b, moves, ctx = {}, rng = Math.random) {
  const ws = weights(b, moves, ctx), tot = ws.reduce((s, x) => s + x.w, 0);
  let r = rng() * tot, m = ws[ws.length - 1].m;
  for (const x of ws) { if ((r -= x.w) <= 0) { m = x.m; break; } }
  b.last.unshift(m.id); b.last.length = Math.min(b.last.length, 2);
  if (m.cd) b.cd[m.id] = b.now + m.cd;
  b.picks[m.id] = (b.picks[m.id] || 0) + 1;
  return m.id;
}

// a delayed swing against a parry habit: extra hold (s) added to a strike or thrust wind-up. The tell keeps building
// and peaks at the real release, so it stays readable.
export const holdT = (b, rng = Math.random) => { const p = level(b, 'parry'); return rng() < p ? 0.12 + 0.23 * p : 0; };
// a passive player gets pressed: the pause between attacks shrinks
export const idleK = b => 1 - 0.4 * level(b, 'passive');
// flask pressure: drank within reach recently → the next pick is a gap-closer (the habit is spent by using it)
export function wantsCloser(b) { if (b.h.heal > 0.5) { b.h.heal = 0; return true; } return false; }
// a short text readout for the Dev panel
export const readout = b => HABITS.map(k => k.slice(0, 3) + ' ' + level(b, k).toFixed(2)).join(' · ');
