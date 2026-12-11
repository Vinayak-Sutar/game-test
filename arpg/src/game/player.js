// The player: movement, dash, jump, stamina, the sword (light combo, charged heavy, riposte), the Ward (off-hand seal:
// tap = perfect window, hold = barrier), two flasks, and the casting pipeline:
//   tap a spell key  → soft lock: the locked foe, else the foe nearest the cursor, else the cursor point
//   hold a spell key → deliberate: its shape shows on the ground (circle / line), Ember Bolt charges; release casts there
//   every cast has a windup; a hit during it interrupts and refunds half the mana; a dash cancels it the same way
// Every action is a commitment: only a dash (stamina) gets you out of a swing or a cast.
import * as THREE from 'three';
import { PS, phase } from './poses.js';
import { SPELLS } from './spells.js';
import { DECALS } from '../vfx/textures.js';
import { createStamina, spendStamina, drainStamina, tickStamina, hasStamina, STAM, wardHit, WARD, interruptRefund } from './combat.js';
import { MANA, FLASK, manaRegen } from './stats.js';
import { takenK } from './tuning.js';
import { NSPELL } from '../engine/input.js';
import { sfx } from '../engine/audio.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const SPEED = 5.4, DASH_T = 0.22, DASH_D = 5.2, JUMP_V = 9.2, TAP_T = 0.18, HEAVY_T = 0.25;
const SCR_R = [Math.SQRT1_2, -Math.SQRT1_2], SCR_F = [-Math.SQRT1_2, -Math.SQRT1_2];   // screen right / up on the ground

// the sword: three light strikes, then the heavy (held) and the riposte
const LIGHT = [
  { kind: 1, w: 0.12, s: 0.07, r: 0.3, dmg: 18, poise: 10, reach: 2.8, arc: 2.3, flip: false, roll: 0.25, lunge: 3.5 },
  { kind: 2, w: 0.11, s: 0.07, r: 0.3, dmg: 18, poise: 10, reach: 2.8, arc: 2.3, flip: true, roll: -0.25, lunge: 3.5 },
  { kind: 3, w: 0.2, s: 0.08, r: 0.4, dmg: 28, poise: 16, reach: 3.0, arc: 1.5, slam: true, lunge: 2.5 },
];

