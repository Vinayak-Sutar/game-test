// Player controller: movement, roll, sword combo + charged heavy, bow (Ember charges), deflects, taking hits.
import * as THREE from 'three';
import { clamp, lerp, damp, angDiff } from '../core/util.js';
import { ELEM } from './knight.js';
import { sfx } from '../core/audio.js';

const DRAW_T = 0.6, PERFECT_WIN = 0.2, SPEED = 5.2, MAX_CHARGES = 4, DASH_T = 0.2, DASH_IFRAMES = 0.22, DASH_CD = 0.3, BUFFER = 0.25;
// phases in seconds: [wind-up, strike, recovery]; range, half-arc, damage, knockback, smear arc (a0→a1), roll (vertical arc)
const SWING = {
  1: { t: [0.09, 0.08, 0.26], range: 2.3, arc: 2.6, dmg: 12, knock: 3, a: [-1.4, 1.3], roll: 0, step: 0.5 },
  2: { t: [0.08, 0.08, 0.26], range: 2.3, arc: 2.6, dmg: 12, knock: 3, a: [1.3, -1.45], roll: 0, step: 0.5 },
  3: { t: [0.16, 0.1, 0.4], range: 2.6, arc: 1.7, dmg: 22, knock: 7, a: [1.6, -0.35], roll: Math.PI / 2, step: 0.9 },
  heavy: { t: [0, 0.24, 0.4], range: 3.0, arc: 6.3, dmg: 34, knock: 9, a: [0, Math.PI * 2], roll: 0, step: 0.3 },
  air: { t: [0.05, 0.08, 0.18], range: 2.4, arc: 3.4, dmg: 14, knock: 4, a: [-1.5, 1.5], roll: 0, step: 0.25 },
  plunge: { t: [0.06, 9, 0.3], range: 0, arc: 0, dmg: 0, knock: 0, a: [0, 0], roll: 0, step: 0 },   // strike phase lasts until landing
};

