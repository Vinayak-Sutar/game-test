// Archery: arrow projectiles and everything that makes a shot feel like a shot.
// - arrows: fletched model, spin, launch stretch, element-coloured ribbon trail, swept hits (no tunnelling)
// - impacts: arrows stick into targets / ground / walls at the hit angle and quiver, sparks fly back along
//   the shot, a shock ring pops, splash in water; misses arc down and land instead of vanishing
// - release: muzzle shock ring, air streaks, dust at the feet (the caller adds recoil + camera kick)
// - aim guide: ground chevrons along the shot that grow with the draw, flash at the perfect window and
//   snap onto whatever the shot would hit
import * as THREE from 'three';
import { ELEM } from './knight.js';
import { sfx } from '../core/audio.js';

const TRAIL_N = 14, MAX_STUCK = 40, GRAV_EARLY = 2.5, GRAV_LATE = 22, DROP_T = 0.85;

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
    const w0 = a.perfect ? 0.2 : 0.07 + a.power * 0.08, bright = a.perfect ? 1.6 : 0.6 + a.power * 0.6;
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
    const sp = o.perfect ? 58 : 30 + o.power * 16, dx = Math.sin(o.yaw), dz = Math.cos(o.yaw);
    const a = { g, spin, x: o.x + dx * 0.7, y: o.y, z: o.z + dz * 0.7, vx: dx * sp, vy: 0.5, vz: dz * sp, el: o.el, perfect: o.perfect, power: o.power, pierce: o.perfect ? 2 : 0,
      dmg: o.dmg, t: 0, stuck: 0, stuckT: 0, quiv: 0, host: null, trail: makeTrail(), trailK: 1, hist: [], spinA: Math.random() * 6, life: 3.2 };
    for (let i = 0; i < TRAIL_N; i++) a.hist.push(new THREE.Vector3(a.x, a.y, a.z));
    list.push(a); place(a);
    // release: shock ring at the bow, air streaks along the shot, dust kicked up at the feet
    const c = ELEM[o.el].col, mx = o.x + dx * 0.9, mz = o.z + dz * 0.9;
    ring(mx, o.y, mz, dx, 0, dz, o.perfect ? '#fff4d8' : c, o.perfect ? 1.1 : 0.45 + o.power * 0.35, o.perfect ? 0.32 : 0.2);
    if (o.perfect) ring(mx + dx * 1.2, o.y, mz + dz * 1.2, dx, 0, dz, c, 0.7, 0.4);
    const n = o.perfect ? 14 : 5 + Math.round(o.power * 5);
    for (let i = 0; i < n; i++) {
      const s = sp * (0.25 + Math.random() * 0.35), j = (Math.random() - 0.5) * 0.5;
      particles.add.spawn({ x: mx, y: o.y + (Math.random() - 0.5) * 0.2, z: mz, vx: (dx + dz * j) * s, vy: (Math.random() - 0.3) * 1.5, vz: (dz - dx * j) * s, drag: 9, life: 0.12 + Math.random() * 0.12, size: 0.05 + Math.random() * 0.05, a: 1, col: new THREE.Color(Math.random() < 0.5 ? '#fff4d8' : c) });
    }
    if (o.ground != null && o.y - o.ground < 1.7) particles.puff(o.x - dx * 0.3, o.ground, o.z - dz * 0.3, o.perfect ? 5 : 2, '#b8a68a', { s: o.perfect ? 2.2 : 1.2 });
    sfx('twang', o.power); sfx('loose', o.perfect ? 1 : o.power);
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
    t.hit(a.dmg, a.vx, a.vz, big ? 6 : 2 + a.power * 1.5, a);
    onHitFx(a.x, a.y, a.z, a.el, big);
    sparks(a.x, a.y, a.z, ux, 0, uz, c, big ? 18 : 10, big ? 9 : 6);
    ring(a.x, a.y, a.z, -ux, 0, -uz, big ? '#ffffff' : c, big ? 1.4 : 0.7, big ? 0.3 : 0.2);
    G.flash(a.x, a.y, a.z, big ? '#fff2c8' : c, big ? 12 : 5, big ? 0.3 : 0.18);
    G.hitstop(big ? 0.09 : 0.03 + a.power * 0.025); G.shake(big ? 0.36 : 0.12 + a.power * 0.08); sfx('hit', big); sfx('pierce', big);
    if (G.kick) G.kick(ux, uz, big ? 0.35 : 0.12);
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
      const steps = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vz) * dt / 0.3)), h = dt / steps;
      let done = false;
      for (let s = 0; s < steps && !done; s++) {
        const ox = a.x, oy = a.y, oz = a.z;
        a.vy -= (a.t < DROP_T ? GRAV_EARLY : GRAV_LATE) * h;
        a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h;
        const sp = Math.hypot(a.vx, a.vz) || 1, ux = a.vx / sp, uz = a.vz / sp;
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
          sfx('thwack', a.power); if (G.onArrowLand) G.onArrowLand(a.x, a.z, a.el);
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
  const SEG = 28;
  const gGeo = new THREE.BufferGeometry(), gu = [], gIdx = [];
  for (let i = 0; i <= SEG; i++) gu.push(i / SEG, -1, i / SEG, 1);
  for (let i = 0; i < SEG; i++) { const a = i * 2; gIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  gGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3));
  gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gGeo.setIndex(gIdx);
  const gMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 }, uLen: { value: 10 }, uP: { value: 0 }, uLock: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uCol; uniform float uA, uT, uLen, uP, uLock; varying vec2 vU;
      void main(){
        float d = vU.x * uLen, side = abs(vU.y);
        float chev = fract(d / 0.85 - side * 0.45 - uT * 2.4);          // chevrons marching outward
        float band = smoothstep(0.0, 0.12, chev) * (1.0 - smoothstep(0.32, 0.46, chev));
        float edge = smoothstep(1.0, 0.75, side);
        float fadeIn = smoothstep(0.0, 1.2, d), fadeOut = 1.0 - smoothstep(0.75, 1.0, vU.x);
        float core = (1.0 - smoothstep(0.0, 0.18, side)) * 0.25;          // faint centre line
        float a = (band * 0.9 + core) * edge * fadeIn * fadeOut * uA;
        vec3 c = mix(uCol, vec3(1.0), 0.3 + uP * 0.6 + uLock * 0.2);
        gl_FragColor = vec4(c * (1.15 + uP * 1.2), a);
      }` });
  const guide = new THREE.Mesh(gGeo, gMat); guide.frustumCulled = false; guide.renderOrder = 3; scene.add(guide);
  const retMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
  const ret = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 4, 1), retMat); ret.rotation.x = -Math.PI / 2; ret.renderOrder = 3; scene.add(ret);
  let gA = 0, gT = 0, gLen = 4;
  const gy = (x, z) => { const w = world.waterAt(x, z); return Math.max(world.heightAt(x, z), w ? w.level : -99) + 0.08; };

  // st: { x, z, yaw, active, draw, perfect (in window), over (held too long), el }
  function updGuide(dt, st) {
    gA += ((st.active ? 1 : 0) - gA) * (1 - Math.exp(-(st.active ? 18 : 10) * dt)); gT += dt;
    guide.visible = ret.visible = gA > 0.01; if (!guide.visible) return;
    const dx = Math.sin(st.yaw), dz = Math.cos(st.yaw), want = 5 + st.draw * 11 + (st.perfect ? 4 : 0);
    gLen += (want - gLen) * (1 - Math.exp(-14 * dt));
    // stop at the first thing the shot would hit: a target (lock on) or a wall
    let L = gLen, lock = 0;
    for (const t of targets()) { const rx = t.x - st.x, rz = t.z - st.z, al = rx * dx + rz * dz; if (al < 0.5 || al > L + t.r) continue; const pp = Math.abs(rx * dz - rz * dx); if (pp < t.r + 0.15) { L = Math.max(0.8, al - Math.sqrt(Math.max(0, t.r * t.r - pp * pp))); lock = 1; } }
    for (const c of G.colliders) { const rx = c.x - st.x, rz = c.z - st.z, al = rx * dx + rz * dz; if (al < 0.5 || al > L + c.r) continue; const pp = Math.abs(rx * dz - rz * dx); if (pp < c.r) { L = Math.min(L, Math.max(0.8, al - Math.sqrt(Math.max(0, c.r * c.r - pp * pp)))); lock = 0; } }
    const pos = gGeo.attributes.position, w0 = 0.42 - st.draw * 0.16, px = dz, pz = -dx;
    for (let i = 0; i <= SEG; i++) {
      const s = 0.6 + (L - 0.6) * i / SEG, x = st.x + dx * s, z = st.z + dz * s, w = w0 * (1 - 0.35 * i / SEG);
      pos.setXYZ(i * 2, x - px * w, gy(x - px * w, z - pz * w), z - pz * w); pos.setXYZ(i * 2 + 1, x + px * w, gy(x + px * w, z + pz * w), z + pz * w);
    }
    pos.needsUpdate = true;
    const U = gMat.uniforms; U.uCol.value.set(ELEM[st.el].col); U.uLen.value = L; U.uT.value = gT; U.uP.value = st.perfect ? 0.6 + Math.sin(gT * 40) * 0.4 : 0; U.uLock.value = lock;
    U.uA.value = gA * (0.55 + st.draw * 0.4) * (st.over ? 0.45 : 1);
    const ex = st.x + dx * L, ez = st.z + dz * L;
    ret.position.set(ex, gy(ex, ez) + 0.01, ez); ret.rotation.z = st.yaw + gT * (lock ? 3 : 1);
    ret.scale.setScalar((lock ? 1.25 : 0.8) * (1 + (st.perfect ? Math.sin(gT * 40) * 0.12 : 0)));
    retMat.color.set(st.perfect ? '#ffffff' : ELEM[st.el].col); retMat.opacity = gA * (lock ? 1 : 0.6) * (st.over ? 0.5 : 1);
  }

  return { list, spawn, update, updGuide, ring };
}
