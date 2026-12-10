// Hands (pure, Node-testable): what each hand can hold, the two slots per hand, how well a loadout guards, and how
// much a spell seal boosts spells. Models live in actors/weapons.js under the same ids.
//
// Right hand: a sword or a seal. Left hand: a bow, a shield, a sword (dual wield) or a seal. Either may be empty.
// Each hand has two slots; a swap flips that hand to its other slot (an empty slot is skipped).

// item stats. sword: dmgK (damage) · speedK (swing speed) · reachK · balK (balance damage) · seal: school it favours
export const ITEMS = {
  tulwar:    { fam: 'sword', name: 'Tulwar', dmgK: 1, speedK: 1.08, reachK: 1, balK: 1 },
  khanda:    { fam: 'sword', name: 'Khanda', dmgK: 1.12, speedK: 0.95, reachK: 1.02, balK: 1.15 },
  longsword: { fam: 'sword', name: 'Longsword', dmgK: 1.05, speedK: 1, reachK: 1.08, balK: 1 },
  gada:      { fam: 'sword', name: 'Gada', dmgK: 1.3, speedK: 0.82, reachK: 0.92, balK: 1.5 },
  longbow:   { fam: 'bow', name: 'Longbow' },
  recurve:   { fam: 'bow', name: 'Recurve' },
  greatbow:  { fam: 'bow', name: 'Greatbow' },
  buckler:   { fam: 'shield', name: 'Buckler', guard: 'buckler' },
  round:     { fam: 'shield', name: 'Round Shield', guard: 'round' },
  tower:     { fam: 'shield', name: 'Tower Shield', guard: 'tower' },
  emberSeal: { fam: 'seal', name: 'Ember Seal', school: 'pyro' },
  rimeSeal:  { fam: 'seal', name: 'Rime Seal', school: 'frost' },
  orbitSeal: { fam: 'seal', name: 'Orbit Seal', school: 'grav' },
  thornSeal: { fam: 'seal', name: 'Thorn Seal', school: 'wild' },
  sparkSeal: { fam: 'seal', name: 'Spark Seal', school: 'storm' },
  none:      { fam: 'none', name: 'Empty' },
};
const HANDS = { sword: 'rl', bow: 'l', shield: 'l', seal: 'rl', none: 'rl' };
export const famOf = id => (ITEMS[id] || ITEMS.none).fam;
export const fits = (id, side) => !!ITEMS[id] && HANDS[famOf(id)].includes(side);
export const itemsFor = side => Object.keys(ITEMS).filter(id => fits(id, side));

// ---------------------------------------------------------------- guard profiles
// cost: stamina per point of a guarded blow · chip: share that still gets through · win: deflect / parry window
// sweep, slam: what a guarded one does ('guard' = blocked, 'stagger' = blocked with a stumble, 'knockdown')
// slamK: damage share of a slam that knocks you down · speed: walk speed while guarding · arc: half-angle covered
// shield: blocks are shield blocks (parry instead of deflect; elemental blows chip 20% through)
export const GUARDS = {
  tower:   { name: 'Tower Shield', cost: 0.35, chip: {}, win: 0.10, sweep: 'guard', slam: 'guard', slamK: 0.5, speed: 0.3, arc: 2.1, shield: true },
  round:   { name: 'Round Shield', cost: 0.5, chip: { thrust: 0.1 }, win: 0.16, sweep: 'stagger', slam: 'knockdown', slamK: 0.5, speed: 0.4, arc: 1.9, shield: true },
  buckler: { name: 'Buckler', cost: 0.7, chip: { strike: 0.1, thrust: 0.3 }, win: 0.24, sweep: 'knockdown', slam: 'knockdown', slamK: 0.7, speed: 0.5, arc: 1.75, shield: true },
  dual:    { name: 'Crossed blades', cost: 0.7, chip: { strike: 0.1, thrust: 0.25 }, win: 0.20, sweep: 'knockdown', slam: 'knockdown', slamK: 0.7, speed: 0.45, arc: 1.75 },
  sword:   { name: 'Blade', cost: 0.8, chip: { thrust: 0.3 }, win: 0.18, sweep: 'knockdown', slam: 'knockdown', slamK: 0.7, speed: 0.45, arc: 1.75 },
  bare:    { name: 'Bare guard', cost: 1.0, chip: { strike: 0.3, thrust: 0.3 }, win: 0.12, sweep: 'knockdown', slam: 'knockdown', slamK: 0.7, speed: 0.45, arc: 1.75 },
};
// the best guard the two active items give: shield > crossed blades > one blade > a seal or bare hands
export function guardOf(R, L) {
  const fr = famOf(R), fl = famOf(L);
  if (fl === 'shield') return ITEMS[L].guard;
  if (fr === 'sword' && fl === 'sword') return 'dual';
  if (fr === 'sword' || fl === 'sword') return 'sword';
  return 'bare';
}

