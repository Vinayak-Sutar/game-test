// Skill slots UI.
//  · Bar (mouse/keyboard): four slots above the element bar with cooldown sweeps and key labels (R F C X); click casts.
//  · Gamepad: the bar turns into a diamond at the bottom right (X left, Y top, B right, A bottom), lit while LT is held.
//  · Touch: four buttons arced around Strike. Tap = cast (auto-aim), drag = aim with the ground indicator, drag back onto
//    the button and let go = cancel.
//  · Skills panel (Skills button / K): pick a slot, then a skill (swaps if it is already equipped elsewhere).
import { SKILLS, SKILL_ORDER } from '../actors/skills.js';

export const ICONS = {
  quake: '<path d="M12 2v10"/><path d="M9 5h6"/><path d="M10.5 12h3L12 15z"/><path d="M3 20c3-1.6 6-2.2 9-2.2s6 .6 9 2.2"/><path d="M5.5 16 3 13.5M18.5 16 21 13.5M8 14.5 6.8 11.8M16 14.5l1.2-2.7"/>',
  wave: '<path d="M5 3.5c7.5 1.2 12.5 6.6 13 16.5 1.6-8-2-15.2-13-16.5z"/><path d="M3 10h4M2.5 14h4.5M4 18h4"/>',
  spin: '<path d="M12 12.5a1.6 1.6 0 1 0 1.6-1.6"/><path d="M13.6 10.9A4 4 0 1 0 16 15"/><path d="M16 15a7 7 0 1 1-1.5-9.6"/><path d="M14.5 5.4 17 3.5M14.5 5.4l3 .6"/>',
  fang: '<path d="M5 21C6 13 9.5 7 18 3"/><path d="M14 2.8 18 3l-.4 4"/><path d="M4 15h3M6.5 10.5h3"/>',
  lunge: '<path d="M3 12h12"/><path d="M15 9.5 21 12l-6 2.5z"/><path d="M5 12V10M5 12v2"/><path d="M2.5 7.5h7M2.5 16.5h7"/>',
  cuts: '<path d="M5 3l14 18M19 3 5 21M3 9.5l18 5M3 14.5l18-5"/><circle cx="12" cy="12" r="1.6"/>',
  brand: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="6.6" stroke-dasharray="2 2.2"/><path d="M13.2 5.5 9.5 12.6h3.4l-1.6 5.9 4.4-8.1h-3.5z"/>',
  vow: '<path d="M12 2.8 19 5.6v5.2c0 5-3 8.2-7 10.2-4-2-7-5.2-7-10.2V5.6z"/><path d="M12 6.5v9.5M9.6 8.8h4.8"/>',
};
const svg = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] || ''}</svg>`;
const KEYS = ['R', 'F', 'C', 'X'], PAD = ['X', 'Y', 'B', 'A'];
const ACCENT = { quake: '#e8b46a', wave: '#9fd8ff', spin: '#b6f0c0', fang: '#ffcf7a', lunge: '#ffe9a8', cuts: '#f2b8ff', brand: '#a8c8ff', vow: '#f0dcb0' };

export function createSkillBar({ hud, touch, input, skills, onCast, onPanel, settings }) {
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const bar = mk('div'); bar.id = 'skillbar'; hud.appendChild(bar);
  const cells = [0, 1, 2, 3].map(i => { const d = mk('button', 'sk frame', '<i class="ic"></i><div class="cd"></div><b class="t"></b><kbd></kbd>'); d.dataset.i = i; d.addEventListener('click', () => onCast(i)); bar.appendChild(d); return d; });
  const tbtn = [0, 1, 2, 3].map(i => { const b = mk('button', 'skT frame', '<i class="ic"></i><div class="cd"></div><b class="t"></b>'); b.id = 'skT' + i; touch.appendChild(b); return b; });
  const shown = [null, null, null, null], wasCd = [0, 0, 0, 0];

  /* ---------- touch: tap / drag to aim / drag back to cancel ---------- */
  let drag = null; const queue = [];
  tbtn.forEach((b, i) => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (drag) return; input.setTouch(true); const r = b.getBoundingClientRect(), [cx, cy] = input.toApp(r.left + r.width / 2, r.top + r.height / 2);
      drag = { i, id: e.pointerId, cx, cy, x: 0, y: 0, m: 0, aiming: false }; try { b.setPointerCapture(e.pointerId); } catch (_) {} });
    b.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const [x, y] = input.toApp(e.clientX, e.clientY), dx = x - drag.cx, dy = y - drag.cy, d = Math.hypot(dx, dy);
      drag.m = d; if (d > 26) { drag.aiming = true; drag.x = dx / d; drag.y = dy / d; } b.classList.toggle('aim', drag.aiming && d > 26); });
    const up = e => { if (!drag || e.pointerId !== drag.id) return; const D = drag; drag = null; b.classList.remove('aim');
      if (D.aiming && D.m < 22) return;   // dragged back onto the button: cancelled
      queue.push({ slot: D.i, vec: D.aiming ? { x: D.x, y: D.y } : null }); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) { drag = null; b.classList.remove('aim'); } });
  });

  /* ---------- panel ---------- */
  const panel = mk('div', 'frame'); panel.id = 'skillPanel'; panel.hidden = true; hud.appendChild(panel);
  let sel = 0;
  function render() {
    const pad = !!input.gp && !input.touch, lab = i => (input.touch ? 'Touch ' + (i + 1) : pad ? 'LT + ' + PAD[i] : KEYS[i]);
    panel.innerHTML = `<button class="x" aria-label="Close">✕</button><h3>Weapon skills</h3>
      <p class="hint">Pick a slot, then a skill. Skills take the colour and element you have selected (1–4 / D-pad).</p>
      <div class="pslots">${skills.slots.map((id, i) => `<button class="ps${i === sel ? ' on' : ''}" data-i="${i}" style="--c:${ACCENT[id]}"><i class="ic">${svg(id)}</i><span><b>${SKILLS[id].name}</b><small>${lab(i)}</small></span></button>`).join('')}</div>
      <div class="scards">${SKILL_ORDER.map(id => { const k = skills.slots.indexOf(id); return `<button class="scard${k >= 0 ? ' eq' : ''}" data-id="${id}" style="--c:${ACCENT[id]}"><i class="ic">${svg(id)}</i><span><b>${SKILLS[id].name}</b><em>${SKILLS[id].cd} s</em>${k >= 0 ? `<u>${lab(k)}</u>` : ''}<small>${SKILLS[id].desc}</small></span></button>`; }).join('')}</div>
      <div class="pfoot"><label><input type="checkbox" class="nocd"${settings.skillNoCd ? ' checked' : ''}> Practice: no cooldowns</label><small>PC: R F C X · Gamepad: hold LT + X Y B A · Touch: tap a skill button, or drag it to aim</small></div>`;
  }
  panel.addEventListener('click', e => {
    const t = e.target.closest('button,input'); if (!t) return;
    if (t.classList.contains('x')) { toggle(false); return; }
    if (t.classList.contains('ps')) { sel = +t.dataset.i; render(); return; }
    if (t.classList.contains('scard')) { skills.setSlot(sel, t.dataset.id); sel = (sel + 1) % 4; render(); refresh(); return; }
    if (t.classList.contains('nocd')) { settings.skillNoCd = t.checked; settings.save && settings.save(); if (t.checked) skills.resetCd(); }
  });
  panel.addEventListener('pointerdown', e => e.stopPropagation());
  function toggle(on = panel.hidden) { panel.hidden = !on; if (on) render(); onPanel && onPanel(on); }

  function refresh() { for (let i = 0; i < 4; i++) shown[i] = null; }
  const pulse = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  function update(armed) {
    const pad = !!input.gp && !input.touch;
    bar.classList.toggle('pad', pad); bar.classList.toggle('armed', !!armed);
    for (let i = 0; i < 4; i++) {
      const id = skills.slots[i], c = cells[i], b = tbtn[i];
      if (shown[i] !== id + pad) { shown[i] = id + pad; for (const el of [c, b]) { el.style.setProperty('--c', ACCENT[id]); el.querySelector('.ic').innerHTML = svg(id); el.title = SKILLS[id].name; } c.querySelector('kbd').textContent = pad ? PAD[i] : KEYS[i]; }
      const f = skills.frac(id), left = skills.cd[id];
      const bg = f > 0 ? `conic-gradient(rgba(8,6,10,.72) ${(f * 360).toFixed(1)}deg, rgba(8,6,10,.12) 0)` : 'none', txt = left > 0.05 ? (left >= 1 ? Math.ceil(left) : left.toFixed(1)) : '';
      for (const el of [c, b]) { const cd = el.querySelector('.cd'); if (cd.style.background !== bg) cd.style.background = bg; const t = el.querySelector('.t'); if (t.textContent !== String(txt)) t.textContent = txt; el.classList.toggle('cool', f > 0); }
      if (wasCd[i] > 0 && left <= 0) { pulse(c, 'ready'); pulse(b, 'ready'); }
      wasCd[i] = left;
    }
  }
  return {
    update, toggle, refresh, render, get open() { return !panel.hidden; },
    take: () => queue.shift() || null,
    aiming: () => (drag && drag.aiming && drag.m >= 22 ? { slot: drag.i, vec: { x: drag.x, y: drag.y } } : null),
    deny: i => { pulse(cells[i], 'deny'); pulse(tbtn[i], 'deny'); },
    fired: i => { pulse(cells[i], 'fire'); pulse(tbtn[i], 'fire'); },
  };
}
