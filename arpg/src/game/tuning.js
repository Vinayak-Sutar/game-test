// Balance tuning: multipliers on the character's and the enemies' numbers, set in the Balance panel (top bar) to feel
// out how encounters play with a different balance. Saved on this device (localStorage 'rw.tune'), apart from the save
// game, and kept when a new game starts. Pure (no three.js); tested in tests/arpg-tuning.test.js.
export const TUNE_DEFS = [
  { id: 'hp', group: 'You', name: 'Max health', min: 0.25, max: 4, step: 0.05 },
  { id: 'taken', group: 'You', name: 'Damage taken', min: 0, max: 3, step: 0.05 },
  { id: 'dmg', group: 'You', name: 'Sword damage', min: 0.25, max: 4, step: 0.05 },
  { id: 'spell', group: 'You', name: 'Spell damage', min: 0.25, max: 4, step: 0.05 },
  { id: 'poise', group: 'You', name: 'Poise damage (stagger)', min: 0.25, max: 4, step: 0.05 },
  { id: 'stam', group: 'You', name: 'Max stamina', min: 0.25, max: 4, step: 0.05 },
  { id: 'stamRegen', group: 'You', name: 'Stamina recovery', min: 0.25, max: 4, step: 0.05 },
  { id: 'stamCost', group: 'You', name: 'Stamina costs', min: 0, max: 3, step: 0.05 },
  { id: 'mana', group: 'You', name: 'Max mana', min: 0.25, max: 4, step: 0.05 },
  { id: 'flaskHeal', group: 'You', name: 'Flask healing', min: 0.25, max: 3, step: 0.05 },
  { id: 'flasks', group: 'You', name: 'Flasks', min: 1, max: 12, step: 1, def: 4, abs: true },
  { id: 'enemyHp', group: 'Enemies', name: 'Enemy health', min: 0.25, max: 4, step: 0.05 },
  { id: 'enemyDmg', group: 'Enemies', name: 'Enemy damage', min: 0, max: 3, step: 0.05 },
  { id: 'bossHp', group: 'Bosses', name: 'Boss health', min: 0.25, max: 4, step: 0.05 },
  { id: 'bossDmg', group: 'Bosses', name: 'Boss damage', min: 0, max: 3, step: 0.05 },
];
const KEY = 'rw.tune';
export const tuneDefault = id => { const d = TUNE_DEFS.find(q => q.id === id); return d ? d.def ?? 1 : 1; };
export const defaults = () => Object.fromEntries(TUNE_DEFS.map(d => [d.id, d.def ?? 1]));
// keep a value inside its range and on its step
export function clampTune(id, v) {
  const d = TUNE_DEFS.find(q => q.id === id); if (!d || !Number.isFinite(+v)) return tuneDefault(id);
  const c = Math.min(d.max, Math.max(d.min, +v)); return Math.round(c / d.step) * d.step;
}
export function loadTune(store) {
  const T = defaults(); try { const s = JSON.parse(store.getItem(KEY) || '{}'); for (const k in T) if (k in s) T[k] = clampTune(k, s[k]); } catch (_) {}
  return T;
}
export function saveTune(store, T) { try { store.setItem(KEY, JSON.stringify(T)); } catch (_) {} }
export const isDefault = T => TUNE_DEFS.every(d => T[d.id] === (d.def ?? 1));
// how much a hit on the player is scaled: by the source (a boss and its parts, or anything else), then damage taken
export const takenK = (T, fromBoss) => T.taken * (fromBoss ? T.bossDmg : T.enemyDmg);
// a label for the panel: ×1.25, or a plain number for absolute values
export const tuneLabel = (id, v) => (TUNE_DEFS.find(q => q.id === id)?.abs ? String(v) : '×' + (+v).toFixed(2));
