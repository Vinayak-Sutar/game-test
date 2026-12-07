// Enemies, built in code (faceted, muted body + one loud accent colour). One data table (TYPES), one behaviour per type.
//  Ashling       melee grunt: readable wind-up, punishable lunge.
//  Lantern Mite  ranged pest: hovers at 6–9 m and spits slow, deflectable orbs.
//  Bristleback   charger: long telegraphed charge; dodge it into a wall, tree or Earth Wall and it crashes, dazed.
//  Dusk Moth     flyer: circles out of sword reach, telegraphs a swoop, then rests on the ground (punish window).
//  Glimmer Wisp  caster: blinks away when you close in, casts 3-orb fans. Glow (lit) pins it: it can't blink.
//  Shellback     armoured: the shell shrugs off hits. Fire makes it rear up; an Earth Wall, a blast or a heavy
//                hit from behind flips it on its back (belly ×2.2).
//  Puffcap       spore burster: waddles up, swells, bursts into a spore cloud. Kill it early and it bursts where it
//                stands — among its friends. Burning when it bursts = Toxic Blast.
//  Cinderling    fire imp: lobs fireballs that leave burning ground; fire heals it, frost douses it (×2).
//  Kindlehog     rolls at you leaving fire. Freeze it and it's an iceball: hit it and it bowls through its friends.
//  Mirror Beetle reflects arrows from the front (back at you), fires light bolts. Glow overcharges it.
//                Flank it, or flip it with an Earth Wall / blast.
//  Mudling       hides in water (or its own mud pool), surfaces to spit. Frost on its pool traps it in ice.
import * as THREE from 'three';
import { damp, angDiff } from '../core/util.js';
import { sfx } from '../core/audio.js';
import { newStatus, canAct, moveMul } from '../logic/elements.js';
import { comboFor, fallDamage, COMBOS } from '../logic/spells.js';
import { rimify } from './tells.js';
import { createBalance, addBalance, tickBalance, flinches, hitBalance, backfires, CRIT, BAL, BREAK_T } from '../logic/combat.js';

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
const glowM = (col, k = 4) => new THREE.MeshStandardMaterial({ color: '#000', emissive: col, emissiveIntensity: k });
const rnd = (a, b) => a + Math.random() * (b - a);
function kit() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = (geo, mat, x, y, z, p = body) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  return { g, body, m };
}
const UP = new THREE.Vector3(0, 1, 0);
const pointOut = (o, nx, ny, nz) => o.quaternion.setFromUnitVectors(UP, new THREE.Vector3(nx, ny, nz).normalize());

/* ---------------- models ---------------- */
function ashlingModel() {
  const { g, body, m } = kit();
  const skin = flat('#3c3639'), dark = flat('#221e22'), eye = glowM('#ff6a2a', 5);
  const torso = m(new THREE.IcosahedronGeometry(0.42, 0), skin, 0, 0.95, 0); torso.scale.set(1, 1.25, 0.85);
  const head = m(new THREE.IcosahedronGeometry(0.26, 0), dark, 0, 1.52, 0.12); head.scale.set(1, 0.9, 1.1);
  m(new THREE.OctahedronGeometry(0.06, 0), eye, 0.0, 1.55, 0.36);
  for (const s of [-1, 1]) m(new THREE.CylinderGeometry(0.07, 0.11, 0.6, 5), skin, s * 0.17, 0.32, 0);
  const arm = new THREE.Group(); arm.position.set(-0.42, 1.25, 0); body.add(arm);
  m(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 5), skin, 0, -0.35, 0, arm);
  const club = m(new THREE.CylinderGeometry(0.13, 0.06, 0.9, 5), dark, 0, -0.85, 0.25, arm); club.rotation.x = 1.1;
  const arm2 = m(new THREE.CylinderGeometry(0.06, 0.09, 0.65, 5), skin, 0.42, 0.95, 0); arm2.rotation.z = -0.25;
  return { g, body, arm, mats: [skin, dark], eye };
}
function miteModel() {
  const { g, body, m } = kit();
  const shell = flat('#4a4250'), glow = glowM('#7fe6c8', 4);
  const sh = m(new THREE.OctahedronGeometry(0.32, 0), shell, 0, 0, 0); sh.scale.set(1, 1.3, 1);
  const core = m(new THREE.IcosahedronGeometry(0.17, 0), glow, 0, -0.18, 0.12);
  const wm = new THREE.MeshStandardMaterial({ color: '#b8b0c4', side: THREE.DoubleSide, transparent: true, opacity: 0.75, flatShading: true });
  const wings = [-1, 1].map(s => { const w = m(new THREE.PlaneGeometry(0.55, 0.22), wm, s * 0.32, 0.12, -0.05); w.castShadow = false; return w; });
  return { g, body, mats: [shell], eye: glow, core, wings };
}
function bristleModel() {
  const { g, body, m } = kit();
  const shell = flat('#3d3a2e'), bristle = flat('#6b5a3a'), bone = flat('#cbbf9e'), eye = glowM('#ff9a3a', 5), leg = flat('#221f18');
  const sh = m(new THREE.DodecahedronGeometry(0.55, 0), shell, 0, 0.58, -0.05); sh.scale.set(1.05, 0.6, 1.4);
  const head = m(new THREE.IcosahedronGeometry(0.3, 0), shell, 0, 0.5, 0.72); head.scale.set(1.1, 0.8, 0.9);
  const horn = m(new THREE.ConeGeometry(0.11, 0.85, 5), bone, 0, 0.62, 1.15); horn.rotation.x = 1.35;
  for (const s of [-1, 1]) { m(new THREE.OctahedronGeometry(0.06, 0), eye, s * 0.17, 0.58, 0.95); const t = m(new THREE.ConeGeometry(0.06, 0.4, 4), bone, s * 0.28, 0.5, 0.95); t.rotation.set(1.2, 0, -s * 0.5); }
  for (let i = 0; i < 12; i++) { const c = m(new THREE.ConeGeometry(0.06, rnd(0.25, 0.45), 4), bristle, rnd(-0.4, 0.4), 0.9, rnd(-0.7, 0.4)); c.rotation.set(rnd(-0.9, -0.3), 0, rnd(-0.4, 0.4)); }
  const legs = [];
  for (const s of [-1, 1]) for (const z of [0.4, 0, -0.4]) { const L = new THREE.Group(); L.position.set(s * 0.45, 0.4, z); body.add(L); const c = m(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 4), leg, s * 0.15, -0.15, 0, L); c.rotation.z = s * 0.9; legs.push(L); }
  return { g, body, legs, mats: [shell, bristle], eye };
}
function duskMothModel() {
  const { g, body, m } = kit();
  const fur = flat('#4a3e52'), eye = glowM('#c9a6ff', 5);
  const wm = new THREE.MeshStandardMaterial({ color: '#7a6488', side: THREE.DoubleSide, roughness: 0.9, flatShading: true, emissive: '#2a1838', emissiveIntensity: 0.4 });
  const th = m(new THREE.OctahedronGeometry(0.22, 0), fur, 0, 0, 0); th.scale.set(0.8, 0.8, 1.8);
  for (const s of [-1, 1]) { m(new THREE.OctahedronGeometry(0.06, 0), eye, s * 0.09, 0.06, 0.36); const a = m(new THREE.CylinderGeometry(0.01, 0.015, 0.4, 3), fur, s * 0.08, 0.22, 0.42); a.rotation.set(-0.7, 0, -s * 0.4); }
  const wings = [];
  for (const s of [-1, 1]) for (const [w, h, z] of [[0.85, 0.55, 0.08], [0.6, 0.4, -0.22]]) {
    const pv = new THREE.Group(); pv.position.set(s * 0.1, 0.05, z); body.add(pv);
    const geo = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(s * w / 2, 0, 0);
    const o = m(geo, wm, 0, 0, 0, pv); o.castShadow = true; wings.push({ pv, s });
    const dot = m(new THREE.CircleGeometry(0.07, 6).rotateX(-Math.PI / 2), eye, s * w * 0.55, 0.01, 0, pv); dot.castShadow = false;
  }
  return { g, body, wings, mats: [fur, wm], eye };
}
function wispModel() {
  const { g, body, m } = kit();
  const core = glowM('#9fd8ff', 3), veil = flat('#bfe6ff', { transparent: true, opacity: 0.35, roughness: 0.2 }), shard = flat('#e8f4ff');
  m(new THREE.IcosahedronGeometry(0.2, 1), core, 0, 0, 0);
  const v = m(new THREE.IcosahedronGeometry(0.4, 0), veil, 0, 0, 0); v.castShadow = false;
  const orbit = new THREE.Group(); body.add(orbit);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const s = m(new THREE.OctahedronGeometry(0.08, 0), shard, Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55, orbit); s.scale.y = 2; }
  const tail = m(new THREE.ConeGeometry(0.22, 0.7, 6), veil, 0, -0.45, 0); tail.rotation.x = Math.PI; tail.castShadow = false;
  return { g, body, orbit, mats: [veil, shard], eye: core };
}
function shellModel() {
  const { g, body, m } = kit();
  const dome = flat('#5b6a4e'), ridge = flat('#8a8f6a'), skin = flat('#3e3a30'), belly = flat('#d8c49a'), eye = glowM('#ffcf5a', 5);
  const d = m(new THREE.IcosahedronGeometry(0.78, 1), dome, 0, 0.55, 0); d.scale.set(1, 0.62, 1.15);
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const r = m(new THREE.OctahedronGeometry(0.18, 0), ridge, Math.sin(a) * 0.45, 0.88, Math.cos(a) * 0.5); r.scale.set(1, 0.5, 1); }
  m(new THREE.OctahedronGeometry(0.2, 0), ridge, 0, 1.02, 0).scale.set(1, 0.6, 1);
  const head = new THREE.Group(); head.position.set(0, 0.42, 0.85); body.add(head);
  m(new THREE.IcosahedronGeometry(0.22, 0), skin, 0, 0, 0, head);
  for (const s of [-1, 1]) m(new THREE.OctahedronGeometry(0.05, 0), eye, s * 0.1, 0.06, 0.18, head);
  const legs = [[-0.55, 0.45], [0.55, 0.45], [-0.55, -0.45], [0.55, -0.45]].map(([x, z]) => { const L = new THREE.Group(); L.position.set(x, 0.3, z); body.add(L); m(new THREE.CylinderGeometry(0.11, 0.13, 0.36, 5), skin, 0, -0.12, 0, L); return L; });
  const b = m(new THREE.CylinderGeometry(0.62, 0.66, 0.12, 9), belly, 0, 0.22, 0); b.castShadow = false;
  return { g, body, head, legs, mats: [dome, skin], eye };
}
function puffModel() {
  const { g, body, m } = kit();
  const capM = flat('#8a5a7a'), stem = flat('#e6dcc4'), spot = flat('#f4eadc'), eye = glowM('#b6f26b', 5);
  const cap = new THREE.Group(); cap.position.y = 0.95; body.add(cap);
  const c = m(new THREE.IcosahedronGeometry(0.5, 1), capM, 0, 0, 0, cap); c.scale.set(1, 0.68, 1);
  for (let i = 0; i < 7; i++) { const a = rnd(0, 6.28), r = rnd(0.15, 0.4); m(new THREE.OctahedronGeometry(0.07, 0), spot, Math.sin(a) * r, 0.3 - r * 0.35, Math.cos(a) * r, cap); }
  m(new THREE.CylinderGeometry(0.22, 0.3, 0.72, 7), stem, 0, 0.38, 0);
  for (const s of [-1, 1]) m(new THREE.OctahedronGeometry(0.05, 0), eye, s * 0.1, 0.55, 0.24);
  const feet = [-1, 1].map(s => m(new THREE.IcosahedronGeometry(0.11, 0), stem, s * 0.16, 0.06, 0.05));
  return { g, body, cap, feet, mats: [capM, stem], eye };
}
function cinderModel() {
  const { g, body, m } = kit();
  const rock = flat('#2a2220'), crack = glowM('#ff7a2a', 3), flame = glowM('#ffb04a', 5), eye = glowM('#fff0b0', 6);
  const t = m(new THREE.OctahedronGeometry(0.32, 0), rock, 0, 0.75, 0); t.scale.set(1, 1.3, 0.9);
  for (let i = 0; i < 4; i++) { const s = m(new THREE.BoxGeometry(0.04, rnd(0.2, 0.35), 0.04), crack, rnd(-0.18, 0.18), rnd(0.6, 0.9), 0.24); s.rotation.z = rnd(-0.8, 0.8); s.castShadow = false; }
  const head = m(new THREE.DodecahedronGeometry(0.2, 0), rock, 0, 1.28, 0.05);
  for (const s of [-1, 1]) m(new THREE.OctahedronGeometry(0.045, 0), eye, s * 0.08, 1.3, 0.22);
  const fl = m(new THREE.ConeGeometry(0.17, 0.5, 5), flame, 0, 1.6, -0.02); fl.castShadow = false;
  const arms = [-1, 1].map(s => { const A = new THREE.Group(); A.position.set(s * 0.3, 1.0, 0); body.add(A); m(new THREE.CylinderGeometry(0.05, 0.07, 0.45, 4), rock, 0, -0.2, 0, A); m(new THREE.OctahedronGeometry(0.08, 0), crack, 0, -0.45, 0, A); return A; });
  for (const s of [-1, 1]) m(new THREE.CylinderGeometry(0.06, 0.09, 0.4, 4), rock, s * 0.13, 0.2, 0);
  return { g, body, arms, flame: fl, flameMat: flame, mats: [rock], eye };
}
function hogModel() {
  const { g, body, m } = kit();
  const hide = flat('#5a3a2a'), snout = flat('#8a5a46'), spineM = new THREE.MeshStandardMaterial({ color: '#2a1a14', roughness: 0.7, flatShading: true, emissive: '#ff6a1a', emissiveIntensity: 0.4 }), eye = glowM('#ffd27a', 5);
  const ball = new THREE.Group(); ball.position.y = 0.6; body.add(ball);
  const b = m(new THREE.IcosahedronGeometry(0.55, 0), hide, 0, 0, 0, ball); b.scale.set(1.05, 0.9, 1.2);
  for (let i = 0; i < 22; i++) { const u = rnd(-1, 1) * 0.9, a = rnd(0, 6.28), y = rnd(0.05, 1), n = new THREE.Vector3(Math.sin(a) * Math.sqrt(1 - y * y), y, Math.cos(a) * Math.sqrt(1 - y * y) - 0.25 + u * 0.1); const c = m(new THREE.ConeGeometry(0.07, rnd(0.35, 0.55), 4), spineM, n.x * 0.5, n.y * 0.45, n.z * 0.6, ball); pointOut(c, n.x, n.y, n.z); }
  const sn = m(new THREE.ConeGeometry(0.16, 0.4, 5), snout, 0, -0.08, 0.72, ball); sn.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) m(new THREE.OctahedronGeometry(0.05, 0), eye, s * 0.16, 0.08, 0.58, ball);
  const legs = [[-0.32, 0.35], [0.32, 0.35], [-0.32, -0.35], [0.32, -0.35]].map(([x, z]) => { const L = new THREE.Group(); L.position.set(x, 0.28, z); body.add(L); m(new THREE.CylinderGeometry(0.07, 0.08, 0.3, 4), snout, 0, -0.12, 0, L); return L; });
  return { g, body, ball, legs, spineM, mats: [hide, snout], eye };
}
function mirrorModel() {
  const { g, body, m } = kit();
  const dark = flat('#2c3038'), leg = flat('#1c1e24'), eye = glowM('#fff4c0', 5);
  const mirror = new THREE.MeshStandardMaterial({ color: '#e4ecf4', metalness: 1, roughness: 0.06, flatShading: true, emissive: '#fff2b0', emissiveIntensity: 0 });
  const b = m(new THREE.DodecahedronGeometry(0.6, 0), dark, 0, 0.55, -0.1); b.scale.set(1.1, 0.6, 1.3);
  for (const s of [-1, 1]) { const w = m(new THREE.IcosahedronGeometry(0.55, 0), mirror, s * 0.3, 0.78, -0.15); w.scale.set(0.62, 0.36, 1.25); w.rotation.z = s * 0.2; }
  const plate = m(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 6), mirror, 0, 0.62, 0.72); plate.rotation.x = Math.PI / 2 - 0.25;
  for (const s of [-1, 1]) m(new THREE.OctahedronGeometry(0.05, 0), eye, s * 0.2, 0.4, 0.78);
  const legs = [];
  for (const s of [-1, 1]) for (const z of [0.35, 0, -0.35]) { const L = new THREE.Group(); L.position.set(s * 0.5, 0.38, z - 0.1); body.add(L); const c = m(new THREE.CylinderGeometry(0.035, 0.045, 0.5, 4), leg, s * 0.14, -0.14, 0, L); c.rotation.z = s * 0.9; legs.push(L); }
  return { g, body, legs, mirror, plate, mats: [dark], eye };
}
function mudModel() {
  const { g, body, m } = kit();
  const mud = flat('#4a3a2a', { roughness: 0.3 }), eye = glowM('#d8ff7a', 5), mouth = flat('#140e0a');
  const b = m(new THREE.IcosahedronGeometry(0.5, 1), mud, 0, 0.45, 0); b.scale.set(1.05, 0.85, 1);
  { const p = b.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 11 + p.getZ(i) * 7) * 0.08; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } b.geometry.computeVertexNormals(); }
  for (const s of [-1, 1]) { const st = m(new THREE.CylinderGeometry(0.04, 0.06, 0.3, 4), mud, s * 0.16, 0.95, 0.1); st.rotation.z = -s * 0.25; m(new THREE.IcosahedronGeometry(0.07, 0), eye, s * 0.2, 1.1, 0.12); }
  const mo = m(new THREE.SphereGeometry(0.13, 6, 4), mouth, 0, 0.42, 0.48); mo.scale.set(1.4, 0.6, 0.5);
  return { g, body, mats: [mud], eye };
}

