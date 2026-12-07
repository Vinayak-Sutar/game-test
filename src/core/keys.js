// Keyboard bindings: every keyboard action, its default key, and the player's own choices (Menu → Keys, saved per
// device). Keys are physical positions (KeyboardEvent.code), so a layout like AZERTY keeps the same hand shape and
// Shift never turns 1 into "!". The mouse (left = right-hand item, right = left-hand item: bow, shield, sword or seal,
// middle = lock on, wheel = zoom), the arrows (move), Esc and the dev key are fixed.
//
// PC defaults: R F C X cast the four slots of the current page; tap Z to flip that page between weapon skills and
// spells (like the Sk / Sp button on touch); 1 2 3 4 always cast the four spells; V = next element.
export const ACTIONS = [
  ['moveF', 'Move forward', 'KeyW', 'Movement'], ['moveB', 'Move back', 'KeyS', 'Movement'], ['moveL', 'Move left', 'KeyA', 'Movement'], ['moveR', 'Move right', 'KeyD', 'Movement'],
  ['jump', 'Jump', 'Space', 'Movement'], ['dash', 'Dash (hold = sprint)', 'ShiftLeft', 'Movement'], ['walk', 'Walk (hold)', 'ControlLeft', 'Movement'],
  ['strike', 'Strike (also left click)', 'KeyJ', 'Combat'], ['guard', 'Guard (tap in time = deflect)', 'KeyQ', 'Combat'], ['flask', 'Drink a flask', 'Digit5', 'Combat'],
  ['lock', 'Lock on (also middle click)', 'KeyT', 'Combat'], ['element', 'Next element', 'KeyV', 'Combat'], ['sheathe', 'Sheathe / draw', 'KeyH', 'Combat'],
  ['slot1', 'Slot 1 (skill, or spell on the Z page)', 'KeyR', 'Skills & spells'], ['slot2', 'Slot 2', 'KeyF', 'Skills & spells'], ['slot3', 'Slot 3', 'KeyC', 'Skills & spells'], ['slot4', 'Slot 4', 'KeyX', 'Skills & spells'],
  ['page', 'Flip slots: skills ⇄ spells', 'KeyZ', 'Skills & spells'],
  ['spell1', 'Spell 1', 'Digit1', 'Skills & spells'], ['spell2', 'Spell 2', 'Digit2', 'Skills & spells'], ['spell3', 'Spell 3', 'Digit3', 'Skills & spells'], ['spell4', 'Spell 4', 'Digit4', 'Skills & spells'],
  ['wheel', 'Ability wheel (hold + flick)', 'KeyG', 'Skills & spells'],
  ['swapR', 'Swap right hand', 'KeyY', 'Hands'], ['swapL', 'Swap left hand', 'KeyB', 'Hands'],
  ['toolPick', 'Pick a tool (hold + flick)', 'Tab', 'Tools'], ['toolUse', 'Use the tool', 'KeyE', 'Tools'],
  ['view', 'Switch view', 'KeyN', 'Menus'], ['map', 'Map', 'KeyM', 'Menus'], ['armoury', 'Character', 'KeyI', 'Menus'], ['grimoire', 'Skills & spells (Grimoire)', 'KeyK', 'Menus'], ['spawn', 'Spawn menu', 'KeyP', 'Menus'],
].map(([id, label, def, group]) => ({ id, label, def, group }));
const DEF = Object.fromEntries(ACTIONS.map(a => [a.id, a.def]));
const STORE = 'pk.keys.v1';
// keys that also do the job, whatever the binding (both Shifts and Ctrls, arrows for moving)
const ALSO = { dash: ['ShiftRight'], walk: ['ControlRight'], moveF: ['ArrowUp'], moveB: ['ArrowDown'], moveL: ['ArrowLeft'], moveR: ['ArrowRight'] };
export const RESERVED = new Set(['Escape', 'Backquote', 'F1', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'MetaLeft', 'MetaRight', 'ContextMenu']);

export function keyName(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt', Tab: 'Tab', CapsLock: 'Caps',
    Enter: 'Enter', Backspace: 'Bksp', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' }[code] || code;
}

export function createKeys(input) {
  let map = { ...DEF };
  try { const s = JSON.parse(localStorage.getItem(STORE) || 'null'); if (s) for (const k in s) if (k in DEF) map[k] = s[k]; } catch (_) {}
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(map)); } catch (_) {} };
  const listeners = new Set();
  const changed = () => { save(); for (const f of listeners) f(); };
  const codes = id => [map[id], ...(ALSO[id] || [])].filter(Boolean);
  return {
    down: id => codes(id).some(c => input.codeDown(c)),
    hit: id => codes(id).some(c => input.codeHit(c)),
    code: id => map[id],
    name: id => keyName(map[id]),
    // bind an action to a key; if another action had that key, it takes this action's old key (a swap, never a hole)
    set(id, code) {
      if (!(id in DEF) || RESERVED.has(code)) return false;
      const other = Object.keys(map).find(k => k !== id && map[k] === code);
      if (other) map[other] = map[id];
      map[id] = code; changed(); return other || true;
    },
    reset() { map = { ...DEF }; changed(); },
    isDefault: () => Object.keys(DEF).every(k => map[k] === DEF[k]),
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  };
}
