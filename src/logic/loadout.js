// The loadout (pure, Node-testable): 4 skill quick slots, 4 spell quick slots and a wheel of up to 8 more of either.
// An ability sits in at most one place; putting it somewhere else moves it (and swaps whatever was there).
export const WHEEL_N = 8;

// abilities: { id: { type: 'skill' | 'spell' } }. raw: a saved loadout, an old 4-skill array, or nothing.
export function normLoadout(raw, abilities, defaults) {
  const ok = (id, type) => id && abilities[id] && (!type || abilities[id].type === type);
  const lo = { skills: defaults.skills.slice(), spells: defaults.spells.slice(), wheel: new Array(WHEEL_N).fill(null) };
  if (Array.isArray(raw)) { raw.forEach((id, i) => { if (i < 4 && ok(id, 'skill')) lo.skills[i] = id; }); }   // the old 4-skill save
  else if (raw && typeof raw === 'object') {
    for (let i = 0; i < 4; i++) { if (raw.skills && ok(raw.skills[i], 'skill')) lo.skills[i] = raw.skills[i]; if (raw.spells && ok(raw.spells[i], 'spell')) lo.spells[i] = raw.spells[i]; }
    if (Array.isArray(raw.wheel)) for (let i = 0; i < WHEEL_N; i++) lo.wheel[i] = ok(raw.wheel[i]) ? raw.wheel[i] : null;
  }
  // no duplicates: the first place wins (quick slots before the wheel)
  const seen = new Set();
  for (const k of ['skills', 'spells', 'wheel']) lo[k] = lo[k].map(id => { if (!id || seen.has(id)) return null; seen.add(id); return id; });
  for (const k of ['skills', 'spells']) lo[k] = lo[k].map((id, i) => id || fill(lo, abilities, k === 'skills' ? 'skill' : 'spell', seen) || null);
  return lo;
}
function fill(lo, abilities, type, seen) { for (const id in abilities) if (abilities[id].type === type && !seen.has(id)) { seen.add(id); return id; } return null; }

// where an ability sits: ['skills', 2] / ['wheel', 5] / null
export function find(lo, id) { for (const k of ['skills', 'spells', 'wheel']) { const i = lo[k].indexOf(id); if (i >= 0) return [k, i]; } return null; }

// put id into lo[where][i]. Quick slots only take their own type. Returns false if not allowed.
export function assign(lo, where, i, id, abilities) {
  if (!abilities[id]) return false;
  if (where === 'skills' && abilities[id].type !== 'skill') return false;
  if (where === 'spells' && abilities[id].type !== 'spell') return false;
  const prev = lo[where][i], at = find(lo, id);
  if (at && at[0] === where && at[1] === i) return true;
  if (at) {   // it was somewhere else: what was here goes there (if it fits), else that place empties
    const [k, j] = at, fits = prev && (k === 'wheel' || abilities[prev].type === (k === 'skills' ? 'skill' : 'spell'));
    if (!fits && k !== 'wheel') return false;   // a quick slot is never left empty
    lo[k][j] = fits ? prev : null;
  }
  lo[where][i] = id;
  return true;
}
export function clearSlot(lo, where, i) { if (where === 'wheel') lo.wheel[i] = null; }   // quick slots are never empty
