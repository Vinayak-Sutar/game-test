// Quick slots UI: 4 skills + 4 spells on two pages of the same four buttons.
//  · Bar (mouse/keyboard): four slots above the element bar (R F C X by default). Tap Z to flip the bar to the spell page;
//    1 2 3 4 cast the spells whatever the page (keys: core/keys.js, rebindable).
//  · Gamepad: a diamond at the bottom right (X left, Y top, B right, A bottom): LT held = skills, LB held = spells.
//  · Touch: four buttons arced around Strike plus a page button. Tap a slot = cast (auto-aim), drag = aim with the ground
//    indicator, drag back onto the button and let go = cancel. Tap the page button = flip skills ⇄ spells; hold it and
//    drag = the wheel. (A touch cast fires on release, so charges and channels run for a set time.)
// Slot refs (actors/skills.js): 0–3 skill page, 4–7 spell page, 8–15 the wheel.
import { ABILITIES } from '../actors/skills.js';
import { SCHOOLS } from '../logic/spells.js';

export const ICONS = {
  // sword skills
  quake: '<path d="M12 2v10"/><path d="M9 5h6"/><path d="M10.5 12h3L12 15z"/><path d="M3 20c3-1.6 6-2.2 9-2.2s6 .6 9 2.2"/><path d="M5.5 16 3 13.5M18.5 16 21 13.5M8 14.5 6.8 11.8M16 14.5l1.2-2.7"/>',
  wave: '<path d="M5 3.5c7.5 1.2 12.5 6.6 13 16.5 1.6-8-2-15.2-13-16.5z"/><path d="M3 10h4M2.5 14h4.5M4 18h4"/>',
  spin: '<path d="M12 12.5a1.6 1.6 0 1 0 1.6-1.6"/><path d="M13.6 10.9A4 4 0 1 0 16 15"/><path d="M16 15a7 7 0 1 1-1.5-9.6"/><path d="M14.5 5.4 17 3.5M14.5 5.4l3 .6"/>',
  fang: '<path d="M5 21C6 13 9.5 7 18 3"/><path d="M14 2.8 18 3l-.4 4"/><path d="M4 15h3M6.5 10.5h3"/>',
  lunge: '<path d="M3 12h12"/><path d="M15 9.5 21 12l-6 2.5z"/><path d="M5 12V10M5 12v2"/><path d="M2.5 7.5h7M2.5 16.5h7"/>',
  cuts: '<path d="M5 3l14 18M19 3 5 21M3 9.5l18 5M3 14.5l18-5"/><circle cx="12" cy="12" r="1.6"/>',
  brand: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="6.6" stroke-dasharray="2 2.2"/><path d="M13.2 5.5 9.5 12.6h3.4l-1.6 5.9 4.4-8.1h-3.5z"/>',
  vow: '<path d="M12 2.8 19 5.6v5.2c0 5-3 8.2-7 10.2-4-2-7-5.2-7-10.2V5.6z"/><path d="M12 6.5v9.5M9.6 8.8h4.8"/>',
  leap: '<path d="M3 20c3-9 8-14 14-15"/><path d="M14 3.5 17.5 5l-1.5 3.5"/><path d="M15 21l5-9"/><path d="M12.5 21h9"/>',
  gale: '<path d="M2.5 12h13"/><path d="M15.5 9 21 12l-5.5 3z"/><path d="M4 7.5c2-1.5 4-1.5 6 0M4 16.5c2 1.5 4 1.5 6 0"/><circle cx="4" cy="12" r="1.2"/>',
  sunder: '<path d="M12 2.5v11"/><path d="M8.5 5.5h7"/><path d="M10 13.5h4L12 17z"/><path d="M5 21.5 9 18l3 2.5 3-2.5 4 3.5"/><path d="M3 15l2.5 1M21 15l-2.5 1"/>',
  rain: '<path d="M6 3v8M11 2v9M16 3v8M8.5 9v7M13.5 9v7M18.5 10v6"/><path d="M4.5 9.5 6 11.5l1.5-2M14.5 9.5l1.5 2 1.5-2M7 14.5l1.5 2 1.5-2M12 14.5l1.5 2 1.5-2"/><path d="M3 21h18"/>',
  tri: '<path d="M3 12h14M4 6.5 17 3.5M4 17.5 17 20.5"/><path d="M15.5 9.8 19 12l-3.5 2.2M15 1.8l3.5 1.4L16 6M15 22.2l3.5-1.4L16 18"/>',
  pin: '<path d="M4 4l11 11"/><path d="M15 15l3.5.5-1-3.5"/><path d="M3 21h18"/><path d="M8 21c0-2 2-3 2-5M16 21c0-2-1.5-2.5-1.5-4"/><path d="M4 4l1 3M4 4l3 1"/>',
  hook: '<path d="M4 20 15 9"/><path d="M15 9c2-2 4-1 4 1s-2 3-3.5 2"/><path d="M12 3.5v3M10.5 5h3"/><circle cx="18" cy="17" r="2"/><path d="M18 15v-2.5"/>',
  // spells
  cinder: '<circle cx="15.5" cy="8.5" r="4.5"/><path d="M12 12 4 20M13.5 13.5 8.5 20M10.5 10.5 3.5 15.5"/>',
  lash: '<path d="M4 20c1.5-7 6-11.5 16-12.5"/><path d="M20 7.5c-2.5 3-6.5 4.5-11 4"/><path d="M5 5l2 2M2.5 9.5h3"/>',
  breath: '<path d="M2.5 12h4"/><path d="M7.5 12 21 5M7.5 12 21 19M7.5 12H21"/><path d="M14 8.6v6.8"/>',
  sun: '<circle cx="12" cy="9.5" r="5"/><path d="M12 1.8v1.8M3.6 9.5H1.8M22.2 9.5h-1.8M5.8 3.6l1.3 1.3M18.2 3.6l-1.3 1.3"/><path d="M4.5 21c2-2 4.6-3 7.5-3s5.5 1 7.5 3"/>',
  pyre: '<path d="M3 20h18"/><path d="M6 20c-1-3 1-5 1-7 1 2 2 3 1 7M12 20c-1.5-4 1-7 1-10 1.5 3 2.5 6 1 10M18 20c-1-3 1-5 1-7 1 2 2 3 1 7"/>',
  kindle: '<path d="M12 21.5c-4 0-6.2-3-6.2-6.2 0-4.2 4.2-6.2 3.2-11.3 3 2 4.2 4.4 4.2 6.4 1-1 1.5-2 1.5-3.6 2.3 2.4 3.5 5.4 3.5 8.5 0 3.2-2.2 6.2-6.2 6.2z"/><path d="M12 18.5a2 2 0 0 1-2-2c0-1.5 2-2.5 2-4.5 1 1.3 2 2.6 2 4.5a2 2 0 0 1-2 2z"/>',
  shards: '<path d="M3 21 13 8M8.5 22 17 10.5M14 22.5l6-9"/><path d="M13 8l1.6-4.8L17.8 7zM17 10.5l2.4-3.8 1.9 3zM20 13.5l2.5-2.4"/>',
  spire: '<path d="M12 2l4 6v10l-4 4-4-4V8z"/><path d="M12 2v20M8 8l4 2 4-2"/><path d="M3 21.5h3.5M17.5 21.5H21"/>',
  mist: '<path d="M3 7.5c3-2 5 2 8 0s5-2 8 0M3 12.5c3-2 5 2 8 0s5-2 8 0M5 17.5c3-2 5 2 8 0s4-1 6 0"/>',
  hold: '<path d="M12 2l8.5 4.7v10.6L12 22l-8.5-4.7V6.7z"/><path d="M12 12v10M12 12l8.5-5.3M12 12 3.5 6.7"/>',
  ward: '<circle cx="12" cy="12" r="9.5"/><path d="M12 5.5v13M6.4 8.8l11.2 6.4M6.4 15.2l11.2-6.4"/><path d="M10.5 6.5 12 8l1.5-1.5M10.5 17.5 12 16l1.5 1.5"/>',
  well: '<path d="M12 12a1.5 1.5 0 1 1 1.5-1.5M13.5 10.5A3.5 3.5 0 1 0 15.6 14M15.6 14A6.5 6.5 0 1 1 18.4 6.7"/><circle cx="12" cy="12" r="10.2" stroke-dasharray="2 3"/>',
  lift: '<path d="M12 3.5v9.5M8.5 7 12 3.5 15.5 7"/><circle cx="12" cy="16" r="2"/><path d="M4 21.5h16"/><path d="M5.5 18.5h2M16.5 18.5h2"/>',
  down: '<path d="M12 2.5v12M7.8 10.5 12 14.8l4.2-4.3"/><path d="M3.5 20.5h17M7 18.5 4.8 16.3M17 18.5l2.2-2.2"/>',
  orbit: '<circle cx="12" cy="12" r="2.6"/><ellipse cx="12" cy="12" rx="10" ry="4.6"/><circle cx="20.4" cy="9.6" r="1.6"/><circle cx="4.2" cy="14.6" r="1.6"/><circle cx="13.5" cy="16.5" r="1.2"/>',
  grasp: '<path d="M3 20.5h18"/><path d="M8 20.5c0-5-3-6-3-10.5M12 20.5c0-6 2-8 1-14.5M16 20.5c0-4 3-6 3-9.5"/><path d="M5 10c1 0 2-1 2-2M13 6c-1 0-2 1-2 2M19 11c-1 0-2-1-2-2"/>',
  thorns: '<path d="M2 20.5h20"/><path d="M3.5 20.5 6 13.5l2.5 7M9 20.5l3-10 3 10M15.5 20.5l2.5-7.5 2.5 7.5"/>',
  bloom: '<circle cx="8.8" cy="11" r="4"/><circle cx="15.2" cy="10" r="4.6"/><circle cx="12" cy="15" r="4"/><path d="M5.5 20.5h.01M12 22h.01M18.5 20.5h.01"/>',
  spear: '<path d="M3 21 16.5 7.5"/><path d="M13.6 4.6 20.2 3.8l-.8 6.6z"/><path d="M5 15.5 3 13.5M8.5 19l2 2"/>',
  arc: '<circle cx="4" cy="5.5" r="1.9"/><circle cx="20" cy="18.5" r="1.9"/><circle cx="18.5" cy="5" r="1.4"/><path d="M5.8 6.6 11.5 9l-2.6 4.2 7.4 1.2-1.6 2.6 3.5.6M16.9 6l-4.6 2.6"/>',
  mend: '<path d="M12 6v12M6 12h12"/><circle cx="12" cy="12" r="9.5" stroke-dasharray="3 2.2"/>',
};
export const svg = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] || ''}</svg>`;
const SKILL_COL = { quake: '#e8b46a', wave: '#9fd8ff', spin: '#b6f0c0', fang: '#ffcf7a', lunge: '#ffe9a8', cuts: '#f2b8ff', brand: '#a8c8ff', vow: '#f0dcb0', leap: '#ffc98a', gale: '#c8f5e8', sunder: '#ff9f7a', rain: '#d8e8a0', tri: '#e8d8a8', pin: '#c8955a', hook: '#c9a8ff' };
export const accent = id => (ABILITIES[id] && ABILITIES[id].type === 'spell' ? SCHOOLS[ABILITIES[id].school].col : SKILL_COL[id] || '#e8c88a');
export const KEYS = ['R', 'F', 'C', 'X'], PAD = ['X', 'Y', 'B', 'A'];

export function createSkillBar({ hud, touch, input, skills, onCast, onWheel }) {
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const bar = mk('div'); bar.id = 'skillbar'; hud.appendChild(bar);
  const tab = mk('div', 'pg', '<b>Skills</b><kbd>Z</kbd>'); bar.appendChild(tab);
  let page = 0, touchPage = 0;
  const cells = [0, 1, 2, 3].map(i => { const d = mk('button', 'sk frame', '<i class="ic"></i><div class="cd"></div><b class="t"></b><s class="ec"></s><kbd></kbd>'); d.dataset.i = i; d.addEventListener('click', () => onCast(i + page * 4)); bar.appendChild(d); return d; });
  const tbtn = [0, 1, 2, 3].map(i => { const b = mk('button', 'skT frame', '<i class="ic"></i><div class="cd"></div><b class="t"></b><s class="ec"></s>'); b.id = 'skT' + i; touch.appendChild(b); return b; });
  const pgB = mk('button', 'frame', '<i class="a">Sk</i><i class="b">Sp</i>'); pgB.id = 'skPage'; pgB.title = 'Tap: skills ⇄ spells · hold and drag: the wheel'; touch.appendChild(pgB);
  const shown = [null, null, null, null], wasCd = [0, 0, 0, 0];

  /* ---------- touch: tap / drag to aim / drag back to cancel ---------- */
  let drag = null; const queue = [];
  tbtn.forEach((b, i) => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (drag) return; input.setTouch(true); const r = b.getBoundingClientRect(), [cx, cy] = input.toApp(r.left + r.width / 2, r.top + r.height / 2);
      drag = { i, ref: i + touchPage * 4, id: e.pointerId, cx, cy, x: 0, y: 0, m: 0, aiming: false }; try { b.setPointerCapture(e.pointerId); } catch (_) {} });
    b.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const [x, y] = input.toApp(e.clientX, e.clientY), dx = x - drag.cx, dy = y - drag.cy, d = Math.hypot(dx, dy);
      drag.m = d; if (d > 26) { drag.aiming = true; drag.x = dx / d; drag.y = dy / d; } b.classList.toggle('aim', drag.aiming && d > 26); });
    const up = e => { if (!drag || e.pointerId !== drag.id) return; const D = drag; drag = null; b.classList.remove('aim');
      if (D.aiming && D.m < 22) return;   // dragged back onto the button: cancelled
      queue.push({ slot: D.ref, vec: D.aiming ? { x: D.x, y: D.y } : null }); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) { drag = null; b.classList.remove('aim'); } });
  });
  // the page button: tap flips the page, hold + drag opens the wheel (a flick from the button)
  let pid = null, po = [0, 0], pt = 0, pMoved = false;
  pgB.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (pid !== null) return; input.setTouch(true); pid = e.pointerId; try { pgB.setPointerCapture(pid); } catch (_) {} po = input.toApp(e.clientX, e.clientY); pt = performance.now(); pMoved = false;
    const r = pgB.getBoundingClientRect(); onWheel && onWheel('start', input.toApp(r.left + r.width / 2, r.top + r.height / 2)); });
  pgB.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const q = input.toApp(e.clientX, e.clientY), dx = q[0] - po[0], dy = q[1] - po[1]; if (Math.hypot(dx, dy) > 12) pMoved = true; onWheel && onWheel('move', [dx, dy]); });
  const pend = (e, cancel) => { if (e.pointerId !== pid) return; pid = null; const r = onWheel ? onWheel(cancel || !pMoved ? 'cancel' : 'end') : null;
    if (!cancel && !pMoved && performance.now() - pt < 350 && !(r && r.pick >= 0)) { touchPage = 1 - touchPage; refresh(); } };
  pgB.addEventListener('pointerup', e => pend(e, false)); pgB.addEventListener('pointercancel', e => pend(e, true));

  function refresh() { for (let i = 0; i < 4; i++) shown[i] = null; }
  const pulse = (el, c) => { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  // st: { page (0 skills / 1 spells: keyboard Z, pad LB), armed (a pad trigger held), keys: the four slot key names, pageKey }
  function update(st = {}) {
    const pad = !!input.gp && !input.touch; page = input.touch ? touchPage : st.page || 0;
    bar.classList.toggle('pad', pad); bar.classList.toggle('armed', !!st.armed); bar.classList.toggle('spells', page === 1); touch.classList.toggle('spellPage', touchPage === 1);
    const kk = st.keys && st.keys.length ? st.keys : KEYS, tl = page ? 'Spells' : 'Skills', tk = pad ? (page ? 'LB' : 'LT') : (st.pageKey || 'Z') + ' ⇄'; if (tab.dataset.k !== tl + tk) { tab.dataset.k = tl + tk; tab.querySelector('b').textContent = tl; tab.querySelector('kbd').textContent = tk; }
    for (let i = 0; i < 4; i++) {
      const id = skills.refId(i + page * 4), A = ABILITIES[id], c = cells[i], b = tbtn[i], key = id + pad + page + kk[i];
      if (shown[i] !== key) { shown[i] = key; for (const el of [c, b]) { el.style.setProperty('--c', accent(id)); el.querySelector('.ic').innerHTML = svg(id); el.title = A ? A.name : ''; el.querySelector('.ec').textContent = A && A.type === 'spell' ? A.cost : ''; } c.querySelector('kbd').textContent = pad ? PAD[i] : kk[i]; }
      const f = skills.frac(id), left = skills.cd[id], low = !!(A && A.type === 'spell' && !skills.ess.can(A.cost));
      const bg = f > 0 ? `conic-gradient(rgba(8,6,10,.72) ${(f * 360).toFixed(1)}deg, rgba(8,6,10,.12) 0)` : 'none', txt = left > 0.05 ? (left >= 1 ? Math.ceil(left) : left.toFixed(1)) : '';
      for (const el of [c, b]) { const cd = el.querySelector('.cd'); if (cd.style.background !== bg) cd.style.background = bg; const t = el.querySelector('.t'); if (t.textContent !== String(txt)) t.textContent = txt; el.classList.toggle('cool', f > 0); el.classList.toggle('low', low); }
      if (wasCd[i] > 0 && left <= 0) { pulse(c, 'ready'); pulse(b, 'ready'); }
      wasCd[i] = left;
    }
  }
  const cellFor = r => (r < 8 && Math.floor(r / 4) === page ? r % 4 : -1);
  return {
    update, refresh, get page() { return page; },
    take: () => queue.shift() || null,
    aiming: () => (drag && drag.aiming && drag.m >= 22 ? { slot: drag.ref, vec: { x: drag.x, y: drag.y } } : null),
    deny: r => { const i = cellFor(r); if (i >= 0) { pulse(cells[i], 'deny'); pulse(tbtn[i], 'deny'); } },
    fired: r => { const i = cellFor(r); if (i >= 0) { pulse(cells[i], 'fire'); pulse(tbtn[i], 'fire'); } },
  };
}
