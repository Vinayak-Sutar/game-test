// Bosses rebuilt in 3D. Each keeps its 2D identity but the arena now reacts:
//  Thornback — armoured face; bait its charge into a pillar to daze it (the pillar shatters). Phase 2 chains charges.
//  Cinder Golem — fire heals it; 3 Frost hits cool it (armour cracks, ×2 damage); Ember on a cooled golem = Steam.
//                 Its slams and lobbed magma leave lava pools; Frost arrows crust them over.
//  Gloom Moth — bark shell blocks damage until a reaction (Frost→Ember = Steam) or a charged heavy swing breaks it.
//               Phase 2 calls Lantern Mites and draws ground lines; phase 3 snuffs the braziers and the arena goes dark:
//               it only takes full damage near a lit brazier (relight with Ember arrows) or after a Glow arrow.
//  Bramble Warden — rooted bramble colossus. Its thorn armour shrugs off hits (×0.25) until it burns: Ember (or fire on
//               the ground around it) sets it ablaze for 8 s — armour ×1.6, its heart (back) ×2.2. Frost on the fire = Steam
//               (big hit, puts the fire out). Root lanes, thorn volleys, a vine sweep you jump over. Phase 2 it burrows
//               under you and seeds Puffcaps — burst one by the burning Warden for a Toxic Burst (×2.4).
//  Hollow Duelist — a fencer on guard: frontal sword hits are parried (it ripostes), frontal arrows are deflected back.
//               Flank it, break its guard with a heavy/finisher, or hit it while it's open after a combo/thrust.
//               Sword-deflect its own orbs back for a stagger. Phase 2 it splits: one copy is a decoy (one hit kills it,
//               a Glow hit reveals which is which) and it learns a leaping slam.
// Melee reaches the Moth only when it is low (after a dive). Arrows always reach.
import * as THREE from 'three';
import { clamp, lerp, damp, angDiff } from '../core/util.js';
import { sfx } from '../core/audio.js';
import { rimify } from './tells.js';
import { createBalance, addBalance, tickBalance, hitBalance, backfires, CRIT, BREAK_T, GB } from '../logic/combat.js';
import * as BR from '../logic/bossbrain.js';

const AC = { x: 86, z: 32 }, LEASH = 14.5;
const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, flatShading: true, ...extra });
const glow = (col, k = 4) => new THREE.MeshStandardMaterial({ color: '#000', emissive: col, emissiveIntensity: k });
const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

/* ---------------- models ---------------- */
function thornModel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const hide = flat('#4c5244'), plate = flat('#a49c8e'), thorn = flat('#2c3426'), eye = glow('#ff6a2a', 5), hoof = flat('#2a2622');
  const torso = add(body, new THREE.DodecahedronGeometry(1.3, 0), hide, 0, 1.45, -0.1); torso.scale.set(1.05, 0.8, 1.45);
  const head = new THREE.Group(); head.position.set(0, 1.25, 1.65); body.add(head);
  const shield = add(head, new THREE.IcosahedronGeometry(1, 0), plate, 0, 0.15, 0.1); shield.scale.set(1.15, 0.85, 0.5);
  for (const s of [-1, 1]) { const h = add(head, new THREE.ConeGeometry(0.16, 0.9, 5), plate, s * 0.75, 0.55, 0.25); h.rotation.set(0.9, 0, -s * 0.5); add(head, new THREE.OctahedronGeometry(0.08, 0), eye, s * 0.38, -0.32, 0.45); }
  const r = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 14; i++) { const c = add(body, new THREE.ConeGeometry(0.13, r(0.5, 0.9), 4), thorn, r(-0.8, 0.8), 2.1 + r(-0.1, 0.25), r(-1.4, 1.0)); c.rotation.set(r(-0.5, 0.3), 0, r(-0.4, 0.4)); }
  const legs = [[-0.75, 0.9], [0.75, 0.9], [-0.75, -1.0], [0.75, -1.0]].map(([x, z]) => { const L = new THREE.Group(); L.position.set(x, 1.0, z); body.add(L); add(L, new THREE.CylinderGeometry(0.2, 0.26, 1.0, 5), hide, 0, -0.45, 0); add(L, new THREE.CylinderGeometry(0.3, 0.32, 0.18, 5), hoof, 0, -0.92, 0); return L; });
  const weakMat = glow('#ffcf6a', 1.6), weak = new THREE.Group(); body.add(weak);   // weak point: soft plates along the back, they glow
  for (const [y, z, s, tx] of [[2.47, -0.6, 0.46, -0.15], [2.31, -1.2, 0.4, -0.4], [2.02, -1.7, 0.32, -0.75]]) { const w = add(weak, new THREE.OctahedronGeometry(s, 0), weakMat, 0, y, z); w.scale.set(1.3, 0.3, 1); w.rotation.x = tx; }   // on the hide of its back, following the slope
  return { g, body, head, legs, mats: [hide, thorn], plate, eye, weakMat, scale: 1 };
}
function golemModel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const rock = flat('#2f2a28'), rock2 = flat('#3e3632'), magma = glow('#ff7a2a', 3.5), core = glow('#ffb04a', 6);
  const torso = add(body, new THREE.IcosahedronGeometry(1.25, 0), rock, 0, 2.5, 0); torso.scale.set(1.25, 1.1, 0.95);
  add(body, new THREE.IcosahedronGeometry(0.45, 0), core, 0, 2.6, 0.75);
  add(body, new THREE.DodecahedronGeometry(0.55, 0), rock2, 0, 3.75, 0.15);
  for (const s of [-1, 1]) add(body, new THREE.OctahedronGeometry(0.09, 0), core, s * 0.2, 3.8, 0.62);
  // magma seams: thin glowing slabs across the torso
  for (let i = 0; i < 7; i++) { const m = add(body, new THREE.BoxGeometry(0.07, 0.55 + Math.random() * 0.5, 0.07), magma, (Math.random() - 0.5) * 1.8, 2.2 + Math.random() * 0.9, 0.95 + Math.random() * 0.1); m.rotation.z = (Math.random() - 0.5) * 1.2; m.castShadow = false; }
  const arms = [-1, 1].map(s => { const A = new THREE.Group(); A.position.set(s * 1.55, 3.0, 0); body.add(A); add(A, new THREE.CylinderGeometry(0.32, 0.4, 1.4, 6), rock2, 0, -0.6, 0); const f = add(A, new THREE.DodecahedronGeometry(0.62, 0), rock, 0, -1.5, 0.1); return A; });
  for (const s of [-1, 1]) add(body, new THREE.CylinderGeometry(0.42, 0.5, 1.4, 6), rock2, s * 0.6, 0.7, 0);
  return { g, body, arms, mats: [rock, rock2], magma, core, scale: 1 };
}
function wingTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#3a2c3c'; g.beginPath(); g.moveTo(0, 128); g.bezierCurveTo(40, 0, 230, -10, 256, 70); g.bezierCurveTo(240, 190, 120, 256, 0, 140); g.fill();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(20,10,24,${0.3 + Math.random() * 0.3})`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 130); g.quadraticCurveTo(120, 60 + i * 8, 256, 40 + i * 12); g.stroke(); }
  g.fillStyle = '#a85a74'; g.beginPath(); g.arc(150, 95, 34, 0, 7); g.fill(); g.fillStyle = '#1a1016'; g.beginPath(); g.arc(150, 95, 18, 0, 7); g.fill(); g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(156, 90, 6, 0, 7); g.fill();
  g.strokeStyle = '#d8b878'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 128); g.bezierCurveTo(40, 0, 230, -10, 256, 70); g.bezierCurveTo(240, 190, 120, 256, 0, 140); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let WT = null;
function mothModel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const fur = flat('#3a2e3a'), bark = flat('#6a5644'), eye = glow('#ffd36b', 5);
  WT = WT || wingTexture();
  const wingMat = new THREE.MeshStandardMaterial({ map: WT, side: THREE.DoubleSide, alphaTest: 0.4, roughness: 0.9, flatShading: true });
  const thorax = add(body, new THREE.OctahedronGeometry(0.75, 0), fur, 0, 0, 0); thorax.scale.set(0.9, 0.8, 1.6);
  add(body, new THREE.IcosahedronGeometry(0.5, 0), fur, 0, 0.1, 1.2);
  for (const s of [-1, 1]) { add(body, new THREE.OctahedronGeometry(0.17, 0), eye, s * 0.3, 0.2, 1.55); const an = add(body, new THREE.CylinderGeometry(0.02, 0.03, 1.1, 4), fur, s * 0.25, 0.7, 1.6); an.rotation.set(-0.6, 0, -s * 0.4); }
  const shell = add(body, new THREE.IcosahedronGeometry(1.15, 1), bark, 0, 0.15, -0.1); shell.scale.set(1.05, 0.9, 1.5);
  { const p = shell.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(p.getX(i) * 9) * Math.cos(p.getZ(i) * 7)) * 0.12; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } shell.geometry.computeVertexNormals(); }
  const wings = [];
  for (const s of [-1, 1]) for (const [w, h, z, k] of [[3.6, 2.6, 0.3, 1], [2.4, 1.8, -0.9, 0.7]]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.4, 0.15, z); body.add(pivot);
    const geo = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(s * w / 2, 0, 0);
    if (s < 0) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    const m = add(pivot, geo, wingMat); m.castShadow = true; wings.push({ pivot, s, k });
  }
  const heartMat = glow('#ffe3a0', 5), heart = add(body, new THREE.IcosahedronGeometry(0.32, 1), heartMat, 0, 0.35, 0.2); heart.visible = false;   // weak point when exposed
  return { g, body, wings, shell, mats: [fur, bark], eye, heart, heartMat, scale: 1 };
}

function wardenModel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const bark = flat('#4a3a2c'), moss = flat('#3e5a34'), leaf = flat('#5a7a3a'), eye = glow('#d6ff6a', 5), bulbM = glow('#ff9ad0', 2.5);
  const thornM = new THREE.MeshStandardMaterial({ color: '#2e2a1c', roughness: 0.8, flatShading: true, emissive: '#ff5a1a', emissiveIntensity: 0 });
  const trunk = add(body, new THREE.DodecahedronGeometry(1.4, 0), bark, 0, 1.75, 0); trunk.scale.set(1.15, 1.35, 1);
  for (const s of [-1, 1]) add(body, new THREE.IcosahedronGeometry(0.75, 0), moss, s * 1.25, 2.75, 0.1);
  const head = add(body, new THREE.IcosahedronGeometry(0.72, 0), bark, 0, 3.35, 0.6); head.scale.set(1.1, 0.85, 1);
  for (const s of [-1, 1]) add(body, new THREE.OctahedronGeometry(0.13, 0), eye, s * 0.3, 3.4, 1.22);
  const bulb = add(body, new THREE.IcosahedronGeometry(0.55, 1), bulbM, 0, 4.1, -0.35);
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, r = add(body, new THREE.CylinderGeometry(0.12, 0.3, 1.6, 5), bark, Math.sin(a) * 1.3, 0.35, Math.cos(a) * 1.2); r.rotation.set(Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9); }
  // bramble armour: thorns over the trunk + leaves closed over the heart bulb
  const armour = new THREE.Group(); body.add(armour); const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 36; i++) { const a = Math.random() * 6.28, y = -0.75 + Math.random() * 1.55, n = new THREE.Vector3(Math.sin(a), y * 0.55, Math.cos(a)).normalize(); const c = add(armour, new THREE.ConeGeometry(0.12, 0.7 + Math.random() * 0.5, 4), thornM, n.x * 1.5, 1.75 + y * 1.4, n.z * 1.3); c.quaternion.setFromUnitVectors(up, n); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, l = add(armour, new THREE.OctahedronGeometry(0.5, 0), leaf, Math.sin(a) * 0.5, 4.15, -0.35 + Math.cos(a) * 0.5); l.scale.set(0.55, 0.9, 0.16); l.lookAt(0, 5.4, -0.35); }
  const arms = [-1, 1].map(s => { const A = new THREE.Group(); A.position.set(s * 1.55, 2.6, 0.3); body.add(A);
    for (let k = 0; k < 4; k++) { const sg = add(A, new THREE.CylinderGeometry(0.2 - k * 0.035, 0.24 - k * 0.035, 0.75, 5), moss, 0, -0.35 - k * 0.68, k * 0.12); sg.rotation.x = k * 0.12; const t = add(A, new THREE.ConeGeometry(0.06, 0.3, 4), thornM, s * 0.18, -0.4 - k * 0.68, k * 0.12); t.rotation.z = -s * 1.2; }
    return A; });
  return { g, body, armour, bulb, bulbM, arms, mats: [bark, moss, leaf], eye, thornM, scale: 1 };
}
function duelistModel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(1.35);
  const cloth = flat('#2a2630'), capeM = flat('#2a2630', { side: THREE.DoubleSide }), plate = flat('#5a5866', { metalness: 0.5, roughness: 0.45 }), mask = flat('#e6e0d4'), eye = glow('#7fe6ff', 6);
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#cfd8e0', metalness: 1, roughness: 0.15, emissive: '#7fe6ff', emissiveIntensity: 0.4, flatShading: true });
  add(body, new THREE.CylinderGeometry(0.3, 0.22, 0.75, 6), cloth, 0, 1.4, 0);
  const chest = add(body, new THREE.IcosahedronGeometry(0.36, 0), plate, 0, 1.64, 0.03); chest.scale.set(1.1, 0.8, 0.7);
  for (const s of [-1, 1]) { const p = add(body, new THREE.IcosahedronGeometry(0.17, 0), plate, s * 0.36, 1.82, 0); p.scale.set(1.2, 0.7, 1); }
  const head = add(body, new THREE.IcosahedronGeometry(0.19, 1), mask, 0, 2.06, 0.02); head.scale.set(0.9, 1.15, 0.95);
  add(body, new THREE.BoxGeometry(0.2, 0.025, 0.03), eye, 0, 2.08, 0.18);
  const hood = add(body, new THREE.IcosahedronGeometry(0.26, 0), cloth, 0, 2.12, -0.07); hood.scale.set(1, 1.15, 1.05);
  const skirt = add(body, new THREE.CylinderGeometry(0.24, 0.44, 0.55, 6, 1, true), capeM, 0, 0.98, 0);
  const cape = add(body, new THREE.PlaneGeometry(0.72, 1.35).translate(0, -0.6, 0), capeM, 0, 1.85, -0.26); cape.rotation.x = 0.12;
  const legs = [-1, 1].map(s => { const L = new THREE.Group(); L.position.set(s * 0.13, 1.0, 0); body.add(L); add(L, new THREE.CylinderGeometry(0.08, 0.065, 0.95, 5), cloth, 0, -0.47, 0); add(L, new THREE.BoxGeometry(0.13, 0.1, 0.26), plate, 0, -0.95, 0.05); return L; });
  const arm = s => { const A = new THREE.Group(); A.position.set(s * 0.37, 1.78, 0); body.add(A); add(A, new THREE.CylinderGeometry(0.065, 0.055, 0.6, 5), cloth, 0, -0.3, 0); add(A, new THREE.IcosahedronGeometry(0.07, 0), plate, 0, -0.62, 0); return A; };
  const armR = arm(1), armL = arm(-1);
  const sword = new THREE.Group(); sword.position.set(0, -0.62, 0); armR.add(sword);
  add(sword, new THREE.BoxGeometry(0.2, 0.03, 0.05), plate, 0, 0.02, 0);
  const bl = add(sword, new THREE.BoxGeometry(0.06, 1.45, 0.022), bladeMat, 0, 0.78, 0); bl.castShadow = true;
  sword.rotation.x = 1.3;
  return { g, body, armR, armL, legs, sword, cape, mats: [cloth, plate, mask], eye, bladeMat, scale: 1.35 };
}

