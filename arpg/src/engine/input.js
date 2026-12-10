// Input: keyboard + mouse, a gamepad, or touch. Everything is a "slot" or an "action".
//   slot 0 = the sword (tap light, hold heavy); slots 1–12 = the spell quick-slots, in three groups of four.
//   Keyboard: every spell slot has its own key (default 1 2 3 4 · Q E R F · Z X C RMB), all remappable (saved).
//   Gamepad and touch use spell groups: hold LT and press A / B / X / Y to cast the current group's four spells,
//   D-pad left / right switches group. Touch shows the current group's four buttons plus a group button.
// Actions: dash, jump, health flask, mana flask, lock on, interact, grimoire.
export const NSPELL = 12, NSLOT = NSPELL + 1, GROUP = 4, NGROUP = 3;
export const ACTIONS = { dash: 'Dash', jump: 'Jump', hpFlask: 'Health flask', mpFlask: 'Mana flask', lock: 'Lock on', interact: 'Interact (rest, gates)', book: 'Grimoire' };
export const DEFAULT_BINDS = {
  slots: ['Mouse0', 'Digit1', 'Digit2', 'Digit3', 'KeyF', 'KeyQ', 'KeyE', 'KeyR', 'Digit4', 'KeyZ', 'KeyX', 'KeyC', 'Mouse2'],
  dash: 'ShiftLeft', jump: 'Space', hpFlask: 'KeyV', mpFlask: 'KeyB', lock: 'Tab', interact: 'KeyG', book: 'KeyK',
};
const BIND_KEY = 'rw_keys_v2';   // v2: slot 4 (Ward by default) is on F, the 4 key moved to slot 8
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
// a short label for a key code ("Digit1" → "1", "Mouse2" → "RMB")
export function keyLabel(code) {
  if (!code) return '—';
  const M = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', Mouse4: 'M5', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'RShift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Tab: 'Tab', CapsLock: 'Caps', Backquote: '`', Escape: 'Esc' };
  if (M[code]) return M[code];
  if (code.startsWith('Key')) return code.slice(3); if (code.startsWith('Digit')) return code.slice(5); if (code.startsWith('Numpad')) return 'N' + code.slice(6);
  return code.replace('Left', '').replace('Right', '');
}
// face buttons in group order: A, B, X, Y (standard mapping 0, 1, 2, 3)
export const PAD_FACE = ['A', 'B', 'X', 'Y'];

