// The Game — 3D systems sandbox. Boot, world build, loop, camera, lighting, quality, UI wiring.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, damp, rng, store, angDiff } from './core/util.js';
import { createInput } from './core/input.js';
import { createKeys } from './core/keys.js';
import { audioInit, sfx, setSound } from './core/audio.js';
import { createWorld } from './logic/world.js';
import { WORLD_N, ISLAND, ZONES, PATHS, PONDS, PROPS, CHEM_LAYOUT, PUZZLES } from './sandbox/island.js';
import { createPuzzles } from './sandbox/puzzles.js';
import { BIOMES } from './render/biomes.js';
import { setAniso } from './assets/registry.js';
import { buildFacetTerrain, buildFacetFlora } from './render/doorart.js';
import { updXray } from './render/xray.js';
import { initCreator } from './ui/creator.js';
import { createAimAssist } from './core/aimassist.js';
import { buildWater } from './render/water.js';
import { buildGrass, FOLIAGE_U } from './render/foliage.js';
import { buildSky } from './render/sky.js';
import { makeProp } from './render/props.js';
import { buildParticles } from './render/particles.js';
import { buildPost } from './render/post.js';
import { buildKnight, ELEM } from './actors/knight.js';
import { createPlayer } from './actors/player.js';
import { BOW, BOW_DEFAULTS } from './actors/archery.js';
import { createFX, createTelegraphs, createChargeRing } from './actors/fx.js';
import { createVFX } from './actors/vfx.js';
import { createTells } from './actors/tells.js';
import { createSkills, ABILITIES } from './actors/skills.js';
import { createSkillBar } from './ui/skillbar.js';
import { createWheel } from './ui/wheel.js';
import { createGrimoire } from './ui/grimoire.js';
import { createKeymap } from './ui/keymap.js';
import { ITEMS as GEAR_ITEMS } from './logic/gear.js';
import * as BRAIN from './logic/bossbrain.js';
import { createEnemies, ENEMY_TYPES } from './actors/enemies.js';
import { createBosses } from './actors/bosses.js';
import { createElemental } from './actors/elemental.js';
import { createChemWorld } from './actors/chemworld.js';
import { createTools } from './actors/tools.js';
import { createToolRing } from './ui/toolring.js';
import { TOOL_ORDER, createFlick } from './logic/tools.js';
import { buildDevPanel } from './ui/devpanel.js';
import { buildMap } from './ui/map.js';
import './ui/fullscreen.js';
import './ui/update.js';

const $ = s => document.querySelector(s);
// Telephoto 3/4 camera: narrow FOV from far away reads like a diorama (near-orthographic).
const ELEV_MAX = 1.52, ELEV_MIN = -1.25;   // ~87 degrees up (steep lobs land a few metres ahead) · ~72 degrees down (right by your feet)
const elevFromStick = up => up > 0.12 ? (up - 0.12) / 0.8 * ELEV_MAX : up < -0.12 ? (up + 0.12) / 0.8 * -ELEV_MIN : 0;
const DEFAULTS = { enemyHpK: 1, bowPC: 'release', touchLook: 1, lookMouse: 1, lookPad: 1, drawLook: 1, aimAssist: true, bowTap: BOW_DEFAULTS.tap, bowFull: BOW_DEFAULTS.full, bowPerfect: BOW_DEFAULTS.perfect, bowGrav: BOW_DEFAULTS.grav, bowDrag: BOW_DEFAULTS.drag, bowImpact: BOW_DEFAULTS.impact, bowSpeedDmg: true, bowAssistComp: true, camMode: 'iso', occlusion: 'silhouette', drawZoom: -0.12, arcPreview: 'full', pathMode: 'faint', biome: 'hollow', exposure: 1, bloomMul: 1, satMul: 1, fogMul: 1, sunOverride: false, sunAz: 0.85, sunEl: 0.92, wind: 1, pitch: 50, fov: 24, dist: 30, yaw: 45, timeScale: 1, god: false, ghost: false, quality: 'auto', sound: true, chargeLoop: false };
const ST = store('tg_settings_v2', DEFAULTS), S = ST.data;
if (!S.mig4) { S.bowPC = 'release'; S.mig4 = true; ST.save(); }   // the mouse bow is right-click only again (hold to draw, release / tap to shoot)
if (!S.mig3) { S.chargeLoop = false; S.mig3 = true; ST.save(); }   // arrows are unlimited by default again (like the original)
if (!S.biome || !BIOMES[S.biome]) S.biome = 'hollow';   // a stale saved biome falls back to the default
const TIERS = {
  high: { pr: 2, shadow: 2048, grass: 1, post: true, fxaa: true },
  med: { pr: 1.5, shadow: 1024, grass: 0.55, post: true, fxaa: false },
  low: { pr: 1, shadow: 1024, grass: 0.25, post: false, fxaa: false },
};
const TIER_ORDER = ['low', 'med', 'high'];

/* ---------- renderer / scene ---------- */
const app = $('#app'), canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(S.fov, 16 / 9, 0.5, 1400);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
scene.fog = new THREE.FogExp2('#cfdff0', 0.01);
const hemi = new THREE.HemisphereLight('#bcd8ff', '#6b5a3c', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', 3); sun.castShadow = true; scene.add(sun, sun.target);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 160 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
const sunDir = new THREE.Vector3();
const post = buildPost(renderer, scene, camera);

/* ---------- world ---------- */
const world = createWorld({ N: WORLD_N, island: ISLAND, zones: ZONES, paths: PATHS, ponds: PONDS });
const G = { world, scene, colliders: [], dummies: [], fires: [], arenaPillars: [], dark: 0, wind: new THREE.Vector2(0.8, 0.35), now: () => performance.now() / 1000 };
const particles = buildParticles(); scene.add(particles.group); G.particles = particles;
const sky = buildSky(); scene.add(sky);
const water = buildWater(world); scene.add(water);
for (const p of PROPS) {
  const o = makeProp(p, world); scene.add(o.obj);
  if (o.collider) { const col = { ...o.collider, h: p.k === 'pillar' ? 6 : p.k === 'tent' ? 3 : 2.4 }; G.colliders.push(col); if (p.k === 'pillar' && p.tall) G.arenaPillars.push({ obj: o.obj, col, broken: false }); }
  if (o.fire) { o.fire.lit = true; G.fires.push(o.fire); }
  if (o.dummy) G.dummies.push(o.dummy);
}
// Tree, rock and fern placement (deterministic).
const nearZoneCore = (x, z, pad = 0) => ZONES.some(zn => Math.hypot(x - zn.x, z - zn.z) < zn.r - 1 + pad);
const treeSpots = [], rockSpots = [];
{
  const r = rng(42);
  for (let t = 0; t < 6000 && treeSpots.length < 190; t++) {
    const x = 4 + r() * (WORLD_N - 8), z = 4 + r() * (WORLD_N - 8);
    if (world.isVoid(x, z) || world.heightAt(x, z) < 1 || nearZoneCore(x, z, 1)) continue;
    const s = world.splatAt(x, z); if (s[0] < 0.55 || s[1] > 0.25) continue;
    if (PONDS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 2)) continue;
    if (treeSpots.some(q => Math.hypot(q.x - x, q.z - z) < 3.4) || G.colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 1.5)) continue;
    const nearMonument = ['arena', 'plaza'].some(id => { const zn = ZONES.find(q => q.id === id); return Math.hypot(x - zn.x, z - zn.z) < zn.r + 16; });
    const roll = r(), type = nearMonument && roll < 0.65 ? 'cypress' : roll < 0.25 ? 'olive' : roll < 0.38 ? 'cypress' : 'oak';
    treeSpots.push({ x, z, type, scale: 0.8 + r() * 0.45 });
  }
  for (const t of treeSpots) { G.colliders.push({ x: t.x, z: t.z, r: 0.45, h: 5, tree: true }); const n = Math.floor(r() * 3); for (let i = 0; i < n; i++) { const a = r() * 6.28, d = 1 + r() * 1.6, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (!world.isVoid(x, z) && !world.waterAt(x, z)) { r(); r(); r(); } } }   // (fern spots were here: the draws keep the seeded layout identical)
  for (let t = 0; t < 4000 && rockSpots.length < 55; t++) {
    const x = 3 + r() * (WORLD_N - 6), z = 3 + r() * (WORLD_N - 6);
    if (world.isVoid(x, z) || world.heightAt(x, z) < 0.8 || nearZoneCore(x, z, -2) || world.waterAt(x, z)) continue;
    const s = world.splatAt(x, z); if (s[1] > 0.45 && r() < 0.85) continue;
    if (s[2] < 0.15 && r() < 0.55) continue;
    if (rockSpots.some(q => Math.hypot(q.x - x, q.z - z) < 3) || G.colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 1)) continue;
    const sc = 0.45 + r() * r() * 1.6; rockSpots.push({ x, y: world.heightAt(x, z) - 0.18 * sc, z, ry: r() * 6.28, tilt: (r() - 0.5) * 0.3, scale: sc, sy: 0.8 + r() * 0.5, v: Math.floor(r() * 6) });
    if (sc > 0.8) G.colliders.push({ x, z, r: 0.95 * sc, h: 1.4 * sc });
  }
}
const grassAvoid = (x, z) => G.colliders.some(c => !c.tree && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 0.25) ** 2);

const knight = buildKnight(); knight.setBaseScale(1.12); scene.add(knight.root, knight.capeMesh, knight.trailMesh, knight.ghostGroup, knight.shadow);
const player = createPlayer(Object.assign(G, {
  knight,
  hitstop: t => { hitstopT = Math.max(hitstopT, t); },
  shake: a => { trauma = Math.min(1, trauma + a); },
  num: (x, y, z, n, crit, col) => damageNumber(x, y, z, n, crit, col),
  flash: (x, y, z, col, intensity, dur) => flashes.push({ x, y, z, col: new THREE.Color(col), i: intensity, t: dur, max: dur }),
  trail: () => {},
}));
const P = player.P;
G.camera = camera; G.fx = createFX(scene, particles); G.vfx = createVFX(scene, particles, camera, world); G.tele = createTelegraphs(scene); G.tele.clear = () => S.warnings === 'clear'; G.warnMode = () => S.warnings || 'subtle'; G.tells = createTells(G); G.chargeRing = createChargeRing(scene); G.enemies = createEnemies(G); G.bosses = createBosses(G);
G.player = player; G.chemWorld = createChemWorld(G, CHEM_LAYOUT);
G.elemental = createElemental(G);
G.tools = createTools(G);
G.puzzles = createPuzzles(G, G.chemWorld, PUZZLES);
// weapon skills (actors/skills.js) + their slots UI (ui/skillbar.js)
G.skills = createSkills(G, player); G.skillCdK = () => (S.skillNoCd ? 0.04 : 1);
let pendingSkill = null, padSkill = false, padSpell = false; const skPrev = [];
// what started the running cast (for hold-to-charge / channel spells): a key, a pad button, or nothing (tap, click, touch)
let skHold = null;
// the ability wheel (ui/wheel.js): who is flicking it ('kb' | 'pad' | 'touch'), where it opened, the last pick (tap = recast)
const wflick = createFlick({ n: 8, showAfter: 0.06 }); let wheelSrc = null, wheelO = [0, 0], lastWheel = -1, pendingWheel = null, lbT = 0, lbUsed = false;
let skillbar = null;   // built once input exists (below)
// full-screen flash (an overlay, every quality tier) + a chromatic pulse (post grade, when post is on)
const fxFlash = document.createElement('div'); fxFlash.id = 'fxFlash'; $('#c').after(fxFlash);
let flA = 0, flT = 0, flD = 1, abA = 0;
G.screenFx = (col, a, dur, ab = 0) => { if (a >= flA * (flT / flD)) { const h = '#' + new THREE.Color(col).getHexString(); fxFlash.style.background = `radial-gradient(ellipse at 50% 55%, ${h}40 0%, ${h}00 38%, ${h}b0 125%)`; flA = a; flT = flD = dur; } abA = Math.max(abA, ab); };
// tool ring (logic/tools.js flick maths, ui/toolring.js): toolSrc = who is flicking ('kb' | 'pad' | touch via the slot)
const flick = createFlick(); let toolSrc = null, toolO = [0, 0], useSrc = null, touchVec = null;   // useSrc: who is using a tool ('kb' | 'pad' | 'touch')
// (tool use: see readIntent — tap throws at the nearest foe, hold aims)
const toolRing = createToolRing($('#hud'), { flick, toApp: (x, y) => input.toApp(x, y), onPick: id => G.tools.equip(id), onPrev: () => G.tools.swapPrev(),
  onUseDown: () => { if (state === 'play' && G.tools.begin()) useSrc = 'touch'; }, onUseVec: v => { touchVec = v; }, onUseUp: cancel => { if (useSrc === 'touch') { if (cancel) G.tools.cancel(); else G.tools.release(); useSrc = null; } } });
