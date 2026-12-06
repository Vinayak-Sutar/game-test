// The real-time tool ring (selection maths in logic/tools.js) and the HUD tool slot.
// Picking and using are separate. Pick: PC hold Tab and flick (tap Tab = previous tool) · gamepad hold D-pad up + right stick (tap =
// previous) · touch: hold the tool button still, then slide. Use (actors/tools.js, Ashfall's grenade): PC E · gamepad Y
// (tap = throw at the nearest foe, hold = aim, let go = throw) · touch: tap the tool button, or drag from it to aim (let go
// on the ✕ to cancel). The game never pauses.
import { TOOLS, TOOL_ORDER, sectorAngle } from '../logic/tools.js';

const LABEL = { ember: 'Pot', frost: 'Bell', spore: 'Pouch', seed: 'Sun', root: 'Snare', hook: 'Hook', ward: 'Ward', rang: 'Rang', pillar: 'Wall' };
export function createToolRing(hud, { flick, toApp, onPick, onPrev, onUseDown, onUseVec, onUseUp }) {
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
  const slot = document.createElement('button'); slot.id = 'toolSlot'; slot.className = 'frame'; slot.title = 'Tool — hold Tab to choose, E to use (tap = nearest foe, hold = aim)';
  slot.innerHTML = '<i class="cd"></i><b></b><small>Tab · E</small>'; hud.appendChild(slot);
  const useB = document.createElement('button'); useB.id = 'toolUseB'; useB.className = 'frame'; useB.innerHTML = '<i class="cd"></i><b></b><small>use</small>'; hud.appendChild(useB);
  const cancelZ = document.createElement('div'); cancelZ.id = 'toolCancel'; cancelZ.textContent = '✕'; cancelZ.hidden = true; hud.appendChild(cancelZ);
  const ub = useB.querySelector('b'), ucd = useB.querySelector('.cd');
  const sb = slot.querySelector('b'), scd = slot.querySelector('.cd');
  // touch: the slot is the one tool button. Tap = use at the nearest foe; drag = aim (78 px = full reach; let go on the ✕
  // to cancel); hold still for a moment = the ring opens, slide to a tool and let go to equip it.
  const PICK_MS = 380, SLOP = 12;
  let tid = null, o = [0, 0], origin = null, mode = null, timer = 0, inCancel = false;
  const overCancel = (x, y) => { if (cancelZ.hidden) return false; const r = cancelZ.getBoundingClientRect(), c = toApp(r.left + r.width / 2, r.top + r.height / 2); return Math.hypot(x - c[0], y - c[1]) < r.width * 0.75; };
  slot.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'touch') { onPrev(); return; } if (tid !== null) return;
    tid = e.pointerId; try { slot.setPointerCapture(tid); } catch (_) {} o = toApp(e.clientX, e.clientY); mode = 'wait'; inCancel = false;
    clearTimeout(timer); timer = setTimeout(() => { if (mode !== 'wait') return; mode = 'pick'; flick.start(); const r = slot.getBoundingClientRect(); origin = toApp(r.left + r.width / 2, r.top + r.height / 2); if (navigator.vibrate) navigator.vibrate(8); }, PICK_MS); });
  slot.addEventListener('pointermove', e => { if (e.pointerId !== tid) return; const q = toApp(e.clientX, e.clientY), dx = q[0] - o[0], dy = q[1] - o[1], m = Math.hypot(dx, dy);
    if (mode === 'wait' && m > SLOP) { clearTimeout(timer); mode = 'aim'; onUseVec(null); onUseDown(); }
    if (mode === 'pick') flick.set(dx, dy);
    else if (mode === 'aim') { const k = Math.min(1, m / 78); onUseVec(m > 1 ? { x: dx / m * k, y: dy / m * k, m: k } : null); inCancel = overCancel(q[0], q[1]); cancelZ.classList.toggle('on', inCancel); } });
  const end = e => { if (e.pointerId !== tid) return; tid = null; clearTimeout(timer); const md = mode; mode = null;
    if (md === 'wait') { onUseVec(null); onUseDown(); onUseUp(false); }
    else if (md === 'aim') { onUseUp(inCancel); inCancel = false; cancelZ.classList.remove('on'); onUseVec(null); }
    else if (md === 'pick') { const r = flick.end(); origin = null; if (r.pick >= 0) onPick(TOOL_ORDER[r.pick]); } };
  slot.addEventListener('pointerup', end); slot.addEventListener('pointercancel', end);
  // (the separate Use button is kept for old layouts but hidden: the slot does both)
  let lastEq = null;
  return {
    get touchActive() { return mode === 'pick'; },
    // st: { equipped, cdFrac(id), center: [x, y] for the ring (app pixels), W, H }
    render(st) {
      const eq = st.equipped;
      if (eq !== lastEq) { lastEq = eq; slot.style.setProperty('--c', TOOLS[eq].col); useB.style.setProperty('--c', TOOLS[eq].col); sb.textContent = LABEL[eq]; ub.textContent = LABEL[eq]; slot.title = `${TOOLS[eq].name} — ${TOOLS[eq].desc} (hold Tab to choose, E to use: tap = nearest foe, hold = aim)`; }
      const f = st.cdFrac(eq), cg = f > 0 ? `conic-gradient(rgba(0,0,0,.62) ${(f * 360).toFixed(0)}deg, transparent 0)` : 'none'; scd.style.background = cg; ucd.style.background = cg;
      const showX = !!st.touchAiming; if (cancelZ.hidden === showX) cancelZ.hidden = !showX;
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
