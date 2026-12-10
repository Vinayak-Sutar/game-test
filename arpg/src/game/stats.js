// Character numbers for Riftwalk, kept pure (no three.js) so they can be unit-tested (tests/arpg-stats.test.js).
//   · five attributes, raised at a shrine with Shards; each level costs more than the last
//   · derived stats (health, mana, stamina, sword and spell multipliers), with soft caps
//   · mana: out of a fight it creeps back only to a floor (30%); everything above comes from hits, combos, flasks, rest
//   · flasks: one pool, split between health and mana at a shrine

export const ATTRS = ['vigor', 'mind', 'endurance', 'strength', 'attunement'];
export const ATTR_INFO = {
  vigor: { name: 'Vigor', what: 'health' },
  mind: { name: 'Mind', what: 'mana' },
  endurance: { name: 'Endurance', what: 'stamina' },
  strength: { name: 'Strength', what: 'sword damage and poise damage' },
  attunement: { name: 'Attunement', what: 'spell damage and status build-up' },
};
export const BASE_ATTR = 10;
export const newAttrs = () => Object.fromEntries(ATTRS.map(a => [a, BASE_ATTR]));

// diminishing returns: full value per point up to soft, half up to hard, a quarter after
function soft(points, per, soft = 20, hard = 30) {
  const a = Math.min(points, soft), b = Math.max(0, Math.min(points, hard) - soft), c = Math.max(0, points - hard);
  return (a + b * 0.5 + c * 0.25) * per;
}
export function derive(at) {
  const p = k => Math.max(0, (at[k] ?? BASE_ATTR) - BASE_ATTR);
  return {
    maxHp: Math.round(200 + soft(p('vigor'), 15)),
    maxMana: Math.round(100 + soft(p('mind'), 6)),
    maxStam: Math.round(100 + soft(p('endurance'), 4)),
    swordK: 1 + soft(p('strength'), 0.04),
    poiseK: 1 + soft(p('strength'), 0.03),
    spellK: 1 + soft(p('attunement'), 0.04),
    buildK: 1 + soft(p('attunement'), 0.03),
  };
}
export const levelOf = at => 1 + ATTRS.reduce((s, k) => s + (at[k] ?? BASE_ATTR) - BASE_ATTR, 0);
// Shards to go from level lv to lv + 1
export const levelCost = lv => Math.round(60 + 25 * Math.pow(lv, 1.4));

/* ---------------------------------------------------------------- mana */
export const MANA = { floor: 0.3, regen: 6, flask: 40, light: 3, heavy: 8, riposte: 12, wardCost: 5, wardPerfect: 8, perfectDodge: 6, dropChance: 0.8 };
// a fallen foe drops a mana orb 80% of the time; tougher foes drop more (xp: the foe's Shard value; 0 = training foes, no drop)
export function manaDrop(xp, roll) { if (!(xp > 0) || roll >= MANA.dropChance) return 0; return Math.min(25, Math.round(4 + xp * 0.35)); }
// out of a fight, mana creeps back only up to the floor; never takes mana away
export function manaRegen(mana, max, dt, inCombat) {
  const cap = max * MANA.floor;
  if (inCombat || mana >= cap) return mana;
  return Math.min(cap, mana + MANA.regen * dt);
}

/* ---------------------------------------------------------------- flasks */
export const FLASK = { pool: 4, defHp: 3, drinkT: 1.1, hitT: 0.6, slow: 0.2, heal: 0.45 };
export function splitFlasks(pool, hp) { const h = Math.max(0, Math.min(pool, Math.round(hp))); return { hp: h, mp: pool - h }; }
