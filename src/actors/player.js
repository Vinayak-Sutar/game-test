// Player controller: movement, dash, bow (draw / perfect window / elements), arrows and hits on dummies.
import * as THREE from 'three';
import { clamp, lerp, damp, angDiff } from '../core/util.js';
import { ELEM } from './knight.js';
import { sfx } from '../core/audio.js';

const DRAW_T = 0.55, PERFECT_WIN = 0.18, SPEED = 5.4;

export function createPlayer(G) {
  const { world, knight, particles, scene } = G;
  const P = { x: 80, z: 116, y: 2, vx: 0, vz: 0, yaw: Math.PI, aimYaw: Math.PI, ax: 80, az: 110, draw: 0, fullT: 0, drawing: false, dashT: 0, dashCd: 0, inv: 0, elem: 0, hp: 100, max: 100, ghost: false, squash: 0, whip: 0, fireCd: 0, move: 0 };
  const arrows = [];
  const arrowGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.8, 5).rotateX(Math.PI / 2), tipGeo = new THREE.ConeGeometry(0.03, 0.1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.44);
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#6a4a2a', roughness: 0.7 });
  const tipMats = ELEM.map(e => new THREE.MeshStandardMaterial({ color: '#111', emissive: e.col, emissiveIntensity: 4 }));

  function spawnArrow(perfect) {
    const g = new THREE.Group(), shaft = new THREE.Mesh(arrowGeo, shaftMat), tip = new THREE.Mesh(tipGeo, tipMats[P.elem]); g.add(shaft, tip); shaft.castShadow = true; scene.add(g);
    const sp = (perfect ? 44 : lerp(22, 36, P.draw)), dx = Math.sin(P.aimYaw), dz = Math.cos(P.aimYaw);
    const a = { g, x: P.x + dx * 0.6, y: P.y + 1.38, z: P.z + dz * 0.6, vx: dx * sp, vy: 0.6, vz: dz * sp, el: P.elem, perfect, dmg: Math.round(lerp(9, 24, P.draw) * (perfect ? 1.7 : 1)), life: 2.2, stuck: 0 };
    arrows.push(a); G.trail(a);
  }

  function hitDummy(a, d) {
    d.hp -= a.dmg; d.flash = 1; const k = a.perfect ? 1 : 0.55; d.wobV += k * 6; d.wobDir = Math.atan2(a.vx, a.vz);
    const col = ELEM[a.el].col;
    G.hitstop(a.perfect ? 0.085 : 0.035); G.shake(a.perfect ? 0.35 : 0.14);
    G.num(a.x, a.y + 0.3, a.z, a.dmg, a.perfect, col);
    particles.burst(a.x, a.y, a.z, a.perfect ? 26 : 12, [col, '#fff4d8'], { s1: a.perfect ? 7 : 4, size: 0.1 });
    if (a.el === 0) { particles.burst(a.x, a.y, a.z, 14, ['#ff6a1a', '#ffb04a'], { up: 3, g: -1, drag: 1.5, l1: 0.9, size: 0.08 }); G.flash(a.x, a.y, a.z, '#ff7a2a', 6, 0.35); }
    if (a.el === 1) particles.burst(a.x, a.y, a.z, 16, ['#dff6ff', '#8fd8ff'], { s1: 5, g: 12, size: 0.07 });
    if (a.el === 2) particles.puff(a.x, a.y - 0.6, a.z, 10, '#7fbf4a', { s: 1.2 });
    if (a.el === 3) { G.flash(a.x, a.y, a.z, '#ffe27a', 14, 0.5); particles.burst(a.x, a.y, a.z, 20, ['#fff6c0', '#ffe27a'], { s1: 6, g: 1, size: 0.09 }); }
    sfx('hit', a.perfect);
    if (d.hp <= 0) { d.hp = d.max; d.wobV += 10; particles.burst(d.x, d.y + 1.2, d.z, 30, ['#c9a55a', '#e8d090'], { s1: 6, size: 0.09, l1: 0.9 }); }
  }

  function updArrows(dt) {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i];
      if (a.stuck) { a.stuck -= dt; if (a.stuck <= 0) { scene.remove(a.g); arrows.splice(i, 1); } continue; }
      a.life -= dt; const ox = a.x, oz = a.z;
      a.vy -= 5 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
      a.g.position.set(a.x, a.y, a.z); a.g.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz);
      if (Math.random() < 0.6) particles.add.spawn({ x: a.x, y: a.y, z: a.z, life: 0.25, size: a.perfect ? 0.14 : 0.08, col: new THREE.Color(ELEM[a.el].col), a: 0.8, drag: 4 });
      let hit = null;
      for (const d of G.dummies) { const dx = a.x - d.x, dz = a.z - d.z, r = d.target ? 0.8 : 0.4; if (dx * dx + dz * dz < r * r && a.y > d.y && a.y < d.y + 2.1) { hit = d; break; } }
      if (hit) { hitDummy(a, hit); a.stuck = 3; a.vx = a.vz = a.vy = 0; continue; }
      let block = a.y < world.heightAt(a.x, a.z);
      if (!block) for (const c of G.colliders) { if (c.dummy) continue; const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz < c.r * c.r && a.y < world.heightAt(c.x, c.z) + (c.h || 2.5)) { block = true; break; } }
      if (block || a.life <= 0) {
        if (block) { a.x = ox; a.z = oz; particles.puff(a.x, a.y - 0.1, a.z, 3, '#a89878', { s: 0.6 }); sfx('thunk'); a.stuck = 4; } else { scene.remove(a.g); arrows.splice(i, 1); }
      }
    }
  }

  function tryMove(nx, nz) {
    if (P.ghost) { P.x = clamp(nx, -20, world.N + 20); P.z = clamp(nz, -20, world.N + 20); return; }
    if (world.canStep(P.x, P.z, nx, P.z)) P.x = nx;
    if (world.canStep(P.x, P.z, P.x, nz)) P.z = nz;
    for (const c of G.colliders) { const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.35; if (d < r && d > 1e-4) { const nx2 = c.x + dx / d * r, nz2 = c.z + dz / d * r; if (world.canStep(P.x, P.z, nx2, nz2)) { P.x = nx2; P.z = nz2; } } }
  }

  // inp: { mx, mz (camera-relative move -1..1), aim:{x,z}|null, drawHeld, fire(bool tap autoaim), dash, elem }
  function update(dt, inp) {
    if (inp.elem != null && inp.elem !== P.elem) { P.elem = inp.elem; sfx('ui'); }
    P.dashCd = Math.max(0, P.dashCd - dt); P.inv = Math.max(0, P.inv - dt); P.fireCd = Math.max(0, P.fireCd - dt);
    if (inp.aim) { P.ax = inp.aim.x; P.az = inp.aim.z; }
    const want = Math.atan2(P.ax - P.x, P.az - P.z);
    if (inp.drawHeld && P.fireCd <= 0) {
      if (!P.drawing) { P.drawing = true; P.draw = 0; P.fullT = 0; sfx('draw'); }
      const was = P.draw; P.draw = Math.min(1, P.draw + dt / (DRAW_T * (P.ghost ? 1 : 1)));
      if (P.draw >= 1) { if (was < 1) sfx('perfect'); P.fullT += dt; }
    } else if (P.drawing) {
      P.drawing = false;
      if (P.draw > 0.15) { const perfect = P.draw >= 1 && P.fullT <= PERFECT_WIN; spawnArrow(perfect); sfx('twang', P.draw); P.fireCd = 0.12; G.shake(perfect ? 0.12 : 0.04); P.squash = -0.06; }
      P.draw = 0; P.fullT = 0;
    }
    if (inp.fire && P.fireCd <= 0) { P.draw = 0.7; spawnArrow(false); sfx('twang', 0.7); P.fireCd = 0.3; P.draw = 0; }
    const aiming = P.drawing || inp.aimHold;
    P.aimYaw = aiming || P.fireCd > 0 ? want : P.aimYaw;

    if (inp.dash && P.dashCd <= 0 && P.dashT <= 0) {
      let dx = inp.mx, dz = inp.mz; if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(P.yaw); dz = Math.cos(P.yaw); }
      const l = Math.hypot(dx, dz); P.dashDir = [dx / l, dz / l]; P.dashT = 0.2; P.dashCd = 0.55; P.inv = 0.3; P.whip = 1; P.squash = 0.12;
      sfx('dash'); particles.puff(P.x, P.y, P.z, 8);
    }
    let sp = SPEED * (P.drawing ? 0.5 : 1) * (P.ghost ? 2.4 : 1) * (inp.walk ? 0.45 : 1);
    let tvx = inp.mx * sp, tvz = inp.mz * sp;
    if (P.dashT > 0) { P.dashT -= dt; tvx = P.dashDir[0] * 17; tvz = P.dashDir[1] * 17; P.vx = tvx; P.vz = tvz; if (Math.random() < 0.7) particles.add.spawn({ x: P.x, y: P.y + 0.9, z: P.z, life: 0.3, size: 0.3, col: new THREE.Color(ELEM[P.elem].col), a: 0.35, drag: 5 }); }
    else { P.vx = damp(P.vx, tvx, 14, dt); P.vz = damp(P.vz, tvz, 14, dt); }
    const spd = Math.hypot(P.vx, P.vz);
    tryMove(P.x + P.vx * dt, P.z + P.vz * dt);
    const gy = world.heightAt(P.x, P.z); P.y = P.ghost ? Math.max(gy, 0) + 0.25 : damp(P.y, gy, 25, dt);
    if (spd > 0.4 && !P.drawing) P.yaw += angDiff(Math.atan2(P.vx, P.vz), P.yaw) * (1 - Math.exp(-12 * dt));
    if (P.drawing) P.yaw += angDiff(want, P.yaw) * (1 - Math.exp(-10 * dt));
    P.move = clamp(spd / SPEED, 0, 1.4);
    if (P.move > 0.5 && Math.random() < dt * 6 && !P.ghost) particles.puff(P.x, P.y, P.z, 1, '#b8a68a', { s: 0.4 });
    P.squash = damp(P.squash, 0, 10, dt);
    const whip = P.whip; P.whip = 0;
    knight.root.position.set(P.x, P.y, P.z);
    knight.update({ dt, move: P.move, speed: spd, aim: aiming || P.fireCd > 0.05, aimYaw: P.aimYaw, yaw: P.yaw, draw: P.draw, perfect: P.draw >= 1 && P.fullT <= PERFECT_WIN, dashT: P.dashT, elemCol: ELEM[P.elem].col, wind: G.wind, whip, squash: P.squash, canFire: P.fireCd <= 0 });
    updArrows(dt);
  }
  function teleport(x, z) { P.x = x; P.z = z; P.y = world.heightAt(x, z); P.vx = P.vz = 0; knight.root.position.set(P.x, P.y, P.z); knight.root.updateMatrixWorld(true); knight.resetCape(); }
  return { P, update, teleport, arrows };
}
