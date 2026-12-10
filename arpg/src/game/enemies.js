// Enemies: faceted bodies (muted body + one loud accent), a small state machine each, readable ground telegraphs
// (a red rim with a fill that grows until the hit lands), statuses (burning, frozen, shocked), hit flash, knockback,
// and a dissolve-into-embers death. Types: husk (melee grunt), skitter (fast swarm), brute (slow, telegraphed slam),
// wisp (ranged caster, dodgeable orbs) and the Colossus (the boss: slam, sweep, rock rain, stomp, summons).
import * as THREE from 'three';
import { EL } from './elements.js';
import { DECALS } from '../vfx/textures.js';
import { sfx } from '../engine/audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/* ---------------------------------------------------------------- materials: flash, freeze, dissolve */
function enemyMat(color, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, flatShading: true, ...extra });
  const u = { uDiss: { value: 0 }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color('#ffffff') }, uEdgeCol: { value: new THREE.Color('#ff7a2a') }, uFreeze: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vLP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLP = position;');
    sh.fragmentShader = 'uniform float uDiss, uFlash, uFreeze; uniform vec3 uFlashCol, uEdgeCol; varying vec3 vLP;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 cellP = floor(vLP * 9.0); float dn = fract(sin(dot(cellP, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float dv = dn * 0.55 + clamp(1.0 - vLP.y * 0.35, 0.0, 1.0) * 0.45; float edge = 0.0;
        if (uDiss > 0.0) { if (dv < uDiss * 1.1) discard; edge = smoothstep(uDiss * 1.1 + 0.12, uDiss * 1.1, dv); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.86, 1.0), uFreeze * 0.7);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uFlashCol * uFlash + uEdgeCol * edge * 5.0 + vec3(0.15, 0.45, 0.9) * uFreeze * 0.5;');
  };
  m.customProgramCacheKey = () => 'enemyMat';
  return m;
}
const glowMat = (c, k = 4) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); return m; };

/* ---------------------------------------------------------------- models */
function kit() { const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const mats = [];
  const m = (geo, mat, x, y, z, p = body) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; p.add(o); if (mat.userData.u && !mats.includes(mat)) mats.push(mat); return o; };
  return { g, body, m, mats }; }
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d), cyl = (a, b, h, s = 5) => new THREE.CylinderGeometry(a, b, h, s);

