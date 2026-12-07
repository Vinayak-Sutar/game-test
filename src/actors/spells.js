// Spells: casting, effects and damage (the rules and data are in logic/spells.js). Spells run through the skill runtime
// (actors/skills.js): one active cast at a time, the same tick/anim helpers, cooldowns and aim. The off hand casts, so the
// sword stays in the right hand; quick casts are upper-body only and you can keep walking.
// Lingering things (projectiles, ice spires, gravity wells, orbit stones, buffs, roots) live here and tick every frame.
import * as THREE from 'three';
import { mkPose, ELEM } from './knight.js';
import { sfx } from '../core/audio.js';
import { angDiff } from '../core/util.js';
import { SPELLS, SCHOOLS, FIRE, FROST, SPORE, GLOW, COMBOS } from '../logic/spells.js';
import { applyElement, root, suspend, soak } from '../logic/elements.js';

const pz = mkPose, rnd = (a, b) => a + Math.random() * (b - a);
// cast poses: coil → hit → follow. The left arm (ox, oy, oz) casts; the sword arm rests low.
const CP = {
  throw: { coil: pz({ ty: -0.55, tp: 0.05, hy: -0.08, lf: -0.4, lfk: 0.5, lb: 0.35, lbk: 0.35, ax: -0.45, ay: 0.35, ae: -0.9, ox: -1.0, oy: 1.0, oz: 0.55 }),
    hit: pz({ ty: 0.42, tp: 0.12, hy: -0.12, lf: -0.5, lfk: 0.55, lb: 0.4, lbk: 0.3, ax: -0.35, ay: 0.3, ae: -0.8, ox: -1.62, oy: -0.18, oz: 0.12 }),
    follow: pz({ ty: 0.38, tp: 0.1, hy: -0.1, lf: -0.5, lfk: 0.55, lb: 0.4, lbk: 0.3, ax: -0.35, ay: 0.3, ae: -0.8, ox: -1.5, oy: -0.1, oz: 0.15 }) },
  sweep: { coil: pz({ ty: -0.9, tp: 0.12, hy: -0.16, lf: -0.6, lfk: 0.7, lb: 0.5, lbk: 0.4, ax: -0.4, ay: 0.4, ae: -0.9, ox: -1.3, oy: 1.25, oz: 0.7 }),
    hit: pz({ ty: 0.9, tp: 0.2, hy: -0.2, lf: -0.8, lfk: 0.8, lb: 0.6, lbk: 0.35, ax: -0.3, ay: 0.3, ae: -0.8, ox: -1.4, oy: -1.2, oz: 0.5 }),
    follow: pz({ ty: 1.0, tp: 0.2, hy: -0.2, lf: -0.8, lfk: 0.8, lb: 0.6, lbk: 0.35, ax: -0.3, ay: 0.3, ae: -0.8, ox: -1.3, oy: -1.35, oz: 0.55 }) },
  over: { coil: pz({ ty: -0.1, tp: -0.22, hy: 0.0, lf: -0.3, lfk: 0.3, lb: 0.3, lbk: 0.25, ax: -0.5, ay: 0.4, ae: -1.0, ox: -2.95, oy: -0.15, oz: 0.25 }),
    hit: pz({ ty: 0.25, tp: 0.32, hy: -0.22, lf: -0.85, lfk: 0.9, lb: 0.65, lbk: 0.4, ax: -0.3, ay: 0.3, ae: -0.8, ox: -1.25, oy: -0.05, oz: 0.2 }),
    follow: pz({ ty: 0.28, tp: 0.35, hy: -0.24, lf: -0.85, lfk: 0.95, lb: 0.65, lbk: 0.45, ax: -0.3, ay: 0.3, ae: -0.8, ox: -1.1, oy: 0, oz: 0.2 }) },
  pour: { coil: pz({ ty: -0.2, tp: 0.1, hy: -0.12, lf: -0.5, lfk: 0.55, lb: 0.45, lbk: 0.4, ax: -0.4, ay: 0.4, ae: -0.9, ox: -1.2, oy: 0.6, oz: 0.3 }),
    hit: pz({ ty: 0.22, tp: 0.2, hy: -0.18, lf: -0.6, lfk: 0.65, lb: 0.5, lbk: 0.4, ax: -0.3, ay: 0.4, ae: -0.9, ox: -1.58, oy: -0.08, oz: 0.1 }),
    follow: pz({ ty: 0.22, tp: 0.2, hy: -0.18, lf: -0.6, lfk: 0.65, lb: 0.5, lbk: 0.4, ax: -0.3, ay: 0.4, ae: -0.9, ox: -1.58, oy: -0.08, oz: 0.1 }) },
  slam: { coil: pz({ ty: -0.15, tp: -0.18, hy: 0.02, lf: -0.4, lfk: 0.5, lb: 0.3, lbk: 0.3, ax: -0.5, ay: 0.5, ae: -1.1, ox: -2.75, oy: 0.1, oz: 0.3 }),
    hit: pz({ ty: 0.05, tp: 0.68, hy: -0.46, lf: -1.25, lfk: 1.55, lb: 0.6, lbk: 1.05, ax: -0.45, ay: 0.55, ae: -1.0, ox: -0.45, oy: -0.2, oz: 0.35 }),
    follow: pz({ ty: 0.05, tp: 0.7, hy: -0.48, lf: -1.25, lfk: 1.6, lb: 0.6, lbk: 1.1, ax: -0.45, ay: 0.55, ae: -1.0, ox: -0.4, oy: -0.2, oz: 0.35 }) },
  self: { coil: pz({ ty: 0.1, tp: 0.12, hy: -0.1, lf: -0.35, lfk: 0.45, lb: 0.3, lbk: 0.35, ax: -0.4, ay: 0.4, ae: -1.0, ox: -1.25, oy: -1.15, oz: 0.25 }),
    hit: pz({ ty: -0.1, tp: -0.12, hy: 0.0, lf: -0.3, lfk: 0.3, lb: 0.25, lbk: 0.25, ax: -0.5, ay: 0.5, ae: -0.8, ox: -2.4, oy: 0.35, oz: 0.65 }),
    follow: pz({ ty: -0.1, tp: -0.1, hy: 0.0, lf: -0.3, lfk: 0.3, lb: 0.25, lbk: 0.25, ax: -0.5, ay: 0.5, ae: -0.8, ox: -2.3, oy: 0.35, oz: 0.6 }) },
  lift: { coil: pz({ ty: -0.2, tp: 0.2, hy: -0.22, lf: -0.6, lfk: 0.8, lb: 0.45, lbk: 0.6, ax: -0.4, ay: 0.4, ae: -1.0, ox: -0.55, oy: 0.25, oz: 0.35 }),
    hit: pz({ ty: 0.15, tp: -0.15, hy: 0.0, lf: -0.35, lfk: 0.35, lb: 0.3, lbk: 0.3, ax: -0.5, ay: 0.5, ae: -0.9, ox: -2.65, oy: -0.1, oz: 0.2 }),
    follow: pz({ ty: 0.15, tp: -0.15, hy: 0.0, lf: -0.35, lfk: 0.35, lb: 0.3, lbk: 0.3, ax: -0.5, ay: 0.5, ae: -0.9, ox: -2.55, oy: -0.1, oz: 0.2 }) },
};
const glowMat = (col, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), transparent: true, opacity: 0.95, depthWrite: false });
const GEO = { ball: new THREE.SphereGeometry(1, 14, 10), ice: new THREE.ConeGeometry(0.09, 0.75, 6).rotateX(Math.PI / 2), spear: new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6).rotateX(Math.PI / 2),
  tip: new THREE.ConeGeometry(0.09, 0.4, 6).rotateX(Math.PI / 2).translate(0, 0, 1.1), stone: new THREE.DodecahedronGeometry(0.2, 0), spire: new THREE.CylinderGeometry(0.15, 0.75, 1, 6, 1).translate(0, 0.5, 0),
  tendril: new THREE.ConeGeometry(0.1, 1.5, 5).translate(0, 0.75, 0), pod: new THREE.IcosahedronGeometry(0.22, 0) };

