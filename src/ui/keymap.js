// Menu → Keys: every keyboard action with its key. Click a key, press the new one (Esc cancels). If that key already
// did something else, the two swap, so nothing is ever left unbound. Saved per device by core/keys.js.
import { ACTIONS, RESERVED, keyName } from '../core/keys.js';

export function createKeymap(box, { keys, input }) {
  let waiting = null, note = '';
  const label = id => ACTIONS.find(a => a.id === id).label;
  function render() {
    const groups = [...new Set(ACTIONS.map(a => a.group))];
    box.innerHTML = groups.map(g => `<h4>${g}</h4>` + ACTIONS.filter(a => a.group === g).map(a =>
      `<div class="kr"><span>${a.label}</span><button class="kb${waiting === a.id ? ' wait' : ''}${keys.code(a.id) !== a.def ? ' mod' : ''}" data-id="${a.id}">${waiting === a.id ? 'press a key…' : keys.name(a.id)}</button></div>`).join('')).join('')
      + `<p class="knote">${note || 'Click a key to change it. Arrows, mouse, Esc and ` stay fixed.'}</p>`
      + `<div class="row"><button class="btn kreset"${keys.isDefault() ? ' disabled' : ''}>Reset to defaults</button></div>`;
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('kreset')) { keys.reset(); waiting = null; input.capture = null; note = 'Back to the default keys.'; render(); return; }
    const id = b.dataset.id; if (!id) return;
    if (waiting === id) { waiting = null; input.capture = null; note = ''; render(); return; }
    waiting = id; note = ''; render();
    input.capture = code => {
      waiting = null;
      if (code === 'Escape') note = 'Kept ' + keyName(keys.code(id)) + '.';
      else if (RESERVED.has(code)) note = keyName(code) + ' is fixed and can\'t be bound.';
      else { const r = keys.set(id, code); note = typeof r === 'string' ? `${label(id)} → ${keyName(code)}. ${label(r)} took ${keyName(keys.code(r))}.` : `${label(id)} → ${keyName(code)}.`; }
      render();
    };
  });
  keys.onChange(() => { if (!box.hidden) render(); });
  return { render, cancel() { if (waiting) { waiting = null; input.capture = null; note = ''; render(); } } };
}
