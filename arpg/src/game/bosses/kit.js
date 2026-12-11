// Shared bits for the warrior bosses (paladin.js, ronin.js, vanara.js):
//   posed()    eases a list of joint values toward a move's windup pose, then snaps to its strike pose
//   echo()     an afterimage: a red ghost of the boss that replays a cut a moment later (telegraphed)
//   lob()      a thrown object arcing to a spot on the ground, with a target circle under it
import * as THREE from 'three';
import { poseInfo } from './engine.js';

// POSES: { name: [windupValues, strikeValues?] }; cur: the live values (mutated). Returns the pose info.
export function posed(B, POSES, cur, dt, idle = 'idle') {
  const info = B && B.tl ? poseInfo(B.tl, B.t) : null; let tgt = POSES[idle][0], rate = 5;
  if (info) { const P = POSES[info.pose] || POSES[B.m.pose] || POSES[idle];
    if (info.next && !(info.since >= 0 && info.since < 0.12)) { tgt = P[0]; rate = 3 + info.windK * 6; } else { tgt = P[1] || P[0]; rate = 28; } }
  for (let i = 0; i < cur.length; i++) cur[i] += ((tgt[i] ?? cur[i]) - cur[i]) * Math.min(1, dt * rate);
  return info;
}

// a ghost of the boss's model, frozen where it stood, that strikes again after `delay`
const ghostMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3a2a').multiplyScalar(1.2), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
export function echo(e, X, h, delay = 0.4) {
  const { fx, G } = X, x = e.x, z = e.z, yaw = e.yaw + (h.yawOff || 0);
  const ghost = e.M.g.clone(true); ghost.traverse(c => { if (c.isMesh) { c.material = ghostMat; c.castShadow = false; } }); G.level.scene.add(ghost);
  const shape = h.shape === 'circle' ? { r: h.r } : { shape: h.shape, r: h.r, arc: h.arc, len: h.len, w: h.w, yaw };
  const T = X.tele(x, z, { ...shape, dur: delay, col: X.KIND_COL.n });
  let done = false;
  fx.every(delay + 0.35, (dt, t) => {
    if (!done && t >= delay) { done = true;
      fx.slash(x, 1.3, z, { yaw, r: h.len ? h.len * 0.7 : h.r, arc: (h.arc || 2) + 0.1, col: '#ff5a3a', k: 1.8, dur: 0.24, chop: h.shape === 'line', flip: true });
      const p = G.P; if (X.inShape(T, p.x, p.z, 0.3)) G.hurtPlayer(Math.round((h.dmg || 20) * 0.8), { x, z, kb: h.kb ?? 4, src: e }); }
    if (t >= delay + 0.3) G.level.scene.remove(ghost);
  });
}

// throw something from (x0, z0) to the ground at `to`; it lands after `dur` and hits a circle of radius r
export function lob(e, X, to, o) {
  const { fx, G } = X, dur = o.dur ?? 0.9, x0 = e.x, z0 = e.z, h0 = (o.h0 ?? 3) * e.scale;
  const mesh = o.mesh(); mesh.position.set(x0, h0, z0); G.level.scene.add(mesh);
  const T = X.tele(to.x, to.z, { r: o.r, dur, col: X.KIND_COL[o.kind || 'n'], cue: 'shadow' });   // its shadow grows where it will land
  let done = false;
  fx.every(dur + 0.05, (dt, t) => {
    const k = Math.min(1, t / dur); mesh.position.set(x0 + (to.x - x0) * k, h0 * (1 - k) + Math.sin(k * Math.PI) * (o.arc ?? 5), z0 + (to.z - z0) * k);
    mesh.rotation.x += dt * 6; mesh.rotation.z += dt * 4;
    if (!done && k >= 1) { done = true; G.level.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); X.slamFx(to.x, to.z, o.r, o.col || '#ff7a2a');
      const p = G.P; if (X.inShape(T, p.x, p.z, 0.2)) G.hurtPlayer(o.dmg, { x: to.x, z: to.z, kb: o.kb ?? 6, src: e, aoe: true });
      o.land && o.land(to); }
  });
}
