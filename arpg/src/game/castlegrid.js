// The castle's walkable space: a grid of 1.5 m cells, each with a kind and a floor height (pure logic, no Three.js;
// tested in tests/arpg-castle.test.js). One floor per cell, so ledges, ramparts and stairs have crisp edges; stairs
// are smooth ramps underfoot (the mesh shows steps) so feet and bodies glide over them.
//   kinds: VOID (a chasm: fall and die), FLOOR, WALL (solid, tall), STAIR (ramp, rising in its dir), PARA (a parapet:
//   a waist-high wall that blocks bodies, not sight)
// Cell (c, r) covers x in [x0 + c·CELL, x0 + (c+1)·CELL), z likewise with r.
export const CELL = 1.5, STEP = 0.55, DROP = 0.6, VOID_Y = -60, PARA_H = 1.0, WALL_H = 6;
export const K = { VOID: 0, FLOOR: 1, WALL: 2, STAIR: 3, PARA: 4 };
// stair directions (the way up): 0 +x, 1 −x, 2 +z, 3 −z
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR_ID = { e: 0, w: 1, s: 2, n: 3 };   // e = +x, w = −x, s = +z, n = −z

export function makeGrid(W, H, x0 = 0, z0 = 0) {
  const n = W * H;
  const g = { W, H, x0, z0, kind: new Uint8Array(n), h: new Float32Array(n), dir: new Int8Array(n).fill(-1), e0: new Float32Array(n), e1: new Float32Array(n),
    block: new Uint8Array(n), liftOf: new Int16Array(n).fill(-1), lifts: [], tag: new Array(n).fill(null) };
  const idx = (c, r) => r * W + c, inG = (c, r) => c >= 0 && r >= 0 && c < W && r < H;
  const rect = (c0, r0, c1, r1, fn) => { for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) if (inG(c, r)) fn(idx(c, r), c, r); };
  Object.assign(g, {
    idx, inG, rect,
    fill(c0, r0, c1, r1, h, tag) { rect(c0, r0, c1, r1, i => { g.kind[i] = K.FLOOR; g.h[i] = h; g.dir[i] = -1; if (tag) g.tag[i] = tag; }); return g; },
    wall(c0, r0, c1, r1, h = null) { rect(c0, r0, c1, r1, i => { if (h != null) g.h[i] = h; g.kind[i] = K.WALL; }); return g; },
    para(c0, r0, c1, r1, h) { rect(c0, r0, c1, r1, i => { g.kind[i] = K.PARA; g.h[i] = h; }); return g; },
    clear(c0, r0, c1, r1) { rect(c0, r0, c1, r1, i => { g.kind[i] = K.VOID; g.h[i] = 0; }); return g; },
    // a stair run inside the rect, rising toward dir ('e' | 'w' | 's' | 'n'); its ends meet the floors beyond
    stair(c0, r0, c1, r1, dir) { const d = DIR_ID[dir] ?? dir; rect(c0, r0, c1, r1, i => { g.kind[i] = K.STAIR; g.dir[i] = d; }); return g; },
    // a room: floor inside, a wall ring around it (doorways are cut later with fill)
    room(c0, r0, c1, r1, h, tag) { g.wall(c0 - 1, r0 - 1, c1 + 1, r1 + 1, h); g.fill(c0, r0, c1, r1, h, tag); return g; },
    // a lift: a patch of floor whose height moves between y0 and y1 (see liftUpdate)
    lift(id, c0, r0, c1, r1, y0, y1) { const L = { id, c0, r0, c1, r1, y0, y1, y: y0, to: y0, speed: 2.2 }; const li = g.lifts.length; g.lifts.push(L);
      rect(c0, r0, c1, r1, i => { g.kind[i] = K.FLOOR; g.h[i] = y0; g.liftOf[i] = li; }); return L; },
    finish() { finishStairs(g); return g; },
  });
  return g;
}

