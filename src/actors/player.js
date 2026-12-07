// Player controller: movement, roll, sword combo + charged heavy, bow (Ember charges), deflects, taking hits.
import * as THREE from 'three';
import { clamp, lerp, damp, angDiff } from '../core/util.js';
import { ELEM } from './knight.js';
import { sfx } from '../core/audio.js';
import { createArchery, tppSpeed, pitchFor, arrowStep, BOW } from './archery.js';
import { STAM, createStamina, canAct, spend, refund, tickStamina, createGuard, guardPress, guardRelease, tickGuard, deflectWindow, resolveHit, CRIT, FLASK, BAL } from '../logic/combat.js';
import { PS } from './skills.js';
import * as GEAR from '../logic/gear.js';
import * as BRAIN from '../logic/bossbrain.js';

const AIR_HOLD = 0.18;   // in the air: a tap slashes, holding this long turns it into the plunge
const FOCUS_T = 0.22, FOCUS_LINGER = 0.55, QUICK_CD = 0.22;   // aim focus: camera effects only for a draw held this long (lingers after a held shot) · quick-shot cadence
const SPRINT_K = 1.48, REL_T = 0.5, QUICK_POW = 0.4, QUICK_RATE = 3.6, STANCE_T = 1.1, DRAW_T = 0.6, PERFECT_WIN = 0.2, SPEED = 5.2, MAX_CHARGES = 4, DASH_T = 0.2, DASH_IFRAMES = 0.22, DASH_CD = 0.3, BUFFER = 0.25;
// phases in seconds: [wind-up, strike, recovery]; range, half-arc, damage, knockback, smear arc (a0→a1), roll (vertical arc)
const SWING = {
  1: { t: [0.09, 0.08, 0.26], range: 2.3, arc: 2.6, dmg: 12, knock: 3, a: [-1.4, 1.3], roll: 0, step: 0.5 },
  2: { t: [0.08, 0.08, 0.26], range: 2.3, arc: 2.6, dmg: 12, knock: 3, a: [1.3, -1.45], roll: 0, step: 0.5 },
  3: { t: [0.16, 0.1, 0.4], range: 2.6, arc: 1.7, dmg: 22, knock: 7, a: [1.6, -0.35], roll: Math.PI / 2, step: 0.9 },
  heavy: { t: [0, 0.24, 0.4], range: 3.0, arc: 6.3, dmg: 34, knock: 9, a: [0, Math.PI * 2], roll: 0, step: 0.3 },
  air: { t: [0.05, 0.08, 0.18], range: 2.4, arc: 3.4, dmg: 14, knock: 4, a: [-1.5, 1.5], roll: 0, step: 0.25 },
  flurry: { t: [0.14, 0.2, 0.36], range: 2.6, arc: 5.2, dmg: 28, knock: 6, a: [-2.4, 2.4], roll: 0, step: 0.6 },   // dual wield: both blades in an X
  plunge: { t: [0.06, 9, 0.3], range: 0, arc: 0, dmg: 0, knock: 0, a: [0, 0], roll: 0, step: 0 },   // strike phase lasts until landing
};

