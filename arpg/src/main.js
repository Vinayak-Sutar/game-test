// Riftwalk: an isometric, methodical spellcasting ARPG prototype. Boot, encounters, lock-on, camera and the frame loop.
// The player (movement, stamina, sword, Ward, flasks, casting) lives in game/player.js; the rules of a hit in
// game/combat.js; the three starting spells in game/spells.js. Design: DESIGN.md.
// Reuses the main game's Knight (actors/knight.js, dressed as the active saved character) and its faceted art kit.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildKnight } from './actors/knight.js';
import { loadRoster, activeChar } from './ui/roster.js';
import { createInput, NSPELL } from './engine/input.js';
import { createPost } from './engine/post.js';
import { audioInit, sfx, setSound, soundOn } from './engine/audio.js';
import { createFX } from './vfx/fx.js';
import { createReticle } from './vfx/reticle.js';
import { createEnemies } from './game/enemies.js';
import { createPickups } from './game/pickups.js';
import { createWorld } from './game/world.js';
import { createMenus } from './ui/menus.js';
import { createTutorial } from './game/tutorial.js';
import { BOSSES, REGION_NAMES } from './game/layouts.js';
import { createSpells, SPELLS, SPELL_ORDER } from './game/spells.js';
import { createPlayer } from './game/player.js';
import { createHUD } from './ui/hud.js';
import { updXray } from './render/xray.js';
import { loadTune } from './game/tuning.js';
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
const input = createInput(canvas);
const aim = { x: 0, z: 0 };
const G = { scene, camera, fx, level: null, input, aim, sfx, time: 0, paused: true, hover: null, lock: null, lastTarget: null, lastTargetT: -9, cds: {}, cdTot: {}, stats: { dmg: 1 } };
G.dmgK = () => G.stats.dmg;
G.tune = loadTune(localStorage);   // balance multipliers (the Balance panel)
window.__G = G;

// the Knight, dressed as the active saved character (from the main game, same device), sword in the right hand and a seal in the left
const knight = buildKnight(); knight.setBaseScale(1.12); G.knight = knight;
const meRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f0dcae', transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false }));
meRing.renderOrder = 3; scene.add(meRing);
scene.add(knight.root, knight.capeMesh, knight.trailMesh, knight.ghostGroup, knight.shadow);
let charName = 'Knight';
try { const ch = activeChar(loadRoster()); charName = ch.name; knight.equip(ch.look); knight.setAppearance(ch.ap);
  const sword = ['tulwar', 'khanda', 'longsword', 'gada'].find(s => (ch.look.hands?.r || []).includes(s) || ch.look.weapon === s) || 'longsword';
  knight.setHands({ r: [sword, 'none'], l: ['emberSeal', 'none'], ri: 0, li: 0 }); } catch (e) { console.warn('character', e); try { knight.setHands({ r: ['longsword', 'none'], l: ['emberSeal', 'none'], ri: 0, li: 0 }); } catch (_) {} }
knight.setSheathed(false, false);
$('#pname').textContent = charName;

// spells: the loadout is 12 quick-slots in 3 groups of 4 (saved); learned spells come from the save
const SLOTS_KEY = 'rw_spells_v2', DEFAULT_SLOTS = ['frostbind', 'emberbolt', 'spark', 'ward', ...Array(NSPELL - 4).fill(null)];
G.learned = new Set(SPELL_ORDER);
G.spellSlots = (() => { try { const s = JSON.parse(localStorage.getItem(SLOTS_KEY)); if (Array.isArray(s) && s.length === NSPELL && s.every(id => id === null || SPELLS[id])) return s; } catch (_) {} return DEFAULT_SLOTS.slice(); })();
G.saveSlots = () => { try { localStorage.setItem(SLOTS_KEY, JSON.stringify(G.spellSlots)); } catch (_) {} };

