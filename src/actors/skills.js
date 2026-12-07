// Weapon skills: eight original sword techniques, four equipped slots. A skill is a short timeline (tick) that poses
// the Knight, moves him, deals damage through the player's target list and fires the VFX library (vfx.js). Skills take
// the colour and element of the current element (Ember / Frost / Spore / Glow) and spread it at their impact.
// Cooldowns tick down on their own; landed sword hits shave a little off them.
import * as THREE from 'three';
import { mkPose, ELEM } from './knight.js';
import { sfx } from '../core/audio.js';
import { angDiff, lerp } from '../core/util.js';
import { SPELLS, SPELL_ORDER, DEFAULT_SPELLS, SCHOOLS, createEssence } from '../logic/spells.js';
import { normLoadout, assign } from '../logic/loadout.js';
import { createSpellRuns } from './spells.js';
import { solvePitch } from './archery.js';
import { root as rootSt, suspend } from '../logic/elements.js';

const pz = mkPose, rnd = (a, b) => a + Math.random() * (b - a);
// pose sets: coil (anticipation) → hit (strike end) → follow (overshoot). Keys as in knight.js POSES.
const PS = {
  quake: { coil: pz({ ty: -0.2, tp: -0.4, hy: 0.06, lf: -0.7, lfk: 1.1, lb: -0.2, lbk: 1.2, ax: -3.1, ay: 0.2, ae: -1.0, ox: -2.9, oy: -0.3, oz: 0.15 }),
    hit: pz({ ty: 0.05, tp: 0.75, hy: -0.42, lf: -1.25, lfk: 1.45, lb: 0.75, lbk: 0.95, ax: -0.3, ay: 0.06, ae: -0.04, ox: -0.45, oy: -0.15, oz: 0.25 }),
    follow: pz({ ty: 0.05, tp: 0.8, hy: -0.45, lf: -1.25, lfk: 1.5, lb: 0.75, lbk: 1.0, ax: -0.22, ay: 0.06, ae: -0.06, ox: -0.4, oy: -0.15, oz: 0.25 }) },
  wave: { coil: pz({ ty: -1.3, tp: 0.15, hy: -0.16, lf: -0.6, lfk: 0.7, lb: 0.55, lbk: 0.4, ax: -1.2, ay: -2.0, ae: -0.9, ox: -0.9, oy: 0.8, oz: 0.6 }),
    hit: pz({ ty: 1.1, tp: 0.25, hy: -0.2, lf: -0.95, lfk: 0.8, lb: 0.65, lbk: 0.35, ax: -1.55, ay: 1.5, ae: -0.04, ox: -0.3, oy: -0.8, oz: 0.9 }),
    follow: pz({ ty: 1.3, tp: 0.2, hy: -0.18, lf: -0.9, lfk: 0.75, lb: 0.6, lbk: 0.35, ax: -1.4, ay: 1.85, ae: -0.4, ox: -0.25, oy: -0.85, oz: 0.9 }) },
  spin: { coil: pz({ ty: -1.4, tp: 0.2, hy: -0.22, lf: -0.6, lfk: 0.8, lb: 0.6, lbk: 0.5, ax: -1.45, ay: -1.9, ae: -0.6, ox: -1.3, oy: 0.95, oz: 0.6 }),
    hit: pz({ ty: 0.1, tp: 0.15, hy: -0.2, lf: -0.5, lfk: 0.6, lb: 0.5, lbk: 0.45, ax: -1.55, ay: 0.2, ae: -0.03, ox: -1.5, oy: -0.9, oz: 0.7 }),
    follow: pz({ ty: 0.5, tp: 0.1, hy: -0.14, lf: -0.45, lfk: 0.5, lb: 0.45, lbk: 0.35, ax: -1.45, ay: 0.9, ae: -0.3, ox: -1.2, oy: -0.9, oz: 0.6 }) },
  // Cyclone Waltz: one turn = lag (hips have turned, shoulders and blade trail behind) ↔ lead (the blade whips past)
  spinT: { coil: pz({ ty: -0.55, tp: 0.24, hy: -0.22, lf: -0.7, lfk: 0.9, lb: 0.6, lbk: 0.6, ax: -1.5, ay: -1.2, ae: -0.3, ox: -1.3, oy: 0.95, oz: 0.8 }),
    hit: pz({ ty: 0.6, tp: 0.1, hy: -0.08, lf: -0.25, lfk: 0.4, lb: 0.3, lbk: 0.75, ax: -1.6, ay: 0.6, ae: -0.04, ox: -1.45, oy: -0.95, oz: 0.85 }),
    follow: pz({ ty: 0.6, tp: 0.1, hy: -0.08, lf: -0.25, lfk: 0.4, lb: 0.3, lbk: 0.75, ax: -1.6, ay: 0.6, ae: -0.04, ox: -1.45, oy: -0.95, oz: 0.85 }) },
  // …and its finisher: spin up into the air with the blade overhead, then cleave straight down
  spinFin: { coil: pz({ ty: -0.25, tp: -0.4, hy: 0.04, lf: -0.6, lfk: 1.1, lb: 0.05, lbk: 1.15, ax: -3.05, ay: 0.25, ae: -0.95, ox: -2.85, oy: -0.3, oz: 0.2 }),
    hit: pz({ ty: 0.1, tp: 0.72, hy: -0.42, lf: -1.2, lfk: 1.45, lb: 0.72, lbk: 0.95, ax: -0.32, ay: 0.08, ae: -0.04, ox: -0.5, oy: -0.15, oz: 0.3 }),
    follow: pz({ ty: 0.1, tp: 0.78, hy: -0.45, lf: -1.2, lfk: 1.5, lb: 0.72, lbk: 1.0, ax: -0.25, ay: 0.08, ae: -0.06, ox: -0.45, oy: -0.15, oz: 0.3 }) },
  // a low crouch before a leap (weight sinks before it explodes upward)
  crouch: { coil: pz({ ty: -0.25, tp: 0.45, hy: -0.3, lf: -0.85, lfk: 1.35, lb: 0.35, lbk: 1.25, ax: -0.9, ay: -0.6, ae: -1.3, ox: -0.7, oy: 0.4, oz: 0.4 }),
    hit: pz({ ty: -0.25, tp: 0.45, hy: -0.3, lf: -0.85, lfk: 1.35, lb: 0.35, lbk: 1.25, ax: -0.9, ay: -0.6, ae: -1.3, ox: -0.7, oy: 0.4, oz: 0.4 }),
    follow: pz({ ty: -0.25, tp: 0.45, hy: -0.3, lf: -0.85, lfk: 1.35, lb: 0.35, lbk: 1.25, ax: -0.9, ay: -0.6, ae: -1.3, ox: -0.7, oy: 0.4, oz: 0.4 }) },
  fang: { coil: pz({ ty: -0.5, tp: 0.45, hy: -0.32, lf: -1.0, lfk: 1.3, lb: 0.6, lbk: 0.9, ax: 0.55, ay: -0.5, ae: -0.25, ox: -0.8, oy: 0.4, oz: 0.5 }),
    hit: pz({ ty: 0.2, tp: -0.3, hy: 0.04, lf: -0.25, lfk: 0.15, lb: 0.15, lbk: 0.35, ax: -3.0, ay: 0.15, ae: -0.1, ox: -0.4, oy: -0.3, oz: 0.7 }),
    follow: pz({ ty: 0.25, tp: -0.35, hy: 0.04, lf: -0.6, lfk: 1.0, lb: 0.1, lbk: 1.2, ax: -3.2, ay: 0.15, ae: -0.3, ox: -0.5, oy: -0.3, oz: 0.7 }) },
  lunge: { coil: pz({ ty: -0.9, tp: 0.25, hy: -0.28, lf: -0.95, lfk: 1.05, lb: 0.75, lbk: 0.45, ax: -1.05, ay: -0.95, ae: -1.7, ox: -1.1, oy: 0.6, oz: 0.5 }),
    hit: pz({ ty: 0.45, tp: 0.4, hy: -0.32, lf: -1.15, lfk: 0.85, lb: 0.95, lbk: 0.15, ax: -1.6, ay: 0.25, ae: -0.02, ox: 0.5, oy: 0.4, oz: 0.9 }),
    follow: pz({ ty: 0.5, tp: 0.35, hy: -0.3, lf: -1.1, lfk: 0.9, lb: 0.9, lbk: 0.2, ax: -1.55, ay: 0.3, ae: -0.1, ox: 0.45, oy: 0.4, oz: 0.9 }) },
  fin: { coil: pz({ ty: -0.9, tp: 0.2, hy: -0.25, lf: -0.8, lfk: 0.9, lb: 0.6, lbk: 0.4, ax: -1.1, ay: -1.6, ae: -1.3, ox: -0.9, oy: 0.7, oz: 0.5 }),
    hit: pz({ ty: 0.9, tp: 0.3, hy: -0.3, lf: -0.9, lfk: 1.0, lb: 0.7, lbk: 0.35, ax: -0.9, ay: 1.4, ae: -0.05, ox: 0.2, oy: -0.4, oz: 0.6 }),
    follow: pz({ ty: 0.95, tp: 0.32, hy: -0.32, lf: -0.9, lfk: 1.05, lb: 0.7, lbk: 0.4, ax: -0.75, ay: 1.5, ae: -0.1, ox: 0.2, oy: -0.4, oz: 0.6 }) },
  brand: { coil: pz({ ty: 0, tp: -0.3, hy: 0.02, lf: -0.3, lfk: 0.25, lb: 0.2, lbk: 0.2, ax: -3.1, ay: 0.1, ae: -0.15, ox: -3.0, oy: -0.1, oz: 0.1 }),
    hit: pz({ ty: 0, tp: 0.6, hy: -0.5, lf: -1.35, lfk: 1.65, lb: 0.25, lbk: 1.65, ax: -0.55, ay: 0.05, ae: -0.05, ox: -0.6, oy: -0.1, oz: 0.2 }),
    follow: pz({ ty: 0, tp: 0.62, hy: -0.52, lf: -1.35, lfk: 1.7, lb: 0.25, lbk: 1.7, ax: -0.5, ay: 0.05, ae: -0.08, ox: -0.55, oy: -0.1, oz: 0.2 }) },
  // Sunder: both hands high behind the head, leaning back (a long, readable wind-up) → a full-body chop into the ground
  sunder: { coil: pz({ ty: -0.15, tp: -0.45, hy: 0.04, lf: -0.55, lfk: 0.6, lb: 0.5, lbk: 0.55, ax: -3.25, ay: 0.15, ae: -1.25, ox: -3.15, oy: -0.25, oz: 0.05 }),
    hit: pz({ ty: 0.1, tp: 0.9, hy: -0.5, lf: -1.35, lfk: 1.5, lb: 0.8, lbk: 1.0, ax: -0.15, ay: 0.08, ae: -0.02, ox: -0.25, oy: -0.2, oz: 0.15 }),
    follow: pz({ ty: 0.1, tp: 0.95, hy: -0.52, lf: -1.35, lfk: 1.55, lb: 0.8, lbk: 1.05, ax: -0.1, ay: 0.08, ae: -0.04, ox: -0.2, oy: -0.2, oz: 0.15 }) },
  // Gale Step: a low draw with the blade back → the cut out the far side, blade flung wide
  gale: { coil: pz({ ty: -0.75, tp: 0.4, hy: -0.32, lf: -0.95, lfk: 1.2, lb: 0.7, lbk: 0.7, ax: -0.55, ay: -1.25, ae: -1.35, ox: -1.2, oy: 0.55, oz: 0.45 }),
    hit: pz({ ty: 0.95, tp: 0.35, hy: -0.3, lf: -1.0, lfk: 0.95, lb: 0.85, lbk: 0.3, ax: -1.45, ay: 1.75, ae: -0.04, ox: -0.5, oy: -0.4, oz: 0.8 }),
    follow: pz({ ty: 1.05, tp: 0.3, hy: -0.28, lf: -1.0, lfk: 1.0, lb: 0.8, lbk: 0.35, ax: -1.35, ay: 1.9, ae: -0.2, ox: -0.45, oy: -0.4, oz: 0.8 }) },
  // shield up: shield forearm raised across the front, the blade drawn back behind it (hit = the parry punch)
  shield: { coil: pz({ ty: -0.3, tp: 0.15, hy: -0.18, lf: -0.5, lfk: 0.6, lb: 0.4, lbk: 0.4, ax: -1.0, ay: 0.25, ae: -1.6, ox: -1.25, oy: -0.55, oz: 0.15, oe: -1.55 }),
    hit: pz({ ty: -0.55, tp: 0.2, hy: -0.2, lf: -0.6, lfk: 0.65, lb: 0.45, lbk: 0.4, ax: -1.0, ay: 0.3, ae: -1.6, ox: -1.5, oy: -0.25, oz: 0.1, oe: -0.75 }),
    follow: pz({ ty: -0.3, tp: 0.15, hy: -0.18, lf: -0.5, lfk: 0.6, lb: 0.4, lbk: 0.4, ax: -1.0, ay: 0.25, ae: -1.6, ox: -1.25, oy: -0.55, oz: 0.15, oe: -1.55 }) },
  // crossed blades (dual wield): both blades up and crossed in front of the chest
  cross: { coil: pz({ ty: -0.1, tp: 0.12, hy: -0.16, lf: -0.45, lfk: 0.55, lb: 0.35, lbk: 0.35, ax: -1.3, ay: 0.75, ae: -1.5, ox: -1.3, oy: -0.75, oz: 0.1, oe: -1.5 }),
    hit: pz({ ty: -0.15, tp: 0.16, hy: -0.2, lf: -0.5, lfk: 0.6, lb: 0.4, lbk: 0.4, ax: -1.45, ay: 0.55, ae: -1.2, ox: -1.45, oy: -0.55, oz: 0.1, oe: -1.2 }),
    follow: pz({ ty: -0.1, tp: 0.12, hy: -0.16, lf: -0.45, lfk: 0.55, lb: 0.35, lbk: 0.35, ax: -1.3, ay: 0.75, ae: -1.5, ox: -1.3, oy: -0.75, oz: 0.1, oe: -1.5 }) },
  guard: { coil: pz({ ty: -0.35, tp: 0.12, hy: -0.16, lf: -0.45, lfk: 0.55, lb: 0.35, lbk: 0.35, ax: -1.35, ay: 0.55, ae: -1.45, ox: -1.25, oy: -0.7, oz: 0.3 }),
    hit: pz({ ty: -0.4, tp: 0.15, hy: -0.2, lf: -0.5, lfk: 0.6, lb: 0.4, lbk: 0.4, ax: -1.4, ay: 0.6, ae: -1.5, ox: -1.3, oy: -0.75, oz: 0.3 }),
    follow: pz({ ty: -0.4, tp: 0.15, hy: -0.2, lf: -0.5, lfk: 0.6, lb: 0.4, lbk: 0.4, ax: -1.4, ay: 0.6, ae: -1.5, ox: -1.3, oy: -0.75, oz: 0.3 }) },
};