export function createPlayer(G, spawn) {
  const { fx, input } = G, knight = G.knight;
  const P = { x: spawn.x, z: spawn.z, vx: 0, vz: 0, yaw: Math.PI * 1.25, hp: 200, maxHp: 200, mana: 100, maxMana: 100, st: createStamina(), level: 1, xp: 0, xpNext: 60,
    flask: { hp: 3, mp: 2, hpMax: 3, mpMax: 2 }, action: null, inv: 0, y: 0, vy: 0, air: false, airT: 0, landT: 0, landV: 0, jumpRun: 0, dashT: 0, dashX: 0, dashZ: 1, ghostT: 0,
    ghost: false, dead: false, hurtT: 0, speed: 0, stunT: 0, combatT: 99, casting: false, aiming: null, wardT: null, comboI: -1, comboT: -9, buf: null, bufT: 0,
    press: Array(NSPELL + 1).fill(-1), checkpoint: { x: spawn.x, z: spawn.z } };
  G.P = P;
  const lp = { x: 0, z: 0 }, V = new THREE.Vector3();
  const enemies = () => G.enemies, spells = () => G.spells;
  // heights: P.y is the world height of the feet; the floor under a point comes from the level
  const gAt = (x, z) => G.level.groundAt(x, z);
  G.pAbove = () => P.y - gAt(P.x, P.z);   // how high the feet are above the floor (jumps, falls)
  const FALL_SAFE = 4, FALL_DEATH = -12;   // drops above 4 m hurt; falling below the world (a chasm) kills

  /* ---------------- the Ward's barrier: a glowing disc in front of the seal */
  const wardMat = new THREE.MeshBasicMaterial({ map: DECALS.circle, color: new THREE.Color('#ffd27a').multiplyScalar(1.6), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const wardMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), wardMat); wardMesh.renderOrder = 9; G.scene.add(wardMesh);

  /* ---------------- helpers */
  const softTarget = () => (G.lock && !G.lock.dead ? G.lock : G.hover && !G.hover.dead ? G.hover : null);
  const hitArc = (x, z, yaw, r, arc) => enemies().inRadius(x, z, r, P.y).filter(e => Math.abs(angDiff(Math.atan2(e.x - x, e.z - z), yaw)) < arc / 2 || Math.hypot(e.x - x, e.z - z) < e.T.r * e.scale + 0.6);
  const busy = () => P.action && P.action.t < P.action.lockT;
  // Ward can cut into a sword swing's recovery (after the blade has landed), not into its windup
  const guardFree = () => !P.action || P.action.t >= (P.action.guardT ?? P.action.lockT);
  // a raised Ward turns to meet the threat: the lock-on target, else the nearest foe winding up an attack, else the cursor
  function wardYaw() {
    if (G.lock && !G.lock.dead) return faceYaw();
    let best = null, bd = 7; for (const e of G.enemies.list) { if (e.dead || e.state !== 'wind' && e.state !== 'act') continue; const d = Math.hypot(e.x - P.x, e.z - P.z) - e.T.r * e.scale; if (d < bd) { bd = d; best = e; } }
    return best ? Math.atan2(best.x - P.x, best.z - P.z) : faceYaw();
  }
  const say = (txt, col, o = {}) => G.num(P.x, 2.4, P.z, txt, { txt: true, col, ...o });
  function endAction(cancel) {
    const A = P.action; if (!A) return;
    if (cancel && A.spell && !A.released) { const r = interruptRefund(A.cost || 0); P.mana = Math.min(P.maxMana, P.mana + r); G.cds[A.spell] = 0; }
    if (A.end) A.end(); P.action = null;
  }
  G.addMana = n => { P.mana = Math.min(P.maxMana, P.mana + n); };
  G.heal = n => { if (n <= 0 || P.dead) return; P.hp = Math.min(P.maxHp, P.hp + n); G.num(P.x, 2.3, P.z, '+' + Math.round(n), { heal: true }); };

  /* ---------------- sword */
  function strikeArc(S, yaw, heavy, k = 0) {
    const hx = P.x + Math.sin(yaw) * 0.6, hz = P.z + Math.cos(yaw) * 0.6, reach = S.reach + (heavy ? 0.3 : 0);
    if (S.slam || heavy) fx.slash(P.x, 1.4, P.z, { yaw, r: reach + 0.3, arc: 2.3, col: heavy ? '#ffd8a0' : '#ffe2b0', k: heavy ? 3 + k : 2.6, dur: 0.26, chop: true, flip: true, inner: 0.3 });
    else fx.slash(P.x, 1.05, P.z, { yaw, r: reach, arc: S.arc, col: '#ffe2b0', k: 2.4, dur: 0.24, flip: S.flip, roll: S.roll });
    const hits = hitArc(hx, hz, yaw, reach, S.arc);
    if (S.slam || heavy) { const sx = P.x + Math.sin(yaw) * 2.2, sz = P.z + Math.cos(yaw) * 2.2; fx.ring(sx, sz, { r: 2.6 + k, col: '#ffd8a0', k: 2.4, dur: 0.35 }); fx.decal(sx, sz, 'cracks', { r: 1.8 + k * 0.6, add: true, col: '#ffcf8a', k: 1.2, dur: 1.5 });
      fx.P.debris(sx, 0.2, sz, '#6a5a48', 10 + k * 8, 6); fx.shake(heavy ? 0.2 + k * 0.15 : 0.15); sfx('slam', 60); }
    let landed = 0, blocked = 0;
    for (const e of hits) {
      const r = enemies().hit(e, { amt: (heavy ? 40 + 20 * k : S.dmg) * G.dmgK('phys'), el: 'phys', poise: (heavy ? 35 + 15 * k : S.poise) * (G.stats.poiseK || 1), sword: true, heavy, kb: heavy ? 4 + k * 2 : 2, fromX: P.x, fromZ: P.z });
      if (!r) continue; if (r.blocked) blocked++; else { landed++; const h = enemies().head(e) * 0.55; fx.P.sparks(e.x, h, e.z, '#ffe2b0', 10, 7, { size: 0.06 }); fx.P.add({ x: e.x, y: h, z: e.z, life: 0.12, size: 1.1, size1: 1.8, tile: 0, col: '#ffe2b0', k: 2.5, fadeIn: 0.01 }); }
    }
    if (landed && G.ev) G.ev('sword', { heavy, k, combo: S.slam ? 3 : 0 });
    if (landed) { G.addMana((heavy ? MANA.heavy : MANA.light) * landed); fx.hitstop(heavy ? 0.08 + k * 0.04 : 0.05); fx.shake(heavy ? 0.25 : 0.1); sfx(heavy ? 'crit' : 'hit'); }
    if (blocked && !landed) { P.stunT = Math.max(P.stunT, 0.22); fx.hitstop(0.05); }   // bouncing off a shield
    return landed;
  }
  function light() {
    if (!spendStamina(P.st, STAM.light)) { say('NO STAMINA', '#c8e86a', { small: true }); return; }
    const i = G.time - P.comboT < 0.65 ? (P.comboI + 1) % 3 : 0; P.comboI = i;
    const S = LIGHT[i], yaw = faceYaw(), dur = S.w + S.s + S.r; let hit = false;
    P.yaw = yaw; sfx('swing');
    P.action = { t: 0, dur, lockT: S.w + S.s + S.r * 0.4, guardT: S.w + S.s + 0.04, moveK: 0, lunge: S.lunge, trailCol: '#fff0d8',
      atk: t => ({ kind: S.kind, ph: phase(t, S.w, S.s, 0.02, S.r), charge: 0, trail: t > S.w * 0.6 && t < S.w + S.s + 0.06, glow: 0.4 }),
      update(dt, t) { if (!hit && t >= S.w) { hit = true; P.comboT = G.time + S.s + S.r; strikeArc(S, yaw, false); } } };
  }
  function heavyCharge() {
    if (!hasStamina(P.st)) { say('NO STAMINA', '#c8e86a', { small: true }); return; }
    const yaw0 = faceYaw(); P.yaw = yaw0; let released = false, k = 0, strikeT = -1, yaw = yaw0;
    const HS = { reach: 3.0, arc: 1.6 };
    P.action = { t: 0, dur: 99, lockT: 99, guardT: 0, moveK: 0.25, heavy: true, trailCol: '#ffe0b0',
      atk: t => strikeT < 0 ? { kind: 3, ph: Math.min(0.95, t / 0.25), charge: k, glow: 0.4 + k, trail: false } : { kind: 3, ph: phase(t - strikeT, 0.001, 0.1, 0.04, 0.45), charge: k, glow: 1, trail: t - strikeT < 0.16 },
      update(dt, t) {
        if (strikeT < 0) { k = clamp((t - 0.1) / 0.8, 0, 1); yaw = faceYaw(); P.yaw = yaw; G.knight.bladeTip.getWorldPosition(V); V.y -= gAt(V.x, V.z); if (Math.random() < 0.3 + k) fx.P.gather(V.x, V.y, V.z, '#ffd8a0', 0.6, 1);
          if (k >= 1 && !this.full) { this.full = true; fx.P.flash(V.x, V.y, V.z, '#ffd8a0', 1.2, 0.2); sfx('ward', 0); }
          if (!input.down[0] || t > 1.6) { strikeT = t; spendStamina(P.st, STAM.heavy); sfx('swing'); this.lockT = t + 0.18 + 0.2; this.guardT = t + 0.2; this.dur = t + 0.6; this.moveK = 0; this.lunge = 3; this.lungeT = t; } }
        else if (!released && t - strikeT >= 0.08) { released = true; strikeArc(HS, yaw, true, k); }
      } };
  }
  function riposte(e) {
    const yaw = Math.atan2(e.x - P.x, e.z - P.z); P.yaw = yaw; let done = false; sfx('swing');
    P.inv = Math.max(P.inv, 0.6);
    P.action = { t: 0, dur: 0.75, lockT: 0.6, moveK: 0, trailCol: '#ffe8a0', trailLife: 0.3,
      atk: t => ({ kind: 'skill', pose: PS.lunge, ph: phase(t, 0.14, 0.1, 0.08, 0.4), charge: 0, glow: 1.4, trail: t > 0.08 && t < 0.3 }),
      update(dt, t) { if (t < 0.14) { P.x += (e.x - Math.sin(yaw) * 1.4 - P.x) * Math.min(1, dt * 12); P.z += (e.z - Math.cos(yaw) * 1.4 - P.z) * Math.min(1, dt * 12); }
        if (!done && t >= 0.16) { done = true; const H = enemies().head(e) * 0.55;
          enemies().hit(e, { amt: 45 * G.dmgK('phys'), el: 'phys', riposte: true, sword: true, kb: 6, fromX: P.x, fromZ: P.z });
          fx.P.flash(e.x, H, e.z, '#ffd860', 3, 0.3); fx.P.sparks(e.x, H, e.z, '#ffe8a0', 36, 10, { size: 0.07 }); fx.ring(e.x, e.z, { r: 4, col: '#ffd860', k: 3, dur: 0.45 });
          fx.slash(e.x, H, e.z, { yaw: yaw + 1.2, r: 2.4, arc: 2.6, col: '#ffe8a0', k: 3.4, dur: 0.3 }); fx.light(e.x, 2, e.z, '#ffd860', 40, 10, 0.4);
          fx.hitstop(0.16); fx.shake(0.45); fx.aberr(0.5); sfx('riposte'); G.addMana(MANA.riposte); G.ev && G.ev('riposte'); G.snapCam && G.snapCam(0.3); } } };
  }
  const ripTarget = () => { for (const e of enemies().inRadius(P.x, P.z, 2.6, P.y)) if (e.state === 'stagger' && Math.abs(angDiff(Math.atan2(e.x - P.x, e.z - P.z), faceYaw())) < 1.3) return e; return null; };
  // which way an attack goes: the locked foe, else the cursor
  function faceYaw() { const t = G.lock && !G.lock.dead ? G.lock : null, a = t || G.aim; return Math.atan2(a.x - P.x, a.z - P.z); }

  /* ---------------- spells */
  function castSpell(slot, ctx) {
    const id = G.spellSlots[slot - 1], S = SPELLS[id]; if (!S) return false;
    if ((G.cds[id] || 0) > 0) { say('NOT READY', '#a8a8b8', { small: true }); return false; }
    let cost = S.cost;
    if (ctx.deliberate && S.costMax) { const afford = clamp((P.mana - S.cost) / (S.costMax - S.cost), 0, 1); ctx.charge = Math.min(ctx.charge || 0, afford); cost = Math.round(S.cost + (S.costMax - S.cost) * ctx.charge); }
    if (cost > P.mana) { say('NOT ENOUGH MANA', '#7aa8ff'); sfx('nomana'); G.hud.flashSlot(slot, true); return false; }
    if (!spendStamina(P.st, STAM.cast)) { say('NO STAMINA', '#c8e86a', { small: true }); return false; }
    P.mana -= cost; if (S.cd) { G.cds[id] = S.cd; G.cdTot[id] = S.cd; }
    ctx.yaw = ctx.yaw ?? Math.atan2(ctx.x - P.x, ctx.z - P.z); P.yaw = ctx.yaw;
    const A = spells().start(id, ctx); A.t = 0; A.cost = cost; A.lockT = A.castT + 0.1; A.released = false; A.faceYaw = ctx.yaw; P.action = A; G.hud.flashSlot(slot);
    G.ev && G.ev('cast', { id, ctx }); return true;
  }
  function tapCtx() { const t = softTarget(); return { target: t, x: t ? t.x : G.aim.x, z: t ? t.z : G.aim.z, yaw: t ? Math.atan2(t.x - P.x, t.z - P.z) : Math.atan2(G.aim.x - P.x, G.aim.z - P.z), deliberate: false }; }
  // where a held cast lands: the cursor (mouse) or the drag direction (touch), clamped to range
  function aimPoint(slot, S) {
    const a = input.aim[slot]; let x, z;
    if (a) { const d = 2 + a.k * (S.range - 2), wx = a.x * SCR_R[0] + a.y * SCR_F[0], wz = a.x * SCR_R[1] + a.y * SCR_F[1]; x = P.x + wx * d; z = P.z + wz * d; }
    else if (S.shape === 'line' && G.lock && !G.lock.dead) { x = G.lock.x; z = G.lock.z; }   // a held bolt follows the hard lock
    else { x = G.aim.x; z = G.aim.z; }
    const dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz) || 1e-3, m = Math.min(l, S.range); return { x: P.x + dx / l * m, z: P.z + dz / l * m, yaw: Math.atan2(dx, dz) };
  }
  function updSpellInput(dt) {
    for (let s = 1; s <= NSPELL; s++) {
      const id = G.spellSlots[s - 1], S = SPELLS[id];
      if (S && S.guard) { P.press[s] = -1; continue; }   // Ward is held, not cast (see the ward block)
      if (input.pressed[s]) { P.press[s] = 0; if (P.aiming && P.aiming.slot !== s) P.aiming = null;
        if (S && !S.hold) { if (busy()) { P.buf = { kind: 'tap', slot: s }; P.bufT = 0.3; } else if (!P.action || !busy()) { if (P.action) endAction(); castSpell(s, tapCtx()); } P.press[s] = -1; } }
      if (P.press[s] >= 0 && input.down[s]) { P.press[s] += dt;
        if (!P.aiming && S && S.hold && (P.press[s] > TAP_T || input.aim[s])) P.aiming = { slot: s, id, t: 0 }; }
      if (input.released[s] && P.press[s] >= 0) {
        const held = P.press[s]; P.press[s] = -1;
        if (P.aiming && P.aiming.slot === s) { const ap = aimPoint(s, S), ch = S.chargeT ? clamp(P.aiming.t / S.chargeT, 0, 1) : 0; P.aiming = null;
          if (busy()) { P.buf = { kind: 'held', slot: s, ctx: { x: ap.x, z: ap.z, yaw: ap.yaw, deliberate: true, charge: ch } }; P.bufT = 0.3; }
          else { if (P.action) endAction(); castSpell(s, { x: ap.x, z: ap.z, yaw: ap.yaw, deliberate: true, charge: ch }); } }
        else if (S && S.hold && held <= TAP_T + 0.05 || S && S.hold && input.touch) { if (busy()) { P.buf = { kind: 'tap', slot: s }; P.bufT = 0.3; } else { if (P.action) endAction(); castSpell(s, tapCtx()); } }
      }
    }
    if (P.aiming) { const A = P.aiming, S = SPELLS[A.id]; A.t += dt; const ap = aimPoint(A.slot, S), short = (G.cds[A.id] || 0) > 0 || P.mana < S.cost;
      if (S.shape === 'circle') G.reticle.circle({ x: ap.x, z: ap.z, r: S.r, col: short ? '#6a7a8a' : '#9fdcff', fill: 0, ok: !short });
      else { const ch = S.chargeT ? clamp(A.t / S.chargeT, 0, 1) : 0; G.reticle.line({ x: P.x, z: P.z, yaw: ap.yaw, len: S.range, w: 0.7 + ch * 0.9, fill: ch, col: short ? '#6a6a7a' : '#ffb070', col2: '#ff7a2a' });
        const h = (knight.handL(V), V.y -= gAt(V.x, V.z), V); if (Math.random() < 0.3 + ch) fx.P.gather(h.x, h.y, h.z, '#ff9a3a', 0.5 + ch * 0.4, 1); if (ch >= 1 && !A.full) { A.full = true; fx.P.flash(h.x, h.y, h.z, '#ffb050', 1, 0.2); sfx('ward', 0); } }
      P.yaw += angDiff(ap.yaw, P.yaw) * (1 - Math.exp(-14 * dt));
    } else G.reticle.hide();
  }

  /* ---------------- flasks */
  function drink(kind) {
    const F = P.flask; if (P.dead || busy() || P.dashT > 0) return;
    if (F[kind] <= 0) { say(kind === 'hp' ? 'NO HEALING FLASKS' : 'NO MANA FLASKS', '#ff9a8a'); return; }
    if (P.action) endAction(); let done = false;
    sfx('flask');
    G.lastFlaskT = G.time;   // bosses read this
    P.action = { t: 0, dur: FLASK.drinkT, lockT: FLASK.drinkT - 0.15, moveK: FLASK.slow, flask: kind,
      atk: t => ({ kind: 'skill', pose: PS.thrust, ph: phase(t, 0.35, 0.2, 0.3, 0.25), charge: 0, upper: true, glow: 0.2 }),
      update(dt, t) { if (!done && t >= FLASK.hitT) { done = true; F[kind]--; G.ev && G.ev('flask', { kind });
        if (kind === 'hp') { G.heal(P.maxHp * FLASK.heal * G.tune.flaskHeal); fx.ring(P.x, P.z, { r: 2.2, col: '#ff5a4a', k: 2, dur: 0.4 }); for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28; fx.P.add({ x: P.x + Math.cos(a) * 0.6, y: 0.2, z: P.z + Math.sin(a) * 0.6, vy: 2.5, life: 0.6, size: 0.08, tile: 1, stretch: 0.05, col: '#ff7a6a', k: 3 }); } sfx('potion'); }
        else { G.addMana(MANA.flask); G.num(P.x, 2.3, P.z, '+' + MANA.flask, { col: '#7aa8ff' }); fx.ring(P.x, P.z, { r: 2.2, col: '#5a8aff', k: 2, dur: 0.4 }); for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28; fx.P.add({ x: P.x + Math.cos(a) * 0.6, y: 0.2, z: P.z + Math.sin(a) * 0.6, vy: 2.5, life: 0.6, size: 0.08, tile: 1, stretch: 0.05, col: '#7aa8ff', k: 3 }); } sfx('potion'); } } } };
  }
  G.drinkPotion = () => drink('hp'); G.drinkMana = () => drink('mp');

  /* ---------------- getting hit */
  G.hurtPlayer = (dmg, o = {}) => {
    if (P.dead || P.ghost) return null;
    { const s = o.src, boss = s ? !!(s.boss || s.part || (s.owner && s.owner.boss)) : !!(G.world && G.world.boss && !G.world.boss.dead); const k = takenK(G.tune, boss); if (k !== 1) dmg = Math.round(dmg * k); }   // the Balance panel
    // a perfect dodge: dashing through a real attack (not burning ground) refunds mana and stamina, once per dash
    if (P.inv > 0) { if (P.dodgeWin > 0 && !P.dodgeGot && (o.src || o.shot || o.ground)) perfectDodge(); return null; }
    if (o.ground && G.pAbove() > 0.45) { say('JUMPED', '#ffe0a0'); return null; }   // shockwaves along the ground pass under a jump
    const sx = o.src && !o.src.dead && !o.shot ? o.src.x : o.x, sz = o.src && !o.src.dead && !o.shot ? o.src.z : o.z;
    const off = sx != null ? Math.abs(angDiff(Math.atan2(sx - P.x, sz - P.z), P.yaw)) : null;
    // Ward stops what a shield could: not red attacks, ground waves or area hazards (anything with no attacker)
    const unblockable = !!o.red || !!o.ground || !!o.aoe || !o.src && !o.shot;
    const w = wardHit(P.wardT, off, dmg, unblockable, P.st.v);
    if (P.wardT != null && unblockable && off != null && off < WARD.arc / 2) say('UNBLOCKABLE', '#ff5a4a', { small: true });
    if (w.perfect) {
      const hx = P.x + Math.sin(P.yaw) * 0.8, hz = P.z + Math.cos(P.yaw) * 0.8; fx.P.flash(hx, 1.2, hz, '#ffe8a0', 2.4, 0.25); fx.P.sparks(hx, 1.2, hz, '#ffe8a0', 26, 9, { size: 0.06 });
      fx.ring(hx, hz, { r: 2.4, col: '#ffd860', k: 3, dur: 0.3 }); fx.ring(hx, hz, { r: 4.2, col: '#fff2c8', k: 2, dur: 0.45, w: 0.05 }); fx.light(hx, 1.4, hz, '#ffe8a0', 30, 8, 0.25);
      fx.hitstop(0.13); fx.shake(0.18); sfx('parry'); say('PERFECT WARD', '#ffe08a', { combo: true }); P.st.v = Math.min(P.st.max, P.st.v + 10);
      if (!P.wardPaid) { P.wardPaid = true; G.addMana(MANA.wardCost); } G.addMana(MANA.wardPerfect); G.onPerfectWard && G.onPerfectWard(o); G.ev && G.ev('perfectWard', { shot: !!o.shot });
      if (o.shot) return { reflect: true };
      if (o.src && !o.src.dead) G.enemies.hit(o.src, { amt: 1, el: 'phys', poise: WARD.perfectPoise, fromX: P.x, fromZ: P.z, noCombo: true });
      return { parry: true };
    }
    if (w.blocked) {   // a real shield: the blow costs stamina, not health
      drainStamina(P.st, w.stamina); P.combatT = 0; const hx = P.x + Math.sin(P.yaw) * 0.8, hz = P.z + Math.cos(P.yaw) * 0.8;
      fx.P.sparks(hx, 1.2, hz, '#ffd27a', 14, 6, { size: 0.05 }); fx.P.flash(hx, 1.2, hz, '#ffd27a', 1.0, 0.12); sfx('hit', 40); fx.hitstop(0.04); fx.shake(0.08);
      if (o.kb && o.x != null) { const dx = P.x - o.x, dz = P.z - o.z, l = Math.hypot(dx, dz) || 1; P.vx += dx / l * o.kb * 0.35; P.vz += dz / l * o.kb * 0.35; }
      if (w.broken) { P.wardT = null; P.stunT = 0.9; say('GUARD BROKEN', '#ff8a5a'); fx.shake(0.3); } else say('BLOCKED', '#d8c8a8', { small: true });
      G.ev && G.ev('block', { broken: w.broken }); return { blocked: true };
    }
    dmg = Math.round(dmg * (0.92 + Math.random() * 0.16));
    P.hp -= dmg; P.hurtT = 0.35; P.inv = 0.2; P.combatT = 0;
    G.num(P.x, 2.2, P.z, dmg, { col: '#ff5a4a' }); fx.shake(Math.min(0.45, 0.12 + dmg / 120)); fx.tint('#ff1a10', Math.min(0.35, dmg / 90)); sfx('hurt', 80);
    // a hit breaks whatever you were doing (casts refund half their mana)
    if (P.action) { if (P.action.spell && !P.action.released) say('INTERRUPTED', '#9ab8ff'); endAction(true); } P.aiming = null; P.stunT = Math.max(P.stunT, o.grab ? 0.7 : 0.18);
    if (o.kb && o.x != null) { const dx = P.x - o.x, dz = P.z - o.z, l = Math.hypot(dx, dz) || 1; P.vx += dx / l * o.kb; P.vz += dz / l * o.kb; }
    if (P.hp <= 0) G.die();
    return { hit: true };
  };

  function perfectDodge() {
    P.dodgeGot = true; G.addMana(MANA.perfectDodge); P.st.v = Math.min(P.st.max, P.st.v + 15);
    say('PERFECT DODGE', '#9ad8ff', { small: true }); fx.P.flash(P.x, 1.1, P.z, '#9ad8ff', 1.4, 0.2); fx.P.sparks(P.x, 1.1, P.z, '#bfe0ff', 12, 4, { size: 0.04 }); sfx('blink', 40);
    G.ev && G.ev('perfectDodge', {});
  }
  /* ---------------- movement: dash, jump */
  function startDash(dx, dz) {
    if (!spendStamina(P.st, STAM.dash)) { say('NO STAMINA', '#c8e86a', { small: true }); return; }
    if (P.action) endAction(true); P.aiming = null; P.wardT = null; P.dodgeWin = DASH_T + 0.06; P.dodgeGot = false;
    P.dashT = DASH_T; P.dashX = dx; P.dashZ = dz; P.yaw = Math.atan2(dx, dz); P.inv = Math.max(P.inv, DASH_T + 0.06); P.ghostT = 0;
    if (P.air) P.vy = Math.max(P.vy, 0);
    sfx('dash', 60); knight.afterimage(); fx.P.smoke(P.x, 0.15, P.z, '#9a9080', 7, { size: 0.6, life: 0.55 });
    fx.ring(P.x, P.z, { r: 1.6, col: '#ffe8c0', k: 1.2, dur: 0.25 });
    for (let i = 0; i < 10; i++) fx.P.add({ x: P.x + (Math.random() - 0.5) * 0.6, y: 0.3 + Math.random() * 1.3, z: P.z + (Math.random() - 0.5) * 0.6, vx: -dx * 7, vz: -dz * 7, life: 0.25, size: 0.05, tile: 1, stretch: 0.06, col: '#fff2d8', k: 1.6, drag: 3 });
  }
  function updDash(dt) {
    const u = 1 - P.dashT / DASH_T, f = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3 * 0.7, v = DASH_D / DASH_T / 0.895 * f;
    P.vx = P.dashX * v; P.vz = P.dashZ * v; P.x += P.vx * dt; P.z += P.vz * dt;
    lp.x = P.x; lp.z = P.z; G.level.push(lp, 0.45, P.y); P.x = lp.x; P.z = lp.z; P.speed = v; followFloor();
    if (P.air) P.vy = Math.max(P.vy, 0) * 0.9;
    P.ghostT -= dt; if (P.ghostT <= 0) { knight.afterimage(); P.ghostT = 0.05; }
    if (Math.random() < 0.6 && !P.air) fx.P.smoke(P.x, 0.1, P.z, '#8a8478', 1, { size: 0.4, life: 0.4 });
    P.dashT -= dt; if (P.dashT <= 0) { P.dashT = 0; P.vx = P.dashX * SPEED * 0.8; P.vz = P.dashZ * SPEED * 0.8; }
    updAir(dt);
  }
  function updAir(dt) {
    P.landT = Math.max(0, P.landT - dt);
    if (!P.air) return;
    P.airT += dt; if (P.dashT <= 0) P.vy -= (P.vy > 0 ? 26 : 34) * dt; P.y += P.vy * dt; P.airTop = Math.max(P.airTop ?? P.y, P.y);
    const g = gAt(P.x, P.z);
    if (P.y <= g && P.vy <= 0) { const impact = -P.vy, drop = (P.airTop ?? g) - g; P.y = g; P.vy = 0; P.air = false; P.airTop = null; P.landT = 0.34; P.landV = Math.min(impact, 14);
      sfx('land', 60); fx.P.smoke(P.x, 0.1, P.z, '#8a8478', 6, { size: 0.6, life: 0.5 }); fx.ring(P.x, P.z, { r: 1.4, col: '#d8c8a8', k: 0.7, dur: 0.25 });
      if (drop > FALL_SAFE && !P.dead) { const dmg = Math.round((drop - FALL_SAFE) * 14 + 10); P.hp -= dmg; P.hurtT = 0.35; P.stunT = Math.max(P.stunT, 0.5); fx.shake(0.35); sfx('hurt', 80);
        G.num(P.x, 2.2, P.z, dmg, { col: '#ff5a4a' }); say('FALL', '#ff8a5a', { small: true }); if (P.hp <= 0) G.die(); } }
    else if (P.y < FALL_DEATH && !P.dead) { P.hp = 0; say('FELL', '#ff5a4a'); G.die(); }
  }

  // on the ground: ride the floor up stairs and small steps; past a ledge, start to fall
  function followFloor() {
    if (P.air) return; const g = gAt(P.x, P.z);
    if (g < P.y - 0.6) { P.air = true; P.vy = 0; P.airT = 0; P.airTop = P.y; P.jumpRun = clamp(P.speed / SPEED, 0, 1.5); }
    else { P.y = g; if (g > -5) { P.safeX = P.x; P.safeZ = P.z; } }   // the last solid ground (a death drop over a chasm lands here)
  }

  /* ---------------- per frame */
  let lmbT = -1;
  function update(dt) {
    P.inv = Math.max(0, P.inv - dt); P.dodgeWin = Math.max(0, (P.dodgeWin || 0) - dt); P.hurtT = Math.max(0, P.hurtT - dt); P.stunT = Math.max(0, P.stunT - dt); P.bufT = Math.max(0, P.bufT - dt); P.combatT += dt;
    for (const k in G.cds) G.cds[k] = Math.max(0, G.cds[k] - dt);
    tickStamina(P.st, dt, P.wardT != null);
    // mana: none back in a fight, slowly out of it
    let engaged = false; for (const e of G.enemies.list) if (!e.dead && e.state !== 'sleep' && Math.hypot(e.x - P.x, e.z - P.z) < 16) { engaged = true; break; }
    if (engaged) P.combatT = Math.min(P.combatT, 0); P.mana = manaRegen(P.mana, P.maxMana, dt, P.combatT <= 5);
    if (P.dead) { P.vx *= 0.9; P.vz *= 0.9; P.casting = false; G.reticle.hide(); return; }
    const mv = input.move(); const wx = mv.x * SCR_R[0] + mv.y * SCR_F[0], wz = mv.x * SCR_R[1] + mv.y * SCR_F[1], mag = Math.min(1, Math.hypot(mv.x, mv.y));
    const stunned = P.stunT > 0;
    // dash / jump
    if (!stunned && input.dash && P.dashT <= 0) startDash(mag > 0.1 ? wx / Math.hypot(wx, wz) : Math.sin(P.yaw), mag > 0.1 ? wz / Math.hypot(wx, wz) : Math.cos(P.yaw));
    if (!stunned && input.jump && !P.air && P.dashT <= 0 && !busy()) { if (spendStamina(P.st, STAM.jump)) { if (P.action) endAction(true); P.air = true; P.vy = JUMP_V; P.airT = 0; P.jumpRun = clamp(P.speed / SPEED, 0, 1.5); sfx('jump', 60); fx.P.smoke(P.x, 0.1, P.z, '#8a8478', 5, { size: 0.5, life: 0.5 }); } }
    if (P.dashT > 0) { updDash(dt); P.casting = false; wardMat.opacity = 0; G.reticle.hide(); return; }
    // ward (hold F): raised when free (or in an action's recovery)
    // Ward is a spell held on its slot: raising it costs mana (refunded, and more, by a perfect Ward); holding drains stamina
    let wardKey = -1; for (let s = 1; s <= NSPELL; s++) if (input.down[s] && SPELLS[G.spellSlots[s - 1]]?.guard) { wardKey = s; break; }
    if (!stunned && wardKey > 0 && hasStamina(P.st)) { if (P.wardT == null && guardFree()) {
        if (P.mana < MANA.wardCost) { if (input.pressed[wardKey]) { say('NOT ENOUGH MANA', '#7aa8ff'); sfx('nomana'); G.hud.flashSlot(wardKey, true); } }
        else { if (P.action) endAction(); P.aiming = null; P.wardT = 0; P.wardPaid = false; P.mana -= MANA.wardCost; spendStamina(P.st, 0); sfx('ward', 60); G.hud.flashSlot(wardKey); } } }
    else P.wardT = null;
    if (P.wardT != null) { P.wardT += dt; drainStamina(P.st, STAM.wardPerS * dt); if (P.st.v <= 0) { P.wardT = null; say('GUARD BROKEN', '#ff8a5a'); P.stunT = 0.6; } }
    // flasks
    if (!stunned && input.potion) drink('hp'); if (!stunned && input.mana) drink('mp');
    // sword: a tap is a light strike (fired on release), holding past HEAVY_T charges the heavy
    if (input.pressed[0]) { if (P.aiming) { P.aiming = null; P.press.fill(-1); } else lmbT = 0; }   // LMB while aiming cancels the aim (no swing)
    if (lmbT >= 0) { lmbT += dt;
      if (!input.down[0]) { if (!stunned && P.wardT == null) { const rp = ripTarget(); if (busy()) { P.buf = { kind: rp ? 'rip' : 'light', e: rp }; P.bufT = 0.35; } else { if (P.action) endAction(); rp ? riposte(rp) : light(); } } lmbT = -1; }
      else if (lmbT > HEAVY_T && !stunned && P.wardT == null && !busy()) { if (P.action) endAction(); const rp = ripTarget(); rp ? riposte(rp) : heavyCharge(); lmbT = -1; } }
    // spells
    if (!stunned && P.wardT == null) updSpellInput(dt); else { P.aiming = null; G.reticle.hide(); }
    // a buffered input fires as soon as the current action can be cancelled
    if (P.buf && P.bufT > 0 && !busy() && !stunned) { const b = P.buf; P.buf = null; if (P.action) endAction();
      if (b.kind === 'light') light(); else if (b.kind === 'rip' && b.e && b.e.state === 'stagger') riposte(b.e); else if (b.kind === 'tap') castSpell(b.slot, tapCtx()); else if (b.kind === 'held') castSpell(b.slot, b.ctx); }
    // the current action
    const A = P.action; let speedK = 1;
    if (A) { A.t += dt; speedK = A.moveK ?? 0;
      if (A.spell && !A.released && A.t >= A.castT) { A.released = true; A.release(); }
      if (A.lunge && A.t - (A.lungeT || 0) < 0.18) { const k = 1 - (A.t - (A.lungeT || 0)) / 0.18; P.x += Math.sin(P.yaw) * A.lunge * dt * k; P.z += Math.cos(P.yaw) * A.lunge * dt * k; }
      if (A.faceYaw != null) P.yaw += angDiff(A.faceYaw, P.yaw) * (1 - Math.exp(-20 * dt));
      A.update(dt, A.t); if (P.action === A && A.t >= A.dur) endAction(); }
    if (P.aiming) speedK = Math.min(speedK, 0.5); if (P.wardT != null) speedK = Math.min(speedK, 0.4); if (stunned) speedK = 0;
    P.casting = !!(P.aiming || P.action && P.action.spell && !P.action.released);
    // move
    const tx = wx * SPEED * speedK * mag, tz = wz * SPEED * speedK * mag, acc = 1 - Math.exp(-(P.air ? 5 : mag > 0 ? 16 : 12) * dt);
    P.vx += (tx - P.vx) * acc; P.vz += (tz - P.vz) * acc;
    P.x += P.vx * dt; P.z += P.vz * dt;
    lp.x = P.x; lp.z = P.z; G.level.push(lp, 0.45, P.y); P.x = lp.x; P.z = lp.z;
    P.speed = Math.hypot(P.vx, P.vz);
    followFloor();
    updAir(dt);
    // facing: warding faces the threat (lock, else cursor); free movement faces the way you walk
    if (P.wardT != null) P.yaw += angDiff(wardYaw(), P.yaw) * (1 - Math.exp(-18 * dt));
    else if (!P.action && !P.aiming && P.speed > 0.4) P.yaw += angDiff(Math.atan2(P.vx, P.vz), P.yaw) * (1 - Math.exp(-14 * dt));
    // the ward disc
    const wv = P.wardT != null ? (P.wardT <= WARD.perfect ? 1 : 0.45) : 0; wardMat.opacity += (wv - wardMat.opacity) * Math.min(1, dt * 20);
    wardMesh.visible = wardMat.opacity > 0.02; if (wardMesh.visible) { knight.handL(V); wardMesh.position.set(P.x + Math.sin(P.yaw) * 0.85, 1.25 + P.y, P.z + Math.cos(P.yaw) * 0.85); wardMesh.rotation.set(0, P.yaw, 0); wardMesh.rotateZ(G.time * 1.5); }
  }

  // the Knight's pose for this frame
  function pose() {
    const A = P.action;
    if (A && A.atk) return A.atk(A.t);
    if (P.wardT != null) return { kind: 'skill', pose: PS.ward, ph: Math.min(2, 1 + P.wardT / 0.08), charge: 0, upper: true, glow: P.wardT <= WARD.perfect ? 1 : 0.3 };
    if (P.aiming) { const S = SPELLS[P.aiming.id], ch = S.chargeT ? clamp(P.aiming.t / S.chargeT, 0, 1) : 0; return { kind: 'skill', pose: S.shape === 'circle' ? PS.raise : PS.thrust, ph: Math.min(0.9, P.aiming.t / 0.2), charge: 0, upper: true, glow: 0.4 + ch }; }
    return null;
  }
  function respawn() {
    P.dead = false; P.hp = P.maxHp; P.mana = P.maxMana; P.st = createStamina(P.st.max); P.flask.hp = P.flask.hpMax; P.flask.mp = P.flask.mpMax;
    P.x = P.checkpoint.x; P.z = P.checkpoint.z; P.vx = P.vz = 0; P.vy = 0; P.y = gAt(P.x, P.z); P.airTop = null; P.air = false; P.dashT = 0; P.action = null; P.aiming = null; P.wardT = null; P.stunT = 0; P.inv = 1;
  }
  G.placePlayer = (x, z) => { P.x = x; P.z = z; P.vx = P.vz = 0; P.vy = 0; P.y = G.level ? gAt(x, z) : 0; P.airTop = null; P.air = false; P.dashT = 0; P.action = null; P.aiming = null; P.wardT = null; P.inv = Math.max(P.inv, 0.5); P.combatT = 99; };
  G.castSpell = castSpell; G.tapCtx = tapCtx;   // (also used by the headless checks)
  return { P, update, pose, respawn, SPEED, DASH_T, endAction };
}
