// Loot: gold that bursts out and gets pulled to you, health and mana globes, and items with a loot beam in their
// rarity colour (magic blue, rare yellow, legendary orange). Walking over an item picks it up and applies it at once.
import * as THREE from 'three';
import { DECALS } from '../vfx/textures.js';
import { sfx } from '../engine/audio.js';

const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
export const RARITY = { magic: { name: 'Magic', col: '#5a9aff' }, rare: { name: 'Rare', col: '#ffe04a' }, legendary: { name: 'Legendary', col: '#ff8a1a' } };
const BASES = ['Ring', 'Amulet', 'Gloves', 'Boots', 'Belt', 'Relic', 'Helm', 'Pauldrons'];
const PREFIX = ['Ashen', 'Gleaming', 'Hollow', 'Vigilant', 'Storm-touched', 'Frostbound', 'Cinder', 'Gilded', 'Old', 'Runed'];
const AFFIX = [
  { t: v => `+${v}% Fire Damage`, r: [10, 25], a: (S, v) => { S.el.fire += v / 100; } },
  { t: v => `+${v}% Cold Damage`, r: [10, 25], a: (S, v) => { S.el.cold += v / 100; } },
  { t: v => `+${v}% Lightning Damage`, r: [10, 25], a: (S, v) => { S.el.light += v / 100; } },
  { t: v => `+${v}% Void Damage`, r: [10, 25], a: (S, v) => { S.el.void += v / 100; } },
  { t: v => `+${v}% Holy Damage`, r: [10, 25], a: (S, v) => { S.el.holy += v / 100; } },
  { t: v => `+${v}% Physical Damage`, r: [10, 25], a: (S, v) => { S.el.phys += v / 100; } },
  { t: v => `+${v}% Damage`, r: [6, 14], a: (S, v) => { S.dmg += v / 100; } },
  { t: v => `+${v}% Critical Strike Chance`, r: [2, 6], a: (S, v) => { S.crit += v / 100; } },
  { t: v => `+${v} Maximum Health`, r: [20, 50], a: (S, v, P) => { P.maxHp += v; P.hp += v; } },
  { t: v => `+${v} Maximum Mana`, r: [10, 25], a: (S, v, P) => { P.maxMana += v; P.mana += v; } },
  { t: v => `+${v} Mana per Second`, r: [1, 3], a: (S, v) => { S.regen += v; } },
  { t: v => `+${v}% Cooldown Recovery`, r: [5, 12], a: (S, v) => { S.cdr += v / 100; } },
];
export const LEGENDS = {
  fireball3: { name: 'Trifold Ember', text: 'Fireball splits into three' },
  chain3: { name: 'Storm Lattice', text: 'Chain Lightning leaps 3 more times' },
  meteor3: { name: 'Skyfall Sigil', text: 'Meteor calls down two more rocks' },
  glacierNova: { name: 'Rimebound Edge', text: 'Glacier ends in a Frost Nova' },
  cycloneFire: { name: 'Cinder Whirl', text: 'Cyclone sheds fire and burns what it cuts' },
  riveWave: { name: 'Edge of Echoes', text: "Rive's third strike sends a travelling blade wave" },
};

export function rollItem(rarity, owned) {
  const n = rarity === 'magic' ? 1 + (Math.random() < 0.5 ? 1 : 0) : rarity === 'rare' ? 3 : 2, used = new Set(), mods = [];
  while (mods.length < n) { const i = Math.floor(Math.random() * AFFIX.length); if (used.has(i)) continue; used.add(i); const A = AFFIX[i], v = Math.round(rnd(A.r[0], A.r[1])); mods.push({ A, v, text: A.t(v) }); }
  let leg = null, name;
  if (rarity === 'legendary') { const free = Object.keys(LEGENDS).filter(k => !owned.has(k)); leg = pick(free.length ? free : Object.keys(LEGENDS)); name = LEGENDS[leg].name; }
  else name = (rarity === 'rare' ? pick(PREFIX) + ' ' : '') + pick(BASES);
  return { rarity, name, mods, leg };
}

