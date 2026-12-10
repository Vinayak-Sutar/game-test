// Riftwalk — isometric ARPG prototype. Boot, the player, encounters, camera and the frame loop.
// Reuses the main game's Knight (actors/knight.js, dressed as the active saved character) and its faceted art kit.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildKnight } from './actors/knight.js';
import { loadRoster, activeChar } from './ui/roster.js';
import { createInput, NSLOT } from './engine/input.js';
import { createPost } from './engine/post.js';
import { audioInit, sfx, setSound, soundOn } from './engine/audio.js';
import { createFX } from './vfx/fx.js';
import { createLevel } from './game/level.js';
import { createEnemies } from './game/enemies.js';
import { createSkills, SKILLS, DEFAULT_SLOTS } from './game/skills.js';
import { createLoot } from './game/loot.js';
import { createHUD } from './ui/hud.js';
import './ui/update.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const TOUCH = matchMedia('(pointer: coarse)').matches;

/* ---------------------------------------------------------------- renderer, scene, lights */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#15141d'); scene.fog = new THREE.FogExp2('#1b1a26', 0.016);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3;
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 400);
scene.add(new THREE.HemisphereLight('#8f98c8', '#2a2018', 1.0));
const moon = new THREE.DirectionalLight('#cdd8ff', 2.0); moon.castShadow = true; scene.add(moon, moon.target);
moon.shadow.mapSize.setScalar(TOUCH ? 1024 : 2048); Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 }); moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04;
const post = createPost(renderer, scene, camera);
let PR = Math.min(devicePixelRatio, TOUCH ? 1.5 : 2), PR_MAX = PR;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(PR); renderer.setSize(w, h, false); post.setSize(w, h, PR); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ---------------------------------------------------------------- systems */
const fx = createFX(scene, camera);
const level = createLevel(scene, fx);
const input = createInput(canvas);
const G = { scene, fx, level, input, time: 0, paused: true, gold: 0, hover: null, cds: {}, cdTot: {},
  stats: { dmg: 1, el: { phys: 0, fire: 0, cold: 0, light: 0, void: 0, holy: 0 }, crit: 0.08, critK: 1.8, regen: 0, cdr: 0, leg: new Set() } };
G.dmgK = el => G.stats.dmg * (1 + (G.stats.el[el] || 0));
window.__G = G;

// the Knight, dressed as the active saved character (from the main game, same device), sword in the right hand and a seal in the left
const knight = buildKnight(); knight.setBaseScale(1.12); G.knight = knight;
scene.add(knight.root, knight.capeMesh, knight.trailMesh, knight.ghostGroup, knight.shadow);
let charName = 'Knight';
try { const ch = activeChar(loadRoster()); charName = ch.name; knight.equip(ch.look); knight.setAppearance(ch.ap);
  const sword = ['tulwar', 'khanda', 'longsword', 'gada'].find(s => (ch.look.hands?.r || []).includes(s) || ch.look.weapon === s) || 'longsword';
  knight.setHands({ r: [sword, 'none'], l: ['emberSeal', 'none'], ri: 0, li: 0 }); } catch (e) { console.warn('character', e); try { knight.setHands({ r: ['longsword', 'none'], l: ['emberSeal', 'none'], ri: 0, li: 0 }); } catch (_) {} }
knight.setSheathed(false, false);
$('#pname').textContent = charName;

const P = { x: level.spawn.x, z: level.spawn.z, vx: 0, vz: 0, yaw: Math.PI * 1.25, hp: 320, maxHp: 320, mana: 120, maxMana: 120, level: 1, xp: 0, xpNext: 60, potions: 4, maxPotions: 4,
  action: null, actionId: null, inv: 0, y: 0, vy: 0, air: false, airT: 0, landT: 0, landV: 0, jumpRun: 0,
  dashN: 2, dashMax: 2, dashK: 0, dashT: 0, dashX: 0, dashZ: 1, castBuf: -1, castBufT: 0, ghost: false, dead: false, hurtT: 0, speed: 0, potT: 0, checkpoint: { x: level.spawn.x, z: level.spawn.z }, combatT: 99 };
