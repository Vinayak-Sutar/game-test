// Skill VFX library. Small meshes with tiny shaders (no textures except canvas-drawn cracks/scars): expanding shockwave
// rings (ground or any plane), dust walls, domes, light pillars, erupting stone spikes, glowing cracks and ground scars
// that cool down, crescent blade waves, cyclones, lightning, blade cut lines, streak sparks, rune sigils and the touch
// aim indicator. Colours go above 1 on purpose: the bloom pass turns them into glow.
import * as THREE from 'three';

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;
const easeOut = t => 1 - (1 - t) ** 3, easeOutBack = t => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const UP = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1);
const rnd = (a, b) => a + Math.random() * (b - a);

const VS_P = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const VS_UV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const VS_RIM = `varying vec2 vUv; varying vec3 vN, vV;
  void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;

const mk = (fs, vs, uniforms, additive = true, side = THREE.DoubleSide) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, transparent: true, depthWrite: false, side,
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
const U = o => { const u = {}; for (const k in o) u[k] = { value: o[k] }; return u; };

// shockwave ring in the mesh's XY plane: a wobbly hot front, a hazy wake behind it, broken up by noise
const RING_FS = NOISE + `uniform float uP, uA, uW, uSeed, uHot; uniform vec3 uCol; varying vec2 vP;
  void main(){ float r = length(vP); if (r > 1.0) discard; vec2 dir = vP / max(r, 1e-4);
    float n = fbm(dir * 2.5 + uSeed + vec2(0.0, uP * 1.5));
    float d = r - uP * (0.9 + 0.2 * n);
    float front = exp(-(d / uW) * (d / uW) * 3.0), core = exp(-(d / (uW * 0.3)) * (d / (uW * 0.3)));
    float wake = d < 0.0 ? exp(d / (uW * 2.5)) * 0.3 : 0.0;
    float br = smoothstep(0.2, 0.75, fbm(vP * 5.0 + uSeed * 3.0 - uP * 2.0));
    float a = (front * (0.5 + 0.5 * br) + wake * br + core * 0.9) * uA;
    gl_FragColor = vec4(mix(uCol, vec3(1.0), core * 0.6) * (1.0 + core * uHot * 0.6), a * 0.85); }`;
const DUST_FS = NOISE + `uniform float uP, uA, uSeed; uniform vec3 uCol; varying vec2 vUv;
  void main(){ float n = fbm(vec2(vUv.x * 14.0 + uSeed, vUv.y * 2.2 - uP * 2.5));
    float fy = pow(1.0 - vUv.y, 1.4) * smoothstep(0.0, 0.1, vUv.y);
    float a = smoothstep(0.3 + uP * 0.35, 0.85, n + fy * 0.45) * fy * uA;
    gl_FragColor = vec4(uCol * (0.75 + n * 0.5), a); }`;
const DOME_FS = NOISE + `uniform float uA, uT; uniform vec3 uCol; varying vec2 vUv; varying vec3 vN, vV;
  void main(){ float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
    float n = 0.6 + 0.4 * fbm(vUv * vec2(16.0, 6.0) + uT * 2.0);
    gl_FragColor = vec4(mix(uCol, vec3(1.0), rim * 0.4) * 1.25, rim * 0.75 * n * uA); }`;
const PILLAR_FS = NOISE + `uniform float uA, uT; uniform vec3 uCol; varying vec2 vUv; varying vec3 vN, vV;
  void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float core = pow(f, 3.0), rim = pow(1.0 - f, 2.0);
    float n = fbm(vec2(vUv.x * 9.0, vUv.y * 3.0 - uT * 5.0));
    float fy = smoothstep(0.0, 0.04, vUv.y) * pow(1.0 - vUv.y, 1.3);
    float a = (core * 0.55 + rim * 0.35) * (0.4 + 0.7 * n) * fy * uA;
    gl_FragColor = vec4(mix(uCol * 1.25, vec3(1.5), core * 0.45), a); }`;
const CYC_FS = NOISE + `uniform float uA, uT, uK; uniform vec3 uCol; varying vec2 vUv;
  void main(){ float b = fract(vUv.x * 3.0 + vUv.y * uK - uT);
    float s = smoothstep(0.0, 0.06, b) * (1.0 - smoothstep(0.06, 0.5, b));
    float n = vn(vec2(vUv.x * 21.0 + uT * 2.0, vUv.y * 5.0 - uT * 3.0));
    float fy = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y));
    gl_FragColor = vec4(mix(uCol, vec3(1.0), s * 0.3) * 1.3, s * fy * (0.35 + 0.65 * n) * uA); }`;
// crescent wave: a strip along the arc (s) from the inner edge (r = 0) to the bright outer rim (r = 1); pointed ends
const CRES_VS = `attribute vec2 sr; uniform float uR, uHalf, uTh; varying vec2 vSR;
  void main(){ vSR = sr; float a = mix(-uHalf, uHalf, sr.x), th = pow(sin(sr.x * 3.14159), 0.8);
    float r = uR - uTh * th * (1.0 - sr.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, 0.0, cos(a) * r - uR, 1.0); }`;
const CRES_FS = NOISE + `uniform vec3 uCol; uniform float uA, uT; varying vec2 vSR;
  void main(){ float s = vSR.x, r = vSR.y; float n = fbm(vec2(s * 7.0 - uT * 9.0, r * 3.0 + uT));
    float body = smoothstep(0.0, 0.6, r), rim = smoothstep(0.72, 0.97, r);
    float ends = smoothstep(0.0, 0.1, s) * smoothstep(1.0, 0.9, s);
    float a = (body * (0.3 + 0.7 * n) * 0.75 + rim * 1.2) * ends * uA;
    gl_FragColor = vec4(mix(uCol * 1.5, vec3(2.0), rim * 0.8), a); }`;
const CUT_FS = `uniform vec3 uCol; uniform float uA, uW, uHot; varying vec2 vUv;
  void main(){ float d = abs(vUv.y - 0.5) / uW, prof = exp(-d * d * 2.0), core = exp(-d * d * 14.0);
    float along = pow(max(0.0, sin(vUv.x * 3.14159)), 0.6);
    gl_FragColor = vec4(mix(uCol * 1.6, vec3(1.0), core * 0.8) * (1.0 + core * uHot * 0.7), (prof * 0.6 + core) * along * uA); }`;
const BOLT_FS = `uniform vec3 uCol; uniform float uA, uK; varying vec2 vUv;
  void main(){ float d = (vUv.y - 0.5) * 2.0, p = exp(-d * d * uK);
    gl_FragColor = vec4(mix(uCol * 1.3, vec3(1.8), p), p * uA); }`;
// rune sigil: rings, ticks, a band of blocky glyph segments and two interlaced triangles; uRev sweeps it in
const SIGIL_FS = NOISE + `uniform vec3 uCol; uniform float uA, uRot, uRev, uT; varying vec2 vP;
  float tri(vec2 p, float r, float a){ float d = -1e9; for (int i = 0; i < 3; i++){ float t = a + float(i) * 2.0944; d = max(d, dot(p, vec2(cos(t), sin(t)))); } return d - r; }
  float ln(float d, float w){ return exp(-(d / w) * (d / w)); }
  void main(){ float r = length(vP); if (r > 1.0) discard; float ang = atan(vP.y, vP.x);
    float sweep = fract((ang + 3.14159) / 6.28318 + 0.25); if (sweep > uRev) discard;
    float a = ln(r - 0.96, 0.012) + ln(r - 0.86, 0.008) * 0.8 + ln(r - 0.55, 0.008) * 0.7 + ln(r - 0.2, 0.01) * 0.6;
    float tk = step(0.86, r) * step(r, 0.96) * smoothstep(0.92, 0.99, cos((ang + uRot) * 48.0)) * 0.7;
    float seg = floor((ang - uRot * 0.6 + 3.14159) / 6.28318 * 30.0);
    float glyph = step(0.58, r) * step(r, 0.82) * step(0.45, h21(vec2(seg, 3.0))) * smoothstep(0.0, 0.08, fract((ang - uRot * 0.6 + 3.14159) / 6.28318 * 30.0)) * (0.55 + 0.45 * step(0.5, fract(r * 9.0 + h21(vec2(seg, 1.0)))));
    float st = (ln(tri(vP, 0.42, uRot), 0.008) + ln(tri(vP, 0.42, uRot + 1.0472), 0.008)) * step(r, 0.86);
    float core = exp(-r * r * 9.0) * 0.35, pulse = 0.8 + 0.2 * sin(uT * 9.0 - r * 12.0);
    float v = (a + tk + glyph * 0.5 + st + core) * pulse;
    gl_FragColor = vec4(mix(uCol * 1.3, vec3(1.6), clamp(a * 0.5, 0.0, 1.0)), v * uA * 0.5); }`;
// touch aim indicator: 0 circle (at a point), 1 lane (rectangle along the facing), 2 cone (sector around the Knight)
const AIM_FS = `uniform vec3 uCol; uniform float uMode, uArc, uT; varying vec2 vP;
  void main(){ float a; vec2 p = vec2(vP.x, -vP.y);
    if (uMode < 0.5) { float r = length(p); if (r > 1.0) discard; a = smoothstep(0.9, 0.99, r) * 0.9 + 0.05 + smoothstep(0.02, 0.0, abs(fract(r * 3.0 - uT) - 0.5) - 0.47) * 0.15; }
    else if (uMode < 1.5) { float ex = smoothstep(0.86, 0.98, abs(p.x)), ey = smoothstep(0.93, 1.0, abs(p.y)); a = max(ex, ey) * 0.85 + 0.05 + smoothstep(0.03, 0.0, abs(fract(p.y * 2.0 - uT) - 0.5) - 0.46) * 0.18; }
    else { float r = length(p), an = abs(atan(p.x, p.y)); if (r > 1.0 || an > uArc * 0.5) discard; a = smoothstep(0.9, 0.99, r) * 0.9 + smoothstep(uArc * 0.5 - 0.06, uArc * 0.5, an) * 0.7 + 0.05; }
    gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.25) * 1.3, a * 0.75); }`;
// streak sparks: camera-facing quads stretched from tail (iA) to head (iB), width in world units (at least ~1.5 px)
const STREAK_VS = `attribute vec3 iA; attribute vec3 iB; attribute vec4 iC; attribute float iW; uniform float uAsp, uMinW; varying vec4 vC; varying vec2 vQ;
  void main(){ vec4 a = projectionMatrix * viewMatrix * vec4(iA, 1.0), b = projectionMatrix * viewMatrix * vec4(iB, 1.0);
    vec4 p = mix(a, b, position.x);
    vec2 d = (b.xy / max(b.w, 1e-3) - a.xy / max(a.w, 1e-3)) * vec2(uAsp, 1.0); float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0);
    float w = max(iW * projectionMatrix[1][1] / max(p.w, 1e-3), uMinW);
    p.xy += vec2(-d.y, d.x) * vec2(1.0 / uAsp, 1.0) * w * position.y * p.w;
    vC = iC; vQ = position.xy; gl_Position = p; }`;
const STREAK_FS = `varying vec4 vC; varying vec2 vQ;
  void main(){ float e = 1.0 - vQ.y * vQ.y, h = mix(0.2, 1.0, vQ.x); gl_FragColor = vec4(vC.rgb * (1.0 + h), vC.a * e * h); }`;

function crackTexture(seed) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let s = seed * 9301 + 49297;
  const R = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const paths = [];
  const walk = (a, r, w, depth) => { const p = [[128 + Math.cos(a) * r, 128 + Math.sin(a) * r]]; const end = 70 + R() * 55;
    while (r < end) { r += 7 + R() * 11; a += (R() - 0.5) * 0.55; p.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r]); if (depth < 2 && R() < 0.16) walk(a + (R() < 0.5 ? -1 : 1) * (0.4 + R() * 0.5), r, w * 0.6, depth + 1); }
    paths.push({ p, w }); };
  const n = 9 + Math.floor(R() * 5); for (let i = 0; i < n; i++) walk(i / n * Math.PI * 2 + R() * 0.4, 8 + R() * 8, 4.5, 0);
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff';
  for (const pass of [0, 1]) for (const { p, w } of paths) {
    g.shadowBlur = pass ? 0 : 10; g.shadowColor = '#fff'; g.globalAlpha = pass ? 1 : 0.55;
    for (let i = 1; i < p.length; i++) { g.lineWidth = Math.max(0.8, w * (1 - i / p.length) * (pass ? 0.7 : 1.6)); g.beginPath(); g.moveTo(p[i - 1][0], p[i - 1][1]); g.lineTo(p[i][0], p[i][1]); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function scarTexture() {   // a jagged gash along v (length) with a soft halo
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const g = c.getContext('2d');
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff';
  for (const pass of [0, 1]) { g.shadowBlur = pass ? 0 : 12; g.shadowColor = '#fff'; g.globalAlpha = pass ? 1 : 0.6; g.beginPath(); let x = 32;
    for (let y = 0; y <= 512; y += 16) { x = 32 + (Math.random() - 0.5) * 10; const w = Math.sin(Math.PI * y / 512); g.lineWidth = (pass ? 3 : 7) * (0.3 + w); if (y === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createVFX(scene, particles, camera, world) {
  const live = [];
  const add = o => { live.push(o); return o; };
  const kill = m => { scene.remove(m); if (m.material && !m.userData.shared) m.material.dispose(); };
  const G_RING = new THREE.PlaneGeometry(2, 2), G_FLATP = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0);
  const G_CONE = new THREE.CylinderGeometry(1, 0.42, 1, 40, 6, true).translate(0, 0.5, 0);
  const G_DOME = new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const G_SPH = new THREE.SphereGeometry(1, 28, 18);
  const G_QUAD = new THREE.PlaneGeometry(1, 1);
  const G_DECAL = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const G_LANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const G_CRES = (() => { const segs = 48, pos = [], at = [], idx = []; for (let i = 0; i <= segs; i++) for (let j = 0; j < 2; j++) { pos.push(0, 0, 0); at.push(i / segs, j); }
    for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sr', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6); return g; })();
  // flat geometry for ground effects: position.xz in [-1, 1]; vP reads xy, so give the ring shader the flat coords
  const VS_FLAT = 'varying vec2 vP; void main(){ vP = vec2(position.x, -position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const CRACKS = [crackTexture(1), crackTexture(2), crackTexture(3)], SCAR = scarTexture();
  const C = new THREE.Color(), C2 = new THREE.Color();
  const groundY = (x, z) => (world ? world.heightAt(x, z) : 0);

  /* ---------- streak sparks (instanced quads) ---------- */
  const SN = 900, sg = new THREE.InstancedBufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]);
  const iA = new THREE.InstancedBufferAttribute(new Float32Array(SN * 3), 3).setUsage(THREE.DynamicDrawUsage), iB = new THREE.InstancedBufferAttribute(new Float32Array(SN * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const iC = new THREE.InstancedBufferAttribute(new Float32Array(SN * 4), 4).setUsage(THREE.DynamicDrawUsage), iW = new THREE.InstancedBufferAttribute(new Float32Array(SN), 1).setUsage(THREE.DynamicDrawUsage);
  sg.setAttribute('iA', iA); sg.setAttribute('iB', iB); sg.setAttribute('iC', iC); sg.setAttribute('iW', iW); sg.instanceCount = 0;
  const streakMat = new THREE.ShaderMaterial({ vertexShader: STREAK_VS, fragmentShader: STREAK_FS, uniforms: U({ uAsp: 1.7, uMinW: 0.003 }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const streaks = new THREE.Mesh(sg, streakMat); streaks.frustumCulled = false; streaks.renderOrder = 7; scene.add(streaks);
  const SP = [];
  function streak(x, y, z, vx, vy, vz, o = {}) {
    if (SP.length >= SN) SP.shift();
    C.set(o.col || '#ffffff');
    SP.push({ x, y, z, vx, vy, vz, g: o.g ?? 14, drag: o.drag ?? 2, life: o.life ?? 0.45, t: 0, len: o.len ?? 0.035, w: o.w ?? 0.035, r: C.r, gg: C.g, b: C.b, a: o.a ?? 1, floor: o.floor });
  }
  function updStreaks(dt) {
    let n = 0;
    for (let i = SP.length - 1; i >= 0; i--) { const p = SP[i]; p.t += dt; if (p.t >= p.life) SP.splice(i, 1); }
    for (const p of SP) {
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor != null && p.y < p.floor) { p.y = p.floor; p.vy = -p.vy * 0.35; p.vx *= 0.6; p.vz *= 0.6; }
      const k = 1 - p.t / p.life, L = p.len;
      iB.setXYZ(n, p.x, p.y, p.z); iA.setXYZ(n, p.x - p.vx * L, p.y - p.vy * L, p.z - p.vz * L);
      iC.setXYZW(n, p.r, p.gg, p.b, p.a * Math.min(1, k * 1.8)); iW.setX(n, p.w * (0.4 + 0.6 * k)); n++;
    }
    sg.instanceCount = n; for (const a of [iA, iB, iC, iW]) a.needsUpdate = true;
    streakMat.uniforms.uAsp.value = camera.aspect || 1.7;
  }
  // a burst of streak sparks: cols, s0..s1 speed, up (extra vy), g, life, w, len, dir: [x,y,z] bias, spread (0..1 cone mix)
  function sparks(x, y, z, n, o = {}) {
    const cols = o.cols || ['#ffffff', '#ffe2b8'];
    for (let i = 0; i < n; i++) {
      let dx = rnd(-1, 1), dy = rnd(-0.2, 1), dz = rnd(-1, 1); const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      if (o.dir) { const sp = o.spread ?? 0.4; dx = o.dir[0] * (1 - sp) + dx * sp; dy = o.dir[1] * (1 - sp) + dy * sp; dz = o.dir[2] * (1 - sp) + dz * sp; const m = Math.hypot(dx, dy, dz) || 1; dx /= m; dy /= m; dz /= m; }
      const s = rnd(o.s0 ?? 4, o.s1 ?? 12);
      streak(x, y, z, dx * s, dy * s + (o.up ?? 2), dz * s, { col: cols[i % cols.length], g: o.g ?? 16, drag: o.drag ?? 2.2, life: rnd(0.6, 1) * (o.life ?? 0.5), w: o.w ?? 0.035, len: o.len ?? 0.035, floor: o.floor });
    }
  }

  /* ---------- rings, walls, domes, pillars ---------- */
  // o: r, dur, col, w (front width, fraction of r), hot, a, delay, n (plane normal; default up = a ground shockwave)
  function ring(x, y, z, o = {}) {
    const flat = !o.n, m = new THREE.Mesh(flat ? G_FLATP : G_RING, mk(RING_FS, flat ? VS_FLAT : VS_P, U({ uP: 0, uA: 0, uW: o.w ?? 0.08, uSeed: Math.random() * 10, uHot: o.hot ?? 2, uCol: new THREE.Color(o.col || '#fff') })));
    m.position.set(x, y, z); if (!flat) m.quaternion.setFromUnitVectors(ZZ, new THREE.Vector3(...o.n).normalize()); m.scale.setScalar(o.r || 5); m.renderOrder = 6; m.visible = false; m.frustumCulled = false; scene.add(m);
    const u = m.material.uniforms, dur = o.dur || 0.5;
    return add({ t: -(o.delay || 0), update(dt) { this.t += dt; if (this.t < 0) return true; m.visible = true; const p = Math.min(1, this.t / dur); u.uP.value = easeOut(p); u.uA.value = (o.a ?? 1) * (1 - p) ** 1.3; if (p >= 1) { kill(m); return false; } return true; } });
  }
  // a rising, widening curtain of dust. o: r0, r1, h, dur, col, a, delay
  function dustWall(x, y, z, o = {}) {
    const m = new THREE.Mesh(G_CYL, mk(DUST_FS, VS_UV, U({ uP: 0, uA: 0, uSeed: Math.random() * 10, uCol: new THREE.Color(o.col || '#9a8a70') }), false)); m.position.set(x, y - 0.1, z); m.renderOrder = 5; m.visible = false; scene.add(m);
    const u = m.material.uniforms, dur = o.dur || 1, r0 = o.r0 ?? 1, r1 = o.r1 ?? 6, h = o.h ?? 2;
    return add({ t: -(o.delay || 0), update(dt) { this.t += dt; if (this.t < 0) return true; m.visible = true; const p = Math.min(1, this.t / dur), e = easeOut(p); const r = r0 + (r1 - r0) * e; m.scale.set(r, h * (0.45 + 0.55 * e), r);
      u.uP.value = p; u.uA.value = (o.a ?? 0.85) * Math.min(1, p * 8) * (1 - p) ** 1.2; if (p >= 1) { kill(m); return false; } return true; } });
  }
  // a quick expanding shell of light (hemisphere on the ground, or a full sphere with o.sphere). o: r, dur, col, a, follow
  function dome(x, y, z, o = {}) {
    const m = new THREE.Mesh(o.sphere ? G_SPH : G_DOME, mk(DOME_FS, VS_RIM, U({ uA: 0, uT: 0, uCol: new THREE.Color(o.col || '#fff') }), true, THREE.FrontSide)); m.position.set(x, y, z); m.renderOrder = 6; scene.add(m);
    const u = m.material.uniforms, dur = o.dur || 0.35, R = o.r || 3;
    return add({ t: 0, update(dt) { this.t += dt; const p = Math.min(1, this.t / dur); if (o.follow) { const f = o.follow(); m.position.set(f.x, f.y, f.z); }
      const s = o.hold ? R * (0.92 + 0.08 * Math.min(1, p * 6)) : R * (0.25 + 0.75 * easeOut(p)); m.scale.setScalar(s); u.uT.value = this.t;
      u.uA.value = (o.a ?? 1) * (o.hold ? Math.min(1, p * 8, (1 - p) * 6) : (1 - p) ** 1.5); if (p >= 1 || this.stop) { kill(m); return false; } return true; } });
  }
  // a column of light from the ground up. o: r, h, dur, col, a
  function pillar(x, y, z, o = {}) {
    const m = new THREE.Mesh(G_CYL, mk(PILLAR_FS, VS_RIM, U({ uA: 0, uT: Math.random() * 5, uCol: new THREE.Color(o.col || '#fff') }), true, THREE.FrontSide)); m.position.set(x, y, z); m.renderOrder = 6; scene.add(m);
    const u = m.material.uniforms, dur = o.dur || 0.45, R = o.r || 0.8, H = o.h || 7;
    return add({ t: 0, update(dt) { this.t += dt; const p = Math.min(1, this.t / dur); const grow = easeOut(Math.min(1, p * 4)); m.scale.set(R * (1.3 - p * 0.9), H * grow, R * (1.3 - p * 0.9)); u.uT.value += dt;
      u.uA.value = (o.a ?? 1) * (1 - p) ** 0.8; if (p >= 1) { kill(m); return false; } return true; } });
  }

  /* ---------- stone spikes erupting from the ground (instanced) ---------- */
  const KN = 160, spikeMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.05, flatShading: true }), KN);
  spikeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); spikeMesh.count = 0; spikeMesh.frustumCulled = false; spikeMesh.castShadow = true; spikeMesh.setColorAt(0, C.set('#777')); scene.add(spikeMesh);
  const KS = [], kM = new THREE.Matrix4(), kQ = new THREE.Quaternion(), kE = new THREE.Euler(), kV = new THREE.Vector3(), kS = new THREE.Vector3();
  // o: n, r0, r1 (ring the spikes fill), wave (seconds for the eruption to travel r0 → r1), h, life, col (sparks), yaw + arc (a sector)
  function spikes(x, z, o = {}) {
    const n = o.n || 24, r0 = o.r0 ?? 1, r1 = o.r1 ?? 5, cols = ['#6f655a', '#7d7266', '#5d544b', '#8a8072'];
    for (let i = 0; i < n; i++) {
      if (KS.length >= KN) KS.shift();
      const a = o.arc ? o.yaw + (Math.random() - 0.5) * o.arc : Math.random() * Math.PI * 2, d = r0 + Math.sqrt(Math.random()) * (r1 - r0);
      const sx = x + Math.sin(a) * d, sz = z + Math.cos(a) * d, k = 1 - (d - r0) / (r1 - r0) * 0.45;
      KS.push({ x: sx, z: sz, y: groundY(sx, sz), a, tilt: rnd(0.15, 0.5), spin: Math.random() * 6, h: (o.h || 1.4) * rnd(0.55, 1.15) * k, w: rnd(0.7, 1.3) * k, t: -((d - r0) / Math.max(0.01, r1 - r0)) * (o.wave ?? 0.3), life: (o.life || 1.3) * rnd(0.85, 1.1), popped: false, col: cols[i % 4], spark: o.col });
    }
  }
  function updSpikes(dt) {
    let n = 0;
    for (let i = KS.length - 1; i >= 0; i--) { const s = KS[i]; s.t += dt; if (s.t >= s.life) KS.splice(i, 1); }
    for (const s of KS) {
      if (s.t < 0) continue;
      if (!s.popped) { s.popped = true; particles.puff(s.x, s.y, s.z, 2, '#8a7c66', { s: 1.2 });
        particles.burst(s.x, s.y + 0.2, s.z, 3, ['#5e5040', '#7a6a52'], { up: 4, s1: 2.5, g: 22, size: 0.08, l1: 0.5 });
        if (s.spark && Math.random() < 0.5) sparks(s.x, s.y + 0.3, s.z, 2, { cols: [s.spark, '#fff'], s0: 3, s1: 7, up: 4, life: 0.4, w: 0.025 }); }
      const rise = Math.min(1, s.t / 0.09), out = Math.max(0, (s.t - (s.life - 0.35)) / 0.35);
      const hy = s.h * easeOutBack(rise) * (1 - out * out);
      kQ.setFromEuler(kE.set(Math.cos(s.a) * s.tilt, s.spin, -Math.sin(s.a) * s.tilt, 'YXZ'));
      kM.compose(kV.set(s.x, s.y - 0.15 - out * 0.4, s.z), kQ, kS.set(s.w, Math.max(0.001, hy), s.w)); spikeMesh.setMatrixAt(n, kM); spikeMesh.setColorAt(n, C.set(s.col)); n++;
    }
    spikeMesh.count = n; spikeMesh.instanceMatrix.needsUpdate = true; if (spikeMesh.instanceColor) spikeMesh.instanceColor.needsUpdate = true;
  }

  /* ---------- decals that glow then cool: cracks (radial) and scars (a gash along a line) ---------- */
  function decal(geo, tex, x, y, z, yaw, sx, sz, o) {
    const dark = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: '#1a120c', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0.8 }));
    const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: false }));
    for (const m of [dark, glow]) { m.position.set(x, y + 0.04, z); m.rotation.y = yaw; m.scale.set(sx, 1, sz); m.renderOrder = 3; scene.add(m); }
    const dur = o.dur || 3, hot = o.glow ?? 1.7; C2.set(o.col || '#ff9a4a');
    const h = add({ t: 0, dark, glow, update(dt) { this.t += dt; const p = Math.min(1, this.t / dur), cool = Math.min(1, this.t / (dur * 0.55));
      C.setRGB(1, 1, 1).lerp(C2, Math.min(1, 0.45 + cool * 2)).multiplyScalar(hot * (1 - cool) ** 2); glow.material.color.copy(C); glow.visible = cool < 1;
      dark.material.opacity = 0.8 * Math.min(1, (1 - p) * 4); if (p >= 1) { kill(dark); kill(glow); return false; } return true; } });
    return h;
  }
  const crack = (x, y, z, o = {}) => decal(G_DECAL, CRACKS[Math.floor(Math.random() * 3)], x, y, z, Math.random() * 6.28, o.size || 4, o.size || 4, o);
  // a gash from (x, z) along yaw; returns a handle whose setLen(l) grows it (for moving waves and dashes)
  function scar(x, y, z, yaw, o = {}) { const h = decal(G_LANE, SCAR, x, y, z, yaw, o.w || 0.9, o.len || 0.01, o); h.setLen = l => { h.dark.scale.z = h.glow.scale.z = Math.max(0.01, l); }; return h; }

  /* ---------- crescent wave projectile ---------- */
  // o: speed, range, R (arc radius), half (half-angle), th (thickness), roll, col, onStep(x, y, z, travelled, prevTravelled), onEnd(x, y, z), scar
  function crescent(x, y, z, yaw, o = {}) {
    const col = new THREE.Color(o.col || '#fff'), mats = [];
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(0, yaw, o.roll || 0, 'YXZ'); scene.add(g);
    for (const [k, a] of [[1, 1], [1.18, 0.35], [0.82, 0.5]]) { const m = new THREE.Mesh(G_CRES, mk(CRES_FS, CRES_VS, U({ uR: (o.R || 2) * k, uHalf: o.half || 1.1, uTh: (o.th || 0.5) * k, uCol: col, uA: a, uT: Math.random() * 5 }))); m.renderOrder = 7; m.frustumCulled = false; m.userData.a = a; g.add(m); mats.push(m.material); }
    const dx = Math.sin(yaw), dz = Math.cos(yaw), speed = o.speed || 22, range = o.range || 15, sc = o.scar ? scar(x, groundY(x, z), z, yaw, { w: (o.R || 2) * 0.55, col: o.col, dur: 2.6, glow: 2 }) : null;
    const h = add({ t: 0, d: 0, x, y, z, alive: true, update(dt) {
      this.t += dt; const pd = this.d; this.d = Math.min(range, this.d + speed * dt); this.x = x + dx * this.d; this.z = z + dz * this.d;
      const gy = groundY(this.x, this.z); this.y = Math.max(y + (gy - groundY(x, z)), gy + 0.5); g.position.set(this.x, this.y, this.z);
      const p = this.d / range, fade = Math.min(1, this.t * 12) * (1 - Math.max(0, (p - 0.8) / 0.2));
      for (const m of g.children) { m.material.uniforms.uA.value = m.userData.a * fade; m.material.uniforms.uT.value += dt; }
      g.scale.setScalar(1 + p * 0.25);
      // shed sparks off the rim and motes off the tips
      const R = (o.R || 2), hf = o.half || 1.1;
      for (let i = 0; i < 3; i++) { const a = rnd(-hf, hf) * 0.9, lx = Math.sin(a) * R, lz = Math.cos(a) * R - R, cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0);
        const wx = this.x + (lx * cr) * dz + lz * dx, wy = this.y + lx * sr, wz = this.z - (lx * cr) * dx + lz * dz;
        streak(wx, wy, wz, -dx * rnd(3, 8) + rnd(-1, 1), rnd(-0.5, 2), -dz * rnd(3, 8) + rnd(-1, 1), { col: Math.random() < 0.5 ? o.col : '#ffffff', g: 4, life: 0.35, w: 0.03 }); }
      if (Math.random() < 0.7) particles.add.spawn({ x: this.x + rnd(-1, 1), y: this.y + rnd(-0.4, 0.4), z: this.z + rnd(-1, 1), vx: -dx * 2, vz: -dz * 2, vy: 0.4, drag: 2, life: 0.5, size: 0.09, a: 0.8, col: col.clone() });
      if (sc) sc.setLen(this.d);
      if (o.onStep) o.onStep(this.x, this.y, this.z, this.d, pd);
      if (this.d >= range || this.stop) { this.alive = false; scene.remove(g); for (const m of mats) m.dispose(); if (o.onEnd) o.onEnd(this.x, this.y, this.z); return false; }
      return true; } });
    return h;
  }

  /* ---------- cyclone: three nested streaked cones spinning around a moving centre ---------- */
  // o: follow() → {x, y, z}, r, h, dur, col
  function cyclone(o = {}) {
    const g = new THREE.Group(); scene.add(g); const col = new THREE.Color(o.col || '#fff');
    for (const [s, h, k, a, sp] of [[1, 1, 1.2, 0.45, 1], [0.78, 0.82, 1.8, 0.32, -1.4], [1.22, 0.6, 0.7, 0.2, 0.8]]) { const m = new THREE.Mesh(G_CONE, mk(CYC_FS, VS_UV, U({ uA: 0, uT: Math.random(), uK: k, uCol: col }))); m.scale.set(s, h, s); m.userData = { a, sp }; m.renderOrder = 6; g.add(m); }
    const dur = o.dur || 1, R = o.r || 2.4, H = o.h || 2.2;
    return add({ t: 0, update(dt) { this.t += dt; const p = Math.min(1, this.t / dur), f = o.follow(); g.position.set(f.x, f.y, f.z);
      const fade = Math.min(1, this.t * 6, (1 - p) * 5); g.scale.set(R * (0.7 + 0.3 * Math.min(1, this.t * 4)), H, R * (0.7 + 0.3 * Math.min(1, this.t * 4)));
      for (const m of g.children) { m.rotation.y += dt * 14 * m.userData.sp; m.material.uniforms.uT.value += dt * 2.6; m.material.uniforms.uA.value = m.userData.a * fade; }
      if (Math.random() < 0.9) { const a = Math.random() * 6.28, r = R * rnd(0.5, 1.05); streak(f.x + Math.sin(a) * r, f.y + rnd(0.1, H * 0.8), f.z + Math.cos(a) * r, Math.cos(a) * 9, rnd(1, 3), -Math.sin(a) * 9, { col: Math.random() < 0.5 ? o.col : '#fff', g: 2, drag: 3, life: 0.3, w: 0.03 }); }
      if (p >= 1 || this.stop) { scene.remove(g); for (const m of g.children) m.material.dispose(); return false; } return true; } });
  }

  /* ---------- lightning: a jagged camera-facing ribbon from the sky with a couple of forks ---------- */
  const camV = new THREE.Vector3(), tA = new THREE.Vector3(), tB = new THREE.Vector3();
  function ribbonGeo(n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); const uv = []; for (let i = 0; i < n; i++) uv.push(i / (n - 1), 0, i / (n - 1), 1); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const idx = []; for (let i = 0; i < n - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(idx); return g; }
  function jag(a, b, n, amp) { const pts = []; for (let i = 0; i < n; i++) { const t = i / (n - 1), j = i === 0 || i === n - 1 ? 0 : amp * Math.sin(t * Math.PI); pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t + rnd(-j, j), a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t + rnd(-j, j))); } return pts; }
  function setRibbon(geo, pts, w) {
    const P = geo.attributes.position; camera.getWorldPosition(camV);
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], r = pts[Math.max(0, i - 1)]; tA.subVectors(q, r).normalize(); tB.subVectors(camV, p); tB.crossVectors(tA, tB).normalize().multiplyScalar(w);
      P.setXYZ(i * 2, p.x - tB.x, p.y - tB.y, p.z - tB.z); P.setXYZ(i * 2 + 1, p.x + tB.x, p.y + tB.y, p.z + tB.z); }
    P.needsUpdate = true; geo.computeBoundingSphere();
  }
  // o: col, dur, top (height above the ground), w
  function bolt(x, y, z, o = {}) {
    const N = 22, top = new THREE.Vector3(x + rnd(-2, 2), y + (o.top || 16), z + rnd(-2, 2)), bot = new THREE.Vector3(x, y, z), col = new THREE.Color(o.col || '#cfe8ff');
    const parts = [{ w: (o.w || 0.12), k: 9, a: 1 }, { w: (o.w || 0.12) * 5, k: 3, a: 0.16 }].map(s => { const geo = ribbonGeo(N); const m = new THREE.Mesh(geo, mk(BOLT_FS, VS_UV, U({ uCol: col, uA: s.a, uK: s.k }))); m.renderOrder = 8; m.frustumCulled = false; scene.add(m); return { m, geo, ...s }; });
    const forks = [0, 1].map(() => { const geo = ribbonGeo(8); const m = new THREE.Mesh(geo, mk(BOLT_FS, VS_UV, U({ uCol: col, uA: 0.8, uK: 9 }))); m.renderOrder = 8; m.frustumCulled = false; scene.add(m); return { m, geo }; });
    let pts = null, flick = 0; const dur = o.dur || 0.35;
    return add({ t: 0, update(dt) { this.t += dt; flick -= dt; const p = Math.min(1, this.t / dur);
      if (flick <= 0) { flick = 0.045; pts = jag(top, bot, N, 1.6); for (const f of forks) { const i = 5 + Math.floor(Math.random() * 10), s = pts[i], e = s.clone().add(new THREE.Vector3(rnd(-3, 3), -rnd(2, 4), rnd(-3, 3))); setRibbon(f.geo, jag(s, e, 8, 0.6), 0.05); } }
      const on = (Math.sin(this.t * 90) > -0.3 ? 1 : 0.35) * (1 - p) ** 0.7;
      for (const s of parts) { setRibbon(s.geo, pts, s.w * (1 - p * 0.5)); s.m.material.uniforms.uA.value = s.a * on; } for (const f of forks) f.m.material.uniforms.uA.value = 0.8 * on * (1 - p);
      if (p >= 1) { for (const s of [...parts, ...forks]) { kill(s.m); s.geo.dispose(); } return false; } return true; } });
  }

  // lightning between two points (Arc Chain): o: col, dur, w
  function arc(a, b, o = {}) {
    const N = 14, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), col = new THREE.Color(o.col || '#fff2a0'), amp = Math.min(0.9, A.distanceTo(B) * 0.12);
    const parts = [{ w: (o.w || 0.07), k: 9, a: 1 }, { w: (o.w || 0.07) * 5, k: 3, a: 0.18 }].map(s => { const geo = ribbonGeo(N); const m = new THREE.Mesh(geo, mk(BOLT_FS, VS_UV, U({ uCol: col, uA: s.a, uK: s.k }))); m.renderOrder = 8; m.frustumCulled = false; scene.add(m); return { m, geo, ...s }; });
    let pts = null, flick = 0; const dur = o.dur || 0.3;
    return add({ t: -(o.delay || 0), update(dt) { this.t += dt; if (this.t < 0) { for (const s of parts) s.m.visible = false; return true; } flick -= dt; const p = Math.min(1, this.t / dur);
      if (flick <= 0) { flick = 0.04; pts = jag(A, B, N, amp); }
      const on = (Math.sin(this.t * 80) > -0.3 ? 1 : 0.4) * (1 - p) ** 0.7;
      for (const s of parts) { s.m.visible = true; setRibbon(s.geo, pts, s.w * (1 - p * 0.5)); s.m.material.uniforms.uA.value = s.a * on; }
      if (p >= 1) { for (const s of parts) { kill(s.m); s.geo.dispose(); } return false; } return true; } });
  }

  /* ---------- a blade cut hanging in the air: hairline, then a flash that thins away ---------- */
  const cM = new THREE.Matrix4(), cX = new THREE.Vector3(), cY = new THREE.Vector3(), cZ = new THREE.Vector3();
  // dir: unit [x, y, z]. o: len, col, delay (hairline time), dur, w, hot
  function cut(x, y, z, dir, o = {}) {
    const m = new THREE.Mesh(G_QUAD, mk(CUT_FS, VS_UV, U({ uCol: new THREE.Color(o.col || '#fff'), uA: 0, uW: 0.04, uHot: o.hot ?? 2.5 }))); m.matrixAutoUpdate = false; m.renderOrder = 8; m.frustumCulled = false; scene.add(m);
    camera.getWorldPosition(camV); cX.set(...dir).normalize(); cZ.set(camV.x - x, camV.y - y, camV.z - z).normalize(); cY.crossVectors(cZ, cX).normalize(); cZ.crossVectors(cX, cY);
    const L = o.len || 3, W = o.w || 0.7; cM.makeBasis(cX.clone().multiplyScalar(L), cY.clone().multiplyScalar(W), cZ); cM.setPosition(x, y, z); m.matrix.copy(cM);
    const u = m.material.uniforms, d0 = o.delay ?? 0.06, dur = o.dur || 0.32;
    return add({ t: 0, update(dt) { this.t += dt;
      if (this.t < d0) { u.uW.value = 0.025; u.uA.value = 0.9 * Math.min(1, this.t / 0.02); }
      else { const p = Math.min(1, (this.t - d0) / dur); u.uW.value = 0.03 + 0.3 * Math.exp(-p * 7) * (1 - p) + 0.02 * (1 - p); u.uA.value = (1 - p) ** 1.2 * 1.3; if (p >= 1) { kill(m); return false; } }
      return true; } });
  }

  /* ---------- rune sigil on the ground ---------- */
  // o: r, dur, col, spin
  function sigil(x, y, z, o = {}) {
    const m = new THREE.Mesh(G_FLATP, mk(SIGIL_FS, VS_FLAT, U({ uCol: new THREE.Color(o.col || '#fff'), uA: 0, uRot: 0, uRev: 0, uT: 0 }))); m.position.set(x, y + 0.06, z); m.scale.setScalar(o.r || 4); m.renderOrder = 4; scene.add(m);
    const u = m.material.uniforms, dur = o.dur || 1.5;
    return add({ t: 0, flare: 0, update(dt) { this.t += dt; const p = Math.min(1, this.t / dur); this.flare = Math.max(0, this.flare - dt * 3);
      u.uRev.value = Math.min(1, this.t / 0.28); u.uRot.value += dt * (o.spin ?? 0.6) * (1 + this.flare * 4); u.uT.value = this.t; u.uA.value = (0.85 + this.flare * 1.5) * Math.min(1, (1 - p) * 5);
      m.scale.setScalar((o.r || 4) * (1 + this.flare * 0.04)); if (p >= 1 || this.stop) { kill(m); return false; } return true; } });
  }

  /* ---------- touch aim indicator (one mesh, shown while a skill button is dragged) ---------- */
  const aimM = new THREE.Mesh(G_FLATP, mk(AIM_FS, VS_FLAT, U({ uCol: new THREE.Color('#fff'), uMode: 0, uArc: 2, uT: 0 }))); aimM.userData.shared = true; aimM.material.depthTest = false; aimM.renderOrder = 9;   // drawn over the grass and bumps of the ground
  aimM.visible = false; aimM.frustumCulled = false; scene.add(aimM);
  // s: null (hide) or { x, z, yaw, shape: { kind: 'circle' | 'lane' | 'cone', r, at, len, w, arc }, col }
  function aim(s) {
    if (!s) { aimM.visible = false; return; }
    const sh = s.shape, u = aimM.material.uniforms; aimM.visible = true; u.uCol.value.set(s.col || '#fff');
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    if (sh.kind === 'lane') { const cx = s.x + fx * sh.len / 2, cz = s.z + fz * sh.len / 2; aimM.position.set(cx, groundY(cx, cz) + 0.09, cz); aimM.rotation.set(0, s.yaw, 0); aimM.scale.set(sh.w / 2, 1, sh.len / 2); u.uMode.value = 1; }
    else if (sh.kind === 'cone') { aimM.position.set(s.x, groundY(s.x, s.z) + 0.09, s.z); aimM.rotation.set(0, s.yaw, 0); aimM.scale.set(sh.r, 1, sh.r); u.uMode.value = 2; u.uArc.value = sh.arc || 2; }
    else { const cx = s.x + fx * (sh.at || 0), cz = s.z + fz * (sh.at || 0); aimM.position.set(cx, groundY(cx, cz) + 0.09, cz); aimM.rotation.set(0, s.yaw, 0); aimM.scale.set(sh.r, 1, sh.r); u.uMode.value = 0; }
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) if (!live[i].update(dt)) live.splice(i, 1);
    updStreaks(dt); updSpikes(dt); aimM.material.uniforms.uT.value += dt;
  }
  return { ring, dustWall, dome, pillar, spikes, crack, scar, crescent, cyclone, bolt, arc, cut, sigil, sparks, streak, aim, update, aimMesh: aimM, get count() { return live.length; } };
}
