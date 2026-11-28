// Instanced grass (wind + player push), procedural painterly trees, scattered CC0 rocks and ferns.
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
function leafTexture(seed) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 170; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const l = 12 + r() * 14, w = l * (0.38 + r() * 0.12), rot = r() * Math.PI * 2, shade = 0.55 + r() * 0.45 * (1 - d / 140);
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = `rgb(${Math.round(228 * shade)},${Math.round(250 * shade)},${Math.round(205 * shade)})`;
    g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, -w, l / 2, 0); g.quadraticCurveTo(0, w, -l / 2, 0); g.fill();
    g.strokeStyle = `rgba(40,60,20,.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l / 2, 0); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function barkTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#5b4a3a'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 90; i++) { const x = r() * 64; g.strokeStyle = `rgba(${r() < 0.5 ? '20,14,10' : '140,120,96'},${0.25 + r() * 0.3})`; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 12, 80, x + (r() - 0.5) * 12, 170, x + (r() - 0.5) * 8, 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

const TREE_TYPES = {
  oak: { trunkH: 2.6, trunkR: 0.26, canopy: [2.4, 1.9, 2.4], cy: 3.6, cards: 70, card: [1.4, 2.1], tint: '#7fa548' },
  cypress: { trunkH: 1.2, trunkR: 0.18, canopy: [0.95, 3.6, 0.95], cy: 4.0, cards: 64, card: [1.0, 1.5], tint: '#4f7a3c' },
  olive: { trunkH: 1.9, trunkR: 0.24, canopy: [2.8, 1.3, 2.8], cy: 2.9, cards: 60, card: [1.3, 2.0], tint: '#93a77a' },
};

function treeGeometries(type, seed) {
  const T = TREE_TYPES[type], r = rng(seed);
  // Trunk with a slight lean and two branches.
  const trunk = new THREE.CylinderGeometry(T.trunkR * 0.55, T.trunkR, T.trunkH + 0.6, 8, 4); trunk.translate(0, (T.trunkH + 0.6) / 2 - 0.3, 0);
  const tp = trunk.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + Math.sin(y * 1.3 + seed) * 0.08 * y); }
  const parts = [trunk];
  for (let b = 0; b < 2; b++) { const br = new THREE.CylinderGeometry(T.trunkR * 0.2, T.trunkR * 0.4, 1.4, 6); br.translate(0, 0.7, 0); br.rotateZ((b ? 1 : -1) * (0.7 + r() * 0.3)); br.rotateY(r() * 6.28); br.translate(0, T.trunkH * (0.65 + b * 0.15), 0); parts.push(br); }
  const trunkGeo = mergeGeometries(parts); trunkGeo.computeVertexNormals();
  // Canopy: leaf cards inside an ellipsoid, normals pointing out from the centre for soft volume shading.
  const cards = [], ctr = new THREE.Vector3(0, T.cy, 0);
  for (let i = 0; i < T.cards; i++) {
    const u = r() * 2 - 1, a = r() * Math.PI * 2, rr = Math.cbrt(r()) * 0.9, s = Math.sqrt(1 - u * u);
    const p = new THREE.Vector3(Math.cos(a) * s * rr * T.canopy[0], u * rr * T.canopy[1] + T.cy, Math.sin(a) * s * rr * T.canopy[2]);
    const sz = T.card[0] + r() * (T.card[1] - T.card[0]), q = new THREE.PlaneGeometry(sz, sz);
    q.rotateX(r() * Math.PI); q.rotateY(r() * Math.PI * 2); q.rotateZ((r() - 0.5) * 1.2); q.translate(p.x, p.y, p.z);
    const qp = q.attributes.position, qn = q.attributes.normal, sw = new Float32Array(qp.count);
    for (let k = 0; k < qp.count; k++) {
      const v = new THREE.Vector3(qp.getX(k), qp.getY(k), qp.getZ(k)), n = v.clone().sub(ctr); n.y *= 0.6; n.normalize().multiplyScalar(0.8).add(new THREE.Vector3(0, 0.35, 0)).normalize();
      qn.setXYZ(k, n.x, n.y, n.z); sw[k] = Math.max(0, (v.y - T.trunkH * 0.6) / (T.cy + T.canopy[1]));
    }
    q.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
    cards.push(q);
  }
  return { trunkGeo, leafGeo: mergeGeometries(cards) };
}

function leafMaterial(tex) {
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, FOLIAGE_U);
    sh.vertexShader = 'attribute float sway;\nuniform float uTime;\nuniform vec2 uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float w = sin(uTime * 1.1 + ip.x * 0.2 + ip.z * 0.13) * 0.6 + sin(uTime * 2.7 + position.y + ip.x) * 0.15;
      transformed.xz += uWind * w * sway * 0.35;`);
    // Fake subsurface: leaves facing away from the sun still glow a little.
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.06;');
  };
  mat.customProgramCacheKey = () => 'leaf-v1';
  return mat;
}

export function buildTrees(world, spots) {
  const group = new THREE.Group(), leafTex = leafTexture(3), bark = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.95 });
  const leafMat = leafMaterial(leafTex), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rng(17), col = new THREE.Color();
  for (const type of Object.keys(TREE_TYPES)) {
    const list = spots.filter(s => s.type === type); if (!list.length) continue;
    const { trunkGeo, leafGeo } = treeGeometries(type, type.length * 31);
    const ti = new THREE.InstancedMesh(trunkGeo, bark, list.length), li = new THREE.InstancedMesh(leafGeo, leafMat, list.length);
    list.forEach((s, i) => {
      const sc = s.scale, y = world.heightAt(s.x, s.z) - 0.1;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2);
      m4.compose(new THREE.Vector3(s.x, y, s.z), q, new THREE.Vector3(sc, sc * (0.9 + r() * 0.25), sc));
      ti.setMatrixAt(i, m4); li.setMatrixAt(i, m4);
      li.setColorAt(i, col.set(TREE_TYPES[type].tint).offsetHSL((r() - 0.5) * 0.04, (r() - 0.5) * 0.1, (r() - 0.5) * 0.08));
    });
    for (const m of [ti, li]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); }
    li.userData.leaf = true;
  }
  group.userData.leafMat = leafMat;
  return group;
}

/* ---------- scattered CC0 meshes (rocks, ferns) ---------- */
export function scatterModel(scene, spots, { cast = true, receive = true } = {}) {
  const group = new THREE.Group(); if (!scene) return group;
  const meshes = []; scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  // Bucket by mesh variant AND 32 m cell so each InstancedMesh is small enough to be frustum-culled.
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), buckets = new Map(), CELL = 32;
  for (const s of spots) { const k = (s.v % meshes.length) + ':' + Math.floor(s.x / CELL) + ':' + Math.floor(s.z / CELL); (buckets.get(k) || buckets.set(k, []).get(k)).push(s); }
  const geos = meshes.map(src => { src.updateWorldMatrix(true, false); return src.geometry.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(src.getWorldQuaternion(new THREE.Quaternion()))); });
  for (const [k, list] of buckets) {
    const mi = +k.split(':')[0], im = new THREE.InstancedMesh(geos[mi], meshes[mi].material, list.length);
    list.forEach((s, i) => { q.setFromEuler(new THREE.Euler(s.tilt || 0, s.ry, 0)); m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.scale, s.scale * (s.sy || 1), s.scale)); im.setMatrixAt(i, m4); });
    im.castShadow = cast; im.receiveShadow = receive; im.computeBoundingSphere(); group.add(im);
  }
  return group;
}