G.P = P;
const SLOTS_KEY = 'rw_slots_v1';
G.slots = (() => { try { const s = JSON.parse(localStorage.getItem(SLOTS_KEY)); if (Array.isArray(s) && s.length >= NSLOT && s.every(id => SKILLS[id])) return s.slice(0, NSLOT); } catch (_) {} return DEFAULT_SLOTS.slice(); })();
G.saveSlots = () => { try { localStorage.setItem(SLOTS_KEY, JSON.stringify(G.slots)); } catch (_) {} };

const enemies = createEnemies(G); G.enemies = enemies;
const hud = createHUD(G); G.hud = hud; G.num = hud.num;
const skills = createSkills(G);
const loot = createLoot(G);

/* ---------------------------------------------------------------- player helpers */
G.addMana = n => { P.mana = Math.min(P.maxMana, P.mana + n); };
G.heal = n => { if (n <= 0 || P.dead) return; P.hp = Math.min(P.maxHp, P.hp + n); hud.num(P.x, 2.3, P.z, '+' + n, { heal: true }); };
G.hurtPlayer = (dmg, o = {}) => {
  if (P.dead || P.ghost || P.inv > 0) return;
  if (o.ground && P.y > 0.45) { hud.num(P.x, 2.4, P.z, 'JUMPED', { txt: true, col: '#ffe0a0' }); return; }   // shockwaves along the ground pass under a jump
  dmg = Math.round(dmg * (0.9 + Math.random() * 0.2)); P.hp -= dmg; P.hurtT = 0.35; P.inv = 0.12; P.combatT = 0;
  hud.num(P.x, 2.2, P.z, dmg, { col: '#ff5a4a' }); fx.shake(Math.min(0.45, 0.12 + dmg / 120)); fx.tint('#ff1a10', Math.min(0.35, dmg / 100)); sfx('hurt', 80);
  if (o.kb && o.x != null) { const dx = P.x - o.x, dz = P.z - o.z, l = Math.hypot(dx, dz) || 1; P.vx += dx / l * o.kb; P.vz += dz / l * o.kb; }
  if (P.hp <= 0) die();
};
G.drinkPotion = () => { if (P.dead || P.potions <= 0 || P.hp >= P.maxHp || P.potT > 0) { if (P.potions <= 0) hud.num(P.x, 2.4, P.z, 'NO POTIONS', { txt: true, col: '#ff8a8a' }); return; }
  P.potions--; P.potT = 0.8; sfx('potion'); fx.ring(P.x, P.z, { r: 2.2, col: '#ff4a4a', k: 2, dur: 0.4 });
  fx.every(0.8, (dt, t) => { G.heal(0); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.45 * dt / 0.8); if (Math.random() < 0.7) { const a = Math.random() * 6.28; fx.P.add({ x: P.x + Math.cos(a) * 0.6, y: 0.2, z: P.z + Math.sin(a) * 0.6, vy: 2.5, life: 0.6, size: 0.08, tile: 1, stretch: 0.05, col: '#ff6a6a', k: 3 }); } });
  hud.num(P.x, 2.4, P.z, '+' + Math.round(P.maxHp * 0.45), { heal: true }); };
function die() { P.dead = true; P.hp = 0; P.action = null; fx.shake(0.6); fx.tint('#600000', 0.6); sfx('bigBoom'); setTimeout(() => $('#death').classList.add('on'), 900); }
$('#respawn').onclick = () => { $('#death').classList.remove('on'); P.dead = false; P.hp = P.maxHp; P.mana = P.maxMana; P.potions = P.maxPotions; P.x = P.checkpoint.x; P.z = P.checkpoint.z; P.vx = P.vz = 0; P.y = P.vy = 0; P.air = false; P.dashT = 0; P.dashN = P.dashMax;
  for (const e of enemies.list) if (!e.dead) { e.hp = e.maxHp; if (!e.boss) { e.state = 'sleep'; } else { e.state = 'sleep'; e.intro = false; } } fx.P.flash(P.x, 1, P.z, '#ffd27a', 2.5); fx.pillar(P.x, P.z, { r: 1, h: 10, col: '#ffd27a', dur: 0.8 }); };