const enemies = createEnemies(G); G.enemies = enemies;
const pickups = createPickups(G); G.pickups = pickups;
const reticle = createReticle(scene); G.reticle = reticle;
const player = createPlayer(G, { x: 0, z: 0 }), P = player.P; G.player = player;
const spells = createSpells(G); G.spells = spells;
const world = createWorld(G); G.worldApi = world;
if (Array.isArray(G.save.learned)) G.learned = new Set(G.save.learned.filter(id => SPELLS[id]));
const hud = createHUD(G); G.hud = hud; G.num = (x, y, z, v, o) => { if (o && o.txt && G.ev) G.ev('text', v); return hud.num(x, y, z, v, o); };
const tut = createTutorial(G);
const menus = createMenus(G); G.openShrine = menus.openShrine;
world.applyStats(true);
world.loadRegion(G.save.started ? G.save.rest.region : 'valley', G.save.started ? 'shrine:' + G.save.rest.shrine : 'spawn', { quiet: true });

/* ---------------------------------------------------------------- death, kills, bosses */
G.die = () => { if (P.dead) return; P.dead = true; P.hp = 0; P.action = null; G.lock = null; fx.shake(0.6); fx.tint('#600000', 0.6); sfx('bigBoom'); world.onDeath();
  $('#deathSub').textContent = world.trialOn ? 'The trial is over.' : G.save.drop ? 'Your Shards lie where you fell.' : ''; setTimeout(() => $('#death').classList.add('on'), 900); };
$('#respawn').onclick = () => { $('#death').classList.remove('on'); world.respawn(); };
G.bossIntro = e => { hud.banner(e.T.name, ''); fx.shake(0.5); sfx('roar'); };
G.onKill = e => {
  world.kill(e); if (e === G.lock) G.lock = null;
  if (e.boss) { hud.banner('Victory', e.T.name + ' falls'); fx.tint('#ffd27a', 0.3); }
};

