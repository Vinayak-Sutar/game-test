// Skills. Each one is data (name, element, cost, cooldown, description, icon colours) plus a start() that returns an
// action: a little timeline that poses the Knight, fires its effects at the right frames and deals damage.
//   action: { dur, root (no walking) | moveK (walk speed while casting), atk(t) → the Knight's pose, update(dt, t), channel? }
// Damage = base × level/gear multipliers (G.dmgK(el)). Legendary items (G.stats.leg) change how some skills behave.
import * as THREE from 'three';
import { PS, phase } from './poses.js';
import { EL } from './elements.js';
import { sfx } from '../engine/audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const V = new THREE.Vector3();

export const SKILLS = {
  rive: { name: 'Rive', el: 'phys', tag: 'Melee', cost: 0, cd: 0, desc: 'A three-strike sword combo. The third strike cracks the ground. Each hit restores mana.', icon: ['#ffe6c0', '#7a5a3a', 'slash'] },
  cyclone: { name: 'Cyclone', el: 'phys', tag: 'Melee · Channel', cost: 0, drain: 16, cd: 0, desc: 'Hold to spin with the blade out, cutting everything around you. Move while spinning.', icon: ['#ffe6c0', '#5a6a8a', 'spin'] },
  fireball: { name: 'Fireball', el: 'fire', tag: 'Fire · Projectile', cost: 10, cd: 0, desc: 'Hurl a ball of fire that explodes on impact and sets foes burning.', icon: ['#ffb050', '#a0200a', 'orb'] },
  meteor: { name: 'Meteor', el: 'fire', tag: 'Fire · Area', cost: 32, cd: 5, desc: 'Call a burning rock down on the target. Leaves the ground on fire.', icon: ['#ffd27a', '#6a1a08', 'meteor'] },
  flamerush: { name: 'Flame Rush', el: 'fire', tag: 'Fire · Movement', cost: 8, cd: 1.2, desc: 'Dash through foes in a burst of flame, leaving burning ground behind.', icon: ['#ffb050', '#5a1a0a', 'dash'] },
  glacier: { name: 'Glacier', el: 'cold', tag: 'Cold · Area', cost: 20, cd: 0.7, desc: 'Drive the blade down: ice erupts in a line ahead, chilling and freezing foes.', icon: ['#d8f4ff', '#1a4a8a', 'spikes'] },
  frostnova: { name: 'Frost Nova', el: 'cold', tag: 'Cold · Area', cost: 26, cd: 4, desc: 'A ring of ice bursts out around you and freezes everything it touches.', icon: ['#e8faff', '#14406a', 'nova'] },
  chain: { name: 'Chain Lightning', el: 'light', tag: 'Lightning · Chain', cost: 14, cd: 0, desc: 'A bolt that leaps between foes, shocking each one (shocked foes take more damage).', icon: ['#e0ecff', '#2a3a9a', 'bolt'] },
  staticorb: { name: 'Static Orb', el: 'light', tag: 'Lightning · Projectile', cost: 24, cd: 1.5, desc: 'A slow orb that lashes every foe near it with lightning, then bursts.', icon: ['#c8e0ff', '#1a2a6a', 'storm'] },
  teleport: { name: 'Teleport', el: 'light', tag: 'Lightning · Movement', cost: 12, cd: 1.6, desc: 'Blink to the cursor. Arriving releases a shocking pulse.', icon: ['#e0f0ff', '#2a2a6a', 'blink'] },
  singularity: { name: 'Singularity', el: 'void', tag: 'Void · Area', cost: 38, cd: 7, desc: 'Open a rift that drags foes in and grinds them, then collapses in a blast.', icon: ['#e0b0ff', '#2a0a4a', 'void'] },
  smite: { name: 'Smite', el: 'holy', tag: 'Holy · Area', cost: 18, cd: 0.4, desc: 'A pillar of light strikes the target. Heals you a little for each foe it hits.', icon: ['#fff0b0', '#8a6a1a', 'pillar'] },
};
export const SKILL_ORDER = ['rive', 'cyclone', 'fireball', 'meteor', 'flamerush', 'glacier', 'frostnova', 'chain', 'staticorb', 'teleport', 'singularity', 'smite'];
export const DEFAULT_SLOTS = ['rive', 'fireball', 'glacier', 'chain', 'meteor', 'singularity', 'flamerush'];

