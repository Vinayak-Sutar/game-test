// Inertialization: smooth transitions between animations without blending two poses.
//
// The technique comes from Gears of War (David Bollo, GDC 2016, "Inertialization: High-Performance Animation
// Transitions in Gears of War"). This file uses the spring form described by Daniel Holden ("Spring-It-On",
// "Dead Blending").
//  · When the animation changes (combo → dash, swing → aim, run → jump ...), the new pose would pop in.
//  · Instead, at the switch we remember, per bone, the difference between what was on screen and the new pose,
//    and how fast the old motion was going.
//  · That offset is added on top of the new animation and decays to zero with a critically damped spring.
//  · So the body carries its momentum into the new move and eases onto it. There is no pop and no floaty
//    cross-fade, and only the current pose is needed.
//
// Rotations work on quaternions, as rotation vectors (axis × angle) for the offset and its velocity.
// Positions are plain vectors. Call order each frame:
//   begin()           restore the raw pose from last frame, so smoothing code reading old values sees the animation
//   …animate…         write the raw pose
//   apply(dt, trig)   trig = a halflife (seconds) to start a transition this frame, or 0
import * as THREE from 'three';

const LN2x4 = 4 * Math.LN2, MAXW = 14;   // rad/s cap on the carried velocity (a wild frame must not fling a limb)
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3();

// quaternion → rotation vector (shortest arc)
function qlog(q, out) {
  let { x, y, z, w } = q; if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z); if (s < 1e-7) return out.set(x * 2, y * 2, z * 2);
  const a = 2 * Math.atan2(s, w) / s; return out.set(x * a, y * a, z * a);
}
function qexp(v, out) {
  const a = Math.hypot(v.x, v.y, v.z); if (a < 1e-7) return out.set(v.x * 0.5, v.y * 0.5, v.z * 0.5, 1).normalize();
  const s = Math.sin(a * 0.5) / a; return out.set(v.x * s, v.y * s, v.z * s, Math.cos(a * 0.5));
}
// exact decay of a critically damped spring toward 0 (Holden)
function decay(x, v, hl, dt) {
  const y = LN2x4 / (hl + 1e-5) / 2, j1x = v.x + x.x * y, j1y = v.y + x.y * y, j1z = v.z + x.z * y, e = Math.exp(-y * dt);
  x.set(e * (x.x + j1x * dt), e * (x.y + j1y * dt), e * (x.z + j1z * dt));
  v.set(e * (v.x - j1x * y * dt), e * (v.y - j1y * y * dt), e * (v.z - j1z * y * dt));
}

// rots: Object3Ds whose rotation is smoothed; poss: Object3Ds whose position is smoothed
export function createInertializer(rots, poss = []) {
  const R = rots.map(o => ({ o, raw: o.quaternion.clone(), rawE: o.rotation.clone(), out: o.quaternion.clone(), w: new THREE.Vector3(), x: new THREE.Vector3(), v: new THREE.Vector3() }));
  const P = poss.map(o => ({ o, raw: o.position.clone(), out: o.position.clone(), w: new THREE.Vector3(), x: new THREE.Vector3(), v: new THREE.Vector3() }));
  let hl = 0.1, live = false, first = true;
  return {
    begin() { if (first) return; for (const b of R) b.o.rotation.copy(b.rawE); for (const b of P) b.o.position.copy(b.raw); },
    // trig > 0 starts a transition with that halflife (~0.05 snappy … 0.2 soft)
    apply(dt, trig = 0) {
      dt = Math.max(dt, 1e-4);
      if (first) { first = false; for (const b of R) { b.raw.copy(b.o.quaternion); b.rawE.copy(b.o.rotation); b.out.copy(b.raw); } for (const b of P) { b.raw.copy(b.o.position); b.out.copy(b.raw); } return; }
      if (trig > 0) {
        hl = trig; live = true;
        for (const b of R) {   // source = last frame on screen, carried one step on by its own velocity
          qexp(va.copy(b.w).multiplyScalar(dt), qa).multiply(b.out);
          qlog(qb.copy(b.o.quaternion).invert().premultiply(qa), b.x);   // offset = src · raw⁻¹
          b.v.copy(b.w);
        }
        for (const b of P) { b.x.copy(b.out).addScaledVector(b.w, dt).sub(b.o.position); b.v.copy(b.w); }
      }
      let mag = 0;
      for (const b of R) {
        b.raw.copy(b.o.quaternion); b.rawE.copy(b.o.rotation);   // (restored as the Euler angles the animation wrote: a quaternion round trip can flip yaw past 90°)
        if (live) { decay(b.x, b.v, hl, dt); mag = Math.max(mag, b.x.lengthSq(), b.v.lengthSq() * 1e-3); b.o.quaternion.premultiply(qexp(b.x, qa)); }
        // output angular velocity (what the eye saw), for the next transition
        qlog(qa.copy(b.out).invert().premultiply(b.o.quaternion), va).divideScalar(dt);
        b.w.lerp(va, 0.5); if (b.w.length() > MAXW) b.w.setLength(MAXW);
        b.out.copy(b.o.quaternion);
      }
      for (const b of P) {
        b.raw.copy(b.o.position);
        if (live) { decay(b.x, b.v, hl, dt); mag = Math.max(mag, b.x.lengthSq() * 10); b.o.position.add(b.x); }
        va.subVectors(b.o.position, b.out).divideScalar(dt); b.w.lerp(va, 0.5); if (b.w.length() > 3) b.w.setLength(3);
        b.out.copy(b.o.position);
      }
      if (live && mag < 1e-7) { live = false; for (const b of R) { b.x.set(0, 0, 0); b.v.set(0, 0, 0); } for (const b of P) { b.x.set(0, 0, 0); b.v.set(0, 0, 0); } }
    },
    reset() { first = true; live = false; for (const b of [...R, ...P]) { b.x.set(0, 0, 0); b.v.set(0, 0, 0); b.w.set(0, 0, 0); } },
    get active() { return live; },
  };
}
