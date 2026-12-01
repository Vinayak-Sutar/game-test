// Elements in the world. Arrows carry an element; where they land or what they hit decides what happens.
//  Ember  — ignites grass. Fire spreads cell to cell (downwind faster), scorches the ground, burns anything standing in it.
//           Burning enemies set the grass they run through alight. Ember on ice melts it (steam); into a spore cloud = Toxic Blast.
//  Frost  — freezes water into a walkable ice floe (melts after a while); puts out fires (steam).
//  Spore  — leaves a poison cloud that poisons enemies inside; fire touching it detonates it (Toxic Blast).
//  Glow   — plants a light orb: lights the dark and marks ("lit") nearby enemies; Ember on lit enemies = Flare.
// Enemy statuses + reactions come from logic/elements.js.
import * as THREE from 'three';
import { FIRE, FROST, SPORE, GLOW, REACTIONS, newStatus, applyElement, physicalHit, tickStatus, canAct, moveMul } from '../logic/elements.js';
import { sfx } from '../core/audio.js';
import { M } from '../logic/chemistry.js';

export function createElemental(G) {
  const { scene, world, particles } = G, N = world.N;
  // --- fire: cells, spread and burn-out live in the chemistry engine (logic/chemistry.js via G.chem) ---
  const chem = G.chem, burnt = new Set();
  const ignite = (i, j) => (i >= 0 && j >= 0 && i < N && j < N ? chem.ignite(j * N + i) : false);
  const igniteAround = (x, z, r) => chem.apply(x, z, FIRE, r).events.ignite || 0;
  function extinguish(x, z, r) { let n = 0; for (const k of [...chem.burning]) { const i = k % N, j = (k / N) | 0; if ((i + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2 < r * r) { chem.extinguish(k); n++; } } if (n) steamPuff(x, z, Math.min(1.5, 0.4 + n * 0.1)); return n; }
  chem.on(e => { if (e.type === 'burnout' && e.from === M.GRASS) { burnt.add(e.k); scorch(e.k); } });
  // scorch: darken the terrain faces of a cell and hide its grass
  function scorch(k) {
    const T = G.terrain; if (!T) return; const col = T.geometry.attributes.color, base = k * 6;
    for (let v = 0; v < 6; v++) { const o = (base + v) * 3; col.array[o] = col.array[o] * 0.28 + 0.03; col.array[o + 1] *= 0.22; col.array[o + 2] *= 0.2; }
    col.needsUpdate = true;
    if (G.grass) { const i = k % N, j = (k / N) | 0, m4 = new THREE.Matrix4().makeScale(0, 0, 0); for (const im of G.grass.children) { const o = im.userData.o; if (!o || i < o[0] - 1 || j < o[1] - 1 || i > o[0] + 17 || j > o[1] + 17) continue; const pts = im.userData.pts; let ch = false; for (let n = 0; n < pts.length; n += 2) if (pts[n] >= i && pts[n] < i + 1 && pts[n + 1] >= j && pts[n + 1] < j + 1) { im.setMatrixAt(n / 2, m4); ch = true; } if (ch) im.instanceMatrix.needsUpdate = true; } }
  }
  if (G.terrain) hookRecolor();
  function hookRecolor() { const T = G.terrain, orig = T.userData.recolor; if (T.userData.hooked) return; T.userData.hooked = true; T.userData.recolor = pal => { orig(pal); for (const k of burnt) scorch(k); }; }

  // --- ice floes, spore clouds, glow orbs ---
  const floes = [], clouds = [], orbs = [];
  const iceMat = new THREE.MeshStandardMaterial({ color: '#a9cfe2', roughness: 0.5, metalness: 0, emissive: '#2a6a90', emissiveIntensity: 0.12, transparent: true, opacity: 0.9, flatShading: true });
  function freeze(x, z, w) {
    const r = 2.7, level = w.level + 0.02;
    const geo = new THREE.CircleGeometry(r, 11); const p = geo.attributes.position; for (let i = 1; i < p.count; i++) { const k = 0.82 + Math.random() * 0.3; p.setXY(i, p.getX(i) * k, p.getY(i) * k); } geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, iceMat.clone()); m.position.set(x, level, z); m.receiveShadow = true; m.renderOrder = 3; scene.add(m);
    const d = { x, z, r: r * 0.85, level, t: 22, m }; floes.push(d); world.ice.push(d);   // t matches the engine's ice timer
    particles.burst(x, level + 0.2, z, 22, ['#ffffff', '#bfeaff', '#8fd8ff'], { s1: 4, up: 2, size: 0.08, g: 6 }); sfx('perfect');
  }
  function melt(d, steamy) { scene.remove(d.m); floes.splice(floes.indexOf(d), 1); const i = world.ice.indexOf(d); if (i >= 0) world.ice.splice(i, 1); if (steamy) steamPuff(d.x, d.z, 1.4); else particles.puff(d.x, d.level, d.z, 8, '#cfefff', { s: 1.2 }); }
  function cloud(x, z) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fbf4a', transparent: true, opacity: 0.18, depthWrite: false }));
    disc.position.set(x, world.heightAt(x, z) + 0.06, z); disc.renderOrder = 2; scene.add(disc);
    clouds.push({ x, z, r: 2.3, t: 6, disc, tick: 0 });
  }
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.3, 'rgba(255,230,140,.6)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  function orb(x, z) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(1.6);
    const y = world.heightAt(x, z) + 1.1; s.position.set(x, y, z); scene.add(s); orbs.push({ x, y, z, t: 8, s });
  }
  function steamPuff(x, z, k = 1) { const y = world.heightAt(x, z); for (let i = 0; i < 16 * k; i++) particles.dust.spawn({ x: x + (Math.random() - 0.5) * 1.5 * k, y: y + 0.3, z: z + (Math.random() - 0.5) * 1.5 * k, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, g: -0.5, drag: 1.5, life: 1.2, size: 0.7, grow: 2, a: 0.45, col: new THREE.Color('#eef6ff') }); sfx('whoosh'); }

  // --- reactions (AoE) ---
  function react(name, x, y, z) {
    const R = REACTIONS[name];
    G.num(x, y + 2.2, z, R.name, true, R.col);
    if (name === 'freeze') { particles.burst(x, y + 1, z, 14, ['#ffffff', '#bfeaff'], { s1: 3, size: 0.07 }); sfx('perfect'); return; }
    G.shake(0.35); G.hitstop(0.06); G.flash(x, y + 1, z, R.col, name === 'flare' ? 30 : 14, 0.45); sfx('hit', true);
    G.fx.slash(x, y + 0.6, z, 0, 0, Math.PI * 2, 0.2, R.r, R.col, 0.28, 0);
    if (name === 'steam') steamPuff(x, z, 1.4);
    if (name === 'toxic') { particles.burst(x, y + 1, z, 34, ['#b6f26b', '#6fbf3a', '#eaffc0'], { s1: 8, up: 3, size: 0.12 }); particles.puff(x, y, z, 14, '#7fbf4a', { s: 3 }); }
    if (name === 'shatter') particles.burst(x, y + 1, z, 30, ['#ffffff', '#bfeaff', '#8fd8ff'], { s1: 8, up: 3, g: 12, size: 0.09 });
    if (name === 'flare') particles.burst(x, y + 1.2, z, 30, ['#fff6c0', '#ffe27a', '#ffffff'], { s1: 7, up: 2, g: 1, size: 0.1 });
    for (const e of G.enemies.list) { if (e.dead) continue; const dx = e.x - x, dz = e.z - z; if (dx * dx + dz * dz < R.r * R.r) { if (R.stun) e.es.stun = R.stun; G.enemies.hit(e, R.dmg, dx || 0.01, dz, R.knock, { reaction: name }); } }
    for (const t of G.bosses.targets()) { const dx = t.x - x, dz = t.z - z; if (Math.hypot(dx, dz) - t.r < R.r) t.hit(R.dmg, dx || 0.01, dz, R.knock, { reaction: name }); }
    for (const d of G.dummies) { const dx = d.x - x, dz = d.z - z; if (dx * dx + dz * dz < R.r * R.r) { d.wobV += 6; d.flash = 1; G.num(d.x, d.y + 1.8, d.z, R.dmg, true, R.col); } }
    if (name === 'toxic' || name === 'flare') igniteAround(x, z, 1.2);
  }

  // --- hooks ---
  function onEnemyHit(e, meta) {
    if (!meta || meta.reaction) return;
    e.es = e.es || newStatus();
    const y = e.y + (e.type === 'mite' ? 1.5 : 0.6);
    // physical: sword, or a non-fire, non-frost arrow, shatters a frozen target
    if ((meta.melee || (meta.el != null && meta.el !== FIRE && meta.el !== FROST)) && e.es.frozen > 0) { physicalHit(e.es); react('shatter', e.x, y, e.z); return; }
    if (meta.el == null) return;
    const r = applyElement(e.es, meta.el);
    if (r) react(r, e.x, y, e.z);
  }
  function arrowLand(x, z, el, col) {
    const w = world.waterAt(x, z), floe = world.onIce(x, z), y = world.heightAt(x, z), CW = G.chemWorld;
    if (el === FIRE) {
      if (floe && !floe.raft) { melt(floe, true); chem.apply(x, z, FIRE, 2.2); return; }
      const c = clouds.find(c => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r); if (c) { detonate(c); return; }
      const n0 = chem.burning.size; CW.hitPoint(x, z, FIRE, col); if (chem.burning.size > n0) sfx('thunk');
    } else if (el === FROST) {
      if (w) freeze(x, z, w);
      CW.hitPoint(x, z, FROST, col);
      particles.burst(x, y + 0.2, z, 10, ['#ffffff', '#bfeaff'], { s1: 2, up: 1, size: 0.06 });
    } else if (el === SPORE) {
      if (!w) cloud(x, z);
      CW.hitPoint(x, z, SPORE, col);
      if (!w && chem.burningNear(x, z, 2)) detonate(clouds[clouds.length - 1]);
    } else if (el === GLOW) { orb(x, z); CW.hitPoint(x, z, GLOW, col); }
  }
  // a thrown pot: the element over a radius — the world (like an arrow, but wide) and every foe inside it
  function areaElement(x, z, el, r, opts = {}) {
    const w = world.waterAt(x, z), y = world.heightAt(x, z);
    if (el === FIRE) { const c = clouds.find(c => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + r) ** 2); if (c) detonate(c); const f = world.onIce(x, z); if (f && !f.raft) melt(f, true); }
    if (el === FROST && w) freeze(x, z, w);
    if (el === SPORE && !w) cloud(x, z);
    if (el === GLOW) { orb(x, z); if (opts.long) orbs[orbs.length - 1].t = 22; }
    G.chemWorld.hitPoint(x, z, el, null); chem.apply(x, z, el, r);
    if (el === FIRE) G.bosses.arrowNear(x, y + 0.8, z, 0);
    for (const e of G.enemies.list) { if (e.dead) continue; const dx = e.x - x, dz = e.z - z; if (dx * dx + dz * dz < r * r) { e.es = e.es || newStatus(); const rr = applyElement(e.es, el); if (rr) react(rr, e.x, e.y + 0.6, e.z); G.enemies.hit(e, 6, dx || 0.01, dz, 2, { el }); } }
    for (const t of G.bosses.targets()) { const dx = t.x - x, dz = t.z - z; if (Math.hypot(dx, dz) - t.r < r) t.hit(8, dx || 0.01, dz, 2, { el }); }
    const col = ['#ff7a3a', '#8fd8ff', '#9be36b', '#ffe27a'][el];
    particles.burst(x, y + 0.4, z, 28, [col, '#ffffff'], { s1: 5, up: 3, size: 0.1, l1: 0.7 }); G.fx.slash(x, y + 0.3, z, 0, 0, Math.PI * 2, 0.2, r, col, 0.3, 0); sfx('hit');
  }
  function detonate(c) { clouds.splice(clouds.indexOf(c), 1); scene.remove(c.disc); react('toxic', c.x, world.heightAt(c.x, c.z), c.z); }
  function groundBlast(x, z, r) { extinguish(x, z, r); }

  // --- per-frame ---
  let spreadT = 0, hurtT = 0;
  const lights = [];
  function update(dt, P) {
    lights.length = 0;
    // flames over burning cells (taller over brambles, wood and sap)
    const wx = G.wind.x, wz = G.wind.y;
    for (const k of chem.burning) {
      const i = k % N, j = (k / N) | 0, x = i + 0.5, z = j + 0.5, m = chem.mat[k], big = m === M.BRAMBLE || m === M.WOOD ? 1.8 : m === M.SAP ? 1.3 : 1;
      if (Math.random() < dt * 11 * big) { const y = world.heightAt(x, z), hot = Math.random() < 0.35; particles.add.spawn({ x: x + (Math.random() - 0.5) * 0.8, y: y + 0.15 + (big > 1 ? Math.random() * 0.6 : 0), z: z + (Math.random() - 0.5) * 0.8, vx: wx * 0.6, vz: wz * 0.6, vy: 1.4 + Math.random() * 1.2 * big, g: -0.4, drag: 1.2, life: 0.5 + Math.random() * 0.4, size: (0.16 + Math.random() * 0.12) * (big > 1 ? 1.3 : 1), col: new THREE.Color(hot ? '#ffd27a' : '#ff6a1a') }); }
    }
    const burning = chem.burning;
    // a light or two where the fire is
    if (burning.size) { let sx = 0, sz = 0, n = 0; for (const k of burning) { if (n > 40) break; sx += (k % N) + 0.5; sz += ((k / N) | 0) + 0.5; n++; } lights.push({ x: sx / n, y: world.heightAt(sx / n, sz / n) + 1.2, z: sz / n, col: '#ff7a2a', i: Math.min(40, 10 + burning.size * 1.5), d: 16 }); }
    const onFire = (x, z) => chem.isBurning(x, z);
    // player in fire
    hurtT -= dt; if (hurtT <= 0) { hurtT = 0.5; if (!P.air && onFire(P.x, P.z)) G.hurtPlayer(5, P.x - 0.1, P.z, 'ground'); }
    // enemies: statuses, fire under foot, burning enemies spread fire
    for (const e of G.enemies.list) {
      if (e.dead) continue; e.es = e.es || newStatus();
      const dot = tickStatus(e.es, dt); if (dot > 0) G.enemies.hit(e, dot, 0, 0, 0, { reaction: 'dot', dot: true });
      if (e.type !== 'mite' && onFire(e.x, e.z) && e.es.burn < 0.5) { const r = applyElement(e.es, FIRE); if (r) react(r, e.x, e.y + 0.6, e.z); }
      if (e.es.burn > 0 && e.type !== 'mite') ignite(Math.floor(e.x), Math.floor(e.z));
      const y = e.y + (e.type === 'mite' ? 1.5 : 0.8);
      if (e.es.burn > 0 && Math.random() < dt * 12) particles.add.spawn({ x: e.x + (Math.random() - 0.5) * 0.5, y: y + Math.random() * 0.6, z: e.z + (Math.random() - 0.5) * 0.5, vy: 1.4, g: -0.5, life: 0.5, size: 0.14, col: new THREE.Color('#ff7a2a') });
      if (e.es.pstack > 0 && Math.random() < dt * 6) particles.dust.spawn({ x: e.x, y: y + 0.5, z: e.z, vy: 0.6, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, drag: 1, life: 0.8, size: 0.2, grow: 1, a: 0.5, col: new THREE.Color('#8fd04a') });
    }
    // spore clouds: poison inside, fire detonates
    for (let c = clouds.length - 1; c >= 0; c--) {
      const C = clouds[c]; C.t -= dt; C.tick -= dt; C.disc.material.opacity = 0.18 * Math.min(1, C.t);
      if (Math.random() < dt * 14) particles.dust.spawn({ x: C.x + (Math.random() - 0.5) * C.r * 1.6, y: world.heightAt(C.x, C.z) + 0.2 + Math.random() * 0.8, z: C.z + (Math.random() - 0.5) * C.r * 1.6, vy: 0.2, drag: 0.6, life: 1.4, size: 0.5, grow: 1.5, a: 0.3, col: new THREE.Color('#8fd04a') });
      if (C.tick <= 0) { C.tick = 0.6; for (const e of G.enemies.list) if (!e.dead && (e.x - C.x) ** 2 + (e.z - C.z) ** 2 < C.r * C.r) { const r = applyElement(e.es, SPORE); if (r) react(r, e.x, e.y + 0.6, e.z); } }
      const hot = chem.burningNear(C.x, C.z, C.r) || G.enemies.list.some(e => !e.dead && e.es && e.es.burn > 0 && (e.x - C.x) ** 2 + (e.z - C.z) ** 2 < C.r * C.r);
      if (hot) { detonate(C); continue; }
      if (C.t <= 0) { scene.remove(C.disc); clouds.splice(c, 1); }
    }
    // ice floes melt; standing fire next to them melts faster
    for (let f = floes.length - 1; f >= 0; f--) { const d = floes[f]; d.t -= dt; if (d.t < 2) { d.m.scale.setScalar(Math.max(0.05, d.t / 2)); d.m.material.opacity = 0.92 * d.t / 2; d.r = 2.3 * d.t / 2; } if (d.t <= 0) melt(d, false); }
    // glow orbs: light + mark enemies
    for (let o = orbs.length - 1; o >= 0; o--) { const b = orbs[o]; b.t -= dt; b.s.position.y = b.y + Math.sin(performance.now() * 0.003 + b.x) * 0.12; b.s.material.opacity = Math.min(1, b.t); lights.push({ x: b.x, y: b.y, z: b.z, col: '#ffe8a8', i: 24 * Math.min(1, b.t), d: 12 });
      for (const e of G.enemies.list) if (!e.dead && (e.x - b.x) ** 2 + (e.z - b.z) ** 2 < 16) e.es.lit = Math.max(e.es.lit, 0.5);
      if (b.t <= 0) { scene.remove(b.s); orbs.splice(o, 1); } }
  }
  function reset() { if (G.chemWorld) G.chemWorld.reset(); for (const d of [...floes]) melt(d, false); for (const c of clouds) scene.remove(c.disc); clouds.length = 0; for (const b of orbs) scene.remove(b.s); orbs.length = 0; }
  return { update, onEnemyHit, arrowLand, areaElement, groundBlast, reset, lights, hookRecolor, canAct, moveMul, get burning() { return chem.burning.size; }, get floes() { return floes.length; }, get clouds() { return clouds.length; } };
}