export function createSkills(G) {
  const { fx, enemies, level } = G, projs = [];
  const P = () => G.P;
  const dmg = (base, el) => base * G.dmgK(el);
  const hand = () => { G.knight.handL(V); return { x: V.x, y: V.y, z: V.z }; };
  const tip = () => { G.knight.bladeTip.getWorldPosition(V); return { x: V.x, y: V.y, z: V.z }; };
  const hitArc = (x, z, yaw, r, arc) => enemies.inRadius(x, z, r).filter(e => Math.abs(angDiff(Math.atan2(e.x - x, e.z - z), yaw)) < arc / 2 || Math.hypot(e.x - x, e.z - z) < e.T.r * e.scale + 0.6);
  const clampTo = (aim, max) => { const p = P(), dx = aim.x - p.x, dz = aim.z - p.z, l = Math.hypot(dx, dz); if (l <= max) return { x: aim.x, z: aim.z }; return { x: p.x + dx / l * max, z: p.z + dz / l * max }; };
  const hitFeel = (e, c, k = 1) => { const h = e.M.h * e.scale * 0.55; fx.P.sparks(e.x, h, e.z, c, Math.round(10 * k), 7 * k, { size: 0.06 }); fx.P.add({ x: e.x, y: h, z: e.z, life: 0.12, size: 1.1 * k, size1: 1.8 * k, tile: 0, col: c, k: 2.5, fadeIn: 0.01 }); };

  // the Knight's pose for a skill pose set over a w/s/hold/r timeline
  const pose = (set, t, w, s, hold, r, extra = {}) => ({ kind: 'skill', pose: set, ph: phase(t, w, s, hold, r), charge: 0, upper: false, ...extra });

  /* ================================================================ RIVE: 3-hit combo */
  const RIVE = [
    { kind: 1, w: 0.1, s: 0.07, r: 0.2, dmg: 24, r_: 2.9, arc: 2.4, flip: false, roll: 0.25 },
    { kind: 2, w: 0.09, s: 0.07, r: 0.2, dmg: 24, r_: 2.9, arc: 2.4, flip: true, roll: -0.25 },
    { kind: 3, w: 0.18, s: 0.08, r: 0.3, dmg: 46, r_: 3.4, arc: 1.4, flip: false, roll: 0, slam: true },
  ];
  function rive(ctx) {
    const p = P(); const i = (p.combo && G.time - p.comboT < 0.75) ? (p.comboI + 1) % 3 : 0; p.comboI = i; p.combo = true;
    const S = RIVE[i], yaw = ctx.yaw, dur = S.w + S.s + S.r * (i === 2 ? 1 : 0.65); let hit = false;
    sfx('swing');
    return { dur, root: true, faceT: S.w, trailCol: '#fff0d8', lunge: i === 2 ? 2.2 : 4.5,
      atk: t => ({ kind: S.kind, ph: phase(t, S.w, S.s, 0.02, S.r), charge: 0, trail: t > S.w * 0.6 && t < S.w + S.s + 0.06, glow: 0.4 }),
      update(dt, t) {
        if (!hit && t >= S.w) { hit = true; p.comboT = G.time + dur;
          const hx = p.x + Math.sin(yaw) * 0.6, hz = p.z + Math.cos(yaw) * 0.6;
          if (S.slam) fx.slash(p.x, 1.6, p.z, { yaw, r: S.r_ + 0.3, arc: 1.2, col: '#ffe2b0', k: 2.6, dur: 0.26, pitch: -1.45, inner: 0.3 });
          else fx.slash(p.x, 1.05, p.z, { yaw, r: S.r_, arc: S.arc, col: '#ffe2b0', k: 2.4, dur: 0.24, flip: S.flip, roll: S.roll });
          const hits = hitArc(hx, hz, yaw, S.r_, S.arc);
          if (S.slam) { const sx = p.x + Math.sin(yaw) * 2.4, sz = p.z + Math.cos(yaw) * 2.4; fx.ring(sx, sz, { r: 3.2, col: '#ffd8a0', k: 2.4, dur: 0.4 }); fx.decal(sx, sz, 'cracks', { r: 2.2, add: true, col: '#ffcf8a', k: 1.2, dur: 1.5 });
            fx.P.debris(sx, 0.2, sz, '#6a5a48', 14, 6); fx.P.smoke(sx, 0.2, sz, '#4a4038', 5, { size: 0.8, sp: 2 }); fx.shake(0.22); sfx('slam', 60);
            for (const e of enemies.inRadius(sx, sz, 2.4)) if (!hits.includes(e)) hits.push(e);
            if (G.stats.leg.has('riveWave')) wave(p.x, p.z, yaw); }
          for (const e of hits) { enemies.damage(e, dmg(S.dmg, 'phys'), { el: 'phys', kb: S.slam ? 5 : 2.5 }); hitFeel(e, '#ffe2b0'); G.addMana(3); }
          if (hits.length) { fx.hitstop(S.slam ? 0.09 : 0.05); fx.shake(S.slam ? 0.25 : 0.1); sfx(hits.length > 2 ? 'crit' : 'hit'); }
        }
      } };
  }
  // legendary: the third Rive strike sends a travelling blade wave
  function wave(x, z, yaw) { const w = { x: x + Math.sin(yaw), y: 1, z: z + Math.cos(yaw), t: 0, hit: new Set() };
    fx.every(0.5, (dt, t) => { w.x += Math.sin(yaw) * 22 * dt; w.z += Math.cos(yaw) * 22 * dt; if (Math.random() < 0.9) fx.slash(w.x, 0.9, w.z, { yaw, r: 2.2, arc: 1.8, col: '#ffe2b0', k: 1.4, dur: 0.14, inner: 0.7 });
      for (const e of enemies.inRadius(w.x, w.z, 2)) if (!w.hit.has(e)) { w.hit.add(e); enemies.damage(e, dmg(30, 'phys'), { el: 'phys', kb: 3 }); hitFeel(e, '#ffe2b0'); } }); }

  /* ================================================================ CYCLONE: channel */
  function cyclone(ctx) {
    const p = P(); let tick = 0, spin = 0, ring = 0, snd = 0;
    sfx('whirl');
    return { dur: 1e9, channel: true, moveK: 0.72, trailCol: '#e8f0ff', trailLife: 0.3,
      atk: t => { const u = Math.min(1, t / 0.18); return { kind: 'skill', pose: PS.spinT, ph: u < 1 ? u : 1 + (0.5 + 0.5 * Math.sin(spin * 2)), charge: 0, spin, glow: 1.2, trail: true }; },
      update(dt, t) {
        spin += dt * 15; tick -= dt; ring -= dt; snd -= dt;
        if (snd <= 0) { snd = 0.42; sfx('whirl', 100); }
        if (ring <= 0) { ring = 0.1; fx.slash(p.x, 1.0, p.z, { yaw: spin + p.yaw, r: 3.1, arc: 2.6, col: '#dfe8ff', k: 1.6, dur: 0.2, inner: 0.55 });
          if (G.stats.leg.has('cycloneFire')) { fx.P.fire(p.x + rnd(-2, 2), 0.3, p.z + rnd(-2, 2), 0.8, { n: 2 }); } }
        if (Math.random() < 0.6) { const a = Math.random() * 6.28; fx.P.alpha({ x: p.x + Math.cos(a) * 2.6, y: 0.1, z: p.z + Math.sin(a) * 2.6, vx: -Math.sin(a) * 6, vy: 0.6, vz: Math.cos(a) * 6, life: 0.45, size: 0.6, size1: 1.4, tile: 2, col: '#8a7a68', a: 0.35, drag: 2 }); }
        if (tick <= 0) { tick = 0.2; const hits = enemies.inRadius(p.x, p.z, 3.1);
          for (const e of hits) { enemies.damage(e, dmg(17, 'phys'), { el: 'phys', kb: 1.2, ...(G.stats.leg.has('cycloneFire') ? { burn: 2, burnDps: dmg(8, 'fire') } : {}) }); hitFeel(e, '#e8f0ff', 0.7); G.addMana(1.2); }
          if (hits.length) { fx.shake(0.06); sfx('hit', 60); fx.hitstop(0.015); } }
      } };
  }

  /* ================================================================ FIREBALL */
  function fireball(ctx) {
    const p = P(); let fired = false;
    sfx('fireCast');
    return { dur: 0.36, root: true, faceT: 0.12,
      atk: t => pose(PS.thrust, t, 0.12, 0.08, 0.04, 0.15, { glow: 0.5, upper: true }),
      update(dt, t) {
        if (t < 0.12) { const h = hand(); fx.P.gather(h.x, h.y, h.z, '#ff9a3a', 0.7, 2); fx.P.fire(h.x, h.y - 0.1, h.z, 0.3, { n: 1 }); }
        if (!fired && t >= 0.12) { fired = true; const h = hand(), n = G.stats.leg.has('fireball3') ? 3 : 1;
          for (let k = 0; k < n; k++) { const a = ctx.yaw + (k - (n - 1) / 2) * 0.22; fireballShot(h.x, 1.3, h.z, a); }
          fx.P.flash(h.x, h.y, h.z, '#ff8a3a', 0.9, 0.12); fx.light(h.x, h.y, h.z, '#ff7a2a', 12, 8, 0.15); }
      } };
  }
  function fireballShot(x, y, z, yaw) {
    const s = { x, y, z, vx: Math.sin(yaw) * 21, vz: Math.cos(yaw) * 21, t: 0, done: false, scale: 1 };
    fx.core(s, { col: '#ff6a10', r: 0.32, hot: '#fff4c8', hk: 5 }); fx.trail(s, { col: '#ff5a10', w: 0.6, life: 0.16, k: 2.4 }); const L = fx.heldLight('#ff7a2a', 9, 8);
    projs.push({ s, update(dt) {
      s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt; L.set(s.x, s.y, s.z);
      for (let i = 0; i < 2; i++) fx.P.add({ x: s.x + rnd(-0.1, 0.1), y: s.y + rnd(-0.1, 0.1), z: s.z + rnd(-0.1, 0.1), vx: -s.vx * 0.08 + rnd(-0.6, 0.6), vy: rnd(0.3, 1.5), vz: -s.vz * 0.08 + rnd(-0.6, 0.6), life: rnd(0.22, 0.4), size: rnd(0.35, 0.55), size1: 0.05, tile: 7, col: '#ffd27a', col1: '#ff2a08', k: 2.4, k1: 1, rot: rnd(-0.4, 0.4) });
      if (Math.random() < 0.5) fx.P.add({ x: s.x, y: s.y, z: s.z, vx: rnd(-2, 2), vy: rnd(0, 2), vz: rnd(-2, 2), life: rnd(0.4, 0.9), size: 0.05, tile: 4, col: '#ffb050', k: 4, turb: 5, g: 2 });
      if (Math.random() < 0.15) fx.P.alpha({ x: s.x, y: s.y, z: s.z, vy: 0.6, life: 0.8, size: 0.3, size1: 0.9, tile: 2, col: '#2a1a14', a: 0.35, drag: 2 });
      const e = enemies.nearest(s.x, s.z, 0.55); const wall = level.sdf(s.x, s.z) > 0.3;
      if (e || wall || s.t > 1.1) { s.done = true; L.release(0.1); boom(s.x, s.z); return false; }
      return true; } });
  }
  function boom(x, z) {
    const R = 2.6; fx.P.flash(x, 1.0, z, '#ff7a2a', 2.6, 0.25); fx.light(x, 1.5, z, '#ff7a2a', 40, 12, 0.35);
    fx.ring(x, z, { r: 4, col: '#ff8a3a', k: 3, dur: 0.4, w: 0.13 });
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, sp = rnd(2, 7), e = rnd(0, 1.2); fx.P.add({ x, y: 1, z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp, vz: Math.sin(a) * Math.cos(e) * sp, life: rnd(0.3, 0.6), size: rnd(0.5, 0.9), size1: 0.1, tile: 7, col: '#ffe0a0', col1: '#ff2a08', k: 2.6, k1: 1, drag: 4, rot: rnd(-3, 3) }); }
    fx.P.sparks(x, 1, z, '#ffb050', 24, 9, { size: 0.06 }); fx.P.embers(x, 1, z, '#ff8a3a', 14, 3);
    fx.P.smoke(x, 0.8, z, '#2a1c16', 7, { size: 0.9, sp: 1.5, life: 1.2 });
    fx.decal(x, z, 'scorch', { r: 1.9, a: 0.7, dur: 6 }); fx.decal(x, z, 'cracks', { r: 1.6, add: true, col: '#ffb050', k: 1.6, dur: 1.6 });
    fx.shake(0.12); fx.ripple(x, 1, z, 0.012, 0.35, 0.12); sfx('boom', 60);
    for (const e of enemies.inRadius(x, z, R)) { enemies.damage(e, dmg(46, 'fire'), { el: 'fire', kb: 3.5, fromX: x, fromZ: z, burn: 3, burnDps: dmg(9, 'fire') }); }
  }

  /* ================================================================ METEOR */
  function meteor(ctx) {
    const p = P(), tgt = clampTo(ctx.aim, 16), extra = G.stats.leg.has('meteor3') ? [[2.6, 1.2], [-2.4, 1.6]] : [];
    let called = false;
    sfx('fireCast');
    return { dur: 0.6, root: true, faceT: 0.3,
      atk: t => pose(PS.raise, t, 0.3, 0.1, 0.05, 0.15, { glow: 1.2, charge: Math.min(1, t / 0.3) }),
      update(dt, t) {
        if (t < 0.3) { fx.P.gather(p.x, 2.6, p.z, '#ff8a3a', 1.4, 3); }
        if (!called && t >= 0.3) { called = true; dropMeteor(tgt.x, tgt.z, 0);
          extra.forEach(([dx, delay]) => { const a = Math.atan2(tgt.x - p.x, tgt.z - p.z) + Math.PI / 2; dropMeteor(tgt.x + Math.sin(a) * dx, tgt.z + Math.cos(a) * dx, delay * 0.4); }); }
      } };
  }
  function dropMeteor(x, z, delay) {
    const FALL = 0.62, R = 4.6, ox = x + 7, oz = z + 4.5, oy = 26;
    fx.circle(x, z, { r: R, col: '#ff6a20', k: 1.8, dur: FALL + delay + 0.35, spin: 1.4 });
    fx.decal(x, z, 'pool', { r: R * 1.1, add: true, col: '#ff4a10', col1: '#ff4a10', k: 0.6, dur: FALL + delay + 0.3, fadeIn: 0.3 });
    const s = { x: ox, y: oy, z: oz, done: false, scale: 1 };
    fx.every(delay + FALL, (dt, t) => {
      const k = Math.max(0, (t - delay) / FALL); if (t < delay) { s.y = 999; return; }
      if (!s.core) { s.core = fx.core(s, { col: '#ff5a10', r: 0.9, hot: '#fff0c0', hk: 5 }); s.tr = fx.trail(s, { col: '#ff6a18', w: 2.2, life: 0.35, k: 2.6, n: 30 }); s.L = fx.heldLight('#ff7a2a', 30, 18); sfx('fireCast'); }
      const e2 = k * k; s.x = ox + (x - ox) * e2; s.y = oy + (0.6 - oy) * e2; s.z = oz + (z - oz) * e2; s.L.set(s.x, s.y, s.z);
      for (let i = 0; i < 4; i++) fx.P.add({ x: s.x + rnd(-0.4, 0.4), y: s.y + rnd(-0.4, 0.4), z: s.z + rnd(-0.4, 0.4), vx: rnd(-1, 1), vy: rnd(0, 2), vz: rnd(-1, 1), life: rnd(0.3, 0.6), size: rnd(0.9, 1.5), size1: 0.2, tile: 7, col: '#ffe0a0', col1: '#ff2a08', k: 2.4, k1: 1, rot: rnd(-3, 3) });
      if (Math.random() < 0.6) fx.P.alpha({ x: s.x, y: s.y, z: s.z, vx: rnd(-0.5, 0.5), vy: 0.5, vz: rnd(-0.5, 0.5), life: 1.4, size: 0.9, size1: 2.6, tile: 2, col: '#1e1410', a: 0.45, drag: 1.5 });
      if (k >= 0.999 && !s.done) { s.done = true; s.L.release(0.05); meteorImpact(x, z, R); }
    });
  }
  function meteorImpact(x, z, R) {
    fx.P.flash(x, 1.2, z, '#ffb050', 5.5, 0.35); fx.light(x, 3, z, '#ff7a2a', 120, 26, 0.7); fx.tint('#ff8a3a', 0.25);
    fx.ring(x, z, { r: R * 2.2, col: '#ffb070', k: 3.5, dur: 0.55, w: 0.1 }); fx.ring(x, z, { r: R * 1.3, col: '#ff5a10', k: 3, dur: 0.9, w: 0.2 });
    fx.pillar(x, z, { r: 1.8, h: 9, col: '#ff6a18', k: 3, dur: 0.6, widen: 0.8 });
    for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, sp = rnd(3, 11), e = rnd(0.05, 1.3); fx.P.add({ x, y: 0.8, z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp, vz: Math.sin(a) * Math.cos(e) * sp, life: rnd(0.4, 0.9), size: rnd(0.9, 1.7), size1: 0.2, tile: 7, col: '#ffe8b0', col1: '#ff2a08', k: 2.8, k1: 1, drag: 3, rot: rnd(-3, 3) }); }
    fx.P.sparks(x, 0.8, z, '#ffc070', 50, 16, { size: 0.09, life: 1.4 }); fx.P.debris(x, 0.4, z, '#3a2e28', 30, 10); fx.P.embers(x, 1, z, '#ff7a2a', 40, 5);
    fx.P.smoke(x, 0.5, z, '#1a120e', 18, { size: 1.6, sp: 3.5, up: 1.4, life: 1.6, a: 0.6 });
    fx.decal(x, z, 'scorch', { r: R * 1.05, a: 0.85, dur: 9 }); fx.decal(x, z, 'cracks', { r: R * 1.2, add: true, col: '#ffd080', k: 2.2, dur: 4, grow: 0.3 });
    fx.shake(0.75); fx.hitstop(0.06); fx.ripple(x, 0.5, z, 0.07, 0.7, 0.4); fx.aberr(1); sfx('bigBoom', 80);
    for (const e of enemies.inRadius(x, z, R)) { enemies.damage(e, dmg(170, 'fire'), { el: 'fire', kb: 9, fromX: x, fromZ: z, burn: 3, burnDps: dmg(18, 'fire') }); }
    // burning ground
    let tick = 0;
    fx.every(3.2, (dt, t) => { for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * R * 0.75; fx.P.fire(x + Math.cos(a) * rr, 0.05, z + Math.sin(a) * rr, 0.75 * (1 - t / 3.6), { n: 1 }); }
      tick -= dt; if (tick <= 0) { tick = 0.4; for (const e of enemies.inRadius(x, z, R * 0.8)) enemies.damage(e, dmg(12, 'fire'), { el: 'fire', crit: false, burn: 1.5, burnDps: dmg(10, 'fire') }); } });
  }

  /* ================================================================ FLAME RUSH */
  function flamerush(ctx) {
    const p = P(), tgt = clampTo(ctx.aim, 8.5), sx = p.x, sz = p.z, yaw = Math.atan2(tgt.x - sx, tgt.z - sz), D = Math.hypot(tgt.x - sx, tgt.z - sz), T = 0.24; let ended = false; const hit = new Set();
    sfx('dash'); fx.P.flash(p.x, 1, p.z, '#ff8a3a', 1.6, 0.15); fx.ring(p.x, p.z, { r: 2.2, col: '#ff8a3a', k: 2.4, dur: 0.3 });
    p.ghost = true; G.knight.afterimage && G.knight.afterimage();
    return { dur: T + 0.16, root: true, faceYaw: yaw, dash: t => Math.min(1, t / (T + 0.16)), dashRel: 0,
      atk: () => null,
      update(dt, t) {
        if (t <= T) { const k = Math.min(1, t / T), e2 = 1 - (1 - k) * (1 - k); const nx = sx + Math.sin(yaw) * D * e2, nz = sz + Math.cos(yaw) * D * e2; p.x = nx; p.z = nz; p.inv = 0.1;
          for (let i = 0; i < 3; i++) fx.P.fire(p.x + rnd(-0.3, 0.3), 0.3, p.z + rnd(-0.3, 0.3), 0.9, { n: 1, vx: -Math.sin(yaw) * 3, vz: -Math.cos(yaw) * 3 });
          if (Math.random() < 0.7) fx.decal(p.x, p.z, 'scorch', { r: 0.9, a: 0.5, dur: 3 });
          for (const e of enemies.inRadius(p.x, p.z, 1.6)) if (!hit.has(e)) { hit.add(e); enemies.damage(e, dmg(26, 'fire'), { el: 'fire', kb: 4, burn: 2.5, burnDps: dmg(8, 'fire') }); hitFeel(e, '#ff8a3a'); } }
        else if (!ended) { ended = true; p.ghost = false;
          // the trail burns for a while
          const pts = []; for (let i = 0; i <= 6; i++) pts.push([sx + Math.sin(yaw) * D * i / 6, sz + Math.cos(yaw) * D * i / 6]);
          let tick = 0; fx.every(2.5, (dt2, t2) => { for (const [x, z] of pts) if (Math.random() < 0.45) fx.P.fire(x + rnd(-0.4, 0.4), 0.05, z + rnd(-0.4, 0.4), 0.55 * (1 - t2 / 2.8), { n: 1 });
            tick -= dt2; if (tick <= 0) { tick = 0.45; for (const [x, z] of pts) for (const e of enemies.inRadius(x, z, 1.2)) enemies.damage(e, dmg(6, 'fire'), { el: 'fire', crit: false, burn: 1.5, burnDps: dmg(8, 'fire') }); } });
          fx.P.flash(p.x, 1, p.z, '#ff8a3a', 2, 0.2); fx.ring(p.x, p.z, { r: 3.4, col: '#ff8a3a', k: 2.6, dur: 0.35 }); fx.P.sparks(p.x, 0.6, p.z, '#ffb050', 18, 7); fx.light(p.x, 1.4, p.z, '#ff7a2a', 25, 9, 0.3);
          for (const e of enemies.inRadius(p.x, p.z, 2.6)) enemies.damage(e, dmg(30, 'fire'), { el: 'fire', kb: 4, burn: 2, burnDps: dmg(8, 'fire') }); sfx('boom', 60); fx.shake(0.12); }
      }, end() { p.ghost = false; } };
  }

  /* ================================================================ GLACIER */
  function glacier(ctx) {
    const p = P(), yaw = ctx.yaw; let started = false;
    sfx('swing');
    return { dur: 0.6, root: true, faceT: 0.2,
      atk: t => pose(PS.sunder, t, 0.2, 0.08, 0.08, 0.22, { glow: 1, trail: t > 0.15 && t < 0.32 }), trailCol: '#bfe8ff',
      update(dt, t) {
        if (t < 0.2) { const b = tip(); fx.P.gather(b.x, b.y, b.z, '#bfe8ff', 0.8, 2); }
        if (!started && t >= 0.26) { started = true; fx.shake(0.2); sfx('ice', 40); const hit = new Set(), N = 8;
          for (let i = 0; i < N; i++) { const d = 1.6 + i * 1.45, delay = i * 0.045;
            fx.every(delay + 0.01, (dt2, t2, k, ev) => { if (ev.fired || t2 < delay) return; ev.fired = true;
              const cx = p.x + Math.sin(yaw) * d, cz = p.z + Math.cos(yaw) * d; if (level.sdf(cx, cz) > 0.5) return;
              const n = 3 + (i > 4 ? 1 : 0); for (let k2 = 0; k2 < n; k2++) { const a = yaw + Math.PI / 2, off = (k2 - (n - 1) / 2) * 0.55 + rnd(-0.15, 0.15); fx.spike(cx + Math.sin(a) * off + rnd(-0.2, 0.2), cz + Math.cos(a) * off + rnd(-0.2, 0.2), { s: rnd(0.75, 1.15) * (0.8 + i * 0.05), hold: 1.0 + rnd(0, 0.25), tilt: 0.45 }); }
              fx.decal(cx, cz, 'frost', { r: 1.9, col: '#cfeeff', a: 0.75, dur: 4 }); fx.P.smoke(cx, 0.2, cz, '#cfe8ff', 2, { size: 0.8, a: 0.35, up: 0.4 });
              fx.P.add({ x: cx, y: 0.6, z: cz, life: 0.25, size: 2.2, size1: 3.2, tile: 0, col: '#7ac8ff', k: 1.6 }); fx.P.sparks(cx, 0.5, cz, '#dff4ff', 6, 5, { size: 0.05, k: 2 });
              if (i % 3 === 0) fx.light(cx, 1.4, cz, '#7ac8ff', 14, 7, 0.4);
              for (const e of enemies.inRadius(cx, cz, 1.7)) if (!hit.has(e)) { hit.add(e); enemies.damage(e, dmg(58, 'cold'), { el: 'cold', kb: 1.5, chill: 0.65 }); hitFeel(e, '#bfe8ff'); }
              if (i === N - 1 && G.stats.leg.has('glacierNova')) nova(cx, cz, 0.7);
            });
          }
          // the shatter: frozen foes along the line take a burst as the ice breaks
          fx.every(1.25, (dt2, t2, k, ev) => { if (ev.done2 || t2 < 1.2) return; ev.done2 = true; sfx('shatter'); for (const e of hit) if (!e.dead) enemies.damage(e, dmg(e.frozen > 0 ? 30 : 12, 'cold'), { el: 'cold', crit: false }); });
        }
      } };
  }

  /* ================================================================ FROST NOVA */
  function nova(x, z, sc = 1) {
    const R = 5.2 * sc;
    fx.ring(x, z, { r: R * 1.25, col: '#a8e0ff', k: 2.8, dur: 0.55, w: 0.16 }); fx.ring(x, z, { r: R * 0.9, col: '#ffffff', k: 1.5, dur: 0.35, w: 0.08 });
    fx.decal(x, z, 'frost', { r: R * 1.1, col: '#d8f2ff', a: 0.85, dur: 5, grow: 0.5 }); fx.light(x, 1.5, z, '#8ad0ff', 40, 14, 0.5); fx.tint('#9fd8ff', 0.15);
    for (let ring = 0; ring < 2; ring++) { const n = ring ? 16 : 10, rr = (ring ? 4.2 : 2.4) * sc; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rnd(-0.1, 0.1) + ring * 0.3;
      fx.every(0.02 + ring * 0.08, (dt, t, k, ev) => { if (ev.f) return; ev.f = true; fx.spike(x + Math.cos(a) * rr, z + Math.sin(a) * rr, { s: rnd(0.8, 1.2) * (ring ? 1.1 : 0.85) * sc, hold: 1.1 + rnd(0, 0.3), away: [Math.cos(a), Math.sin(a)] }); }); } }
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, sp = rnd(4, 11); fx.P.alpha({ x, y: 0.4, z, vx: Math.cos(a) * sp, vy: rnd(0.2, 1), vz: Math.sin(a) * sp, life: rnd(0.6, 1.1), size: 0.7, size1: 1.8, tile: 2, col: '#d8f0ff', a: 0.4, drag: 3 }); }
    fx.P.sparks(x, 0.6, z, '#e8f8ff', 30, 10, { size: 0.05, k: 2.5 }); fx.shake(0.3); fx.ripple(x, 0.5, z, 0.03, 0.5, 0.3); sfx('ice'); sfx('shatter', 0);
    for (const e of enemies.inRadius(x, z, R)) { enemies.damage(e, dmg(62 * sc, 'cold'), { el: 'cold', kb: 3, fromX: x, fromZ: z, chill: 1.2, freezeT: 2.6 }); hitFeel(e, '#bfe8ff'); }
  }
  function frostnova(ctx) {
    const p = P(); let done = false;
    return { dur: 0.6, root: true, atk: t => pose(PS.brand, t, 0.22, 0.07, 0.12, 0.2, { glow: 1.2, trail: t > 0.18 && t < 0.3 }), trailCol: '#bfe8ff',
      update(dt, t) { if (t < 0.22) fx.P.gather(p.x, 1.2, p.z, '#bfe8ff', 2.2, 3); if (!done && t >= 0.29) { done = true; nova(p.x, p.z); } } };
  }

  /* ================================================================ CHAIN LIGHTNING */
  function chain(ctx) {
    const p = P(); let fired = false;
    sfx('zap');
    return { dur: 0.32, root: true, faceT: 0.08, atk: t => pose(PS.thrust, t, 0.08, 0.06, 0.06, 0.12, { glow: 0.8, upper: true }),
      update(dt, t) {
        if (t < 0.08) { const h = hand(); fx.P.add({ x: h.x, y: h.y, z: h.z, life: 0.1, size: 0.5, tile: 9, col: '#9ab8ff', k: 4, rot: Math.random() * 6 }); }
        if (!fired && t >= 0.08) { fired = true; const h = hand(), from = new THREE.Vector3(h.x, h.y, h.z);
          // first target: the foe nearest the cursor (within 4 m), else the nearest one in front within 12 m
          let tgt = enemies.nearest(ctx.aim.x, ctx.aim.z, 4);
          if (!tgt || Math.hypot(tgt.x - p.x, tgt.z - p.z) > 13) { tgt = null; let bd = 12; for (const e of enemies.alive()) { if (e.state === 'spawn') continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < bd && Math.abs(angDiff(Math.atan2(e.x - p.x, e.z - p.z), ctx.yaw)) < 0.8) { bd = d; tgt = e; } } }
          fx.P.flash(h.x, h.y, h.z, '#9ab8ff', 1.1, 0.12); fx.light(h.x, h.y, h.z, '#8ab0ff', 18, 9, 0.18); sfx('thunder', 50);
          if (!tgt) { const end = new THREE.Vector3(p.x + Math.sin(ctx.yaw) * 8, 1.0, p.z + Math.cos(ctx.yaw) * 8); fx.beam(from, end, { col: '#8ab0ff', w: 0.5, dur: 0.2, branches: 2 }); fx.P.sparks(end.x, end.y, end.z, '#c8d8ff', 10, 5); return; }
          const hit = new Set(); const jumps = 5 + (G.stats.leg.has('chain3') ? 3 : 0); let cur = from, e = tgt;
          for (let j = 0; j < jumps && e; j++) { const tgtE = e, pos = new THREE.Vector3(e.x, e.M.h * e.scale * 0.55, e.z), src = cur.clone();
            fx.every(j * 0.05 + 0.01, (dt2, t2, k, ev) => { if (ev.f || t2 < j * 0.05) return; ev.f = true;
              fx.beam(src, pos, { col: '#8ab0ff', w: 0.55, dur: 0.24, branches: 2, amp: 1.2 }); fx.P.flash(pos.x, pos.y, pos.z, '#9ab8ff', 1.4, 0.15); fx.P.sparks(pos.x, pos.y, pos.z, '#d8e4ff', 12, 7, { size: 0.05 });
              fx.light(pos.x, pos.y + 0.5, pos.z, '#8ab0ff', 20, 8, 0.2); sfx('zap', 30);
              if (!tgtE.dead) enemies.damage(tgtE, dmg(36, 'light'), { el: 'light', kb: 1, shock: 3 }); });
            hit.add(e); cur = pos;
            let nx = null, bd = 8.5; for (const o of enemies.alive()) { if (hit.has(o) || o.state === 'spawn') continue; const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < bd) { bd = d; nx = o; } } e = nx; }
        }
      } };
  }

  /* ================================================================ STATIC ORB */
  function staticorb(ctx) {
    const p = P(); let fired = false;
    return { dur: 0.38, root: true, faceT: 0.14, atk: t => pose(PS.thrust, t, 0.14, 0.08, 0.04, 0.12, { glow: 0.8, upper: true }),
      update(dt, t) { if (t < 0.14) { const h = hand(); fx.P.gather(h.x, h.y, h.z, '#9ab8ff', 0.8, 2); }
        if (!fired && t >= 0.14) { fired = true; const h = hand(); orbShot(h.x, 1.4, h.z, ctx.yaw); sfx('zap'); } } };
  }
  function orbShot(x, y, z, yaw) {
    const s = { x, y, z, t: 0, done: false, scale: 1 }, L = fx.heldLight('#7aa0ff', 14, 11);
    fx.core(s, { col: '#5a8aff', r: 0.45, hot: '#ffffff', hk: 4 }); fx.trail(s, { col: '#6a90ff', w: 0.5, life: 0.3, k: 2 });
    let zap = 0;
    projs.push({ s, update(dt) {
      s.t += dt; const sp = 5.5 * Math.max(0.3, 1 - s.t * 0.15); s.x += Math.sin(yaw) * sp * dt; s.z += Math.cos(yaw) * sp * dt; s.y = 1.4 + Math.sin(s.t * 5) * 0.1; s.scale = 1 + Math.sin(s.t * 40) * 0.08;
      L.set(s.x, s.y, s.z, 0.8 + Math.random() * 0.4);
      if (Math.random() < 0.5) fx.P.add({ x: s.x + rnd(-0.5, 0.5), y: s.y + rnd(-0.5, 0.5), z: s.z + rnd(-0.5, 0.5), life: 0.08, size: rnd(0.4, 0.8), tile: 9, col: '#9ab8ff', k: 4, rot: Math.random() * 6 });
      if (Math.random() < 0.3) { const a = Math.random() * 6.28, b = new THREE.Vector3(s.x + Math.cos(a) * rnd(0.8, 1.6), s.y + rnd(-0.6, 0.6), s.z + Math.sin(a) * rnd(0.8, 1.6)); fx.beam(new THREE.Vector3(s.x, s.y, s.z), b, { col: '#7aa0ff', w: 0.18, dur: 0.08, k: 2 }); }
      zap -= dt; if (zap <= 0) { zap = 0.28; const near = enemies.inRadius(s.x, s.z, 6).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)).slice(0, 3);
        for (const e of near) { const pos = new THREE.Vector3(e.x, e.M.h * e.scale * 0.55, e.z); fx.beam(new THREE.Vector3(s.x, s.y, s.z), pos, { col: '#8ab0ff', w: 0.35, dur: 0.12, branches: 1 }); fx.P.sparks(pos.x, pos.y, pos.z, '#d8e4ff', 5, 5, { size: 0.04 }); enemies.damage(e, dmg(13, 'light'), { el: 'light', shock: 2 }); }
        if (near.length) sfx('zap', 60); }
      if (s.t > 4 || level.sdf(s.x, s.z) > 0) { s.done = true; L.release(0.2);
        fx.P.flash(s.x, s.y, s.z, '#8ab0ff', 3, 0.25); fx.ring(s.x, s.z, { r: 4.2, col: '#8ab0ff', k: 3, dur: 0.4 }); fx.light(s.x, s.y, s.z, '#7aa0ff', 40, 12, 0.3); fx.P.sparks(s.x, s.y, s.z, '#d8e4ff', 30, 10, { size: 0.06 });
        for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; fx.beam(new THREE.Vector3(s.x, s.y, s.z), new THREE.Vector3(s.x + Math.cos(a) * 3, 0.2, s.z + Math.sin(a) * 3), { col: '#8ab0ff', w: 0.3, dur: 0.18 }); }
        for (const e of enemies.inRadius(s.x, s.z, 3.2)) enemies.damage(e, dmg(60, 'light'), { el: 'light', kb: 4, fromX: s.x, fromZ: s.z, shock: 3 }); sfx('thunder'); fx.shake(0.18); return false; }
      return true; } });
  }

  /* ================================================================ TELEPORT */
  function teleport(ctx) {
    const p = P(); let tgt = clampTo(ctx.aim, 10); for (let k = 0; k < 10 && !level.walkable(tgt.x, tgt.z, 0.5); k++) tgt = { x: p.x + (tgt.x - p.x) * 0.85, z: p.z + (tgt.z - p.z) * 0.85 };
    let done = false; const fromX = p.x, fromZ = p.z;
    return { dur: 0.32, root: true, faceYaw: Math.atan2(tgt.x - p.x, tgt.z - p.z), atk: t => pose(PS.lunge, t, 0.04, 0.06, 0.05, 0.2, { glow: 1.4 }),
      update(dt, t) {
        if (!done) { done = true; G.knight.afterimage && G.knight.afterimage();
          const a = new THREE.Vector3(fromX, 1, fromZ), b = new THREE.Vector3(tgt.x, 1, tgt.z);
          fx.P.flash(fromX, 1, fromZ, '#a8c8ff', 1.8, 0.2); fx.ring(fromX, fromZ, { r: 2.4, col: '#8ab0ff', k: 2.5, dur: 0.3 }); for (let i = 0; i < 20; i++) fx.P.add({ x: fromX + rnd(-0.4, 0.4), y: rnd(0.2, 2), z: fromZ + rnd(-0.4, 0.4), vy: rnd(0.5, 2), life: 0.5, size: 0.07, tile: 1, stretch: 0.1, col: '#bcd4ff', k: 3 });
          fx.beam(a, b, { col: '#9ab8ff', w: 0.7, dur: 0.18, amp: 0.4 }); p.x = tgt.x; p.z = tgt.z; p.vx = p.vz = 0; G.snapCam && G.snapCam(0.4);
          fx.P.flash(p.x, 1, p.z, '#c8d8ff', 2.4, 0.22); fx.ring(p.x, p.z, { r: 4, col: '#9ab8ff', k: 3, dur: 0.4 }); fx.circle(p.x, p.z, { r: 2.2, col: '#8ab0ff', k: 2, dur: 0.6, spin: 3 }); fx.light(p.x, 1.4, p.z, '#8ab0ff', 30, 10, 0.3);
          for (let i = 0; i < 5; i++) { const an = Math.random() * 6.28; fx.beam(new THREE.Vector3(p.x, 1, p.z), new THREE.Vector3(p.x + Math.cos(an) * 2.8, 0.1, p.z + Math.sin(an) * 2.8), { col: '#8ab0ff', w: 0.25, dur: 0.15 }); }
          for (const e of enemies.inRadius(p.x, p.z, 3)) enemies.damage(e, dmg(40, 'light'), { el: 'light', kb: 4, shock: 3 }); sfx('blink'); sfx('zap', 0); fx.aberr(0.6); }
      } };
  }

  /* ================================================================ SINGULARITY */
  function singularity(ctx) {
    const p = P(), tgt = clampTo(ctx.aim, 14); let opened = false;
    return { dur: 0.62, root: true, faceT: 0.3, atk: t => pose(PS.raise, t, 0.3, 0.1, 0.05, 0.17, { glow: 1.5, charge: Math.min(1, t / 0.3) }),
      update(dt, t) { if (t < 0.3) fx.P.gather(p.x, 2.4, p.z, '#b05aff', 1.5, 3); if (!opened && t >= 0.32) { opened = true; rift(tgt.x, tgt.z); } } };
  }
  function rift(x, z) {
    const T = 2.4, R = 8, s = { x, y: 1.3, z, done: false, scale: 0.2 };
    sfx('void'); fx.vortex(x, z, { r: R * 0.85, col: '#8a3aff', col2: '#ffffff', k: 2.2, dur: T, spin: 2.5 }); fx.vortex(x, z, { r: R * 0.5, col: '#d08aff', col2: '#ffffff', k: 1.6, dur: T, spin: -4, y: 0.03 });
    fx.decal(x, z, 'swirl', { r: R * 0.7, col: '#000000', a: 0.75, dur: T + 0.5, spin: 1.5 }); fx.circle(x, z, { r: R * 0.95, col: '#9a4aff', k: 1.6, dur: T, spin: -0.8 });
    // the black core: a dark sphere with a violet rim
    const coreM = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#000000' })); coreM.position.set(x, 1.3, z); G.scene.add(coreM);
    const L = fx.heldLight('#9a4aff', 25, 14); let tick = 0, rip = 0;
    fx.core(s, { col: '#a050ff', r: 1.25, hot: '#000000', hk: 1, k: 3 });
    fx.every(T, (dt, t) => {
      const k = t / T, sc = Math.min(1, t / 0.3) * (0.8 + 0.2 * Math.sin(t * 9)); coreM.scale.setScalar(0.9 * sc * (1 + k * 0.25)); s.scale = sc * (1 + k * 0.25); L.set(x, 1.5, z, 0.7 + Math.random() * 0.3);
      for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, rr = rnd(2, R); fx.P.add({ x: x + Math.cos(a) * rr, y: rnd(0.1, 2.6), z: z + Math.sin(a) * rr, life: rnd(0.5, 0.9), size: rnd(0.05, 0.1), tile: 1, stretch: 0.06, col: Math.random() < 0.3 ? '#ffffff' : '#c07aff', k: 3.5, ox: x, oz: z, orbit: 16, pull: 22, drag: 1.2, vy: rnd(-0.3, 0.6) }); }
      if (Math.random() < 0.4) { const a = Math.random() * 6.28, rr = rnd(3, R); fx.P.alpha({ x: x + Math.cos(a) * rr, y: 0.2, z: z + Math.sin(a) * rr, life: 0.9, size: 0.8, size1: 0.2, tile: 2, col: '#1a0a2a', a: 0.5, ox: x, oz: z, orbit: 8, pull: 10, drag: 1 }); }
      rip -= dt; if (rip <= 0) { rip = 0.5; fx.ripple(x, 1.3, z, -0.02, 0.5, 0.25); }
      // pull foes toward the core and grind them
      for (const e of enemies.inRadius(x, z, R)) { if (e.boss) continue; const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; const pull = Math.min(9, 4 + 30 / (d + 1)); e.kx += dx / d * pull * dt * 4 / e.T.mass; e.kz += dz / d * pull * dt * 4 / e.T.mass; }
      tick -= dt; if (tick <= 0) { tick = 0.25; for (const e of enemies.inRadius(x, z, R * 0.6)) enemies.damage(e, dmg(11, 'void'), { el: 'void', crit: false }); }
      if (t + dt >= T && !s.done) { s.done = true; L.release(0.05); G.scene.remove(coreM); coreM.geometry.dispose(); coreM.material.dispose();
        fx.P.flash(x, 1.3, z, '#c07aff', 6, 0.3); fx.P.flash(x, 1.3, z, '#ffffff', 2.5, 0.12); fx.light(x, 2, z, '#a050ff', 120, 22, 0.6); fx.tint('#8a3aff', 0.25);
        fx.ring(x, z, { r: R * 1.4, col: '#c07aff', k: 3.5, dur: 0.6 }); fx.ring(x, z, { r: R * 0.8, col: '#ffffff', k: 2, dur: 0.35, w: 0.07 }); fx.pillar(x, z, { r: 1.2, h: 12, col: '#b05aff', k: 3, dur: 0.5, squeeze: true });
        fx.P.sparks(x, 1.3, z, '#e0b0ff', 60, 16, { size: 0.07, elo: -0.5, ehi: 0.9, g: 3 }); fx.decal(x, z, 'cracks', { r: 5, add: true, col: '#c07aff', k: 2, dur: 3 });
        fx.shake(0.7); fx.hitstop(0.08); fx.ripple(x, 1, z, 0.08, 0.7, 0.45); fx.aberr(1.2); sfx('implode'); sfx('bigBoom', 0);
        for (const e of enemies.inRadius(x, z, 5.5)) enemies.damage(e, dmg(185, 'void'), { el: 'void', kb: 10, fromX: x, fromZ: z }); }
    });
  }

  /* ================================================================ SMITE */
  function smite(ctx) {
    const p = P(), tgt = clampTo(ctx.aim, 14); let struck = false;
    return { dur: 0.42, root: true, faceT: 0.18, atk: t => pose(PS.raise, t, 0.18, 0.07, 0.04, 0.13, { glow: 1.2 }),
      update(dt, t) {
        if (t < 0.18) fx.P.gather(p.x, 2.5, p.z, '#ffe08a', 1.1, 2);
        if (!struck && t >= 0.2) { struck = true; const { x, z } = tgt, R = 2.4;
          fx.pillar(x, z, { r: 1.1, h: 14, col: '#ffd860', k: 3.5, dur: 0.55, speed: -2, squeeze: true }); fx.pillar(x, z, { r: 0.45, h: 14, col: '#ffffff', k: 3, dur: 0.3, squeeze: true });
          fx.circle(x, z, { r: R * 1.2, col: '#ffd860', k: 2.4, dur: 0.9, spin: 2 }); fx.ring(x, z, { r: R * 1.8, col: '#ffe8a0', k: 3, dur: 0.4 });
          fx.P.flash(x, 1, z, '#ffe08a', 3.2, 0.25); fx.light(x, 3, z, '#ffd860', 50, 14, 0.4);
          for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, rr = Math.random() * R; fx.P.add({ x: x + Math.cos(a) * rr, y: rnd(0, 1), z: z + Math.sin(a) * rr, vy: rnd(3, 9), life: rnd(0.5, 1.1), size: rnd(0.05, 0.1), tile: 1, stretch: 0.06, col: '#ffe8a0', k: 4, drag: 2 }); }
          fx.P.sparks(x, 0.5, z, '#fff0c0', 18, 6, { size: 0.05 }); fx.decal(x, z, 'circle', { r: R, add: true, col: '#ffd860', k: 1.2, dur: 1.4 });
          fx.shake(0.15); sfx('holy');
          const hits = enemies.inRadius(x, z, R); for (const e of hits) { enemies.damage(e, dmg(72, 'holy'), { el: 'holy', kb: 2 }); }
          if (hits.length) G.heal(Math.round(G.P.maxHp * 0.015 * hits.length));
        }
      } };
  }

  const STARTS = { rive, cyclone, fireball, meteor, flamerush, glacier, frostnova, chain, staticorb, teleport, singularity, smite };
  function update(dt) { for (let i = projs.length - 1; i >= 0; i--) if (!projs[i].update(dt)) projs.splice(i, 1); }
  return { start: (id, ctx) => STARTS[id](ctx), update, nova };
}