function gainXp(n) { P.xp += n; while (P.xp >= P.xpNext) { P.xp -= P.xpNext; P.level++; P.xpNext = Math.round(60 * Math.pow(P.level, 1.55));
  G.stats.dmg += 0.07; P.maxHp += 24; P.maxMana += 8; P.hp = P.maxHp; P.mana = P.maxMana; P.potions = P.maxPotions;
  fx.pillar(P.x, P.z, { r: 1.3, h: 16, col: '#ffd27a', k: 3, dur: 1.2, speed: -1.5 }); fx.ring(P.x, P.z, { r: 6, col: '#ffd27a', k: 3, dur: 0.8 }); fx.circle(P.x, P.z, { r: 3, col: '#ffd27a', k: 2, dur: 1.6, spin: 2, follow: P });
  fx.P.sparks(P.x, 1, P.z, '#ffe8a0', 40, 8, { elo: 0.5, ehi: 1.4, g: 2, life: 1.5 }); fx.light(P.x, 3, P.z, '#ffd27a', 40, 14, 1); sfx('level'); hud.banner('Level ' + P.level, 'Damage, health and mana up'); } }

/* ---------------------------------------------------------------- encounters */
const R = level.rooms, room = id => R.find(r => r.id === id);
const W = level.W;
const ENC = {
  glade: [[['husk', 5], ['skitter', 6]], [['wisp', 2], ['husk', 3]]],
  ruins: [[['brute', 1], ['husk', 4], ['wisp', 2]], [['skitter', 8], ['brute', 1]]],
  hollow: [[['brute', 2], ['wisp', 3], ['husk', 4]], [['skitter', 10], ['husk', 3], ['wisp', 1]]],
};
const roomState = {}; for (const r of R) roomState[r.id] = { wave: -1, active: false, cleared: r.id === 'camp', list: [] };
G.roomAwake = id => roomState[id]?.active;
// sleeping packs along the paths
const PATH_PACKS = [[2, 13, 'husk', 3], [-2, 40, 'skitter', 5], [0, 64, 'husk', 3], [-1, 66, 'wisp', 1], [2, 88, 'husk', 4]];
for (const [u, v, type, n] of PATH_PACKS) { const c = W(u, v); for (let i = 0; i < n; i++) { const a = i / n * 6.28, x = c.x + Math.cos(a) * 1.6, z = c.z + Math.sin(a) * 1.6; if (level.walkable(x, z, 0.4)) enemies.spawn(type, x, z, { sleep: true }); } }
// the boss waits in the arena
const ARENA = room('arena'); enemies.spawn('colossus', ARENA.x, ARENA.z, { sleep: true, room: 'arena', yaw: Math.atan2(level.toward[0], level.toward[1]) });
roomState.arena.active = false;
function spawnWave(r, wave) {
  const st = roomState[r.id]; st.wave = wave; let k = 0;
  for (const [type, n] of ENC[r.id][wave]) for (let i = 0; i < n; i++) {
    let x, z, tries = 0; do { const a = Math.random() * 6.28, d = r.r * (0.35 + Math.random() * 0.55); x = r.x + Math.cos(a) * d; z = r.z + Math.sin(a) * d; tries++; } while ((!level.walkable(x, z, 0.8) || Math.hypot(x - P.x, z - P.z) < 5) && tries < 30);
    const delay = k++ * 0.08; setTimeout(() => { const e = enemies.spawn(type, x, z, { room: r.id, yaw: Math.atan2(P.x - x, P.z - z) }); st.list.push(e); fx.circle(x, z, { r: 1.2, col: '#ff4a2a', k: 1.4, dur: 0.8 }); fx.light(x, 1, z, '#ff4a2a', 6, 5, 0.4); }, delay * 1000);
  }
}
function updEncounters() {
  for (const r of R) { const st = roomState[r.id], d = Math.hypot(P.x - r.x, P.z - r.z);
    if (r.id === 'arena') { if (!st.active && d < r.r - 2) { st.active = true; } continue; }
    if (!ENC[r.id] || st.cleared) continue;
    if (!st.active && d < r.r - 1.5) { st.active = true; spawnWave(r, 0); hud.banner(r.id === 'glade' ? 'The Glade' : r.id === 'ruins' ? 'The Broken Court' : 'The Hollow', 'Enemies approach'); sfx('roar', 500); }
    if (st.active && st.wave >= 0) { const alive = st.list.filter(e => !e.dead).length, pending = st.list.length < ENC[r.id].slice(0, st.wave + 1).flat().reduce((s, x) => s + x[1], 0);
      if (!pending && alive <= 2 && st.wave < ENC[r.id].length - 1) spawnWave(r, st.wave + 1);
      else if (!pending && alive === 0 && st.wave === ENC[r.id].length - 1) { st.cleared = true; P.checkpoint = { x: r.x, z: r.z }; hud.toast('Area cleared', 'The way ahead is open. Progress saved here.', '#9ad07a');
        loot.dropItem(r.x, r.z, Math.random() < 0.35 ? 'legendary' : 'rare'); fx.pillar(r.x, r.z, { r: 1, h: 10, col: '#ffd27a', dur: 1 }); updObjective(); } } }
}
function updObjective() { const next = ['glade', 'ruins', 'hollow'].find(id => !roomState[id].cleared); $('#obj').textContent = next ? 'Clear the ' + (next === 'glade' ? 'glade' : next === 'ruins' ? 'broken court' : 'hollow') + ' and push on.' : boss.dead ? 'Step into the rift gate.' : 'Face what waits in the ruin arena.'; }
let boss = enemies.list.find(e => e.boss), won = false;
G.bossIntro = e => { hud.banner(e.T.name, 'Guardian of the rift'); fx.shake(0.5); sfx('roar'); };
G.onKill = e => {
  gainXp(e.T.xp); loot.onKill(e); if (e.elite) P.potions = Math.min(P.maxPotions, P.potions + 1);
  if (e.boss) { won = true; hud.banner('Victory', 'The Colossus falls'); fx.tint('#ffd27a', 0.3); setTimeout(() => { hud.toast('The rift gate is open', 'Step into it to run the valley again.', '#b47aff'); updObjective(); }, 2500); }
};
updObjective();

