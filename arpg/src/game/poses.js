// Knight pose sets for skills: coil (anticipation) → hit (strike end) → follow (overshoot). Keys as in actors/knight.js
// (ty/tp torso yaw/pitch · hy hip drop · lf/lfk front leg hip/knee · lb/lbk back leg · ax/ay/ae sword arm · ox/oy/oz/oe off arm).
// The melee ones are the main game's skill poses; the casting ones are new (the off hand holds the seal).
import { mkPose as pz } from '../actors/knight.js';

export const PS = {
  // off hand pushed forward from the chest (bolts, projectiles)
  thrust: { coil: pz({ ty: 0.45, tp: 0.02, hy: -0.06, lf: -0.25, lfk: 0.3, lb: 0.3, lbk: 0.25, ax: -0.35, ay: 0.2, ae: -0.5, ox: -0.7, oy: 0.4, oz: 0.3, oe: -1.7 }),
    hit: pz({ ty: -0.55, tp: 0.16, hy: -0.14, lf: -0.6, lfk: 0.55, lb: 0.5, lbk: 0.3, ax: -0.25, ay: 0.3, ae: -0.6, ox: -1.62, oy: -0.25, oz: 0.12, oe: -0.04 }),
    follow: pz({ ty: -0.6, tp: 0.14, hy: -0.12, lf: -0.6, lfk: 0.55, lb: 0.5, lbk: 0.3, ax: -0.25, ay: 0.3, ae: -0.6, ox: -1.55, oy: -0.3, oz: 0.12, oe: -0.15 }) },
  // both hands raised to the sky, then brought down toward the target (meteor, smite, singularity)
  raise: { coil: pz({ ty: 0, tp: -0.32, hy: 0.03, lf: -0.2, lfk: 0.2, lb: 0.15, lbk: 0.15, ax: -2.95, ay: 0.35, ae: -0.25, ox: -2.95, oy: -0.35, oz: 0.3, oe: -0.25 }),
    hit: pz({ ty: -0.1, tp: 0.4, hy: -0.22, lf: -0.85, lfk: 0.9, lb: 0.6, lbk: 0.5, ax: -1.35, ay: 0.15, ae: -0.1, ox: -1.4, oy: -0.15, oz: 0.15, oe: -0.08 }),
    follow: pz({ ty: -0.1, tp: 0.42, hy: -0.24, lf: -0.85, lfk: 0.95, lb: 0.6, lbk: 0.55, ax: -1.25, ay: 0.15, ae: -0.2, ox: -1.3, oy: -0.15, oz: 0.15, oe: -0.2 }) },
  // the blade driven down into the ground (frost nova)
  brand: { coil: pz({ ty: 0, tp: -0.3, hy: 0.02, lf: -0.3, lfk: 0.25, lb: 0.2, lbk: 0.2, ax: -3.1, ay: 0.1, ae: -0.15, ox: -3.0, oy: -0.1, oz: 0.1 }),
    hit: pz({ ty: 0, tp: 0.6, hy: -0.5, lf: -1.35, lfk: 1.65, lb: 0.25, lbk: 1.65, ax: -0.55, ay: 0.05, ae: -0.05, ox: -0.6, oy: -0.1, oz: 0.2 }),
    follow: pz({ ty: 0, tp: 0.62, hy: -0.52, lf: -1.35, lfk: 1.7, lb: 0.25, lbk: 1.7, ax: -0.5, ay: 0.05, ae: -0.08, ox: -0.55, oy: -0.1, oz: 0.2 }) },
  // a long overhead chop into the ground (glacier)
  sunder: { coil: pz({ ty: -0.15, tp: -0.45, hy: 0.04, lf: -0.55, lfk: 0.6, lb: 0.5, lbk: 0.55, ax: -3.25, ay: 0.15, ae: -1.25, ox: -3.15, oy: -0.25, oz: 0.05 }),
    hit: pz({ ty: 0.1, tp: 0.9, hy: -0.5, lf: -1.35, lfk: 1.5, lb: 0.8, lbk: 1.0, ax: -0.15, ay: 0.08, ae: -0.02, ox: -0.25, oy: -0.2, oz: 0.15 }),
    follow: pz({ ty: 0.1, tp: 0.95, hy: -0.52, lf: -1.35, lfk: 1.55, lb: 0.8, lbk: 1.05, ax: -0.1, ay: 0.08, ae: -0.04, ox: -0.2, oy: -0.2, oz: 0.15 }) },
  // Cyclone: one turn = lag (hips have turned, blade trails) ↔ lead (the blade whips past)
  spinT: { coil: pz({ ty: -0.55, tp: 0.24, hy: -0.22, lf: -0.7, lfk: 0.9, lb: 0.6, lbk: 0.6, ax: -1.5, ay: -1.2, ae: -0.3, ox: -1.3, oy: 0.95, oz: 0.8 }),
    hit: pz({ ty: 0.6, tp: 0.1, hy: -0.08, lf: -0.25, lfk: 0.4, lb: 0.3, lbk: 0.75, ax: -1.6, ay: 0.6, ae: -0.04, ox: -1.45, oy: -0.95, oz: 0.85 }),
    follow: pz({ ty: 0.6, tp: 0.1, hy: -0.08, lf: -0.25, lfk: 0.4, lb: 0.3, lbk: 0.75, ax: -1.6, ay: 0.6, ae: -0.04, ox: -1.45, oy: -0.95, oz: 0.85 }) },
  // a low lunge (teleport arrival, flame rush end)
  lunge: { coil: pz({ ty: -0.9, tp: 0.25, hy: -0.28, lf: -0.95, lfk: 1.05, lb: 0.75, lbk: 0.45, ax: -1.05, ay: -0.95, ae: -1.7, ox: -1.1, oy: 0.6, oz: 0.5 }),
    hit: pz({ ty: 0.45, tp: 0.4, hy: -0.32, lf: -1.15, lfk: 0.85, lb: 0.95, lbk: 0.15, ax: -1.6, ay: 0.25, ae: -0.02, ox: 0.5, oy: 0.4, oz: 0.9 }),
    follow: pz({ ty: 0.5, tp: 0.35, hy: -0.3, lf: -1.1, lfk: 0.9, lb: 0.9, lbk: 0.2, ax: -1.55, ay: 0.3, ae: -0.1, ox: 0.45, oy: 0.4, oz: 0.9 }) },
  // Ward: the seal held out at chest height, braced, sword arm low (held at ph 2 while warding)
  ward: { coil: pz({ ty: 0.3, tp: 0.04, hy: -0.08, lf: -0.3, lfk: 0.35, lb: 0.32, lbk: 0.3, ax: -0.45, ay: 0.2, ae: -0.75, ox: -1.2, oy: -0.1, oz: 0.2, oe: -0.6 }),
    hit: pz({ ty: 0.35, tp: 0.08, hy: -0.12, lf: -0.4, lfk: 0.45, lb: 0.38, lbk: 0.35, ax: -0.4, ay: 0.25, ae: -0.8, ox: -1.55, oy: -0.2, oz: 0.12, oe: -0.08 }),
    follow: pz({ ty: 0.35, tp: 0.08, hy: -0.12, lf: -0.4, lfk: 0.45, lb: 0.38, lbk: 0.35, ax: -0.4, ay: 0.25, ae: -0.8, ox: -1.55, oy: -0.2, oz: 0.12, oe: -0.08 }) },
};
// ph: 0..1 coil, 1..2 strike, 2 hold, 2..3 recover — from the time since the move began
export function phase(lt, w, s, hold, r) { return lt < w ? lt / w : lt < w + s ? 1 + (lt - w) / s : lt < w + s + hold ? 2 : 2 + Math.min(0.999, (lt - w - s - hold) / r); }
