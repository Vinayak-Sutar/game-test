// Mana orbs: most fallen foes drop one (the rule is manaDrop() in stats.js). An orb pops out, settles, and flies to
// the player once close (like health globes in action RPGs). It waits on the ground while mana is full.
import * as THREE from 'three';
import { sfx } from '../engine/audio.js';

const LIFE = 25, MAGNET = 3.5, TAKE = 0.7;

export function createPickups(G) {
  const { scene, fx } = G, list = [];
  const geo = new THREE.IcosahedronGeometry(0.15, 1);
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color('#6aa8ff').multiplyScalar(3.2) });
  const haloGeo = new THREE.SphereGeometry(0.3, 12, 8);

  function mana(x, z, amt) {
    const g = new THREE.Group(), m = new THREE.Mesh(geo, core);
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: '#4a88ff', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(m, halo); g.position.set(x, 0.8, z); scene.add(g);
    const a = Math.random() * 6.28, sp = 1.5 + Math.random() * 1.5;
    list.push({ g, halo, x, z, y: 0.8, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 4.5, amt, t: 0 });
  }
  function remove(i) { const o = list[i]; scene.remove(o.g); o.halo.material.dispose(); list.splice(i, 1); }
  function update(dt) {
    const P = G.P;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i]; o.t += dt;
      if (o.t > LIFE) { remove(i); continue; }
      const dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz), want = !P.dead && P.mana < P.maxMana;
      if (want && o.t > 0.45 && d < MAGNET) {   // fly to the player
        const sp = 6 + (MAGNET - d) * 4; o.x += dx / (d || 1) * Math.min(d, sp * dt); o.z += dz / (d || 1) * Math.min(d, sp * dt); o.y += (1.0 - o.y) * Math.min(1, dt * 8); o.vy = 0;
      } else {   // pop out, then settle and bob
        o.vy -= 14 * dt; o.y += o.vy * dt; o.x += o.vx * dt; o.z += o.vz * dt; const k = Math.exp(-3 * dt); o.vx *= k; o.vz *= k;
        const rest = 0.5 + Math.sin(G.time * 3 + i) * 0.08; if (o.y < rest) { o.y = rest; o.vy = 0; }
      }
      if (want && o.t > 0.3 && Math.hypot(P.x - o.x, P.z - o.z) < TAKE) {
        G.addMana(o.amt); G.num(P.x, 2.4, P.z, '+' + o.amt + ' MANA', { txt: true, col: '#7aa8ff', small: true });
        fx.P.flash(P.x, 1.1, P.z, '#6aa8ff', 1.0, 0.15); sfx('pickup', 40); remove(i); continue;
      }
      const fade = o.t > LIFE - 3 ? 0.5 + 0.5 * Math.sin(o.t * 18) : 1;
      o.g.position.set(o.x, o.y + G.level.groundAt(o.x, o.z), o.z);   // o.y is a height above the floor o.halo.material.opacity = (0.25 + 0.12 * Math.sin(G.time * 6 + i)) * fade; o.g.visible = fade > 0.1;
      if (Math.random() < dt * 6) fx.P.add({ x: o.x, y: o.y, z: o.z, vy: 0.6, life: 0.5, size: 0.05, tile: 4, col: '#8ab8ff', k: 3 });
    }
  }
  function clear() { while (list.length) remove(list.length - 1); }
  return { mana, update, clear, list };
}
