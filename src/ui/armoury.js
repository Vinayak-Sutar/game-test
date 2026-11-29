// Armoury: pick a variant for every armour slot and a colour theme; the Knight updates live and the look is
// saved on this device. Opens from the main menu and the HUD; while open the camera frames the Knight.
import { SLOTS, THEMES, DEFAULT_LOOK, MELEE, BOWS } from '../actors/armour.js';

const KEY = 'tg_look_v4';   // v4: the sculpted Knight set became the default
export function loadLook() { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') return { ...DEFAULT_LOOK, ...o }; } catch (_) {} return { ...DEFAULT_LOOK }; }
function saveLook(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (_) {} }

export function initArmoury({ panel, knight, onToggle }) {
  let look = knight.equip(loadLook());
  const render = () => {
    const groups = [...Object.entries(SLOTS), ['weapon', { name: 'Weapon', variants: MELEE }], ['bow', { name: 'Bow', variants: BOWS }]];
    const rows = groups.map(([k, slot]) => `<div class="ar-row"><h4>${slot.name}</h4><div class="ar-opts">${Object.entries(slot.variants).map(([v, V]) =>
      `<button class="ar-o${look[k] === v ? ' on' : ''}" data-slot="${k}" data-v="${v}">${V.name}</button>`).join('')}</div></div>`).join('');
    const themes = Object.entries(THEMES).map(([k, T]) => `<button class="ar-t${look.theme === k ? ' on' : ''}" data-theme="${k}" title="${T.name}">
      <span style="background:${T.metal}"></span><span style="background:${T.trim}"></span><span style="background:${T.cloth}"></span><span class="au" style="background:${T.aura};box-shadow:0 0 8px ${T.aura}"></span><b>${T.name}</b></button>`).join('');
    panel.innerHTML = `<button class="ib x" data-close>✕</button><h3>Armoury</h3>${rows}<div class="ar-row"><h4>Theme</h4><div class="ar-themes">${themes}</div></div>
      <div class="ar-foot"><button class="btn" data-reset>Default</button><button class="btn main" data-close>Done</button></div>`;
  };
  panel.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.close != null) return close();
    if (b.dataset.reset != null) look = knight.equip({ ...DEFAULT_LOOK });
    else if (b.dataset.slot) look = knight.equip({ [b.dataset.slot]: b.dataset.v });
    else if (b.dataset.theme) look = knight.equip({ theme: b.dataset.theme });
    saveLook(look); render();
  });
  panel.addEventListener('pointerdown', e => e.stopPropagation());
  function open() { render(); panel.hidden = false; onToggle && onToggle(true); }
  function close() { panel.hidden = true; onToggle && onToggle(false); }
  return { open, close, toggle: () => (panel.hidden ? open() : close()), get isOpen() { return !panel.hidden; } };
}
