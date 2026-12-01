// Tools (data) and the real-time tool ring's selection maths (pure; tests/toolring.test.js).
// Ring: fixed sectors, picked by flick DIRECTION (not distance), with mouse-ahead: a flick made before the ring has even
// been drawn still picks. A short tap with no flick swaps back to the previous tool. The game keeps running throughout.
export const TOOLS = {
  ember:  { name: 'Ember Pot',    col: '#ff7a3a', cd: 7, kind: 'lob',  el: 0, r: 2.1, desc: 'Bursts into flame: burns brambles and grass, heats stone, sets off barrels.' },
  frost:  { name: 'Frost Bell',   col: '#8fd8ff', cd: 7, kind: 'lob',  el: 1, r: 2.4, desc: 'A freezing chime: freezes foes and water, puts fires out, cools hot stone.' },
  spore:  { name: 'Spore Pouch',  col: '#9be36b', cd: 8, kind: 'lob',  el: 2, r: 2.2, desc: 'A poison cloud; grows fungus on moss and a raft on water. Add fire: Toxic Blast.' },
  seed:   { name: 'Lantern Seed', col: '#ffe27a', cd: 9, kind: 'lob',  el: 3, r: 2.6, desc: 'Plants a lasting light; charges crystals and marks foes.' },
  root:   { name: 'Root Snare',   col: '#c8955a', cd: 6, kind: 'lob',  r: 1.0, desc: 'A root trap: the first foe to step in is held fast.' },
  hook:   { name: 'Vine Hook',    col: '#7ed957', cd: 4, kind: 'cast', range: 11, desc: 'Yanks small foes and crates to you, or pulls you to a tree, rock or pillar.' },
  ward:   { name: 'Stone Ward',   col: '#d2c6b8', cd: 8, kind: 'self', dur: 3, desc: 'A stone shell for 3 s: blocks hits, sends shots back, stops chargers.' },
  rang:   { name: 'Leaf-rang',    col: '#a6d86b', cd: 5, kind: 'cast', range: 10, desc: 'Out and back: cuts brambles, hits foes, and carries your arrow element.' },
  pillar: { name: 'Earth Pillar', col: '#b39a7c', cd: 7, kind: 'lob',  r: 1.3, desc: 'Raises stone: knocks foes up, a step to climb, a stepping stone on water, blocks beams.' },
};
export const TOOL_ORDER = ['ember', 'frost', 'spore', 'seed', 'root', 'hook', 'ward', 'rang', 'pillar'];
export const LOB_RANGE = 14;

const TAU = Math.PI * 2;
// screen-space direction (dx right, dy down) → sector index (0 = straight up, clockwise), or -1 inside the dead zone
export function sectorFor(dx, dy, n = TOOL_ORDER.length, dead = 30) {
  if (Math.hypot(dx, dy) < dead) return -1;
  let a = Math.atan2(dx, -dy); if (a < 0) a += TAU;
  return Math.floor((a + Math.PI / n) / (TAU / n)) % n;
}
export const sectorAngle = (i, n = TOOL_ORDER.length) => i * TAU / n;   // clockwise from up

// One flick gesture: start → move(dx, dy) (accumulated) → update(dt) → end() → { pick, tap }.
// The ring is shown after `showAfter` seconds, but `pick` follows the flick from the first pixel (mouse-ahead).
export function createFlick({ dead = 30, showAfter = 0.08, tapMax = 0.2, n = TOOL_ORDER.length } = {}) {
  let on = false, t = 0, x = 0, y = 0, sel = -1, maxD = 0;
  return {
    start() { on = true; t = 0; x = y = 0; sel = -1; maxD = 0; },
    move(dx, dy) { if (!on) return; x += dx; y += dy; maxD = Math.max(maxD, Math.hypot(x, y)); const s = sectorFor(x, y, n, dead); if (s >= 0) sel = s; },
    set(ax, ay) { if (!on) return; x = ax; y = ay; maxD = Math.max(maxD, Math.hypot(x, y)); const s = sectorFor(x, y, n, dead); if (s >= 0) sel = s; },   // absolute (sticks)
    update(dt) { if (on) t += dt; },
    end() { if (!on) return { pick: -1, tap: false }; on = false; const tap = sel < 0 && t <= tapMax && maxD < dead; return { pick: sel, tap }; },
    get active() { return on; }, get visible() { return on && t >= showAfter; }, get sel() { return sel; }, get vec() { return [x, y]; },
  };
}

// A thrown tool's flight: clamped to range; duration grows with distance.
export function lobFlight(sx, sz, tx, tz, range = LOB_RANGE) {
  let dx = tx - sx, dz = tz - sz; const d = Math.hypot(dx, dz);
  if (d > range) { dx *= range / d; dz *= range / d; }
  const dd = Math.min(d, range); return { x: sx + dx, z: sz + dz, dist: dd, dur: 0.35 + dd * 0.045, peak: 1.2 + dd * 0.18 };
}