G.onArrowLand = (x, z, el, col) => { G.bosses.arrowLand(x, z, el); G.enemies.arrowLand(x, z, el); G.elemental.arrowLand(x, z, el, col); };
function startBoss(kind) { G.enemies.clear(); player.teleport(86, 40.5); /* inside the pillar ring (r 12.5), facing the boss */ P.hp = P.max; P.charges = 4; P.yaw = Math.PI; G.bosses.start(kind); }
G.enemyHpK = () => S.enemyHpK || 1; G.arcMode = () => S.arcPreview || 'full'; G.pathMode = () => S.pathMode || 'faint'; G.aimAssistOn = () => S.aimAssist !== false;
// Bow physics (third person), live from settings (Dev panel > Bow)
function applyBow() { Object.assign(BOW, { tap: S.bowTap, full: S.bowFull, perfect: S.bowPerfect, grav: S.bowGrav, drag: S.bowDrag, impact: S.bowImpact, speedDmg: S.bowSpeedDmg !== false, assistComp: S.bowAssistComp !== false }); }
applyBow(); G.chargeLoop = () => S.chargeLoop === true; G.god = () => !!S.god;
let slowT = 0, slowK = 1; G.slowmo = (t, k) => { slowT = Math.max(slowT, t); slowK = Math.min(slowK, k); };
G.denyCharges = () => { const c = $('#charges'); c.classList.remove('deny'); void c.offsetWidth; c.classList.add('deny'); };
G.onDeath = () => { G.slowmo(1.2, 0.3); toast('The Knight falls', 'rising at camp'); setTimeout(() => { G.bosses.end(); const c = ZONES.find(z => z.id === 'camp'); player.teleport(c.x, c.z + 2); P.hp = P.max; P.charges = 4; P.inv = 1; P.knockT = P.stunT = P.drinkT = 0; G.refillFlasks(); G.stam.refill(); }, 1600); };
function spawnWave(kind) {
  const pen = ZONES.find(z => z.id === 'pens'), inPen = pen && Math.hypot(P.x - pen.x, P.z - pen.z) < pen.r - 1;
  const awayYaw = inPen ? Math.atan2(pen.x - P.x, pen.z - P.z) + (Math.hypot(P.x - pen.x, P.z - pen.z) < 2 ? P.yaw : 0) : P.yaw;
  const ahead = (d, s) => { if (inPen) { const a = awayYaw + s * 0.12, dd = Math.min(d, pen.r - 3); return [P.x + Math.sin(a) * dd, P.z + Math.cos(a) * dd]; } return [P.x + Math.sin(P.yaw) * d + Math.cos(P.yaw) * s, P.z + Math.cos(P.yaw) * d - Math.sin(P.yaw) * s]; };
  const put = (t, d, s) => { const [x, z] = ahead(d, s); if (!world.isVoid(x, z) && (t === 'mud' || !world.waterAt(x, z))) G.enemies.spawn(t, x, z); };
  const FAR = { mite: 9, wisp: 9, cinder: 8, mirror: 9, moth: 8, mud: 7 };
  if (ENEMY_TYPES.includes(kind)) put(kind, FAR[kind] || 7, 0);
  else if (kind === 'pack') { put('ashling', 7, -3); put('ashling', 8, 0); put('ashling', 7, 3); }
  else if (kind === 'mites') { put('mite', 9, -4); put('mite', 10, 0); put('mite', 9, 4); }
  else if (kind === 'chem') { put('hog', 8, -4); put('mirror', 9, 3); put('mud', 6, 0); }
  else if (kind === 'fly') { put('moth', 8, -3); put('moth', 8, 3); put('wisp', 10, -5); put('wisp', 10, 5); }
  else if (kind === 'bruisers') { put('shell', 6, -2.5); put('bristle', 9, 2.5); put('puff', 5, 0); put('puff', 6, 3); }
  else if (kind === 'zoo') ENEMY_TYPES.forEach((t, i) => put(t, 6 + (i % 3) * 2.5, (i - (ENEMY_TYPES.length - 1) / 2) * 1.6));
  else { put('ashling', 7, -2); put('bristle', 9, 2); put('puff', 6, 0); put('mite', 11, -4); put('cinder', 11, 4); }
}

/* ---------- async asset layers ---------- */
let terrain = null, grass = null, flora = null, artPal = null;
const ready = (async () => {
  await new Promise(r => setTimeout(r, 0));   // let the module finish initialising (and the menu paint) first
  terrain = buildFacetTerrain(world); scene.add(terrain); G.terrain = terrain; G.elemental.hookRecolor();
  flora = buildFacetFlora(world, treeSpots, rockSpots); scene.add(flora);
  applyTier(true); applyLook();
})();

/* ---------- lights pool (fires, flashes) ---------- */
const POOL = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#ff9a4a', 0, 14, 2); scene.add(l); return l; });
const flashes = [];
function updLights(dt, t) {
  const b = BIOMES[S.biome], src = [];
  for (const f of G.fires) {
    f.sprite.visible = f.lit !== false; if (f.lit === false) continue;
    const fl = 0.82 + Math.sin(t * 11 + f.seed) * 0.08 + Math.sin(t * 23.7 + f.seed * 3) * 0.06 + Math.random() * 0.06;
    src.push({ x: f.x, y: f.y, z: f.z, col: '#ff8a3a', i: 18 * f.power * b.torch * fl, d: 14 });
    f.sprite.scale.set(f.base.x * (0.9 + fl * 0.15), f.base.y * fl * 1.1, 1);
    if (Math.random() < dt * 8) particles.add.spawn({ x: f.x + (Math.random() - 0.5) * 0.3, y: f.y + 0.2, z: f.z + (Math.random() - 0.5) * 0.3, vy: 1.5 + Math.random(), vx: G.wind.x * 0.6, vz: G.wind.y * 0.6, g: -0.4, drag: 0.6, life: 1 + Math.random(), size: 0.06, col: new THREE.Color('#ffb050') });
  }
  for (const l of G.elemental.lights) src.push(l);
  for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t -= dt; if (f.t <= 0) { flashes.splice(i, 1); continue; } src.push({ x: f.x, y: f.y, z: f.z, col: f.col, i: f.i * 4 * (f.t / f.max), d: 12 }); }
  const kx = P.x, kz = P.z; src.sort((a, b2) => ((a.x - kx) ** 2 + (a.z - kz) ** 2) - ((b2.x - kx) ** 2 + (b2.z - kz) ** 2));
  POOL.forEach((l, i) => { const s = src[i]; if (!s || (s.x - kx) ** 2 + (s.z - kz) ** 2 > 40 * 40) { l.intensity = 0; return; } l.position.set(s.x, s.y, s.z); l.color.set(s.col); l.intensity = s.i; l.distance = s.d; });
}

