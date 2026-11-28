import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/logic/world.js';
import { WORLD_N, ISLAND, ZONES, PATHS, PONDS, PROPS } from '../src/sandbox/island.js';

const world = createWorld({ N: WORLD_N, island: ISLAND, zones: ZONES, paths: PATHS, ponds: PONDS });

test('zone centres sit at their design height', () => {
  for (const z of ZONES) {
    const pond = PONDS.find(p => Math.hypot(p.x - z.x, p.z - z.z) < p.r);
    if (pond) continue;
    assert.ok(Math.abs(world.heightAt(z.x, z.z) - z.h) < 0.6, `${z.id} h=${world.heightAt(z.x, z.z)}`);
  }
});

test('every zone is reachable on foot from camp', () => {
  const step = 0.5, n = Math.round(WORLD_N / step), seen = new Uint8Array((n + 1) * (n + 1));
  const camp = ZONES.find(z => z.id === 'camp'), q = [[Math.round(camp.x / step), Math.round(camp.z / step)]];
  seen[q[0][1] * (n + 1) + q[0][0]] = 1;
  while (q.length) {
    const [i, j] = q.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > n || b > n || seen[b * (n + 1) + a]) continue;
      if (!world.canStep(i * step, j * step, a * step, b * step)) continue;
      seen[b * (n + 1) + a] = 1; q.push([a, b]);
    }
  }
  for (const z of ZONES) {
    const pond = PONDS.find(p => Math.hypot(p.x - z.x, p.z - z.z) < p.r + 1);
    const tx = pond ? z.x + (z.r - 3) : z.x;
    assert.ok(seen[Math.round(z.z / step) * (n + 1) + Math.round(tx / step)], `${z.id} unreachable`);
  }
});

test('ponds hold water and the void blocks movement', () => {
  for (const p of PONDS) assert.ok(world.waterAt(p.x + (p.islet ? p.islet + 2.5 : 0), p.z), 'pond dry');
  assert.equal(world.canStep(80, 116, 80, 159.5), false);
});

test('props stand on solid ground', () => {
  for (const p of PROPS) assert.ok(!world.isVoid(p.x, p.z), `${p.k} at ${p.x},${p.z} in void`);
});