/* ---------------------------------------------------------------- aiming */
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.0), hitV = new THREE.Vector3(), ndc = new THREE.Vector2();
const SCR_R = [Math.SQRT1_2, -Math.SQRT1_2], SCR_F = [-Math.SQRT1_2, -Math.SQRT1_2];   // screen right / up on the ground (camera yaw 45°)
const aim = { x: 0, z: 0 };
function updAim() {
  if (!input.touch) { ndc.set(input.mouse.x / innerWidth * 2 - 1, -(input.mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(ground, hitV)) { aim.x = hitV.x; aim.z = hitV.z; }
    // aim at a body's middle: the cursor over an enemy picks it
    G.hover = enemies.nearest(aim.x, aim.z, 1.2); $('#cur').classList.toggle('hot', !!G.hover); if (G.hover) { aim.x = G.hover.x; aim.z = G.hover.z; } }
  else { const t = enemies.nearest(P.x, P.z, 14); if (t) { aim.x = t.x; aim.z = t.z; } else { aim.x = P.x + Math.sin(P.yaw) * 7; aim.z = P.z + Math.cos(P.yaw) * 7; } G.hover = t; }
}
const aimFor = slot => { const a = input.aim[slot]; if (input.touch && a) { const d = 2.5 + a.k * 11; const wx = a.x * SCR_R[0] + a.y * SCR_F[0], wz = a.x * SCR_R[1] + a.y * SCR_F[1]; return { x: P.x + wx * d, z: P.z + wz * d }; } return { x: aim.x, z: aim.z }; };

/* ---------------------------------------------------------------- casting */
function tryCast(slot) {
  const id = G.slots[slot], S = SKILLS[id]; if (!S || P.dead) return false;
  const isMove = id === 'flamerush' || id === 'teleport';
  if (P.action && !(isMove && !P.action.isMove) && !(P.action.channel && P.actionId !== id)) return false;
  if ((G.cds[id] || 0) > 0) return false;
  if (S.cost > P.mana) { if (!P.nomanaT) { hud.num(P.x, 2.4, P.z, 'NOT ENOUGH MANA', { txt: true, col: '#7aa8ff' }); sfx('nomana'); P.nomanaT = 0.8; } return false; }
  if (P.action) endAction();
  const tgt = aimFor(slot), yaw = Math.atan2(tgt.x - P.x, tgt.z - P.z);
  P.mana -= S.cost; if (S.cd) { const cd = S.cd * (1 - Math.min(0.5, G.stats.cdr)); G.cds[id] = cd; G.cdTot[id] = cd; }
  if (!isMove || id === 'teleport') P.yaw = yaw;
  const act = skills.start(id, { aim: tgt, yaw }); act.t = 0; act.slot = slot; act.isMove = isMove; P.action = act; P.actionId = id; P.combatT = 0; hud.flashSlot(slot);
  return true;
}
G.cast = tryCast;
function endAction() { if (P.action && P.action.end) P.action.end(); P.action = null; P.actionId = null; }

/* ---------------------------------------------------------------- camera */
let camDist = TOUCH ? 27 : 30, camT = new THREE.Vector3(P.x, 0, P.z), trauma = 0;
const CAM_YAW = Math.PI / 4, CAM_PITCH = 0.92;
addEventListener('wheel', e => { camDist = clamp(camDist + Math.sign(e.deltaY) * 2, 20, 42); }, { passive: true });
G.snapCam = k => { camT.lerp(new THREE.Vector3(P.x, 0, P.z), k); };
function updCamera(dt) {
  const lead = input.touch ? 0 : 0.12; const lx = (aim.x - P.x) * lead, lz = (aim.z - P.z) * lead, ll = Math.hypot(lx, lz), m = Math.min(1, 2.5 / (ll || 1));
  const want = new THREE.Vector3(P.x + lx * m, 0, P.z + lz * m); camT.lerp(want, 1 - Math.exp(-7 * dt));
  trauma = Math.max(fx.screen.trauma, trauma); fx.screen.trauma = 0; trauma = Math.max(0, trauma - dt * 1.6); const sh = trauma * trauma, t = G.time;
  const sx = (Math.sin(t * 47) + Math.sin(t * 83) * 0.5) * sh * 0.5, sy = (Math.sin(t * 59 + 1) + Math.sin(t * 97) * 0.5) * sh * 0.5;
  camera.position.set(camT.x + Math.sin(CAM_YAW) * Math.cos(CAM_PITCH) * camDist + sx, Math.sin(CAM_PITCH) * camDist + sy, camT.z + Math.cos(CAM_YAW) * Math.cos(CAM_PITCH) * camDist - sx);
  camera.lookAt(camT.x + sx * 0.3, 0.9, camT.z - sx * 0.3);
  moon.position.set(camT.x - 14, 26, camT.z + 9); moon.target.position.set(camT.x, 0, camT.z);
}

/* ---------------------------------------------------------------- player update */
const SPEED = 5.8, wind = new THREE.Vector2(0.6, 0.3), holdT = Array(NSLOT).fill(0);
// dash (Shift): along the WASD direction (the facing when standing still), 2 charges, i-frames, cancels a cast
// jump (Space): the main game's arc (take-off 9.2 m/s, gravity 26 up / 34 down); clears ground shockwaves
const DASH_T = 0.22, DASH_D = 5.4, DASH_RE = 1.25, JUMP_V = 9.2;
const lp = { x: 0, z: 0 };
function updPlayer(dt) {
  P.inv = Math.max(0, P.inv - dt); P.hurtT = Math.max(0, P.hurtT - dt); P.potT = Math.max(0, P.potT - dt); P.nomanaT = Math.max(0, (P.nomanaT || 0) - dt); P.combatT += dt;
  for (const k in G.cds) G.cds[k] = Math.max(0, G.cds[k] - dt);
  // regen
  P.mana = Math.min(P.maxMana, P.mana + (7 + G.stats.regen) * dt); if (P.combatT > 4 && !P.dead) P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.02 * dt);
  if (P.dead) { P.vx *= 0.9; P.vz *= 0.9; return; }
  // casting: held buttons repeat (like holding a skill in other ARPGs); Space and movement skills interrupt
  // touch: a tap or a drag casts on release (a drag aims); holding a quick skill without dragging repeats it
  P.castBufT = Math.max(0, P.castBufT - dt);
  if (P.dashT > 0) { for (let s = 0; s < NSLOT; s++) if (input.pressed[s]) { P.castBuf = s; P.castBufT = 0.35; } }
  else if (P.castBufT > 0 && P.castBuf >= 0) { tryCast(P.castBuf); P.castBuf = -1; P.castBufT = 0; }
  if (!G.paused && P.dashT <= 0) for (let s = 0; s < NSLOT; s++) { const id = G.slots[s], rep = !(SKILLS[id].cd > 0.9); holdT[s] = input.down[s] ? holdT[s] + dt : 0;
    if (!input.touch) { if (input.pressed[s] || input.down[s] && rep) tryCast(s); }
    else if (id === 'cyclone' ? input.pressed[s] : input.released[s] && holdT[s] === 0 && !P.repT?.[s]) tryCast(s);
    else if (input.down[s] && rep && !input.aim[s] && holdT[s] > 0.25) { if (tryCast(s)) (P.repT = P.repT || {})[s] = true; }
    if (input.pressed[s] && P.repT) P.repT[s] = false; }
  if (input.potion) G.drinkPotion();
  // move
  const mv = input.move(); let wx = mv.x * SCR_R[0] + mv.y * SCR_F[0], wz = mv.x * SCR_R[1] + mv.y * SCR_F[1]; const mag = Math.min(1, Math.hypot(mv.x, mv.y));
  // dash charges refill one at a time
  if (P.dashN < P.dashMax) { P.dashK += dt / DASH_RE; if (P.dashK >= 1) { P.dashN++; P.dashK = 0; if (P.dashN === P.dashMax) P.dashK = 0; } } else P.dashK = 0;
  if (input.dash && P.dashN > 0 && P.dashT <= 0) startDash(mag > 0.1 ? wx / Math.hypot(wx, wz) : Math.sin(P.yaw), mag > 0.1 ? wz / Math.hypot(wx, wz) : Math.cos(P.yaw));
  if (input.jump && !P.air && P.dashT <= 0) { if (P.action && P.action.root) endAction();
    P.air = true; P.vy = JUMP_V; P.airT = 0; P.jumpRun = clamp(P.speed / SPEED, 0, 1.5); sfx('jump', 60);
    fx.P.smoke(P.x, 0.1, P.z, '#8a8478', 5, { size: 0.5, life: 0.5 }); }
  if (P.dashT > 0) { updDash(dt); return; }
  const A = P.action; let speedK = 1;
  if (A) { A.t += dt; if (A.root) speedK = 0; else if (A.moveK != null) speedK = A.moveK;
    if (A.channel) { const S = SKILLS[P.actionId]; P.mana -= (S.drain || 0) * dt; if (!input.down[A.slot] || P.mana <= 0) { P.mana = Math.max(0, P.mana); endAction(); } }
    if (A.lunge && A.t < 0.2) { P.x += Math.sin(P.yaw) * A.lunge * dt * (1 - A.t / 0.2); P.z += Math.cos(P.yaw) * A.lunge * dt * (1 - A.t / 0.2); }
    if (A.faceYaw != null) P.yaw = A.faceYaw;
    if (P.action) { P.action.update(dt, A.t); if (P.action && A.t >= A.dur) endAction(); } }
  const tx = wx * SPEED * speedK * mag, tz = wz * SPEED * speedK * mag, acc = 1 - Math.exp(-(P.air ? 5 : mag > 0 ? 16 : 12) * dt);   // less control in the air: the jump keeps its momentum
  P.vx += (tx - P.vx) * acc; P.vz += (tz - P.vz) * acc;
  P.x += P.vx * dt; P.z += P.vz * dt;
  lp.x = P.x; lp.z = P.z; level.push(lp, 0.45); P.x = lp.x; P.z = lp.z;
  P.speed = Math.hypot(P.vx, P.vz);
  updAir(dt);
  // facing: toward the aim while acting, else along the movement
  if (!A || A.channel) { if (P.speed > 0.4 && !(A && A.channel)) P.yaw += angDiff(Math.atan2(P.vx, P.vz), P.yaw) * (1 - Math.exp(-14 * dt)); }
  if (won && Math.hypot(P.x - level.gate.x, P.z - level.gate.z) < 2.2 && !G.ending) { G.ending = true; hud.banner('Run Complete', 'The valley resets'); fx.tint('#b47aff', 0.6); fx.pillar(P.x, P.z, { r: 2, h: 20, col: '#b47aff', dur: 1.5 }); setTimeout(() => location.reload(), 2600); }
}
function startDash(dx, dz) {
  if (P.action) endAction();   // a dash cancels whatever you were casting
  P.dashN--; P.dashT = DASH_T; P.dashX = dx; P.dashZ = dz; P.yaw = Math.atan2(dx, dz); P.inv = Math.max(P.inv, DASH_T + 0.08); P.ghostT = 0;
  if (P.air) P.vy = Math.max(P.vy, 0);
  sfx('dash', 60); knight.afterimage(); fx.P.smoke(P.x, 0.15, P.z, '#9a9080', 7, { size: 0.6, life: 0.55 });
  fx.ring(P.x, P.z, { r: 1.6, col: '#ffe8c0', k: 1.2, dur: 0.25 });
  for (let i = 0; i < 10; i++) fx.P.add({ x: P.x + (Math.random() - 0.5) * 0.6, y: 0.3 + Math.random() * 1.3, z: P.z + (Math.random() - 0.5) * 0.6, vx: -dx * 7, vz: -dz * 7, life: 0.25, size: 0.05, tile: 1, stretch: 0.06, col: '#fff2d8', k: 1.6, drag: 3 });
}
function updDash(dt) {
  const u = 1 - P.dashT / DASH_T, f = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3 * 0.7, v = DASH_D / DASH_T / 0.895 * f;
  P.vx = P.dashX * v; P.vz = P.dashZ * v; P.x += P.vx * dt; P.z += P.vz * dt;
  lp.x = P.x; lp.z = P.z; level.push(lp, 0.45); P.x = lp.x; P.z = lp.z; P.speed = v;
  if (P.air) P.vy = Math.max(P.vy, 0) * 0.9;   // an air dash hangs for a moment
  P.ghostT -= dt; if (P.ghostT <= 0) { knight.afterimage(); P.ghostT = 0.05; }
  if (Math.random() < 0.6 && !P.air) fx.P.smoke(P.x, 0.1, P.z, '#8a8478', 1, { size: 0.4, life: 0.4 });
  P.dashT -= dt; if (P.dashT <= 0) { P.dashT = 0; P.vx = P.dashX * SPEED * 0.85; P.vz = P.dashZ * SPEED * 0.85; }
  updAir(dt);
}
function updAir(dt) {
  P.landT = Math.max(0, P.landT - dt);
  if (!P.air) return;
  P.airT += dt; if (P.dashT <= 0) P.vy -= (P.vy > 0 ? 26 : 34) * dt; P.y += P.vy * dt;
  if (P.y <= 0 && P.vy <= 0) { const impact = -P.vy; P.y = 0; P.vy = 0; P.air = false; P.landT = 0.34; P.landV = impact;
    sfx('land', 60); fx.P.smoke(P.x, 0.1, P.z, '#8a8478', 6, { size: 0.6, life: 0.5 }); fx.ring(P.x, P.z, { r: 1.4, col: '#d8c8a8', k: 0.7, dur: 0.25 }); }
}
function updKnight(dt) {
  const A = P.action;
  knight.root.position.set(P.x, P.y, P.z);
  const atk = A && A.atk ? A.atk(A.t) : null, dash = P.dashT > 0 ? 1 - P.dashT / DASH_T : A && A.dash ? A.dash(A.t) : 0;
  knight.update({ dt, ground: 0, air: P.air ? { vy: P.vy, t: P.airT, h: P.y, run: P.jumpRun, jumped: true } : null, land: P.landT > 0 ? { k: P.landT / 0.34, v: P.landV, moving: Math.min(1, P.speed / SPEED) } : null,
    move: P.air ? 0 : P.speed > 0.3 ? Math.min(1, P.speed / SPEED) : 0, speed: P.air || atk && !atk.upper ? 0 : P.speed, aim: false, aimYaw: P.yaw, yaw: P.yaw, draw: 0, perfect: false,
    dashT: 0, roll: 0, dash, dashRel: 0, throwK: 0, rel: 0, hurt: P.hurtT > 0 ? P.hurtT / 0.35 : 0, atk, lift: 0, trailLife: A && A.trailLife || (A ? 0.2 : undefined), plunge: null, charges: 0,
    trailCol: (A && A.trailCol) || '#fff0d8', elemCol: '#ff8a3d', wind, whip: 0, squash: 0, canFire: false, heightAt: () => 0, mvYaw: Math.atan2(P.vx, P.vz), strafe: null, elev: 0 });
}