/* ---------------------------------------------------------------- aim, soft target, lock-on */
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitV = new THREE.Vector3(), ndc = new THREE.Vector2();
function updAim() {
  ground.constant = -camT.y;   // the cursor points at the floor you stand on
  if (!input.touch && !input.pad) { ndc.set(input.mouse.x / innerWidth * 2 - 1, -(input.mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(ground, hitV)) { aim.x = hitV.x; aim.z = hitV.z; }
    G.hover = enemies.nearest(aim.x, aim.z, 3); $('#cur').classList.toggle('hot', !!G.hover); }
  else { const t = G.lock && !G.lock.dead ? G.lock : enemies.nearest(P.x, P.z, 14); G.hover = t;
    const pa = input.pad && input.padAim; if (pa) { const SR = [Math.SQRT1_2, -Math.SQRT1_2], SF = [-Math.SQRT1_2, -Math.SQRT1_2]; aim.x = P.x + (pa.x * SR[0] + pa.y * SF[0]) * 7; aim.z = P.z + (pa.x * SR[1] + pa.y * SF[1]) * 7; }
    else if (t) { aim.x = t.x; aim.z = t.z; } else { aim.x = P.x + Math.sin(P.yaw) * 7; aim.z = P.z + Math.cos(P.yaw) * 7; } }
}
function updLock() {
  const seen = t => t && G.level.los(P.x, P.y + 1.4, P.z, t.x, (t.part ? t.owner.y : t.y || 0) + 1.2, t.z);
  if (input.lock) { if (G.lock) G.lock = null; else { let t = (!input.touch && enemies.nearest(aim.x, aim.z, 5)) || enemies.nearest(P.x, P.z, 14); if (!seen(t)) t = null; if (t) { G.lock = t; sfx('ward', 0); } } }
  if (G.lock && (G.lock.dead || G.lock.hidden || G.lock.untargetable || Math.hypot(G.lock.x - P.x, G.lock.z - P.z) > 22 || (G.time % 0.25 < 0.02 && !seen(G.lock)))) G.lock = null;
  reticle.setLock(G.lock);
}

/* ---------------------------------------------------------------- camera */
let camDist = TOUCH ? 27 : 30, camT = new THREE.Vector3(P.x, 0, P.z), trauma = 0;
const CAM_YAW = Math.PI / 4, CAM_PITCH = 0.92;
addEventListener('wheel', e => { camDist = clamp(camDist + Math.sign(e.deltaY) * 2, 20, 42); }, { passive: true });
G.snapCam = k => { camT.lerp(new THREE.Vector3(P.x, G.level ? G.level.groundAt(P.x, P.z) : 0, P.z), k); };
function updCamera(dt) {
  // lean toward the cursor, or frame the locked foe with you
  const L = G.lock && !G.lock.dead ? G.lock : null, lead = L ? 0.4 : input.touch ? 0 : 0.12, tx = L ? L.x : aim.x, tz = L ? L.z : aim.z;
  const lx = (tx - P.x) * lead, lz = (tz - P.z) * lead, ll = Math.hypot(lx, lz), m = Math.min(1, (L ? 5 : 2.5) / (ll || 1));
  const fy = P.air ? Math.min(camT.y, P.y) : P.y;   // the floor you stand on (a jump doesn't lift the view; a fall lowers it)
  const want = new THREE.Vector3(P.x + lx * m, camT.y, P.z + lz * m); camT.lerp(want, 1 - Math.exp(-7 * dt)); camT.y += (fy - camT.y) * (1 - Math.exp(-5 * dt));
  trauma = Math.max(fx.screen.trauma, trauma); fx.screen.trauma = 0; trauma = Math.max(0, trauma - dt * 1.6); const sh = trauma * trauma, t = G.time;
  const sx = (Math.sin(t * 47) + Math.sin(t * 83) * 0.5) * sh * 0.5, sy = (Math.sin(t * 59 + 1) + Math.sin(t * 97) * 0.5) * sh * 0.5;
  camera.position.set(camT.x + Math.sin(CAM_YAW) * Math.cos(CAM_PITCH) * camDist + sx, camT.y + Math.sin(CAM_PITCH) * camDist + sy, camT.z + Math.cos(CAM_YAW) * Math.cos(CAM_PITCH) * camDist - sx);
  camera.lookAt(camT.x + sx * 0.3, camT.y + 0.9, camT.z - sx * 0.3);
  moon.position.set(camT.x - 14, camT.y + 26, camT.z + 9); moon.target.position.set(camT.x, camT.y, camT.z);
}

/* ---------------------------------------------------------------- the Knight */
const wind = new THREE.Vector2(0.6, 0.3);
function updKnight(dt) {
  const A = P.action;
  knight.root.position.set(P.x, P.y, P.z);
  const atk = player.pose(), dash = P.dashT > 0 ? 1 - P.dashT / player.DASH_T : 0, gFloor = G.level.groundAt(P.x, P.z), gRef = P.air ? gFloor : P.y;
  knight.setSilhouette(!P.dead);   // the knight shows through whatever stands in front of him (foes, pillars)
  { // the knight's ground ring: faint alone, stronger when foes crowd him, so he can always be found in a scrum
    let near = 0; for (const o of G.enemies.list) if (!o.dead && !o.part && Math.hypot(o.x - P.x, o.z - P.z) < 3.5 + o.T.r) near++;
    const want = (near >= 2 ? 0.55 : 0.18) * (P.dead ? 0 : 1); meRing.material.opacity += (want - meRing.material.opacity) * Math.min(1, dt * 6);
    meRing.position.set(P.x, gFloor + 0.035, P.z); }
  knight.update({ dt, ground: gFloor, air: P.air ? { vy: P.vy, t: P.airT, h: P.y - gFloor, run: P.jumpRun, jumped: true } : null, land: P.landT > 0 ? { k: P.landT / 0.34, v: P.landV, moving: Math.min(1, P.speed / player.SPEED) } : null,
    move: P.air ? 0 : P.speed > 0.3 ? Math.min(1, P.speed / player.SPEED) : 0, speed: P.air || atk && !atk.upper ? 0 : P.speed, aim: false, aimYaw: P.yaw, yaw: P.yaw, draw: 0, perfect: false,
    dashT: 0, roll: 0, dash, dashRel: 0, throwK: 0, rel: 0, hurt: P.hurtT > 0 ? P.hurtT / 0.35 : 0, atk, lift: 0, trailLife: A && A.trailLife || (A ? 0.2 : undefined), plunge: null, charges: 0,
    trailCol: (A && A.trailCol) || '#fff0d8', elemCol: '#ff8a3d', wind, whip: 0, squash: 0, canFire: false, heightAt: G.level.flat ? () => 0 : (x, z) => clamp(G.level.groundAt(x, z), gRef - 0.6, gRef + 0.6), mvYaw: Math.atan2(P.vx, P.vz), strafe: null, elev: 0 });
}

/* ---------------------------------------------------------------- loop */
const clock = new THREE.Clock(); let acc = 0, frames = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  // dynamic resolution
  acc += dt; frames++; if (acc > 2) { const avg = acc / frames; if (avg > 1 / 45 && PR > 0.75) { PR = Math.max(0.75, PR - 0.15); resize(); } else if (avg < 1 / 58 && PR < PR_MAX) { PR = Math.min(PR_MAX, PR + 0.1); resize(); } acc = 0; frames = 0; }
  input.poll();
  if (input.book && !G.menuOpen) hud.bookOpen ? hud.closeBook() : hud.openBook();
  if (input.esc) { if (hud.bookOpen) hud.closeBook(); else if (menus.shrineOpen) menus.closeShrine(); else if (menus.tuneOpen) menus.closeTune(); }
  // hitstop: the world nearly freezes for a few frames on big hits
  let sim = dt; if (fx.screen.stop > 0) { fx.screen.stop -= dt; sim = dt * 0.06; }
  if (!G.paused) {
    G.time += sim;
    updAim(); updLock(); player.update(sim); world.update(sim); tut.update(sim);
    enemies.update(sim); pickups.update(sim); spells.update(sim);
    const gate = G.level.gate; if (gate && G.world.won && Math.hypot(P.x - gate.x, P.z - gate.z) < 2.2 && !G.ending) { G.ending = true; hud.banner('Run Complete', 'Back to the camp'); fx.tint('#b47aff', 0.6); fx.pillar(P.x, P.z, { r: 2, h: 20, col: '#b47aff', dur: 1.5 }); setTimeout(() => { G.ending = false; world.travel('valley', 'camp'); }, 2600); }
  }
  reticle.update(G.paused ? 0 : sim);
  updKnight(G.paused ? 0.0001 : sim);
  G.level.update(G.paused ? 0 : sim, P.x, P.z);
  fx.update(G.paused ? 0 : sim);
  updCamera(dt);
  hud.update(dt, camera);
  $('#cur').style.transform = `translate(${input.mouse.x}px,${input.mouse.y}px)`;
  updXray(renderer, camera, P.x, P.y, P.z, !G.level.flat && !P.dead, false, 2.8);
  post.render(fx.screen, P.dead ? 0.6 : Math.max(0, 0.3 - P.hp / P.maxHp) * 1.5);
  input.endFrame();
}
updCamera(1); frame();

