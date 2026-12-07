// Keyboard, mouse, touch (virtual sticks) and gamepad, unified into one per-frame snapshot.
// When a phone is held upright the whole #app is rotated to landscape, so touch coords go through toApp().
export function createInput(app) {
  const I = {
    keys: {}, pressed: new Set(), mouse: { x: 0, y: 0, in: false, l: false, r: false, mid: false, mdx: 0, mdy: 0, mClick: false, ldx: 0, ldy: 0 }, wheel: 0, pinch: 0,
    touch: false, rot: false, tpp: false, look: { dx: 0, dy: 0 }, aimPress: false, move: { x: 0, y: 0 }, aimStick: { x: 0, y: 0, on: false, drag: false }, aimRelease: false, aimTap: false, dashPress: false, gp: null,
  };
  const toApp = (x, y) => (I.rot ? [y, innerWidth - x] : [x, y]);
  I.toApp = toApp;
  // physical keys (e.code) for the rebindable actions (core/keys.js); I.capture = a one-shot listener while rebinding
  I.codes = {}; I.cpressed = new Set(); I.capture = null;
  addEventListener('keydown', e => { if (I.capture) { e.preventDefault(); e.stopImmediatePropagation(); const f = I.capture; I.capture = null; f(e.code); return; }
    if (e.code && !e.repeat) { if (!I.codes[e.code]) I.cpressed.add(e.code); I.codes[e.code] = true; } if (e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault(); }, true);
  addEventListener('keyup', e => { if (e.code) I.codes[e.code] = false; }, true);
  addEventListener('blur', () => { I.codes = {}; });
  addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault(); if (!I.keys[k]) I.pressed.add(k); I.keys[k] = true; if (I.touch && 'wasd'.includes(k)) setTouch(false); });
  addEventListener('keyup', e => { I.keys[e.key.toLowerCase()] = false; });
  addEventListener('blur', () => { I.keys = {}; I.mouse.l = I.mouse.r = false; });
  // buttons come from the bitmask: pressing a second button while one is held fires pointermove, not pointerdown
  const btns = e => { const l = !!(e.buttons & 1), r = !!(e.buttons & 2); if (l && !I.mouse.l) I.mouse.lTap = true; if (r && !I.mouse.r) I.mouse.rTap = true; I.mouse.l = l; I.mouse.r = r; };
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return;
    if (document.pointerLockElement === cv) { I.mouse.ldx += e.movementX || 0; I.mouse.ldy += e.movementY || 0; if (I.mouse.l || I.mouse.r) btns(e); return; }   // captured: mouse look
    [I.mouse.x, I.mouse.y] = toApp(e.clientX, e.clientY); I.mouse.in = true; if (I.mouse.l || I.mouse.r) btns(e); });
  I.lockPointer = on => { try { if (on && document.pointerLockElement !== cv) { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } else if (!on && document.pointerLockElement === cv) document.exitPointerLock(); } catch (_) {} };
  I.pointerLocked = () => document.pointerLockElement === cv;
  const cv = app.querySelector('canvas');
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; setTouch(false); [I.mouse.x, I.mouse.y] = toApp(e.clientX, e.clientY); btns(e); });
  addEventListener('pointerup', e => { if (e.pointerType === 'touch') return; I.mouse.l = !!(e.buttons & 1); I.mouse.r = !!(e.buttons & 2); });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  // middle button: click = lock on (main.js), drag = orbit the isometric view. No browser autoscroll.
  cv.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
  cv.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.button !== 1) return; e.preventDefault(); I.mouse.mid = true; I.mouse.mT = performance.now(); I.mouse.mMoved = 0; });
  addEventListener('pointermove', e => { if (!I.mouse.mid || e.pointerType === 'touch') return; I.mouse.mdx += e.movementX || 0; I.mouse.mdy += e.movementY || 0; I.mouse.mMoved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); });
  addEventListener('pointerup', e => { if (e.button !== 1 || !I.mouse.mid) return; if (I.mouse.mMoved < 6 && performance.now() - I.mouse.mT < 350) I.mouse.mClick = true; I.mouse.mid = false; });
  addEventListener('wheel', e => { I.wheel += Math.sign(e.deltaY); }, { passive: true });
  addEventListener('touchstart', () => setTouch(true), { passive: true });

  function setTouch(on) { if (I.touch === on) return; I.touch = on; document.body.classList.toggle('touch', on); }

  // virtual sticks
  function stick(zone, knob, R, onMove, onEnd, floating) {
    let id = null, cx = 0, cy = 0;
    zone.addEventListener('pointerdown', e => {
      e.preventDefault(); setTouch(true); if (id !== null) return; id = e.pointerId; try { zone.setPointerCapture(id); } catch (_) {} zone.classList.add('held');
      if (floating) { [cx, cy] = toApp(e.clientX, e.clientY); knob.parentElement.style.left = (cx - 60) + 'px'; knob.parentElement.style.top = (cy - 60) + 'px'; knob.parentElement.classList.add('on'); }
      else { const r = zone.getBoundingClientRect(); [cx, cy] = toApp(r.left + r.width / 2, r.top + r.height / 2); }
      onMove(0, 0, true);
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; const q = toApp(e.clientX, e.clientY); let dx = q[0] - cx, dy = q[1] - cy; const d = Math.hypot(dx, dy);
      if (d > R) { if (floating) { cx += dx * (1 - R / d); cy += dy * (1 - R / d); knob.parentElement.style.left = (cx - 60) + 'px'; knob.parentElement.style.top = (cy - 60) + 'px'; } dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; onMove(dx / R, dy / R, false, d / R);
    });
    const end = e => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; zone.classList.remove('held'); if (floating) knob.parentElement.classList.remove('on'); onEnd(); };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  }
  const $ = s => app.querySelector(s);
  stick($('#lzone'), $('#lstick i'), 56, (x, y) => { I.move.x = x; I.move.y = y; }, () => { I.move.x = I.move.y = 0; }, true);
  stick($('#aim'), $('#aim i'), 60, (x, y, start, mag) => { I.aimStick.on = true; if (start) { I.aimStick.drag = false; I.aimStick.held = false; I.aimStick.ey = 0; I.aimStick.t0 = performance.now(); } else if (I.aimStick.held) { I.aimStick.ey = -y; } else if (mag > 0.22) { I.aimStick.drag = true; I.aimStick.x = x; I.aimStick.y = y; } },
    () => { I.aimRelease = true; I.aimTap = !I.aimStick.drag && !I.aimStick.held; I.aimStick.on = false; I.aimStick.drag = false; I.aimStick.held = false; }, false);
  // third person on touch (CoD Mobile style): drag anywhere on the right side to look; the bow button draws while
  // held and turns the camera while dragged. Both feed I.look (app pixels); main applies them only in third person.
  { const z = $('#lookZone'); let lid = null, lx = 0, ly = 0;
    z.addEventListener('pointerdown', e => { e.preventDefault(); setTouch(true); if (lid !== null) return; lid = e.pointerId; try { z.setPointerCapture(lid); } catch (_) {} [lx, ly] = toApp(e.clientX, e.clientY); });
    z.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const [x, y] = toApp(e.clientX, e.clientY); I.look.dx += x - lx; I.look.dy += y - ly; lx = x; ly = y; });
    const up = e => { if (e.pointerId === lid) lid = null; }; z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); }
  { const z = $('#aim'); let lid = null, lx = 0, ly = 0;
    z.addEventListener('pointerdown', e => { lid = e.pointerId; [lx, ly] = toApp(e.clientX, e.clientY); I.aimPress = true; });
    z.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const [x, y] = toApp(e.clientX, e.clientY); if (I.tpp) { I.look.dx += x - lx; I.look.dy += y - ly; } lx = x; ly = y; });
    const up = e => { if (e.pointerId === lid) lid = null; }; z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); }
  { const b = $('#dashB'); b.addEventListener('pointerdown', e => { e.preventDefault(); I.dashPress = true; I.dashHeld = true; try { b.setPointerCapture(e.pointerId); } catch (_) {} }); const up = () => { I.dashHeld = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }   // tap = dash, hold = sprint
  $('#jumpB').addEventListener('pointerdown', e => { e.preventDefault(); I.jumpPress = true; });
  $('#sheB').addEventListener('pointerdown', e => { e.preventDefault(); I.sheathePress = true; });
  $('#lockB').addEventListener('pointerdown', e => { e.preventDefault(); I.lockPress = true; });
  { const b = $('#guardB'), on = new Set(); b.addEventListener('pointerdown', e => { e.preventDefault(); on.add(e.pointerId); I.guardHeld = true; I.guardTap = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (_) {} });
    const up = e => { on.delete(e.pointerId); I.guardHeld = on.size > 0; if (!I.guardHeld) b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up); }
  for (const [id, k] of [['#swapLB', 'swapLPress'], ['#swapRB', 'swapRPress']]) { const b = $(id); if (b) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); I[k] = true; }); }
  app.querySelector('#flaskB').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); I.flaskPress = true; });
  // Strike: every touch counts as a press (atkTap), even one that starts and ends inside a single frame or lands while
  // another finger is still on the button (fast drumming); held while any finger is down
  { const b = $('#atkB'), on = new Set(); b.addEventListener('pointerdown', e => { e.preventDefault(); on.add(e.pointerId); I.atkHeld = true; I.atkTap = true; try { b.setPointerCapture(e.pointerId); } catch (_) {} });
    const up = e => { on.delete(e.pointerId); I.atkHeld = on.size > 0; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up); }

  // pinch zoom on touch (two fingers outside the controls)
  const pts = new Map(); let pinchD = 0;
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); } } });
  cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); I.pinch += (pinchD - d) / 40; pinchD = d; } });
  const pe = e => pts.delete(e.pointerId); cv.addEventListener('pointerup', pe); cv.addEventListener('pointercancel', pe);

  I.poll = () => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    I.gp = null; for (const p of pads) if (p && p.connected) { I.gp = p; break; }
  };
  I.endFrame = () => { I.look.dx = I.look.dy = 0; I.aimPress = false; I.lockPress = false; I.mouse.ldx = I.mouse.ldy = 0; I.mouse.mClick = false; I.mouse.mdx = I.mouse.mdy = 0; I.sheathePress = false; I.mouse.rTap = I.mouse.lTap = false; I.atkTap = false; I.pressed.clear(); I.cpressed.clear(); I.wheel = 0; I.pinch = 0; I.aimRelease = false; I.aimTap = false; I.dashPress = false; I.jumpPress = false; I.guardTap = false; I.flaskPress = false; I.swapLPress = I.swapRPress = false; };
  I.down = k => !!I.keys[k];
  I.codeDown = c => !!I.codes[c];
  I.codeHit = c => I.cpressed.has(c);
  I.hit = k => I.pressed.has(k);
  I.setTouch = setTouch;
  return I;
}
