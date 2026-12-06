// Combat VFX: crisp slash smears (arc ribbons revealed along the swing) and ground telegraphs.
import * as THREE from 'three';

function arcGeometry(segs = 28) {
  // strip along angle s∈[0,1] (attribute), inner→outer r∈[0,1]
  const pos = [], att = [], idx = [];
  for (let i = 0; i <= segs; i++) for (let j = 0; j < 2; j++) { pos.push(0, 0, 0); att.push(i / segs, j); }
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sr', new THREE.Float32BufferAttribute(att, 2)); g.setIndex(idx); return g;
}
// The arc lies in the mesh's local XZ plane (angle 0 = forward +Z); rotating the mesh (pitch) makes overhead arcs.
const SLASH_V = `attribute vec2 sr; uniform float uA0, uA1, uR0, uR1, uTilt; varying vec2 vSR;
  void main(){ vSR = sr; float a = mix(uA0, uA1, sr.x), r = mix(uR0, uR1, sr.y);
    vec3 p = vec3(sin(a) * r, sin(a) * r * uTilt, cos(a) * r);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const SLASH_F = `uniform float uHead, uLife; uniform vec3 uCol; varying vec2 vSR;
  void main(){ float s = vSR.x; if (s > uHead) discard;
    float tail = smoothstep(uHead - 0.75, uHead, s);
    float edge = smoothstep(0.0, 0.35, vSR.y) * (1.0 - smoothstep(0.82, 1.0, vSR.y));
    float core = smoothstep(0.62, 0.95, vSR.y) * 0.7;
    float a = tail * (edge * 0.55 + core) * uLife;
    gl_FragColor = vec4(mix(uCol, vec3(1.0), core * 0.6), a); }`;

export function createFX(scene, particles) {
  const geo = arcGeometry(), pool = [], live = [];
  // death dissolve: a pool of instanced shards (tumble out, bounce once, shrink away) + wisps rising off the body
  const SH_N = 220, shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15, flatShading: true }), SH_N), shL = [], shM = new THREE.Matrix4(), shQ = new THREE.Quaternion(), shE = new THREE.Euler(), shV = new THREE.Vector3(), shS = new THREE.Vector3(), shC = new THREE.Color();
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shards.count = 0; shards.frustumCulled = false; shards.castShadow = true; shards.setColorAt(0, shC.set('#fff')); scene.add(shards);
  function get() {
    let m = pool.pop();
    if (!m) {
      m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: SLASH_V, fragmentShader: SLASH_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uA0: { value: 0 }, uA1: { value: 1 }, uR0: { value: 0.5 }, uR1: { value: 1.8 }, uTilt: { value: 0 }, uHead: { value: 0 }, uLife: { value: 1 }, uCol: { value: new THREE.Color() } } }));
      m.frustumCulled = false; m.renderOrder = 6;
    }
    scene.add(m); return m;
  }
  return {
    // o: { n, cols, size, ground (y of the floor), up, spread, wisp (colour), wisps }
    dissolve(x, y, z, o = {}) {
      const n = o.n || 14, cols = o.cols || ['#2a2428', '#4a4248', '#6a6268'], sz = o.size || 0.11, sp = o.spread || 1;
      for (let i = 0; i < n; i++) { if (shL.length >= SH_N) shL.shift(); const a = Math.random() * Math.PI * 2, v = (2 + Math.random() * 4) * sp;
        shL.push({ x: x + (Math.random() - 0.5) * 0.5 * sp, y: y + (Math.random() - 0.3) * 0.6 * sp, z: z + (Math.random() - 0.5) * 0.5 * sp, vx: Math.cos(a) * v, vy: (o.up || 3) + Math.random() * 3, vz: Math.sin(a) * v,
          rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 14, s: sz * (0.6 + Math.random() * 0.9), t: 0, life: 0.9 + Math.random() * 0.6, g: o.ground ?? y - 1, bounced: false, col: cols[i % cols.length] }); }
      if (particles) for (let i = 0; i < (o.wisps ?? 7); i++) particles.add.spawn({ x: x + (Math.random() - 0.5) * 0.7 * sp, y, z: z + (Math.random() - 0.5) * 0.7 * sp, vx: (Math.random() - 0.5) * 0.6, vy: 0.9 + Math.random() * 1.1, vz: (Math.random() - 0.5) * 0.6, g: -0.5, drag: 1.1, life: 1.3 + Math.random() * 0.9, size: 0.1 + Math.random() * 0.08, grow: 0.6, col: new THREE.Color(o.wisp || '#f3e2c7') });
    },
    // yaw: facing; a0/a1: arc relative to facing (radians, + = to the knight's left); roll π/2 turns it into a vertical (overhead) arc
    slash(x, y, z, yaw, a0, a1, r0, r1, col, dur = 0.16, roll = 0) {
      const m = get(), u = m.material.uniforms; m.position.set(x, y, z); m.rotation.set(0, yaw, roll, 'YXZ');
      u.uA0.value = a0; u.uA1.value = a1; u.uR0.value = r0; u.uR1.value = r1; u.uHead.value = 0; u.uLife.value = 1; u.uCol.value.set(col);
      live.push({ m, t: 0, dur });
    },
    update(dt) {
      let n = 0;
      for (let i = shL.length - 1; i >= 0; i--) { const p = shL[i]; p.t += dt; if (p.t >= p.life) { shL.splice(i, 1); continue; }
        p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt;
        if (p.y < p.g + p.s * 0.5) { p.y = p.g + p.s * 0.5; if (!p.bounced) { p.bounced = true; p.vy = -p.vy * 0.35; p.vx *= 0.5; p.vz *= 0.5; p.wx *= 0.4; p.wy *= 0.4; } else { p.vy = 0; p.vx *= 0.85; p.vz *= 0.85; p.wx *= 0.8; p.wy *= 0.8; } } }
      for (const p of shL) { if (n >= SH_N) break; const k = 1 - Math.max(0, (p.t - p.life * 0.55) / (p.life * 0.45)); shQ.setFromEuler(shE.set(p.rx, p.ry, 0)); shM.compose(shV.set(p.x, p.y, p.z), shQ, shS.setScalar(p.s * k)); shards.setMatrixAt(n, shM); shards.setColorAt(n, shC.set(p.col)); n++; }
      shards.count = n; shards.instanceMatrix.needsUpdate = true; if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
      for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i]; s.t += dt; const u = s.m.material.uniforms, k = s.t / s.dur;
        u.uHead.value = Math.min(1, k * 1.6); u.uLife.value = 1 - Math.max(0, (k - 0.6) / 0.4);
        if (k >= 1) { scene.remove(s.m); pool.push(s.m); live.splice(i, 1); }
      }
    },
  };
}

// Ground telegraph: a flat sector/circle that fills up, red-orange, for enemy wind-ups.
export function createTelegraphs(scene) {
  const mat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uFill: { value: 0 }, uArc: { value: 6.3 }, uFaint: { value: 0 }, uCol: { value: new THREE.Color('#ff5a3a') } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uFill, uArc, uFaint; uniform vec3 uCol; varying vec2 vP;
      void main(){ float r = length(vP); float a = abs(atan(vP.x, vP.y)); if (r > 1.0 || a > uArc * 0.5) discard;
        float ring = smoothstep(0.9, 1.0, r) + smoothstep(uFill - 0.04, uFill, r) * (1.0 - smoothstep(uFill, uFill + 0.01, r)) * 0.0;
        float fill = r < uFill ? 0.32 : 0.08; float edge = smoothstep(0.86, 0.98, r);
        if (uFaint > 0.5) { float e2 = smoothstep(0.9, 0.97, r) * (1.0 - smoothstep(0.985, 1.0, r)); gl_FragColor = vec4(uCol, e2 * 0.5); return; }   // faint: a thin outline, no timer
        gl_FragColor = vec4(uCol, fill + edge * 0.7); }` });
  const geo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), list = [];
  const laneGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  return {
    add(x, y, z, yaw, radius, arc, dur, col = '#ff5a3a') { const m = new THREE.Mesh(geo, mat()); m.position.set(x, y + 0.06, z); m.rotation.y = yaw; m.scale.setScalar(radius); m.material.uniforms.uArc.value = arc; m.material.uniforms.uCol.value.set(col); m.renderOrder = 3; scene.add(m); const t = { m, t: 0, dur }; list.push(t); return t; },
    // Where something lands that you can't see coming (lobs, eruptions, burrowing): a faint thin outline with no timer,
    // unless Warnings is set to 'clear' (then the old filling marker).
    mark(x, y, z, yaw, radius, arc, dur, col) { const t = this.add(x, y, z, yaw, radius, arc, dur, col); if (!(this.clear && this.clear())) t.m.material.uniforms.uFaint.value = 1; return t; },
    markLane(x, y, z, yaw, len, width, dur, col) { const t = this.lane(x, y, z, yaw, len, width, dur, col); if (!(this.clear && this.clear())) t.m.material.uniforms.uFaint.value = 1; return t; },
    // A straight lane from (x,z) along yaw: length × width. Fills from the start toward the end.
    lane(x, y, z, yaw, len, width, dur, col = '#ff5a3a') {
      const m = new THREE.Mesh(laneGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uFill: { value: 0 }, uFaint: { value: 0 }, uCol: { value: new THREE.Color(col) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uFill, uFaint; uniform vec3 uCol; varying vec2 vUv; void main(){ float edge = smoothstep(0.38, 0.5, abs(vUv.x - 0.5)); float a = uFaint > 0.5 ? smoothstep(0.43, 0.48, abs(vUv.x - 0.5)) * 0.45 : (vUv.y < uFill ? 0.32 : 0.08) + edge * 0.6; gl_FragColor = vec4(uCol, a); }' }));
      m.position.set(x, y + 0.07, z); m.rotation.y = yaw; m.scale.set(width, 1, len); m.renderOrder = 3; scene.add(m);
      const t = { m, t: 0, dur }; list.push(t); return t;
    },
    update(dt) { for (let i = list.length - 1; i >= 0; i--) { const t = list[i]; t.t += dt; t.m.material.uniforms.uFill.value = Math.min(1, t.t / t.dur); if (t.t >= t.dur || t.kill) { scene.remove(t.m); t.m.material.dispose(); list.splice(i, 1); } } },
  };
}

// Bow charge ring at the Knight's feet. state: 0 drawing, 1 perfect window, 2 over-held.
export function createChargeRing(scene) {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uP: { value: 0 }, uS: { value: 0 }, uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uP, uS, uT, uA; varying vec2 vP;
      void main(){ float r = length(vP); if (r < 0.78 || r > 1.0) discard;
        float ang = atan(vP.x, -vP.y) / 6.2831853 + 0.5; float on = step(ang, uP);
        vec3 c = uS > 1.5 ? vec3(0.8, 0.35, 0.15) : uS > 0.5 ? mix(vec3(1.0), vec3(1.0, 0.85, 0.5), 0.5 + 0.5 * sin(uT * 40.0)) : vec3(1.0, 0.62, 0.25);
        float edge = smoothstep(0.78, 0.82, r) * (1.0 - smoothstep(0.96, 1.0, r));
        float a = (on * (uS > 0.5 && uS < 1.5 ? 1.0 : 0.75) + (1.0 - on) * 0.12) * edge * uA;
        gl_FragColor = vec4(c * (uS > 0.5 && uS < 1.5 ? 2.0 : 1.0), a); }` });
  const m = new THREE.Mesh(new THREE.RingGeometry(0.0, 1.0, 64).rotateX(-Math.PI / 2), mat); m.renderOrder = 4; m.frustumCulled = false; scene.add(m);
  let A = 0, T = 0;
  return { update(x, y, z, drawing, prog, st, dt) {
    T += dt; A += ((drawing ? 1 : 0) - A) * Math.min(1, dt * 14); m.visible = A > 0.02;
    m.position.set(x, y + 0.06, z); m.scale.setScalar(st === 1 ? 0.95 + Math.sin(T * 30) * 0.03 : 0.9);
    mat.uniforms.uP.value = prog; mat.uniforms.uS.value = st; mat.uniforms.uT.value = T; mat.uniforms.uA.value = A;
  } };
}
