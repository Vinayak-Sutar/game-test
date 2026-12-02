// Chemistry engine (pure logic, no Three.js; unit-tested in tests/chemistry.test.js).
// A 1 m material grid over the island. Elements (from arrows, tools, reactions) change materials by a rules table;
// fire spreads cell to cell (downwind faster, sap like a fuse), timed states revert or grow, burnt plants regrow.
// Everything that happens is emitted as an event so the world layer (actors/chemworld.js) can show it.
export const EL = { EMBER: 0, FROST: 1, SPORE: 2, GLOW: 3 };
export const M = { NONE: 0, GRASS: 1, DRY: 2, BRAMBLE: 3, WOOD: 4, SAP: 5, WATER: 6, ICE: 7, MUD: 8, STONE: 9, HOT: 10, CRYSTAL: 11, MOSS: 12, FUNGUS: 13, ASH: 14, FMUD: 15, CRACKED: 16, CRACKHOT: 17, CHARGED: 18 };

// burn: seconds a cell burns · catch: chance per spread tick that fire jumps onto it · fuse: sap passes fire on every
// `fuse` seconds, no dice · regrow: seconds until the plant is back after burning · block: stops walking (and jumping) ·
// top: a solid you can stand on, this tall (walls, crystals) ·
// slow / slip / bounce: how it feels underfoot · hurt: hurts to stand on
export const INFO = {
  [M.NONE]: { name: 'ground' },
  [M.GRASS]: { name: 'grass', burn: 3.6, catch: 0.11 },
  [M.DRY]: { name: 'dry grass', burn: 2.0, catch: 0.4, regrow: 60 },
  [M.BRAMBLE]: { name: 'bramble', burn: 6, catch: 0.08, block: true, regrow: 90 },
  [M.WOOD]: { name: 'wood', burn: 9, catch: 0.05, block: true },
  [M.SAP]: { name: 'sap', burn: 1.0, catch: 1, fuse: 0.07, regrow: 75 },
  [M.WATER]: { name: 'water' },
  [M.ICE]: { name: 'ice', slip: true },
  [M.MUD]: { name: 'mud', slow: 0.55 },
  [M.FMUD]: { name: 'frozen mud', slip: true },
  [M.STONE]: { name: 'stone' },
  [M.HOT]: { name: 'heated stone', hurt: true },
  [M.CRYSTAL]: { name: 'crystal', top: 1.8 },
  [M.CHARGED]: { name: 'charged crystal', top: 1.8, light: true },
  [M.MOSS]: { name: 'moss', burn: 3, catch: 0.09, regrow: 45 },
  [M.FUNGUS]: { name: 'fungus cap', burn: 4, catch: 0.06, bounce: 14, regrow: 0 },
  [M.ASH]: { name: 'ash' },
  [M.CRACKED]: { name: 'cracked wall', top: 2.4 },
  [M.CRACKHOT]: { name: 'glowing cracked wall', top: 2.4, hurt: true },
};

