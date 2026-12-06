// Spells (data + pure rules, Node-testable): the catalogue, the Essence pool and the combo rules.
// The casting itself (poses, effects, damage) lives in actors/spells.js and runs through the skill runtime.
//
// Cast types: quick (tap, short cast) · charge (hold to grow, release; touch and wheel casts charge by themselves) · channel (held, drains Essence)
// · self (a buff or ward on the caster). Every spell has an Essence cost and a cooldown.
// Shapes are what the touch aim indicator draws (same as skills): circle {r, at}, lane {len, w}, cone {r, arc}.
export const FIRE = 0, FROST = 1, SPORE = 2, GLOW = 3;

export const SCHOOLS = {
  pyro: { name: 'Pyromancy', col: '#ff7a3a' },
  frost: { name: 'Frost', col: '#8fd8ff' },
  grav: { name: 'Gravity', col: '#b48cff' },
  wild: { name: 'Wild', col: '#9be36b' },
  storm: { name: 'Storm', col: '#ffe27a' },
};

export const SPELLS = {
  // --- Pyromancy ---
  cinder: { name: 'Cinder Bolt', school: 'pyro', el: FIRE, cast: 'quick', cost: 12, cd: 0.55, range: 18, shape: { kind: 'lane', len: 18, w: 1.2 }, tags: ['burn'],
    desc: 'Hurl a bolt of fire from the off hand. Quick, cheap, sets foes alight. Weave it between sword swings.' },
  lash: { name: 'Flame Lash', school: 'pyro', el: FIRE, cast: 'quick', cost: 18, cd: 3, range: 5.5, shape: { kind: 'cone', r: 5.5, arc: 2.6 }, tags: ['burn', 'area'],
    desc: 'A whip of fire cracked across everything in front of you. Wide, close, knocks foes back.' },
  breath: { name: 'Furnace Breath', school: 'pyro', el: FIRE, cast: 'channel', cost: 8, drain: 16, cd: 4, range: 6, shape: { kind: 'cone', r: 6, arc: 0.9 }, tags: ['burn', 'area'],
    desc: 'Hold to pour a stream of flame from the palm. Turn to sweep it. Drains Essence while held.' },
  sun: { name: 'Fallen Sun', school: 'pyro', el: FIRE, cast: 'charge', cost: 45, cd: 14, range: 16, shape: { kind: 'circle', r: 5, at: 12 }, tags: ['burn', 'area', 'supernova'],
    desc: 'Hold to gather a small sun overhead, release to drop it. A huge blast that scorches the ground. Inside a Lodestar Well it goes SUPERNOVA.' },
  pyre: { name: 'Pyre Bloom', school: 'pyro', el: FIRE, cast: 'quick', cost: 30, cd: 9, range: 5.5, shape: { kind: 'circle', r: 5.5, at: 0 }, tags: ['burn', 'area', 'wildfire'],
    desc: 'Slam the palm down: fire erupts in a ring around you. Rooted foes catch as WILDFIRE.' },
  kindle: { name: 'Kindle Blood', school: 'pyro', el: FIRE, cast: 'self', cost: 25, cd: 20, range: 0, shape: { kind: 'circle', r: 1.4, at: 0 }, tags: ['buff'],
    desc: 'Set your own blood alight for 12 s: sword hits burn and hit harder, and Essence flows back twice as fast.' },
  // --- Frost ---
  shards: { name: 'Rime Shards', school: 'frost', el: FROST, cast: 'quick', cost: 14, cd: 0.9, range: 16, shape: { kind: 'lane', len: 16, w: 2.4 }, tags: ['chill'],
    desc: 'Three piercing icicles in a narrow fan. Each one chills; three chills freeze.' },
  spire: { name: 'Glacier Spire', school: 'frost', el: FROST, cast: 'quick', cost: 28, cd: 6, range: 12, shape: { kind: 'circle', r: 2.6, at: 9 }, tags: ['chill', 'area'],
    desc: 'A pillar of ice bursts up under the target. Strike it (sword, arrow, spell) and it shatters, freezing everything around.' },
  mist: { name: 'Hoarfrost Breath', school: 'frost', el: FROST, cast: 'channel', cost: 6, drain: 13, cd: 5, range: 5.5, shape: { kind: 'cone', r: 5.5, arc: 1.1 }, tags: ['chill', 'area'],
    desc: 'Hold to breathe freezing mist. Foes in it slow, then freeze solid. Soaked foes freeze at once.' },
  hold: { name: "Winter's Hold", school: 'frost', el: FROST, cast: 'quick', cost: 24, cd: 8, range: 12, shape: { kind: 'circle', r: 1.2, at: 9 }, tags: ['freeze'],
    desc: 'Encase one foe in ice for 4 s. Shatter it with a heavy blow.' },
  ward: { name: 'Rime Ward', school: 'frost', el: FROST, cast: 'self', cost: 22, cd: 12, range: 0, shape: { kind: 'circle', r: 1.6, at: 0 }, tags: ['ward'],
    desc: 'A shell of ice for 4 s: it stops every blow and turns shots back. When it breaks it bursts, chilling everything near.' },
  // --- Gravity ---
  well: { name: 'Lodestar Well', school: 'grav', el: null, cast: 'quick', cost: 30, cd: 10, range: 12, shape: { kind: 'circle', r: 4.5, at: 8 }, tags: ['pull', 'suspend', 'supernova'],
    desc: 'A point of crushing gravity: it drags foes in and hangs the light ones in the air. Drop a Fallen Sun into it.' },
  lift: { name: 'Skyhold', school: 'grav', el: null, cast: 'quick', cost: 20, cd: 6, range: 10, shape: { kind: 'circle', r: 3.2, at: 6 }, tags: ['suspend'],
    desc: 'Lift small and medium foes and hang them helpless in the air for 4 s. Shoot them there: SKEWER.' },
  down: { name: 'Downfall', school: 'grav', el: null, cast: 'quick', cost: 18, cd: 5, range: 12, shape: { kind: 'circle', r: 12, at: 0 }, tags: ['slam', 'downfall'],
    desc: 'Close the fist: everything hanging or flying near you is slammed into the ground. The higher it was, the harder it lands.' },
  orbit: { name: 'Orbit Stones', school: 'grav', el: null, cast: 'self', cost: 26, cd: 10, range: 12, shape: { kind: 'circle', r: 1.6, at: 0 }, tags: ['proj'],
    desc: 'Five stones rise and circle you, striking anything that comes close, then fly at the nearest foes one by one.' },
  // --- Wild ---
  grasp: { name: 'Bramble Grasp', school: 'wild', el: null, cast: 'quick', cost: 22, cd: 8, range: 12, shape: { kind: 'circle', r: 3.5, at: 8 }, tags: ['root'],
    desc: 'Roots burst from the ground and hold every foe in reach for 4 s (big foes only a moment). Then hit them all at once.' },
  thorns: { name: 'Thorn Eruption', school: 'wild', el: SPORE, cast: 'quick', cost: 20, cd: 5, range: 12, shape: { kind: 'lane', len: 12, w: 2.2 }, tags: ['launch', 'poison'],
    desc: 'A line of thorns tears up out of the earth, throwing foes into the air and poisoning them.' },
  bloom: { name: 'Spore Bloom', school: 'wild', el: SPORE, cast: 'quick', cost: 18, cd: 7, range: 10, shape: { kind: 'circle', r: 3.2, at: 7 }, tags: ['poison', 'soak'],
    desc: 'A wet, choking cloud of spores. Foes in it are poisoned and soaked (frost freezes them at once, lightning conducts).' },
  // --- Storm ---
  spear: { name: 'Sun Spear', school: 'storm', el: GLOW, cast: 'quick', cost: 16, cd: 1.2, range: 22, shape: { kind: 'lane', len: 22, w: 1.2 }, tags: ['lit', 'stun'],
    desc: 'Throw a spear of light that pierces a line of foes. Foes already lit are stunned.' },
  arc: { name: 'Arc Chain', school: 'storm', el: GLOW, cast: 'quick', cost: 20, cd: 3, range: 10, shape: { kind: 'circle', r: 1.2, at: 8 }, tags: ['chain', 'conduct'],
    desc: 'Lightning leaps from foe to foe, up to five. Soaked or frozen foes CONDUCT: more damage and a longer reach.' },
  mend: { name: 'Mending Light', school: 'storm', el: GLOW, cast: 'self', cost: 30, cd: 15, range: 0, shape: { kind: 'circle', r: 1.4, at: 0 }, tags: ['heal'],
    desc: 'Warm light knits you back together: 36 health over 5 s.' },
};
export const SPELL_ORDER = ['cinder', 'lash', 'breath', 'sun', 'pyre', 'kindle', 'shards', 'spire', 'mist', 'hold', 'ward', 'well', 'lift', 'down', 'orbit', 'grasp', 'thorns', 'bloom', 'spear', 'arc', 'mend'];
export const DEFAULT_SPELLS = ['cinder', 'spire', 'grasp', 'lift'];