function huskModel(accent) {
  const { g, body, m, mats } = kit(); const skin = enemyMat('#3e383b'), dark = enemyMat('#221e22'), eye = glowMat(accent, 5);
  const torso = m(ico(0.42), skin, 0, 1.0, 0); torso.scale.set(1, 1.25, 0.85); torso.rotation.x = 0.35;
  const head = m(ico(0.25), dark, 0, 1.5, 0.28); head.scale.set(1, 0.9, 1.15);
  m(new THREE.OctahedronGeometry(0.055), eye, -0.09, 1.53, 0.5); m(new THREE.OctahedronGeometry(0.055), eye, 0.09, 1.53, 0.5);
  const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.18, 0.62, 0); body.add(p); m(cyl(0.07, 0.11, 0.62), skin, 0, -0.3, 0, p); return p; });
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.46, 1.25, 0.1); body.add(p); m(cyl(0.06, 0.09, 0.75), skin, 0, -0.36, 0, p); const claw = m(new THREE.ConeGeometry(0.09, 0.35, 4), dark, 0, -0.85, 0.04, p); claw.rotation.x = Math.PI; return p; });
  for (let i = 0; i < 4; i++) { const sp = m(new THREE.ConeGeometry(0.07, 0.35, 4), dark, (i - 1.5) * 0.12, 1.32, -0.3); sp.rotation.x = -0.9; }
  return { g, body, mats, legs, arms, head, h: 1.8 };
}
function skitterModel(accent) {
  const { g, body, m, mats } = kit(); const shell = enemyMat('#3a3430'), eye = glowMat(accent, 5);
  const b = m(new THREE.OctahedronGeometry(0.32), shell, 0, 0.38, 0); b.scale.set(1, 0.6, 1.4);
  m(new THREE.OctahedronGeometry(0.05), eye, -0.08, 0.45, 0.42); m(new THREE.OctahedronGeometry(0.05), eye, 0.08, 0.45, 0.42);
  const legs = []; for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, p = new THREE.Group(); p.position.set(s * 0.22, 0.35, (Math.floor(i / 2) - 1) * 0.2); body.add(p); const l = m(cyl(0.025, 0.035, 0.5, 4), shell, s * 0.2, -0.12, 0, p); l.rotation.z = s * 1.0; legs.push(p); }
  const mand = [-1, 1].map(s => { const o = m(new THREE.ConeGeometry(0.05, 0.3, 4), shell, s * 0.1, 0.33, 0.55); o.rotation.x = Math.PI / 2; return o; });
  return { g, body, mats, legs, arms: mand, h: 0.8 };
}
function bruteModel(accent) {
  const { g, body, m, mats } = kit(); const skin = enemyMat('#4a3f3a'), plate = enemyMat('#2a2628', { metalness: 0.4, roughness: 0.6 }), eye = glowMat(accent, 6);
  const torso = m(ico(0.85), skin, 0, 1.9, 0); torso.scale.set(1.25, 1.1, 0.95);
  m(ico(0.7), plate, 0, 2.35, -0.25).scale.set(1.3, 0.7, 0.9);
  const head = m(ico(0.38), plate, 0, 2.55, 0.55); m(new THREE.OctahedronGeometry(0.09), eye, 0, 2.56, 0.9);
  const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.5, 1.2, 0); body.add(p); m(cyl(0.18, 0.24, 1.2, 6), skin, 0, -0.6, 0, p); return p; });
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 1.15, 2.3, 0.1); body.add(p); m(cyl(0.17, 0.22, 1.3, 6), skin, 0, -0.62, 0, p); m(ico(0.42), plate, 0, -1.4, 0.1, p).scale.set(1, 0.85, 1); return p; });
  return { g, body, mats, legs, arms, head, h: 3.1 };
}
function wispModel(accent) {
  const { g, body, m, mats } = kit(); const robe = enemyMat('#2c2834'), mask = enemyMat('#b8ad9a'), core = glowMat(accent, 4.5);
  const cloak = m(new THREE.ConeGeometry(0.5, 1.5, 7, 1, true), robe, 0, 1.25, 0); cloak.material.side = THREE.DoubleSide;
  const head = m(ico(0.24, 0), mask, 0, 2.08, 0.05); head.scale.set(0.9, 1.15, 0.8);
  m(new THREE.OctahedronGeometry(0.05), core, -0.07, 2.12, 0.24); m(new THREE.OctahedronGeometry(0.05), core, 0.07, 2.12, 0.24);
  const orb = m(ico(0.16, 1), core, 0, 1.55, 0.55);
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.38, 1.78, 0.1); body.add(p); m(cyl(0.05, 0.08, 0.7, 4), robe, 0, -0.32, 0, p); return p; });
  return { g, body, mats, legs: [], arms, head, orb, h: 2.4, float: true };
}
function colossusModel(accent) {
  const { g, body, m, mats } = kit(); const stone = enemyMat('#5a5660'), dark = enemyMat('#2a2830'), moss = enemyMat('#4e5a3a'), core = glowMat(accent, 6), eye = glowMat(accent, 8);
  const torso = m(ico(1.5), stone, 0, 3.6, 0); torso.scale.set(1.3, 1.15, 1.0);
  m(ico(1.1), moss, 0, 4.4, -0.5).scale.set(1.5, 0.6, 1.0);
  const coreM = m(ico(0.5, 1), core, 0, 3.6, 1.25);
  const head = m(ico(0.75), dark, 0, 5.15, 0.6); head.scale.set(1.1, 0.85, 1.0); m(new THREE.BoxGeometry(0.9, 0.1, 0.1), eye, 0, 5.2, 1.3);
  for (let i = 0; i < 5; i++) { const sp = m(new THREE.ConeGeometry(0.28, 1.2, 5), dark, (i - 2) * 0.55, 4.9, -0.6); sp.rotation.x = -0.6; }
  const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 1.0, 2.3, 0); body.add(p); m(ico(0.75), stone, 0, -0.6, 0, p).scale.set(0.8, 1.3, 0.8); m(ico(0.6), dark, 0, -1.8, 0.15, p).scale.set(1, 0.6, 1.2); return p; });
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 2.1, 4.4, 0.1); body.add(p); m(ico(0.6), stone, 0, -0.7, 0, p).scale.set(0.9, 1.5, 0.9); m(ico(0.95), dark, 0, -2.2, 0.2, p).scale.set(1, 0.9, 1); return p; });
  return { g, body, mats, legs, arms, head, core: coreM, h: 6.2 };
}

export const TYPES = {
  husk: { name: 'Husk', model: huskModel, accent: '#ff6a2a', hp: 70, speed: 3.3, r: 0.5, dmg: 12, reach: 1.9, wind: 0.45, xp: 10, mass: 1 },
  skitter: { name: 'Skitter', model: skitterModel, accent: '#ffbf3a', hp: 24, speed: 5.6, r: 0.38, dmg: 6, reach: 1.3, wind: 0.25, xp: 4, mass: 0.6 },
  brute: { name: 'Brute', model: bruteModel, accent: '#ff4a2a', hp: 300, speed: 2.3, r: 1.0, dmg: 34, reach: 3.2, wind: 1.0, xp: 45, mass: 3, elite: true },
  wisp: { name: 'Hollow Wisp', model: wispModel, accent: '#6affc8', hp: 48, speed: 3.0, r: 0.45, dmg: 14, reach: 11, wind: 0.65, xp: 14, mass: 0.8, ranged: true },
  colossus: { name: 'The Ruin Colossus', model: colossusModel, accent: '#ff7a2a', hp: 3200, speed: 2.0, r: 2.0, dmg: 40, reach: 5, wind: 1.1, xp: 400, mass: 50, boss: true },
};

