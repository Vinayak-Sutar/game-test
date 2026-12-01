// Height + material field for the sandbox island. Pure logic (no Three.js), Node-testable.
import { clamp, lerp, sstep, fbm } from '../core/util.js';

const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return [Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t];
};

export function createWorld({ N, island, zones, paths, ponds }) {
  const Z = Object.fromEntries(zones.map(z => [z.id, z]));
  // Paths become 2-segment polylines through their bend point.
  const P = paths.map(([a, b, m]) => ({ a: Z[a], b: Z[b], m }));
  const W = ponds.map(p => ({ ...p, level: Z[p.zone].h - 0.32 }));

  function sample(x, z) {
    const d = Math.hypot(x - island.cx, z - island.cz) + fbm(x * 0.035, z * 0.035, 3) * 9;
    let inside = sstep(island.r + 1, island.r - 4, d);
    for (const zn of zones) inside = Math.max(inside, sstep(zn.r + 6, zn.r + 2, Math.hypot(x - zn.x, z - zn.z)));
    let h = 1.9 + fbm(x * 0.025 + 7, z * 0.025, 4) * 1.4 + Math.max(0, fbm(x * 0.06, z * 0.06 + 3, 3)) * 1.6;
    let dirt = Math.max(0, fbm(x * 0.08 + 11, z * 0.08, 3) - 0.25) * 1.4, stone = 0;
    for (const zn of zones) {
      const dd = Math.hypot(x - zn.x, z - zn.z);
      const k = zn.raised ? sstep(zn.r + 1.2, zn.r - 0.6, dd) : sstep(zn.r + 7, zn.r - 3, dd);
      h = lerp(h, zn.h + (zn.raised ? 0 : fbm(x * 0.1, z * 0.1, 2) * 0.15), k);
      const fk = sstep(zn.r, zn.r - 5, dd + fbm(x * 0.2, z * 0.2, 2) * 3);
      if (zn.floor === 'dirt') dirt = Math.max(dirt, fk * 0.85);
      if (zn.floor === 'stone') stone = Math.max(stone, fk);
    }
    let path = 0;
    for (const p of P) {
      const [d1, t1] = segDist(x, z, p.a.x, p.a.z, p.m[0], p.m[1]);
      const [d2, t2] = segDist(x, z, p.m[0], p.m[1], p.b.x, p.b.z);
      const [dd, t] = d1 < d2 ? [d1, t1 * 0.5] : [d2, 0.5 + t2 * 0.5];
      const w = 2.2 + fbm(x * 0.15, z * 0.15, 2) * 0.8;
      const k = sstep(w + 2.5, w - 0.5, dd);
      if (k > 0) { const ph = lerp(p.a.h, p.b.h, sstep(0, 1, t)); h = lerp(h, ph, k); path = Math.max(path, sstep(w + 0.6, w - 0.8, dd)); }
    }
    dirt = Math.max(dirt, path);
    let sand = 0;
    for (const w of W) {
      const dd = Math.hypot(x - w.x, z - w.z) + fbm(x * 0.3, z * 0.3, 2) * 0.8;
      if (dd < w.r + 2.5) {
        sand = Math.max(sand, sstep(w.r + 2.5, w.r - 0.5, dd));
        const bowl = w.level - 1.3 * (1 - (dd / w.r) ** 2);
        if (dd < w.r) h = Math.min(h, lerp(bowl, h, sstep(w.r - 2.5, w.r, dd)));
        if (w.islet && dd < w.islet + 1.2) { h = lerp(h, Z[w.zone].h, sstep(w.islet + 1.2, w.islet - 0.6, dd)); sand = Math.max(sand, 0.6); }
      }
    }
    // Falling off the island: steep jagged cliff into the cloud sea.
    const under = -26 + fbm(x * 0.12, z * 0.12, 3) * 8;
    h = lerp(under, h, inside);
    return { h, dirt: clamp(dirt, 0, 1), sand, stone, inside };
  }

  const V = N + 1, h = new Float32Array(V * V), splat = new Float32Array(V * V * 4), inside = new Float32Array(V * V);
  const extra = [];
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const s = sample(i, j), k = j * V + i;
    h[k] = s.h; inside[k] = s.inside; extra.push(s);
  }
  // Rock from slope, then normalise the 4 splat channels: grass, dirt, rock, sand.
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = j * V + i, s = extra[k];
    const hx = h[j * V + Math.min(V - 1, i + 1)] - h[j * V + Math.max(0, i - 1)];
    const hz = h[Math.min(V - 1, j + 1) * V + i] - h[Math.max(0, j - 1) * V + i];
    const slope = Math.hypot(hx, hz) * 0.5;
    const rock = Math.max(sstep(0.45, 0.95, slope), s.stone * 0.75, 1 - s.inside);
    let g = Math.max(0, 1 - s.dirt - rock - s.sand), dd = s.dirt * (1 - rock), r = rock, sa = s.sand * (1 - rock);
    const n = g + dd + r + sa || 1;
    splat.set([g / n, dd / n, r / n, sa / n], k * 4);
  }

  // Ice discs (from Frost on water) are walkable at the water level.
  const ice = [];
  const onIce = (x, z) => { for (const d of ice) if ((x - d.x) ** 2 + (z - d.z) ** 2 < d.r * d.r) return d; return null; };
  const baseHeight = (x, z) => {
    const fx = clamp(x, 0, N - 0.001), fz = clamp(z, 0, N - 0.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = h[j * V + i], b = h[j * V + i + 1], c = h[(j + 1) * V + i], d = h[(j + 1) * V + i + 1];
    // exactly the rendered terrain: each cell is two triangles, diagonals alternating (see buildFacetTerrain)
    if ((i + j) % 2) return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    return v >= u ? a + (d - c) * u + (c - a) * v : a + (b - a) * u + (d - b) * v;
  };
  // + walkable things laid on top: ice discs / fungus rafts, and crates (api.extra, from the chemistry layer)
  const heightAt = (x, z) => { let hh = baseHeight(x, z); if (ice.length) { const d = onIce(x, z); if (d) hh = Math.max(hh, d.level); } if (api.extra) { const e = api.extra(x, z); if (e != null && e > hh) hh = e; } return hh; };
  const splatAt = (x, z) => { const i = clamp(Math.round(x), 0, N), j = clamp(Math.round(z), 0, N), k = (j * V + i) * 4; return [splat[k], splat[k + 1], splat[k + 2], splat[k + 3]]; };
  const waterAt = (x, z) => { if (ice.length && onIce(x, z)) return null; for (const w of W) { const dd = Math.hypot(x - w.x, z - w.z); if (dd < w.r) { const depth = w.level - baseHeight(x, z); if (depth > 0) return { level: w.level, depth, pond: w }; } } return null; };
  const isVoid = (x, z) => x < 0 || z < 0 || x > N || z > N || heightAt(x, z) < 0.2;
  // Can the knight step from a to b? Blocks climbing cliffs, the void and deep water.
  const canStep = (ax, az, bx, bz) => {
    if (isVoid(bx, bz)) return false;
    const ha = heightAt(ax, az), hb = heightAt(bx, bz), dist = Math.hypot(bx - ax, bz - az) || 1e-6;
    if ((hb - ha) / dist > 1.15) return false;
    const w = waterAt(bx, bz); if (w && w.depth > 0.55) return false;
    if (api.block && api.block(bx, bz)) return false;   // brambles, walls, crystals (chemistry layer)
    return true;
  };
  const api = { N, V, h, splat, inside, ponds: W, zones, ice, onIce, baseHeight, heightAt, splatAt, waterAt, isVoid, canStep, sample, block: null, extra: null };
  return api;
}
