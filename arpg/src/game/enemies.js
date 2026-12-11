// Enemies, souls-style: few, readable, each with a moveset, poise and weaknesses (combat rules: combat.js).
// Windups are colour-coded and telegraphed on the ground:
//   dull red   = a normal attack (dodge it, ward it, or step out)
//   gold glow  = interruptible: a Spark during the windup cancels it (and hits poise ×3)
//   red flare  = unblockable: the Ward does nothing, dodge or jump
// Broken poise = staggered (kneeling, open to a riposte). Frost Bind roots them in place (no walking, no turning).
// Types: Husk (claws, gold lunge), Skitter (fast, fragile packs), Shieldbearer (front guard, gold bash, red overhead),
// Brute (gold sweep, slam + shockwave, red grab), Hollow Wisp (reflectable orbs, blinks away from melee) and the
// Ruin Colossus (the boss: slam, gold sweep, stomp, rock rain, red charge, summons).
import * as THREE from 'three';
import { EL } from './elements.js';
import { DECALS } from '../vfx/textures.js';
import { sfx } from '../engine/audio.js';
import { createBossRuntime } from './bosses/runtime.js';
import { gatekeeper } from './bosses/gatekeeper.js';
import { witch } from './bosses/witch.js';
import { ravager } from './bosses/ravager.js';
import { colossus } from './bosses/colossus.js';
import { hound } from './bosses/hound.js';
import { bladewolf } from './bosses/bladewolf.js';
import { titan } from './bosses/titan.js';
import { paladin } from './bosses/paladin.js';
import { ronin } from './bosses/ronin.js';
import { vanara } from './bosses/vanara.js';
import { ascetic } from './bosses/ascetic.js';
import { sovereign } from './bosses/sovereign.js';
import { manaDrop } from './stats.js';
import { createParts, partHit } from './bosses/parts.js';
import { createFoe, resolveHit, root as rootFoe, tickFoe, canAct, canMove, speedK, inFront, COMBO, STATUS_NAME } from './combat.js';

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
function dummyModel(accent) {   // a straw dummy on a post
  const { g, body, m, mats } = kit(); const wood = enemyMat('#5a4632'), straw = enemyMat('#a8915a'), cloth = enemyMat('#6a3a30'), eye = glowMat(accent, 3);
  m(cyl(0.08, 0.1, 1.7), wood, 0, 0.85, 0); m(cyl(0.3, 0.3, 0.12, 6), wood, 0, 0.06, 0);
  const torso = m(ico(0.38, 1), straw, 0, 1.15, 0); torso.scale.set(1, 1.3, 0.75); const vest = m(ico(0.4, 1), cloth, 0, 1.0, 0); vest.scale.set(1.02, 0.7, 0.8);
  const head = m(ico(0.22, 1), straw, 0, 1.78, 0); m(new THREE.OctahedronGeometry(0.04), eye, -0.07, 1.8, 0.2); m(new THREE.OctahedronGeometry(0.04), eye, 0.07, 1.8, 0.2);
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.36, 1.4, 0); p.rotation.z = s * 1.2; body.add(p); m(cyl(0.05, 0.05, 0.6, 4), wood, 0, -0.3, 0, p); return p; });
  return { g, body, mats, legs: [], arms, head, h: 2.0 };
}
function sentinelModel(accent) {   // a carved stone that throws orbs
  const { g, body, m, mats } = kit(); const stone = enemyMat('#5c5864'), dark = enemyMat('#2c2a32'), core = glowMat(accent, 4.5);
  m(cyl(0.55, 0.7, 0.4, 6), dark, 0, 0.2, 0); const col = m(cyl(0.36, 0.48, 1.6, 6), stone, 0, 1.2, 0);
  const head = m(new THREE.OctahedronGeometry(0.42), stone, 0, 2.25, 0); head.scale.set(1, 0.8, 1);
  const orb = m(ico(0.15, 1), core, 0, 2.25, 0.36);
  return { g, body, mats, legs: [], arms: [], head, orb, h: 2.6 };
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
function shieldModel(accent) {
  const { g, body, m, mats } = kit(); const plate = enemyMat('#4a4448', { metalness: 0.35, roughness: 0.55 }), dark = enemyMat('#231f22'), trim = enemyMat('#6e5638', { metalness: 0.5, roughness: 0.5 }), eye = glowMat(accent, 5);
  const torso = m(ico(0.46), plate, 0, 1.12, 0); torso.scale.set(1.1, 1.2, 0.85);
  const head = m(ico(0.26), dark, 0, 1.68, 0.05); m(new THREE.BoxGeometry(0.3, 0.05, 0.05), eye, 0, 1.7, 0.27);
  m(new THREE.ConeGeometry(0.16, 0.34, 5), plate, 0, 1.95, 0);
  const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.2, 0.68, 0); body.add(p); m(cyl(0.09, 0.13, 0.68, 6), plate, 0, -0.34, 0, p); return p; });
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.5, 1.4, 0.05); body.add(p); m(cyl(0.07, 0.1, 0.7, 5), plate, 0, -0.32, 0, p); return p; });
  // a tower shield on the left arm, a short blade in the right hand
  const shield = new THREE.Group(); shield.position.set(0.08, -0.5, 0.36); arms[0].add(shield);
  m(new THREE.BoxGeometry(0.86, 1.3, 0.1), trim, 0, 0, 0, shield); m(new THREE.BoxGeometry(0.7, 1.12, 0.06), plate, 0, 0, 0.05, shield); m(new THREE.OctahedronGeometry(0.1), eye, 0, 0.18, 0.1, shield);
  m(new THREE.BoxGeometry(0.06, 0.08, 0.95), dark, 0, -0.72, 0.38, arms[1]);
  return { g, body, mats, legs, arms, head, shield, h: 2.05 };
}

// castle foes: a soldier (sword and buckler) and an archer (a bow, posted on walls)
function soldierModel(accent) {
  const { g, body, m, mats } = kit(); const mail = enemyMat('#56524e', { metalness: 0.3, roughness: 0.6 }), cloth = enemyMat('#4a3430'), dark = enemyMat('#262224'), steel = enemyMat('#9a9a9e', { metalness: 0.6, roughness: 0.4 }), eye = glowMat(accent, 4);
  const torso = m(ico(0.4), mail, 0, 1.12, 0); torso.scale.set(1.05, 1.25, 0.8);
  const tab = m(new THREE.BoxGeometry(0.55, 0.6, 0.06), cloth, 0, 0.95, 0.3); tab.rotation.x = -0.08;
  const head = m(ico(0.24), dark, 0, 1.66, 0.04); const helm = m(cyl(0.2, 0.27, 0.32, 6), mail, 0, 1.74, 0.02); m(new THREE.BoxGeometry(0.26, 0.04, 0.05), eye, 0, 1.68, 0.25);
  const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.18, 0.66, 0); body.add(p); m(cyl(0.08, 0.11, 0.66, 5), dark, 0, -0.33, 0, p); return p; });
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.46, 1.38, 0.05); body.add(p); m(cyl(0.06, 0.09, 0.66, 5), mail, 0, -0.3, 0, p); return p; });
  const buck = new THREE.Group(); buck.position.set(0.02, -0.55, 0.18); arms[0].add(buck); m(cyl(0.3, 0.3, 0.07, 8), steel, 0, 0, 0, buck).rotation.x = Math.PI / 2; m(ico(0.08), dark, 0, 0, 0.05, buck);
  const blade = m(new THREE.BoxGeometry(0.06, 0.05, 0.9), steel, 0, -0.66, 0.45, arms[1]); m(new THREE.BoxGeometry(0.25, 0.05, 0.05), dark, 0, -0.66, 0.02, arms[1]);
  return { g, body, mats, legs, arms, head, h: 1.95 };
}
function archerModel(accent) {
  const { g, body, m, mats } = kit(); const leather = enemyMat('#4e4034'), hood = enemyMat('#33302c'), dark = enemyMat('#1e1c1e'), wood = enemyMat('#5e4630'), eye = glowMat(accent, 4);
  const torso = m(ico(0.36), leather, 0, 1.1, 0); torso.scale.set(1, 1.3, 0.78);
  const head = m(new THREE.ConeGeometry(0.27, 0.55, 6), hood, 0, 1.75, -0.02); m(ico(0.17), dark, 0, 1.62, 0.07);
  m(new THREE.OctahedronGeometry(0.04), eye, -0.06, 1.64, 0.22); m(new THREE.OctahedronGeometry(0.04), eye, 0.06, 1.64, 0.22);
  const quiver = m(cyl(0.09, 0.09, 0.7, 5), wood, -0.14, 1.3, -0.3); quiver.rotation.z = 0.4;
  const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.16, 0.64, 0); body.add(p); m(cyl(0.07, 0.1, 0.64, 5), dark, 0, -0.32, 0, p); return p; });
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.42, 1.36, 0.05); body.add(p); m(cyl(0.05, 0.08, 0.62, 5), leather, 0, -0.3, 0, p); return p; });
  const bow = m(new THREE.TorusGeometry(0.62, 0.03, 4, 12, Math.PI * 0.9), wood, 0, -0.6, 0.2, arms[0]); bow.rotation.set(0, Math.PI / 2, Math.PI / 2 + Math.PI * 0.05);
  return { g, body, mats, legs, arms, head, orb: null, h: 1.95 };
}

