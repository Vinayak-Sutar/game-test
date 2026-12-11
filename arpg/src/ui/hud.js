// HUD: health / mana / stamina bars (on the skill bar) and a stamina arc beside the knight, the sword + four spell quick-slots (painted icons, cooldown sweeps), flasks,
// the target frame (health, poise, build-up meters, statuses, discovered weaknesses), floating numbers and combo pops,
// enemy health bars with the RIPOSTE marker, toasts, banners, the Grimoire and the touch buttons.
import * as THREE from 'three';
import { SKILLS, SKILL_ORDER } from '../game/skills.js';
import { SPELLS, SPELL_ORDER } from '../game/spells.js';
import { EL } from '../game/elements.js';
import { BUILD_MAX } from '../game/combat.js';
import { NSPELL, GROUP, NGROUP, PAD_FACE, keyLabel } from '../engine/input.js';
import { levelOf, levelCost } from '../game/stats.js';

const $ = s => document.querySelector(s);
const SWORD_ICON = ['#ffe8c0', '#5a4026', 'sword'];

/* ---------------------------------------------------------------- icons, painted on canvas */
export function paintIcon(cv, id) {
  const S = cv.width = cv.height = 128, g = cv.getContext('2d'), sk = id === 'sword' ? { icon: SWORD_ICON } : SPELLS[id] || SKILLS[id];
  if (!sk) { g.fillStyle = '#0c0a0e'; g.fillRect(0, 0, S, S); g.strokeStyle = '#2a2018'; g.lineWidth = 3; g.setLineDash([8, 8]); g.strokeRect(20, 20, 88, 88); return; }
  const [c1, c2, gl] = sk.icon;
  const bg = g.createRadialGradient(64, 54, 6, 64, 64, 90); bg.addColorStop(0, c2); bg.addColorStop(1, '#07060a'); g.fillStyle = bg; g.fillRect(0, 0, S, S);
  g.strokeStyle = c1; g.fillStyle = c1; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = c1; g.shadowBlur = 16;
  const P = (pts, w = 7, close = false, fill = false) => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); fill ? g.fill() : g.stroke(); };
  const arc = (x, y, r, a0, a1, w = 7) => { g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
  const glow = (x, y, r, a = 1) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.35, c1); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = c1; };
  switch (gl) {
    case 'ward': g.lineWidth = 6; g.beginPath(); g.moveTo(64, 18); g.quadraticCurveTo(104, 26, 100, 58); g.quadraticCurveTo(94, 96, 64, 112); g.quadraticCurveTo(34, 96, 28, 58); g.quadraticCurveTo(24, 26, 64, 18); g.stroke(); glow(64, 62, 20, 0.8); arc(64, 62, 30, 0, 6.3, 3); break;
    case 'sword': P([[30, 98], [92, 36]], 9); P([[92, 36], [104, 24]], 5); P([[38, 78], [50, 90]], 8); P([[22, 106], [32, 96]], 10); arc(64, 64, 52, -2.6, -1.9, 4); break;
    case 'bind': for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, x = 64 + Math.cos(a) * 36, y = 70 + Math.sin(a) * 22; P([[x - 8, y + 8], [x + Math.cos(a) * 6, y - 26], [x + 8, y + 8]], 3, true, true); } g.lineWidth = 4; g.beginPath(); g.ellipse(64, 76, 44, 20, 0, 0, 7); g.stroke(); glow(64, 70, 14, 0.7); break;
    case 'slash': arc(40, 96, 66, -1.45, -0.25, 9); arc(40, 96, 48, -1.4, -0.35, 5); arc(40, 96, 82, -1.3, -0.5, 3); break;
    case 'spin': for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28; arc(64, 64, 38, a, a + 1.4, 8); P([[64 + Math.cos(a + 1.4) * 38, 64 + Math.sin(a + 1.4) * 38], [64 + Math.cos(a + 1.2) * 52, 64 + Math.sin(a + 1.2) * 52]], 6); } glow(64, 64, 18); break;
    case 'orb': { g.globalAlpha = 0.6; P([[30, 98], [56, 72]], 18); g.globalAlpha = 1; glow(72, 58, 34); } break;
    case 'meteor': { g.globalAlpha = 0.5; P([[104, 14], [62, 62]], 22); g.globalAlpha = 1; glow(56, 70, 30); P([[20, 108], [108, 108]], 4); } break;
    case 'dash': for (let i = 0; i < 3; i++) P([[30 + i * 22, 36], [54 + i * 22, 64], [30 + i * 22, 92]], 8); break;
    case 'spikes': for (const [x, h, w] of [[30, 54, 16], [58, 80, 20], [90, 64, 17]]) P([[x - w, 108], [x, 108 - h], [x + w, 108]], 4, true, true); break;
    case 'nova': for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; P([[64 + Math.cos(a) * 20, 64 + Math.sin(a) * 20], [64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52]], 6); } glow(64, 64, 16); break;
    case 'bolt': P([[78, 12], [44, 62], [70, 62], [40, 116]], 9); glow(40, 116, 14, 0.6); break;
    case 'storm': glow(64, 64, 28); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; P([[64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30], [64 + Math.cos(a + 0.25) * 42, 64 + Math.sin(a + 0.25) * 42], [64 + Math.cos(a - 0.05) * 54, 64 + Math.sin(a - 0.05) * 54]], 4); } break;
    case 'blink': P([[34, 92], [46, 76], [58, 92], [46, 108]], 5, true); P([[70, 36], [86, 16], [102, 36], [86, 56]], 5, true, true); g.setLineDash([4, 8]); P([[52, 80], [80, 46]], 4); g.setLineDash([]); break;
    case 'void': g.lineWidth = 6; g.beginPath(); for (let t = 0; t < 14; t += 0.1) { const r = 4 + t * 3.4, a = t * 1.2; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.stroke(); g.fillStyle = '#000'; g.beginPath(); g.arc(64, 64, 12, 0, 7); g.fill(); break;
    case 'pillar': { const gr = g.createLinearGradient(44, 0, 84, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(44, 0, 40, 100); g.fillStyle = c1; g.lineWidth = 4; g.beginPath(); g.ellipse(64, 104, 40, 12, 0, 0, 7); g.stroke(); } break;
  }
  g.shadowBlur = 0; const v = g.createRadialGradient(64, 64, 40, 64, 64, 92); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = v; g.fillRect(0, 0, S, S);
}
const slotId = (G, i) => (i === 0 ? 'sword' : G.spellSlots[i - 1]);