export function createLoot(G) {
  const { scene, fx } = G, items = [], coins = [], globes = [];
  const coinGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.03, 8), coinMat = new THREE.MeshStandardMaterial({ color: '#ffcf4a', metalness: 1, roughness: 0.25, emissive: '#6a4a00', emissiveIntensity: 0.6 });
  const gemGeo = new THREE.OctahedronGeometry(0.28, 0), globeGeo = new THREE.IcosahedronGeometry(0.28, 1), poolGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const beamGeo = new THREE.CylinderGeometry(0.12, 0.25, 1, 10, 1, true).translate(0, 0.5, 0);

  function dropGold(x, z, n) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(coinGeo, coinMat); const a = Math.random() * 6.28, sp = rnd(1.5, 4.5); const c = { m, x, y: 1, z, vx: Math.cos(a) * sp, vy: rnd(4, 7), vz: Math.sin(a) * sp, t: 0, rot: rnd(-15, 15) }; m.position.set(x, 1, z); scene.add(m); coins.push(c); } }
  function dropGlobe(x, z, kind) {
    const col = kind === 'hp' ? '#ff3a3a' : '#4a8aff', g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const core = new THREE.Mesh(globeGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.2) })); core.position.y = 0.5; g.add(core);
    const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({ map: DECALS.pool, color: new THREE.Color(col).multiplyScalar(0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.y = 0.04; g.add(pool);
    const a = Math.random() * 6.28; globes.push({ g, core, kind, col, x, z, vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, t: 0 });
  }
  function dropItem(x, z, rarity) {
    const it = rollItem(rarity, G.stats.leg), col = RARITY[rarity].col, g = new THREE.Group(); const a = Math.random() * 6.28, d = rnd(0.8, 1.8); const tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d;
    g.position.set(x, 0, z); scene.add(g);
    const gem = new THREE.Mesh(gemGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.2, flatShading: true })); gem.scale.set(0.8, 1.3, 0.8); g.add(gem);
    const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(col).multiplyScalar(rarity === 'legendary' ? 3 : 2) }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uCol; uniform float uT; varying vec2 vUv; void main(){ float a = pow(1.0 - vUv.y, 1.5) * (0.6 + 0.4 * sin(vUv.y * 20.0 - uT * 6.0)); gl_FragColor = vec4(uCol, a * 0.7); }' }));
    beam.scale.set(1, rarity === 'legendary' ? 9 : rarity === 'rare' ? 6 : 4, 1); g.add(beam);
    const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({ map: DECALS.pool, color: new THREE.Color(col).multiplyScalar(0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.y = 0.04; pool.scale.setScalar(1.4); g.add(pool);
    items.push({ g, gem, beam, it, col, x, z, sx: x, sz: z, tx, tz, t: 0 });
    sfx(rarity === 'legendary' ? 'legend' : 'loot', 100);
    if (rarity !== 'magic') G.num(tx, 2, tz, RARITY[rarity].name.toUpperCase(), { col, txt: true });
  }
  function onKill(e) {
    const r = Math.random();
    dropGold(e.x, e.z, e.boss ? 40 : e.elite ? 10 : Math.random() < 0.6 ? 2 + Math.floor(Math.random() * 3) : 0);
    if (r < (e.boss ? 1 : 0.12)) dropGlobe(e.x, e.z, 'hp');
    if (Math.random() < (e.boss ? 1 : 0.08)) dropGlobe(e.x, e.z, 'mp');
    const ir = Math.random();
    if (e.boss) { dropItem(e.x, e.z, 'legendary'); dropItem(e.x, e.z, 'rare'); dropItem(e.x, e.z, 'rare'); }
    else if (e.elite) { dropItem(e.x, e.z, ir < 0.3 ? 'legendary' : ir < 0.75 ? 'rare' : 'magic'); }
    else if (ir < 0.07) dropItem(e.x, e.z, Math.random() < 0.08 ? 'legendary' : Math.random() < 0.35 ? 'rare' : 'magic');
  }
  function pickup(I) {
    const it = I.it; for (const m of it.mods) m.A.a(G.stats, m.v, G.P); if (it.leg) G.stats.leg.add(it.leg);
    const lines = it.mods.map(m => m.text); if (it.leg) lines.unshift('<i style="color:#ffb060">' + LEGENDS[it.leg].text + '</i>');
    G.hud.toast(it.name, lines.join('<br>'), I.col); fx.P.flash(I.x, 0.8, I.z, I.col, 1.4, 0.2); fx.P.sparks(I.x, 0.6, I.z, I.col, 16, 5, { size: 0.05 }); sfx('pickup');
    scene.remove(I.g); I.g.traverse(c => { if (c.material) c.material.dispose(); });
  }
  function update(dt) {
    const P = G.P;
    for (let i = coins.length - 1; i >= 0; i--) { const c = coins[i]; c.t += dt; const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz);
      if (c.t > 0.6 && d < 4.5) { const sp = 6 + (4.5 - d) * 6; c.x += dx / d * sp * dt; c.z += dz / d * sp * dt; c.y += (1 - c.y) * dt * 6; }
      else { c.vy -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < 0.05) { c.y = 0.05; c.vy = -c.vy * 0.35; c.vx *= 0.6; c.vz *= 0.6; } }
      c.m.position.set(c.x, c.y, c.z); c.m.rotation.x += c.rot * dt; c.m.rotation.z += c.rot * 0.7 * dt;
      if (c.t > 0.6 && d < 0.6) { G.gold += 1; sfx('coin', 25); fx.P.add({ x: c.x, y: 1, z: c.z, life: 0.25, size: 0.4, tile: 3, col: '#ffd84a', k: 2.5 }); scene.remove(c.m); coins.splice(i, 1); } }
    for (let i = globes.length - 1; i >= 0; i--) { const g = globes[i]; g.t += dt; const k = Math.exp(-4 * dt); g.vx *= k; g.vz *= k; g.x += g.vx * dt; g.z += g.vz * dt; g.g.position.set(g.x, 0, g.z); g.core.position.y = 0.5 + Math.sin(g.t * 4) * 0.12; g.core.scale.setScalar(1 + Math.sin(g.t * 8) * 0.08);
      if (Math.random() < 0.2) fx.P.add({ x: g.x, y: 0.5, z: g.z, vy: 0.8, life: 0.6, size: 0.05, tile: 4, col: g.col, k: 3, turb: 3 });
      if (g.t > 0.4 && Math.hypot(P.x - g.x, P.z - g.z) < 1.1) { if (g.kind === 'hp') G.heal(Math.round(P.maxHp * 0.25)); else { P.mana = Math.min(P.maxMana, P.mana + 40); G.num(P.x, 2.2, P.z, '+40', { col: '#7aa8ff' }); }
        fx.P.flash(g.x, 0.6, g.z, g.col, 1.3, 0.2); sfx('potion'); scene.remove(g.g); g.g.traverse(c => { if (c.material) c.material.dispose(); }); globes.splice(i, 1); }
      if (g.t > 45) { scene.remove(g.g); globes.splice(i, 1); } }
    for (let i = items.length - 1; i >= 0; i--) { const I = items[i]; I.t += dt; const k = Math.min(1, I.t / 0.55);
      I.x = I.sx + (I.tx - I.sx) * k; I.z = I.sz + (I.tz - I.sz) * k; I.g.position.set(I.x, 0, I.z); I.gem.position.y = k < 1 ? 0.3 + Math.sin(k * Math.PI) * 2.2 : 0.55 + Math.sin(I.t * 2.5) * 0.08; I.gem.rotation.y += dt * 2; I.beam.material.uniforms.uT.value = I.t;
      if (k >= 1 && Math.random() < (I.it.rarity === 'legendary' ? 0.6 : 0.2)) fx.P.add({ x: I.x + rnd(-0.3, 0.3), y: 0.2, z: I.z + rnd(-0.3, 0.3), vy: rnd(1, 3), life: 1, size: 0.05, tile: 4, col: I.col, k: 3, turb: 2 });
      if (I.t > 0.8 && Math.hypot(P.x - I.x, P.z - I.z) < 1.0) { pickup(I); items.splice(i, 1); } }
  }
  return { onKill, update, dropItem, dropGlobe };
}