// shape: how the touch aim indicator draws it (circle at `at` metres ahead / lane / cone); range: auto-aim reach
export { PS };
export const SKILLS = {
  quake: { name: 'Earthsplitter', cd: 9, desc: 'Leap and drive the blade into the ground: a shockwave, and a ring of stone bursts out of the earth.', shape: { kind: 'circle', r: 7, at: 1.5 }, range: 4 },
  wave: { name: 'Crescent Rend', cd: 5, desc: 'A wide cut that throws a crescent of force forward. It pierces everything in its path.', shape: { kind: 'lane', len: 17, w: 4.4 }, range: 14 },
  spin: { name: 'Cyclone Waltz', cd: 8, desc: 'Two whirling turns that drag foes in, then a leaping spin into a downward cleave. Steer while spinning.', shape: { kind: 'circle', r: 4.4, at: 1.2 }, range: 4 },
  fang: { name: 'Rising Fang', cd: 6, desc: 'A rising slash that launches foes into the air and carries you up after them.', shape: { kind: 'cone', r: 3.4, arc: 2.3 }, range: 3.5 },
  lunge: { name: 'Meteor Lunge', cd: 6, desc: 'A blinding thrust straight through a line of foes. The cuts open a moment later.', shape: { kind: 'lane', len: 8.6, w: 2.8 }, range: 9 },
  cuts: { name: 'Thousand Cuts', cd: 12, desc: 'A storm of blade cuts fills the space ahead, then every one of them bursts at once.', shape: { kind: 'circle', r: 2.8, at: 3.2 }, range: 7.5 },
  brand: { name: 'Storm Brand', cd: 11, desc: 'Plant the blade in a rune circle. Bolts of your element strike the five nearest foes.', shape: { kind: 'circle', r: 8.5, at: 0 }, range: 8 },
  vow: { name: 'Iron Vow', cd: 6, desc: 'A guard stance. Block a blow inside it and answer with a crushing counter.', shape: { kind: 'circle', r: 1.4, at: 0 }, range: 7 },
  leap: { name: 'Rampant Leap', cd: 7, desc: 'Bound high toward a foe and bring the blade down where you land: a cleave and a ring of force.', shape: { kind: 'circle', r: 3.4, at: 7 }, range: 9, tags: ['launch'] },
  gale: { name: 'Gale Step', cd: 4, desc: 'Vanish into a cut straight through a line of foes and out the far side. A moment later the wind of it throws them aside.', shape: { kind: 'lane', len: 8, w: 2.6 }, range: 8 },
  sunder: { name: 'Sunder', cd: 10, desc: 'A slow two-handed chop that nothing stops. It breaks guards and shells, stuns, and leaves foes SUNDERED: every hit on them bites deeper for 6 s.', shape: { kind: 'cone', r: 3.6, arc: 1.4 }, range: 3.6, tags: ['stun'] },
  rain: { name: 'Arrow Rain', cd: 9, bow: true, desc: 'Loose one arrow high; a storm of arrows of your element comes down over the target. Arrows into hanging foes SKEWER them.', shape: { kind: 'circle', r: 3.6, at: 10 }, range: 15, tags: ['area'] },
  tri: { name: 'Tri-Shot', cd: 3, bow: true, desc: 'Snap the bow up and loose three arrows in a spread.', shape: { kind: 'cone', r: 16, arc: 0.4 }, range: 16 },
  pin: { name: 'Pinning Shot', cd: 7, bow: true, desc: 'A heavy arrow that pins its target to the ground for 3 s (big foes a moment). Pinned foes count as rooted: set them alight for WILDFIRE.', shape: { kind: 'lane', len: 18, w: 1.2 }, range: 18, tags: ['root'] },
  hook: { name: 'Skyhook Shot', cd: 8, bow: true, desc: 'A barbed arrow that yanks a small or medium foe into the air and hangs it there for 3 s. Shoot it again to SKEWER it.', shape: { kind: 'lane', len: 18, w: 1.2 }, range: 18, tags: ['suspend'] },
};
export const SKILL_ORDER = ['quake', 'wave', 'spin', 'fang', 'lunge', 'cuts', 'brand', 'vow', 'leap', 'gale', 'sunder', 'rain', 'tri', 'pin', 'hook'];
export const DEFAULT_SLOTS = ['quake', 'wave', 'spin', 'lunge'];
// every castable thing (skills + spells) with its type, for the loadout, the wheel and the Grimoire panel
export const ABILITIES = {};
for (const id of SKILL_ORDER) ABILITIES[id] = { ...SKILLS[id], type: 'skill' };
for (const id of SPELL_ORDER) ABILITIES[id] = { ...SPELLS[id], type: 'spell' };
export const LOADOUT_DEFAULTS = { skills: DEFAULT_SLOTS, spells: DEFAULT_SPELLS };
const LS = 'tg.loadout', LS_OLD = 'tg.skills';
const NOHIT = new Set(), NOS = { t: [0, 0, 0], range: 0, arc: 0, dmg: 0, knock: 0, a: [0, 0], roll: 0, step: 0 };