/* ---------- look / quality ---------- */
let tierName = 'high', tierUps = 0;
function applyLook() {
  const b = BIOMES[S.biome] || BIOMES.meadow;
  const az = S.sunOverride ? S.sunAz : b.sun.az, el = S.sunOverride ? S.sunEl : b.sun.el;
  sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
  sun.color.set(b.sun.color); sun.intensity = b.sun.intensity;
  hemi.color.set(b.hemi.sky); hemi.groundColor.set(b.hemi.ground); hemi.intensity = b.hemi.intensity;
  scene.fog.color.set(b.fog.color); scene.fog.density = b.fog.density * S.fogMul * 0.42;   // telephoto camera sits ~30 m away: thin the fog so contrast survives
  renderer.toneMappingExposure = b.exposure * S.exposure;
  scene.environmentIntensity = 0.15 + b.hemi.intensity * 0.25;
  if (terrain && artPal !== b.pal) { artPal = b.pal; terrain.userData.recolor(b.pal); flora.userData.rebuild(b.pal); }
  if (grass) { const U = grass.userData.mat.userData.U; U.uBase.value.set(b.grass[0]); U.uTip.value.set(b.grass[1]); }
  water.userData.setLook(b, sunDir); sky.userData.setLook(b, sunDir); post.setLook(b, S);
  const wa = 0.4 + (S.biome === 'ember' ? 1.2 : 0); G.wind.set(Math.cos(wa) * S.wind * 0.9, Math.sin(wa) * S.wind * 0.9); FOLIAGE_U.uWind.value.copy(G.wind);
}
function applyTier(rebuildGrass) {
  const want = S.quality === 'auto' ? tierName : S.quality; tierName = want; const T = TIERS[want];
  const pr = Math.min(window.devicePixelRatio || 1, T.pr); renderer.setPixelRatio(pr);
  if (sun.shadow.mapSize.x !== T.shadow) { sun.shadow.mapSize.set(T.shadow, T.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  post.fxaa.enabled = T.fxaa;
  resize();
  if (rebuildGrass || !grass || grass.userData.density !== T.grass) {
    if (grass) { scene.remove(grass); grass.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    grass = buildGrass(world, T.grass, grassAvoid); grass.userData.density = T.grass; scene.add(grass); G.grass = grass; applyLook();
  }
  $('#qOut') && ($('#qOut').textContent = want);
}

/* ---------- boss darkness ---------- */
const knightLight = new THREE.PointLight('#ffb070', 0, 7, 2); scene.add(knightLight);
function applyDark() {
  const b = BIOMES[S.biome], k = G.dark || 0;
  sun.intensity = b.sun.intensity * (1 - 0.92 * k); hemi.intensity = b.hemi.intensity * (1 - 0.85 * k);
  scene.fog.color.set(b.fog.color).lerp(new THREE.Color('#0a0810'), k); scene.environmentIntensity = (0.15 + b.hemi.intensity * 0.25) * (1 - 0.8 * k);
  knightLight.intensity = 6 * k; knightLight.position.set(P.x, P.y + 1.6, P.z);   // the Knight's embers keep a small circle visible
}
/* ---------- camera ---------- */
const shT = new THREE.Vector3(), shP = new THREE.Vector3(), shQ = new THREE.Quaternion(), SHOW = { yaw: 0, zoom: 0, sx: 0, sy: 0, drag: null };
let focusWantD = 1, duelK = 1, duelTP = 0, trauma = 0, armK = 0, look = new THREE.Vector2(), frameV = new THREE.Vector2(), viewK = 1, distK = 1, lv = new THREE.Vector3(), hitstopT = 0, camT = new THREE.Vector3(P.x, P.y, P.z), orbit = 0;
// Views (V toggles iso <-> third person; Dev panel 'View' also offers top-down): the isometric game view, a third-person
// view behind the Knight (orbited by hand, so steering never fights the camera), and a high top-down view.
const VIEWS = { iso: 'Isometric', third: 'Third person', top: 'Top-down' }, VIEW_ORDER = ['iso', 'third', 'top'];
const TP = { yaw: 0, pitch: 0.12, dist: 6.5 }, TP_PMIN = -0.5; let viewMode = null, camYawNow = 0, tpAds = 0, tpDrawK = 0;
// third person: shots go where the crosshair points. A target near it pulls the aim on (aim assist); the crosshair
// ray hitting the ground close by aims down at that spot; looking up raises the bow into a lob (the arc shows where).
const xd = new THREE.Vector3();
// Mouse bow. 'release' (default): hold right to draw, let go to shoot, tap for a quick shot. 'aim' (Where Winds Meet style, Dev panel): hold right click to raise and draw the bow, left click looses the
// arrow (holding right keeps nocking and drawing the next one); letting go of right lowers the bow without a shot.
// 'release' (classic): hold right to draw, let go to shoot, tap for a quick shot.
function mouseBow(out, gDraw) {
  if (S.bowPC === 'aim' && !gDraw) {
    out.aimMode = true; out.drawHeld = input.mouse.r; if (input.mouse.r) out.aimHold = true;
    if (input.mouse.lTap && (input.mouse.r || P.drawing)) out.loose = true;
  } else { out.drawHeld = input.mouse.r || !!gDraw; if (input.mouse.rTap && !input.mouse.r) out.fire = true; }
}
function crossAim(out, cone) {
  const lk = LOCK.ref, chest = r => { const bt = bossPart(r); return bt ? bt.y + bt.h * 0.5 : (r.y || 0) + (r.r && r.r > 1.2 ? 1.6 : 1.0); };
  if (lk) { out.aim = { x: lk.x, z: lk.z }; out.aimTarget = { ref: lk, x: lk.x, z: lk.z }; out.aimPt = { x: lk.x, y: chest(lk), z: lk.z, ref: lk }; readIntent.tppReach = true; return; }
  camera.getWorldDirection(xd); const fy = Math.atan2(xd.x, xd.z), o = camera.position, sx = Math.sin(fy), sz = Math.cos(fy);
  // march the crosshair ray: ground, water surface (frost makes ice there) and solid props (rocks, trunks, tents)
  let hit = null;
  for (let t = 0.5; t < 60 && !hit; t += 0.35) {
    const x = o.x + xd.x * t, y = o.y + xd.y * t, z = o.z + xd.z * t, gy = world.heightAt(x, z), w = world.waterAt(x, z);
    if (y <= gy || (w && y <= w.level)) { hit = { x, y: Math.max(gy, w ? w.level : gy), z }; break; }
    if (t > 2) for (const c of G.colliders) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r && y < world.heightAt(c.x, c.z) + (c.h || 2.5)) { hit = { x, y, z }; break; } }
  }
  // aim assist in 3D: a target the crosshair ray passes close to (before it hits anything) pulls the shot onto its chest
  const pt = hit || { x: o.x + xd.x * 60, y: o.y + xd.y * 60, z: o.z + xd.z * 60 };
  const mg = G.aim.magnet(Math.atan2(pt.x - P.x, pt.z - P.z), cone, 35);   // assist out to 35 m (beyond that arrows have to lob), tighter with distance
  if (mg) { const ref = mg.ref, hy = chest(ref), tt = ((mg.x - o.x) * xd.x + (mg.z - o.z) * xd.z) / Math.max(0.05, xd.x * xd.x + xd.z * xd.z), ry = o.y + xd.y * tt;
    const md = Math.hypot(mg.x - o.x, mg.z - o.z), before = !hit || Math.hypot(hit.x - o.x, hit.z - o.z) > md - 2.5;   // a reticle on the ground at its feet still counts
    const lat = Math.abs((mg.x - o.x) * xd.z - (mg.z - o.z) * xd.x) / Math.max(0.05, Math.hypot(xd.x, xd.z)), far = md > 24;
    if (tt > 0 && before && Math.abs(ry - hy) < (far ? 1.4 + md * 0.03 : Math.max(1.6, md * 0.12)) && (!far || lat < 1.3 + md * 0.025)) { out.aim = { x: mg.x, z: mg.z }; out.aimTarget = mg; out.aimPt = { x: mg.x, y: hy, z: mg.z, ref }; readIntent.tppReach = true; return; } }
  if (hit) {
    const ahead = (hit.x - P.x) * sx + (hit.z - P.z) * sz;
    const p = ahead < 0.6 ? { x: P.x + sx * 0.6, y: world.heightAt(P.x + sx * 0.6, P.z + sz * 0.6), z: P.z + sz * 0.6 } : hit;   // straight down by the feet
    out.aim = { x: p.x, z: p.z }; out.aimPt = p;
  } else { out.aim = { x: pt.x, z: pt.z }; out.aimPt = { x: pt.x, y: pt.y, z: pt.z, sky: true }; }   // open sky: a point 60 m out along the view
}
// ---- lock-on (Q, middle-click, gamepad R3, touch Lock): the camera frames you and the target, the Knight faces
// it and strafes; flick the mouse / right stick to switch; pressing with nothing to lock recentres the camera ----
const LOCK = { ref: null, switchT: 0 };
G.lockTarget = () => LOCK.ref;
const bossPart = r => (G.bosses.active && G.bosses.active === r ? G.bosses.targets()[0] : null);   // { y (bottom), h } of a boss, else null
const lockPoint = r => { const bt = bossPart(r); return bt ? { x: r.x, z: r.z, y: bt.y + bt.h * 0.55 } : { x: r.x, z: r.z, y: (r.y || 0) + (r.r && r.r > 1.2 ? 1.8 : 1.15) }; };
function acquireLock() {
  const fy = camYawNow + Math.PI, third = viewMode === 'third'; let best = null, bs = 1e9;
  for (const c of G.aim.candidates()) {
    const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > 24) continue;
    const off = Math.abs(angDiff(Math.atan2(c.x - P.x, c.z - P.z), third ? fy : P.yaw));
    if (third && off > 1.25) continue;
    const sc = d * 0.15 + off * 1.6; if (sc < bs) { bs = sc; best = c; }
  }
  LOCK.ref = best ? best.ref : null; return !!best;
}
function switchLock(dir) {
  if (!LOCK.ref) return; const cur = lockPoint(LOCK.ref); lv.set(cur.x, cur.y, cur.z).project(camera); const cx = lv.x; let best = null, bd = 9;
  for (const c of G.aim.candidates()) { if (c.ref === LOCK.ref || Math.hypot(c.x - P.x, c.z - P.z) > 24) continue; lv.set(c.x, 1, c.z).project(camera); if (lv.z > 1) continue; const dx = (lv.x - cx) * dir; if (dx > 0.02 && dx < bd) { bd = dx; best = c; } }
  if (best) { LOCK.ref = best.ref; sfx('ui'); }
}
function validateLock() {
  const r = LOCK.ref; if (!r) return;
  const alive = G.aim.candidates().some(c => c.ref === r);
  if (!alive || Math.hypot(r.x - P.x, r.z - P.z) > 30) { LOCK.ref = null; if (!alive) acquireLock(); }
}
function setView(m, quiet) {
  if (!VIEWS[m]) m = 'iso';
  if (m === 'third') { TP.yaw = P.yaw + Math.PI; TP.pitch = 0.12; }
  S.camMode = m; viewMode = m; ST.save(); dev.sync && dev.sync();
  if (!quiet) toast('View: ' + VIEWS[m], m === 'third' ? (input.touch ? 'drag the right side to look · hold Bow to draw, drag it to aim' : 'mouse to look · right click: the left-hand item (bow: hold to draw) · ' + K.name('lock') + ' to lock on · ' + K.name('guard') + ' guard') : input.touch ? 'View button for third person' : K.name('view') + ' for third person');
}
function updCamera(dt) {
  if (viewMode !== (S.camMode || 'iso')) setView(S.camMode || 'iso', viewMode === null);
  const third = viewMode === 'third' && state === 'play', top = viewMode === 'top' && state === 'play';
  const yaw = third ? TP.yaw : S.yaw * Math.PI / 180, pitch = third ? TP.pitch : top ? 80 * Math.PI / 180 : S.pitch * Math.PI / 180;
  camYawNow = yaw;
  let tx = P.x, tz = P.z, ty = P.y + (third ? 1.6 : 0.8);
  // third person: the Knight sits left of the crosshair (over the right shoulder). Drawing the bow = aim down sights:
  // the camera moves in close and further out over the shoulder, a little higher, the lens narrows (and a touch
  // more at full draw), so his body, arms and bow stay in the lower left and never cover the crosshair.
  tpAds = damp(tpAds, third && P.aimFocus ? 1 : 0, P.aimFocus ? 9 : 6, dt);
  if (third) {
    const lookDn = clamp((TP.pitch - 0.35) / 0.7, 0, 1);   // aiming down at the ground nearby: swing further out so he doesn't cover it
    const dF = clamp(duelTP / 0.6, 0, 1);   // boss duel: camera a little higher and further out, so the boss shows above and beside the Knight, not behind him
    ty = P.y + 1.72 + 0.12 * tpAds + (0.55 * dF + 0.25 * Math.max(0, duelTP - 2)) * (1 - tpAds); const shoulder = 0.95 + 0.25 * dF + (0.25 + 0.6 * lookDn) * tpAds;
    const lk = LOCK.ref;
    if (lk) { const want = Math.atan2(P.x - lk.x, P.z - lk.z), lp = lockPoint(lk), gapL = Math.max(1.5, Math.hypot(lk.x - P.x, lk.z - P.z)), rise = lp.y - (P.y + 1.7);
      TP.yaw += angDiff(want, TP.yaw) * (1 - Math.exp(-6 * dt)); TP.pitch = damp(TP.pitch, clamp(0.3 - 0.75 * Math.atan2(Math.max(0, rise), gapL), -0.3, 0.3), 4, dt);   // look up at a big or flying target
      ty += clamp(rise * 0.3, 0, 1.2); const lkK = Math.min(0.28, 1.2 / Math.max(0.5, Math.hypot(lk.x - P.x, lk.z - P.z))); tx = lerp(P.x, lk.x, lkK); tz = lerp(P.z, lk.z, lkK); }   // lean the frame toward the target, at most 1.2 m
    tx += Math.cos(yaw) * shoulder; tz -= Math.sin(yaw) * shoulder;   // over the right shoulder
  }
  if (state === 'menu') { orbit += dt * 0.05; tx = 80 + Math.sin(orbit) * 6; tz = 108 + Math.cos(orbit) * 4; ty = 3; }
  else if (!third && G.bosses.active && !G.bosses.active.dead) {   // frame the duel: lean toward the boss, at most 5.5 m, so the Knight stays near the centre
    const b = G.bosses.active, gap = Math.hypot(b.x - P.x, b.z - P.z), w = gap > 0.1 ? Math.min(0.4, 4.5 / gap) : 0; tx = P.x + (b.x - P.x) * w; tz = P.z + (b.z - P.z) * w; }
  // aim look-ahead (as in the 2D build): lean gently toward where the bow points, eased in and out, never
  // jumping per shot. Touch/gamepad only: with a mouse the cursor is the aim, and moving the camera would drag it.
  { const on = !third && state !== 'menu' && (input.touch || readIntent.padAim) && P.aimFocus, la = on ? 1.6 : 0;
    look.x = damp(look.x, Math.sin(P.aimYaw) * la, 2.5, dt); look.y = damp(look.y, Math.cos(P.aimYaw) * la, 2.5, dt);
    if (!(G.bosses.active && !G.bosses.active.dead)) { tx += look.x; tz += look.y; } }
  // while drawing, slide the view toward the predicted landing point (frames shooter + landing together).
  // The slide runs along the aim direction, so a mouse cursor's aim direction doesn't drift.
  { const end = !third && state === 'play' && P.aimFocus && P.drawing && G.archery ? G.archery.aimEnd : null;
    const fx2 = end ? (end.x - P.x) * 0.45 : 0, fz2 = end ? (end.z - P.z) * 0.45 : 0;
    frameV.x = damp(frameV.x, fx2, end ? 3 : 2.4, dt); frameV.y = damp(frameV.y, fz2, end ? 3 : 2.4, dt);
    if (!(G.bosses.active && !G.bosses.active.dead)) { tx += frameV.x; tz += frameV.y; } }
  const ck = third ? 12 : 6; camT.x = damp(camT.x, tx, ck, dt); camT.y = damp(camT.y, ty, ck, dt); camT.z = damp(camT.z, tz, ck, dt);
  // The view follows the bow. While drawing, the lens eases in a little (focus; Dev 'Draw zoom'), and the camera
  // pulls back just far enough that the predicted landing point (flat line end or lob landing) stays on screen.
  // Pulling back (not widening the lens) keeps the telephoto look. Smooth both ways, never per shot.
  { const dr = !third && state === 'play' && P.aimFocus;
    viewK = damp(viewK, dr ? 1 + (S.drawZoom ?? -0.12) : 1, dr ? 3.2 : 2.2, dt);   // steady while focused: no pumping between shots
    const end = dr && G.archery ? G.archery.aimEnd : null; let wantD = 1;
    if (end) { lv.copy(end).applyMatrix4(camera.matrixWorldInverse);
      if (lv.z < -0.5) { const t = Math.max(Math.abs(lv.y), Math.abs(lv.x) / camera.aspect) / -lv.z, r = t / (0.8 * Math.tan(camera.fov * Math.PI / 360)); wantD = clamp(distK * r, 1, 1.9); } }
    focusWantD = dr ? Math.max(focusWantD, wantD) : 1;   // while focused it only ever pulls back: no in-and-out between shots
    distK = damp(distK, Math.max(1, focusWantD), dr ? 3 : 2.2, dt); }
  armK = damp(armK, G.armouryOpen && state === 'play' ? 1 : 0, 4, dt);
  // Boss fights. Iso: zoom out just enough that the Knight and the whole boss (feet to top) sit inside a safe area
  // clear of the HUD (boss bar on top, element bar below), eased, between 1.0x and 1.6x. Third person: pull back
  // with the boss's size (tall Golem, flying Moth) so its top stays in view. Both ease out when the fight ends.
  { const b = G.bosses.active, bt = b && !b.dead && state === 'play' ? G.bosses.targets()[0] : null;
    let want = 1;
    if (bt && !third) {
      const T = Math.tan(camera.fov * Math.PI / 360), pts = [[P.x, P.y + 0.1, P.z], [P.x, P.y + 2, P.z], [bt.x, bt.y, bt.z], [bt.x, bt.y + bt.h, bt.z]];
      for (const [x, y, z] of pts) { lv.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); if (lv.z < -0.5) want = Math.max(want, duelK * Math.max(Math.abs(lv.y) / (0.7 * T), Math.abs(lv.x) / (0.84 * T * camera.aspect)) / -lv.z); }
      want = clamp(want, 1, 1.6);
    }
    duelK = damp(duelK, want, want > duelK ? 2.2 : 1.2, dt);
    const gapB = bt ? Math.hypot(bt.x - P.x, bt.z - P.z) : 99, closeB = clamp((6 - gapB) / 4, 0, 1);   // in close: further back still
    duelTP = damp(duelTP, bt && third ? clamp((bt.y + bt.h - P.y - 2) * 0.7 + bt.r * 0.6, 0.6, 2.6) + 1.2 * closeB : 0, 1.5, dt); }
  const d = third ? lerp(TP.dist + duelTP, Math.min(TP.dist, 2.9) + duelTP * 0.4, tpAds) : (state === 'menu' ? 44 : S.dist * (top ? 1.15 : 1) * duelK) * distK;
  tpDrawK = damp(tpDrawK, P.aimFocus && P.drawing ? P.draw : tpDrawK * (P.aimFocus ? 1 : 0), 5, dt);
  camera.fov = third ? 55 - tpAds * (8 + 4 * tpDrawK) : S.fov * viewK; camera.aspect = W / H; camera.updateProjectionMatrix();
  camera.position.set(camT.x + Math.sin(yaw) * Math.cos(pitch) * d, camT.y + Math.sin(pitch) * d, camT.z + Math.cos(yaw) * Math.cos(pitch) * d);
  trauma = Math.max(0, trauma - dt * 1.8); const sh = trauma * trauma * 0.35;
  camera.position.x += (Math.random() - 0.5) * sh; camera.position.y += (Math.random() - 0.5) * sh; camera.position.z += (Math.random() - 0.5) * sh;
  if (third) camera.position.y = Math.max(camera.position.y, world.heightAt(camera.position.x, camera.position.z) + 0.4);   // never under the ground
  camera.lookAt(camT);
  // Character screen: a showcase camera in front of the Knight (drag to turn him); Face and Hair frame the head. The
  // picture is shifted clear of the panel (beside it on wide screens, above the bottom sheet on phones).
  SHOW.zoom = damp(SHOW.zoom, armoury.zoom === 'head' ? 1 : 0, 4, dt);
  if (armK > 0.005) {
    const k = armK * armK * (3 - 2 * armK), hs = knight.root.scale.y, kp = knight.root.position, ry = knight.root.rotation.y + SHOW.yaw;
    if (G.armouryOpen) { const el = $('#armoury'); if (el.offsetWidth) { const side = el.offsetHeight > H * 0.62; SHOW.sx = side ? (el.offsetLeft + el.offsetWidth) / 2 : 0; SHOW.sy = side ? 0 : (H - el.offsetTop) / 2; } }   // layout box (the app may be turned for portrait phones)
    knight.headPos(lv); const z = SHOW.zoom, ty = lerp(kp.y + 1.02 * hs, lv.y + 0.14 * hs, z), dist = lerp(4.8, 1.55, z) * hs;
    shT.set(kp.x, ty, kp.z); shP.set(kp.x + Math.sin(ry) * dist, ty + lerp(0.4, 0.05, z) * hs, kp.z + Math.cos(ry) * dist);
    shQ.copy(camera.quaternion); camera.position.lerp(shP, k); camera.lookAt(shT); camera.quaternion.copy(shQ.slerp(camera.quaternion, k));
    camera.fov = lerp(camera.fov, 30, k); camera.setViewOffset(W, H, -SHOW.sx * k, SHOW.sy * k, W, H);
  } else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  // shadow frustum follows the view
  sun.target.position.copy(camT); sun.position.copy(camT).addScaledVector(sunDir, 70);
  const sz = third ? 40 : clamp(d * Math.tan(S.fov * Math.PI / 360) * 1.9, 12, 34); Object.assign(sun.shadow.camera, { left: -sz, right: sz, top: sz, bottom: -sz }); sun.shadow.camera.updateProjectionMatrix();
}