export function createEnemies(G) {
  const { scene, fx, level } = G, list = [], shots = [], teles = [];
  const ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

  /* ---------------- telegraphs: circle / cone / line, red rim + growing fill */
  function tele(x, z, o) {
    const g = new THREE.Group(); g.position.set(x, 0.05, z); g.rotation.y = o.yaw || 0; scene.add(g);
    const red = new THREE.Color(o.col ?? '#ff2a14');
    let rim, fill;
    if (o.shape === 'cone') {
      const geo = new THREE.CircleGeometry(1, 32, Math.PI / 2 - o.arc / 2, o.arc).rotateX(-Math.PI / 2); geo.rotateY(0);
      rim = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: red.clone().multiplyScalar(0.9), transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: red.clone().multiplyScalar(1.6), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
      rim.scale.setScalar(o.r); // the cone's 0 angle is +x after rotateX; turn so it opens along +z
      rim.rotation.y = fill.rotation.y = -Math.PI / 2 + Math.PI / 2;
      // CircleGeometry rotated to the ground opens toward −z for theta = π/2; flip to +z
      rim.scale.z = fill.scale.z = -o.r;
    } else if (o.shape === 'line') {
      const geo = new THREE.PlaneGeometry(o.w, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
      rim = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: red.clone().multiplyScalar(0.9), transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: red.clone().multiplyScalar(1.6), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
      rim.scale.z = o.len;
    } else {
      rim = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: DECALS.tele, color: red.clone().multiplyScalar(1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: DECALS.pool, color: red.clone().multiplyScalar(1.2), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      rim.scale.setScalar(o.r);
    }
    rim.renderOrder = fill.renderOrder = 4; g.add(rim, fill);
    const T = { g, t: 0, dur: o.dur, o, fill, rim, x, z, follow: o.follow };
    teles.push(T); return T;
  }
  function updTeles(dt) {
    for (let i = teles.length - 1; i >= 0; i--) { const T = teles[i]; T.t += dt; const k = Math.min(1, T.t / T.dur), o = T.o;
      if (T.follow) { T.g.position.x = T.follow.x; T.g.position.z = T.follow.z; }
      if (o.shape === 'cone') { T.fill.scale.set(o.r * k, 1, -o.r * k); } else if (o.shape === 'line') { T.fill.scale.z = o.len * k; } else T.fill.scale.setScalar(o.r * k);
      T.rim.material.opacity = (o.shape === 'circle' || !o.shape ? 1 : 0.28) * (0.7 + 0.3 * Math.sin(T.t * 20));
      if (T.t >= T.dur || T.cancel) { scene.remove(T.g); T.g.traverse(c => { if (c.material) c.material.dispose(); if (c.geometry && c.geometry !== ringGeo) c.geometry.dispose(); }); teles.splice(i, 1); } }
  }
  // does point (px,pz) fall inside a telegraph's shape?
  function inShape(T, px, pz, pad = 0.4) {
    const o = T.o, dx = px - T.g.position.x, dz = pz - T.g.position.z, d = Math.hypot(dx, dz);
    if (o.shape === 'cone') return d < o.r + pad && Math.abs(angDiff(Math.atan2(dx, dz), o.yaw)) < o.arc / 2 + 0.1;
    if (o.shape === 'line') { const fx_ = Math.sin(o.yaw), fz = Math.cos(o.yaw), along = dx * fx_ + dz * fz, across = Math.abs(dx * fz - dz * fx_); return along > -pad && along < o.len + pad && across < o.w / 2 + pad; }
    return d < o.r + pad;
  }

  /* ---------------- spawning */
  function spawn(type, x, z, o = {}) {
    const T = TYPES[type], M = T.model(o.accent || T.accent);
    const e = { type, T, M, x, z, y: 0, yaw: o.yaw ?? Math.random() * 6.28, hp: T.hp * (o.hpK || 1), maxHp: T.hp * (o.hpK || 1), state: o.sleep ? 'sleep' : 'spawn', t: 0, cd: rnd(0.3, 1.2),
      kx: 0, kz: 0, burn: 0, burnDps: 0, frozen: 0, chill: 0, shock: 0, flash: 0, dead: false, diss: 0, phase: 0, walk: Math.random() * 6, room: o.room, scale: o.scale || 1, elite: T.elite || o.elite, boss: T.boss, lastHit: 0, hitEl: 'phys', hurtT: 0 };
    M.g.position.set(x, 0, z); M.g.scale.setScalar(e.scale); scene.add(M.g);
    if (e.state === 'spawn') { e.spawnT = 0.6; M.g.position.y = -M.h * e.scale; fx.P.debris(x, 0.2, z, '#5a5046', 8, 3); fx.P.smoke(x, 0.2, z, '#2a2420', 4, { size: 0.7 }); }
    list.push(e); return e;
  }

  /* ---------------- damage */
  function damage(e, amt, o = {}) {
    if (e.dead || e.state === 'spawn' && e.spawnT > 0.3) return 0;
    const el = o.el || 'phys'; let k = 1; if (e.shock > 0) k *= 1.2; if (e.frozen > 0) k *= 1.25;
    const crit = o.crit ?? Math.random() < (G.stats.crit || 0.08); if (crit) k *= G.stats.critK || 1.8;
    const dmg = Math.max(1, Math.round(amt * k * (o.noMods ? 1 : 1)));
    e.hp -= dmg; e.flash = 1; e.hitEl = el; e.hurtT = 0.18; e.lastHit = G.time;
    const u = e.M.mats; for (const m of u) m.userData.u.uFlashCol.value.set(el === 'phys' ? '#ffffff' : EL[el].col).multiplyScalar(el === 'phys' ? 1.2 : 2.2);
    if (e.state === 'sleep') wake(e);
    // knockback (bosses and brutes barely move)
    if (o.kb) { const dx = e.x - (o.fromX ?? G.P.x), dz = e.z - (o.fromZ ?? G.P.z), l = Math.hypot(dx, dz) || 1, m = o.kb / e.T.mass; e.kx += dx / l * m; e.kz += dz / l * m; }
    // statuses
    if (o.burn) { e.burn = Math.max(e.burn, o.burn); e.burnDps = Math.max(e.burnDps * (e.burn > 0 ? 1 : 0), o.burnDps || amt * 0.25); }
    if (o.chill) { e.chill += o.chill * (e.boss ? 0.25 : 1); if (e.chill >= 1 && e.frozen <= 0) { e.frozen = e.boss ? 0.8 : (o.freezeT || 2.2); e.chill = 0; G.num(e.x, e.M.h * e.scale + 0.4, e.z, 'FROZEN', { col: EL.cold.num, txt: true }); sfx('ice', 80); } }
    if (o.shock) e.shock = Math.max(e.shock, o.shock);
    G.num(e.x, e.M.h * e.scale * 0.8 + 0.2, e.z, dmg, { col: EL[el].num, crit });
    if (crit) { fx.P.add({ x: e.x, y: e.M.h * e.scale * 0.6, z: e.z, life: 0.18, size: 1.4, size1: 2.4, tile: 3, col: EL[el].col, k: 3, fadeIn: 0.01 }); }
    if (e.hp <= 0) kill(e, o);
    return dmg;
  }
  function wake(e) { if (e.state !== 'sleep') return; e.state = 'chase'; e.cd = rnd(0.2, 0.8); }
  function kill(e, o = {}) {
    e.dead = true; e.state = 'dead'; e.t = 0; const c = EL[e.hitEl].col, h = e.M.h * e.scale;
    for (const m of e.M.mats) m.userData.u.uEdgeCol.value.set(c).multiplyScalar(1.5);
    fx.P.sparks(e.x, h * 0.5, e.z, c, e.boss ? 80 : 18, e.boss ? 14 : 7, { size: 0.08, life: 1.2 });
    fx.P.embers(e.x, h * 0.5, e.z, c, e.boss ? 80 : 14, 3);
    fx.P.smoke(e.x, 0.3, e.z, '#1a1418', e.boss ? 16 : 4, { size: e.boss ? 2 : 0.8, a: 0.4 });
    sfx('enemyDie', 60);
    if (o.kb !== undefined || true) { const dx = e.x - G.P.x, dz = e.z - G.P.z, l = Math.hypot(dx, dz) || 1; e.kx += dx / l * 5 / e.T.mass; e.kz += dz / l * 5 / e.T.mass; }
    G.onKill(e);
  }

  /* ---------------- enemy projectiles (wisp orbs, boss rocks) */
  function shoot(x, y, z, dx, dz, o) {
    const s = { x, y, z, vx: dx * o.speed, vz: dz * o.speed, t: 0, life: o.life ?? 2.2, dmg: o.dmg, col: o.col, done: false, r: o.r ?? 0.45 };
    s.core = fx.core(s, { col: o.col, r: 0.28, hot: '#ffffff' }); s.trail = fx.trail(s, { col: o.col, w: 0.35, life: 0.18, k: 2 }); s.light = fx.heldLight(o.col, 6, 6);
    shots.push(s); sfx('spit');
  }
  function updShots(dt) {
    const P = G.P;
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt; s.light.set(s.x, s.y, s.z);
      if (Math.random() < 0.6) fx.P.add({ x: s.x, y: s.y, z: s.z, vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), life: 0.35, size: 0.22, size1: 0.02, tile: 0, col: s.col, k: 2.5 });
      const hitP = Math.hypot(s.x - P.x, s.z - P.z) < s.r + 0.4 && !P.dead, wall = level.sdf(s.x, s.z) > 0.5;
      if (hitP || wall || s.t > s.life) { s.done = true; s.light.release(0.2); fx.P.flash(s.x, s.y, s.z, s.col, 0.9); fx.P.sparks(s.x, s.y, s.z, s.col, 12, 5, { size: 0.05 }); if (hitP) G.hurtPlayer(s.dmg, { x: s.x, z: s.z }); shots.splice(i, 1); } }
  }

  /* ---------------- AI */
  const P = () => G.P;
  function face(e, a, dt, rate = 8) { e.yaw += angDiff(a, e.yaw) * (1 - Math.exp(-rate * dt)); }
  function step(e, dt) {
    const T = e.T, p = P(), dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    const slow = (e.chill > 0 ? 1 - Math.min(0.5, e.chill * 0.5) : 1);
    e.t += dt; e.cd -= dt;
    let mv = 0;
    if (e.state === 'sleep') { if (d < (e.boss ? 18 : 13) || (e.room && G.roomAwake(e.room))) wake(e); }
    else if (e.state === 'spawn') { e.spawnT -= dt; e.M.g.position.y = -e.M.h * e.scale * Math.max(0, e.spawnT / 0.6); if (e.spawnT <= 0) { e.state = 'chase'; e.M.g.position.y = 0; } }
    else if (e.boss) mv = bossStep(e, dt, d, toP, dx, dz);
    else if (e.state === 'chase') {
      face(e, toP, dt);
      const want = T.ranged ? 8 : T.reach * 0.8;
      if (T.ranged) { if (d > 10.5) mv = 1; else if (d < 6.5) { mv = -0.8; } else mv = 0; }
      else if (d > want) mv = 1;
      if (e.cd <= 0 && d < T.reach + (T.ranged ? 0 : 0.3) && !p.dead) { e.state = 'wind'; e.t = 0;
        if (e.type === 'brute') e.tele = tele(e.x + Math.sin(e.yaw) * 1.6, e.z + Math.cos(e.yaw) * 1.6, { r: 3, dur: T.wind });
        if (e.type === 'husk' || e.type === 'skitter') e.tele = tele(e.x, e.z, { shape: 'cone', r: T.reach + 0.4, arc: 1.4, yaw: e.yaw, dur: T.wind, follow: e });
      }
      if (mv) { const sp = T.speed * slow * mv; e.x += Math.sin(e.yaw) * sp * dt; e.z += Math.cos(e.yaw) * sp * dt; }
    } else if (e.state === 'wind') {
      if (e.type !== 'brute') face(e, toP, dt, 4); if (e.tele && e.tele.o.shape === 'cone') e.tele.o.yaw = e.yaw, e.tele.g.rotation.y = e.yaw;
      if (e.type === 'wisp' && Math.random() < 0.5) fx.P.gather(e.x + Math.sin(e.yaw) * 0.55, 1.55, e.z + Math.cos(e.yaw) * 0.55, T.accent, 0.9, 1);
      if (e.t >= T.wind) { e.state = 'act'; e.t = 0; act(e, d, toP); }
    } else if (e.state === 'act') {
      if (e.type === 'husk' || e.type === 'skitter') { const k = Math.max(0, 1 - e.t / 0.18); e.x += Math.sin(e.yaw) * 7 * k * dt; e.z += Math.cos(e.yaw) * 7 * k * dt; }
      if (e.t > (e.type === 'brute' ? 0.9 : 0.45)) { e.state = 'chase'; e.cd = T.ranged ? rnd(1.4, 2.4) : rnd(0.7, 1.4); }
    }
    return mv;
  }
  function act(e, d, toP) {
    const T = e.T, p = P();
    if (e.type === 'wisp') { const sx = e.x + Math.sin(e.yaw) * 0.6, sz = e.z + Math.cos(e.yaw) * 0.6; for (const off of [-0.18, 0, 0.18]) shoot(sx, 1.5, sz, Math.sin(toP + off), Math.cos(toP + off), { speed: 9, dmg: T.dmg, col: T.accent }); return; }
    if (e.type === 'brute') { const T2 = e.tele; if (!T2) return; const cx = T2.g.position.x, cz = T2.g.position.z; slamFx(cx, cz, 3, T.accent); if (inShape(T2, p.x, p.z)) G.hurtPlayer(T.dmg, { x: cx, z: cz, kb: 6 }); e.tele = null; return; }
    // husk / skitter claw
    const T2 = e.tele; fx.slash(e.x, 1.0 * e.scale, e.z, { yaw: e.yaw, r: T.reach + 0.2, arc: 1.6, col: '#ff5a3a', k: 1.6, dur: 0.22, flip: Math.random() < 0.5 });
    sfx('swing', 50); if (T2 && inShape(T2, p.x, p.z, 0.3)) G.hurtPlayer(T.dmg, { x: e.x, z: e.z, kb: 2 }); e.tele = null;
  }
  function slamFx(x, z, r, c) {
    fx.ring(x, z, { r: r * 1.5, col: '#ffb070', k: 2.5, dur: 0.5, w: 0.15 }); fx.P.debris(x, 0.2, z, '#5a5046', 18, 7); fx.P.smoke(x, 0.2, z, '#3a3028', 8, { size: 1.1, sp: 2.5, up: 0.5 });
    fx.decal(x, z, 'cracks', { r: r * 1.2, add: true, col: c, k: 1.4, dur: 2.5 }); fx.decal(x, z, 'scorch', { r: r * 1.1, a: 0.5, dur: 5 });
    fx.shake(0.35); fx.ripple(x, 0, z, 0.02, 0.4, 0.2); sfx('slam', 80);
  }

  /* ---------------- the boss */
  function bossStep(e, dt, d, toP, dx, dz) {
    const T = e.T, p = P(), hpK = e.hp / e.maxHp, rage = hpK < 0.5 ? 1.35 : 1;
    if (!e.intro) { e.intro = true; G.bossIntro(e); }
    // summons at 66% and 33%
    if (hpK < 0.66 && !e.sum1 || hpK < 0.33 && !e.sum2) { if (hpK < 0.33) e.sum2 = true; e.sum1 = true; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; const x = e.x + Math.cos(a) * 5, z = e.z + Math.sin(a) * 5; if (level.walkable(x, z, 0.5)) spawn('skitter', x, z, { room: e.room }); } G.num(e.x, 7, e.z, 'RISE!', { col: '#ffb070', txt: true }); sfx('roar'); fx.shake(0.4); }
    let mv = 0;
    if (e.state === 'chase') {
      face(e, toP, dt, 2.5);
      if (d > 4) mv = 1;
      if (e.cd <= 0) {
        const pick = Math.random(), moves = d < 6 ? ['slam', 'sweep', 'stomp', 'rain'] : ['slam', 'rain', 'rain', 'charge'];
        e.move = moves[Math.floor(pick * moves.length)]; e.state = 'wind'; e.t = 0; e.teles = [];
        const W = T.wind / rage;
        if (e.move === 'slam') { const tx = p.x + (p.vx || 0) * 0.4, tz = p.z + (p.vz || 0) * 0.4; e.teles.push(tele(tx, tz, { r: 4.2, dur: W })); e.windT = W; }
        if (e.move === 'sweep') { e.teles.push(tele(e.x, e.z, { shape: 'cone', r: 8, arc: 2.3, yaw: toP, dur: W * 0.85 })); e.windT = W * 0.85; e.yaw = toP; }
        if (e.move === 'stomp') { e.teles.push(tele(e.x, e.z, { r: 7.5, dur: W * 1.2, follow: e })); e.windT = W * 1.2; }
        if (e.move === 'rain') { const nR = rage > 1 ? 8 : 5; for (let i = 0; i < nR; i++) { const a = Math.random() * 6.28, rr = i === 0 ? 0 : rnd(1.5, 7); const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr; e.teles.push(tele(x, z, { r: 2.2, dur: W * 1.3 + i * 0.12 })); } e.windT = W * 1.3 + nR * 0.12 + 0.1; }
        if (e.move === 'charge') { e.teles.push(tele(e.x, e.z, { shape: 'line', w: 4, len: Math.min(18, d + 3), yaw: toP, dur: W })); e.windT = W; e.yaw = toP; }
        sfx('roar', 600);
      }
    } else if (e.state === 'wind') {
      // rocks fall on their own telegraphs' clocks
      if (e.move === 'rain') { for (const T2 of e.teles) if (!T2.fired && T2.t >= T2.dur - 0.45) { T2.fired = true; meteorRock(T2); } }
      if (e.t >= e.windT) { e.state = 'act'; e.t = 0; bossAct(e); }
      if (e.move === 'slam' || e.move === 'stomp') e.raise = Math.min(1, e.t / e.windT);
    } else if (e.state === 'act') {
      e.raise = Math.max(0, (e.raise || 0) - dt * 4);
      if (e.move === 'charge' && e.t < 0.55) { const sp = 22 * (1 - e.t / 0.55); const nx = e.x + Math.sin(e.yaw) * sp * dt, nz = e.z + Math.cos(e.yaw) * sp * dt; e.x = nx; e.z = nz; if (Math.random() < 0.8) fx.P.debris(e.x, 0.2, e.z, '#5a5046', 2, 3);
        if (!e.hitCharge && Math.hypot(p.x - e.x, p.z - e.z) < 2.8) { e.hitCharge = true; G.hurtPlayer(T.dmg, { x: e.x, z: e.z, kb: 10 }); } }
      if (e.t > 1.0 / rage) { e.state = 'chase'; e.cd = rnd(0.8, 1.6) / rage; e.hitCharge = false; }
    }
    if (mv) { const sp = T.speed * rage * (e.chill > 0 ? 0.8 : 1); e.x += Math.sin(e.yaw) * sp * dt; e.z += Math.cos(e.yaw) * sp * dt; }
    return mv;
  }
  function meteorRock(T2) {
    const x = T2.g.position.x, z = T2.g.position.z, r = { x: x + 3, y: 16, z: z + 3, done: false };
    fx.core(r, { col: '#ff6a20', r: 0.55 }); fx.trail(r, { col: '#ff7a2a', w: 0.9, life: 0.3 });
    fx.every(0.45, (dt, t) => { const k = t / 0.45; r.x = x + 3 * (1 - k); r.y = 16 * (1 - k * k) + 0.3; r.z = z + 3 * (1 - k); fx.P.fire(r.x, r.y, r.z, 0.7, { n: 2 });
      if (t + dt >= 0.45 && !r.done) { r.done = true; slamFx(x, z, 2.2, '#ff7a2a'); fx.P.flash(x, 0.6, z, '#ff8a3a', 2.2); fx.light(x, 1.5, z, '#ff7a2a', 30, 10, 0.4); const p = P(); if (inShape(T2, p.x, p.z, 0.2)) G.hurtPlayer(22, { x, z, kb: 4 }); } });
  }
  function bossAct(e) {
    const p = P(), T = e.T;
    if (e.move === 'slam') { const T2 = e.teles[0], x = T2.g.position.x, z = T2.g.position.z; slamFx(x, z, 4.2, T.accent); fx.ring(x, z, { r: 9, col: '#ff7a2a', k: 3, dur: 0.7 }); fx.light(x, 2, z, '#ff7a2a', 40, 14, 0.4); fx.shake(0.6); fx.ripple(x, 0, z, 0.05, 0.6, 0.3); if (inShape(T2, p.x, p.z, 0.2)) G.hurtPlayer(T.dmg, { x, z, kb: 8 }); }
    if (e.move === 'sweep') { const T2 = e.teles[0]; fx.slash(e.x, 1.4, e.z, { yaw: T2.o.yaw, r: 8, arc: 2.4, col: '#ffb070', k: 2.2, dur: 0.35, inner: 0.25 }); fx.P.debris(e.x + Math.sin(T2.o.yaw) * 4, 0.3, e.z + Math.cos(T2.o.yaw) * 4, '#5a5046', 16, 6); sfx('swing'); fx.shake(0.35); if (inShape(T2, p.x, p.z, 0.2)) G.hurtPlayer(T.dmg * 0.8, { x: e.x, z: e.z, kb: 9 }); }
    if (e.move === 'stomp') { slamFx(e.x, e.z, 7, T.accent); fx.ring(e.x, e.z, { r: 11, col: '#ffb070', k: 3, dur: 0.6 }); fx.shake(0.7); fx.ripple(e.x, 0, e.z, 0.06, 0.7, 0.4); if (Math.hypot(p.x - e.x, p.z - e.z) < 7.9) G.hurtPlayer(T.dmg * 0.9, { x: e.x, z: e.z, kb: 12, ground: true }); }
    e.teles = [];
  }

  /* ---------------- per-frame */
  const tmpP = { x: 0, z: 0 };
  function update(dt) {
    updTeles(dt); updShots(dt);
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i], M = e.M;
      if (e.dead) { e.t += dt; e.diss = Math.min(1, e.t / (e.boss ? 2.5 : 0.9)); for (const m of M.mats) m.userData.u.uDiss.value = e.diss;
        e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= Math.exp(-5 * dt); e.kz *= Math.exp(-5 * dt); M.g.position.set(e.x, M.g.position.y, e.z);
        M.body.rotation.x = Math.min(1.2, e.t * 3) * -0.6; if (Math.random() < (e.boss ? 1 : 0.5)) { const h = M.h * e.scale; fx.P.add({ x: e.x + rnd(-0.4, 0.4) * e.scale, y: rnd(0.2, h), z: e.z + rnd(-0.4, 0.4) * e.scale, vy: rnd(0.5, 2), life: 0.9, size: 0.06, tile: 4, col: EL[e.hitEl].col, k: 4, turb: 4 }); }
        if (e.diss >= 1) { scene.remove(M.g); M.g.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material && c.material.dispose) c.material.dispose(); }); list.splice(i, 1); }
        continue; }
      // statuses
      if (e.burn > 0) { e.burn -= dt; e.burnTick = (e.burnTick || 0) - dt; if (Math.random() < 0.5) fx.P.fire(e.x + rnd(-0.3, 0.3) * e.scale, rnd(0.3, M.h * 0.8) * e.scale, e.z + rnd(-0.3, 0.3) * e.scale, 0.45 * Math.sqrt(e.scale), { n: 1 });
        if (e.burnTick <= 0) { e.burnTick = 0.5; e.hitEl = 'fire'; const d = Math.max(1, Math.round(e.burnDps * 0.5)); e.hp -= d; G.num(e.x, M.h * e.scale * 0.7, e.z, d, { col: '#ff9a4a', small: true }); if (e.hp <= 0) { kill(e); continue; } } }
      if (e.shock > 0) { e.shock -= dt; if (Math.random() < 0.25) fx.P.add({ x: e.x + rnd(-0.4, 0.4), y: rnd(0.3, M.h) * e.scale, z: e.z + rnd(-0.4, 0.4), life: 0.12, size: 0.5, tile: 9, col: '#9ab8ff', k: 4, rot: Math.random() * 6 }); }
      e.chill = Math.max(0, e.chill - dt * 0.25);
      let mv = 0;
      if (e.frozen > 0) { e.frozen -= dt; for (const m of M.mats) m.userData.u.uFreeze.value = Math.min(1, e.frozen * 3); if (e.tele) { e.tele.cancel = true; e.tele = null; if (e.state === 'wind') { e.state = 'chase'; e.cd = 0.8; } } }
      else { for (const m of M.mats) m.userData.u.uFreeze.value = Math.min(0.5, e.chill * 0.6); mv = step(e, dt); }
      // knockback, separation, walls
      e.x += e.kx * dt; e.z += e.kz * dt; const kd = Math.exp(-8 * dt); e.kx *= kd; e.kz *= kd;
      for (const o of list) { if (o === e || o.dead) continue; const dx = e.x - o.x, dz = e.z - o.z, l = Math.hypot(dx, dz), m = (e.T.r + o.T.r) * 0.9; if (l < m && l > 1e-4) { const push = (m - l) * 0.5 * (o.T.mass / (e.T.mass + o.T.mass)) * 2; e.x += dx / l * push; e.z += dz / l * push; } }
      { const p = G.P, dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz), m = e.T.r + 0.4; if (l < m && l > 1e-4 && !p.ghost) { e.x = p.x + dx / l * m; e.z = p.z + dz / l * m; } }
      tmpP.x = e.x; tmpP.z = e.z; level.push(tmpP, e.T.r * 0.8); e.x = tmpP.x; e.z = tmpP.z;
      // animate
      e.flash = Math.max(0, e.flash - dt * 7); for (const m of M.mats) m.userData.u.uFlash.value = e.flash * e.flash;
      e.hurtT = Math.max(0, e.hurtT - dt);
      const frz = e.frozen > 0 ? 0 : 1;
      e.walk += dt * (mv ? Math.abs(mv) * e.T.speed * 2.6 : 0) * frz;
      const sw = Math.sin(e.walk) * (mv ? 0.6 : 0);
      M.legs.forEach((L, j) => { L.rotation.x = sw * (j % 2 ? 1 : -1); });
      const wk = e.state === 'wind' ? Math.min(1, e.t / e.T.wind) : 0, ak = e.state === 'act' ? Math.max(0, 1 - e.t / 0.3) : 0;
      if (M.arms) M.arms.forEach((A, j) => { A.rotation.x = e.boss ? -(e.raise || 0) * 2.4 - wk * (e.move === 'sweep' ? 1.2 : 0) + ak * 1.3 : -sw * 0.8 * (j ? 1 : -1) - wk * 2.2 + ak * 1.8; if (e.boss && e.move === 'sweep') A.rotation.z = (j ? 1 : -1) * wk * 0.8; });
      M.body.rotation.x = (e.hurtT > 0 ? -0.25 * e.hurtT / 0.18 : 0) + wk * (e.boss ? -0.15 : -0.2) + ak * 0.35;
      const bob = M.float ? Math.sin(G.time * 2 + i) * 0.15 + 0.35 : Math.abs(Math.sin(e.walk)) * 0.06 * (mv ? 1 : 0);
      if (e.state !== 'spawn') M.g.position.set(e.x, bob, e.z); else M.g.position.x = e.x, M.g.position.z = e.z;
      M.g.rotation.y = e.yaw;
      const sq = 1 + e.flash * 0.08; M.body.scale.set(sq, 2 - sq, sq);
      if (M.core) { const k = 0.7 + Math.sin(G.time * 4) * 0.3; M.core.scale.setScalar(k); }
      if (M.orb && e.state === 'wind') M.orb.scale.setScalar(1 + wk * 0.8);
    }
  }
  const alive = () => list.filter(e => !e.dead);
  function nearest(x, z, maxD = 1e9, skip) { let best = null, bd = maxD; for (const e of list) { if (e.dead || e.state === 'spawn' || skip && skip.has(e)) continue; const d = Math.hypot(e.x - x, e.z - z) - e.T.r * e.scale; if (d < bd) { bd = d; best = e; } } return best; }
  function inRadius(x, z, r) { return list.filter(e => !e.dead && e.state !== 'spawn' && Math.hypot(e.x - x, e.z - z) < r + e.T.r * e.scale); }
  function clear() { for (const e of list) scene.remove(e.M.g); list.length = 0; for (const T of teles) T.cancel = true; for (const s of shots) { s.done = true; s.light.release(0); } shots.length = 0; }
  return { list, spawn, damage, update, alive, nearest, inRadius, wake, clear, tele };
}