// RULES[material][element]: ignite | { to, t (seconds until it turns into `then`), then, grow (turns into `grow` after
// `delay`), ev (event name) }. Not listed = no effect. Frost also frosts dry land and puts fires out; spore on a fire
// is a Toxic Blast (handled by the caller from the 'toxic' event).
export const RULES = {
  [M.GRASS]: { [EL.EMBER]: 'ignite' },
  [M.DRY]: { [EL.EMBER]: 'ignite' },
  [M.BRAMBLE]: { [EL.EMBER]: 'ignite' },
  [M.WOOD]: { [EL.EMBER]: 'ignite' },
  [M.SAP]: { [EL.EMBER]: 'ignite' },
  [M.MOSS]: { [EL.EMBER]: 'ignite', [EL.SPORE]: { grow: M.FUNGUS, delay: 1.2, ev: 'sprout' } },
  [M.FUNGUS]: { [EL.EMBER]: 'ignite' },
  [M.WATER]: { [EL.FROST]: { to: M.ICE, t: 22, then: M.WATER, ev: 'freeze' }, [EL.SPORE]: { ev: 'raft' } },
  [M.ICE]: { [EL.EMBER]: { to: M.WATER, ev: 'steam' } },
  [M.MUD]: { [EL.FROST]: { to: M.FMUD, t: 25, then: M.MUD, ev: 'freeze' } },
  [M.FMUD]: { [EL.EMBER]: { to: M.MUD, ev: 'steam' } },
  [M.STONE]: { [EL.EMBER]: { to: M.HOT, t: 8, then: M.STONE, ev: 'heat' } },
  [M.HOT]: { [EL.FROST]: { to: M.STONE, ev: 'steam' } },
  [M.CRACKED]: { [EL.EMBER]: { to: M.CRACKHOT, t: 8, then: M.CRACKED, ev: 'heat' } },
  [M.CRACKHOT]: { [EL.FROST]: { to: M.NONE, ev: 'shatter' } },
  [M.CRYSTAL]: { [EL.GLOW]: { to: M.CHARGED, t: 12, then: M.CRYSTAL, ev: 'charge' } },
  [M.CHARGED]: { [EL.GLOW]: { to: M.CHARGED, t: 12, then: M.CRYSTAL, ev: 'charge' } },
};
const FROST_T = 12;           // seconds a frosted (slippery) patch of dry land lasts
const SPREAD_EVERY = 0.25;    // fire spread tick
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function createChemistry(N, init = () => M.NONE) {
  const C = N * N, mat = new Uint8Array(C), base = new Uint8Array(C), fire = new Float32Array(C), fuseT = new Float32Array(C);
  const timer = new Float32Array(C), timerTo = new Uint8Array(C), frost = new Float32Array(C);
  const burning = new Set(), timed = new Set(), frosted = new Set(), listeners = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; mat[k] = base[k] = init(i, j); }
  const inb = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
  const idx = (x, z) => { const i = Math.floor(x), j = Math.floor(z); return inb(i, j) ? j * N + i : -1; };
  const emit = (type, k, from, to) => { const e = { type, k, i: k % N, j: (k / N) | 0, from, to }; for (const f of listeners) f(e); };

  function setMat(k, to, why = 'change') { const from = mat[k]; if (from === to) return; mat[k] = to; emit(why, k, from, to); }
  function setTimer(k, t, to) { timer[k] = t; timerTo[k] = to; timed.add(k); }
  // a placed material (testbeds, editor): becomes the cell's base too, so it regrows to it
  function place(i, j, m) { if (!inb(i, j)) return; const k = j * N + i; base[k] = m; fire[k] = 0; burning.delete(k); timed.delete(k); setMat(k, m, 'place'); }
  function ignite(k) {
    if (k < 0 || burning.has(k) || frost[k] > 0) return false;
    const inf = INFO[mat[k]]; if (!inf.burn) return false;
    fire[k] = inf.burn * (0.85 + 0.3 * ((k * 2654435761) % 1000) / 1000); fuseT[k] = 0; burning.add(k); timed.delete(k); emit('ignite', k, mat[k], mat[k]); return true;
  }
  function extinguish(k) { if (!burning.has(k)) return false; burning.delete(k); fire[k] = 0; emit('extinguish', k, mat[k], mat[k]); return true; }

  // one element on one cell → what happened (event names), for the caller's effects
  function applyCell(k, el) {
    if (k < 0) return null;
    if (burning.has(k)) {
      if (el === EL.FROST) { extinguish(k); emit('steam', k, mat[k], mat[k]); return 'steam'; }
      if (el === EL.SPORE) { emit('toxic', k, mat[k], mat[k]); return 'toxic'; }
    }
    const r = RULES[mat[k]] && RULES[mat[k]][el];
    if (r === 'ignite') return ignite(k) ? 'ignite' : null;
    if (r) {
      if (r.grow != null) { if (!timed.has(k)) setTimer(k, r.delay, r.grow); if (r.ev) emit(r.ev, k, mat[k], r.grow); return r.ev || 'grow'; }
      const from = mat[k];
      if (r.to != null) { mat[k] = r.to; if (r.t) setTimer(k, r.t, r.then); else timed.delete(k); }
      emit(r.ev || 'change', k, from, mat[k]); return r.ev || 'change';
    }
    if (el === EL.FROST && (mat[k] === M.NONE || mat[k] === M.GRASS || mat[k] === M.ASH || mat[k] === M.STONE)) {   // frost settles on dry land: slippery
      const was = frost[k] > 0; frost[k] = FROST_T; frosted.add(k); if (!was) emit('frost', k, mat[k], mat[k]); return 'frost';
    }
    if (el === EL.EMBER && frost[k] > 0) { frost[k] = 0; frosted.delete(k); emit('thaw', k, mat[k], mat[k]); emit('steam', k, mat[k], mat[k]); return 'steam'; }
    return null;
  }
  // an element landing at (x, z) with radius r (metres) → { events: { name: count }, cells }
  function apply(x, z, el, r = 0.9) {
    const out = {}, ci = Math.floor(x), cj = Math.floor(z), R = Math.ceil(r); let cells = 0;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      if ((di + 0.5 + ci - x) ** 2 + (dj + 0.5 + cj - z) ** 2 > r * r + 0.5) continue;
      const i = ci + di, j = cj + dj; if (!inb(i, j)) continue; const ev = applyCell(j * N + i, el); if (ev) { out[ev] = (out[ev] || 0) + 1; cells++; }
    }
    return { events: out, cells };
  }

  let spreadAcc = 0;
  function step(dt, wind = { x: 0, z: 0 }, rnd = Math.random) {
    // timed states (ice melts, stone cools, crystals fade, moss sprouts, plants regrow)
    for (const k of [...timed]) { timer[k] -= dt; if (timer[k] <= 0) { timed.delete(k); const to = timerTo[k], from = mat[k]; mat[k] = to; emit(to === base[k] && from === M.ASH ? 'regrow' : 'revert', k, from, to); } }
    for (const k of [...frosted]) { frost[k] -= dt; if (frost[k] <= 0) { frost[k] = 0; frosted.delete(k); emit('thaw', k, mat[k], mat[k]); } }
    // fire: sap passes it on like a fuse every few hundredths of a second; everything else rolls dice (downwind likelier)
    spreadAcc += dt; const tick = spreadAcc >= SPREAD_EVERY; if (tick) spreadAcc -= SPREAD_EVERY;
    for (const k of [...burning]) {
      fire[k] -= dt; const i = k % N, j = (k / N) | 0, m = mat[k], inf = INFO[m];
      if (inf.fuse) { fuseT[k] += dt; if (fuseT[k] >= inf.fuse) { fuseT[k] = -99; for (const [di, dj] of DIRS) if (inb(i + di, j + dj)) ignite((j + dj) * N + i + di); } }
      if (tick) for (const [di, dj] of DIRS) {
        if (!inb(i + di, j + dj)) continue; const n = (j + dj) * N + i + di, ninf = INFO[mat[n]]; if (!ninf.catch || burning.has(n)) continue;
        const down = Math.max(0, di * wind.x + dj * wind.z); if (rnd() < ninf.catch * (1 + 2.5 * down)) ignite(n);
      }
      if (fire[k] <= 0) {   // burnt out → ash (sap is used up); plants come back after a while
        burning.delete(k); fire[k] = 0;
        mat[k] = m === M.SAP ? M.NONE : M.ASH; emit('burnout', k, m, mat[k]);
        const b = base[k], rg = INFO[b].regrow; if (rg) setTimer(k, rg, b);
      }
    }
  }
  // cut a plant down (Leaf-rang): brambles and dry grass become ash and grow back later
  function cut(k) { if (k < 0 || burning.has(k)) return false; const m = mat[k]; if (m !== M.BRAMBLE && m !== M.DRY) return false; mat[k] = M.ASH; emit('cut', k, m, M.ASH); const rg = INFO[base[k]].regrow; if (rg) setTimer(k, rg, base[k]); return true; }
  function reset() { burning.clear(); timed.clear(); frosted.clear(); for (let k = 0; k < C; k++) { fire[k] = 0; frost[k] = 0; if (mat[k] !== base[k]) setMat(k, base[k], 'reset'); } }

  const at = (x, z) => { const k = idx(x, z); return k < 0 ? M.NONE : mat[k]; };
  // a short-lived material (Spore Pouch fungus caps): becomes `m` now, back to the base after `t` seconds
  function temp(k, m, t) { if (k < 0) return false; burning.delete(k); fire[k] = 0; setMat(k, m, 'sprout'); setTimer(k, t, base[k]); return true; }
  return {
    N, mat, base, fire, frost, timer, burning, idx, at, place, cut, ignite: k => ignite(k), extinguish, temp, applyCell, apply, step, reset,
    on: f => { listeners.push(f); return () => listeners.splice(listeners.indexOf(f), 1); },
    isBurning: (x, z) => { const k = idx(x, z); return k >= 0 && burning.has(k); },
    frosted: (x, z) => { const k = idx(x, z); return k >= 0 && frost[k] > 0; },
    info: (x, z) => INFO[at(x, z)],
    // a circle burning anywhere? (spore clouds, enemies)
    burningNear: (x, z, r) => { for (const k of burning) { const dx = (k % N) + 0.5 - x, dz = ((k / N) | 0) + 0.5 - z; if (dx * dx + dz * dz < r * r) return true; } return false; },
  };
}