/* ---------- UI ---------- */
let state = 'menu', W = 1, H = 1;
function resize() {
  const coarse = matchMedia('(pointer:coarse)').matches || input.touch, rot = coarse && innerHeight > innerWidth; input.rot = rot;
  document.body.classList.toggle('rot', rot);
  if (rot) { W = innerHeight; H = innerWidth; app.style.width = W + 'px'; app.style.height = H + 'px'; app.style.transform = `translateX(${innerWidth}px) rotate(90deg)`; }
  else { W = innerWidth; H = innerHeight; app.style.width = app.style.height = app.style.transform = ''; }
  renderer.setSize(W, H, true); post.resize(W, H, renderer.getPixelRatio());
  particles.setScale(H * renderer.getPixelRatio() * 1.5);
  document.body.classList.toggle('short', H < 520);
}
const input = createInput(app);
const K = createKeys(input); G.keys = K;   // keyboard bindings (Menu → Keys)
let kbPage = 0;   // R F C X: 0 = weapon skills, 1 = spells (tap Z)
let SLOT_KEYS = []; const syncKeyNames = () => { SLOT_KEYS = ['slot1', 'slot2', 'slot3', 'slot4'].map(a => K.name(a));
  for (const k of document.querySelectorAll('#elems kbd')) k.textContent = K.name('element');
  const ts = $('#toolSlot small'); if (ts) ts.textContent = K.name('toolPick') + ' · ' + K.name('toolUse'); };
