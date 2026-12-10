// Input: keyboard + mouse, or touch (a move stick and skill buttons; tap = cast at the nearest foe, drag = aim).
// Slots: 0 LMB (sword: tap light, hold heavy) · 1 RMB, 2–4 keys 1–3 (spells: tap = soft lock, hold = aim).
// Shift dash (along WASD) · Space jump · F ward (hold) · middle mouse or E lock on · Q health flask · R mana flask · K grimoire.
export const SLOT_KEYS = ['LMB', 'RMB', '1', '2', '3'];
export const NSLOT = SLOT_KEYS.length;
const KEY_SLOT = { Digit1: 2, Digit2: 3, Digit3: 4 };

export function createInput(canvas) {
  const I = { keys: new Set(), mouse: { x: innerWidth / 2, y: innerHeight / 2, in: false }, down: Array(NSLOT).fill(false), pressed: Array(NSLOT).fill(false), released: Array(NSLOT).fill(false),
    dash: false, jump: false, potion: false, mana: false, lock: false, wardDown: false, wardPress: false, book: false, touch: false, stick: { x: 0, y: 0 }, aim: Array(NSLOT).fill(null), touchAim: null, anyKey: false, blocked: false };
  const setSlot = (s, v) => { if (v && !I.down[s]) I.pressed[s] = true; if (!v && I.down[s]) I.released[s] = true; I.down[s] = v; };
  addEventListener('keydown', e => {
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    I.keys.add(e.code); I.anyKey = true;
    if (KEY_SLOT[e.code] != null) { setSlot(KEY_SLOT[e.code], true); e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { I.dash = true; e.preventDefault(); }
    if (e.code === 'Space') { I.jump = true; e.preventDefault(); }
    if (e.code === 'KeyQ') I.potion = true;
    if (e.code === 'KeyR') I.mana = true;
    if (e.code === 'KeyE') I.lock = true;
    if (e.code === 'KeyF') { I.wardDown = true; I.wardPress = true; }
    if (e.code === 'KeyK') I.book = true;
    if (e.code === 'Escape') I.esc = true;
  });
  addEventListener('keyup', e => { I.keys.delete(e.code); if (e.code === 'KeyF') I.wardDown = false; if (KEY_SLOT[e.code] != null) setSlot(KEY_SLOT[e.code], false); });
  addEventListener('blur', () => { I.keys.clear(); I.wardDown = false; for (let s = 0; s < NSLOT; s++) setSlot(s, false); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { I.mouse.x = e.clientX; I.mouse.y = e.clientY; I.mouse.in = true; } });
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; I.mouse.x = e.clientX; I.mouse.y = e.clientY; if (e.button === 0) setSlot(0, true); if (e.button === 2) setSlot(1, true); if (e.button === 1) { I.lock = true; e.preventDefault(); } });
  canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });   // no autoscroll on middle click
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') return; if (e.button === 0) setSlot(0, false); if (e.button === 2) setSlot(1, false); });

  // move vector in screen space (x right, y up)
  I.move = () => {
    if (I.touch) return { x: I.stick.x, y: I.stick.y };
    let x = 0, y = 0; const k = I.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1; if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1; if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    const l = Math.hypot(x, y); return l > 0 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
  };
  I.endFrame = () => { I.pressed.fill(false); I.released.fill(false); I.dash = false; I.jump = false; I.potion = false; I.mana = false; I.lock = false; I.wardPress = false; I.book = false; I.esc = false; };

  /* ---------------- touch ---------------- */
  const goTouch = () => { if (!I.touch) { I.touch = true; document.body.classList.add('touch'); } };
  addEventListener('touchstart', goTouch, { passive: true });
  const stick = document.getElementById('stick'), knob = stick.querySelector('i');
  let sid = null, sc = null;
  stick.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; goTouch(); sid = e.pointerId; const r = stick.getBoundingClientRect(); sc = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; stick.setPointerCapture(sid); moveStick(e); });
  const moveStick = e => { if (e.pointerId !== sid) return; let dx = e.clientX - sc.x, dy = e.clientY - sc.y; const l = Math.hypot(dx, dy), m = sc.r * 0.8; if (l > m) { dx *= m / l; dy *= m / l; }
    knob.style.transform = `translate(${dx}px,${dy}px)`; const k = Math.min(1, l / m); I.stick.x = dx / m; I.stick.y = -dy / m; if (k < 0.15) I.stick.x = I.stick.y = 0; };
  stick.addEventListener('pointermove', moveStick);
  const endStick = e => { if (e.pointerId !== sid) return; sid = null; I.stick.x = I.stick.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
  // skill buttons: built by the HUD (it owns the icons); bindTouchButton wires one
  I.bindTouchButton = (el, slot) => {
    let pid = null, c = null;
    el.addEventListener('pointerdown', e => { e.preventDefault(); goTouch(); pid = e.pointerId; el.setPointerCapture(pid); const r = el.getBoundingClientRect(); c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; I.aim[slot] = null; setSlot(slot, true); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const dx = e.clientX - c.x, dy = e.clientY - c.y, l = Math.hypot(dx, dy); I.aim[slot] = l > 18 ? { x: dx / l, y: -dy / l, k: Math.min(1, (l - 18) / 110) } : null; });
    const up = e => { if (e.pointerId !== pid) return; pid = null; setSlot(slot, false); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  // one-shot touch buttons (jump, dash)
  I.bindTouchAction = (el, name) => el.addEventListener('pointerdown', e => { e.preventDefault(); goTouch(); I[name] = true; });
  // held touch button (ward)
  I.bindTouchWard = el => { let pid = null; el.addEventListener('pointerdown', e => { e.preventDefault(); goTouch(); pid = e.pointerId; el.setPointerCapture(pid); I.wardDown = true; I.wardPress = true; });
    const up = e => { if (e.pointerId === pid) { pid = null; I.wardDown = false; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); };
  return I;
}
