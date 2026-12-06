// Element rules (pure logic, Node-testable). Statuses live on a target; applying an element either adds a
// status or, if it meets an opposing one, triggers a reaction. Physical hits shatter frozen targets.
//   Ember  + chilled/frozen → STEAM      Frost + burning → STEAM
//   Ember  + poisoned       → TOXIC BLAST Spore + burning → TOXIC BLAST
//   Ember  + lit            → FLARE       Glow  + burning → FLARE
//   any physical hit on a frozen target   → SHATTER
//   3 Frost stacks → FROZEN (can't act)
//   Frost on a SOAKED target freezes it at once
// Control statuses (spells): ROOTED (can't move, can still strike), SUSPENDED (hangs in the air, can't act), SOAKED (wet)
export const FIRE = 0, FROST = 1, SPORE = 2, GLOW = 3;

export const REACTIONS = {
  steam: { name: 'STEAM', r: 2.0, dmg: 26, knock: 6, col: '#eaf6ff' },
  toxic: { name: 'TOXIC BLAST', r: 2.6, dmg: 44, knock: 8, col: '#b6f26b' },
  shatter: { name: 'SHATTER', r: 1.4, dmg: 24, knock: 5, col: '#bfeaff' },
  flare: { name: 'FLARE', r: 3.0, dmg: 16, knock: 3, stun: 1.8, col: '#ffe98a' },
  freeze: { name: 'FROZEN', r: 0, dmg: 0, knock: 0, col: '#9fdcff' },
};

export const newStatus = () => ({ burn: 0, chill: 0, chillT: 0, frozen: 0, poison: 0, pstack: 0, lit: 0, stun: 0, dotT: 0.5, root: 0, susp: 0, suspH: 0, soak: 0 });

// Returns the reaction name (or null). Mutates the status.
export function applyElement(st, el) {
  if (el === FIRE) {
    if (st.frozen > 0 || st.chill > 0) { st.frozen = 0; st.chill = 0; st.chillT = 0; return 'steam'; }
    if (st.poison > 0) { st.poison = 0; st.pstack = 0; return 'toxic'; }
    if (st.lit > 0) { st.lit = 0; return 'flare'; }
    if (st.soak > 0) { st.soak = Math.max(0, st.soak - 2); return null; }   // wet things don't catch: the fire only dries them
    st.burn = 3.5; return null;
  }
  if (el === FROST) {
    if (st.burn > 0) { st.burn = 0; return 'steam'; }
    if (st.soak > 0 && !(st.frozen > 0)) { st.soak = 0; st.chill = 0; st.frozen = 2.8; return 'freeze'; }   // wet things freeze at once
    if (st.frozen > 0) { st.frozen = Math.max(st.frozen, 2.5); return null; }
    st.chill = Math.min(3, st.chill + 1); st.chillT = 3.5;
    if (st.chill >= 3) { st.chill = 0; st.frozen = 2.8; return 'freeze'; }
    return null;
  }
  if (el === SPORE) {
    if (st.burn > 0) { st.burn = 0; return 'toxic'; }
    st.poison = 5; st.pstack = Math.min(3, st.pstack + 1); return null;
  }
  if (el === GLOW) {
    if (st.burn > 0) { st.burn = 0; return 'flare'; }
    st.lit = 4.5; return null;
  }
  return null;
}

export function physicalHit(st) { if (st.frozen > 0) { st.frozen = 0; return 'shatter'; } return null; }

// Advance timers. Returns damage-over-time dealt this step (applied every 0.5 s).
export function tickStatus(st, dt) {
  st.burn = Math.max(0, st.burn - dt); st.poison = Math.max(0, st.poison - dt); st.lit = Math.max(0, st.lit - dt);
  st.frozen = Math.max(0, st.frozen - dt); st.stun = Math.max(0, st.stun - dt);
  st.root = Math.max(0, (st.root || 0) - dt); st.susp = Math.max(0, (st.susp || 0) - dt); st.soak = Math.max(0, (st.soak || 0) - dt);
  st.chillT = Math.max(0, st.chillT - dt); if (st.chillT <= 0) st.chill = 0;
  if (st.poison <= 0) st.pstack = 0;
  st.dotT -= dt; let dmg = 0;
  if (st.dotT <= 0) { st.dotT += 0.5; if (st.burn > 0) dmg += 4; if (st.pstack > 0) dmg += 2 * st.pstack; }
  return dmg;
}

// How much the status slows / stops movement and actions.
export const moveMul = st => (st.frozen > 0 || st.stun > 0 || st.root > 0 || st.susp > 0 ? 0 : st.chill > 0 ? 1 - 0.18 * st.chill : 1);
export const canAct = st => !(st.frozen > 0 || st.stun > 0 || st.susp > 0);   // rooted foes can still strike what is in reach

// control statuses (spells). Heavy foes and bosses can't be lifted; roots hold bosses only briefly.
export function root(st, t, big = false) { st.root = Math.max(st.root || 0, big ? Math.min(t, 1) : t); }
export function suspend(st, t, h = 2.2, big = false) { if (big) return false; st.susp = Math.max(st.susp || 0, t); st.suspH = h; st.root = 0; return true; }
export function soak(st, t = 6) { st.soak = Math.max(st.soak || 0, t); if (st.burn > 0) st.burn = 0; }