// stair heights: each stair cell ramps between the floor behind its run and the floor ahead of it
function finishStairs(g) {
  for (let r = 0; r < g.H; r++) for (let c = 0; c < g.W; c++) {
    const i = g.idx(c, r); if (g.kind[i] !== K.STAIR) continue;
    const [dx, dz] = DIRS[g.dir[i]];
    let b = 0; while (g.inG(c - dx * (b + 1), r - dz * (b + 1)) && g.kind[g.idx(c - dx * (b + 1), r - dz * (b + 1))] === K.STAIR) b++;
    let f = 0; while (g.inG(c + dx * (f + 1), r + dz * (f + 1)) && g.kind[g.idx(c + dx * (f + 1), r + dz * (f + 1))] === K.STAIR) f++;
    const lo = cellTop(g, c - dx * (b + 1), r - dz * (b + 1)), hi = cellTop(g, c + dx * (f + 1), r + dz * (f + 1)), n = b + f + 1;
    g.e0[i] = lo + (hi - lo) * b / n; g.e1[i] = lo + (hi - lo) * (b + 1) / n; g.h[i] = Math.max(g.e0[i], g.e1[i]);
  }
}
function cellTop(g, c, r) { if (!g.inG(c, r)) return 0; const i = g.idx(c, r); return g.kind[i] === K.VOID ? 0 : g.h[i]; }

export const cellOf = (g, x, z) => [Math.floor((x - g.x0) / CELL), Math.floor((z - g.z0) / CELL)];
export const cellCentre = (g, c, r) => ({ x: g.x0 + (c + 0.5) * CELL, z: g.z0 + (r + 0.5) * CELL });

// the floor height under (x, z): stairs interpolate, lifts report their live height, walls and parapets their tops
export function groundAt(g, x, z) {
  const c = Math.floor((x - g.x0) / CELL), r = Math.floor((z - g.z0) / CELL);
  if (c < 0 || r < 0 || c >= g.W || r >= g.H) return VOID_Y;
  const i = r * g.W + c, k = g.kind[i];
  if (k === K.VOID) return VOID_Y;
  if (k === K.WALL) return g.h[i] + WALL_H;
  if (k === K.PARA) return g.h[i] + PARA_H;
  if (g.liftOf[i] >= 0) return g.lifts[g.liftOf[i]].y;
  if (k === K.STAIR) { const d = g.dir[i], fx = (x - g.x0) / CELL - c, fz = (z - g.z0) / CELL - r, t = d === 0 ? fx : d === 1 ? 1 - fx : d === 2 ? fz : 1 - fz; return g.e0[i] + (g.e1[i] - g.e0[i]) * t; }
  return g.h[i];
}

// can a body standing at height y enter the cell at (c, r) (touching it at point (px, pz))?
//   walls, parapets and closed doors never; a floor more than a step above you no; for foes (noDrop) also no ledges or chasms
export function blocked(g, c, r, y, noDrop, px, pz) {
  if (c < 0 || r < 0 || c >= g.W || r >= g.H) return true;
  const i = r * g.W + c, k = g.kind[i];
  if (k === K.WALL || k === K.PARA || g.block[i]) return true;
  if (k === K.VOID) return !!noDrop;
  const top = groundAt(g, px, pz);
  if (top > y + STEP) return true;
  if (noDrop && top < y - DROP) return true;
  return false;
}

