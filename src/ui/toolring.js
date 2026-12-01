// The real-time tool ring (selection maths in logic/tools.js) and the HUD tool slot.
// PC: hold E, flick toward a tool, let go (tap E = previous tool); F uses it. Gamepad: hold LB + right stick; tap LB =
// previous; Y uses. Touch: the tool slot is the button — tap = use, hold and drag = pick. The game never pauses.
import { TOOLS, TOOL_ORDER, sectorAngle } from '../logic/tools.js';

const LABEL = { ember: 'Pot', frost: 'Bell', spore: 'Pouch', seed: 'Seed', root: 'Snare', hook: 'Hook', ward: 'Ward', rang: 'Rang', pillar: 'Pillar' };
export function createToolRing(hud, { flick, toApp, onPick, onUse }) {
  const n = TOOL_ORDER.length, R0 = 52, R1 = 116, C = 130;
  const wedge = (i, r0, r1, frac = 1) => {
    const a0 = sectorAngle(i, n) - Math.PI / n, a1 = a0 + (2 * Math.PI / n) * frac, pt = (a, r) => `${(C + Math.sin(a) * r).toFixed(1)},${(C - Math.cos(a) * r).toFixed(1)}`, big = (a1 - a0) > Math.PI ? 1 : 0;
    return `M${pt(a0, r0)} L${pt(a0, r1)} A${r1},${r1} 0 ${big} 1 ${pt(a1, r1)} L${pt(a1, r0)} A${r0},${r0} 0 ${big} 0 ${pt(a0, r0)} Z`;
  };
  const ring = document.createElement('div'); ring.id = 'toolRing'; ring.hidden = true;
  ring.innerHTML = `<svg viewBox="0 0 260 260" width="260" height="260">${TOOL_ORDER.map((id, i) => { const a = sectorAngle(i, n), lx = C + Math.sin(a) * 86, ly = C - Math.cos(a) * 86;
    return `<path class="sec" data-i="${i}" d="${wedge(i, R0, R1)}" style="--c:${TOOLS[id].col}"/><path class="cdw" data-i="${i}" d=""/><text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" class="lb">${LABEL[id]}</text>`; }).join('')}
    <circle cx="130" cy="130" r="46" class="mid"/><text x="130" y="128" class="nm"></text><text x="130" y="144" class="kd"></text></svg>`;
  hud.appendChild(ring);
  const secs = [...ring.querySelectorAll('.sec')], cds = [...ring.querySelectorAll('.cdw')], nm = ring.querySelector('.nm'), kd = ring.querySelector('.kd');
  const slot = document.createElement('button'); slot.id = 'toolSlot'; slot.className = 'frame'; slot.title = 'Tool (F to use · hold E to choose)';
  slot.innerHTML = '<i class="cd"></i><b></b><small>F</small>'; hud.appendChild(slot);
  const sb = slot.querySelector('b'), scd = slot.querySelector('.cd');
  // touch: the slot is the tool button
  let tid = null, o = [0, 0], origin = null;
  slot.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'touch') { onUse(); return; } tid = e.pointerId; try { slot.setPointerCapture(tid); } catch (_) {} o = toApp(e.clientX, e.clientY); flick.start(); const r = slot.getBoundingClientRect(); origin = toApp(r.left + r.width / 2, r.top + r.height / 2); });
  slot.addEventListener('pointermove', e => { if (e.pointerId !== tid) return; const q = toApp(e.clientX, e.clientY); flick.set(q[0] - o[0], q[1] - o[1]); });
  const end = e => { if (e.pointerId !== tid) return; tid = null; const r = flick.end(); origin = null; if (r.pick >= 0) onPick(TOOL_ORDER[r.pick]); else if (r.tap) onUse(); };
  slot.addEventListener('pointerup', end); slot.addEventListener('pointercancel', end);
  let lastEq = null;
  return {
    get touchActive() { return tid !== null; },
    // st: { equipped, cdFrac(id), center: [x, y] for the ring (app pixels), W, H }
    render(st) {
      const eq = st.equipped;
      if (eq !== lastEq) { lastEq = eq; slot.style.setProperty('--c', TOOLS[eq].col); sb.textContent = LABEL[eq]; slot.title = `${TOOLS[eq].name} — ${TOOLS[eq].desc}`; }
      const f = st.cdFrac(eq); scd.style.background = f > 0 ? `conic-gradient(rgba(0,0,0,.62) ${(f * 360).toFixed(0)}deg, transparent 0)` : 'none';
      const vis = flick.visible; if (ring.hidden === vis) ring.hidden = !vis; if (!vis) return;
      const c = origin || st.center, x = Math.max(132, Math.min(st.W - 132, c[0])), y = Math.max(132, Math.min(st.H - 132, c[1]));
      ring.style.left = x + 'px'; ring.style.top = y + 'px';
      const sel = flick.sel;
      secs.forEach((p, i) => { p.classList.toggle('on', i === sel); p.classList.toggle('eq', TOOL_ORDER[i] === eq); });
      cds.forEach((p, i) => { const fr = st.cdFrac(TOOL_ORDER[i]); p.setAttribute('d', fr > 0 ? wedge(i, R0, R1, fr) : ''); });
      const id = TOOL_ORDER[sel >= 0 ? sel : TOOL_ORDER.indexOf(eq)]; nm.textContent = TOOLS[id].name; kd.textContent = st.cdFrac(id) > 0 ? `${Math.ceil(st.cdFrac(id) * TOOLS[id].cd)} s` : TOOLS[id].kind === 'lob' ? 'thrown' : TOOLS[id].kind === 'cast' ? 'aimed' : 'instant';
    },
  };
}
