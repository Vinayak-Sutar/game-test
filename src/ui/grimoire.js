// The Grimoire panel (HUD "Skills" button / K): the whole catalogue of sword skills and spells, and the loadout —
// 4 skill quick slots, 4 spell quick slots and the 8-slot wheel. Pick a slot, then a card (it moves there; whatever
// was there swaps back). Quick slots take their own kind; the wheel takes either. ✕ on a wheel slot empties it.
import { ABILITIES, SKILL_ORDER } from '../actors/skills.js';
import { SPELL_ORDER, SCHOOLS } from '../logic/spells.js';
import { find } from '../logic/loadout.js';
import { svg, accent, KEYS, PAD } from './skillbar.js';

const CAST = { quick: 'Quick cast', charge: 'Hold to charge', channel: 'Hold to channel', self: 'On yourself' };
const TAG = { burn: ['Burns', '#ff9a4a'], chill: ['Chills', '#8fd8ff'], freeze: ['Freezes', '#bfeaff'], root: ['Roots', '#c8955a'], suspend: ['Hangs foes', '#c9a8ff'], pull: ['Pulls', '#c9a8ff'],
  slam: ['Slams', '#c9a8ff'], launch: ['Launches', '#e8c88a'], soak: ['Soaks', '#9fd0e8'], poison: ['Poisons', '#9be36b'], lit: ['Lights', '#ffe27a'], stun: ['Stuns', '#ffe27a'], chain: ['Chains', '#ffe27a'],
  wildfire: ['WILDFIRE', '#ff9a4a'], supernova: ['SUPERNOVA', '#ffd27a'], downfall: ['DOWNFALL', '#c9a8ff'], conduct: ['CONDUCT', '#fff2a0'], buff: ['Buff', '#e8c88a'], ward: ['Ward', '#bfeaff'], heal: ['Heals', '#fff2b0'], proj: ['Missiles', '#e8c88a'] };

