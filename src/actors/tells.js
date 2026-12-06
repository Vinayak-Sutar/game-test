// Attack tells: how an enemy shows what is coming, on its body and in the air, instead of a timer painted on the floor.
// One consistent tell per attack kind (see logic/combat.js), so you learn to read the foe, not the ground:
//   strike — a white glint on the weapon or eye ~0.22 s before impact (and a bright ping)
//   thrust — a cold blue glint, a little earlier, with a sharp metallic ring
//   sweep  — dust kicked up low at the feet through the wind-up, and a low rumble
//   slam   — the long held pose; small tremor dust pops around it, a deep breath in
//   peril  — one red flare on the body at the start and again just before it lands, and a growl. Only a dodge works.
//   elemental charges (o.el) — the element gathers into the foe, so you can see which element and roughly how big.
// A feint (o.feint) has no glint: a readable bluff.
// Settings → Warnings: 'subtle' (default: tells only) or 'clear' (the old filling ground markers as well).
//
// warn(src, kind, dur, o) → a handle { kill, m } (the same shape as the ground markers: code that moves m or sets kill
// keeps working). src: anything with x, z (y, h, r, yaw/dir optional). o: { el, col, size, feint, pt: () => [x, y, z],
// decal: ['add' | 'lane', ...args for G.tele] (drawn only in 'clear' mode) }.
import * as THREE from 'three';
import { sfx } from '../core/audio.js';

const ELCOL = ['#ff8a3a', '#9fdcff', '#9be36b', '#ffe98a'];
const DUMMY = { position: { set() {} } };