export function createInput(canvas) {
  const I = { keys: new Set(), mouse: { x: innerWidth / 2, y: innerHeight / 2, in: false }, down: Array(NSLOT).fill(false), pressed: Array(NSLOT).fill(false), released: Array(NSLOT).fill(false),
    dash: false, jump: false, potion: false, mana: false, lock: false, interact: false, book: false, esc: false, touch: false, pad: false, padSpell: false, group: 0,
    stick: { x: 0, y: 0 }, aim: Array(NSLOT).fill(null), anyKey: false, capture: null };
  I.binds = (() => { try { const b = JSON.parse(localStorage.getItem(BIND_KEY)); if (b && Array.isArray(b.slots) && b.slots.length === NSLOT) return { ...DEFAULT_BINDS, ...b }; } catch (_) {} return JSON.parse(JSON.stringify(DEFAULT_BINDS)); })();
  I.saveBinds = () => { try { localStorage.setItem(BIND_KEY, JSON.stringify(I.binds)); } catch (_) {} };
  I.resetBinds = () => { I.binds = JSON.parse(JSON.stringify(DEFAULT_BINDS)); I.saveBinds(); };
  // bind a code to a slot (number) or an action (name); whatever held that code before gets the old code (a swap)
  I.setBind = (what, code) => {
    const old = typeof what === 'number' ? I.binds.slots[what] : I.binds[what];
    const swap = k => { if (typeof k === 'number') I.binds.slots[k] = old; else I.binds[k] = old; };
    I.binds.slots.forEach((c, i) => { if (c === code && i !== what) swap(i); });
    for (const k in ACTIONS) if (I.binds[k] === code && k !== what) swap(k);
    if (typeof what === 'number') I.binds.slots[what] = code; else I.binds[what] = code;
    I.saveBinds();
  };
  I.slotLabel = s => keyLabel(I.binds.slots[s]);
  const setSlot = (s, v) => { if (v && !I.down[s]) I.pressed[s] = true; if (!v && I.down[s]) I.released[s] = true; I.down[s] = v; };
  // a code went down / up: slots, then actions
  function press(code, e) {
    if (I.capture) { const cb = I.capture; I.capture = null; if (code !== 'Escape') cb(code); e && e.preventDefault(); return; }
    const s = I.binds.slots.indexOf(code); if (s >= 0) { setSlot(s, true); e && e.preventDefault(); }
    for (const k in ACTIONS) if (I.binds[k] === code) { if (k === 'hpFlask') I.potion = true; else if (k === 'mpFlask') I.mana = true; else I[k] = true; e && e.preventDefault(); }
    if (code === 'Mouse1') I.lock = true;
  }
  function release(code) { const s = I.binds.slots.indexOf(code); if (s >= 0) setSlot(s, false); }
  addEventListener('keydown', e => {
    if (e.repeat) { if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); return; }
    I.keys.add(e.code); I.anyKey = true; I.pad = false;
    if (e.code === 'Escape') I.esc = true;
    if (MOVE_KEYS.has(e.code) && !I.capture) return;
    press(e.code, e);
  });
  addEventListener('keyup', e => { I.keys.delete(e.code); release(e.code); });
  addEventListener('blur', () => { I.keys.clear(); for (let s = 0; s < NSLOT; s++) setSlot(s, false); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('contextmenu', e => { if (I.capture) e.preventDefault(); });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { I.mouse.x = e.clientX; I.mouse.y = e.clientY; I.mouse.in = true; } });
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; I.mouse.x = e.clientX; I.mouse.y = e.clientY; I.pad = false; if (e.button === 1) e.preventDefault(); press('Mouse' + e.button, e); });
  I.press = press;   // the Keys panel feeds mouse buttons through here while capturing
  canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });   // no autoscroll on middle click
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') return; release('Mouse' + e.button); });

  // move vector in screen space (x right, y up)
  I.move = () => {
    if (I.pad && (Math.abs(padMove.x) > 0 || Math.abs(padMove.y) > 0)) return padMove;
    if (I.touch) return { x: I.stick.x, y: I.stick.y };
    let x = 0, y = 0; const k = I.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1; if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1; if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    const l = Math.hypot(x, y); return l > 0 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
  };
  I.endFrame = () => { I.pressed.fill(false); I.released.fill(false); I.dash = false; I.jump = false; I.potion = false; I.mana = false; I.lock = false; I.interact = false; I.book = false; I.esc = false; };
  I.cycleGroup = d => { I.group = (I.group + NGROUP + d) % NGROUP; I.groupT = performance.now(); };

  /* ---------------- gamepad (standard mapping), polled each frame ---------------- */
  const padMove = { x: 0, y: 0 }, prevB = [], padSlot = Array(4).fill(-1);
  I.padAim = null;   // right stick (screen space), when pushed
  let padStub = null; I.setPadStub = p => { padStub = p; };   // the headless checks feed a fake pad
  I.poll = () => {
    const pads = padStub ? [padStub] : (navigator.getGamepads ? [...navigator.getGamepads()] : []), gp = pads.find(p => p && p.connected !== false);
    if (!gp) return;
    const b = i => { const x = gp.buttons[i]; return !!x && (x.pressed || x.value > 0.5); }, dz = v => (Math.abs(v) < 0.2 ? 0 : v);
    const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    const any = lx || ly || rx || ry || gp.buttons.some((x, i) => i < 16 && x && x.pressed);
    if (any && !I.pad) { I.pad = true; }
    if (!I.pad) { gp.buttons.forEach((x, i) => (prevB[i] = !!(x && x.pressed))); return; }
    const l = Math.hypot(lx, ly); padMove.x = l > 1 ? lx / l : lx; padMove.y = l > 1 ? -ly / l : -ly;
    const rl = Math.hypot(rx, ry); I.padAim = rl > 0.3 ? { x: rx / rl, y: -ry / rl, k: Math.min(1, (rl - 0.3) / 0.6) } : null;
    const edge = i => b(i) && !prevB[i];
    I.padSpell = b(6);
    // face buttons: spells while LT is held, else jump / dash / interact
    for (let k = 0; k < 4; k++) {
      if (I.padSpell && edge(k)) { padSlot[k] = 1 + I.group * GROUP + k; setSlot(padSlot[k], true); }
      if (padSlot[k] >= 0) { if (!b(k)) { setSlot(padSlot[k], false); I.aim[padSlot[k]] = null; padSlot[k] = -1; } else I.aim[padSlot[k]] = I.padAim; }
    }
    if (!I.padSpell) { if (edge(0)) I.jump = true; if (edge(1)) I.dash = true; if (edge(2)) I.interact = true; }
    setSlot(0, b(5));                                   // RB: the sword
    if (edge(11)) I.lock = true; if (edge(12)) I.potion = true; if (edge(13)) I.mana = true;
    if (edge(14)) I.cycleGroup(-1); if (edge(15)) I.cycleGroup(1); if (edge(8)) I.book = true; if (edge(9)) I.esc = true;
    gp.buttons.forEach((x, i) => (prevB[i] = b(i)));
  };

  /* ---------------- touch ---------------- */
  const goTouch = () => { if (!I.touch) { I.touch = true; document.body.classList.add('touch'); } I.pad = false; };
  addEventListener('touchstart', goTouch, { passive: true });
  const stick = document.getElementById('stick'), knob = stick.querySelector('i');
  let sid = null, sc = null;
  stick.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; goTouch(); sid = e.pointerId; const r = stick.getBoundingClientRect(); sc = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; stick.setPointerCapture(sid); moveStick(e); });
  const moveStick = e => { if (e.pointerId !== sid) return; let dx = e.clientX - sc.x, dy = e.clientY - sc.y; const l = Math.hypot(dx, dy), m = sc.r * 0.8; if (l > m) { dx *= m / l; dy *= m / l; }
    knob.style.transform = `translate(${dx}px,${dy}px)`; const k = Math.min(1, l / m); I.stick.x = dx / m; I.stick.y = -dy / m; if (k < 0.15) I.stick.x = I.stick.y = 0; };
  stick.addEventListener('pointermove', moveStick);
  const endStick = e => { if (e.pointerId !== sid) return; sid = null; I.stick.x = I.stick.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
  // a slot button: slotOf() says which slot it is right now (spell buttons follow the current group); drag = aim
  I.bindTouchButton = (el, slotOf) => {
    let pid = null, c = null, slot = -1;
    el.addEventListener('pointerdown', e => { e.preventDefault(); goTouch(); pid = e.pointerId; el.setPointerCapture(pid); slot = slotOf(); const r = el.getBoundingClientRect(); c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; I.aim[slot] = null; setSlot(slot, true); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const dx = e.clientX - c.x, dy = e.clientY - c.y, l = Math.hypot(dx, dy); I.aim[slot] = l > 18 ? { x: dx / l, y: -dy / l, k: Math.min(1, (l - 18) / 110) } : null; });
    const up = e => { if (e.pointerId !== pid) return; pid = null; setSlot(slot, false); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  // one-shot touch buttons (jump, dash, interact, group)
  I.bindTouchAction = (el, name) => el.addEventListener('pointerdown', e => { e.preventDefault(); goTouch(); if (name === 'group') I.cycleGroup(1); else I[name] = true; });
  return I;
}