export const TYPES = {
  husk: { name: 'Husk', model: huskModel, accent: '#ff6a2a', hp: 90, speed: 3.0, r: 0.5, xp: 12, mass: 1, keep: 1.7, foe: { poise: 30, weak: { fire: 1.5 } }, moves: ['claw', 'lunge'] },
  skitter: { name: 'Skitter', model: skitterModel, accent: '#ffbf3a', hp: 30, speed: 5.0, r: 0.38, xp: 4, mass: 0.6, keep: 1.0, foe: { poise: 8, weak: { fire: 1.5 } }, moves: ['bite'] },
  shield: { name: 'Shieldbearer', model: shieldModel, accent: '#ffb84a', hp: 170, speed: 2.4, r: 0.6, xp: 30, mass: 2, keep: 1.9, foe: { poise: 70, blockArc: 2.1, weak: { light: 1.4 } }, moves: ['bash', 'overhead'], guard: true },
  brute: { name: 'Brute', model: bruteModel, accent: '#ff4a2a', hp: 380, speed: 2.2, r: 1.0, xp: 60, mass: 3, elite: true, keep: 2.6, foe: { poise: 140, weak: { cold: 1.4 }, resist: { fire: 0.6 }, rootK: 0.5, burnDps: 12 }, moves: ['sweep', 'slam', 'grab'] },
  soldier: { name: 'Bastion Soldier', model: soldierModel, accent: '#ffb070', hp: 120, speed: 3.2, r: 0.5, xp: 18, mass: 1.2, keep: 1.8, foe: { poise: 42, weak: { light: 1.25 } }, moves: ['sCut', 'sThrust'] },
  archer: { name: 'Bastion Archer', model: archerModel, accent: '#ffd08a', hp: 70, speed: 3.0, r: 0.45, xp: 16, mass: 0.9, ranged: true, keep: 11, foe: { poise: 18, weak: { fire: 1.3 } }, moves: ['arrow', 'arrow', 'volley'] },
  wisp: { name: 'Hollow Wisp', model: wispModel, accent: '#9a6aff', hp: 70, speed: 3.0, r: 0.45, xp: 16, mass: 0.8, ranged: true, keep: 8, foe: { poise: 20, noRoot: true, weak: { light: 1.5 } }, moves: ['orbs', 'blink'] },
  // training foes (the Proving Path)
  dummy: { name: 'Training Dummy', model: dummyModel, accent: '#ffd27a', hp: 160, speed: 0, r: 0.45, xp: 0, mass: 60, keep: 0, still: true, immortal: true, foe: { poise: 45 }, moves: [] },
  sentinel: { name: 'Sentinel', model: sentinelModel, accent: '#9ad8ff', hp: 999, speed: 0, r: 0.6, xp: 0, mass: 60, ranged: true, keep: 30, immortal: true, foe: { poise: 999, noRoot: true }, moves: ['orbSlow'] },
  trainee: { name: 'Trainee', model: huskModel, accent: '#9ad07a', hp: 110, speed: 2.4, r: 0.5, xp: 0, mass: 1, keep: 1.7, foe: { poise: 35 }, moves: ['tClaw', 'tLunge', 'tOver'] },
  _colossusOld: { name: 'The Ruin Colossus', model: colossusModel, accent: '#ff7a2a', hp: 2400, speed: 2.0, r: 2.0, dmg: 40, reach: 5, wind: 1.1, xp: 400, mass: 50, boss: true, keep: 4, foe: { poise: 450, rootK: 0.3, burnDps: 20 } },
};
// kind: n (normal) · gold (interruptible) · red (unblockable). rec = recovery after the hit (the punish window)
export const MOVES = {
  claw: { id: 'claw', kind: 'n', wind: 0.5, range: 2.3, dmg: 18, shape: 'cone', r: 2.5, arc: 1.5, rec: 0.55, step: 5, chain: 'claw2', chainP: 0.5, pose: { w: [-0.3, -0.2, -2.6, 0.9, -0.15, 0.75, -0.05], s: [-0.4, 0, -1.2, -0.3, 0.35, -0.6, -0.08] } },
  claw2: { id: 'claw2', kind: 'n', wind: 0.3, range: 3, dmg: 16, shape: 'cone', r: 2.5, arc: 1.5, rec: 0.75, step: 5, noPick: true, pose: { w: [-2.6, -0.9, -0.3, 0.2, -0.15, -0.75, -0.05], s: [-1.2, 0.3, -0.4, 0, 0.35, 0.6, -0.08] } },
  lunge: { id: 'lunge', kind: 'gold', wind: 0.8, range: 6, minR: 2.8, dmg: 26, shape: 'line', len: 5.6, w: 1.6, rec: 0.9, dash: 17, dashT: 0.3, pose: { w: [0.9, -0.4, 0.9, 0.4, 0.45, 0, -0.18], s: [-1.6, -0.2, -1.6, 0.2, 0.3, 0, -0.05] }, holdR: 0.3 },
  bite: { id: 'bite', kind: 'n', wind: 0.32, range: 1.7, dmg: 8, shape: 'cone', r: 1.9, arc: 1.4, rec: 0.5, step: 6, pose: { w: [0, 0, 0, 0, -0.55, 0, 0.05], s: [0, 0, 0, 0, 0.35, 0, -0.05], arms: false } },
  bash: { id: 'bash', kind: 'gold', wind: 0.65, range: 2.5, dmg: 22, kb: 6, shape: 'cone', r: 2.7, arc: 1.3, rec: 0.75, step: 6, pose: { w: [-1.0, 0.6, -0.3, 0.2, 0.2, -0.6, -0.12], s: [-1.5, 0.1, -0.5, 0, 0.45, 0.4, -0.05] } },
  overhead: { id: 'overhead', kind: 'red', wind: 0.95, range: 2.8, dmg: 34, shape: 'circle', r: 1.6, off: 1.7, rec: 1.15, pose: { w: [-0.6, -0.3, -3.2, 0.1, -0.35, 0.2, 0], s: [-0.8, -0.2, -0.9, 0, 0.5, 0, -0.12] }, holdR: 0.25 },
  sweep: { id: 'sweep', kind: 'gold', wind: 1.0, range: 3.8, dmg: 36, kb: 7, shape: 'cone', r: 4.1, arc: 2.6, rec: 1.0, pose: { w: [-0.4, -0.2, -1.5, 1.3, -0.05, 0.95, -0.12], s: [-0.4, -0.2, -1.5, -0.6, 0.2, -0.9, -0.08] }, holdR: 0.2 },
  slam: { id: 'slam', kind: 'n', wind: 1.1, range: 3.3, dmg: 30, kb: 6, shape: 'circle', r: 2.4, off: 1.9, rec: 1.1, wave: 6.5, pose: { w: [-3.0, -0.3, -3.0, 0.3, -0.35, 0, 0.05], s: [-0.9, 0, -0.9, 0, 0.6, 0, -0.15] }, holdR: 0.3 },
  grab: { id: 'grab', kind: 'red', wind: 0.75, range: 4.3, minR: 1.6, dmg: 45, kb: 12, shape: 'line', len: 4.8, w: 1.4, rec: 1.2, pose: { w: [-1.3, -1.1, -1.3, 1.1, 0.3, 0, -0.2], s: [-1.6, 0.3, -1.6, -0.3, 0.4, 0, -0.1] } },
  // the soldier: a quick cut, a second, then (sometimes) a held third: a delayed thrust that punishes rolling early
  sCut: { id: 'sCut', kind: 'n', wind: 0.45, range: 2.4, dmg: 15, shape: 'cone', r: 2.6, arc: 1.6, rec: 0.42, step: 5, chain: 'sCut2', chainP: 0.75, pose: { w: [-0.9, -0.3, -2.8, 0.6, -0.1, 0.7, -0.05], s: [-0.8, -0.3, -1.1, -0.5, 0.3, -0.6, -0.08] } },
  sCut2: { id: 'sCut2', kind: 'n', wind: 0.32, range: 3.2, dmg: 15, shape: 'cone', r: 2.6, arc: 1.6, rec: 0.5, step: 5, noPick: true, chain: 'sHeld', chainP: 0.6, pose: { w: [-0.9, -0.3, -1.4, -0.9, 0, -0.7, -0.05], s: [-0.9, -0.3, -1.3, 0.9, 0.3, 0.6, -0.08] } },
  sHeld: { id: 'sHeld', kind: 'gold', wind: 1.05, range: 4, dmg: 24, shape: 'line', len: 3.6, w: 1.3, rec: 0.95, step: 9, noPick: true, pose: { w: [-0.9, -0.4, 0.8, 0.4, 0.1, 0.9, -0.15], s: [-0.6, -0.3, -1.6, 0, 0.4, -0.3, -0.1] }, holdR: 0.35 },
  sThrust: { id: 'sThrust', kind: 'gold', wind: 0.75, range: 5, minR: 2.6, dmg: 22, shape: 'line', len: 4.6, w: 1.3, rec: 0.85, dash: 14, dashT: 0.26, pose: { w: [-0.9, -0.4, 0.4, 0.2, 0.25, 0.6, -0.18], s: [-0.6, -0.3, -1.6, 0, 0.35, -0.2, -0.08] } },
  // the archer: an aimed shot (fast), and a three-arrow volley
  arrow: { id: 'arrow', kind: 'n', wind: 0.85, range: 20, minR: 2, dmg: 14, rec: 0.55, shots: 1, speed: 19, life: 1.6, arrow: true, pose: { w: [-1.6, -0.1, -1.3, -0.5, -0.05, 0.45, 0], s: [-1.6, -0.1, -0.6, 0.3, -0.05, 0.45, 0] } },
  volley: { id: 'volley', kind: 'n', wind: 1.1, range: 16, minR: 3, dmg: 11, rec: 0.9, shots: 3, speed: 15, life: 1.5, arrow: true, pose: { w: [-2.2, -0.1, -2.0, -0.5, -0.25, 0.45, 0], s: [-2.2, -0.1, -1.2, 0.3, -0.25, 0.45, 0] } },
  orbs: { id: 'orbs', kind: 'n', wind: 0.7, range: 12, minR: 3.4, dmg: 14, rec: 0.6, shots: 3, pose: { w: [-2.2, -0.7, -2.2, 0.7, -0.2, 0, 0], s: [-1.5, -0.2, -1.5, 0.2, 0.2, 0, 0] } },
  // training moves: slow, light, long recovery
  tClaw: { id: 'tClaw', kind: 'n', wind: 0.85, range: 2.4, dmg: 10, shape: 'cone', r: 2.6, arc: 1.5, rec: 1.3, step: 4, pose: { w: [-0.3, -0.2, -2.6, 0.9, -0.15, 0.75, -0.05], s: [-0.4, 0, -1.2, -0.3, 0.35, -0.6, -0.08] } },
  tLunge: { id: 'tLunge', kind: 'gold', wind: 1.4, range: 6, dmg: 12, shape: 'line', len: 5.6, w: 1.6, rec: 1.5, dash: 15, dashT: 0.3, pose: { w: [0.9, -0.4, 0.9, 0.4, 0.45, 0, -0.18], s: [-1.6, -0.2, -1.6, 0.2, 0.3, 0, -0.05] } },
  tOver: { id: 'tOver', kind: 'red', wind: 1.3, range: 2.8, dmg: 14, shape: 'circle', r: 1.7, off: 1.7, rec: 1.6, pose: { w: [-3.0, -0.2, -3.0, 0.2, -0.3, 0, 0], s: [-1.0, 0, -1.0, 0, 0.5, 0, -0.1] } },
  orbSlow: { id: 'orbSlow', kind: 'n', wind: 0.9, range: 30, dmg: 8, rec: 0.8, shots: 1, speed: 5.5, life: 4 },
  orbRed: { id: 'orbRed', kind: 'red', wind: 1.1, range: 30, dmg: 10, rec: 0.8, shots: 1, speed: 6, life: 4 },
  blink: { id: 'blink', kind: 'n', wind: 0.25, range: 3.4, rec: 0.3, blink: true, w: 6 },
};

// bosses: data + models in ./bosses/ (run by the boss runtime)
const H = { THREE, enemyMat, glowMat, kit, ico, cyl };
for (const D of [gatekeeper, witch, ravager, colossus, hound, bladewolf, titan, paladin, ronin, vanara, ascetic, sovereign]) {
  TYPES[D.id] = { name: D.name, accent: D.accent, hp: D.hp, speed: D.speed, r: D.r, xp: D.xp, mass: D.mass, keep: D.keep, boss: true, foe: D.foe, def: D,
    model: D.model ? a => D.model(a, H) : colossusModel };
}
TYPES.witchDecoy = { name: 'The Lantern Witch', accent: '#ffd27a', hp: 1, speed: 2.6, r: 0.6, xp: 0, mass: 1, ranged: true, keep: 8, foe: { poise: 1, noRoot: true }, moves: ['orbs', 'blink'],
  model: a => witch.model(a, H) };
// gold is a warm amber: a pale yellow reads as lime once it glows over green grass
const KIND_COL = { n: '#ff5a2a', gold: '#ff9a1e', red: '#ff1020' };
// one floor: things this close in height share a floor (hits, separation, targeting); a body part stands on its owner's floor
export const SAME = 1.7;
const floorOf = e => (e.part ? e.owner.y || 0 : e.y || 0);

