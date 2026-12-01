// Prototype enemies, built in code (faceted, muted body + one loud accent colour).
// Ashling: melee grunt with a readable wind-up and a punishable lunge.
// Lantern Mite: ranged pest that keeps its distance and spits slow, deflectable orbs.
import * as THREE from 'three';
import { clamp, lerp, damp, angDiff } from '../core/util.js';
import { sfx } from '../core/audio.js';
import { newStatus, canAct, moveMul } from '../logic/elements.js';

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });

function ashlingModel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const skin = flat('#3c3639'), dark = flat('#221e22'), eye = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff6a2a', emissiveIntensity: 5 });
  const m = (geo, mat, x, y, z, p = body) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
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
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const shell = flat('#4a4250'), glow = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#7fe6c8', emissiveIntensity: 4 });
  const m = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; body.add(o); return o; };
  const sh = m(new THREE.OctahedronGeometry(0.32, 0), shell, 0, 0, 0); sh.scale.set(1, 1.3, 1);
  const core = m(new THREE.IcosahedronGeometry(0.17, 0), glow, 0, -0.18, 0.12);
  const wings = [-1, 1].map(s => { const w = m(new THREE.PlaneGeometry(0.55, 0.22), new THREE.MeshStandardMaterial({ color: '#b8b0c4', side: THREE.DoubleSide, transparent: true, opacity: 0.75, flatShading: true }), s * 0.32, 0.12, -0.05); w.castShadow = false; return w; });
  return { g, body, mats: [shell], eye: glow, core, wings };
}

