// Code-built faceted world art for the sandbox (no scanned textures).
// Terrain is coloured per face from the biome palette; trees and rocks come from the Style Lab kit.
import * as THREE from 'three';
import { painterlyMat } from '../stylelab/styles.js';
import { xray } from './xray.js';
import { treeGeo, rockGeo, fbm3 } from '../stylelab/kit.js';
import { rng, clamp, sstep } from '../core/util.js';

const FACET = { flat: true, smooth: false };
let MAT = null;
export const worldMaterial = () => (MAT = MAT || xray(painterlyMat({ flatShading: true, roughness: 0.95 }, { scale: 0.2, k: 0.85, hue: 1 })));   // trees, rocks, cliffs go see-through around the Knight
const kitColors = p => ({ grass: p.grass, grassLight: p.grassLight, dirt: p.dirt, cliff: p.rock, cliffDark: p.rockDark, rock: p.rock, moss: p.moss, bark: p.bark, leaf: p.leaf, leafLight: p.leafLight, stone: p.stone, metal: '#3e3840' });

export function buildFacetTerrain(world) {
  const V = world.V, N = world.N, pos = new Float32Array(N * N * 18);
  let q = 0;
  const P = (i, j) => { const k = j * V + i; pos[q++] = i; pos[q++] = world.h[k]; pos[q++] = j; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if ((i + j) % 2) { P(i, j); P(i, j + 1); P(i + 1, j); P(i + 1, j); P(i, j + 1); P(i + 1, j + 1); }
    else { P(i, j); P(i, j + 1); P(i + 1, j + 1); P(i, j); P(i + 1, j + 1); P(i + 1, j); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, worldMaterial()); mesh.receiveShadow = true; mesh.castShadow = true;
  const tmp = new THREE.Color(), A = new THREE.Color(), B = new THREE.Color();
  mesh.userData.recolor = pal => {
    const col = geo.attributes.color.array, nrm = geo.attributes.normal.array, r = rng(9);
    for (let t = 0; t < pos.length; t += 9) {
      const cx = (pos[t] + pos[t + 3] + pos[t + 6]) / 3, cy = (pos[t + 1] + pos[t + 4] + pos[t + 7]) / 3, cz = (pos[t + 2] + pos[t + 5] + pos[t + 8]) / 3;
      const s = world.splatAt(cx, cz), up = nrm[t + 1], v = fbm3(cx * 0.12, 0, cz * 0.12) * 0.5 + 0.5, w = world.waterAt(cx, cz);
      if (up < 0.62 || cy < 0.3 || s[2] > 0.55) { tmp.set(pal.rock).lerp(A.set(pal.rockDark), clamp((0.6 - cy) / 14, 0, 1) * 0.9 + (up < 0.3 ? 0.1 : 0)); if (up > 0.5 && cy > 0.3) tmp.lerp(B.set(pal.moss), 0.45); }
      else {
        tmp.set(pal.grass).lerp(A.set(pal.grassLight), sstep(0.5, 0.85, v) * 0.7);
        tmp.lerp(A.set(pal.dirt), clamp(s[1] * 1.15, 0, 1)); tmp.lerp(A.set(pal.sand), clamp(s[3] * 1.2, 0, 1));
        if (w) tmp.lerp(A.set(pal.rockDark), clamp(w.depth * 0.5, 0, 0.6));
      }
      tmp.multiplyScalar(0.96 + r() * 0.06 + fbm3(cx * 0.5, 3, cz * 0.5) * 0.08);   // painted jitter, low-frequency so flat areas don't checker
      for (let k = 0; k < 3; k++) { col[t + k * 3] = tmp.r; col[t + k * 3 + 1] = tmp.g; col[t + k * 3 + 2] = tmp.b; }
    }
    geo.attributes.color.needsUpdate = true;
  };
  return mesh;
}

// Instanced trees/rocks from the kit; rebuilt on palette change (cheap: a few variants).
export function buildFacetFlora(world, treeSpots, rockSpots) {
  const group = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const SHAPE = { oak: [1, 1, 1], olive: [1.25, 0.78, 1.25], cypress: [0.55, 1.45, 0.55] };
  group.userData.rebuild = pal => {
    for (const c of [...group.children]) { group.remove(c); c.dispose && c.dispose(); c.geometry.dispose(); }
    const C = kitColors(pal), mat = worldMaterial(), r = rng(21);
    const tv = [5, 9, 13].map(s => treeGeo(FACET, C, s)), rv = [3, 4, 5, 6].map(s => rockGeo(FACET, C, s, 1));
    tv.forEach((geo, vi) => {
      const list = treeSpots.filter((_, i) => i % tv.length === vi); if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((s, i) => { const sh = SHAPE[s.type] || SHAPE.oak, k = s.scale * 0.85; q.setFromAxisAngle(up, r() * 6.28); m4.compose(new THREE.Vector3(s.x, world.heightAt(s.x, s.z) - 0.15, s.z), q, new THREE.Vector3(sh[0] * k, sh[1] * k, sh[2] * k)); im.setMatrixAt(i, m4); });
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
    });
    rv.forEach((geo, vi) => {
      const list = rockSpots.filter(s => s.v % rv.length === vi); if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((s, i) => { q.setFromEuler(new THREE.Euler(s.tilt || 0, s.ry, 0)); m4.compose(new THREE.Vector3(s.x, s.y + 0.1 * s.scale, s.z), q, new THREE.Vector3(s.scale * 1.1, s.scale * (s.sy || 1), s.scale * 1.1)); im.setMatrixAt(i, m4); });
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
    });
  };
  return group;
}