export function createSpellRuns(c) {
  const { G, P, V, FX, particles, world, knight, targets, ess } = c;
  const gy = (x, z) => world.heightAt(x, z), scene = G.scene;
  const K = () => c.K;
  const live = [], wells = [], spellTargets = []; G.spellTargets = spellTargets;
  const B = { kindle: 0, ward: 0, wardHits: 0, mend: 0, wardShell: null };   // buffs on the Knight
  const add = o => { live.push(o); return o; };
  const hv = new THREE.Vector3();
  const hand = () => (G.castHand ? G.castHand(hv) : knight.handL ? knight.handL(hv) : hv.set(P.x, P.y + 1.3, P.z));   // the seal's hand (left by default)
  const pw = () => (c.pw ? c.pw() : 1);   // a spell seal's power on this cast (logic/gear.js spellK)
  const isBig = t => !t.enemy || !t.ref.es || (t.ref.T && t.ref.T.heavy && t.ref.T.heavy < 0.5) || t.ref.type === 'mud';
  const col = el => (el != null ? ELEM[el].col : '#b48cff');
  const aimY = t => (t.y || 0) + Math.min(1.2, (t.h || 1.8) * 0.55);

  // damage everything in r of (x, z), once per tag. o: el, area, proj, slam, launch, arc+yaw, knock dir from (x, z)
  function zap(tag, x, z, r, dmg, knock, o = {}) {
    const k = K(); let set = o.set || (k ? k.hit.get(tag) : null); if (!set) { set = new Set(); if (k && !o.set) k.hit.set(tag, set); }
    let n = 0;
    for (const t of targets()) {
      if (set.has(t.ref) || (o.self && t.spellObj === o.self)) continue;
      const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz); if (d - t.r > r) continue;
      if (o.arc) { if (Math.abs(angDiff(Math.atan2(dx, dz), o.yaw)) > o.arc / 2 + Math.atan2(t.r, Math.max(0.1, d))) continue; }
      if (o.yMax != null && aimY(t) > o.yMax) continue;
      set.add(t.ref); n++;
      if (o.pre) o.pre(t);
      const kx = dx || Math.sin(o.yaw || 0), kz = dz || Math.cos(o.yaw || 0);
      t.hit(Math.round(dmg * pw()), kx, kz, knock, { spell: true, el: o.el, area: !!o.area, proj: !!o.proj, slam: !!o.slam, height: t.enemy ? (t.ref.ly || 0) : 0, launch: o.launch || 0, heavy: !!o.heavy, skill: o.id });
      V.sparks(t.x, aimY(t), t.z, o.sparks ?? 6, { cols: [o.col || col(o.el), '#ffffff'], s0: 3, s1: 9, up: 2, life: 0.35, w: 0.03 });
      if (o.onHit) o.onHit(t);
    }
    return n;
  }
  // extra frost stacks / statuses straight onto an enemy
  const stack = (t, el, n) => { if (!t.enemy || !t.ref.es) return; for (let i = 0; i < n; i++) applyElement(t.ref.es, el); };
  const comboText = (x, y, z, id) => { const C = COMBOS[id]; G.num(x, y, z, C.name, true, C.col); };

  /* ---------- projectiles ---------- */
  // o: x y z vx vy vz r col el dmg knock pierce g life mesh trail onHit(t) onEnd(x, y, z) pre(t)
  function shot(o) {
    const m = o.mesh || new THREE.Mesh(GEO.ball, glowMat(o.col, 3)); if (!o.mesh) m.scale.setScalar(o.r || 0.2); m.position.set(o.x, o.y, o.z); scene.add(m);
    const S = { ...o, m, t: 0, hits: new Set(), left: o.pierce || 1, dmg: Math.round((o.dmg || 0) * pw()) };
    return add({ update(dt) {
      S.t += dt; S.vy = (S.vy || 0) - (S.g || 0) * dt; S.x += S.vx * dt; S.y += S.vy * dt; S.z += S.vz * dt; m.position.set(S.x, S.y, S.z);
      if (S.spin) m.rotation.x += dt * S.spin; else if (S.face) m.lookAt(S.x + S.vx, S.y + S.vy, S.z + S.vz);
      if (S.trail) S.trail(S, dt);
      for (const t of targets()) {
        if (S.hits.has(t.ref) || t.spellObj) continue;
        const dx = t.x - S.x, dz = t.z - S.z; if (Math.hypot(dx, dz) > t.r + (S.r || 0.2) + 0.15) continue;
        const ty = aimY(t); if (Math.abs(ty - S.y) > (t.h || 1.8) * 0.6 + 0.3) continue;
        S.hits.add(t.ref); if (S.pre) S.pre(t);
        t.hit(S.dmg, S.vx, S.vz, S.knock || 3, { spell: true, el: S.el, proj: true, height: t.enemy ? (t.ref.ly || 0) : 0, skill: S.id });
        V.sparks(S.x, S.y, S.z, 8, { cols: [S.col, '#ffffff'], s0: 3, s1: 10, up: 1.5, life: 0.35, w: 0.03 });
        if (S.onHit) S.onHit(t, S);
        if (--S.left <= 0) { end(); return false; }
      }
      // spires and other spell objects in the way
      for (const t of spellTargets) if (!S.hits.has(t.ref) && Math.hypot(t.x - S.x, t.z - S.z) < t.r + 0.3 && S.y < (t.y || 0) + t.h) { S.hits.add(t.ref); t.hit(S.dmg, S.vx, S.vz, 0, { spell: true, el: S.el, proj: true }); }
      const g = gy(S.x, S.z); if (S.y <= g + 0.05 || S.t > (S.life || 1.6) || G.colliders.some(cc => !cc.dummy && (S.x - cc.x) ** 2 + (S.z - cc.z) ** 2 < cc.r * cc.r && S.y < g + 3)) { end(); return false; }
      return true;
      function end() { scene.remove(m); if (!o.mesh) m.material.dispose(); if (S.onEnd) S.onEnd(S.x, Math.max(S.y, gy(S.x, S.z)), S.z, S); }
    } });
  }
  const fireTrail = (S, dt) => { if (Math.random() < 0.9) V.streak(S.x, S.y, S.z, -S.vx * 0.05 + rnd(-1, 1), rnd(0.5, 2), -S.vz * 0.05 + rnd(-1, 1), { col: Math.random() < 0.5 ? '#ffb15c' : '#ff5a2a', g: -2, drag: 3, life: 0.35, w: 0.06, len: 0.02 }); if (Math.random() < 0.3) particles.add.spawn({ x: S.x, y: S.y, z: S.z, vy: 0.6, life: 0.5, size: 0.14, col: new THREE.Color('#5a4a40'), a: 0.4, drag: 2 }); };
  const iceTrail = S => { if (Math.random() < 0.6) V.streak(S.x, S.y, S.z, rnd(-0.5, 0.5), rnd(-0.2, 0.5), rnd(-0.5, 0.5), { col: '#dff6ff', g: 2, drag: 4, life: 0.3, w: 0.025, len: 0.02 }); };

  /* ---------- casting helpers ---------- */
  // walk while casting (upper-body casts): the skill drives the body at a slow walk in the stick's direction
  function walk(k, sp = 2.4) { if (P.moveIn) { k.vx = Math.sin(P.mvYaw) * sp; k.vz = Math.cos(P.mvYaw) * sp; k.damp = 10; } else { k.vx = k.vz = 0; k.damp = 25; } }
  // the off hand gathers: streaks converge on it
  function gather(u, cl, n = 1) { const p = hand(); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = rnd(-1, 1), r = 0.6 + Math.random() * 0.5, life = 0.16 + Math.random() * 0.08, ox = Math.cos(a) * r, oy = b * r * 0.6, oz = Math.sin(a) * r; V.streak(p.x + ox, p.y + oy, p.z + oz, -ox / life, -oy / life, -oz / life, { col: Math.random() < 0.6 ? cl : '#ffffff', g: 0, drag: 0, life, w: 0.018 + u * 0.02, len: 0.035 }); } }
  // where the spell lands: chosen at cast (skills.js sets k.tx / k.tz), kept inside the spell's reach
  const target = k => [k.tx, k.tz];
  const aimTo = (k, sx, sy, sz, sp, tx, tz, ty) => { const dx = tx - sx, dz = tz - sz, d = Math.hypot(dx, dz) || 1, t = d / sp; return [dx / d * sp, (ty - sy) / t, dz / d * sp]; };
  // the nearest target to a point (for single-target spells and aimed shots)
  function nearest(x, z, r, filter) { let best = null, bd = 1e9; for (const t of targets()) { if (t.spellObj || (filter && !filter(t))) continue; const d = Math.hypot(t.x - x, t.z - z) - t.r; if (d < r && d < bd) { bd = d; best = t; } } return best; }

  // a quick cast: wind-up (W, the hand gathers) → release → short hold → recovery. Upper body only: walk while casting.
  function quick(pose, release, o = {}) {
    return { upper: o.upper ?? true, tick(dt) {
      const k = K(), W = o.w ?? 0.16, S = o.s ?? 0.07, H = o.hold ?? 0.06, R = o.r ?? 0.24, END = W + S + H + R * 0.75;
      c.anim(pose, k.t, W, S, H, R, { glow: 0.3, trail: false, upper: o.upper ?? true });
      if (o.upper ?? true) walk(k); else c.drive(0);
      if (k.t < W) gather(k.t / W, k.col, o.gather ?? 1);
      if (c.once('rel', W)) { release(k); k.cancel = W + 0.02; }
      k.armor = o.armor && k.t < W + S + H;
      return k.t < END;
    } };
  }

  /* ---------- lingering ---------- */
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) if (!live[i].update(dt)) live.splice(i, 1);
    // buffs
    if (B.kindle > 0) { B.kindle -= dt; ess.boost = 2; if (knight.bladeTip && Math.random() < dt * 30) { knight.bladeTip.getWorldPosition(hv); V.streak(hv.x + rnd(-0.1, 0.1), hv.y, hv.z + rnd(-0.1, 0.1), rnd(-0.4, 0.4), rnd(1, 2.5), rnd(-0.4, 0.4), { col: Math.random() < 0.5 ? '#ffb15c' : '#ff5a2a', g: -2, drag: 2, life: 0.35, w: 0.04 }); } if (B.kindle <= 0) ess.boost = 1; }
    if (B.mend > 0) { const h = Math.min(B.mend, dt); B.mend -= dt; P.hp = Math.min(P.max, P.hp + 36 / 5 * h); if (Math.random() < dt * 14) V.streak(P.x + rnd(-0.5, 0.5), P.y + rnd(0.2, 1.6), P.z + rnd(-0.5, 0.5), 0, rnd(1, 2), 0, { col: '#fff2b0', g: -1, drag: 1, life: 0.6, w: 0.03 }); }
    if (B.ward > 0) { B.ward -= dt; if (G.enemies) G.enemies.deflect(P.x, P.z, P.yaw, 1.9, 7); if (B.ward <= 0 || B.wardHits >= 4) wardBurst(); }
  }
  function wardBurst() {
    B.ward = 0; if (B.wardShell) B.wardShell.stop = true; B.wardShell = null; const y = gy(P.x, P.z), k = 1 + B.wardHits * 0.25;
    V.ring(P.x, y + 0.1, P.z, { r: 3.8, dur: 0.4, col: '#bfeaff', w: 0.1, hot: 3 }); V.sparks(P.x, P.y + 1, P.z, 34, { cols: ['#ffffff', '#bfeaff', '#8fd8ff'], s0: 5, s1: 14, up: 3, life: 0.6, w: 0.04 });
    zap('ward', P.x, P.z, 3.6, Math.round(14 * k), 7, { el: FROST, area: true, set: new Set(), sparks: 8 }); sfx('shatter'); G.shake(0.3);
    B.wardHits = 0;
  }
  // the Knight was hit: the ward eats it (returns true)
  function onHurt() {
    if (B.ward > 0) { B.wardHits++; V.sparks(P.x, P.y + 1.2, P.z, 14, { cols: ['#ffffff', '#bfeaff'], s0: 4, s1: 10, up: 2, life: 0.4, w: 0.035 }); sfx('clink'); G.num(P.x, P.y + 2.4, P.z, 'WARDED', false, '#bfeaff'); P.inv = 0.25; return true; }
    return false;
  }
  function reset() { for (const o of live) if (o.kill) o.kill(); live.length = 0; wells.length = 0; spellTargets.length = 0; B.kindle = B.ward = B.mend = 0; ess.boost = 1; }

  /* ---------- the spells ---------- */
  const R = {
    // Pyromancy ----------------------------------------------------------------
    cinder: quick(CP.throw, k => {
      const p = hand(), [tx, tz] = target(k), tg = nearest(tx, tz, 2.5), ty = tg ? aimY(tg) : gy(tx, tz) + 0.9, [vx, vy, vz] = aimTo(k, p.x, p.y, p.z, 30, tg ? tg.x : tx, tg ? tg.z : tz, ty);
      sfx('whoosh'); G.flash(p.x, p.y, p.z, '#ff8a3d', 3, 0.12);
      shot({ id: 'cinder', x: p.x, y: p.y, z: p.z, vx, vy: vy + 1.2, vz, g: 2.4, r: 0.22, col: '#ff8a3d', el: FIRE, dmg: 14, knock: 3, life: 1.2, trail: fireTrail,
        onEnd: (x, y, z) => { V.dome(x, y, z, { r: 1.3, dur: 0.25, col: '#ff8a3d', a: 0.6 }); V.sparks(x, y, z, 14, { cols: ['#ffb15c', '#ff5a2a', '#ffffff'], s0: 3, s1: 9, up: 3, life: 0.4, w: 0.035 }); zap('cx' + Math.random(), x, z, 1.4, 5, 3, { el: FIRE, area: true, set: new Set(), sparks: 3 }); c.infuse(FIRE, x, z, 1.1); sfx('boom', 0.4); } });
    }, { w: 0.14, r: 0.2 }),
    lash: quick(CP.sweep, k => {
      const y = P.y + 1.0; FX.slash(P.x, y, P.z, k.yaw, 1.4, -1.4, 0.8, 5.6, '#ff8a3d', 0.2, 0.15); FX.slash(P.x, y - 0.25, P.z, k.yaw, 1.3, -1.3, 0.6, 5.0, '#ffd27a', 0.18, -0.1);
      for (let i = 0; i < 9; i++) { const a = k.yaw + (i / 8 - 0.5) * 2.6, r = rnd(3.5, 5.4), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; V.sparks(x, y, z, 4, { cols: ['#ffb15c', '#ff5a2a'], s0: 2, s1: 6, up: 2, life: 0.35, w: 0.035, delay: i * 0.01 }); if (i % 3 === 1) c.infuse(FIRE, x, z, 1); }
      const n = zap('lash', P.x, P.z, 5.6, 22, 8, { el: FIRE, area: true, arc: 2.6, yaw: k.yaw }); if (n) { G.hitstop(0.05); G.shake(0.3); } sfx('whoosh'); sfx('cut', 0.6);
    }, { w: 0.2, hold: 0.08, r: 0.3, upper: false }),
    breath: channel(FIRE, '#ff8a3d', { tick: 0.12, dmg: 5, r: 6, arc: 0.9, dur: 4 }),
    sun: { upper: false, start(k) { k.charge = 0; }, tick(dt) {
      const k = K(), W = 0.3;   // raise the hand (W), then gather while held (touch, wheel and click casts: 0.8 s by themselves), release → throw
      if (!k.thrown) {
        const held = k.auto ? k.t < W + 0.8 : (k.held || k.t < W + 0.15); c.drive(0); k.armor = true;
        if (k.t > W) k.charge = Math.min(1, k.charge + dt / 1.1);
        c.anim(CP.over, Math.min(k.t, W * 0.999), W, 0.1, 0.1, 0.35, { glow: 0.3, trail: false, charge: k.charge });
        const p = hand(), r = 0.25 + k.charge * 0.9; if (!k.orb) { k.orb = new THREE.Mesh(GEO.ball, glowMat('#ffb15c', 4)); scene.add(k.orb); k.halo = new THREE.Mesh(GEO.ball, glowMat('#ff5a2a', 1.6)); k.halo.material.opacity = 0.35; scene.add(k.halo); sfx('sun'); }
        k.orb.position.set(p.x, p.y + 0.35 + r, p.z); k.orb.scale.setScalar(r * (1 + Math.sin(k.t * 30) * 0.03)); k.halo.position.copy(k.orb.position); k.halo.scale.setScalar(r * 1.5);
        if (Math.random() < 0.8) { const a = Math.random() * 6.28, d = r * 2.2; V.streak(k.orb.position.x + Math.cos(a) * d, k.orb.position.y + rnd(-d, d) * 0.6, k.orb.position.z + Math.sin(a) * d, -Math.cos(a) * d * 5, 0, -Math.sin(a) * d * 5, { col: Math.random() < 0.5 ? '#ffd27a' : '#ff5a2a', g: 0, drag: 0, life: 0.2, w: 0.04 }); }
        if (!held || k.charge >= 1 && k.t > W + 1.6) { k.thrown = true; k.tt = k.t; sfx('whoosh'); }
        return true;
      }
      const lt = k.t - k.tt, S = 0.08, H = 0.18, RC = 0.45;
      c.anim(CP.over, W + lt, W, S, H, RC, { glow: 0.3, trail: false }); c.drive(0);
      if (c.once('throw', k.tt)) {
        const o = k.orb, h = k.halo, ch = k.charge, [tx, tz] = target(k), sx = o.position.x, sy = o.position.y, sz = o.position.z, d = Math.hypot(tx - sx, tz - sz), dur = 0.45 + d * 0.025;
        add({ t: 0, update(dt) { this.t += dt; const u = Math.min(1, this.t / dur), y = sy + (gy(tx, tz) - sy) * u + Math.sin(u * Math.PI) * (2 + d * 0.15);
          o.position.set(sx + (tx - sx) * u, y, sz + (tz - sz) * u); h.position.copy(o.position); fireTrail({ x: o.position.x, y, z: o.position.z, vx: 0, vz: 0 });
          if (u >= 1) { scene.remove(o); scene.remove(h); sunLand(tx, tz, ch); return false; } return true; } });
      }
      return lt < S + H + RC * 0.8;
    } },
    pyre: quick(CP.slam, k => {
      const y = gy(P.x, P.z); G.hitstop(0.08); G.shake(0.6); G.slowmo(0.2, 0.5); c.screen('#ff8a3d', 0.15, 0.25, 0.01);
      V.ring(P.x, y + 0.1, P.z, { r: 6, dur: 0.45, col: '#ff8a3d', w: 0.08, hot: 3 }); V.dome(P.x, y, P.z, { r: 2.5, dur: 0.3, col: '#ffb15c', a: 0.6 }); V.crack(P.x, y, P.z, { size: 7, col: '#ff8a3d', dur: 3.5 });
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + rnd(-0.2, 0.2), r = rnd(2, 5), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; V.pillar(x, gy(x, z), z, { r: rnd(0.35, 0.6), h: rnd(2.5, 4.5), dur: 0.5 + i * 0.02, col: '#ff8a3d', a: 0.7 }); V.sparks(x, gy(x, z) + 0.2, z, 6, { cols: ['#ffb15c', '#ff5a2a', '#ffffff'], s0: 3, s1: 9, up: 6, life: 0.6, w: 0.04 }); if (i % 2) c.infuse(FIRE, x, z, 1.2); }
      c.bigHit(zap('pyre', P.x, P.z, 5.6, 30, 9, { el: FIRE, area: true, launch: 3.5, sparks: 10 })); sfx('boom'); sfx('slam', 2);
    }, { w: 0.34, s: 0.08, hold: 0.22, r: 0.4, upper: false, armor: true, gather: 2 }),
    kindle: quick(CP.self, k => {
      B.kindle = 12; ess.boost = 2; sfx('sun'); G.flash(P.x, P.y + 1.2, P.z, '#ff8a3d', 5, 0.3); V.pillar(P.x, gy(P.x, P.z), P.z, { r: 0.9, h: 4, dur: 0.45, col: '#ff8a3d', a: 0.6 });
      V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 2.4, dur: 0.35, col: '#ff8a3d', w: 0.12 }); G.num(P.x, P.y + 2.6, P.z, 'KINDLED', true, '#ff9a4a');
    }, { w: 0.22, hold: 0.12, r: 0.3 }),
    // Frost ----------------------------------------------------------------------
    shards: quick(CP.throw, k => {
      const p = hand(), [tx, tz] = target(k), tg = nearest(tx, tz, 2.5), base = Math.atan2((tg ? tg.x : tx) - p.x, (tg ? tg.z : tz) - p.z); sfx('clink'); sfx('whoosh', 0.5);
      const d = tg ? Math.max(1, Math.hypot(tg.x - p.x, tg.z - p.z)) : 0, vy0 = tg ? (aimY(tg) - p.y) / (d / 34) : 0.2;   // pitched at the foe (hanging ones too)
      [-0.11, 0, 0.11].forEach((o, i) => { const a = base + o, m = new THREE.Mesh(GEO.ice, glowMat('#cfefff', 2.2));
        shot({ id: 'shards', x: p.x, y: p.y, z: p.z, vx: Math.sin(a) * 34, vy: vy0 + 0.2 - i * 0.2, vz: Math.cos(a) * 34, r: 0.12, col: '#bfeaff', el: FROST, dmg: 9, knock: 2, pierce: 99, life: 0.55, mesh: m, face: true, trail: iceTrail }); });
    }, { w: 0.13, r: 0.2 }),
    spire: quick(CP.lift, k => {
      const [tx, tz] = target(k), y = gy(tx, tz); sfx('shatter'); G.shake(0.3); const g = spireAt(tx, tz, y);
      zap('sp1', tx, tz, 2.6, 18, 5, { el: FROST, area: true, launch: 4, self: g, onHit: t => stack(t, FROST, 1) });
      V.ring(tx, y + 0.1, tz, { r: 3, dur: 0.35, col: '#bfeaff', w: 0.1, hot: 3 }); V.sparks(tx, y + 0.5, tz, 24, { cols: ['#ffffff', '#bfeaff', '#8fd8ff'], s0: 3, s1: 10, up: 6, life: 0.6, w: 0.04 });
    }, { w: 0.2, hold: 0.1, r: 0.3 }),
    mist: channel(FROST, '#bfeaff', { tick: 0.22, dmg: 2, r: 5.5, arc: 1.1, dur: 3.5, mist: true }),
    hold: quick(CP.throw, k => {
      const [tx, tz] = target(k), tg = nearest(tx, tz, 3); sfx('shatter');
      if (!tg) { V.sparks(tx, gy(tx, tz) + 0.6, tz, 12, { cols: ['#ffffff', '#bfeaff'], s0: 2, s1: 6, up: 2, life: 0.4 }); return; }
      const y = aimY(tg); V.arc([hand().x, hand().y, hand().z], [tg.x, y, tg.z], { col: '#bfeaff', w: 0.05, dur: 0.25 });
      tg.hit(10, tg.x - P.x, tg.z - P.z, 1, { spell: true, el: FROST });
      if (!isBig(tg)) { tg.ref.es.frozen = Math.max(tg.ref.es.frozen, 4); tg.ref.es.chill = 0; G.num(tg.x, y + 1, tg.z, 'ENCASED', true, '#bfeaff'); } else stack(tg, FROST, 2);
      V.dome(tg.x, (tg.y || 0) + 0.2, tg.z, { r: 1.3, dur: 0.4, col: '#bfeaff', a: 0.7, sphere: true }); V.sparks(tg.x, y, tg.z, 22, { cols: ['#ffffff', '#bfeaff'], s0: 3, s1: 9, up: 2, life: 0.5, w: 0.035 }); G.hitstop(0.05);
    }, { w: 0.18, r: 0.24 }),
    ward: quick(CP.self, k => {
      if (B.wardShell) B.wardShell.stop = true; B.ward = 4; B.wardHits = 0; sfx('clink'); sfx('shatter', 0.4);
      B.wardShell = V.dome(P.x, P.y + 1, P.z, { r: 1.45, dur: 4, col: '#bfeaff', a: 0.55, hold: true, sphere: true, follow: () => ({ x: P.x, y: P.y + 1, z: P.z }) });
      V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 2.2, dur: 0.3, col: '#bfeaff', w: 0.12 });
    }, { w: 0.15, r: 0.22 }),
    // Gravity --------------------------------------------------------------------
    well: quick(CP.lift, k => { const [tx, tz] = target(k); wellAt(tx, tz); }, { w: 0.22, hold: 0.12, r: 0.3, gather: 2 }),
    lift: quick(CP.lift, k => {
      const [tx, tz] = target(k), y = gy(tx, tz); sfx('rumble'); sfx('chime', 0.5);
      V.ring(tx, y + 0.1, tz, { r: 3.4, dur: 0.4, col: '#b48cff', w: 0.1, hot: 3 }); V.pillar(tx, y, tz, { r: 2.4, h: 5, dur: 0.6, col: '#b48cff', a: 0.35 });
      for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = rnd(0.3, 3.2); V.streak(tx + Math.sin(a) * r, y + rnd(0, 0.5), tz + Math.cos(a) * r, 0, rnd(4, 9), 0, { col: Math.random() < 0.5 ? '#b48cff' : '#e8dcff', g: 0, drag: 2, life: 0.6, w: 0.03 }); }
      zap('lift', tx, tz, 3.3, 6, 0, { area: true, col: '#b48cff', onHit: t => { if (!isBig(t) && suspend(t.ref.es, 4, rnd(2.2, 2.9))) { t.ref.lvy = 0; G.num(t.x, aimY(t) + 1, t.z, 'LIFTED', false, '#c9a8ff'); } } });
    }, { w: 0.2, hold: 0.12, r: 0.3 }),
    down: quick(CP.slam, k => {
      const y = gy(P.x, P.z); let n = 0; sfx('slam', 3); sfx('boom', 0.6); G.shake(0.5); G.hitstop(0.07);
      V.ring(P.x, y + 0.1, P.z, { r: 12, dur: 0.5, col: '#b48cff', w: 0.05, hot: 3 }); V.dome(P.x, y, P.z, { r: 2, dur: 0.3, col: '#b48cff', a: 0.5 });
      const p = hand();
      for (const t of targets()) {
        if (!t.enemy || t.spellObj) continue; const e = t.ref, d = Math.hypot(t.x - P.x, t.z - P.z); if (d > 12) continue;
        const up = (e.es && e.es.susp > 0) || (e.ly || 0) > 0.5;
        if (up) { const h = e.ly || 0;
          t.hit(12, 0.01, 0, 0, { spell: true, slam: true, height: h, skill: 'down' });   // (while still hanging: the DOWNFALL combo)
          e.es.susp = 0; e.lvy = -26; e.suspDrop = true; e.dropH = Math.max(e.dropH || 0, h); V.arc([p.x, p.y, p.z], [t.x, aimY(t), t.z], { col: '#c9a8ff', w: 0.04, dur: 0.25, delay: n * 0.03 }); n++; }
        else if (e.fly) { e.es.stun = Math.max(e.es.stun, 1.5); t.hit(14, t.x - P.x, t.z - P.z, 2, { spell: true, slam: true, skill: 'down' }); n++; }
        else if (d < 3.2) { t.hit(8, t.x - P.x, t.z - P.z, 6, { spell: true, slam: true, area: true, skill: 'down' }); }
      }
      if (n) G.slowmo(0.25, 0.4);
    }, { w: 0.24, s: 0.07, hold: 0.16, r: 0.34, upper: false }),
    orbit: quick(CP.self, k => orbitStones(), { w: 0.18, r: 0.26 }),
    // Wild -----------------------------------------------------------------------
    grasp: quick(CP.slam, k => {
      const [tx, tz] = target(k), y = gy(tx, tz); sfx('roots'); G.shake(0.25);
      V.ring(tx, y + 0.08, tz, { r: 3.8, dur: 0.4, col: '#c8955a', w: 0.1 }); particles.burst(tx, y + 0.1, tz, 20, ['#5e4a2a', '#7a5a34', '#3d2e1a'], { up: 4, upR: 3, s1: 4, g: 18, size: 0.08 });
      tendrils(tx, tz, 3.5, 4);
      zap('grasp', tx, tz, 3.6, 6, 0, { area: true, col: '#c8955a', onHit: t => { if (t.enemy && t.ref.es) { root(t.ref.es, 4, isBig(t)); G.num(t.x, aimY(t) + 1, t.z, 'ROOTED', false, '#c8955a'); } } });
    }, { w: 0.24, hold: 0.12, r: 0.32, upper: false }),
    thorns: quick(CP.slam, k => {
      const yaw = Math.atan2(k.tx - P.x, k.tz - P.z); sfx('roots'); sfx('rumble', 0.6);
      for (let i = 0; i < 14; i++) { const d = 1.2 + i * 0.8, x = P.x + Math.sin(yaw) * d, z = P.z + Math.cos(yaw) * d, delay = i * 0.035;
        add({ t: -delay, done: false, update(dt) { this.t += dt; if (this.t < 0 || this.done) return !this.done; this.done = true;
          V.spikes(x, z, { n: 5, r0: 0, r1: 0.9, h: 1.5, wave: 0.05, life: 0.9, col: '#9be36b' }); particles.puff(x, gy(x, z), z, 3, '#6a5a44', { s: 1 });
          zap('th' + i, x, z, 1.3, 14, 3, { el: SPORE, area: true, launch: 6.5, set: k.thornSet || (k.thornSet = new Set()), col: '#9be36b', sparks: 4 }); return false; } }); }
    }, { w: 0.22, hold: 0.1, r: 0.3, upper: false }),
    bloom: quick(CP.throw, k => {
      const p = hand(), [tx, tz] = target(k), d = Math.hypot(tx - p.x, tz - p.z), t = 0.35 + d * 0.035, vy = (gy(tx, tz) - p.y) / t + 9 * t * 0.5;
      sfx('poof', 0.5);
      shot({ id: 'bloom', x: p.x, y: p.y, z: p.z, vx: (tx - p.x) / t, vy, vz: (tz - p.z) / t, g: 9, r: 0.22, col: '#9be36b', el: SPORE, dmg: 4, knock: 1, life: 2, mesh: new THREE.Mesh(GEO.pod, glowMat('#9be36b', 1.6)), spin: 9,
        onEnd: (x, y, z) => { if (G.elemental) G.elemental.areaElement(x, z, SPORE, 3.2); sfx('poof');
          zap('bl' + Math.random(), x, z, 3.3, 6, 1, { el: SPORE, area: true, set: new Set(), col: '#9be36b', onHit: t => { if (t.enemy && t.ref.es) { soak(t.ref.es, 6); G.num(t.x, aimY(t) + 1, t.z, 'SOAKED', false, '#9fd0e8'); } } }); } });
    }, { w: 0.16, r: 0.22 }),
    // Storm ----------------------------------------------------------------------
    spear: quick(CP.throw, k => {
      const p = hand(), [tx, tz] = target(k), tg = nearest(tx, tz, 2.5), [vx, vy, vz] = aimTo(k, p.x, p.y, p.z, 44, tg ? tg.x : tx, tg ? tg.z : tz, tg ? aimY(tg) : gy(tx, tz) + 1);
      const m = new THREE.Group(); m.add(new THREE.Mesh(GEO.spear, glowMat('#fff2b0', 3))); m.add(new THREE.Mesh(GEO.tip, glowMat('#ffe27a', 4))); sfx('zap'); G.flash(p.x, p.y, p.z, '#ffe27a', 4, 0.15);
      shot({ id: 'spear', x: p.x, y: p.y, z: p.z, vx, vy, vz, r: 0.15, col: '#ffe27a', el: GLOW, dmg: 20, knock: 5, pierce: 99, life: 0.8, mesh: m, face: true,
        trail: S => { if (Math.random() < 0.9) V.streak(S.x, S.y, S.z, rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3), { col: '#fff2b0', g: 0, drag: 3, life: 0.25, w: 0.03 }); },
        pre: t => { if (t.enemy && t.ref.es && t.ref.es.lit > 0) { t.ref.es.stun = Math.max(t.ref.es.stun, 1.4); G.num(t.x, aimY(t) + 1.1, t.z, 'STUNNED', true, '#ffe27a'); G.hitstop(0.05); } } });
    }, { w: 0.18, r: 0.22 }),
    arc: quick(CP.throw, k => {
      const p = hand(), [tx, tz] = target(k); let cur = nearest(tx, tz, 4) || nearest(P.x, P.z, 10); sfx('zap'); sfx('buzz', 0.4);
      if (!cur) { V.arc([p.x, p.y, p.z], [tx, gy(tx, tz) + 0.3, tz], { col: '#fff2a0' }); return; }
      const hit = new Set(); let from = [p.x, p.y, p.z];
      for (let j = 0; j < 5 && cur; j++) {
        hit.add(cur.ref); const t = cur, to = [t.x, aimY(t), t.z], delay = j * 0.07, wet = t.enemy && t.ref.es && (t.ref.es.soak > 0 || t.ref.es.frozen > 0);
        V.arc(from, to, { col: '#fff2a0', w: 0.06, dur: 0.3, delay });
        add({ t: -delay, update(dt) { this.t += dt; if (this.t < 0) return true; t.hit(16, t.x - from[0], t.z - from[2], 2, { spell: true, el: GLOW, skill: 'arc' }); G.flash(to[0], to[1], to[2], '#fff2a0', 3, 0.12); return false; } });
        from = to; const reach = wet ? 12 : 6; cur = null; let bd = 1e9;
        for (const u of targets()) { if (hit.has(u.ref) || u.spellObj) continue; const d = Math.hypot(u.x - t.x, u.z - t.z), uw = u.enemy && u.ref.es && (u.ref.es.soak > 0 || u.ref.es.frozen > 0), sc = d - (uw ? 4 : 0); if (d < reach && sc < bd) { bd = sc; cur = u; } }
      }
    }, { w: 0.16, r: 0.22 }),
    mend: quick(CP.self, k => {
      B.mend = 5; sfx('chime'); V.pillar(P.x, gy(P.x, P.z), P.z, { r: 1, h: 5, dur: 0.8, col: '#fff2b0', a: 0.5 }); V.sigil(P.x, gy(P.x, P.z), P.z, { r: 2.2, dur: 1.4, col: '#ffe27a' });
    }, { w: 0.24, hold: 0.12, r: 0.3 }),
  };

  // channelled breath (fire / frost): hold to pour; drains Essence; touch, wheel and click casts pour for a set time
  function channel(el, cl, o) {
    return { upper: false, tick(dt) {
      const k = K(), W = 0.18, S = SPELLS[k.id];
      const live = k.t < W || (k.auto ? k.t < W + 1.6 : k.held) && k.t < W + o.dur && ess.val > 0;
      if (k.t >= W && !k.done) {
        if (!live) { k.done = true; k.dt0 = k.t; }
        else {
          ess.drain(S.drain * (c.costK ? c.costK() : 1) * dt);
          // steer the stream toward the cursor / crosshair / stick
          const aim = k.src === 'kb' && P.ax != null ? Math.atan2(P.ax - P.x, P.az - P.z) : P.moveIn ? P.mvYaw : k.yaw; k.yaw += angDiff(aim, k.yaw) * (1 - Math.exp(-5 * dt));
          const p = hand(), fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
          for (let i = 0; i < (o.mist ? 3 : 4); i++) { const a = k.yaw + rnd(-o.arc / 2, o.arc / 2) * 0.8, sp = rnd(9, 14); V.streak(p.x, p.y, p.z, Math.sin(a) * sp, rnd(-0.5, 1.2), Math.cos(a) * sp, { col: o.mist ? (Math.random() < 0.5 ? '#ffffff' : '#bfeaff') : (Math.random() < 0.4 ? '#ffd27a' : Math.random() < 0.6 ? '#ff8a3d' : '#ff4a1a'), g: o.mist ? 0.5 : -3, drag: 2.2, life: rnd(0.32, 0.45), w: o.mist ? 0.09 : 0.08, len: 0.02 }); }
          if (Math.random() < dt * (o.mist ? 22 : 10)) particles.add.spawn({ x: p.x + fx * rnd(1, 5), y: p.y + rnd(-0.3, 0.6), z: p.z + fz * rnd(1, 5), vx: fx * 2, vy: 0.4, vz: fz * 2, life: 0.8, size: o.mist ? 0.5 : 0.3, col: new THREE.Color(o.mist ? '#e8f6ff' : '#4a3a30'), a: 0.35, drag: 1.5 });
          k.tick = (k.tick || 0) - dt;
          if (k.tick <= 0) { k.tick = o.tick; k.n = (k.n || 0) + 1; zap('ch' + k.n, P.x, P.z, o.r, o.dmg, 1.2, { el, area: true, arc: o.arc, yaw: k.yaw, sparks: 2, col: cl }); if (k.n % 3 === 0) c.infuse(el, P.x + fx * o.r * 0.7, P.z + fz * o.r * 0.7, 1.4); }
          if (!k.snd || k.t - k.snd > 0.3) { k.snd = k.t; sfx(o.mist ? 'buzz' : 'whoosh', 0.35); }
        }
      }
      if (!k.done) c.anim(CP.pour, Math.min(k.t, W + 0.07 + 0.05), W, 0.07, 99, 0.3, { glow: 0.3, trail: false });
      else c.anim(CP.pour, W + 0.07 + 0.05 + (k.t - k.dt0) * 1, W, 0.07, 0.05, 0.3, { glow: 0.2, trail: false });
      c.drive(0); k.cancel = W;
      return !k.done || k.t - k.dt0 < 0.25;
    } };
  }

  function sunLand(x, z, ch) {
    const y = gy(x, z), well = wells.find(w => w.t < w.dur && Math.hypot(w.x - x, w.z - z) < w.r + 1);
    const big = !!well, R0 = (3.4 + ch * 2) * (big ? 1.5 : 1), dmg = Math.round((36 + ch * 44) * (big ? 1.8 : 1));
    const go = () => {
      G.hitstop(0.12); G.shake(big ? 1.2 : 0.9); G.slowmo(0.35, 0.4); c.screen('#ff8a3d', big ? 0.35 : 0.22, 0.35, 0.016);
      V.dome(x, y, z, { r: R0 * 0.8, dur: 0.45, col: big ? '#ffd27a' : '#ff8a3d', a: 0.75 }); V.ring(x, y + 0.1, z, { r: R0 * 1.6, dur: 0.6, col: '#ff8a3d', w: 0.07, hot: 3 }); V.ring(x, y + 0.08, z, { r: R0 * 2.2, dur: 1, col: '#e8dcc0', w: 0.12, a: 0.5, delay: 0.05 });
      V.pillar(x, y, z, { r: R0 * 0.4, h: 10, dur: 0.6, col: '#ffb15c', a: 0.7 }); V.crack(x, y, z, { size: R0 * 2, col: '#ff8a3d', dur: 5 }); V.dustWall(x, y, z, { r0: 1, r1: R0 * 1.4, h: 2.4, dur: 1.2, col: '#5a4a40' });
      V.sparks(x, y + 0.4, z, 60, { cols: ['#ffd27a', '#ff8a3d', '#ffffff'], s0: 6, s1: 20, up: 6, g: 20, life: 0.8, w: 0.05, floor: y });
      G.flash(x, y + 1, z, '#ff8a3d', 10, 0.6); sfx('boom'); sfx('slam', 5);
      c.bigHit(zap('sun' + Math.random(), x, z, R0, dmg, 12, { el: FIRE, area: true, launch: 5, set: new Set(), sparks: 12 })); if (c.infuse) c.infuse(FIRE, x, z, R0 * 0.8);
      if (big) comboText(x, y + 3, z, 'supernova');
    };
    if (!well) { go(); return; }
    // SUPERNOVA: the well swallows the sun, drags everything in, then it all goes off
    well.t = well.dur; G.slowmo(0.4, 0.3); sfx('rumble');
    add({ t: 0, update(dt) { this.t += dt; for (const t of targets()) if (t.enemy && !t.spellObj) { const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d < R0 * 1.5 && d > 0.3) { t.ref.x += dx / d * Math.min(d, 14 * dt); t.ref.z += dz / d * Math.min(d, 14 * dt); } }
      if (Math.random() < 0.9) { const a = Math.random() * 6.28, r = R0 * 1.4; V.streak(x + Math.sin(a) * r, y + rnd(0.3, 2), z + Math.cos(a) * r, -Math.sin(a) * r * 4, 0, -Math.cos(a) * r * 4, { col: Math.random() < 0.5 ? '#ffd27a' : '#b48cff', g: 0, drag: 0, life: 0.25, w: 0.05 }); }
      if (this.t > 0.35) { go(); return false; } return true; } });
  }

  // Glacier Spire: an ice pillar you can shatter (sword, arrow, spell); crumbles by itself after 6 s
  function spireAt(x, z, y) {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    const mat = new THREE.MeshStandardMaterial({ color: '#cfefff', roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.82, emissive: '#3a7aa8', emissiveIntensity: 0.5, flatShading: true });
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(GEO.spire, mat), a = i / 5 * 6.28; m.position.set(i ? Math.sin(a) * 0.55 : 0, 0, i ? Math.cos(a) * 0.55 : 0); m.scale.set(i ? 0.6 : 1, i ? rnd(1.4, 2.2) : 3.2, i ? 0.6 : 1); m.rotation.set(i ? rnd(-0.35, 0.35) : 0, rnd(0, 6), i ? rnd(-0.35, 0.35) : 0); m.castShadow = true; g.add(m); }
    g.scale.y = 0.01;
    const T = { ref: g, spellObj: g, noTarget: true, x, z, y, r: 0.8, h: 3, t: 0, hit: () => breakIt(true) };
    spellTargets.push(T);
    const o = add({ update(dt) { T.t += dt; g.scale.y = Math.min(1, T.t / 0.12); if (T.t > 6) { breakIt(false); return false; } return !T.broken; }, kill: () => { scene.remove(g); } });
    function breakIt(struck) {
      if (T.broken) return; T.broken = true; const i = spellTargets.indexOf(T); if (i >= 0) spellTargets.splice(i, 1); scene.remove(g); mat.dispose();
      particles.burst(x, y + 1.2, z, 34, ['#ffffff', '#cfefff', '#8fd8ff'], { s1: 7, up: 4, g: 14, size: 0.1, l1: 0.8 });
      if (!struck) { sfx('shatter', 0.4); return; }
      sfx('shatter'); G.shake(0.45); G.hitstop(0.07); V.ring(x, y + 0.1, z, { r: 4.6, dur: 0.4, col: '#bfeaff', w: 0.1, hot: 3 }); V.dome(x, y, z, { r: 2.6, dur: 0.3, col: '#bfeaff', a: 0.6 });
      V.sparks(x, y + 1, z, 40, { cols: ['#ffffff', '#bfeaff', '#8fd8ff'], s0: 6, s1: 16, up: 3, life: 0.6, w: 0.045 }); G.num(x, y + 3.2, z, 'SHATTERED', true, '#bfeaff');
      zap('spx', x, z, 4.2, 28, 8, { el: FROST, area: true, set: new Set(), self: g, onHit: t => stack(t, FROST, 2) }); if (c.infuse) c.infuse(FROST, x, z, 3);
    }
    return g;
  }

  // Lodestar Well: pulls foes in for 3.2 s and hangs the light ones; ticks of crushing damage
  function wellAt(x, z) {
    const y = gy(x, z) + 1.3, W = { x, z, r: 4.6, t: 0, dur: 3.2, set: new Set(), tick: 0 }; wells.push(W); sfx('rumble'); sfx('sun', 0.5);
    const core = new THREE.Mesh(GEO.ball, new THREE.MeshBasicMaterial({ color: '#05020a' })), halo = new THREE.Mesh(GEO.ball, glowMat('#b48cff', 2.4)); halo.material.opacity = 0.3; core.position.set(x, y, z); halo.position.set(x, y, z); scene.add(core, halo);
    const cy = V.cyclone({ follow: () => ({ x, y: y - 1.3, z }), col: '#b48cff', dur: W.dur, r: 3.2, h: 2.6 });
    V.ring(x, y - 1.2, z, { r: 5, dur: 0.4, col: '#b48cff', w: 0.08, hot: 3 });
    add({ update(dt) {
      W.t += dt; const u = Math.min(1, W.t / 0.2) * Math.min(1, (W.dur - W.t) / 0.25 + 0.001), pulse = 1 + Math.sin(W.t * 18) * 0.06;
      core.scale.setScalar(0.45 * u * pulse); halo.scale.setScalar(1.1 * u * pulse);
      for (const t of targets()) {
        if (!t.enemy || t.spellObj) continue; const e = t.ref, dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d > W.r) continue;
        if (d > 0.5 && !(e.T && e.T.heavy && e.T.heavy < 0.4)) { const s = Math.min(d - 0.4, (isBig(t) ? 2 : 7) * dt); e.x += dx / d * s; e.z += dz / d * s; }
        if (!isBig(t) && d < 2.4 && !(e.es.susp > 0)) { if (suspend(e.es, Math.max(0.6, W.dur - W.t + 0.4), rnd(1.4, 2.4))) e.lvy = 0; }
      }
      W.tick -= dt; if (W.tick <= 0) { W.tick = 0.5; zap('w' + Math.random(), x, z, W.r * 0.6, 4, 0, { area: true, set: new Set(), col: '#b48cff', sparks: 2 }); }
      if (Math.random() < 0.6) { const a = Math.random() * 6.28, r = rnd(1.5, 4.5); V.streak(x + Math.sin(a) * r, y + rnd(-1, 1), z + Math.cos(a) * r, -Math.sin(a) * r * 3 + Math.cos(a) * 4, 0, -Math.cos(a) * r * 3 - Math.sin(a) * 4, { col: Math.random() < 0.5 ? '#b48cff' : '#5a3a8a', g: 0, drag: 0, life: 0.3, w: 0.035 }); }
      if (W.t >= W.dur) { scene.remove(core, halo); halo.material.dispose(); if (cy) cy.stop = true; const i = wells.indexOf(W); if (i >= 0) wells.splice(i, 1); V.ring(x, y, z, { n: [0, 1, 0], r: 3, dur: 0.3, col: '#b48cff', w: 0.08 }); return false; }
      return true;
    }, kill() { scene.remove(core, halo); } });
  }

  // Orbit Stones: five stones circle the Knight (contact hits), then fly at the nearest foes one by one
  function orbitStones() {
    const stones = [], mat = new THREE.MeshStandardMaterial({ color: '#6a6070', roughness: 0.8, emissive: '#b48cff', emissiveIntensity: 0.6, flatShading: true });
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(GEO.stone, mat); m.castShadow = true; scene.add(m); stones.push({ m, a: i / 5 * 6.28, gone: false, hitT: new Map() }); }
    sfx('rumble'); let t = 0, fireT = 1.2;
    add({ update(dt) {
      t += dt; let left = 0;
      for (const s of stones) { if (s.gone) continue; left++; s.a += dt * 4.2; const r = 1.35, x = P.x + Math.sin(s.a) * r, z = P.z + Math.cos(s.a) * r, y = P.y + 1.2 + Math.sin(s.a * 2) * 0.15;
        s.m.position.set(x, Math.min(y, gy(x, z) + 0.2 + Math.min(1, t * 3) * (y - gy(x, z) - 0.2)), z); s.m.rotation.x += dt * 5; s.m.rotation.y += dt * 3;
        for (const tg of targets()) { if (tg.spellObj) continue; if (Math.hypot(tg.x - x, tg.z - z) < tg.r + 0.35 && (s.hitT.get(tg.ref) || 0) < t) { s.hitT.set(tg.ref, t + 0.5); tg.hit(8, tg.x - P.x, tg.z - P.z, 3, { spell: true, proj: true, skill: 'orbit' }); V.sparks(x, y, z, 6, { cols: ['#b48cff', '#ffffff'], s0: 2, s1: 6, life: 0.3 }); sfx('thunk', 0.4); } } }
      if (t > fireT && left) {
        let tg = null, bd = 12; for (const u of targets()) { if (u.spellObj) continue; const d = Math.hypot(u.x - P.x, u.z - P.z); if (d < bd) { bd = d; tg = u; } }
        if (tg || t > 6) { fireT = t + 0.18; const s = stones.find(q => !q.gone); s.gone = true; const p = s.m.position, tx = tg ? tg.x : P.x + Math.sin(P.yaw) * 10, tz = tg ? tg.z : P.z + Math.cos(P.yaw) * 10, ty = tg ? aimY(tg) : p.y, [vx, vy, vz] = aimTo(null, p.x, p.y, p.z, 26, tx, tz, ty);
          scene.remove(s.m); sfx('whoosh', 0.5); shot({ id: 'orbit', x: p.x, y: p.y, z: p.z, vx, vy, vz, r: 0.2, col: '#b48cff', dmg: 18, knock: 6, life: 1, mesh: new THREE.Mesh(GEO.stone, mat), spin: 14 }); }
      }
      if (!left) { mat.dispose(); return false; }
      return true;
    }, kill() { for (const s of stones) scene.remove(s.m); } });
  }

  // root tendrils curling up at (x, z) for `dur` seconds (the hold itself is the ROOTED status on each foe)
  function tendrils(x, z, r, dur) {
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#7a5a34', roughness: 0.9, emissive: '#2a1a08', emissiveIntensity: 0.4, flatShading: true }); scene.add(g);
    const ts = []; for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r, tx = x + Math.sin(a) * d, tz = z + Math.cos(a) * d, m = new THREE.Mesh(GEO.tendril, mat); m.position.set(tx, gy(tx, tz) - 0.1, tz); m.rotation.set(rnd(-0.5, 0.5), rnd(0, 6), rnd(-0.5, 0.5)); m.scale.set(1, 0.01, 1); g.add(m); ts.push({ m, h: rnd(0.5, 1.1), d: Math.random() * 0.15 }); }
    let t = 0; add({ update(dt) { t += dt; for (const q of ts) { const u = Math.max(0, Math.min(1, (t - q.d) / 0.15)), out = Math.max(0, Math.min(1, (dur - t) / 0.4)); q.m.scale.y = 0.01 + q.h * u * out; q.m.rotation.y += dt * 0.6; }
      if (t > dur) { scene.remove(g); mat.dispose(); return false; } return true; }, kill() { scene.remove(g); } });
  }

  return { runs: R, update, onHurt, reset, buffs: B, wells, get kindled() { return B.kindle > 0; }, poses: CP };
}