export function createEnemies(G) {
  const { scene, fx } = G, list = [], shots = [], teles = [];
  const ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

  /* ---------------- telegraphs: the hit shape of an attack (circle / cone / line), and how it is shown
     Attacks are read from the body (wind-up poses, a glint, a red glow), so by default nothing is drawn: the object
     only carries the hit shape. Area attacks that land on you use a cue that belongs in the world:
       shadow  something falling or landing on you: a dark disc that grows and sharpens, dust just before
       embers  an eruption from the ground: cracks brightening, embers rising faster
       glyph   sorcery: a thin rune ring in the caster's colour
       water   a flood: bubbles and spray
     localStorage 'rw.zones' = '1' draws the old ground shapes instead (for testing). */
  const ZONES = (() => { try { return localStorage.getItem('rw.zones') === '1'; } catch (_) { return false; } })();
  function tele(x, z, o) {
    const fy = G.level.groundAt(x, z), g = new THREE.Group(); g.position.set(x, fy + 0.05, z); g.rotation.y = o.yaw || 0; scene.add(g);
    const red = new THREE.Color(o.col ?? '#ff2a14'), cue = ZONES ? 'zone' : o.cue || 'none';
    let rim = null, fill = null;
    if (cue !== 'zone') {
      const blend = cue === 'shadow' ? THREE.NormalBlending : THREE.AdditiveBlending;
      const map = cue === 'embers' ? DECALS.cracks : cue === 'glyph' ? DECALS.circle : cue === 'shadow' || cue === 'water' ? DECALS.pool : null;
      if (map) { fill = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map, color: cue === 'shadow' ? new THREE.Color('#000000') : cue === 'water' ? new THREE.Color('#4a9ad8').multiplyScalar(0.5) : red.clone().multiplyScalar(cue === 'glyph' ? 0.9 : 1.2), transparent: true, opacity: 0, depthWrite: false, blending: blend }));
        fill.renderOrder = 4; fill.scale.setScalar(o.r || 1); g.add(fill); }
      const T = { g, t: 0, dur: o.dur, o, fill, rim, x, z, y: fy, follow: o.follow, cue, fx: 0 };
      teles.push(T); return T;
    }
    const mat = (k, op) => new THREE.MeshBasicMaterial({ color: red.clone().multiplyScalar(k), transparent: true, opacity: op, depthWrite: false });   // normal blending: true colour over grass
    if (o.shape === 'cone') {
      const geo = new THREE.CircleGeometry(1, 32, Math.PI / 2 - o.arc / 2, o.arc).rotateX(-Math.PI / 2);
      rim = new THREE.Mesh(geo, mat(0.8, 0.22)); fill = new THREE.Mesh(geo, mat(1.1, 0.42));
      rim.scale.set(o.r, 1, -o.r); fill.scale.z = -o.r;
    } else if (o.shape === 'line') {
      const geo = new THREE.PlaneGeometry(o.w, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
      rim = new THREE.Mesh(geo, mat(0.8, 0.2)); fill = new THREE.Mesh(geo, mat(1.1, 0.42)); rim.scale.z = o.len;
    } else {
      rim = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: DECALS.tele, color: red.clone().multiplyScalar(1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: DECALS.pool, color: red.clone().multiplyScalar(1.2), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      rim.scale.setScalar(o.r);
    }
    rim.renderOrder = fill.renderOrder = 4; g.add(rim, fill);
    const T = { g, t: 0, dur: o.dur, o, fill, rim, x, z, y: fy, follow: o.follow, cue };
    teles.push(T); return T;
  }
  function updTeles(dt) {
    for (let i = teles.length - 1; i >= 0; i--) { const T = teles[i]; T.t += dt; const k = Math.min(1, T.t / T.dur), o = T.o;
      if (T.follow) { T.g.position.x = T.follow.x; T.g.position.z = T.follow.z; T.y = T.follow.y ?? T.y; T.g.position.y = T.y + 0.05; }
      if (T.cue === 'zone') { if (o.shape === 'cone') { T.fill.scale.set(o.r * k, 1, -o.r * k); } else if (o.shape === 'line') { T.fill.scale.z = o.len * k; } else T.fill.scale.setScalar(o.r * k);
        T.rim.material.opacity = (o.shape === 'circle' || !o.shape ? 1 : 0.28) * (0.7 + 0.3 * Math.sin(T.t * 20)); }
      else if (T.cue !== 'none' && !T.cancel) cueStep(T, k, dt);
      if (T.t >= T.dur + 0.05 || T.cancel) { scene.remove(T.g); T.g.traverse(c => { if (c.material) c.material.dispose(); if (c.geometry && c.geometry !== ringGeo) c.geometry.dispose(); }); teles.splice(i, 1); } }
  }
  // the in-world cues of area attacks (see tele)
  function cueStep(T, k, dt) {
    const o = T.o, r = o.r || 1, x = T.g.position.x, z = T.g.position.z, F = T.fill, rp = () => { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r; return [x + Math.cos(a) * d, z + Math.sin(a) * d]; };
    if (T.cue === 'shadow') {   // whatever is coming down: its shadow grows and darkens; dust lifts in the last moment
      F.scale.setScalar(r * (0.3 + 0.7 * k)); F.material.opacity = 0.12 + 0.6 * k * k;
      if (k > 0.75 && Math.random() < dt * 30) { const [px, pz] = rp(); fx.P.smoke(px, 0.05, pz, '#6a5e50', 1, { size: 0.5, life: 0.5, up: 0.3, sp: 0.4 }); }
    } else if (T.cue === 'embers') {   // cracks warm up; embers rise faster as it nears
      F.material.opacity = 0.05 + 0.75 * k * k * (0.85 + 0.15 * Math.sin(T.t * 30)); F.rotation.y = r;
      if (Math.random() < dt * (4 + 26 * k)) { const [px, pz] = rp(); fx.P.add({ x: px, y: 0.05, z: pz, vy: 1 + 2.5 * k, life: 0.6, size: 0.06, tile: 4, col: '#ffb060', k: 2.2, turb: 1 }); }
      if (k > 0.8 && Math.random() < dt * 12) { const [px, pz] = rp(); fx.P.smoke(px, 0.1, pz, '#3a3028', 1, { size: 0.5, life: 0.5 }); }
    } else if (T.cue === 'glyph') {   // a faint rune ring that turns and brightens; motes drift up from it
      F.material.opacity = 0.1 + 0.55 * k; F.rotation.y += dt * (0.4 + k);
      if (Math.random() < dt * (3 + 14 * k)) { const a = Math.random() * 6.28; fx.P.add({ x: x + Math.cos(a) * r * 0.9, y: 0.1, z: z + Math.sin(a) * r * 0.9, vy: 0.8 + k, life: 0.7, size: 0.05, tile: 4, col: '#' + new THREE.Color(o.col ?? '#ffd27a').getHexString(), k: 2.4 }); }
    } else if (T.cue === 'water') {   // the ground wells up: bubbles, then spray
      F.material.opacity = 0.1 + 0.35 * k;
      if (Math.random() < dt * (6 + 30 * k)) { const [px, pz] = rp(); fx.P.add({ x: px, y: 0.05, z: pz, vy: 0.5 + 2.5 * k * k, life: 0.4, size: 0.07, tile: 4, col: '#bfe4ff', k: 1.4 }); }
    }
  }
  function inShape(T, px, pz, pad = 0.4) {
    if (Math.abs(G.P.y - (T.y ?? 0)) > SAME) return false;   // a blow lands only on its own floor (a jump does not lift you out of it)
    const o = T.o, dx = px - T.g.position.x, dz = pz - T.g.position.z, d = Math.hypot(dx, dz);
    if (o.shape === 'cone') return d < o.r + pad && Math.abs(angDiff(Math.atan2(dx, dz), o.yaw)) < o.arc / 2 + 0.1;
    if (o.shape === 'line') { const fx_ = Math.sin(o.yaw), fz = Math.cos(o.yaw), along = dx * fx_ + dz * fz, across = Math.abs(dx * fz - dz * fx_); return along > -pad && along < o.len + pad && across < o.w / 2 + pad; }
    return d < o.r + pad;
  }

  /* ---------------- spawning */
  function spawn(type, x, z, o = {}) {
    const T = TYPES[type], M = T.model(o.accent || T.accent), tk = T.xp > 0 ? (T.boss ? G.tune.bossHp : G.tune.enemyHp) : 1;   // the Balance panel (not training foes)
    const e = { type, T, M, x, z, y: G.level.groundAt(x, z), yaw: o.yaw ?? Math.random() * 6.28, hp: T.hp * (o.hpK || 1) * tk, maxHp: T.hp * (o.hpK || 1) * tk, state: o.sleep ? 'sleep' : 'spawn', t: 0, cd: rnd(0.6, 1.4),
      kx: 0, kz: 0, flash: 0, dead: false, diss: 0, walk: Math.random() * 6, room: o.room, pack: o.pack, scale: o.scale || 1, elite: T.elite || o.elite, boss: T.boss, lastHit: -9, hitEl: 'phys', hurtT: 0,
      c: createFoe(T.foe), home: { x, z, yaw: o.yaw ?? 0 }, strafe: Math.random() < 0.5 ? 1 : -1, mv: null, tele: null, teles: [], immortal: o.immortal ?? T.immortal, script: o.script, si: 0 };
    M.g.position.set(x, e.y, z); M.g.scale.setScalar(e.scale); M.g.rotation.y = e.yaw; scene.add(M.g);
    if (o.drop) { e.state = 'spawn'; e.spawnT = 0.6; e.dropH = o.drop; e.dropV = 0; M.g.position.y = e.y + o.drop; }   // leaping down from a ledge above
    else if (e.state === 'spawn') { e.spawnT = 0.6; M.g.position.y = e.y - M.h * e.scale; fx.P.debris(x, 0.2, z, '#5a5046', 8, 3); fx.P.smoke(x, 0.2, z, '#2a2420', 4, { size: 0.7 }); }
    list.push(e); return e;
  }
  // back to the start (on the player's respawn): the living return home, full health, asleep
  function resetAll() {
    for (const T of teles) T.cancel = true; for (const s of shots) { s.done = true; s.light.release(0); } shots.length = 0; G.pickups && G.pickups.clear();
    for (const e of list) { if (e.dead || e.part) continue; e.hp = e.maxHp; e.c = createFoe(e.T.foe); e.x = e.home.x; e.z = e.home.z; e.yaw = e.home.yaw; e.state = 'sleep'; e.tele = null; e.teles = []; e.mv = null; e.kx = e.kz = 0; if (e.boss) e.intro = false; }
  }

  /* ---------------- hits: the combat rules + their feedback */
  const head = e => e.M.h * e.scale;
  function hit(e, h) {
    if (e.part) return hitPart(e, h);
    if (e.dead || e.state === 'spawn' && e.spawnT > 0.3) return null;
    const c = e.c, el = h.el || 'phys', fromX = h.fromX ?? G.P.x, fromZ = h.fromZ ?? G.P.z;
    const guardUp = e.T.foe.blockArc && e.state !== 'act' && e.state !== 'stagger' && e.state !== 'flinch';
    const front = !!guardUp && inFront(e.yaw, fromX - e.x, fromZ - e.z, e.T.foe.blockArc);
    const windGold = e.state === 'wind' && e.mv?.kind === 'gold';
    const crit = !h.riposte && (h.crit ?? Math.random() < 0.05);
    const wasStaggered = c.stagger > 0;
    const r = resolveHit(c, { ...h, el, front, windGold, amt: (h.amt || 0) * (crit ? 1.5 : 1) });
    if (e.T.def && e.T.def.onHit && e.T.def.onHit(e, { ...h, fromX, fromZ }, r) === 'kneel' && !(c.stagger > 0)) { c.stagger = 4; r.staggered = true; G.num(e.x, head(e) * 0.4, e.z, 'LEG BROKEN', { txt: true, col: '#ffd860' }); }
    e.hp -= r.dmg; e.flash = r.blocked ? 0.5 : 1; e.hitEl = el; e.hurtT = r.blocked ? 0.05 : 0.18; e.lastHit = G.time; G.lastTarget = e; G.lastTargetT = G.time;
    for (const m of e.M.mats) m.userData.u.uFlashCol.value.set(r.blocked ? '#ffd8a0' : el === 'phys' ? '#ffffff' : EL[el].col).multiplyScalar(el === 'phys' || r.blocked ? 1.2 : 2.2);
    if (e.state === 'sleep') wake(e);
    if (h.kb) { const dx = e.x - fromX, dz = e.z - fromZ, l = Math.hypot(dx, dz) || 1, m = h.kb / e.T.mass * (r.blocked ? 0.3 : 1); e.kx += dx / l * m; e.kz += dz / l * m; }
    const H = head(e);
    if (r.blocked) { G.num(e.x, H * 0.85, e.z, 'BLOCKED', { txt: true, col: '#d8c8a8', small: true }); sfx('hit', 60);
      const sx = e.x + Math.sin(e.yaw) * 0.7, sz = e.z + Math.cos(e.yaw) * 0.7; fx.P.sparks(sx, H * 0.5, sz, '#ffd8a0', 14, 6, { size: 0.05 }); fx.P.flash(sx, H * 0.5, sz, '#ffd8a0', 0.8, 0.12); }
    else G.num(h.numAt ? h.numAt.x : e.x, h.numAt ? h.numAt.y + 0.6 : H * 0.8 + 0.2, h.numAt ? h.numAt.z : e.z, r.dmg, { col: h.riposte ? '#ffd860' : EL[el].num, crit: crit || h.riposte });
    if (r.weak > 1 && !e.weakShown) { e.weakShown = true; G.num(e.x, H + 0.6, e.z, 'WEAK TO ' + EL[el].name.toUpperCase(), { txt: true, col: EL[el].num, small: true }); }
    if (r.weak && r.weak < 1 && !e.resShown) { e.resShown = true; G.num(e.x, H + 0.6, e.z, 'RESISTS ' + EL[el].name.toUpperCase(), { txt: true, col: '#a89a88', small: true }); }
    if (crit || h.riposte) fx.P.add({ x: e.x, y: H * 0.6, z: e.z, life: 0.18, size: 1.4, size1: 2.4, tile: 3, col: EL[el].col, k: 3, fadeIn: 0.01 });
    for (const s of r.procs) { G.num(e.x, H + 0.35, e.z, STATUS_NAME[s], { txt: true, col: EL[s].num }); sfx(s === 'fire' ? 'fireCast' : s === 'cold' ? 'ice' : 'zap', 80); }
    for (const id of r.combos) { comboFx(e, id); G.num(e.x, H + 0.9, e.z, COMBO[id].name, { txt: true, combo: true, col: COMBO[id].col }); }
    if (r.mana) G.addMana(r.mana);
    if (r.interrupted && (e.state === 'wind' || e.state === 'act' && e.mv?.dash)) { G.ev && G.ev('interrupt', { e });
      cancelWind(e); if (!r.staggered) { e.state = 'chase'; e.cd = 1.2; c.stun = Math.max(c.stun, 0.5); }
      G.num(e.x, H + 0.6, e.z, 'INTERRUPTED', { txt: true, col: '#ffd27a' }); sfx('crit', 60); fx.hitstop(0.06); fx.P.flash(e.x, H * 0.7, e.z, '#ffd27a', 1.6, 0.2); }
    if (!r.blocked && r.dmg > 0 && !r.staggered && !r.interrupted && !e.dead && e.hp > 0) flinch(e, h);
    if (r.staggered && !wasStaggered) { G.ev && G.ev('stagger', { e }); cancelWind(e); e.state = 'stagger'; e.t = 0; G.num(e.x, H + 1.0, e.z, 'STAGGERED', { txt: true, combo: true, col: '#ffd860' });
      fx.ring(e.x, e.z, { r: 2.6 * e.scale, col: '#ffd27a', k: 2.5, dur: 0.45 }); fx.hitstop(0.08); fx.shake(0.2); sfx('slam', 80); }
    if (r.stun && e.state === 'wind') cancelWind(e);
    if (e.B && e.B.tl && (c.stun > 0 || c.stagger > 0 || e.state !== 'wind' && e.state !== 'act')) BR.abort(e);   // a boss drops its move at once
    if (e.hp <= 0) kill(e);
    return r;
  }
  /* Flinch (souls-style hitstun): a clean hit makes a small foe reel, which cancels a normal windup.
     Bosses, still foes and elites hit by a light attack don't reel; nor does a foe in a red windup, or a gold one
     unless the hit is a heavy (Spark is the answer to gold). After three reels in a row a foe shrugs the next
     hit off and answers at once, so a combo can't lock it forever. */
  const FLINCH = { light: 0.38, heavy: 0.62, chain: 3, window: 2.5, armor: 1.4 };
  function flinch(e, h) {
    if (e.boss || e.T.still || e.T.boss || (e.elite && !h.heavy) || (e.armorT || 0) > 0 || e.state === 'stagger' || e.state === 'stun' || e.state === 'sleep' || e.state === 'spawn') return;
    const M = e.mv;
    if (e.state === 'wind' && M && (M.kind === 'red' || M.kind === 'gold' && !h.heavy)) return;
    if (e.state === 'act' && M && M.dash && e.t < M.dashT) return;
    if (G.time - (e.flT0 ?? -9) > FLINCH.window) { e.flT0 = G.time; e.flN = 0; }
    if (e.flN >= FLINCH.chain) {   // shrugs it off and answers
      e.flN = 0; e.flT0 = -9; e.armorT = FLINCH.armor; e.cd = Math.min(e.cd, 0.12); if (e.state === 'flinch') e.state = 'chase';
      fx.ring(e.x, e.z, { r: 1.5 * e.scale, col: e.T.accent, k: 2.2, dur: 0.3 }); fx.P.smoke(e.x, 0.3, e.z, '#3a3238', 4, { size: 0.6 }); return;
    }
    e.flN++;
    if (e.script && e.state === 'wind') e.si = Math.max(0, e.si - 1);   // a scripted trainee retries the move it lost
    cancelWind(e); e.state = 'flinch'; e.t = 0; e.flinchD = h.heavy ? FLINCH.heavy : FLINCH.light; e.hurtT = Math.max(e.hurtT, 0.3);
    G.ev && G.ev('flinch', { e });
  }
  // a glint on the weapon ~0.2 s before a blow lands: the moment to Ward (white / gold) or dash (red)
  function glint(e, kind) {
    const H = head(e), f = (e.T.r * 0.8 + 0.3) * e.scale, x = e.x + Math.sin(e.yaw) * f, z = e.z + Math.cos(e.yaw) * f, y = H * 0.78;
    const col = kind === 'red' ? '#ff5a3a' : kind === 'gold' ? '#ffd27a' : '#ffffff';
    const big = e.boss || e.elite, gk = big ? 0.75 : 0.45;   // a small star on the weapon, not a flare: the pose is the read, the glint only times it
    fx.P.add({ x, y, z, life: 0.2, size: 0.2 * gk, size1: 1.1 * gk * Math.sqrt(e.scale), tile: 3, col, k: big ? 2.8 : 1.8, fadeIn: 0.03, rot: Math.random() * 6 }); fx.P.flash(x, y, z, col, big ? 0.5 : 0.2, 0.12);
  }
  // attack turns: at most two melee foes (and two casters) wind up at once; the rest circle and wait
  const MAX_ATK = 2;
  function attackers(e) { let n = 0; for (const o of list) if (o !== e && !o.dead && !o.boss && !!o.T.ranged === !!e.T.ranged && (o.state === 'wind' || o.state === 'act')) n++; return n; }
  /* ---------------- boss body parts: proxy targets that pass their hits to the boss (bosses/parts.js) */
  let frameNo = 0;
  function spawnParts(o) {
    const D = o.T.def; o.B.parts = createParts(D.parts);
    for (const pd of D.parts) {
      const pe = { type: 'part', part: true, boss: true, owner: o, pid: pd.id, pd, x: o.x, z: o.z, y: 1, yaw: 0, hp: 1, maxHp: 1, state: 'part', dead: false, hidden: true, scale: 1,
        T: { name: o.T.name + ' · ' + (pd.label || pd.id), r: pd.r ?? 1, mass: 999, foe: { poise: 9999 } }, M: { h: 2, mats: [], g: new THREE.Group() }, c: createFoe({ poise: 9999, noRoot: true }), kx: 0, kz: 0 };
      list.push(pe);
    }
  }
  const tmpV = new THREE.Vector3();
  function updPart(pe) {
    const o = pe.owner, B = o.B, ps = B && B.parts && B.parts.find(p => p.id === pe.pid);
    if (o.dead || !ps || !list.includes(o)) { pe.dead = true; return; }
    const node = o.M.parts && o.M.parts[pe.pd.node || pe.pid];
    if (node) { node.getWorldPosition(tmpV); pe.x = tmpV.x; pe.y = tmpV.y; pe.z = tmpV.z; } else { pe.x = o.x; pe.z = o.z; }
    pe.hidden = ps.severed || o.state === 'sleep' || !o.intro || !!(pe.pd.exposed && !pe.pd.exposed(o));
    pe.state = o.state === 'stagger' && !pe.hidden && (pe.pd.ripostable ?? true) ? 'stagger' : 'part';
    if (ps.severed) pe.dead = true;
  }
  function hitPart(pe, h) {
    const o = pe.owner, B = o.B; if (o.dead || pe.hidden || pe.dead || !B || !B.parts) return null;
    const amt = h.amt || 0, el = h.el || 'phys';
    if (o._pf === frameNo && o._pa === amt && o._pe === el && !h.riposte) return null;   // one swing / one blast hits a boss once, however many parts it touches
    o._pf = frameNo; o._pa = amt; o._pe = el;
    const ps = B.parts.find(p => p.id === pe.pid), pd = pe.pd;
    if (pd.swordOk && h.sword && !pd.swordOk(o)) { if (G.time - (o._oor || -9) > 1.2) { o._oor = G.time; G.num(pe.x, pe.y + 0.5, pe.z, 'OUT OF REACH', { txt: true, col: '#a89a88', small: true }); } return null; }   // a part the sword can't reach (a rider)
    const r = hit(o, { ...h, amt: amt * ps.dmgK, poise: (h.poise ?? amt * 0.3) * (pd.ownerPoise ?? 0), kb: 0, numAt: pe, fromX: h.fromX ?? G.P.x, fromZ: h.fromZ ?? G.P.z });
    o.lastPart = pe; o.lastPartT = G.time;
    if (!r || r.blocked) return r;
    const b = partHit(ps, r.dmg / Math.max(0.01, ps.dmgK), (h.poise ?? amt * 0.3) * (h.sword ? 1.2 : 1));
    fx.P.sparks(pe.x, pe.y, pe.z, '#ffd8a0', 8, 4, { size: 0.05 });
    if (b.broke) {
      const txt = b.broke === 'sever' ? (ps.label + ' SEVERED').toUpperCase() : (ps.label + ' BROKEN').toUpperCase();
      G.num(pe.x, pe.y + 1.2, pe.z, txt, { txt: true, combo: true, col: '#ffd860' }); fx.P.flash(pe.x, pe.y, pe.z, '#ffd27a', 2.2, 0.25); fx.ring(pe.x, pe.z, { r: 2.4, col: '#ffd27a', k: 2.5, dur: 0.4 });
      fx.hitstop(0.1); fx.shake(0.3); sfx('slam', 80);
      if (b.broke === 'sever') { const node = o.M.parts && o.M.parts[pd.node || pd.id]; if (node) node.visible = false; fx.P.embers(pe.x, pe.y, pe.z, o.T.accent, 40, 4); pe.dead = true; if (G.lock === pe) G.lock = null; }
      o.T.def.onPartBreak && o.T.def.onPartBreak(o, ps.id, b.broke, BX);
      G.ev && G.ev('partBreak', { e: o, id: ps.id, kind: b.broke });
    }
    return r;
  }
  // older skill code and splash damage: a plain hit with derived poise
  function damage(e, amt, o = {}) { const r = hit(e, { amt, el: o.el, kb: o.kb, fromX: o.fromX, fromZ: o.fromZ, poise: o.poise ?? amt * 0.3, build: o.build ?? 0, crit: o.crit, noCombo: o.noCombo }); return r ? r.dmg : 0; }
  function comboFx(e, id) {
    const x = e.x, z = e.z, y = head(e) * 0.55;
    if (id === 'thaw') { fx.P.flash(x, y, z, '#ffb27a', 2.6, 0.3); fx.P.flash(x, y, z, '#bfe8ff', 1.6, 0.2); fx.P.smoke(x, 0.4, z, '#e8eef4', 12, { size: 1.0, sp: 2.4, up: 1.6, a: 0.45 });
      fx.P.sparks(x, y, z, '#ffd8b0', 20, 8, { size: 0.06 }); fx.P.sparks(x, y, z, '#bfe8ff', 14, 6, { size: 0.05 }); fx.ring(x, z, { r: 3.4, col: '#ffb27a', k: 2.6, dur: 0.4 });
      fx.light(x, 2, z, '#ffb27a', 30, 10, 0.4); fx.shake(0.25); fx.hitstop(0.08); sfx('shatter'); sfx('boom', 0); }
    if (id === 'flashfire') { const R = COMBO.flashfire.r; fx.P.flash(x, y, z, '#ffcf6a', 3, 0.3); fx.ring(x, z, { r: R * 1.5, col: '#ffcf6a', k: 3, dur: 0.45 });
      for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, sp = rnd(3, 9); fx.P.add({ x, y: 1, z, vx: Math.cos(a) * sp, vy: rnd(0.5, 4), vz: Math.sin(a) * sp, life: rnd(0.3, 0.6), size: rnd(0.4, 0.8), size1: 0.08, tile: 7, col: '#fff0b0', col1: '#ff4a10', k: 2.6, k1: 1, drag: 4 }); }
      fx.decal(x, z, 'scorch', { r: 2.4, a: 0.7, dur: 5 }); fx.light(x, 1.5, z, '#ffb050', 40, 12, 0.4); fx.shake(0.25); sfx('boom');
      for (const o of inRadius(x, z, R)) if (o !== e) hit(o, { amt: 12, el: 'fire', build: COMBO.flashfire.spread, poise: 10, kb: 4, fromX: x, fromZ: z, noCombo: true }); }
    if (id === 'discharge') { fx.P.flash(x, y, z, '#a8c8ff', 2.2, 0.25); fx.P.sparks(x, y, z, '#c8dcff', 30, 10, { size: 0.05 }); fx.ring(x, z, { r: 2.6, col: '#a8c8ff', k: 3, dur: 0.3 });
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; fx.beam(new THREE.Vector3(x, y, z), new THREE.Vector3(x + Math.cos(a) * 2, rnd(0.2, 2), z + Math.sin(a) * 2), { col: '#a8c8ff', w: 0.3, dur: 0.18 }); }
      fx.light(x, 2, z, '#a8c8ff', 26, 9, 0.3); sfx('thunder', 60); }
    if (id === 'shatter') { fx.P.flash(x, y, z, '#d8f2ff', 2.4, 0.25); fx.P.debris(x, y, z, '#d8f2ff', 22, 7); fx.P.sparks(x, y, z, '#bfe8ff', 24, 8, { size: 0.06 });
      fx.ring(x, z, { r: 3, col: '#bfe8ff', k: 2.6, dur: 0.35 }); fx.decal(x, z, 'frost', { r: 2.2, a: 0.8, dur: 4 }); fx.hitstop(0.1); fx.shake(0.3); sfx('shatter'); }
  }
  // Frost Bind: ice grips the feet (no walking, no turning). Returns the time held (0 if it floats).
  function root(e, t) {
    if (e.part) return e.hidden ? 0 : root(e.owner, t);
    if (e.dead) return 0; const r = rootFoe(e.c, t);
    if (!r) { G.num(e.x, head(e) + 0.4, e.z, 'CANNOT BE HELD', { txt: true, col: '#a8b8c8', small: true }); return 0; }
    const n = e.boss ? 9 : 6, rr = (e.T.r * e.scale) * 0.9 + 0.15;
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rnd(-0.2, 0.2); fx.spike(e.x + Math.cos(a) * rr, e.z + Math.sin(a) * rr, { s: 0.38 * Math.sqrt(e.scale * (e.boss ? 3 : 1)), hold: r, rise: 0.1, away: [Math.cos(a), Math.sin(a)] }); }
    fx.decal(e.x, e.z, 'frost', { r: rr * 2 + 0.8, a: 0.85, dur: r + 0.6 });
    G.num(e.x, head(e) + 0.6, e.z, 'ROOTED', { txt: true, col: '#bfe8ff' });
    if (e.state === 'sleep') wake(e);
    return r;
  }
  function wake(e) { if (e.state !== 'sleep') return; e.state = 'chase'; e.cd = rnd(0.5, 1.2);
    if (e.pack) for (const o of list) if (o !== e && o.pack === e.pack && o.state === 'sleep') { o.state = 'chase'; o.cd = rnd(0.8, 1.8); } }
  function kill(e) {
    if (e.immortal) { e.hp = e.maxHp; G.num(e.x, head(e) + 0.5, e.z, 'RESTORED', { txt: true, col: '#d8c89a', small: true }); return; }
    cancelWind(e); e.dead = true; e.state = 'dead'; e.t = 0; const c = EL[e.hitEl].col, h = head(e);
    for (const m of e.M.mats) m.userData.u.uEdgeCol.value.set(c).multiplyScalar(1.5);
    fx.P.sparks(e.x, h * 0.5, e.z, c, e.boss ? 80 : 18, e.boss ? 14 : 7, { size: 0.08, life: 1.2 });
    fx.P.embers(e.x, h * 0.5, e.z, c, e.boss ? 80 : 14, 3);
    fx.P.smoke(e.x, 0.3, e.z, '#1a1418', e.boss ? 16 : 4, { size: e.boss ? 2 : 0.8, a: 0.4 });
    sfx('enemyDie', 60);
    const dx = e.x - G.P.x, dz = e.z - G.P.z, l = Math.hypot(dx, dz) || 1; e.kx += dx / l * 5 / e.T.mass; e.kz += dz / l * 5 / e.T.mass;
    G.onKill(e);
    if (!e.boss && G.pickups) { const a = manaDrop(e.T.xp, Math.random()); if (a) G.pickups.mana(e.x, e.z, a); }
  }
  function cancelWind(e) { if (e.tele) { e.tele.cancel = true; e.tele = null; } if (e.teles && e.teles.length) { for (const T of e.teles) T.cancel = true; e.teles = []; } }

  /* ---------------- enemy projectiles (wisp orbs: a perfect Ward sends them back) */
  function shoot(x, y, z, dx, dz, o) {
    y += o.abs ? 0 : G.level.groundAt(x, z);   // y comes in as a height above the shooter's floor
    const s = { x, y, z, vx: dx * o.speed, vz: dz * o.speed, vy: 0, t: 0, life: o.life ?? 2.2, dmg: o.dmg, col: o.col, done: false, r: o.r ?? 0.45, src: o.src, friendly: false, red: !!o.red, near: 99,
      delay: o.delay || 0, speed: o.speed, aimed: o.aimed ?? (dx === 0 && dz === 0) };
    if (o.arrow) { s.core = fx.core(s, { col: o.col, k: 0.9, r: 0.07, hot: '#ffffff', hk: 1.4 }); s.trail = fx.trail(s, { col: o.col, w: 0.07, life: 0.12, k: 1.3, core: 0.9 }); s.light = fx.heldLight(o.col, 0.6, 2); s.arrow = true; }   // a thin bright streak
    else { s.core = fx.core(s, { col: o.col, k: 1.3, r: 0.22, hot: o.col, hk: 2.0 }); s.trail = fx.trail(s, { col: o.col, w: 0.28, life: 0.16, k: 1.0, core: 0.6 }); s.light = fx.heldLight(o.col, 2.2, 4); }
    if (!s.aimed && s.delay <= 0) aimY(s); shots.push(s); sfx(o.arrow ? 'swing' : 'spit', o.arrow ? 120 : undefined);
  }
  // a shot drops or climbs toward the knight's chest (archers on a wall, casters below a terrace)
  function aimY(s) { const P = G.P, d = Math.hypot(P.x - s.x, P.z - s.z), sp = Math.hypot(s.vx, s.vz) || 1, dy = P.y + 1.1 - s.y; s.vy = Math.abs(dy) < 0.6 ? 0 : dy / Math.max(0.15, d / sp); }
  const ry = s => s.y - G.level.groundAt(s.x, s.z);   // a shot's height above the floor under it (for effects)
  function updShots(dt) {
    const P = G.P;
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i];
      if (s.delay > 0) { s.delay -= dt; s.light.set(s.x, s.y + Math.sin(G.time * 8 + i) * 0.08, s.z); if (Math.random() < 0.4) fx.P.add({ x: s.x, y: s.y, z: s.z, abs: true, life: 0.3, size: 0.25, size1: 0.02, tile: 0, col: s.col, k: 2.5 });
        if (s.delay <= 0) { if (s.aimed) { const a = Math.atan2(P.x - s.x, P.z - s.z); s.vx = Math.sin(a) * s.speed; s.vz = Math.cos(a) * s.speed; sfx('spit', 40); } aimY(s); } continue; }
      s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt; s.light.set(s.x, s.y, s.z);
      if (Math.random() < 0.6) fx.P.add({ x: s.x, y: s.y, z: s.z, abs: true, vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), life: 0.35, size: 0.22, size1: 0.02, tile: 0, col: s.friendly ? '#ffe8b0' : s.col, k: 2.5 });
      const wall = G.level.solidAt(s.x, s.y, s.z); let end = wall || s.t > s.life;
      if (s.friendly) { const e = nearest(s.x, s.z, 0.5, null, s.y - 1); if (e) { hit(e, { amt: s.dmg * 2.5, el: 'phys', poise: 30, kb: 4, fromX: s.x - s.vx * 0.05, fromZ: s.z - s.vz * 0.05 }); end = true; } }
      else if ((s.near = Math.min(s.near, Math.hypot(s.x - P.x, s.z - P.z))) < s.r + 0.4 && !P.dead && s.y > P.y - 0.4 && s.y < P.y + 2.0) {
        const res = G.hurtPlayer(s.dmg, { x: s.x, z: s.z, shot: true, src: s.src, red: s.red }); if (!res && s.red && P.inv > 0) G.ev && G.ev('redDodged');
        if (res && res.reflect) { const sp = Math.hypot(s.vx, s.vz) * 1.4, tg = s.src && !s.src.dead ? s.src : nearest(s.x, s.z, 20); const a = tg ? Math.atan2(tg.x - s.x, tg.z - s.z) : Math.atan2(-s.vx, -s.vz);
          s.vx = Math.sin(a) * sp; s.vz = Math.cos(a) * sp; s.vy = tg ? ((tg.y || 0) + 1.2 - s.y) / Math.max(0.15, Math.hypot(tg.x - s.x, tg.z - s.z) / sp) : 0; s.friendly = true; s.t = 0; fx.P.flash(s.x, ry(s), s.z, '#ffe8b0', 1.4, 0.15); sfx('zap', 40); }
        else end = true; }
      if (end && s.red && !s.friendly && s.near >= s.r + 0.4 && s.near < 2.2) G.ev && G.ev('redDodged');
      if (end) { s.done = true; s.light.release(0.2); fx.P.flash(s.x, ry(s), s.z, s.col, 0.9); fx.P.sparks(s.x, ry(s), s.z, s.col, 12, 5, { size: 0.05 }); shots.splice(i, 1); } }
  }

  /* ---------------- AI */
  function face(e, a, dt, rate = 8) { e.yaw += angDiff(a, e.yaw) * (1 - Math.exp(-rate * dt)); }
  function pickMove(e, d) {
    if (e.script) { const M = MOVES[e.script[e.si % e.script.length]]; if (d > M.range + 0.2 || d < (M.minR || 0)) return null; e.si++; return M; }
    const c = []; let W = 0;
    for (const id of e.T.moves) { const M = MOVES[id]; if (M.noPick || d > M.range + 0.2 || d < (M.minR || 0)) continue; const w = M.w ?? 1; c.push([M, w]); W += w; }
    if (!c.length) return null; let r = Math.random() * W; for (const [M, w] of c) { if ((r -= w) <= 0) return M; } return c[0][0];
  }
  function startMove(e, M) {
    cancelWind(e); e.state = 'wind'; e.t = 0; e.mv = M; e.hitDone = false; e.dashHurt = false; e.dashRep = false; e.glint = false;
    e.windT = M.wind + (M.holdR ? Math.random() * M.holdR : 0);   // some moves hold at the top for a random moment: watch the body, don't count
    const col = KIND_COL[M.kind], f = [Math.sin(e.yaw), Math.cos(e.yaw)];
    if (M.shape === 'cone') e.tele = tele(e.x, e.z, { shape: 'cone', r: M.r, arc: M.arc, yaw: e.yaw, dur: M.wind, follow: e, col });
    if (M.shape === 'line') e.tele = tele(e.x, e.z, { shape: 'line', w: M.w, len: M.len, yaw: e.yaw, dur: M.wind, follow: e, col });
    if (M.shape === 'circle') e.tele = tele(e.x + f[0] * (M.off || 0), e.z + f[1] * (M.off || 0), { r: M.r, dur: M.wind, col });
    if (M.kind === 'red') { const H = head(e); fx.P.flash(e.x, H * 0.95, e.z, '#ff1a10', 1.8, 0.35); fx.P.add({ x: e.x, y: H * 0.95, z: e.z, life: 0.4, size: 1.2, size1: 2.6, tile: 3, col: '#ff2a10', k: 4, fadeIn: 0.02 }); sfx('redflare', 80); }
    if (M.kind === 'gold') sfx('goldwind', 80);
  }
  function step(e, dt) {
    const T = e.T, c = e.c, p = G.P, dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    e.t += dt;
    if (e.state === 'sleep') { if (d < (e.boss ? 18 : T.ranged ? 16 : 11) && !p.dead && (d < 4 && Math.abs(p.y - e.y) < SAME || G.level.los(e.x, e.y + 1.4, e.z, p.x, p.y + 1.4, p.z))) wake(e); return 0; }
    if (e.state === 'spawn' && e.dropH > 0) { e.dropV += 26 * dt; e.dropH = Math.max(0, e.dropH - e.dropV * dt); e.M.g.position.y = e.y + e.dropH;
      if (!e.dropH) { e.state = 'chase'; fx.P.debris(e.x, 0.1, e.z, '#5a5046', 8, 3); fx.ring(e.x, e.z, { r: 1.6, col: '#a89878', k: 1.2, dur: 0.3 }); sfx('land', 0); } return 0; }
    if (e.state === 'spawn') { e.spawnT -= dt; e.M.g.position.y = e.y - e.M.h * e.scale * Math.max(0, e.spawnT / 0.6); if (e.spawnT <= 0) { e.state = 'chase'; e.M.g.position.y = e.y; } return 0; }
    if (!canAct(c)) { if (e.state === 'wind' || e.state === 'act') cancelWind(e); const s = c.stagger > 0 ? 'stagger' : 'stun'; if (e.state !== s) e.t = 0; e.state = s; return 0; }
    if (e.state === 'stagger' || e.state === 'stun') { e.state = 'chase'; e.cd = 0.6; }
    if (e.armorT > 0) e.armorT -= dt;
    if (e.state === 'flinch') { if (e.t < e.flinchD) return 0; e.state = 'chase'; e.cd = Math.max(e.cd, rnd(0.35, 0.65)); }
    // casting close to a melee foe invites a punish
    e.cd -= dt * (p.casting && d < 5 && !T.ranged ? 2.5 : 1);
    if (e.boss) return e.T.def ? BR.step(e, dt, d, toP) : bossStep(e, dt, d, toP);
    const turn = canMove(c) ? 1 : 0;
    let mv = 0, strafe = 0;
    if (e.state === 'chase') {
      if (p.dead) return 0;
      face(e, toP, dt * turn * (T.still ? 0 : 1), 6);
      if (T.ranged) { if (d > T.keep + 2) mv = 1; else if (d < T.keep - 3) mv = -0.8; else strafe = e.strafe; }
      else if (d > T.keep + 0.3 + (e.waitT > 0 ? 1.4 : 0)) mv = 1; else if (e.waitT > 0 && d < T.keep + 1.0) { mv = -0.5; strafe = e.strafe * 0.6; } else if (e.cd > 0.35) strafe = e.strafe * 0.6;
      if (e.waitT > 0) e.waitT -= dt;
      if (Math.random() < dt * 0.35) e.strafe *= -1;
      if (e.cd <= 0 && !T.ranged && Math.abs(p.y - e.y) > SAME) e.cd = 0.4;
      if (e.cd <= 0 && T.ranged && !G.level.los(e.x, e.y + 1.5, e.z, p.x, p.y + 1.2, p.z)) { e.cd = 0.4; mv = d > 4 ? 1 : 0; strafe = e.strafe; }   // no line: move to find one
      if (e.cd <= 0) { if (!e.script && attackers(e) >= MAX_ATK) { e.cd = rnd(0.3, 0.7); e.waitT = 0.9; }
        else { const M = pickMove(e, d); if (M) startMove(e, M); else if (T.ranged && d > T.keep + 2) e.cd = 0.3; } }
    } else if (e.state === 'wind') {
      const M = e.mv;
      if (e.t < (e.windT ?? M.wind) - 0.2 || M.shots) face(e, toP, dt * turn, M.kind === 'red' ? 2 : 3.5);   // locked for the last moment before the hit
      if (e.tele && (M.shape === 'cone' || M.shape === 'line')) { e.tele.o.yaw = e.yaw; e.tele.g.rotation.y = e.yaw; }
      if (e.tele && M.shape === 'circle' && M.off && e.t < M.wind * 0.6) { e.tele.g.position.x = e.x + Math.sin(e.yaw) * M.off; e.tele.g.position.z = e.z + Math.cos(e.yaw) * M.off; }
      if (M.shots && Math.random() < 0.5) fx.P.gather(e.x + Math.sin(e.yaw) * 0.55, 1.55, e.z + Math.cos(e.yaw) * 0.55, T.accent, 0.9, 1);
      if (!e.glint && !M.shots && !M.blink && e.t >= (e.windT ?? M.wind) - 0.2) { e.glint = true; glint(e, M.kind); }
      if (e.t >= (e.windT ?? M.wind)) { e.state = 'act'; e.t = 0; actMove(e, d, toP); }
    } else if (e.state === 'act') {
      const M = e.mv;
      if (M.dash && e.t < M.dashT && canMove(c)) { const k = 1 - e.t / M.dashT; e.x += Math.sin(e.yaw) * M.dash * k * dt; e.z += Math.cos(e.yaw) * M.dash * k * dt; if (Math.random() < 0.7) fx.P.smoke(e.x, 0.1, e.z, '#6a6058', 1, { size: 0.5, life: 0.5 });
        if (!e.hitDone && Math.hypot(p.x - e.x, p.z - e.z) < T.r + 0.9) { e.hitDone = true; e.dashHurt = !!(G.hurtPlayer(M.dmg, { x: e.x, z: e.z, kb: 5, src: e }) || {}).hit; } }
      if (M.dash && e.t >= M.dashT && e.tele) { e.tele.cancel = true; e.tele = null; }
      if (M.step && e.t < 0.15 && canMove(c)) { e.x += Math.sin(e.yaw) * M.step * (1 - e.t / 0.15) * dt; e.z += Math.cos(e.yaw) * M.step * (1 - e.t / 0.15) * dt; }
      if (M.dash && e.t >= M.dashT && !e.dashRep) { e.dashRep = true; G.ev && G.ev('foeMove', { e, kind: M.kind, hit: !!e.dashHurt, near: true }); }
      if (e.t > M.rec) { const N = !e.script && M.chain && MOVES[M.chain]; if (N && Math.random() < M.chainP && d < N.range + 0.5) startMove(e, N); else { e.state = 'chase'; e.cd = rnd(1.0, 2.0) * (T.ranged ? 1.3 : 1); } }
    }
    if (!canMove(c)) { mv = 0; strafe = 0; }
    const sp = T.speed * speedK(c);
    if (mv) { e.x += Math.sin(e.yaw) * sp * mv * dt; e.z += Math.cos(e.yaw) * sp * mv * dt; }
    if (strafe) { const a = e.yaw + Math.PI / 2; e.x += Math.sin(a) * sp * 0.45 * strafe * dt; e.z += Math.cos(a) * sp * 0.45 * strafe * dt; }
    return mv || strafe * 0.6;
  }
  function actMove(e, d, toP) {
    const T = e.T, M = e.mv, p = G.P, src = e, red = M.kind === 'red';
    if (M.shots) { const sx = e.x + Math.sin(e.yaw) * 0.6, sz = e.z + Math.cos(e.yaw) * 0.6, sy = M.shots === 1 ? Math.min(1.5, e.M.h * 0.6) : 1.5;
      for (const off of M.shots === 1 ? [0] : [-0.2, 0, 0.2]) shoot(sx, sy, sz, Math.sin(toP + off), Math.cos(toP + off), { speed: M.speed || 9, life: M.life, dmg: M.dmg, col: red ? '#ff3a1a' : T.accent, src, red, arrow: M.arrow }); return; }
    if (M.blink) { for (let k = 0; k < 8; k++) { const a = toP + Math.PI + rnd(-1.2, 1.2), x = e.x + Math.sin(a) * 5.5, z = e.z + Math.cos(a) * 5.5; if (G.level.walkable(x, z, 0.6)) { fx.P.smoke(e.x, 0.8, e.z, '#2a2a3a', 6, { size: 0.7 }); fx.P.flash(e.x, 1.4, e.z, T.accent, 1.2, 0.2); e.x = x; e.z = z; fx.P.flash(x, 1.4, z, T.accent, 1.2, 0.2); sfx('blink', 60); break; } } return; }
    const T2 = e.tele, hp0 = p.hp;
    if (G.ev && !M.dash) queueMicrotask(() => G.ev('foeMove', { e, kind: M.kind, hit: p.hp < hp0, near: d < M.range + 1.5 }));
    if (M.shape === 'cone') { fx.slash(e.x, 1.0 * e.scale, e.z, { yaw: e.yaw, r: M.r, arc: M.arc + 0.1, col: red ? '#ff3a2a' : M.kind === 'gold' ? '#ffa030' : '#ff6a3a', k: 1.8, dur: 0.24, flip: Math.random() < 0.5 }); sfx('swing', 50);
      if (T2 && inShape(T2, p.x, p.z, 0.3)) G.hurtPlayer(M.dmg, { x: e.x, z: e.z, kb: M.kb ?? 2, red, src }); }
    if (M.shape === 'circle') { const cx = T2 ? T2.g.position.x : e.x, cz = T2 ? T2.g.position.z : e.z; slamFx(cx, cz, M.r, red ? '#ff2a1a' : T.accent);
      const inner = T2 && inShape(T2, p.x, p.z, 0.2); if (inner) G.hurtPlayer(M.dmg, { x: cx, z: cz, kb: M.kb ?? 4, red, src });
      if (M.wave) { fx.ring(cx, cz, { r: M.wave * 1.05, col: '#ffb070', k: 2.6, dur: 0.5, w: 0.08 }); const dd = Math.hypot(p.x - cx, p.z - cz); if (!inner && dd < M.wave) G.hurtPlayer(Math.round(M.dmg * 0.6), { x: cx, z: cz, kb: 5, ground: true, src }); } }
    if (M.shape === 'line' && !M.dash) { fx.slash(e.x, 1.2 * e.scale, e.z, { yaw: e.yaw, r: M.len * 0.6, arc: 0.7, col: '#ff3a2a', k: 2, dur: 0.25 }); sfx('swing', 50);
      if (T2 && inShape(T2, p.x, p.z, 0.2)) { G.hurtPlayer(M.dmg, { x: e.x, z: e.z, kb: M.kb ?? 6, red, src, grab: true }); fx.shake(0.35); } }
    if (e.tele && !M.dash) { e.tele.cancel = true; e.tele = null; }
  }
  function slamFx(x, z, r, c) {
    fx.ring(x, z, { r: r * 1.5, col: '#ffa060', k: 1.6, dur: 0.5, w: 0.12 }); fx.P.debris(x, 0.2, z, '#5a5046', 18, 7); fx.P.smoke(x, 0.2, z, '#3a3028', 8, { size: 1.1, sp: 2.5, up: 0.5 });
    fx.decal(x, z, 'cracks', { r: r * 1.2, add: true, col: c, k: 1.4, dur: 2.5 }); fx.decal(x, z, 'scorch', { r: r * 1.1, a: 0.5, dur: 5 });
    fx.shake(0.35); fx.ripple(x, 0, z, 0.02, 0.4, 0.2); sfx('slam', 80);
  }

  /* ---------------- the boss */
  function bossStep(e, dt, d, toP) {
    const T = e.T, p = G.P, hpK = e.hp / e.maxHp, rage = hpK < 0.5 ? 1.3 : 1, turn = canMove(e.c) ? 1 : 0;
    if (!e.intro) { e.intro = true; G.bossIntro(e); }
    if (hpK < 0.66 && !e.sum1 || hpK < 0.33 && !e.sum2) { if (hpK < 0.33) e.sum2 = true; e.sum1 = true; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28; const x = e.x + Math.cos(a) * 5, z = e.z + Math.sin(a) * 5; if (G.level.walkable(x, z, 0.5)) spawn('skitter', x, z, { room: e.room }); } G.num(e.x, 7, e.z, 'RISE!', { col: '#ffb070', txt: true }); sfx('roar'); fx.shake(0.4); }
    let mv = 0;
    if (e.state === 'chase') {
      face(e, toP, dt * turn, 2.5);
      if (d > 4) mv = 1;
      if (e.cd <= 0) {
        const moves = d < 6 ? ['slam', 'sweep', 'stomp', 'rain'] : ['slam', 'rain', 'rain', 'charge'];
        e.move = moves[Math.floor(Math.random() * moves.length)]; e.state = 'wind'; e.t = 0; e.teles = [];
        const kind = e.move === 'sweep' ? 'gold' : e.move === 'charge' ? 'red' : 'n', col = KIND_COL[kind];
        const W = T.wind / rage;
        if (e.move === 'slam') { const tx = p.x + (p.vx || 0) * 0.4, tz = p.z + (p.vz || 0) * 0.4; e.teles.push(tele(tx, tz, { r: 4.2, dur: W, col })); e.windT = W; }
        if (e.move === 'sweep') { e.teles.push(tele(e.x, e.z, { shape: 'cone', r: 8, arc: 2.3, yaw: toP, dur: W * 0.9, col })); e.windT = W * 0.9; e.yaw = toP; }
        if (e.move === 'stomp') { e.teles.push(tele(e.x, e.z, { r: 7.5, dur: W * 1.2, follow: e, col })); e.windT = W * 1.2; }
        if (e.move === 'rain') { const nR = rage > 1 ? 7 : 5; for (let i = 0; i < nR; i++) { const a = Math.random() * 6.28, rr = i === 0 ? 0 : rnd(1.5, 7); const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr; e.teles.push(tele(x, z, { r: 2.2, dur: W * 1.3 + i * 0.12, col })); } e.windT = W * 1.3 + nR * 0.12 + 0.1; }
        if (e.move === 'charge') { e.teles.push(tele(e.x, e.z, { shape: 'line', w: 4, len: Math.min(18, d + 3), yaw: toP, dur: W, col })); e.windT = W; e.yaw = toP; }
        e.mv = { id: e.move, kind, wind: e.windT };
        if (kind === 'red') { fx.P.flash(e.x, 5.4, e.z, '#ff1a10', 3, 0.4); sfx('redflare'); } else if (kind === 'gold') sfx('goldwind'); else sfx('roar', 600);
      }
    } else if (e.state === 'wind') {
      if (e.move === 'rain') { for (const T2 of e.teles) if (!T2.fired && T2.t >= T2.dur - 0.45) { T2.fired = true; meteorRock(T2); } }
      if (e.t >= e.windT) { e.state = 'act'; e.t = 0; bossAct(e); }
      if (e.move === 'slam' || e.move === 'stomp') e.raise = Math.min(1, e.t / e.windT);
    } else if (e.state === 'act') {
      e.raise = Math.max(0, (e.raise || 0) - dt * 4);
      if (e.move === 'charge' && e.t < 0.55 && turn) { const sp = 22 * (1 - e.t / 0.55); e.x += Math.sin(e.yaw) * sp * dt; e.z += Math.cos(e.yaw) * sp * dt; if (Math.random() < 0.8) fx.P.debris(e.x, 0.2, e.z, '#5a5046', 2, 3);
        if (!e.hitCharge && Math.hypot(p.x - e.x, p.z - e.z) < 2.8) { e.hitCharge = true; G.hurtPlayer(T.dmg, { x: e.x, z: e.z, kb: 10, red: true, src: e }); } }
      if (e.t > 1.2 / rage) { e.state = 'chase'; e.cd = rnd(1.0, 1.8) / rage; e.hitCharge = false; }
    }
    if (mv && turn) { const sp = T.speed * rage * speedK(e.c); e.x += Math.sin(e.yaw) * sp * dt; e.z += Math.cos(e.yaw) * sp * dt; }
    return mv;
  }
  function meteorRock(T2) {
    const x = T2.g.position.x, z = T2.g.position.z, r = { x: x + 3, y: 16, z: z + 3, done: false };
    fx.core(r, { col: '#ff6a20', r: 0.45, k: 1.6, hk: 2.2 }); fx.trail(r, { col: '#ff7a2a', w: 0.7, life: 0.25, k: 1.2 });
    fx.every(0.45, (dt, t) => { const k = t / 0.45; r.x = x + 3 * (1 - k); r.y = 16 * (1 - k * k) + 0.3; r.z = z + 3 * (1 - k); fx.P.fire(r.x, r.y, r.z, 0.7, { n: 2 });
      if (t + dt >= 0.45 && !r.done) { r.done = true; slamFx(x, z, 2.2, '#ff7a2a'); fx.P.flash(x, 0.6, z, '#ff8a3a', 1.2); fx.light(x, 1.5, z, '#ff7a2a', 12, 8, 0.35); const p = G.P; if (inShape(T2, p.x, p.z, 0.2)) G.hurtPlayer(22, { x, z, kb: 4 }); } });
  }
  function bossAct(e) {
    const p = G.P, T = e.T;
    if (e.move === 'slam') { const T2 = e.teles[0], x = T2.g.position.x, z = T2.g.position.z; slamFx(x, z, 4.2, T.accent); fx.ring(x, z, { r: 9, col: '#ff7a2a', k: 3, dur: 0.7 }); fx.light(x, 2, z, '#ff7a2a', 40, 14, 0.4); fx.shake(0.6); fx.ripple(x, 0, z, 0.05, 0.6, 0.3); if (inShape(T2, p.x, p.z, 0.2)) G.hurtPlayer(T.dmg, { x, z, kb: 8, src: e }); }
    if (e.move === 'sweep') { const T2 = e.teles[0]; fx.slash(e.x, 1.4, e.z, { yaw: T2.o.yaw, r: 8, arc: 2.4, col: '#ffa030', k: 2.2, dur: 0.35, inner: 0.25 }); fx.P.debris(e.x + Math.sin(T2.o.yaw) * 4, 0.3, e.z + Math.cos(T2.o.yaw) * 4, '#5a5046', 16, 6); sfx('swing'); fx.shake(0.35); if (inShape(T2, p.x, p.z, 0.2)) G.hurtPlayer(T.dmg * 0.8, { x: e.x, z: e.z, kb: 9, src: e }); }
    if (e.move === 'stomp') { slamFx(e.x, e.z, 7, T.accent); fx.ring(e.x, e.z, { r: 11, col: '#ffb070', k: 3, dur: 0.6 }); fx.shake(0.7); fx.ripple(e.x, 0, e.z, 0.06, 0.7, 0.4); if (Math.hypot(p.x - e.x, p.z - e.z) < 7.9) G.hurtPlayer(T.dmg * 0.9, { x: e.x, z: e.z, kb: 12, ground: true, src: e }); }
    if (e.move !== 'rain') { for (const T2 of e.teles) T2.cancel = true; } e.teles = [];
  }

  /* ---------------- per-frame */
  const tmpP = { x: 0, z: 0 }, GOLD = new THREE.Color('#ff8a10').multiplyScalar(1.5), RED = new THREE.Color('#ff1a10').multiplyScalar(2.4);
  function update(dt) {
    frameNo++; updTeles(dt); updShots(dt);
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i], M = e.M, c = e.c;
      if (e.part) { updPart(e); if (e.dead) list.splice(i, 1); continue; }
      if (e.dead) { e.t += dt; e.diss = Math.min(1, e.t / (e.boss ? 2.5 : 0.9)); for (const m of M.mats) m.userData.u.uDiss.value = e.diss;
        e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= Math.exp(-5 * dt); e.kz *= Math.exp(-5 * dt); M.g.position.set(e.x, M.g.position.y, e.z);
        M.body.rotation.x = Math.min(1.2, e.t * 3) * -0.6; if (Math.random() < (e.boss ? 1 : 0.5)) { const h = head(e); fx.P.add({ x: e.x + rnd(-0.4, 0.4) * e.scale, y: rnd(0.2, h), z: e.z + rnd(-0.4, 0.4) * e.scale, vy: rnd(0.5, 2), life: 0.9, size: 0.06, tile: 4, col: EL[e.hitEl].col, k: 4, turb: 4 }); }
        if (e.diss >= 1) { scene.remove(M.g); M.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); list.splice(i, 1); }
        continue; }
      // statuses: burn ticks, visuals
      const burn = e.state === 'sleep' ? 0 : tickFoe(c, dt);
      if (burn) { e.hp -= burn; e.hitEl = 'fire'; e.burnShow = (e.burnShow || 0) + burn; if ((e.burnT = (e.burnT || 0) - dt) <= 0) { e.burnT = 0.5; G.num(e.x, head(e) * 0.7, e.z, e.burnShow, { col: '#ff9a4a', small: true }); e.burnShow = 0; } if (e.hp <= 0) { kill(e); continue; } }
      if (c.burning > 0 && Math.random() < 0.5) fx.P.fire(e.x + rnd(-0.3, 0.3) * e.scale, rnd(0.3, M.h * 0.8) * e.scale, e.z + rnd(-0.3, 0.3) * e.scale, 0.45 * Math.sqrt(e.scale), { n: 1 });
      if (c.charged > 0 && Math.random() < 0.3) fx.P.add({ x: e.x + rnd(-0.4, 0.4), y: rnd(0.3, M.h) * e.scale, z: e.z + rnd(-0.4, 0.4), life: 0.12, size: 0.5, tile: 9, col: '#9ab8ff', k: 4, rot: Math.random() * 6 });
      if (c.frostbite > 0 && Math.random() < 0.3) fx.P.add({ x: e.x + rnd(-0.5, 0.5), y: rnd(0.2, M.h) * e.scale, z: e.z + rnd(-0.5, 0.5), vy: -0.3, life: 0.8, size: 0.07, tile: 10, col: '#cfefff', k: 2.5 });
      const frz = Math.max(c.rooted > 0 ? 0.75 : 0, c.frostbite > 0 ? 0.45 : 0); for (const m of M.mats) m.userData.u.uFreeze.value = frz;
      const mv = step(e, dt);
      // knockback, separation, walls
      e.x += e.kx * dt; e.z += e.kz * dt; const kd = Math.exp(-8 * dt); e.kx *= kd; e.kz *= kd;
      if (canMove(c) && !e.anchor) for (const o of list) { if (o === e || o.dead || o.part || Math.abs(floorOf(o) - e.y) > SAME) continue; const dx = e.x - o.x, dz = e.z - o.z, l = Math.hypot(dx, dz), m = (e.T.r + o.T.r) * 0.9; if (l < m && l > 1e-4) { const push = (m - l) * 0.5 * (o.T.mass / (e.T.mass + o.T.mass)) * 2; e.x += dx / l * push; e.z += dz / l * push; } }
      { const p = G.P, dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz), m = e.T.r + 0.4; if (l < m && l > 1e-4 && !p.ghost && Math.abs(p.y - e.y) < 1 && canMove(c) && !e.anchor) { e.x = p.x + dx / l * m; e.z = p.z + dz / l * m; } }
      if (!e.anchor) { tmpP.x = e.x; tmpP.z = e.z; G.level.push(tmpP, e.T.r * 0.8, e.y, true); e.x = tmpP.x; e.z = tmpP.z; e.y = G.level.groundAt(e.x, e.z); }
      // animate: hit flash, or the windup's gold / red glow
      e.flash = Math.max(0, e.flash - dt * 7); e.hurtT = Math.max(0, e.hurtT - dt);
      const kind = e.state === 'wind' && e.mv ? e.mv.kind : null;
      let glow = e.flash * e.flash;
      if (kind === 'gold' || kind === 'red') { const g = kind === 'gold' ? 0.035 : 0.05 + 0.3 * Math.exp(-e.t * 5) + (e.glint ? 0.2 * Math.exp(-Math.max(0, e.t - ((e.windT ?? e.mv.wind ?? 1) - 0.2)) * 8) : 0); /* red: a flash as it starts, again just before it lands */ if (e.flash < 0.15) { for (const m of M.mats) m.userData.u.uFlashCol.value.copy(kind === 'gold' ? GOLD : RED); glow = g; } }
      for (const m of M.mats) m.userData.u.uFlash.value = glow;
      const stag = e.state === 'stagger', stun = e.state === 'stun';
      e.walk += dt * (mv ? Math.abs(mv) * e.T.speed * 2.6 : 0) * (canMove(c) ? 1 : 0);
      const sw = Math.sin(e.walk) * (mv ? 0.6 : 0);
      M.legs.forEach((L, j) => { L.rotation.x = stag ? (j ? 1.2 : -0.4) : sw * (j % 2 ? 1 : -1); });
      const wind = e.mv?.wind || e.T.wind || 0.5, wk = e.state === 'wind' ? Math.min(1, e.t / wind) : 0, ak = e.state === 'act' ? Math.max(0, 1 - e.t / 0.3) : 0;
      // the move's pose: [arm0 x, arm0 z, arm1 x, arm1 z, lean, twist, crouch]. Ease into the wind-up (faster toward its
      // end, then held at the top), snap into the strike, ease back out
      const PZ = !e.boss && e.mv && e.mv.pose && (e.state === 'wind' || e.state === 'act') && !stag ? e.mv.pose : null, pc = e.pc || (e.pc = [0, 0, 0, 0, 0, 0, 0]);
      e.pw = (e.pw || 0) + ((PZ ? 1 : 0) - (e.pw || 0)) * Math.min(1, dt * (PZ ? 10 : 5));
      if (PZ) { const tg = e.state === 'wind' ? PZ.w : PZ.s || PZ.w, rate = e.state === 'wind' ? 3 + Math.min(1, e.t / Math.max(0.1, (e.windT ?? e.mv.wind ?? 0.5) * 0.75)) * 9 : e.t < 0.1 ? 34 : 8; for (let q = 0; q < 7; q++) pc[q] += (tg[q] - pc[q]) * Math.min(1, dt * rate); e.pArms = PZ.arms !== false; }
      const pw = e.pw, pa = pw * (e.pArms === false ? 0 : 1);
      if (M.arms && !e.boss && pa > 0.01) M.arms.forEach((A, j) => { const bx = stag ? 0.6 : -sw * 0.8 * (j ? 1 : -1); A.rotation.x = bx + (pc[j * 2] - bx) * pa; A.rotation.z = pc[j * 2 + 1] * pa; });
      else if (M.arms) M.arms.forEach((A, j) => { A.rotation.x = stag ? 0.6 : e.boss ? -(e.raise || 0) * 2.4 - wk * (e.move === 'sweep' ? 1.2 : 0) + ak * 1.3 : -sw * 0.8 * (j ? 1 : -1) - wk * 2.2 + ak * 1.8;
        if (e.boss && e.move === 'sweep') A.rotation.z = (j ? 1 : -1) * wk * 0.8; else if (!e.boss) A.rotation.z = 0; });
      if (M.shield && !stag && pa < 0.5) { const up = (e.state === 'chase' || e.state === 'sleep' || e.state === 'wind' && e.mv?.kind !== 'red') ? 1 : 0; M.arms[0].rotation.x = -1.15 * up - (e.mv?.id === 'bash' ? wk * 0.6 : 0); M.arms[0].rotation.z = 0.5 * up; }
      M.body.rotation.x = stag ? 0.55 : e.state === 'flinch' ? -0.42 * Math.sin(Math.min(1, e.t / e.flinchD) * Math.PI) - 0.1 : (e.hurtT > 0 ? -0.25 * e.hurtT / 0.18 : 0) + (e.boss ? wk * -0.15 + ak * 0.35 : 0) + (stun ? -0.2 : 0) + pc[4] * pw;
      if (!e.boss) { M.body.rotation.y = pc[5] * pw; M.body.position.y = pc[6] * pw; }
      if (stag && Math.random() < 0.4) { const a = G.time * 5 + Math.random(), H = head(e); fx.P.add({ x: e.x + Math.cos(a) * 0.5 * e.scale, y: H * 0.85, z: e.z + Math.sin(a) * 0.5 * e.scale, life: 0.4, size: 0.1, tile: 3, col: '#ffd860', k: 3 }); }
      const bob = M.float ? Math.sin(G.time * 2 + i) * 0.15 + 0.35 : stag ? -0.2 * e.scale * M.h * 0.15 : Math.abs(Math.sin(e.walk)) * 0.06 * (mv ? 1 : 0);
      if (e.state !== 'spawn') M.g.position.set(e.x, e.y + bob, e.z); else M.g.position.x = e.x, M.g.position.z = e.z;
      M.g.rotation.y = e.yaw;
      const sq = 1 + e.flash * 0.08; M.body.scale.set(sq, 2 - sq, sq);
      if (M.core) { const k = 0.7 + Math.sin(G.time * 4) * 0.3; M.core.scale.setScalar(k); }
      if (M.orb && e.state === 'wind') M.orb.scale.setScalar(1 + wk * 0.8);
      if (M.anim) M.anim(e, dt);
    }
  }
  const alive = () => list.filter(e => !e.dead);
  function nearest(x, z, maxD = 1e9, skip, y) { let best = null, bd = maxD; for (const e of list) { if (e.dead || e.hidden || e.untargetable || e.state === 'spawn' || skip && skip.has(e) || y != null && Math.abs(floorOf(e) - y) > SAME) continue; const d = Math.hypot(e.x - x, e.z - z) - e.T.r * e.scale; if (d < bd) { bd = d; best = e; } } return best; }
  function inRadius(x, z, r, y) { return list.filter(e => !e.dead && !e.hidden && !e.untargetable && e.state !== 'spawn' && (y == null || Math.abs(floorOf(e) - y) <= SAME) && Math.hypot(e.x - x, e.z - z) < r + e.T.r * e.scale); }
  function clear() { G.pickups && G.pickups.clear(); for (const e of list) scene.remove(e.M.g); list.length = 0; for (const T of teles) T.cancel = true; for (const s of shots) { s.done = true; s.light.release(0); } shots.length = 0; }
  const BX = { G, fx, tele, shoot, spawn, slamFx, face, KIND_COL, sfx, canMove, speedK, head, inShape, meteorRock, list, glint, spawnParts };
  const BR = createBossRuntime(BX); BX.rt = BR; H.fx = fx; H.G = G;
  return { list, spawn, hit, damage, root, update, alive, nearest, inRadius, wake, clear, tele, resetAll, head, shoot, BR };
}
