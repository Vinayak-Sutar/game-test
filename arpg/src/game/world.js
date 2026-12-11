// The world: regions (one level at a time), shrines (rest points), mist gates into boss arenas, the Shards you drop when
// you die, packs of enemies, and the save. A souls-style loop:
//   rest at a shrine → full health and mana, flasks refilled, every non-boss enemy back, respawn point set, saved
//   die → your Shards stay where you fell (in an arena: at its gate); get back to them, or die first and lose them
//   a mist gate leads into a boss arena; beat the boss and the gate is gone, a shrine lights in the arena
import * as THREE from 'three';
import { createLevel, W as toWorld } from './level.js';
import { createCastle } from './castle.js';
import { LAYOUTS, BOSSES } from './layouts.js';
import { newAttrs, derive, splitFlasks, FLASK, ATTRS } from './stats.js';
import { brazierGeo } from '../stylelab/kit.js';
import { PAL } from './level.js';
import { DECALS } from '../vfx/textures.js';
import { sfx } from '../engine/audio.js';

const SAVE_KEY = 'rw_save_v1';
const MIST_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const MIST_FS = `uniform float uT, uA; uniform vec3 uCol; varying vec2 vUv;
void main(){ float n = sin(vUv.x * 11.0 + uT * 1.3) * sin(vUv.y * 8.0 - uT * 0.9) + 0.6 * sin((vUv.x * 1.7 + vUv.y) * 19.0 + uT * 2.1) + 0.4 * sin(vUv.y * 31.0 - uT * 3.0);
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.05, vUv.y);
  float a = (0.32 + 0.16 * n) * edge * uA; gl_FragColor = vec4(uCol * a, a); }`;

