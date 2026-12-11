// A level (one region): rooms joined by paths, walled by cliffs, built from a layout (layouts.js). Walkable space is a
// signed distance field (circles + capsules); the terrain, the props and the rooms all come from it. Everything goes in
// one group so the region can be disposed when you travel. Art is the faceted kit from
// the main game (stylelab/kit.js: trees, rocks, columns, blocks, braziers, grass) with its painterly material.
import * as THREE from 'three';
import { painterlyMat } from '../stylelab/styles.js';
import { treeGeo, rockGeo, columnGeo, blockGeo, brazierGeo, tuftGeo, fbm3 } from '../stylelab/kit.js';
import { rng, clamp, lerp, sstep } from '../core/util.js';
import { DECALS } from '../vfx/textures.js';

export const PAL = { grass: '#4b5b3f', grassLight: '#7f8b59', dirt: '#6b5747', sand: '#7d6c58', rock: '#5f5c66', rockDark: '#1c1a24', leaf: '#3d503a', leafLight: '#738a58',
  bark: '#3e3028', stone: '#928d86', moss: '#5a6a40', metal: '#3e3840', cliff: '#5f5c66', cliffDark: '#1c1a24' };
const FACET = { flat: true, smooth: false };
// camera looks from +x+z; screen "up" is −x−z. Layout is authored in screen terms (u right, v up) and turned into world.
const R = [Math.SQRT1_2, -Math.SQRT1_2], F = [-Math.SQRT1_2, -Math.SQRT1_2], TOWARD_CAM = [Math.SQRT1_2, Math.SQRT1_2];
const W = (u, v) => ({ x: u * R[0] + v * F[0], z: u * R[1] + v * F[1] });

export { W };