/* ---------------- the roster ---------------- */
// size = poise and balance (logic/combat.js SIZE: small unless given), hp, radius, target height h, fly = hover height of the body (0 = walks), heavy = knockback resistance,
// keep = handles its own frozen/stunned state, die = death shards
const TYPES = {
  ashling: { name: 'Ashling', hp: 46, r: 0.55, h: 1.8, model: ashlingModel, die: { n: 16, cols: ['#2a2428', '#4a4248', '#6a6268', '#8a7f86'], size: 0.11, wisp: '#d8cfd8' } },
  mite: { name: 'Lantern Mite', hp: 22, r: 0.45, h: 1.2, fly: 1.5, model: miteModel, iceR: 0.6, die: { n: 12, cols: ['#3a3448', '#5a5068', '#ffd27a'], size: 0.08, wisp: '#ffe7a8' } },
  bristle: { name: 'Bristleback', size: 'medium', hp: 40, r: 0.6, h: 1.1, model: bristleModel, heavy: 0.6, iceR: 0.8, die: { n: 14, cols: ['#3d3a2e', '#6b5a3a', '#cbbf9e'], size: 0.1, wisp: '#ffcf9a' } },
  moth: { name: 'Dusk Moth', hp: 26, r: 0.5, h: 1.0, fly: 2.8, model: duskMothModel, iceR: 0.6, die: { n: 12, cols: ['#4a3e52', '#7a6488', '#c9a6ff'], size: 0.08, wisp: '#e4d4ff' } },
  wisp: { name: 'Glimmer Wisp', hp: 20, r: 0.42, h: 1.0, fly: 1.6, model: wispModel, iceR: 0.55, die: { n: 12, cols: ['#bfe6ff', '#e8f4ff', '#9fd8ff'], size: 0.07, wisp: '#dff6ff' } },
  shell: { name: 'Shellback', size: 'big', hp: 70, r: 0.75, h: 1.2, model: shellModel, heavy: 0.35, iceR: 0.95, die: { n: 18, cols: ['#5b6a4e', '#8a8f6a', '#3e3a30'], size: 0.12, wisp: '#e8f0c8' } },
  puff: { name: 'Puffcap', hp: 24, r: 0.55, h: 1.3, model: puffModel, iceR: 0.7, die: { n: 12, cols: ['#8a5a7a', '#e6dcc4', '#b6f26b'], size: 0.09, wisp: '#d8ffb0' } },
  cinder: { name: 'Cinderling', hp: 34, r: 0.5, h: 1.7, model: cinderModel, iceR: 0.75, die: { n: 14, cols: ['#2a2220', '#ff7a2a', '#ffb04a'], size: 0.09, wisp: '#ffd27a' } },
  hog: { name: 'Kindlehog', size: 'medium', hp: 50, r: 0.6, h: 1.1, model: hogModel, heavy: 0.6, keep: true, iceR: 0.85, die: { n: 16, cols: ['#5a3a2a', '#2a1a14', '#ff8a3a'], size: 0.1, wisp: '#ffcf9a' } },
  mirror: { name: 'Mirror Beetle', size: 'medium', hp: 55, r: 0.68, h: 1.1, model: mirrorModel, heavy: 0.4, iceR: 0.85, die: { n: 16, cols: ['#2c3038', '#e4ecf4', '#fff2b0'], size: 0.1, wisp: '#fff6d0' } },
  mud: { name: 'Mudling', hp: 36, r: 0.55, h: 1.2, model: mudModel, keep: true, iceR: 0.8, die: { n: 14, cols: ['#4a3a2a', '#2a2018', '#d8ff7a'], size: 0.1, wisp: '#e8ffb0' } },
};
export const ENEMY_TYPES = Object.keys(TYPES);
export const ENEMY_NAMES = Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.name]));