export function createGrimoire(hud, { input, keys, skills, settings, onOpen, onChange }) {
  const panel = document.createElement('div'); panel.id = 'skillPanel'; panel.className = 'frame'; panel.hidden = true; hud.appendChild(panel);
  let sel = ['skills', 0], tab = 'skills', school = 'all';
  const lo = () => skills.loadout;
  const label = (where, i) => { const pad = !!input.gp && !input.touch;
    if (where === 'wheel') return input.touch ? 'Wheel' : pad ? 'LB + stick' : (keys ? keys.name('wheel') : 'G') + ' + flick';
    if (input.touch) return (where === 'spells' ? 'Spell ' : 'Skill ') + (i + 1);
    if (pad) return (where === 'spells' ? 'LB + ' : 'LT + ') + PAD[i];
    if (!keys) return KEYS[i];
    return where === 'spells' ? keys.name('spell' + (i + 1)) + '  ·  ' + keys.name('page') + ' → ' + keys.name('slot' + (i + 1)) : keys.name('slot' + (i + 1)); };
  const slotBtn = (where, i) => { const id = lo()[where][i], A = id && ABILITIES[id], on = sel[0] === where && sel[1] === i;
    return `<button class="ps${on ? ' on' : ''}${id ? '' : ' none'}" data-w="${where}" data-i="${i}" style="--c:${id ? accent(id) : '#6a6070'}"><i class="ic">${id ? svg(id) : ''}</i><span><b>${A ? A.name : 'Empty'}</b><small>${label(where, i)}</small></span>${where === 'wheel' && id ? '<em class="clr" title="Empty this slot">✕</em>' : ''}</button>`; };
  function card(id) {
    const A = ABILITIES[id], at = find(lo(), id), spell = A.type === 'spell';
    const meta = spell ? `${SCHOOLS[A.school].name} · ${CAST[A.cast]} · <b class="cost">${A.cost}${A.drain ? '+' + A.drain + '/s' : ''}</b> essence · ${A.cd} s` : `${A.bow ? 'Bow skill' : 'Sword skill'} · ${A.cd} s`;
    const tags = (A.tags || []).filter(t => TAG[t]).map(t => `<i style="--t:${TAG[t][1]}">${TAG[t][0]}</i>`).join('');
    return `<button class="scard${at ? ' eq' : ''}" data-id="${id}" style="--c:${accent(id)}"><i class="ic">${svg(id)}</i><span><b>${A.name}</b><em>${meta}</em>${at ? `<u>${label(at[0], at[1])}</u>` : ''}<small>${A.desc}</small>${tags ? `<span class="tags">${tags}</span>` : ''}</span></button>`;
  }
  function render() {
    const list = tab === 'skills' ? SKILL_ORDER : SPELL_ORDER.filter(id => school === 'all' || ABILITIES[id].school === school);
    panel.innerHTML = `<button class="x" aria-label="Close">✕</button><h3>Grimoire</h3>
      <p class="hint">Pick a slot, then a skill or spell. Spells cost Essence (the blue bar): it refills by itself, and faster when your sword or arrows land. Casting a spell sets your element.</p>
      <div class="lrow"><h4>Skills</h4><div class="pslots">${[0, 1, 2, 3].map(i => slotBtn('skills', i)).join('')}</div></div>
      <div class="lrow"><h4>Spells</h4><div class="pslots">${[0, 1, 2, 3].map(i => slotBtn('spells', i)).join('')}</div></div>
      <div class="lrow"><h4>Wheel</h4><div class="pslots wheel">${lo().wheel.map((_, i) => slotBtn('wheel', i)).join('')}</div></div>
      <div class="tabs"><button class="tb${tab === 'skills' ? ' on' : ''}" data-t="skills">Skills</button><button class="tb${tab === 'spells' ? ' on' : ''}" data-t="spells">Spells</button>
        ${tab === 'spells' ? `<span class="schools"><button class="sch${school === 'all' ? ' on' : ''}" data-s="all">All</button>${Object.entries(SCHOOLS).map(([k, s]) => `<button class="sch${school === k ? ' on' : ''}" data-s="${k}" style="--c:${s.col}">${s.name}</button>`).join('')}</span>` : ''}</div>
      <div class="scards">${list.map(card).join('')}</div>
      <div class="pfoot"><label><input type="checkbox" class="nocd"${settings.skillNoCd ? ' checked' : ''}> Practice: no cooldowns, free spells</label><small>PC: ${keys ? ['slot1', 'slot2', 'slot3', 'slot4'].map(keys.name).join(' ') : 'R F C X'} skills · ${keys ? keys.name('page') : 'Z'} flips them to spells · ${keys ? ['spell1', 'spell2', 'spell3', 'spell4'].map(keys.name).join(' ') : '1 2 3 4'} spells · hold ${keys ? keys.name('wheel') : 'G'} for the wheel (Menu → Keys to change). Gamepad: LT / LB + X Y B A · LB + right stick. Touch: tap or drag a slot · the Sk/Sp button flips · hold it and drag for the wheel</small></div>`;
  }
  panel.addEventListener('click', e => {
    const t = e.target.closest('button,input,em'); if (!t) return;
    if (t.classList.contains('x')) { toggle(false); return; }
    if (t.classList.contains('clr')) { const b = t.closest('.ps'); skills.clearWheel(+b.dataset.i); render(); onChange && onChange(); return; }
    if (t.classList.contains('ps')) { sel = [t.dataset.w, +t.dataset.i]; if (sel[0] !== 'wheel') tab = sel[0]; render(); return; }
    if (t.classList.contains('tb')) { tab = t.dataset.t; render(); return; }
    if (t.classList.contains('sch')) { school = t.dataset.s; render(); return; }
    if (t.classList.contains('scard')) {
      const id = t.dataset.id, A = ABILITIES[id]; let [w, i] = sel;
      if (w !== 'wheel' && (w === 'skills') !== (A.type === 'skill')) w = A.type === 'skill' ? 'skills' : 'spells';   // a spell picked for a skill slot goes to the spell slot below
      if (skills.setSlot(w, i, id)) { sel = [w, (i + 1) % (w === 'wheel' ? lo().wheel.length : 4)]; onChange && onChange(); }
      render(); return;
    }
    if (t.classList.contains('nocd')) { settings.skillNoCd = t.checked; settings.save && settings.save(); if (t.checked) skills.resetCd(); }
  });
  panel.addEventListener('contextmenu', e => { const b = e.target.closest('.ps'); if (b && b.dataset.w === 'wheel') { e.preventDefault(); skills.clearWheel(+b.dataset.i); render(); onChange && onChange(); } });
  panel.addEventListener('pointerdown', e => e.stopPropagation());
  function toggle(on = panel.hidden) { panel.hidden = !on; if (on) render(); onOpen && onOpen(on); }
  return { toggle, render, get open() { return !panel.hidden; } };
}