export function createLevel(sceneRoot, fx, L) {
  const scene = new THREE.Group(); sceneRoot.add(scene);   // everything of this region, removed by dispose()
  const rooms = L.rooms.map(r => ({ ...r, ...W(r.u, r.v) })), byId = id => rooms.find(r => r.id === id);
  const caps = [];
  for (const p of L.paths) { const pts = p.pts.map(q => W(...q)); for (let i = 0; i < pts.length - 1; i++) caps.push({ a: pts[i], b: pts[i + 1], r: p.w ?? 3.6 });
    caps.push({ a: byId(p.a), b: pts[0], r: p.w ?? 3.6 }); if (p.b) caps.push({ a: pts[pts.length - 1], b: byId(p.b), r: p.w ?? 3.6 }); }
  const colliders = [];   // { x, z, r } solid props inside walkable space

  const segD = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz; const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L, 0, 1); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
  // signed distance to the walkable area's edge (negative inside), with a little wobble so edges aren't perfect arcs
  function sdf(x, z) { let d = 1e9; for (const r of rooms) d = Math.min(d, Math.hypot(x - r.x, z - r.z) - r.r); for (const c of caps) d = Math.min(d, segD(x, z, c.a, c.b) - c.r); return d + fbm3(x * 0.18, 0, z * 0.18) * 1.1; }
  const grad = (x, z) => { const e = 0.5, gx = sdf(x + e, z) - sdf(x - e, z), gz = sdf(x, z + e) - sdf(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
  // keep a body of radius rad inside: push out of walls and solid props
  function push(p, rad = 0.45) {
    for (let k = 0; k < 2; k++) { const d = sdf(p.x, p.z) + rad; if (d > 0) { const [gx, gz] = grad(p.x, p.z); p.x -= gx * d; p.z -= gz * d; } }
    for (const c of colliders) { const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz), m = c.r + rad; if (l < m && l > 1e-4) { p.x = c.x + dx / l * m; p.z = c.z + dz / l * m; } }
  }
  const walkable = (x, z, rad = 0.4) => sdf(x, z) < -rad && !colliders.some(c => Math.hypot(x - c.x, z - c.z) < c.r + rad);
  const roomOf = (x, z) => rooms.find(r => Math.hypot(x - r.x, z - r.z) < r.r);

  /* ---------------------------------------------------------------- terrain */
  // a lake (layout.lake { u, v, r }): the ground outside the walkable area sinks under water instead of rising to cliffs
  const lake = L.lake ? { ...W(L.lake.u, L.lake.v), r: L.lake.r } : null, inLake = (x, z) => lake && Math.hypot(x - lake.x, z - lake.z) < lake.r;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const r of rooms) { minX = Math.min(minX, r.x - r.r); maxX = Math.max(maxX, r.x + r.r); minZ = Math.min(minZ, r.z - r.r); maxZ = Math.max(maxZ, r.z + r.r); }
  const M = 26; minX -= M; maxX += M; minZ -= M; maxZ += M;
  const STEP = 1.1, NX = Math.ceil((maxX - minX) / STEP), NZ = Math.ceil((maxZ - minZ) / STEP);
  const H = new Float32Array((NX + 1) * (NZ + 1)), SD = new Float32Array((NX + 1) * (NZ + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = minX + i * STEP, z = minZ + j * STEP, s = sdf(x, z), k = j * (NX + 1) + i; SD[k] = s;
    if (s <= 0) { H[k] = 0; continue; }
    if (inLake(x, z)) { H[k] = -1.6 * sstep(0, 2.5, s); continue; }
    const [gx, gz] = grad(x, z), facing = gx * TOWARD_CAM[0] + gz * TOWARD_CAM[1];
    const tall = lerp(7.5, 0.7, sstep(-0.15, 0.55, facing)), n = fbm3(x * 0.12, 1, z * 0.12) * 0.5 + 0.5;
    H[k] = tall * sstep(0.2, 4.5, s) * (0.75 + n * 0.5) + sstep(0.5, 3, s) * fbm3(x * 0.4, 2, z * 0.4) * 0.5;
  }
  const hAt = (i, j) => H[j * (NX + 1) + i], sAt = (i, j) => SD[j * (NX + 1) + i];
  const pos = new Float32Array(NX * NZ * 18), cols = new Float32Array(NX * NZ * 18); let q = 0;
  const P = (i, j) => { pos[q++] = minX + i * STEP; pos[q++] = hAt(i, j); pos[q++] = minZ + j * STEP; };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if ((i + j) % 2) { P(i, j); P(i, j + 1); P(i + 1, j); P(i + 1, j); P(i, j + 1); P(i + 1, j + 1); }
    else { P(i, j); P(i, j + 1); P(i + 1, j + 1); P(i, j); P(i + 1, j + 1); P(i + 1, j); }
  }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.computeVertexNormals();
  const nrm = tg.attributes.normal.array, C = new THREE.Color(), A = new THREE.Color(), rr = rng(5);
  const c = k => new THREE.Color(PAL[k]);
  for (let t = 0; t < pos.length; t += 9) {
    const cx = (pos[t] + pos[t + 3] + pos[t + 6]) / 3, cy = (pos[t + 1] + pos[t + 4] + pos[t + 7]) / 3, cz = (pos[t + 2] + pos[t + 5] + pos[t + 8]) / 3, up = nrm[t + 1];
    const s = sdf(cx, cz), v = fbm3(cx * 0.15, 0, cz * 0.15) * 0.5 + 0.5, room = roomOf(cx, cz);
    if (up < 0.72) { C.copy(c('rock')).lerp(A.set(PAL.rockDark), clamp(1 - cy / 7, 0, 1) * 0.55 + (up < 0.35 ? 0.15 : 0)); if (up > 0.55) C.lerp(A.set(PAL.moss), 0.35); }
    else if (s > 0.3) { C.copy(c('grass')).lerp(A.set(PAL.grassLight), sstep(0.55, 0.9, v) * 0.6).multiplyScalar(0.8 + clamp(cy / 8, 0, 0.3)); }
    else if (room && room.floor === 'stone' && s < -1.2) {   // worn flagstones
      const ti = Math.floor(cx / 2.2 + Math.floor(cz / 2.2) * 0.5), tj = Math.floor(cz / 2.2), hash = Math.abs(Math.sin(ti * 12.9898 + tj * 78.233) * 43758.5453) % 1;
      C.copy(c('stone')).multiplyScalar(0.62 + hash * 0.22); C.lerp(A.set(PAL.moss), sstep(0.6, 0.9, v) * 0.45); if (s > -2.5) C.lerp(A.set(PAL.dirt), 0.4);
    } else {
      C.copy(c('grass')).lerp(A.set(PAL.grassLight), sstep(0.5, 0.85, v) * 0.5);
      C.lerp(A.set(PAL.dirt), sstep(-0.6, -2.4, s) * 0.85 * (room && room.floor === 'dirt' ? 1 : 0.92)); C.lerp(A.set(PAL.sand), sstep(0.65, 0.9, v) * sstep(-2, -4, s) * 0.4);
    }
    C.multiplyScalar(0.95 + rr() * 0.07);
    for (let k = 0; k < 3; k++) { cols[t + k * 3] = C.r; cols[t + k * 3 + 1] = C.g; cols[t + k * 3 + 2] = C.b; }
  }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = painterlyMat({ flatShading: true, roughness: 0.95 }, { scale: 0.2, k: 0.8, hue: 1 });
  const ground = new THREE.Mesh(tg, mat); ground.receiveShadow = true; ground.castShadow = true; scene.add(ground);
  if (lake) {   // the water: a dark, slightly glossy sheet just below the walkable floor
    const wm = new THREE.MeshStandardMaterial({ color: '#16303a', roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.88 });
    const water = new THREE.Mesh(new THREE.CircleGeometry(lake.r + 6, 64).rotateX(-Math.PI / 2), wm); water.position.set(lake.x, -0.28, lake.z); water.receiveShadow = true; scene.add(water);
    lake.mesh = water;
  }
  // a dark skirt far below so the edges of the map never show sky
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0d0c12' })); skirt.position.y = -0.5; scene.add(skirt);

  /* ---------------------------------------------------------------- props */
  const r = rng(L.seed ?? 11), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const terrainH = (x, z) => { const i = clamp(Math.round((x - minX) / STEP), 0, NX), j = clamp(Math.round((z - minZ) / STEP), 0, NZ); return hAt(i, j); };
  const instanced = (geos, list, place) => geos.forEach((g, vi) => { const L = list.filter((_, i) => i % geos.length === vi); if (!L.length) return; const im = new THREE.InstancedMesh(g, mat, L.length);
    L.forEach((s, i) => { place(s); im.setMatrixAt(i, m4); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); });
  // trees: on the plateaus, mostly on the far sides (never between the camera and the path)
  const trees = [];
  for (let t = 0; t < 9000 && trees.length < 170; t++) {
    const x = rnd(minX, maxX, r), z = rnd(minZ, maxZ, r), s = sdf(x, z); if (s < 2.2 || s > 22) continue;
    const [gx, gz] = grad(x, z), facing = gx * TOWARD_CAM[0] + gz * TOWARD_CAM[1]; if (facing > -0.2) continue;   // nothing tall between the camera and the path
    if (trees.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < 11)) continue;
    trees.push({ x, z, y: terrainH(x, z) - 0.2, s: 0.8 + r() * 0.55, sh: r() < 0.3 ? [0.6, 1.4, 0.6] : [1, 1, 1] });
  }
  instanced([5, 9, 13, 17].map(sd => treeGeo(FACET, PAL, sd)), trees, s => { qt.setFromAxisAngle(v3.set(0, 1, 0), r() * 6.28); m4.compose(v3.set(s.x, s.y, s.z), qt, s3.set(s.sh[0] * s.s, s.sh[1] * s.s, s.sh[2] * s.s)); });
  // rocks along the edges (big ones up the banks, small ones that spill onto the path)
  const rocks = [];
  for (let t = 0; t < 6000 && rocks.length < 140; t++) {
    const x = rnd(minX, maxX, r), z = rnd(minZ, maxZ, r), s = sdf(x, z); if (s < -0.6 || s > 6) continue;
    const sc = s < 0.6 ? 0.25 + r() * 0.35 : 0.6 + r() * r() * 1.8; if (rocks.some(q => Math.hypot(q.x - x, q.z - z) < (q.sc + sc) * 1.1)) continue;
    rocks.push({ x, z, y: terrainH(x, z) - 0.15 * sc, sc, ry: r() * 6.28, sy: 0.7 + r() * 0.5 });
  }
  instanced([3, 4, 5, 6].map(sd => rockGeo(FACET, PAL, sd, 1)), rocks, s => { qt.setFromEuler(e3.set((r() - 0.5) * 0.3, s.ry, 0)); m4.compose(v3.set(s.x, s.y, s.z), qt, s3.set(s.sc * 1.1, s.sc * s.sy, s.sc * 1.1)); });
  // ruins: columns (some broken) and fallen blocks in the stone rooms
  const columns = [], blocks = [];
  for (const room of rooms.filter(q => q.cols)) {
    const n = room.cols, rad = room.r - (room.r > 14 ? 3 : 3.5);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + 0.3, x = room.x + Math.cos(a) * rad, z = room.z + Math.sin(a) * rad; if (sdf(x, z) > -1.2) continue;
      const broken = r() < 0.45; columns.push({ x, z, h: broken ? 1.2 + r() * 2 : 5.2, broken }); colliders.push({ x, z, r: 0.55 }); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = room.r * (0.5 + r() * 0.5), x = room.x + Math.cos(a) * d, z = room.z + Math.sin(a) * d; blocks.push({ x, z, ry: r() * 6.28, s: 0.5 + r() * 0.7, tilt: (r() - 0.5) * 0.5 }); if (sdf(x, z) < -0.5 && blocks[blocks.length - 1].s > 0.8) colliders.push({ x, z, r: 0.6 }); }
  }
  for (const cl of columns) { const g = columnGeo(FACET, PAL, cl.h), mesh = new THREE.Mesh(g, mat); mesh.position.set(cl.x, 0, cl.z); mesh.rotation.y = r() * 6.28; if (cl.broken) mesh.rotation.z = (r() - 0.5) * 0.12; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    if (!cl.broken) { const cap = new THREE.Mesh(blockGeo(FACET, PAL, 1.1, 0.4, 1.1), mat); cap.position.set(cl.x, cl.h + 0.45, cl.z); cap.castShadow = true; scene.add(cap); } }
  instanced([blockGeo(FACET, PAL, 1.2, 0.7, 0.9), blockGeo(FACET, PAL, 0.9, 0.5, 1.6, 0.9)], blocks, s => { qt.setFromEuler(e3.set(s.tilt, s.ry, s.tilt * 0.5)); m4.compose(v3.set(s.x, 0.2 * s.s, s.z), qt, s3.setScalar(s.s)); });
  // grass tufts on the floor's edges and the banks
  const tufts = [];
  for (let t = 0; t < 30000 && tufts.length < 3200; t++) { const x = rnd(minX, maxX, r), z = rnd(minZ, maxZ, r), s = sdf(x, z); if (s < -2.6 || s > 9) continue; if (s < 0 && roomOf(x, z)?.floor === 'stone' && s < -1.2) continue; tufts.push({ x, z, y: terrainH(x, z), s: 0.7 + r() * 0.8 }); }
  { const g = tuftGeo(FACET, PAL), im = new THREE.InstancedMesh(g, mat, tufts.length); tufts.forEach((s, i) => { qt.setFromAxisAngle(v3.set(0, 1, 0), r() * 6.28); m4.compose(v3.set(s.x, s.y - 0.03, s.z), qt, s3.set(s.s, s.s * (0.8 + r() * 0.6), s.s)); im.setMatrixAt(i, m4); }); im.receiveShadow = true; scene.add(im); }

  // braziers: fire, a warm pool of light on the ground, and two real lights that hop to the nearest ones
  const braziers = [];
  const addBrazier = (x, z) => { const g = brazierGeo(FACET, PAL), m = new THREE.Mesh(g, mat); m.position.set(x, 0, z); m.castShadow = true; scene.add(m); colliders.push({ x, z, r: 0.5 });
    const coal = new THREE.Mesh(new THREE.CircleGeometry(0.42, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a20').multiplyScalar(3) })); coal.position.set(x, 1.24, z); scene.add(coal);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: DECALS.pool, color: new THREE.Color('#ff8a3a').multiplyScalar(0.35), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.set(x, 0.04, z); pool.renderOrder = 3; scene.add(pool);
    braziers.push({ x, z, t: Math.random() }); };
  for (const room of rooms) { const n = room.braz || 0;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + 0.8, d = room.r - 2.2; addBrazier(room.x + Math.cos(a) * d, room.z + Math.sin(a) * d); } }
  const bLights = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ff9a4a', 0, 13, 1.5); scene.add(l); return l; });

  // the rift gate at the first room's far side: a standing ring of stone with a swirling core (the run's end)
  const first = rooms[0], gate = L.rift ? W(first.u, first.v + first.r - 2.5) : null;
  if (gate) { const gateG = new THREE.Group(); gateG.position.set(gate.x, 0, gate.z); gateG.rotation.y = Math.atan2(TOWARD_CAM[0], TOWARD_CAM[1]); scene.add(gateG);
    for (let i = 0; i < 11; i++) { const a = Math.PI * (i / 10), st = new THREE.Mesh(blockGeo(FACET, PAL, 0.9, 1.1, 0.9), mat); st.position.set(Math.cos(a) * 2.6, Math.sin(a) * 3.0 + 0.5, 0); st.rotation.z = a - Math.PI / 2; st.castShadow = true; gateG.add(st); }
    colliders.push({ x: gate.x + R[0] * 2.6, z: gate.z + R[1] * 2.6, r: 0.6 }, { x: gate.x - R[0] * 2.6, z: gate.z - R[1] * 2.6, r: 0.6 }); }
  // a solid wall across a corridor (mist gates, rune barriers): a row of colliders; remove() opens it
  function addWall(x, z, yaw, width = 8) { const list = [], n = Math.ceil(width / 0.9), ax = Math.cos(yaw), az = -Math.sin(yaw);
    for (let i = 0; i <= n; i++) { const k = (i / n - 0.5) * width, c = { x: x + ax * k, z: z + az * k, r: 0.55 }; colliders.push(c); list.push(c); }
    return { remove() { for (const c of list) { const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1); } } }; }

  let t = 0;
  function update(dt, px, pz) {
    t += dt;
    // fires (only near the player: off-screen fires cost nothing)
    for (const b of braziers) { if (Math.abs(b.x - px) + Math.abs(b.z - pz) > 45) continue; b.t += dt; if (b.t > 0.03) { b.t = 0; fx.P.fire(b.x, 1.25, b.z, 0.75, { n: 1 }); } }
    // real lights hop to the nearest braziers
    const near = braziers.map(b => ({ b, d: Math.hypot(b.x - px, b.z - pz) })).sort((a, b) => a.d - b.d);
    bLights.forEach((l, i) => { const n = near[i]; if (!n || n.d > 30) { l.intensity = 0; return; } l.position.set(n.b.x, 2.1, n.b.z); l.intensity = (14 + Math.sin(t * 13 + i) * 2 + Math.sin(t * 31 + i * 2) * 1.5) * clamp(1.5 - n.d / 20, 0, 1); });
    // ambient motes drifting around the player
    if (Math.random() < dt * 14) { const a = Math.random() * 6.28, d = 4 + Math.random() * 14; fx.P.add({ x: px + Math.cos(a) * d, y: 0.4 + Math.random() * 2.5, z: pz + Math.sin(a) * d, vx: (Math.random() - 0.5) * 0.4, vy: 0.15, vz: (Math.random() - 0.5) * 0.4, life: 3 + Math.random() * 3, size: 0.05, tile: 4, col: Math.random() < 0.6 ? '#ffd27a' : '#9fd8ff', k: 1.8, turb: 0.6, drag: 0.4, fadeIn: 1 }); }
    // the gate's core
    if (gate && Math.abs(gate.x - px) + Math.abs(gate.z - pz) < 50 && Math.random() < dt * 30) { const a = Math.random() * 6.28, rr = 2.2 * Math.sqrt(Math.random()); const lx = Math.cos(a) * rr, ly = 2.5 + Math.sin(a) * rr * 1.1;
      fx.P.add({ x: gate.x + R[0] * lx, y: ly, z: gate.z + R[1] * lx, life: 0.9, size: 0.5, size1: 0.1, tile: 0, col: '#b47aff', col1: '#4a1aff', k: 2.2, ox: gate.x, oz: gate.z, orbit: 3, pull: 1.5, drag: 0.5 }); }
  }
  const spawn = W(...(L.spawn || [rooms[0].u, rooms[0].v]));
  function dispose() { sceneRoot.remove(scene); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== mat && o.material.dispose) o.material.dispose(); }); mat.dispose(); }
  // the height API (see castle.js): these regions are flat at y = 0, have no walls that hide, and keep their old rules
  const groundAt = () => 0, solidAt = (x, y, z, th = 0.5) => sdf(x, z) > th, los = () => true;
  return { sdf, push, walkable, canStand: walkable, roomOf, rooms, colliders, update, spawn, gate, lake, layout: L, groundMat: mat, mat, toward: TOWARD_CAM, W, addWall, dispose, scene, groundAt, solidAt, los, flat: true };
}
function rnd(a, b, r) { return a + r() * (b - a); }
