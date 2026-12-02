// The chemistry engine made visible and physical (engine: logic/chemistry.js, beams: logic/beams.js).
//  · material visuals: dry grass, bramble, wood, sap, mud, frozen mud, moss, fungus caps, stone (and heated stone),
//    crystals (dim / charged), cracked walls (and glowing hot ones), ash, frost patches — instanced per material
//  · objects: crates (stand on them; steam lifts them), powder barrels (fire or an Ember arrow sets them off; the blast
//    shatters cracked walls), mirrors (strike one to turn it 45°), doors with a light socket, fungus rafts
//  · beams: a charged crystal shoots light along its facing; mirrors bounce it; it charges other crystals and opens doors
//  · steam clouds (fire meets frost/water/ice): stop arrows, carry you up if you jump into them, lift crates
//  · underfoot: mud slows, ice / frozen mud / frost is slippery (and slides you downhill), fungus bounces, hot stone hurts
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createChemistry, M, EL, INFO } from '../logic/chemistry.js';
import { traceBeam } from '../logic/beams.js';
import { sfx } from '../core/audio.js';

const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s))); return g; };
const mg = list => { const g = mergeGeometries(list.map(x => (x.index ? x.toNonIndexed() : x)), false); g.computeVertexNormals(); return g; };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...o });

