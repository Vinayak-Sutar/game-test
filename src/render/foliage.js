// Instanced grass: wind sway and gusts, and it parts around the player. (Trees and rocks are built in render/doorart.js.)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/util.js';

export const FOLIAGE_U = { uTime: { value: 0 }, uPlayer: { value: new THREE.Vector3(-99, 0, -99) }, uWind: { value: new THREE.Vector2(0.8, 0.35) } };

/* ---------- grass ---------- */
function clumpGeometry(seed) {
  const r = rng(seed), geos = [];
  for (let b = 0; b < 8; b++) {
    const H = 0.2 + r() * 0.32, W = 0.032 + r() * 0.03, a = r() * Math.PI * 2, ox = (r() - 0.5) * 0.45, oz = (r() - 0.5) * 0.45, bend = (r() - 0.3) * 0.25;
    const seg = 3, pos = [], bh = [], idx = [];
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, w = W * (1 - t * 0.92), y = H * t, f = bend * t * t;
      pos.push(-w, y, f, w, y, f); bh.push(t, t);
    }
    for (let s = 0; s < seg; s++) { const k = s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('bh', new THREE.Float32BufferAttribute(bh, 1));
    g.setIndex(idx);
    g.rotateY(a); g.translate(ox, 0, oz);
    const n = new Float32Array(pos.length); for (let i = 0; i < n.length; i += 3) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    geos.push(g);
  }
  return mergeGeometries(geos);
}

function grassMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
  const U = { ...FOLIAGE_U, uBase: { value: new THREE.Color('#4e7a2c') }, uTip: { value: new THREE.Color('#a8c25a') } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float bh;\nuniform float uTime;\nuniform vec3 uPlayer;\nuniform vec2 uWind;\nvarying float vBH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vBH = bh;
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float w = sin(uTime * 1.7 + ip.x * 0.35 + ip.z * 0.27) * 0.5 + sin(uTime * 0.6 + ip.x * 0.05) * 0.6;
      float gust = pow(max(0.0, sin((ip.x + ip.z) * 0.07 - uTime * 1.1)), 6.0) * 1.3;
      vec2 sway = uWind * (w * 0.22 + gust * 0.55 + 0.25);
      vec2 dp = ip.xz + transformed.xz - uPlayer.xz; float dl = length(dp);
      vec2 push = dl < 1.0 ? normalize(dp + 1e-4) * (1.0 - dl) * 0.45 : vec2(0.0);
      float k = bh * bh;
      transformed.xz += (sway + push) * k;
      transformed.y -= length(push) * k * 0.4;`);
    sh.fragmentShader = 'uniform vec3 uBase, uTip;\nvarying float vBH;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(uBase, uTip, vBH) * (0.72 + 0.4 * vBH);`);
  };
  mat.customProgramCacheKey = () => 'grass-v1';
  mat.userData.U = U;
  return mat;
}

export function buildGrass(world, density, avoid) {
  const group = new THREE.Group(), geo = clumpGeometry(7), mat = grassMaterial(), CH = 16, N = world.N;
  const r = rng(99), step = 0.5 / Math.sqrt(density), m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let cz = 0; cz < N; cz += CH) for (let cx = 0; cx < N; cx += CH) {
    const pts = [];
    for (let z = cz; z < cz + CH; z += step) for (let x = cx; x < cx + CH; x += step) {
      const px = x + (r() - 0.5) * step, pz = z + (r() - 0.5) * step;
      if (world.isVoid(px, pz) || world.waterAt(px, pz)) continue;
      const s = world.splatAt(px, pz);
      if (s[0] < 0.5 + r() * 0.25) continue;
      if (avoid(px, pz)) continue;
      pts.push(px, pz);
    }
    if (!pts.length) continue;
    const im = new THREE.InstancedMesh(geo, mat, pts.length / 2);
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i], z = pts[i + 1], sc = 0.7 + r() * 0.7;
      m4.makeScale(sc, sc * (0.8 + r() * 0.5), sc).setPosition(x, world.heightAt(x, z) - 0.02, z);
      im.setMatrixAt(i / 2, m4);
      im.setColorAt(i / 2, col.setHSL(0.16 + (r() - 0.5) * 0.08, 0.25, 0.78 + r() * 0.2));
    }
    im.receiveShadow = true; im.castShadow = false;
    im.computeBoundingSphere(); im.userData.c = [cx + CH / 2, cz + CH / 2]; im.userData.o = [cx, cz]; im.userData.pts = pts;
    group.add(im);
  }
  group.userData.mat = mat;
  return group;
}

/* ---------- trees ---------- */