function starTex() {   // a four-point glint: a hot core, long horizontal and vertical rays, short diagonals
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.9)'); r.addColorStop(0.35, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'lighter';
  const ray = (len, w, rot) => { g.save(); g.translate(64, 64); g.rotate(rot); const gr = g.createLinearGradient(-len / 2, 0, len / 2, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-len / 2, -w / 2, len, w); g.restore(); };
  ray(128, 5, 0); ray(128, 5, Math.PI / 2); ray(64, 3, Math.PI / 4); ray(64, 3, -Math.PI / 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createTells(G) {
  const { scene, particles, world } = G;
  const star = starTex(), glow = glowTex(), list = [], fx = [];
  // additive sprites wash out to white on bright ground, so a coloured tell gets a normal-blended halo under it (solid = true)
  const sprite = (map, col, solid) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: col, blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })); s.renderOrder = solid ? 11 : 12; s.visible = false; scene.add(s); return s; };
  const pool = [];
  function pop(map, col, x, y, z, size, dur, kind, solid = false) {
    let p = pool.find(q => !q.on && q.map === map && q.solid === solid); if (!p) { p = { s: sprite(map, col, solid), map, solid, on: false }; pool.push(p); }
    p.on = true; p.t = 0; p.dur = dur; p.size = size; p.kind = kind; p.s.material.color.set(col); p.s.position.set(x, y, z); p.s.visible = true; p.s.material.rotation = Math.random() * 0.6; fx.push(p);
  }
  const mode = () => (G.warnMode ? G.warnMode() : 'subtle');
  const ptOf = (h) => {
    if (h.o.pt) return h.o.pt();
    const s = h.src, a = s.dir ?? s.yaw ?? 0, r = (s.r || 0.5) * 0.9 + 0.15, y = (s.y || 0) + (s.hy || 0) + (s.fly ? s.fly : (s.h || 1.8) * 0.68);
    return [s.x + Math.sin(a) * r, y, s.z + Math.cos(a) * r];
  };
  const feet = (s) => [s.x, world.heightAt(s.x, s.z), s.z];

  function warn(src, kind, dur, o = {}) {
    const h = { kill: false, m: DUMMY, t: 0, dur, src, kind, o, glinted: false, started: false, tick: 0, size: o.size || Math.max(0.8, (src.r || 0.5) * 1.5) };
    if (mode() === 'clear' && o.decal && G.tele) { const d = G.tele[o.decal[0]](...o.decal.slice(1)); h.decal = d; h.m = d.m; }
    list.push(h); return h;
  }
  // a single flash, outside any attack (a foe's eyes flaring when it notices you, a boss phase change, a parry)
  function glint(x, y, z, col = '#ffffff', size = 1) { pop(star, col, x, y, z, size, 0.24, 'glint'); }

  function update(dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i], s = h.src;
      if (h.kill || (s && s.dead) || h.t > h.dur + 0.05) { if (h.decal) h.decal.kill = true; list.splice(i, 1); continue; }
      const rem = h.dur - h.t, [x, y, z] = ptOf(h), sz = h.size;
      if (!h.started) {
        h.started = true;
        if (h.kind === 'peril') { pop(glow, '#e01a0a', x, y, z, sz * 2.0, 0.4, 'flare', true); pop(glow, '#ff2a1a', x, y, z, sz * 2.4, 0.4, 'flare'); sfx('growl'); }
        else if (h.kind === 'sweep') sfx('sweepT');
        else if (h.kind === 'slam') sfx('inhale');
        else if (h.kind === 'thrust') sfx('draw');
      }
      const lead = h.kind === 'thrust' ? 0.26 : 0.22;
      if (!h.glinted && rem <= lead) {
        h.glinted = true;
        if (h.kind === 'strike' && !h.o.feint) { pop(star, '#ffffff', x, y, z, sz * 1.25, 0.24, 'glint'); sfx('glint'); }
        else if (h.kind === 'thrust' && !h.o.feint) { pop(glow, '#1f7fff', x, y, z, sz * 1.5, 0.3, 'glint', true); pop(star, '#8fd0ff', x, y, z, sz * 1.4, 0.28, 'glint'); sfx('ring'); }
        else if (h.kind === 'peril') { pop(glow, '#e01a0a', x, y, z, sz * 1.8, 0.28, 'flare', true); pop(glow, '#ff2a1a', x, y, z, sz * 2.0, 0.26, 'flare'); pop(star, '#ff6a50', x, y, z, sz * 1.2, 0.22, 'glint'); }
        else if (h.kind === 'sweep') { const [fx2, fy, fz] = feet(s); particles.puff(fx2, fy, fz, 10, '#9a8a70', { s: sz * 1.4 }); }
        else if (h.kind === 'slam') { const [fx2, fy, fz] = feet(s); particles.puff(fx2, fy, fz, 6, '#8a8478', { s: sz }); }
      }
      h.tick -= dt;
      if (h.tick <= 0) {
        if (h.kind === 'sweep' && h.t > h.dur * 0.3) {   // low dust thrown forward and sideways through the wind-up
          h.tick = 0.06; const [fx2, fy, fz] = feet(s), a = (s.dir ?? s.yaw ?? 0) + (Math.random() - 0.5) * 2.4, r = (s.r || 0.6) + Math.random() * 0.6;
          particles.add.spawn({ x: fx2 + Math.sin(a) * r, y: fy + 0.08, z: fz + Math.cos(a) * r, vx: Math.sin(a) * 2.4, vz: Math.cos(a) * 2.4, vy: 0.4, drag: 3, g: 2, life: 0.45, size: 0.12, a: 0.5, col: new THREE.Color('#a89a80') });
        } else if (h.kind === 'slam') {   // the ground trembles under it
          h.tick = 0.13; const [fx2, fy, fz] = feet(s), a = Math.random() * 6.28, r = (s.r || 0.6) + Math.random() * 1.2;
          particles.puff(fx2 + Math.sin(a) * r, fy, fz + Math.cos(a) * r, 1, '#8a8478', { s: 0.5 });
          particles.add.spawn({ x: fx2 + Math.sin(a) * r, y: fy + 0.05, z: fz + Math.cos(a) * r, vy: 2.2, g: 14, life: 0.35, size: 0.06, col: new THREE.Color('#6a5a48') });
        } else h.tick = 0.05;
      }
      if (h.o.el != null) {   // the element gathers in (faster as it nears)
        const c = new THREE.Color(ELCOL[h.o.el] || '#ffffff'), n = Math.random() < dt * (14 + 40 * (h.t / h.dur)) ? 1 : 0;
        for (let k = 0; k < n; k++) { const th = Math.random() * 6.28, ph = (Math.random() - 0.4) * 1.4, r = sz * (0.9 + Math.random() * 0.6), life = 0.3, ox = Math.cos(th) * r, oy = ph * r * 0.6, oz = Math.sin(th) * r;
          particles.add.spawn({ x: x + ox, y: y + oy, z: z + oz, vx: -ox / life, vy: -oy / life, vz: -oz / life, drag: 0, life, size: 0.07 + 0.05 * (h.t / h.dur), a: 1, col: c }); }
      }
      h.t += dt;
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i]; p.t += dt; const u = p.t / p.dur;
      if (u >= 1) { p.on = false; p.s.visible = false; fx.splice(i, 1); continue; }
      const k = p.kind === 'flare' ? Math.sin(u * Math.PI) : u < 0.3 ? u / 0.3 : 1 - (u - 0.3) / 0.7;
      p.s.scale.setScalar(p.size * (p.kind === 'flare' ? 0.7 + 0.5 * u : 0.4 + 0.9 * k)); p.s.material.opacity = p.solid ? k * 0.75 : k; p.s.material.rotation += dt * 1.5;
    }
  }
  function clear() { for (const h of list) if (h.decal) h.decal.kill = true; list.length = 0; }
  return { warn, glint, update, clear };
}