// ---------------------------------------------------------------- spell seals
// no seal: weaker and dearer · a seal: full power, cheaper · a seal of the spell's own school: stronger still ·
// a seal in each hand: the better one, +10%
export const SEAL = { bare: { power: 0.75, cost: 1.25 }, seal: { power: 1, cost: 0.85 }, school: 1.25, pair: 1.1 };
export function spellK(R, L, school) {
  const seals = [R, L].filter(id => famOf(id) === 'seal');
  if (!seals.length) return { ...SEAL.bare };
  const power = Math.max(...seals.map(id => (ITEMS[id].school === school ? SEAL.school : 1))) * (seals.length > 1 ? SEAL.pair : 1);
  return { power, cost: SEAL.seal.cost };
}
export const sealHand = (R, L) => (famOf(L) === 'seal' ? 'l' : famOf(R) === 'seal' ? 'r' : null);

// ---------------------------------------------------------------- the loadout: two slots per hand
export const DEFAULT_HANDS = { r: ['tulwar', 'none'], l: ['recurve', 'round'], ri: 0, li: 0 };
// a saved look (with or without hands) → a valid hands object. Old saves carry only look.weapon / look.bow.
export function handsOf(look = {}) {
  const h = look.hands || { r: [look.weapon || DEFAULT_HANDS.r[0], 'none'], l: [look.bow || DEFAULT_HANDS.l[0], 'round'], ri: 0, li: 0 };
  return validate(h);
}
export function validate(h0) {
  const h = { r: [...(h0.r || [])].slice(0, 2), l: [...(h0.l || [])].slice(0, 2), ri: h0.ri ? 1 : 0, li: h0.li ? 1 : 0 };
  for (const s of ['r', 'l']) { while (h[s].length < 2) h[s].push('none'); h[s] = h[s].map(id => (fits(id, s) ? id : 'none')); }
  // one bow at most
  if (famOf(h.l[0]) === 'bow' && famOf(h.l[1]) === 'bow') h.l[1] = 'none';
  // the right hand always holds something: a sword or a seal
  if (h.r.every(id => id === 'none')) h.r[0] = DEFAULT_HANDS.r[0];
  for (const s of ['r', 'l']) { const k = s + 'i'; if (h[s][h[k]] === 'none' && h[s][1 - h[k]] !== 'none') h[k] = 1 - h[k]; }
  return h;
}
export const active = h => ({ R: h.r[h.ri], L: h.l[h.li] });
export const stowed = h => ({ R: h.r[1 - h.ri], L: h.l[1 - h.li] });
// flip one hand to its other slot; false when the other slot is empty
export function swap(h, side) {
  const k = side + 'i'; if (h[side][1 - h[k]] === 'none') return false;
  h[k] = 1 - h[k]; return true;
}
// make the item in a hand's other slot active if it is of this family (a bow skill pulls the bow out)
export function bringOut(h, side, fam) {
  const k = side + 'i';
  if (famOf(h[side][h[k]]) === fam) return true;
  if (famOf(h[side][1 - h[k]]) === fam) { h[k] = 1 - h[k]; return true; }
  return false;
}
// the knight's model slots for a loadout: weapon = right hand · bow = the bow wherever it sits (drawn from the left
// hand, on the back otherwise) · offhand = the left hand's sword, shield or seal · stowR / stowL = the inactive items
export function handsLook(h) {
  const a = active(h), s = stowed(h), bowOf = id => famOf(id) === 'bow';
  return { weapon: a.R, bow: h.l.find(bowOf) || 'none', offhand: bowOf(a.L) ? 'none' : a.L, stowR: s.R, stowL: bowOf(s.L) ? 'none' : s.L };
}
export const has = (h, fam) => [...h.r, ...h.l].some(id => famOf(id) === fam);
export const swordStats = id => (famOf(id) === 'sword' ? ITEMS[id] : ITEMS.tulwar);