// a shimmering wall of mist (gates, the tutorial's rune barriers)
export function mistWall(parent, x, z, yaw, col, w = 8, h = 5) {
  const mat = new THREE.ShaderMaterial({ vertexShader: MIST_VS, fragmentShader: MIST_FS, uniforms: { uT: { value: 0 }, uA: { value: 1 }, uCol: { value: new THREE.Color(col).multiplyScalar(1.3) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, h / 2 - 0.1, z); m.rotation.y = yaw; m.renderOrder = 7; parent.add(m);
  return { m, mat };
}

export function newSave() {
  return { v: 1, attrs: newAttrs(), shards: 0, lit: [], flags: [], rest: { region: 'valley', shrine: 'camp' }, bosses: [], tutorial: false, flaskHp: FLASK.defHp, drop: null, learned: null, started: false };
}

export function createWorld(G) {
  const { scene, fx } = G;
  const S = (() => { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1) { s.attrs = { ...newAttrs(), ...s.attrs }; s.flags = s.flags || []; return s; } } catch (_) {} return newSave(); })();
  G.save = S;
  const save = () => { const L = G.tut && G.tut.active ? G.tut.saved : { learned: G.learned, slots: G.spellSlots }; S.learned = [...L.learned]; S.slots = L.slots; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (_) {} };
  const st = { region: null, dead: new Set(), shrines: [], gates: [], drop: null, exit: null, trial: null, boss: null, t: 0, levers: [], links: [], amb: new Set() };
  const flag = k => S.flags.includes(st.region + ':' + k), setFlag = k => { const key = st.region + ':' + k; if (!S.flags.includes(key)) S.flags.push(key); };
  G.world = st;

  /* ---------------- stats from attributes */
  function applyStats(full) {
    const d = derive(S.attrs), P = G.P, T = G.tune;   // T: the Balance panel's multipliers
    P.maxHp = Math.round(d.maxHp * T.hp); P.maxMana = Math.round(d.maxMana * T.mana); P.st.max = Math.round(d.maxStam * T.stam); P.st.v = Math.min(P.st.v, P.st.max);
    P.st.regenK = T.stamRegen; P.st.costK = T.stamCost;
    Object.assign(G.stats, d, { poiseK: d.poiseK * T.poise }); G.dmgK = el => (el === 'phys' ? d.swordK * T.dmg : d.spellK * T.spell);
    const f = splitFlasks(T.flasks, S.flaskHp); P.flask.hpMax = f.hp; P.flask.mpMax = f.mp;
    if (full) { P.hp = P.maxHp; P.mana = P.maxMana; P.st.v = P.st.max; P.flask.hp = f.hp; P.flask.mp = f.mp; }
    else { P.hp = Math.min(P.hp, P.maxHp); P.mana = Math.min(P.mana, P.maxMana); }
  }

  /* ---------------- props: shrines, mist gates, the dropped Shards */
  function makeShrine(L, def, lit) {
    const p = toWorld(def.u, def.v), g = new THREE.Group(); g.position.set(p.x, G.level.groundAt(p.x, p.z), p.z); G.level.scene.add(g);
    const base = new THREE.Mesh(brazierGeo({ flat: true, smooth: false }, PAL), G.level.mat); base.scale.setScalar(1.15); base.castShadow = true; g.add(base);
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: DECALS.circle, color: new THREE.Color('#ffd27a').multiplyScalar(0.9), transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.position.y = 0.05; ring.renderOrder = 3; g.add(ring);
    const light = new THREE.PointLight('#ffc070', 0, 14, 1.6); light.position.y = 2; g.add(light);
    G.level.colliders.push({ x: p.x, z: p.z, r: 0.6, y: g.position.y });
    const S2 = { id: def.id, key: L + ':' + def.id, name: def.name, x: p.x, z: p.z, g, ring, light, lit, t: Math.random() };
    return S2;
  }
  function makeGate(def) {
    const p = toWorld(def.u, def.v), a = toWorld(...def.along), yaw = Math.atan2(a.x, a.z), l = Math.hypot(a.x, a.z), fx_ = a.x / l, fz = a.z / l;
    const mat = new THREE.ShaderMaterial({ vertexShader: MIST_VS, fragmentShader: MIST_FS, uniforms: { uT: { value: 0 }, uA: { value: 1 }, uCol: { value: new THREE.Color('#e8e0ff').multiplyScalar(1.3) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), mat); m.position.set(p.x, 2.4 + G.level.groundAt(p.x, p.z), p.z); m.rotation.y = yaw; m.renderOrder = 7; G.level.scene.add(m);
    const wall = G.level.addWall(p.x, p.z, yaw, 8.5);
    return { ...def, x: p.x, z: p.z, fx: fx_, fz, m, mat, wall, near: { x: p.x - fx_ * 2.6, z: p.z - fz * 2.6 }, far: { x: p.x + fx_ * 2.6, z: p.z + fz * 2.6 } };
  }
  function makeExit(L, at = L.exit) {   // the way out of a beaten arena: a mist you can pass
    const p = toWorld(...at), c = toWorld(0, 1), yaw = Math.atan2(c.x, c.z);
    const mat = new THREE.ShaderMaterial({ vertexShader: MIST_VS, fragmentShader: MIST_FS, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uCol: { value: new THREE.Color('#ffe0a0').multiplyScalar(1.2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.5), mat); m.position.set(p.x, 2.2, p.z); m.rotation.y = yaw; m.renderOrder = 7; G.level.scene.add(m);
    return { x: p.x, z: p.z, m, mat, open: false };
  }
  function makeDrop(x, z, amt) {
    const mat = new THREE.MeshBasicMaterial({ map: DECALS.circle, color: new THREE.Color('#8affc8').multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), mat); m.position.set(x, 0.06 + G.level.groundAt(x, z), z); m.renderOrder = 4; G.level.scene.add(m);
    return { x, z, amt, m, t: 0 };
  }

  /* ---------------- castle things: levers (saved), shut gates, drop-down ambushes, roads to other regions */
  const postMat = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.8 }), ironMat = new THREE.MeshStandardMaterial({ color: '#3a3438', roughness: 0.5, metalness: 0.7 });
  const cellPos = (L, c, r) => G.level.cellAt ? G.level.cellAt(c, r) : toWorld(c, r);   // castles author by cell, others by u / v
  function makeThings(L) {
    st.levers = []; st.links = []; st.amb.clear(); st.shut = [];
    for (const D of L.doors || []) if (flag('door:' + D.id)) G.level.setDoor(D.id, true, true);
    for (const V of L.levers || []) { const p = cellPos(L, V.c, V.r), y = G.level.groundAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); G.level.scene.add(g);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.3, 0.35), postMat); post.position.y = 0.65; post.castShadow = true; g.add(post);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 6, 14), ironMat); wheel.position.set(0, 1.2, 0.25); wheel.castShadow = true; g.add(wheel);
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.06), ironMat); sp.rotation.z = k * Math.PI / 3; wheel.add(sp); }
      G.level.colliders.push({ x: p.x, z: p.z, r: 0.45, y });
      st.levers.push({ ...V, x: p.x, z: p.z, y, wheel, done: flag('lever:' + V.id), spin: 0 }); }
    for (const D of L.doors || []) if (D.outside) { const p = cellPos(L, ...D.outside); st.shut.push({ id: D.id, x: p.x, z: p.z, barred: D.barred }); }
    for (const K of L.links || []) { const p = K.c != null ? cellPos(L, K.c, K.r) : toWorld(K.u, K.v); st.links.push({ ...K, x: p.x, z: p.z }); }
  }
  function pull(V) {   // turn a winch: its gate rises, for good
    V.done = true; setFlag('lever:' + V.id); setFlag('door:' + V.door); G.level.setDoor(V.door, true); save();
    sfx('ward', 0); G.hud.banner('A gate rises', ''); fx.shake(0.25);
  }
  function ambushes(L, P) {
    for (const A of L.ambushes || []) { if (st.amb.has(A.id)) continue; const [c0, r0, c1, r1] = A.rect, a = cellPos(L, c0, r0), b = cellPos(L, c1, r1);
      if (P.x < Math.min(a.x, b.x) || P.x > Math.max(a.x, b.x) || P.z < Math.min(a.z, b.z) || P.z > Math.max(a.z, b.z) || P.dead) continue;
      st.amb.add(A.id);
      A.spawns.forEach(([type, c, r, h], i) => { const sid = st.region + ':amb:' + A.id + ':' + i; if (st.dead.has(sid)) return; const p = cellPos(L, c, r);
        setTimeout(() => { if (L !== LAYOUTS[st.region] || G.P.dead) return; const e = G.enemies.spawn(type, p.x, p.z, { drop: h || 3, yaw: Math.atan2(P.x - p.x, P.z - p.z) }); e.sid = sid; }, 180 + i * 260); });
      if (A.text) G.hud.toast(A.text, '', '#ff8a5a'); }
  }

  /* ---------------- loading a region */
  function spawnPacks(L) {
    L.packs.forEach(([type, u, v, pack], i) => { const sid = st.region + ':' + i; if (st.dead.has(sid)) return; const p = toWorld(u, v);
      if (!G.level.walkable(p.x, p.z, 0.4)) return;
      const toCam = G.level.toward, e = G.enemies.spawn(type, p.x, p.z, { sleep: true, pack: st.region + ':' + pack, yaw: Math.atan2(-toCam[0], -toCam[1]) + (Math.random() - 0.5) }); e.sid = sid; });
  }
  function spawnBoss(L) {
    const p = toWorld(...(L.bossAt || [0, 0])), toCam = G.level.toward;
    st.boss = G.enemies.spawn(L.boss, p.x, p.z, { sleep: true, room: 'arena', yaw: Math.atan2(toCam[0], toCam[1]) }); st.boss.sid = 'boss:' + L.boss;
  }
  // at: 'spawn' | 'shrine:<id>' | 'gate:<id>:near' | 'gate:<id>:far' | { x, z }
  function loadRegion(id, at = 'spawn', o = {}) {
    const L = LAYOUTS[id];
    G.enemies.clear(); G.lock = null; G.hover = null; G.lastTarget = null;
    if (G.level) G.level.dispose();
    G.level = L.grid ? createCastle(scene, fx, L) : createLevel(scene, fx, L); G.ashT = 0; fx.setGround(G.level.flat ? null : G.level.groundAt); st.region = id; st.trial = o.trial || null; st.boss = null; st.exit = null; st.won = false;
    scene.fog.color.set(L.tint?.fog || '#1b1a26'); scene.background.set(L.tint?.sky || '#15141d');
    st.shrines = L.shrines.map(d => makeShrine(id, d, S.lit.includes(id + ':' + d.id)));
    st.gates = L.gates.filter(d => !S.bosses.includes(d.boss)).map(makeGate);
    if (L.exit) st.exit = makeExit(L);
    st.onward = L.onward ? makeExit(L, L.onward.at) : null;   // a beaten arena's way on to the next region
    if (L.boss) { if (o.trial || !S.bosses.includes(L.boss)) spawnBoss(L); else { st.won = true; litArena(L, false); } }
    spawnPacks(L); makeThings(L);
    st.drop = S.drop && S.drop.region === id ? makeDrop(S.drop.x, S.drop.z, S.drop.amt) : null;
    // place the player
    const P = G.P; let p = G.level.spawn;
    if (typeof at === 'object') p = at;
    else if (at.startsWith('shrine:')) { const s = st.shrines.find(q => q.id === at.slice(7)); if (s) { const c = toWorld(0, -1); p = { x: s.x + c.x * 1.8, z: s.z + c.z * 1.8 }; } }
    else if (at.startsWith('gate:')) { const [, gid, side] = at.split(':'), d = L.gates.find(q => q.id === gid); if (d) { const g = toWorld(d.u, d.v), a = toWorld(...d.along), l = Math.hypot(a.x, a.z), k = side === 'far' ? 3 : -3; p = { x: g.x + a.x / l * k, z: g.z + a.z / l * k }; } }
    G.placePlayer(p.x, p.z);
    G.onRegion && G.onRegion(id, L);
    if (id === 'proving') return;
    if (L.boss && !st.won) G.hud.banner(L.name, ''); else if (!o.quiet) G.hud.banner(L.name, '');
  }
  function litArena(L, fresh) {
    if (st.exit) st.exit.open = true;
    if (!st.shrines.length) { const s = makeShrine(st.region, { id: 'centre', u: 0, v: 0, name: L.name }, true); st.shrines.push(s); if (fresh) { S.lit.includes(s.key) || S.lit.push(s.key); fx.pillar(s.x, s.z, { r: 1.3, h: 14, col: '#ffd27a', k: 3, dur: 1.4 }); sfx('level'); } }
  }

  /* ---------------- resting, travel, death */
  function rest(s) {
    if (!s.lit) { s.lit = true; S.lit.includes(s.key) || S.lit.push(s.key); G.hud.banner('Shrine Lit', s.name); sfx('level'); fx.pillar(s.x, s.z, { r: 1.2, h: 12, col: '#ffd27a', k: 3, dur: 1.2 }); }
    S.rest = { region: st.region, shrine: s.id }; S.started = true;
    st.dead.clear(); st.amb.clear(); G.enemies.clear(); if (st.region && LAYOUTS[st.region].boss && !st.won) spawnBoss(LAYOUTS[st.region]); spawnPacks(LAYOUTS[st.region]);
    applyStats(true); G.player.endAction(); save();
    fx.ring(s.x, s.z, { r: 4, col: '#ffd27a', k: 2.4, dur: 0.6 }); for (let i = 0; i < 20; i++) { const a = Math.random() * 6.28; fx.P.add({ x: s.x + Math.cos(a) * 0.8, y: 0.4, z: s.z + Math.sin(a) * 0.8, vy: 2.5 + Math.random() * 2, life: 1.2, size: 0.07, tile: 4, col: '#ffe0a0', k: 3, turb: 2 }); }
    sfx('flask'); G.openShrine && G.openShrine(s);
  }
  function travel(region, shrine) { fade(() => loadRegion(region, 'shrine:' + shrine)); }
  function respawn() {
    if (st.region === 'proving' && G.tut) { G.player.respawn(); applyStats(true); fade(() => G.tut.restartRoom()); return; }
    const back = st.trial ? st.trial.from : S.rest;
    st.dead.clear(); G.player.respawn(); applyStats(true);
    fade(() => loadRegion(back.region, back.shrine ? 'shrine:' + back.shrine : 'spawn', { quiet: true }));
  }
  function onDeath() {
    if (st.trial || st.region === 'proving') return;   // trials and the tutorial cost nothing
    const P = G.P, L = LAYOUTS[st.region]; let x = P.x, z = P.z, region = st.region;
    if (G.level.groundAt(x, z) < -5 && P.safeX != null) { x = P.safeX; z = P.safeZ; }   // fell: the Shards wait at the edge
    if (L.boss) { const g = BOSSES.find(b => b.region === st.region), V = LAYOUTS[g.from || 'valley'], d = V.gates.find(q => q.id === g.gate); if (d) { const c = toWorld(d.u, d.v), a = toWorld(...d.along), l = Math.hypot(a.x, a.z); x = c.x - a.x / l * 3; z = c.z - a.z / l * 3; region = g.from || 'valley'; } }
    S.drop = S.shards > 0 ? { region, x, z, amt: S.shards } : null; S.shards = 0; save();
  }
  function trial(bossId) {
    const B = BOSSES.find(b => b.id === bossId); if (!B) return;
    const from = st.trial ? st.trial.from : { region: S.rest.region, shrine: S.rest.shrine };
    fade(() => { loadRegion(B.region, 'spawn', { trial: { from, boss: bossId } }); applyStats(true); });
  }
  function onBossDown(e) {
    const L = LAYOUTS[st.region]; st.won = true;
    for (const o of G.enemies.list) if (!o.dead && o !== e) G.enemies.damage(o, 99999, {});   // decoys and summons fall with it
    if (!S.bosses.includes(L.boss)) S.bosses.push(L.boss);
    setTimeout(() => { litArena(L, true); G.hud.toast('A shrine stirs', 'Rest here. The mist behind you is open.', '#ffd27a'); save(); }, 2600);
  }
  function fade(fn) { const f = document.getElementById('fade'); f.classList.add('on'); G.paused = true; setTimeout(() => { fn(); G.snapCam(1); setTimeout(() => { f.classList.remove('on'); G.paused = G.menuOpen ? true : false; }, 60); }, 380); }

  /* ---------------- per frame: prompts, gates, the drop */
  function update(dt) {
    st.t += dt; const P = G.P; let prompt = null, best = 9;
    const offer = (d, p) => { if (d < best && !P.dead) { best = d; prompt = p; } };
    for (const s of st.shrines) { s.t += dt; const d = Math.hypot(P.x - s.x, P.z - s.z), k = s.lit ? 1 : 0.25;
      s.ring.material.opacity += ((d < 3 ? 0.8 : 0.35) * k - s.ring.material.opacity) * Math.min(1, dt * 4); s.ring.rotation.y += dt * 0.3;
      s.light.intensity = s.lit ? 10 + Math.sin(st.t * 9 + s.t) * 1.5 : 2;
      if (s.t > (s.lit ? 0.05 : 0.3) && d < 40) { s.t = 0; fx.P.add({ x: s.x + (Math.random() - 0.5) * 0.4, y: 1.5, z: s.z + (Math.random() - 0.5) * 0.4, vy: 1.2 + Math.random(), life: 0.8, size: s.lit ? 0.45 : 0.25, size1: 0.05, tile: 7, col: s.lit ? '#fff0c0' : '#8a8a9a', col1: s.lit ? '#ffb040' : '#4a4a5a', k: s.lit ? 2.6 : 1, turb: 1 }); }
      if (d < 2.6) offer(d, { key: 'interact', text: s.lit ? 'Rest' : 'Light the shrine', act: () => rest(s) }); }
    const L_ = LAYOUTS[st.region];
    for (const V of st.levers) { V.spin += ((V.done ? 1 : 0) - V.spin) * Math.min(1, dt * 1.2); V.wheel.rotation.z = V.spin * Math.PI * 4; const d = Math.hypot(P.x - V.x, P.z - V.z);
      if (!V.done && d < 2.2 && Math.abs(P.y - V.y) < 1.5) offer(d, { key: 'interact', text: 'Turn the winch', act: () => pull(V) }); }
    for (const D of st.shut) { const door = G.level.doors && G.level.doors[D.id]; if (!door || door.want) continue; const d = Math.hypot(P.x - D.x, P.z - D.z);
      if (d < 2.4) offer(d + 0.5, { key: 'interact', text: D.barred ? 'Barred from the other side' : 'Shut fast. Raised from within', act: () => sfx('hit', 60) }); }
    for (const K of st.links) { const d = Math.hypot(P.x - K.x, P.z - K.z); if (d < 2.6) offer(d, { key: 'interact', text: K.name, act: () => { sfx('blink'); fade(() => loadRegion(K.region, K.at || 'spawn')); } }); }
    if (L_.ambushes) ambushes(L_, P);
    for (const g of st.gates) { g.mat.uniforms.uT.value = st.t; const d = Math.hypot(P.x - g.near.x, P.z - g.near.z);
      if (d < 2.6 && !P.dead) { const B = BOSSES.find(b => b.gate === g.id); prompt = { key: 'interact', text: 'Pass through the mist', act: () => { sfx('blink'); fade(() => loadRegion(B.region, 'spawn')); } }; } }
    if (st.exit) { st.exit.mat.uniforms.uT.value = st.t; st.exit.mat.uniforms.uA.value += ((st.exit.open ? 1 : 0) - st.exit.mat.uniforms.uA.value) * Math.min(1, dt * 2);
      if (st.exit.open && Math.hypot(P.x - st.exit.x, P.z - st.exit.z) < 2.6) prompt = { key: 'interact', text: st.trial ? 'Leave the trial' : 'Leave the arena', act: () => {
        if (st.trial) { const f = st.trial.from; fade(() => loadRegion(f.region, f.shrine ? 'shrine:' + f.shrine : 'spawn')); }
        else { const B = BOSSES.find(b => b.region === st.region); fade(() => loadRegion(B.from || 'valley', 'gate:' + B.gate + ':far')); } } }; }
    if (st.onward) { const o = st.onward, L = LAYOUTS[st.region]; o.open = st.won && !st.trial; o.mat.uniforms.uT.value = st.t; o.mat.uniforms.uA.value += ((o.open ? 1 : 0) - o.mat.uniforms.uA.value) * Math.min(1, dt * 2);
      if (o.open && Math.hypot(P.x - o.x, P.z - o.z) < 2.6 && !P.dead) prompt = { key: 'interact', text: 'Go on to ' + L.onward.name, act: () => { sfx('blink'); fade(() => loadRegion(L.onward.region, 'spawn')); } }; }
    if (st.drop) { const D = st.drop; D.t += dt; D.m.rotation.y += dt; D.m.material.opacity = 0.6 + Math.sin(D.t * 4) * 0.3;
      if (Math.random() < dt * 20) fx.P.add({ x: D.x + (Math.random() - 0.5), y: 0.2, z: D.z + (Math.random() - 0.5), vy: 1.5, life: 1, size: 0.06, tile: 4, col: '#8affc8', k: 3 });
      if (Math.hypot(P.x - D.x, P.z - D.z) < 1.6 && !P.dead) { S.shards += D.amt; G.num(P.x, 2.6, P.z, '+' + D.amt + ' SHARDS', { txt: true, col: '#8affc8' }); sfx('level'); fx.ring(D.x, D.z, { r: 3, col: '#8affc8', k: 2, dur: 0.5 });
        G.level.scene.remove(D.m); S.drop = null; st.drop = null; save(); } }
    if (!prompt && G.extraPrompt) prompt = G.extraPrompt();
    G.prompt = prompt;
    const nextGate = st.gates[0];
    const obj = st.region === 'proving' ? 'Walk the Proving Path.' : L_.grid ? (st.levers.every(v => v.done) ? 'The main gate is open. The inner gate is barred.' : 'The main gate is shut. Find another way in.') : st.trial ? 'Trial: defeat the boss.' : LAYOUTS[st.region].boss ? (st.won ? 'Rest at the shrine, or leave through the mist.' : 'Defeat the boss.') : st.gates.length ? 'A mist gate bars the way. Something waits beyond it.' : 'The valley is clear. The rift gate waits beyond the last arena.';
    if (obj !== st.obj) { st.obj = obj; const el = document.getElementById('obj'); if (el) el.textContent = obj; }
    if (prompt && G.input.interact) prompt.act();
  }

  return { S, save, applyStats, loadRegion, rest, travel, respawn, onDeath, trial, onBossDown, update, fade, get region() { return st.region; }, get trialOn() { return !!st.trial; },
    kill(e) { if (e.sid) st.dead.add(e.sid); if (!st.trial || e.boss) S.shards += Math.round(e.T.xp * (st.trial ? 0 : 1)); if (e.boss && st.boss === e) onBossDown(e); },
    spendShards(n) { if (S.shards < n) return false; S.shards -= n; save(); return true; },
    raise(attr) { S.attrs[attr]++; applyStats(false); save(); },
    setFlasks(hp) { S.flaskHp = hp; applyStats(true); save(); },
    newGame() { const keep = { learned: S.learned, slots: S.slots }; Object.assign(S, newSave()); save(); return keep; },
    litShrines() { return S.lit.map(k => { const [region, id] = k.split(':'), L = LAYOUTS[region], d = L && (L.shrines.find(q => q.id === id) || (id === 'centre' ? { name: L.name } : null)); return d ? { region, id, name: d.name, regionName: L.name } : null; }).filter(Boolean); },
  };
}
export { ATTRS };
