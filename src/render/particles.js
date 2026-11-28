// CPU-simulated, GPU-drawn particles: one additive system (sparks, embers, glow) and one alpha system (dust).
import * as THREE from 'three';

function system(max, additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute vec4 color; attribute float size; varying vec4 vC; uniform float uScale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5;
  const P = [];
  return {
    pts, P, max,
    spawn(o) { if (P.length >= max) P.shift(); P.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 1.5, life: 1, size: 0.15, col: new THREE.Color('#fff'), a: 1, grow: 0, ...o, t: 0 }); },
    update(dt) {
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life) { P.splice(i, 1); continue; } }
      for (const p of P) {
        const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const k = 1 - p.t / p.life;
        pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
        col[n * 4] = p.col.r; col[n * 4 + 1] = p.col.g; col[n * 4 + 2] = p.col.b; col[n * 4 + 3] = p.a * Math.min(1, k * 2) * Math.min(1, p.t * 12);
        size[n] = p.size * (1 + p.grow * (1 - k)); n++;
      }
      geo.setDrawRange(0, n);
      for (const k of ['position', 'color', 'size']) geo.attributes[k].needsUpdate = true;
    },
  };
}

export function buildParticles() {
  const add = system(1600, true), dust = system(500, false);
  const group = new THREE.Group(); group.add(add.pts, dust.pts);
  const C = new THREE.Color();
  return {
    group, add, dust,
    setScale(s) { add.pts.material.uniforms.uScale.value = s; dust.pts.material.uniforms.uScale.value = s; },
    burst(x, y, z, n, color, o = {}) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = (o.s0 ?? 1) + Math.random() * ((o.s1 ?? 5) - (o.s0 ?? 1));
        add.spawn({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: (o.up ?? 2) + Math.random() * (o.upR ?? 3), g: o.g ?? 9, drag: o.drag ?? 2.5, life: (o.l0 ?? 0.3) + Math.random() * (o.l1 ?? 0.5), size: (o.size ?? 0.12) * (0.6 + Math.random() * 0.8), col: C.set(Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color).clone() });
      }
    },
    puff(x, y, z, n, color = '#b8a68a', o = {}) {
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 0.5 + Math.random() * (o.s ?? 1.6); dust.spawn({ x: x + Math.cos(a) * 0.2, y: y + 0.1, z: z + Math.sin(a) * 0.2, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 0.3 + Math.random() * 0.8, g: -0.2, drag: 3, life: 0.5 + Math.random() * 0.5, size: 0.35 + Math.random() * 0.3, grow: 1.6, a: 0.35, col: new THREE.Color(color) }); }
    },
    update(dt) { add.update(dt); dust.update(dt); },
  };
}
