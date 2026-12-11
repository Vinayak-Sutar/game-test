// Menus: the shrine (level up, flasks, travel, trials) and the Keys panel (rebind every slot and action).
import { ATTRS, ATTR_INFO, derive, levelOf, levelCost, FLASK } from '../game/stats.js';
import { BOSSES, REGION_NAMES } from '../game/layouts.js';
import { SPELLS } from '../game/spells.js';
import { ACTIONS, NSPELL, GROUP, keyLabel, PAD_FACE } from '../engine/input.js';
import { TUNE_DEFS, clampTune, saveTune, defaults, isDefault, tuneLabel } from '../game/tuning.js';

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
      const pool = G.tune.flasks, hp = Math.min(S.flaskHp, pool), mp = pool - hp;   // the pool size and healing follow the Balance panel
      body.innerHTML = `<p class="hint">You carry ${pool} flasks. Choose how many hold health and how many hold mana. A health flask restores ${Math.round(FLASK.heal * G.tune.flaskHeal * 100)}% of your health; a mana flask, 40 mana. Both take a moment to drink.</p>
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
  /* ---------------------------------------------------------------- Balance: multipliers on your and the enemies' numbers */
  const tp = $('#tune'), tb = $('#tuneBody');
  function openTune() { renderTune(); tp.classList.add('open'); G.menuOpen = true; G.paused = true; }
  function closeTune() { tp.classList.remove('open'); G.menuOpen = false; if (!document.querySelector('#title:not(.gone)')) G.paused = false; }
  $('#tuneClose').onclick = closeTune;
  $('#tuneReset').onclick = () => { const D = defaults(); for (const d of TUNE_DEFS) setTune(d.id, D[d.id]); renderTune(); };
  // apply one value now: your bars keep their fill, flasks gained are given, living foes rescale their health
  function setTune(id, v) {
    const T = G.tune, P = G.P, old = T[id]; v = clampTune(id, v); if (old === v) return; T[id] = v; saveTune(localStorage, T);
    const hk = P.maxHp ? P.hp / P.maxHp : 1, mk = P.maxMana ? P.mana / P.maxMana : 1, fh = P.flask.hpMax, fm = P.flask.mpMax;
    W().applyStats(false); if (!P.dead) { P.hp = Math.max(1, Math.round(hk * P.maxHp)); P.mana = Math.round(mk * P.maxMana); }
    P.flask.hp = Math.min(P.flask.hpMax, P.flask.hp + Math.max(0, P.flask.hpMax - fh)); P.flask.mp = Math.min(P.flask.mpMax, P.flask.mp + Math.max(0, P.flask.mpMax - fm));
    if (id === 'enemyHp' || id === 'bossHp') for (const e of G.enemies.list) { if (e.dead || e.part || !(e.T.xp > 0) || !!e.T.boss !== (id === 'bossHp')) continue; const k = v / old; e.hp *= k; e.maxHp *= k; }
    $('#tuneBtn').classList.toggle('on', !isDefault(T));
  }
  function renderTune() {
    let h = '', grp = null;
    for (const d of TUNE_DEFS) { if (d.group !== grp) { grp = d.group; h += `<h3 class="cine">${esc(grp)}</h3>`; }
      const v = G.tune[d.id], def = d.def ?? 1;
      h += `<label class="tr"><span>${esc(d.name)}</span><b class="${v !== def ? 'off' : ''}">${tuneLabel(d.id, v)}</b><button class="btn" data-r="${d.id}" title="Back to normal">↺</button><input type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}" data-t="${d.id}"></label>`; }
    tb.innerHTML = h;
    tb.querySelectorAll('[data-t]').forEach(inp => (inp.oninput = () => { setTune(inp.dataset.t, +inp.value); const b = inp.parentNode.querySelector('b'), d = TUNE_DEFS.find(q => q.id === inp.dataset.t); b.textContent = tuneLabel(d.id, G.tune[d.id]); b.classList.toggle('off', G.tune[d.id] !== (d.def ?? 1)); }));
    tb.querySelectorAll('[data-r]').forEach(b => (b.onclick = e => { e.preventDefault(); const d = TUNE_DEFS.find(q => q.id === b.dataset.r); setTune(d.id, d.def ?? 1); renderTune(); }));
  }
  $('#tuneBtn').classList.toggle('on', !isDefault(G.tune));
  return { openTune, closeTune, get tuneOpen() { return tp.classList.contains('open'); }, openShrine: open, closeShrine: close, openKeys, closeKeys, get shrineOpen() { return sh.classList.contains('open'); } };
}