export function createChemWorld(G, layout) {
  const { scene, world, particles } = G, N = world.N;
  const chem = createChemistry(N, (i, j) => {
    const x = i + 0.5, z = j + 0.5;
    if (world.waterAt(x, z)) return M.WATER;
    const s = world.splatAt(x, z); return s[0] > 0.42 && world.heightAt(x, z) > 0.3 ? M.GRASS : M.NONE;
  });
  G.chem = chem;

  // ---------------- material visuals ----------------
  const decal = () => new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2);
  const bumps = (n, r, h) => mg(Array.from({ length: n }, (_, i) => T(new THREE.SphereGeometry(r, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), (Math.sin(i * 7.1) * 0.36), 0, (Math.cos(i * 4.3) * 0.36), 0, 0, 0, 0.8 + (i % 3) * 0.2)).map(g => g.scale(1, h, 1)));
  const VIS = {
    [M.DRY]: { geo: mg(Array.from({ length: 7 }, (_, i) => T(new THREE.ConeGeometry(0.06, 0.55 + (i % 3) * 0.12, 4), Math.sin(i * 2.4) * 0.35, 0.3, Math.cos(i * 1.7) * 0.35, Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3))), mat: std('#c9b46a') },
    [M.BRAMBLE]: { geo: mg([T(new THREE.DodecahedronGeometry(0.55, 0), 0, 0.55, 0), ...Array.from({ length: 10 }, (_, i) => { const a = i * 2.4, b = (i % 4) * 0.4; return T(new THREE.ConeGeometry(0.05, 0.35, 4), Math.cos(a) * 0.5, 0.55 + Math.sin(b) * 0.4, Math.sin(a) * 0.5, Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4); })]), mat: std('#3b4a2a') },
    [M.WOOD]: { geo: mg([T(new THREE.CylinderGeometry(0.2, 0.22, 1, 8), 0, 0.22, -0.2, 0, 0, Math.PI / 2), T(new THREE.CylinderGeometry(0.2, 0.2, 0.95, 8), 0, 0.22, 0.22, 0, 0, Math.PI / 2), T(new THREE.CylinderGeometry(0.19, 0.2, 0.9, 8), 0, 0.58, 0, 0, 0, Math.PI / 2)]), mat: std('#6b4a2e') },
    [M.SAP]: { geo: decal(), mat: std('#c27a22', { roughness: 0.25, metalness: 0.1, emissive: '#3a1a00', emissiveIntensity: 0.4 }), y: 0.035 },
    [M.MUD]: { geo: bumps(5, 0.32, 0.18), mat: std('#4a3424', { roughness: 0.6 }), y: -0.02 },
    [M.FMUD]: { geo: bumps(5, 0.32, 0.16), mat: std('#a8c4d4', { roughness: 0.2, metalness: 0.1 }), y: -0.02 },
    [M.MOSS]: { geo: bumps(7, 0.3, 0.25), mat: std('#4f7a3a') },
    [M.ASH]: { geo: decal(), mat: std('#2a2624', { roughness: 1 }), y: 0.03, skip: k => chem.base[k] === M.GRASS },
    [M.FUNGUS]: { geo: mg([T(new THREE.CylinderGeometry(0.09, 0.12, 0.4, 7), 0, 0.2, 0), T(new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.36, 0).scale(1, 0.75, 1), T(new THREE.CylinderGeometry(0.06, 0.08, 0.25, 6), 0.32, 0.12, 0.2), T(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.32, 0.22, 0.2)]), mat: std('#d07a4a', { emissive: '#5a1e10', emissiveIntensity: 0.35 }) },
    [M.STONE]: { geo: T(new THREE.BoxGeometry(0.96, 0.22, 0.96), 0, 0.06, 0), mat: std('#8d877d') },
    [M.HOT]: { geo: T(new THREE.BoxGeometry(0.96, 0.22, 0.96), 0, 0.06, 0), mat: std('#6a3a2a', { emissive: '#ff5a1a', emissiveIntensity: 1.6 }) },
    [M.CRYSTAL]: { geo: mg([T(new THREE.OctahedronGeometry(0.42, 0), 0, 0.9, 0).scale(0.7, 1.9, 0.7), T(new THREE.OctahedronGeometry(0.2, 0), 0.32, 0.4, 0.1).scale(0.7, 1.6, 0.7)]), mat: std('#6fb8d8', { roughness: 0.15, metalness: 0.1, emissive: '#1a4a66', emissiveIntensity: 0.5, transparent: true, opacity: 0.85 }) },
    [M.CHARGED]: { geo: null, mat: std('#fff4c8', { roughness: 0.1, emissive: '#ffe08a', emissiveIntensity: 3.2 }) },
    [M.CRACKED]: { geo: mg([T(new THREE.BoxGeometry(1.0, 2.4, 0.9), 0, 1.2, 0), T(new THREE.BoxGeometry(0.4, 0.3, 0.92), -0.2, 2.25, 0)]), mat: std('#8a8478') },
    [M.CRACKHOT]: { geo: null, mat: std('#7a4a3a', { emissive: '#ff6a2a', emissiveIntensity: 1.4 }) },
  };
  VIS[M.CHARGED].geo = VIS[M.CRYSTAL].geo; VIS[M.CRACKHOT].geo = VIS[M.CRACKED].geo;
  const CAP = 700, kinds = {}, slotOf = new Map();
  for (const [m, v] of Object.entries(VIS)) {
    const im = new THREE.InstancedMesh(v.geo, v.mat, CAP); im.count = 0; im.castShadow = !v.y; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    kinds[m] = { im, free: [], used: 0, v };
  }
  const frostIM = new THREE.InstancedMesh(decal(), new THREE.MeshStandardMaterial({ color: '#eef8ff', roughness: 0.3, transparent: true, opacity: 0.55, depthWrite: false }), CAP); frostIM.count = 0; frostIM.frustumCulled = false; scene.add(frostIM);
  const frostSlot = new Map(), frostFree = []; let frostUsed = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), zero = new THREE.Matrix4().makeScale(0, 0, 0), up = new THREE.Vector3(0, 1, 0);
  const yaw = k => ((k * 2654435761) % 628) / 100;
  const cellM = (k, dy = 0, s = 1) => { const i = k % N, j = (k / N) | 0, x = i + 0.5, z = j + 0.5; q.setFromAxisAngle(up, yaw(k)); return m4.compose(new THREE.Vector3(x, world.baseHeight(x, z) + dy, z), q, new THREE.Vector3(s, s, s)); };
  function showCell(k) {
    const old = slotOf.get(k); if (old) { const K = kinds[old.m]; K.im.setMatrixAt(old.s, zero); K.im.instanceMatrix.needsUpdate = true; K.free.push(old.s); slotOf.delete(k); }
    const m = chem.mat[k], K = kinds[m]; if (!K || (K.v.skip && K.v.skip(k))) return;
    const s = K.free.length ? K.free.pop() : K.used < CAP ? K.used++ : -1; if (s < 0) return;
    const crystal = m === M.CRYSTAL || m === M.CHARGED || m === M.CRACKED || m === M.CRACKHOT;
    K.im.setMatrixAt(s, crystal ? cellM(k, 0).compose(new THREE.Vector3(k % N + 0.5, world.baseHeight(k % N + 0.5, ((k / N) | 0) + 0.5), ((k / N) | 0) + 0.5), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)) : cellM(k, K.v.y || 0));
    K.im.count = Math.max(K.im.count, s + 1); K.im.instanceMatrix.needsUpdate = true; slotOf.set(k, { m, s });
  }
  function showFrost(k, on) {
    const s0 = frostSlot.get(k);
    if (!on) { if (s0 != null) { frostIM.setMatrixAt(s0, zero); frostFree.push(s0); frostSlot.delete(k); frostIM.instanceMatrix.needsUpdate = true; } return; }
    if (s0 != null) return; const s = frostFree.length ? frostFree.pop() : frostUsed < CAP ? frostUsed++ : -1; if (s < 0) return;
    frostIM.setMatrixAt(s, cellM(k, 0.045)); frostIM.count = Math.max(frostIM.count, s + 1); frostIM.instanceMatrix.needsUpdate = true; frostSlot.set(k, s);
  }

  // ---------------- objects ----------------
  const crates = [], barrels = [], mirrors = [], crystals = [], doors = [], rafts = [], steams = [];
  const colliders = new Set();
  const addCol = c => { G.colliders.push(c); colliders.add(c); return c; };
  const dropCol = c => { const i = G.colliders.indexOf(c); if (i >= 0) G.colliders.splice(i, 1); colliders.delete(c); };
  const woodMat = std('#7a5634'), ironMat = std('#3a3a40', { metalness: 0.6, roughness: 0.5 }), brass = std('#b08a45', { metalness: 0.9, roughness: 0.35 });
  function crate(x, z) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), woodMat)); const bandG = new THREE.BoxGeometry(0.94, 0.08, 0.94);
    for (const y of [-0.3, 0.3]) { const b = new THREE.Mesh(bandG, ironMat); b.position.y = y; g.add(b); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); scene.add(g);
    const c = { x, z, hx: x, hz: z, y0: world.baseHeight(x, z), lift: 0, g }; crates.push(c); return c;
  }
  function barrel(x, z) {
    const g = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.8, 12), std('#5a2a1a')); body.position.y = 0.4; g.add(body);
    for (const y of [0.15, 0.65]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 16), ironMat); b.rotation.x = Math.PI / 2; b.position.y = y; g.add(b); }
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 4), std('#c9b46a')); fuse.position.y = 0.88; g.add(fuse);
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.position.set(x, world.baseHeight(x, z), z); scene.add(g);
    const b = { x, z, g, alive: true, fuseT: -1 }; b.col = addCol({ x, z, r: 0.4, h: 0.9, obj: b, kind: 'barrel' }); barrels.push(b); return b;
  }
  const mirrorGeo = new THREE.BoxGeometry(1.1, 1.3, 0.06), mirrorMat = new THREE.MeshStandardMaterial({ color: '#dfe8ef', metalness: 1, roughness: 0.06 });
  function mirror(x, z, yawDeg) {
    const g = new THREE.Group(), face = new THREE.Mesh(mirrorGeo, mirrorMat); face.position.y = 1.0; g.add(face);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.44, 0.05), brass); frame.position.set(0, 1.0, -0.03); g.add(frame);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.4, 8), ironMat); post.position.y = 0.2; g.add(post);
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.position.set(x, world.baseHeight(x, z), z); scene.add(g);
    const m = { id: 'mirror' + mirrors.length, x, z, yaw: yawDeg * Math.PI / 180, yaw0: yawDeg * Math.PI / 180, g, spin: 0 }; g.rotation.y = m.yaw - Math.PI; m.col = addCol({ x, z, r: 0.45, h: 1.7, obj: m, kind: 'mirror' }); mirrors.push(m); return m;
  }
  function crystal(i, j, yawDeg) {
    chem.place(i, j, M.CRYSTAL); const x = i + 0.5, z = j + 0.5, c = { id: 'crystal' + crystals.length, k: j * N + i, x, z, yaw: yawDeg * Math.PI / 180 };
    c.col = addCol({ x, z, r: 0.45, h: 1.8, obj: c, kind: 'crystal', noBody: true }); crystals.push(c); return c;
  }
  function door(x, z, yawDeg, w = 3) {
    const g = new THREE.Group(), bars = new THREE.Group(); g.add(bars); const a = yawDeg * Math.PI / 180;
    for (let b = 0; b < Math.round(w / 0.32); b++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), ironMat); m.position.set(-w / 2 + 0.16 + b * 0.32, 1.3, 0); bars.add(m); }
    for (const y of [0.4, 2.3]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.1), ironMat); m.position.y = y; bars.add(m); }
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.1, 0.4), std('#8a8478')); p.position.set(s * (w / 2 + 0.2), 1.55, 0); g.add(p); }
    const socket = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), std('#3a4a5a', { emissive: '#ffe08a', emissiveIntensity: 0.2 })); socket.position.set(w / 2 + 0.2, 1.1, 0.22); g.add(socket);
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.position.set(x, world.baseHeight(x, z), z); g.rotation.y = a; scene.add(g);
    const d = { id: 'door' + doors.length, x, z, a, w, g, bars, socket, open: 0, power: 0, cols: [] };
    const sx = x + Math.cos(a) * (w / 2 + 0.2), sz = z - Math.sin(a) * (w / 2 + 0.2); d.sock = { x: sx, z: sz };
    for (let t = -w / 2 + 0.3; t <= w / 2 - 0.3 + 1e-6; t += 0.6) d.cols.push(addCol({ x: x + Math.cos(a) * t, z: z - Math.sin(a) * t, r: 0.36, h: 2.6, obj: d, kind: 'door' }));
    doors.push(d); return d;
  }
  // a solid stone block (ledge, pen wall): you can stand on top; arrows and beams stop at it
  const stoneMat = std('#8d877d');
  function block(x, z, w, d, h) {
    const base = world.baseHeight(x, z), m = new THREE.Mesh(new THREE.BoxGeometry(w, h + 0.4, d), stoneMat); m.position.set(x, base + (h - 0.4) / 2, z); m.castShadow = m.receiveShadow = true; scene.add(m);
    const b = { x, z, w, d, h, m, stand: { x, z, hw: w / 2, hd: d / 2, top: base + h }, cols: [] }; stands.push(b.stand);
    const nx = Math.max(1, Math.round(w / 0.9)), nz = Math.max(1, Math.round(d / 0.9));
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) b.cols.push(addCol({ x: x - w / 2 + (a + 0.5) * w / nx, z: z - d / 2 + (c + 0.5) * d / nz, r: Math.min(w / nx, d / nz) * 0.6, h, kind: 'block', obj: b, noBody: true }));
    return b;
  }
  // a wooden post with an iron ring: something to throw the Vine Hook at
  function post(x, z) {
    const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 7), woodMat); p.position.y = 1.1; g.add(p);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 14), brass); ring.position.y = 2.0; ring.rotation.x = Math.PI / 2; g.add(ring);
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.position.set(x, world.baseHeight(x, z), z); scene.add(g);
    return { x, z, g, col: addCol({ x, z, r: 0.25, h: 2.2, anchor: true, kind: 'post' }) };
  }
  // fungus raft: spore on water — a floating pad you can stand on (it joins world.ice, like a frost floe)
  const raftMat = std('#c88a5a', { emissive: '#4a1a10', emissiveIntensity: 0.3 });
  function raft(x, z) {
    const w = world.waterAt(x, z); if (!w || rafts.some(r => Math.hypot(r.x - x, r.z - z) < 1.8)) return;
    const g = new THREE.Group(), top = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), raftMat); top.scale.set(1, 0.28, 1); g.add(top);
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), raftMat); const a = i * 1.3; s.position.set(Math.cos(a) * 0.7, 0.25, Math.sin(a) * 0.7); g.add(s); }
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.position.set(x, w.level - 0.05, z); scene.add(g);
    const d = { x, z, r: 1.2, level: w.level + 0.28, t: 25, g, raft: true }; rafts.push(d); world.ice.push(d);
    particles.burst(x, w.level + 0.3, z, 18, ['#c88a5a', '#9be36b', '#fff'], { s1: 3, up: 2, size: 0.08 }); sfx('perfect', 0.4);
  }
  function steam(x, z, k = 1) {
    const y = world.baseHeight(x, z), near = steams.find(s => Math.hypot(s.x - x, s.z - z) < 1.6);
    if (near) { near.t = Math.max(near.t, 4.5); return; }
    steams.push({ x, z, y, r: 1.7 * Math.min(1.4, k), t: 4.5 });
  }
  function explode(b) {
    if (!b.alive) return; b.alive = false; scene.remove(b.g); dropCol(b.col);
    const y = world.baseHeight(b.x, b.z) + 0.5;
    G.shake(0.7); G.hitstop(0.08); G.flash(b.x, y + 0.5, b.z, '#ffae5a', 24, 0.5); sfx('hit', true);
    particles.burst(b.x, y, b.z, 40, ['#ff7a2a', '#ffd27a', '#3a2a22', '#fff'], { s1: 9, up: 4, size: 0.14, g: 10, l1: 1 }); particles.puff(b.x, y, b.z, 16, '#5a5048', { s: 3 });
    G.fx.slash(b.x, y, b.z, 0, 0, Math.PI * 2, 0.3, 3, '#ffae5a', 0.32, 0);
    const R = 2.8, ci = Math.floor(b.x), cj = Math.floor(b.z);
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const i = ci + di, j = cj + dj; if ((i + 0.5 - b.x) ** 2 + (j + 0.5 - b.z) ** 2 > R * R) continue; const k = j * N + i, m = chem.mat[k];
      if (m === M.CRACKED || m === M.CRACKHOT) shatterCell(k); else chem.applyCell(k, EL.EMBER); }
    for (const e of G.enemies.list) if (!e.dead && Math.hypot(e.x - b.x, e.z - b.z) < R) G.enemies.hit(e, 40, e.x - b.x || 0.01, e.z - b.z, 9, { reaction: 'blast' });
    for (const o of barrels) if (o.alive && Math.hypot(o.x - b.x, o.z - b.z) < R) o.fuseT = 0.25;   // chain reaction
    const P = G.player && G.player.P; if (P && Math.hypot(P.x - b.x, P.z - b.z) < R * 0.8) G.hurtPlayer(14, P.x - b.x, P.z - b.z, 'blast');
  }
  function shatterCell(k) {
    if (chem.mat[k] !== M.NONE) chem.place(k % N, (k / N) | 0, M.NONE);
    const x = (k % N) + 0.5, z = ((k / N) | 0) + 0.5, y = world.baseHeight(x, z);
    particles.burst(x, y + 1.2, z, 22, ['#8a8478', '#b8b2a6', '#5a554e'], { s1: 6, up: 3, size: 0.14, g: 12, l1: 1 });
    G.fx.dissolve(x, y + 1.2, z, { n: 8, cols: ['#8a8478', '#b8b2a6', '#6a655e'], size: 0.18, ground: y, wisps: 2, wisp: '#d8d2c4' });
    for (const c of [...colliders]) if (c.kind === 'wall' && c.k === k) dropCol(c);
  }

  // ---------------- engine events → the world ----------------
  chem.on(e => {
    const k = e.k, x = e.i + 0.5, z = e.j + 0.5;
    if (e.type === 'ignite' || e.type === 'extinguish' || e.type === 'frost' || e.type === 'toxic') { if (e.type === 'frost') showFrost(k, true); return; }
    if (e.type === 'thaw') { showFrost(k, false); return; }
    if (e.type === 'raft') { raft(x, z); return; }
    if (e.type === 'steam') steam(x, z);
    if (e.type === 'shatter') { shatterCell(k); G.shake(0.45); sfx('hit', true); G.num(x, world.baseHeight(x, z) + 2.6, z, 'SHATTER', true, '#bfeaff'); }
    if (e.type === 'charge' && e.from !== M.CHARGED) { sfx('perfect', 0.5); G.flash(x, world.baseHeight(x, z) + 1, z, '#ffe8a8', 10, 0.4); }
    if (e.type === 'burnout') for (const b of barrels) if (b.alive && Math.hypot(b.x - x, b.z - z) < 1.3 && b.fuseT < 0) b.fuseT = 0.35;
    if (e.from !== e.to || e.type === 'place' || e.type === 'reset') showCell(k);
  });

  // ---------------- layout (testbeds; Stage 5 adds the puzzle vignettes) ----------------
  function rect(i0, j0, i1, j1, m) { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) chem.place(i, j, m); }
  function wall(i0, j0, i1, j1) { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { chem.place(i, j, M.CRACKED); addCol({ x: i + 0.5, z: j + 0.5, r: 0.6, h: 2.4, kind: 'wall', k: j * N + i, obj: null, noBody: true }); } }
  const L = layout || {};
  for (const f of L.rects || []) rect(...f);
  for (const w of L.walls || []) wall(...w);
  for (const c of L.crystals || []) crystal(...c);
  for (const m of L.mirrors || []) mirror(...m);
  for (const d of L.doors || []) door(...d);
  for (const c of L.crates || []) crate(...c);
  for (const b of L.barrels || []) barrel(...b);
  for (let k = 0; k < N * N; k++) if (kinds[chem.mat[k]]) showCell(k);

  // ---------------- hooks for the rest of the game ----------------
  world.block = (x, z) => { const inf = INFO[chem.at(x, z)]; return !!inf.block; };
  const stands = [];   // other walkable tops: { x, z, r, top } circles, { x, z, hw, hd, top } boxes, + { c, s } (cos/sin of the yaw) for turned boxes (Earth Wall)
  world.extra = (x, z) => { let h = null;
    const k = chem.idx(x, z), tp = k >= 0 ? INFO[chem.mat[k]].top : 0; if (tp) h = world.baseHeight(x, z) + tp;
    for (const s of stands) { const dx = x - s.x, dz = z - s.z, inside = s.c != null ? Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd : s.hw != null ? Math.abs(dx) < s.hw && Math.abs(dz) < s.hd : dx * dx + dz * dz < s.r * s.r; if (inside && (h == null || s.top > h)) h = s.top; }
    for (const c of crates) if (Math.abs(x - c.x) < 0.48 && Math.abs(z - c.z) < 0.48) { const t = c.y0 + 0.9 + c.lift; if (h == null || t > h) h = t; } return h; };
  G.chemSurface = (x, z) => { const m = chem.at(x, z), inf = INFO[m], fr = chem.frosted(x, z); return { slow: inf.slow || 1, slip: !!inf.slip || fr, bounce: inf.bounce || 0, hurt: !!inf.hurt, m }; };
  const steamAt = (x, y, z) => { for (const s of steams) { const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz < s.r * s.r && y > s.y - 0.2 && y < s.y + 4.2) return s; } return null; };
  G.steamBlock = (x, y, z) => { const s = steamAt(x, y, z); return !!s && y < s.y + 3.2; };
  G.steamUp = (x, y, z) => !!steamAt(x, y, z);
  // an element arriving at a point (arrow, tool, reaction); `col` = the collider an arrow struck, if any
  function hitPoint(x, z, el, col) {
    if (col && col.kind === 'barrel' && el === EL.EMBER) { explode(col.obj); return; }
    if (col && col.kind === 'crystal') { chem.applyCell(col.obj.k, el); return; }
    if (col && col.kind === 'wall') { chem.apply(col.x, col.z, el, 1.3); return; }
    for (const b of barrels) if (b.alive && el === EL.EMBER && Math.hypot(b.x - x, b.z - z) < 0.9) { explode(b); return; }
    chem.apply(x, z, el, 0.9);
  }
  // a sword swing: turns mirrors 45° (so beams can be steered), nothing else
  function melee(px, pz, yawA, range, arc) {
    for (const m of mirrors) { const dx = m.x - px, dz = m.z - pz, d = Math.hypot(dx, dz); if (d > range + 0.6) continue; let da = Math.atan2(dx, dz) - yawA; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > arc / 2 + 0.4) continue;
      m.yaw += Math.PI / 4; m.spin = 0.25; sfx('thunk'); particles.burst(m.x, world.baseHeight(m.x, m.z) + 1, m.z, 8, ['#ffffff', '#dfe8ef'], { s1: 3, size: 0.06 }); }
  }

  // ---------------- beams ----------------
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff2b8', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), beamPool = []; let beamUsed = 0;
  function beamSeg(x0, y, z0, x1, z1) {
    let m = beamPool[beamUsed]; if (!m) { m = new THREE.Mesh(beamGeo, beamMat); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); beamPool.push(m); }
    beamUsed++; const L2 = Math.hypot(x1 - x0, z1 - z0); m.visible = true; m.position.set(x0, y, z0); m.scale.set(1, 1, L2); m.rotation.set(0, Math.atan2(x1 - x0, z1 - z0), 0);
  }
  function updBeams() {
    beamUsed = 0; for (const d of doors) d.power = Math.max(0, d.power - 1);
    const charged = crystals.filter(c => chem.mat[c.k] === M.CHARGED);
    if (charged.length) {
      const objs = [];
      for (const m of mirrors) objs.push({ id: m.id, kind: 'mirror', x: m.x, z: m.z, nx: Math.sin(m.yaw), nz: Math.cos(m.yaw), half: 0.55, ref: m });
      for (const d of doors) objs.push({ id: d.id, kind: 'receiver', x: d.sock.x, z: d.sock.z, r: 0.45, ref: d });
      for (const c of crystals) objs.push({ id: c.id, kind: 'crystal', x: c.x, z: c.z, r: 0.45, ref: c });
      for (const c of G.colliders) if (c.kind === 'pillar' || c.kind === 'block' || (!c.obj && (c.kind === 'wall' || c.tree || c.r > 0.6))) objs.push({ id: c, kind: 'block', x: c.x, z: c.z, r: c.r * 0.8 });
      for (const d of doors) if (d.open < 0.5) for (const c of d.cols) objs.push({ id: c, kind: 'block', x: c.x, z: c.z, r: 0.3 });
      for (const c of charged) {
        const near = objs.filter(o => Math.hypot(o.x - c.x, o.z - c.z) < 42), r = traceBeam(c.x, c.z, Math.sin(c.yaw), Math.cos(c.yaw), near, { skip: c.id }), y = world.baseHeight(c.x, c.z) + 1.0;
        for (let p = 1; p < r.pts.length; p++) beamSeg(r.pts[p - 1][0], y, r.pts[p - 1][1], r.pts[p][0], r.pts[p][1]);
        for (const h of r.hits) { const o = near.find(q => q.id === h.id); if (!o) continue;
          if (h.kind === 'receiver') o.ref.power = 3; if (h.kind === 'crystal' && chem.mat[o.ref.k] !== M.CHARGED) chem.applyCell(o.ref.k, EL.GLOW); }
        const end = r.pts[r.pts.length - 1]; if (Math.random() < 0.5) particles.add.spawn({ x: end[0], y, z: end[1], vx: (Math.random() - 0.5), vy: Math.random(), vz: (Math.random() - 0.5), drag: 2, life: 0.4, size: 0.1, col: new THREE.Color('#fff2b8') });
      }
    }
    for (let i = beamUsed; i < beamPool.length; i++) beamPool[i].visible = false;
  }

  // ---------------- per frame ----------------
  function update(dt) {
    chem.step(dt, { x: G.wind.x, z: G.wind.y });
    updBeams();
    for (const b of barrels) if (b.alive) { if (b.fuseT < 0 && chem.isBurning(b.x, b.z)) b.fuseT = 0.35; if (b.fuseT >= 0) { b.fuseT -= dt; if (Math.random() < 0.6) particles.add.spawn({ x: b.x, y: world.baseHeight(b.x, b.z) + 1, z: b.z, vy: 1, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), life: 0.3, size: 0.07, col: new THREE.Color('#ffd27a') }); if (b.fuseT <= 0) explode(b); } }
    for (const m of mirrors) { m.spin = Math.max(0, m.spin - dt); m.g.rotation.y += ((m.yaw - Math.PI) - m.g.rotation.y) * (1 - Math.exp(-14 * dt)); }   // the mirror face looks along -z of its group
    for (const d of doors) { const want = d.power > 0 ? 1 : 0; const was = d.open; d.open += (want - d.open) * (1 - Math.exp(-(want ? 3 : 1.5) * dt)); d.bars.position.y = -2.5 * d.open; d.socket.material.emissiveIntensity = d.power > 0 ? 3 : 0.2;
      if ((was < 0.5) !== (d.open < 0.5)) { for (const c of d.cols) { if (d.open >= 0.5) dropCol(c); else addCol(c); } sfx(d.open >= 0.5 ? 'perfect' : 'thunk', 0.4); } }
    for (let i = steams.length - 1; i >= 0; i--) { const s = steams[i]; s.t -= dt; if (s.t <= 0) { steams.splice(i, 1); continue; }
      if (Math.random() < dt * 30) particles.dust.spawn({ x: s.x + (Math.random() - 0.5) * s.r * 1.6, y: s.y + 0.2 + Math.random() * 2.5, z: s.z + (Math.random() - 0.5) * s.r * 1.6, vy: 0.9 + Math.random(), vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3, drag: 0.8, life: 1.5, size: 0.7, grow: 1.6, a: 0.38 * Math.min(1, s.t), col: new THREE.Color('#f2f8ff') }); }
    for (const c of crates) { const s = steamAt(c.x, c.y0 + 0.5 + c.lift, c.z); c.lift += ((s ? 1.7 : 0) - c.lift) * (1 - Math.exp(-(s ? 1.6 : 4) * dt)); c.g.position.set(c.x, c.y0 + 0.45 + c.lift + (s ? Math.sin(performance.now() * 0.003) * 0.05 : 0), c.z); }
    for (let i = rafts.length - 1; i >= 0; i--) { const r = rafts[i]; r.t -= dt; r.g.position.y = r.level - 0.33 + Math.sin(performance.now() * 0.002 + r.x) * 0.03; if (r.t < 2) r.g.scale.setScalar(Math.max(0.05, r.t / 2)); if (r.t <= 0) { scene.remove(r.g); rafts.splice(i, 1); const w = world.ice.indexOf(r); if (w >= 0) world.ice.splice(w, 1); } }
  }
  function resetArea(x0, z0, x1, z1) {
    const inA = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
    for (let j = Math.floor(z0); j <= Math.floor(z1); j++) for (let i = Math.floor(x0); i <= Math.floor(x1); i++) {
      if (i < 0 || j < 0 || i >= N || j >= N) continue; const k = j * N + i; chem.extinguish(k); if (chem.mat[k] !== chem.base[k]) chem.place(i, j, chem.base[k]); if (frostSlot.has(k)) showFrost(k, false);
      if (chem.base[k] === M.CRACKED && ![...colliders].some(c => c.kind === 'wall' && c.k === k)) addCol({ x: i + 0.5, z: j + 0.5, r: 0.6, h: 2.4, kind: 'wall', k, obj: null, noBody: true });
    }
    for (const b of barrels) if (!b.alive && inA(b.x, b.z)) { b.alive = true; b.fuseT = -1; scene.add(b.g); addCol(b.col); }
    for (const c of crates) if (inA(c.hx, c.hz)) { c.x = c.hx; c.z = c.hz; c.y0 = world.baseHeight(c.x, c.z); c.lift = 0; c.pull = null; }
    for (const m of mirrors) if (inA(m.x, m.z)) m.yaw = m.yaw0;
  }
  function reset() {
    chem.reset(); for (const s of [...steams]) steams.splice(steams.indexOf(s), 1);
    for (const r of rafts) { scene.remove(r.g); const w = world.ice.indexOf(r); if (w >= 0) world.ice.splice(w, 1); } rafts.length = 0;
    for (const k of [...frostSlot.keys()]) showFrost(k, false);
    for (const b of barrels) if (!b.alive) { b.alive = true; b.fuseT = -1; scene.add(b.g); addCol(b.col); }
    for (const c of crates) { c.x = c.hx; c.z = c.hz; c.y0 = world.baseHeight(c.x, c.z); c.lift = 0; c.pull = null; }
    for (const m of mirrors) m.yaw = m.yaw0;
    for (const c of [...colliders]) if (c.kind === 'wall') dropCol(c);
    for (const w of L.walls || []) wall(...w);
  }
  return { chem, update, hitPoint, melee, reset, resetArea, stands, addCol, dropCol, rect, wall, crate, barrel, mirror, crystal, door, block, post, steam, raft, explode, crates, barrels, mirrors, crystals, doors, steams, rafts };
}
