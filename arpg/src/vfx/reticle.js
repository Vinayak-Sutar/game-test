// Ground reticles for deliberate (held) casts, and the lock-on marker.
//   circle: a placed area (Frost Bind); line: a straight path from the caster that fills with charge (Ember Bolt)
//   lock: a slowly turning bracket ring under the locked foe
// All additive, drawn on the ground, procedural (no textures).
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// a soft ring with ticks; uFill draws an inner disc (the warning fill), uOk dims an out-of-range placement
const CIRCLE_FS = `uniform vec3 uCol; uniform float uT, uFill, uA; varying vec2 vUv;
void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
  float ring = smoothstep(0.86, 0.93, r) * (1.0 - smoothstep(0.95, 1.0, r));
  float ticks = step(0.75, fract(a / 6.2832 * 24.0 + uT * 0.4)) * smoothstep(0.74, 0.8, r) * (1.0 - smoothstep(0.84, 0.86, r));
  float fill = (1.0 - smoothstep(uFill - 0.03, uFill, r)) * 0.22 + (1.0 - smoothstep(0.0, 0.9, r)) * 0.06;
  float a2 = (ring * 1.0 + ticks * 0.7 + fill) * uA; if (a2 < 0.002) discard;
  gl_FragColor = vec4(uCol * a2, a2); }`;
// a strip: soft edges, chevrons running along it, a filled part up to uFill (the charge)
const LINE_FS = `uniform vec3 uCol, uCol2; uniform float uT, uFill, uA, uLen; varying vec2 vUv;
void main(){ float across = abs(vUv.x - 0.5) * 2.0, along = vUv.y;
  float edge = smoothstep(0.75, 0.95, across) * (1.0 - smoothstep(0.95, 1.0, across));
  float chev = step(0.7, fract((along * uLen * 0.9) - uT * 2.0 - across * 0.35)) * (1.0 - across) * 0.35;
  float filled = 1.0 - step(uFill, along);
  float body = 0.08 + chev + filled * (0.25 + 0.25 * (1.0 - across));
  float tip = smoothstep(0.9, 1.0, along) * 0.0;
  float a = (edge * 0.9 + body + tip) * uA * (1.0 - smoothstep(0.92, 1.0, along) * 0.6);
  vec3 c = mix(uCol, uCol2, filled);
  gl_FragColor = vec4(c * a, a); }`;
const LOCK_FS = `uniform vec3 uCol; uniform float uT, uA; varying vec2 vUv;
void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x) + uT * 0.8;
  float br = step(0.62, fract(a / 6.2832 * 4.0)) ;
  float ring = smoothstep(0.86, 0.9, r) * (1.0 - smoothstep(0.94, 0.98, r)) * br;
  float inner = smoothstep(0.66, 0.7, r) * (1.0 - smoothstep(0.72, 0.76, r)) * 0.35;
  float a2 = (ring + inner) * uA; if (a2 < 0.002) discard; gl_FragColor = vec4(uCol * a2, a2); }`;

export function createReticle(scene) {
  const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const lineGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const col = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const circle = new THREE.Mesh(plane, mk(CIRCLE_FS, { uCol: { value: col('#9fdcff', 2) }, uT: { value: 0 }, uFill: { value: 0 }, uA: { value: 1 } }));
  const line = new THREE.Mesh(lineGeo, mk(LINE_FS, { uCol: { value: col('#ffb070', 1.4) }, uCol2: { value: col('#ff7a2a', 2.4) }, uT: { value: 0 }, uFill: { value: 0 }, uA: { value: 1 }, uLen: { value: 10 } }));
  const lock = new THREE.Mesh(plane, mk(LOCK_FS, { uCol: { value: col('#ffc870', 1.1) }, uT: { value: 0 }, uA: { value: 0 } }));
  for (const m of [circle, line, lock]) { m.visible = false; m.renderOrder = 8; m.frustumCulled = false; scene.add(m); }
  let t = 0, lockT = null;
  return {
    // o: { x, z, r, col, fill (0..1), ok }
    circle(o) { circle.visible = true; circle.position.set(o.x, 0.07, o.z); circle.scale.setScalar(o.r); const u = circle.material.uniforms; if (o.col) u.uCol.value.copy(col(o.col, 2)); u.uFill.value = o.fill ?? 0; u.uA.value = o.ok === false ? 0.35 : 1; },
    // o: { x, z (start), yaw, len, w, fill (charge 0..1), col, col2 }
    line(o) { line.visible = true; line.position.set(o.x, 0.07, o.z); line.rotation.y = o.yaw; line.scale.set(o.w ?? 0.9, 1, o.len); const u = line.material.uniforms; u.uFill.value = o.fill ?? 0; u.uLen.value = o.len; if (o.col) u.uCol.value.copy(col(o.col, 1.4)); if (o.col2) u.uCol2.value.copy(col(o.col2, 2.4)); },
    hide() { circle.visible = false; line.visible = false; },
    setLock(e) { lockT = e; },
    update(dt) {
      t += dt; circle.material.uniforms.uT.value = t; line.material.uniforms.uT.value = t; lock.material.uniforms.uT.value = t;
      const u = lock.material.uniforms.uA;
      if (lockT && !lockT.dead) { lock.visible = true; const r = (lockT.T.r * lockT.scale) * 1.6 + 0.6; lock.position.set(lockT.x, 0.08, lockT.z); lock.scale.setScalar(r * (1 + Math.max(0, 0.3 - u.value) * 1.5)); u.value = Math.min(1, u.value + dt * 5); }
      else { u.value = Math.max(0, u.value - dt * 5); if (u.value <= 0) lock.visible = false; }
    },
  };
}
