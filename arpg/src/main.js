// Riftwalk: an isometric, methodical spellcasting ARPG prototype. Boot, encounters, lock-on, camera and the frame loop.
// The player (movement, stamina, sword, Ward, flasks, casting) lives in game/player.js; the rules of a hit in
// game/combat.js; the three starting spells in game/spells.js. Design: DESIGN.md.
// Reuses the main game's Knight (actors/knight.js, dressed as the active saved character) and its faceted art kit.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildKnight } from './actors/knight.js';
import { loadRoster, activeChar } from './ui/roster.js';
import { createInput } from './engine/input.js';
import { createPost } from './engine/post.js';
import { audioInit, sfx, setSound, soundOn } from './engine/audio.js';
import { createFX } from './vfx/fx.js';
import { createReticle } from './vfx/reticle.js';
import { createLevel } from './game/level.js';
import { createEnemies } from './game/enemies.js';
import { createSpells, SPELLS, SPELL_ORDER } from './game/spells.js';
import { createPlayer } from './game/player.js';
import { createHUD } from './ui/hud.js';
import './ui/update.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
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
const aim = { x: 0, z: 0 };
const G = { scene, camera, fx, level, input, aim, time: 0, paused: true, hover: null, lock: null, lastTarget: null, lastTargetT: -9, cds: {}, cdTot: {}, stats: { dmg: 1 } };
G.dmgK = () => G.stats.dmg;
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

// spells: three learned to start with; four quick-slots (RMB, 1, 2, 3), saved
const SLOTS_KEY = 'rw_spells_v1';
G.learned = new Set(SPELL_ORDER);
G.spellSlots = (() => { try { const s = JSON.parse(localStorage.getItem(SLOTS_KEY)); if (Array.isArray(s) && s.length === 4 && s.every(id => id === null || SPELLS[id] && G.learned.has(id))) return s; } catch (_) {} return ['frostbind', 'emberbolt', 'spark', null]; })();
G.saveSlots = () => { try { localStorage.setItem(SLOTS_KEY, JSON.stringify(G.spellSlots)); } catch (_) {} };

const enemies = createEnemies(G); G.enemies = enemies;
const reticle = createReticle(scene); G.reticle = reticle;
const player = createPlayer(G, level.spawn), P = player.P;
const spells = createSpells(G); G.spells = spells;
const hud = createHUD(G); G.hud = hud; G.num = hud.num;

/* ---------------------------------------------------------------- death, levels */
G.die = () => { P.dead = true; P.hp = 0; P.action = null; G.lock = null; fx.shake(0.6); fx.tint('#600000', 0.6); sfx('bigBoom'); setTimeout(() => $('#death').classList.add('on'), 900); };
$('#respawn').onclick = () => { $('#death').classList.remove('on'); player.respawn(); enemies.resetAll(); for (const id in roomState) if (!roomState[id].cleared) roomState[id].warned = false;
  fx.P.flash(P.x, 1, P.z, '#ffd27a', 2.5); fx.pillar(P.x, P.z, { r: 1, h: 10, col: '#ffd27a', dur: 0.8 }); };
function gainXp(n) { P.xp += n; while (P.xp >= P.xpNext) { P.xp -= P.xpNext; P.level++; P.xpNext = Math.round(60 * Math.pow(P.level, 1.55));
  G.stats.dmg += 0.04; P.maxHp += 10; P.maxMana += 4; P.hp = P.maxHp;
  fx.pillar(P.x, P.z, { r: 1.3, h: 16, col: '#ffd27a', k: 3, dur: 1.2, speed: -1.5 }); fx.ring(P.x, P.z, { r: 6, col: '#ffd27a', k: 3, dur: 0.8 });
  fx.P.sparks(P.x, 1, P.z, '#ffe8a0', 40, 8, { elo: 0.5, ehi: 1.4, g: 2, life: 1.5 }); fx.light(P.x, 3, P.z, '#ffd27a', 40, 14, 1); sfx('level'); hud.banner('Level ' + P.level, 'Health and damage up'); } }

/* ---------------------------------------------------------------- encounters: hand-placed, asleep until you come close */
const R = level.rooms, room = id => R.find(r => r.id === id), W = level.W;
// [type, du, dv] around each room's centre (valley coordinates)
const PACKS = {
  glade: [['husk', -2, 2], ['husk', 2, 3], ['husk', 0, -1], ['wisp', 1, 7]],
  ruins: [['shield', 0, -1], ['husk', -3, 1], ['husk', 3, 1]],
  hollow: [['brute', 0, 1], ['wisp', -4, 6], ['skitter', 3, -3], ['skitter', 4, -2], ['skitter', 3, -1], ['skitter', 5, -3]],
};
const roomState = {}; for (const r of R) roomState[r.id] = { cleared: r.id === 'camp', list: [], warned: false };
let prev = room('camp');
for (const id of ['glade', 'ruins', 'hollow']) { const r = room(id), face = Math.atan2(prev.x - r.x, prev.z - r.z);
  for (const [type, du, dv] of PACKS[id]) { const p = W(r.u + du, r.v + dv); if (level.walkable(p.x, p.z, 0.6)) roomState[id].list.push(enemies.spawn(type, p.x, p.z, { sleep: true, room: id, pack: id, yaw: face })); }
  prev = r; }