export function createPlayer(G) {
  const { world, knight, particles, scene } = G;
  const P = { x: 80, z: 116, y: 2, vx: 0, vz: 0, yaw: Math.PI, aimYaw: Math.PI, ax: 80, az: 110, draw: 0, fullT: 0, drawing: false, dashT: 0, dashCd: 0, inv: 0, elem: 0, hp: 100, max: 100, ghost: false, squash: 0, whip: 0, fireCd: 0, move: 0,
    stam: createStamina(), guardS: createGuard(), guarding: false, flasks: FLASK.n, drinkT: 0, knockT: 0, stunT: 0, critT: 0, catchT: 0, catchEl: null, dashAge: 9, stamDeny: 0,
    charges: MAX_CHARGES, atk: null, queued: false, holdT: 0, chargeT: 0, downT: 0, hurtT: 0, buf: 0, relT: 0, ghostT: 0, mvYaw: 0, moveIn: false, vy: 0, air: false, h: 0, coyote: 0, jumpBuf: 0, airDash: false, airSlash: 0, hover: 0 };
  const targets = () => {
    const out = [];
    for (const d of G.dummies) out.push({ ref: d, x: d.x, z: d.z, y: d.y, r: d.target ? 0.8 : 0.4, h: 2.1, hit: (dmg, dx, dz, k, a) => hitDummy(d, dmg, a, dx, dz, k) });
    if (G.bosses) for (const t of G.bosses.targets()) out.push(t);
    if (G.enemies) for (const e of G.enemies.list) if (!e.dead) out.push({ ref: e, x: e.x, z: e.z, y: e.y + (e.ty || 0) + (e.ly || 0), r: e.r, h: e.h || 1.8, meleeOk: e.high ? false : undefined, hit: (dmg, dx, dz, k, meta) => G.enemies.hit(e, dmg, dx, dz, k, meta), enemy: true });
    if (G.spellTargets) for (const t of G.spellTargets) out.push(t);   // ice spires and other things a blow can break
    return out;
  };
  // counters land on the attacker itself (atk.src: an enemy, a boss, a decoy): balance damage, and a stumble for some
  const foeOf = src => (src ? targets().find(t => t.ref === src) || null : null);
  const counterHit = (src, dmg, meta) => { const t = foeOf(src); if (!t) return false; t.hit(dmg, (t.x - P.x) || 0.01, t.z - P.z, 2, { counter: 'deflect', ...meta }); return true; 
  };

  /* ---------- bow ---------- */
  // power: 0..1 draw. Feedback follows the 2D build: a small shove back, a light shake that grows with the
  // draw, nothing that stops or yanks the camera. Perfect shots get a flash and a tiny pause only.
  // third person (physics): the arrow leaves the bow pointing straight at P.aimPt (the point under the crosshair, or a
  // target's chest, led when it moves) and gravity + drag bend it from there (see archery.js BOW). With an assist / lock
  // target and Bow > "Assist corrects for drop" on, the launch is raised just enough to meet the chest instead.
  // A crosshair on open sky launches along the view. Sets P.aimYaw; returns { pitch, speed, ok }.
  // ok = false (red crosshair) when a prop (rock, trunk, wall) would stop the arrow before the point; dropping short is
  // just physics (the path shows it).
  function tppSolve(power, perfect) {
    const A = P.aimPt, speed = tppSpeed(power, perfect); if (!A) return null;
    let x = A.x, z = A.z; if (A.ref && G.aim) { const L = G.aim.lead(A.ref, speed * 0.85); x = L.x; z = L.z; }
    P.aimYaw = Math.atan2(x - P.x, z - P.z); const ox = P.x + Math.sin(P.aimYaw) * 0.7, oz = P.z + Math.cos(P.aimYaw) * 0.7, oy = P.y + 1.38, d = Math.hypot(x - ox, z - oz);
    let pitch = clamp(Math.atan2(A.y - oy, Math.max(0.25, d)), -1.4, 1.52);   // straight at the crosshair point
    if (A.ref && BOW.assistComp && d > 1.5) { const p = pitchFor(d, A.y - oy, speed); if (p != null) pitch = p; }
    return { pitch, speed, ok: !!A.sky || !stopsShort(ox, oy, oz, d, pitch, speed) };
  }
  function stopsShort(ox, oy, oz, d, pitch, speed) {
    if (d < 1.5) return false; const ux = Math.sin(P.aimYaw), uz = Math.cos(P.aimYaw), c = Math.cos(pitch);
    const a = { x: ox, y: oy, z: oz, vx: ux * speed * c, vy: speed * Math.sin(pitch), vz: uz * speed * c };
    const near = G.colliders.filter(q => { const rx = q.x - ox, rz = q.z - oz, al = rx * ux + rz * uz; return al > 0.3 && al < d - 0.6 && Math.abs(rx * uz - rz * ux) < q.r + 0.1; });
    for (let i = 0; i < 480; i++) {
      arrowStep(a, 1 / 120); const s = (a.x - ox) * ux + (a.z - oz) * uz; if (s > d - 0.8) return false;
      if (a.y < world.heightAt(a.x, a.z) - 0.05) return false;   // lands in the ground: not blocked
      if (s > 0.8) for (const q of near) if ((a.x - q.x) ** 2 + (a.z - q.z) ** 2 < q.r * q.r && a.y < world.heightAt(q.x, q.z) + (q.h || 2.5)) return true;
    }
    return true;
  }
  function shoot(power, perfect) {
    const dmg = Math.round(lerp(8, 26, power) * (perfect ? 1.7 : 1)), tp = tppSolve(power, perfect), dx = Math.sin(P.aimYaw), dz = Math.cos(P.aimYaw);
    let pitch = tp ? tp.pitch : Math.abs(P.elev || 0) > 0.03 ? P.elev : 0; P.shotElev = pitch;
    if (tp) { const sp = P.autoRel ? 0.014 : (1 - Math.min(1, P.draw)) * 0.022; if (sp > 0) { const a = Math.random() * Math.PI * 2, m = Math.sqrt(Math.random()) * sp; P.aimYaw += Math.cos(a) * m; pitch += Math.sin(a) * m; } }   // spread: a tap or a half draw wanders a little (the crosshair shows it); full draw is dead on
    if (!tp && P.assist && P.assist.ref && !pitch && G.aim) { const L = G.aim.lead(P.assist.ref, perfect ? 34 : 16 + power * 14); P.aimYaw = Math.atan2(L.x - P.x, L.z - P.z); }   // lead a moving target
    archery.spawn({ x: P.x, y: P.y + 1.38, z: P.z, yaw: P.aimYaw, power, perfect, el: P.elem, dmg, pitch, speed: tp ? tp.speed : 0, tpp: !!tp, ground: world.heightAt(P.x, P.z) });
    if (perfect) { G.hitstop(0.03); G.flash(P.x + dx * 1.8, P.y + 1.4, P.z + dz * 1.8, '#fff2c8', 2.5, 0.25); G.num(P.x, P.y + 2.7, P.z, 'Perfect', true, '#fff3c4'); }
    if (G.chargeLoop()) P.charges--;
    const quick = !!P.autoRel;   // a tap: light and rhythmic, no camera work (see FOCUS_T)
    const rec = quick ? 0.3 * power : 1.2 * power + (perfect ? 0.6 : 0); P.vx -= dx * rec; P.vz -= dz * rec;
    P.squash = quick ? -0.015 : -0.03 - power * 0.04; P.relT = REL_T; P.stanceT = STANCE_T; P.fireCd = quick ? QUICK_CD : 0.16;
    G.shake(quick ? 0.008 : 0.02 + power * 0.06);
    if (!quick && P.holdT > FOCUS_T) P.focusLinger = FOCUS_LINGER;
    P.drawing = false; P.autoRel = false; P.draw = 0; P.fullT = 0;   // keep bowBuf: a tap made during this draw fires next
  }
  function elemFx(x, y, z, el, big) {
    const col = ELEM[el].col;
    particles.burst(x, y, z, big ? 26 : 12, [col, '#fff4d8'], { s1: big ? 7 : 4, size: 0.1 });
    if (el === 0) { particles.burst(x, y, z, 14, ['#ff6a1a', '#ffb04a'], { up: 3, g: -1, drag: 1.5, l1: 0.9, size: 0.08 }); G.flash(x, y, z, '#ff7a2a', 6, 0.35); }
    if (el === 1) particles.burst(x, y, z, 16, ['#dff6ff', '#8fd8ff'], { s1: 5, g: 12, size: 0.07 });
    if (el === 2) particles.puff(x, y - 0.6, z, 10, '#7fbf4a', { s: 1.2 });
    if (el === 3) { G.flash(x, y, z, '#ffe27a', 14, 0.5); particles.burst(x, y, z, 20, ['#fff6c0', '#ffe27a'], { s1: 6, g: 1, size: 0.09 }); }
  }
  // dummies take every hit: arrows (meta = the arrow), sword swings and plunges (meta = { melee, heavy, ... })
  function hitDummy(d, dmg, a, dx, dz, k) {
    const arrow = a && a.el != null && a.vx != null, melee = a && a.melee;
    d.hp -= dmg; d.flash = 1; d.wobV += arrow ? (a.perfect ? 7 : 4) : 3 + Math.min(6, (k || 3) * 0.6);
    d.wobDir = arrow ? Math.atan2(a.vx, a.vz) : (dx || dz) ? Math.atan2(dx || 0, dz || 0) : P.yaw;
    G.num(d.x, d.y + 2, d.z, dmg, arrow ? a.perfect : !!(a && (a.heavy || a.finisher)), arrow ? ELEM[a.el].col : '#fff4e0');
    if (melee) { particles.burst(d.x, d.y + 1.2, d.z, 8, ['#d8c08a', '#a8946a'], { s1: 4, size: 0.07, l1: 0.4 }); sfx('thunk'); }
    if (d.hp <= 0) { d.hp = d.max; d.wobV += 10; particles.burst(d.x, d.y + 1.2, d.z, 30, ['#a8946a', '#d8c08a'], { s1: 6, size: 0.09, l1: 0.9 }); }
  }
  const archery = createArchery(G, { targets, onHitFx: elemFx }); G.archery = archery;
  const arrows = archery.list;

  const tipV = new THREE.Vector3();
  function tipPos() { if (knight.arrowTip && knight.arrowTip.visible !== false) { knight.arrowTip.getWorldPosition(tipV); if (tipV.y > P.y + 0.5) return tipV; } return tipV.set(P.x + Math.sin(P.aimYaw) * 0.9, P.y + 1.4, P.z + Math.cos(P.aimYaw) * 0.9); }
  // while drawing, motes of the element are pulled into the arrowhead: more and faster as the draw fills
  function gather(dt) {
    const tp = tipPos(), c = new THREE.Color(ELEM[P.elem].col), n = Math.random() < dt * (10 + P.draw * 40) ? 1 + (P.draw >= 1 ? 1 : 0) : 0;
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = (Math.random() - 0.5) * 2, r = 0.7 + Math.random() * 0.5, life = 0.22 + Math.random() * 0.1;
      const ox = Math.cos(th) * r, oy = ph * r * 0.6, oz = Math.sin(th) * r;
      particles.add.spawn({ x: tp.x + ox, y: tp.y + oy, z: tp.z + oz, vx: -ox / life, vy: -oy / life, vz: -oz / life, drag: 0, life, size: 0.05 + P.draw * 0.04, a: 1, col: c });
    }
  }

  // heavy-attack charge: embers drawn into the blade (more and faster as it fills), a rising hum, and when full
  // a steady shimmer plus dust curling around the feet
  const bt = new THREE.Vector3();
  function chargeFx(dt, A) {
    if (knight.bladeTip) knight.bladeTip.getWorldPosition(bt); else bt.set(P.x, P.y + 1, P.z);
    const c = A.charge, n = Math.random() < dt * (12 + c * 40) ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const th = Math.random() * 6.283, r = 0.9 + Math.random() * 0.6, life = 0.28 + Math.random() * 0.12, ox = Math.cos(th) * r, oz = Math.sin(th) * r, oy = (Math.random() - 0.3) * 0.8;
      particles.add.spawn({ x: bt.x + ox, y: bt.y + oy, z: bt.z + oz, vx: -ox / life - oz * 1.5, vy: -oy / life, vz: -oz / life + ox * 1.5, drag: 0, life, size: 0.05 + c * 0.04, a: 1, col: new THREE.Color(c >= 1 ? '#fff4d8' : '#ffb050') });
    }
    if ((A.humT = (A.humT || 0) - dt) <= 0) { A.humT = 0.12; sfx('creak', 0.3 + c * 0.7); }
    if (A.full && Math.random() < dt * 14) { const th = Math.random() * 6.283; particles.puff(P.x + Math.cos(th) * 0.9, P.y, P.z + Math.sin(th) * 0.9, 1, '#9a8a70', { s: 0.6 }); }
  }

  /* ---------- stamina ---------- */
  const COST = { 1: STAM.swing, 2: STAM.swing, 3: STAM.swing3, air: STAM.air, heavy: 0, flurry: STAM.heavy, skill: STAM.skill, dash: STAM.dash, jump: STAM.jump };
  function denyStam() { if (P.stamDeny <= 0.1) { sfx('thunk'); } P.stamDeny = 0.45; }
  G.stam = { can: () => canAct(P.stam), spend: k => spend(P.stam, COST[k] ?? k), deny: denyStam, refill: () => { P.stam.v = P.stam.max; P.stam.winded = 0; } };
  G.refillFlasks = () => { P.flasks = FLASK.n; };

  /* ---------- sword ---------- */
  // hand: 'r' the sword hand · 'l' the off hand (mirrored swing) · 'b' both blades. seq / si: the combo chain it is part of
  const DUAL = [[1, 'r'], [1, 'l'], [2, 'r'], [2, 'l'], [3, 'b']], OFF = [[1, 'l'], [2, 'l'], [3, 'l']];
  function startSwing(kind, hand = 'r', seq = null, si = 0) {
    const cost = COST[kind] || 0; if (cost && !spend(P.stam, cost)) { denyStam(); P.queued = false; P.buf = 0; return false; }
    const S = SWING[kind]; P.atk = { kind, t: 0, ph: 0, hit: new Set(), S, smeared: false, charge: 0, hand, seq, si };
    const lk = G.lockTarget && G.lockTarget(), lkOk = lk && Math.hypot(lk.x - P.x, lk.z - P.z) < 8;
    const aimYaw = lkOk ? Math.atan2(lk.x - P.x, lk.z - P.z) : P.moveIn ? P.mvYaw : Math.atan2(P.ax - P.x, P.az - P.z); let best = null, score = 1e9;
    if (G.enemies) for (const e of G.enemies.list) {
      if (e.dead) continue; const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz), off = Math.abs(angDiff(Math.atan2(dx, dz), aimYaw));
      if (d < 4.2 && off < 1.25) { const sc = d + off * 2; if (sc < score) { score = sc; best = { e, d, yaw: Math.atan2(dx, dz) }; } }
    }
    P.yaw = best ? best.yaw : aimYaw;
    P.atk.lunge = best ? Math.max(0, Math.min(1.4, best.d - 1.3)) : 0;   // close the gap so swings connect
    P.queued = false; P.drawing = false; P.draw = 0; P.buf = 0;
    return true;
  }
  function swingHits() {
    const A = P.atk, W = A.hand === 'l' ? H.swL : H.sw, S = { ...A.S, range: A.S.range * W.reachK }, fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); let landed = 0;
    if (!A.chemHit && G.chemWorld) { A.chemHit = true; G.chemWorld.melee(P.x, P.z, P.yaw, S.range, S.arc); if (G.puzzles) G.puzzles.melee(P.x, P.z, P.yaw, S.range, S.arc); }   // strike a mirror to turn it
    for (const t of targets()) {
      if (A.hit.has(t.ref)) continue;
      const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz);
      if (t.meleeOk === false) continue;
      if (d - t.r > S.range || (S.arc < 6 && Math.abs(angDiff(Math.atan2(dx, dz), P.yaw)) > S.arc / 2 + Math.atan2(t.r, Math.max(d, 0.1)))) continue;
      A.hit.add(t.ref);
      const kin = G.skills && G.skills.spells.kindled;   // Kindle Blood: the blade burns and bites harder
      const crit = P.critT > 0 || A.crit;   // a hit right after a perfect dodge (or a riposte) is a critical
      const el = P.catchT > 0 ? P.catchEl : kin ? 0 : undefined;   // a caught element rides the blade
      const dmg = Math.round(S.dmg * W.dmgK * (A.hand === 'b' && A.kind === 3 ? 1.3 : 1) * (A.gc ? 1.25 : 1) * (kin ? 1.3 : 1) * (crit ? (A.crit || CRIT.afterDodge) : 1));
      t.hit(dmg, dx || fx, dz || fz, S.knock, { melee: true, heavy: A.kind === 'heavy' || A.kind === 'flurry' || A.gc, finisher: A.kind === 3 || A.kind === 'flurry', dual: A.hand === 'b', el, crit, swing: A.kind, balK: W.balK, hand: A.hand || 'r', ...(A.gc ? { bal: BAL.gcounter * (H.G.shield ? 1.4 : 1), counter: 'deflect' } : {}) });
      if (crit) { G.num(t.x, (t.y || 0) + 2.4, t.z, 'CRITICAL', true, '#fff0c0'); G.hitstop(0.1); }
      landed++;
      particles.burst(t.x - dx / (d || 1) * t.r, P.y + 1.1, t.z - dz / (d || 1) * t.r, 10, ['#fff', '#ffe2b8'], { s1: 6, size: 0.07, l1: 0.3 });
    }
    const def = G.enemies ? G.enemies.deflect(P.x, P.z, P.yaw, S.range + 0.4, S.arc + 0.5) : 0;
    if (landed) {
      if (G.skills) G.skills.onMeleeHit(landed);   // landed hits shave the skill cooldowns
      P.critT = 0;
      if (G.chargeLoop()) P.charges = Math.min(MAX_CHARGES, P.charges + 1);
      G.hitstop(A.kind === 'heavy' ? 0.09 : A.kind === 3 ? 0.07 : 0.045); G.shake(A.kind === 'heavy' ? 0.45 : A.kind === 3 ? 0.3 : 0.16); sfx('hit', A.kind === 3 || A.kind === 'heavy');
    }
    return landed + def;
  }
  function updSword(dt, inp) {
    // input: press = light attack / queue combo; hold from idle = charge heavy
    if (P.air) {   // aerial: tap = slash with a little hang (2 per jump), hold = plunge
      // press = an air slash right away (2 per jump, a little hang); keep holding ~0.18 s and it becomes the plunge
      // (see updPlunge: stall at the apex, then a committed dive and a slam)
      if (inp.attackPress && !P.plunge && P.vaultT > 0) { P.atk = null; startPlunge(); P.plunge.vault = true; P.vaultT = 0; G.num(P.x, P.y + 2.6, P.z, 'VAULT', false, '#ffe2b8'); return; }
      if ((inp.attackPress || inp.offPress) && !P.plunge) {
        if ((P.airSlash || 0) < 2 && !(P.atk && P.atk.ph < 2)) { startSwing('air', inp.attackPress ? 'r' : 'l'); P.airSlash = (P.airSlash || 0) + 1; P.vy = Math.max(P.vy * 0.35, 1.0); }
        P.airHoldT = 0;
      }
      if (P.airHoldT != null && !P.plunge) { if (inp.attackHeld) { P.airHoldT += dt; if (P.airHoldT >= AIR_HOLD) { P.airHoldT = null; P.atk = null; startPlunge(); } } else P.airHoldT = null; }
      if (P.plunge) return;
      const A0 = P.atk; if (!A0) return;
      A0.t += dt * (A0.hand === 'l' ? H.swL : H.sw).speedK; const [w0, s0, r0] = A0.S.t; A0.ph = A0.t < w0 ? A0.t / w0 : A0.t < w0 + s0 ? 1 + (A0.t - w0) / s0 : 2 + Math.min(1, (A0.t - w0 - s0) / r0);
      if (P.moveIn && A0.ph < 1.75 && A0.kind === 'air') P.yaw += angDiff(P.mvYaw, P.yaw) * (1 - Math.exp(-24 * dt));
      if (A0.kind === 'air' && A0.ph >= 1 && !A0.smeared) { A0.smeared = true; sfx('whoosh'); }
      if (A0.kind === 'air' && A0.ph >= 1 && A0.ph < 2) swingHits();
      if (A0.kind === 'plunge' && A0.ph >= 1) A0.ph = 1.5;   // hold the slam pose until we land
      if (A0.t >= w0 + s0 + r0) P.atk = null;
      return;
    }
    P.airHoldT = null;
    if (P.atkLock) { if (!inp.attackHeld) P.atkLock = false; else { P.downT = 0; return; } }   // still holding the plunge press
    if (inp.attackPress && P.gcT > 0 && P.dashT <= 0 && (!P.atk || P.atk.ph >= 2)) {   // guard counter: strike straight out of a block
      P.gcT = 0; P.guarding = false; guardRelease(P.guardS); if (startSwing(3) !== false) { P.atk.gc = true; P.atk.t = P.atk.S.t[0] * 0.5; sfx('whoosh'); G.num(P.x, P.y + 2.5, P.z, 'COUNTER', false, '#ffe2b8'); }
      return;
    }
    // dual wield: hold the off-hand button and strike = the flurry (both blades)
    if (inp.attackPress && H.dual && inp.offHeld && P.dashT <= 0) {   // (it cuts the off hand's wind-up, or follows the swing in progress)
      P.buf = 0; P.bufL = 0;
      if (!P.atk || P.atk.ph >= 2 || (P.atk.hand === 'l' && P.atk.ph < 1.3)) { startSwing('flurry', 'b'); return; }
      if (P.atk.kind !== 'flurry' && !P.atk.charging) P.queued = 'f';
    }
    if (inp.attackPress) P.buf = BUFFER;
    if (inp.offPress) P.bufL = BUFFER;
    P.bufL = Math.max(0, (P.bufL || 0) - dt);
    const chainable = P.atk && (P.atk.kind === 1 || P.atk.kind === 2 || P.atk.kind === 3 || P.atk.kind === 'heavy' || P.atk.kind === 'flurry') && !P.atk.charging;
    if (P.buf > 0) {   // the sword hand: one blade = the 1-2-3 combo; dual = right, left, right, left, both
      if (!P.atk && P.dashT <= 0) { if (H.dual) startSwing(1, 'r', DUAL, 0); else startSwing(1); }
      else if (chainable) { P.queued = 'r'; P.buf = 0; }   // after the finisher or a heavy it starts a new combo
    }
    if (P.bufL > 0) {   // the off hand's own slashes
      if (!P.atk && P.dashT <= 0) { startSwing(1, 'l', OFF, 0); P.bufL = 0; }
      else if (chainable) { P.queued = 'l'; P.bufL = 0; }
    }
    P.downT = inp.attackHeld ? P.downT + dt : 0;
    if (inp.attackHeld && P.downT > 0.32 && (!P.atk || (P.atk.ph >= 2 && !P.queued)) && P.dashT <= 0 && !inp.drawHeld && !P.drawing) {
      if (!P.atk || P.atk.kind !== 'heavy') { startSwing('heavy'); P.atk.charging = true; sfx('draw'); }
    }
    const A = P.atk; if (!A) return;
    if (A.charging) {
      A.charge = Math.min(1, A.charge + dt / 0.55); A.ph = Math.min(0.999, A.charge);   // stays in the wind-up until released P.yaw += angDiff(Math.atan2(P.ax - P.x, P.az - P.z), P.yaw) * (1 - Math.exp(-12 * dt));
      if (A.charge >= 1 && !A.full) { A.full = true; sfx('perfect'); particles.burst(P.x, P.y + 1.2, P.z, 10, ['#ffd27a', '#ff8a3d'], { s1: 2, up: 1, size: 0.07 }); particles.puff(P.x, P.y, P.z, 10, '#9a8a70', { s: 2.2 }); }
      chargeFx(dt, A);
      if (!inp.attackHeld) { if (A.charge >= 0.45) { if (spend(P.stam, STAM.heavy)) { A.charging = false; A.t = 0; A.ph = 1; } else { denyStam(); P.atk = null; } } else { P.atk = null; startSwing(1); } }
      return;
    }
    A.t += dt * (A.hand === 'l' ? H.swL : H.sw).speedK; const [w, s, r] = A.S.t;   // the weapon's swing speed
    if (P.moveIn && A.ph < 1.75) P.yaw += angDiff(P.mvYaw, P.yaw) * (1 - Math.exp(-24 * dt));   // steer the swing
    A.ph = A.t < w ? A.t / w : A.t < w + s ? 1 + (A.t - w) / s : 2 + Math.min(1, (A.t - w - s) / r);
    if (A.ph >= 1 && !A.smeared) {
      A.smeared = true; const S = A.S, col = A.kind === 'heavy' ? ELEM[P.elem].col : '#ffe9c8';
      if (A.kind === 'heavy') G.fx.slash(P.x, P.y + 0.9, P.z, P.yaw, S.a[0], S.a[1], 0.6, S.range + 0.2, col, s + 0.12, 0);   // light swings use the blade trail only
      sfx('whoosh'); P.squash = A.kind === 'heavy' ? 0.14 : 0.07;
      const step = S.step + (A.lunge || 0); P.vx += Math.sin(P.yaw) * step * 8; P.vz += Math.cos(P.yaw) * step * 8;
    }
    if (A.ph >= 1 && A.ph < 2) swingHits();
    if (A.kind === 3 && A.ph >= 1.55 && !A.impact) {   // overhead lands: ground thump
      A.impact = true; const ix = P.x + Math.sin(P.yaw) * 1.6, iz = P.z + Math.cos(P.yaw) * 1.6;
      G.shake(0.32); particles.puff(ix, world.heightAt(ix, iz), iz, 12, '#8a8478', { s: 2.4 }); particles.burst(ix, world.heightAt(ix, iz) + 0.1, iz, 8, ['#d8d0c0', '#fff4e0'], { up: 3, s1: 3, size: 0.06 }); sfx('thunk');
    }
    // combo chain as soon as the strike ends (cancel recovery) if queued
    // (the finisher and the heavy keep a short held impact beat first, then a press starts the combo again)
    const endsCombo = A.kind === 3 || A.kind === 'heavy' || A.kind === 'flurry';
    if (P.queued && A.ph >= (endsCombo ? 2.3 : 2.15)) {
      const want = P.queued === 'l' ? OFF : H.dual ? DUAL : null;
      let ok;
      if (P.queued === 'f') ok = startSwing('flurry', 'b');
      else if (want) { const i = A.seq === want && A.si + 1 < want.length && !endsCombo ? A.si + 1 : 0; ok = startSwing(want[i][0], want[i][1], want, i); }
      else ok = startSwing(endsCombo ? 1 : A.kind + 1);
      if (!ok && A.t >= w + s + r) P.atk = null;
    }
    else if (A.t >= w + s + r) P.atk = null;
    else if (P.moveIn && A.ph >= 2.4) P.atk = null;   // moving cuts the late recovery: walk out of a swing instead of standing locked in it
  }

  function plungeLand(gy) {
    const L = P.plunge || { h0: 1.5 }, fall = clamp(L.h0, 0.5, 5), vault = !!L.vault, dmg = Math.round((22 + fall * 5) * (vault ? 1.3 : 1)), R = 2.6 + fall * 0.25;
    if (vault) { G.num(P.x, P.y + 2.8, P.z, 'VAULT STOMP', true, '#ffd36b'); G.hitstop(0.1); }
    P.atk = null; P.plunge = { ph: 'land', t: 0, h0: L.h0 }; P.vx = P.vz = 0;
    G.shake(0.35 + fall * 0.05); G.hitstop(0.06); sfx('slam', fall);
    // radial shockwave: rings that expand evenly from the impact (no sweeping smear: that read as a spin)
    if (G.archery) { G.archery.ring(P.x, gy + 0.08, P.z, 0, 1, 0, '#ffe2b8', R / 1.25, 0.32); G.archery.ring(P.x, gy + 0.06, P.z, 0, 1, 0, '#a08a68', (R + 1) / 1.25, 0.55); }
    crackDecal(P.x, gy, P.z, 2.4 + fall * 0.35);
    particles.puff(P.x, gy, P.z, 22, '#8a8478', { s: 3.4 });
    particles.burst(P.x, gy + 0.1, P.z, 22, ['#5e5040', '#7a6a52', '#9a8a6a'], { up: 5, upR: 4, s1: 4, g: 22, size: 0.1, l1: 0.6 });   // ground chunks
    particles.burst(P.x, gy + 0.3, P.z, 14, ['#ffd27a', '#fff4e0'], { up: 3, s1: 7, size: 0.07, l1: 0.3 });
    for (const t of targets()) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d - t.r < R) t.hit(dmg, dx || 1, dz, 10, vault ? { melee: true, heavy: true, swing: 'plunge', bal: BAL.stomp, counter: 'stomp', stumble: 1.0 } : { melee: true, heavy: true, swing: 'plunge' }); }
    if (G.elemental) G.elemental.groundBlast(P.x, P.z, 3.2);
  }
  // Plunge, built like the classic down-thrusts: a brief stall at the apex (anticipation: sword overhead,
  // knees tucked), a committed fast dive (blade down, stretched body, afterimages), a heavy impact (kneel,
  // sword planted, shockwave, cracks) and a short landing lag that a dash can cancel.
  const PL_RISE = 0.16, PL_LAND = 0.42;
  function startPlunge() {
    P.plunge = { ph: 'rise', t: 0, h0: P.h }; P.atk = { kind: 'plunge', t: 0, ph: 0, hit: new Set(), S: SWING.plunge, charge: 0 };
    P.drawing = false; P.draw = 0; P.autoRel = false; P.vy = Math.max(P.vy * 0.3, 2.2); P.inv = 0.7; P.atkLock = true; sfx('draw');
  }
  function updPlunge(dt) {
    const L = P.plunge; if (!L) return; L.t += dt;
    if (L.ph === 'rise') {
      P.vy *= Math.exp(-9 * dt);   // stall: hang in the air (gravity is skipped during the rise)
      if (L.t >= PL_RISE) { L.ph = 'fall'; L.t = 0; L.h0 = Math.max(L.h0, P.h); P.vy = -9; sfx('whoosh'); G.shake(0.06); }
    } else if (L.ph === 'fall') {
      P.vy = Math.max(P.vy - 120 * dt, -34);
      if (Math.random() < 0.7) particles.add.spawn({ x: P.x + (Math.random() - 0.5) * 0.6, y: P.y + 0.4 + Math.random() * 1.4, z: P.z + (Math.random() - 0.5) * 0.6, vy: 6, drag: 2, life: 0.18, size: 0.05, a: 0.7, col: new THREE.Color('#fff0d8') });   // speed streaks rushing up
    } else if (L.ph === 'land') {
      if (L.t >= PL_LAND) P.plunge = null;
    }
  }
  const crackTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(20,14,10,.55)'); g.addColorStop(0.35, 'rgba(20,14,10,.25)'); g.addColorStop(1, 'rgba(20,14,10,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(14,10,8,.85)'; x.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      let a = i / 11 * Math.PI * 2 + Math.random() * 0.3, r = 14, px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r, w = 5;
      const end = 100 + Math.random() * 20;
      while (r < end) { const qx = px, qy = py; r += 12 + Math.random() * 14; a += (Math.random() - 0.5) * 0.5; px = 128 + Math.cos(a) * r; py = 128 + Math.sin(a) * r; x.lineWidth = w; x.beginPath(); x.moveTo(qx, qy); x.lineTo(px, py); x.stroke(); w = Math.max(1, w - 0.7); }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const cracks = [];
  function crackDecal(x, y, z, size) {
    let c = cracks.find(o => o.t <= 0);
    if (!c) { c = { m: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), t: 0 }; scene.add(c.m); cracks.push(c); }
    c.m.position.set(x, y + 0.03, z); c.m.rotation.y = Math.random() * 6.28; c.m.scale.setScalar(size); c.t = 3; c.m.visible = true; c.m.material.opacity = 1;
  }
  function updCracks(dt) { for (const c of cracks) { if (c.t <= 0) continue; c.t -= dt; c.m.material.opacity = Math.min(1, c.t / 0.8); if (c.t <= 0) c.m.visible = false; } }

  /* ---------- damage taken ---------- */
  // Every blow resolves through logic/combat.js: what the attack is (strike / sweep / thrust / slam / peril) against what
  // the Knight is doing (dashing, airborne, guarding, and how freshly the guard went up). Returns true when the blow is
  // spent (it hit, was guarded or deflected), so the attacker doesn't land it again; false when it was dodged or jumped.
  // ---- hands (logic/gear.js): what each hand holds right now, and its guard ----
  let HANDS = GEAR.validate(GEAR.DEFAULT_HANDS); const H = { init: false };
  function syncHands(h) {
    HANDS = GEAR.validate(h); const a = GEAR.active(HANDS);
    Object.assign(H, { R: a.R, L: a.L, fR: GEAR.famOf(a.R), fL: GEAR.famOf(a.L), guard: GEAR.guardOf(a.R, a.L) });
    H.G = GEAR.GUARDS[H.guard]; H.sw = GEAR.swordStats(a.R); H.swL = GEAR.swordStats(a.L); H.dual = H.fR === 'sword' && H.fL === 'sword';
    if (H.fL !== 'bow' && P.drawing) { P.drawing = false; P.draw = 0; P.autoRel = false; }
  }
  syncHands(GEAR.DEFAULT_HANDS);
  G.onHands = h => syncHands(h);
  G.leftFam = () => H.fL; G.handsNow = () => H;
  // spell seals: how strong and how dear spells are with what is held; casts come out of the seal's hand
  G.spellK = school => GEAR.spellK(H.R, H.L, school);
  G.sealSide = () => GEAR.sealHand(H.R, H.L);
  G.castHand = v => (GEAR.sealHand(H.R, H.L) === 'r' && knight.handR ? knight.handR(v) : knight.handL(v));
  const setHands = h => (G.setHands ? G.setHands(h) : syncHands(h));
  // swap one hand to its other slot: a quick draw from where the item rides (not mid-swing, mid-draw or mid-skill)
  function swapHand(side) {
    if ((P.atk && P.atk.ph < 2 && !P.atk.charging) || P.plunge || P.skill || P.drinkT > 0) return;
    const h = JSON.parse(JSON.stringify(HANDS));
    if (!GEAR.swap(h, side)) { sfx('thunk'); G.num(P.x, P.y + 2.4, P.z, (side === 'r' ? 'right' : 'left') + ' hand: nothing to swap to', false, '#bfb3a0'); return; }
    P.atk = null; P.guarding = false; P.drawing = false; P.draw = 0; P.swapT = 0.3;
    setHands(h); const id = GEAR.active(h)[side === 'r' ? 'R' : 'L'];
    if (knight.sheathed) knight.setSheathed(false, false);
    sfx('draw'); G.num(P.x, P.y + 2.4, P.z, GEAR.ITEMS[id].name, false, '#e8dcc0'); knight.swapAnim && knight.swapAnim(side);
  }
  // skills need the gear: bow skills a bow in the left hand, sword skills a sword in the right (taken from the other
  // slot of that hand if it is there) → true, or the missing family ('bow' / 'sword')
  G.gearFor = A => {
    if (A.type === 'spell') return true;
    const side = A.bow ? 'l' : 'r', fam = A.bow ? 'bow' : 'sword';
    if ((side === 'l' ? H.fL : H.fR) === fam) return true;
    const h = JSON.parse(JSON.stringify(HANDS));
    if (GEAR.bringOut(h, side, fam)) { setHands(h); sfx('draw'); return true; }
    return fam;
  };

  // kind: an attack { kind, dmg, el, src } or the old strings ('ground' = low, can be jumped).
  const tipW = new THREE.Vector3();
  // where a block or parry sparks: the shield's face, else the blade
  const guardPoint = v => { if (H.G.shield && knight.bones.shieldL) { knight.bones.shieldL.getWorldPosition(v); v.x += Math.sin(P.yaw) * 0.25; v.z += Math.cos(P.yaw) * 0.25; } else if (knight.bladeTip) knight.bladeTip.getWorldPosition(v); else v.set(P.x + Math.sin(P.yaw) * 0.6, P.y + 1.3, P.z + Math.cos(P.yaw) * 0.6); return v; };
  G.hurtPlayer = (dmg, fx, fz, kind) => {
    const atk = kind && typeof kind === 'object' ? { ...kind, dmg: kind.dmg || dmg } : { kind: kind === 'ground' ? 'sweep' : 'strike', dmg };
    if (P.ghost || G.god() || P.hp <= 0) return false;
    const dashing = P.dashAge <= DASH_IFRAMES;
    if (!dashing && P.inv > 0) { G.lastDefence = 'inv'; return true; }   // just hit, plunging, getting up: the blow is spent (one hit per swing)
    if (!dashing) {
      const sk = G.skills ? G.skills.onHurt(atk.dmg, fx, fz, atk.kind) : null;
      if (sk === 'reflect') { if (!atk.proj && (atk.kind === 'strike' || atk.kind === 'thrust')) counterHit(atk.src, Math.round(atk.dmg * 0.6), { bal: BAL.deflect, counter: 'deflect', el: 1, recoil: true }); return true; }   // Rime Ward
      if (sk === 'block') return true;   // Iron Vow caught it
      if (sk === 'armor') {   // mid-skill: take the damage without flinching
        P.hp = Math.max(0, P.hp - Math.round(atk.dmg * 0.7)); P.inv = 0.35; knight.flash(); G.shake(0.25); sfx('hit');
        particles.burst(P.x, P.y + 1.1, P.z, 10, ['#ff5a4a', '#ffd0c0'], { s1: 4, size: 0.07 });
        if (P.hp <= 0) { G.skills.cancel(); G.onDeath && G.onDeath(); }
        return true;
      }
    }
    const toA = Math.atan2(fx - P.x, fz - P.z), front = Math.abs(angDiff(toA, P.yaw)) < H.G.arc;   // a tower shield covers more of you
    const dashToward = dashing && P.dashDir && (P.dashDir[0] * Math.sin(toA) + P.dashDir[1] * Math.cos(toA)) > 0.5;
    const r = resolveHit(atk, { dashing, dashAge: P.dashAge, dashToward, airH: P.h, guarding: P.guarding, guardAge: P.guardS.age, win: deflectWindow(P.guardS, H.G.win), guard: H.G, stamina: P.stam.v, front });
    const awayX = P.x - fx, awayZ = P.z - fz, al = Math.hypot(awayX, awayZ) || 1;
    G.lastDefence = r.out;
    { const br = atk.src && atk.src.brain; if (br) BRAIN.observe(br, r.out === 'guard' ? (H.G.shield ? 'block' : 'guard') : r.out === 'deflect' ? (r.parry ? 'parry' : 'deflect') : r.out === 'dodged' || r.out === 'perfectDodge' || r.out === 'pierce' ? 'dodge' : ''); }   // a boss learns how you answer it
    switch (r.out) {
      case 'perfectDodge': case 'pierce':
        if (!P.pdDone) {   // once per dash: a beat of slow time, the dash's stamina back, and the next blow is a critical
          P.pdDone = true; refund(P.stam, STAM.dash); P.critT = r.out === 'pierce' ? CRIT.pierceT : CRIT.afterDodgeT; knight.afterimage();
          G.slowmo && G.slowmo(0.3, 0.35); sfx('perfect'); G.num(P.x, P.y + 2.5, P.z, r.out === 'pierce' ? 'PIERCE' : 'PERFECT', true, '#cfe8ff');
          if (r.out === 'pierce') { counterHit(atk.src, 6, { bal: BAL.pierce, counter: 'pierce', stumble: 1.2 }); if (G.onPierce) G.onPierce(atk, fx, fz); }
        }
        return false;
      case 'dodged': return false;
      case 'jumped': P.vaultT = 0.7; if (G.onJumped) G.onJumped(atk, fx, fz); return false;
      case 'deflect': {
        refund(P.stam, -r.stam); P.inv = 0.12; P.deflectT = 0.2;
        guardPoint(tipW);
        particles.burst(tipW.x, tipW.y, tipW.z, 16, ['#ffffff', '#ffe9a8', '#ffc870'], { s1: 7, size: 0.06, l1: 0.25 });
        G.hitstop(r.parry ? 0.12 : 0.09); G.shake(r.parry ? 0.3 : 0.22); sfx('clink'); sfx('perfect'); G.num(P.x, P.y + 2.4, P.z, r.parry ? 'PARRY' : 'DEFLECT', true, '#fff4d0');
        if (r.parry) { G.lastDefence = 'parry'; P.critT = 1.0; P.gcT = 1.0; }   // a shield parry leaves the foe open: the next blow (a guard counter too) is a critical
        if (r.catch != null) { P.catchEl = r.catch; P.catchT = 6; G.num(P.x, P.y + 2.9, P.z, 'caught ' + ELEM[r.catch].name, false, ELEM[r.catch].col); }
        if (!atk.proj) counterHit(atk.src, r.parry ? 6 : 4, r.parry ? { bal: BAL.parry, counter: 'deflect', stumble: 1.0 } : { bal: atk.kind === 'thrust' ? BAL.deflectThrust : BAL.deflect, counter: 'deflect', recoil: true });
        if (r.parry && G.onParry) G.onParry(atk, fx, fz); if (G.onDeflect) G.onDeflect(atk, fx, fz);
        return true;
      }
      case 'guard':
        spend(P.stam, r.stam); P.inv = 0.15; P.gcT = 0.7; G.lastDefence = H.G.shield ? 'block' : 'guard'; P.vx += awayX / al * (r.stagger ? 7 : 4); P.vz += awayZ / al * (r.stagger ? 7 : 4); sfx('clink'); G.shake(r.stagger ? 0.25 : 0.12); if (r.stagger) P.stunT = 0.3;
        guardPoint(tipW); particles.burst(tipW.x, tipW.y, tipW.z, H.G.shield ? 9 : 6, ['#ffe9a8', '#ffffff'], { s1: 3, size: 0.05, l1: 0.2 }); if (H.G.shield) sfx('thunk');
        if (r.dmg > 0) { P.hp = Math.max(0, P.hp - r.dmg); knight.flash(); if (P.hp <= 0) { G.onDeath && G.onDeath(); } }
        return true;
      case 'guardBreak':
        P.stam.v = 0; P.stam.winded = STAM.windT; P.guarding = false; guardRelease(P.guardS); P.stunT = 0.8; P.inv = 0.35;
        P.hp = Math.max(0, P.hp - r.dmg); knight.flash(); P.vx += awayX / al * 6; P.vz += awayZ / al * 6; G.hitstop(0.08); G.shake(0.4); sfx('thunk'); sfx('hit');
        G.num(P.x, P.y + 2.4, P.z, 'GUARD BROKEN', true, '#ff8a6a'); if (P.hp <= 0) { G.onDeath && G.onDeath(); }
        return true;
    }
    // hit or knockdown
    const down = r.out === 'knockdown';
    P.hp = Math.max(0, P.hp - r.dmg); P.inv = down ? 0.5 : 0.35; P.hurtT = 0.4; knight.flash();
    if (down) { P.knockT = 1.0; P.guarding = false; P.atk = null; P.squash = 0.2; G.num(P.x, P.y + 2.4, P.z, 'DOWN', false, '#ffb0a0'); }
    if (P.drinkT > FLASK.drink - 0.55) P.drinkT = 0;   // hit before the draught took: wasted
    P.vx += awayX / al * (down ? 12 : 9); P.vz += awayZ / al * (down ? 12 : 9); P.atk = null; P.drawing = false; P.draw = 0;
    G.hitstop(0.07); G.shake(down ? 0.6 : 0.5); sfx('hit', true);
    particles.burst(P.x, P.y + 1.1, P.z, 16, ['#ff5a4a', '#ffd0c0'], { s1: 5, size: 0.08 });
    if (P.hp <= 0) { G.onDeath && G.onDeath(); }
    return true;
  };

  function tryMove(nx, nz) {
    if (P.ghost) { P.x = clamp(nx, -20, world.N + 20); P.z = clamp(nz, -20, world.N + 20); return; }
    const ok = (ax, az, bx, bz) => {
      if (!P.air) return world.canStep(ax, az, bx, bz);
      if (world.isVoid(bx, bz) || (world.block && world.block(bx, bz))) return false; const w = world.waterAt(bx, bz);
      return world.heightAt(bx, bz) <= P.y + 0.35 && !(w && w.depth > 0.55 && P.y < w.level + 0.2);
    };
    if (ok(P.x, P.z, nx, P.z)) P.x = nx;
    if (ok(P.x, P.z, P.x, nz)) P.z = nz;
    for (const c of G.colliders) { if (c.noBody || (P.mom && c.tree) || P.y - world.heightAt(c.x, c.z) > (c.h || 2.5)) continue;   /* a Vine Hook fling vaults past tree trunks */ /* jumped over it */ const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.35; if (d < r && d > 1e-4) { const nx2 = c.x + dx / d * r, nz2 = c.z + dz / d * r; if (ok(P.x, P.z, nx2, nz2)) { P.x = nx2; P.z = nz2; } } }
  }

  // inp: { mx, mz, aim, drawHeld, fire, dash, elem, walk, attackPress, attackHeld }
  function update(dt, inp) {
    if (P.hp <= 0) { knight.update({ dt, move: 0, speed: 0, aim: false, aimYaw: P.yaw, yaw: P.yaw, draw: 0, dashT: 0, elemCol: ELEM[P.elem].col, wind: G.wind, canFire: false, roll: 0 }); archery.update(dt); return; }
    if (inp.elem != null && inp.elem !== P.elem) { P.elem = inp.elem; sfx('ui'); G.num(P.x, P.y + 2.6, P.z, ELEM[P.elem].name, false, ELEM[P.elem].col); }
    P.dashAge += dt; P.critT = Math.max(0, P.critT - dt); P.catchT = Math.max(0, P.catchT - dt); P.stamDeny = Math.max(0, P.stamDeny - dt); P.vaultT = Math.max(0, (P.vaultT || 0) - dt); P.deflectT = Math.max(0, (P.deflectT || 0) - dt);
    if (!H.init && G.hands) { H.init = true; syncHands(G.hands()); }
    tickGuard(P.guardS, dt); tickStamina(P.stam, dt, P.guarding, G.staminaK ? G.staminaK() : 1);
    // hands: swaps, and what the left-hand button means for the item held there
    P.swapT = Math.max(0, (P.swapT || 0) - dt);
    if (inp.swapR) swapHand('r'); if (inp.swapL) swapHand('l');
    if (P.swapT > 0) inp = { ...inp, attackPress: false, attackHeld: false, drawHeld: false, fire: false, leftPress: false, leftHeld: false };
    if (H.fL !== 'bow') inp = { ...inp, drawHeld: false, fire: false, loose: false };
    if (H.fL === 'shield') inp = { ...inp, guard: inp.guard || inp.leftHeld, guardPress: inp.guardPress || inp.leftPress };   // shield: right click blocks / parries
    if (H.fL === 'sword') inp = { ...inp, offPress: inp.leftPress, offHeld: inp.leftHeld };   // a sword in the left hand: right click slashes with it
    if (H.fR !== 'sword') inp = { ...inp, rightPress: inp.attackPress, rightHeld: inp.attackHeld, attackPress: false, attackHeld: false };   // a seal in the right hand casts instead (see updSeal)
    // knocked down / guard broken: no control (from a knockdown, a dash after a moment = a get-up roll)
    if (P.knockT > 0 || P.stunT > 0) {
      const roll = P.knockT > 0 && inp.dash && P.knockT < 0.75;
      P.knockT = Math.max(0, P.knockT - dt); P.stunT = Math.max(0, P.stunT - dt); P.hurtT = Math.max(P.hurtT, 0.3);
      inp = { ...inp, mx: 0, mz: 0, attackPress: false, attackHeld: false, jump: false, drawHeld: false, fire: false, skill: null, guard: false, guardPress: false, flask: false, sprint: false, dash: roll };
      if (roll) { P.knockT = 0; P.freeDash = true; }
    }
    // flask: a slow draught (walk slowly; a hit before it takes wastes it)
    if (inp.flask && P.drinkT <= 0) {
      if (P.flasks > 0 && !P.atk && !P.skill && !P.air && P.dashT <= 0 && !P.plunge) { P.flasks--; P.drinkT = FLASK.drink; P.drank = false; P.guarding = false; sfx('ui'); }
      else if (P.flasks <= 0) { sfx('thunk'); G.num(P.x, P.y + 2.4, P.z, 'no flasks', false, '#bfb3a0'); }
    }
    if (P.drinkT > 0) {
      P.drinkT = Math.max(0, P.drinkT - dt);
      if (!P.drank && P.drinkT <= FLASK.drink - 0.55) { P.drank = true; const h = Math.min(FLASK.heal, P.max - P.hp); P.hp += h; G.num(P.x, P.y + 2.4, P.z, '+' + Math.round(h), false, '#9cf0a8'); sfx('perfect');
        particles.burst(P.x, P.y + 1, P.z, 14, ['#9cf0a8', '#fff4c0'], { up: 2, s1: 1.5, size: 0.07, l1: 0.6 }); }
      if (Math.random() < dt * 20) particles.add.spawn({ x: P.x + (Math.random() - 0.5) * 0.8, y: P.y + 0.3 + Math.random(), z: P.z + (Math.random() - 0.5) * 0.8, vy: 1.2, drag: 1, life: 0.5, size: 0.05, col: new THREE.Color('#bff5c0') });
      inp = { ...inp, attackPress: false, attackHeld: false, dash: false, jump: false, drawHeld: false, fire: false, skill: null, guard: false, guardPress: false, sprint: false };
    }
    // guard: hold to guard (blocks frontal strikes for stamina); pressing it just before a blow lands = a deflect
    if (inp.guardPress) guardPress(P.guardS);
    const canGuard = !P.air && P.dashT <= 0 && !P.drawing && !P.skill && !P.plunge && !(P.atk && P.atk.ph >= 1 && P.atk.ph < 2 && !P.atk.charging) && !(P.atk && P.atk.gc && P.atk.ph < 2.3) && P.drinkT <= 0;
    P.gcT = Math.max(0, (P.gcT || 0) - dt);
    if (inp.guard && canGuard) {
      if (P.atk) P.atk = null;   // guard cuts a wind-up, a charging spin or recovery
      if (!P.guarding && knight.sheathed) knight.setSheathed(false, false);
      P.guarding = true; P.combatT = 0;
    } else if (P.guarding) { P.guarding = false; guardRelease(P.guardS); }
    P.dashCd = Math.max(0, P.dashCd - dt); P.relT = Math.max(0, P.relT - dt); P.inv = Math.max(0, P.inv - dt); P.fireCd = Math.max(0, P.fireCd - dt); P.faceHoldT = Math.max(0, (P.faceHoldT || 0) - dt); P.hurtT = Math.max(0, P.hurtT - dt);
    updPlunge(dt); updCracks(dt);
    if (inp.aim) { P.ax = inp.aim.x; P.az = inp.aim.z; }
    P.lastAssist = P.assist; P.lastAimYaw = P.aimYaw;   // the aim as it was while the button was held
    P.assist = P.drawing && P.autoRel ? P.assistLock : inp.aimTarget || null;
    P.moveIn = Math.hypot(inp.mx, inp.mz) > 0.3; if (P.moveIn) P.mvYaw = Math.atan2(inp.mx, inp.mz);
    const want = Math.atan2(P.ax - P.x, P.az - P.z), loop = G.chargeLoop();
    // a seal's hand button casts the ready spell (the last one cast); held = keeps a charge or channel going
    { const sr = H.fR === 'seal', sl = H.fL === 'seal';
      const press = (sr && inp.rightPress) || (sl && inp.leftPress), held = (sr && inp.rightHeld) || (sl && inp.leftHeld);
      if (press && inp.skill == null && G.skills) { inp = { ...inp, skill: G.skills.readySlot, skillSrc: 'kb' }; P.sealHeld = true; }
      if (P.sealHeld) { if (held && P.skill) inp = { ...inp, skillHeld: true }; else if (!held) P.sealHeld = false; } }
    if (G.skills) inp = G.skills.update(dt, inp);   // weapon skills: casts, runs the active one, blocks what it overrides

    // how long the stick has been held, and the facing from before (a step dash keeps that facing, not the half-turn)
    if (Math.hypot(inp.mx, inp.mz) > 0.1) P.moveT = (P.moveT || 0) + dt; else { P.moveT = 0; if (P.dashT <= 0) P.restYaw = P.yaw; }
    // dash: a short burst with i-frames. Cancels attack recovery and the bow draw, not the strike itself.
    if (inp.dash && !P.freeDash && P.dashCd <= 0 && P.dashT <= 0 && !canAct(P.stam)) { denyStam(); inp = { ...inp, dash: false }; }
    if (inp.dash && P.dashCd <= 0 && P.dashT <= 0 && !(P.atk && P.atk.ph >= 1 && P.atk.ph < 2 && !P.atk.charging) && !(P.air && P.airDash) && !(P.atk && P.atk.kind === 'plunge') && !(P.plunge && P.plunge.t < 0.1)) {
      P.plunge = null;   // a dash cancels the plunge's landing lag
      if (P.freeDash) P.freeDash = false; else spend(P.stam, STAM.dash);   // (a get-up roll is free)
      P.dashAge = 0; P.pdDone = false; P.guarding = false;
      if (P.skill) G.skills.cancel();   // (only allowed in a skill's recovery)
      if (P.air) { P.airDash = true; P.vy = 0; }
      let dx = inp.mx, dz = inp.mz; if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(P.yaw); dz = Math.cos(P.yaw); }
      // In combat (locked on, bow up, mid-swing, or just after) the Knight keeps facing his target and steps
      // sideways or back, souls-style; roaming, he turns into the dash and lunges.
      const lkD = G.lockTarget && G.lockTarget(), justMoved = (P.moveT || 0) < 0.25, keepFace = !!lkD || P.drawing || inp.drawHeld || inp.aimHold || !!P.atk || P.relT > 0 || P.stanceT > 0 || ((P.combatT || 0) < 2 && justMoved);
      if (lkD) P.yaw = Math.atan2(lkD.x - P.x, lkD.z - P.z); else if (keepFace && justMoved && P.restYaw != null) P.yaw = P.restYaw;
      const dYaw = Math.atan2(dx, dz); if (!keepFace) P.yaw = dYaw; P.dashRel = angDiff(dYaw, P.yaw); P.dashKeep = keepFace;
      P.dashK = 1 - 0.08 * Math.abs(Math.sin(P.dashRel)) - 0.15 * Math.max(0, -Math.cos(P.dashRel));   // side steps and back hops a touch shorter
      const l = Math.hypot(dx, dz); P.dashDir = [dx / l, dz / l]; P.dashT = DASH_T; P.dashCd = DASH_CD; P.inv = DASH_IFRAMES; P.whip = 1.4; P.squash = -0.05; P.atk = null; P.drawing = false; P.draw = 0; P.ghostT = 0;
      sfx('dash'); particles.puff(P.x, P.y, P.z, 8, '#8a8478', { s: 1.4 }); knight.afterimage();
    }
    // sheathe / draw: toggle (H, touch, R3); attacking draws instantly; out of combat it sheathes itself
    P.combatT = (P.combatT || 0) + dt;
    if (inp.sheathe && !P.atk && !P.plunge && P.dashT <= 0 && !P.drawing) { knight.setSheathed(!knight.sheathed, true); P.combatT = knight.sheathed ? 99 : 0; }
    if (knight.sheathed && (inp.attackPress || inp.offPress)) {
      knight.setSheathed(false, false); P.combatT = 0; sfx('draw');
      if (knight.bladeTip) { knight.bladeTip.getWorldPosition(tipV); particles.burst(tipV.x, tipV.y, tipV.z, 6, ['#ffffff', '#fff0d8'], { s1: 3, size: 0.05, l1: 0.2 }); }
    }
    if (inp.attackPress || inp.offPress || P.atk || P.drawing || P.hurtT > 0) P.combatT = 0;
    if (!knight.sheathed && !knight.sheathing && P.combatT > 7 && !P.atk && !P.drawing && !P.air && !P.plunge && !G.enemies.list.some(e => !e.dead && Math.hypot(e.x - P.x, e.z - P.z) < 14) && !(G.bosses.active && !G.bosses.active.dead)) knight.setSheathed(true, true);
    P.buf = Math.max(0, P.buf - dt);
    if (P.dashT <= 0 && !(P.plunge && P.plunge.ph === 'land') && !P.skill) updSword(dt, inp); else if (inp.attackPress) P.buf = BUFFER;

    // bow: hold = draw (full draw + release in the window = perfect shot). A tap still draws visibly:
    // the Knight snaps the string back to a quick-shot draw (about 0.1 s) and looses, so taps feel like a bow,
    // not a trigger. Presses during a swing or dash are buffered; drawing cancels a swing's recovery.
    if (!(P.drawing && P.autoRel)) P.aimPt = inp.aimPt || null;   // a quick tap keeps the point it was aimed at
    const aimM = !!inp.aimMode, canShoot = !loop || P.charges >= 1, press = (inp.drawHeld && !P.prevDraw) || inp.fire; P.prevDraw = inp.drawHeld;
    if (aimM && inp.loose) P.looseBuf = 0.25; else P.looseBuf = Math.max(0, (P.looseBuf || 0) - dt);   // a click a moment early still looses
    if ((inp.drawHeld || P.bowBuf > 0 || press) && P.atk && P.atk.kind !== 'plunge' && (P.atk.ph >= 2 || P.atk.ph < 1 || P.atk.charging)) P.atk = null;   // the bow wins over a wind-up, a charging spin or recovery (not a swing already landing)
    const free = !P.atk && P.dashT <= 0 && !P.plunge;
    if (press) P.bowBuf = 0.3; else P.bowBuf = Math.max(0, (P.bowBuf || 0) - dt);
    if (!canShoot && press) { if (!P.denied) { sfx('thunk'); G.denyCharges && G.denyCharges(); } P.denied = true; P.bowBuf = 0; }
    if (free && canShoot && P.fireCd <= 0 && !P.drawing && (inp.drawHeld || P.bowBuf > 0)) {
      P.drawing = true; P.holdT = 0; P.draw = 0; P.fullT = 0; P.creakT = 0; P.relT = 0; P.bowBuf = 0; P.aimYaw = want; if (press || inp.elev != null) P.elev = 0;   // a fresh press starts flat
      P.autoRel = aimM ? false : !inp.drawHeld || inp.fire; P.assistLock = inp.aimTarget || null;   // a tap's aim + target are taken at the press   // a tap: quick draw, then loose by itself
      sfx('draw');
    }
    if (P.drawing && (P.atk || P.dashT > 0)) { P.drawing = false; P.draw = 0; P.autoRel = false; }
    if (P.drawing) {
      if (P.aimPt) { const s = tppSolve(P.autoRel ? QUICK_POW : Math.max(QUICK_POW, P.draw), P.draw >= 1 && P.fullT <= PERFECT_WIN); P.elev = s.pitch; P.aimSpeed = s.speed; P.aimReach = s.ok; }   // third person: the crosshair decides the trajectory
      else { if (inp.elev != null) P.elev = inp.elev; if (inp.elevDelta) P.elev = clamp((P.elev || 0) + inp.elevDelta, -1.25, 1.52); }
      if (aimM && !P.autoRel) {   // aiming: left click looses (an early click finishes a quick snap draw first); letting go of right lowers the bow
        if (P.looseBuf > 0) { P.looseBuf = 0; if (P.draw < QUICK_POW) { P.autoRel = true; P.assistLock = inp.aimTarget || P.lastAssist || null; } else P.looseNow = true; }
        else if (!inp.drawHeld) { P.drawing = false; P.draw = 0; P.fullT = 0; P.relT = 0; }
      }
      if (P.drawing && !aimM && !inp.drawHeld && P.draw < QUICK_POW && !P.autoRel) { P.autoRel = true; P.assistLock = P.lastAssist; P.aimYaw = P.lastAimYaw ?? P.aimYaw; }   // let go early: finish the quick draw first
      if (P.drawing) {   // (an aim-mode cancel above ends the draw this frame)
        const was = P.draw; P.draw = Math.min(1, P.draw + dt * (P.autoRel ? QUICK_RATE : 1 / DRAW_T)); if (!P.autoRel) P.aimYaw = want;
        if (P.draw >= 1) { if (was < 1) sfx('perfect'); P.fullT += dt; }
        else if (!P.autoRel && (P.creakT = (P.creakT || 0) - dt) <= 0) { P.creakT = 0.13; sfx('creak', P.draw); }
        if (!P.autoRel) gather(dt);
        if (P.drawing && (P.autoRel ? P.draw >= QUICK_POW : aimM ? P.looseNow : !inp.drawHeld)) shoot(P.autoRel ? QUICK_POW : Math.max(QUICK_POW, P.draw), !P.autoRel && P.draw >= 1 && P.fullT <= PERFECT_WIN);
      }
    }
    P.looseNow = false;
    if (P.drawing && !P.autoRel && inp.drawHeld) P.holdT = (P.holdT || 0) + dt;
    P.focusLinger = Math.max(0, (P.focusLinger || 0) - dt);
    P.aimFocus = (P.drawing && !P.autoRel && P.holdT > FOCUS_T) || P.focusLinger > 0;   // what the camera reacts to (taps never)
    if (!inp.drawHeld) P.denied = false;
    P.stanceT = Math.max(0, (P.stanceT || 0) - dt);
    const aiming = P.drawing || inp.aimHold || P.relT > 0 || (P.stanceT > 0 && !P.atk && P.dashT <= 0 && !P.moveIn);
    if (!(P.drawing && P.autoRel) && !(P.skill && P.skill.bow)) P.aimYaw = aiming || P.fireCd > 0 ? want : P.aimYaw;   // (a bow skill aims the bow itself)   // a quick shot keeps the aim it was given

    // movement
    const attacking = P.atk && (P.atk.ph < 2 || P.atk.charging);
    const plg = P.plunge ? (P.plunge.ph === 'rise' ? 0.1 : P.plunge.ph === 'fall' ? 0.3 : P.plunge.t < 0.24 ? 0 : 0.45) : 1;
    // sprint: hold Shift / B / the Dash button (a tap still dashes) while moving freely on the ground
    P.sprinting = !!inp.sprint && Math.hypot(inp.mx, inp.mz) > 0.5 && !attacking && !P.drawing && !P.plunge && P.dashT <= 0 && !P.air && !inp.walk && !P.skill && !P.guarding && canAct(P.stam);
    if (P.sprinting) spend(P.stam, STAM.sprint * dt);
    const sp = SPEED * plg * (P.sprinting ? SPRINT_K : 1) * (P.drawing ? 0.5 : 1) * (attacking ? (P.atk && P.atk.charging ? 0.17 : 0.25) : 1) * (P.ghost ? 2.4 : 1) * (inp.walk ? 0.45 : 1) * (P.guarding ? H.G.speed : 1) * (P.drinkT > 0 ? FLASK.slow : 1) * (P.knockT > 0 || P.stunT > 0 ? 0 : 1);
    const surf = !P.air && !P.ghost && G.chemSurface ? G.chemSurface(P.x, P.z) : null;   // the material underfoot
    let tvx = inp.mx * sp * (surf ? surf.slow : 1), tvz = inp.mz * sp * (surf ? surf.slow : 1);
    if (P.skill) { const k = 1 - Math.exp(-(P.skill.damp || 25) * dt); P.vx += (P.skill.vx - P.vx) * k; P.vz += (P.skill.vz - P.vz) * k; }   // the skill drives the body
    else if (P.dashT > 0) {
      P.dashT -= dt; const r = 1 - Math.max(0, P.dashT) / DASH_T, v = 21 * (P.dashK || 1) * (1 - r * 0.7);   // explosive start, quick brake
      P.vx = P.dashDir[0] * v; P.vz = P.dashDir[1] * v;
      if ((P.ghostT -= dt) <= 0) { P.ghostT = 0.045; knight.afterimage(); }
      const au = knight.aura || '#38e0cf';
      for (let k = 0; k < 2; k++) particles.add.spawn({ x: P.x - P.dashDir[0] * k * 0.25, y: P.y + 0.05, z: P.z - P.dashDir[1] * k * 0.25, vx: -P.dashDir[0] * 0.6, vz: -P.dashDir[1] * 0.6, vy: 0.05, g: 0, drag: 2, life: 0.3, size: 0.08, a: 0.45, col: new THREE.Color(au) });   // ground streak
      if (Math.random() < 0.8) particles.add.spawn({ x: P.x, y: P.y + 0.3 + Math.random() * 1.2, z: P.z, vx: -P.dashDir[0] * 2, vz: -P.dashDir[1] * 2, vy: 0.3, drag: 3, life: 0.35, size: 0.07, col: new THREE.Color(Math.random() < 0.5 ? au : '#ffffff') });
      if (P.dashT <= 0) { P.dashT = 0; if (P.dashKeep && Math.abs(P.dashRel) > 0.6) P.faceHoldT = 0.35;   // a step aside / back ends still facing the foe
        P.squash = 0.08; particles.puff(P.x, P.y, P.z, 4, '#8a8478', { s: 0.8 }); P.vx *= 0.35; P.vz *= 0.35; }
    }
    else if (surf && surf.slip) {   // ice, frozen mud, frost: little grip, and slopes slide you down
      P.vx = damp(P.vx, tvx, 1.6, dt); P.vz = damp(P.vz, tvz, 1.6, dt);
      const gx = world.baseHeight(P.x + 0.5, P.z) - world.baseHeight(P.x - 0.5, P.z), gz = world.baseHeight(P.x, P.z + 0.5) - world.baseHeight(P.x, P.z - 0.5);
      P.vx -= gx * 14 * dt; P.vz -= gz * 14 * dt;
    }
    else if (P.air && P.mom) { P.vx = damp(P.vx, tvx, 0.9, dt); P.vz = damp(P.vz, tvz, 0.9, dt); }   // flung by the Vine Hook: keep the momentum, steer a little
    else { P.vx = damp(P.vx, tvx, 14, dt); P.vz = damp(P.vz, tvz, 14, dt); }
    if (surf && surf.bounce && P.dashT <= 0 && !P.plunge) { P.air = true; P.vy = surf.bounce; P.jumped = true; P.airT = 0; P.airDash = false; P.airSlash = 0; P.squash = -0.1; P.jumpRun = 0.6; sfx('dash'); particles.burst(P.x, P.y + 0.2, P.z, 10, ['#d07a4a', '#ffd9b0'], { s1: 3, up: 2, size: 0.08 }); }   // fungus cap: boing
    if (surf && surf.hurt) { P.hotT = (P.hotT || 0) - dt; if (P.hotT <= 0) { P.hotT = 0.6; G.hurtPlayer(4, P.x - 0.1, P.z, 'ground'); } }
    const spd = Math.hypot(P.vx, P.vz);
    P.flingT = Math.max(0, (P.flingT || 0) - dt);
    if (P.zip) {   // Vine Hook: yanked along an arc to the anchor (over water too); jump on the way = fling
      const Z = P.zip; Z.t += dt; const u = Math.min(1, Z.t / Z.dur), e = Math.pow(u, 1.45), nx = Z.sx + (Z.tx - Z.sx) * e, nz = Z.sz + (Z.tz - Z.sz) * e;
      if (dt > 0) { P.vx = (nx - P.x) / dt; P.vz = (nz - P.z) / dt; } P.x = nx; P.z = nz; P.zy = Z.sy + (Z.ty - Z.sy) * e + Math.sin(Math.PI * e) * Z.arc;
      P.yaw = Math.atan2(Z.tx - Z.sx, Z.tz - Z.sz); P.air = true; P.vy = 0; P.mom = false; if (inp.jump) Z.fling = true;
      if (u >= 1) { P.zip = null; P.y = P.zy; G.zipEnd ? G.zipEnd(Z) : (P.vy = 4); }
    } else tryMove(P.x + P.vx * dt, P.z + P.vz * dt);
    if (!P.zip && inp.jump && P.flingT > 0 && G.fling) { G.fling(); inp.jump = false; }   // jump just after a zip lands: fling
    const gy = world.heightAt(P.x, P.z);
    if (P.ghost) { P.y = Math.max(gy, 0) + 0.25; P.air = false; P.vy = 0; }
    else {
      // jump: buffered press + coyote time so it never feels like it ate the input
      P.jumpBuf = inp.jump ? 0.12 : Math.max(0, P.jumpBuf - dt); P.coyote = P.air ? Math.max(0, P.coyote - dt) : 0.1;
      if (P.jumpBuf > 0 && P.coyote > 0 && !(P.atk && P.atk.ph < 2 && P.atk.kind !== 'air') && P.dashT <= 0 && !canAct(P.stam)) { P.jumpBuf = 0; denyStam(); }
      if (P.jumpBuf > 0 && P.coyote > 0 && !(P.atk && P.atk.ph < 2 && P.atk.kind !== 'air') && P.dashT <= 0) {
        spend(P.stam, STAM.jump); P.guarding = false;
        P.jumpBuf = 0; P.coyote = 0; P.air = true; P.vy = 9.2; P.airDash = false; P.airSlash = 0; P.hover = 0; P.squash = -0.06; P.atk = null;
        P.airT = 0; P.jumped = true; P.jumpRun = clamp(spd / SPEED, 0, 1.5);   // for the jump animation: standing vs running take-off
        sfx('dash'); particles.puff(P.x, gy, P.z, 6, '#8a8478', { s: 0.9 });
      }
      if (P.air) {
        const aimHover = P.drawing && P.hover < 1.1;   // drawing the bow mid-air slows the fall (aerial perfect shots)
        if (aimHover) P.hover += dt;
        if (P.zip) { P.y = P.zy; P.vy = 0; }
        else if (P.dashT <= 0 && !(P.plunge && P.plunge.ph === 'rise')) P.vy -= (aimHover ? 7 : P.vy > 0 ? 26 : 34) * dt;
        if (aimHover) P.vy = Math.max(P.vy, -1.6);
        if (G.steamUp && G.steamUp(P.x, P.y, P.z) && !(P.plunge && P.plunge.ph !== 'rise')) P.vy = Math.min(6, P.vy + 44 * dt);   // steam carries you up
        if (!P.zip) P.y += P.vy * dt;
        if (P.y < gy && P.zip) P.y = P.zy = gy;   // the arc never dips into the ground
        if (P.y <= gy && P.vy <= 0 && !P.zip) {   // landing
          P.mom = false;
          const impact = -P.vy; P.landT = 0.34; P.landV = impact;   // landing absorb (legs bend by how hard we hit)
          P.y = gy; P.air = false; P.vy = 0; P.squash = 0.05 + clamp(impact / 14, 0, 1) * 0.06; particles.puff(P.x, gy, P.z, 4 + Math.round(clamp(impact / 14, 0, 1) * 8), '#8a8478', { s: 0.8 + clamp(impact / 14, 0, 1) });
          if (P.atk && P.atk.kind === 'plunge') { plungeLand(gy); P.squash = 0.24; } else sfx('thunk');
        }
      } else if (gy < P.y - 0.6) { P.air = true; P.vy = 0; P.airDash = false; P.airSlash = 0; P.airT = 0; P.jumped = false; P.jumpRun = clamp(spd / SPEED, 0, 1.5); }   // walked off a ledge
      else P.y = damp(P.y, gy, 25, dt);
    }
    P.h = Math.max(0, P.y - gy); if (P.air) P.airT = (P.airT || 0) + dt; P.landT = Math.max(0, (P.landT || 0) - dt);
    const lk = G.lockTarget && G.lockTarget();
    if (lk && !P.atk && P.dashT <= 0 && !P.drawing) P.yaw += angDiff(Math.atan2(lk.x - P.x, lk.z - P.z), P.yaw) * (1 - Math.exp(-14 * dt));   // locked: face the target, strafe
    else if (spd > 0.4 && !P.drawing && !P.atk && P.dashT <= 0 && !(P.faceHoldT > 0) && !P.guarding) P.yaw += angDiff(Math.atan2(P.vx, P.vz), P.yaw) * (1 - Math.exp(-12 * dt));
    if (P.drawing || P.relT > 0) P.yaw += angDiff(P.drawing ? want : P.aimYaw, P.yaw) * (1 - Math.exp(-(P.autoRel ? 20 : 10) * dt));
    P.move = P.atk && !P.atk.charging && !P.atk.upper ? 0 : clamp(spd / SPEED, 0, 1.4);   // charging a heavy still walks (crouched shuffle)   // knight reads speed for stride length
    if (P.move > 0.5 && Math.random() < dt * 6 && !P.ghost) particles.puff(P.x, P.y, P.z, 1, '#8a8478', { s: 0.4 });
    P.squash = damp(P.squash, 0, 10, dt);
    const whip = P.whip; P.whip = 0;
    knight.root.position.set(P.x, P.y, P.z);
    if (knight.stepEvt) { const e = knight.stepEvt; knight.stepEvt = null; if (spd > 4.5) particles.puff(e.x, e.y, e.z, spd > 6.5 ? 3 : 1, '#9a8a70', { s: spd > 6.5 ? 1.1 : 0.6 }); }   // dust on footfalls when running / sprinting
    knight.update({ dt, ground: gy, air: P.air ? { vy: P.vy, t: P.airT || 0, h: P.h, run: P.jumpRun || 0, jumped: !!P.jumped } : null, land: P.landT > 0 ? { k: P.landT / 0.34, v: P.landV || 0, moving: spd / SPEED } : null, move: P.air ? 0 : P.move, speed: P.air ? 0 : spd, aim: aiming, aimYaw: P.aimYaw, yaw: P.yaw, draw: P.draw, perfect: P.draw >= 1 && P.fullT <= PERFECT_WIN, dashT: 0, roll: 0, dash: P.dashT > 0 ? 1 - P.dashT / DASH_T : 0, dashRel: P.dashRel || 0, throwK: P.throwT > 0 ? 1 - P.throwT / 0.32 : 0, rel: P.relT > 0 ? 1 - P.relT / REL_T : 0, hurt: P.hurtT > 0 ? P.hurtT / 0.4 : 0,
      atk: P.atk && !P.plunge ? { kind: P.atk.kind, ph: P.atk.ph, charge: P.atk.charge, pose: P.atk.pose, hand: P.atk.hand, mirror: P.atk.mirror, spin: P.atk.spin, glow: P.atk.glow, trail: P.atk.trail, upper: P.atk.upper }
        : P.guarding || P.deflectT > 0 ? { kind: 'skill', pose: H.G.shield ? PS.shield : H.dual ? PS.cross : PS.guard, ph: P.deflectT > 0 ? 1 + (1 - P.deflectT / 0.2) : Math.min(2, P.guardS.age < 0.08 ? 1 + P.guardS.age / 0.08 : 2), charge: 0, upper: true, glow: P.deflectT > 0 ? 1 : 0 } : null, lift: P.skill ? P.skill.lift : 0, trailLife: P.skill ? 0.22 : undefined, plunge: P.plunge ? { ph: P.plunge.ph, t: P.plunge.t } : null, charges: G.chargeLoop() ? P.charges : 0, trailCol: P.skill ? P.skill.col : P.catchT > 0 ? ELEM[P.catchEl].col : P.atk && P.atk.kind === 'heavy' ? ELEM[P.elem].col : '#fff0d8', elemCol: ELEM[P.elem].col, wind: G.wind, whip, squash: P.squash, canFire: P.fireCd <= 0, heightAt: world.heightAt, mvYaw: Math.atan2(P.vx, P.vz), strafe: ((G.lockTarget && G.lockTarget()) || (P.atk && P.atk.upper) || P.guarding) && spd > 0.4 && (!P.atk || P.atk.upper) ? angDiff(Math.atan2(P.vx, P.vz), P.yaw) : null, elev: P.drawing ? P.elev || 0 : P.relT > 0 ? P.shotElev || 0 : 0 });
    // bow charge ring: fills while drawing, flashes white for the perfect window, dulls if held too long
    const tppAim = !!P.aimPt, lobbing = P.drawing && !tppAim && Math.abs(P.elev || 0) > 0.03;
    const pm = G.pathMode ? G.pathMode() : 'faint', PATH = { clear: { a: 0.85, landA: 1 }, faint: { a: 0.28, landA: 0.35 } }[pm];   // third person: the flight path, as clear / faint / off
    if (tppAim) archery.updArc(dt, { active: P.drawing && !!PATH, tpp: true, speed: P.aimSpeed, x: P.x, y: P.y + 1.38, z: P.z, yaw: P.aimYaw, pitch: P.elev || 0, power: Math.max(QUICK_POW, P.draw), el: P.elem, mode: 'full', a: PATH ? PATH.a : 0, landA: PATH ? PATH.landA : 0 });
    else archery.updArc(dt, { active: lobbing, x: P.x, y: P.y + 1.38, z: P.z, yaw: P.aimYaw, pitch: P.elev || 0, power: Math.max(QUICK_POW, P.draw), el: P.elem, mode: G.arcMode ? G.arcMode() : 'full' });
    archery.updGuide(dt, { assist: !!P.assist, x: P.x, y: P.y, z: P.z, yaw: P.aimYaw, active: !tppAim && !lobbing && (P.drawing || (inp.aimHold && !P.atk)), draw: P.drawing ? P.draw : 0, perfect: P.drawing && P.draw >= 1 && P.fullT <= PERFECT_WIN, over: P.drawing && P.draw >= 1 && P.fullT > PERFECT_WIN, el: P.elem });
    if (G.chargeRing && G.showChargeRing) G.chargeRing.update(P.x, P.y, P.z, P.drawing, P.draw, P.draw >= 1 ? (P.fullT <= PERFECT_WIN ? 1 : 2) : 0, dt);
    archery.update(dt);
  }
  function teleport(x, z) { if (G.skills) G.skills.cancel(); P.x = x; P.z = z; P.y = world.heightAt(x, z); P.vx = P.vz = 0; knight.root.position.set(P.x, P.y, P.z); knight.root.updateMatrixWorld(true); knight.resetCape(); }
  return { P, update, teleport, arrows, targets };
}
