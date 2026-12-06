// Attack tells, read off the foe itself (the Elden Ring way: no icons, no screen flashes, no timers on the floor).
// You read the wind-up pose and its held beat, what the body and the ground around it do, and the sound; when the
// blow lands, a motion trail draws exactly where it went, so you learn the reach. One consistent tell per kind
// (see logic/combat.js):
//   strike — the body heats up: an ember glow builds through the wind-up and peaks as it swings; a swept arc trail.
//   thrust — it draws back while the air is pulled in along its line (thin streaks rushing toward it); a straight trail.
//   sweep  — dust kicked low and wide at its feet through the wind-up, a low rumble; a wide trail skimming the ground.
//   slam   — the long held pose: grit and pebbles lift off the ground around it, a deep breath in; a shock ring on impact.
//   peril  — it smoulders: dark smoke boils off the body and a deep crimson glow throbs, with a growl. Only a dodge.
//   elemental charges (o.el) — the element gathers into the foe, so you see which element is coming and how big.
// A feint (o.feint) builds up but never peaks and leaves no trail: a readable bluff.
// Menu → Warnings: 'subtle' (default: tells only) or 'clear' (the old filling ground markers as well).
//
// warn(src, kind, dur, o) → a handle { kill, m, t, dur, o } (m: the ground marker in 'clear' mode, else a dummy).
// src: anything with x, z (y, h, r, yaw/dir, hy, fly optional). While a tell runs it writes src.tellK (0..1) and
// src.tellCol; enemies.js and bosses.js feed them to the foe's rim glow (rimify: the silhouette's edges heat up,
// the body keeps its colours).
// o: { el, size, feint, pt: () => [x, y, z] (where the element gathers), decal: ['add' | 'lane', ...G.tele args] }.
import * as THREE from 'three';
import { sfx } from '../core/audio.js';

const ELCOL = ['#ff8a3a', '#9fdcff', '#9be36b', '#ffe98a'];
const DUMMY = { position: { set() {} } };
const GLOW = { strike: new THREE.Color('#ff5a10'), thrust: new THREE.Color('#ffd890'), peril: new THREE.Color('#d0001a') };
const TRAIL = { strike: '#ffe0b8', thrust: '#fff4dc', sweep: '#e6d6b4', slam: '#e6d6b4' };
const C_DUST = new THREE.Color('#7a6a52'), C_GRIT = new THREE.Color('#3e3226'), C_AIR = new THREE.Color('#f4ead8'), C_SMOKE = new THREE.Color('#1c0a0c'), C_EMBER = new THREE.Color('#ff3a1a');
// rim glow on a model's materials: emissive += col · k · 2.4 (1 − N·V)^4 (the outline only). Returns the shared uniforms { k, col }.
export function rimify(mats) {
  const U = { k: { value: 0 }, col: { value: new THREE.Color('#ff6a1a') } };
  for (const m of mats) {
    if (!m || !m.isMeshStandardMaterial) continue;
    m.onBeforeCompile = sh => {
      sh.uniforms.uRimK = U.k; sh.uniforms.uRimCol = U.col;
      sh.fragmentShader = 'uniform float uRimK;\nuniform vec3 uRimCol;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  { float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0); totalEmissiveRadiance += uRimCol * uRimK * rimF * 2.4; }');
    };
    m.customProgramCacheKey = () => 'rim1';
    m.needsUpdate = true;
  }
  return U;
}
const smooth = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