// keep a body of radius rad (feet at height y) out of blocked cells; mutates p { x, z }
export function push(g, p, rad, y, noDrop = false) {
  for (let it = 0; it < 3; it++) {
    let moved = false;
    const c0 = Math.floor((p.x - rad - g.x0) / CELL), c1 = Math.floor((p.x + rad - g.x0) / CELL), r0 = Math.floor((p.z - rad - g.z0) / CELL), r1 = Math.floor((p.z + rad - g.z0) / CELL);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const ax = g.x0 + c * CELL, az = g.z0 + r * CELL, bx = ax + CELL, bz = az + CELL;
      const qx = Math.max(ax, Math.min(p.x, bx)), qz = Math.max(az, Math.min(p.z, bz));   // closest point of the cell
      const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
      if (d >= rad) continue;
      // test the cell where the body touches it (just inside), so stairs compare like with like
      const tx = Math.max(ax + 0.01, Math.min(qx, bx - 0.01)), tz = Math.max(az + 0.01, Math.min(qz, bz - 0.01));
      if (!blocked(g, c, r, y, noDrop, tx, tz)) continue;
      if (d > 1e-5) { const k = (rad - d) / d; p.x += dx * k; p.z += dz * k; }
      else {   // the centre is inside a blocked cell: leave by the nearest face
        const L = p.x - ax, R = bx - p.x, T = p.z - az, B = bz - p.z, m = Math.min(L, R, T, B);
        if (m === L) p.x = ax - rad; else if (m === R) p.x = bx + rad; else if (m === T) p.z = az - rad; else p.z = bz + rad;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return p;
}

// can something stand here (spawns, blinks, summons): a floor or stair, with room around it at the same level
export function canStand(g, x, z, rad = 0.4) {
  const [c, r] = cellOf(g, x, z); if (!g.inG(c, r)) return false;
  const i = g.idx(c, r), k = g.kind[i]; if ((k !== K.FLOOR && k !== K.STAIR) || g.block[i]) return false;
  const y = groundAt(g, x, z);
  for (const [ox, oz] of [[rad, 0], [-rad, 0], [0, rad], [0, -rad]]) { const [cc, rr] = cellOf(g, x + ox, z + oz); if (blocked(g, cc, rr, y, true, x + ox, z + oz)) return false; }
  return true;
}

// is the point inside solid stone (walls, parapets up to their top, closed doors, below the floor)? Used by projectiles.
export function solidAt(g, x, y, z) {
  const [c, r] = cellOf(g, x, z); if (!g.inG(c, r)) return true;
  const i = g.idx(c, r), k = g.kind[i];
  if (k === K.WALL || g.block[i]) return true;
  if (k === K.PARA) return y < g.h[i] + PARA_H * 0.5;   // shots and sight clear a parapet's top half (archers lean over it)
  if (k === K.VOID) return false;
  return y < groundAt(g, x, z) - 0.05;
}

// line of sight between two points (eye heights included): blocked by walls, closed doors, and floors rising above the line
export function los(g, ax, ay, az, bx, by, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.5));
  for (let s = 1; s < n; s++) { const t = s / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
    const [c, r] = cellOf(g, x, z); if (!g.inG(c, r)) return false; const i = g.idx(c, r), k = g.kind[i];
    if (k === K.WALL || g.block[i]) return false;
    if (k !== K.VOID && (k === K.PARA ? g.h[i] + PARA_H * 0.5 : groundAt(g, x, z)) > y) return false; }
  return true;
}

// lifts move toward their target at their speed; returns the lifts that moved (for the mesh)
export function liftUpdate(g, dt) {
  const moved = [];
  for (const L of g.lifts) { if (L.y === L.to) continue; const s = Math.sign(L.to - L.y), v = L.speed * dt; L.y = Math.abs(L.to - L.y) <= v ? L.to : L.y + s * v; moved.push(L); }
  return moved;
}

// a text picture of the grid (tests, debugging): # wall, + parapet, ' ' void, stairs by direction, floors by height band
export function ascii(g) {
  const rows = [];
  for (let r = 0; r < g.H; r++) { let s = ''; for (let c = 0; c < g.W; c++) { const i = g.idx(c, r), k = g.kind[i];
    s += k === K.VOID ? ' ' : k === K.WALL ? '#' : k === K.PARA ? '+' : k === K.STAIR ? '><v^'[g.dir[i]] : g.liftOf[i] >= 0 ? 'L' : g.block[i] ? 'D' : String.fromCharCode(48 + Math.max(0, Math.min(42, Math.round(g.h[i])))); }
    rows.push(s); }
  return rows.join('\n');
}