export function createSkills(G, { P, targets }) {
  const { particles, world, knight } = G, V = G.vfx, FX = G.fx;
  const cd = {}; for (const k in ABILITIES) cd[k] = 0;
  let lo = load(), K = null; const ess = createEssence();
  function load() { let raw = null; try { raw = JSON.parse(localStorage.getItem(LS)) || JSON.parse(localStorage.getItem(LS_OLD)); } catch (_) {} return normLoadout(raw, ABILITIES, LOADOUT_DEFAULTS); }
  function save() { try { localStorage.setItem(LS, JSON.stringify(lo)); } catch (_) {} }
  // slot refs: 0–3 skill quick slots, 4–7 spell quick slots, 8–15 the wheel
  const refId = r => (r < 4 ? lo.skills[r] : r < 8 ? lo.spells[r - 4] : lo.wheel[r - 8]);

  /* ---------- helpers ---------- */
  const gy = (x, z) => world.heightAt(x, z);
  const once = (k, t) => { if (K.t >= t && !K.ev.has(k)) { K.ev.add(k); return true; } return false; };
  const fwd = d => [P.x + Math.sin(K.yaw) * d, P.z + Math.cos(K.yaw) * d];
  const drive = (s, damp = 25) => { K.vx = Math.sin(K.yaw) * s; K.vz = Math.cos(K.yaw) * s; K.damp = damp; };
  const steer = (dt, rate) => { if (P.moveIn) K.yaw += angDiff(P.mvYaw, K.yaw) * (1 - Math.exp(-rate * dt)); };
  const infuse = (el, x, z, r) => { if (G.elemental) G.elemental.areaElement(x, z, el, r); };
  const screen = (col, a, dur, ab) => G.screenFx && G.screenFx(col, a, dur, ab);
  // pose the Knight: coil (w) → strike (s) → hold → recover (r), from the time lt since this move began
  function anim(set, lt, w, s, hold, r, extra) {
    const ph = lt < w ? lt / w : lt < w + s ? 1 + (lt - w) / s : lt < w + s + hold ? 2 : 2 + Math.min(0.999, (lt - w - s - hold) / r);
    P.atk = { kind: 'skill', pose: set, ph, charge: 0, hit: NOHIT, S: NOS, mirror: !!(K && K.mirror), ...extra };   // mirror: a spell cast from a seal in the right hand
  }
  const bt = new THREE.Vector3();
  const tip = () => { if (knight.bladeTip) knight.bladeTip.getWorldPosition(bt); else bt.set(P.x, P.y + 1.2, P.z); return bt; };
  // streaks of the element converging on the blade while a skill winds up
  function gather(u, n = 2) {
    const p = tip();
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = (Math.random() - 0.5) * 2, r = 1 + Math.random() * 0.8, life = 0.2 + Math.random() * 0.1, ox = Math.cos(a) * r, oy = b * r * 0.6, oz = Math.sin(a) * r;
      V.streak(p.x + ox, p.y + oy, p.z + oz, -ox / life, -oy / life, -oz / life, { col: Math.random() < 0.6 ? K.col : '#ffffff', g: 0, drag: 0, life, w: 0.022 + u * 0.022, len: 0.04 }); }
  }
  function hitFx(t, col, n = 8) { const y = (t.y || 0) + Math.min(1.2, (t.h || 1.8) * 0.55); V.sparks(t.x, y, t.z, n, { cols: [col, '#ffffff'], s0: 4, s1: 11, up: 2, life: 0.4, w: 0.03 }); }
  // damage every target inside r of (x, z) once per tag (o.arc: only a sector in front; o.pull: knock toward the Knight;
  // o.launch: throw foes up; o.air: also reach flyers that a sword can't)
  function area(tag, x, z, r, dmg, knock, o = {}) {
    let set = K.hit.get(tag); if (!set) K.hit.set(tag, set = new Set()); let n = 0;
    for (const t of targets()) {
      if (set.has(t.ref) || (t.meleeOk === false && !o.air)) continue;
      const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz); if (d - t.r > r) continue;
      if (o.arc) { const ax = t.x - P.x, az = t.z - P.z; if (Math.abs(angDiff(Math.atan2(ax, az), K.yaw)) > o.arc / 2 + Math.atan2(t.r, Math.max(0.1, Math.hypot(ax, az)))) continue; }
      set.add(t.ref); n++;
      let kx = dx || Math.sin(K.yaw), kz = dz || Math.cos(K.yaw); if (o.pull) { kx = P.x - t.x; kz = P.z - t.z; }
      t.hit(dmg, kx, kz, knock, { melee: true, heavy: true, skill: K.id, launch: o.launch || 0, finisher: !!o.finisher, sunder: !!o.sunder });
      hitFx(t, K.col, o.sparks ?? 8); if (o.onHit) o.onHit(t);
    }
    return n;
  }
  const bigHit = n => { if (n) { sfx('hit', true); } return n; };
  // spells share these helpers (actors/spells.js)
  // spell seals (logic/gear.js spellK): the power and cost of the spell being cast, set at each cast
  let spellPow = 1, spellCost = 1, readySlot = 4;
  const sealK = A => (G.spellK ? G.spellK(A.school) : { power: 1, cost: 1 });
  const SW = createSpellRuns({ G, P, V, FX, particles, world, knight, targets, ess, pw: () => spellPow, costK: () => spellCost, get K() { return K; }, anim, once: (k, t) => once(k, t), drive: (s, d) => drive(s, d), infuse, screen, bigHit });

  /* ---------- the skills ---------- */
  const RUN = {
    // leap (or dive from the air), slam: shockwave, dust wall, a ring of erupting stone, glowing cracks, aftershock
    quake: {
      start() { if (P.air && P.h > 0.6) { K.airborne = true; K.fall = true; } },
      tick(dt) {
        // sink (C) → leap with the blade overhead, hanging at the top (T1) → slam (T2) → hold the impact → heavy rise
        const C = 0.16, T1 = C + 0.36, T2 = T1 + 0.09, HOLD = 0.3, REC = 0.55, END = T2 + HOLD + REC, LW = T1 - C;
        if (K.airborne) {   // in the air: a short stall, then a dive; the impact comes on landing
          if (P.air) { K.t = Math.min(K.t, LW - 0.01); P.vy = K.t < 0.16 ? Math.max(P.vy * 0.5, 1.5) : -30; anim(PS.quake, K.t, LW, 0.09, HOLD, REC, { charge: K.t / LW, glow: 1.4 }); drive(0); K.armor = true; return true; }
          K.airborne = false; K.t = T2; K.ev.add('up');
        }
        K.armor = K.t < T2 + HOLD; K.cancel = T2 + HOLD + 0.08;
        if (K.t < C) { anim(PS.crouch, K.t, C, 0.1, 0, 0.2, { charge: K.t / C, glow: 0.4 }); drive(0); K.lift = 0; gather(K.t / C * 0.5); }
        else if (K.t < T1) { const u = (K.t - C) / LW; K.lift = Math.sin(u * Math.PI / 2) * 1.2; drive(2.6); anim(PS.quake, K.t - C, LW, 0.09, HOLD, REC, { charge: u, glow: 0.5 + u }); gather(u); }
        else if (K.t < T2) { const u = (K.t - T1) / (T2 - T1); K.lift = 1.2 * (1 - u * u); drive(6); anim(PS.quake, K.t - C, LW, 0.09, HOLD, REC, { glow: 2.2, trail: true }); }
        else { K.lift = 0; drive(0); anim(PS.quake, K.t - C, LW, 0.09, HOLD, REC, { glow: Math.max(0, 2 - (K.t - T2) * 4) }); }
        if (once('up', C)) { sfx('draw'); particles.puff(P.x, P.y, P.z, 10, '#8a7c66', { s: 1.6 }); V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 1.8, dur: 0.3, col: '#e0d0b0', w: 0.15, a: 0.6 }); }
        if (once('hit', T2)) {
          const [ix, iz] = fwd(1.5), y = gy(ix, iz), col = K.col; K.ix = ix; K.iz = iz;
          G.hitstop(0.11); G.shake(0.9); G.slowmo(0.32, 0.45); screen(col, 0.2, 0.3, 0.012);
          V.ring(ix, y + 0.1, iz, { r: 7.5, dur: 0.55, col, w: 0.06, hot: 3 }); V.ring(ix, y + 0.08, iz, { r: 10, dur: 0.95, col: '#e8dcc0', w: 0.14, a: 0.5, delay: 0.05 });
          V.dome(ix, y, iz, { r: 3.4, dur: 0.38, col, a: 0.6 }); V.pillar(ix, y, iz, { r: 1.1, h: 8, dur: 0.45, col, a: 0.6 });
          V.dustWall(ix, y, iz, { r0: 1.2, r1: 8, h: 2.4, dur: 1.2 }); V.spikes(ix, iz, { n: 36, r0: 1.3, r1: 6.8, h: 1.6, wave: 0.34, life: 1.5, col });
          V.crack(ix, y, iz, { size: 8, col, dur: 4 });
          V.sparks(ix, y + 0.3, iz, 46, { cols: [col, '#ffffff', '#ffe2b8'], s0: 6, s1: 18, up: 5, g: 22, life: 0.7, w: 0.05, floor: y });
          particles.puff(ix, y, iz, 30, '#8a8478', { s: 4 }); particles.burst(ix, y + 0.1, iz, 26, ['#5e5040', '#7a6a52', '#9a8a6a'], { up: 6, upR: 5, s1: 5, g: 22, size: 0.11, l1: 0.7 });
          G.flash(ix, y + 1, iz, col, 6, 0.5); sfx('slam', 5); sfx('boom');
          bigHit(area('hit', ix, iz, 2.8, 46, 11, { launch: 7, air: true }) + area('hit', ix, iz, 7, 26, 9, { launch: 3.5 }));
          infuse(K.el, ix, iz, 3.5);
        }
        if (once('after', T2 + 0.5)) { const ix = K.ix, iz = K.iz; V.ring(ix, gy(ix, iz) + 0.08, iz, { r: 5.5, dur: 0.45, col: K.col, w: 0.1, a: 0.6 }); G.shake(0.25); sfx('rumble'); area('after', ix, iz, 5.5, 10, 3); }
        return K.t < END;
      } },

    // a wide cut that throws a piercing crescent forward; leaves a glowing gash in the ground
    wave: { tick(dt) {
      const W = 0.32, S = 0.09, HOLD = 0.14, REC = 0.48;
      K.cancel = W + S + HOLD + 0.06; K.armor = K.t < W + 0.1;
      anim(PS.wave, K.t, W, S, HOLD, REC, { charge: Math.min(1, K.t / W), glow: K.t < W ? 0.4 + K.t / W : 1.8, trail: K.t >= W && K.t < W + S + 0.05 });
      drive(K.t < W ? 0 : K.t < W + S ? 4 : 0);
      if (K.t < W) gather(K.t / W);
      if (once('go', W + 0.02)) {
        const yaw = K.yaw, dx = Math.sin(yaw), dz = Math.cos(yaw), sx = P.x + dx * 0.6, sz = P.z + dz * 0.6, y0 = P.y + 1.05, col = K.col, el = K.el, seen = new Set();
        FX.slash(P.x, P.y + 1.0, P.z, yaw, -1.6, 1.6, 0.5, 2.8, col, 0.18, 0);
        G.shake(0.25); sfx('wave'); screen(col, 0.12, 0.15, 0.004);
        V.ring(sx, y0, sz, { n: [dx, 0, dz], r: 2.2, dur: 0.3, col, w: 0.12, a: 0.8 });
        V.crescent(sx, y0, sz, yaw, { speed: 26, range: 17, R: 2.3, half: 1.15, th: 0.6, roll: 0.42, col, scar: true,
          onStep: (x, y, z, d, pd) => { for (const t of targets()) { if (seen.has(t.ref)) continue; const rx = t.x - sx, rz = t.z - sz, al = rx * dx + rz * dz, lat = Math.abs(rx * dz - rz * dx);
            if (al < pd - 0.8 - t.r || al > d + 0.6 + t.r || lat > 2.2 + t.r) continue; seen.add(t.ref);
            t.hit(30, dx, dz, 6, { melee: true, heavy: true, skill: 'wave' }); hitFx(t, col, 12); G.hitstop(0.03); G.shake(0.15); sfx('hit', true);
            V.ring(t.x, (t.y || 0) + 1, t.z, { n: [dx, 0, dz], r: 1.4, dur: 0.25, col, w: 0.15 }); } },
          onEnd: (x, y, z) => { particles.burst(x, y, z, 24, [col, '#ffffff'], { s1: 5, up: 1, g: 2, size: 0.09, l1: 0.6 }); V.ring(x, y, z, { n: [dx, 0, dz], r: 2.6, dur: 0.35, col, w: 0.1, a: 0.6 }); infuse(el, x, z, 1.6); } });
      }
      return K.t < W + S + HOLD + REC;
    } },

    // wind up, two whirling turns inside a cyclone (steerable, pulls foes in), then a leaping spin into a downward cleave.
    // Each turn pulses: it speeds up and slows down instead of spinning at a constant rate (that read as a spinning top).
    // The hips turn first and the shoulders and blade trail, then whip past. The body plants at the slow point of each
    // turn and rises through the fast part.
    spin: { tick(dt) {
      const W = 0.3, TT = [0.38, 0.32], T0 = W, T1 = W + TT[0], T2 = T1 + TT[1], FW = 0.24, FS = 0.08, HIT = T2 + FW + FS, HOLD = 0.26, REC = 0.5, END = HIT + HOLD + REC;
      K.armor = K.t < HIT + 0.1; K.cancel = HIT + 0.2;
      const ease = u => u - 0.6 * Math.sin(2 * Math.PI * u) / (2 * Math.PI);   // turn angle: slow → fast → slow
      if (K.t < W) {   // wind-up: sink and twist the blade far back, weight on the back leg (held for a beat)
        anim(PS.spin, K.t, W, 0.1, 0, REC, { charge: K.t / W, glow: 0.6 + K.t / W }); drive(0); gather(K.t / W, 2);
        if (once('w', 0)) { sfx('draw'); particles.puff(P.x, P.y, P.z, 6, '#8a8478', { s: 1.4 }); }
      } else if (K.t < T2) {
        const k = K.t < T1 ? 0 : 1, u = (K.t - (k ? T1 : T0)) / TT[k], pulse = Math.sin(Math.PI * u);
        const t = 0.5 - 0.5 * Math.cos(2 * Math.PI * u), s2 = 1 - Math.pow(1 - Math.min(0.999, t), 0.25);   // lag ↔ lead, as a strike phase
        P.atk = { kind: 'skill', pose: PS.spinT, ph: 1 + s2, charge: 0, hit: NOHIT, S: NOS, spin: (k + ease(u)) * Math.PI * 2, glow: 1.4 + pulse, trail: true };
        K.lift = 0.1 * pulse * pulse; steer(dt, 3.2); drive(1.4 + 3.4 * pulse);
        if (once('s' + k, k ? T1 : T0)) { FX.slash(P.x, P.y + 1.0, P.z, K.yaw, -0.6, Math.PI * 2, 0.6, 3.2, K.col, TT[k] * 0.95, 0); sfx('whoosh'); particles.puff(P.x, P.y, P.z, 5, '#8a8478', { s: 2 }); }
        if (once('p' + k, (k ? T1 : T0) + TT[k] * 0.5)) {   // the fast point of the turn: the cut that drags foes in
          V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 3.4, dur: 0.32, col: K.col, w: 0.12, a: 0.6 });
          if (area('p' + k, P.x, P.z, 3.2, 11, 2.2, { pull: true, sparks: 7 })) { G.hitstop(0.035); G.shake(0.18); sfx('hit', true); }
        }
        if (once('q' + k, (k ? T1 : T0) + TT[k] * 0.85) && area('q' + k, P.x, P.z, 2.6, 5, 1.2, { pull: true, sparks: 3 })) sfx('hit');
      } else {   // finisher: spin up and leave the ground with the blade overhead, then cleave down
        const lt = K.t - T2, u = Math.min(1, lt / FW);
        anim(PS.spinFin, lt, FW, FS, HOLD, REC, { glow: lt < FW + FS ? 2.2 : Math.max(0.4, 2 - (lt - FW - FS) * 3), trail: lt < FW + FS + 0.06, spin: lt < FW ? (2 + 1 - (1 - u) * (1 - u)) * Math.PI * 2 : 0 });
        K.lift = lt < FW ? 0.55 * Math.sin(u * Math.PI / 2) : lt < FW + FS ? 0.55 * (1 - ((lt - FW) / FS) ** 2) : 0;
        drive(lt < FW ? 2.5 : 0, lt < FW ? 25 : 14); if (lt < FW) gather(u, 2);
      }
      if (once('cyc', W)) V.cyclone({ follow: () => ({ x: P.x, y: P.y + 0.05, z: P.z }), r: 2.6, h: 2.4, dur: T2 - W + FW * 0.6, col: K.col });
      if (once('fin', HIT)) { const [ix, iz] = fwd(1.2), y = gy(ix, iz), col = K.col;
        V.ring(ix, y + 0.1, iz, { r: 6.2, dur: 0.5, col, w: 0.07, hot: 3 }); V.ring(ix, y + 0.08, iz, { r: 8, dur: 0.85, col: '#e8dcc0', w: 0.12, a: 0.45, delay: 0.04 });
        V.dome(ix, y, iz, { r: 2.9, dur: 0.32, col, a: 0.6 }); V.crack(ix, y, iz, { size: 5, col, dur: 3 }); V.dustWall(ix, y, iz, { r0: 1, r1: 5.5, h: 1.6, dur: 0.9 });
        V.sparks(ix, y + 0.3, iz, 36, { cols: [col, '#ffffff'], s0: 7, s1: 16, up: 4, g: 18, life: 0.55, w: 0.045, floor: y });
        particles.puff(ix, y, iz, 18, '#8a8478', { s: 3 });
        G.flash(ix, y + 1, iz, col, 5, 0.4); G.shake(0.7); G.hitstop(0.09); G.slowmo(0.3, 0.32); screen(col, 0.14, 0.2, 0.008); sfx('slam', 3); sfx('boom');
        bigHit(area('fin', ix, iz, 2.4, 30, 9, { launch: 6, air: true }) + area('fin2', P.x, P.z, 4.6, 16, 8, { launch: 2.5 })); infuse(K.el, ix, iz, 3); }
      return K.t < END;
    } },

    // crouch, then a rising slash that launches foes; the Knight rises after them (air slashes follow up)
    fang: { tick(dt) {
      const W = 0.3, S = 0.1;
      K.armor = K.t < W + S; K.fall = K.t >= W;
      anim(PS.fang, K.t, W, S, 0.05, 0.3, { charge: Math.min(1, K.t / W), glow: K.t < W ? 0.5 + K.t / W * 1.2 : 2, trail: K.t >= W });
      drive(K.t < W ? 0 : 2);
      if (K.t < W) { gather(K.t / W); if (Math.random() < 0.4) particles.puff(P.x + rnd(-0.6, 0.6), P.y, P.z + rnd(-0.6, 0.6), 1, '#9a8a70', { s: 0.8 }); }
      if (once('go', W)) {
        const [tx, tz] = fwd(1.3), y = gy(tx, tz);
        FX.slash(P.x, P.y + 0.2, P.z, K.yaw, -0.5, 2.0, 0.5, 3.4, K.col, 0.2, Math.PI / 2);
        V.pillar(tx, y, tz, { r: 0.8, h: 7, dur: 0.42, col: K.col, a: 0.6 }); V.ring(tx, y + 0.08, tz, { r: 3.2, dur: 0.35, col: K.col, w: 0.1 });
        V.sparks(tx, y + 0.5, tz, 30, { cols: [K.col, '#ffffff'], dir: [0, 1, 0], spread: 0.3, s0: 8, s1: 18, up: 2, g: 10, life: 0.55, w: 0.04 });
        G.shake(0.35); sfx('whoosh'); sfx('slam', 1);
        if (bigHit(area('go', P.x, P.z, 3.4, 28, 1.5, { arc: 2.3, launch: 10.5, air: true }))) { G.hitstop(0.06); screen(K.col, 0.15, 0.15, 0.006); }
        infuse(K.el, tx, tz, 2);
        P.air = true; P.vy = 10.2; P.airSlash = 0; P.airDash = false; P.jumped = true; P.airT = 0; P.jumpRun = 0; P.coyote = 0;
      }
      return K.t < W + S + 0.12;
    } },

    // charge, then a blinding thrust through a line of foes (i-frames, afterimages); the cuts open a beat later
    lunge: { tick(dt) {
      const W = 0.38, D = 0.16, END = W + D, REC = 0.5, HOLD = 0.16;
      K.armor = K.t < END + 0.1; K.cancel = END + 0.32;
      if (K.t < W) { anim(PS.lunge, K.t, W, D, HOLD, REC, { charge: K.t / W, glow: 0.4 + K.t / W * 1.4 }); drive(0); gather(K.t / W, 3);
        if (once('c', 0)) { sfx('draw'); V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 2, dur: W, col: K.col, w: 0.1, a: 0.5 }); } }
      else if (K.t < END) {
        anim(PS.lunge, K.t, W, D, HOLD, REC, { glow: 2.2, trail: true }); drive(52, 60); P.inv = Math.max(P.inv, 0.12);
        if ((K.ghostT = (K.ghostT || 0) - dt) <= 0) { K.ghostT = 0.028; knight.afterimage(); }
        const dx = Math.sin(K.yaw), dz = Math.cos(K.yaw);
        for (let i = 0; i < 3; i++) V.streak(P.x + rnd(-0.7, 0.7), P.y + rnd(0.2, 1.8), P.z + rnd(-0.7, 0.7), -dx * rnd(8, 16), 0, -dz * rnd(8, 16), { col: Math.random() < 0.5 ? K.col : '#ffffff', g: 0, drag: 4, life: 0.25, w: 0.03, len: 0.03 });
        if (K.scar) K.scar.setLen(Math.hypot(P.x - K.sx, P.z - K.sz));
      } else { anim(PS.lunge, K.t, W, D, HOLD, REC, { glow: 1 }); drive(0, 12); }
      if (K.t >= W && K.t < END + 0.04) {   // the line between last frame and this one
        const ax = K.px ?? P.x, az = K.pz ?? P.z, bx = P.x, bz = P.z, lx = bx - ax, lz = bz - az, L2 = lx * lx + lz * lz || 1e-6;
        let set = K.hit.get('lane'); if (!set) K.hit.set('lane', set = new Set());
        for (const t of targets()) { if (set.has(t.ref)) continue; const u = Math.max(0, Math.min(1, ((t.x - ax) * lx + (t.z - az) * lz) / L2)), qx = ax + lx * u, qz = az + lz * u;
          if (Math.hypot(t.x - qx, t.z - qz) > 1.4 + t.r) continue; set.add(t.ref);
          const side = Math.sign((t.x - ax) * lz - (t.z - az) * lx) || 1, nx = lz * side, nz = -lx * side;
          t.hit(34, nx || Math.sin(K.yaw), nz || Math.cos(K.yaw), 7, { melee: true, heavy: true, skill: 'lunge' }); hitFx(t, K.col, 10); G.hitstop(0.03); sfx('hit', true);
          K.hits.push({ t, x: t.x, y: (t.y || 0) + Math.min(1.1, (t.h || 1.8) * 0.5), z: t.z }); }
        K.px = bx; K.pz = bz;
      }
      if (once('go', W)) { const dx = Math.sin(K.yaw), dz = Math.cos(K.yaw); sfx('dash'); sfx('wave'); G.shake(0.3);
        V.ring(P.x + dx * 0.8, P.y + 1.1, P.z + dz * 0.8, { n: [dx, 0, dz], r: 2.2, dur: 0.3, col: K.col, w: 0.1, hot: 3 }); V.ring(P.x + dx * 1.5, P.y + 1.1, P.z + dz * 1.5, { n: [dx, 0, dz], r: 3.4, dur: 0.45, col: '#ffffff', w: 0.06, a: 0.5, delay: 0.05 });
        K.sx = P.x; K.sz = P.z; K.px = P.x; K.pz = P.z; K.hits = []; K.scar = V.scar(P.x, gy(P.x, P.z), P.z, K.yaw, { w: 1.2, col: K.col, dur: 2.4, glow: 2 }); particles.puff(P.x, P.y, P.z, 12, '#8a8478', { s: 2.5 }); }
      if (once('stop', END)) { const dx = Math.sin(K.yaw), dz = Math.cos(K.yaw); particles.puff(P.x, P.y, P.z, 14, '#8a8478', { s: 2.4 }); V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 2.6, dur: 0.35, col: K.col, w: 0.12, a: 0.7 });
        V.ring(P.x + dx, P.y + 1.1, P.z + dz, { n: [dx, 0, dz], r: 2.8, dur: 0.35, col: K.col, w: 0.08 }); infuse(K.el, P.x, P.z, 2); }
      if (once('cuts', END + 0.3)) {   // a beat after he stops, the cuts open
        const pts = K.hits.length ? K.hits : [0.3, 0.6, 0.9].map(f => ({ x: lerp(K.sx, P.x, f), y: P.y + 1.1, z: lerp(K.sz, P.z, f) }));
        for (const h of pts) { const a = rnd(0.5, 0.9); V.cut(h.x, h.y, h.z, [Math.sin(K.yaw + Math.PI / 2) * Math.cos(a), Math.sin(a), Math.cos(K.yaw + Math.PI / 2) * Math.cos(a)], { len: 2.6, col: K.col, delay: 0.02 });
          V.cut(h.x, h.y, h.z, [Math.sin(K.yaw + Math.PI / 2) * Math.cos(a), -Math.sin(a), Math.cos(K.yaw + Math.PI / 2) * Math.cos(a)], { len: 2.6, col: K.col, delay: 0.06 });
          V.sparks(h.x, h.y, h.z, 12, { cols: [K.col, '#ffffff'], s0: 5, s1: 12, life: 0.4, w: 0.03 });
          if (h.t && !h.t.ref.dead) { h.t.hit(12, Math.sin(K.yaw), Math.cos(K.yaw), 3, { melee: true, skill: 'lunge', finisher: true }); } }
        G.shake(0.3); sfx('shatter'); if (K.hits.length) G.hitstop(0.05);
      }
      return K.t < END + REC;
    } },

    // a storm of cuts in a sphere ahead (on the nearest foe), then all of them burst at once
    cuts: {
      start() {
        let best = null, bs = 1e9;
        for (const t of targets()) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d > SKILLS.cuts.range + t.r) continue; const off = Math.abs(angDiff(Math.atan2(dx, dz), K.yaw)); if (off > 0.9) continue; const sc = d + off * 3; if (sc < bs) { bs = sc; best = t; } }
        if (best) { K.cx = best.x; K.cz = best.z; K.cy = (best.y || 0) + Math.min(1.1, (best.h || 1.8) * 0.5); }
        else { [K.cx, K.cz] = fwd(3.2); K.cy = gy(K.cx, K.cz) + 1.1; }
      },
      tick(dt) {
        const W = 0.24, F = 0.8, FIN = W + F, BURST = FIN + 0.24, END = BURST + 0.34;
        K.armor = K.t < BURST; K.cancel = BURST + 0.1; drive(0);
        if (K.t < W) { anim(PS.lunge, K.t, W, 0.1, 0, 0.3, { charge: K.t / W, glow: 1.2 }); if (once('blink', 0)) { knight.afterimage(); sfx('draw'); } gather(K.t / W, 2); }
        else if (K.t < FIN) {
          const k = Math.floor((K.t - W) / 0.08), u = ((K.t - W) % 0.08) / 0.08;
          P.atk = { kind: k % 2 ? 2 : 1, ph: 1 + u * 0.98, charge: 0, hit: NOHIT, S: NOS, glow: 2, trail: true };
          if ((K.ghostT = (K.ghostT || 0) - dt) <= 0) { K.ghostT = 0.12; knight.afterimage(); }
          const n = Math.floor((K.t - W) / 0.05);
          if (once('c' + n, W + n * 0.05)) {
            const a = Math.random() * 6.28, e = rnd(-1.2, 1.2), dir = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], o = [rnd(-1.1, 1.1), rnd(-0.7, 0.9), rnd(-1.1, 1.1)];
            V.cut(K.cx + o[0], K.cy + o[1], K.cz + o[2], dir, { len: rnd(3, 4.6), w: 0.9, col: Math.random() < 0.3 ? '#ffffff' : K.col, delay: 0.03, dur: 0.28 });
            V.sparks(K.cx + o[0], K.cy + o[1], K.cz + o[2], 4, { cols: [K.col, '#ffffff'], s0: 3, s1: 8, life: 0.3, w: 0.025 });
            if (n % 2 === 0) sfx('cut');
            if (area('c' + n, K.cx, K.cz, 2.1, 4, 0.3, { air: true, sparks: 2 })) G.shake(0.06);
          }
          if (once('aura', W)) K.aura = V.dome(K.cx, K.cy, K.cz, { r: 2.3, dur: F + 0.3, col: K.col, a: 0.18, hold: true, sphere: true });
        } else anim(PS.fin, K.t - FIN + 0.06, 0.06, 0.1, 0.12, 0.3, { glow: K.t < BURST ? 1.5 : 0.6, trail: K.t < FIN + 0.12 });
        if (once('burst', BURST)) {
          const cx = K.cx, cy = K.cy, cz = K.cz, col = K.col;
          V.dome(cx, cy, cz, { r: 3.4, dur: 0.35, col, sphere: true, a: 0.45 }); V.ring(cx, gy(cx, cz) + 0.1, cz, { r: 5.5, dur: 0.5, col, w: 0.07, hot: 3 });
          V.sparks(cx, cy, cz, 60, { cols: [col, '#ffffff', '#ffe8c8'], s0: 8, s1: 20, up: 2, g: 8, life: 0.6, w: 0.045 });
          for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI + rnd(-0.1, 0.1), e = rnd(-0.6, 0.6); V.cut(cx, cy, cz, [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], { len: 5.5, col: i % 2 ? '#ffffff' : col, delay: 0, dur: 0.4, hot: 3.5 }); }
          G.flash(cx, cy, cz, col, 7, 0.4); G.hitstop(0.12); G.slowmo(0.3, 0.4); screen('#ffffff', 0.22, 0.22, 0.014); sfx('boom'); sfx('shatter');
          bigHit(area('burst', cx, cz, 2.8, 32, 8, { launch: 4, air: true, sparks: 14 })); infuse(K.el, cx, cz, 2.5);
        }
        return K.t < END;
      } },

    // plant the blade in a rune circle; bolts of the element strike the nearest foes one after another
    brand: { tick(dt) {
      const W = 0.45, S = 0.08, BOLTS = [0.62, 0.76, 0.9, 1.04, 1.18], END = 1.75;
      K.armor = true; K.cancel = 1.36; drive(0);
      anim(PS.brand, K.t, W, S, 0.75, 0.45, { charge: Math.min(1, K.t / W), glow: K.t < W ? 0.6 + K.t / W : 1.6, trail: K.t >= W && K.t < W + S });
      if (once('sig', 0)) { K.sig = V.sigil(P.x, gy(P.x, P.z), P.z, { r: 4.6, dur: END - 0.1, col: K.col, spin: 0.8 }); sfx('draw'); sfx('chime'); }
      if (K.t < W) gather(K.t / W, 2);
      if (once('plant', W + S)) {
        const [x, z] = fwd(0.9), y = gy(x, z); V.crack(x, y, z, { size: 3, col: K.col, dur: 2.5 }); V.ring(P.x, y + 0.1, P.z, { r: 4.8, dur: 0.4, col: K.col, w: 0.08 });
        G.shake(0.35); sfx('slam', 1.5); particles.puff(x, y, z, 10, '#8a8478', { s: 2 }); if (K.sig) K.sig.flare = 1;
        const near = targets().map(t => ({ t, d: Math.hypot(t.x - P.x, t.z - P.z) })).filter(o => o.d < SKILLS.brand.range + o.t.r).sort((a, b) => a.d - b.d).slice(0, 5);
        K.pts = BOLTS.map((_, i) => near.length ? { t: near[i % near.length].t } : (() => { const a = Math.random() * 6.28, r = rnd(2.5, 6.5); return { x: P.x + Math.sin(a) * r, z: P.z + Math.cos(a) * r }; })());
      }
      BOLTS.forEach((b, i) => { if (K.pts && once('b' + i, b)) {
        const p = K.pts[i], x = p.t ? p.t.x : p.x, z = p.t ? p.t.z : p.z, y = gy(x, z), col = new THREE.Color(K.col).lerp(new THREE.Color('#ffffff'), 0.35).getStyle();
        V.bolt(x, y, z, { col, dur: 0.38 }); V.ring(x, y + 0.08, z, { r: 2.4, dur: 0.35, col: K.col, w: 0.1, hot: 3 }); V.crack(x, y, z, { size: 2.4, col: K.col, dur: 2 });
        V.pillar(x, y, z, { r: 0.5, h: 5, dur: 0.3, col: K.col, a: 0.5 }); V.sparks(x, y + 0.2, z, 22, { cols: [K.col, '#ffffff'], dir: [0, 1, 0], spread: 0.6, s0: 5, s1: 13, up: 3, g: 16, life: 0.5, w: 0.035, floor: y });
        G.flash(x, y + 1.5, z, K.col, 6, 0.3); G.shake(0.25); sfx('zap'); if (K.sig) K.sig.flare = 1;
        bigHit(area('b' + i, x, z, 1.7, 22, 3, { air: true })); if (i % 2 === 0) infuse(K.el, x, z, 1.4);
      } });
      return K.t < END;
    } },

    // guard stance: a blow landing inside it is blocked and answered with a dashing cross-cut counter
    vow: { tick(dt) {
      if (K.counter) return counter(dt);
      const OPEN = 0.08, CLOSE = 0.9, END = 1.2;
      K.guard = K.t >= 0.02 && K.t < CLOSE; K.armor = false; K.cancel = CLOSE; drive(0);
      anim(PS.guard, K.t, OPEN, 0.06, CLOSE - 0.14, 0.3, { glow: K.guard ? 0.9 + Math.sin(K.t * 30) * 0.25 : 0.3 });
      if (once('sh', 0)) { K.shell = V.dome(P.x, P.y + 1, P.z, { r: 1.5, dur: CLOSE, col: K.col, a: 0.5, hold: true, sphere: true, follow: () => ({ x: P.x, y: P.y + 1, z: P.z }) }); V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 2.2, dur: 0.3, col: K.col, w: 0.12 }); sfx('clink'); }
      if (K.guard && Math.random() < dt * 10) { const p = tip(); V.streak(p.x, p.y, p.z, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), { col: K.col, g: -1, life: 0.4, w: 0.02 }); }
      return K.t < END;
    } },

    // a high bound toward the foe ahead, the blade raised overhead, and a cleave on landing
    leap: {
      start() { K.dist = reach(9, 1.3, 2.5, 8); },
      tick(dt) {
        const C = 0.17, AIR = 0.46, T2 = C + AIR, HOLD = 0.24, REC = 0.42, END = T2 + HOLD + REC;
        K.armor = K.t < T2 + HOLD; K.cancel = T2 + HOLD + 0.06;
        if (K.t < C) { anim(PS.crouch, K.t, C, 0.1, 0, 0.2, { charge: K.t / C, glow: 0.5 }); drive(0); gather(K.t / C); }
        else if (K.t < T2) { const u = (K.t - C) / AIR; K.lift = Math.sin(u * Math.PI) * 2.3; drive(K.dist / AIR, 40); anim(PS.quake, K.t - C, AIR - 0.07, 0.07, HOLD, REC, { charge: u, glow: 0.6 + u * 1.6, trail: u > 0.82 }); }
        else { K.lift = 0; drive(0); anim(PS.quake, K.t - C, AIR - 0.07, 0.07, HOLD, REC, { glow: Math.max(0, 2 - (K.t - T2) * 4) }); }
        if (once('up', C)) { sfx('whoosh'); sfx('draw'); particles.puff(P.x, P.y, P.z, 10, '#8a7c66', { s: 1.6 }); V.ring(P.x, gy(P.x, P.z) + 0.08, P.z, { r: 1.6, dur: 0.3, col: '#e0d0b0', w: 0.15, a: 0.6 }); }
        if (once('hit', T2)) {
          const [ix, iz] = fwd(1.3), y = gy(ix, iz), col = K.col;
          G.hitstop(0.09); G.shake(0.7); G.slowmo(0.25, 0.45); screen(col, 0.14, 0.22, 0.008);
          V.ring(ix, y + 0.1, iz, { r: 4.6, dur: 0.45, col, w: 0.07, hot: 3 }); V.dome(ix, y, iz, { r: 2.3, dur: 0.3, col, a: 0.6 }); V.crack(ix, y, iz, { size: 4.5, col, dur: 3 });
          V.dustWall(ix, y, iz, { r0: 0.8, r1: 4.5, h: 1.6, dur: 0.9 }); V.sparks(ix, y + 0.3, iz, 30, { cols: [col, '#ffffff'], s0: 5, s1: 14, up: 4, g: 18, life: 0.55, w: 0.045, floor: y });
          particles.puff(ix, y, iz, 16, '#8a8478', { s: 2.6 }); G.flash(ix, y + 1, iz, col, 5, 0.4); sfx('slam', 3); sfx('boom', 0.6);
          bigHit(area('hit', ix, iz, 2.2, 30, 9, { launch: 5, air: true }) + area('ring', ix, iz, 3.6, 12, 7, { launch: 2 })); infuse(K.el, ix, iz, 2.4);
        }
        return K.t < END;
      } },

    // a blink cut through a line of foes and out the far side (i-frames while dashing); the wind of it lands a beat later
    gale: {
      start() { K.dist = reach(8, -1.8, 4, 8); K.cut = []; },
      tick(dt) {
        const W = 0.12, D = 0.13, HOLD = 0.22, REC = 0.34, END = W + D + HOLD + REC;
        K.cancel = W + D + 0.12; K.armor = K.t < W + D;
        anim(PS.gale, K.t, W, D, HOLD, REC, { charge: Math.min(1, K.t / W), glow: K.t < W + D + 0.05 ? 1.8 : 0.5, trail: K.t >= W && K.t < W + D + 0.04 });
        if (K.t < W) { drive(0); gather(K.t / W, 3); }
        else if (K.t < W + D) { drive(K.dist / D, 80); P.inv = Math.max(P.inv, 0.12); if (Math.random() < 0.7) knight.afterimage();
          area('g', P.x, P.z, 1.7, 24, 2, { sparks: 8, onHit: t => K.cut.push(t) }); }
        else drive(0, 18);
        if (once('go', W)) { K.sx = P.x; K.sz = P.z; sfx('dash'); sfx('whoosh'); G.shake(0.15); V.ring(P.x, P.y + 1, P.z, { n: [Math.sin(K.yaw), 0, Math.cos(K.yaw)], r: 1.6, dur: 0.25, col: K.col, w: 0.14 }); }
        if (once('out', W + D)) {   // the wake: a line of wind along the path
          const dx = P.x - K.sx, dz = P.z - K.sz, L = Math.hypot(dx, dz) || 1;
          FX.slash(P.x, P.y + 1, P.z, K.yaw + Math.PI, -0.5, 0.5, 0.4, L, K.col, 0.25, 0);
          for (let i = 0; i < 16; i++) { const u = i / 15; V.streak(K.sx + dx * u, P.y + 0.9 + rnd(-0.3, 0.4), K.sz + dz * u, dx / L * 6 + rnd(-1, 1), rnd(-0.2, 0.6), dz / L * 6 + rnd(-1, 1), { col: Math.random() < 0.5 ? K.col : '#ffffff', g: 0, drag: 3, life: 0.4, w: 0.03, len: 0.04 }); }
        }
        if (once('wind', W + D + 0.2) && K.cut.length) {   // …and it bursts: every foe cut is thrown aside
          const px = Math.cos(K.yaw), pz = -Math.sin(K.yaw);
          for (const t of K.cut) { const s = ((t.x - K.sx) * px + (t.z - K.sz) * pz) >= 0 ? 1 : -1; t.hit(12, px * s, pz * s, 7, { melee: true, skill: 'gale' }); hitFx(t, K.col, 10); FX.slash(t.x, (t.y || 0) + 1, t.z, K.yaw + 1.2, -0.7, 0.7, 0.2, 1.4, K.col, 0.15, 0.4); }
          G.hitstop(0.05); G.shake(0.3); sfx('cut'); sfx('hit', true); infuse(K.el, P.x, P.z, 1.4);
        }
        return K.t < END;
      } },

    // a slow two-handed chop: unstoppable, breaks guards and shells, stuns and sunders (more damage taken for 6 s)
    sunder: { start() { K.dist = reach(6.5, 2.4, 0, 3.6); }, tick(dt) {
      const W = 0.62, S = 0.1, HOLD = 0.3, REC = 0.55, END = W + S + HOLD + REC;
      K.armor = K.t < W + S + HOLD; K.cancel = W + S + HOLD + 0.05;
      anim(PS.sunder, K.t, W, S, HOLD, REC, { charge: Math.min(1, K.t / W), glow: K.t < W ? 0.4 + K.t / W * 1.4 : K.t < W + S + 0.1 ? 2.4 : 0.6, trail: K.t >= W && K.t < W + S + 0.05 });
      drive(K.t < W ? K.dist / W : K.t < W + S ? 3.2 : 0);   // the wind-up walks in on the foe
      if (K.t < W) gather(K.t / W, 2);
      if (once('w', 0)) { sfx('draw'); particles.puff(P.x, P.y, P.z, 6, '#8a8478', { s: 1.2 }); }
      if (once('hum', W * 0.55)) sfx('rumble');
      if (once('hit', W + S * 0.6)) {
        const [ix, iz] = fwd(1.7), y = gy(ix, iz), col = K.col;
        G.hitstop(0.14); G.shake(0.85); G.slowmo(0.32, 0.4); screen(col, 0.18, 0.25, 0.012);
        V.crack(ix, y, iz, { size: 5, col, dur: 4 }); V.ring(ix, y + 0.1, iz, { r: 4.2, dur: 0.4, col, w: 0.08, hot: 3 }); V.dome(ix, y, iz, { r: 1.8, dur: 0.28, col, a: 0.65 });
        V.spikes(ix, iz, { n: 12, r0: 0.6, r1: 2.6, h: 1.1, wave: 0.2, life: 1.1, col }); V.sparks(ix, y + 0.3, iz, 40, { cols: [col, '#ffffff', '#ffe2b8'], s0: 6, s1: 16, up: 5, g: 22, life: 0.6, w: 0.05, floor: y });
        particles.burst(ix, y + 0.1, iz, 20, ['#5e5040', '#7a6a52', '#9a8a6a'], { up: 5, upR: 3, s1: 4, g: 22, size: 0.1, l1: 0.6 }); G.flash(ix, y + 1, iz, col, 6, 0.45); sfx('slam', 5); sfx('boom'); sfx('shatter', 0.4);
        const n = area('hit', ix, iz, 2.1, 62, 12, { sunder: true, air: true, onHit: t => { if (!t.enemy) return; t.ref.sunderT = performance.now() + 6000; if (t.ref.es) t.ref.es.stun = Math.max(t.ref.es.stun, 1.2); G.num(t.x, (t.y || 0) + 2.6, t.z, 'SUNDERED', true, '#ffb38a'); } })
          + area('near', ix, iz, 3.4, 16, 7, { sunder: true });
        bigHit(n); infuse(K.el, ix, iz, 2.2);
      }
      return K.t < END;
    } },

    // bow skills: the Knight raises the bow and draws (the bow pose comes from the player's aim state), then looses
    // real arrows (archery.js), so they stick, splash, carry the element and SKEWER hanging foes
    rain: { bow: true, tick(dt) {
      const W = 0.36, END = W + 0.42; K.cancel = W + 0.08;
      bowAim(Math.min(1, K.t / W), 0.95);
      if (K.t < W) gather(K.t / W);
      if (once('up', W)) {
        loose({ yaw: K.yaw, pitch: 1.25, speed: 30, dmg: 6 }); sfx('twang', 1); G.shake(0.1);
        const [tx, tz] = pointAhead(15, 10), el = K.el, col = K.col, yaw0 = K.yaw; V.ring(tx, gy(tx, tz) + 0.08, tz, { r: 3.6, dur: 1.1, col, w: 0.06, a: 0.7 });
        for (let i = 0; i < 14; i++) later(0.55 + i * 0.05, () => {   // the storm arrives (it keeps falling after the Knight moves on)
          const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 3.4, x = tx + Math.sin(a) * r, z = tz + Math.cos(a) * r, yaw = yaw0 + rnd(-0.2, 0.2);
          G.archery.spawn({ x: x - Math.sin(yaw) * 4.2, y: gy(x, z) + 13, z: z - Math.cos(yaw) * 4.2, yaw, power: 0.8, perfect: false, el, dmg: 9, pitch: -1.25, speed: 26, tpp: false, ground: gy(x, z), noEss: true, area: true, skill: 'rain' });
          if (i % 4 === 0) sfx('whoosh', 0.3);
        });
      }
      return K.t < END;
    } },
    tri: { bow: true, tick(dt) {
      const W = 0.24, END = W + 0.3; K.cancel = W + 0.05;
      bowAim(Math.min(1, K.t / W));
      if (once('go', W)) { const tp = pointAhead(16, 12); [-0.14, 0, 0.14].forEach(o => loose({ yaw: K.yaw + o, tx: tp[0], tz: tp[1], ty: tp[2], speed: 36, dmg: 16 })); sfx('twang', 1, true); G.shake(0.12); }
      return K.t < END;
    } },
    pin: { bow: true, tick(dt) {
      const W = 0.38, END = W + 0.32; K.cancel = W + 0.05;
      bowAim(Math.min(1, K.t / W)); if (K.t < W) gather(K.t / W);
      if (once('go', W)) { const tp = pointAhead(18, 14); sfx('twang', 1, true); G.shake(0.15);
        loose({ yaw: K.yaw, tx: tp[0], tz: tp[1], ty: tp[2], speed: 40, dmg: 22, perfect: true, onHit: t => { if (!t.enemy || !t.ref.es) return; rootSt(t.ref.es, 3, isBig(t)); G.num(t.x, (t.y || 0) + 2.4, t.z, 'PINNED', true, '#c8955a');
          V.ring(t.x, gy(t.x, t.z) + 0.06, t.z, { r: 1.4, dur: 0.4, col: '#c8955a', w: 0.12 }); particles.burst(t.x, gy(t.x, t.z) + 0.1, t.z, 10, ['#5e4a2a', '#7a5a34'], { up: 2, s1: 3, size: 0.07 }); sfx('thunk'); } }); }
      return K.t < END;
    } },
    hook: { bow: true, tick(dt) {
      const W = 0.34, END = W + 0.32; K.cancel = W + 0.05;
      bowAim(Math.min(1, K.t / W)); if (K.t < W) gather(K.t / W);
      if (once('go', W)) { const tp = pointAhead(18, 14); sfx('twang', 1); G.shake(0.12);
        loose({ yaw: K.yaw, tx: tp[0], tz: tp[1], ty: tp[2], speed: 38, dmg: 12, onHit: t => { if (!t.enemy || !t.ref.es) return;
          if (!isBig(t) && suspend(t.ref.es, 3, 2.6)) { t.ref.lvy = 0; G.num(t.x, (t.y || 0) + 2.4, t.z, 'HOOKED', true, '#c9a8ff'); sfx('latch'); V.pillar(t.x, gy(t.x, t.z), t.z, { r: 0.6, h: 3.5, dur: 0.4, col: '#c9a8ff', a: 0.5 }); }
          else { t.ref.es.stun = Math.max(t.ref.es.stun, 0.6); } } }); }
      return K.t < END;
    } },
  };
  // things a skill schedules to happen after it has ended (Arrow Rain's storm)
  const LATER = []; function later(t, fn) { LATER.push({ t, fn }); }
  // bow skills: hold the bow up and drawn (u 0..1) at the cast direction; pitch tilts it up (Arrow Rain)
  function bowAim(u, pitch = 0) { P.atk = null; P.relT = 0.3; P.stanceT = 0.3; P.aimYaw = K.yaw; P.draw = u; P.elev = pitch; P.shotElev = pitch; K.lift = 0; drive(0); }
  // loose an arrow: at a point (tx, tz, ty: solved arc) or at a fixed pitch
  function loose(o) {
    const sy = P.y + 1.38, sp = o.speed || 34; let pitch = o.pitch;
    if (pitch == null) { const d = Math.max(1, Math.hypot(o.tx - P.x, o.tz - P.z)); pitch = solvePitch(d, (o.ty ?? sy) - sy, sp).pitch; }
    return G.archery.spawn({ x: P.x, y: sy, z: P.z, yaw: o.yaw, power: 1, perfect: !!o.perfect, el: K.el, dmg: o.dmg, pitch, speed: sp, tpp: false, ground: gy(P.x, P.z), onHit: o.onHit, noEss: true, skill: K.id });
  }
  // the foe the cast is aimed at (within reach, near the cast direction), else a point straight ahead: [x, z, y]
  function pointAhead(R, def) {
    let best = null, bs = 1e9;
    for (const t of targets()) { if (t.noTarget) continue; const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d > R + t.r) continue; const off = Math.abs(angDiff(Math.atan2(dx, dz), K.yaw)); if (off > 0.3) continue; const sc = d + off * 6; if (sc < bs) { bs = sc; best = t; } }
    if (best) return [best.x, best.z, (best.y || 0) + Math.min(1.2, (best.h || 1.8) * 0.55)];
    const x = P.x + Math.sin(K.yaw) * def, z = P.z + Math.cos(K.yaw) * def; return [x, z, gy(x, z) + 1];
  }
  // how far to travel to land `stop` short of the foe ahead (min..max), else max * 0.75
  function reach(R, stop, min, max) {
    let bd = null; for (const t of targets()) { if (t.noTarget) continue; const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d > R + t.r || Math.abs(angDiff(Math.atan2(dx, dz), K.yaw)) > 0.4) continue; if (bd == null || d < bd) bd = d; }
    return bd == null ? max * 0.75 : Math.max(min, Math.min(max, bd - stop));
  }
  const isBig = t => !t.enemy || !t.ref.es || (t.ref.T && t.ref.T.heavy && t.ref.T.heavy < 0.5) || t.ref.type === 'mud';
  Object.assign(RUN, SW.runs);
  // Iron Vow's answer: glide to the attacker, two crossing cuts, a heavy burst
  function counter(dt) {
    const C = K.counter; C.t += dt; const tg = C.ref;
    const tx = tg ? tg.x : C.fx, tz = tg ? tg.z : C.fz, d = Math.hypot(tx - P.x, tz - P.z);
    if (C.t < 0.12) { K.yaw = Math.atan2(tx - P.x, tz - P.z); drive(Math.min(45, Math.max(0, d - 1.3) / Math.max(0.02, 0.12 - C.t)), 80); if ((K.ghostT = (K.ghostT || 0) - dt) <= 0) { K.ghostT = 0.03; knight.afterimage(); } P.atk = { kind: 2, ph: Math.min(0.99, C.t / 0.12), charge: 1, hit: NOHIT, S: NOS, glow: 2 }; }
    else if (C.t < 0.22) { drive(0, 40); P.atk = { kind: 2, ph: 1 + (C.t - 0.12) / 0.1, charge: 0, hit: NOHIT, S: NOS, glow: 2.4, trail: true }; }
    else if (C.t < 0.32) { drive(0); P.atk = { kind: 1, ph: 1 + (C.t - 0.22) / 0.1, charge: 0, hit: NOHIT, S: NOS, glow: 2.4, trail: true }; }
    else { drive(0); P.atk = { kind: 1, ph: 2 + Math.min(0.999, (C.t - 0.32) / 0.4), charge: 0, hit: NOHIT, S: NOS, glow: 1 }; }
    const hx = P.x + Math.sin(K.yaw) * 1.4, hz = P.z + Math.cos(K.yaw) * 1.4, hy = P.y + 1.1;
    if (once('x1', 0.13)) { FX.slash(P.x, P.y + 0.9, P.z, K.yaw, 1.3, -1.45, 0.6, 3, K.col, 0.14, 0); V.cut(hx, hy, hz, [Math.cos(K.yaw), 0.7, -Math.sin(K.yaw)], { len: 3.6, col: K.col, delay: 0.02, hot: 3 }); sfx('whoosh'); }
    if (once('x2', 0.23)) { FX.slash(P.x, P.y + 0.9, P.z, K.yaw, -1.4, 1.3, 0.6, 3, K.col, 0.14, 0); V.cut(hx, hy, hz, [Math.cos(K.yaw), -0.7, -Math.sin(K.yaw)], { len: 3.6, col: '#ffffff', delay: 0.02, hot: 3 }); sfx('whoosh'); }
    if (once('boom', 0.26)) {
      V.dome(hx, hy - 1, hz, { r: 2.6, dur: 0.3, col: K.col, a: 0.6 }); V.ring(hx, gy(hx, hz) + 0.1, hz, { r: 4.5, dur: 0.4, col: K.col, w: 0.08, hot: 3 }); V.sparks(hx, hy, hz, 40, { cols: [K.col, '#ffffff'], s0: 7, s1: 16, up: 2, life: 0.5, w: 0.045 });
      G.flash(hx, hy, hz, K.col, 6, 0.35); G.shake(0.55); G.hitstop(0.1); sfx('slam', 2);
      bigHit(area('ctr', hx, hz, 2.8, 48, 10, { launch: 5, air: true, finisher: true, sparks: 14 })); infuse(K.el, hx, hz, 2);
    }
    return C.t < 0.74;
  }

  /* ---------- cast / update / hooks ---------- */
  // direction: the lock-on target, else a touch drag, else the mouse/crosshair aim, else the stick, else facing,
  // pulled onto the nearest foe within reach near that direction (any direction for a plain tap while standing)
  function pickYaw(inp, id) {
    const S = ABILITIES[id], lk = G.lockTarget && G.lockTarget();
    if (lk && Math.hypot(lk.x - P.x, lk.z - P.z) < S.range + 6) return Math.atan2(lk.x - P.x, lk.z - P.z);
    let yaw, cone;
    if (inp.skillDir != null) { yaw = inp.skillDir; cone = 0.45; }
    else if (inp.skillSrc === 'kb' && P.ax != null && Math.hypot(P.ax - P.x, P.az - P.z) > 0.5) { yaw = Math.atan2(P.ax - P.x, P.az - P.z); cone = 0.5; }
    else if (P.moveIn) { yaw = P.mvYaw; cone = 0.9; }
    else { yaw = P.yaw; cone = Math.PI; }
    let best = null, bs = 1e9;
    for (const t of targets()) { if (t.noTarget) continue; const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d > S.range + 1.5 + t.r) continue; const off = Math.abs(angDiff(Math.atan2(dx, dz), yaw)); if (off > cone) continue; const sc = d + off * 3; if (sc < bs) { bs = sc; best = Math.atan2(dx, dz); } }
    return best ?? yaw;
  }
  // where a spell lands: the lock target, the cursor (PC), a foe near the aim, else straight ahead at the shape's distance
  function pickPoint(inp, id, yaw) {
    const A = ABILITIES[id], sh = A.shape, at = sh.kind === 'circle' ? sh.at : sh.kind === 'lane' ? Math.min(sh.len, A.range) * 0.8 : A.range * 0.7, R = Math.max(A.range, 0.01);
    const lk = G.lockTarget && G.lockTarget(); if (lk && Math.hypot(lk.x - P.x, lk.z - P.z) < R + 2) return [lk.x, lk.z];
    if (at <= 0) return [P.x, P.z];
    if (inp.skillSrc === 'kb' && P.ax != null) { const dx = P.ax - P.x, dz = P.az - P.z, d = Math.hypot(dx, dz); if (d > 0.8) { const k = Math.min(1, R / d); return [P.x + dx * k, P.z + dz * k]; } }
    let best = null, bs = 1e9;
    for (const t of targets()) { if (t.noTarget) continue; const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d > R + 1.5) continue; const off = Math.abs(angDiff(Math.atan2(dx, dz), yaw)); if (off > 0.5) continue; const sc = d + off * 4; if (sc < bs) { bs = sc; best = t; } }
    if (best) return [best.x, best.z];
    return [P.x + Math.sin(yaw) * at, P.z + Math.cos(yaw) * at];
  }
  function cast(slot, inp) {
    const id = refId(slot); if (!id || !ABILITIES[id]) return false;
    const A = ABILITIES[id], spell = A.type === 'spell';
    if (cd[id] > 0) { G.skillDenied && G.skillDenied(slot, 'cd'); return false; }
    { const g = G.gearFor ? G.gearFor(A) : true; if (g !== true) { G.skillDenied && G.skillDenied(slot, g); return false; } }   // bow skills need a bow, sword skills a sword (pulled out of the other slot if there)
    if (K && !(spell && K.t >= K.cancel)) return false;   // a spell can cut the recovery of whatever ran before it (weave spells into skills)
    if (P.hp <= 0 || P.dashT > 0 || P.plunge || P.zip || P.ghost) return false;
    const sk = spell ? sealK(A) : null;
    if (spell && !ess.can(A.cost * sk.cost)) { G.skillDenied && G.skillDenied(slot, 'ess'); return false; }
    if (!spell && G.stam && !G.stam.can()) { G.stam.deny(); return false; }   // sword and bow skills cost stamina (spells cost Essence)
    if (K) end();
    if (!spell && !A.bow && knight.sheathed) knight.setSheathed(false, false);
    let yaw = pickYaw(inp, id); const el = spell ? (A.el ?? P.elem) : P.elem;
    K = { id, slot, type: A.type, src: inp.skillSrc || 'kb', auto: inp.skillSrc === 'touch' || !!inp.skillAuto, held: true, t: 0, yaw, el, col: spell && A.el == null ? SCHOOLS[A.school].col : ELEM[el].col, hit: new Map(), ev: new Set(), armor: false, cancel: Infinity, vx: 0, vz: 0, damp: 25, lift: 0 };
    if (spell) { [K.tx, K.tz] = pickPoint(inp, id, yaw); if (K.tx !== P.x || K.tz !== P.z) K.yaw = yaw = Math.atan2(K.tx - P.x, K.tz - P.z); ess.spend(A.cost * sk.cost); spellPow = sk.power; spellCost = sk.cost; readySlot = slot; if (A.el != null) P.elem = A.el; }   // casting attunes the element · the seal hand recasts this one
    P.yaw = yaw; P.atk = null; P.drawing = false; P.draw = 0; P.autoRel = false; P.queued = false; P.buf = 0; P.bowBuf = 0; P.combatT = 0; P.skill = K;
    K.upper = !!RUN[id].upper; K.bow = !!RUN[id].bow; K.mirror = spell && !!G.sealSide && G.sealSide() === 'r';
    if (!spell && G.stam) G.stam.spend('skill');
    cd[id] = A.cd * (G.skillCdK ? G.skillCdK() : 1);
    if (RUN[id].start) RUN[id].start(K);
    G.skillCast && G.skillCast(slot);
    return true;
  }
  function end() { if (!K) return; K = null; P.skill = null; P.atk = null; }
  // called by the player every frame before movement; returns the input with what the skill blocks removed
  function update(dt, inp) {
    for (const k in cd) cd[k] = Math.max(0, cd[k] - dt);
    ess.step(dt); SW.update(dt);
    for (let i = LATER.length - 1; i >= 0; i--) if ((LATER[i].t -= dt) <= 0) { const f = LATER[i].fn; LATER.splice(i, 1); f(); }
    if (inp.skill != null) cast(inp.skill, inp);
    if (!K) return inp;
    K.held = !!inp.skillHeld;
    // a spell's recovery: a sword press cuts it (weave spells between swings)
    if (K.type === 'spell' && K.t >= K.cancel + 0.04 && inp.attackPress) { end(); return inp; }
    if (P.hp <= 0) { end(); return inp; }
    K.t += dt;
    const going = RUN[K.id].tick(dt);
    if (!K) return inp;
    P.yaw = K.yaw;
    if (P.air && !K.fall) P.vy = Math.max(P.vy * Math.exp(-6 * dt), -1.5);   // most skills hang in the air
    if (!going) { end(); return inp; }
    return { ...inp, attackPress: false, attackHeld: false, drawHeld: false, fire: false, jump: false, sheathe: false, aimHold: false, dash: K.t >= K.cancel && inp.dash };
  }
  // the player was hit: 'block' (Iron Vow caught it), 'armor' (take it without flinching) or null (the skill breaks)
  function onHurt(dmg, fx, fz) {
    if (SW.onHurt()) return 'reflect';   // Rime Ward: blocks, and a melee strike rebounds (frost) into the striker
    if (!K) return null;
    if (K.guard) {
      let ref = null, bd = 1e9; for (const t of targets()) { const d = Math.hypot(t.x - fx, t.z - fz) - t.r; if (d < bd && Math.hypot(t.x - P.x, t.z - P.z) < 8) { bd = d; ref = t; } }
      K.guard = false; K.counter = { t: 0, fx, fz, ref }; if (K.shell) K.shell.stop = true; K.ev = new Set(); K.hit = new Map();
      const dx = fx - P.x, dz = fz - P.z, l = Math.hypot(dx, dz) || 1, cx = P.x + dx / l * 0.8, cz = P.z + dz / l * 0.8;
      V.sparks(cx, P.y + 1.2, cz, 30, { cols: ['#ffffff', K.col, '#ffe8b0'], s0: 6, s1: 15, up: 2, life: 0.5, w: 0.04 }); V.ring(cx, P.y + 1.2, cz, { n: [dx / l, 0, dz / l], r: 2.4, dur: 0.3, col: '#ffffff', w: 0.08, hot: 3 });
      G.slowmo(0.45, 0.22); screen('#ffffff', 0.25, 0.25, 0.014); sfx('clink'); sfx('perfect'); G.num(P.x, P.y + 2.6, P.z, 'COUNTER', true, '#ffffff'); P.inv = 0.7;
      return 'block';
    }
    if (K.armor) return 'armor';
    end(); return null;
  }
  function onMeleeHit(n) { const k = Math.min(0.5, n * 0.25); for (const id in cd) cd[id] = Math.max(0, cd[id] - k); ess.gain(4 * Math.min(2, n)); }
  function setSlot(where, i, id) { const ok = assign(lo, where, i, id, ABILITIES); if (ok) save(); return ok; }
  function clearWheel(i) { lo.wheel[i] = null; save(); }
  function resetCd() { for (const k in cd) cd[k] = 0; ess.fill(); }
  return { get readySlot() { return readySlot; }, cast, update, onHurt, onMeleeHit, setSlot, clearWheel, resetCd, cancel: end, get slots() { return lo.skills; }, get loadout() { return lo; }, refId, cd, ess, get active() { return K; },
    spells: SW, gainEss: n => ess.gain(n), resetWorld: () => SW.reset(),
    frac: id => (cd[id] > 0 ? cd[id] / (ABILITIES[id].cd * (G.skillCdK ? G.skillCdK() : 1)) : 0) };
}