syncKeyNames(); K.onChange(syncKeyNames);
// Menu → Keys: the rebinding list (keyboard only)
const keymap = createKeymap($('#keyBox'), { keys: K, input });
$('#bKeys').addEventListener('click', () => { const b = $('#keyBox'); b.hidden = !b.hidden; if (b.hidden) keymap.cancel(); else { keymap.render(); b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
skillbar = createSkillBar({ hud: $('#hud'), touch: $('#touch'), input, skills: G.skills, onCast: i => { pendingSkill = i; },
  onWheel: (ev, v) => {   // touch: hold the page button and drag
    if (ev === 'start') { if (state !== 'play' || wflick.active) return null; wflick.start(); wheelSrc = 'touch'; wheelO = v; return null; }
    if (wheelSrc !== 'touch') return null;
    if (ev === 'move') { wflick.set(v[0], v[1]); return null; }
    const r = wflick.end(); wheelSrc = null; if (ev === 'end' && r.pick >= 0) pendingWheel = { slot: 8 + r.pick, src: 'touch' }; return r; } });
const grimoire = createGrimoire($('#hud'), { input, keys: K, skills: G.skills, onOpen: on => { G.skillPanelOpen = on; $('#skillsB').classList.toggle('on', on); }, onChange: () => skillbar.refresh(),
  settings: { get skillNoCd() { return !!S.skillNoCd; }, set skillNoCd(v) { S.skillNoCd = v; }, save: () => ST.save() } });
const wheel = createWheel($('#hud'), { flick: wflick, skills: G.skills });
G.skillDenied = (i, why) => { skillbar.deny(i); sfx('thunk'); if (why === 'ess') G.num(P.x, P.y + 2.3, P.z, 'No essence', false, '#7fb4ff'); if (why === 'bow' || why === 'sword') G.num(P.x, P.y + 2.3, P.z, 'needs a ' + why, false, '#e8c88a'); };
G.skillCast = i => { skillbar.fired(i); if (i >= 8) lastWheel = i - 8; };
addEventListener('resize', () => resize()); addEventListener('orientationchange', () => setTimeout(resize, 200));

const nums = $('#nums'), numList = [];
function damageNumber(x, y, z, n, crit, col) {
  const el = document.createElement('div'); el.className = 'num' + (crit ? ' crit' : ''); el.textContent = n; el.style.color = crit ? '#ffd36b' : col; nums.appendChild(el);
  numList.push({ el, p: new THREE.Vector3(x, y, z), t: 0, vx: (Math.random() - 0.5) * 0.6 });
}
const v3 = new THREE.Vector3();
function updNums(dt) {
  for (let i = numList.length - 1; i >= 0; i--) {
    const n = numList[i]; n.t += dt; if (n.t > 0.9) { n.el.remove(); numList.splice(i, 1); continue; }
    v3.copy(n.p); v3.y += n.t * 1.4; v3.x += n.vx * n.t; v3.project(camera);
    const sc = n.t < 0.1 ? 0.6 + n.t * 6 : 1.2 - n.t * 0.25;
    n.el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * W}px,${(-v3.y * 0.5 + 0.5) * H}px) translate(-50%,-50%) scale(${sc})`; n.el.style.opacity = Math.min(1, (0.9 - n.t) * 4);
  }
}
let toastT = 0, curZone = null;
G.toast = (a, b) => toast(a, b);
function toast(name, sub) { const t = $('#toast'); t.querySelector('b').textContent = name; t.querySelector('span').textContent = sub || ''; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
function zoneCheck() { const z = ZONES.find(zn => Math.hypot(P.x - zn.x, P.z - zn.z) < zn.r); const id = z ? z.id : null; if (id !== curZone) { curZone = id; if (z) toast(z.name, z.desc); } }

const hpFill = $('#hpFill'), essFill = $('#essFill'), stFill = $('#stFill'), stBar = $('#stBar'), flaskEl = $('#flaskB');
function buildHud() {
  $('#elems').innerHTML = ELEM.map((e, i) => `<button class="el" data-i="${i}" style="--c:${e.col}" aria-label="${e.name}" title="${e.name} — ${K.name('element')}: next element"><i></i><kbd>${K.name('element')}</kbd></button>`).join('');
  // touch: only the current element shows; tap it for a fan of the four, tap one to attune (or tap away to close)
  $('#elems').addEventListener('pointerdown', e => { const b = e.target.closest('.el'); if (!b) return; e.stopPropagation(); const el = $('#elems');
    if (input.touch && !el.classList.contains('open')) { el.classList.add('open'); return; }
    el.classList.remove('open'); if (+b.dataset.i !== P.elem) pendingElem = +b.dataset.i; });
  // touch: the top bar folds into ☰ (a list that closes after a pick); tapping anywhere else closes it and the element fan
  const tr = $('#tr'), moreB = $('#moreB'), fold = on => { tr.classList.toggle('open', on); moreB.setAttribute('aria-expanded', on); };
  moreB.addEventListener('click', () => fold(!tr.classList.contains('open')));
  tr.addEventListener('click', e => { const b = e.target.closest('button'); if (b && b !== moreB) fold(false); });
  addEventListener('pointerdown', e => { if (!tr.contains(e.target)) fold(false); if (!$('#elems').contains(e.target)) $('#elems').classList.remove('open'); }, true);
}
let pendingElem = null, lastElem = -1;
function updHud() {
  hpFill.style.transform = `scaleX(${P.hp / P.max})`;
  if (S.skillNoCd) G.skills.ess.fill();   // practice mode: free spells
  { const e = G.skills.ess.frac; if (Math.abs(e - (updHud.e ?? -1)) > 0.002) { updHud.e = e; essFill.style.transform = `scaleX(${e})`; } }
  { const s = P.stam.v / P.stam.max; if (Math.abs(s - (updHud.s ?? -1)) > 0.002) { updHud.s = s; stFill.style.transform = `scaleX(${s})`; }
    const w = P.stam.winded > 0 || P.stamDeny > 0; if (w !== updHud.w) { updHud.w = w; stBar.classList.toggle('low', w); } }
  if (P.flasks !== updHud.f) { updHud.f = P.flasks; [...flaskEl.querySelectorAll('i')].forEach((p, i) => p.classList.toggle('on', i < P.flasks)); flaskEl.classList.toggle('empty', P.flasks <= 0); }
  // resting at camp (out of combat) refills the flasks
  if (curZone === 'camp' && P.flasks < 3 && (P.combatT || 0) > 3) { G.refillFlasks(); toast('Flasks refilled', 'rest at camp'); }
  $('#charges').hidden = S.chargeLoop !== true;
  const ch = S.chargeLoop === true ? P.charges : 4; if (ch !== updHud.c) { updHud.c = ch; [...$('#charges').children].forEach((p, i) => p.classList.toggle('on', i < ch)); }
  if (P.elem !== lastElem) { lastElem = P.elem; [...$('#elems').children].forEach((b, i) => b.classList.toggle('on', i === P.elem)); }
  $('#ghostB').classList.toggle('on', P.ghost);
  // touch Lock: only shown while something is in reach to lock on to (or a lock is held)
  if (input.touch && (updHud.n = (updHud.n || 0) + 1) % 10 === 0) { const lb = $('#lockB'), on = !!LOCK.ref;
    const can = on || G.aim.candidates().some(c => Math.hypot(c.x - P.x, c.z - P.z) < 24);
    lb.classList.toggle('off', !can); lb.classList.toggle('on', on); }
}
const dev = buildDevPanel($('#dev'), S, k => {
  if (k === '@close') { $('#dev').hidden = true; return; }
  if (k.startsWith('@e:') || ['@wave', '@pack', '@mites', '@chem', '@fly', '@bruisers', '@zoo', '@ehp', '@bhp100', '@bhp50', '@bhp25', '@bhp10'].includes(k)) { spawnAction(k.slice(1)); return; }
  if (k === '@clear') { G.enemies.clear(); G.tools.reset(); return; }
  if (k === 'enemyHpK') G.enemies.healAll();
  if (['@thorn', '@golem', '@moth', '@warden', '@duelist'].includes(k)) { startBoss(k.slice(1)); $('#dev').hidden = true; return; }
  if (k === '@phase') { G.bosses.nextPhase(); return; }
  if (k === '@endboss') { G.bosses.end(); return; }
  const resetKeys = ks => { for (const q of ks) S[q] = DEFAULTS[q]; dev.sync(); syncCtrl(); };
  if (k === '@reset') resetKeys(['exposure', 'bloomMul', 'satMul', 'fogMul', 'sunOverride', 'sunAz', 'sunEl', 'wind']);
  if (k === '@resetCam') resetKeys(['pitch', 'fov', 'dist', 'yaw', 'drawZoom', 'occlusion']);
  if (k === '@resetBow') resetKeys(['bowTap', 'bowFull', 'bowPerfect', 'bowGrav', 'bowDrag', 'bowImpact', 'bowSpeedDmg', 'bowAssistComp']);
  if (k.startsWith('bow') || k.startsWith('@resetBow')) applyBow();
  if (['lookMouse', 'touchLook', 'lookPad', 'drawLook', 'aimAssist', 'pathMode'].includes(k)) syncCtrl();
  if (k === 'quality') { if (S.quality !== 'auto') tierName = S.quality; tierUps = 0; applyTier(); }
  if (k === 'ghost') setGhost(S.ghost);
  ST.save(); applyLook();
});
const map = buildMap($('#map'), world, pick => {
  let x, z;
  if (typeof pick === 'string') { const zn = ZONES.find(q => q.id === pick); const pond = PONDS.find(p => Math.hypot(p.x - zn.x, p.z - zn.z) < p.r + 1); x = zn.x + (pond ? zn.r - 3 : 0); z = zn.z + (pond ? 0 : 2); }
  else { x = pick.x; z = pick.z; if (world.isVoid(x, z) || (world.waterAt(x, z) && !P.ghost)) return; }
  player.teleport(x, z); camT.set(P.x, P.y, P.z); closeMap(); sfx('whoosh');
});
function openMap() { $('#map').hidden = false; }
function closeMap() { $('#map').hidden = true; }
function setGhost(on) { P.ghost = on; S.ghost = on; knight.setGhost(on); dev.sync(); if (!on && (world.isVoid(P.x, P.z) || (world.waterAt(P.x, P.z) || {}).depth > 0.55)) { const c = ZONES.find(z => z.id === 'camp'); player.teleport(c.x, c.z + 2); } }

function startSandbox() {
  audioInit(); sfx('ui'); state = 'play'; $('#menu').hidden = true; $('#hud').hidden = false; document.body.classList.add('play');
  $('#touch').hidden = !input.touch; curZone = null;
}
function openMenu() { state = 'menu'; $('#menu').hidden = false; $('#hud').hidden = true; $('#touch').hidden = true; document.body.classList.remove('play'); $('#bPlay').textContent = 'Resume sandbox'; }
$('#bPlay').addEventListener('click', startSandbox);
$('#viewB').addEventListener('click', () => { setView(viewMode === 'third' ? 'iso' : 'third'); if (viewMode === 'third' && !input.touch) input.lockPointer(true); });
$('#mapB').addEventListener('click', () => ($('#map').hidden ? openMap() : closeMap()));
// Spawn quick menu (button / B key): enemies spawn in front of the Knight, bosses take you to the arena.
function spawnAction(a) {
  if (a.startsWith('e:')) spawnWave(a.slice(2));
  else if (['wave', 'pack', 'mites', 'chem', 'fly', 'bruisers', 'zoo'].includes(a)) spawnWave(a);
  else if (a.startsWith('bhp')) G.bosses.setHp(+a.slice(3) / 100);
  else if (a === 'ehp') G.enemies.healAll();
  else if (a === 'clear') { G.enemies.clear(); G.elemental.reset(); G.tools.reset(); G.puzzles.resetAll(); }
  else if (a === 'puzzles') G.puzzles.resetAll();
  else if (['thorn', 'golem', 'moth', 'warden', 'duelist'].includes(a)) startBoss(a);
  else if (a === 'phase') G.bosses.nextPhase();
  else if (a === 'endboss') G.bosses.end();
  $('#spawnMenu').hidden = true;   // every choice closes the menu
  sfx('ui');
}
G.aim = createAimAssist(G, P);
renderer.domElement.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' && viewMode === 'third' && state === 'play' && !G.armouryOpen) input.lockPointer(true); });
const armoury = initCreator({ panel: $('#armoury'), knight, onHands: h => G.onHands && G.onHands(h), onToggle: on => { G.armouryOpen = on; document.body.classList.toggle('ccopen', on); if (on) SHOW.yaw = 0; } });
// hands (logic/gear.js): the active character's loadout; swaps save to it
G.hands = () => armoury.hands; G.setHands = h => armoury.setHands(h);
renderer.domElement.addEventListener('pointerdown', e => { if (G.armouryOpen) SHOW.drag = { x: e.clientX, id: e.pointerId }; });
addEventListener('pointermove', e => { if (SHOW.drag && e.pointerId === SHOW.drag.id) { SHOW.yaw -= (e.clientX - SHOW.drag.x) * 0.01; SHOW.drag.x = e.clientX; } });
addEventListener('pointerup', e => { if (SHOW.drag && e.pointerId === SHOW.drag.id) SHOW.drag = null; });
$('#armB').addEventListener('click', () => armoury.toggle());
$('#skillsB').addEventListener('click', () => grimoire.toggle());
$('#bArmoury').addEventListener('click', () => { if (state !== 'play') startSandbox(); armoury.open(); });
$('#spawnB').addEventListener('click', () => { $('#spawnMenu').hidden = !$('#spawnMenu').hidden; $('#godCk').checked = !!S.god; });
$('#spawnMenu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s === 'close') { $('#spawnMenu').hidden = true; return; } spawnAction(b.dataset.s); });
// clicking / tapping the game world also closes it
canvas.addEventListener('pointerdown', () => { if (!$('#spawnMenu').hidden) $('#spawnMenu').hidden = true; });
$('#godCk').addEventListener('change', e => { S.god = e.target.checked; ST.save(); dev.sync(); });
$('#map').addEventListener('click', e => { if (e.target.id === 'map') closeMap(); });
$('#ghostB').addEventListener('click', () => setGhost(!P.ghost));
$('#devB').addEventListener('click', () => { $('#dev').hidden = !$('#dev').hidden; dev.sync(); });
$('#menuB').addEventListener('click', openMenu);
$('#bSound').addEventListener('click', () => { S.sound = !S.sound; setSound(S.sound); ST.save(); $('#bSound').textContent = 'Sound: ' + (S.sound ? 'on' : 'off'); });
setSound(S.sound); $('#bSound').textContent = 'Sound: ' + (S.sound ? 'on' : 'off');
// Controls (menu): look sensitivity per input (+ while drawing), aim assist on/off, the third-person arrow path
const PATH_NAMES = { clear: 'clear', faint: 'faint', off: 'hidden' };
function syncCtrl() {
  for (const r of document.querySelectorAll('#ctrlBox input[type=range]')) { const v = S[r.dataset.k] ?? DEFAULTS[r.dataset.k]; r.value = v; r.nextElementSibling.textContent = (+v).toFixed(2).replace(/0$/, '') + '×'; }
  $('#bAssist').textContent = 'Aim assist: ' + (S.aimAssist !== false ? 'on' : 'off'); $('#bPath').textContent = 'Arrow path: ' + PATH_NAMES[S.pathMode || 'faint']; $('#bWarn').textContent = 'Warnings: ' + (S.warnings === 'clear' ? 'clear' : 'subtle');
}
for (const r of document.querySelectorAll('#ctrlBox input[type=range]')) r.addEventListener('input', () => { S[r.dataset.k] = +r.value; ST.save(); syncCtrl(); dev.sync(); });
$('#bCtrl').addEventListener('click', () => { $('#ctrlBox').hidden = !$('#ctrlBox').hidden; syncCtrl(); if (!$('#ctrlBox').hidden) $('#ctrlBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
$('#bAssist').addEventListener('click', () => { S.aimAssist = S.aimAssist === false; ST.save(); syncCtrl(); dev.sync(); });
$('#bWarn').addEventListener('click', () => { S.warnings = S.warnings === 'clear' ? 'subtle' : 'clear'; ST.save(); syncCtrl(); });   // subtle: attacks show on the foe (glints, dust, flares); clear: ground markers as well
$('#bPath').addEventListener('click', () => { const o = ['clear', 'faint', 'off']; S.pathMode = o[(o.indexOf(S.pathMode || 'faint') + 1) % 3]; ST.save(); syncCtrl(); dev.sync(); });
syncCtrl();
for (const el of [$('#hud'), $('#map'), $('#dev'), $('#menu'), $('#spawnMenu')]) el.addEventListener('pointerdown', e => { if (e.target.closest('button,select,input,label,.pin,canvas')) e.stopPropagation(); });

/* ---------- input → player intent ---------- */
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), hitP = new THREE.Vector3(), hv = new THREE.Vector3();
// gamepad: standard mapping. A 0 jump · B 1 dash · X 2 right-hand item · Y 3 use tool · LB 4 spells / the wheel · LT 6 skills ·
// RB 5 guard (hold while drawing = set the bow's trajectory with the right stick) · RT 7 left-hand item · Back 8 map · Start 9 menu ·
// L3 10 next element · D-pad up 12 holds the tool ring · down 13 tap = flask, hold = sheathe · left/right 14/15 swap the left / right hand
const gpPrev = [];
function gpHit(i) { const gp = input.gp, on = !!(gp && gp.buttons[i] && gp.buttons[i].pressed), was = gpPrev[i]; gpPrev[i] = on; return on && !was; }
function gpDown(i) { const gp = input.gp; return !!(gp && gp.buttons[i] && gp.buttons[i].pressed); }
// while the character screen is open the Knight stands still: no moves, swings, shots or element picks
function calmIntent(o) { for (const k in o) { if (k === 'aim' || k === 'elem') o[k] = null; else if (typeof o[k] === 'boolean') o[k] = false; else if (typeof o[k] === 'number') o[k] = 0; } return o; }
// a screen direction (x right, y down: touch drags) → a world yaw, through the camera
function screenYaw(v) { const yaw = camYawNow, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx; return Math.atan2(rx * v.x - fx * v.y, rz * v.x - fz * v.y); }
function readIntent() {
  if (G.aim) G.aim.tick();
  const leftBow = !G.leftFam || G.leftFam() === 'bow';   // the left-hand button is the bow only while a bow is in that hand
  const yaw = camYawNow, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
  let mx = 0, my = 0;
  if (K.down('moveF')) my += 1; if (K.down('moveB')) my -= 1;
  if (K.down('moveR')) mx += 1; if (K.down('moveL')) mx -= 1;
  // analog sticks (touch + gamepad): a light push walks, a full push runs (with a dead zone)
  const curve = m => m < 0.12 ? 0 : m < 0.62 ? 0.17 + (m - 0.12) / 0.5 * 0.23 : Math.min(1, 0.4 + (m - 0.62) / 0.2 * 0.6);
  { const tm = Math.hypot(input.move.x, input.move.y); if (tm > 0) { const k = curve(Math.min(1, tm)) / tm; mx += input.move.x * k; my -= input.move.y * k; } }
  const gp = input.gp; let gAim = null, gDraw = false, gDash = false, gAtk = false, gJump = false;
  if (gp) { const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, gm = Math.hypot(ax, ay); if (gm > 0.18) { const k = curve(Math.min(1, gm)) / gm; mx += ax * k; my -= ay * k; } const bx = gp.axes[2] || 0, by = gp.axes[3] || 0; if (Math.hypot(bx, by) > 0.3 && !(gp.buttons[4] && gp.buttons[4].pressed) && !(gp.buttons[3] && gp.buttons[3].pressed) && !(gp.buttons[12] && gp.buttons[12].pressed)) gAim = [bx, by]; gDraw = gp.buttons[7] && gp.buttons[7].value > 0.3; gJump = gp.buttons[0] && gp.buttons[0].pressed && !readIntent.gj; readIntent.gj = gp.buttons[0] && gp.buttons[0].pressed; gDash = gp.buttons[1] && gp.buttons[1].pressed && !readIntent.gb; readIntent.gb = gp.buttons[1] && gp.buttons[1].pressed; /* B: press = dash, hold = sprint */ gAtk = gp.buttons[2] && gp.buttons[2].pressed; }
  // PC: R F C X cast the current page (tap Z flips it skills ⇄ spells), 1 2 3 4 always cast the spells (keys: core/keys.js)
  // gamepad: hold LT + X Y B A = skills, hold LB + X Y B A = spells (those buttons do nothing else meanwhile) · touch: the Sk/Sp button
  padSkill = !!(gp && gp.buttons[6] && gp.buttons[6].value > 0.4); padSpell = !padSkill && gpDown(4); if (padSkill || padSpell) { gJump = false; gDash = false; gAtk = false; }
  const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
  const gElev = 0;   // (the D-pad no longer tilts the bow: up holds the tool ring)
  if (input.touch || !gp) readIntent.padAim = false;
  // D-pad down: tap = flask, hold = sheathe / draw
  let padFlask = false, padSheathe = false;
  if (gpDown(13)) { readIntent.dDown = readIntent.dDown || performance.now(); if (!readIntent.dHeld && performance.now() - readIntent.dDown > 350) { readIntent.dHeld = true; padSheathe = !P.drawing; } }
  else { if (readIntent.dDown && !readIntent.dHeld) padFlask = true; readIntent.dDown = 0; readIntent.dHeld = false; }
  const out = { sheathe: K.hit('sheathe') || !!input.sheathePress || padSheathe, sprint: K.down('dash') || !!input.dashHeld || !!(gp && !padSkill && !padSpell && gp.buttons[1] && gp.buttons[1].pressed), elevDelta: gElev, mx: rx * mx + fx * my, mz: rz * mx + fz * my, aim: null, drawHeld: false, fire: false, dash: K.hit('dash') || input.dashPress || gDash, jump: K.hit('jump') || input.jumpPress || gJump, elem: null, walk: K.down('walk') };
  // melee: LMB / J / touch Strike / gamepad X. Press edge triggers, holding charges the heavy swing (a touch tap always counts, even inside one frame)
  const bowLmb = !input.touch && leftBow && S.bowPC === 'aim' && (input.mouse.r || (P.drawing && !input.mouse.l && input.mouse.lTap));
  const atkNow = (!input.touch && !bowLmb && (input.mouse.l || input.mouse.lTap)) || K.down('strike') || input.atkHeld || gAtk;
  out.attackPress = (atkNow && !readIntent.prevAtk) || !!input.atkTap; out.attackHeld = atkNow; readIntent.prevAtk = atkNow || (bowLmb && input.mouse.l);
  if (!input.touch && K.hit('element')) out.elem = (P.elem + 1) % 4;   // V: next element (the HUD's element buttons can be clicked too)
  // guard: Q (PC) · RB (gamepad, when the bow isn't drawn) · the touch Guard button. Flask: 5 · D-pad down tap · touch flask
  const rbBow = !!(gp && gpDown(5) && (gDraw || P.drawing));
  const guardNow = (!input.touch && K.down('guard')) || !!input.guardHeld || !!(gp && gpDown(5) && !rbBow && !padSkill && !padSpell);
  out.guard = guardNow; out.guardPress = (guardNow && !readIntent.prevGuard) || !!input.guardTap; readIntent.prevGuard = guardNow;
  out.flask = K.hit('flask') || !!input.flaskPress || padFlask;
  // hands: swap a hand to its other slot (Y / B · D-pad right / left · the touch ⇄ chips)
  out.swapR = K.hit('swapR') || gpHit(15) || !!input.swapRPress; out.swapL = K.hit('swapL') || gpHit(14) || !!input.swapLPress;
  if (!input.touch && K.hit('page')) { kbPage ^= 1; sfx('chime', 0.25); }
  ['slot1', 'slot2', 'slot3', 'slot4'].forEach((a, i) => { if (K.hit(a)) { out.skill = i + kbPage * 4; out.skillSrc = 'kb'; skHold = { act: a }; } });
  ['spell1', 'spell2', 'spell3', 'spell4'].forEach((a, i) => { if (K.hit(a)) { out.skill = 4 + i; out.skillSrc = 'kb'; skHold = { act: a }; } });
  if (gp) [2, 3, 1, 0].forEach((b, i) => { const on = (padSkill || padSpell) && !!(gp.buttons[b] && gp.buttons[b].pressed); if (on && !skPrev[i]) { out.skill = i + (padSpell ? 4 : 0); out.skillSrc = 'pad'; skHold = { btn: b }; if (padSpell) lbUsed = true; } skPrev[i] = on; });
  { const q = skillbar.take(); if (q) { out.skill = q.slot; out.skillSrc = 'touch'; skHold = null; if (q.vec) out.skillDir = screenYaw(q.vec); } }
  if (pendingSkill != null) { out.skill = pendingSkill; out.skillSrc = 'kb'; out.skillAuto = true; skHold = null; pendingSkill = null; }
  // the wheel: PC hold G + flick (tap G = recast the last pick) · pad hold LB + right stick (tap LB = recast) · touch: see onWheel
  const castWheel = (i, src) => { if (i < 0 || !G.skills.loadout.wheel[i]) return; out.skill = 8 + i; out.skillSrc = src; out.skillAuto = true; skHold = null; };   // nothing stays held: charges and channels run by themselves
  if (!input.touch) {
    if (K.hit('wheel') && !wflick.active && state === 'play') { wflick.start(); wheelSrc = 'kb'; wheelO = [input.mouse.x, input.mouse.y]; }
    if (wheelSrc === 'kb') { if (input.pointerLocked()) wflick.move(input.mouse.ldx, input.mouse.ldy); else wflick.set(input.mouse.x - wheelO[0], input.mouse.y - wheelO[1]);
      if (!K.down('wheel')) { const r = wflick.end(); wheelSrc = null; if (r.pick >= 0) castWheel(r.pick, 'kb'); else if (r.tap) castWheel(lastWheel, 'kb'); } }
  }
  if (gp) {
    if (gpHit(4)) { lbT = 0; lbUsed = false; } if (gpDown(4)) lbT += 1 / 60;
    const sx = gp.axes[2] || 0, sy = gp.axes[3] || 0;
    if (padSpell && !wflick.active && Math.hypot(sx, sy) > 0.5) { wflick.start(); wheelSrc = 'pad'; lbUsed = true; }
    if (wheelSrc === 'pad') { if (Math.hypot(sx, sy) > 0.35) wflick.set(sx * 90, sy * 90);
      if (!gpDown(4)) { const r = wflick.end(); wheelSrc = null; if (r.pick >= 0) castWheel(r.pick, 'pad'); } }
    else if (!gpDown(4) && readIntent.lb && !lbUsed && lbT < 0.25) castWheel(lastWheel, 'pad');   // a quick tap of LB
    readIntent.lb = gpDown(4);
  }
  if (pendingWheel) { castWheel(pendingWheel.slot - 8, pendingWheel.src); pendingWheel = null; }
  // is the button that started the running cast still held? (charged and channelled spells)
  out.skillHeld = !!(skHold && (skHold.act ? K.down(skHold.act) : skHold.btn != null ? gpDown(skHold.btn) : false));
  if (pendingElem != null) { out.elem = pendingElem; pendingElem = null; }
  if (gp && gpHit(10)) out.elem = (P.elem + 1) % 4;   // L3 cycles the element (the D-pad left / right swap the hands)
  // tools: PC hold Tab + flick (tap Tab = previous), E = use · gamepad hold D-pad up + right stick (tap = previous), Y = use
  if (!input.touch) {
    if (K.hit('toolPick') && !flick.active) { flick.start(); toolSrc = 'kb'; toolO = [input.mouse.x, input.mouse.y]; }
    if (toolSrc === 'kb') { if (input.pointerLocked()) flick.move(input.mouse.ldx, input.mouse.ldy); else flick.set(input.mouse.x - toolO[0], input.mouse.y - toolO[1]);
      if (!K.down('toolPick')) { const r = flick.end(); toolSrc = null; if (r.pick >= 0) G.tools.equip(TOOL_ORDER[r.pick]); else if (r.tap) G.tools.swapPrev(); } }
  }
  if (gp) {
    if (gpHit(12) && !flick.active) { flick.start(); toolSrc = 'pad'; }
    if (toolSrc === 'pad') { const sx = gp.axes[2] || 0, sy = gp.axes[3] || 0; if (Math.hypot(sx, sy) > 0.35) flick.set(sx * 90, sy * 90);
      if (!gpDown(12)) { const r = flick.end(); toolSrc = null; if (r.pick >= 0) G.tools.equip(TOOL_ORDER[r.pick]); else if (r.tap) G.tools.swapPrev(); } }
  }
  const rbAim = !!(gp && gpDown(5) && (gDraw || P.drawing)), padActive = gp && (gAim || gDraw || rbAim), tpp = viewMode === 'third';
  if (tpp) {
    const touchBow = input.touch && !padActive; crossAim(out, touchBow ? 0.16 : 0.1);
    if (touchBow) { out.drawHeld = input.aimStick.on; if (input.aimPress && !input.aimStick.on) out.fire = true; }   // Bow button: hold = draw, tap = quick shot
    else mouseBow(out, gDraw);
    if (gp) readIntent.padAim = true;
  } else if (input.touch && !padActive) {
    if (input.aimStick.on && input.aimStick.drag) {   // hand aim; pulled gently onto a target within a few degrees
      const ax = input.aimStick.x, ay = input.aimStick.y, wx = rx * ax - fx * ay, wz = rz * ax - fz * ay;
      const mg = G.aim.magnet(Math.atan2(wx, wz)); out.aim = mg ? { x: mg.x, z: mg.z } : { x: P.x + wx * 10, z: P.z + wz * 10 }; out.aimTarget = mg; out.aimHold = true;
    }
    out.drawHeld = input.aimStick.on && input.aimStick.drag;
    // no explicit aim (hold still / tap): the nearest target, else the way you move, else where you face (Ashfall)
    const autoAim = () => { const t = G.aim.nearest(); out.aimTarget = t; if (t) return { x: t.x, z: t.z }; const ml = Math.hypot(out.mx, out.mz), fy = ml > 0.3 ? Math.atan2(out.mx, out.mz) : P.yaw; return { x: P.x + Math.sin(fy) * 8, z: P.z + Math.cos(fy) * 8 }; };
    if (input.aimStick.on && !input.aimStick.drag && (input.aimStick.held || performance.now() - input.aimStick.t0 > 140)) {
      input.aimStick.held = true; out.drawHeld = true; out.aimHold = true;
      out.aim = autoAim();
      out.elev = clamp(elevFromStick(input.aimStick.ey || 0), ELEV_MIN, ELEV_MAX);   // slide up = raise the bow (lob), down = aim at the ground near you
    }
    if (input.aimTap) { out.aim = autoAim(); out.fire = true; }
    if (!out.aim) { let best = null, bd = G.aimAssistOn() ? 6 : 0; for (const e of G.enemies.list) if (!e.dead) { const dd = Math.hypot(e.x - P.x, e.z - P.z); if (dd < bd) { bd = dd; best = e; } } out.aim = best ? { x: best.x, z: best.z } : { x: P.x + Math.sin(P.yaw) * 3, z: P.z + Math.cos(P.yaw) * 3 }; }
  } else if (gp && (gAim || gDraw || rbAim)) {
    readIntent.padAim = true; out.drawHeld = gDraw; out.aimHold = true;
    if (rbAim) {   // RB held while drawing: the right stick sets the trajectory (up = raise the bow); direction stays where it was
      const up = -(gp.axes[3] || 0); out.elev = clamp(elevFromStick(up), ELEV_MIN, ELEV_MAX);
      if (!readIntent.gAimV) readIntent.gAimV = [Math.sin(P.aimYaw), Math.cos(P.aimYaw)];
      out.aim = { x: P.x + readIntent.gAimV[0] * 10, z: P.z + readIntent.gAimV[1] * 10 };
    } else if (gAim) {
      const wx = rx * gAim[0] - fx * gAim[1], wz = rz * gAim[0] - fz * gAim[1], wl = Math.hypot(wx, wz) || 1;
      readIntent.gAimV = [wx / wl, wz / wl]; const mg = G.aim.magnet(Math.atan2(wx, wz)); out.aimTarget = mg;
      out.aim = mg ? { x: mg.x, z: mg.z } : { x: P.x + wx / wl * 10, z: P.z + wz / wl * 10 };
    } else {   // RT with the stick centred: the nearest target, else the way you move, else straight ahead (Ashfall)
      const t = G.aim.nearest(), ml = Math.hypot(out.mx, out.mz); out.aimTarget = t;
      if (t) out.aim = { x: t.x, z: t.z };
      else if (ml > 0.3) out.aim = { x: P.x + out.mx / ml * 8, z: P.z + out.mz / ml * 8 };
      else out.aim = { x: P.x + Math.sin(P.yaw) * 8, z: P.z + Math.cos(P.yaw) * 8 };
      if (!P.drawing) readIntent.gAimV = null;
    }
  }
  else {
    ndc.set(input.mouse.x / W * 2 - 1, -(input.mouse.y / H) * 2 + 1); ray.setFromCamera(ndc, camera); plane.constant = -(P.y + 1.3);
    if (ray.ray.intersectPlane(plane, hitP)) out.aim = { x: hitP.x, z: hitP.z };
    // hover targeting (ARPG style): a cursor over an enemy, boss or dummy aims at it, not at the ground behind it
    let best = null, bd = 1e9;
    const consider = (x, y, z, r, h, ref) => { for (const f of [0.35, 0.65]) { hv.set(x, y + h * f, z); const d = ray.ray.distanceToPoint(hv) - r - 0.45; if (d < 0 && d < bd) { bd = d; best = { x, z, ref }; } } };
    for (const e of G.enemies.list) if (!e.dead) consider(e.x, e.y + (e.ty || 0), e.z, e.r || 0.6, e.h || 1.8, e);
    for (const t of G.bosses.targets()) consider(t.x, t.y, t.z, t.r, t.h, t.ref);
    for (const d of G.dummies) consider(d.x, d.y, d.z, d.target ? 0.8 : 0.4, 2.1, d);
    if (best && G.aimAssistOn()) { out.aim = { x: best.x, z: best.z }; out.aimTarget = best; }   // (aim assist off: the cursor point exactly)
    mouseBow(out, null);
    if (input.wheel && P.drawing) out.elevDelta = -Math.sign(input.wheel) * 0.087;   // wheel while drawing: 5 degrees per notch
  }
  if (K.hit('view')) { setView(viewMode === 'third' ? 'iso' : 'third'); if (viewMode === 'third' && !input.touch) input.lockPointer(true); }
  if (K.hit('lock') || input.mouse.mClick || gpHit(11) || input.lockPress) {   // lock on: T / middle click / R3 / touch Lock (Q is guard)
    if (LOCK.ref) { LOCK.ref = null; sfx('ui'); } else if (acquireLock()) sfx('ui'); else if (viewMode === 'third') TP.yaw = P.yaw + Math.PI;   // nothing to lock: recentre
  }
  validateLock();
  if (viewMode === 'third') {   // third-person camera: mouse look (captured), right stick, touch auto-follow; a lock frames the target instead
    LOCK.switchT = Math.max(0, LOCK.switchT - 1 / 60);
    if (LOCK.ref) {
      if (LOCK.switchT <= 0 && Math.abs(input.mouse.ldx) > 40) { switchLock(Math.sign(input.mouse.ldx)); LOCK.switchT = 0.3; }
      if (LOCK.switchT <= 0 && Math.abs(input.look.dx) > 22) { switchLock(Math.sign(input.look.dx)); LOCK.switchT = 0.35; }
      const sx = gp ? gp.axes[2] || 0 : 0; if (LOCK.switchT <= 0 && Math.abs(sx) > 0.75) { switchLock(Math.sign(sx)); LOCK.switchT = 0.35; }
    } else {
      const dl = P.drawing ? S.drawLook ?? 1 : 1, ms = (S.lookMouse || 1) * dl;   // Controls: look sensitivity per input, and while drawing the bow
      if (toolSrc !== 'kb' && wheelSrc !== 'kb') TP.yaw -= input.mouse.ldx * 0.0024 * ms; if (toolSrc !== 'kb' && wheelSrc !== 'kb') TP.pitch = clamp(TP.pitch + input.mouse.ldy * 0.0018 * ms, TP_PMIN, 1.1);
      if (input.look.dx || input.look.dy) { const k = (S.touchLook || 1) * (P.drawing ? 0.65 * dl : 1) * (G.aim.magnet(camYawNow + Math.PI, 0.07) ? 0.55 : 1);   // slower while drawing and over a target (aim assist)
        TP.yaw -= input.look.dx * 0.0065 * k; TP.pitch = clamp(TP.pitch + input.look.dy * 0.005 * k, TP_PMIN, 1.1); }
      if (gp && toolSrc !== 'pad' && useSrc !== 'pad' && !padSpell) { const sx = gp.axes[2] || 0, sy = gp.axes[3] || 0; const gk = (S.lookPad || 1) * dl; if (Math.abs(sx) > 0.15) TP.yaw -= sx * 0.045 * gk; if (Math.abs(sy) > 0.15) TP.pitch = clamp(TP.pitch + sy * 0.03 * gk, TP_PMIN, 1.1); }
    }
  }
  if (input.mouse.mid && (input.mouse.mdx || input.mouse.mdy) && viewMode !== 'third') {   // middle-drag: orbit the isometric view
    { S.yaw = (S.yaw - input.mouse.mdx * 0.3 + 360) % 360; if (viewMode !== 'top') S.pitch = clamp(S.pitch + input.mouse.mdy * 0.2, 20, 85); dev.sync(); }
  }
  if (K.hit('armoury')) armoury.toggle();
  if (K.hit('grimoire')) grimoire.toggle();
  if (K.hit('map') || gpHit(8)) ($('#map').hidden ? openMap() : closeMap());
  if (K.hit('spawn')) { $('#spawnMenu').hidden = !$('#spawnMenu').hidden; $('#godCk').checked = !!S.god; }
  if (input.hit('`') || input.hit('f1')) { $('#dev').hidden = !$('#dev').hidden; dev.sync(); }
  if (gpHit(9)) { if (!$('#map').hidden) closeMap(); else openMenu(); }
  if (input.hit('escape')) { if (wflick.active) { wflick.end(); wheelSrc = null; } else if (grimoire.open) grimoire.toggle(false); else if (armoury.isOpen) armoury.close(); else if (!$('#spawnMenu').hidden) $('#spawnMenu').hidden = true; else if (!$('#map').hidden) closeMap(); else if (!$('#dev').hidden) $('#dev').hidden = true; else openMenu(); }
  const zw = P.drawing ? 0 : input.wheel; if (viewMode === 'third') { if (zw || input.pinch) TP.dist = clamp(TP.dist + (zw + input.pinch) * 0.6, 3, 14); } else if (zw || input.pinch) { S.dist = clamp(S.dist + (zw + input.pinch) * 1.4, 8, 40); dev.sync(); }
  // tool USE (separate from picking): tap = throw at the nearest foe in range (or ahead), hold = aim with the reticle,
  // let go = throw · cancel: right-click, dash, or (touch) let go on the ✕
  if (!input.touch && K.hit('toolUse') && G.tools.begin()) useSrc = 'kb';
  if (gp && gpHit(3) && !padSkill && !padSpell && G.tools.begin()) useSrc = 'pad';
  if (useSrc && G.tools.armed) {
    const toWorld = (sx, sy) => ({ x: rx * sx - fx * sy, z: rz * sx - fz * sy });
    if (useSrc === 'kb') G.tools.aimFrom({ abs: out.aim });
    else if (useSrc === 'pad') { const sx = gp ? gp.axes[2] || 0 : 0, sy = gp ? gp.axes[3] || 0 : 0; G.tools.aimFrom({ vec: { ...toWorld(sx, sy), m: Math.min(1, Math.hypot(sx, sy)) } }); }
    else G.tools.aimFrom(touchVec ? { vec: { ...toWorld(touchVec.x, touchVec.y), m: touchVec.m } } : null);
    const held = useSrc === 'kb' ? K.down('toolUse') : useSrc === 'pad' ? gpDown(3) : true;   // touch lets go through its button
    if ((useSrc === 'kb' && input.mouse.rTap) || out.dash) { G.tools.cancel(); useSrc = null; }
    else if (!held) { G.tools.release(); useSrc = null; }
  } else if (!G.tools.armed) useSrc = null;
  if (G.tools.armed) { out.drawHeld = false; out.fire = false; }   // aiming a tool: the bow waits
  // the left-hand button, whatever the hand holds: right click · RT · the touch left-hand button. A bow uses the bow
  // fields above; a shield, sword or seal reads leftHeld / leftPress (and the bow fields are cleared)
  { const lNow = !G.tools.armed && ((!input.touch && input.mouse.r) || gDraw || (input.touch && input.aimStick.on));
    const edge = lNow && !readIntent.prevLeft; let lp = edge;
    if (input.touch) { if (input.aimTap && !readIntent.lSaw) lp = true; readIntent.lSaw = lNow ? (readIntent.lSaw || edge) : false; }   // a tap inside one frame still counts, once
    else if (input.mouse.rTap && !input.mouse.r && !readIntent.prevLeft) lp = true;
    out.leftHeld = lNow; out.leftPress = lp && !G.tools.armed; readIntent.prevLeft = lNow;
    if (!leftBow) { out.drawHeld = false; out.fire = false; out.loose = false; out.aimHold = false; out.aimMode = false; out.elev = null; } }
  return out;
}

/* ---------- ambient particles ---------- */
function updAmbient(dt) {
  const kind = BIOMES[S.biome].particles, rate = { pollen: 14, motes: 10, fireflies: 6, embers: 18, ash: 12 }[kind] || 0;
  for (let i = 0; i < rate * dt * (tierName === 'low' ? 0.4 : 1); i++) {
    const x = camT.x + (Math.random() - 0.5) * 34, z = camT.z + (Math.random() - 0.5) * 26, y = world.heightAt(x, z) + 0.3 + Math.random() * 3;
    if (kind === 'pollen') particles.add.spawn({ x, y, z, vx: G.wind.x * 0.5, vz: G.wind.y * 0.5, vy: 0.05, drag: 0.2, life: 4, size: 0.05, a: 0.55, col: new THREE.Color('#fff6d8') });
    else if (kind === 'motes') particles.add.spawn({ x, y, z, vx: G.wind.x * 0.3, vz: G.wind.y * 0.3, vy: 0.1, drag: 0.2, life: 5, size: 0.06, a: 0.6, col: new THREE.Color('#ffd090') });
    else if (kind === 'fireflies') particles.add.spawn({ x, y: y * 0.6, z, vx: (Math.random() - 0.5) * 0.5, vz: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.3, drag: 0.1, life: 3 + Math.random() * 3, size: 0.09, a: 1, col: new THREE.Color('#c8ff8a') });
    else if (kind === 'ash') particles.add.spawn({ x, y: y + 2, z, vx: G.wind.x * 0.4, vz: G.wind.y * 0.4, vy: -0.25, drag: 0.3, life: 6, size: 0.05, a: 0.45, col: new THREE.Color('#e8e4dc') });
    else if (kind === 'embers') particles.add.spawn({ x, y: world.heightAt(x, z) + 0.2, z, vx: G.wind.x, vz: G.wind.y, vy: 0.8 + Math.random(), g: -0.2, drag: 0.4, life: 3, size: 0.06, a: 0.9, col: new THREE.Color(Math.random() < 0.5 ? '#ff7a2a' : '#ffb04a') });
  }
}

/* ---------- loop ---------- */
let last = performance.now(), T = 0, ema = 16, bad = 0, good = 0, fpsAcc = 0, fpsN = 0;
function autoQuality(ms, dt) {
  ema = lerp(ema, ms, 0.05); fpsAcc += ms; fpsN++;
  if (fpsN >= 30) { const f = $('#fpsOut'); if (f) f.textContent = `${(1000 / (fpsAcc / fpsN)).toFixed(0)} fps · ${tierName} · ${renderer.info.render.calls} draws · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris` + (G.bosses.active && !G.bosses.active.dead ? ` · boss ${Math.max(0, Math.round(G.bosses.active.hp))}/${G.bosses.active.max} (phase ${G.bosses.active.phase})` + (G.bosses.active.brain ? ` · reads: ${BRAIN.readout(G.bosses.active.brain)}` : '') : '') + (G.enemies.list.length ? ` · ${G.enemies.list.filter(e => !e.dead).length} foes (${G.enemies.list.filter(e => !e.dead).map(e => Math.round(e.hp)).join('/')} hp)` : ''); fpsAcc = fpsN = 0; }
  if (S.quality !== 'auto' || state !== 'play') return;
  const i = TIER_ORDER.indexOf(tierName);
  if (ema > 24) { bad += dt; good = 0; if (bad > 3 && i > 0) { tierName = TIER_ORDER[i - 1]; bad = 0; applyTier(); } }
  else { bad = 0; if (ema < 14) { good += dt; if (good > 15 && i < 2 && tierUps < 2) { tierName = TIER_ORDER[i + 1]; tierUps++; good = 0; applyTier(); } } else good = 0; }
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - last; last = now; const rdt = Math.min(0.05, raw / 1000);
  if (raw < 150) autoQuality(raw, rdt);
  input.poll();
  T += rdt;
  if (slowT > 0) { slowT -= rdt; if (slowT <= 0) slowK = 1; }
  let dt = rdt * S.timeScale * (slowT > 0 ? slowK : 1) * (wflick.visible ? 0.3 : 1);   // the wheel slows time
  if (hitstopT > 0) { hitstopT -= rdt; dt = 0; }
  if (state === 'menu' && input.gp && (gpHit(9) || gpHit(0)) && !$('#bPlay').disabled) startSandbox();
  if (state === 'play') { const intent = readIntent(); if (G.armouryOpen) calmIntent(intent); if ($('#map').hidden) player.update(dt, intent); G.tools.update(dt); zoneCheck(); updHud(); }
  else { knight.update({ dt: rdt, move: 0, speed: 0, aim: false, aimYaw: P.yaw, yaw: P.yaw, draw: 0, perfect: false, dashT: 0, elemCol: ELEM[P.elem].col, wind: G.wind, canFire: true }); }
  flick.update(rdt); toolRing.render({ touchAiming: useSrc === 'touch' && G.tools.armed && G.tools.armed.aiming, equipped: G.tools.equipped, cdFrac: G.tools.cdFrac, center: input.pointerLocked() || !toolO ? [W / 2, H / 2] : toolO, W, H });
  G.enemies.update(dt, P, !!S.passive || state !== 'play'); G.bosses.update(state === 'play' ? dt : 0, P); if (state === 'play') { G.chemWorld.update(dt); G.puzzles.update(dt); G.elemental.update(dt, P); } G.fx.update(dt); G.vfx.update(dt); G.tele.update(dt); G.tells.update(dt);
  applyDark();
  for (const d of G.dummies) { d.wobV += (-d.wob * 60 - d.wobV * 6) * rdt; d.wob += d.wobV * rdt; const dir = d.wobDir || 0; if (!d.target) d.body.rotation.set(Math.cos(dir) * d.wob * 0.25, 0, -Math.sin(dir) * d.wob * 0.25); }
  FOLIAGE_U.uTime.value = T; FOLIAGE_U.uPlayer.value.set(P.x, P.y, P.z);
  water.userData.tick(T); sky.userData.tick(T, camera);
  if (grass) { const R = (state === 'menu' ? 60 : viewMode === 'third' ? 70 : S.dist * distK * 2.4 + 8) ** 2; for (const c of grass.children) c.visible = (c.userData.c[0] - camT.x) ** 2 + (c.userData.c[1] - camT.z) ** 2 < R; }
  updAmbient(rdt); particles.update(dt || rdt * 0.05); updLights(rdt, T); updCamera(rdt); updNums(rdt);
  if (!$('#map').hidden) map.draw(P.x, P.z, P.yaw);
  wflick.update(rdt); wheel.render({ center: wheelSrc === 'kb' && !input.pointerLocked() ? wheelO : wheelSrc === 'touch' ? wheelO : [W / 2, H / 2], W, H, last: lastWheel });
  { const Hn = G.handsNow && G.handsNow(), hs = G.hands && G.hands();   // the hands plate (PC) and the touch left-hand button label
    if (Hn && hs) { const key = JSON.stringify(hs) + K.name('swapL') + K.name('swapR');
      if (key !== updHud.handsKey) { const flash = updHud.handsKey != null; updHud.handsKey = key; const nm = id => GEAR_ITEMS[id].name, rows = $('#handsP').querySelectorAll('.hr');
        [['l', 'swapL', 'Right click'], ['r', 'swapR', 'Left click']].forEach(([s, k, btn], i) => { const r = rows[i], a = hs[s][hs[s + 'i']], o = hs[s][1 - hs[s + 'i']];
          r.querySelector('kbd').textContent = btn; r.querySelector('b').textContent = nm(a); r.querySelector('s').textContent = o !== 'none' ? K.name(k) + ' ⇄ ' + nm(o) : ''; });
        const lab = { bow: 'Bow', shield: 'Block', sword: 'Slash', seal: 'Cast', none: '—' }[Hn.fL]; $('#aim i').dataset.l = lab;
        const prev = updHud.handsPrev; updHud.handsPrev = hs;   // the touch loadout bar: what each hand holds, what a tap swaps to
        for (const [s, id] of [['l', '#swapLB'], ['r', '#swapRB']]) { const b = $(id); if (!b) continue; const a = hs[s][hs[s + 'i']], o = hs[s][1 - hs[s + 'i']];
          b.querySelector('b').textContent = nm(a); b.querySelector('s').textContent = o !== 'none' ? '⇄ ' + nm(o) : 'no second item'; b.classList.toggle('solo', o === 'none');
          if (prev && prev[s][prev[s + 'i']] !== a) { b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 400); } }
        if (flash) { $('#handsP').classList.add('flash'); setTimeout(() => $('#handsP').classList.remove('flash'), 350); } } } }
  skillbar.update({ page: padSpell ? 1 : padSkill ? 0 : input.touch ? 0 : kbPage, armed: padSkill || padSpell, keys: SLOT_KEYS, pageKey: K.name('page') });
  { const sa = state === 'play' ? skillbar.aiming() : null; G.vfx.aim(sa ? { x: P.x, z: P.z, yaw: screenYaw(sa.vec), shape: ABILITIES[G.skills.refId(sa.slot)].shape, col: ELEM[P.elem].col } : null); }
  if (flT > 0) { flT = Math.max(0, flT - rdt); fxFlash.style.opacity = (flA * (flT / flD) ** 1.5).toFixed(3); if (flT <= 0) flA = 0; }
  abA *= Math.exp(-rdt * 7); post.grade.uniforms.uAb.value = abA > 0.0005 ? abA : 0;
  post.grade.uniforms.uHurt.value = Math.min(1, P.hurtT * 2.2 + (P.hp > 0 && P.hp < 30 ? 0.25 + Math.sin(T * 6) * 0.1 : 0));
  const occ = S.occlusion || 'silhouette';
  { const panels = !$('#map').hidden || !$('#dev').hidden || !$('#spawnMenu').hidden || G.armouryOpen || G.skillPanelOpen;
    const wantPL = viewMode === 'third' && state === 'play' && !input.touch && !panels;
    if (!wantPL && input.pointerLocked()) input.lockPointer(false);
    const xh = $('#xhair'); xh.hidden = !(viewMode === 'third' && state === 'play' && !LOCK.ref && !panels);
    if (!xh.hidden) { const dr = P.drawing, s = dr ? 3 + 15 * (1 - P.draw) : 9; xh.style.setProperty('--s', s.toFixed(1) + 'px');   // bloom: wide at the start of a draw, tight at full draw
      xh.classList.toggle('full', dr && P.draw >= 1); xh.classList.toggle('perfect', dr && P.draw >= 1 && P.fullT <= 0.2); xh.classList.toggle('far', !!(dr && P.aimPt && P.aimReach === false)); }   // far (red): something between the bow and the crosshair point would stop the arrow
    input.tpp = viewMode === 'third' && state === 'play'; if (document.body.classList.contains('tpp') !== input.tpp) document.body.classList.toggle('tpp', input.tpp);
    const ld = $('#lockDot'); if (LOCK.ref && state === 'play') { const p = lockPoint(LOCK.ref); lv.set(p.x, p.y, p.z).project(camera); ld.hidden = lv.z > 1; ld.style.left = ((lv.x + 1) / 2 * W) + 'px'; ld.style.top = ((1 - lv.y) / 2 * H) + 'px'; } else ld.hidden = true; }
  updXray(renderer, camera, P.x, P.y, P.z, state === 'play' && !P.ghost && !G.noXray && (occ !== 'silhouette' || viewMode === 'third'), viewMode === 'third' && state === 'play');
  knight.setSilhouette(state === 'play' && viewMode !== 'third' && !P.ghost && !G.noXray && occ !== 'cutout');   // the ghosted outline behind obstacles is an isometric aid only
  if (G.camHook) G.camHook(camera);   // test tools: frame a shot (screenshot scripts)
  if (TIERS[tierName].post) post.composer.render(rdt); else renderer.render(scene, camera);
  input.endFrame();
}

/* ---------- boot ---------- */
buildHud(); resize();
player.teleport(80, 118); camT.set(80, 3, 108);
applyLook(); setGhost(!!S.ghost);
ready.then(() => { $('#loading').hidden = true; $('#bPlay').disabled = false; }).catch(e => { console.error(e); $('#loading').textContent = 'Could not load assets: ' + e.message; });
requestAnimationFrame(frame);
const dbgRay = new THREE.Raycaster(), dbgDown = new THREE.Vector3(0, -1, 0);
window.__S = { get TP() { return TP; }, knight, feet: () => knight.dbgFeet(), groundRay: (x, z) => { dbgRay.set(new THREE.Vector3(x, 60, z), dbgDown); const h = G.terrain ? dbgRay.intersectObject(G.terrain, true)[0] : null; return h ? h.point.y : world.heightAt(x, z); }, legs: () => knight.dbgLegs(), get distK() { return distK; }, get P() { return P; }, get arrows() { return player.arrows; }, S, world, ZONES, G, spawn: k => spawnWave(k), boss: k => startBoss(k), get state() { return state; }, start: startSandbox, teleport: (x, z) => player.teleport(x, z), setBiome: b => { S.biome = b; applyLook(); }, setTier: t => { S.quality = t; tierName = t === 'auto' ? tierName : t; applyTier(); }, get tier() { return tierName; }, setGhost, applyLook, ready, renderer, camera };