/* ---------------------------------------------------------------- loop */
const clock = new THREE.Clock(); let acc = 0, frames = 0;
function frame() {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, clock.getDelta());
  // dynamic resolution
  acc += dt; frames++; if (acc > 2) { const avg = acc / frames; if (avg > 1 / 45 && PR > 0.75) { PR = Math.max(0.75, PR - 0.15); resize(); } else if (avg < 1 / 58 && PR < PR_MAX) { PR = Math.min(PR_MAX, PR + 0.1); resize(); } acc = 0; frames = 0; }
  if (input.book) hud.bookOpen ? hud.closeBook() : hud.openBook();
  if (input.esc && hud.bookOpen) hud.closeBook();
  // hitstop: the world nearly freezes for a few frames on big hits
  let sim = dt; if (fx.screen.stop > 0) { fx.screen.stop -= dt; sim = dt * 0.06; }
  if (!G.paused) {
    G.time += sim;
    updAim(); updPlayer(sim); updEncounters();
    enemies.update(sim); skills.update(sim); loot.update(sim);
  }
  updKnight(G.paused ? 0.0001 : sim);
  level.update(G.paused ? 0 : sim, P.x, P.z);
  fx.update(G.paused ? 0 : sim);
  updCamera(dt);
  hud.update(dt, camera);
  $('#cur').style.transform = `translate(${input.mouse.x}px,${input.mouse.y}px)`;
  post.render(fx.screen, P.dead ? 0.6 : Math.max(0, 0.3 - P.hp / P.maxHp) * 1.5);
  input.endFrame();
}
updCamera(1); frame();

/* ---------------------------------------------------------------- title, sound */
const play = $('#play'); play.disabled = false; play.textContent = 'Enter the Valley';
play.onclick = () => { audioInit(); $('#title').classList.add('gone'); G.paused = false; setTimeout(() => hud.banner('Riftwalk', 'Clear the valley · reach the ruin arena'), 400);
  fx.pillar(P.x, P.z, { r: 1.1, h: 12, col: '#ffd27a', k: 2.5, dur: 1 }); fx.ring(P.x, P.z, { r: 4, col: '#ffd27a', dur: 0.6 }); };
$('#muteBtn').onclick = () => { setSound(!soundOn()); $('#muteBtn').textContent = soundOn() ? 'Sound' : 'Muted'; };
addEventListener('pointerdown', () => audioInit(), { once: true });