export function createEnemies(G) {
  const { scene, world, particles } = G;
  const list = [], orbs = [];
  const orbGeo = new THREE.IcosahedronGeometry(0.22, 1), orbMat = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#7fe6c8', emissiveIntensity: 5 });
  const orbMatP = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffd27a', emissiveIntensity: 5 });

  function spawn(type, x, z) {
    const M = type === 'mite' ? miteModel() : ashlingModel();
    const e = { es: newStatus(), type, M, x, z, y: world.heightAt(x, z), yaw: Math.random() * 6.28, hp: type === 'mite' ? 22 : 46, max: type === 'mite' ? 22 : 46, r: type === 'mite' ? 0.45 : 0.55,
      st: 'idle', t: 0, vx: 0, vz: 0, flash: 0, home: [x, z], tele: null, dir: 0, dead: false, deathT: 0, cd: 1 + Math.random(), bob: Math.random() * 6.28, hitT: 0 };
    { const k = G.enemyHpK ? G.enemyHpK() : 1; e.hp = e.max = Math.round(e.max * k); }   // Dev panel: enemy HP ×
    M.g.position.set(x, e.y, z); scene.add(M.g); list.push(e);
    particles.puff(x, e.y, z, 10, '#6a6470'); return e;
  }
  function healAll() { for (const e of list) if (!e.dead) { const k = G.enemyHpK ? G.enemyHpK() : 1, base = e.type === 'mite' ? 22 : 46; e.max = Math.round(base * k); e.hp = e.max; } }
  function clear() { for (const e of list) scene.remove(e.M.g); list.length = 0; for (const o of orbs) scene.remove(o.m); orbs.length = 0; }

  function hit(e, dmg, dx, dz, knock, meta) {
    if (e.dead) return;
    if (meta && meta.dot) { e.hp -= dmg; e.flash = Math.max(e.flash, 0.35); G.num(e.x, e.y + 1.6, e.z, dmg, false, e.es.burn > 0 ? '#ff9a4a' : '#9be36b'); if (e.hp <= 0) die(e); return; }   // burn/poison ticks: no stagger
    if (e.dead) return;
    e.hp -= dmg; e.flash = 1; e.pop = 1; const l = Math.hypot(dx, dz) || 1; e.vx = dx / l * knock; e.vz = dz / l * knock;
    if (e.st === 'windup' && knock >= 6 && e.tele) { e.tele.kill = true; e.tele = null; e.st = 'stagger'; e.t = 0.5; }   // heavy hits interrupt wind-ups
    else if (e.st !== 'lunge' && e.st !== 'windup') { e.st = 'stagger'; e.t = 0.22 + knock * 0.02; }
    G.num(e.x, e.y + 1.8, e.z, dmg, knock >= 6, '#fff4e0');
    particles.burst(e.x, e.y + 1, e.z, 10, ['#ffffff', '#ffd9b0'], { s1: 5, size: 0.08 });
    if (e.hp > 0 && meta && G.elemental) G.elemental.onEnemyHit(e, meta);
    if (e.hp <= 0) die(e);
  }
  function die(e) {
    e.dead = true; e.deathT = 0.45; if (e.tele) { e.tele.kill = true; e.tele = null; }
    const y = e.y + (e.type === 'mite' ? 1.5 : 1);
    G.fx.dissolve(e.x, y, e.z, { n: e.type === 'mite' ? 12 : 16, cols: e.type === 'mite' ? ['#3a3448', '#5a5068', '#ffd27a'] : ['#2a2428', '#4a4248', '#6a6268', '#8a7f86'], size: e.type === 'mite' ? 0.08 : 0.11, ground: e.y, wisp: e.type === 'mite' ? '#ffe7a8' : '#d8cfd8', wisps: 0 });
    particles.burst(e.x, y, e.z, 10, ['#2a2428', '#4a4248'], { s1: 5, up: 2, size: 0.08, l1: 0.6, g: 12 });
    for (let i = 0; i < 6; i++) particles.add.spawn({ x: e.x + (Math.random() - 0.5) * 0.6, y, z: e.z + (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random() * 1.2, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), g: -0.6, drag: 1.2, life: 1.4 + Math.random(), size: 0.16, col: new THREE.Color('#dff6ff'), a: 0.9 });
    G.hitstop(0.09); G.shake(0.3); G.slowmo && G.slowmo(0.25, 0.35); sfx('hit', true);
  }

  function move(e, nx, nz) {
    if (world.canStep(e.x, e.z, nx, e.z)) e.x = nx; if (world.canStep(e.x, e.z, e.x, nz)) e.z = nz;
    for (const c of G.colliders) { const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz), r = c.r + e.r; if (d < r && d > 1e-4) { e.x = c.x + dx / d * r; e.z = c.z + dz / d * r; } }
    for (const o of list) if (o !== e && !o.dead) { const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), r = e.r + o.r; if (d < r && d > 1e-4) { e.x += dx / d * (r - d) * 0.5; e.z += dz / d * (r - d) * 0.5; } }
  }

  function update(dt, P, passive) {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i], M = e.M;
      if (e.dead) { e.deathT -= dt; const k = Math.max(0, e.deathT / 0.45); M.g.scale.set(1 + (1 - k) * 0.3, k, 1 + (1 - k) * 0.3); if (e.deathT <= 0) { scene.remove(M.g); list.splice(i, 1); } continue; }
      const dx = P.x - e.x, dz = P.z - e.z, dist = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), aggro = !passive && P.hp > 0 && !P.ghost && dist < 16;
      e.t -= dt; e.cd -= dt; e.flash = Math.max(0, e.flash - dt * 6);
      e.vx = damp(e.vx, 0, 6, dt); e.vz = damp(e.vz, 0, 6, dt);
      const act = canAct(e.es), mm = moveMul(e.es); let mvx = 0, mvz = 0;
      if (!act) { if (e.tele) { e.tele.kill = true; e.tele = null; } if (e.st === 'windup' || e.st === 'lunge' || e.st === 'charge') { e.st = 'stagger'; e.t = 0.3; } }
      else if (e.type === 'ashling') {
        if (e.st === 'idle' || e.st === 'chase') {
          if (aggro) { e.st = 'chase'; e.yaw += angDiff(toP, e.yaw) * (1 - Math.exp(-8 * dt)); if (dist > 2.3) { mvx += Math.sin(e.yaw) * 2.8; mvz += Math.cos(e.yaw) * 2.8; } else if (e.cd <= 0) { e.st = 'windup'; e.t = 0.55; e.dir = toP; e.yaw = toP; e.tele = G.tele.add(e.x, e.y, e.z, e.dir, 3.2, 1.3, 0.55); sfx('draw'); } }
          else { e.st = 'idle'; const hx = e.home[0] - e.x, hz = e.home[1] - e.z; if (Math.hypot(hx, hz) > 1.5) { e.yaw += angDiff(Math.atan2(hx, hz), e.yaw) * (1 - Math.exp(-4 * dt)); mvx += Math.sin(e.yaw) * 1.2; mvz += Math.cos(e.yaw) * 1.2; } }
        } else if (e.st === 'windup') { if (e.tele) e.tele.m.position.set(e.x, e.y + 0.06, e.z); if (e.t <= 0) { e.st = 'lunge'; e.t = 0.2; e.hitDone = false; e.tele = null; sfx('whoosh'); } }
        else if (e.st === 'lunge') {
          mvx += Math.sin(e.dir) * 10; mvz += Math.cos(e.dir) * 10;
          if (!e.hitDone && dist < 1.5 && Math.abs(angDiff(toP, e.dir)) < 1.1) { e.hitDone = true; G.hurtPlayer(20, e.x, e.z, 'ground'); }
          if (e.t <= 0) { e.st = 'recover'; e.t = 0.75; e.cd = 1.2 + Math.random() * 0.6; }
        } else if (e.st === 'recover' || e.st === 'stagger') { if (e.t <= 0) e.st = 'chase'; }
        // pose
        const wind = e.st === 'windup' ? 1 - e.t / 0.55 : 0, lunge = e.st === 'lunge' ? 1 : 0;
        M.arm.rotation.x = e.st === 'windup' ? -2.4 * wind : lunge ? 1.0 : e.st === 'recover' ? 0.6 : Math.sin(performance.now() * 0.004 + e.bob) * 0.15;
        M.body.rotation.x = lunge * 0.45 - wind * 0.2 + (e.st === 'stagger' ? -0.3 : 0);
        M.eye.emissiveIntensity = 4 + wind * 16;
        M.body.position.y = e.st === 'chase' ? Math.abs(Math.sin(performance.now() * 0.012 + e.bob)) * 0.06 : 0;
      } else {
        // Lantern Mite: hover at 6–9 m, strafe, charge and spit
        e.bob += dt * 3;
        if (aggro) {
          e.yaw += angDiff(toP, e.yaw) * (1 - Math.exp(-6 * dt));
          const want = dist < 6 ? -1 : dist > 9 ? 1 : 0, side = Math.sin(performance.now() * 0.0007 + e.home[0]) > 0 ? 1 : -1;
          if (e.st !== 'charge') { mvx += Math.sin(toP) * want * 2.4 + Math.cos(toP) * side * 1.2; mvz += Math.cos(toP) * want * 2.4 - Math.sin(toP) * side * 1.2; }
          if (e.st !== 'charge' && e.st !== 'stagger' && e.cd <= 0) { e.st = 'charge'; e.t = 0.6; }
          if (e.st === 'charge' && e.t <= 0) {
            e.st = 'chase'; e.cd = 2.2 + Math.random(); const sp = 7, y = e.y + 1.5;
            const m = new THREE.Mesh(orbGeo, orbMat); m.position.set(e.x, y, e.z); scene.add(m);
            orbs.push({ m, x: e.x, y, z: e.z, vx: Math.sin(toP) * sp, vz: Math.cos(toP) * sp, life: 4, owner: 'enemy' }); sfx('twang', 0.2);
          }
          if (e.st === 'stagger' && e.t <= 0) e.st = 'chase';
        }
        const ch = e.st === 'charge' ? 1 - e.t / 0.6 : 0;
        M.eye.emissiveIntensity = 3 + ch * 14 + Math.sin(e.bob * 2) * 0.6; M.core.scale.setScalar(1 + ch * 0.6);
        M.body.position.y = 1.5 + Math.sin(e.bob) * 0.15; for (const [k, w] of M.wings.entries()) w.rotation.z = (k ? -1 : 1) * Math.sin(performance.now() * 0.05) * 0.6;
      }
      move(e, e.x + (e.vx + mvx * mm) * dt, e.z + (e.vz + mvz * mm) * dt);
      e.y = damp(e.y, world.heightAt(e.x, e.z), 20, dt);
      M.g.position.set(e.x, e.y, e.z); M.g.rotation.y = e.yaw;
      e.pop = Math.max(0, (e.pop || 0) - dt * 7); const p = e.pop; M.g.scale.set(1 + p * 0.2, 1 - p * 0.16, 1 + p * 0.2);   // hit squash
      if (e.type === 'mite') M.body.rotation.x = e.st === 'stagger' ? -0.6 : 0;
      // status tints: frozen ice-blue, chilled cool, burning orange, lit gold; frozen enemies get an ice shell
      const es = e.es, fr = es.frozen > 0 ? 1 : 0, ch = es.chill / 3, bu = es.burn > 0 ? 0.5 + Math.sin(performance.now() * 0.02) * 0.15 : 0, li = es.lit > 0 ? 0.35 : 0;
      for (const mt of M.mats) mt.emissive.setRGB(e.flash + fr * 0.2 + bu * 0.6 + li, e.flash + fr * 0.4 + ch * 0.12 + bu * 0.2 + li * 0.85, e.flash + fr * 0.6 + ch * 0.25 + li * 0.3);
      if (fr && !e.ice) { e.ice = new THREE.Mesh(new THREE.IcosahedronGeometry(e.type === 'mite' ? 0.6 : 0.85, 0), new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.55, roughness: 0.1, flatShading: true, emissive: '#3a7aa8', emissiveIntensity: 0.3 })); e.ice.scale.y = 1.35; M.g.add(e.ice); }
      if (e.ice) { e.ice.visible = !!fr; e.ice.position.y = e.type === 'mite' ? M.body.position.y : 0.95; }
      if (fr && e.type === 'mite') M.body.position.y = Math.max(0.6, M.body.position.y - dt * 4);   // frozen mites drop
    }
    // orbs
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i]; o.life -= dt; o.x += o.vx * dt; o.z += o.vz * dt; o.m.position.set(o.x, o.y + Math.sin(o.life * 10) * 0.04, o.z); o.m.rotation.y += dt * 6;
      if (Math.random() < 0.5) particles.add.spawn({ x: o.x, y: o.y, z: o.z, life: 0.3, size: 0.12, col: new THREE.Color(o.owner === 'enemy' ? '#7fe6c8' : '#ffd27a'), a: 0.7, drag: 4 });
      let pop = o.life <= 0 || o.y < world.heightAt(o.x, o.z) + 0.2 || G.colliders.some(c => !c.dummy && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < c.r * c.r);
      if (!pop && o.owner === 'enemy' && Math.hypot(P.x - o.x, P.z - o.z) < 0.6 + (o.r || 0) && Math.abs(P.y + 1.1 - o.y) < 1.2 + (o.r || 0)) { G.hurtPlayer(o.dmg || 15, o.x - o.vx, o.z - o.vz); pop = true; }
      if (!pop && o.owner === 'player' && G.bosses && G.bosses.orbHit(o)) pop = true;
      if (!pop && o.owner === 'player') for (const e of list) if (!e.dead && Math.hypot(e.x - o.x, e.z - o.z) < e.r + 0.4) { hit(e, 30, o.vx, o.vz, 7); pop = true; break; }
      if (pop) { particles.burst(o.x, o.y, o.z, 12, o.owner === 'enemy' ? ['#7fe6c8', '#dffff6'] : ['#ffd27a', '#fff4d0'], { s1: 4, size: 0.08 }); scene.remove(o.m); orbs.splice(i, 1); }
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
  const orbMats = new Map();
  function makeOrb(x, y, z, vx, vz, col = '#7fe6c8', o = {}) {
    if (!orbMats.has(col)) orbMats.set(col, new THREE.MeshStandardMaterial({ color: '#000', emissive: col, emissiveIntensity: 5 }));
    const m = new THREE.Mesh(orbGeo, orbMats.get(col)); m.position.set(x, y, z); if (o.r) m.scale.setScalar(1 + o.r * 3); scene.add(m);
    orbs.push({ m, x, y, z, vx, vz, life: o.life || 4, owner: 'enemy', dmg: o.dmg || 12, r: o.r || 0 }); return orbs[orbs.length - 1];
  }
  return { list, orbs, spawn, clear, healAll, hit, update, deflect, makeOrb };
}