// smaller packs along the paths
const PATH_PACKS = [[2, 13, [['husk', 0, 0], ['husk', 1.4, 0.6]]], [-2, 40, [['skitter', 0, 0], ['skitter', 1, 0.8], ['skitter', -1, 0.6]]], [0, 64, [['husk', 0, 0], ['wisp', -1, 3]]], [2, 88, [['shield', 0, 0], ['husk', 1.8, -1]]]];
PATH_PACKS.forEach(([u, v, list], i) => { for (const [type, du, dv] of list) { const p = W(u + du, v + dv); if (level.walkable(p.x, p.z, 0.5)) enemies.spawn(type, p.x, p.z, { sleep: true, pack: 'path' + i, yaw: Math.atan2(-level.toward[0], -level.toward[1]) }); } });
// the boss waits in the arena
const ARENA = room('arena'); enemies.spawn('colossus', ARENA.x, ARENA.z, { sleep: true, room: 'arena', yaw: Math.atan2(level.toward[0], level.toward[1]) });
const NAMES = { glade: 'The Glade', ruins: 'The Broken Court', hollow: 'The Hollow' };
function updEncounters() {
  for (const id of ['glade', 'ruins', 'hollow']) { const st = roomState[id], r = room(id); if (st.cleared) continue;
    const awake = st.list.some(e => !e.dead && e.state !== 'sleep');
    if (awake && !st.warned) { st.warned = true; hud.banner(NAMES[id], 'Read them. Answer them.'); }
    if (st.list.every(e => e.dead)) { st.cleared = true; P.checkpoint = { x: r.x, z: r.z }; P.flask.hp = P.flask.hpMax; P.flask.mp = P.flask.mpMax;
      hud.toast(NAMES[id] + ' is quiet', 'Rest point set here. Flasks refilled.', '#9ad07a'); fx.pillar(r.x, r.z, { r: 1, h: 10, col: '#ffd27a', dur: 1 }); sfx('level'); updObjective(); } }
}
function updObjective() { const next = ['glade', 'ruins', 'hollow'].find(id => !roomState[id].cleared); $('#obj').textContent = next ? 'Clear ' + NAMES[next].toLowerCase() + '.' : boss.dead ? 'Step into the rift gate.' : 'Face what waits in the ruin arena.'; }
const boss = enemies.list.find(e => e.boss); let won = false;
G.bossIntro = e => { hud.banner(e.T.name, 'Guardian of the rift'); fx.shake(0.5); sfx('roar'); };
G.onKill = e => {
  gainXp(e.T.xp); if (e === G.lock) G.lock = null;
  if (e.elite) { P.flask.hp = Math.min(P.flask.hpMax, P.flask.hp + 1); hud.num(e.x, 3, e.z, '+1 HEALING FLASK', { txt: true, col: '#ff9a8a' }); }
  if (e.boss) { won = true; hud.banner('Victory', 'The Colossus falls'); fx.tint('#ffd27a', 0.3); setTimeout(() => { hud.toast('The rift gate is open', 'Step into it to run the valley again.', '#b47aff'); updObjective(); }, 2500); }
};
updObjective();

