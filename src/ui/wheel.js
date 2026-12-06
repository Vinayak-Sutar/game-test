// The ability wheel: up to 8 more skills or spells beyond the quick slots (the loadout's `wheel`).
// Open: PC hold G and flick the mouse · gamepad hold LB and push the right stick · touch hold the page button and drag.
// Let go on a sector = cast it; a quick tap of G (or LB on a pad) recasts the last wheel pick. Time slows while it is open.
// Selection maths: logic/tools.js (createFlick / sectorFor / sectorAngle), the same as the tool ring.
import { sectorAngle } from '../logic/tools.js';
import { ABILITIES } from '../actors/skills.js';
import { ICONS, accent } from './skillbar.js';
import { WHEEL_N } from '../logic/loadout.js';

export function createWheel(hud, { flick, skills }) {
  const n = WHEEL_N, R0 = 56, R1 = 128, C = 140;
  const wedge = (i, r0, r1, frac = 1) => {
    const a0 = sectorAngle(i, n) - Math.PI / n, a1 = a0 + (2 * Math.PI / n) * frac, pt = (a, r) => `${(C + Math.sin(a) * r).toFixed(1)},${(C - Math.cos(a) * r).toFixed(1)}`, big = (a1 - a0) > Math.PI ? 1 : 0;
    return `M${pt(a0, r0)} L${pt(a0, r1)} A${r1},${r1} 0 ${big} 1 ${pt(a1, r1)} L${pt(a1, r0)} A${r0},${r0} 0 ${big} 0 ${pt(a0, r0)} Z`;
  };
  const el = document.createElement('div'); el.id = 'abWheel'; el.hidden = true;
  el.innerHTML = `<svg viewBox="0 0 280 280" width="280" height="280">${Array.from({ length: n }, (_, i) => { const a = sectorAngle(i, n), x = C + Math.sin(a) * 92 - 14, y = C - Math.cos(a) * 92 - 14;
    return `<path class="sec" data-i="${i}" d="${wedge(i, R0, R1)}"/><path class="cdw" data-i="${i}" d=""/><svg class="ic" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></svg>`; }).join('')}
    <circle cx="${C}" cy="${C}" r="50" class="mid"/><text x="${C}" y="${C - 4}" class="nm"></text><text x="${C}" y="${C + 13}" class="kd"></text></svg>`;
  hud.appendChild(el);
  const secs = [...el.querySelectorAll('.sec')], cds = [...el.querySelectorAll('.cdw')], ics = [...el.querySelectorAll('svg.ic')], nm = el.querySelector('.nm'), kd = el.querySelector('.kd');
  const shown = [];
  return {
    // st: { center: [x, y] (app px), W, H, last: wheel index of the last pick }
    render(st) {
      const vis = flick.visible; if (el.hidden === vis) el.hidden = !vis; if (!vis) return;
      const x = Math.max(142, Math.min(st.W - 142, st.center[0])), y = Math.max(142, Math.min(st.H - 142, st.center[1]));
      el.style.left = x + 'px'; el.style.top = y + 'px';
      const W = skills.loadout.wheel, sel = flick.sel;
      for (let i = 0; i < n; i++) {
        const id = W[i];
        if (shown[i] !== id) { shown[i] = id; ics[i].innerHTML = id ? ICONS[id] || '' : '<path d="M8 12h8" opacity=".35"/>'; secs[i].style.setProperty('--c', id ? accent(id) : '#6a6070'); ics[i].style.color = id ? accent(id) : '#6a6070'; }
        secs[i].classList.toggle('on', i === sel); secs[i].classList.toggle('last', i === st.last); secs[i].classList.toggle('empty', !id);
        const A = id && ABILITIES[id], fr = id ? skills.frac(id) : 0; cds[i].setAttribute('d', fr > 0 ? wedge(i, R0, R1, fr) : '');
        secs[i].classList.toggle('low', !!(A && A.type === 'spell' && !skills.ess.can(A.cost)));
      }
      const id = sel >= 0 ? W[sel] : st.last >= 0 ? W[st.last] : null, A = id && ABILITIES[id];
      nm.textContent = A ? A.name : sel >= 0 ? 'Empty' : 'Ability wheel';
      kd.textContent = A ? (skills.cd[id] > 0.05 ? `${skills.cd[id].toFixed(1)} s` : A.type === 'spell' ? `${A.cost} essence` : 'skill') : sel >= 0 ? 'assign in Grimoire (K)' : 'flick to pick';
    },
  };
}