export function createEnemies(G) {
  const { scene, world, particles } = G;
  const list = [], orbs = [], hazards = [], lobs = [];
  const orbGeo = new THREE.IcosahedronGeometry(0.22, 1), orbMat = glowM('#7fe6c8', 3), orbMatP = glowM('#ffd27a', 3);
  const now = () => performance.now();
  const hpK = () => (G.enemyHpK ? G.enemyHpK() : 1);
  let curP = { x: 0, z: 0, y: 0 };

  function spawn(type, x, z, o = {}) {
    const T = TYPES[type] || TYPES.ashling; type = TYPES[type] ? type : 'ashling';
    const M = T.model();
    const e = { es: newStatus(), type, T, M, x, z, y: world.heightAt(x, z), yaw: Math.random() * 6.28, hp: T.hp, max: T.hp, r: T.r, h: T.h, fly: T.fly || 0, ty: 0,
      st: 'idle', t: 0, vx: 0, vz: 0, flash: 0, home: [x, z], tele: null, dir: 0, dead: false, deathT: 0, cd: 1 + Math.random(), bob: Math.random() * 6.28, hitT: 0 };
    e.hp = e.max = Math.round(e.max * hpK());   // Dev panel: enemy HP ×
    e.bal = createBalance(T.size || 'small');
    e.rim = rimify(M.mats);
    if (type === 'mud') initMud(e, o);
    M.g.position.set(x, e.y, z); scene.add(M.g); list.push(e);
    particles.puff(x, e.y, z, 10, '#6a6470'); return e;
  }
  const balBg = new THREE.SpriteMaterial({ color: '#120c08', transparent: true, opacity: 0.7, depthTest: false }), balFg = new THREE.SpriteMaterial({ color: '#e8c35a', transparent: true, depthTest: false });
  const _r = new THREE.Vector3();
  function balBar(e) {
    if (!e.bb) { const bg = new THREE.Sprite(balBg), fg = new THREE.Sprite(balFg.clone()); bg.center.set(0, 0.5); fg.center.set(0, 0.5); bg.renderOrder = fg.renderOrder = 13; fg.renderOrder = 14; scene.add(bg, fg); e.bb = { bg, fg }; }
    return e.bb;
  }
  function drawBal(e) {
    const b = e.bal, show = !e.dead && (b.v > 0.5 || b.broken > 0);
    if (!show) { if (e.bb) e.bb.bg.visible = e.bb.fg.visible = false; return; }
    const { bg, fg } = balBar(e), W = 0.9, H = 0.07, f = b.broken > 0 ? 1 : b.v / b.max;
    _r.setFromMatrixColumn(G.camera.matrixWorld, 0);
    const x = e.x - _r.x * W / 2, y = e.y + e.ty + (e.ly || 0) + e.h + 0.3, z = e.z - _r.z * W / 2;
    bg.position.set(x, y, z); fg.position.set(x, y, z); bg.scale.set(W, H, 1); fg.scale.set(Math.max(0.001, W * f), H, 1);
    fg.material.color.set(b.broken > 0 ? (Math.floor(now() / 90) % 2 ? '#ffffff' : '#ffd36b') : f > 0.75 ? '#ffb04a' : '#e8c35a');
    bg.visible = fg.visible = true;
  }
  function healAll() { for (const e of list) if (!e.dead) { e.max = Math.round(e.T.hp * hpK()); e.hp = e.max; } }
  function clear() {
    for (const e of list) { scene.remove(e.M.g); if (e.bb) scene.remove(e.bb.bg, e.bb.fg); if (e.tele) e.tele.kill = true; dropPool(e); } list.length = 0;
    for (const o of orbs) scene.remove(o.m); orbs.length = 0;
    for (const h of hazards) scene.remove(h.m); hazards.length = 0;
    for (const l of lobs) { scene.remove(l.m); if (l.tele) l.tele.kill = true; } lobs.length = 0;
  }

  /* ---------------- shared helpers ---------------- */
  const turn = (e, a, rate, dt) => { e.yaw += angDiff(a, e.yaw) * (1 - Math.exp(-rate * dt)); };
  const killTele = e => { if (e.tele) { e.tele.kill = true; e.tele = null; } };
  // attack tells (actors/tells.js) and attack descriptors (logic/combat.js): kind = strike | sweep | thrust | slam | peril
  // an elemental wind-up (o.el) is a charge: hit it with the opposite element and it blows up in the foe's face
  const warn = (e, kind, dur, o = {}) => { const h = G.tells.warn(e, kind, dur, o); if (o.el != null) e.charge = h; return h; };
  const charging = e => { const h = e.charge; return h && !h.kill && h.t <= h.dur ? h.o.el : null; };
  const ELC = ['#ff8a3a', '#9fdcff', '#9be36b', '#ffe98a'];
  const A = (e, kind, dmg, o = {}) => ({ kind, dmg, src: e, ...o });
  // re-aim a lane marker (only drawn in 'clear' warnings mode) as the foe tracks you during a wind-up
  const reaim = (e, ...lane) => { if (e.tele && e.tele.decal) { e.tele.decal.kill = true; const d = G.tele.lane(...lane); e.tele.decal = d; e.tele.m = d.m; } };
  const facing = (e, dx, dz) => { const l = Math.hypot(dx, dz) || 1; return (dx / l) * Math.sin(e.yaw) + (dz / l) * Math.cos(e.yaw); };   // hit direction · facing: < 0 = struck from the front
  const isArrow = meta => meta && meta.power != null;
  const note = (e, txt, col = '#d8cfc0') => { if (now() - (e.noteT || 0) < 450) return; e.noteT = now(); G.num(e.x, e.y + e.ty + e.h + 0.5, e.z, txt, false, col); };
  function goHome(e, c, sp = 1.2) { const hx = e.home[0] - e.x, hz = e.home[1] - e.z; if (Math.hypot(hx, hz) > 1.5) { turn(e, Math.atan2(hx, hz), 4, c.dt); c.mvx += Math.sin(e.yaw) * sp; c.mvz += Math.cos(e.yaw) * sp; } }
  function shoot(e, a, sp, col, o = {}) { const y = e.y + (e.fly || 1.0); const orb = makeOrb(e.x + Math.sin(a) * e.r, y, e.z + Math.cos(a) * e.r, Math.sin(a) * sp, Math.cos(a) * sp, col, o); orb.src = e; return orb; }
  // ground hazards: burning patches (hurt the player, light grass) and mud
  const hzGeo = new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2);
  let FIRE_TEX = null;
  const fireTex = () => { if (FIRE_TEX) return FIRE_TEX; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(60,24,10,.95)'); gr.addColorStop(0.55, 'rgba(36,16,10,.8)'); gr.addColorStop(1, 'rgba(20,10,8,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 44, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 2 + Math.random() * 6, h = Math.random();
      const sg = g.createRadialGradient(x, y, 0, x, y, s); sg.addColorStop(0, h < 0.3 ? 'rgba(255,230,140,1)' : 'rgba(255,120,30,.95)'); sg.addColorStop(1, 'rgba(255,80,20,0)'); g.fillStyle = sg; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
    FIRE_TEX = new THREE.CanvasTexture(c); FIRE_TEX.colorSpace = THREE.SRGBColorSpace; return FIRE_TEX; };
  function hazard(x, z, r, t, kind = 'fire') {
    if (world.waterAt(x, z)) { if (kind === 'fire') particles.puff(x, world.heightAt(x, z), z, 4, '#eef6ff', { s: 0.8 }); return; }
    const mat = new THREE.MeshBasicMaterial({ map: fireTex(), color: '#ffffff', transparent: true, opacity: 1, depthWrite: false });
    const m = new THREE.Mesh(hzGeo, mat); m.scale.setScalar(r); m.rotation.y = Math.random() * 6.28; m.position.set(x, world.heightAt(x, z) + 0.04, z); m.renderOrder = 2; scene.add(m);
    hazards.push({ m, x, z, r, t, t0: t, kind, tick: 0 });
    if (kind === 'fire' && G.chem) G.chem.apply(x, z, 0, r * 0.8);   // real grass catches
  }
  // an arcing lob (Cinderling fireballs): telegraphed landing ring, then onLand(x, z)
  function lob(e, tx, tz, col, onLand, dur = 0.9) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), glowM(col, 5)); scene.add(m);
    const tele = G.tele.mark(tx, world.heightAt(tx, tz), tz, 0, 1.4, 6.3, dur, col);   // where it lands: a faint outline
    lobs.push({ m, x0: e.x, z0: e.z, y0: e.y + 1.5, x1: tx, z1: tz, t: 0, dur, tele, onLand });
  }

  /* ---------------- damage in ---------------- */
  // per-type: returns the damage multiplier, or null = handled (no damage, no stagger)
  const ON_HIT = {
    bristle(e) { if (e.st === 'crash') return 1.6; return 1; },
    moth(e) { return e.st === 'rest' ? 1.4 : 1; },
    shell(e, dmg, dx, dz, meta) {
      if (e.flipT > 0) { note(e, 'belly!', '#ffd36b'); return 2.2; }
      const behind = facing(e, dx, dz) > 0.35, r = meta.reaction;
      if (r === 'pillar' || r === 'blast' || r === 'steam' || r === 'toxic' || r === 'bowl' || ((meta.heavy || meta.finisher) && behind)) { flip(e, 4.5); return 1.5; }
      if (meta.el === 0) { rear(e); return 1; }
      if (e.st === 'rear') return 1.5;
      note(e, 'armoured', '#bdb3c8'); sfx('thunk'); return behind ? 0.5 : 0.15;
    },
    cinder(e, dmg, dx, dz, meta) {
      if (meta.el === 0 || meta.reaction === 'flare') { e.hp = Math.min(e.max, e.hp + 6); G.num(e.x, e.y + 2, e.z, '+6', false, '#ffb15c'); note(e, 'absorbs fire', '#ffd36b'); e.flash = 0.6; return null; }
      if (meta.el === 1) { e.es.stun = Math.max(e.es.stun, 0.8); note(e, 'doused!', '#8fd8ff'); return 2; }
      if (meta.reaction === 'steam') return 1.5;
      return 1;
    },
    hog(e, dmg, dx, dz, meta) {
      if (e.st === 'iceball') { if (meta.melee || isArrow(meta) || meta.orb) bowl(e, Math.atan2(dx, dz)); return null; }
      if (e.st === 'bowl') return null;
      if (e.st === 'roll' && !meta.reaction) { note(e, 'spines!', '#ffb15c'); return 0.4; }
      if (e.st === 'dizzy') return 1.4;
      return 1;
    },
    mirror(e, dmg, dx, dz, meta) {
      if (e.flipT > 0) { note(e, 'belly!', '#ffd36b'); return 2.2; }
      const r = meta.reaction;
      if (r === 'pillar' || r === 'blast' || r === 'bowl' || r === 'toxic') { flip(e, 5); return 1.5; }
      if (facing(e, dx, dz) > 0.2) return 1.2;   // flanked
      if (isArrow(meta)) {   // from the front: the arrow comes back at you
        const a = Math.atan2(curP.x - e.x, curP.z - e.z); shoot(e, a, 14, '#fff2b0', { dmg: 12, r: 0.05 });
        if (meta.el === 3) { e.es.lit = Math.max(e.es.lit, 6); note(e, 'OVERCHARGED', '#fff2b0'); } else note(e, 'REFLECTED', '#fff2b0');
        G.flash(e.x, e.y + 0.8, e.z, '#fff2b0', 8, 0.2); sfx('clink'); return null;
      }
      if (meta.heavy || meta.finisher) return 0.5;
      note(e, 'mirror shell', '#e4ecf4'); sfx('clink'); return 0.25;
    },
    mud(e, dmg, dx, dz, meta) {
      if (e.st === 'trapped') return 1.6;
      if (e.st === 'under') { if (meta.el === 1 || meta.reaction === 'freeze') { trap(e); return null; } note(e, 'submerged', '#bdb3c8'); return null; }
      if (meta.el === 1) { trap(e); return 1; }
      return 1;
    },
  };
  // wind-ups a flinch interrupts (the attack itself, once started, is committed)
  const WIND = new Set(['windup', 'spinw', 'curl', 'cast', 'throw', 'swell', 'rise']);
  const winding = e => WIND.has(e.st) || (e.st === 'charge' && (e.type === 'mite' || e.type === 'mirror'));
  // Broken (balance full): down for BREAK_T, open to a Riposte (the next melee blow, ×3)
  function breakFoe(e) {
    killTele(e); e.st = 'broken'; e.t = BREAK_T; e.bal.broken = BREAK_T; e.bal.v = 0; e.vx = e.vz = 0; e.lvy = 0;
    G.num(e.x, e.y + e.ty + e.h + 0.6, e.z, 'BROKEN', true, '#ffd36b'); G.hitstop(0.08); G.shake(0.3); G.slowmo && G.slowmo(0.3, 0.4); sfx('clink');
    particles.burst(e.x, e.y + e.ty + e.h * 0.6, e.z, 18, ['#ffd36b', '#fff4d0', '#c8a040'], { s1: 6, up: 2, size: 0.08, l1: 0.6 });
  }
  // Pack rules (souls-style): at most MAX_ATK melee and MAX_ATK ranged foes attack at once; the rest wait their turn,
  // circling at a distance (SPACE m) and facing you. They read you: drinking a flask is an opening they rush,
  // and a player who turtles behind the guard gets more guard-breakers (slams and sweeps).
  const MAX_ATK = 2;
  const ATK = new Set(['windup', 'spinw', 'curl', 'cast', 'throw', 'swell', 'rise', 'charge', 'lunge', 'dive', 'roll', 'spin', 'beam', 'spit']);
  const RANGED = new Set(['mite', 'wisp', 'cinder', 'mirror', 'mud', 'moth']);
  const SPACE = { ashling: 3.6, shell: 4.4, bristle: 8, hog: 7 };
  let wasDrinking = false;
  const COMMIT = new Set(['lunge', 'windup', 'charge', 'dive', 'roll', 'curl', 'swell', 'blink', 'spin', 'flip', 'rear', 'crash', 'iceball', 'bowl', 'under', 'rise', 'sink', 'trapped', 'spit', 'beam']);
  function hit(e, dmg, dx, dz, knock, meta) {
    if (e.dead) return;
    if (meta && meta.dot) { if (e.type === 'cinder' && e.es.burn > 0) { e.es.burn = 0; return; } e.hp -= dmg; e.flash = Math.max(e.flash, 0.35); G.num(e.x, e.y + e.ty + 1.6, e.z, dmg, false, e.es.burn > 0 ? '#ff9a4a' : '#9be36b'); if (e.hp <= 0) die(e); return; }   // burn/poison ticks: no stagger
    // BACKFIRE: the opposite element into a charge (Frost into a fireball, Glow into spores...)
    const chEl = charging(e), bf = meta && meta.el != null && backfires(chEl, meta.el);
    if (bf) { killTele(e); e.charge = null; dmg += 20; const y = e.y + e.ty + e.h * 0.6;
      G.num(e.x, e.y + e.ty + e.h + 1.5, e.z, 'BACKFIRE!', true, ELC[chEl]); G.flash(e.x, y, e.z, ELC[chEl], 10, 0.4); G.hitstop(0.1); G.shake(0.4); sfx('boom');
      particles.burst(e.x, y, e.z, 26, [ELC[chEl], '#ffffff', ELC[meta.el]], { s1: 8, up: 2, size: 0.1, l1: 0.6 });
      if (G.elemental) G.elemental.areaElement(e.x, e.z, chEl, 1.6); }
    let k = 1; const fn = ON_HIT[e.type];
    if (fn) { k = fn(e, dmg, dx, dz, meta || {}); if (k == null && meta && meta.sunder) k = 0.8; if (k == null) { e.flash = Math.max(e.flash, 0.5); return; } }
    // spell combos: a hit meeting a status (hanging, rooted, soaked…) — see logic/spells.js
    const cb = meta && e.es && !meta.reaction ? comboFor(e.es, { ...meta, arrow: isArrow(meta) }) : null;
    if (cb) { k *= cb.mul; combo(e, cb, meta); }
    if (isArrow(meta) && !meta.noEss && G.skills) G.skills.gainEss(4);   // landed arrows feed Essence (not the volleys of bow skills)
    if (meta && meta.sunder && k < 1) k = 1;   // Sunder goes through guards and shells
    if (e.sunderT > now()) k *= 1.25;   // sundered: armour broken, every hit bites deeper
    // criticals: a Riposte on a Broken foe, a Backstab on one that isn't attacking (once per 2 s)
    const m0 = meta || {}, bal = e.bal, wasBroken = bal.broken > 0, behind = facing(e, dx, dz) > 0.5; let crit = null;
    if (m0.melee && wasBroken) { k *= m0.crit ? CRIT.riposte / CRIT.afterDodge : CRIT.riposte; crit = 'RIPOSTE'; bal.broken = 0; bal.v = 0; e.st = 'stagger'; e.t = 0.7; }
    else if (m0.melee && !m0.crit && !m0.skill && behind && !e.fly && !COMMIT.has(e.st) && (e.bsT || 0) < now()) { k *= CRIT.backstab; crit = 'BACKSTAB'; e.bsT = now() + 2000; }
    // balance: armour soaks damage, never balance — a guarded foe can always be broken
    const hb = hitBalance(m0), w = crit ? 3 : hb.w, size = e.T.size || 'small';
    const broke = !wasBroken && (bf || addBalance(bal, hb.amt, { frost: e.es.chill > 0 || e.es.frozen > 0, behind: facing(e, dx, dz) > 0.35 }) === 'break');
    if (broke) bal.v = 0;
    const flinch = flinches(size, w);
    dmg = Math.round(dmg * k); if (k < 0.6) knock *= 0.3; if (e.T.heavy) knock *= e.T.heavy; if (!flinch) knock *= 0.35;
    e.hp -= dmg; e.flash = 1; e.pop = 1; const l = Math.hypot(dx, dz) || 1; e.vx = dx / l * knock; e.vz = dz / l * knock;
    if (crit) { G.num(e.x, e.y + e.ty + e.h + 0.9, e.z, crit, true, '#fff0c0'); G.hitstop(crit === 'RIPOSTE' ? 0.16 : 0.1); G.shake(0.4); if (crit === 'RIPOSTE' && G.slowmo) G.slowmo(0.35, 0.3); sfx('perfect'); particles.burst(e.x, e.y + e.ty + e.h * 0.6, e.z, 16, ['#ffffff', '#fff0c0', '#ffd36b'], { s1: 7, size: 0.08, l1: 0.4 }); }
    if (broke) breakFoe(e);
    else if (bal.broken > 0) { /* stays down */ }
    else if (m0.stumble && size !== 'big') { killTele(e); e.st = 'stagger'; e.t = m0.stumble; e.vx *= 0.3; e.vz *= 0.3; note(e, m0.counter === 'pierce' ? 'stumbles!' : 'reeling', '#ffe2b8'); }   // Pierce Step, Vault Stomp: even mid-attack
    else if (m0.recoil && size !== 'big' && (winding(e) || COMMIT.has(e.st) || e.st === 'recover')) { killTele(e); e.st = 'stagger'; e.t = 0.45; }   // a deflected blow knocks the attacker back
    else if (flinch && winding(e)) { killTele(e); e.st = 'stagger'; e.t = 0.5; }   // a flinch interrupts a wind-up
    else if (flinch && !COMMIT.has(e.st) && knock > 0.5) { e.st = 'stagger'; e.t = 0.22 + knock * 0.02; }
    if (meta && meta.launch && !e.fly && e.type !== 'mud' && e.hp > dmg) { const v = meta.launch * (e.T.heavy || 1); if (v > (e.lvy || 0)) { e.lvy = v; killTele(e); e.st = 'stagger'; e.t = Math.max(e.t, 0.4 + v * 0.06); } }   // skills throw foes up
    G.num(e.x, e.y + e.ty + 1.8, e.z, dmg, knock >= 6 || k > 1.3, k < 0.6 ? '#bdb3c8' : k > 1.3 ? '#ffd36b' : '#fff4e0');
    particles.burst(e.x, e.y + e.ty + 0.8, e.z, 10, ['#ffffff', '#ffd9b0'], { s1: 5, size: 0.08 });
    if (e.hp > 0 && meta && G.elemental) G.elemental.onEnemyHit(e, meta);
    if (e.hp <= 0) die(e);
  }
  function combo(e, cb, meta) {
    const y = e.y + (e.ty || 0) + (e.ly || 0);
    if ((e.comboT || 0) < now()) { e.comboT = now() + 250; G.num(e.x, y + 2.5, e.z, cb.name, true, cb.col); G.hitstop(0.05); sfx('chime', 0.4); }
    if (cb.id === 'skewer') e.es.susp += 1.5;   // pinned up there a while longer
    if (cb.id === 'wildfire') {   // the roots catch: fire runs to every rooted foe near
      e.es.burn = Math.max(e.es.burn, 3);
      for (const o of list) if (o !== e && !o.dead && o.es && o.es.root > 0 && Math.hypot(o.x - e.x, o.z - e.z) < 6 && !(o.wildT > now())) {
        o.wildT = now() + 600; o.es.burn = Math.max(o.es.burn, 3);
        if (G.vfx) G.vfx.arc([e.x, e.y + 0.4, e.z], [o.x, o.y + 0.4, o.z], { col: '#ff9a4a', w: 0.06, dur: 0.3 });
        particles.burst(o.x, o.y + 0.5, o.z, 10, ['#ffb15c', '#ff5a2a'], { s1: 4, up: 3, size: 0.08 });
      }
    }
  }
  // a foe dropped from the air lands: fall damage (Downfall slams harder), frozen ones shatter over everything near
  function landFall(e, h) {
    const slam = !!e.suspDrop; e.suspDrop = false; e.dropH = 0; if (h < 1) return;
    const dmg = Math.round(fallDamage(h) * (slam ? 1.6 : 0.6));
    particles.puff(e.x, e.y, e.z, slam ? 14 : 8, '#8a8478', { s: slam ? 2 : 1.3 }); sfx('slam', slam ? 2 : 0.6); G.shake(slam ? 0.4 : 0.2);
    if (slam && G.vfx) G.vfx.ring(e.x, e.y + 0.1, e.z, { r: 2.6, dur: 0.35, col: '#c9a8ff', w: 0.1, hot: 2 });
    if (e.es && e.es.frozen > 0) {   // SHATTERFALL
      e.es.frozen = 0; const C = COMBOS.shatterfall; G.num(e.x, e.y + 2.4, e.z, C.name, true, C.col); sfx('shatter'); G.hitstop(0.07);
      particles.burst(e.x, e.y + 0.6, e.z, 30, ['#ffffff', '#bfeaff', '#8fd8ff'], { s1: 7, up: 4, g: 14, size: 0.1 });
      if (G.vfx) G.vfx.ring(e.x, e.y + 0.1, e.z, { r: 3.6, dur: 0.4, col: '#bfeaff', w: 0.1, hot: 3 });
      for (const o of list) if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.z - e.z) < 3.4) hit(o, 22, o.x - e.x, o.z - e.z, 6, { reaction: 'shatter' });
      hit(e, dmg + 20, 0.01, 0, 0, { reaction: 'shatter' }); return;
    }
    if (dmg > 0) hit(e, dmg, 0.01, 0, slam ? 3 : 0, { reaction: 'fall' });
    if (slam) for (const o of list) if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.z - e.z) < 2.6) hit(o, Math.round(dmg * 0.4), o.x - e.x, o.z - e.z, 5, { reaction: 'fall' });
  }
  function die(e) {
    e.dead = true; e.deathT = 0.45; killTele(e);
    const y = e.y + (e.fly ? e.fly : 0.8), D = e.T.die;
    G.fx.dissolve(e.x, y, e.z, { n: D.n, cols: D.cols, size: D.size, ground: e.y, wisp: D.wisp, wisps: 0 });
    particles.burst(e.x, y, e.z, 10, D.cols.slice(0, 2), { s1: 5, up: 2, size: 0.08, l1: 0.6, g: 12 });
    for (let i = 0; i < 6; i++) particles.add.spawn({ x: e.x + (Math.random() - 0.5) * 0.6, y, z: e.z + (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random() * 1.2, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), g: -0.6, drag: 1.2, life: 1.4 + Math.random(), size: 0.16, col: new THREE.Color('#dff6ff'), a: 0.9 });
    G.hitstop(0.09); G.shake(0.3); G.slowmo && G.slowmo(0.25, 0.35); sfx('hit', true);
    if (e.type === 'puff') burstPuff(e);
    if (e.type === 'cinder') { hazard(e.x, e.z, 1.5, 3); G.flash(e.x, e.y + 1, e.z, '#ff8a3a', 8, 0.3); }
    dropPool(e);
  }

  /* ---------------- type mechanics ---------------- */
  function flip(e, t) { killTele(e); e.flipT = t; e.st = 'flip'; e.vx = e.vz = 0; G.num(e.x, e.y + 1.8, e.z, 'FLIPPED!', true, '#ffd36b'); G.shake(0.25); G.hitstop(0.06); sfx('thunk'); particles.puff(e.x, e.y, e.z, 10, '#8a8478', { s: 1.5 }); }
  function rear(e) { if (e.st === 'flip' || e.st === 'rear') return; killTele(e); e.st = 'rear'; e.t = 1.6; G.num(e.x, e.y + 1.8, e.z, 'rears up!', false, '#ffb15c'); }
  function burstPuff(e) {
    if (e.burst) return; e.burst = true; const x = e.x, z = e.z, burning = e.es.burn > 0;
    G.elemental.areaElement(x, z, 2, 2.6);
    if (Math.hypot(curP.x - x, curP.z - z) < 2.6) G.hurtPlayer(burning ? 22 : 12, x, z, A(e, 'peril', 0, { el: 2 }));   // a burst cloud: only a dodge gets out of it
    const bb = G.bosses && G.bosses.active, bossFire = bb && !bb.dead && bb.burnT > 0 && Math.hypot(bb.x - x, bb.z - z) < bb.r + 2.5;
    if (burning || bossFire) G.elemental.areaElement(x, z, 0, 1.2);   // fire in the cloud (or a burning Warden beside it): Toxic Blast
    G.num(x, e.y + 1.8, z, 'SPORES', false, '#b6f26b'); sfx('poof'); G.shake(0.25);
  }
  function bowl(e, dir) {
    e.st = 'bowl'; e.dir = dir; e.t = 1.6; e.bowled = new Set(); e.es.frozen = Math.max(e.es.frozen, 1.7);
    G.num(e.x, e.y + 1.8, e.z, 'BOWLED!', true, '#bfeaff'); G.hitstop(0.08); G.shake(0.3); sfx('clink');
  }
  function shatterBall(e) { e.es.frozen = 0; e.st = 'dizzy'; e.t = 1.6; particles.burst(e.x, e.y + 0.7, e.z, 24, ['#ffffff', '#bfeaff', '#8fd8ff'], { s1: 6, up: 3, g: 12, size: 0.09 }); sfx('shatter'); hit(e, 24, 0.01, 0, 0, { reaction: 'shatter' }); }
  // Mudling: a pool to hide in (real water nearby, else its own mud puddle)
  function initMud(e, o) {
    let px = e.x, pz = e.z, water = false;
    for (let r = 0; r <= 3 && !water; r += 1) for (let a = 0; a < 6.28 && !water; a += 0.8) { const x = e.x + Math.sin(a) * r, z = e.z + Math.cos(a) * r, w = world.waterAt(x, z); if (w && w.depth > 0.3) { px = x; pz = z; water = true; } }
    const pool = { x: px, z: pz, r: 2.2, water, m: null };
    if (!water) { const m = new THREE.Mesh(new THREE.CircleGeometry(2.2, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3a2c20', roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.95 })); m.position.set(px, world.heightAt(px, pz) + 0.04, pz); m.renderOrder = 2; m.receiveShadow = true; scene.add(m); pool.m = m; }
    e.pool = pool; e.x = px; e.z = pz; e.home = [px, pz]; e.st = 'under'; e.t = 1.5; e.under = 1;
  }
  function dropPool(e) { if (e.pool && e.pool.m) { scene.remove(e.pool.m); e.pool.m = null; } if (e.iceBlock) { e.M.g.remove(e.iceBlock); e.iceBlock = null; } }
  function trap(e) {
    if (e.st === 'trapped') return; killTele(e); e.st = 'trapped'; e.t = 5; e.es.frozen = 0; e.es.chill = 0;
    if (e.pool && e.pool.m) { e.pool.m.material.color.set('#7f9fb2'); e.pool.m.material.roughness = 0.4; }
    G.num(e.x, e.y + 1.8, e.z, 'TRAPPED!', true, '#bfeaff'); G.shake(0.25); sfx('shatter');
    particles.burst(e.x, e.y + 0.5, e.z, 20, ['#ffffff', '#bfeaff'], { s1: 4, up: 2, size: 0.08 });
  }
  function poolY(e) { const w = e.pool && e.pool.water ? world.waterAt(e.x, e.z) : null; return w ? w.level : world.heightAt(e.x, e.z); }

  function move(e, nx, nz) {
    if (world.canStep(e.x, e.z, nx, e.z)) e.x = nx; if (world.canStep(e.x, e.z, e.x, nz)) e.z = nz;
    for (const c of G.colliders) { const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz), r = c.r + e.r; if (d < r && d > 1e-4) { e.x = c.x + dx / d * r; e.z = c.z + dz / d * r; } }
    for (const o of list) if (o !== e && !o.dead) { const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), r = e.r + o.r; if (d < r && d > 1e-4) { e.x += dx / d * (r - d) * 0.5; e.z += dz / d * (r - d) * 0.5; } }
  }
  // move straight; true if something (a collider, a wall, a cliff, water) stopped it
  function ram(e, a, sp, dt) { const ox = e.x, oz = e.z, want = sp * dt; move(e, e.x + Math.sin(a) * want, e.z + Math.cos(a) * want); return (e.x - ox) * Math.sin(a) + (e.z - oz) * Math.cos(a) < want * 0.45; }   // forward progress, so sliding round a post counts too

  /* ---------------- behaviours ---------------- */
  const AI = {
    ashling(e, c) {
      const { dt, dist, toP, aggro } = c, M = e.M;
      if (e.st === 'idle' || e.st === 'chase') {
        if (aggro) { e.st = 'chase'; turn(e, toP, 8, dt); if (dist > 2.3) { c.mvx += Math.sin(e.yaw) * 2.8; c.mvz += Math.cos(e.yaw) * 2.8; } else if (e.cd <= 0) { e.st = 'windup'; e.ak = (e.n = (e.n || 0) + 1) > 1 && Math.random() < (c.P.guarding ? 0.65 : G.handsNow && G.handsNow().G.shield ? 0.45 : 0.3) ? 'slam' : 'strike'; e.t = e.t0 = e.ak === 'slam' ? rnd(0.85, 1.15) : 0.55; e.dir = toP; e.yaw = toP; e.tele = warn(e, e.ak, e.t, { decal: ['add', e.x, e.y, e.z, e.dir, e.ak === 'slam' ? 2.4 : 3.2, e.ak === 'slam' ? 2.2 : 1.3, e.t] }); sfx('draw'); } }
        else { e.st = 'idle'; goHome(e, c); }
      } else if (e.st === 'windup') { if (e.tele) e.tele.m.position.set(e.x, e.y + 0.06, e.z); if (e.t <= 0) { e.st = 'lunge'; e.t = e.ak === 'slam' ? 0.16 : 0.2; e.hitDone = false; e.thud = false; e.tele = null; sfx('whoosh'); } }
      else if (e.st === 'lunge') {
        const ls = (e.ak === 'slam' ? 5 : 10) * (dist < 1.1 ? 0.1 : 1); c.mvx += Math.sin(e.dir) * ls; c.mvz += Math.cos(e.dir) * ls;   // stops at you, not through you
        if (!e.hitDone && dist < (e.ak === 'slam' ? 2.1 : 1.5) && Math.abs(angDiff(toP, e.dir)) < (e.ak === 'slam' ? 1.3 : 1.1)) { e.hitDone = !!G.hurtPlayer(e.ak === 'slam' ? 26 : 20, e.x, e.z, A(e, e.ak, 0)); }
        if (e.ak === 'slam' && !e.thud) { e.thud = true; const ix = e.x + Math.sin(e.dir) * 1.2, iz = e.z + Math.cos(e.dir) * 1.2; particles.puff(ix, world.heightAt(ix, iz), iz, 10, '#8a8478', { s: 1.8 }); G.shake(0.2); sfx('thunk'); }
        if (e.t <= 0) { e.st = 'recover'; e.t = e.ak === 'slam' ? 1.1 : 0.75; e.cd = 1.2 + Math.random() * 0.6; }
      } else if (e.t <= 0) e.st = 'chase';
      // the slam: both arm and body go high and HOLD there (the delay is the tell); the strike is a quick draw-back
      const wind = e.st === 'windup' ? (e.ak === 'slam' ? Math.min(1, (1 - e.t / e.t0) * 2.5) : 1 - e.t / 0.55) : 0, lunge = e.st === 'lunge' ? 1 : 0;
      M.arm.rotation.x = e.st === 'windup' ? -(e.ak === 'slam' ? 3.0 : 2.4) * wind : lunge ? (e.ak === 'slam' ? 1.5 : 1.0) : e.st === 'recover' ? 0.6 : Math.sin(now() * 0.004 + e.bob) * 0.15;
      M.body.rotation.x = lunge * (e.ak === 'slam' ? 0.7 : 0.45) - wind * (e.ak === 'slam' ? 0.45 : 0.2) + (e.st === 'stagger' ? -0.3 : 0);
      M.eye.emissiveIntensity = 4 + wind * 16;
      M.body.position.y = e.st === 'chase' ? Math.abs(Math.sin(now() * 0.012 + e.bob)) * 0.06 : 0;
    },
    mite(e, c) {
      const { dt, dist, toP, aggro } = c, M = e.M; e.bob += dt * 3;
      if (aggro && c.act) {
        turn(e, toP, 6, dt);
        const want = dist < 6 ? -1 : dist > 9 ? 1 : 0, side = Math.sin(now() * 0.0007 + e.home[0]) > 0 ? 1 : -1;
        if (e.st !== 'charge') { c.mvx += Math.sin(toP) * want * 2.4 + Math.cos(toP) * side * 1.2; c.mvz += Math.cos(toP) * want * 2.4 - Math.sin(toP) * side * 1.2; }
        if (e.st !== 'charge' && e.st !== 'stagger' && e.cd <= 0) { e.st = 'charge'; e.t = 0.6; e.tele = warn(e, 'strike', 0.6); }
        if (e.st === 'charge' && e.t <= 0) { e.st = 'chase'; e.cd = 2.2 + Math.random(); shoot(e, toP, 7, '#7fe6c8', { dmg: 15 }); sfx('twang', 0.2); e.tele = null; }
        if (e.st === 'stagger' && e.t <= 0) e.st = 'chase';
      }
      const ch = e.st === 'charge' ? 1 - e.t / 0.6 : 0;
      M.eye.emissiveIntensity = 3 + ch * 14 + Math.sin(e.bob * 2) * 0.6; M.core.scale.setScalar(1 + ch * 0.6);
      e.fly = e.es.frozen > 0 ? Math.max(0.6, e.fly - dt * 4) : damp(e.fly, 1.5, 3, dt);
      M.body.position.y = e.fly + Math.sin(e.bob) * 0.15; for (const [k, w] of M.wings.entries()) w.rotation.z = (k ? -1 : 1) * Math.sin(now() * 0.05) * 0.6;
      M.body.rotation.x = e.st === 'stagger' ? -0.6 : 0;
    },
    // Bristleback: lines up, paws the ground, charges. Hitting anything solid = CRASH (dazed, ×1.6)
    bristle(e, c) {
      const { dt, dist, toP, aggro } = c, M = e.M; let legK = 0;
      if (e.st === 'idle' || e.st === 'chase') {
        if (aggro && c.act) { e.st = 'chase'; turn(e, toP, 6, dt); legK = 1;
          const sp = dist > 9 ? 2.6 : dist < 3.5 ? -1.6 : 0.6; c.mvx += Math.sin(e.yaw) * sp; c.mvz += Math.cos(e.yaw) * sp;
          if (e.cd <= 0 && dist < 13) { e.st = 'windup'; e.t = 0.8; e.dir = toP; e.tele = warn(e, 'thrust', 0.8, { decal: ['lane', e.x, e.y, e.z, toP, 13, 1.5, 0.8] }); } }
        else { e.st = 'idle'; goHome(e, c); legK = 0.6; }
      } else if (e.st === 'windup') {
        if (e.t > 0.3) { e.dir = toP; e.yaw = toP; reaim(e, e.x, e.y, e.z, e.dir, 13, 1.5, e.t); }
        if (Math.random() < 0.5) particles.puff(e.x - Math.sin(e.yaw) * 0.6, e.y, e.z - Math.cos(e.yaw) * 0.6, 1, '#8a8478', { s: 0.6 });
        legK = 2.5; if (e.t <= 0) { e.st = 'charge'; e.t = 0.9; e.hitDone = false; e.tele = null; sfx('dash'); }
      } else if (e.st === 'charge') {
        legK = 3; e.yaw = e.dir; if (Math.random() < 0.7) particles.puff(e.x, e.y, e.z, 1, '#8a8478', { s: 0.9 });
        if (!e.hitDone && dist < e.r + 0.8) e.hitDone = !!G.hurtPlayer(18, e.x, e.z, A(e, 'thrust', 0));
        if (e.t < 0.85 && ram(e, e.dir, 15, dt)) { e.st = 'crash'; e.t = 2.2; G.shake(0.35); G.hitstop(0.05); sfx('thunk'); G.num(e.x, e.y + 1.6, e.z, 'CRASH!', true, '#ffd36b'); particles.burst(e.x + Math.sin(e.dir) * 0.8, e.y + 0.6, e.z + Math.cos(e.dir) * 0.8, 14, ['#cbbf9e', '#8a8478'], { s1: 5, up: 2, size: 0.08 }); }
        else if (e.t <= 0) { e.st = 'recover'; e.t = 0.8; e.cd = 2 + Math.random(); particles.puff(e.x, e.y, e.z, 6, '#8a8478', { s: 1.4 }); }
      } else if (e.t <= 0) { e.st = 'chase'; if (e.cd < 1) e.cd = 1.2; }
      if (e.st === 'crash' && Math.random() < dt * 6) particles.add.spawn({ x: e.x + Math.sin(now() * 0.008) * 0.5, y: e.y + 1.3, z: e.z + Math.cos(now() * 0.008) * 0.5, life: 0.4, size: 0.1, col: new THREE.Color('#ffd36b') });
      const tt = now() * 0.001 * 10 * legK; M.legs.forEach((L, i) => { L.rotation.x = legK ? Math.sin(tt + i * 1.7) * 0.6 : 0; });
      M.body.rotation.x = e.st === 'windup' ? 0.12 : e.st === 'charge' ? 0.08 : 0;
      M.body.rotation.z = e.st === 'crash' ? Math.sin(now() * 0.012) * 0.15 : 0;
      M.eye.emissiveIntensity = e.st === 'windup' ? 14 : e.st === 'crash' ? 0.8 : 5;
    },
    // Dusk Moth: circles above sword reach, swoops through you, then rests on the ground
    moth(e, c) {
      const { dt, dist, toP, aggro, P } = c, M = e.M; let wantH = 2.8, flap = 14;
      e.high = e.fly > 1.8;
      if (e.st === 'idle' || e.st === 'chase' || e.st === 'stagger') {
        if (e.st === 'stagger') { wantH = 2.0; if (e.t <= 0) e.st = 'chase'; }
        else if (aggro && c.act) { e.st = 'chase'; e.ang = (e.ang ?? Math.atan2(e.x - P.x, e.z - P.z)) + dt * 0.9;
          const tx = P.x + Math.sin(e.ang) * 5, tz = P.z + Math.cos(e.ang) * 5, hx = tx - e.x, hz = tz - e.z, hd = Math.hypot(hx, hz) || 1; c.mvx += hx / hd * Math.min(4, hd * 2); c.mvz += hz / hd * Math.min(4, hd * 2);
          turn(e, toP, 5, dt); if (e.cd <= 0 && dist < 11) { e.st = 'windup'; e.t = 0.75; e.dir = toP; e.tele = warn(e, 'thrust', 0.75, { decal: ['lane', e.x, e.y, e.z, toP, Math.min(14, dist + 4), 1.2, 0.75, '#c9a6ff'] }); } }
        else { e.st = 'idle'; goHome(e, c, 1.6); wantH = 2.4; }
      } else if (e.st === 'windup') {
        wantH = 3.3; flap = 26; if (e.t > 0.25) { e.dir = toP; e.yaw = toP; reaim(e, e.x, e.y, e.z, e.dir, Math.min(14, dist + 4), 1.2, e.t, '#c9a6ff'); }
        if (e.t <= 0) { e.st = 'dive'; e.t = Math.min(1.1, (dist + 4) / 12); e.hitDone = false; e.tele = null; sfx('dash'); }
      } else if (e.st === 'dive') {
        wantH = 0.8; flap = 4; e.yaw = e.dir; c.mvx += Math.sin(e.dir) * 12; c.mvz += Math.cos(e.dir) * 12;
        if (Math.random() < 0.6) particles.add.spawn({ x: e.x, y: e.y + e.fly, z: e.z, life: 0.4, size: 0.14, col: new THREE.Color('#c9a6ff'), a: 0.6, drag: 3 });
        if (!e.hitDone && dist < 1.2 && Math.abs(P.y + 1 - (e.y + e.fly)) < 1.5) e.hitDone = !!G.hurtPlayer(14, e.x, e.z, A(e, 'thrust', 0));
        if (e.t <= 0) { e.st = 'rest'; e.t = 1.4; particles.puff(e.x, e.y, e.z, 6, '#8a8478', { s: 1 }); }
      } else if (e.st === 'rest') { wantH = 0.35; flap = 2; if (e.t <= 0) { e.st = 'chase'; e.cd = 2.4 + Math.random(); } }
      if (!c.act) wantH = e.es.frozen > 0 ? 0.3 : 1.2;
      e.fly = damp(e.fly, wantH + Math.sin(now() * 0.004 + e.bob) * 0.12, e.st === 'dive' ? 6 : 3, dt);
      e.wing = (e.wing || 0) + dt * flap; M.wings.forEach(w => { w.pv.rotation.z = w.s * (e.st === 'rest' ? 0.9 : Math.sin(e.wing) * 0.7); });
      M.body.position.y = e.fly; M.body.rotation.x = e.st === 'dive' ? 0.45 : e.st === 'windup' ? -0.3 : 0;
      M.eye.emissiveIntensity = e.st === 'windup' ? 14 : 5;
    },
    // Glimmer Wisp: blinks away when you get close (not while lit by Glow), casts a 3-orb fan
    wisp(e, c) {
      const { dt, dist, toP, aggro, P } = c, M = e.M, lit = e.es.lit > 0;
      if (e.st === 'blink') {
        const k = e.t / 0.4; M.g.scale.setScalar(Math.max(0.01, Math.abs(k - 0.5) * 2));
        if (!e.jumped && e.t < 0.2) { e.jumped = true; particles.burst(e.x, e.y + e.fly, e.z, 12, ['#9fd8ff', '#ffffff'], { s1: 3, size: 0.07 });
          for (let i = 0; i < 10; i++) { const a = toP + Math.PI + rnd(-1.4, 1.4), r = rnd(7, 9.5), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (!world.isVoid(x, z) && !world.waterAt(x, z) && world.canStep(x, z, x + 0.1, z)) { e.x = x; e.z = z; e.y = world.heightAt(x, z); break; } }
          particles.burst(e.x, e.y + e.fly, e.z, 12, ['#9fd8ff', '#ffffff'], { s1: 3, size: 0.07 }); sfx('poof'); }
        if (e.t <= 0) { e.st = 'chase'; e.cd = Math.max(e.cd, 0.7); e.blinkCd = 4; }
      } else if (e.st === 'cast') {
        const k = 1 - e.t / 0.8; M.eye.emissiveIntensity = 3 + k * 8; M.orbit.rotation.y += dt * (4 + k * 18);
        if (e.t <= 0) { for (const o of [-0.28, 0, 0.28]) shoot(e, toP + o, 6.5, '#9fd8ff', { dmg: 10, el: 3 }); sfx('twang', 0.25); e.tele = null; e.st = 'chase'; e.cd = lit ? 3.4 : 2.4 + Math.random(); }
      } else if (aggro && c.act) {
        e.st = e.st === 'stagger' && e.t > 0 ? 'stagger' : 'chase'; turn(e, toP, 6, dt);
        const side = Math.sin(now() * 0.0009 + e.home[1]) > 0 ? 1 : -1; c.mvx += Math.cos(toP) * side * 1.3 + Math.sin(toP) * (dist > 10 ? 1.5 : 0); c.mvz += -Math.sin(toP) * side * 1.3 + Math.cos(toP) * (dist > 10 ? 1.5 : 0);
        e.blinkCd = (e.blinkCd || 0) - dt;
        if (dist < 4.5 && e.blinkCd <= 0 && !lit) { e.st = 'blink'; e.t = 0.4; e.jumped = false; }
        else if (lit && dist < 4.5) note(e, 'pinned by light', '#ffe27a');
        else if (e.cd <= 0 && e.st === 'chase') { e.st = 'cast'; e.t = 0.8; e.tele = warn(e, 'strike', 0.8, { el: 3 }); }
      } else if (!aggro) goHome(e, c);
      if (e.st !== 'blink') M.g.scale.setScalar(1);
      if (e.st !== 'cast') { M.orbit.rotation.y += dt * 2.5; M.eye.emissiveIntensity = (lit ? 5 : 3) + Math.sin(now() * 0.006) * 0.6; }
      e.fly = e.es.frozen > 0 ? Math.max(0.6, e.fly - dt * 4) : damp(e.fly, 1.6, 3, dt);
      M.body.position.y = e.fly + Math.sin(now() * 0.003 + e.bob) * 0.12;
    },
    // Shellback: slow tank. Spins when you're close, rams from range. Fire → rears up; flipped → helpless
    shell(e, c) {
      const { dt, dist, toP, aggro } = c, M = e.M; let legK = 0, spin = 0;
      if (e.st === 'flip') { e.flipT -= dt; if (e.flipT <= 0) { e.st = 'recover'; e.t = 0.6; particles.puff(e.x, e.y, e.z, 8, '#8a8478', { s: 1.2 }); } }
      else if (e.st === 'rear') { if (e.t <= 0) { e.st = 'recover'; e.t = 0.4; } }
      else if (e.st === 'spinw') { spin = 1 - e.t / 0.8; if (e.t <= 0) { e.st = 'spin'; e.t = 0.8; e.hitDone = false; sfx('whoosh'); } }
      else if (e.st === 'spin') { spin = 3; c.mvx += Math.sin(toP) * 2.2; c.mvz += Math.cos(toP) * 2.2; if (!e.hitDone && dist < 2.4) e.hitDone = !!G.hurtPlayer(16, e.x, e.z, A(e, 'sweep', 0)); if (e.t <= 0) { e.st = 'recover'; e.t = 1.1; e.cd = 2 + Math.random(); } }
      else if (e.st === 'windup') { legK = 2; if (e.t > 0.3) { e.dir = toP; e.yaw = toP; } if (e.t <= 0) { e.st = 'lunge'; e.t = 0.6; e.hitDone = false; e.tele = null; sfx('dash'); } }
      else if (e.st === 'lunge') { legK = 3; c.mvx += Math.sin(e.dir) * 9; c.mvz += Math.cos(e.dir) * 9; if (!e.hitDone && dist < e.r + 0.8) e.hitDone = !!G.hurtPlayer(18, e.x, e.z, A(e, 'thrust', 0)); if (e.t <= 0) { e.st = 'recover'; e.t = 0.9; e.cd = 2.2 + Math.random(); } }
      else if (e.st === 'idle' || e.st === 'chase') {
        if (aggro && c.act) { e.st = 'chase'; turn(e, toP, 3, dt); legK = 1;
          if (dist > 2.2) { c.mvx += Math.sin(e.yaw) * 1.5; c.mvz += Math.cos(e.yaw) * 1.5; }
          if (e.cd <= 0 && dist < 2.8) { e.st = 'spinw'; e.t = 0.8; e.tele = warn(e, 'sweep', 0.8, { decal: ['add', e.x, e.y, e.z, 0, 2.4, 6.3, 0.8] }); }
          else if (e.cd <= 0 && dist > 5 && dist < 11) { e.st = 'windup'; e.t = 0.7; e.tele = warn(e, 'thrust', 0.7, { decal: ['lane', e.x, e.y, e.z, toP, 7, 1.6, 0.7] }); } }
        else { e.st = 'idle'; goHome(e, c, 1); legK = 0.5; }
      } else if (e.t <= 0) e.st = 'chase';
      if (e.tele && (e.st === 'spinw')) e.tele.m.position.set(e.x, e.y + 0.06, e.z);
      const flipK = e.st === 'flip' ? 1 : 0;
      M.body.rotation.z = damp(M.body.rotation.z, flipK * Math.PI, 10, dt);
      M.body.position.y = flipK * 1.05; M.body.rotation.x = e.st === 'rear' ? -0.9 : 0;
      M.spin = (M.spin || 0) + dt * spin * 14; M.body.rotation.y = spin ? M.spin : 0;
      const tt = now() * 0.001 * (flipK ? 22 : 8 * legK); M.legs.forEach((L, i) => { L.rotation.x = (legK || flipK) ? Math.sin(tt + i * 1.6) * 0.5 : 0; });
      M.head.position.z = e.st === 'spin' || e.st === 'spinw' ? 0.5 : 0.85;
    },
    // Puffcap: waddle in, swell, burst
    puff(e, c) {
      const { dt, dist, toP, aggro } = c, M = e.M; let sw = 0;
      if (e.st === 'swell') { sw = 1 - e.t / 0.9; if (e.tele) e.tele.m.position.set(e.x, e.y + 0.06, e.z); if (e.t <= 0) { e.tele = null; e.hp = 0; die(e); return; } }
      else if (aggro && c.act) { e.st = e.st === 'stagger' && e.t > 0 ? 'stagger' : 'chase'; turn(e, toP, 6, dt); if (dist > 1.6) { c.mvx += Math.sin(e.yaw) * 2.1; c.mvz += Math.cos(e.yaw) * 2.1; }
        if (dist < 2.2 && e.st === 'chase') { e.st = 'swell'; e.t = 0.9; e.tele = warn(e, 'peril', 0.9, { el: 2, decal: ['add', e.x, e.y, e.z, 0, 2.6, 6.3, 0.9, '#9be36b'] }); } }
      else if (!aggro) { e.st = 'idle'; goHome(e, c, 0.9); }
      const hop = e.st === 'chase' ? Math.abs(Math.sin(now() * 0.011 + e.bob)) : 0;
      M.body.position.y = hop * 0.14; M.cap.scale.setScalar(1 + sw * 0.6 + Math.sin(now() * 0.03) * sw * 0.08);
      M.eye.emissiveIntensity = 5 + sw * 12; M.feet.forEach((f, i) => { f.position.z = 0.05 + (e.st === 'chase' ? Math.sin(now() * 0.011 + i * Math.PI) * 0.1 : 0); });
    },
    // Cinderling: keeps 5–9 m away, lobs fireballs that leave burning ground, drops embers as it runs
    cinder(e, c) {
      const { dt, dist, toP, aggro, P } = c, M = e.M; let arm = 0; e.es.burn = 0;
      if (e.st === 'throw') { arm = 1 - e.t / 0.6; turn(e, toP, 10, dt);
        if (e.t <= 0) { const tx = P.x + P.vx * 0.6, tz = P.z + P.vz * 0.6; lob(e, tx, tz, '#ff8a3a', (x, z) => { hazard(x, z, 1.3, 3.5); if (Math.hypot(curP.x - x, curP.z - z) < 1.4) G.hurtPlayer(14, x, z, A(e, 'strike', 0, { el: 0, proj: true })); particles.burst(x, world.heightAt(x, z) + 0.3, z, 14, ['#ff7a2a', '#ffb04a', '#3a2a22'], { s1: 5, size: 0.1 }); sfx('boom'); }); sfx('whoosh'); e.st = 'chase'; e.cd = 2.6 + Math.random(); e.tele = null; } }
      else if (aggro && c.act) {
        e.st = e.st === 'stagger' && e.t > 0 ? 'stagger' : 'chase'; turn(e, toP, 7, dt);
        const want = dist < 5 ? -1 : dist > 9 ? 1 : 0, side = Math.sin(now() * 0.0011 + e.home[0]) > 0 ? 1 : -1;
        c.mvx += Math.sin(toP) * want * 3.2 + Math.cos(toP) * side * 1.4; c.mvz += Math.cos(toP) * want * 3.2 - Math.sin(toP) * side * 1.4;
        e.emT = (e.emT || 0) - dt; if (e.emT <= 0 && want) { e.emT = 1.3; hazard(e.x, e.z, 0.7, 2.5); }
        if (e.cd <= 0 && dist < 13 && e.st === 'chase') { e.st = 'throw'; e.t = 0.6; e.tele = warn(e, 'strike', 0.6, { el: 0 }); }
      } else if (!aggro) { e.st = 'idle'; goHome(e, c); }
      M.arms[1].rotation.x = -arm * 2.6; M.arms[0].rotation.x = Math.sin(now() * 0.01 + e.bob) * 0.3;
      M.flame.scale.set(1 + arm * 0.6, 1 + Math.sin(now() * 0.03) * 0.15 + arm, 1 + arm * 0.6); M.flameMat.emissiveIntensity = e.es.chill > 0 || e.es.frozen > 0 ? 1 : 5 + arm * 6;
      M.body.position.y = e.st === 'chase' ? Math.abs(Math.sin(now() * 0.014 + e.bob)) * 0.1 : 0;
      if (Math.random() < dt * 10) particles.add.spawn({ x: e.x, y: e.y + 1.8, z: e.z, vy: 1.2, g: -0.5, life: 0.4, size: 0.1, col: new THREE.Color('#ffb04a') });
    },
    // Kindlehog: curls up and rolls at you, leaving fire. Frozen = iceball; hit it to bowl it through its friends
    hog(e, c) {
      const { dt, dist, toP, aggro, P } = c, M = e.M; let legK = 0, rolling = false;
      if (e.es.frozen > 0 && e.st !== 'iceball' && e.st !== 'bowl') { killTele(e); e.st = 'iceball'; e.t = 5; G.num(e.x, e.y + 1.6, e.z, 'ICEBALL', true, '#bfeaff'); }
      else if (!c.act && e.st !== 'iceball' && e.st !== 'bowl') { killTele(e); if (e.st === 'roll' || e.st === 'curl') { e.st = 'dizzy'; e.t = 1; } }
      if (e.st === 'iceball') { e.es.frozen = Math.max(e.es.frozen, 0.3); rolling = true; if (e.t <= 0) { e.es.frozen = 0; e.st = 'chase'; particles.puff(e.x, e.y, e.z, 8, '#cfefff', { s: 1 }); } }
      else if (e.st === 'bowl') {
        rolling = true; e.es.frozen = Math.max(e.es.frozen, 0.3); M.roll = (M.roll || 0) + dt * 25;
        const crashed = ram(e, e.dir, 16, dt);
        for (const o of list) if (o !== e && !o.dead && !e.bowled.has(o) && Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r + 0.3) { e.bowled.add(o); hit(o, 40, Math.sin(e.dir), Math.cos(e.dir), 11, { reaction: 'bowl' }); G.num(o.x, o.y + 2.4, o.z, 'STRIKE!', true, '#bfeaff'); G.hitstop(0.06); G.shake(0.3); }
        if (G.bosses) for (const t of G.bosses.targets()) if (!e.bowled.has(t.ref) && Math.hypot(t.x - e.x, t.z - e.z) < t.r + e.r + 0.3) { e.bowled.add(t.ref); t.hit(50, Math.sin(e.dir), Math.cos(e.dir), 4, { reaction: 'bowl' }); G.num(t.x, (t.y || e.y) + 3, t.z, 'STRIKE!', true, '#bfeaff'); }
        if (Math.random() < 0.6) particles.add.spawn({ x: e.x, y: e.y + 0.2, z: e.z, life: 0.4, size: 0.12, col: new THREE.Color('#dff6ff'), a: 0.7, drag: 3 });
        if (crashed || e.t <= 0) shatterBall(e);
      } else if (e.st === 'curl') { rolling = true; M.roll = (M.roll || 0) + dt * (1 - e.t / 0.7) * 14; if (e.t > 0.3) { e.dir = toP; e.yaw = toP; reaim(e, e.x, e.y, e.z, e.dir, 10, 1.3, e.t, '#ff8a3a'); } if (e.t <= 0) { e.st = 'roll'; e.t = 2.4; e.tele = null; e.trail = 0; e.hitT2 = 0; sfx('rumble'); } }
      else if (e.st === 'roll') {
        rolling = true; M.roll = (M.roll || 0) + dt * 16;
        e.dir += Math.max(-1.3 * dt, Math.min(1.3 * dt, angDiff(toP, e.dir))); e.yaw = e.dir;
        if (ram(e, e.dir, 10, dt)) { e.dir += Math.PI + rnd(-0.5, 0.5); G.shake(0.15); sfx('thunk'); particles.burst(e.x, e.y + 0.5, e.z, 8, ['#ff8a3a', '#5a3a2a'], { s1: 4, size: 0.07 }); }
        e.trail -= dt; if (e.trail <= 0) { e.trail = 0.12; hazard(e.x, e.z, 0.65, 3); }
        e.hitT2 -= dt; if (e.hitT2 <= 0 && dist < e.r + 0.7 && G.hurtPlayer(16, e.x, e.z, A(e, 'sweep', 0, { el: 0 }))) e.hitT2 = 0.6;
        if (e.t <= 0) { e.st = 'dizzy'; e.t = 1.3; e.cd = 2.5 + Math.random(); }
      } else if (e.st === 'dizzy') { if (Math.random() < dt * 6) particles.add.spawn({ x: e.x + Math.sin(now() * 0.01) * 0.4, y: e.y + 1.2, z: e.z + Math.cos(now() * 0.01) * 0.4, life: 0.4, size: 0.08, col: new THREE.Color('#ffd36b') }); if (e.t <= 0) e.st = 'chase'; }
      else if (aggro && c.act) { e.st = e.st === 'stagger' && e.t > 0 ? 'stagger' : 'chase'; turn(e, toP, 5, dt); legK = 1;
        const sp = dist > 9 ? 2.2 : dist < 4 ? -1.2 : 0.5; c.mvx += Math.sin(e.yaw) * sp; c.mvz += Math.cos(e.yaw) * sp;
        if (e.cd <= 0 && dist < 12 && e.st === 'chase') { e.st = 'curl'; e.t = 0.7; e.dir = toP; e.tele = warn(e, 'sweep', 0.7, { decal: ['lane', e.x, e.y, e.z, toP, 10, 1.3, 0.7, '#ff8a3a'] }); } }
      else if (!aggro) { e.st = 'idle'; goHome(e, c); legK = 0.5; }
      M.legs.forEach((L, i) => { L.visible = !rolling; L.rotation.x = legK ? Math.sin(now() * 0.012 * legK + i * 1.6) * 0.5 : 0; });
      M.ball.rotation.x = rolling ? M.roll || 0 : 0; M.ball.position.y = rolling ? 0.5 : 0.6;
      M.spineM.emissiveIntensity = e.st === 'roll' ? 3 + Math.sin(now() * 0.02) : e.st === 'iceball' || e.st === 'bowl' ? 0 : 0.4;
    },
    // Mirror Beetle: keeps mid range, charges a light bolt volley. Turns slowly — flank it
    mirror(e, c) {
      const { dt, dist, toP, aggro } = c, M = e.M, lit = e.es.lit > 0; let legK = 0, glow = 0;
      if (e.st === 'flip') { e.flipT -= dt; if (e.flipT <= 0) { e.st = 'recover'; e.t = 0.6; } }
      else if (e.st === 'charge') { glow = 1 - e.t / 1.0; if (e.t > 0.35) { e.dir = toP; e.yaw = e.yaw + Math.max(-2 * dt, Math.min(2 * dt, angDiff(toP, e.yaw))); e.dir = e.yaw; reaim(e, e.x, e.y, e.z, e.dir, 14, lit ? 1.6 : 0.9, e.t, '#fff2b0'); }
        if (e.t <= 0) { e.st = 'beam'; e.t = lit ? 0.5 : 0.3; e.shots = lit ? 7 : 4; e.shotT = 0; e.tele = null; } }
      else if (e.st === 'beam') { glow = 1; e.shotT -= dt; if (e.shotT <= 0 && e.shots > 0) { e.shotT = 0.07; e.shots--; shoot(e, e.dir + rnd(-0.03, 0.03), 16, '#fff2b0', { dmg: lit ? 11 : 9, r: lit ? 0.08 : 0, el: 3, kind: 'thrust' }); sfx('twang', 0.15); } if (e.shots <= 0 && e.t <= 0) { e.st = 'recover'; e.t = 1.1; e.cd = 3 + Math.random(); } }
      else if ((e.st === 'recover' || e.st === 'stagger') && e.t > 0) { /* recovering */ }
      else if (aggro && c.act) { e.st = 'chase'; e.yaw += Math.max(-2.2 * dt, Math.min(2.2 * dt, angDiff(toP, e.yaw))); legK = 1;
        const sp = dist > 9 ? 1.9 : dist < 5 ? -1.4 : 0; c.mvx += Math.sin(toP) * sp; c.mvz += Math.cos(toP) * sp;
        if (e.cd <= 0 && dist < 14 && e.st === 'chase') { e.st = 'charge'; e.t = 1.0; sfx('sun'); e.tele = warn(e, 'thrust', 1.0, { el: 3, decal: ['lane', e.x, e.y, e.z, toP, 14, lit ? 1.6 : 0.9, 1.0, '#fff2b0'] }); } }
      else if (!aggro) { e.st = 'idle'; goHome(e, c); legK = 0.5; }
      M.mirror.emissiveIntensity = glow * (lit ? 3 : 1.8) + (lit ? 0.6 : 0);
      const flipK = e.st === 'flip' ? 1 : 0; M.body.rotation.z = damp(M.body.rotation.z, flipK * Math.PI, 10, dt); M.body.position.y = flipK * 1.0;
      const tt = now() * 0.001 * (flipK ? 24 : 9 * legK); M.legs.forEach((L, i) => { L.rotation.x = (legK || flipK) ? Math.sin(tt + i * 1.7) * 0.5 : 0; });
    },
    // Mudling: under the surface (immune) → rises → spits mud → lingers → sinks. Frost on the pool traps it
    mud(e, c) {
      const { dt, dist, toP, aggro, P } = c, M = e.M, pool = e.pool;
      if (e.st !== 'trapped' && (e.es.frozen > 0 || (pool.water && world.onIce(e.x, e.z)))) trap(e);
      let want = 0;   // 0 = under, 1 = up
      if (e.st === 'trapped') { want = 0.7; e.es.frozen = 0; if (e.t <= 0) { e.st = 'sink'; e.t = 0.4; if (pool.m) { pool.m.material.color.set('#3a2c20'); pool.m.material.roughness = 0.2; } particles.puff(e.x, e.y, e.z, 8, '#cfefff', { s: 1 }); } }
      else if (e.st === 'under') {
        if (aggro) { const d = Math.hypot(P.x - pool.x, P.z - pool.z) || 1, rr = Math.min(pool.r - 0.6, d), tx = pool.x + (P.x - pool.x) / d * rr, tz = pool.z + (P.z - pool.z) / d * rr, hx = tx - e.x, hz = tz - e.z, hd = Math.hypot(hx, hz);
          if (hd > 0.1) { const s = Math.min(2.5, hd * 3) * dt / hd; e.x += hx * s; e.z += hz * s; } turn(e, toP, 6, dt);
          if (e.t <= 0 && c.act && dist < 13) { e.st = 'rise'; e.t = 0.45; e.tele = warn(e, 'strike', 0.8); particles.burst(e.x, e.y + 0.2, e.z, 10, ['#4a3a2a', '#6a5a44'], { s1: 3, up: 3, size: 0.08 }); sfx('poof'); } }
        if (Math.random() < dt * 3) particles.add.spawn({ x: e.x + rnd(-0.3, 0.3), y: e.y + 0.05, z: e.z + rnd(-0.3, 0.3), vy: 0.5, life: 0.4, size: 0.08, col: new THREE.Color('#6a5a44') });
      } else if (e.st === 'rise') { want = 1; turn(e, toP, 10, dt); if (e.t <= 0) { e.st = 'spit'; e.t = 0.7; e.spat = false; } }
      else if (e.st === 'spit') { want = 1; turn(e, toP, 10, dt); if (!e.spat && e.t < 0.35) { e.spat = true; for (const o of [-0.12, 0.12]) shoot(e, toP + o, 8.5, '#8a6a3a', { dmg: 10 }); sfx('twang', 0.2); } if (e.t <= 0) { e.st = 'linger'; e.t = 0.9; } }
      else if (e.st === 'linger' || e.st === 'stagger') { want = 1; if (e.t <= 0) { e.st = 'sink'; e.t = 0.35; } }
      else if (e.st === 'sink') { want = 0; if (e.t <= 0) { e.st = 'under'; e.t = rnd(1.3, 2.4); } }
      else { e.st = 'under'; e.t = 1; }
      c.moved = true;   // stays in its pool (water would stop a normal step)
      const pd = Math.hypot(e.x - pool.x, e.z - pool.z); if (pd > pool.r - 0.5) { e.x = pool.x + (e.x - pool.x) / pd * (pool.r - 0.5); e.z = pool.z + (e.z - pool.z) / pd * (pool.r - 0.5); }
      e.yFix = poolY(e);
      e.under = damp(e.under ?? 1, 1 - want, 12, dt);
      M.body.position.y = -0.85 * e.under + Math.sin(now() * 0.004 + e.bob) * 0.04; M.body.scale.set(1 + (e.st === 'spit' ? 0.15 : 0), 1, 1);
      M.eye.emissiveIntensity = e.st === 'spit' ? 12 : 5;
      e.ty = -0.85 * e.under;
    },
  };

  /* ---------------- per frame ---------------- */
  function update(dt, P, passive) {
    curP = P;
    let busyM = 0, busyR = 0; for (const e of list) if (!e.dead && ATK.has(e.st)) { if (RANGED.has(e.type)) busyR++; else busyM++; }
    const drinking = P.drinkT > 0; if (drinking && !wasDrinking) for (const e of list) if (!e.dead && Math.hypot(P.x - e.x, P.z - e.z) < 10) e.cd = Math.min(e.cd, Math.random() * 0.25);   // an opening: rush it
    wasDrinking = drinking;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i], M = e.M;
      drawBal(e);
      if (e.dead) { e.deathT -= dt; const k = Math.max(0, e.deathT / 0.45); M.g.scale.set(1 + (1 - k) * 0.3, Math.max(0.001, k), 1 + (1 - k) * 0.3); if (e.deathT <= 0) { scene.remove(M.g); if (e.bb) scene.remove(e.bb.bg, e.bb.fg); list.splice(i, 1); } continue; }
      const dx = P.x - e.x, dz = P.z - e.z, dist = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), aggro = !passive && P.hp > 0 && !P.ghost && dist < 16;
      e.t -= dt; e.cd -= dt; e.flash = Math.max(0, e.flash - dt * 6);
      e.vx = damp(e.vx, 0, 6, dt); e.vz = damp(e.vz, 0, 6, dt);
      const act = canAct(e.es), mm = moveMul(e.es);
      const LUNGE = e.st === 'lunge' || e.st === 'dive' || e.st === 'roll' || (e.st === 'charge' && e.type === 'bristle');
      if (e.es.root > 0 && !e.rootWas && LUNGE) { killTele(e); e.st = 'stagger'; e.t = 1.4; e.vx = e.vz = 0; G.num(e.x, e.y + e.ty + e.h + 0.6, e.z, 'TRIPPED', true, '#b6d86a'); if (addBalance(e.bal, BAL.pierce) === 'break') breakFoe(e); sfx('thunk'); }   // Bramble Grasp on a lunging foe
      e.rootWas = e.es.root > 0;
      if (!act && !e.T.keep && e.tele && winding(e) && e.es.susp > 0) note(e, 'lifted out of it', '#c9a8ff');
      if (!act && !e.T.keep) { killTele(e); if (e.st === 'windup' || e.st === 'lunge' || e.st === 'charge' || e.st === 'dive' || e.st === 'swell' || e.st === 'spin' || e.st === 'spinw' || e.st === 'beam' || e.st === 'throw' || e.st === 'cast') { e.st = 'stagger'; e.t = 0.3; } }
      const c = { dt, P, dist, toP, aggro, act, mvx: 0, mvz: 0, moved: false };
      e.yFix = null;
      tickBalance(e.bal, dt, e.es.poison > 0);   // poisoned (Spore): balance comes back slowly
      if (e.bal.broken > 0) {   // Broken: slumped, reeling, open to a Riposte
        e.st = 'broken'; e.t = e.bal.broken; killTele(e);
        const wob = Math.sin(now() * 0.012) * 0.12; M.body.rotation.x = damp(M.body.rotation.x, 0.5, 8, dt); M.body.rotation.z = wob;
        if (e.fly) e.yFix = world.heightAt(e.x, e.z) - e.fly + 0.9;   // flyers drop to the ground
        if (Math.random() < dt * 9) { const a = now() * 0.007 + Math.random() * 0.5; particles.add.spawn({ x: e.x + Math.sin(a) * e.r, y: e.y + e.ty + e.h + 0.2, z: e.z + Math.cos(a) * e.r, life: 0.45, size: 0.1, col: new THREE.Color('#ffd36b') }); }
        e.wasBroken = true;
      } else {
        if (e.wasBroken) { e.wasBroken = false; e.st = 'stagger'; e.t = 0.3; M.body.rotation.z = 0; }
        const ranged = RANGED.has(e.type), attacking = ATK.has(e.st);
        e.mayAtk = attacking || (ranged ? busyR : busyM) < MAX_ATK;   // an attack token
        if (!e.mayAtk && e.cd < 0.25) e.cd = 0.25 + Math.random() * 0.35;
        AI[e.type](e, c);
        if (!attacking && ATK.has(e.st)) { if (ranged) busyR++; else busyM++; }
        // waiting for a turn (or for its cooldown): circle at a distance instead of crowding in
        const R0 = SPACE[e.type];
        if (R0 && (!e.mayAtk || e.cd > 0.5) && (e.st === 'chase' || e.st === 'recover') && aggro && dist < R0 + 2.5) {   // (and after its own attack: back off, then come in again)
          if (!e.side || Math.random() < dt * 0.3) e.side = Math.random() < 0.5 ? -1 : 1;
          const ux = -dx / (dist || 1), uz = -dz / (dist || 1), tx = -uz * e.side, tz = ux * e.side, push = Math.max(-1.5, Math.min(3, (R0 - dist) * 2)), tan = e.st === 'recover' ? 0 : 1.5;
          c.mvx = tx * tan + ux * push * (e.st === 'recover' ? 0.3 : 1); c.mvz = tz * tan + uz * push * (e.st === 'recover' ? 0.3 : 1); turn(e, toP, 8, dt);
        }
      }
      if (e.dead) continue;
      if (!c.moved) { const k = act ? mm : 0; move(e, e.x + (e.vx + c.mvx * k) * dt, e.z + (e.vz + c.mvz * k) * dt); }
      e.y = damp(e.y, e.yFix ?? world.heightAt(e.x, e.z), 20, dt);
      if (e.type !== 'mud') e.ty = e.fly ? e.fly - 0.5 : 0;
      if (e.es.susp > 0) {   // hanging in the air (Skyhold, Lodestar Well): rise to the hang height and bob, helpless
        e.ly = damp(e.ly || 0, (e.es.suspH || 2.2) + Math.sin(now() * 0.004 + e.x) * 0.12, 6, dt); e.lvy = 0; e.hung = true; e.fallFrom = e.ly;
        M.g.rotation.z = Math.sin(now() * 0.003 + e.z) * 0.25; if (Math.random() < dt * 6) particles.add.spawn({ x: e.x + rnd(-0.4, 0.4), y: e.y + e.ly - 0.1, z: e.z + rnd(-0.4, 0.4), vy: -0.6, life: 0.6, size: 0.08, col: new THREE.Color('#c9a8ff'), a: 0.6 });
      } else if (e.lvy || e.ly) {   // launched: fly up, fall back, thump down
        if (e.hung) { e.hung = false; M.g.rotation.z = 0; e.fallFrom = Math.max(e.fallFrom || 0, e.ly || 0); }
        if (e.suspDrop) e.dropH = Math.max(e.dropH || 0, e.ly || 0);
        e.ly = (e.ly || 0) + (e.lvy || 0) * dt; e.lvy = (e.lvy || 0) - 24 * dt;
        if (e.ly <= 0) { if (e.lvy < -5) { particles.puff(e.x, e.y, e.z, 6, '#8a8478', { s: 1.2 }); sfx('thunk'); } const fh = Math.max(e.fallFrom || 0, e.dropH || 0); e.ly = 0; e.lvy = 0; e.fallFrom = 0; if (fh > 0 || e.suspDrop) landFall(e, fh); } else if (e.st === 'stagger') e.t = Math.max(e.t, 0.12);
        if (e.dead) continue;
      }
      M.g.position.set(e.x, e.y + (e.ly || 0), e.z); M.g.rotation.y = e.yaw;
      e.pop = Math.max(0, (e.pop || 0) - dt * 7); const p = e.pop; if (e.st !== 'blink') M.g.scale.set(1 + p * 0.2, 1 - p * 0.16, 1 + p * 0.2);   // hit squash
      // status tints: frozen ice-blue, chilled cool, burning orange, lit gold; frozen enemies get an ice shell
      const es = e.es, fr = es.frozen > 0 || e.st === 'trapped' ? 1 : 0, ch = es.chill / 3, bu = es.burn > 0 ? 0.5 + Math.sin(now() * 0.02) * 0.15 : 0, li = es.lit > 0 ? 0.35 : 0, ro = es.root > 0 ? 0.18 : 0, so = es.soak > 0 ? 0.12 : 0;
      if (e.rim) { e.rim.k.value = e.tellK || 0; if (e.tellCol) e.rim.col.value.copy(e.tellCol); }   // an attack tell: the silhouette heats up (actors/tells.js)
      for (const mt of M.mats) mt.emissive.setRGB(e.flash + fr * 0.2 + bu * 0.6 + li + ro * 0.6, e.flash + fr * 0.4 + ch * 0.12 + bu * 0.2 + li * 0.85 + ro * 0.35 + so * 0.4, e.flash + fr * 0.6 + ch * 0.25 + li * 0.3 + ro * 0.1 + so);
      if (fr && !e.ice) { e.ice = new THREE.Mesh(new THREE.IcosahedronGeometry(e.T.iceR || 0.85, 0), new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.55, roughness: 0.1, flatShading: true, emissive: '#3a7aa8', emissiveIntensity: 0.3 })); e.ice.scale.y = e.fly || e.type === 'hog' || e.type === 'shell' || e.type === 'bristle' || e.type === 'mirror' ? 1 : 1.35; M.g.add(e.ice); }
      if (e.ice) { e.ice.visible = !!fr; e.ice.position.y = e.fly ? M.body.position.y : e.type === 'mud' ? Math.max(0.3, 0.5 - 0.85 * (e.under || 0)) : (e.T.iceR || 0.85) * 1.05; }
    }
    // hazards (burning ground, mud)
    for (let i = hazards.length - 1; i >= 0; i--) { const h = hazards[i]; h.t -= dt; h.tick -= dt;
      const k = Math.min(1, h.t / 0.6, (h.t0 - h.t) / 0.15 + 0.2); h.m.material.opacity = k; h.m.material.color.setScalar(1.6 + Math.sin(now() * 0.012 + h.x * 3) * 0.35);
      if (h.kind === 'fire' && Math.random() < dt * 4 * h.r) particles.add.spawn({ x: h.x + rnd(-h.r, h.r) * 0.7, y: h.m.position.y + 0.1, z: h.z + rnd(-h.r, h.r) * 0.7, vy: 1.2, g: -0.4, life: 0.5, size: 0.1, col: new THREE.Color(Math.random() < 0.5 ? '#ff7a2a' : '#ffb04a') });
      if (h.kind === 'fire' && h.tick <= 0 && !P.air && Math.hypot(P.x - h.x, P.z - h.z) < h.r) { h.tick = 0.5; G.hurtPlayer(5, h.x, h.z, { kind: 'dot', el: 0 }); }
      if (h.kind === 'fire') for (const e of list) if (!e.dead && e.type !== 'cinder' && !e.fly && e.st !== 'roll' && (e.x - h.x) ** 2 + (e.z - h.z) ** 2 < h.r * h.r && e.es.burn < 0.3 && e.es.frozen <= 0 && e.type !== 'hog') e.es.burn = 2;
      if (h.t <= 0) { scene.remove(h.m); hazards.splice(i, 1); } }
    // lobs
    for (let i = lobs.length - 1; i >= 0; i--) { const l = lobs[i]; l.t += dt; const u = Math.min(1, l.t / l.dur);
      const x = l.x0 + (l.x1 - l.x0) * u, z = l.z0 + (l.z1 - l.z0) * u, y = l.y0 + (world.heightAt(l.x1, l.z1) - l.y0) * u + Math.sin(u * Math.PI) * 3.5; l.m.position.set(x, y, z); l.m.rotation.x += dt * 8;
      if (Math.random() < 0.6) particles.add.spawn({ x, y, z, life: 0.3, size: 0.12, col: new THREE.Color('#ffb04a'), a: 0.8, drag: 3 });
      if (u >= 1) { scene.remove(l.m); lobs.splice(i, 1); l.onLand(l.x1, l.z1); } }
    // orbs
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i]; o.life -= dt; o.x += o.vx * dt; o.z += o.vz * dt; o.m.position.set(o.x, o.y + Math.sin(o.life * 10) * 0.04, o.z); o.m.rotation.y += dt * 6;
      if (Math.random() < 0.5) particles.add.spawn({ x: o.x, y: o.y, z: o.z, life: 0.3, size: 0.12, col: new THREE.Color(o.owner === 'enemy' ? o.col : '#ffd27a'), a: 0.7, drag: 4 });
      let pop = o.life <= 0 || o.y < world.heightAt(o.x, o.z) + 0.2 || G.colliders.some(c => !c.dummy && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < c.r * c.r);
      if (!pop && o.owner === 'enemy' && Math.hypot(P.x - o.x, P.z - o.z) < 0.6 + (o.r || 0) && Math.abs(P.y + 1.1 - o.y) < 1.2 + (o.r || 0)) {
        const spent = G.hurtPlayer(o.dmg || 15, o.x - o.vx, o.z - o.vz, { kind: o.kind || 'strike', el: o.el, src: o.src, proj: true });
        if (G.lastDefence === 'deflect' || G.lastDefence === 'parry') { const s = o.src && !o.src.dead ? o.src : null, a = s ? Math.atan2(s.x - o.x, s.z - o.z) : Math.atan2(-o.vx, -o.vz), sp = Math.hypot(o.vx, o.vz) * 1.8;   // sent back where it came from
          o.vx = Math.sin(a) * sp; o.vz = Math.cos(a) * sp; o.owner = 'player'; o.life = 3; o.m.material = orbMatP; }
        else if (spent) pop = true; }
      if (!pop && o.owner === 'player' && G.bosses && G.bosses.orbHit(o)) pop = true;
      if (!pop && o.owner === 'player') for (const e of list) if (!e.dead && Math.hypot(e.x - o.x, e.z - o.z) < e.r + 0.4) { hit(e, 30, o.vx, o.vz, 7, { orb: true }); pop = true; break; }
      if (pop) { particles.burst(o.x, o.y, o.z, 12, o.owner === 'enemy' ? [o.col, '#ffffff'] : ['#ffd27a', '#fff4d0'], { s1: 4, size: 0.08 }); scene.remove(o.m); orbs.splice(i, 1); }
    }
  }
  // Called by the sword: anything in the swing reflects back at the shooter.
  function deflect(x, z, yaw, range, arc) {
    let n = 0;
    for (const o of orbs) { if (o.owner !== 'enemy') continue; const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); if (d > range || Math.abs(angDiff(Math.atan2(dx, dz), yaw)) > arc / 2) continue;
      const sp = Math.hypot(o.vx, o.vz) * 1.8; o.vx = Math.sin(yaw) * sp; o.vz = Math.cos(yaw) * sp; o.owner = 'player'; o.life = 3; o.m.material = orbMatP; n++; }
    if (n) { G.hitstop(0.06); G.shake(0.2); sfx('perfect'); }
    return n;
  }
  const orbMats = new Map([['#7fe6c8', orbMat]]);
  function makeOrb(x, y, z, vx, vz, col = '#7fe6c8', o = {}) {
    if (!orbMats.has(col)) orbMats.set(col, glowM(col, 3));
    const m = new THREE.Mesh(orbGeo, orbMats.get(col)); m.position.set(x, y, z); if (o.r) m.scale.setScalar(1 + o.r * 3); scene.add(m);
    orbs.push({ m, x, y, z, vx, vz, life: o.life || 4, owner: 'enemy', dmg: o.dmg || 12, r: o.r || 0, col, el: o.el, kind: o.kind }); return orbs[orbs.length - 1];
  }
  // Frost arrows landing in a Mudling's pool trap it
  function arrowLand(x, z, el) { if (el !== 1) return; for (const e of list) if (!e.dead && e.pool && Math.hypot(e.pool.x - x, e.pool.z - z) < e.pool.r + 0.6) trap(e); }
  return { list, orbs, spawn, clear, healAll, hit, update, deflect, makeOrb, arrowLand, types: TYPES };
}
