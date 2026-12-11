// VFX library. Every effect is a small mesh with a tiny shader (or a burst of particles) that runs its own clock and
// removes itself. Colours go above 1 on purpose: the HDR target and the bloom pass turn them into glow.
//   particles: add (additive glow, sparks, fire) · alpha (smoke, dust, debris)
//   meshes:    ring (shockwave) · decal (scorch, frost, cracks that cool) · circle (spinning magic circle)
//              slash (crescent sweep) · pillar (rising column) · vortex (swirling disc) · beam (lightning)
//              trail (ribbon behind a moving thing) · spike (ice crystal) · core (fresnel orb)
//   lights:    a fixed pool of point lights (no shader recompiles), flashed and faded
//   screen:    shake, ripples (screen-space distortion rings), chromatic pulse, hitstop
import * as THREE from 'three';
import { makeAtlas, makeDecals, makeNoiseTex, TILE, DECALS } from './textures.js';
import { createParticles } from './particles.js';

export { TILE };
const rnd = (a, b) => a + Math.random() * (b - a);
const easeOut = t => 1 - (1 - t) ** 3, easeOutBack = t => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const UP = new THREE.Vector3(0, 1, 0);
const col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

const VS_UV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const VS_RIM = `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;

// shockwave ring on a plane (uv centred at 0.5): a noisy hot front with a hazy wake
const RING_FS = `uniform sampler2D uN; uniform float uP, uA, uW, uSeed; uniform vec3 uCol; varying vec2 vUv;
void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float ang = atan(p.y, p.x);
  float n = texture2D(uN, vec2(ang * 0.3 + uSeed, uP * 0.6)).r; float d = r - uP * (0.92 + 0.16 * n);
  float front = exp(-(d / uW) * (d / uW) * 3.0), dc = d / (uW * 0.28), core = exp(-dc * dc);
  float wake = d < 0.0 ? exp(d / (uW * 2.2)) * 0.35 : 0.0;
  float br = smoothstep(0.25, 0.75, texture2D(uN, p * 0.8 + uSeed - uP * 0.3).g);
  float a = (front * (0.55 + 0.45 * br) + wake * br + core) * uA;
  gl_FragColor = vec4(mix(uCol, vec3(1.0) * length(uCol), core * 0.5), a); }`;
// crescent slash: uv.x along the swing (0 start → 1 end), uv.y across (0 inner → 1 outer / blade tip)
const SLASH_FS = `uniform sampler2D uN; uniform float uP, uA, uSeed; uniform vec3 uCol; varying vec2 vUv;
void main(){ float head = uP * 1.35; float behind = head - vUv.x; if (behind < 0.0) discard;
  float tail = exp(-behind * 3.2); float n = texture2D(uN, vec2(vUv.x * 1.5 - uP * 1.4 + uSeed, vUv.y * 0.9)).r;
  float prof = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
  float ey = (1.0 - vUv.y) / 0.12; float edge = exp(-ey * ey);
  float streak = smoothstep(0.35, 0.8, texture2D(uN, vec2(vUv.x * 0.6 + uSeed, vUv.y * 4.0)).b + edge * 0.6);
  float a = tail * prof * (0.35 + streak * 0.9) * uA * (0.75 + n * 0.5);
  float hot = edge * exp(-behind * 7.0);
  gl_FragColor = vec4(uCol * (0.7 + streak * 0.6) + vec3(1.0) * hot * 2.5, a); }`;
// rising column: uv.x around, uv.y up. Noise scrolls upward, fades at both ends, brighter where it faces the eye
const PILLAR_FS = `uniform sampler2D uN; uniform float uT, uA, uSeed, uSpeed; uniform vec3 uCol; varying vec2 vUv; varying vec3 vN, vV;
void main(){ float n = texture2D(uN, vec2(vUv.x * 2.0 + uSeed, vUv.y * 0.8 - uT * uSpeed)).r; float n2 = texture2D(uN, vec2(vUv.x * 5.0 - uSeed, vUv.y * 1.6 - uT * uSpeed * 1.7)).g;
  float f = clamp(abs(dot(vN, vV)), 0.0, 1.0); float body = pow(f, 1.5);
  float h = smoothstep(0.0, 0.08, vUv.y) * pow(1.0 - vUv.y, 1.6);
  float a = h * (body * 0.6 + 0.4) * smoothstep(0.25, 0.75, n * 0.65 + n2 * 0.55) * uA;
  gl_FragColor = vec4(uCol * (0.6 + n2), a); }`;
// swirling disc: polar spiral arms rotating inward
const VORTEX_FS = `uniform sampler2D uN; uniform float uT, uA, uSpin; uniform vec3 uCol, uCol2; varying vec2 vUv;
void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x);
  float sw = a + uT * uSpin + log(r + 0.05) * 3.2; float n = texture2D(uN, vec2(sw / 6.2832 * 3.0, r * 0.7 - uT * 0.4)).r;
  float arms = pow(0.5 + 0.5 * sin(sw * 3.0 + n * 4.0), 2.0);
  float rim = smoothstep(1.0, 0.75, r) * smoothstep(0.08, 0.35, r);
  float v = arms * rim * (0.5 + n);
  gl_FragColor = vec4(mix(uCol2, uCol, smoothstep(0.2, 0.9, r)) * (0.6 + v), v * uA); }`;
// fresnel orb core (fireball, lightning orb, holy motes)
const CORE_FS = `uniform sampler2D uN; uniform float uT, uA; uniform vec3 uCol, uHot; varying vec2 vUv; varying vec3 vN, vV;
void main(){ float f = clamp(1.0 - abs(dot(vN, vV)), 0.0, 1.0); float n = texture2D(uN, vUv * vec2(2.0, 1.0) + vec2(uT * 0.7, -uT * 1.3)).r;
  float core = pow(1.0 - f, 2.5); vec3 c = mix(uCol * (0.6 + n * 0.8), uHot, core);
  gl_FragColor = vec4(c, (core + pow(f, 1.5) * (0.4 + n)) * uA); }`;
// ribbon (beam, trail): uv.x along, uv.y across. Gaussian profile, a white-hot core
const RIBBON_FS = `uniform float uA, uCore; uniform vec3 uCol; varying vec2 vUv; varying float vFade;
void main(){ float d = abs(vUv.y - 0.5) * 2.0; float glow = exp(-d * d * 3.5), core = exp(-d * d * 40.0);
  gl_FragColor = vec4(uCol * glow + vec3(1.0) * core * uCore, (glow * 0.8 + core) * uA * vFade); }`;
const RIBBON_VS = 'attribute float fade; varying vec2 vUv; varying float vFade; void main(){ vUv = uv; vFade = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

export function createFX(scene, camera) {
  const atlas = makeAtlas(), noise = makeNoiseTex(); makeDecals();
  const add = createParticles(atlas, 5000, THREE.AdditiveBlending), alpha = createParticles(atlas, 1400, THREE.NormalBlending);
  scene.add(add.mesh, alpha.mesh);
  const live = [];
  // the floor under a point (set per region by setGround): every effect's y is a height above it, unless o.abs
  let gy = null; const G0 = (x, z, o) => (gy && !(o && o.abs) ? gy(x, z) : 0);
  const setGround = fn => { gy = fn; add.ground = fn; alpha.ground = fn; };
  const U = o => { const u = { uN: { value: noise } }; for (const k in o) u[k] = { value: o[k] }; return u; };
  const shader = (fs, vs, uniforms, blending = THREE.AdditiveBlending, side = THREE.DoubleSide) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: U(uniforms), transparent: true, depthWrite: false, blending, side });
  const run = (obj, dur, fn, onEnd) => { const e = { obj, t: 0, dur, fn, onEnd, dead: false }; if (obj) scene.add(obj); live.push(e); return e; };
  const planeGeo = new THREE.PlaneGeometry(2, 2); planeGeo.rotateX(-Math.PI / 2);

  /* ---------------------------------------------------------------- particle helpers */
  const P = {
    add: add.emit, alpha: alpha.emit,
    // radial sparks (stretched along velocity)
    sparks(x, y, z, c, n = 20, sp = 8, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, e = rnd(o.elo ?? -0.1, o.ehi ?? 0.9), s = sp * rnd(0.4, 1.1), ce = Math.cos(e);
      add.emit({ x, y, z, vx: Math.cos(a) * ce * s + (o.dx || 0), vy: Math.sin(e) * s, vz: Math.sin(a) * ce * s + (o.dz || 0), life: rnd(0.25, 0.6) * (o.life || 1), size: o.size ?? 0.07, tile: TILE.spark, stretch: o.stretch ?? 0.05, col: c, col1: o.col1 ?? c, k: o.k ?? 4, k1: 1, g: o.g ?? 12, drag: o.drag ?? 2.5, floor: 0.02, bounce: 0.35 }); } },
    // big soft flash (a few stacked glows + a star)
    flash(x, y, z, c, s = 2, life = 0.22) { add.emit({ x, y, z, life, size: s, size1: s * 1.6, tile: TILE.glow, col: c, k: 3.5, a: 1, fadeIn: 0.01 }); add.emit({ x, y, z, life: life * 0.7, size: s * 0.6, size1: s * 0.9, tile: TILE.glow, col: '#ffffff', k: 4, fadeIn: 0.01 });
      add.emit({ x, y, z, life: life * 0.9, size: s * 1.6, size1: s * 2.4, tile: TILE.star, col: c, k: 2.5, rot: Math.random(), fadeIn: 0.01 }); },
    smoke(x, y, z, c, n = 8, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = rnd(0.5, 1.6) * (o.sp || 1);
      alpha.emit({ x: x + rnd(-0.3, 0.3), y: y + rnd(0, 0.3), z: z + rnd(-0.3, 0.3), vx: Math.cos(a) * s, vy: rnd(0.6, 1.8) * (o.up || 1), vz: Math.sin(a) * s, life: rnd(1, 2.2) * (o.life || 1), size: (o.size || 0.9) * rnd(0.7, 1.2), size1: (o.size || 0.9) * rnd(2, 3), tile: Math.random() < 0.5 ? TILE.smoke : TILE.smoke2, col: c, col1: o.col1 ?? c, a: o.a ?? 0.55, drag: 1.4, rotV: rnd(-0.8, 0.8), fadeIn: 0.15, turb: 0.6 }); } },
    // fire: flame tongues rising and cooling (white-yellow → orange → deep red), with embers
    fire(x, y, z, s = 1, o = {}) { const n = o.n ?? 3; for (let i = 0; i < n; i++) add.emit({ x: x + rnd(-0.25, 0.25) * s, y: y + rnd(0, 0.2) * s, z: z + rnd(-0.25, 0.25) * s, vx: rnd(-0.3, 0.3) + (o.vx || 0), vy: rnd(1.5, 3.2) * s, vz: rnd(-0.3, 0.3) + (o.vz || 0), life: rnd(0.35, 0.7), size: rnd(0.45, 0.8) * s, size1: 0.1 * s, tile: TILE.flame, rot: rnd(-0.3, 0.3), col: o.c0 ?? '#ffd27a', col1: o.c1 ?? '#ff2a08', k: 2.6, k1: 1.2, drag: 1.5, fadeIn: 0.05 });
      if (Math.random() < 0.35 * n) add.emit({ x, y: y + 0.3 * s, z, vx: rnd(-1, 1), vy: rnd(2, 4) * s, vz: rnd(-1, 1), life: rnd(0.6, 1.4), size: 0.05, tile: TILE.ember, col: '#ffb050', col1: '#ff3a10', k: 4, drag: 1, turb: 6, g: -0.5 }); },
    embers(x, y, z, c, n = 12, sp = 3) { for (let i = 0; i < n; i++) add.emit({ x, y, z, vx: rnd(-sp, sp), vy: rnd(1, sp * 1.4), vz: rnd(-sp, sp), life: rnd(0.8, 1.8), size: rnd(0.04, 0.08), tile: TILE.ember, col: c, k: 4, drag: 1.2, turb: 7, g: 1 }); },
    debris(x, y, z, c, n = 12, sp = 6) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; alpha.emit({ x, y, z, vx: Math.cos(a) * rnd(1, sp), vy: rnd(3, sp * 1.4), vz: Math.sin(a) * rnd(1, sp), life: rnd(0.8, 1.4), size: rnd(0.07, 0.17), tile: TILE.shard, col: c, a: 1, g: 22, drag: 0.4, rotV: rnd(-14, 14), floor: 0.05, bounce: 0.3, fadeIn: 0.01 }); } },
    // motes spiralling around a point (charge-ups)
    gather(x, y, z, c, r = 1.6, n = 2) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, rr = r * rnd(0.7, 1.2), py = y + rnd(-0.6, 0.8); const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      const L = 0.32; add.emit({ x: px, y: py, z: pz, vx: (x - px) / L, vy: (y - py) / L, vz: (z - pz) / L, life: L, size: 0.08, tile: TILE.spark, stretch: 0.04, col: c, k: 4, drag: 0 }); } },
  };

  /* ---------------------------------------------------------------- lights */
  const LIGHTS = []; for (let i = 0; i < 10; i++) { const l = new THREE.PointLight('#fff', 0, 10, 1.6); l.position.set(0, -50, 0); scene.add(l); LIGHTS.push({ l, t: 0, dur: 0, i0: 0, follow: null, hold: false }); }
  function light(x, y, z, c, i = 20, dist = 10, dur = 0.3, follow = null) {
    const free = LIGHTS.filter(q => !q.hold); if (!free.length) return { l: new THREE.PointLight() };
    const L = free.find(q => q.t >= q.dur) || free.reduce((a, b) => (a.i0 * (1 - a.t / a.dur) < b.i0 * (1 - b.t / b.dur) ? a : b));
    L.l.color.set(c); L.l.position.set(x, y + (follow ? 0 : G0(x, z)), z); L.l.distance = dist; L.i0 = i; L.t = 0; L.dur = dur; L.follow = follow; L.hold = false; L.l.intensity = i; return L;
  }
  // a light held until released (projectiles, channels): returns a handle with .set(x,y,z) and .release(fadeTime)
  function heldLight(c, i, dist) { const L = light(0, -50, 0, c, i, dist, 1e9); L.hold = true; return { L, set(x, y, z, k = 1) { L.l.position.set(x, y, z); L.l.intensity = i * k; }, release(fade = 0.15) { L.hold = false; L.i0 = L.l.intensity; L.t = 0; L.dur = fade; } }; }

  /* ---------------------------------------------------------------- screen */
  const screen = { trauma: 0, ripples: [], ab: 0, stop: 0, flashCol: new THREE.Color(), flashA: 0 };
  const shake = a => { screen.trauma = Math.min(1, screen.trauma + a); };
  const ripple = (x, y, z, str = 0.04, dur = 0.6, size = 0.35) => { screen.ripples.push({ p: new THREE.Vector3(x, y + G0(x, z), z), str, dur, size, t: 0 }); if (screen.ripples.length > 4) screen.ripples.shift(); };
  const hitstop = t => { screen.stop = Math.max(screen.stop, t); };
  const aberr = a => { screen.ab = Math.max(screen.ab, a); };
  const tint = (c, a) => { screen.flashCol.set(c); screen.flashA = Math.max(screen.flashA, a); };

  /* ---------------------------------------------------------------- meshes */
  function ring(x, z, o = {}) {
    const R = o.r ?? 4, m = new THREE.Mesh(planeGeo, shader(RING_FS, VS_UV, { uP: 0, uA: 1, uW: o.w ?? 0.12, uSeed: Math.random() * 10, uCol: col(o.col ?? '#ffb060', o.k ?? 3) }));
    m.position.set(x, (o.y ?? 0) + 0.06 + G0(x, z, o), z); m.scale.setScalar(R); m.renderOrder = 6;
    if (o.vertical) { m.rotation.set(o.pitch ?? Math.PI / 2, o.yaw ?? 0, 0, 'YXZ'); }
    return run(m, o.dur ?? 0.5, (e, k) => { const u = m.material.uniforms; u.uP.value = (o.ease ?? easeOut)(k); u.uA.value = (1 - k) ** 1.2; });
  }
  // ground decal. kind: tex name; o.add → additive glow layer (cracks/pool) whose colour cools over time
  function decal(x, z, kind, o = {}) {
    const additive = !!o.add, c0 = col(o.col ?? (additive ? '#ffb050' : '#000000'), o.k ?? 1), c1 = col(o.col1 ?? (additive ? '#ff2a00' : o.col ?? '#000'), o.k1 ?? (additive ? 0.6 : o.k ?? 1));
    const mat = new THREE.MeshBasicMaterial({ map: DECALS[kind], color: c0.clone(), transparent: true, opacity: o.a ?? 0.85, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2 - Math.random() * 2, toneMapped: !additive ? true : true });
    const m = new THREE.Mesh(planeGeo, mat); m.position.set(x, 0.03 + Math.random() * 0.01 + G0(x, z, o), z); m.rotation.y = o.rot ?? Math.random() * 6.28; m.scale.setScalar(o.r ?? 2); m.renderOrder = additive ? 4 : 2;
    const dur = o.dur ?? 6, fi = o.fadeIn ?? 0.05, grow = o.grow ?? 0;
    return run(m, dur, (e, k, t) => { const a = Math.min(1, t / fi) * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4); mat.opacity = (o.a ?? 0.85) * a; if (additive) mat.color.copy(c0).lerp(c1, Math.min(1, k * 1.4)).multiplyScalar(1 - k * 0.5);
      if (grow) m.scale.setScalar((o.r ?? 2) * (1 + grow * easeOut(Math.min(1, t / 0.3)) - grow)); if (o.spin) m.rotation.y += o.spin * e.dt; });
  }
  function circle(x, z, o = {}) {   // magic circle: spins, flares in, fades
    const mat = new THREE.MeshBasicMaterial({ map: DECALS.circle, color: col(o.col ?? '#ffb060', o.k ?? 2.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const m = new THREE.Mesh(planeGeo, mat); m.position.set(x, 0.05 + G0(x, z, o), z); m.scale.setScalar(o.r ?? 2); m.renderOrder = 5;
    const dur = o.dur ?? 1.2;
    return run(m, dur, (e, k, t) => { const inn = Math.min(1, t / 0.15), out = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1; mat.opacity = inn * out; m.rotation.y += (o.spin ?? 1.2) * e.dt; m.scale.setScalar((o.r ?? 2) * (0.6 + 0.4 * easeOutBack(inn))); if (o.follow) { m.position.x = o.follow.x; m.position.z = o.follow.z; } });
  }
  // crescent arc in the ground plane around (x,z), swinging from yaw a0 by arc radians; tilt rolls it out of the plane
  const arcGeo = (r0, r1, arc, seg = 40) => { const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) { const u = i / seg, a = u * arc; for (const [j, r] of [[0, r0], [1, r1]]) { pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); uv.push(u, j); } }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
  function slash(x, y, z, o = {}) {
    const arc = o.arc ?? 2.6, r1 = o.r ?? 2.6, r0 = r1 * (o.inner ?? 0.45), g = arcGeo(r0, r1, arc);
    const m = new THREE.Mesh(g, shader(SLASH_FS, VS_UV, { uP: 0, uA: 1, uSeed: Math.random() * 10, uCol: col(o.col ?? '#ffe0b0', o.k ?? 2.5) }));
    const piv = new THREE.Group(); piv.position.set(x, y + G0(x, z, o), z); piv.rotation.order = 'YXZ'; piv.rotation.y = (o.yaw ?? 0); piv.rotation.z = o.roll ?? 0; piv.rotation.x = o.pitch ?? 0; piv.add(m);
    // chop: an overhead swing in the vertical plane of the facing (from above and behind, down to the ground in front)
    if (o.chop) { piv.rotation.z = Math.PI / 2; piv.rotation.x = o.tilt ?? -0.75; }
    // a0: swing start relative to the facing (sweeping clockwise when flip)
    m.rotation.y = (o.flip ? arc / 2 : -arc / 2); if (o.flip) m.scale.x = -1;
    m.renderOrder = 9;
    return run(piv, o.dur ?? 0.32, (e, k) => { const u = m.material.uniforms; u.uP.value = easeOut(Math.min(1, k * 1.25)); u.uA.value = k < 0.55 ? 1 : (1 - (k - 0.55) / 0.45) ** 1.5; }, () => g.dispose());
  }
  const pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); pillarGeo.translate(0, 0.5, 0);
  function pillar(x, z, o = {}) {
    const m = new THREE.Mesh(pillarGeo, shader(PILLAR_FS, VS_RIM, { uT: 0, uA: 0, uSeed: Math.random() * 10, uSpeed: o.speed ?? 1.2, uCol: col(o.col ?? '#ffb060', o.k ?? 2.5) }));
    const r = o.r ?? 1, h = o.h ?? 6; m.position.set(x, (o.y ?? 0) + G0(x, z, o), z); m.scale.set(r, h, r); m.renderOrder = 7;
    const dur = o.dur ?? 0.8;
    return run(m, dur, (e, k, t) => { const u = m.material.uniforms; u.uT.value = t; const inn = Math.min(1, t / (o.rise ?? 0.08)); u.uA.value = inn * (1 - k) ** (o.fall ?? 1.4);
      m.scale.set(r * (o.squeeze ? 1 - 0.7 * k : 1 + (o.widen ?? 0.2) * k), h * (o.grow ? easeOut(inn) : 1), r * (o.squeeze ? 1 - 0.7 * k : 1 + (o.widen ?? 0.2) * k)); });
  }
  function vortex(x, z, o = {}) {
    const m = new THREE.Mesh(planeGeo, shader(VORTEX_FS, VS_UV, { uT: 0, uA: 0, uSpin: o.spin ?? 3, uCol: col(o.col ?? '#b05aff', o.k ?? 2.4), uCol2: col(o.col2 ?? '#ffffff', 1.5) }));
    m.position.set(x, (o.y ?? 0) + 0.08 + G0(x, z, o), z); m.scale.setScalar(o.r ?? 3); m.renderOrder = 6;
    const dur = o.dur ?? 2;
    return run(m, dur, (e, k, t) => { const u = m.material.uniforms; u.uT.value = t; u.uA.value = Math.min(1, t / 0.2) * (k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1); if (o.follow) { m.position.x = o.follow.x; m.position.z = o.follow.z; } });
  }
  const sphereGeo = new THREE.SphereGeometry(1, 24, 16);
  // fresnel orb that follows a target object ({x,y,z}) until its .done is set
  function core(target, o = {}) {
    const m = new THREE.Mesh(sphereGeo, shader(CORE_FS, VS_RIM, { uT: 0, uA: 1, uCol: col(o.col ?? '#ff7a20', o.k ?? 2.5), uHot: col(o.hot ?? '#fff2c0', o.hk ?? 4) }));
    m.scale.setScalar(o.r ?? 0.35); m.renderOrder = 9;
    return run(m, 1e9, (e, k, t) => { m.material.uniforms.uT.value = t; m.position.set(target.x, target.y, target.z); const pul = 1 + Math.sin(t * 30) * 0.06; m.scale.setScalar((o.r ?? 0.35) * pul * (target.scale ?? 1)); if (target.done) e.dead = true; });
  }

  /* ---------------------------------------------------------------- ribbons: lightning beams and trails */
  const camDir = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), side = new THREE.Vector3();
  function ribbonMesh(N, c, k, core) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2), fade = new Float32Array(N * 2), idx = [];
    for (let i = 0; i < N; i++) { uv[i * 4] = i / (N - 1); uv[i * 4 + 1] = 0; uv[i * 4 + 2] = i / (N - 1); uv[i * 4 + 3] = 1; }
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('fade', new THREE.BufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const m = new THREE.Mesh(g, shader(RIBBON_FS, RIBBON_VS, { uA: 1, uCore: core, uCol: col(c, k) })); m.frustumCulled = false; m.renderOrder = 11;
    // pts: array of Vector3, widths: fn(i) → width, fades: fn(i) → 0..1
    m.userData.set = (pts, wfn, ffn) => { camera.getWorldDirection(camDir);
      for (let i = 0; i < N; i++) { const p = pts[Math.min(i, pts.length - 1)], q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)];
        tmp.subVectors(q, r); if (tmp.lengthSq() < 1e-8) tmp.set(1, 0, 0); side.crossVectors(tmp, camDir).normalize().multiplyScalar(wfn(i) * 0.5);
        pos.set([p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z], i * 6); const f = ffn(i); fade[i * 2] = f; fade[i * 2 + 1] = f; }
      g.attributes.position.needsUpdate = true; g.attributes.fade.needsUpdate = true; };
    return m;
  }
  // jagged lightning between two points (re-jagged every few frames). o.branches adds forks
  function jag(a, b, n, amp) { const pts = []; tmp2.subVectors(b, a); const L = tmp2.length(), perpA = new THREE.Vector3().crossVectors(tmp2, UP).normalize(); if (perpA.lengthSq() < 0.1) perpA.set(1, 0, 0); const perpB = new THREE.Vector3().crossVectors(tmp2, perpA).normalize();
    for (let i = 0; i < n; i++) { const u = i / (n - 1), env = Math.sin(u * Math.PI) ** 0.7, j = (Math.random() - 0.5) * amp * L * 0.12 * env, j2 = (Math.random() - 0.5) * amp * L * 0.12 * env;
      pts.push(new THREE.Vector3().lerpVectors(a, b, u).addScaledVector(perpA, j).addScaledVector(perpB, j2)); } return pts; }
  function beam(a, b, o = {}) {
    const A = a.clone(), B = b.clone(), L = A.distanceTo(B), N = Math.max(6, Math.min(40, Math.round(L * 2.5)));
    const glow = ribbonMesh(N, o.col ?? '#8ac8ff', o.k ?? 2.5, 0), coreM = ribbonMesh(N, o.col ?? '#8ac8ff', 1, 2.5);
    const grp = new THREE.Group(); grp.add(glow, coreM);
    const forks = [];
    if (o.branches) for (let i = 0; i < o.branches; i++) { const u = rnd(0.2, 0.8), s = new THREE.Vector3().lerpVectors(A, B, u), e = s.clone().add(new THREE.Vector3(rnd(-1, 1), rnd(-0.6, 0.8), rnd(-1, 1)).multiplyScalar(L * rnd(0.15, 0.3)));
      const fm = ribbonMesh(8, o.col ?? '#8ac8ff', (o.k ?? 2.5) * 0.7, 1.5); grp.add(fm); forks.push({ fm, s, e }); }
    let pts = null, jt = 0; const dur = o.dur ?? 0.25, w = o.w ?? 0.5;
    return run(grp, dur, (e, k) => { jt -= e.dt; if (!pts || jt <= 0) { jt = o.rejag ?? 0.04; pts = jag(A, B, N, o.amp ?? 1); for (const f of forks) f.pts = jag(f.s, f.e, 8, 1.6); }
      const fade = (1 - k) ** 0.6, flick = 0.75 + Math.random() * 0.5;
      glow.userData.set(pts, () => w * flick, () => fade); coreM.userData.set(pts, () => w * 0.28, () => fade);
      for (const f of forks) f.fm.userData.set(f.pts, i => w * 0.5 * (1 - i / 8), () => fade * 0.8);
    }, () => grp.traverse(c => { if (c.geometry) c.geometry.dispose(); }));
  }
  // a trail that follows target ({x,y,z,done}); lingers after done until it fades
  function trail(target, o = {}) {
    const N = o.n ?? 24, m = ribbonMesh(N, o.col ?? '#ff7a20', o.k ?? 2.2, o.core ?? 1.2), hist = [];
    let after = 0; const W = o.w ?? 0.5, life = o.life ?? 0.25;
    return run(m, 1e9, (e, k, t) => {
      if (!target.done) hist.unshift({ p: new THREE.Vector3(target.x, target.y, target.z), t });
      else after += e.dt;
      while (hist.length > 1 && t - hist[hist.length - 1].t > life) hist.pop();
      if (hist.length < 2) { m.visible = false; if (target.done) e.dead = true; return; }
      m.visible = true; const pts = []; for (let i = 0; i < N; i++) { const f = i / (N - 1) * (hist.length - 1), i0 = Math.floor(f), i1 = Math.min(hist.length - 1, i0 + 1); pts.push(new THREE.Vector3().lerpVectors(hist[i0].p, hist[i1].p, f - i0)); }
      const fa = target.done ? Math.max(0, 1 - after / life) : 1;
      m.userData.set(pts, i => W * (1 - i / N) ** 0.8, i => (1 - i / N) ** 1.5 * fa);
      if (target.done && after > life) e.dead = true;
    }, () => m.geometry.dispose());
  }

  /* ---------------------------------------------------------------- ice */
  const iceMat = new THREE.MeshStandardMaterial({ color: '#cfeeff', emissive: '#2f7fd0', emissiveIntensity: 0.9, roughness: 0.08, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92 });
  const spikeGeos = [0, 1, 2].map(i => { const g = new THREE.ConeGeometry(0.32 + i * 0.06, 2.2 + i * 0.5, 5 + i, 2); const p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) > -0.9 && p.getY(k) < 1) { p.setX(k, p.getX(k) * (0.8 + Math.random() * 0.4)); p.setZ(k, p.getZ(k) * (0.8 + Math.random() * 0.4)); } g.translate(0, (2.2 + i * 0.5) / 2 - 0.25, 0); g.computeVertexNormals(); return g; });
  // a crystal that bursts up (ease-out-back), holds, then shatters into shards
  function spike(x, z, o = {}) {
    const m = new THREE.Mesh(spikeGeos[Math.floor(Math.random() * 3)], iceMat); m.castShadow = true;
    const s = o.s ?? 1, hold = o.hold ?? 1.0, tilt = o.tilt ?? 0.35, sg = G0(x, z, o); m.position.set(x, sg, z); m.rotation.set(rnd(-tilt, tilt), Math.random() * 6.28, rnd(-tilt, tilt));
    if (o.away) { m.rotation.x = 0; m.rotation.z = 0; m.lookAt(x + o.away[0], 1.6 + sg, z + o.away[1]); m.rotateX(Math.PI / 2 - 0.5); }
    const rise = o.rise ?? 0.12; let shattered = false;
    return run(m, rise + hold + 0.01, (e, k, t) => { const u = Math.min(1, t / rise); m.scale.set(s * (0.5 + 0.5 * u), s * easeOutBack(u), s * (0.5 + 0.5 * u));
      if (!shattered && t >= rise + hold) { shattered = true; } },
    () => { const y = 1.0 * s; P.sparks(x, y, z, '#bfe8ff', 6, 5, { g: 14, size: 0.06, k: 2 });
      for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28; alpha.emit({ x: x + rnd(-0.2, 0.2), y: rnd(0.2, 1.8) * s, z: z + rnd(-0.2, 0.2), vx: Math.cos(a) * rnd(1, 4), vy: rnd(1, 5), vz: Math.sin(a) * rnd(1, 4), life: rnd(0.6, 1.1), size: rnd(0.1, 0.22), tile: TILE.shard, col: '#d8f2ff', a: 0.95, g: 18, drag: 0.3, rotV: rnd(-12, 12), floor: 0.05, bounce: 0.3, fadeIn: 0.01 }); }
      add.emit({ x, y: 0.8, z, life: 0.5, size: 1.6, size1: 2.6, tile: TILE.smoke2, col: '#9fd8ff', k: 0.9, a: 0.5 }); });
  }

  /* ---------------------------------------------------------------- generic follow-emitters */
  // calls fn(dt, t) every frame for dur seconds (attach particles to moving things, linger effects)
  const every = (dur, fn) => run(null, dur, (e, k, t) => fn(e.dt, t, k, e));

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; e.dt = dt; e.t += dt; const k = Math.min(1, e.t / e.dur);
      if (!e.dead) e.fn(e, k, e.t);
      if (e.dead || e.t >= e.dur) { if (e.obj) { scene.remove(e.obj); e.obj.traverse(c => { if (c.material && c.material !== iceMat && !c.material.userData.keep) c.material.dispose(); }); } if (e.onEnd) e.onEnd(); live.splice(i, 1); } }
    for (const L of LIGHTS) { if (L.hold) continue; L.t += dt; const k = Math.min(1, L.t / Math.max(1e-3, L.dur)); L.l.intensity = L.i0 * (1 - k) ** 2; if (L.follow) L.l.position.set(L.follow.x, L.follow.y, L.follow.z); if (k >= 1) L.l.intensity = 0; }
    add.update(dt); alpha.update(dt);
    for (let i = screen.ripples.length - 1; i >= 0; i--) { const r = screen.ripples[i]; r.t += dt; if (r.t >= r.dur) screen.ripples.splice(i, 1); }
    screen.ab = Math.max(0, screen.ab - dt * 2.5); screen.flashA = Math.max(0, screen.flashA - dt * 3);
  }
  return { setGround, gy: (x, z) => G0(x, z), P, ring, decal, circle, slash, pillar, vortex, core, beam, trail, spike, light, heldLight, every, update, shake, ripple, hitstop, aberr, tint, screen, noise, atlas, get count() { return add.count + alpha.count + live.length; } };
}