export function createHUD(G) {
  const slotsEl = $('#slots'), slotEls = [];
  /* ---------------- sword + spell bar, flasks */
  const mkSlot = (parent, key) => { const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = `<canvas></canvas><div class="cd"></div><div class="cdt"></div><span class="key">${key}</span>`; parent.appendChild(d); return d; };
  const sep = () => { const s = document.createElement('div'); s.className = 'sep'; slotsEl.appendChild(s); };
  { const d = mkSlot(slotsEl, ''); d.classList.add('sword'); slotEls[0] = d; }
  const grpEls = [];
  for (let g = 0; g < NGROUP; g++) { sep(); const w = document.createElement('div'); w.className = 'grp'; w.dataset.n = g + 1; slotsEl.appendChild(w); grpEls.push(w);
    for (let k = 0; k < GROUP; k++) { const i = 1 + g * GROUP + k, d = mkSlot(w, ''); d.onclick = () => openBook(i); slotEls[i] = d; } }
  sep();
  const flask = (id, key, grad, fn) => { const d = mkSlot(slotsEl, key); d.id = id; d.classList.add('flask'); d.querySelector('canvas').remove(); d.insertAdjacentHTML('afterbegin', `<div class="fl" style="background:${grad}"></div><div class="fn"></div>`); d.onclick = fn; return d; };
  const fHp = flask('potHp', '', 'radial-gradient(circle at 40% 35%,#ff9a9a,#c41a24 45%,#4a0408)', () => G.drinkPotion());
  const fMp = flask('potMp', '', 'radial-gradient(circle at 40% 35%,#a8c8ff,#2a5ad8 45%,#081a4a)', () => G.drinkMana());
  function paintSlots() {
    for (let i = 0; i <= NSPELL; i++) { paintIcon(slotEls[i].querySelector('canvas'), slotId(G, i)); slotEls[i].querySelector('.key').textContent = G.input.slotLabel(i); slotEls[i].classList.toggle('empty', i > 0 && !slotId(G, i)); }
    fHp.querySelector('.key').textContent = keyLabel(G.input.binds.hpFlask); fMp.querySelector('.key').textContent = keyLabel(G.input.binds.mpFlask);
    touchBtns.forEach(b => paintIcon(b.el.querySelector('canvas'), slotId(G, b.slotOf())));
    padEls.forEach((c, k) => paintIcon(c, slotId(G, 1 + G.input.group * GROUP + k))); padGrp.textContent = 'Group ' + (G.input.group + 1); shownGroup = G.input.group;
  }
  /* ---------------- controller: the current group as a diamond (hold LT, then A / B / X / Y) */
  const pad = document.createElement('div'); pad.id = 'pad'; pad.innerHTML = '<span id="padGrp"></span>' + PAD_FACE.map(f => `<div class="pf f${f}"><canvas></canvas><b>${f}</b></div>`).join('') + '<em>hold LT</em>'; $('#hud').appendChild(pad);
  const padEls = [...pad.querySelectorAll('canvas')], padGrp = pad.querySelector('#padGrp'); let shownGroup = -1;
  /* ---------------- the interact prompt, Shards */
  const promptEl = document.createElement('div'); promptEl.id = 'prompt'; $('#hud').appendChild(promptEl); let promptTxt = '';
  const shardsEl = document.createElement('div'); shardsEl.id = 'shards'; $('#hud').appendChild(shardsEl); let shownShards = -1;

  /* ---------------- health, mana, stamina: bars on the skill bar, and a stamina arc beside the knight */
  // the pale chunk behind a bar holds what you just lost, then drains
  const pbar = id => { const el = $(id); return { el, i: el.querySelector('i'), b: el.querySelector('b'), t: el.querySelector('span'), k: -1, lag: 1, hold: 0, w: 0, txt: '' }; };
  const hpB = pbar('#pbHp'), mpB = pbar('#pbMp'), stB = pbar('#pbSt');
  function setBar(B, v, max, dt, txt) {
    const k = Math.max(0, Math.min(1, v / max));
    if (k < B.k - 0.002) B.hold = 0.55; B.hold -= dt;
    B.lag = k >= B.lag ? k : B.hold > 0 ? B.lag : Math.max(k, B.lag - dt * 0.7);
    if (Math.abs(k - B.k) > 0.0005) { B.k = k; B.i.style.width = k * 100 + '%'; }
    B.b.style.width = B.lag * 100 + '%';
    if (B.t && txt !== B.txt) { B.txt = txt; B.t.textContent = txt; }
  }
  // the arc: shown while stamina is spent (fades a moment after it refills); red when you run dry
  const ashEl = $('#ash');
  const arc = $('#stamArc'), arcFg = arc.querySelector('.fg'), arcLag = arc.querySelector('.lag'), ARC_L = Math.PI * 22;   // half the ring
  arc.querySelector('.bg').style.strokeDasharray = ARC_L + 2 + ' 999';
  let arcK = 1, arcLagK = 1, arcHold = 0, arcShow = 0;
  function updArc(dt, camera) {
    const P = G.P, k = Math.max(0, Math.min(1, P.st.v / P.st.max)), ex = P.st.ex > 0;
    if (k < arcK - 0.002) arcHold = 0.5; arcHold -= dt; arcK = k;
    arcLagK = k >= arcLagK ? k : arcHold > 0 ? arcLagK : Math.max(k, arcLagK - dt * 0.8);
    arcShow = k < 0.999 || ex ? 1 : Math.max(0, arcShow - dt * 1.2);
    const on = arcShow > 0 && !P.dead && !G.paused; arc.classList.toggle('on', on); arc.classList.toggle('ex', ex);
    if (!on) return;
    arcFg.style.strokeDasharray = ARC_L * k + ' 999'; arcLag.style.strokeDasharray = ARC_L * arcLagK + ' 999';
    V.set(P.x, 1.0 + (P.y || 0), P.z).project(camera);
    arc.style.transform = `translate(${(V.x * 0.5 + 0.5) * innerWidth + 8}px,${(-V.y * 0.5 + 0.5) * innerHeight}px)`;
  }

  /* ---------------- touch buttons (arc around the right thumb) */
  const tb = $('#tbtns'), touchBtns = [];
  const TPOS = [[148, 148, true], [70, 160], [80, 86], [150, 66], [6, 116]];
  TPOS.forEach(([x, y, big], k) => { const d = document.createElement('div'); d.className = 'tb' + (big ? ' big' : ''); d.style.left = x + 'px'; d.style.top = y + 'px'; d.innerHTML = '<canvas></canvas><div class="cd"></div>'; tb.appendChild(d);
    const slotOf = k === 0 ? () => 0 : () => 1 + G.input.group * GROUP + (k - 1); G.input.bindTouchButton(d, slotOf); touchBtns.push({ el: d, slotOf }); });
  for (const [x, y, grad, fn] of [[-60, 176, 'radial-gradient(circle at 40% 35%,#ff9a9a,#c41a24 45%,#4a0408)', () => G.drinkPotion()], [-60, 236, 'radial-gradient(circle at 40% 35%,#a8c8ff,#2a5ad8 45%,#081a4a)', () => G.drinkMana()]]) {
    const d = document.createElement('div'); d.className = 'tb'; d.style.cssText = `left:${x}px;top:${y}px;width:46px;height:46px;background:${grad}`; d.onpointerdown = e => { e.preventDefault(); fn(); }; tb.appendChild(d); }
  for (const [name, x, y, glyph] of [['dash', 100, 4, '»'], ['jump', -62, 100, '⤒'], ['group', 20, 36, '⟳'], ['interact', -62, 30, '✋']]) { const d = document.createElement('div'); d.className = 'tb act ' + name; d.style.left = x + 'px'; d.style.top = y + 'px'; d.textContent = glyph; tb.appendChild(d); G.input.bindTouchAction(d, name); }

  /* ---------------- orbs, xp */
  const xpI = $('#xp i'), lvl = $('#lvl'), plvl = $('#plvl');
  /* ---------------- floating numbers */
  const nums = $('#nums'), pool = [], live = [];
  const V = new THREE.Vector3();
  function num(x, y, z, val, o = {}) {
    if (!o.abs && G.level) y += G.level.groundAt(x, z);   // heights are above the floor there
    let d = pool.pop(); if (!d) { d = document.createElement('div'); nums.appendChild(d); }
    d.className = 'dn' + (o.crit ? ' crit' : '') + (o.txt ? ' txt' : '') + (o.heal ? ' heal' : '') + (o.combo ? ' combo' : ''); d.textContent = typeof val === 'number' ? (o.crit ? val + '!' : val) : val; d.style.color = o.col || '#fff'; d.style.display = '';
    d.style.fontSize = o.small ? '12px' : '';
    live.push({ d, x: x + (o.combo ? 0 : (Math.random() - 0.5) * 0.6), y, z: z + (o.combo ? 0 : (Math.random() - 0.5) * 0.6), t: 0, life: o.combo ? 1.6 : o.txt ? 1.2 : o.crit ? 1.0 : 0.8, crit: o.crit || o.combo, vx: o.combo ? 0 : (Math.random() - 0.5) * 40, txt: o.txt });
    if (live.length > 70) { const o2 = live.shift(); o2.d.style.display = 'none'; pool.push(o2.d); }
  }
  /* ---------------- enemy bars (+ the riposte marker on a staggered foe) */
  const bars = new Map();
  /* ---------------- toasts / banner */
  function toast(title, text, col = '#c9a25a') { const d = document.createElement('div'); d.className = 'toast'; d.style.setProperty('--c', col); d.innerHTML = `<b>${title}</b><span>${text}</span>`; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 5200); }
  function banner(h, p) { const b = $('#banner'); b.querySelector('h1').textContent = h; b.querySelector('p').textContent = p || ''; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
  /* ---------------- the Grimoire: learned spells go into the four quick-slots; the rest are still to be found */
  const book = $('#book'), grid = $('#bookGrid'), bslots = $('#bookSlots'); let bookSel = 1;
  function openBook(slot = bookSel) { bookSel = Math.max(1, Math.min(NSPELL, slot)); renderBook(); book.classList.add('open'); G.paused = true; }
  function closeBook() { book.classList.remove('open'); G.paused = false; }
  $('#bookClose').onclick = closeBook; $('#bookBtn').onclick = () => (book.classList.contains('open') ? closeBook() : openBook());
  book.addEventListener('pointerdown', e => { if (e.target === book) closeBook(); });
  function renderBook() {
    bslots.innerHTML = ''; for (let g = 0; g < NGROUP; g++) { const row = document.createElement('div'); row.className = 'brow'; row.innerHTML = `<span class="cine">Group ${g + 1}</span>`; bslots.appendChild(row);
      for (let k = 0; k < GROUP; k++) { const i = 1 + g * GROUP + k, d = document.createElement('div'); d.className = 'slot' + (i === bookSel ? ' sel' : ''); d.innerHTML = `<canvas></canvas><span class="key">${G.input.slotLabel(i)}</span><span class="pk">${PAD_FACE[k]}</span>`; paintIcon(d.querySelector('canvas'), slotId(G, i)); d.onclick = () => { bookSel = i; renderBook(); }; row.appendChild(d); } }
    { const d = document.createElement('div'); d.className = 'btn'; d.textContent = 'Empty this slot'; d.onclick = () => { G.spellSlots[bookSel - 1] = null; G.saveSlots(); paintSlots(); renderBook(); }; bslots.appendChild(d); }
    grid.innerHTML = '';
    for (const id of SPELL_ORDER) { const s = SPELLS[id], learned = G.learned.has(id), d = document.createElement('div'); d.className = 'sk' + (G.spellSlots[bookSel - 1] === id ? ' on' : '') + (learned ? '' : ' locked'); d.style.setProperty('--c', EL[s.el].col);
      const cost = s.costMax ? `${s.cost}–${s.costMax} mana` : s.guard ? `${s.cost} mana to raise` : `${s.cost} mana`, cd = s.cd >= 1 ? ` · ${s.cd}s cooldown` : '', how = s.guard ? 'hold' : s.hold ? 'tap: soft lock · hold: aim' : 'tap only';
      d.innerHTML = `<canvas></canvas><div><div class="t">${s.role} · ${EL[s.el].name}</div><b>${s.name}</b><p>${s.desc}</p><p style="color:#8f826e;font-size:11px">${cost}${cd}${s.castT ? ` · ${s.castT}s cast` : ''} · ${how}</p></div>`; paintIcon(d.querySelector('canvas'), id);
      d.onclick = () => { if (!learned) return; const j = G.spellSlots.indexOf(id); if (j >= 0 && j !== bookSel - 1) G.spellSlots[j] = G.spellSlots[bookSel - 1]; G.spellSlots[bookSel - 1] = id; G.saveSlots(); paintSlots(); renderBook(); }; grid.appendChild(d); }
    const later = document.createElement('div'); later.className = 'later'; later.innerHTML = '<b class="cine">Not yet found</b><span>Greater spells: expensive finishers that cash in a setup. Found at altars and from bosses, later.</span>'; grid.appendChild(later);
    for (const id of SKILL_ORDER) { const s = SKILLS[id]; if (!s || id === 'rive') continue; const d = document.createElement('div'); d.className = 'sk locked'; d.style.setProperty('--c', EL[s.el].col);
      d.innerHTML = `<canvas></canvas><div><div class="t">Later · ${EL[s.el].name}</div><b>${s.name}</b><p>${s.desc}</p></div>`; paintIcon(d.querySelector('canvas'), id); grid.appendChild(d); }
  }
  /* ---------------- boss / target frame */
  const bossEl = $('#boss'), bossHp = $('#bossHp'), bossLag = $('#bossLag'), bossPo = $('#bossPoise'), bossPart = $('#bossPart'), tgtEl = $('#tgt'), tName = $('#tgtName'), tHp = $('#tgtHp'), tPo = $('#tgtPoise'), tSt = $('#tgtSt'), tWk = $('#tgtWk');
  const tBuild = { fire: $('#bFire'), cold: $('#bCold'), light: $('#bLight') };
  let shownHp = -1, shownMp = -1, lastTgt = null, wkKey = '';
  function target() { const now = G.time; if (G.lock && !G.lock.dead) return G.lock; if (G.hover && !G.hover.dead) return G.hover; if (G.lastTarget && !G.lastTarget.dead && now - G.lastTargetT < 4) return G.lastTarget; return null; }
  function update(dt, camera) {
    const P = G.P;
    const hk = Math.max(0, P.hp / P.maxHp), mk = Math.max(0, P.mana / P.maxMana);
    setBar(hpB, P.hp, P.maxHp, dt, Math.ceil(Math.max(0, P.hp)) + ' / ' + P.maxHp);
    setBar(mpB, P.mana, P.maxMana, dt, Math.floor(P.mana) + ' / ' + P.maxMana);
    setBar(stB, P.st.v, P.st.max, dt); updArc(dt, camera);
    // an ash cloud (the Ash Ascetic): your view closes in around you for a while
    if (G.ashT > 0) { G.ashT -= dt; V.set(P.x, P.y + 1, P.z).project(camera); const k = Math.min(1, G.ashT / 0.8, (6 - G.ashT) / 1.2 + 0.2);
      ashEl.style.setProperty('--ax', (V.x * 0.5 + 0.5) * 100 + '%'); ashEl.style.setProperty('--ay', (-V.y * 0.5 + 0.5) * 100 + '%'); ashEl.style.setProperty('--ar', Math.round(190 + (1 - k) * 500) + 'px'); }
    ashEl.classList.toggle('on', G.ashT > 0);
    if ((hk < 0.3) !== shownHp) { shownHp = hk < 0.3; hpB.el.classList.toggle('low', shownHp); }
    if (G.save) { const L = levelOf(G.save.attrs); xpI.style.width = Math.min(100, G.save.shards / levelCost(L) * 100) + '%'; lvl.textContent = 'Level ' + L; plvl.textContent = 'Level ' + L; }
    fHp.querySelector('.fn').textContent = P.flask.hp; fMp.querySelector('.fn').textContent = P.flask.mp; fHp.classList.toggle('empty', P.flask.hp <= 0); fMp.classList.toggle('empty', P.flask.mp <= 0);
    // stamina: the bar, and a lagging chunk that shows what the last action cost
    stB.el.classList.toggle('ex', P.st.ex > 0);
    $('#hurt').style.boxShadow = `inset 0 0 160px rgba(200,0,0,${Math.max(0, (0.35 - hk) * 2) * (0.6 + 0.4 * Math.sin(G.time * 6))})`;
    // cooldowns + mana
    for (let i = 1; i <= NSPELL; i++) { const id = G.spellSlots[i - 1], s = SPELLS[id], el = slotEls[i], cd = G.cds[id] || 0, tot = G.cdTot[id] || s?.cd || 1;
      el.querySelector('.cd').style.setProperty('--p', cd > 0 ? (cd / tot * 100) + '%' : '0%'); el.querySelector('.cdt').textContent = cd > 0.05 ? (cd < 1 ? cd.toFixed(1) : Math.ceil(cd)) : '';
      el.classList.toggle('nomana', !!s && s.cost > P.mana); el.classList.toggle('aim', !!P.aiming && P.aiming.slot === i || s?.guard && P.wardT != null && G.input.down[i]); }
    // groups: the controller's and touch's current group is lit; the diamond shows it
    const I = G.input; if (I.group !== shownGroup) paintSlots(); grpEls.forEach((w, g) => w.classList.toggle('on', (I.pad || I.touch) && g === I.group));
    pad.classList.toggle('on', I.pad); pad.classList.toggle('lt', I.padSpell);
    // the prompt (rest, gates) and Shards
    const pr = G.prompt, pt = pr ? `<kbd>${I.pad ? 'X' : I.touch ? '✋' : keyLabel(I.binds.interact)}</kbd> ${pr.text}` : ''; if (pt !== promptTxt) { promptTxt = pt; promptEl.innerHTML = pt; promptEl.classList.toggle('on', !!pr); }
    if (G.save && G.save.shards !== shownShards) { shownShards = G.save.shards; shardsEl.innerHTML = `<i></i>${shownShards}`; }
    touchBtns.forEach(b => { const id = slotId(G, b.slotOf()), cd = G.cds[id] || 0, tot = G.cdTot[id] || SPELLS[id]?.cd || 1; b.el.querySelector('.cd').style.setProperty('--p', cd > 0 ? (cd / tot * 100) + '%' : '0%'); });
    // numbers
    const w = innerWidth, h = innerHeight;
    for (let i = live.length - 1; i >= 0; i--) { const n = live[i]; n.t += dt; const k = n.t / n.life; if (k >= 1) { n.d.style.display = 'none'; pool.push(n.d); live.splice(i, 1); continue; }
      V.set(n.x, n.y + k * 1.2, n.z).project(camera); const sx = (V.x * 0.5 + 0.5) * w + n.vx * k, sy = (-V.y * 0.5 + 0.5) * h - (n.txt ? 0 : Math.sin(Math.min(1, k * 3) * Math.PI / 2) * 30);
      const sc = n.crit ? (k < 0.12 ? 1 + (0.12 - k) * 8 : 1) : (k < 0.1 ? 1.4 - k * 4 : 1), a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      n.d.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-50%) scale(${sc})`; n.d.style.opacity = a; }
    // enemy bars + riposte markers
    const seen = new Set();
    for (const e of G.enemies.list) { if (e.dead || e.boss || e.state === 'spawn' || e.state === 'sleep' && e.hp >= e.maxHp) continue; const stag = e.state === 'stagger'; if (!(e.hp < e.maxHp || e.elite || stag)) continue; seen.add(e);
      let b = bars.get(e); if (!b) { b = document.createElement('div'); b.className = 'ebar' + (e.elite ? ' elite' : ''); b.innerHTML = '<i></i><u></u><em>RIPOSTE</em>'; nums.appendChild(b); bars.set(e, b); }
      V.set(e.x, (e.y || 0) + e.M.h * e.scale + 0.45, e.z).project(camera); b.style.transform = `translate(${(V.x * 0.5 + 0.5) * w}px,${(-V.y * 0.5 + 0.5) * h}px)`; b.firstChild.style.width = Math.max(0, e.hp / e.maxHp * 100) + '%';
      b.children[1].style.width = Math.max(0, e.c.poise / e.T.foe.poise * 100) + '%'; b.classList.toggle('stag', stag); }
    for (const [e, b] of bars) if (!seen.has(e)) { b.remove(); bars.delete(e); }
    // boss
    const boss = G.enemies.list.find(e => e.boss && e.intro);
    if (boss) { bossEl.style.display = 'block'; $('#bossName').textContent = boss.T.name; const k = Math.max(0, boss.hp / boss.maxHp); bossHp.style.transform = `scaleX(${k})`; bossLag.style.transform = `scaleX(${k})`; const D = boss.T.def; bossPo.style.width = Math.max(0, (D && D.poiseK ? D.poiseK(boss) : D && D.legsK ? D.legsK(boss) : boss.c.poise / boss.T.foe.poise) * 100) + '%';
      const lp = G.lock && G.lock.part && G.lock.owner === boss ? G.lock : boss.lastPart && G.time - boss.lastPartT < 3 ? boss.lastPart : null;
      bossPart.textContent = lp ? (lp.pd.label || lp.pid) + (boss.B && boss.B.parts ? (() => { const ps = boss.B.parts.find(p => p.id === lp.pid); return ps && ps.hpMax ? ' · ' + Math.ceil(ps.hp / ps.hpMax * 100) + '%' : ''; })() : '') : ''; bossEl.classList.toggle('stag', boss.state === 'stagger'); bossEl.classList.toggle('p2', !!(boss.B && boss.B.phase === 2));
      if (boss.dead && !boss.barGone) { boss.barGone = true; setTimeout(() => (bossEl.style.display = 'none'), 1500); } }
    else bossEl.style.display = 'none';
    // the target frame: locked foe, else the one under the cursor, else the last one you hit
    const t = target();
    if (t && !t.boss) { tgtEl.style.display = 'block'; const c = t.c;
      if (t !== lastTgt) { lastTgt = t; tName.textContent = t.T.name + (t.elite ? ' · Elite' : ''); wkKey = null; }
      tgtEl.classList.toggle('locked', t === G.lock);
      tHp.style.width = Math.max(0, t.hp / t.maxHp * 100) + '%'; tPo.style.width = Math.max(0, c.poise / t.T.foe.poise * 100) + '%';
      for (const k in tBuild) tBuild[k].style.width = Math.min(100, c.build[k] / BUILD_MAX * 100) + '%';
      const st = []; if (c.rooted > 0) st.push('<s class="cold">Rooted</s>'); if (c.frostbite > 0) st.push('<s class="cold">Frostbite</s>'); if (c.burning > 0) st.push('<s class="fire">Burning</s>'); if (c.charged > 0) st.push('<s class="light">Charged</s>'); if (t.state === 'stagger') st.push('<s class="stag">Staggered</s>');
      const sts = st.join(''); if (tSt.innerHTML !== sts) tSt.innerHTML = sts;
      const key = [...c.known].join(); if (key !== wkKey) { wkKey = key; const F = t.T.foe; tWk.innerHTML = [...c.known].map(el => { const wv = F.weak?.[el], rv = F.resist?.[el]; return wv ? `<s style="color:${EL[el].num}">Weak: ${EL[el].name}</s>` : rv ? `<s style="color:#a89a88">Resists: ${EL[el].name}</s>` : ''; }).join(''); } }
    else { tgtEl.style.display = 'none'; lastTgt = null; }
  }
  paintSlots();
  return { update, num, toast, banner, paintSlots, openBook, closeBook,
    flashSlot: (i, bad) => { const el = slotEls[i]; if (!el) return; el.classList.remove('flash', 'bad'); void el.offsetWidth; el.classList.add(bad ? 'bad' : 'flash'); },
    get bookOpen() { return book.classList.contains('open'); } };
}