/* ---------------------------------------------------------------- title, sound */
const titleEl = $('#title');
function begin(fn) { audioInit(); titleEl.classList.add('gone'); fn && fn(); G.paused = false; }
$('#tContinue').hidden = !G.save.started;
$('#tContinue').onclick = () => begin(() => hud.banner('Riftwalk', 'Read · Bind · Burn · Break'));
$('#tNew').onclick = () => { if (G.save.started && !confirm('Start a new game? Your level, Shards and lit shrines are lost (your spells and keys stay).')) return;
  begin(() => { world.newGame(); world.applyStats(true); tut.begin(); world.fade(() => world.loadRegion('proving', 'spawn')); }); };
$('#tTut').onclick = () => begin(() => { tut.begin(); world.fade(() => world.loadRegion('proving', 'spawn')); });
$('#tSkip').onclick = () => begin(() => { G.save.tutorial = true; world.save(); if (!G.save.started) world.fade(() => world.loadRegion('valley', 'spawn')); });
$('#tTrials').onclick = () => { const L = $('#tTrialList'); L.hidden = !L.hidden; };
$('#tTrialList').innerHTML = Object.keys(REGION_NAMES).map(r => `<div class="rgrp">${REGION_NAMES[r]}</div>` + BOSSES.filter(b => b.from === r).map(b => `<button class="btn" data-b="${b.id}">${b.name}</button>`).join('')).join('');
$('#tTrialList').querySelectorAll('[data-b]').forEach(b => (b.onclick = () => begin(() => world.trial(b.dataset.b))));
$('#tKeys').onclick = () => menus.openKeys(); $('#keysBtn').onclick = () => menus.openKeys(); $('#tuneBtn').onclick = () => menus.openTune();
$('#play').hidden = true;
$('#muteBtn').onclick = () => { setSound(!soundOn()); $('#muteBtn').textContent = soundOn() ? 'Sound' : 'Muted'; };
addEventListener('pointerdown', () => audioInit(), { once: true });
window.__ready = true;
