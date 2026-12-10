// Cloth strips: small verlet grids that hang from a bone (tabards, half-capes, coat tails, scarf ends, torn skirts).
// They are simulated in world space, so they swing and trail with the body's motion, and are pushed out of the body's
// capsules (torso, thighs, shins, upper arms), so a tabard rides over the legs as they stride instead of cutting
// through them. The mesh lives in the Knight's root space (it follows the Knight into afterimages and twins).
//
// createStrip(o):
//  · o.bone: the Object3D the top edge is pinned to; o.top: the top edge, [[x, y, z], …] in that bone's space.
//  · o.len: length (metres); o.rows: rows of particles (≥ 3); o.lens: per-column length factors (a ragged or split hem).
//  · o.drop: the direction the strip hangs at rest, in bone space (default straight down); o.pin: rows held to the
//    bone (1 = the top edge; 2 also holds the next row along `drop`, so the strip leaves the bone at that angle).
//  · o.taper: width at the hem / width at the top; o.pad: extra gap kept off the capsules (armour under the cloth).
//  · o.drag: velocity kept per step (lower is heavier, calmer cloth); o.wind: how much the wind moves it.
import * as THREE from 'three';

const V = new THREE.Vector3(), W = new THREE.Vector3(), Mi = new THREE.Matrix4();

export function createStrip(o) {
  const cols = o.top.length, rows = Math.max(3, o.rows || 8), N = cols * rows;
  const top = o.top.map(p => new THREE.Vector3(...p)), drop = new THREE.Vector3(...(o.drop || [0, -1, 0])).normalize();
  const lens = o.lens || top.map(() => 1), taper = o.taper ?? 1, pin = o.pin || 1, pad = o.pad ?? 0.02, drag = o.drag ?? 0.97, windK = o.wind ?? 0.5;
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3);   // current, previous (world)
  // constraints: [a, b, rest (body metres)]
  const C = [];
  const segV = i => o.len * lens[i] / (rows - 1);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, f = 1 + (taper - 1) * j / (rows - 1);
    if (i < cols - 1) { const w = top[i].distanceTo(top[i + 1]) * f; if (j >= pin) C.push([k, k + 1, w]);
      if (j < rows - 1) { const d = Math.hypot(w, (segV(i) + segV(i + 1)) / 2); C.push([k, k + cols + 1, d], [k + 1, k + cols, d]); } }
    if (j < rows - 1) C.push([k, k + cols, segV(i)]);
    if (j < rows - 2) C.push([k, k + 2 * cols, segV(i) * 2 * 0.96]);   // bend: resists folding over on itself
  }
  // geometry
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * cols + i; uv[k * 2] = cols > 1 ? i / (cols - 1) : 0.5; uv[k * 2 + 1] = 1 - j / (rows - 1); }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; idx.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, o.mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.noCompact = true; mesh.userData.strip = true; mesh.userData.twinned = true; mesh.renderOrder = 2;   // no see-through twin (it would ghost through his own body); drawn with the Knight
  let ready = false, scale = 1, floorY = -1e9;
  const anchor = (i, j, out) => {   // where a pinned particle sits (world)
    out.copy(drop).multiplyScalar(segV(i) * j).add(top[i]); return out.applyMatrix4(o.bone.matrixWorld);
  };
  function reset(s) {
    scale = s; o.bone.updateWorldMatrix(true, false);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = (j * cols + i) * 3; anchor(i, j, V); P[k] = Q[k] = V.x; P[k + 1] = Q[k + 1] = V.y; P[k + 2] = Q[k + 2] = V.z; }
    ready = true;
  }
  // caps: [{ a: Vector3, b: Vector3, r }] in world space (radii already scaled); wind: {x, y}
  function step(dt, s, caps, wind, rootInv) {
    o.bone.updateWorldMatrix(true, false);
    anchor(0, 0, W);
    if (!ready || Math.abs(s - scale) > 0.02 || Math.hypot(P[0] - W.x, P[1] - W.y, P[2] - W.z) > 1.5) reset(s);
    const steps = 2, h = Math.min(dt, 1 / 30) / steps, g = -9.8 * h * h, now = performance.now() * 0.003;
    for (let st = 0; st < steps; st++) {
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        if (j < pin) { anchor(i, j, V); P[k] = Q[k] = V.x; P[k + 1] = Q[k + 1] = V.y; P[k + 2] = Q[k + 2] = V.z; continue; }
        const vx = (P[k] - Q[k]) * drag, vy = (P[k + 1] - Q[k + 1]) * drag, vz = (P[k + 2] - Q[k + 2]) * drag;
        Q[k] = P[k]; Q[k + 1] = P[k + 1]; Q[k + 2] = P[k + 2];
        const fl = windK * (1 + 0.6 * Math.sin(now + k * 0.37)) * h * h;
        P[k] += vx + (wind ? wind.x * fl : 0); P[k + 1] += vy + g; P[k + 2] += vz + (wind ? wind.y * fl : 0);
      }
      for (let it = 0; it < 4; it++) {
        for (const [a, b, rest] of C) {
          const A = a * 3, B = b * 3, dx = P[B] - P[A], dy = P[B + 1] - P[A + 1], dz = P[B + 2] - P[A + 2], d = Math.hypot(dx, dy, dz) || 1e-6, f = (d - rest * s) / d;
          const ra = a / cols | 0, rb = b / cols | 0, wa = ra < pin ? 0 : rb < pin ? 1 : 0.5, wb = rb < pin ? 0 : ra < pin ? 1 : 0.5;
          P[A] += dx * f * wa; P[A + 1] += dy * f * wa; P[A + 2] += dz * f * wa; P[B] -= dx * f * wb; P[B + 1] -= dy * f * wb; P[B + 2] -= dz * f * wb;
        }
        for (let k = pin * cols; k < N; k++) {   // out of the body
          const K = k * 3;
          for (const c of caps) {
            const ax = c.a.x, ay = c.a.y, az = c.a.z, ex = c.b.x - ax, ey = c.b.y - ay, ez = c.b.z - az, L2 = ex * ex + ey * ey + ez * ez || 1e-6;
            let t = ((P[K] - ax) * ex + (P[K + 1] - ay) * ey + (P[K + 2] - az) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const cx = ax + ex * t, cy = ay + ey * t, cz = az + ez * t, qx = P[K] - cx, qy = P[K + 1] - cy, qz = P[K + 2] - cz, d = Math.hypot(qx, qy, qz), R = c.r + pad * s;
            if (d < R && d > 1e-6) { const f = R / d; P[K] = cx + qx * f; P[K + 1] = cy + qy * f; P[K + 2] = cz + qz * f; }
          }
          if (P[K + 1] < floorY) P[K + 1] = floorY;   // off the ground
        }
      }
    }
    for (let k = 0; k < N; k++) { V.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).applyMatrix4(rootInv); pos[k * 3] = V.x; pos[k * 3 + 1] = V.y; pos[k * 3 + 2] = V.z; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  }
  return { mesh, step, reset: () => { ready = false; }, set floor(y) { floorY = y; }, dispose: () => geo.dispose() };
}