/* ---------------------------------------------------------------- aim, soft target, lock-on */
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitV = new THREE.Vector3(), ndc = new THREE.Vector2();
function updAim() {
  if (!input.touch) { ndc.set(input.mouse.x / innerWidth * 2 - 1, -(input.mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(ground, hitV)) { aim.x = hitV.x; aim.z = hitV.z; }
    G.hover = enemies.nearest(aim.x, aim.z, 3); $('#cur').classList.toggle('hot', !!G.hover); }
  else { const t = G.lock && !G.lock.dead ? G.lock : enemies.nearest(P.x, P.z, 14); if (t) { aim.x = t.x; aim.z = t.z; } else { aim.x = P.x + Math.sin(P.yaw) * 7; aim.z = P.z + Math.cos(P.yaw) * 7; } G.hover = t; }
}
function updLock() {
  if (input.lock) { if (G.lock) G.lock = null; else { const t = (!input.touch && enemies.nearest(aim.x, aim.z, 5)) || enemies.nearest(P.x, P.z, 14); if (t) { G.lock = t; sfx('ward', 0); } } }
  if (G.lock && (G.lock.dead || Math.hypot(G.lock.x - P.x, G.lock.z - P.z) > 22)) G.lock = null;
  reticle.setLock(G.lock);
}

/* ---------------------------------------------------------------- camera */
let camDist = TOUCH ? 27 : 30, camT = new THREE.Vector3(P.x, 0, P.z), trauma = 0;
const CAM_YAW = Math.PI / 4, CAM_PITCH = 0.92;
addEventListener('wheel', e => { camDist = clamp(camDist + Math.sign(e.deltaY) * 2, 20, 42); }, { passive: true });
G.snapCam = k => { camT.lerp(new THREE.Vector3(P.x, 0, P.z), k); };
function updCamera(dt) {
  // lean toward the cursor, or frame the locked foe with you
  const L = G.lock && !G.lock.dead ? G.lock : null, lead = L ? 0.4 : input.touch ? 0 : 0.12, tx = L ? L.x : aim.x, tz = L ? L.z : aim.z;
  const lx = (tx - P.x) * lead, lz = (tz - P.z) * lead, ll = Math.hypot(lx, lz), m = Math.min(1, (L ? 5 : 2.5) / (ll || 1));
  const want = new THREE.Vector3(P.x + lx * m, 0, P.z + lz * m); camT.lerp(want, 1 - Math.exp(-7 * dt));
  trauma = Math.max(fx.screen.trauma, trauma); fx.screen.trauma = 0; trauma = Math.max(0, trauma - dt * 1.6); const sh = trauma * trauma, t = G.time;
  const sx = (Math.sin(t * 47) + Math.sin(t * 83) * 0.5) * sh * 0.5, sy = (Math.sin(t * 59 + 1) + Math.sin(t * 97) * 0.5) * sh * 0.5;
  camera.position.set(camT.x + Math.sin(CAM_YAW) * Math.cos(CAM_PITCH) * camDist + sx, Math.sin(CAM_PITCH) * camDist + sy, camT.z + Math.cos(CAM_YAW) * Math.cos(CAM_PITCH) * camDist - sx);
  camera.lookAt(camT.x + sx * 0.3, 0.9, camT.z - sx * 0.3);
  moon.position.set(camT.x - 14, 26, camT.z + 9); moon.target.position.set(camT.x, 0, camT.z);
}

/* ---------------------------------------------------------------- the Knight */
const wind = new THREE.Vector2(0.6, 0.3);
function updKnight(dt) {
  const A = P.action;
  knight.root.position.set(P.x, P.y, P.z);
  const atk = player.pose(), dash = P.dashT > 0 ? 1 - P.dashT / player.DASH_T : 0;
  knight.update({ dt, ground: 0, air: P.air ? { vy: P.vy, t: P.airT, h: P.y, run: P.jumpRun, jumped: true } : null, land: P.landT > 0 ? { k: P.landT / 0.34, v: P.landV, moving: Math.min(1, P.speed / player.SPEED) } : null,
    move: P.air ? 0 : P.speed > 0.3 ? Math.min(1, P.speed / player.SPEED) : 0, speed: P.air || atk && !atk.upper ? 0 : P.speed, aim: false, aimYaw: P.yaw, yaw: P.yaw, draw: 0, perfect: false,
    dashT: 0, roll: 0, dash, dashRel: 0, throwK: 0, rel: 0, hurt: P.hurtT > 0 ? P.hurtT / 0.35 : 0, atk, lift: 0, trailLife: A && A.trailLife || (A ? 0.2 : undefined), plunge: null, charges: 0,
    trailCol: (A && A.trailCol) || '#fff0d8', elemCol: '#ff8a3d', wind, whip: 0, squash: 0, canFire: false, heightAt: () => 0, mvYaw: Math.atan2(P.vx, P.vz), strafe: null, elev: 0 });
}

/* ---------------------------------------------------------------- loop */
const clock = new THREE.Clock(); let acc = 0, frames = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  // dynamic resolution
  acc += dt; frames++; if (acc > 2) { const avg = acc / frames; if (avg > 1 / 45 && PR > 0.75) { PR = Math.max(0.75, PR - 0.15); resize(); } else if (avg < 1 / 58 && PR < PR_MAX) { PR = Math.min(PR_MAX, PR + 0.1); resize(); } acc = 0; frames = 0; }
  if (input.book) hud.bookOpen ? hud.closeBook() : hud.openBook();
  if (input.esc && hud.bookOpen) hud.closeBook();
  // hitstop: the world nearly freezes for a few frames on big hits
  let sim = dt; if (fx.screen.stop > 0) { fx.screen.stop -= dt; sim = dt * 0.06; }
  if (!G.paused) {
    G.time += sim;
    updAim(); updLock(); player.update(sim); updEncounters();
    enemies.update(sim); spells.update(sim);
    if (won && Math.hypot(P.x - level.gate.x, P.z - level.gate.z) < 2.2 && !G.ending) { G.ending = true; hud.banner('Run Complete', 'The valley resets'); fx.tint('#b47aff', 0.6); fx.pillar(P.x, P.z, { r: 2, h: 20, col: '#b47aff', dur: 1.5 }); setTimeout(() => location.reload(), 2600); }
  }
  reticle.update(G.paused ? 0 : sim);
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
play.onclick = () => { audioInit(); $('#title').classList.add('gone'); G.paused = false; setTimeout(() => hud.banner('Riftwalk', 'Bind · Burn · Break'), 400);
  fx.pillar(P.x, P.z, { r: 1.1, h: 12, col: '#ffd27a', k: 2.5, dur: 1 }); fx.ring(P.x, P.z, { r: 4, col: '#ffd27a', dur: 0.6 }); };
$('#muteBtn').onclick = () => { setSound(!soundOn()); $('#muteBtn').textContent = soundOn() ? 'Sound' : 'Muted'; };
addEventListener('pointerdown', () => audioInit(), { once: true });