export function createPlayer(G) {
  const { world, knight, particles, scene } = G;
  const P = { x: 80, z: 116, y: 2, vx: 0, vz: 0, yaw: Math.PI, aimYaw: Math.PI, ax: 80, az: 110, draw: 0, fullT: 0, drawing: false, dashT: 0, dashCd: 0, inv: 0, elem: 0, hp: 100, max: 100, ghost: false, squash: 0, whip: 0, fireCd: 0, move: 0,
    charges: MAX_CHARGES, atk: null, queued: false, holdT: 0, chargeT: 0, downT: 0, hurtT: 0, buf: 0, relT: 0, ghostT: 0, mvYaw: 0, moveIn: false, vy: 0, air: false, h: 0, coyote: 0, jumpBuf: 0, airDash: false, airSlash: 0, hover: 0 };
  const arrows = [];
  const arrowGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4).rotateX(Math.PI / 2), tipGeo = new THREE.ConeGeometry(0.035, 0.12, 4).rotateX(Math.PI / 2).translate(0, 0, 0.44);
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#6a4a2a', roughness: 0.7, flatShading: true });
  const tipMats = ELEM.map(e => new THREE.MeshStandardMaterial({ color: '#111', emissive: e.col, emissiveIntensity: 4 }));

  const targets = () => {
    const out = [];
    for (const d of G.dummies) out.push({ ref: d, x: d.x, z: d.z, y: d.y, r: d.target ? 0.8 : 0.4, h: 2.1, hit: (dmg, dx, dz, k, a) => hitDummy(d, dmg, a) });
    if (G.bosses) for (const t of G.bosses.targets()) out.push(t);
    if (G.enemies) for (const e of G.enemies.list) if (!e.dead) out.push({ ref: e, x: e.x, z: e.z, y: e.y + (e.type === 'mite' ? 1 : 0), r: e.r, h: e.type === 'mite' ? 1.2 : 1.8, hit: (dmg, dx, dz, k, meta) => G.enemies.hit(e, dmg, dx, dz, k, meta), enemy: true });
    return out;
  };

  /* ---------- bow ---------- */
  function spawnArrow(perfect) {
    const g = new THREE.Group(), shaft = new THREE.Mesh(arrowGeo, shaftMat), tip = new THREE.Mesh(tipGeo, tipMats[P.elem]); g.add(shaft, tip); shaft.castShadow = true; scene.add(g);
    const sp = (perfect ? 44 : lerp(22, 36, P.draw)), dx = Math.sin(P.aimYaw), dz = Math.cos(P.aimYaw);
    arrows.push({ g, x: P.x + dx * 0.6, y: P.y + 1.38, z: P.z + dz * 0.6, vx: dx * sp, vy: 0.6, vz: dz * sp, el: P.elem, perfect, pierce: perfect ? 2 : 0, dmg: Math.round(lerp(10, 26, P.draw) * (perfect ? 1.7 : 1)), life: 2.2, stuck: 0 });
  }
  function elemFx(x, y, z, el, big) {
    const col = ELEM[el].col;
    particles.burst(x, y, z, big ? 26 : 12, [col, '#fff4d8'], { s1: big ? 7 : 4, size: 0.1 });
    if (el === 0) { particles.burst(x, y, z, 14, ['#ff6a1a', '#ffb04a'], { up: 3, g: -1, drag: 1.5, l1: 0.9, size: 0.08 }); G.flash(x, y, z, '#ff7a2a', 6, 0.35); }
    if (el === 1) particles.burst(x, y, z, 16, ['#dff6ff', '#8fd8ff'], { s1: 5, g: 12, size: 0.07 });
    if (el === 2) particles.puff(x, y - 0.6, z, 10, '#7fbf4a', { s: 1.2 });
    if (el === 3) { G.flash(x, y, z, '#ffe27a', 14, 0.5); particles.burst(x, y, z, 20, ['#fff6c0', '#ffe27a'], { s1: 6, g: 1, size: 0.09 }); }
  }
  function hitDummy(d, dmg, a) {
    d.hp -= dmg; d.flash = 1; d.wobV += (a && a.perfect ? 7 : 4); d.wobDir = a ? Math.atan2(a.vx, a.vz) : P.yaw;
    G.num(d.x, d.y + 2, d.z, dmg, a && a.perfect, a ? ELEM[a.el].col : '#fff4e0');
    if (d.hp <= 0) { d.hp = d.max; d.wobV += 10; particles.burst(d.x, d.y + 1.2, d.z, 30, ['#a8946a', '#d8c08a'], { s1: 6, size: 0.09, l1: 0.9 }); }
  }
  function updArrows(dt) {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i];
      if (a.stuck) { a.stuck -= dt; if (a.stuck <= 0) { scene.remove(a.g); arrows.splice(i, 1); } continue; }
      a.life -= dt; const ox = a.x, oz = a.z;
      a.vy -= 5 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
      a.g.position.set(a.x, a.y, a.z); a.g.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz);
      if (Math.random() < 0.6) particles.add.spawn({ x: a.x, y: a.y, z: a.z, life: 0.25, size: a.perfect ? 0.14 : 0.08, col: new THREE.Color(ELEM[a.el].col), a: 0.8, drag: 4 });
      if (G.bosses && G.bosses.arrowNear(a.x, a.y, a.z, a.el)) { scene.remove(a.g); arrows.splice(i, 1); continue; }
      let hit = null;
      for (const t of targets()) { if (a.passed && a.passed.has(t.ref)) continue; const dx = a.x - t.x, dz = a.z - t.z; if (dx * dx + dz * dz < t.r * t.r && a.y > t.y - 0.2 && a.y < t.y + t.h + 0.3) { hit = t; break; } }
      if (hit) {
        hit.hit(a.dmg, a.vx, a.vz, a.perfect ? 6 : 2.5, a); elemFx(a.x, a.y, a.z, a.el, a.perfect);
        G.hitstop(a.perfect ? 0.085 : 0.035); G.shake(a.perfect ? 0.35 : 0.14); sfx('hit', a.perfect);
        if (a.perfect && hit.enemy && a.pierce > 0) { a.pierce--; (a.passed = a.passed || new Set()).add(hit.ref); continue; }   // perfect arrows pierce
        a.stuck = hit.enemy ? 0.01 : 3; a.vx = a.vz = a.vy = 0; continue;
      }
      let block = a.y < world.heightAt(a.x, a.z);
      if (!block) for (const c of G.colliders) { const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz < c.r * c.r && a.y < world.heightAt(c.x, c.z) + (c.h || 2.5)) { block = true; break; } }
      if (block && G.onArrowLand) G.onArrowLand(a.x, a.z, a.el);
      if (block || a.life <= 0) { if (block) { a.x = ox; a.z = oz; particles.puff(a.x, a.y - 0.1, a.z, 3, '#8a8478', { s: 0.6 }); sfx('thunk'); a.stuck = 4; } else { scene.remove(a.g); arrows.splice(i, 1); } }
    }
  }

  /* ---------- sword ---------- */
  function startSwing(kind) {
    const S = SWING[kind]; P.atk = { kind, t: 0, ph: 0, hit: new Set(), S, smeared: false, charge: 0 };
    const aimYaw = P.moveIn ? P.mvYaw : Math.atan2(P.ax - P.x, P.az - P.z); let best = null, score = 1e9;
    if (G.enemies) for (const e of G.enemies.list) {
      if (e.dead) continue; const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz), off = Math.abs(angDiff(Math.atan2(dx, dz), aimYaw));
      if (d < 4.2 && off < 1.25) { const sc = d + off * 2; if (sc < score) { score = sc; best = { e, d, yaw: Math.atan2(dx, dz) }; } }
    }
    P.yaw = best ? best.yaw : aimYaw;
    P.atk.lunge = best ? Math.max(0, Math.min(1.4, best.d - 1.3)) : 0;   // close the gap so swings connect
    P.queued = false; P.drawing = false; P.draw = 0; P.buf = 0;
  }
  function swingHits() {
    const A = P.atk, S = A.S, fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); let landed = 0;
    for (const t of targets()) {
      if (A.hit.has(t.ref)) continue;
      const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz);
      if (t.meleeOk === false) continue;
      if (d - t.r > S.range || (S.arc < 6 && Math.abs(angDiff(Math.atan2(dx, dz), P.yaw)) > S.arc / 2 + Math.atan2(t.r, Math.max(d, 0.1)))) continue;
      A.hit.add(t.ref);
      t.hit(S.dmg, dx || fx, dz || fz, S.knock, { melee: true, heavy: A.kind === 'heavy', finisher: A.kind === 3 });
      landed++;
      particles.burst(t.x - dx / (d || 1) * t.r, P.y + 1.1, t.z - dz / (d || 1) * t.r, 10, ['#fff', '#ffe2b8'], { s1: 6, size: 0.07, l1: 0.3 });
    }
    const def = G.enemies ? G.enemies.deflect(P.x, P.z, P.yaw, S.range + 0.4, S.arc + 0.5) : 0;
    if (landed) {
      if (G.chargeLoop()) P.charges = Math.min(MAX_CHARGES, P.charges + 1);
      G.hitstop(A.kind === 'heavy' ? 0.09 : A.kind === 3 ? 0.07 : 0.045); G.shake(A.kind === 'heavy' ? 0.45 : A.kind === 3 ? 0.3 : 0.16); sfx('hit', A.kind === 3 || A.kind === 'heavy');
    }
    return landed + def;
  }
  function updSword(dt, inp) {
    // input: press = light attack / queue combo; hold from idle = charge heavy
    if (P.air) {   // aerial: tap = slash with a little hang (2 per jump), hold = plunge
      if (inp.attackPress && (!P.atk || P.atk.ph >= 2) && P.airSlash < 2) { startSwing('air'); P.airSlash++; P.vy = Math.max(P.vy, 2.6); }
      P.downT = inp.attackHeld ? P.downT + dt : 0;
      if (inp.attackHeld && P.downT > 0.18 && !(P.atk && P.atk.kind === 'plunge')) { startSwing('plunge'); P.vy = -26; P.inv = 0.5; sfx('whoosh'); }
      const A0 = P.atk; if (!A0) return;
      A0.t += dt; const [w0, s0, r0] = A0.S.t; A0.ph = A0.t < w0 ? A0.t / w0 : A0.t < w0 + s0 ? 1 + (A0.t - w0) / s0 : 2 + Math.min(1, (A0.t - w0 - s0) / r0);
      if (P.moveIn && A0.ph < 1.75 && A0.kind === 'air') P.yaw += angDiff(P.mvYaw, P.yaw) * (1 - Math.exp(-24 * dt));
      if (A0.kind === 'air' && A0.ph >= 1 && !A0.smeared) { A0.smeared = true; sfx('whoosh'); }
      if (A0.kind === 'air' && A0.ph >= 1 && A0.ph < 2) swingHits();
      if (A0.kind === 'plunge' && A0.ph >= 1) A0.ph = 1.5;   // hold the slam pose until we land
      if (A0.t >= w0 + s0 + r0) P.atk = null;
      return;
    }
    if (inp.attackPress) P.buf = BUFFER;
    if (P.buf > 0) {
      if (!P.atk && P.dashT <= 0) startSwing(1);
      else if (P.atk && P.atk.kind !== 'heavy' && P.atk.kind !== 3 && !P.atk.charging) { P.queued = true; P.buf = 0; }
    }
    P.downT = inp.attackHeld ? P.downT + dt : 0;
    if (inp.attackHeld && P.downT > 0.32 && (!P.atk || (P.atk.ph >= 2 && !P.queued)) && P.dashT <= 0) {
      if (!P.atk || P.atk.kind !== 'heavy') { startSwing('heavy'); P.atk.charging = true; sfx('draw'); }
    }
    const A = P.atk; if (!A) return;
    if (A.charging) {
      A.charge = Math.min(1, A.charge + dt / 0.55); A.ph = A.charge; P.yaw += angDiff(Math.atan2(P.ax - P.x, P.az - P.z), P.yaw) * (1 - Math.exp(-12 * dt));
      if (A.charge >= 1 && !A.full) { A.full = true; sfx('perfect'); particles.burst(P.x, P.y + 1.2, P.z, 10, ['#ffd27a', '#ff8a3d'], { s1: 2, up: 1, size: 0.07 }); }
      if (!inp.attackHeld) { if (A.charge >= 0.45) { A.charging = false; A.t = 0; A.ph = 1; } else { P.atk = null; startSwing(1); } }
      return;
    }
    A.t += dt; const [w, s, r] = A.S.t;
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
    if (P.queued && A.ph >= 2.15 && A.kind !== 3 && A.kind !== 'heavy') startSwing(A.kind + 1);
    else if (A.t >= w + s + r) P.atk = null;
  }

  function plungeLand(gy) {
    P.atk = null; G.shake(0.55); G.hitstop(0.08); sfx('hit', true);
    G.fx.slash(P.x, gy + 0.15, P.z, 0, 0, Math.PI * 2, 0.4, 3.2, '#ffd9a8', 0.25, 0);
    particles.puff(P.x, gy, P.z, 18, '#8a8478', { s: 3 }); particles.burst(P.x, gy + 0.2, P.z, 18, ['#ffd27a', '#fff4e0'], { up: 4, s1: 6, size: 0.08 });
    for (const t of targets()) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d - t.r < 3.2) t.hit(30, dx || 1, dz, 10, { melee: true, heavy: true }); }
    if (G.elemental) G.elemental.groundBlast(P.x, P.z, 3.2);
  }
  /* ---------- damage taken ---------- */
  G.hurtPlayer = (dmg, fx, fz, kind) => {
    if (P.inv > 0 || P.ghost || G.god() || P.hp <= 0) return false;
    if (kind === 'ground' && P.h > 0.7) return false;   // jumped over it
    P.hp = Math.max(0, P.hp - dmg); P.inv = 0.6; P.hurtT = 0.4; knight.flash();
    const dx = P.x - fx, dz = P.z - fz, l = Math.hypot(dx, dz) || 1; P.vx += dx / l * 9; P.vz += dz / l * 9; P.atk = null; P.drawing = false; P.draw = 0;
    G.hitstop(0.07); G.shake(0.5); sfx('hit', true);
    particles.burst(P.x, P.y + 1.1, P.z, 16, ['#ff5a4a', '#ffd0c0'], { s1: 5, size: 0.08 });
    if (P.hp <= 0) { G.onDeath && G.onDeath(); }
    return true;
  };

  function tryMove(nx, nz) {
    if (P.ghost) { P.x = clamp(nx, -20, world.N + 20); P.z = clamp(nz, -20, world.N + 20); return; }
    const ok = (ax, az, bx, bz) => {
      if (!P.air) return world.canStep(ax, az, bx, bz);
      if (world.isVoid(bx, bz)) return false; const w = world.waterAt(bx, bz);
      return world.heightAt(bx, bz) <= P.y + 0.35 && !(w && w.depth > 0.55 && P.y < w.level + 0.2);
    };
    if (ok(P.x, P.z, nx, P.z)) P.x = nx;
    if (ok(P.x, P.z, P.x, nz)) P.z = nz;
    for (const c of G.colliders) { if (P.y - world.heightAt(c.x, c.z) > (c.h || 2.5)) continue; /* jumped over it */ const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.35; if (d < r && d > 1e-4) { const nx2 = c.x + dx / d * r, nz2 = c.z + dz / d * r; if (ok(P.x, P.z, nx2, nz2)) { P.x = nx2; P.z = nz2; } } }
  }

  // inp: { mx, mz, aim, drawHeld, fire, dash, elem, walk, attackPress, attackHeld }
  function update(dt, inp) {
    if (P.hp <= 0) { knight.update({ dt, move: 0, speed: 0, aim: false, aimYaw: P.yaw, yaw: P.yaw, draw: 0, dashT: 0, elemCol: ELEM[P.elem].col, wind: G.wind, canFire: false, roll: 0 }); updArrows(dt); return; }
    if (inp.elem != null && inp.elem !== P.elem) { P.elem = inp.elem; sfx('ui'); G.num(P.x, P.y + 2.6, P.z, ELEM[P.elem].name, false, ELEM[P.elem].col); }
    P.dashCd = Math.max(0, P.dashCd - dt); P.relT = Math.max(0, P.relT - dt); P.inv = Math.max(0, P.inv - dt); P.fireCd = Math.max(0, P.fireCd - dt); P.hurtT = Math.max(0, P.hurtT - dt);
    if (inp.aim) { P.ax = inp.aim.x; P.az = inp.aim.z; }
    P.moveIn = Math.hypot(inp.mx, inp.mz) > 0.3; if (P.moveIn) P.mvYaw = Math.atan2(inp.mx, inp.mz);
    const want = Math.atan2(P.ax - P.x, P.az - P.z), loop = G.chargeLoop();

    // dash: a short burst with i-frames. Cancels attack recovery and the bow draw, not the strike itself.
    if (inp.dash && P.dashCd <= 0 && P.dashT <= 0 && !(P.atk && P.atk.ph >= 1 && P.atk.ph < 2 && !P.atk.charging) && !(P.air && P.airDash) && !(P.atk && P.atk.kind === 'plunge')) {
      if (P.air) { P.airDash = true; P.vy = 0; }
      let dx = inp.mx, dz = inp.mz; if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(P.yaw); dz = Math.cos(P.yaw); }
      const l = Math.hypot(dx, dz); P.dashDir = [dx / l, dz / l]; P.dashT = DASH_T; P.dashCd = DASH_CD; P.inv = DASH_IFRAMES; P.whip = 1.4; P.squash = -0.05; P.atk = null; P.drawing = false; P.draw = 0; P.ghostT = 0;
      P.yaw = Math.atan2(dx, dz); sfx('dash'); particles.puff(P.x, P.y, P.z, 8, '#8a8478', { s: 1.4 }); knight.afterimage();
    }
    P.buf = Math.max(0, P.buf - dt);
    if (P.dashT <= 0) updSword(dt, inp); else if (inp.attackPress) P.buf = BUFFER;

    // bow: costs an Ember charge when the charge loop is on
    const canShoot = !loop || P.charges >= 1;
    if (inp.drawHeld && P.fireCd <= 0 && !P.atk && P.dashT <= 0) {
      if (!P.drawing) { if (!canShoot) { if (!P.denied) { sfx('thunk'); G.denyCharges && G.denyCharges(); } P.denied = true; } else { P.drawing = true; P.draw = 0; P.fullT = 0; sfx('draw'); P.relT = 0;
        const hx = P.x + Math.sin(P.aimYaw) * 0.55, hz = P.z + Math.cos(P.aimYaw) * 0.55; particles.burst(hx, P.y + 1.45, hz, 10, ['#ffb050', '#ff7a2a', '#ffe2b8'], { s0: 0.3, s1: 1.4, up: 0.6, upR: 1, g: 1, size: 0.06, l1: 0.35 }); } }   // bow summoned in embers
      if (P.drawing) { const was = P.draw; P.draw = Math.min(1, P.draw + dt / DRAW_T); if (P.draw >= 1) { if (was < 1) sfx('perfect'); P.fullT += dt; } }
    } else if (P.drawing) {
      P.drawing = false;
      if (P.draw > 0.15) { const perfect = P.draw >= 1 && P.fullT <= PERFECT_WIN; spawnArrow(perfect); if (perfect) { G.hitstop(0.05); G.flash(P.x + Math.sin(P.aimYaw), P.y + 1.4, P.z + Math.cos(P.aimYaw), '#fff2c8', 10, 0.25); particles.burst(P.x + Math.sin(P.aimYaw) * 0.8, P.y + 1.4, P.z + Math.cos(P.aimYaw) * 0.8, 14, ['#ffffff', '#ffe2b8', ELEM[P.elem].col], { s1: 5, up: 1, g: 2, size: 0.07 }); } if (loop) P.charges--; sfx('twang', P.draw); P.fireCd = 0.12; P.relT = 0.32; G.shake(perfect ? 0.12 : 0.04); P.squash = -0.06; }
      P.draw = 0; P.fullT = 0;
    }
    if (!inp.drawHeld) P.denied = false;
    if (inp.fire && P.fireCd <= 0 && canShoot && !P.atk) { P.draw = 0.7; P.aimYaw = want; spawnArrow(false); if (loop) P.charges--; sfx('twang', 0.7); P.fireCd = 0.3; P.relT = 0.32; P.draw = 0; }
    const aiming = P.drawing || inp.aimHold || P.relT > 0.12;
    P.aimYaw = aiming || P.fireCd > 0 ? want : P.aimYaw;

    // movement
    const attacking = P.atk && (P.atk.ph < 2 || P.atk.charging);
    const sp = SPEED * (P.drawing ? 0.5 : 1) * (attacking ? 0.25 : 1) * (P.ghost ? 2.4 : 1) * (inp.walk ? 0.45 : 1);
    let tvx = inp.mx * sp, tvz = inp.mz * sp;
    if (P.dashT > 0) {
      P.dashT -= dt; const r = 1 - Math.max(0, P.dashT) / DASH_T, v = 21 * (1 - r * 0.7);   // explosive start, quick brake
      P.vx = P.dashDir[0] * v; P.vz = P.dashDir[1] * v;
      if ((P.ghostT -= dt) <= 0) { P.ghostT = 0.045; knight.afterimage(); }
      if (Math.random() < 0.8) particles.add.spawn({ x: P.x, y: P.y + 0.3 + Math.random() * 1.2, z: P.z, vx: -P.dashDir[0] * 2, vz: -P.dashDir[1] * 2, vy: 0.3, drag: 3, life: 0.35, size: 0.07, col: new THREE.Color(Math.random() < 0.5 ? '#ff8a3d' : '#ffd27a') });
      if (P.dashT <= 0) { P.dashT = 0; P.squash = 0.08; particles.puff(P.x, P.y, P.z, 4, '#8a8478', { s: 0.8 }); P.vx *= 0.35; P.vz *= 0.35; }
    }
    else { P.vx = damp(P.vx, tvx, 14, dt); P.vz = damp(P.vz, tvz, 14, dt); }
    const spd = Math.hypot(P.vx, P.vz);
    tryMove(P.x + P.vx * dt, P.z + P.vz * dt);
    const gy = world.heightAt(P.x, P.z);
    if (P.ghost) { P.y = Math.max(gy, 0) + 0.25; P.air = false; P.vy = 0; }
    else {
      // jump: buffered press + coyote time so it never feels like it ate the input
      P.jumpBuf = inp.jump ? 0.12 : Math.max(0, P.jumpBuf - dt); P.coyote = P.air ? Math.max(0, P.coyote - dt) : 0.1;
      if (P.jumpBuf > 0 && P.coyote > 0 && !(P.atk && P.atk.ph < 2 && P.atk.kind !== 'air') && P.dashT <= 0) {
        P.jumpBuf = 0; P.coyote = 0; P.air = true; P.vy = 9.2; P.airDash = false; P.airSlash = 0; P.hover = 0; P.squash = -0.1; P.atk = null;
        sfx('dash'); particles.puff(P.x, gy, P.z, 6, '#8a8478', { s: 0.9 });
      }
      if (P.air) {
        const aimHover = P.drawing && P.hover < 1.1;   // drawing the bow mid-air slows the fall (aerial perfect shots)
        if (aimHover) P.hover += dt;
        if (P.dashT <= 0) P.vy -= (aimHover ? 7 : P.vy > 0 ? 26 : 34) * dt;
        if (aimHover) P.vy = Math.max(P.vy, -1.6);
        P.y += P.vy * dt;
        if (P.y <= gy && P.vy <= 0) {   // landing
          P.y = gy; P.air = false; P.vy = 0; P.squash = 0.14; particles.puff(P.x, gy, P.z, 6, '#8a8478', { s: 1 });
          if (P.atk && P.atk.kind === 'plunge') plungeLand(gy); else sfx('thunk');
        }
      } else if (gy < P.y - 0.6) { P.air = true; P.vy = 0; P.airDash = false; P.airSlash = 0; }   // walked off a ledge
      else P.y = damp(P.y, gy, 25, dt);
    }
    P.h = Math.max(0, P.y - gy);
    if (spd > 0.4 && !P.drawing && !P.atk && P.dashT <= 0) P.yaw += angDiff(Math.atan2(P.vx, P.vz), P.yaw) * (1 - Math.exp(-12 * dt));
    if (P.drawing) P.yaw += angDiff(want, P.yaw) * (1 - Math.exp(-10 * dt));
    P.move = P.atk ? 0 : clamp(spd / SPEED, 0, 1.4);   // knight reads speed for stride length
    if (P.move > 0.5 && Math.random() < dt * 6 && !P.ghost) particles.puff(P.x, P.y, P.z, 1, '#8a8478', { s: 0.4 });
    P.squash = damp(P.squash, 0, 10, dt);
    const whip = P.whip; P.whip = 0;
    knight.root.position.set(P.x, P.y, P.z);
    knight.update({ dt, ground: gy, air: P.air ? { vy: P.vy } : null, move: P.air ? 0 : P.move, speed: P.air ? 0 : spd, aim: aiming, aimYaw: P.aimYaw, yaw: P.yaw, draw: P.draw, perfect: P.draw >= 1 && P.fullT <= PERFECT_WIN, dashT: 0, roll: 0, dash: P.dashT > 0 ? 1 - P.dashT / DASH_T : 0, rel: P.relT > 0 ? 1 - P.relT / 0.32 : 0, hurt: P.hurtT > 0 ? P.hurtT / 0.4 : 0,
      atk: P.atk ? { kind: P.atk.kind, ph: P.atk.ph, charge: P.atk.charge } : null, charges: G.chargeLoop() ? P.charges : 0, trailCol: P.atk && P.atk.kind === 'heavy' ? ELEM[P.elem].col : '#fff0d8', elemCol: ELEM[P.elem].col, wind: G.wind, whip, squash: P.squash, canFire: P.fireCd <= 0 });
    // bow charge ring: fills while drawing, flashes white for the perfect window, dulls if held too long
    if (G.chargeRing) G.chargeRing.update(P.x, P.y, P.z, P.drawing, P.draw, P.draw >= 1 ? (P.fullT <= PERFECT_WIN ? 1 : 2) : 0, dt);
    updArrows(dt);
  }
  function teleport(x, z) { P.x = x; P.z = z; P.y = world.heightAt(x, z); P.vx = P.vz = 0; knight.root.position.set(P.x, P.y, P.z); knight.root.updateMatrixWorld(true); knight.resetCape(); }
  return { P, update, teleport, arrows };
}
