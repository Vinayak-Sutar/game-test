// Bosses rebuilt in 3D. Each keeps its 2D identity but the arena now reacts:
//  Thornback — armoured face; bait its charge into a pillar to daze it (the pillar shatters). Phase 2 chains charges.
//  Cinder Golem — fire heals it; 3 Frost hits cool it (armour cracks, ×2 damage); Ember on a cooled golem = Steam.
//                 Its slams and lobbed magma leave lava pools; Frost arrows crust them over.
//  Gloom Moth — bark shell blocks damage until a reaction (Frost→Ember = Steam) or a charged heavy swing breaks it.
//               Phase 2 calls Lantern Mites and draws ground lines; phase 3 snuffs the braziers and the arena goes dark:
//               it only takes full damage near a lit brazier (relight with Ember arrows) or after a Glow arrow.
// Melee reaches the Moth only when it is low (after a dive). Arrows always reach.
import * as THREE from 'three';
import { clamp, lerp, damp, angDiff } from '../core/util.js';
import { sfx } from '../core/audio.js';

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

/* ---------------- boss controller ---------------- */
export function createBosses(G) {
  const { scene, world, particles } = G;
  let B = null; const lobs = [], pools = [], lines = [];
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
    B = { kind, D, M, x: AC.x, z: AC.z - 2, y, hy: kind === 'moth' ? 12 : 12, yaw: 0, hp: D.hp, max: D.hp, r: D.r, phase: 1, st: 'intro', t: 2.2, flash: 0, pop: 0, dead: false, deathT: 0,
      cnt: 0, cool: 0, coolT: 0, shell: true, shellT: 0, litT: 0, frostT: -9, atkI: 0, sa: 0, sT: 0, f1: false, f2: false, dir: 0, chain: false, hitP: false, wing: 0, landed: false, wkT: 0 };
    M.g.position.set(B.x, y + B.hy, B.z); scene.add(M.g);
    arenaReset(true);
    bar().hidden = false; bar().querySelector('b').textContent = D.name;
    bar().querySelector('.pips').style.background = kind === 'moth' ? 'linear-gradient(90deg,transparent calc(33.3% - 1px),#e9d9c0 0 calc(33.3% + 1px),transparent 0 calc(66.6% - 1px),#e9d9c0 0 calc(66.6% + 1px),transparent 0)' : 'linear-gradient(90deg,transparent calc(50% - 1px),#e9d9c0 0 calc(50% + 1px),transparent 0)';
    G.toast(D.name, 'guardian of the shard'); sfx('whoosh'); G.shake(0.4);
  }
  function end(silent) {
    if (B) scene.remove(B.M.g); B = null;
    for (const l of lobs) { scene.remove(l.m); if (l.tele) l.tele.kill = true; } lobs.length = 0;
    for (const p of pools) scene.remove(p.m); pools.length = 0;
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
    const d = Math.round(dmg * k);
    if (d > 0) { b.hp -= d; G.num(b.x, b.y + (b.kind === 'moth' ? b.hy + 1.2 : 3.6), b.z, d, k > 1.2, k < 0.5 ? '#bdb3c8' : '#fff4e0'); }
    if (note) G.num(b.x, b.y + (b.kind === 'moth' ? b.hy + 2 : 4.4), b.z, note, false, '#ffd36b');
    flashB(b); check(b);
  }
  function flashB(b) { b.flash = 1; b.pop = 1; }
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
    if (b.phase === 1 && b.hp <= b.max / 2) { b.phase = 2; G.num(b.x, b.y + 4.5, b.z, 'ENRAGED', true, '#ff7a6a'); G.shake(0.5); sfx('hit', true); }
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
    for (let i = 0; i < 5; i++) setTimeout(() => { if (!B) return; { const yy = b.y + 1 + Math.random() * 2 + (b.kind === 'moth' ? b.hy - 1 : 0); G.fx.dissolve(b.x + (Math.random() - 0.5) * 2, yy, b.z + (Math.random() - 0.5) * 2, { n: 18, cols: b.kind === 'golem' ? ['#2f2a28', '#3e3632', '#ff7a2a'] : b.kind === 'thorn' ? ['#4c5244', '#a49c8e', '#2c3426'] : ['#3a2e3a', '#6a5644', '#c97b8e'], size: 0.2, spread: 1.6, ground: b.y, wisp: '#f3e2c7', wisps: 10 }); } G.shake(0.35); }, i * 300);
    G.dark = 0; G.toast(b.D.name + ' falls', '');
  }

  /* attacks */
  function orb(x, y, z, a, sp, col, dmg = 12, r = 0) { G.enemies.makeOrb(x, y, z, Math.sin(a) * sp, Math.cos(a) * sp, col, { dmg, r, life: 5 }); }
  function radial(b, n, off, sp, col, dmg, y) { for (let k = 0; k < n; k++) orb(b.x, y ?? b.y + 1.2, b.z, (k + off) / n * Math.PI * 2 + b.sa, sp, col, dmg); sfx('twang', 0.2); }
  function lob(b, tx, tz, delay) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), poolMat()); scene.add(m);
    const tele = G.tele.add(tx, groundY(tx, tz), tz, 0, 1.4, 6.3, 1.0 + delay, '#ff7a2a');
    lobs.push({ m, x0: b.x, z0: b.z, y0: b.y + 3, x1: tx, z1: tz, t: -delay, dur: 1.0, tele });
  }
  function pool(x, z, r, t = 7) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2), poolMat()); m.position.set(x, groundY(x, z) + 0.05, z); m.renderOrder = 2; scene.add(m); pools.push({ m, x, z, r, t, cooled: false, tick: 0 }); }
  function playerDist(P) { return Math.hypot(P.x - B.x, P.z - B.z); }

  function updThorn(b, dt, P) {
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), M = b.M;
    if (b.st !== 'charge' && b.st !== 'dazed' && b.st !== 'intro') b.yaw += clamp(angDiff(toP, b.yaw), -2.4 * dt, 2.4 * dt);
    let mv = 0, legK = 0;
    switch (b.st) {
      case 'walk': mv = b.phase === 2 ? 2.2 : 1.7; legK = 1; if ((b.t -= dt) <= 0) { b.cnt++; if (b.cnt % 3 === 0 && d < 5) { b.st = 'stompw'; b.t = 0.8; b.tele = G.tele.add(b.x, b.y, b.z, 0, 3.2, 6.3, 0.8); } else { b.st = 'wind'; b.t = 0.9; } } break;
      case 'wind':
        if (b.t > 0.35) { b.dir = toP; b.yaw = toP; if (b.tele) b.tele.kill = true; b.tele = G.tele.lane(b.x, b.y, b.z, b.dir, 16, 2.6, b.t); }
        if (Math.random() < 0.4) particles.puff(b.x - Math.sin(b.yaw) * 1.5, b.y, b.z - Math.cos(b.yaw) * 1.5, 1, '#8a8478', { s: 0.8 });
        if ((b.t -= dt) <= 0) { b.st = 'charge'; b.t = 1.1; b.hitP = false; b.tele = null; sfx('dash'); } break;
      case 'charge': {
        const sp = b.phase === 2 ? 14 : 12, nx = b.x + Math.sin(b.dir) * sp * dt, nz = b.z + Math.cos(b.dir) * sp * dt; legK = 2.5;
        if (Math.random() < 0.8) particles.puff(b.x, b.y, b.z, 1, '#8a8478', { s: 1.2 });
        if (!b.hitP && d < b.r + 0.6 && G.hurtPlayer(22, b.x, b.z, 'ground')) b.hitP = true;
        // pillar ahead? crash into it: pillar shatters, boss is dazed
        const hx = b.x + Math.sin(b.dir) * (b.r + 0.3), hz = b.z + Math.cos(b.dir) * (b.r + 0.3);
        const pil = G.arenaPillars.find(p => !p.broken && Math.hypot(p.col.x - hx, p.col.z - hz) < p.col.r + 0.4);
        if (pil) { breakPillar(pil); daze(b, 2.6); G.shake(0.6); G.hitstop(0.1); G.slowmo(0.8, 0.3); sfx('hit', true); G.num(b.x, b.y + 4.6, b.z, 'CRASH!', true, '#ffd36b'); break; }
        if (Math.hypot(nx - AC.x, nz - AC.z) > LEASH || (b.t -= dt) <= 0) {
          if (b.phase === 2 && !b.chain) { b.chain = true; b.st = 'wind'; b.t = 0.55; } else { b.chain = false; b.st = 'walk'; b.t = 1.5; particles.puff(b.x, b.y, b.z, 10, '#8a8478', { s: 2 }); }
        } else { b.x = nx; b.z = nz; }
        break;
      }
      case 'stompw': if ((b.t -= dt) <= 0) { b.tele = null; G.shake(0.55); sfx('hit', true); if (d < 3.2) G.hurtPlayer(14, b.x, b.z, 'ground'); b.sa = Math.random() * 6.3; radial(b, b.phase === 2 ? 12 : 9, 0, 5, '#c8b8a0', 10, b.y + 0.6); particles.puff(b.x, b.y, b.z, 16, '#8a8478', { s: 3 }); b.st = 'walk'; b.t = 1.6; } break;
      case 'dazed': legK = 0; if (Math.random() < dt * 8) particles.add.spawn({ x: b.x + Math.sin(performance.now() * 0.006) * 0.9, y: b.y + 3.6, z: b.z + Math.cos(performance.now() * 0.006) * 0.9, life: 0.5, size: 0.14, col: new THREE.Color('#ffd36b') }); if ((b.t -= dt) <= 0) { b.st = 'walk'; b.t = 1; } break;
    }
    if (mv) { b.x += Math.sin(b.yaw) * mv * dt; b.z += Math.cos(b.yaw) * mv * dt; }
    if (b.st === 'walk' && d < b.r + 0.5) G.hurtPlayer(10, b.x, b.z, 'ground');
    // pose
    const tt = performance.now() * 0.001 * (legK ? 6 * legK : 0);
    M.legs.forEach((L, i) => { L.rotation.x = legK ? Math.sin(tt + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.5 : 0; });
    M.body.rotation.x = b.st === 'wind' ? -0.2 : b.st === 'charge' ? 0.18 : b.st === 'stompw' ? -0.35 * (1 - b.t / 0.8) : 0;
    M.body.rotation.z = b.st === 'dazed' ? Math.sin(performance.now() * 0.01) * 0.12 : 0;
    M.eye.emissiveIntensity = b.st === 'wind' ? 14 : b.st === 'dazed' ? 1 : 5;
    M.weakMat.emissiveIntensity = 0.65 + Math.sin(performance.now() * 0.004) * 0.3 + 6 * (b.weakFlash || 0);
  }
  function breakPillar(p) {
    p.broken = true; p.col.h = 1.2; p.obj.scale.set(1, 0.32, 1);
    particles.burst(p.col.x, groundY(p.col.x, p.col.z) + 2, p.col.z, 36, ['#b8b2a6', '#8a857c', '#d8d2c4'], { s1: 7, up: 4, size: 0.16, g: 12, l1: 1.2 });
    particles.puff(p.col.x, groundY(p.col.x, p.col.z), p.col.z, 14, '#a8a29a', { s: 2.5 });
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
        if ((b.t -= dt) <= 0) { b.cnt++; if (b.phase === 2 && b.cnt % 3 === 0) { b.st = 'erupt'; b.t = 1.0; b.tele = G.tele.add(b.x, b.y, b.z, 0, 5, 6.3, 1.0, '#ff7a2a'); } else if (d < 4) { b.st = 'slamw'; b.t = cool ? 1.3 : 0.95; b.tele = G.tele.add(b.x + Math.sin(b.yaw) * 1.6, b.y, b.z + Math.cos(b.yaw) * 1.6, 0, 3, 6.3, b.t); } else { b.st = 'lobw'; b.t = 0.6; } } break;
      case 'slamw': arm = 1 - b.t / (cool ? 1.3 : 0.95); if ((b.t -= dt) <= 0) {
        b.tele = null; const sx = b.x + Math.sin(b.yaw) * 1.6, sz = b.z + Math.cos(b.yaw) * 1.6; G.shake(0.6); sfx('hit', true); particles.puff(sx, groundY(sx, sz), sz, 18, '#5a4a40', { s: 3 });
        if (Math.hypot(P.x - sx, P.z - sz) < 3) G.hurtPlayer(18, sx, sz, 'ground');
        if (!cool) for (let k = 0; k < 3; k++) { const a = b.yaw + (k - 1) * 0.9; pool(sx + Math.sin(a) * 2, sz + Math.cos(a) * 2, 1.2); }
        b.st = 'rest'; b.t = 0.9; } break;
      case 'lobw': arm = 0.5; if ((b.t -= dt) <= 0) { for (let k = 0; k < 3; k++) { const lead = 0.7, px = P.x + P.vx * lead + (k ? (Math.random() - 0.5) * 4 : 0), pz = P.z + P.vz * lead + (k ? (Math.random() - 0.5) * 4 : 0); lob(b, px, pz, k * 0.15); } sfx('whoosh'); b.st = 'walk'; b.t = 1.8; } break;
      case 'erupt': if (Math.random() < 0.5) G.shake(0.04); if ((b.t -= dt) <= 0) { b.tele = null; b.sa = Math.random() * 6.3; radial(b, 16, 0, 5, '#ff8a3d', 11, b.y + 1); setTimeout(() => { if (B === b && !b.dead) { b.sa += 0.2; radial(b, 16, 0.5, 4, '#ff8a3d', 11, b.y + 1); } }, 350); G.shake(0.4); b.st = 'walk'; b.t = 1.6; } break;
      case 'rest': if ((b.t -= dt) <= 0) { b.st = 'walk'; b.t = 1.4; } break;
    }
    if (d < b.r + 0.5 && !cool) G.hurtPlayer(8, b.x, b.z);   // heat aura
    M.arms.forEach(A => { A.rotation.x = -arm * 2.6 + (b.st === 'rest' ? 0.6 : Math.sin(performance.now() * 0.003) * 0.1); });
    M.body.position.y = b.st === 'walk' ? Math.abs(Math.sin(performance.now() * 0.004)) * 0.1 : 0;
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
        if ((b.t -= dt) <= 0) next(b, P); break; }
      case 'volley': if (!b.f1 && b.t < 0.5) { b.f1 = true; radial(b, b.phase === 3 ? 16 : 12, 0, 5, '#c95b7c', 12, b.y + b.hy - 0.4); } if (!b.f2 && b.t < 0.15) { b.f2 = true; radial(b, b.phase === 3 ? 16 : 12, 0.5, 4, '#c95b7c', 12, b.y + b.hy - 0.4); } if ((b.t -= dt) <= 0) { b.st = 'idle'; b.t = idleT; } break;
      case 'divew': wantH = 3.2; if (b.t > 0.3) { b.dir = toP; if (b.tele) b.tele.kill = true; b.tele = G.tele.lane(b.x, b.y, b.z, b.dir, 14, 2.4, b.t, '#c95b7c'); } if ((b.t -= dt) <= 0) { b.st = 'dive'; b.t = 0.8; b.hitP = false; b.tele = null; sfx('dash'); } break;
      case 'dive': wantH = 0.9; b.x += Math.sin(b.dir) * 13 * dt; b.z += Math.cos(b.dir) * 13 * dt; b.yaw = b.dir;
        if (!b.hitP && d < b.r + 0.5) { b.hitP = true; G.hurtPlayer(20, b.x, b.z); }
        if (Math.random() < 0.7) particles.add.spawn({ x: b.x, y: b.y + b.hy, z: b.z, life: 0.5, size: 0.25, col: new THREE.Color('#c97b8e'), a: 0.6, drag: 3 });
        if (Math.hypot(b.x - AC.x, b.z - AC.z) > LEASH || (b.t -= dt) <= 0) { b.st = 'rest'; b.t = 1.1; G.shake(0.3); particles.puff(b.x, b.y, b.z, 14, '#8a8478', { s: 2.5 }); } break;
      case 'rest': wantH = 0.7; if ((b.t -= dt) <= 0) { b.st = 'idle'; b.t = idleT; } break;
      case 'spiral': b.sa += dt * 2.6; if ((b.sT -= dt) <= 0) { b.sT = b.phase === 3 ? 0.08 : 0.1; for (let k = 0; k < 2; k++) orb(b.x, b.y + b.hy - 0.3, b.z, b.sa + k * Math.PI, 4.5, '#c95b7c', 10); } if ((b.t -= dt) <= 0) { b.st = 'idle'; b.t = idleT; } break;
      case 'linesw': if ((b.t -= dt) <= 0) { b.st = 'lines'; b.t = 0.4; G.shake(0.3); sfx('dash'); for (const L of lines) { L.on = true; for (let s = 0; s < 10; s++) { const u = s / 9; particles.burst(L.x + Math.sin(L.a) * L.len * u, groundY(L.x, L.z) + 0.2, L.z + Math.cos(L.a) * L.len * u, 2, ['#c95b7c', '#f3e2c7'], { up: 4, s1: 1, size: 0.1 }); } } } break;
      case 'lines': for (const L of lines) if (L.on && !L.hit) { const ex = Math.sin(L.a), ez = Math.cos(L.a), rx = P.x - L.x, rz = P.z - L.z, along = rx * ex + rz * ez, perp = Math.abs(rx * ez - rz * ex); if (along > 0 && along < L.len && perp < 0.55 && G.hurtPlayer(16, P.x - ez, P.z + ex, 'ground')) L.hit = true; }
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
  function next(b, P) {
    const L = b.phase === 1 ? ['volley', 'dive', 'volley', 'dive'] : b.phase === 2 ? ['spiral', 'lines', 'dive', 'summon', 'volley', 'lines'] : ['lines', 'dive', 'spiral', 'volley', 'dive', 'lines'];
    const a = L[b.atkI++ % L.length];
    if (a === 'volley') { b.st = 'volley'; b.t = 0.95; b.f1 = b.f2 = false; b.sa = Math.random() * 6.3; }
    else if (a === 'dive') { b.st = 'divew'; b.t = 0.9; }
    else if (a === 'spiral') { b.st = 'spiral'; b.t = 2.4; b.sa = Math.random() * 6.3; b.sT = 0; }
    else if (a === 'lines') { b.st = 'linesw'; b.t = 1.0; lines.length = 0; const n = b.phase === 3 ? 4 : 3; for (let k = 0; k < n; k++) { const a2 = k ? Math.random() * Math.PI * 2 : Math.atan2(P.x - b.x, P.z - b.z) + Math.PI / 2, len = 12, cx = P.x + (k ? (Math.random() - 0.5) * 4 : 0), cz = P.z + (k ? (Math.random() - 0.5) * 4 : 0), sx = cx - Math.sin(a2) * len / 2, sz = cz - Math.cos(a2) * len / 2; lines.push({ x: sx, z: sz, a: a2, len, tele: G.tele.lane(sx, groundY(sx, sz), sz, a2, len, 1.1, 1.0, '#c95b7c') }); } }
    else if (a === 'summon') { b.st = 'summon'; b.t = 0.7; }
  }

  function update(dt, P) {
    if (B) B.weakFlash = Math.max(0, (B.weakFlash || 0) - dt * 3);
    // lobbed magma
    for (let i = lobs.length - 1; i >= 0; i--) { const l = lobs[i]; l.t += dt; if (l.t < 0) { l.m.visible = false; continue; } l.m.visible = true; const u = Math.min(1, l.t / l.dur);
      const x = lerp(l.x0, l.x1, u), z = lerp(l.z0, l.z1, u), y = lerp(l.y0, groundY(l.x1, l.z1), u) + Math.sin(u * Math.PI) * 5; l.m.position.set(x, y, z); l.m.rotation.x += dt * 6;
      if (u >= 1) { scene.remove(l.m); lobs.splice(i, 1); particles.burst(x, y, z, 14, ['#ff7a2a', '#ffb04a', '#3a2a22'], { s1: 5, size: 0.1 }); if (Math.hypot(P.x - x, P.z - z) < 1.4) G.hurtPlayer(16, x, z); pool(x, z, 1.1); } }
    // lava pools: hurt unless crusted over by frost
    for (let i = pools.length - 1; i >= 0; i--) { const p = pools[i]; p.t -= dt; p.tick -= dt; if (p.t <= 0) { scene.remove(p.m); pools.splice(i, 1); continue; }
      p.m.material.opacity = Math.min(0.95, p.t); if (!p.cooled) p.m.material.emissiveIntensity = 1.8 + Math.sin(performance.now() * 0.004 + p.x) * 0.6; if (!p.cooled && Math.random() < dt * 3) particles.add.spawn({ x: p.x + (Math.random() - 0.5) * p.r, y: p.m.position.y, z: p.z + (Math.random() - 0.5) * p.r, vy: 1, life: 0.6, size: 0.07, col: new THREE.Color('#ffb04a') });
      if (!p.cooled && p.tick <= 0 && Math.hypot(P.x - p.x, P.z - p.z) < p.r && P.dashT <= 0) { p.tick = 0.5; G.hurtPlayer(7, p.x, p.z, 'ground'); } }
    if (!B) return;
    const b = B, M = b.M;
    if (b.dead) { b.deathT -= dt; M.g.scale.setScalar(Math.max(0.01, b.deathT / 2.6)); M.g.rotation.y += dt * 2; if (b.deathT <= 0) { scene.remove(M.g); B = null; bar().hidden = true; } return; }
    b.flash = Math.max(0, b.flash - dt * 6); b.pop = Math.max(0, b.pop - dt * 6);
    if (b.st === 'intro') {
      b.hy = Math.max(b.kind === 'moth' ? 2.6 : 0, b.hy - dt * 14);
      if (b.hy <= (b.kind === 'moth' ? 2.6 : 0) && !b.landed) { b.landed = true; G.shake(0.8); sfx('hit', true); particles.puff(b.x, b.y, b.z, 24, '#8a8478', { s: 4 }); }
      if ((b.t -= dt) <= 0) { b.st = b.kind === 'moth' ? 'idle' : 'walk'; b.t = 1; }
    } else if (P.hp > 0) {
      if (b.kind === 'thorn') updThorn(b, dt, P); else if (b.kind === 'golem') updGolem(b, dt, P); else updMoth(b, dt, P);
    }
    const r = Math.hypot(b.x - AC.x, b.z - AC.z); if (r > LEASH) { b.x = AC.x + (b.x - AC.x) / r * LEASH; b.z = AC.z + (b.z - AC.z) / r * LEASH; }
    b.y = damp(b.y, groundY(b.x, b.z), 12, dt);
    M.g.position.set(b.x, b.y + (b.kind === 'moth' || b.st === 'intro' ? b.hy : 0), b.z); M.g.rotation.y = b.yaw;
    const p = b.pop; M.g.scale.set(1 + p * 0.08, 1 - p * 0.06, 1 + p * 0.08);
    for (const m of M.mats) m.emissive.setRGB(b.flash * 0.8, b.flash * 0.8, b.flash * 0.8);
    // HUD
    const el = bar(); el.querySelector('.fill').style.transform = `scaleX(${clamp(b.hp / b.max, 0, 1)})`; el.querySelector('em').textContent = b.D.label(b);
  }

  // lets the player's targeting / arrows / deflected orbs see the boss
  // (weakFlash decays in update)
  function targets() {
    if (!B || B.dead || B.st === 'intro') return [];
    const b = B, low = b.kind !== 'moth' || b.hy < 1.4;
    return [{ ref: b, x: b.x, z: b.z, y: b.y + (b.kind === 'moth' ? b.hy - 1 : 0), r: b.r, h: b.kind === 'golem' ? 4 : b.kind === 'thorn' ? 2.8 : 2, meleeOk: low, enemy: true,
      hit: (dmg, dx, dz, k, meta) => damage(dmg, dx, dz, k, meta && meta.el != null ? meta : { ...(meta || {}) }) }];
  }
  function orbHit(o) { if (!B || B.dead) return false; const b = B; if (Math.hypot(o.x - b.x, o.z - b.z) < b.r + 0.5) { damage(30, o.vx, o.vz, 6, { reflected: true }); return true; } return false; }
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
