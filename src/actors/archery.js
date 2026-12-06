// Archery: arrow projectiles and everything that makes a shot feel like a shot.
// - arrows: fletched model, spin, launch stretch, element-coloured ribbon trail, swept hits (no tunnelling)
// - impacts: arrows stick into targets / ground / walls at the hit angle and quiver, sparks fly back along
//   the shot, a shock ring pops, splash in water; misses arc down and land instead of vanishing
// - release: muzzle shock ring, air streaks, dust at the feet (the caller adds recoil + camera kick)
// - aim guide: a thin ground line along the shot; a cone that closes as the draw fills, white flash at the
//   perfect window, stops at whatever the shot would hit
import * as THREE from 'three';
import { ELEM } from './knight.js';
import { sfx } from '../core/audio.js';

const TRAIL_N = 10, MAX_STUCK = 40, GRAV_EARLY = 2.5, GRAV_LATE = 20;
// Lobbed shots (launched with elevation) are plain ballistic: one constant gravity, so the arc preview is exact.
export const G_ARC = 22;
export const lobSpeed = power => 12 + power * 11;
// Third person: a physical projectile. The arrow leaves the bow pointing straight at the crosshair point, fast, and from
// there gravity pulls it down and air drag (quadratic, like a real arrow) bleeds its speed, so it is punchy up close and
// drops more and more with distance: range comes from the physics, not a cap. Every number is live-tunable (Dev panel >
// Bow); the path preview runs the same integrator, so it shows exactly where the arrow will go. Isometric keeps the lob above.
export const BOW = { tap: 45, full: 65, perfect: 80, grav: 12, drag: 0.015, impact: 1.2, speedDmg: true, assistComp: true };
export const BOW_DEFAULTS = { ...BOW };
export const tppSpeed = (power, perfect) => perfect ? BOW.perfect : BOW.tap + (BOW.full - BOW.tap) * Math.max(0, Math.min(1, (power - 0.4) / 0.6));   // power 0.4 = a tap, 1 = full draw
// one physics step for a third-person arrow: gravity + quadratic drag (a = -drag * |v| * v)
export function arrowStep(a, h) {
  const k = BOW.drag * Math.hypot(a.vx, a.vy, a.vz) * h;
  a.vx -= a.vx * k; a.vz -= a.vz * k; a.vy -= a.vy * k + BOW.grav * h;
  a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h;
}
// height of a third-person arrow once it has flown d metres horizontally (launch pitch, speed); null if it never gets there
export function heightAfter(d, pitch, speed) {
  const a = { x: 0, y: 0, z: 0, vx: speed * Math.cos(pitch), vy: speed * Math.sin(pitch), vz: 0 }, H = 1 / 240;
  for (let i = 0; i < 6 * 240; i++) { const px = a.x, py = a.y; arrowStep(a, H); if (a.x >= d) { const u = (d - px) / Math.max(1e-6, a.x - px); return py + (a.y - py) * u; } if (a.vx < 0.5) return null; }
  return null;
}
// the launch pitch whose flight passes through (d, dy): the low arc; null if out of reach
export function pitchFor(d, dy, speed) {
  let lo = -1.2, hi = 0.75; const top = heightAfter(d, hi, speed); if (top == null || top < dy) return null;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2, h = heightAfter(d, m, speed); if (h == null || h < dy) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// launch pitch that carries an arrow (speed v, gravity g) d metres out and dy up; the low, direct arc.
// Out of reach: the 45-degree max-range shot, ok = false.
export function solvePitch(d, dy, v, g = G_ARC) {
  d = Math.max(0.25, d); const v2 = v * v, disc = v2 * v2 - g * (g * d * d + 2 * dy * v2);
  if (disc < 0) return { pitch: Math.PI / 4, ok: false };
  return { pitch: Math.atan((v2 - Math.sqrt(disc)) / (g * d)), ok: true };
}   // arcs stay on screen: ~24 m max range at 45 degrees, a few metres at the steepest

export function createArchery(G, opts) {
  const { scene, particles, world } = G;
  const targets = opts.targets, onHitFx = opts.onHitFx || (() => {});

  /* ---------- arrow model (points along +z) ---------- */
  const shaftGeo = new THREE.CylinderGeometry(0.017, 0.017, 1.0, 5).rotateX(Math.PI / 2);
  const headGeo = new THREE.ConeGeometry(0.055, 0.2, 4).rotateX(Math.PI / 2).translate(0, 0, 0.58);
  const fletchGeo = (() => {
    const p = [];
    for (let k = 0; k < 3; k++) {
      const th = k * Math.PI * 2 / 3 + Math.PI / 6, c = Math.cos(th), s = Math.sin(th), r = 0.08;
      const a = [0, 0, -0.27], b = [0, 0, -0.48], o1 = [c * r, s * r, -0.5], o2 = [c * r * 0.55, s * r * 0.55, -0.33];
      p.push(...a, ...b, ...o1, ...a, ...o1, ...o2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  })();
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#7a5530', roughness: 0.65, flatShading: true });
  const headMats = ELEM.map(e => new THREE.MeshStandardMaterial({ color: '#1a1614', emissive: e.col, emissiveIntensity: 3.2, flatShading: true }));
  const fletchMats = ELEM.map(e => new THREE.MeshStandardMaterial({ color: new THREE.Color('#efe4cc').lerp(new THREE.Color(e.col), 0.45), roughness: 0.9, side: THREE.DoubleSide, emissive: e.col, emissiveIntensity: 0.25 }));
  function arrowModel(el) {
    const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
    const sh = new THREE.Mesh(shaftGeo, shaftMat); sh.castShadow = true;
    spin.add(sh, new THREE.Mesh(headGeo, headMats[el]), new THREE.Mesh(fletchGeo, fletchMats[el]));
    return { g, spin };
  }

  /* ---------- ribbon trail ---------- */
  const trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const trailIdx = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; trailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  function makeTrail() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3));
    geo.setIndex(trailIdx);
    const m = new THREE.Mesh(geo, trailMat); m.frustumCulled = false; scene.add(m); return m;
  }
  const tv = new THREE.Vector3(), tc = new THREE.Vector3(), ts = new THREE.Vector3(), col = new THREE.Color();
  function drawTrail(a) {
    const pos = a.trail.geometry.attributes.position, cl = a.trail.geometry.attributes.color, H = a.hist, cam = G.camera;
    col.set(ELEM[a.el].col).lerp(new THREE.Color('#ffffff'), a.perfect ? 0.35 : 0.1);
    const w0 = a.perfect ? 0.1 : 0.035 + a.power * 0.04, bright = a.perfect ? 1.0 : 0.35 + a.power * 0.4;
    for (let i = 0; i < TRAIL_N; i++) {
      const p = H[Math.min(i, H.length - 1)], pa = H[Math.max(0, i - 1)], pb = H[Math.min(H.length - 1, i + 1)];
      tv.subVectors(pa, pb); if (tv.lengthSq() < 1e-8) tv.set(a.vx, a.vy, a.vz);
      tc.subVectors(cam.position, p); ts.crossVectors(tv, tc).normalize();
      const f = 1 - i / (TRAIL_N - 1), w = w0 * (0.25 + 0.75 * f) * a.trailK;
      pos.setXYZ(i * 2, p.x + ts.x * w, p.y + ts.y * w, p.z + ts.z * w); pos.setXYZ(i * 2 + 1, p.x - ts.x * w, p.y - ts.y * w, p.z - ts.z * w);
      const k = f * f * bright * a.trailK; cl.setXYZ(i * 2, col.r * k, col.g * k, col.b * k); cl.setXYZ(i * 2 + 1, col.r * k, col.g * k, col.b * k);
    }
    pos.needsUpdate = true; cl.needsUpdate = true;
  }

  /* ---------- shock rings (release, impacts, perfect draw) ---------- */
  const ringGeo = new THREE.RingGeometry(0.78, 1, 40), rings = [];
  function ring(x, y, z, nx, ny, nz, colr, size, dur) {
    let r = rings.find(o => o.t >= o.dur);
    if (!r) { r = { m: new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), t: 1, dur: 1 }; scene.add(r.m); rings.push(r); }
    r.m.position.set(x, y, z); r.m.lookAt(x + nx, y + ny, z + nz); r.m.material.color.set(colr); r.t = 0; r.dur = dur; r.size = size; r.m.visible = true;
  }
  function updRings(dt) {
    for (const r of rings) {
      if (r.t >= r.dur) { r.m.visible = false; continue; }
      r.t += dt; const k = Math.min(1, r.t / r.dur), e = 1 - (1 - k) ** 3;
      r.m.scale.setScalar(r.size * (0.25 + e)); r.m.material.opacity = (1 - k) * (1 - k);
    }
  }

  /* ---------- arrows ---------- */
  const list = [];
  const dirV = new THREE.Vector3(), qQ = new THREE.Quaternion(), axX = new THREE.Vector3(1, 0, 0), wp = new THREE.Vector3();

  // o: { x, y, z, yaw, power 0..1, perfect, el, dmg, quick }
  function spawn(o) {
    const { g, spin } = arrowModel(o.el); scene.add(g);
    const pitch = o.pitch || 0, aimed = !!o.speed, lob = !o.tpp && (aimed || Math.abs(pitch) > 0.03), dx = Math.sin(o.yaw), dz = Math.cos(o.yaw);
    const sp = aimed ? o.speed : lob ? lobSpeed(o.power) : o.perfect ? 34 : 16 + o.power * 14, ch = lob || o.tpp ? Math.cos(pitch) : 1;
    const a = { g, spin, lob, x: o.x + dx * 0.7, y: o.y, z: o.z + dz * 0.7, vx: dx * sp * ch, vy: lob || o.tpp ? sp * Math.sin(pitch) : 0.5, vz: dz * sp * ch, tpp: !!o.tpp, el: o.el, perfect: o.perfect, power: o.power, pierce: o.perfect ? 2 : 0,
      v0: sp, dmg: o.dmg, onHit: o.onHit || null, noEss: !!o.noEss, area: !!o.area, skill: o.skill, t: 0, stuck: 0, stuckT: 0, quiv: 0, host: null, trail: makeTrail(), trailK: 1, hist: [], spinA: Math.random() * 6, life: lob ? 7 : o.tpp ? 9 : 3.2, dropT: o.perfect ? 0.9 : 0.4 + o.power * 0.45 };
    for (let i = 0; i < TRAIL_N; i++) a.hist.push(new THREE.Vector3(a.x, a.y, a.z));
    list.push(a); place(a);
    // release: a few embers shaken off the string; a perfect shot adds a soft ring and a chime
    const c = ELEM[o.el].col, mx = o.x + dx * 0.8, mz = o.z + dz * 0.8;
    for (let i = 0; i < 3 + (o.perfect ? 5 : 0); i++) particles.add.spawn({ x: mx, y: o.y + (Math.random() - 0.5) * 0.3, z: mz, vx: dx * (1 + Math.random() * 2) + (Math.random() - 0.5), vy: 0.4 + Math.random(), vz: dz * (1 + Math.random() * 2) + (Math.random() - 0.5), g: -0.5, drag: 3, life: 0.35 + Math.random() * 0.3, size: 0.05 + Math.random() * 0.04, a: 0.9, col: new THREE.Color(Math.random() < 0.5 ? '#fff4d8' : c) });
    sfx('twang', o.power, o.perfect);
    return a;
  }

  function place(a) {
    a.g.position.set(a.x, a.y, a.z);
    a.g.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz);
    a.spinA += (a.perfect ? 40 : 22) * 0.016; a.spin.rotation.z = a.spinA;
    const st = Math.max(0, 1 - a.t / 0.1); a.spin.scale.set(1 - st * 0.25, 1 - st * 0.25, 1 + st * 0.9);   // launch stretch
  }

  function remove(a) { const i = list.indexOf(a); if (i < 0) return; if (a.g.parent) a.g.parent.remove(a.g); scene.remove(a.trail); a.trail.geometry.dispose(); list.splice(i, 1); }

  function sparks(x, y, z, dx, dy, dz, c, n, sp) {
    for (let i = 0; i < n; i++) {
      const s = sp * (0.3 + Math.random() * 0.7), rx = (Math.random() - 0.5) * 1.4, ry = Math.random() * 0.9, rz = (Math.random() - 0.5) * 1.4;
      particles.add.spawn({ x, y, z, vx: (-dx + rx) * s, vy: (-dy + ry) * s, vz: (-dz + rz) * s, g: 14, drag: 3, life: 0.14 + Math.random() * 0.2, size: 0.045 + Math.random() * 0.04, a: 1, col: new THREE.Color(Math.random() < 0.55 ? '#fff6e0' : c) });
    }
  }

  // stick the arrow where it is, embedded a little along its flight, optionally parented to whatever it hit
  function stick(a, host, depth, life) {
    const sp = Math.hypot(a.vx, a.vy, a.vz) || 1, ux = a.vx / sp, uy = a.vy / sp, uz = a.vz / sp;
    a.x += ux * depth; a.y += uy * depth; a.z += uz * depth; place(a); a.spin.scale.set(1, 1, 1);
    a.stuck = life; a.stuckT = 0; a.quiv = 0.1 + Math.min(1, sp / 50) * 0.16;
    if (host) { host.updateWorldMatrix(true, false); host.attach(a.g); a.host = host; }
    a.base = a.g.quaternion.clone(); a.vx = a.vy = a.vz = 0;
    const stuck = list.filter(o => o.stuck); if (stuck.length > MAX_STUCK) remove(stuck[0]);   // oldest first
  }

  function hitTarget(a, t, ux, uz) {
    const c = ELEM[a.el].col, big = a.perfect;
    // third person: the hit carries the arrow's speed at impact. Close, fast arrows hit full and shove hard; a long,
    // slowed arrow lands softer (Bow > Speed affects damage / Impact).
    const vk = a.tpp ? Math.min(1, Math.hypot(a.vx, a.vy, a.vz) / (a.v0 || 1)) : 1, ik = a.tpp ? BOW.impact * (0.5 + 0.5 * vk) : 1;
    const dmg = a.tpp && BOW.speedDmg ? Math.max(1, Math.round(a.dmg * (0.55 + 0.45 * vk))) : a.dmg;
    t.hit(dmg, a.vx, a.vz, (big ? 6 : 2 + a.power * 1.5) * ik, a);
    if (a.onHit) a.onHit(t, a);   // bow skills: Pinning Shot roots, Skyhook Shot lifts
    onHitFx(a.x, a.y, a.z, a.el, big);
    sparks(a.x, a.y, a.z, ux, 0, uz, c, Math.round((big ? 12 : 6) * Math.min(1.6, ik)), (big ? 5 : 3.5) * Math.min(1.5, ik));
    G.flash(a.x, a.y, a.z, big ? '#fff2c8' : c, (big ? 8 : 3) * Math.min(1.5, ik), big ? 0.3 : 0.18);
    if (big) G.hitstop(0.035 * Math.max(1, ik)); else if (a.tpp && a.power > 0.85 && ik > 0.9) G.hitstop(0.018 * ik);   // a full-draw hit lands with a tiny pause
    G.shake((big ? 0.18 : 0.05 + a.power * 0.05) * ik); sfx('hit', big);
  }

  function landFx(a, x, y, z) {
    const c = ELEM[a.el].col;
    particles.puff(x, y - 0.15, z, a.perfect ? 4 : 2, '#9a8a70', { s: 0.8 });
    particles.burst(x, y, z, 6 + Math.round(a.power * 4), ['#6a5a42', '#8a7a5a', c], { s1: 2.5, up: 2, upR: 2, g: 14, size: 0.05, l1: 0.35 });
    ring(x, world.heightAt(x, z) + 0.05, z, 0, 1, 0, c, 0.35 + a.power * 0.3, 0.22);
  }

  function update(dt) {
    const T = targets();
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if (a.stuck) {
        a.stuckT += dt; a.trailK = Math.max(0, a.trailK - dt * 5);
        if (a.trailK > 0) { a.g.getWorldPosition(wp); a.hist.unshift(a.hist.pop().copy(wp)); drawTrail(a); } else a.trail.visible = false;
        // quiver: a fast, decaying wobble around the arrow's own pitch axis
        const q = Math.sin(a.stuckT * 58) * a.quiv * Math.exp(-a.stuckT * 6);
        a.g.quaternion.copy(a.base).multiply(qQ.setFromAxisAngle(axX, q));
        const hostGone = a.host && !inScene(a.host);
        if (a.stuckT > a.stuck - 0.5 && !a.host) a.g.translateZ(-dt * 0.5);   // sink into the ground before vanishing
        if (a.stuckT >= a.stuck || hostGone) remove(a);
        continue;
      }
      a.t += dt;
      const steps = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vy, a.vz) * dt / 0.3), a.tpp ? Math.ceil(dt * 120) : 1), h = dt / steps;   // third person: at least the path preview's 1/120 s step
      let done = false;
      for (let s = 0; s < steps && !done; s++) {
        const ox = a.x, oy = a.y, oz = a.z;
        if (a.tpp) arrowStep(a, h);
        else { a.vy -= (a.lob ? G_ARC : a.t < a.dropT ? GRAV_EARLY : GRAV_LATE) * h; a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h; }
        const sp = Math.hypot(a.vx, a.vz) || 1, ux = a.vx / sp, uz = a.vz / sp;
        if (G.steamBlock && G.steamBlock(a.x, a.y, a.z)) { particles.puff(a.x, a.y, a.z, 6, '#f2f8ff', { s: 0.8 }); remove(a); done = true; break; }   // steam swallows arrows
        if (G.bosses && G.bosses.arrowNear(a.x, a.y, a.z, a.el)) { sparks(a.x, a.y, a.z, ux, 0, uz, ELEM[a.el].col, 8, 4); remove(a); done = true; break; }
        let hit = null;
        for (const t of T) {
          if (a.passed && a.passed.has(t.ref)) continue;
          const dx = a.x - t.x, dz = a.z - t.z;
          if (dx * dx + dz * dz < t.r * t.r && a.y > t.y - 0.2 && a.y < t.y + t.h + 0.3) { hit = t; break; }
        }
        if (hit) {
          // pull back to the target's surface so the arrow sticks out of it, not out of its middle
          const dx = a.x - hit.x, dz = a.z - hit.z, along = dx * ux + dz * uz, perp2 = dx * dx + dz * dz - along * along;
          const back = along + Math.sqrt(Math.max(0, hit.r * hit.r - perp2)); a.x -= ux * back * 0.85; a.z -= uz * back * 0.85;
          hitTarget(a, hit, ux, uz);
          if (a.perfect && hit.enemy && a.pierce > 0) { a.pierce--; (a.passed = a.passed || new Set()).add(hit.ref); continue; }   // perfect arrows pierce
          const ref = hit.ref, host = ref.M ? (ref.M.isObject3D ? ref.M : ref.M.g || ref.M.root) : ref.body || null;
          stick(a, host && host.isObject3D ? host : null, 0.3, hit.enemy ? 4 : 6); done = true; break;
        }
        const gy = world.heightAt(a.x, a.z), w = world.waterAt(a.x, a.z);
        if (w && a.y < w.level) {   // splash and sink
          particles.burst(a.x, w.level, a.z, 14, ['#e8f6ff', '#a8d8f0'], { s1: 2, up: 3, upR: 3, g: 14, size: 0.07, l1: 0.4 });
          ring(a.x, w.level + 0.03, a.z, 0, 1, 0, '#cfefff', 0.8, 0.5); ring(a.x, w.level + 0.03, a.z, 0, 1, 0, '#cfefff', 0.45, 0.35);
          sfx('splash'); if (G.onArrowLand) G.onArrowLand(a.x, a.z, a.el); remove(a); done = true; break;
        }
        let wall = null;
        if (a.y >= gy) for (const c of G.colliders) { const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz < c.r * c.r && a.y < world.heightAt(c.x, c.z) + (c.h || 2.5)) { wall = c; break; } }
        if (a.y < gy || wall) {
          a.x = ox; a.y = Math.max(oy, gy + 0.02); a.z = oz;
          landFx(a, a.x, a.y, a.z); sparks(a.x, a.y, a.z, ux, wall ? 0 : -0.6, uz, ELEM[a.el].col, 5, 3);
          sfx('thwack', a.power); if (G.onArrowLand) G.onArrowLand(a.x, a.z, a.el, wall);
          stick(a, null, wall ? 0.22 : 0.35, 7); done = true; break;
        }
      }
      if (done || !list.includes(a)) continue;
      if (a.t > a.life) { remove(a); continue; }
      place(a);
      a.hist.unshift(a.hist.pop().set(a.x, a.y, a.z)); drawTrail(a);
      if (Math.random() < (a.perfect ? 1 : 0.35)) particles.add.spawn({ x: a.x, y: a.y, z: a.z, vx: (Math.random() - 0.5) * 0.6, vy: Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.6, life: 0.3, size: a.perfect ? 0.1 : 0.06, col: new THREE.Color(ELEM[a.el].col), a: 0.9, drag: 4 });
    }
    updRings(dt);
  }
  function inScene(o) { while (o) { if (o === scene) return true; o = o.parent; } return false; }

  /* ---------- aim guide ---------- */
  // One thin line along the shot, hugging the ground, as twin-stick / top-down action games do. While the
  // draw is still building, two faint edges open out from the bow like a cone; they close into the line as
  // the draw fills, so the line itself shows charge. Perfect window: the line flashes white. If the shot
  // would hit something, the line stops there and a small soft dot marks it.
  const SEG = 32;
  const gGeo = new THREE.BufferGeometry(), gu = [], gIdx = [];
  for (let i = 0; i <= SEG; i++) gu.push(i / SEG, -1, i / SEG, 1);
  for (let i = 0; i < SEG; i++) { const k = i * 2; gIdx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  gGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3));
  gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gGeo.setIndex(gIdx);
  const gMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uLen: { value: 10 }, uTan: { value: 0.1 }, uOpen: { value: 1 }, uP: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uCol; uniform float uA, uLen, uTan, uOpen, uP; varying vec2 vU;
      void main(){
        float d = vU.x * uLen, hw = 0.07 + d * uTan + 0.04, x = abs(vU.y) * hw;   // metres across the strip
        float line = 1.0 - smoothstep(0.012, 0.035 + uP * 0.02, x);                 // crisp core
        float glow = (1.0 - smoothstep(0.0, 0.12, x)) * 0.35;                        // soft halo
        float edge = (1.0 - smoothstep(0.0, 0.022, abs(x - d * uTan))) * uOpen * 0.55;   // closing cone edges
        float fade = smoothstep(0.35, 1.3, d) * (1.0 - smoothstep(0.55, 1.0, vU.x));
        float a = max(line + glow, edge) * fade * uA;
        vec3 c = mix(uCol, vec3(1.0), 0.45 + uP * 0.55);
        gl_FragColor = vec4(c, a);
      }` });
  const guide = new THREE.Mesh(gGeo, gMat); guide.frustumCulled = false; guide.renderOrder = 3; scene.add(guide);
  const dotMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uTick: { value: 0 }, uR: { value: 0.6 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uCol; uniform float uA, uTick, uR, uT; varying vec2 vP;
      void main(){ float r = length(vP);
        float disc = 1.0 - smoothstep(0.08, 0.3, r);
        float ang = atan(vP.y, vP.x), q = abs(mod(ang + uT * 0.6, 1.5707963) - 0.785398);   // four ticks (Ashfall-style lock)
        float ring = (1.0 - smoothstep(0.03, 0.055, abs(r - uR))) * smoothstep(0.42, 0.5, q) * uTick;
        gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.5), max(disc * 0.9, ring) * uA); }` });
  const dot = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), dotMat); dot.renderOrder = 3; dot.frustumCulled = false; scene.add(dot);
  let gA = 0, gLen = 4, gLock = 0, gTick = 0;
  const gy = (x, z) => { const w = world.waterAt(x, z); return Math.max(world.heightAt(x, z), w ? w.level : -99) + 0.06; };

  // flat arrow flight (same numbers as spawn/update): distance until it meets the ground
  function flatRange(st) {
    const pw = Math.max(0.4, st.draw), sp = st.perfect ? 34 : 16 + pw * 14, dropT = st.perfect ? 0.9 : 0.4 + pw * 0.45, dx = Math.sin(st.yaw), dz = Math.cos(st.yaw);
    let x = st.x + dx * 0.7, z = st.z + dz * 0.7, y = (st.y ?? world.heightAt(st.x, st.z)) + 1.38, vy = 0.5, t = 0, d = 0.7; const H = 1 / 60;
    for (let k = 0; k < 240; k++) { t += H; vy -= (t < dropT ? GRAV_EARLY : GRAV_LATE) * H; x += dx * sp * H; z += dz * sp * H; y += vy * H; d += sp * H; if (y < world.heightAt(x, z)) break; }
    return clamp01(d, 2, 40);
  }
  const clamp01 = (v, a, b) => Math.max(a, Math.min(b, v));
  const aimEnd = new THREE.Vector3(); let aimEndOn = false;
  // st: { x, z, yaw, active, draw, perfect (in window), over (held too long), el }
  function updGuide(dt, st) {
    gA += ((st.active ? 1 : 0) - gA) * (1 - Math.exp(-(st.active ? 16 : 10) * dt));
    guide.visible = gA > 0.01; dot.visible = guide.visible && gLock > 0.02; if (!guide.visible) return;
    const dx = Math.sin(st.yaw), dz = Math.cos(st.yaw), want = flatRange(st);   // where the flat arrow really comes down
    gLen += (want - gLen) * (1 - Math.exp(-12 * dt));
    let L = gLen, lock = 0;
    for (const t of targets()) { const rx = t.x - st.x, rz = t.z - st.z, al = rx * dx + rz * dz; if (al < 0.5 || al > L + t.r) continue; const pp = Math.abs(rx * dz - rz * dx); if (pp < t.r + 0.15) { L = Math.max(0.8, al - Math.sqrt(Math.max(0, t.r * t.r - pp * pp))); lock = 1; } }
    for (const c of G.colliders) { const rx = c.x - st.x, rz = c.z - st.z, al = rx * dx + rz * dz; if (al < 0.5 || al > L + c.r) continue; const pp = Math.abs(rx * dz - rz * dx); if (pp < c.r) { L = Math.min(L, Math.max(0.8, al - Math.sqrt(Math.max(0, c.r * c.r - pp * pp)))); lock = 0; } }
    gLock += (lock - gLock) * (1 - Math.exp(-14 * dt));
    const open = 1 - Math.min(1, st.draw), tn = 0.13 * open;   // cone half-angle closes with the draw
    const pos = gGeo.attributes.position, px = dz, pz = -dx;
    for (let i = 0; i <= SEG; i++) {
      const sd = 0.5 + (L - 0.5) * i / SEG, x = st.x + dx * sd, z = st.z + dz * sd, w = 0.07 + sd * tn + 0.04;
      pos.setXYZ(i * 2, x - px * w, gy(x - px * w, z - pz * w), z - pz * w); pos.setXYZ(i * 2 + 1, x + px * w, gy(x + px * w, z + pz * w), z + pz * w);
    }
    pos.needsUpdate = true;
    const U = gMat.uniforms, perf = st.perfect ? 0.6 + Math.sin(performance.now() * 0.04) * 0.4 : 0;
    U.uCol.value.set(ELEM[st.el].col); U.uLen.value = L - 0.5; U.uTan.value = tn; U.uOpen.value = open; U.uP.value = perf;
    U.uA.value = gA * (0.55 + st.draw * 0.35) * (st.over ? 0.4 : 1);
    const ex = st.x + dx * L, ez = st.z + dz * L;
    if (st.active) { aimEnd.set(ex, gy(ex, ez), ez); aimEndOn = 'flat'; } else if (aimEndOn === 'flat') aimEndOn = false;
    dot.position.set(ex, gy(ex, ez) + 0.01, ez); dotMat.uniforms.uCol.value.set(ELEM[st.el].col); dotMat.uniforms.uA.value = gA * gLock * 0.9;
    gTick += ((st.assist && lock ? 1 : 0) - gTick) * (1 - Math.exp(-12 * dt)); dotMat.uniforms.uTick.value = gTick; dotMat.uniforms.uR.value = 0.55 + (1 - gTick) * 0.35; dotMat.uniforms.uT.value = performance.now() / 1000;
  }

  /* ---------- lob arc preview ---------- */
  // Simulates the exact ballistic path (same step and gravity as the arrow) until it hits a target, a wall,
  // the ground or water, and draws it as a dotted ribbon in the air plus a soft landing mark.
  // mode: 'full' (whole arc + landing), 'partial' (first part only: you judge the rest), 'off'.
  const ARC_N = 220;
  const arcGeo = new THREE.BufferGeometry(), arcIdx = [];
  for (let i = 0; i < ARC_N - 1; i++) { const k = i * 2; arcIdx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_N * 6), 3));
  arcGeo.setAttribute('dist', new THREE.BufferAttribute(new Float32Array(ARC_N * 2), 1)); arcGeo.setIndex(arcIdx);
  const arcMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uCut: { value: 999 }, uLen: { value: 1 } },
    vertexShader: 'attribute float dist; varying float vD; void main(){ vD = dist; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uCol; uniform float uA, uCut, uLen; varying float vD;
      void main(){
        float dash = smoothstep(0.0, 0.08, fract(vD / 0.55)) * (1.0 - smoothstep(0.42, 0.5, fract(vD / 0.55)));
        float a = (0.25 + 0.75 * dash) * smoothstep(0.3, 1.0, vD) * (1.0 - smoothstep(uCut * 0.65, uCut, vD)) * uA;
        gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.5), a);
      }` });
  const arc = new THREE.Mesh(arcGeo, arcMat); arc.frustumCulled = false; arc.renderOrder = 3; scene.add(arc);
  const landMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uA, uT; varying vec2 vP; void main(){ float r = length(vP) / 0.5; float core = 1.0 - smoothstep(0.15, 0.55, r); float halo = (1.0 - smoothstep(0.5, 1.0, r)) * (0.35 + 0.15 * sin(uT * 6.0)); gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.45), max(core, halo) * uA); }' });
  const land = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), landMat); land.renderOrder = 3; land.frustumCulled = false; scene.add(land);
  const aPts = Array.from({ length: ARC_N }, () => new THREE.Vector3()), av = new THREE.Vector3(), at2 = new THREE.Vector3();
  let arcA = 0, arcT = 0;
  // st: { active, x, y, z (launch), yaw, pitch, power, el, mode, tpp (third-person physics), a (opacity), landA (landing mark opacity) }
  function updArc(dt, st) {
    arcA += ((st.active && st.mode !== 'off' ? 1 : 0) - arcA) * (1 - Math.exp(-14 * dt)); arcT += dt;
    if (!st.active && aimEndOn === 'arc') aimEndOn = false;
    arc.visible = land.visible = arcA > 0.01; if (!arc.visible) return;
    const sp = st.speed || lobSpeed(st.power), dx = Math.sin(st.yaw), dz = Math.cos(st.yaw), ch = Math.cos(st.pitch);
    let x = st.x + dx * 0.7, y = st.y, z = st.z + dz * 0.7, vx = dx * sp * ch, vy = sp * Math.sin(st.pitch), vz = dz * sp * ch;
    const T = targets(), H = st.tpp ? 1 / 120 : 1 / 60, ph = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; let n = 0, hitT = false, end = null;
    aPts[n++].set(x, y, z);
    for (let k = 0; k < 7 / H && n < ARC_N; k++) {
      if (st.tpp) { Object.assign(ph, { x, y, z, vx, vy, vz }); arrowStep(ph, H); ({ x, y, z, vx, vy, vz } = ph); }
      else { vy -= G_ARC * H; x += vx * H; y += vy * H; z += vz * H; }
      let stop = false;
      for (const t of T) { const ddx = x - t.x, ddz = z - t.z; if (ddx * ddx + ddz * ddz < t.r * t.r && y > t.y - 0.2 && y < t.y + t.h + 0.3) { stop = true; hitT = true; break; } }
      const gyv = world.heightAt(x, z), w = world.waterAt(x, z);
      if (!stop && (y < gyv || (w && y < w.level))) { stop = true; y = Math.max(gyv, w ? w.level : gyv); }
      if (!stop) for (const c of G.colliders) { const ddx = x - c.x, ddz = z - c.z; if (ddx * ddx + ddz * ddz < c.r * c.r && y < world.heightAt(c.x, c.z) + (c.h || 2.5)) { stop = true; break; } }
      if (k % (st.tpp ? 4 : 2) === 0 || stop) aPts[n++].set(x, y, z);
      if (stop) { end = aPts[n - 1]; break; }
    }
    // camera-facing ribbon through the points
    const pos = arcGeo.attributes.position, dist = arcGeo.attributes.dist, cam = G.camera; let D = 0;
    for (let i = 0; i < ARC_N; i++) {
      const p = aPts[Math.min(i, n - 1)], q = aPts[Math.min(i + 1, n - 1)], o = aPts[Math.max(0, Math.min(i, n - 1) - 1)];
      if (i > 0 && i < n) D += aPts[i].distanceTo(aPts[i - 1]);
      av.subVectors(q, o); if (av.lengthSq() < 1e-8) av.set(dx, 0, dz);
      at2.subVectors(cam.position, p); const cw = st.tpp ? Math.min(0.09, Math.max(0.012, at2.length() * 0.0028)) : 0.045; av.cross(at2).normalize().multiplyScalar(cw);   // third person: about the same on-screen width near and far
      pos.setXYZ(i * 2, p.x + av.x, p.y + av.y, p.z + av.z); pos.setXYZ(i * 2 + 1, p.x - av.x, p.y - av.y, p.z - av.z);
      dist.setX(i * 2, D); dist.setX(i * 2 + 1, D);
    }
    pos.needsUpdate = true; dist.needsUpdate = true; arcGeo.setDrawRange(0, Math.max(0, (n - 1) * 6));
    const U = arcMat.uniforms; U.uCol.value.set(ELEM[st.el].col); U.uA.value = arcA * (st.a ?? 0.9); U.uCut.value = st.mode === 'partial' ? D * 0.45 : D + 1; U.uLen.value = D;
    if (st.active && end) { aimEnd.copy(end); aimEndOn = 'arc'; }
    land.visible = arc.visible && st.mode === 'full' && !!end && (st.landA ?? 1) > 0;
    if (end) { land.position.set(end.x, end.y + 0.05, end.z); land.scale.setScalar(hitT ? 1.3 : 1); landMat.uniforms.uCol.value.set(ELEM[st.el].col); landMat.uniforms.uA.value = arcA * (st.landA ?? 1); landMat.uniforms.uT.value = arcT; }
  }

  return { list, spawn, update, updGuide, updArc, ring, get aimEnd() { return aimEndOn ? aimEnd : null; } };
}
