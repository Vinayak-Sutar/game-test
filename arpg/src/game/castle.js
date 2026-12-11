// A castle region: built from a cell grid with heights (castlegrid.js) instead of round rooms and cliffs (level.js).
// It returns the same level API, plus heights: groundAt, solidAt, los, a height-aware push, doors and lifts.
//   the mesh: floor tops (flagstones), drops and wall faces in masonry courses, stair steps, parapets with merlons,
//   walls cut low where they would hide a floor behind them (the isometric way), and the wall cut-out shader (xray)
//   around the knight for whatever still stands in front of him.
import * as THREE from 'three';
import { painterlyMat } from '../stylelab/styles.js';
import { brazierGeo, blockGeo, columnGeo } from '../stylelab/kit.js';
import { xray } from '../render/xray.js';
import { DECALS } from '../vfx/textures.js';
import { CELL, K, DIRS, VOID_Y, PARA_H, groundAt as gGround, push as gPush, canStand as gCanStand, solidAt as gSolid, los as gLos, liftUpdate, cellCentre } from './castlegrid.js';
import { PAL } from './level.js';

const FACET = { flat: true, smooth: false }, TOWARD_CAM = [Math.SQRT1_2, Math.SQRT1_2];
const TALL = 4.6, LOW = 1.1, BOTTOM = -26;   // wall heights above their floor; how deep chasm faces go
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function createCastle(sceneRoot, fx, L) {
  const g = L.grid, scene = new THREE.Group(); sceneRoot.add(scene);
  const mat = xray(painterlyMat({ flatShading: true, roughness: 0.95 }, { scale: 0.2, k: 0.8, hue: 1 }));
  const colliders = [];
  const at = (c, r) => cellCentre(g, c, r);
  const kindAt = (c, r) => (g.inG(c, r) ? g.kind[g.idx(c, r)] : K.VOID);
  const walkK = k => k === K.FLOOR || k === K.STAIR;
  // a cell's top at one of its edges (stairs differ per edge); void is far below
  const edgeTop = (c, r, dx, dz) => { if (!g.inG(c, r)) return BOTTOM; const i = g.idx(c, r), k = g.kind[i];
    if (k === K.VOID) return BOTTOM; if (k === K.STAIR) { const d = DIRS[g.dir[i]]; if (d[0] === dx && d[1] === dz) return g.e1[i]; if (d[0] === -dx && d[1] === -dz) return g.e0[i]; return (g.e0[i] + g.e1[i]) / 2; }
    return g.h[i] + (k === K.WALL ? wallH(c, r) : k === K.PARA ? PARA_H : 0); };
  // walls: cut low where a floor lies just behind them from the camera (−x / −z), so rooms stay readable; tall elsewhere
  const wallHc = new Float32Array(g.W * g.H).fill(-1);
  function wallH(c, r) { const i = g.idx(c, r); if (wallHc[i] >= 0) return wallHc[i];
    let low = false; for (let k = 1; k <= 2 && !low; k++) for (const [dx, dz] of [[-k, 0], [0, -k], [-k, -k]]) { const kk = kindAt(c + dx, r + dz); if (walkK(kk) && g.h[g.idx(c + dx, r + dz)] >= g.h[i] - 3.5) { low = true; break; } }
    return (wallHc[i] = low ? LOW : TALL); }
  // a wall's base: the highest floor beside it (so a wall between a yard and a terrace stands on the terrace)
  for (let r = 0; r < g.H; r++) for (let c = 0; c < g.W; c++) { const i = g.idx(c, r); if (g.kind[i] !== K.WALL || g.h[i]) continue;
    let b = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const kk = kindAt(c + dx, r + dz); if (walkK(kk) || kk === K.PARA) b = Math.max(b, g.h[g.idx(c + dx, r + dz)]); } g.h[i] = b; }

  /* ---------------------------------------------------------------- the mesh */
  const pos = [], col = []; const C = new THREE.Color(), A = new THREE.Color(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), N = new THREE.Vector3();
  const stone = new THREE.Color('#8f8a83'), floorC = new THREE.Color('#7d776f'), grass = new THREE.Color(PAL.grass), dirt = new THREE.Color(PAL.dirt), moss = new THREE.Color(PAL.moss), deep = new THREE.Color('#121018');
  function tri(a, b, c, ca, cb, cc, n) {   // n: the outward normal wanted (the winding is fixed to match)
    V1.subVectors(b, a); V2.subVectors(c, a); N.crossVectors(V1, V2); if (n && N.dot(n) < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; }
    for (const [p, q] of [[a, ca], [b, cb], [c, cc]]) { pos.push(p.x, p.y, p.z); col.push(q.r, q.g, q.b); } }
  const v = (x, y, z) => new THREE.Vector3(x, y, z), UPV = v(0, 1, 0);
  function quadTop(x0, z0, x1, z1, y, c) { tri(v(x0, y, z0), v(x0, y, z1), v(x1, y, z1), c, c, c, UPV); tri(v(x0, y, z0), v(x1, y, z1), v(x1, y, z0), c, c, c, UPV); }
  // a vertical face along one cell edge, from yb up to yt, in masonry courses (each course its own tint, darker low down)
  function face(xa, za, xb, zb, yb, yt, n, seed, base) {
    if (yt - yb < 0.02) return; const course = 0.75, nv = v(n[0], 0, n[1]);
    for (let y = yb, k = 0; y < yt - 1e-4; y += course, k++) { const y1 = Math.min(yt, y + course);
      const t = hash(seed + k * 7.3, k * 1.7), depth = yt - y1, dk = Math.max(0.28, 1 - depth / 7) * (y1 < 0 && yb <= BOTTOM ? Math.max(0.15, 1 + y1 / 14) : 1);
      C.copy(base).multiplyScalar((0.78 + t * 0.2) * dk); if (y1 < yt - 2.5 && hash(seed, k) > 0.7) C.lerp(moss, 0.25);
      A.copy(C).multiplyScalar(0.92);
      tri(v(xa, y, za), v(xb, y, zb), v(xb, y1, zb), A, A, C, nv); tri(v(xa, y, za), v(xb, y1, zb), v(xa, y1, za), A, C, C, nv); } }
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let r = 0; r < g.H; r++) for (let c = 0; c < g.W; c++) {
    const i = g.idx(c, r), k = g.kind[i]; if (k === K.VOID || g.liftOf[i] >= 0) continue;
    const x0 = g.x0 + c * CELL, z0 = g.z0 + r * CELL, x1 = x0 + CELL, z1 = z0 + CELL, tag = g.tag[i], hv = hash(c, r);
    if (k === K.STAIR) {   // three steps per cell
      const d = g.dir[i], [dx, dz] = DIRS[d], e0 = g.e0[i], e1 = g.e1[i];
      for (let s = 0; s < 3; s++) { const ta = s / 3, tb = (s + 1) / 3, hs = e0 + (e1 - e0) * tb, hp = e0 + (e1 - e0) * ta;
        // the step's strip of the cell (along the rise)
        let sx0 = x0, sx1 = x1, sz0 = z0, sz1 = z1;
        if (dx === 1) { sx0 = x0 + CELL * ta; sx1 = x0 + CELL * tb; } else if (dx === -1) { sx1 = x1 - CELL * ta; sx0 = x1 - CELL * tb; } else if (dz === 1) { sz0 = z0 + CELL * ta; sz1 = z0 + CELL * tb; } else { sz1 = z1 - CELL * ta; sz0 = z1 - CELL * tb; }
        C.copy(stone).multiplyScalar(0.8 + hash(c + s, r) * 0.12); quadTop(sx0, sz0, sx1, sz1, hs, C);
        // the riser on its low side
        if (dx === 1) face(sx0, sz1, sx0, sz0, hp, hs, [-1, 0], c * 3 + s, stone); else if (dx === -1) face(sx1, sz0, sx1, sz1, hp, hs, [1, 0], c * 3 + s, stone);
        else if (dz === 1) face(sx0, sz0, sx1, sz0, hp, hs, [0, -1], r * 3 + s, stone); else face(sx1, sz1, sx0, sz1, hp, hs, [0, 1], r * 3 + s, stone);
      }
    } else {
      const top = g.h[i] + (k === K.WALL ? wallH(c, r) : k === K.PARA ? PARA_H : 0);
      const sm = 0.5 + 0.25 * (Math.sin(c * 0.37 + r * 0.21) + Math.sin(r * 0.43 - c * 0.29));   // a slow wash across the floor, so cells don't checker
      if (k === K.FLOOR) { if (tag === 'out') C.copy(grass).lerp(dirt, sm * 0.55 + hv * 0.1).multiplyScalar(0.9 + hv * 0.05);
        else { C.copy(tag === 'wet' ? floorC.clone().lerp(deep, 0.35) : floorC).multiplyScalar(0.8 + sm * 0.1 + hv * 0.06); if (hash(r, c) > 0.88) C.lerp(moss, 0.18 + sm * 0.15); }
      } else C.copy(stone).multiplyScalar(k === K.WALL ? 0.9 + hv * 0.1 : 0.85 + hv * 0.1);
      quadTop(x0, z0, x1, z1, top, C);
    }
    // faces down to each lower neighbour (or into the chasm)
    for (const [dx, dz] of SIDES) {
      const myTop = k === K.STAIR ? (() => { const [sx, sz] = DIRS[g.dir[i]]; return sx === dx && sz === dz ? g.e1[i] : sx === -dx && sz === -dz ? g.e0[i] : Math.max(g.e0[i], g.e1[i]); })() : g.h[i] + (k === K.WALL ? wallH(c, r) : k === K.PARA ? PARA_H : 0);
      const nb = edgeTop(c + dx, r + dz, -dx, -dz); if (nb >= myTop - 0.02) continue;
      if (k === K.STAIR && kindAt(c + dx, r + dz) === K.STAIR) continue;
      const base = k === K.WALL || k === K.PARA ? stone : stone.clone().multiplyScalar(0.92);
      if (dx === 1) face(x1, z1, x1, z0, nb, myTop, [1, 0], c * 13 + r, base); else if (dx === -1) face(x0, z0, x0, z1, nb, myTop, [-1, 0], c * 13 + r, base);
      else if (dz === 1) face(x0, z1, x1, z1, nb, myTop, [0, 1], c * 7 + r * 5, base); else face(x1, z0, x0, z0, nb, myTop, [0, -1], c * 7 + r * 5, base);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  // the chasm floor far below, and a dark skirt beyond
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(800, 800).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#07060a' })); skirt.position.y = BOTTOM; scene.add(skirt);

  /* ---------------------------------------------------------------- props */
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  // merlons on parapets (every other cell along a run)
  const merl = []; for (let r = 0; r < g.H; r++) for (let c = 0; c < g.W; c++) { const i = g.idx(c, r); if (g.kind[i] === K.PARA && (c + r) % 2 === 0) { const p = at(c, r); merl.push({ x: p.x, z: p.z, y: g.h[i] + PARA_H + 0.3 }); } }
  if (merl.length) { const im = new THREE.InstancedMesh(blockGeo(FACET, PAL, 1.0, 0.6, 1.0, 0.95), mat, merl.length); merl.forEach((s, j) => { qt.identity(); m4.compose(v3.set(s.x, s.y, s.z), qt, s3.set(1, 1, 1)); im.setMatrixAt(j, m4); }); im.castShadow = im.receiveShadow = true; scene.add(im); }
  // columns, crates, tables (layout.props: { kind, c, r, h?, w?, d? })
  for (const P of L.props || []) { const p = at(P.c, P.r), y = groundAtXZ(p.x, p.z);
    if (P.kind === 'column') { const m = new THREE.Mesh(columnGeo(FACET, PAL, P.h || 4.4), mat); m.position.set(p.x, y, p.z); m.castShadow = m.receiveShadow = true; scene.add(m); colliders.push({ x: p.x, z: p.z, r: 0.55, y }); }
    else { const w = P.w || 1.2, d = P.d || 1.2, h = P.h || 0.9, m = new THREE.Mesh(blockGeo(FACET, { ...PAL, stone: P.kind === 'table' ? '#5a4232' : P.kind === 'crate' ? '#6a5038' : PAL.stone }, w, h, d), mat);
      m.position.set(p.x + (P.ox || 0), y + h / 2, p.z + (P.oz || 0)); m.rotation.y = P.rot || 0; m.castShadow = m.receiveShadow = true; scene.add(m);
      colliders.push({ x: p.x + (P.ox || 0), z: p.z + (P.oz || 0), r: Math.max(w, d) * 0.55, y }); } }
  // braziers: fire, a warm pool of light, and three real lights that hop to the nearest ones
  const braziers = [];
  for (const B of L.braziers || []) { const p = at(B.c, B.r), y = groundAtXZ(p.x, p.z);
    const m = new THREE.Mesh(brazierGeo(FACET, PAL), mat); m.position.set(p.x, y, p.z); m.castShadow = true; scene.add(m); colliders.push({ x: p.x, z: p.z, r: 0.5, y });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: DECALS.pool, color: new THREE.Color('#ff8a3a').multiplyScalar(0.35), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.position.set(p.x, y + 0.04, p.z); pool.renderOrder = 2; scene.add(pool); braziers.push({ x: p.x, z: p.z, y, t: Math.random() }); }
  const bLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight('#ff9a4a', 0, 15, 1.5); scene.add(l); return l; });

  /* ---------------------------------------------------------------- doors (portcullises) and lifts */
  const barMat = new THREE.MeshStandardMaterial({ color: '#3a3438', roughness: 0.6, metalness: 0.7 });
  const doors = {};
  for (const D of L.doors || []) {
    const [c0, r0, c1, r1] = D.cells, a = at(Math.min(c0, c1), Math.min(r0, r1)), b = at(Math.max(c0, c1), Math.max(r0, r1)), y = g.h[g.idx(c0, r0)];
    const alongX = Math.abs(c1 - c0) >= Math.abs(r1 - r0), w = (alongX ? Math.abs(c1 - c0) : Math.abs(r1 - r0)) * CELL + CELL, H = D.h || 3.6;
    const grp = new THREE.Group(); grp.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2); if (!alongX) grp.rotation.y = Math.PI / 2; scene.add(grp);
    const bars = new THREE.Group(); grp.add(bars);
    for (let x = -w / 2 + 0.25; x <= w / 2 - 0.2; x += 0.42) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, H, 0.1), barMat); bar.position.set(x, H / 2, 0); bar.castShadow = true; bars.add(bar); }
    for (const hy of [0.6, H * 0.55, H - 0.25]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.12, 0.14), barMat); rail.position.set(0, hy, 0); rail.castShadow = true; bars.add(rail); }
    const cells = []; g.rect(c0, r0, c1, r1, i2 => cells.push(i2));
    doors[D.id] = { ...D, grp, bars, H, cells, open: 0, want: 0, x: grp.position.x, z: grp.position.z, y };
    for (const i2 of cells) g.block[i2] = 1;
  }
  function setDoor(id, open, instant) { const D = doors[id]; if (!D) return; D.want = open ? 1 : 0; if (instant) { D.open = D.want; applyDoor(D); } }
  function applyDoor(D) { D.bars.position.y = D.open * (D.H - 0.3); const shut = D.open < 0.5; for (const i2 of D.cells) g.block[i2] = shut ? 1 : 0; }
  const liftMeshes = g.lifts.map(Lf => { const a = at(Lf.c0, Lf.r0), b = at(Lf.c1, Lf.r1), w = (Lf.c1 - Lf.c0 + 1) * CELL, d = (Lf.r1 - Lf.r0 + 1) * CELL;
    const m = new THREE.Mesh(blockGeo(FACET, { ...PAL, stone: '#6a5a4a' }, w - 0.1, 0.4, d - 0.1), mat); m.position.set((a.x + b.x) / 2, Lf.y - 0.2, (a.z + b.z) / 2); m.castShadow = m.receiveShadow = true; scene.add(m); return m; });

  /* ---------------------------------------------------------------- the level API */
  function groundAtXZ(x, z) { return gGround(g, x, z); }
  function push(p, rad = 0.45, y, noDrop) {
    if (y == null) y = groundAtXZ(p.x, p.z);
    gPush(g, p, rad, y, noDrop);
    for (const c of colliders) { if (Math.abs((c.y ?? 0) - y) > 2) continue; const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz), m = c.r + rad; if (l < m && l > 1e-4) { p.x = c.x + dx / l * m; p.z = c.z + dz / l * m; } }
  }
  const walkable = (x, z, rad = 0.4) => gCanStand(g, x, z, rad) && !colliders.some(c => Math.hypot(x - c.x, z - c.z) < c.r + rad);
  const solidAt = (x, y, z) => gSolid(g, x, y, z);
  const los = (ax, ay, az, bx, by, bz) => gLos(g, ax, ay, az, bx, by, bz);
  // a solid row across a passage (mist gates): colliders, removable
  function addWall(x, z, yaw, width = 8) { const list = [], n = Math.ceil(width / 0.9), ax = Math.cos(yaw), az = -Math.sin(yaw), y = groundAtXZ(x, z);
    for (let i = 0; i <= n; i++) { const k = (i / n - 0.5) * width, c = { x: x + ax * k, z: z + az * k, r: 0.55, y }; colliders.push(c); list.push(c); }
    return { remove() { for (const c of list) { const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1); } } }; }
  const sdf = (x, z) => (walkable(x, z, 0) ? -1 : 1);   // (legacy callers)
  const spawnP = L.spawnCell ? at(...L.spawnCell) : at(g.W >> 1, g.H >> 1);
  const rooms = (L.roomsCells || []).map(R => ({ id: R.id, ...at(R.c, R.r), r: R.r * CELL }));

  let t = 0;
  function update(dt, px, pz) {
    t += dt;
    for (const D of Object.values(doors)) if (D.open !== D.want) { const s = Math.sign(D.want - D.open); D.open = Math.max(0, Math.min(1, D.open + s * dt / 1.6)); applyDoor(D);
      if (Math.random() < dt * 20) fx.P.debris(D.x, 0.2, D.z, '#5a5046', 1, 2); }
    if (liftUpdate(g, dt).length) g.lifts.forEach((Lf, j) => { liftMeshes[j].position.y = Lf.y - 0.2; });
    for (const b of braziers) { if (Math.abs(b.x - px) + Math.abs(b.z - pz) > 45) continue; b.t += dt; if (b.t > 0.03) { b.t = 0; fx.P.fire(b.x, 1.25, b.z, 0.75, { n: 1 }); } }
    const near = braziers.map(b => ({ b, d: Math.hypot(b.x - px, b.z - pz) })).sort((a, b) => a.d - b.d);
    bLights.forEach((l, i) => { const n = near[i]; if (!n || n.d > 32) { l.intensity = 0; return; } l.position.set(n.b.x, n.b.y + 2.1, n.b.z); l.intensity = (16 + Math.sin(t * 13 + i) * 2 + Math.sin(t * 31 + i * 2) * 1.5) * Math.min(1, Math.max(0, 1.5 - n.d / 22)); });
    // dust motes in the air around the knight
    if (Math.random() < dt * 10) { const a = Math.random() * 6.28, d = 4 + Math.random() * 12; fx.P.add({ x: px + Math.cos(a) * d, y: 0.4 + Math.random() * 2.5, z: pz + Math.sin(a) * d, vx: (Math.random() - 0.5) * 0.3, vy: 0.1, vz: (Math.random() - 0.5) * 0.3, life: 3, size: 0.04, tile: 4, col: '#d8c8a8', k: 1.2, turb: 0.5 }); }
  }
  function dispose() { sceneRoot.remove(scene); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== mat && o.material.dispose) o.material.dispose(); }); mat.dispose(); barMat.dispose(); }
  return { sdf, push, walkable, canStand: walkable, roomOf: () => null, rooms, colliders, update, spawn: spawnP, gate: null, lake: null, layout: L, groundMat: mat, mat, toward: TOWARD_CAM, addWall, dispose, scene,
    groundAt: groundAtXZ, solidAt, los, flat: false, grid: g, doors, setDoor, cellAt: (c, r) => at(c, r) };
}
