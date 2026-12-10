// Boss body parts (pure; unit-tested in tests/arpg-bosses.test.js).
// A boss def may list parts: { id, label, node (a model node's name), r, dmgK, poise, hp, exposed(e), regen }.
// In the game each part is a proxy target (enemies.js): the sword, spells and lock-on hit it, and the hit goes to the
// boss's health (× dmgK) while wearing down the part's own poise (and health, if it has any).
//   poise  break it and def.onPartBreak(e, id, 'poise') fires (stagger, kneel, a hand that gives way); it then refills
//   hp     a part with its own health is severed at 0: onPartBreak(e, id, 'sever'), and it is gone for the fight
//   regen  poise refills this fast once the part hasn't been hit for 3 s (default: a tenth of it per second)
export function createParts(defs = []) {
  return defs.map(d => ({ id: d.id, label: d.label || d.id, dmgK: d.dmgK ?? 1, poiseMax: d.poise ?? 0, poise: d.poise ?? 0,
    hpMax: d.hp ?? 0, hp: d.hp ?? 0, severed: false, idle: 0, regen: d.regen ?? (d.poise ?? 0) / 10 }));
}
// a hit of `dmg` health and `poise` poise on part p → { dmg (to the boss), broke: 'poise' | 'sever' | null }
export function partHit(p, dmg, poise) {
  if (p.severed) return { dmg: 0, broke: null };
  const out = { dmg: Math.round(dmg * p.dmgK), broke: null }; p.idle = 0;
  if (p.hpMax > 0) { p.hp -= out.dmg; if (p.hp <= 0) { p.hp = 0; p.severed = true; out.broke = 'sever'; return out; } }
  if (p.poiseMax > 0) { p.poise -= poise; if (p.poise <= 0) { p.poise = p.poiseMax; out.broke = 'poise'; } }
  return out;
}
export function partsTick(parts, dt) {
  for (const p of parts) { p.idle += dt; if (p.idle > 3 && p.poise < p.poiseMax) p.poise = Math.min(p.poiseMax, p.poise + p.regen * dt); }
}
// the ids of severed parts: moves that `need` one of them are no longer chosen (engine.select, ctx.lost)
export const lostParts = parts => new Set(parts.filter(p => p.severed).map(p => p.id));
// the weakest part's poise, 0–1 (the boss bar's poise line)
export const weakestPoise = parts => { let k = 1; for (const p of parts) if (!p.severed && p.poiseMax > 0) k = Math.min(k, p.poise / p.poiseMax); return k; };
