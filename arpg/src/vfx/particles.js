// GPU-drawn, CPU-simulated sprite particles. One instanced quad per particle; the quad can stretch along its
// screen-space velocity (sparks, streaks), spin, and pick a tile from the procedural atlas. Colour and size blend
// from a start to an end value over the life; alpha fades in fast and out with a curve. Colours may go above 1:
// the HDR target and bloom turn that into glow.
import * as THREE from 'three';

const VS = `
attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec4 iMisc; // misc: size, stretch, rot, tile
varying vec4 vCol; varying vec2 vUv;
void main(){
  vCol = iCol;
  float tile = iMisc.w; vec2 cell = vec2(mod(tile, 4.0), 3.0 - floor(tile / 4.0));
  vUv = (cell + uv) / 4.0;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec2 c = position.xy; float size = iMisc.x;
  if (iMisc.y > 0.0) {
    vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz; vec2 d = vv.xy; float l = length(d);
    vec2 dir = l > 1e-4 ? d / l : vec2(0.0, 1.0); vec2 side = vec2(-dir.y, dir.x);
    float len = size + l * iMisc.y;
    mv.xy += side * c.x * size * 0.5 + dir * c.y * len;
  } else {
    float s = sin(iMisc.z), co = cos(iMisc.z);
    mv.xy += vec2(c.x * co - c.y * s, c.x * s + c.y * co) * size;
  }
  gl_Position = projectionMatrix * mv;
}`;
const FS = `uniform sampler2D uMap; varying vec4 vCol; varying vec2 vUv;
void main(){ vec4 t = texture2D(uMap, vUv); float a = t.a * vCol.a; if (a < 0.003) discard; gl_FragColor = vec4(vCol.rgb * t.rgb, a); }`;

