// Saved characters on this device: each is a name, a body (appearance, see actors/body.js) and an equipment look
// (armour slots, weapon, bow, colour theme). One is active: the game and the Animation Lab dress the Knight as it.
// The first run turns the old single saved look (tg_look_v4) into a character called "Knight".
import { DEFAULT_LOOK, migrateLook } from '../actors/armour.js';
import { normAppearance, defaultAppearance, randomAppearance } from '../actors/body.js';
import { handsOf, handsLook } from '../logic/gear.js';

const KEY = 'tg_chars_v1', OLD_LOOK = 'tg_look_v4';
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
export const NAKED = { head: 'none', body: 'none', arms: 'none', legs: 'none' };
const uid = () => Math.random().toString(36).slice(2, 9);
// the hands loadout (logic/gear.js) is the truth for what is held; the model slots (weapon, bow, offhand, stow…) follow it
export const normLook = l => { const o = migrateLook({ ...DEFAULT_LOOK, ...(l && typeof l === 'object' ? l : {}) }); o.hands = handsOf(o); return Object.assign(o, handsLook(o.hands)); };
export function makeChar(name, ap, look) { return { id: uid(), name: String(name || 'Wanderer').slice(0, 24), ap: normAppearance(ap), look: normLook(look) }; }

export function loadRoster() {
  const r = read(KEY);
  if (r && Array.isArray(r.list) && r.list.length) {
    const list = r.list.filter(c => c && typeof c === 'object').map(c => ({ id: String(c.id || uid()), name: String(c.name || 'Wanderer').slice(0, 24), ap: normAppearance(c.ap), look: normLook(c.look) }));
    if (list.length) return { active: list.some(c => c.id === r.active) ? r.active : list[0].id, list };
  }
  const first = makeChar('Knight', defaultAppearance('a'), read(OLD_LOOK) || DEFAULT_LOOK);
  return { active: first.id, list: [first] };
}
export function saveRoster(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (_) {} }
export const activeChar = r => r.list.find(c => c.id === r.active) || r.list[0];
export function newChar(r, type, random) {
  const n = r.list.length + 1, c = makeChar(`Wanderer ${n}`, random ? randomAppearance(type) : defaultAppearance(type || 'a'), { ...DEFAULT_LOOK, ...NAKED });
  r.list.push(c); r.active = c.id; return c;
}
// export / import: one character or the whole roster as JSON text
export function exportText(r, one) { return JSON.stringify(one ? { character: activeChar(r) } : { roster: r.list }, null, 1); }
export function importText(r, text) {
  const o = JSON.parse(text), list = o.roster || (o.character ? [o.character] : Array.isArray(o) ? o : [o]);
  let n = 0; for (const c of list) if (c && typeof c === 'object' && (c.ap || c.look)) { const m = makeChar(c.name, c.ap, c.look); r.list.push(m); r.active = m.id; n++; }
  if (!n) throw new Error('No characters found in that text.');
  return n;
}