// The body's capsules for the cloth, from the Knight's bones (rest-pose radii from the fitted measurements, if any).
export function bodyCapsules(B, fit) {
  const r = (sl, y, d) => { if (!fit || !fit[sl]) return d; const s = fit[sl].find(q => Math.abs(q.y - y) < 0.011) || fit[sl][Math.floor(fit[sl].length / 2)]; return Math.max(s.rx, (s.zf - s.zb) / 2); };
  const tz = fit ? (() => { const s = fit.torso.find(q => Math.abs(q.y - 0.25) < 0.011) || fit.torso[0]; return [(s.zf + s.zb) / 2, (s.zf - s.zb) / 2, s.rx]; })() : [0, 0.12, 0.17];
  const tx = Math.max(0, tz[2] - tz[1]);
  const list = [
    [B.torso, [tx, -0.12, tz[0]], [tx, 0.44, tz[0]], tz[1]], [B.torso, [-tx, -0.12, tz[0]], [-tx, 0.44, tz[0]], tz[1]],
    [B.thighL, [0, -0.03, 0], [0, -0.42, 0], r('thigh', -0.1, 0.085)], [B.thighR, [0, -0.03, 0], [0, -0.42, 0], r('thigh', -0.1, 0.085)],
    [B.shinL, [0, -0.02, 0], [0, -0.38, 0], r('shin', -0.1, 0.06)], [B.shinR, [0, -0.02, 0], [0, -0.38, 0], r('shin', -0.1, 0.06)],
    [B.armUpL, [0, 0, 0], [0, -0.28, 0], 0.055], [B.armUpR, [0, 0, 0], [0, -0.28, 0], 0.055],
  ];
  const caps = list.map(([bone, a, b, rad]) => ({ bone, la: new THREE.Vector3(...a), lb: new THREE.Vector3(...b), r0: rad, a: new THREE.Vector3(), b: new THREE.Vector3(), r: rad }));
  return {
    caps,
    update(s) { for (const c of caps) { c.bone.updateWorldMatrix(true, false); c.a.copy(c.la).applyMatrix4(c.bone.matrixWorld); c.b.copy(c.lb).applyMatrix4(c.bone.matrixWorld); c.r = c.r0 * s; } },
  };
}
export const invRoot = (root, out = Mi) => out.copy(root.matrixWorld).invert();