export function createParticles(map, max, blending) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.attributes.position = quad.attributes.position; geo.attributes.uv = quad.attributes.uv;
  const aPos = new Float32Array(max * 3), aVel = new Float32Array(max * 3), aCol = new Float32Array(max * 4), aMisc = new Float32Array(max * 4);
  const at = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', at(aPos, 3)); geo.setAttribute('iVel', at(aVel, 3)); geo.setAttribute('iCol', at(aCol, 4)); geo.setAttribute('iMisc', at(aMisc, 4));
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uMap: { value: map } }, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = blending === THREE.AdditiveBlending ? 10 : 8;
  // struct of arrays
  const F = k => new Float32Array(max);
  const x = F(), y = F(), z = F(), vx = F(), vy = F(), vz = F(), t = F(), life = F(), s0 = F(), s1 = F(), r0 = F(), g0 = F(), b0 = F(), r1 = F(), g1 = F(), b1 = F(),
    a0 = F(), grav = F(), drag = F(), rot = F(), rotV = F(), tile = F(), stretch = F(), turb = F(), fadeIn = F(), bounce = F(), floor = F(), orbitX = F(), orbitZ = F(), orbit = F(), pull = F();
  let n = 0;
  const C = new THREE.Color(), C1 = new THREE.Color();
  function emit(o) {
    if (n >= max) return;   // full: drop (cheaper than evicting, and bursts stay readable)
    const i = n++;
    // heights are above the floor at the emit point (sys.ground, set per region), unless o.abs (world-space sources)
    const g0_ = sys.ground && !o.abs ? sys.ground(o.x, o.z) : 0;
    x[i] = o.x; y[i] = o.y + g0_; z[i] = o.z; vx[i] = o.vx || 0; vy[i] = o.vy || 0; vz[i] = o.vz || 0; t[i] = 0; life[i] = o.life || 1;
    s0[i] = o.size ?? 0.3; s1[i] = o.size1 ?? s0[i];
    C.set(o.col ?? '#ffffff'); if (o.k) C.multiplyScalar(o.k); C1.set(o.col1 ?? o.col ?? '#ffffff'); if (o.k1 ?? o.k) C1.multiplyScalar(o.k1 ?? o.k);
    r0[i] = C.r; g0[i] = C.g; b0[i] = C.b; r1[i] = C1.r; g1[i] = C1.g; b1[i] = C1.b;
    a0[i] = o.a ?? 1; grav[i] = o.g || 0; drag[i] = o.drag ?? 1; rot[i] = o.rot ?? Math.random() * 6.28; rotV[i] = o.rotV || 0; tile[i] = o.tile || 0;
    stretch[i] = o.stretch || 0; turb[i] = o.turb || 0; fadeIn[i] = o.fadeIn ?? 0.06; bounce[i] = o.bounce || 0; floor[i] = o.floor != null ? o.floor + g0_ : -999;
    orbit[i] = o.orbit || 0; orbitX[i] = o.ox ?? o.x; orbitZ[i] = o.oz ?? o.z; pull[i] = o.pull || 0;
  }
  function kill(i) {
    const j = --n; if (i === j) return;
    for (const A of [x, y, z, vx, vy, vz, t, life, s0, s1, r0, g0, b0, r1, g1, b1, a0, grav, drag, rot, rotV, tile, stretch, turb, fadeIn, bounce, floor, orbitX, orbitZ, orbit, pull]) A[i] = A[j];
  }
  let time = 0;
  function update(dt) {
    time += dt;
    for (let i = n - 1; i >= 0; i--) {
      t[i] += dt; if (t[i] >= life[i]) { kill(i); continue; }
      const d = Math.exp(-drag[i] * dt); vx[i] *= d; vy[i] *= d; vz[i] *= d; vy[i] -= grav[i] * dt;
      if (turb[i]) { const q = turb[i] * dt; vx[i] += Math.sin(y[i] * 2.1 + time * 3.3 + i) * q; vz[i] += Math.cos(x[i] * 1.9 + time * 2.7 + i * 0.7) * q; vy[i] += Math.sin(z[i] * 2.3 + time * 2.1) * q * 0.4; }
      if (orbit[i] || pull[i]) {   // swirl around (and toward) a vertical axis
        const dx = x[i] - orbitX[i], dz = z[i] - orbitZ[i], r = Math.hypot(dx, dz) || 1e-3;
        vx[i] += (-dz / r * orbit[i] - dx / r * pull[i]) * dt; vz[i] += (dx / r * orbit[i] - dz / r * pull[i]) * dt;
      }
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; rot[i] += rotV[i] * dt;
      if (y[i] < floor[i]) { y[i] = floor[i]; if (bounce[i]) { vy[i] = -vy[i] * bounce[i]; vx[i] *= 0.6; vz[i] *= 0.6; } else { vy[i] = 0; vx[i] *= 0.85; vz[i] *= 0.85; } }
    }
    for (let i = 0; i < n; i++) {
      const k = t[i] / life[i], fi = Math.min(1, t[i] / Math.max(1e-3, fadeIn[i])), fo = 1 - k * k;
      aPos[i * 3] = x[i]; aPos[i * 3 + 1] = y[i]; aPos[i * 3 + 2] = z[i];
      aVel[i * 3] = vx[i]; aVel[i * 3 + 1] = vy[i]; aVel[i * 3 + 2] = vz[i];
      aCol[i * 4] = r0[i] + (r1[i] - r0[i]) * k; aCol[i * 4 + 1] = g0[i] + (g1[i] - g0[i]) * k; aCol[i * 4 + 2] = b0[i] + (b1[i] - b0[i]) * k; aCol[i * 4 + 3] = a0[i] * fi * fo;
      aMisc[i * 4] = s0[i] + (s1[i] - s0[i]) * k; aMisc[i * 4 + 1] = stretch[i]; aMisc[i * 4 + 2] = rot[i]; aMisc[i * 4 + 3] = tile[i];
    }
    geo.instanceCount = n;
    for (const k of ['iPos', 'iVel', 'iCol', 'iMisc']) { const a = geo.attributes[k]; a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); }
  }
  const sys = { mesh, emit, update, ground: null, get count() { return n; }, clear() { n = 0; } };
  return sys;
}
