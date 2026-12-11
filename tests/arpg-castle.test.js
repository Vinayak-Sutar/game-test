import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, groundAt, push, blocked, canStand, solidAt, los, liftUpdate, cellCentre, CELL, VOID_Y, K } from '../arpg/src/game/castlegrid.js';

// a little test castle: a low yard (h 0), a 4-cell stair rising east to a terrace (h 4), a wall, a chasm
//   cols 0-3 yard, 4-7 stair, 8-11 terrace; row 0 is a wall across the top; col 12 is void
function yard() {
  const g = makeGrid(13, 6);
  g.fill(0, 1, 3, 5, 0).stair(4, 1, 7, 3, 'e').fill(4, 4, 7, 5, 0).fill(8, 1, 11, 5, 4).wall(0, 0, 11, 0);
  return g.finish();
}
const at = (g, c, r, fx = 0.5, fz = 0.5) => ({ x: g.x0 + (c + fx) * CELL, z: g.z0 + (r + fz) * CELL });

test('floors report their height; walls and chasms are not floors', () => {
  const g = yard(), y = (c, r) => { const p = at(g, c, r); return groundAt(g, p.x, p.z); };
  assert.equal(y(1, 2), 0); assert.equal(y(9, 2), 4);
  assert.ok(y(3, 0) > 4, 'a wall is far above any floor');
  assert.equal(y(12, 2), VOID_Y);
});

test('stairs ramp smoothly from the yard up to the terrace', () => {
  const g = yard(); const h = []; for (let k = 0; k <= 16; k++) { const x = g.x0 + 4 * CELL + k * CELL / 4; h.push(groundAt(g, x - 1e-6 * (k === 16), at(g, 4, 2).z)); }
  assert.ok(Math.abs(h[0]) < 0.01 && Math.abs(h[16] - 4) < 0.01, h.join());
  for (let k = 1; k < h.length; k++) assert.ok(h[k] >= h[k - 1] - 1e-6 && h[k] - h[k - 1] <= 0.26, 'no jumps along the stair: ' + h.join());
});

test('a body cannot step up a ledge, but can walk up the stairs', () => {
  const g = yard();
  // from the yard's row 4 (floor beside the stair, h 0) toward the terrace at h 4: blocked by the ledge
  const p = at(g, 7, 4, 0.9, 0.5); p.x += 0.4; push(g, p, 0.45, 0);
  assert.ok(p.x <= g.x0 + 8 * CELL - 0.45 + 1e-6, 'held at the terrace face');
  // on the stair near its top, the terrace is within a step
  const q = at(g, 7, 2, 0.95); const y = groundAt(g, q.x, q.z); const q0 = { ...q }; q.x += 0.3; push(g, q, 0.45, y);
  assert.ok(Math.abs(q.x - q0.x - 0.3) < 1e-6, 'nothing pushes back at the top of the stair');
});

test('the player may walk off a ledge; foes (noDrop) may not', () => {
  const g = yard(), top = 4;
  const p = at(g, 8, 4, 0.2); p.x -= 0.5; const pp = { ...p }; push(g, pp, 0.45, top, false);
  assert.ok(Math.abs(pp.x - p.x) < 1e-6, 'the player steps out over the drop');
  const f = { ...p }; push(g, f, 0.45, top, true);
  assert.ok(f.x >= g.x0 + 8 * CELL + 0.45 - 1e-6, 'a foe is held back at the edge');
  // and the chasm: open to the player, closed to foes
  assert.equal(blocked(g, 12, 2, 4, false, 0, 0), false); assert.equal(blocked(g, 12, 2, 4, true, 0, 0), true);
});

test('walls block bodies and sight; open floor does not', () => {
  const g = yard();
  const p = at(g, 2, 1, 0.5, 0.2); p.z -= 0.3; push(g, p, 0.45, 0);
  assert.ok(p.z >= g.z0 + 1 * CELL + 0.45 - 1e-6, 'pushed out of the wall row');
  const a = at(g, 1, 2), b = at(g, 3, 5), w = at(g, 2, 0);
  assert.equal(los(g, a.x, 1.2, a.z, b.x, 1.2, b.z), true);
  const c = cellCentre(g, 2, 0); assert.equal(solidAt(g, c.x, 3, c.z), true);
  // across the wall row (from the yard to beyond the top edge): a sight line through stone
  const g2 = makeGrid(5, 5).fill(0, 0, 4, 4, 0).wall(2, 0, 2, 4).finish(); const l = at(g2, 0, 2), r = at(g2, 4, 2);
  assert.equal(los(g2, l.x, 1.2, l.z, r.x, 1.2, r.z), false);
  assert.ok(w);
});

test('a raised terrace hides what stands behind it from below', () => {
  const g = makeGrid(9, 3).fill(0, 0, 8, 2, 0).fill(4, 0, 4, 2, 3).finish(); const a = at(g, 0, 1), b = at(g, 8, 1);
  assert.equal(los(g, a.x, 1.2, a.z, b.x, 1.2, b.z), false);
  assert.equal(los(g, a.x, 4.5, a.z, b.x, 4.5, b.z), true, 'seen over the top from above');
});

test('canStand needs floor with room around it', () => {
  const g = yard(); const ok = at(g, 1, 3), edge = at(g, 1, 1, 0.5, 0.1), wall = at(g, 1, 0), chasm = at(g, 12, 2);
  assert.equal(canStand(g, ok.x, ok.z), true); assert.equal(canStand(g, edge.x, edge.z), false); assert.equal(canStand(g, wall.x, wall.z), false); assert.equal(canStand(g, chasm.x, chasm.z), false);
});

test('a lift carries its floor between heights; a closed door blocks', () => {
  const g = makeGrid(4, 4).fill(0, 0, 3, 3, 0); const L = g.lift('up', 1, 1, 2, 2, 0, 6); g.finish();
  const p = at(g, 1, 1); assert.equal(groundAt(g, p.x, p.z), 0);
  L.to = 6; for (let i = 0; i < 400; i++) liftUpdate(g, 0.05); assert.equal(groundAt(g, p.x, p.z), 6);
  g.block[g.idx(0, 0)] = 1; assert.equal(blocked(g, 0, 0, 0, false, 0, 0), true); assert.equal(g.kind[g.idx(0, 0)], K.FLOOR);
});
