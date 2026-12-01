// Light beams on the ground plane (pure; tests/beams.test.js). A charged crystal shoots a beam along its facing; mirrors
// (two-sided segments) reflect it, solid things (circles) stop it, receivers and other crystals it reaches are reported.
// objs: [{ id, kind: 'mirror', x, z, nx, nz, half } | { id, kind: 'block' | 'receiver' | 'crystal', x, z, r }]
export function traceBeam(ox, oz, dx, dz, objs, { maxLen = 40, bounces = 8, skip = null } = {}) {
  const pts = [[ox, oz]], hits = []; let l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let left = maxLen, last = skip;
  for (let b = 0; b <= bounces && left > 0.01; b++) {
    let best = left, hit = null;
    for (const o of objs) {
      if (o.id === last) continue;
      let t = Infinity;
      if (o.kind === 'mirror') {   // segment through (x, z) along the mirror's surface (perpendicular to its normal)
        const tx = -o.nz, tz = o.nx, den = dx * o.nx + dz * o.nz; if (Math.abs(den) < 1e-6) continue;
        const tt = ((o.x - ox) * o.nx + (o.z - oz) * o.nz) / den; if (tt <= 1e-4) continue;
        const px = ox + dx * tt - o.x, pz = oz + dz * tt - o.z; if (Math.abs(px * tx + pz * tz) > o.half) continue; t = tt;
      } else {                     // circle
        const fx = ox - o.x, fz = oz - o.z, bq = fx * dx + fz * dz, c = fx * fx + fz * fz - o.r * o.r, disc = bq * bq - c;
        if (disc < 0) continue; const s = Math.sqrt(disc), t0 = -bq - s, t1 = -bq + s; t = t0 > 1e-4 ? t0 : t1 > 1e-4 && c > 0 ? t1 : Infinity;
      }
      if (t < best) { best = t; hit = o; }
    }
    ox += dx * best; oz += dz * best; left -= best; pts.push([ox, oz]);
    if (!hit) break;
    if (hit.kind === 'mirror') { const d = dx * hit.nx + dz * hit.nz; dx -= 2 * d * hit.nx; dz -= 2 * d * hit.nz; last = hit.id; hits.push({ id: hit.id, kind: 'mirror' }); continue; }
    hits.push({ id: hit.id, kind: hit.kind }); break;   // block, receiver or crystal: the beam ends here
  }
  return { pts, hits };
}