export function createTells(G) {
  const { particles, world } = G;
  const list = [];
  const mode = () => (G.warnMode ? G.warnMode() : 'subtle');
  const yawOf = s => s.dir ?? s.yaw ?? 0;
  const feet = s => [s.x, world.heightAt(s.x, s.z), s.z];
  const midY = s => (s.y || 0) + (s.hy || 0) + (s.fly ? s.fly : (s.h || 1.8) * 0.55);
  const ptOf = h => { if (h.o.pt) return h.o.pt(); const s = h.src, a = yawOf(s), r = (s.r || 0.5) * 0.9 + 0.15; return [s.x + Math.sin(a) * r, midY(s) + 0.2, s.z + Math.cos(a) * r]; };

  function warn(src, kind, dur, o = {}) {
    const h = { kill: false, m: DUMMY, t: 0, dur, src, kind, o, started: false, landed: false, tick: 0, size: o.size || Math.max(0.8, (src.r || 0.5) * 1.5) };
    if (mode() === 'clear' && o.decal && G.tele) { const d = G.tele[o.decal[0]](...o.decal.slice(1)); h.decal = d; h.m = d.m; }
    list.push(h); return h;
  }

  // the motion trail of the blow that just landed: shows its true reach and shape
  function trail(h) {
    const s = h.src, a = yawOf(s), r = s.r || 0.6, sz = h.size, [fx, fy, fz] = feet(s), y = midY(s), reach = r + 1.1 * sz + 0.6;
    if (!G.fx) return;
    // thin ribbons along the edge the weapon travelled (not filled fans: those read as floor markers)
    if (h.kind === 'strike') G.fx.slash(s.x, y, s.z, a, -1.15, 1.15, reach - 0.35, reach, TRAIL.strike, 0.22, 0.35);
    else if (h.kind === 'thrust') G.fx.slash(s.x, y, s.z, a, -0.06, 0.06, r * 0.3, reach + 1.2, TRAIL.thrust, 0.18, 0);
    else if (h.kind === 'sweep') G.fx.slash(fx, fy + 0.25, fz, a, -2.9, 2.9, reach + 0.3, reach + 0.6, TRAIL.sweep, 0.28, 0);
    else if (h.kind === 'slam') {
      G.fx.slash(s.x, y, s.z, a, -0.6, 0.6, reach - 0.35, reach, TRAIL.slam, 0.18, Math.PI / 2);
      const ix = s.x + Math.sin(a) * r, iz = s.z + Math.cos(a) * r, iy = world.heightAt(ix, iz);   // a burst of dust and thrown grit where it lands
      particles.puff(ix, iy, iz, 16, '#7a6a52', { s: 1.6 + sz }); particles.burst(ix, iy + 0.1, iz, 10, ['#6a5a48', '#8a7a62'], { up: 3, s1: 3, g: 16, size: 0.07, l1: 0.4 });
    }
  }

  function update(dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i], s = h.src;
      const gone = h.kill || (s && s.dead);
      if (gone || h.t > h.dur + 0.18) { if (h.decal) h.decal.kill = true; if (s && s.tellH === h) { s.tellK = 0; s.tellH = null; } list.splice(i, 1); continue; }
      const u = h.t / h.dur, rem = h.dur - h.t, sz = h.size, a = yawOf(s);
      if (!h.started) {
        h.started = true;
        if (h.kind === 'peril') sfx('growl'); else if (h.kind === 'sweep') sfx('sweepT'); else if (h.kind === 'slam') sfx('inhale'); else if (h.kind === 'thrust') sfx('draw');
      }
      if (!h.landed && rem <= 0) { h.landed = true; if (!h.o.feint) trail(h); }

      // the body's own glow: builds through the wind-up and peaks at the swing (a feint stalls low)
      const g = GLOW[h.kind];
      if (g) {
        let k = h.kind === 'peril' ? (0.45 + 0.55 * Math.abs(Math.sin(h.t * 7))) * smooth(u * 3) : smooth((u - 0.15) / 0.85) ** 1.6;
        if (h.o.feint) k = Math.min(k, 0.35);
        if (rem < 0) k *= Math.max(0, 1 + rem / 0.18);   // fade after the blow
        s.tellK = k * (h.kind === 'thrust' ? 0.6 : 1); s.tellCol = g; s.tellH = h;
      }

      h.tick -= dt;
      if (h.tick <= 0 && rem > 0) {
        const [fx, fy, fz] = feet(s), r = s.r || 0.6;
        if (h.kind === 'sweep') {   // low dust thrown forward and sideways at its feet
          h.tick = 0.025; if (u > 0.15) { const b = a + (Math.random() - 0.5) * 3.2, rr = r + Math.random() * 0.4;
            particles.dust.spawn({ x: fx + Math.sin(b) * rr, y: fy + 0.08, z: fz + Math.cos(b) * rr, vx: Math.sin(b) * 3.2, vz: Math.cos(b) * 3.2, vy: 0.6, drag: 3, g: 2, life: 0.6, size: 0.4 * sz, grow: 1.8, a: 0.7, col: C_DUST }); }
        } else if (h.kind === 'slam') {   // the ground gives up grit and pebbles that float up while it holds
          h.tick = 0.035; const b = Math.random() * 6.28, rr = r + 0.3 + Math.random() * 1.4 * sz;
          particles.dust.spawn({ x: fx + Math.sin(b) * rr, y: fy + 0.05, z: fz + Math.cos(b) * rr, vy: 0.6 + Math.random() * 0.8, g: -0.15, drag: 1.2, life: 1.0, size: 0.13 + Math.random() * 0.1, a: 1, col: C_GRIT });
          if (Math.random() < 0.35) particles.puff(fx + Math.sin(b) * rr, fy, fz + Math.cos(b) * rr, 1, '#8a8478', { s: 0.4 });
        } else if (h.kind === 'thrust') {   // the air is drawn in along its line
          h.tick = 0.035; const d = 1.6 + Math.random() * 2.6 * sz, side = (Math.random() - 0.5) * 0.7 * sz, y = midY(s) + (Math.random() - 0.5) * 0.4, life = 0.28;
          const x0 = s.x + Math.sin(a) * d + Math.cos(a) * side, z0 = s.z + Math.cos(a) * d - Math.sin(a) * side, tx = s.x + Math.sin(a) * r, tz = s.z + Math.cos(a) * r;
          particles.add.spawn({ x: x0, y, z: z0, vx: (tx - x0) / life, vy: 0, vz: (tz - z0) / life, drag: 0, g: 0, life, size: 0.035, a: 0.35, col: C_AIR });
        } else if (h.kind === 'peril') {   // dark smoke boils off it, with a few hot embers
          h.tick = 0.03; const y = (s.y || 0) + (s.hy || 0) + (s.fly || 0) + Math.random() * (s.h || 1.8), b = Math.random() * 6.28, rr = r * (0.5 + Math.random() * 0.6);
          particles.dust.spawn({ x: s.x + Math.sin(b) * rr, y, z: s.z + Math.cos(b) * rr, vx: Math.sin(b) * 0.3, vy: 1.1 + Math.random() * 0.6, vz: Math.cos(b) * 0.3, drag: 1, g: -0.2, life: 0.9, size: 0.5 * sz, grow: 2, a: 0.7, col: C_SMOKE });
          if (Math.random() < 0.3) particles.add.spawn({ x: s.x + Math.sin(b) * rr, y, z: s.z + Math.cos(b) * rr, vy: 1.4, g: -0.3, drag: 1, life: 0.5, size: 0.05, a: 0.9, col: C_EMBER });
        } else h.tick = 0.05;
      }
      if (h.o.el != null && rem > 0) {   // the element gathers in (faster as it nears)
        const [x, y, z] = ptOf(h), c = new THREE.Color(ELCOL[h.o.el] || '#ffffff'), n = Math.random() < dt * (14 + 40 * u) ? 1 : 0;
        for (let k = 0; k < n; k++) { const th = Math.random() * 6.28, ph = (Math.random() - 0.4) * 1.4, rr = sz * (0.9 + Math.random() * 0.6), life = 0.3, ox = Math.cos(th) * rr, oy = ph * rr * 0.6, oz = Math.sin(th) * rr;
          particles.add.spawn({ x: x + ox, y: y + oy, z: z + oz, vx: -ox / life, vy: -oy / life, vz: -oz / life, drag: 0, life, size: 0.07 + 0.05 * u, a: 1, col: c }); }
      }
      h.t += dt;
    }
  }
  function clear() { for (const h of list) { if (h.decal) h.decal.kill = true; if (h.src) h.src.tellK = 0; } list.length = 0; }
  return { warn, update, clear };
}