/* ---------------- boss controller ---------------- */
export function createBosses(G) {
  const { scene, world, particles } = G;
  let B = null, LP = null; const lobs = [], pools = [], lines = [], spikes = [], clouds = [];
  const groundY = (x, z) => world.heightAt(x, z);
  const bar = () => document.querySelector('#bossbar');
  // lava: dark crust with glowing veins (noise-cut emissive), pulsing
  let LAVA = null;
  const lavaTex = () => { if (LAVA) return LAVA; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,${120 + Math.random() * 100 | 0},40,${0.6 + Math.random() * 0.4})`; g.lineWidth = 2 + Math.random() * 5; g.beginPath(); let x = Math.random() * 128, y = Math.random() * 128; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
    const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(255,160,60,.55)'); gr.addColorStop(1, 'rgba(255,80,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    LAVA = new THREE.CanvasTexture(c); LAVA.colorSpace = THREE.SRGBColorSpace; return LAVA; };
  const poolMat = () => new THREE.MeshStandardMaterial({ color: '#1a0a06', emissive: '#ffffff', emissiveMap: lavaTex(), emissiveIntensity: 2.2, roughness: 0.7, transparent: true, opacity: 0.95, flatShading: true });
  const crustMat = flat('#3a3430');

  const DEF = {
    thorn: { name: 'Thornback', hp: 520, r: 1.5, model: thornModel, label: b => b.st === 'dazed' ? 'dazed!' : b.phase === 2 ? 'enraged' : 'armoured face' },
    golem: { name: 'Cinder Golem', hp: 650, r: 1.5, model: golemModel, label: b => b.coolT > 0 ? 'cooled!' : `white hot · frost ${b.cool}/3` },
    warden: { name: 'Bramble Warden', hp: 760, r: 1.7, h: 4.4, hyMode: true, rise: true, model: wardenModel, cols: ['#4a3a2c', '#3e5a34', '#ff9ad0'],
      label: b => b.hy < -1 ? 'burrowing…' : b.burnT > 0 ? 'ablaze — heart exposed!' : b.phase === 2 ? 'uprooted · bramble armour' : 'bramble armour — burn it' },
    duelist: { name: 'The Hollow Duelist', hp: 620, r: 0.85, h: 3.1, hyMode: true, model: duelistModel, cols: ['#2a2630', '#5a5866', '#7fe6ff'],
      label: b => b.st === 'open' || b.st === 'stagger' ? 'open!' : b.phase === 2 ? (b.decoy ? 'which one is real?' : 'it will split again') : 'on guard — flank, break or deflect' },
    moth: { name: 'The Gloom Moth', hp: 900, r: 1.4, model: mothModel, label: b => b.phase === 1 ? (b.shell ? 'bark shell' : 'exposed!') : b.phase === 2 ? 'the swarm' : (exposed(b) ? 'revealed!' : 'in the dark') },
  };

  function arenaReset(intact) {
    for (const p of G.arenaPillars) { p.obj.visible = true; p.col.h = 6; p.broken = false; p.obj.scale.set(1, 1, 1); }
    for (const f of arenaFires()) f.lit = true;
  }
  const arenaFires = () => G.fires.filter(f => Math.hypot(f.x - AC.x, f.z - AC.z) < 20);
  function start(kind) {
    end(true);
    const D = DEF[kind], M = D.model(), y = groundY(AC.x, AC.z);
    B = { kind, D, M, x: AC.x, z: AC.z - 2, y, hy: D.rise ? -5 : 12, burnT: 0, decoy: null, decoyT: 0, side: 1, yaw: 0, hp: D.hp, max: D.hp, r: D.r, phase: 1, st: 'intro', t: 2.2, flash: 0, pop: 0, dead: false, deathT: 0,
      bal: createBalance('boss'), cnt: 0, cool: 0, coolT: 0, shell: true, shellT: 0, litT: 0, frostT: -9, atkI: 0, sa: 0, sT: 0, f1: false, f2: false, dir: 0, chain: false, hitP: false, wing: 0, landed: false, wkT: 0 };
    B.brain = BR.createBrain(); B.seen = { dash: false, drink: false };   // logic/bossbrain.js: how the player fights this boss
    B.rim = rimify(M.mats); M.g.position.set(B.x, y + B.hy, B.z); scene.add(M.g);
    arenaReset(true);
    bar().hidden = false; bar().querySelector('b').textContent = D.name;
    bar().querySelector('.pips').style.background = kind === 'moth' ? 'linear-gradient(90deg,transparent calc(33.3% - 1px),#e9d9c0 0 calc(33.3% + 1px),transparent 0 calc(66.6% - 1px),#e9d9c0 0 calc(66.6% + 1px),transparent 0)' : 'linear-gradient(90deg,transparent calc(50% - 1px),#e9d9c0 0 calc(50% + 1px),transparent 0)';
    G.toast(D.name, 'guardian of the shard'); sfx('whoosh'); G.shake(0.4);
    if (G.refillFlasks) G.refillFlasks();   // every attempt starts with full flasks
  }
  function end(silent) {
    if (B) { scene.remove(B.M.g); if (B.decoy) scene.remove(B.decoy.M.g); if (B.tele) B.tele.kill = true; } B = null;
    for (const k of spikes) scene.remove(k.m); spikes.length = 0;
    for (const l of lobs) { scene.remove(l.m); if (l.tele) l.tele.kill = true; } lobs.length = 0;
    for (const p of pools) scene.remove(p.m); pools.length = 0;
    for (const c of clouds) scene.remove(c.m); clouds.length = 0;
    for (const l of lines) if (l.tele) l.tele.kill = true; lines.length = 0;
    G.dark = 0; if (bar()) bar().hidden = true;
    if (G.arenaPillars) arenaReset(true);
  }
  const exposed = b => b.litT > 0 || arenaFires().some(f => f.lit && Math.hypot(f.x - b.x, f.z - b.z) < 6);

  /* damage in */
  function damage(dmg, dx, dz, knock, meta = {}) {
    const b = B; if (!b || b.dead || b.st === 'intro') return;
    let k = 1, note = null;
    const el = meta.el;
    if (b.brain) BR.observe(b.brain, meta.melee ? 'melee' : 'ranged');   // what the player hits it with
    // BACKFIRE: the opposite element into its charge (Frost into the Golem's magma fist, Glow into the Warden's spores)
    const ch = b.charge, chEl = ch && !ch.kill && ch.t <= ch.dur ? ch.o.el : null, bf = el != null && backfires(chEl, el);
    if (bf) { ch.kill = true; b.charge = null; if (b.tele) { b.tele.kill = true; b.tele = null; } }
    // counters: Pierce Step and Vault Stomp make it stumble out of its attack; a deflect rocks the Duelist
    if (meta.stumble || meta.recoil) {
      if (b.kind === 'thorn' && (b.st === 'charge' || b.st === 'wind') && meta.stumble) daze(b, 1.4);
      else if (b.kind === 'moth' && (b.st === 'dive' || b.st === 'divew') && meta.stumble) { b.st = 'rest'; b.t = 1.5; if (b.tele) { b.tele.kill = true; b.tele = null; } G.num(b.x, b.y + b.hy + 2, b.z, 'grounded!', true, '#ffd36b'); }
      else if (b.kind === 'duelist' && (b.st === 'thrust' || b.st === 'cs' || b.st === 'thrustw' || b.st === 'cw')) duelStagger(b, meta.stumble ? 1.2 : 0.7, meta.stumble ? 'PIERCED' : 'ROCKED');
    }
    if (b.kind === 'thorn') {
      const fx0 = Math.sin(b.yaw), fz0 = Math.cos(b.yaw), l0 = Math.hypot(dx, dz) || 1, dp0 = (dx / l0) * fx0 + (dz / l0) * fz0;
      if (b.st === 'dazed') k = 2.4;
      else if (dp0 > 0.35) { k = 1.8; weakHit(b, b.x - fx0 * 1.5, b.y + 2, b.z - fz0 * 1.5, '#ffcf6a'); note = 'weak point'; }   // the glowing back plates
      else { const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), l = Math.hypot(dx, dz) || 1, dp = (dx / l) * fx + (dz / l) * fz; if (dp < -0.3) { k = 0.2; note = 'armoured'; sfx('thunk'); particles.burst(b.x + fx * 2, b.y + 1.3, b.z + fz * 2, 8, ['#ffffff', '#ffe2b8'], { s1: 6, size: 0.06 }); } }
      if (el === 1 && b.st !== 'dazed' && b.st !== 'charge') { daze(b, 1.6); note = 'frozen!'; }
    } else if (b.kind === 'golem') {
      if (el === 1) { if (b.coolT <= 0) { b.cool++; note = `cool ${b.cool}/3`; particles.burst(b.x, b.y + 2.5, b.z, 14, ['#dff6ff', '#8fd8ff'], { s1: 5, size: 0.08 }); if (b.cool >= 3) { b.coolT = 5.5; b.cool = 0; note = 'COOLED!'; G.shake(0.4); sfx('perfect'); } } }
      else if (el === 0) {
        if (b.coolT > 0) { k = 0; steam(b.x, b.y + 2, b.z); b.hp -= 60; b.coolT = 0; b.cool = 0; note = 'STEAM!'; G.num(b.x, b.y + 4, b.z, 60, true, '#eaf6ff'); }
        else { b.hp = Math.min(b.max, b.hp + 8); G.num(b.x, b.y + 4, b.z, '+8', false, '#ffb15c'); G.num(b.x, b.y + 4.8, b.z, 'absorbs fire', false, '#ffd36b'); flashB(b); return; }
      }
      if (el !== 0 || b.coolT > 0) k = b.coolT > 0 ? 2 : 0.55;
      if (b.coolT > 0 && k > 0) { const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), l = Math.hypot(dx, dz) || 1; if ((dx / l) * fx + (dz / l) * fz < -0.3) { k = 3; weakHit(b, b.x + fx * 0.8, b.y + 2.6, b.z + fz * 0.8, '#8fd8ff'); note = 'CORE!'; } }   // cooled: the core on its chest is open
    } else if (b.kind === 'warden') {
      if (b.hy < -1) return;
      const burning = b.burnT > 0, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), l = Math.hypot(dx, dz) || 1, behind = (dx / l) * fx + (dz / l) * fz > 0.35;
      if (meta.reaction === 'toxic' && burning) { k = 2.4; note = 'TOXIC BURST'; G.shake(0.5); weakHit(b, b.x, b.y + 3, b.z, '#b6f26b'); }
      else if (el === 1 && burning) { k = 0; steam(b.x, b.y + 2.5, b.z); b.hp -= 70; b.burnT = 0; note = 'STEAM!'; G.num(b.x, b.y + 4.6, b.z, 70, true, '#eaf6ff'); }
      else if (el === 0 || meta.reaction === 'flare') { if (!burning) wardenIgnite(b); k = burning ? 1.6 : 0.6; }
      else if (burning) { k = 1.6; if (behind) { k = 2.2; weakHit(b, b.x - fx * 0.4, b.y + 4.1, b.z - fz * 0.4, '#ff9ad0'); note = 'HEART'; } }
      else { k = 0.25; note = 'bramble armour'; sfx('thunk'); particles.burst(b.x - dx / l * 1.5, b.y + 2, b.z - dz / l * 1.5, 8, ['#5a7a3a', '#2e2a1c'], { s1: 5, size: 0.07 }); }
    } else if (b.kind === 'duelist') {
      if (el === 3) b.litT = 5;
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), l = Math.hypot(dx, dz) || 1, front = (dx / l) * fx + (dz / l) * fz < -0.25;
      if (meta.reflected) { k = 1.2; duelStagger(b, 1.6, 'STAGGERED'); }
      else if (DGUARD.has(b.st) && front && b.hy < 0.5) {
        if (meta.melee) { if (meta.heavy || meta.finisher) { k = 0.45; duelStagger(b, 1.3, 'GUARD BROKEN'); } else { k = 0; duelParry(b); note = 'PARRIED'; } }
        else if (meta.power != null) { k = 0; note = 'DEFLECTED'; const a = LP ? Math.atan2(LP.x - b.x, LP.z - b.z) : b.yaw; orb(b.x + Math.sin(a) * 1.2, b.y + 1.6, b.z + Math.cos(a) * 1.2, a, 15, '#7fe6ff', 12); sfx('clink'); particles.burst(b.x + fx * 1.2, b.y + 1.8, b.z + fz * 1.2, 10, ['#ffffff', '#7fe6ff'], { s1: 6, size: 0.06 }); }
        else k = 0.3;
      } else if (b.st === 'open' || b.st === 'stagger') { k = 1.5; weakHit(b, b.x, b.y + 2, b.z, '#7fe6ff'); }
      else if (!front) k = 1.25;
    } else {
      if (el === 1) b.frostT = G.now();
      if (el === 3) { b.litT = 4.5; G.flash(b.x, b.y + b.hy, b.z, '#ffe27a', 14, 0.6); }
      if (b.phase === 1 && b.shell) {
        const steamCombo = el === 0 && G.now() - b.frostT < 3;
        if (steamCombo || meta.heavy) { breakShell(b, steamCombo); k = 1; }
        else { k = 0.12; note = 'the shell holds'; sfx('thunk'); }
      } else if (b.phase === 3) k = exposed(b) ? 1.6 : 0.3;
      else if (b.st === 'rest') k = 1.3;
      if (k >= 1.3) weakHit(b, b.x, b.y + b.hy, b.z, '#ffe3a0');
    }
    // balance (posture): armour and shells soak damage, not balance; a parried blow builds none. Full = Broken; the next melee blow is a Riposte (×4)
    const ny = b.y + (b.kind === 'moth' ? b.hy + 1.2 : (b.D.h || 3) + 0.6 + Math.max(0, b.hy || 0));
    const bal = b.bal;
    if (bal.broken > 0 && meta.melee && b.st === 'broken') {
      k = meta.crit ? CRIT.riposteBoss / CRIT.afterDodge : CRIT.riposteBoss;   // flat: armour and weak points don't apply bal.broken = 0; bal.v = 0; endBreak(b);
      G.num(b.x, ny + 1.4, b.z, 'RIPOSTE', true, '#fff0c0'); G.hitstop(0.2); G.shake(0.8); G.slowmo(0.6, 0.25); sfx('perfect'); sfx('hit', true);
      particles.burst(b.x, b.y + (b.hy || 0) + 2, b.z, 30, ['#ffffff', '#fff0c0', '#ffd36b'], { s1: 9, up: 2, size: 0.1, l1: 0.6 });
    } else if (bf) {
      b.hp -= 40; G.num(b.x, ny + 1.4, b.z, 'BACKFIRE!  40', true, ELC[chEl]); G.flash(b.x, b.y + 2, b.z, ELC[chEl], 16, 0.5); sfx('boom');
      particles.burst(b.x, b.y + (b.hy || 0) + 2, b.z, 40, [ELC[chEl], '#ffffff', ELC[el]], { s1: 9, up: 3, size: 0.12, l1: 0.8 });
      if (bal.broken <= 0) { bal.v = 0; bal.broken = BREAK_T; breakBoss(b, ny); }
    } else if (bal.broken <= 0 && (k > 0 || meta.bal != null)) {
      const hb = hitBalance(meta), fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), l = Math.hypot(dx, dz) || 1;
      if (addBalance(bal, hb.amt, { frost: el === 1, behind: (dx / l) * fx + (dz / l) * fz > 0.35, burning: b.burnT > 0, burnK: 2 }) === 'break') breakBoss(b, ny);
    }
    const d = Math.round(dmg * k);
    if (d > 0) { b.hp -= d; G.num(b.x, ny, b.z, d, k > 1.2, k < 0.5 ? '#bdb3c8' : '#fff4e0'); }
    if (note) G.num(b.x, ny + 0.8, b.z, note, false, '#ffd36b');
    flashB(b); check(b);
  }
  function flashB(b) { b.flash = 1; b.pop = 1; }
  function breakBoss(b, ny) {
    if (b.tele) { b.tele.kill = true; b.tele = null; } for (const l of lines) if (l.tele) l.tele.kill = true; lines.length = 0;
    b.st = 'broken'; b.hitP = true; b.chain = false;
    G.num(b.x, ny + 1, b.z, 'BROKEN', true, '#ffd36b'); G.toast('', 'Broken — strike for a Riposte'); G.hitstop(0.12); G.shake(0.6); G.slowmo(0.5, 0.35); sfx('clink'); sfx('hit', true);
    particles.burst(b.x, b.y + (b.hy || 0) + 2, b.z, 26, ['#ffd36b', '#fff4d0', '#c8a040'], { s1: 7, up: 3, size: 0.1, l1: 0.8 });
  }
  function endBreak(b) { b.st = b.kind === 'moth' ? 'rest' : b.kind === 'duelist' ? 'open' : 'walk'; b.t = b.kind === 'moth' ? 0.6 : 0.5; if (b.M.body) b.M.body.rotation.z = 0; }
  // Broken: slumped and reeling for BREAK_T (flyers come down), golden sparks circling
  function updBroken(b, dt) {
    const M = b.M; if (M.body) { M.body.rotation.z = Math.sin(performance.now() * 0.01) * 0.1; M.body.rotation.x = damp(M.body.rotation.x, 0.25, 6, dt); }
    if (b.kind === 'moth') b.hy = damp(b.hy, 0.8, 6, dt); else if (b.D.hyMode && b.hy > 0) b.hy = damp(b.hy, 0, 10, dt);
    if (Math.random() < dt * 12) { const a = performance.now() * 0.006 + Math.random() * 0.4; particles.add.spawn({ x: b.x + Math.sin(a) * b.r, y: b.y + (b.hy || 0) + (b.D.h || 3) + 0.3, z: b.z + Math.cos(a) * b.r, life: 0.5, size: 0.14, col: new THREE.Color('#ffd36b') }); }
    if (b.bal.broken <= 0) endBreak(b);
  }
  function weakHit(b, x, y, z, col) { b.weakFlash = 1; G.hitstop(0.045); particles.burst(x, y, z, 12, [col, '#ffffff'], { s1: 5, size: 0.08, l1: 0.5 }); sfx('perfect', 0.4); }
  // Dev / spawn menu: set the boss's health; the phase follows it (going down only, like a real fight)
  function setHp(frac) {
    const b = B; if (!b || b.dead || b.st === 'intro') return;
    b.hp = Math.max(1, Math.round(b.max * frac));
    if (b.kind === 'moth') { const want = b.hp > 600 ? 1 : b.hp > 300 ? 2 : 3; if (want > b.phase) { const hp = b.hp; phaseUp(b, want); b.hp = hp; } }
    else { if (frac > 0.5) b.phase = 1; check(b); }
    G.num(b.x, b.y + (b.kind === 'moth' ? b.hy + 2 : 4.4), b.z, Math.round(frac * 100) + '% HP', false, '#ffd36b');
  }
  function steam(x, y, z) { for (let i = 0; i < 30; i++) particles.dust.spawn({ x: x + (Math.random() - 0.5), y: y + Math.random(), z: z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, drag: 2, life: 1.2, size: 0.8, grow: 2, a: 0.5, col: new THREE.Color('#eef6ff') }); G.shake(0.5); G.hitstop(0.1); sfx('whoosh'); }
  function breakShell(b, steamy) {
    b.shell = false; b.shellT = 7.5; b.st = 'rest'; b.t = 2.2; G.num(b.x, b.y + b.hy + 2, b.z, 'SHELL BROKEN', true, '#ffd36b'); G.shake(0.6); G.hitstop(0.12); G.slowmo(0.5, 0.3);
    if (steamy) steam(b.x, b.y + b.hy, b.z);
    particles.burst(b.x, b.y + b.hy, b.z, 30, ['#8a6a4f', '#b39a7c', '#5e4634'], { s1: 7, up: 3, size: 0.12, g: 12, l1: 1 });
  }
  function daze(b, t) { b.st = 'dazed'; b.t = t; b.chain = false; if (b.tele) { b.tele.kill = true; b.tele = null; } G.num(b.x, b.y + 4, b.z, 'DAZED', true, '#ffd36b'); G.shake(0.3); G.slowmo(0.45, 0.4); G.hitstop(0.06); }
  function check(b) {
    if (b.kind === 'moth') { if (b.phase === 1 && b.hp <= 600) { b.hp = 600; phaseUp(b, 2); } else if (b.phase === 2 && b.hp <= 300) { b.hp = 300; phaseUp(b, 3); } else if (b.hp <= 0) die(b); return; }
    if (b.phase === 1 && b.hp <= b.max / 2) { b.phase = 2; G.num(b.x, b.y + 4.5, b.z, 'ENRAGED', true, '#ff7a6a'); G.shake(0.5); sfx('hit', true);
      if (b.kind === 'duelist') { b.decoyT = 0.6; G.toast('The Duelist splits', 'a Glow hit shows the real one'); }
      if (b.kind === 'warden') G.toast('The Warden uproots', 'burst its Puffcaps by the fire'); }
    if (b.hp <= 0) die(b);
  }
  function phaseUp(b, n) {
    b.phase = n; b.st = 'trans'; b.t = 2.2; b.shell = false; for (const l of lines) if (l.tele) l.tele.kill = true; lines.length = 0;
    G.slowmo(1, 0.3); G.shake(0.7); particles.burst(b.x, b.y + b.hy, b.z, 30, ['#c97b8e', '#a85a74', '#f3e2c7'], { s1: 7, up: 2, size: 0.1, l1: 1.4 });
    G.toast(n === 2 ? 'The swarm stirs' : 'Lights out', n === 3 ? 'relight the braziers with Ember' : '');
    if (n === 3) for (const f of arenaFires()) { f.lit = false; particles.puff(f.x, f.y - 0.4, f.z, 10, '#3a3438'); }
  }
  function die(b) {
    b.hp = 0; b.dead = true; b.deathT = 2.6; G.slowmo(2, 0.25); G.shake(1); G.hitstop(0.15); sfx('hit', true);
    for (const e of G.enemies.list) if (e.summoned) G.enemies.hit(e, 999, 0, 1, 0);
    if (b.decoy) killDecoy(b, null); if (b.tele) { b.tele.kill = true; b.tele = null; }
    for (let i = 0; i < 5; i++) setTimeout(() => { if (!B) return; { const yy = b.y + 1 + Math.random() * 2 + (b.kind === 'moth' ? b.hy - 1 : 0); G.fx.dissolve(b.x + (Math.random() - 0.5) * 2, yy, b.z + (Math.random() - 0.5) * 2, { n: 18, cols: b.D.cols ? b.D.cols : b.kind === 'golem' ? ['#2f2a28', '#3e3632', '#ff7a2a'] : b.kind === 'thorn' ? ['#4c5244', '#a49c8e', '#2c3426'] : ['#3a2e3a', '#6a5644', '#c97b8e'], size: 0.2, spread: 1.6, ground: b.y, wisp: '#f3e2c7', wisps: 10 }); } G.shake(0.35); }, i * 300);
    G.dark = 0; G.toast(b.D.name + ' falls', '');
  }

  /* attacks */
  // Bosses hit ~25% harder than before, but every attack is one of the five kinds (logic/combat.js) with its tell (actors/tells.js) and its counter.
  const BK = 1.25;
  const hurt = (dmg, x, z, a) => G.hurtPlayer(Math.round(dmg * BK), x, z, a);
  const A = (b, kind, o = {}) => ({ kind, src: b, heavy: GB.boss, ...o });   // a boss's blow weighs on a guard (logic/combat.js GB)
  // where a boss's tell shows: f ahead of it, u above its feet, following it as it turns
  const bpt = (b, f, u) => () => { const a = b.dir ?? b.yaw; return [b.x + Math.sin(a) * f, b.y + (b.hy || 0) + u, b.z + Math.cos(a) * f]; };
  const warn = (b, kind, dur, o = {}) => { const h = G.tells.warn(b, kind, dur, o); if (o.el != null) b.charge = h; return h; };   // an elemental charge can backfire
  const ELC = ['#ff8a3a', '#9fdcff', '#9be36b', '#ffe98a'];
  const reaim = (b, ...lane) => { if (b.tele && b.tele.decal) { b.tele.decal.kill = true; const d = G.tele.lane(...lane); b.tele.decal = d; b.tele.m = d.m; } };
  function orb(x, y, z, a, sp, col, dmg = 12, r = 0, o = {}) { const q = G.enemies.makeOrb(x, y, z, Math.sin(a) * sp, Math.cos(a) * sp, col, { dmg: Math.round(dmg * BK), r, life: 5, ...o }); q.src = B; return q; }
  function radial(b, n, off, sp, col, dmg, y, o) { for (let k = 0; k < n; k++) orb(b.x, y ?? b.y + 1.2, b.z, (k + off) / n * Math.PI * 2 + b.sa, sp, col, dmg, 0, o); sfx('twang', 0.2); }
  function lob(b, tx, tz, delay) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), poolMat()); scene.add(m);
    const tele = G.tele.mark(tx, groundY(tx, tz), tz, 0, 1.4, 6.3, 1.0 + delay, '#ff7a2a');
    lobs.push({ m, x0: b.x, z0: b.z, y0: b.y + 3, x1: tx, z1: tz, t: -delay, dur: 1.0, tele });
  }
  function pool(x, z, r, t = 7) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2), poolMat()); m.position.set(x, groundY(x, z) + 0.05, z); m.renderOrder = 2; scene.add(m); pools.push({ m, x, z, r, t, cooled: false, tick: 0 }); }
  function playerDist(P) { return Math.hypot(P.x - B.x, P.z - B.z); }

  // Thornback's moves (logic/bossbrain.js): the charge answers range, the stomp and hoof sweep a crowd, the Horn Toss a shield
  const TMOVES = [
    { id: 'charge', w: 1, vs: { range: 2, dodge: 0.3 } },
    { id: 'stomp', w: 0.8, when: c => c.d < 5, vs: { pressure: 3, turtle: 0.5 } },
    { id: 'hoof', w: 0.7, when: c => c.phase === 2 && c.d < 4.5, vs: { pressure: 2, dodge: 1 } },
    { id: 'toss', w: 0.25, when: c => c.d < 4, vs: { turtle: 7, parry: 1 }, cd: 4 },
  ];
  function thornNext(b, P, d, toP) {
    const n = BR.wantsCloser(b.brain) ? 'charge' : BR.pick(b.brain, TMOVES, { d, phase: b.phase });
    if (n === 'hoof') { b.st = 'hoofw'; b.t = 0.75; b.tele = warn(b, 'sweep', 0.75, { size: 2.2, decal: ['add', b.x, b.y, b.z, 0, 4.2, 6.3, 0.75] }); }
    else if (n === 'stomp') { b.st = 'stompw'; b.t = 0.8; b.tele = warn(b, 'slam', 0.8, { size: 2, decal: ['add', b.x, b.y, b.z, 0, 3.2, 6.3, 0.8] }); }
    else if (n === 'toss') { b.st = 'tossw'; b.t = 0.65; b.tele = warn(b, 'peril', 0.65, { size: 2.2, pt: bpt(b, b.r + 0.4, 1.1) }); }   // Horn Toss: head down, then a scoop that throws you
    else { b.st = 'wind'; b.t = 0.9 + BR.holdT(b.brain); b.dir = toP; b.tele = warn(b, 'thrust', b.t, { size: 2.2, pt: bpt(b, b.r + 0.3, 2.3), decal: ['lane', b.x, b.y, b.z, toP, 16, 2.6, b.t] }); }
  }
  function updThorn(b, dt, P) {
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), M = b.M;
    if (b.st !== 'charge' && b.st !== 'dazed' && b.st !== 'intro' && b.st !== 'toss' && b.st !== 'tossr') b.yaw += clamp(angDiff(toP, b.yaw), -2.4 * dt, 2.4 * dt);
    let mv = 0, legK = 0;
    switch (b.st) {
      case 'walk': mv = b.phase === 2 ? 2.2 : 1.7; legK = 1; if ((b.t -= dt / BR.idleK(b.brain)) <= 0) thornNext(b, P, d, toP); break;
      case 'tossw': legK = 0.4; if ((b.t -= dt) <= 0) { b.st = 'toss'; b.t = 0.3; b.hitP = false; b.tele = null; sfx('whoosh'); } break;
      case 'toss': b.x += Math.sin(b.yaw) * 5 * dt; b.z += Math.cos(b.yaw) * 5 * dt;
        if (!b.hitP && d < b.r + 2.2 && Math.abs(angDiff(toP, b.yaw)) < 0.9) { b.hitP = true;
          if (hurt(20, b.x, b.z, A(b, 'peril')) && G.lastDefence === 'hit') { P.air = true; P.vy = 10.5; P.airT = 0; P.jumped = false; P.vx += Math.sin(b.yaw) * 6; P.vz += Math.cos(b.yaw) * 6; G.num(P.x, P.y + 2.8, P.z, 'TOSSED', true, '#ff8a6a'); G.shake(0.5); } }
        if ((b.t -= dt) <= 0) { b.st = 'tossr'; b.t = 0.9; } break;
      case 'tossr': if ((b.t -= dt) <= 0) { b.st = 'walk'; b.t = 1.1; } break;   // head up, flank exposed: punish it
      case 'wind':
        if (!b.tele) { b.dir = toP; b.tele = warn(b, 'thrust', b.t, { size: 2.2, pt: bpt(b, b.r + 0.3, 2.3), decal: ['lane', b.x, b.y, b.z, toP, 16, 2.6, b.t] }); }   // (a chained charge)
        if (b.t > 0.35) { b.dir = toP; b.yaw = toP; reaim(b, b.x, b.y, b.z, b.dir, 16, 2.6, b.t); }
        if (Math.random() < 0.4) particles.puff(b.x - Math.sin(b.yaw) * 1.5, b.y, b.z - Math.cos(b.yaw) * 1.5, 1, '#8a8478', { s: 0.8 });
        if ((b.t -= dt) <= 0) { b.st = 'charge'; b.t = 1.1; b.hitP = false; b.tele = null; sfx('dash'); } break;
      case 'charge': {
        const sp = b.phase === 2 ? 14 : 12, nx = b.x + Math.sin(b.dir) * sp * dt, nz = b.z + Math.cos(b.dir) * sp * dt; legK = 2.5;
        if (Math.random() < 0.8) particles.puff(b.x, b.y, b.z, 1, '#8a8478', { s: 1.2 });
        if (!b.hitP && d < b.r + 0.6 && hurt(22, b.x, b.z, A(b, 'thrust'))) b.hitP = true;
        // pillar ahead? crash into it: pillar shatters, boss is dazed
        const hx = b.x + Math.sin(b.dir) * (b.r + 0.3), hz = b.z + Math.cos(b.dir) * (b.r + 0.3);
        const pil = G.arenaPillars.find(p => !p.broken && Math.hypot(p.col.x - hx, p.col.z - hz) < p.col.r + 0.4);
        if (pil) { breakPillar(pil); daze(b, 2.6); G.shake(0.6); G.hitstop(0.1); G.slowmo(0.8, 0.3); sfx('hit', true); G.num(b.x, b.y + 4.6, b.z, 'CRASH!', true, '#ffd36b'); break; }
        if (Math.hypot(nx - AC.x, nz - AC.z) > LEASH || (b.t -= dt) <= 0) {
          if (b.phase === 2 && !b.chain) { b.chain = true; b.st = 'wind'; b.t = 0.55; b.tele = null; } else { b.chain = false; b.st = 'walk'; b.t = 1.5; particles.puff(b.x, b.y, b.z, 10, '#8a8478', { s: 2 }); }
        } else { b.x = nx; b.z = nz; }
        break;
      }
      case 'hoofw': if ((b.t -= dt) <= 0) {   // a low spinning kick of the hind legs: jump it
        b.tele = null; G.shake(0.4); sfx('whoosh'); b.spinT = 0.45;
        for (let k = 0; k < 20; k++) { const a = k / 20 * 6.28; particles.puff(b.x + Math.sin(a) * 3.6, b.y, b.z + Math.cos(a) * 3.6, 1, '#8a8478', { s: 1 }); }
        if (d < 4.2) hurt(16, b.x, b.z, A(b, 'sweep')); b.st = 'walk'; b.t = 1.3; } break;
      case 'stompw': if ((b.t -= dt) <= 0) { b.tele = null; G.shake(0.55); sfx('hit', true); if (d < 3.2) hurt(14, b.x, b.z, A(b, 'slam')); b.sa = Math.random() * 6.3; radial(b, b.phase === 2 ? 12 : 9, 0, 5, '#c8b8a0', 10, b.y + 0.6); particles.puff(b.x, b.y, b.z, 16, '#8a8478', { s: 3 }); b.st = 'walk'; b.t = 1.6; } break;
      case 'dazed': legK = 0; if (Math.random() < dt * 8) particles.add.spawn({ x: b.x + Math.sin(performance.now() * 0.006) * 0.9, y: b.y + 3.6, z: b.z + Math.cos(performance.now() * 0.006) * 0.9, life: 0.5, size: 0.14, col: new THREE.Color('#ffd36b') }); if ((b.t -= dt) <= 0) { b.st = 'walk'; b.t = 1; } break;
    }
    if (mv) { b.x += Math.sin(b.yaw) * mv * dt; b.z += Math.cos(b.yaw) * mv * dt; }
    if (b.st === 'walk' && d < b.r + 0.5) hurt(10, b.x, b.z, A(b, 'touch'));
    // pose
    const tt = performance.now() * 0.001 * (legK ? 6 * legK : 0);
    M.legs.forEach((L, i) => { L.rotation.x = legK ? Math.sin(tt + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.5 : 0; });
    M.body.rotation.x = b.st === 'tossw' ? 0.32 * (1 - b.t / 0.65) : b.st === 'toss' ? -0.45 : b.st === 'tossr' ? -0.2 : b.st === 'wind' ? -0.2 : b.st === 'charge' ? 0.18 : b.st === 'stompw' ? -0.35 * (1 - b.t / 0.8) : b.st === 'hoofw' ? 0.22 * (1 - b.t / 0.75) : 0;
    b.spinT = Math.max(0, (b.spinT || 0) - dt); if (b.spinT > 0) b.yaw += dt * 14;   // the hoof sweep spins it round once
    M.body.rotation.z = b.st === 'dazed' ? Math.sin(performance.now() * 0.01) * 0.12 : 0;
    M.eye.emissiveIntensity = b.st === 'wind' || b.st === 'tossw' ? 14 : b.st === 'dazed' ? 1 : 5;
    M.weakMat.emissiveIntensity = 0.65 + Math.sin(performance.now() * 0.004) * 0.3 + 6 * (b.weakFlash || 0);
  }
  function breakPillar(p) {
    p.broken = true; p.col.h = 1.2; p.obj.scale.set(1, 0.32, 1);
    particles.burst(p.col.x, groundY(p.col.x, p.col.z) + 2, p.col.z, 36, ['#b8b2a6', '#8a857c', '#d8d2c4'], { s1: 7, up: 4, size: 0.16, g: 12, l1: 1.2 });
    particles.puff(p.col.x, groundY(p.col.x, p.col.z), p.col.z, 14, '#a8a29a', { s: 2.5 });
  }

  // the Golem's moves: the slam and grab up close, the Magma Fist breaks a guard, lobs and the Eruption Step reach you far away
  const GMOVES = [
    { id: 'slam', w: 1, when: c => c.d < 4, vs: { turtle: 0.5 } },
    { id: 'grab', w: 0.35, when: c => c.d < 3.6, vs: { turtle: 4, parry: 1 }, cd: 3 },
    { id: 'fist', w: 0.25, when: c => c.d < 4.2 && !c.cool, vs: { turtle: 5 }, cd: 4 },
    { id: 'lob', w: 0.8, when: c => c.d >= 3, vs: { range: 1.5 } },
    { id: 'step', w: 0.3, when: c => c.d > 6, vs: { range: 3 }, cd: 5 },
    { id: 'erupt', w: 0.7, when: c => c.phase === 2, vs: { pressure: 2.5, dodge: 1 } },
  ];
  function golemNext(b, P, d, cool) {
    const n = BR.wantsCloser(b.brain) ? (d > 4 ? 'step' : 'grab') : BR.pick(b.brain, GMOVES, { d, phase: b.phase, cool });
    if (n === 'erupt') { b.st = 'erupt'; b.t = 1.0; b.tele = warn(b, 'slam', 1.0, { el: 0, size: 2.4, pt: bpt(b, 0, 2.2), decal: ['add', b.x, b.y, b.z, 0, 5, 6.3, 1.0, '#ff7a2a'] }); }
    else if (n === 'grab') { b.st = 'grabw'; b.t = 0.9; b.tele = warn(b, 'peril', 0.9, { size: 2.2, pt: bpt(b, 0.9, 3) }); }
    else if (n === 'slam') { b.st = 'slamw'; b.t = (cool ? 1.3 : 0.95) + BR.holdT(b.brain); b.slamT = b.t; b.tele = warn(b, 'slam', b.t, { el: cool ? null : 0, size: 2, pt: bpt(b, 0.8, 4.2), decal: ['add', b.x + Math.sin(b.yaw) * 1.6, b.y, b.z + Math.cos(b.yaw) * 1.6, 0, 3, 6.3, b.t] }); }
    else if (n === 'fist') { b.st = 'fistw'; b.t = 1.0 + BR.holdT(b.brain); b.slamT = b.t; b.tele = warn(b, 'strike', b.t, { el: 0, size: 2.2, pt: bpt(b, 1.0, 3.2) }); }   // Magma Fist: a guard-breaker (deflect it, or dodge)
    else if (n === 'step') { b.st = 'stepw'; b.t = 0.55; b.lx0 = b.x; b.lz0 = b.z; const a = Math.atan2(P.x - b.x, P.z - b.z), L = Math.max(0, d - 1.6); b.lx1 = b.x + Math.sin(a) * L; b.lz1 = b.z + Math.cos(a) * L;
      b.tele = G.tele.mark(b.lx1, groundY(b.lx1, b.lz1), b.lz1, 0, 3, 6.3, 0.55 + 0.8, '#ff7a2a'); warn(b, 'slam', 0.55 + 0.8, { el: 0, size: 2.2, pt: bpt(b, 0, 2.4) }); }   // Eruption Step: a heavy hop onto you
    else { b.st = 'lobw'; b.t = 0.6; warn(b, 'strike', 0.6, { el: 0, size: 1.6, pt: bpt(b, 0.6, 3.6) }); }
  }
  function updGolem(b, dt, P) {
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), M = b.M, cool = b.coolT > 0;
    b.coolT = Math.max(0, b.coolT - dt);
    const slw = (cool ? 0.5 : 1) * (b.phase === 2 ? 1.25 : 1);
    if (b.st !== 'intro') b.yaw += clamp(angDiff(toP, b.yaw), -1.6 * dt, 1.6 * dt);
    if (!cool && Math.random() < dt * 8) particles.add.spawn({ x: b.x + (Math.random() - 0.5) * 2, y: b.y + 1.5 + Math.random() * 2, z: b.z + (Math.random() - 0.5) * 2, vy: 1 + Math.random(), g: -0.3, drag: 0.8, life: 0.9, size: 0.08, col: new THREE.Color(Math.random() < 0.5 ? '#ff7a2a' : '#ffb04a') });
    let arm = 0;
    switch (b.st) {
      case 'walk': if (d > 2.4) { b.x += Math.sin(b.yaw) * 1.3 * slw * dt; b.z += Math.cos(b.yaw) * 1.3 * slw * dt; }
        if ((b.t -= dt / BR.idleK(b.brain)) <= 0) golemNext(b, P, d, cool); break;
      case 'fistw': arm = Math.min(1.15, 1.15 * (1 - b.t / b.slamT)); if (Math.random() < 0.6) particles.add.spawn({ x: b.x + Math.sin(b.yaw) * 1.2, y: b.y + 3.4, z: b.z + Math.cos(b.yaw) * 1.2, vy: 1.5, life: 0.4, size: 0.12, col: new THREE.Color('#ffb04a') });
        if ((b.t -= dt) <= 0) { b.tele = null; b.x += Math.sin(b.yaw) * 0.8; b.z += Math.cos(b.yaw) * 0.8; sfx('hit', true); G.shake(0.45);
          const dd = Math.hypot(P.x - b.x, P.z - b.z), front = Math.abs(angDiff(Math.atan2(P.x - b.x, P.z - b.z), b.yaw)) < 1.0;
          if (dd < 3.4 && front && hurt(20, b.x, b.z, A(b, 'strike', { el: 0, gb: true })) && (G.lastDefence === 'block' || G.lastDefence === 'guard' || G.lastDefence === 'guardBreak')) G.num(P.x, P.y + 2.8, P.z, 'GUARD CRUSHED', true, '#ff8a6a');
          particles.burst(b.x + Math.sin(b.yaw) * 2, b.y + 1.6, b.z + Math.cos(b.yaw) * 2, 16, ['#ff7a2a', '#ffb04a', '#3a2a22'], { s1: 6, size: 0.1 }); b.st = 'rest'; b.t = 1.1; } break;
      case 'stepw': arm = 0.3; if ((b.t -= dt) <= 0) { b.st = 'step'; b.t = 0; sfx('whoosh'); pool(b.x, b.z, 1.2); } break;
      case 'step': { b.t += dt; const u = Math.min(1, b.t / 0.8); b.x = lerp(b.lx0, b.lx1, u); b.z = lerp(b.lz0, b.lz1, u); b.hop = Math.sin(u * Math.PI) * 3;
        if (u >= 1) { b.hop = 0; b.tele = null; G.shake(0.7); sfx('boom'); particles.puff(b.x, b.y, b.z, 20, '#5a4a40', { s: 3.5 });
          if (Math.hypot(P.x - b.x, P.z - b.z) < 3) hurt(18, b.x, b.z, A(b, 'slam', { el: 0 })); if (!cool) pool(b.x, b.z, 1.4); b.st = 'rest'; b.t = 1.2; } break; }
      case 'slamw': arm = 1 - b.t / (b.slamT || (cool ? 1.3 : 0.95)); if ((b.t -= dt) <= 0) {
        b.tele = null; const sx = b.x + Math.sin(b.yaw) * 1.6, sz = b.z + Math.cos(b.yaw) * 1.6; G.shake(0.6); sfx('hit', true); particles.puff(sx, groundY(sx, sz), sz, 18, '#5a4a40', { s: 3 });
        if (Math.hypot(P.x - sx, P.z - sz) < 3) hurt(18, sx, sz, A(b, 'slam', { el: cool ? null : 0 }));
        if (!cool) for (let k = 0; k < 3; k++) { const a = b.yaw + (k - 1) * 0.9; pool(sx + Math.sin(a) * 2, sz + Math.cos(a) * 2, 1.2); }
        b.st = 'rest'; b.t = 0.9; } break;
      case 'lobw': arm = 0.5; if ((b.t -= dt) <= 0) { for (let k = 0; k < 3; k++) { const lead = 0.7, px = P.x + P.vx * lead + (k ? (Math.random() - 0.5) * 4 : 0), pz = P.z + P.vz * lead + (k ? (Math.random() - 0.5) * 4 : 0); lob(b, px, pz, k * 0.15); } sfx('whoosh'); b.st = 'walk'; b.t = 1.8; } break;
      case 'erupt': if (Math.random() < 0.5) G.shake(0.04); if ((b.t -= dt) <= 0) { b.tele = null; b.sa = Math.random() * 6.3; radial(b, 16, 0, 5, '#ff8a3d', 11, b.y + 1, { el: 0 }); setTimeout(() => { if (B === b && !b.dead) { b.sa += 0.2; radial(b, 16, 0.5, 4, '#ff8a3d', 11, b.y + 1, { el: 0 }); } }, 350); G.shake(0.4); b.st = 'walk'; b.t = 1.6; } break;
      case 'grabw': arm = 0.4 + 0.5 * (1 - b.t / 0.9); if ((b.t -= dt) <= 0) {   // both hands lunge out and close
        b.tele = null; b.x += Math.sin(b.yaw) * 1.0; b.z += Math.cos(b.yaw) * 1.0; sfx('whoosh'); G.shake(0.25);
        const dd = Math.hypot(P.x - b.x, P.z - b.z), front = Math.abs(angDiff(Math.atan2(P.x - b.x, P.z - b.z), b.yaw)) < 1.1;
        if (dd < 2.9 && front && hurt(26, b.x, b.z, A(b, 'peril', { el: cool ? null : 0 })) && G.lastDefence === 'hit') { G.num(P.x, P.y + 2.8, P.z, 'GRABBED', true, '#ff8a6a'); G.shake(0.5); }
        b.st = 'rest'; b.t = 1.5; } break;
      case 'rest': if ((b.t -= dt) <= 0) { b.st = 'walk'; b.t = 1.4; } break;
    }
    if (d < b.r + 0.5 && !cool) hurt(8, b.x, b.z, A(b, 'touch', { el: 0 }));   // heat aura
    M.arms.forEach(A => { A.rotation.x = -arm * 2.6 + (b.st === 'rest' ? 0.6 : Math.sin(performance.now() * 0.003) * 0.1); });
    if (b.st === 'fistw') M.arms[0].rotation.x = 0.2;   // the Magma Fist: one arm cocked high and glowing, the other low
    M.body.position.y = b.st === 'step' ? (b.hop || 0) : b.st === 'stepw' ? -0.3 : b.st === 'walk' ? Math.abs(Math.sin(performance.now() * 0.004)) * 0.1 : 0;
    const c = cool ? new THREE.Color('#5aa0c8') : new THREE.Color('#ff7a2a'); M.magma.emissive.copy(c); M.magma.emissiveIntensity = cool ? 1.2 : 3.5 + Math.sin(performance.now() * 0.005) * 0.6; M.core.emissive.copy(cool ? new THREE.Color('#8fd8ff') : new THREE.Color('#ffb04a')); M.core.emissiveIntensity = cool ? 9 + Math.sin(performance.now() * 0.012) * 4 + 8 * (b.weakFlash || 0) : 6;
  }

  function updMoth(b, dt, P) {
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), M = b.M;
    b.wing += dt * (b.st === 'dive' ? 22 : 9); b.litT = Math.max(0, b.litT - dt);
    if (b.phase === 1 && !b.shell && (b.shellT -= dt) <= 0) { b.shell = true; G.num(b.x, b.y + b.hy + 2, b.z, 'shell regrows', false, '#d8c3a5'); }
    if (b.st !== 'dive') b.yaw += clamp(angDiff(toP, b.yaw), -3 * dt, 3 * dt);
    let wantH = 2.6;
    const idleT = b.phase === 1 ? 1.4 : b.phase === 2 ? 1.1 : 0.85;
    switch (b.st) {
      case 'trans': wantH = 3.6; b.x = damp(b.x, AC.x, 2, dt); b.z = damp(b.z, AC.z, 2, dt); if ((b.t -= dt) <= 0) { b.st = 'idle'; b.t = 0.8; } break;
      case 'idle': { let mx = 0, mz = 0; if (d < 5) { mx = -dx / d; mz = -dz / d; } else if (d > 8) { mx = dx / d; mz = dz / d; } mx += dz / d * 0.7; mz -= dx / d * 0.7; const sp = 2 + 0.5 * b.phase; b.x += mx * sp * dt; b.z += mz * sp * dt;
        if ((b.t -= dt / BR.idleK(b.brain)) <= 0) next(b, P); break; }
      case 'dustw': wantH = 3.4; b.wing += dt * 10; if ((b.t -= dt) <= 0) { b.tele = null; dustCloud(b.bx, b.bz); G.shake(0.15); sfx('poof'); b.st = 'idle'; b.t = idleT; } break;
      case 'volley': if (!b.f1 && b.t < 0.5) { b.f1 = true; radial(b, b.phase === 3 ? 16 : 12, 0, 5, '#c95b7c', 12, b.y + b.hy - 0.4); } if (!b.f2 && b.t < 0.15) { b.f2 = true; radial(b, b.phase === 3 ? 16 : 12, 0.5, 4, '#c95b7c', 12, b.y + b.hy - 0.4); } if ((b.t -= dt) <= 0) { b.st = 'idle'; b.t = idleT; } break;
      case 'divew': wantH = 3.2; if (b.t > 0.3) { b.dir = toP; reaim(b, b.x, b.y, b.z, b.dir, 14, 2.4, b.t, '#c95b7c'); } if ((b.t -= dt) <= 0) { b.st = 'dive'; b.t = 0.8; b.hitP = false; b.tele = null; sfx('dash'); } break;
      case 'dive': wantH = 0.9; b.x += Math.sin(b.dir) * 13 * dt; b.z += Math.cos(b.dir) * 13 * dt; b.yaw = b.dir;
        if (!b.hitP && d < b.r + 0.5) b.hitP = !!hurt(20, b.x, b.z, A(b, 'thrust'));
        if (Math.random() < 0.7) particles.add.spawn({ x: b.x, y: b.y + b.hy, z: b.z, life: 0.5, size: 0.25, col: new THREE.Color('#c97b8e'), a: 0.6, drag: 3 });
        if (Math.hypot(b.x - AC.x, b.z - AC.z) > LEASH || (b.t -= dt) <= 0) { b.st = 'rest'; b.t = 1.1; G.shake(0.3); particles.puff(b.x, b.y, b.z, 14, '#8a8478', { s: 2.5 }); } break;
      case 'rest': wantH = 0.7; if ((b.t -= dt) <= 0) { b.st = 'idle'; b.t = idleT; } break;
      case 'spiral': b.sa += dt * 2.6; if ((b.sT -= dt) <= 0) { b.sT = b.phase === 3 ? 0.08 : 0.1; for (let k = 0; k < 2; k++) orb(b.x, b.y + b.hy - 0.3, b.z, b.sa + k * Math.PI, 4.5, '#c95b7c', 10); } if ((b.t -= dt) <= 0) { b.st = 'idle'; b.t = idleT; } break;
      case 'linesw': if ((b.t -= dt) <= 0) { b.st = 'lines'; b.t = 0.4; G.shake(0.3); sfx('dash'); for (const L of lines) { L.on = true; for (let s = 0; s < 10; s++) { const u = s / 9; particles.burst(L.x + Math.sin(L.a) * L.len * u, groundY(L.x, L.z) + 0.2, L.z + Math.cos(L.a) * L.len * u, 2, ['#c95b7c', '#f3e2c7'], { up: 4, s1: 1, size: 0.1 }); } } } break;
      case 'lines': for (const L of lines) if (L.on && !L.hit) { const ex = Math.sin(L.a), ez = Math.cos(L.a), rx = P.x - L.x, rz = P.z - L.z, along = rx * ex + rz * ez, perp = Math.abs(rx * ez - rz * ex); if (along > 0 && along < L.len && perp < 0.55 && hurt(16, P.x - ez, P.z + ex, A(b, 'sweep'))) L.hit = true; }
        if ((b.t -= dt) <= 0) { lines.length = 0; b.st = 'idle'; b.t = idleT; } break;
      case 'summon': if ((b.t -= dt) <= 0) { const alive = G.enemies.list.filter(e => e.summoned && !e.dead).length; for (let k = 0; k < Math.min(3, 4 - alive); k++) { const a = k / 3 * 6.28; const e = G.enemies.spawn('mite', b.x + Math.cos(a) * 2, b.z + Math.sin(a) * 2); e.summoned = true; } b.st = 'idle'; b.t = idleT; } break;
    }
    b.hy = damp(b.hy, wantH + Math.sin(performance.now() * 0.003) * 0.15, b.st === 'dive' ? 10 : 3, dt);
    M.wings.forEach(w => { w.pivot.rotation.z = w.s * (Math.sin(b.wing) * 0.6 * w.k + (b.st === 'rest' ? -0.5 : 0.1)); });
    M.shell.visible = b.phase === 1 && b.shell;
    { const ex = (b.phase === 1 && !b.shell) || b.st === 'rest' || (b.phase === 3 && exposed(b)); M.heart.visible = ex; M.heartMat.emissiveIntensity = 4 + 3 * (b.weakFlash || 0) + Math.sin(performance.now() * 0.008) * 1.5; }
    M.eye.emissiveIntensity = b.phase === 3 ? 10 : 5;
    M.body.rotation.x = b.st === 'dive' ? 0.5 : b.st === 'rest' ? -0.2 : 0;
    G.dark = damp(G.dark, b.phase === 3 ? 0.88 : 0, 1.5, dt);
  }
  // the Moth's moves: volleys and spirals of orbs, dives at you, shadow lines (jump them), mites, and Spore Dust (a cloud
  // that saps the stamina of anyone guarding inside it) against a shield
  const MMOVES = [
    { id: 'volley', w: 1, vs: { turtle: 0.4 } },
    { id: 'dive', w: 0.9, vs: { range: 2.5 } },
    { id: 'spiral', w: 0.7, when: c => c.phase >= 2, vs: { dodge: 1 } },
    { id: 'lines', w: 0.8, when: c => c.phase >= 2, vs: { dodge: 2, turtle: 1 } },
    { id: 'summon', w: 0.45, when: c => c.phase === 2, cd: 10 },
    { id: 'dust', w: 0.25, vs: { turtle: 6, parry: 0.5 }, cd: 6 },
  ];
  function next(b, P) {
    const a = BR.wantsCloser(b.brain) ? 'dive' : BR.pick(b.brain, MMOVES, { phase: b.phase });
    if (a === 'volley') { b.st = 'volley'; b.t = 0.95; b.f1 = b.f2 = false; b.sa = Math.random() * 6.3; }
    else if (a === 'dive') { b.st = 'divew'; b.t = 0.9; b.dir = Math.atan2(P.x - b.x, P.z - b.z); b.tele = warn(b, 'thrust', 0.9, { size: 2, pt: bpt(b, 0.6, b.hy), decal: ['lane', b.x, b.y, b.z, b.dir, 14, 2.4, 0.9, '#c95b7c'] }); }
    else if (a === 'spiral') { b.st = 'spiral'; b.t = 2.4; b.sa = Math.random() * 6.3; b.sT = 0; }
    else if (a === 'lines') { b.st = 'linesw'; b.t = 1.0; lines.length = 0; const n = b.phase === 3 ? 4 : 3; for (let k = 0; k < n; k++) { const a2 = k ? Math.random() * Math.PI * 2 : Math.atan2(P.x - b.x, P.z - b.z) + Math.PI / 2, len = 12, cx = P.x + (k ? (Math.random() - 0.5) * 4 : 0), cz = P.z + (k ? (Math.random() - 0.5) * 4 : 0), sx = cx - Math.sin(a2) * len / 2, sz = cz - Math.cos(a2) * len / 2; lines.push({ x: sx, z: sz, a: a2, len, tele: G.tele.markLane(sx, groundY(sx, sz), sz, a2, len, 1.1, 1.0, '#c95b7c') }); } sfx('sweepT'); }   // shadow lines that slash along the ground: jump them
    else if (a === 'summon') { b.st = 'summon'; b.t = 0.7; }
    else if (a === 'dust') { b.st = 'dustw'; b.t = 0.75; b.bx = P.x; b.bz = P.z; b.tele = G.tele.mark(P.x, groundY(P.x, P.z), P.z, 0, 2.8, 6.3, 0.75, '#d9a0c0'); sfx('whoosh', 0.3); }
  }
  // Spore Dust: a lingering cloud. Guarding inside it saps stamina fast (and stops it coming back); moving through is fine
  const cloudMat = () => new THREE.MeshBasicMaterial({ color: '#d9a0c0', transparent: true, opacity: 0.22, depthWrite: false });
  function dustCloud(x, z) { const m = new THREE.Mesh(new THREE.CircleGeometry(2.8, 20).rotateX(-Math.PI / 2), cloudMat()); m.position.set(x, groundY(x, z) + 0.08, z); m.renderOrder = 3; scene.add(m); clouds.push({ m, x, z, r: 2.8, t: 5.5, told: false }); }
  function updClouds(dt, P) {
    for (let i = clouds.length - 1; i >= 0; i--) { const c = clouds[i]; c.t -= dt; if (c.t <= 0) { scene.remove(c.m); c.m.material.dispose(); clouds.splice(i, 1); continue; }
      c.m.material.opacity = Math.min(0.22, c.t * 0.1);
      if (Math.random() < dt * 14) particles.dust.spawn({ x: c.x + (Math.random() - 0.5) * c.r * 1.6, y: c.m.position.y + Math.random() * 1.6, z: c.z + (Math.random() - 0.5) * c.r * 1.6, vy: 0.3, drag: 1, life: 1.4, size: 0.5, grow: 1.5, a: 0.35, col: new THREE.Color('#d9a0c0') });
      if (P.guarding && Math.hypot(P.x - c.x, P.z - c.z) < c.r) { P.stam.v = Math.max(0, P.stam.v - 28 * dt); P.stam.wait = Math.max(P.stam.wait, 0.3); if (!c.told) { c.told = true; G.num(P.x, P.y + 2.6, P.z, 'spores sap your guard', false, '#d9a0c0'); } } }
  }


  /* ---------- Bramble Warden ---------- */
  const spikeGeo = new THREE.ConeGeometry(0.28, 1.6, 4), spikeMat = flat('#3a3020');
  function spike(x, z, delay) { const m = new THREE.Mesh(spikeGeo, spikeMat); m.castShadow = true; const y = groundY(x, z); m.position.set(x, y - 1.7, z); m.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5); scene.add(m); spikes.push({ m, y, t: -delay }); }
  function wardenIgnite(b) {
    b.burnT = 8; b.wasBurning = true; G.num(b.x, b.y + 5, b.z, 'ARMOUR ABLAZE', true, '#ff9a4a'); G.flash(b.x, b.y + 2.5, b.z, '#ff8a3a', 14, 0.5); sfx('boom'); G.shake(0.35); G.slowmo(0.35, 0.4);
    particles.burst(b.x, b.y + 2.4, b.z, 30, ['#ff7a2a', '#ffb04a', '#2e2a1c'], { s1: 6, up: 3, size: 0.1, l1: 0.9 });
  }
  // the Warden's moves: root lanes and thorn volleys at range, the vine sweep up close, burrowing to reach you, and the
  // Bramble Bind (roots that grab you from the ground) against a shield
  const WMOVES = [
    { id: 'roots', w: 1, vs: { range: 1, dodge: 0.5 } },
    { id: 'volley', w: 0.8, vs: { range: 1.2, turtle: 0.6 } },
    { id: 'sweep', w: 0.7, when: c => c.d < 6, vs: { pressure: 2.5, dodge: 0.5, passive: 0.5 } },
    { id: 'burrow', w: 0.6, when: c => c.phase === 2, vs: { range: 3 } },
    { id: 'seed', w: 0.45, when: c => c.phase === 2, cd: 8 },
    { id: 'bind', w: 0.25, when: c => c.d < 10, vs: { turtle: 7, parry: 0.5 }, cd: 4 },
  ];
  function wardenNext(b, P, d) {
    let n = BR.wantsCloser(b.brain) ? (b.phase === 2 ? 'burrow' : 'bind') : BR.pick(b.brain, WMOVES, { d, phase: b.phase });
    if (d < 4.5 && (n === 'roots' || n === 'volley') && Math.random() < 0.3) n = 'sweep';   // crowded: it swats
    if (n === 'bind') { b.st = 'bindw'; b.t = 0.85; b.bx = P.x + (P.vx || 0) * 0.25; b.bz = P.z + (P.vz || 0) * 0.25;
      b.tele = G.tele.mark(b.bx, groundY(b.bx, b.bz), b.bz, 0, 1.7, 6.3, 0.85, '#b6d86a'); warn(b, 'peril', 0.85, { size: 2.4, pt: bpt(b, 0, 3.4) }); sfx('roots'); }   // Bramble Bind: jump it or dash out
    else if (n === 'roots') { b.st = 'rootsw'; b.t = 1.0; lines.length = 0; const toP = Math.atan2(P.x - b.x, P.z - b.z), spread = b.phase === 2 ? [-0.5, -0.25, 0, 0.25, 0.5] : [-0.32, 0, 0.32];
      for (const o of spread) { const a = toP + o, len = 15; lines.push({ x: b.x + Math.sin(a) * 1.4, z: b.z + Math.cos(a) * 1.4, a, len, tele: G.tele.markLane(b.x + Math.sin(a) * 1.4, b.y, b.z + Math.cos(a) * 1.4, a, len, 1.5, 1.0, '#b6d86a') }); } sfx('roots'); b.tele = warn(b, 'sweep', 1.0, { size: 2.4 }); }
    else if (n === 'volley') { b.st = 'volleyw'; b.t = 0.8; b.f1 = false; b.sa = Math.random() * 6.3; warn(b, 'strike', 0.42, { el: 2, size: 2, pt: bpt(b, 0, 2.4) }); }
    else if (n === 'sweep') { b.st = 'sweepw'; b.t = 1.0; b.tele = warn(b, 'sweep', 1.0, { size: 2.6, decal: ['add', b.x, b.y, b.z, 0, 5.4, 6.3, 1.0, '#b6d86a'] }); }
    else if (n === 'seed') { b.st = 'seed'; b.t = 0.8; }
    else { b.st = 'sink'; b.t = 0; sfx('rumble'); }
  }
  function updWarden(b, dt, P) {
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), M = b.M;
    b.burnT = Math.max(0, b.burnT - dt);
    if (b.burnT <= 0 && b.wasBurning) { b.wasBurning = false; G.num(b.x, b.y + 4.8, b.z, 'bramble regrows', false, '#b6d86a'); }
    if (b.burnT <= 0 && b.hy > -0.5 && G.chem && G.chem.burningNear(b.x, b.z, b.r + 1.4)) wardenIgnite(b);   // grass fire at its roots
    const burning = b.burnT > 0, under = b.st === 'sink' || b.st === 'under' || b.st === 'emergew';
    if (!under && b.st !== 'emerge') b.yaw += clamp(angDiff(toP, b.yaw), -1.4 * dt, 1.4 * dt);
    let arm = 0;
    switch (b.st) {
      case 'walk': if (b.phase === 2 && d > 6) { b.x += Math.sin(b.yaw) * 0.9 * dt; b.z += Math.cos(b.yaw) * 0.9 * dt; } if ((b.t -= dt / BR.idleK(b.brain)) <= 0) wardenNext(b, P, d); break;
      case 'bindw': arm = 0.9; if (Math.random() < 0.7) particles.puff(b.bx + (Math.random() - 0.5) * 2.4, groundY(b.bx, b.bz), b.bz + (Math.random() - 0.5) * 2.4, 1, '#6a5a44', { s: 1 });
        if ((b.t -= dt) <= 0) { b.tele = null; G.shake(0.35); sfx('vine');
          for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; spike(b.bx + Math.sin(a) * 1.1, b.bz + Math.cos(a) * 1.1, k * 0.01); } spike(b.bx, b.bz, 0);
          if (Math.hypot(P.x - b.bx, P.z - b.bz) < 1.7 && hurt(18, b.bx, b.bz, A(b, 'peril', { low: true })) && G.lastDefence === 'hit') { P.stunT = Math.max(P.stunT || 0, 1.0); P.vx = P.vz = 0; G.num(P.x, P.y + 2.6, P.z, 'BOUND', true, '#b6d86a'); }
          b.st = 'walk'; b.t = 1.2; } break;
      case 'rootsw': arm = 0.7; if ((b.t -= dt) <= 0) {
        let hitP = false;
        for (const L of lines) { const ex = Math.sin(L.a), ez = Math.cos(L.a); for (let k = 0; k < 11; k++) spike(L.x + ex * k * 1.4 + (Math.random() - 0.5) * 0.4, L.z + ez * k * 1.4 + (Math.random() - 0.5) * 0.4, k * 0.035);
          const rx = P.x - L.x, rz = P.z - L.z, along = rx * ex + rz * ez, perp = Math.abs(rx * ez - rz * ex); if (!hitP && along > -0.5 && along < L.len && perp < 0.85) hitP = !!hurt(18, P.x - ez, P.z + ex, A(b, 'sweep')); }
        lines.length = 0; G.shake(0.4); sfx('hit', true); b.st = 'walk'; b.t = burning ? 1.0 : 1.3; } break;
      case 'volleyw': arm = 0.5; if (!b.f1 && b.t < 0.4) { b.f1 = true; radial(b, 14, 0, 5, '#b6d86a', 11, b.y + 2.4, { el: 2 }); } if ((b.t -= dt) <= 0) { b.sa += 0.22; radial(b, 14, 0.5, 4.2, '#b6d86a', 11, b.y + 2.4, { el: 2 }); b.st = 'walk'; b.t = 1.4; } break;
      case 'sweepw': arm = -(1 - b.t); if ((b.t -= dt) <= 0) { b.tele = null; G.shake(0.45); sfx('vine'); b.spin = 0;
        for (let k = 0; k < 24; k++) { const a = k / 24 * 6.28; particles.burst(b.x + Math.sin(a) * 4.6, b.y + 0.5, b.z + Math.cos(a) * 4.6, 1, ['#5a7a3a', '#b6d86a'], { s1: 3, up: 2, size: 0.09 }); }
        if (d < 5.4) hurt(20, b.x, b.z, A(b, 'sweep')); b.st = 'sweep'; b.t = 0.5; } break;
      case 'sweep': b.spin = (b.spin || 0) + dt * 14; arm = 1.4; if ((b.t -= dt) <= 0) { b.st = 'walk'; b.t = 1.2; } break;
      case 'seed': arm = 0.9; if ((b.t -= dt) <= 0) { const alive = G.enemies.list.filter(e => e.summoned && !e.dead).length; for (let k = 0; k < Math.min(2, 3 - alive); k++) { const a = b.yaw + (k ? 1.3 : -1.3), e = G.enemies.spawn('puff', b.x + Math.sin(a) * 3, b.z + Math.cos(a) * 3); e.summoned = true; } sfx('poof'); b.st = 'walk'; b.t = 1.2; } break;
      case 'sink': b.hy = Math.max(-4.6, b.hy - dt * 7); if (Math.random() < 0.6) particles.puff(b.x + (Math.random() - 0.5) * 3, b.y, b.z + (Math.random() - 0.5) * 3, 1, '#6a5a44', { s: 2 }); if (b.hy <= -4.6) { b.st = 'under'; b.t = 1.6; } break;
      case 'under': { const sp = Math.min(7, d * 4); if (d > 0.3) { b.x += dx / d * sp * dt; b.z += dz / d * sp * dt; } if (Math.random() < 0.8) particles.puff(b.x, b.y, b.z, 1, '#6a5a44', { s: 1.4 }); if (Math.random() < 0.3) G.shake(0.05);
        if ((b.t -= dt) <= 0) { b.st = 'emergew'; b.t = 0.9; b.tele = G.tele.mark(b.x, groundY(b.x, b.z), b.z, 0, 3.2, 6.3, 0.9, '#b6d86a'); warn(b, 'slam', 0.9, { size: 2.4, pt: bpt(b, 0, 4.6) }); sfx('rumble'); } break; }
      case 'emergew': if (Math.random() < 0.5) particles.puff(b.x + (Math.random() - 0.5) * 3, b.y, b.z + (Math.random() - 0.5) * 3, 1, '#6a5a44', { s: 2 }); if ((b.t -= dt) <= 0) {
        b.tele = null; b.st = 'emerge'; b.t = 0.35; G.shake(0.7); sfx('boom'); if (d < 3.2) hurt(24, b.x, b.z, A(b, 'slam'));
        particles.burst(b.x, b.y + 0.5, b.z, 30, ['#6a5a44', '#4a3a2c', '#3e5a34'], { s1: 8, up: 6, g: 14, size: 0.14, l1: 1 }); } break;
      case 'emerge': b.hy = Math.min(0, b.hy + dt * 16); if (b.hy >= 0 && (b.t -= dt) <= 0) { b.st = 'tired'; b.t = 1.6; } break;
      case 'tired': arm = -0.5; if ((b.t -= dt) <= 0) { b.st = 'walk'; b.t = 0.8; } break;
    }
    if (!under && b.hy > -0.5 && !burning && d < b.r + 0.6) hurt(8, b.x, b.z, A(b, 'touch'));   // thorns
    if (burning) { b.burnTick = (b.burnTick || 0) - dt; if (b.burnTick <= 0) { b.burnTick = 0.5; b.hp -= 3; check(b); }
      if (Math.random() < dt * 30) particles.add.spawn({ x: b.x + (Math.random() - 0.5) * 2.6, y: b.y + b.hy + 0.6 + Math.random() * 3, z: b.z + (Math.random() - 0.5) * 2.4, vy: 1.6 + Math.random(), g: -0.4, drag: 0.6, life: 0.7, size: 0.16, col: new THREE.Color(Math.random() < 0.5 ? '#ff7a2a' : '#ffb04a') }); }
    M.arms.forEach((A, i) => { const s = i ? 1 : -1; A.rotation.x = damp(A.rotation.x, -arm * 1.6 + Math.sin(performance.now() * 0.002 + i) * 0.12, 8, dt); A.rotation.z = damp(A.rotation.z, b.st === 'sweep' ? -s * 1.4 : s * 0.15, 8, dt); });
    M.body.rotation.y = b.st === 'sweep' ? b.spin : 0;
    M.body.rotation.z = Math.sin(performance.now() * 0.0012) * 0.03 + (b.st === 'tired' ? 0.08 : 0);
    const ak = burning ? 0.55 : 1; M.armour.scale.setScalar(damp(M.armour.scale.x, ak, burning ? 1.2 : 3, dt));
    M.thornM.emissiveIntensity = burning ? 2.2 + Math.sin(performance.now() * 0.02) * 0.8 : 0;
    M.bulbM.emissiveIntensity = burning ? 2.6 + 3 * (b.weakFlash || 0) + Math.sin(performance.now() * 0.01) * 0.8 : 0.8;
    M.eye.emissiveIntensity = b.st === 'rootsw' || b.st === 'sweepw' || b.st === 'emergew' ? 14 : 5;
  }

  /* ---------- Hollow Duelist (and its decoy, which runs the same moves) ---------- */
  const DGUARD = new Set(['walk', 'wavew', 'thrustw', 'cw', 'riposte', 'close']);
  function duelStagger(b, t, txt) { if (b.tele) { b.tele.kill = true; b.tele = null; } b.st = 'stagger'; b.t = t; b.hy = 0; G.num(b.x, b.y + 4, b.z, txt, true, '#7fe6ff'); G.hitstop(0.08); G.shake(0.3); G.slowmo(0.35, 0.4); sfx('clink'); }
  function duelParry(b) {
    G.hitstop(0.06); G.shake(0.2); sfx('clink'); const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    particles.burst(b.x + fx * 1.1, b.y + 1.9, b.z + fz * 1.1, 14, ['#ffffff', '#7fe6ff', '#ffe2b8'], { s1: 7, size: 0.06, l1: 0.3 });
    if (b.tele) b.tele.kill = true; const a = LP ? Math.atan2(LP.x - b.x, LP.z - b.z) : b.yaw; b.st = 'riposte'; b.t = 0.28; b.dir = a; b.tele = warn(b, 'strike', 0.28, { feint: !!b.isDecoy, size: 1.2, pt: bpt(b, 1.0, 2.0), decal: ['lane', b.x, b.y, b.z, a, 3.2, 2.2, 0.28, '#7fe6ff'] });
  }
  function comboStep(a, P, t, real) {
    let feint = false;
    if (!real && a.ci >= 1) { const pr = a.brain ? BR.level(a.brain, 'parry') : 0, r = Math.random();   // it learns your parry timing: more delays and bluffs the more you parry
      if (r < 0.28 + 0.3 * pr) t += 0.3 + Math.random() * 0.3; else if ((B.phase === 2 || pr > 0.45) && r < 0.5 + 0.2 * pr) feint = true; }
    a.feint = feint; a.st = 'cw'; a.t = a.t0 = t; a.dir = Math.atan2(P.x - a.x, P.z - a.z); a.yaw = a.dir; if (a.tele) a.tele.kill = true; a.tele = warn(a, 'strike', t, { feint: feint || !!a.isDecoy, size: 1.2, pt: bpt(a, 1.0, 2.3), decal: ['lane', a.x, a.y, a.z, a.dir, 3.4, 2.2, t, '#7fe6ff'] }); }
  // the Duelist's moves, weighted by how you fight it (logic/bossbrain.js)
  const DMOVES = [
    { id: 'combo', w: 1.2, when: c => c.d <= 7, vs: { passive: 0.8, dodge: 0.4 } },
    { id: 'thrust', w: 0.8, when: c => c.d >= 3, vs: { range: 2.5 } },
    { id: 'wave', w: 0.6, vs: { range: 1.2, turtle: 0.6 } },
    { id: 'leap', w: 0.8, when: c => c.phase === 2, vs: { range: 2, dodge: 0.8 } },
    { id: 'kick', w: 0.2, when: c => c.d < 6, vs: { turtle: 7, parry: 0.8 }, cd: 3.5 },   // Guard-Break Kick: an answer to a shield
    { id: 'backstep', w: 0.15, when: c => c.d < 3.5, vs: { pressure: 5, dodge: 0.6 }, cd: 5 },   // Backstep Cut: gets off a relentless player
  ];
  function duelNext(a, P, d) {
    const br = a.brain; let n;
    if (br && BR.wantsCloser(br)) n = d < 3 ? 'combo' : B.phase === 2 && Math.random() < 0.5 ? 'leap' : 'thrust';   // you drank in reach: it comes for you
    else n = br ? BR.pick(br, DMOVES, { d, phase: B.phase }) : 'combo';
    if (n === 'combo') { a.ci = 0; a.st = 'close'; a.t = 0.7; }
    else if (n === 'thrust') { a.st = 'thrustw'; a.t = 0.75 + (br ? BR.holdT(br) : 0); if (a.tele) a.tele.kill = true; a.tele = null; }
    else if (n === 'wave') { a.st = 'wavew'; a.t = 0.6; }
    else if (n === 'kick') { a.st = 'kickw'; a.t = 0.5; if (a.tele) a.tele.kill = true; a.tele = warn(a, 'peril', 0.5, { feint: !!a.isDecoy, size: 1.3, pt: bpt(a, 0.7, 0.9) }); }
    else if (n === 'backstep') { a.st = 'back'; a.t = 0.32; a.dir = Math.atan2(P.x - a.x, P.z - a.z); sfx('whoosh', 0.3); }
    else { a.st = 'leapw'; a.t = 0.35; }
  }
  function duelAct(a, dt, P, decoy) {
    const dx = P.x - a.x, dz = P.z - a.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), K = decoy ? 0.6 : 1, M = a.M;
    let pose = 'guard', k = 0, walk = 0;
    switch (a.st) {
      case 'walk': { a.yaw += clamp(angDiff(toP, a.yaw), -5 * dt, 5 * dt); a.ang = (a.ang ?? Math.atan2(a.x - P.x, a.z - P.z)) + dt * a.side * 0.55;
        const tx = P.x + Math.sin(a.ang) * 4.6, tz = P.z + Math.cos(a.ang) * 4.6, hx = tx - a.x, hz = tz - a.z, hd = Math.hypot(hx, hz) || 1, sp = Math.min(3.6, hd * 2.5);
        a.x += hx / hd * sp * dt; a.z += hz / hd * sp * dt; walk = sp; if ((a.t -= dt) <= 0) duelNext(a, P, d); break; }
      case 'close': a.yaw = toP; walk = 9; if (d > 2.4) { a.x += dx / d * 9 * dt; a.z += dz / d * 9 * dt; } if ((a.t -= dt) <= 0 || d < 2.6) comboStep(a, P, 0.45); break;
      case 'cw': pose = 'wind'; k = Math.min(1, (a.t0 - a.t) / 0.3); if (a.tele) a.tele.m.position.set(a.x, a.y + 0.06, a.z);
        if ((a.t -= dt) <= 0) {
          if (a.feint) { a.feint = false; sfx('whoosh', 0.3); comboStep(a, P, 0.36, true); break; }   // the bluff: it pulls the swing and goes again, for real
          a.st = 'cs'; a.t = 0.2; a.hitP = false; a.tele = null; sfx('whoosh'); } break;
      case 'cs': pose = 'slash'; k = 1 - a.t / 0.2; a.x += Math.sin(a.dir) * 7 * dt; a.z += Math.cos(a.dir) * 7 * dt;
        if (!a.hitP && d < 3 && Math.abs(angDiff(toP, a.dir)) < 1.0 && hurt(Math.round(14 * K), a.x, a.z, A(a, 'strike'))) a.hitP = true;
        if ((a.t -= dt) <= 0) { if (++a.ci < (B.phase === 2 ? 4 : 3)) comboStep(a, P, 0.3); else { a.st = 'open'; a.t = 1.3; } } break;
      case 'riposte': pose = 'wind'; k = 1 - a.t / 0.28; a.yaw = a.dir; if ((a.t -= dt) <= 0) { a.st = 'cs'; a.t = 0.2; a.hitP = false; a.ci = 9; a.tele = null; sfx('whoosh'); } break;
      case 'thrustw': pose = 'thrustw'; if (!a.tele) a.tele = warn(a, 'thrust', a.t, { feint: decoy, size: 1.2, pt: bpt(a, 1.4, 1.7), decal: ['lane', a.x, a.y, a.z, toP, 12, 1.3, a.t, '#7fe6ff'] });
        if (a.t > 0.3) { a.dir = toP; a.yaw = toP; reaim(a, a.x, a.y, a.z, a.dir, 12, 1.3, a.t, '#7fe6ff'); }
        if ((a.t -= dt) <= 0) { a.st = 'thrust'; a.t = 0.45; a.hitP = false; a.tele = null; sfx('dash'); } break;
      case 'thrust': pose = 'thrust'; a.yaw = a.dir; a.x += Math.sin(a.dir) * 24 * dt; a.z += Math.cos(a.dir) * 24 * dt;
        if (Math.random() < 0.8) particles.add.spawn({ x: a.x, y: a.y + 1.6, z: a.z, life: 0.3, size: 0.3, col: new THREE.Color('#7fe6ff'), a: 0.4, drag: 4 });
        if (!a.hitP && d < 1.7 && hurt(Math.round(20 * K), a.x, a.z, A(a, 'thrust'))) a.hitP = true;
        if ((a.t -= dt) <= 0) { a.st = 'open'; a.t = 1.0; } break;
      case 'wavew': pose = 'raise'; k = 1 - a.t / 0.6; a.yaw += clamp(angDiff(toP, a.yaw), -6 * dt, 6 * dt);
        if ((a.t -= dt) <= 0) { for (let i = -2; i <= 2; i++) orb(a.x + Math.sin(a.yaw) * 1.2, a.y + 1.6, a.z + Math.cos(a.yaw) * 1.2, a.yaw + i * 0.2, 6, '#7fe6ff', Math.round(12 * K)); sfx('twang', 0.3); a.st = 'walk'; a.t = 1.2; } break;
      case 'leapw': pose = 'crouch'; if ((a.t -= dt) <= 0) { a.st = 'leap'; a.t = 0; a.lx0 = a.x; a.lz0 = a.z; a.lx1 = P.x; a.lz1 = P.z; a.tele = G.tele.mark(P.x, groundY(P.x, P.z), P.z, 0, 2.8, 6.3, 0.9, '#7fe6ff'); warn(a, 'slam', 0.9, { feint: decoy, size: 1.4, pt: bpt(a, 0.5, 2.8) }); sfx('whoosh'); } break;
      case 'leap': { pose = 'leap'; a.t += dt; const u = Math.min(1, a.t / 0.9); a.x = lerp(a.lx0, a.lx1, u); a.z = lerp(a.lz0, a.lz1, u); a.hy = Math.sin(u * Math.PI) * 5; if (Math.hypot(a.lx1 - a.lx0, a.lz1 - a.lz0) > 0.1) a.yaw = Math.atan2(a.lx1 - a.lx0, a.lz1 - a.lz0);
        if (u >= 1) { a.hy = 0; a.tele = null; G.shake(0.5); sfx('hit', true); particles.puff(a.x, a.y, a.z, 16, '#8a8478', { s: 3 }); if (d < 2.8) hurt(Math.round(22 * K), a.x, a.z, A(a, 'slam'));
          const sa = Math.random() * 6.3; for (let i = 0; i < 10; i++) orb(a.x, a.y + 0.6, a.z, sa + i / 10 * Math.PI * 2, 6, '#7fe6ff', 10); a.st = 'open'; a.t = 1.1; } break; }
      case 'kickw': pose = 'kickw'; k = 1 - a.t / 0.5; a.yaw += clamp(angDiff(toP, a.yaw), -8 * dt, 8 * dt); if (d > 1.7) { a.x += dx / d * 5 * dt; a.z += dz / d * 5 * dt; walk = 5; }   // steps in, knee up
        if ((a.t -= dt) <= 0) { a.st = 'kick'; a.t = 0.2; a.hitP = false; a.tele = null; sfx('whoosh'); } break;
      case 'kick': pose = 'kick'; k = 1 - a.t / 0.2; a.x += Math.sin(a.yaw) * 4 * dt; a.z += Math.cos(a.yaw) * 4 * dt;
        if (!a.hitP && d < 2.3 && Math.abs(angDiff(toP, a.yaw)) < 1.1) { a.hitP = true;
          if (hurt(Math.round(14 * K), a.x, a.z, A(a, 'peril')) && G.lastDefence === 'hit') { G.num(P.x, P.y + 2.6, P.z, 'GUARD KICKED', true, '#ff8a6a'); a.ci = 1; comboStep(a, P, 0.32, true); break; } }   // landed: it follows with a cut
        if ((a.t -= dt) <= 0) { a.st = 'open'; a.t = 0.9; } break;   // dodged: off balance, open
      case 'back': pose = 'crouch'; { const u = 1 - a.t / 0.32; a.x -= Math.sin(a.dir) * 11 * dt; a.z -= Math.cos(a.dir) * 11 * dt; a.hy = Math.sin(u * Math.PI) * 0.6; a.yaw = a.dir; }
        if ((a.t -= dt) <= 0) { a.hy = 0; a.st = 'thrustw'; a.t = 0.42; a.tele = null; } break;   // and straight into a counter-thrust
      case 'open': pose = 'open'; if ((a.t -= dt) <= 0) { a.st = 'walk'; a.t = (0.6 + Math.random() * 0.6) * (a.brain ? BR.idleK(a.brain) : 1); } break;
      case 'stagger': pose = 'stagger'; if ((a.t -= dt) <= 0) { a.st = 'walk'; a.t = 0.5; } break;
      default: a.st = 'walk'; a.t = 1;
    }
    const r = Math.hypot(a.x - AC.x, a.z - AC.z); if (r > LEASH) { a.x = AC.x + (a.x - AC.x) / r * LEASH; a.z = AC.z + (a.z - AC.z) / r * LEASH; }
    // pose: target angles for the sword arm (x = raise/lower, z = out to the side), body lean
    const T = { kickw: [-1.1, 0.3, -0.12], kick: [-0.7, 0.5, -0.3], guard: [-0.9, 0.15, 0], wind: [-2.5 * k - 0.3, -0.7, -0.1], slash: [-2.6 + 3.6 * k, 0.9 - 1.6 * k, 0.25], thrustw: [-0.5, 0.2, -0.15], thrust: [-1.57, 0, 0.35], raise: [-3.0 * k, 0.1, -0.1], crouch: [-1.2, 0.3, 0.3], leap: [-2.8, 0.2, -0.2], open: [0.35, 0.2, 0.3], stagger: [0.6, 0.5, -0.35] }[pose];
    M.armR.rotation.x = damp(M.armR.rotation.x, T[0], 22, dt); M.armR.rotation.z = damp(M.armR.rotation.z, T[1], 22, dt);
    M.body.rotation.x = damp(M.body.rotation.x, T[2], 12, dt);
    M.armL.rotation.x = damp(M.armL.rotation.x, pose === 'thrust' ? 0.8 : pose === 'guard' ? -0.5 : 0, 12, dt); M.armL.rotation.z = -0.25;
    M.sword.rotation.x = pose === 'thrust' || pose === 'thrustw' ? 1.57 : 1.3; M.sword.rotation.y = 0;
    M.body.position.y = pose === 'crouch' ? -0.25 : 0;
    a.walkT = (a.walkT || 0) + dt * Math.min(12, 2 + walk * 1.5); M.legs.forEach((L, i) => { L.rotation.x = pose === 'kickw' ? (i ? -0.9 * k : 0.2) : pose === 'kick' ? (i ? -1.6 : 0.3) : walk ? Math.sin(a.walkT + i * Math.PI) * 0.5 : pose === 'leap' ? (i ? -0.6 : 0.4) : 0; });   // the kick: right knee up, then a front kick
    M.cape.rotation.x = 0.12 + Math.min(0.9, walk * 0.08 + (pose === 'thrust' || pose === 'leap' ? 0.8 : 0));
    M.eye.emissiveIntensity = pose === 'open' || pose === 'stagger' ? 1.5 : a.st === 'cw' || a.st === 'thrustw' ? 14 : 6;
    M.bladeMat.emissiveIntensity = a.st === 'cs' || a.st === 'thrust' ? 3 : 0.4;
  }
  function spawnDecoy(b, P) {
    const M = duelistModel(); scene.add(M.g);
    let x = P.x - (b.x - P.x), z = P.z - (b.z - P.z); const r = Math.hypot(x - AC.x, z - AC.z); if (r > LEASH - 1) { x = AC.x + (x - AC.x) / r * (LEASH - 1); z = AC.z + (z - AC.z) / r * (LEASH - 1); }
    b.decoy = { brain: b.brain, M, x, z, y: groundY(x, z), yaw: Math.atan2(P.x - x, P.z - z), st: 'walk', t: 1.4, hy: 0, side: -b.side, atkI: 2, ci: 0, isDecoy: true };
    for (const o of [b, b.decoy]) particles.burst(o.x, o.y + 1.5, o.z, 24, ['#2a2630', '#7fe6ff', '#e6e0d4'], { s1: 5, up: 2, size: 0.1, l1: 0.8 });
    G.num(b.x, b.y + 4.4, b.z, 'SPLIT!', true, '#7fe6ff'); sfx('poof'); G.shake(0.3);
  }
  function killDecoy(b, why) {
    const c = b.decoy; if (!c) return; if (c.tele) c.tele.kill = true;
    G.fx.dissolve(c.x, c.y + 1.6, c.z, { n: 16, cols: ['#2a2630', '#7fe6ff', '#e6e0d4'], size: 0.12, spread: 1, ground: c.y, wisp: '#dff6ff', wisps: 4 });
    scene.remove(c.M.g); c.dead = true; b.decoy = null; b.decoyT = 10;
    if (why) { G.num(c.x, c.y + 4, c.z, why, true, '#7fe6ff'); G.hitstop(0.06); sfx('shatter'); }
  }
  function updDuelist(b, dt, P) {
    b.litT = Math.max(0, (b.litT || 0) - dt);
    duelAct(b, dt, P, false);
    if (b.phase === 2) {
      if (!b.decoy) { if ((b.decoyT -= dt) <= 0) spawnDecoy(b, P); }
      else {
        const c = b.decoy; duelAct(c, dt, P, true); c.y = damp(c.y, groundY(c.x, c.z), 12, dt);
        c.M.g.position.set(c.x, c.y + c.hy, c.z); c.M.g.rotation.y = c.yaw;
        c.M.g.visible = !(b.litT > 0 && Math.floor(performance.now() / 70) % 3 === 0);   // a Glow mark on the real one makes the fake flicker
        if (b.litT > 0 && !c.shown) { c.shown = true; G.num(c.x, c.y + 4, c.z, 'fake!', false, '#ffe27a'); }
      }
    }
    b.M.eye.color.set('#000'); b.M.eye.emissive.set(b.litT > 0 ? '#ffe27a' : '#7fe6ff');
  }

  // the brain watches: guarding up close, keeping away, dashing, drinking a flask in reach; the gear sets a floor
  function watch(b, dt, P) {
    const H = G.handsNow ? G.handsNow() : null, d = playerDist(P), S = b.seen;
    BR.tick(b.brain, dt, { guarding: P.guarding, dist: d, gear: H ? { guard: H.guard, ranged: H.fL === 'bow' || H.fL === 'seal' || H.fR === 'seal' } : {} });
    const dashing = P.dashT > 0; if (dashing && !S.dash) BR.observe(b.brain, 'dash'); S.dash = dashing;
    const drinking = P.drinkT > 0; if (drinking && !S.drink && d < 7) BR.observe(b.brain, 'heal'); S.drink = drinking;
  }
  // when the boss has clearly read a habit (above 0.7), a short body cue says so, with no UI: the Thornback paws the
  // ground, the Golem's core flares, the Moth's wings shudder, the Warden's roots stir, the Duelist re-grips its sword
  function cue(b, dt) {
    const br = b.brain; if (!br) return; b.cued = b.cued || {};
    for (const h of BR.HABITS) { const v = BR.level(br, h); if (v > 0.7 && !b.cued[h] && h !== 'passive' && h !== 'heal') { b.cued[h] = true; b.cueT = 0.9; } else if (v < 0.4) b.cued[h] = false; }
    if (!(b.cueT > 0)) return; b.cueT -= dt; const u = Math.max(0, b.cueT) / 0.9, M = b.M, w = Math.sin(performance.now() * 0.03) * u;
    if (b.kind === 'thorn') { M.body.rotation.z += w * 0.08; if (Math.random() < 0.5) particles.puff(b.x + Math.sin(b.yaw) * 1.3, b.y, b.z + Math.cos(b.yaw) * 1.3, 1, '#8a8478', { s: 1 }); }
    else if (b.kind === 'golem') M.core.emissiveIntensity += 10 * u;
    else if (b.kind === 'moth') M.wings.forEach(g => { g.pivot.rotation.z += w * 0.35; });
    else if (b.kind === 'warden') { if (Math.random() < 0.6) { const a = Math.random() * 6.28; particles.puff(b.x + Math.sin(a) * 2.2, b.y, b.z + Math.cos(a) * 2.2, 1, '#6a5a44', { s: 1.2 }); } }
    else if (b.kind === 'duelist') M.sword.rotation.y = Math.sin((1 - u) * Math.PI * 2) * 1.2;
  }
  function update(dt, P) {
    LP = P;
    // root spikes: burst up, hold, sink
    for (let i = spikes.length - 1; i >= 0; i--) { const k = spikes[i]; k.t += dt; if (k.t < 0) continue; const u = k.t < 0.12 ? k.t / 0.12 : k.t < 0.7 ? 1 : 1 - (k.t - 0.7) / 0.4; k.m.position.y = k.y - 1.7 + 1.9 * Math.max(0, u); if (k.t > 1.1) { scene.remove(k.m); spikes.splice(i, 1); } }
    if (B) B.weakFlash = Math.max(0, (B.weakFlash || 0) - dt * 3);
    // lobbed magma
    for (let i = lobs.length - 1; i >= 0; i--) { const l = lobs[i]; l.t += dt; if (l.t < 0) { l.m.visible = false; continue; } l.m.visible = true; const u = Math.min(1, l.t / l.dur);
      const x = lerp(l.x0, l.x1, u), z = lerp(l.z0, l.z1, u), y = lerp(l.y0, groundY(l.x1, l.z1), u) + Math.sin(u * Math.PI) * 5; l.m.position.set(x, y, z); l.m.rotation.x += dt * 6;
      if (u >= 1) { scene.remove(l.m); lobs.splice(i, 1); particles.burst(x, y, z, 14, ['#ff7a2a', '#ffb04a', '#3a2a22'], { s1: 5, size: 0.1 }); if (Math.hypot(P.x - x, P.z - z) < 1.4) hurt(16, x, z, A(B, 'strike', { el: 0, proj: true })); pool(x, z, 1.1); } }
    updClouds(dt, P);
    // lava pools: hurt unless crusted over by frost
    for (let i = pools.length - 1; i >= 0; i--) { const p = pools[i]; p.t -= dt; p.tick -= dt; if (p.t <= 0) { scene.remove(p.m); pools.splice(i, 1); continue; }
      p.m.material.opacity = Math.min(0.95, p.t); if (!p.cooled) p.m.material.emissiveIntensity = 1.8 + Math.sin(performance.now() * 0.004 + p.x) * 0.6; if (!p.cooled && Math.random() < dt * 3) particles.add.spawn({ x: p.x + (Math.random() - 0.5) * p.r, y: p.m.position.y, z: p.z + (Math.random() - 0.5) * p.r, vy: 1, life: 0.6, size: 0.07, col: new THREE.Color('#ffb04a') });
      if (!p.cooled && p.tick <= 0 && Math.hypot(P.x - p.x, P.z - p.z) < p.r && P.dashT <= 0) { p.tick = 0.5; hurt(7, p.x, p.z, { kind: 'dot', el: 0 }); } }
    if (!B) return;
    const b = B, M = b.M;
    if (b.dead) { b.deathT -= dt; M.g.scale.setScalar(Math.max(0.01, b.deathT / 2.6)); M.g.rotation.y += dt * 2; if (b.deathT <= 0) { scene.remove(M.g); B = null; bar().hidden = true; } return; }
    b.flash = Math.max(0, b.flash - dt * 6); b.pop = Math.max(0, b.pop - dt * 6);
    if (b.st === 'intro') {
      if (b.D.rise) { b.hy = Math.min(0, b.hy + dt * 3.2); if (Math.random() < 0.5) particles.puff(b.x + (Math.random() - 0.5) * 3, b.y, b.z + (Math.random() - 0.5) * 3, 1, '#6a5a44', { s: 2 }); }
      else b.hy = Math.max(b.kind === 'moth' ? 2.6 : 0, b.hy - dt * 14);
      if (b.hy <= (b.kind === 'moth' ? 2.6 : 0) && b.hy >= (b.kind === 'moth' ? 2.6 : 0) - 0.01 && !b.landed) { b.landed = true; G.shake(0.8); sfx('hit', true); particles.puff(b.x, b.y, b.z, 24, '#8a8478', { s: 4 }); }
      if ((b.t -= dt) <= 0) { b.st = b.kind === 'moth' ? 'idle' : 'walk'; b.t = 1; }
    } else if (P.hp > 0) {
      tickBalance(b.bal, dt, false); watch(b, dt, P);
      if (b.st === 'broken') updBroken(b, dt); else if (b.kind === 'thorn') updThorn(b, dt, P); else if (b.kind === 'golem') updGolem(b, dt, P); else if (b.kind === 'warden') updWarden(b, dt, P); else if (b.kind === 'duelist') updDuelist(b, dt, P); else updMoth(b, dt, P);
      if (b.st !== 'broken') cue(b, dt);
    }
    const r = Math.hypot(b.x - AC.x, b.z - AC.z); if (r > LEASH) { b.x = AC.x + (b.x - AC.x) / r * LEASH; b.z = AC.z + (b.z - AC.z) / r * LEASH; }
    b.y = damp(b.y, groundY(b.x, b.z), 12, dt);
    M.g.position.set(b.x, b.y + (b.kind === 'moth' || b.D.hyMode || b.st === 'intro' ? b.hy : 0), b.z); M.g.rotation.y = b.yaw;
    const p = b.pop; M.g.scale.set(1 + p * 0.08, 1 - p * 0.06, 1 + p * 0.08);
    for (const m of M.mats) m.emissive.setRGB(b.flash * 0.8, b.flash * 0.8, b.flash * 0.8);
    if (b.rim) { b.rim.k.value = b.tellK || 0; if (b.tellCol) b.rim.col.value.copy(b.tellCol); }   // tells: the silhouette heats up
    // HUD
    const el = bar(); el.querySelector('.fill').style.transform = `scaleX(${clamp(b.hp / b.max, 0, 1)})`; el.querySelector('em').textContent = b.st === 'broken' ? 'BROKEN — riposte!' : b.D.label(b);
    const bb = el.querySelector('.bbal'), bf = b.bal.broken > 0 ? 1 : b.bal.v / b.bal.max;   // the balance bar grows from the middle
    bb.classList.toggle('on', bf > 0.01); bb.classList.toggle('brk', b.bal.broken > 0); bb.classList.toggle('hi', bf > 0.75); bb.firstChild.style.transform = `scaleX(${bf.toFixed(3)})`;
  }

  // lets the player's targeting / arrows / deflected orbs see the boss
  // (weakFlash decays in update)
  function targets() {
    if (!B || B.dead || B.st === 'intro') return [];
    const b = B; if (b.kind === 'warden' && b.hy < -1) return [];
    const low = b.kind === 'moth' ? b.hy < 1.4 : b.kind === 'duelist' ? b.hy < 1.6 : true;
    const out = [{ ref: b, x: b.x, z: b.z, y: b.y + (b.kind === 'moth' ? b.hy - 1 : b.D.hyMode ? Math.max(0, b.hy) : 0), r: b.r, h: b.D.h || (b.kind === 'golem' ? 4 : b.kind === 'thorn' ? 2.8 : 2), meleeOk: low, enemy: true,
      hit: (dmg, dx, dz, k, meta) => damage(dmg, dx, dz, k, meta && meta.el != null ? meta : { ...(meta || {}) }) }];
    const c = b.decoy; if (c) out.push({ ref: c, x: c.x, z: c.z, y: c.y + c.hy, r: b.r, h: b.D.h, meleeOk: c.hy < 1.6, enemy: true, hit: (dmg, dx, dz, k, meta) => killDecoy(b, meta && meta.el === 3 ? 'REVEALED' : 'DECOY') });
    return out;
  }
  function orbHit(o) { if (!B || B.dead) return false; const b = B; if (b.decoy && Math.hypot(o.x - b.decoy.x, o.z - b.decoy.z) < b.r + 0.5) { killDecoy(b, 'DECOY'); return true; } if (b.kind === 'warden' && b.hy < -1) return false; if (Math.hypot(o.x - b.x, o.z - b.z) < b.r + 0.5) { damage(30, o.vx, o.vz, 6, { reflected: true }); return true; } return false; }
  // Frost arrows that land in lava crust it over; Ember arrows that land by a dead brazier relight it.
  function arrowLand(x, z, el) {
    if (el === 1) for (const p of pools) if (!p.cooled && Math.hypot(p.x - x, p.z - z) < p.r + 0.8) { p.cooled = true; p.m.material = crustMat; particles.burst(p.x, p.m.position.y + 0.2, p.z, 10, ['#dff6ff', '#8fd8ff'], { s1: 3, size: 0.07 }); }
  }
  function arrowNear(x, y, z, el) {
    if (el !== 0) return false;
    for (const f of arenaFires()) if (!f.lit && Math.hypot(f.x - x, f.z - z) < 1.3 && Math.abs(f.y - y) < 2) { f.lit = true; G.flash(f.x, f.y, f.z, '#ff8a3a', 10, 0.5); particles.burst(f.x, f.y, f.z, 18, ['#ff7a2a', '#ffd27a'], { s1: 4, up: 3, size: 0.09 }); sfx('perfect'); return true; }
    return false;
  }
  function nextPhase() { if (!B || B.dead) return; const b = B; if (b.kind === 'moth') { if (b.phase < 3) { b.hp = b.phase === 1 ? 600 : 300; phaseUp(b, b.phase + 1); } else die(b); } else if (b.phase === 1) { b.hp = Math.floor(b.max / 2); check(b); } else die(b); }
  return { start, end, update, targets, orbHit, arrowLand, arrowNear, nextPhase, setHp, get active() { return B; } };
}
