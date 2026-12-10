// HUD: health / mana orbs, the skill bar (painted icons, cooldown sweeps), XP, boss and target bars, floating damage
// numbers, enemy health bars, toasts, banners, the skill book and the touch buttons.
import * as THREE from 'three';
import { SKILLS, SKILL_ORDER } from '../game/skills.js';
import { EL } from '../game/elements.js';
import { SLOT_KEYS } from '../engine/input.js';

const $ = s => document.querySelector(s);

/* ---------------------------------------------------------------- icons, painted on canvas */
export function paintIcon(cv, id) {
  const S = cv.width = cv.height = 128, g = cv.getContext('2d'), sk = SKILLS[id]; if (!sk) { g.fillStyle = '#0c0a0e'; g.fillRect(0, 0, S, S); return; }
  const [c1, c2, gl] = sk.icon;
  const bg = g.createRadialGradient(64, 54, 6, 64, 64, 90); bg.addColorStop(0, c2); bg.addColorStop(1, '#07060a'); g.fillStyle = bg; g.fillRect(0, 0, S, S);
  g.strokeStyle = c1; g.fillStyle = c1; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = c1; g.shadowBlur = 16;
  const P = (pts, w = 7, close = false, fill = false) => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); fill ? g.fill() : g.stroke(); };
  const arc = (x, y, r, a0, a1, w = 7) => { g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
  const glow = (x, y, r, a = 1) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.35, c1); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = c1; };
  switch (gl) {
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

export function createHUD(G) {
  const slotsEl = $('#slots'), slotEls = [];
  /* ---------------- skill bar */
  const mkSlot = (i, parent, key) => { const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = `<canvas></canvas><div class="cd"></div><div class="cdt"></div><span class="key">${key}</span>`; parent.appendChild(d); return d; };
  const order = [0, 1, 2, 3, 4, 5];
  order.forEach(i => { if (i === 2) { const s = document.createElement('div'); s.className = 'sep'; slotsEl.appendChild(s); } const d = mkSlot(i, slotsEl, SLOT_KEYS[i]); d.onclick = () => openBook(i); slotEls[i] = d; });
  { const s = document.createElement('div'); s.className = 'sep'; slotsEl.appendChild(s); const pot = mkSlot(7, slotsEl, 'Q'); pot.id = 'pot'; pot.querySelector('canvas').remove(); pot.insertAdjacentHTML('afterbegin', '<div style="position:absolute;inset:6px;border-radius:50% 50% 45% 45%;background:radial-gradient(circle at 40% 35%,#ff9a9a,#c41a24 45%,#4a0408)"></div><div id="potN" style="position:absolute;left:4px;top:2px;font:800 12px Inter;text-shadow:0 0 3px #000"></div>'); pot.onclick = () => G.drinkPotion(); }
  function paintSlots() { order.forEach(i => paintIcon(slotEls[i].querySelector('canvas'), G.slots[i])); touchBtns.forEach(b => paintIcon(b.el.querySelector('canvas'), G.slots[b.slot])); }

  /* ---------------- touch buttons (arc around the right thumb) */
  const tb = $('#tbtns'), touchBtns = [];
  const TPOS = [[148, 148, true], [70, 160], [80, 86], [150, 66], [6, 116], [20, 40]];
  TPOS.forEach(([x, y, big], slot) => { const d = document.createElement('div'); d.className = 'tb' + (big ? ' big' : ''); d.style.left = x + 'px'; d.style.top = y + 'px'; d.innerHTML = '<canvas></canvas><div class="cd"></div>'; tb.appendChild(d); G.input.bindTouchButton(d, slot); touchBtns.push({ el: d, slot }); });
  { const d = document.createElement('div'); d.className = 'tb'; d.style.cssText = 'left:-60px;top:176px;width:48px;height:48px;background:radial-gradient(circle at 40% 35%,#ff9a9a,#c41a24 45%,#4a0408)'; d.onpointerdown = e => { e.preventDefault(); G.drinkPotion(); }; tb.appendChild(d); }
  // jump and dash (dash goes along the stick, or the facing when the stick is idle)
  for (const [name, x, y, glyph] of [['dash', 100, 4, '»'], ['jump', -62, 100, '⤒']]) { const d = document.createElement('div'); d.className = 'tb act'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.textContent = glyph; tb.appendChild(d); G.input.bindTouchAction(d, name); }
  /* ---------------- dash charges (pips above the skill bar) */
  const pips = document.createElement('div'); pips.id = 'dashPips'; $('#bar').prepend(pips); let pipN = -1;
  function updPips() { const P = G.P, n = P.dashN, k = P.dashK; if (n !== pipN) { pips.innerHTML = '<i></i>'.repeat(P.dashMax); pipN = n; } [...pips.children].forEach((el, i) => { el.className = i < n ? 'on' : ''; el.style.setProperty('--f', i === n ? k : i < n ? 1 : 0); }); }

  /* ---------------- orbs, xp */
  const hpO = $('#hpOrb'), mpO = $('#mpOrb'), hpF = hpO.querySelector('.fill'), mpF = mpO.querySelector('.fill'), hpV = hpO.querySelector('.val'), mpV = mpO.querySelector('.val');
  const xpI = $('#xp i'), lvl = $('#lvl'), plvl = $('#plvl'), potN = () => $('#potN');
  /* ---------------- floating numbers */
  const nums = $('#nums'), pool = [], live = [];
  const V = new THREE.Vector3();
  function num(x, y, z, val, o = {}) {
    let d = pool.pop(); if (!d) { d = document.createElement('div'); nums.appendChild(d); }
    d.className = 'dn' + (o.crit ? ' crit' : '') + (o.txt ? ' txt' : '') + (o.heal ? ' heal' : ''); d.textContent = typeof val === 'number' ? (o.crit ? val + '!' : val) : val; d.style.color = o.col || '#fff'; d.style.display = '';
    if (o.small) d.style.fontSize = '13px'; else d.style.fontSize = '';
    live.push({ d, x: x + (Math.random() - 0.5) * 0.6, y, z: z + (Math.random() - 0.5) * 0.6, t: 0, life: o.txt ? 1.2 : o.crit ? 1.0 : 0.8, crit: o.crit, vx: (Math.random() - 0.5) * 40, txt: o.txt });
    if (live.length > 70) { const o2 = live.shift(); o2.d.style.display = 'none'; pool.push(o2.d); }
  }
  /* ---------------- enemy bars */
  const bars = new Map();
  /* ---------------- toasts / banner */
  function toast(title, text, col = '#c9a25a') { const d = document.createElement('div'); d.className = 'toast'; d.style.setProperty('--c', col); d.innerHTML = `<b>${title}</b><span>${text}</span>`; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 5200); }
  function banner(h, p) { const b = $('#banner'); b.querySelector('h1').textContent = h; b.querySelector('p').textContent = p || ''; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
  /* ---------------- skill book */
  const book = $('#book'), grid = $('#bookGrid'), bslots = $('#bookSlots'); let bookSel = 0;
  function openBook(slot = bookSel) { bookSel = slot; renderBook(); book.classList.add('open'); G.paused = true; }
  function closeBook() { book.classList.remove('open'); G.paused = false; }
  $('#bookClose').onclick = closeBook; $('#bookBtn').onclick = () => (book.classList.contains('open') ? closeBook() : openBook());
  book.addEventListener('pointerdown', e => { if (e.target === book) closeBook(); });
  function renderBook() {
    bslots.innerHTML = ''; order.forEach(i => { const d = document.createElement('div'); d.className = 'slot' + (i === bookSel ? ' sel' : ''); d.innerHTML = `<canvas></canvas><span class="key">${SLOT_KEYS[i]}</span>`; paintIcon(d.querySelector('canvas'), G.slots[i]); d.onclick = () => { bookSel = i; renderBook(); }; bslots.appendChild(d); });
    grid.innerHTML = '';
    for (const id of SKILL_ORDER) { const s = SKILLS[id], d = document.createElement('div'); d.className = 'sk' + (G.slots[bookSel] === id ? ' on' : ''); d.style.setProperty('--c', EL[s.el].col);
      const cost = s.drain ? `${s.drain} mana/s` : s.cost ? `${s.cost} mana` : 'no cost', cd = s.cd ? ` · ${s.cd}s cooldown` : '';
      d.innerHTML = `<canvas></canvas><div><div class="t">${s.tag}</div><b>${s.name}</b><p>${s.desc}</p><p style="color:#8f826e;font-size:11px">${cost}${cd}</p></div>`; paintIcon(d.querySelector('canvas'), id);
      d.onclick = () => { const j = G.slots.indexOf(id); if (j >= 0 && j !== bookSel) G.slots[j] = G.slots[bookSel]; G.slots[bookSel] = id; G.saveSlots(); paintSlots(); renderBook(); }; grid.appendChild(d); }
  }
  /* ---------------- boss / target */
  const bossEl = $('#boss'), bossHp = $('#bossHp'), bossLag = $('#bossLag'), tgtEl = $('#tgt');
  let shownHp = -1, shownMp = -1;
  function update(dt, camera) { updPips();
    const P = G.P;
    const hk = Math.max(0, P.hp / P.maxHp), mk = Math.max(0, P.mana / P.maxMana);
    if (Math.abs(hk - shownHp) > 0.001) { shownHp = hk; hpF.style.height = hk * 100 + '%'; hpV.textContent = Math.ceil(P.hp) + ' / ' + P.maxHp; hpO.classList.toggle('low', hk < 0.3); }
    if (Math.abs(mk - shownMp) > 0.001) { shownMp = mk; mpF.style.height = mk * 100 + '%'; mpV.textContent = Math.floor(P.mana) + ' / ' + P.maxMana; }
    xpI.style.width = (P.xp / P.xpNext * 100) + '%'; lvl.textContent = 'Level ' + P.level; plvl.textContent = 'Level ' + P.level; const pn = potN(); if (pn) pn.textContent = P.potions;
    $('#hurt').style.boxShadow = `inset 0 0 160px rgba(200,0,0,${Math.max(0, (0.35 - hk) * 2) * (0.6 + 0.4 * Math.sin(G.time * 6))})`;
    // cooldowns + mana
    order.forEach(i => { const id = G.slots[i], s = SKILLS[id], el = slotEls[i], cd = G.cds[id] || 0, tot = G.cdTot[id] || s?.cd || 1;
      el.querySelector('.cd').style.setProperty('--p', cd > 0 ? (cd / tot * 100) + '%' : '0%'); el.querySelector('.cdt').textContent = cd > 0.05 ? (cd < 1 ? cd.toFixed(1) : Math.ceil(cd)) : '';
      el.classList.toggle('nomana', !!s && (s.cost || 0) > P.mana); });
    touchBtns.forEach(b => { const id = G.slots[b.slot], cd = G.cds[id] || 0, tot = G.cdTot[id] || SKILLS[id]?.cd || 1; b.el.querySelector('.cd').style.setProperty('--p', cd > 0 ? (cd / tot * 100) + '%' : '0%'); });
    // numbers
    const w = innerWidth, h = innerHeight;
    for (let i = live.length - 1; i >= 0; i--) { const n = live[i]; n.t += dt; const k = n.t / n.life; if (k >= 1) { n.d.style.display = 'none'; pool.push(n.d); live.splice(i, 1); continue; }
      V.set(n.x, n.y + k * 1.2, n.z).project(camera); const sx = (V.x * 0.5 + 0.5) * w + n.vx * k, sy = (-V.y * 0.5 + 0.5) * h - (n.txt ? 0 : Math.sin(Math.min(1, k * 3) * Math.PI / 2) * 30);
      const sc = n.crit ? (k < 0.12 ? 1 + (0.12 - k) * 8 : 1) : (k < 0.1 ? 1.4 - k * 4 : 1), a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      n.d.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-50%) scale(${sc})`; n.d.style.opacity = a; }
    // enemy bars
    const seen = new Set();
    for (const e of G.enemies.list) { if (e.dead || e.boss || e.state === 'spawn' || e.state === 'sleep' && e.hp >= e.maxHp) continue; if (!(e.hp < e.maxHp || e.elite)) continue; seen.add(e);
      let b = bars.get(e); if (!b) { b = document.createElement('div'); b.className = 'ebar' + (e.elite ? ' elite' : ''); b.innerHTML = '<i></i>'; nums.appendChild(b); bars.set(e, b); }
      V.set(e.x, e.M.h * e.scale + 0.45, e.z).project(camera); b.style.transform = `translate(${(V.x * 0.5 + 0.5) * w}px,${(-V.y * 0.5 + 0.5) * h}px)`; b.firstChild.style.width = Math.max(0, e.hp / e.maxHp * 100) + '%'; }
    for (const [e, b] of bars) if (!seen.has(e)) { b.remove(); bars.delete(e); }
    // boss
    const boss = G.enemies.list.find(e => e.boss && e.intro);
    if (boss) { bossEl.style.display = 'block'; $('#bossName').textContent = boss.T.name; const k = Math.max(0, boss.hp / boss.maxHp); bossHp.style.transform = `scaleX(${k})`; bossLag.style.transform = `scaleX(${k})`; if (boss.dead && !boss.barGone) { boss.barGone = true; setTimeout(() => (bossEl.style.display = 'none'), 1500); } }
    // target under the cursor
    const t = G.hover; if (t && !t.dead && !t.boss) { tgtEl.style.display = 'block'; $('#tgtName').textContent = t.T.name + (t.elite ? ' (Elite)' : ''); $('#tgtHp').style.width = Math.max(0, t.hp / t.maxHp * 100) + '%'; } else tgtEl.style.display = 'none';
  }
  paintSlots();
  return { update, num, toast, banner, paintSlots, openBook, closeBook, flashSlot: i => { const el = slotEls[i]; if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }, get bookOpen() { return book.classList.contains('open'); } };
}
