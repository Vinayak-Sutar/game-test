// Bow aim assist, modelled on Ashfall's: when there is no explicit aim (touch: you are steering, not aiming;
// gamepad: RT with the right stick centred) the shot goes to the nearest valid target in range, else along the
// way you move, else where you face. Valid = alive, not hidden or spawning, not flagged noTarget (armour parts).
// On top of that: the lock is sticky (it only switches when another target is clearly closer), a hand-aimed
// stick or drag is pulled gently onto a target within a few degrees (magnet), and assisted shots lead a moving
// target (velocity measured from its motion). The mouse stays fully manual (plus hover targeting in main.js).
import { angDiff } from './util.js';

export function createAimAssist(G, P) {
  const trk = new Map(); let lastT = performance.now(), lock = null;
  function candidates() {
    const out = [];
    for (const e of G.enemies.list) if (!e.dead && !e.hidden && !e.spawning && !e.noTarget) out.push({ ref: e, x: e.x, z: e.z, r: e.r || 0.6 });
    for (const t of G.bosses.targets()) if (!t.noTarget) out.push({ ref: t.ref, x: t.x, z: t.z, r: t.r || 1 });
    for (const d of G.dummies) out.push({ ref: d, x: d.x, z: d.z, r: d.target ? 0.8 : 0.4 });
    return out;
  }
  // once per frame: smoothed velocity of every candidate (for leading shots)
  function tick() {
    const now = performance.now(), dt = Math.max(0.001, Math.min(0.1, (now - lastT) / 1000)); lastT = now;
    const seen = new Set(), k = 1 - Math.exp(-8 * dt);
    for (const c of candidates()) {
      seen.add(c.ref); const t = trk.get(c.ref);
      if (!t) trk.set(c.ref, { x: c.x, z: c.z, vx: 0, vz: 0 });
      else { t.vx += ((c.x - t.x) / dt - t.vx) * k; t.vz += ((c.z - t.z) / dt - t.vz) * k; t.x = c.x; t.z = c.z; }
    }
    for (const r of trk.keys()) if (!seen.has(r)) trk.delete(r);
    if (lock && !seen.has(lock)) lock = null;
  }
  const dist = c => Math.hypot(c.x - P.x, c.z - P.z) - c.r;
  const on = () => !G.aimAssistOn || G.aimAssistOn();   // Controls: Aim assist off = no auto target, no magnet, no slow-down (tools pass force)
  // nearest valid target within range (Ashfall), sticky so it doesn't flicker between two foes
  function nearest(range = 22, force = false) {
    if (!force && !on()) return null;
    const C = candidates(); let best = null, bd = range;
    for (const c of C) { const d = dist(c); if (d < bd) { bd = d; best = c; } }
    if (lock && best && best.ref !== lock) { const L = C.find(c => c.ref === lock); if (L && dist(L) < range && dist(L) < bd * 1.3 + 0.6) best = L; }
    lock = best ? best.ref : null;
    return best;
  }
  // a target within `cone` of a hand-aimed direction (angular size of the target counts)
  function magnet(yaw, cone = 0.16, range = 24) {
    if (!on()) return null;
    let best = null, bo = cone;
    for (const c of candidates()) {
      const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > range || d < 0.5) continue;
      const off = Math.abs(angDiff(Math.atan2(c.x - P.x, c.z - P.z), yaw)) - Math.atan2(c.r, d);
      if (off < bo) { bo = off; best = c; }
    }
    if (best) lock = best.ref;
    return best;
  }
  // where to shoot to meet a moving target with an arrow of `speed` m/s (lead capped at 0.9 s of travel)
  function lead(ref, speed) {
    const t = trk.get(ref), vx = t ? t.vx : 0, vz = t ? t.vz : 0; let x = ref.x, z = ref.z;
    for (let i = 0; i < 3; i++) { const time = Math.min(0.9, Math.hypot(x - P.x, z - P.z) / speed); x = ref.x + vx * time; z = ref.z + vz * time; }
    return { x, z };
  }
  return { tick, nearest, magnet, lead, candidates, get lock() { return lock; } };
}
