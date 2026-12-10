// Menus: the shrine (level up, flasks, travel, trials) and the Keys panel (rebind every slot and action).
import { ATTRS, ATTR_INFO, derive, levelOf, levelCost, FLASK } from '../game/stats.js';
import { BOSSES, REGION_NAMES } from '../game/layouts.js';
import { SPELLS } from '../game/spells.js';
import { ACTIONS, NSPELL, GROUP, keyLabel, PAD_FACE } from '../engine/input.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createMenus(G) {
  const W = () => G.worldApi;
  /* ---------------------------------------------------------------- the shrine */
  const sh = $('#shrine'), body = $('#shBody'); let tab = 'level', cur = null;
  function open(s) { cur = s; tab = 'level'; render(); sh.classList.add('open'); G.menuOpen = true; G.paused = true; }
  function close() { sh.classList.remove('open'); G.menuOpen = false; G.paused = false; }
  $('#shClose').onclick = close;
  sh.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => { tab = b.dataset.tab; render(); }));
  $('#shBook').onclick = () => { close(); G.hud.openBook(); };
  function render() {
    const S = G.save; $('#shName').textContent = cur ? cur.name : 'Shrine'; $('#shShards').textContent = S.shards;
    sh.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    if (tab === 'level') {
      const lv = levelOf(S.attrs), cost = levelCost(lv), d = derive(S.attrs), can = S.shards >= cost;
      body.innerHTML = `<p class="hint">Level <b>${lv}</b> · next level costs <b class="sh">${cost}</b> Shards${can ? '' : ' (not enough yet)'}.</p>
        <div class="attrs">${ATTRS.map(a => { const n = { ...S.attrs, [a]: S.attrs[a] + 1 }, d2 = derive(n);
          const gain = a === 'vigor' ? `${d.maxHp} → ${d2.maxHp} health` : a === 'mind' ? `${d.maxMana} → ${d2.maxMana} mana` : a === 'endurance' ? `${d.maxStam} → ${d2.maxStam} stamina` : a === 'strength' ? `sword ×${d.swordK.toFixed(2)} → ×${d2.swordK.toFixed(2)}` : `spells ×${d.spellK.toFixed(2)} → ×${d2.spellK.toFixed(2)}`;
          return `<div class="at"><b>${ATTR_INFO[a].name}</b><span class="v">${S.attrs[a]}</span><span class="g">${ATTR_INFO[a].what}<br><i>${gain}</i></span><button class="btn" data-up="${a}" ${can ? '' : 'disabled'}>+1</button></div>`; }).join('')}</div>`;
      body.querySelectorAll('[data-up]').forEach(b => (b.onclick = () => { if (W().spendShards(levelCost(levelOf(S.attrs)))) { W().raise(b.dataset.up); G.sfx('level'); render(); } }));
    }
    if (tab === 'flasks') {
      const hp = S.flaskHp, mp = FLASK.pool - hp;
      body.innerHTML = `<p class="hint">You carry ${FLASK.pool} flasks. Choose how many hold health and how many hold mana. A health flask restores ${Math.round(FLASK.heal * 100)}% of your health; a mana flask, 40 mana. Both take a moment to drink.</p>
        <div class="flasks"><button class="btn" id="fLeft" ${hp <= 0 ? 'disabled' : ''}>◀</button><div class="fv"><span class="fh">${'<i></i>'.repeat(hp)}</span><span class="fm">${'<i></i>'.repeat(mp)}</span><div>${hp} health · ${mp} mana</div></div><button class="btn" id="fRight" ${mp <= 0 ? 'disabled' : ''}>▶</button></div>`;
      $('#fLeft').onclick = () => { W().setFlasks(hp - 1); render(); }; $('#fRight').onclick = () => { W().setFlasks(hp + 1); render(); };
    }
    if (tab === 'travel') {
      const L = W().litShrines();
      body.innerHTML = `<p class="hint">Travel to a shrine you have lit.</p><div class="list">${L.map((s, i) => `<button class="btn row" data-i="${i}">${esc(s.name)} <small>${esc(s.regionName)}</small></button>`).join('') || '<p>No other shrines yet.</p>'}</div>`;
      body.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => { const s = L[+b.dataset.i]; close(); W().travel(s.region, s.id); }));
    }
    if (tab === 'trials') {
      body.innerHTML = `<p class="hint">Fight any boss. A trial costs nothing: dying in it drops no Shards, and leaving brings you back here.</p>${Object.keys(REGION_NAMES).map(r => `<h4 class="rgrp">${esc(REGION_NAMES[r])}</h4><div class="list">${BOSSES.filter(b => b.from === r).map(b => `<button class="btn row" data-b="${b.id}">${esc(b.name)} ${G.save.bosses.includes(b.id) ? '<small>defeated</small>' : ''}</button>`).join('')}</div>`).join('')}`;
      body.querySelectorAll('[data-b]').forEach(b => (b.onclick = () => { close(); W().trial(b.dataset.b); }));
    }
  }

  /* ---------------------------------------------------------------- Keys */
  const kp = $('#keys'), kb = $('#keysBody');
  function openKeys() { renderKeys(); kp.classList.add('open'); G.menuOpen = true; G.paused = true; }
  function closeKeys() { kp.classList.remove('open'); G.input.capture = null; G.menuOpen = false; if (!document.querySelector('#title:not(.gone)')) G.paused = false; }
  $('#keysClose').onclick = closeKeys; $('#keysReset').onclick = () => { G.input.resetBinds(); renderKeys(); G.hud.paintSlots(); };
  let capturing = null;
  // mouse buttons can be bound too: while waiting, the next click anywhere is taken
  addEventListener('mousedown', e => { if (!capturing || !G.input.capture) return; e.preventDefault(); e.stopPropagation(); G.input.press('Mouse' + e.button, e); }, true);
  function renderKeys() {
    const I = G.input, B = I.binds, row = (k, name, code) => `<div class="kr"><span>${name}</span><button class="btn key" data-k="${k}">${esc(keyLabel(code))}</button></div>`;
    let h = `<div class="kcol"><h3 class="cine">Sword and actions</h3>${row('s0', 'Sword (tap: light · hold: heavy)', B.slots[0])}${Object.keys(ACTIONS).map(a => row(a, ACTIONS[a], B[a])).join('')}<p class="hint">Move: W A S D. Middle mouse also locks on.</p></div>`;
    h += '<div class="kcol"><h3 class="cine">Spell quick-slots</h3>';
    for (let s = 1; s <= NSPELL; s++) { const g = Math.floor((s - 1) / GROUP), k = (s - 1) % GROUP, sp = SPELLS[G.spellSlots[s - 1]];
      h += row('s' + s, `Group ${g + 1} · ${PAD_FACE[k]}${sp ? ' — ' + esc(sp.name) : ''}`, B.slots[s]); }
    h += '<p class="hint">Controller: hold LT and press A / B / X / Y to cast the current group; D-pad left / right switches group.</p></div>';
    kb.innerHTML = h;
    kb.querySelectorAll('[data-k]').forEach(b => (b.onclick = e => { e.stopPropagation(); b.textContent = 'Press a key…'; b.classList.add('wait'); capturing = b;
      setTimeout(() => { I.capture = code => { const k = b.dataset.k; I.setBind(k[0] === 's' && /^s\d+$/.test(k) ? +k.slice(1) : k, code); capturing = null; renderKeys(); G.hud.paintSlots(); }; }, 0); }));
  }
  return { openShrine: open, closeShrine: close, openKeys, closeKeys, get shrineOpen() { return sh.classList.contains('open'); } };
}