// ---------------------------------------------------------------- Essence
// spend → a short pause → regen. Kindle Blood doubles the regen.
export const ESS = { max: 100, regen: 6, delay: 1.5, hitGain: 4 };
export function createEssence(o = {}) {
  const C = { ...ESS, ...o };
  let val = C.max, wait = 0, boost = 1;
  return {
    get val() { return val; }, get max() { return C.max; }, get frac() { return val / C.max; },
    can(n) { return val >= n - 1e-6; },
    spend(n) { if (val < n - 1e-6) return false; val -= n; wait = C.delay; return true; },
    drain(n) { val = Math.max(0, val - n); wait = C.delay; return val > 0; },   // channels: keeps going until empty
    gain(n) { val = Math.min(C.max, val + n); },
    set boost(k) { boost = k; },
    fill() { val = C.max; wait = 0; },
    step(dt) { if (wait > 0) { wait = Math.max(0, wait - dt); return; } val = Math.min(C.max, val + C.regen * boost * dt); },
  };
}

// ---------------------------------------------------------------- combos
// A hit meets a target's statuses. h: { spell, area, el, arrow, proj, slam, height }. Returns { id, name, mul, col } or null.
export const COMBOS = {
  skewer: { name: 'SKEWER', col: '#ffe9b0' },        // a shot into a foe hanging in the air
  downfall: { name: 'DOWNFALL', col: '#c9a8ff' },    // a gravity slam on a hanging foe (scales with height)
  wildfire: { name: 'WILDFIRE', col: '#ff9a4a' },    // fire over a foe held by roots: spreads to rooted neighbours
  caught: { name: 'CAUGHT', col: '#c8955a' },        // any area hit on a rooted foe
  conduct: { name: 'CONDUCT', col: '#fff2a0' },      // lightning on a soaked or frozen foe
  supernova: { name: 'SUPERNOVA', col: '#ffd27a' },  // a Fallen Sun inside a Lodestar Well (handled by the spells)
  shatterfall: { name: 'SHATTERFALL', col: '#bfeaff' }, // a frozen foe dropped from the air (handled by the enemies)
};
export function comboFor(st, h) {
  if (!st || !h) return null;
  const C = (id, mul) => ({ id, mul, ...COMBOS[id] });
  if (st.susp > 0 && (h.arrow || h.proj)) return C('skewer', 2);
  if (st.susp > 0 && h.slam) return C('downfall', 1 + 0.35 * Math.max(0, h.height || 0));
  if (st.root > 0 && h.area && h.el === FIRE) return C('wildfire', 1.5);
  if (st.root > 0 && (h.area || h.slam)) return C('caught', 1.3);
  if ((st.soak > 0 || st.frozen > 0) && h.el === GLOW && h.spell) return C('conduct', 1.5);
  return null;
}

// fall damage for a foe dropped from height (Downfall, or a suspension ending)
export const fallDamage = h => (h < 1 ? 0 : Math.round(6 + h * 7));
