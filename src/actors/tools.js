// The nine tools in the world (data and ring maths: logic/tools.js). Thrown tools arc to the aim point; the Vine Hook
// and Leaf-rang fly along the aim; the Stone Ward is a shell around the Knight. Each has a cooldown; using one plays a
// quick off-hand throw on the Knight. See README "Tools".
import * as THREE from 'three';
import { TOOLS, TOOL_ORDER, lobFlight } from '../logic/tools.js';
import { M } from '../logic/chemistry.js';
import { newStatus, applyElement } from '../logic/elements.js';
import { sfx } from '../core/audio.js';

export function createTools(G) {
  const { scene, world, particles } = G, P = G.player.P, N = world.N;
  const cd = Object.fromEntries(TOOL_ORDER.map(id => [id, 0]));
  let equipped = 'ember', prev = 'frost';
  const lobs = [], snares = [], pillars = [], rangs = [], vines = [];
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true, ...o });
  const potGeo = { ember: new THREE.SphereGeometry(0.16, 8, 6), frost: new THREE.ConeGeometry(0.16, 0.28, 8), spore: new THREE.SphereGeometry(0.15, 7, 5), seed: new THREE.OctahedronGeometry(0.14, 0), root: new THREE.DodecahedronGeometry(0.15, 0), pillar: new THREE.DodecahedronGeometry(0.18, 0) };
  const hand = () => ({ x: P.x + Math.sin(P.yaw) * 0.35 + Math.cos(P.yaw) * 0.25, y: P.y + 1.45, z: P.z + Math.cos(P.yaw) * 0.35 - Math.sin(P.yaw) * 0.25 });

  // ---- the Stone Ward wraps G.hurtPlayer: while it stands, hits bounce off ----
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), std('#b8ad9c', { transparent: true, opacity: 0.4, depthWrite: false, emissive: '#3a3226', emissiveIntensity: 0.3 })); shell.visible = false; scene.add(shell);
  const hurt0 = G.hurtPlayer;
  G.hurtPlayer = (dmg, fx, fz, kind) => {
    if (P.ward > 0 && kind !== 'ground') { if (!P.wardHitT) { P.wardHitT = 0.15; sfx('thunk'); particles.burst(P.x, P.y + 1.2, P.z, 12, ['#d2c6b8', '#ffffff'], { s1: 5, size: 0.08 }); G.shake(0.15); } return false; }
    return hurt0(dmg, fx, fz, kind);
  };

  function equip(id) { if (!TOOLS[id] || id === equipped) return; prev = equipped; equipped = id; sfx('ui'); G.toast && G.toast(TOOLS[id].name, TOOLS[id].desc); }
  function swapPrev() { const p = prev; prev = equipped; equipped = p; sfx('ui'); G.toast && G.toast(TOOLS[equipped].name, ''); }
  // ctx: { aim: {x, z} } — the same aim the bow uses (cursor / crosshair point / stick / auto-aim on touch)
  function use(ctx) {
    const id = equipped, T = TOOLS[id];
    if (cd[id] > 0) { sfx('thunk', 0.3); return false; }
    if (P.dashT > 0 || P.plunge || P.hp <= 0) return false;
    const aim = ctx.aim || { x: P.x + Math.sin(P.yaw) * 6, z: P.z + Math.cos(P.yaw) * 6 };
    const ay = Math.atan2(aim.x - P.x, aim.z - P.z); P.yaw = ay; P.throwT = 0.32; P.drawing = false; P.atk = null;
    cd[id] = T.cd; const h = hand();
    if (T.kind === 'lob') {
      const f = lobFlight(P.x, P.z, aim.x, aim.z), m = new THREE.Mesh(potGeo[id], std(T.col, { emissive: T.col, emissiveIntensity: 0.4 })); m.castShadow = true; scene.add(m);
      lobs.push({ id, m, sx: h.x, sy: h.y, sz: h.z, tx: f.x, tz: f.z, t: 0, dur: f.dur, peak: f.peak }); sfx('whoosh');
    } else if (id === 'ward') { P.ward = T.dur; shell.visible = true; sfx('thunk'); particles.burst(P.x, P.y + 1, P.z, 18, ['#d2c6b8', '#8a7f6e'], { s1: 4, up: 2, size: 0.1 }); }
    else if (id === 'hook') hook(ay);
    else if (id === 'rang') throwRang(ay, ctx.elem ?? P.elem);
    return true;
  }

  // ---- thrown tools land ----
  function land(L) {
    const x = L.tx, z = L.tz, T = TOOLS[L.id];
    if (T.el != null) { G.elemental.areaElement(x, z, T.el, T.r, { long: L.id === 'seed' }); return; }
    if (L.id === 'root') {
      const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const v = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 5, 12, Math.PI * 1.2), std('#7a5a34')); v.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.4, 0, i); v.position.y = 0.05 + i * 0.03; g.add(v); }
      g.position.set(x, world.heightAt(x, z), z); scene.add(g); snares.push({ x, z, r: T.r, t: 12, g, held: null, holdT: 0 }); particles.burst(x, world.heightAt(x, z) + 0.2, z, 12, ['#7a5a34', '#9be36b'], { s1: 3, size: 0.07 }); sfx('thunk'); return;
    }
    if (L.id === 'pillar') raisePillar(x, z);
  }
  const pillarMat = std('#9a8f7e');
  function raisePillar(x, z) {
    if (pillars.length >= 3) sink(pillars[0]);
    const base = world.baseHeight(x, z), pond = world.ponds.find(p => Math.hypot(x - p.x, z - p.z) < p.r && base < p.level), w = pond ? { level: pond.level } : null,   // (looks under ice: a pillar on a floe is still a stepping stone)
      top = w ? w.level + 0.28 : base + 1.0, r = w ? 0.8 : 0.65, hgt = top - base + 0.2;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 1.08, Math.max(0.4, hgt), 7), pillarMat); m.castShadow = m.receiveShadow = true; scene.add(m);
    const p = { x, z, r, top, base, hgt, t: 14, grow: 0, m, stand: { x, z, r: r * 0.95, top: base }, col: null }; pillars.push(p); G.chemWorld.stands.push(p.stand);
    p.col = G.chemWorld.addCol({ x, z, r: r * 0.9, h: hgt, kind: 'pillar', obj: p, noBody: true });
    for (const e of G.enemies.list) if (!e.dead && Math.hypot(e.x - x, e.z - z) < r + 0.6) { G.enemies.hit(e, 14, e.x - x || 0.01, e.z - z, 8, { reaction: 'pillar' }); e.es = e.es || newStatus(); e.es.stun = Math.max(e.es.stun, 0.8); }   // knocked up
    particles.burst(x, base + 0.3, z, 22, ['#9a8f7e', '#6a6058', '#c8bfae'], { s1: 5, up: 4, size: 0.12, g: 12 }); G.shake(0.3); sfx('hit');
  }
  function sink(p) { p.t = Math.min(p.t, 0.6); }

  // ---- Vine Hook: the first thing along the aim within range ----
  function hook(ay) {
    const R = TOOLS.hook.range, dx = Math.sin(ay), dz = Math.cos(ay); let best = null, bd = R;
    const along = (x, z, r) => { const rx = x - P.x, rz = z - P.z, a = rx * dx + rz * dz; if (a < 0.3 || a > R) return null; const pp = Math.abs(rx * dz - rz * dx); return pp < r ? a : null; };
    for (const e of G.enemies.list) { if (e.dead) continue; const a = along(e.x, e.z, (e.r || 0.5) + 0.4); if (a != null && a < bd) { bd = a; best = { kind: 'foe', e }; } }
    for (const c of G.chemWorld.crates) { const a = along(c.x, c.z, 0.7); if (a != null && a < bd) { bd = a; best = { kind: 'crate', c }; } }
    for (const c of G.colliders) { if (!(c.tree || c.anchor || c.kind === 'pillar' || (!c.obj && c.r > 0.6 && !c.kind))) continue; const a = along(c.x, c.z, c.r + 0.3); if (a != null && a < bd) { bd = a; best = { kind: 'anchor', c }; } }
    const h = hand(), end = best ? (best.kind === 'foe' ? best.e : best.kind === 'crate' ? best.c : best.c) : { x: P.x + dx * R, z: P.z + dz * R };
    vine(h.x, h.y, h.z, end.x, world.heightAt(end.x, end.z) + 1, end.z); sfx('whoosh');
    if (!best) return;
    const tx = P.x + dx * 1.4, tz = P.z + dz * 1.4;
    if (best.kind === 'foe') { const e = best.e; e.pull = { tx, tz, t: 0.25 }; e.st = 'stagger'; e.t = 0.6; if (e.tele) { e.tele.kill = true; e.tele = null; } sfx('hit'); }
    else if (best.kind === 'crate') { best.c.pull = { tx, tz, t: 0.35 }; }
    else { const c = best.c, l = Math.hypot(c.x - P.x, c.z - P.z), stop = c.r + 0.75; P.zip = { tx: c.x - (c.x - P.x) / l * stop, tz: c.z - (c.z - P.z) / l * stop, t: 0 }; P.air = true; P.vy = 3.5; P.airDash = false; sfx('dash'); }
  }
  const vineMat = std('#5aa83a');
  function vine(x0, y0, z0, x1, y1, z1) {
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2), vineMat);
    m.position.set(x0, y0, z0); m.lookAt(x1, y1, z1); m.scale.set(1, 1, 0.01); scene.add(m); vines.push({ m, L, t: 0 });
  }

  // ---- Leaf-rang: out along the aim, back to the hand; cuts plants, hits foes, carries the arrow element ----
  const leafGeo = new THREE.ConeGeometry(0.28, 0.06, 3).rotateX(Math.PI / 2);
  function throwRang(ay, el) {
    if (rangs.length) return; const h = hand(), m = new THREE.Mesh(leafGeo, std('#a6d86b', { emissive: ['#ff7a3a', '#8fd8ff', '#9be36b', '#ffe27a'][el], emissiveIntensity: 0.6 })); m.castShadow = true; scene.add(m);
    rangs.push({ m, x: h.x, y: h.y - 0.3, z: h.z, dx: Math.sin(ay), dz: Math.cos(ay), out: 0, back: false, el, hitSet: new Set(), lastK: -1, lastFx: [h.x, h.z], spin: 0 }); sfx('whoosh');
  }
  function rangStep(r, dt) {
    const sp = 17; let vx, vz;
    if (!r.back) { vx = r.dx * sp; vz = r.dz * sp; r.out += sp * dt; if (r.out >= TOOLS.rang.range) r.back = true; }
    else { const tx = P.x - r.x, tz = P.z - r.z, l = Math.hypot(tx, tz) || 1; vx = tx / l * sp * 1.1; vz = tz / l * sp * 1.1; if (l < 0.8) return false; }
    r.x += vx * dt; r.z += vz * dt; r.y += ((world.heightAt(r.x, r.z) + 1.0) - r.y) * Math.min(1, dt * 6);
    r.m.position.set(r.x, r.y, r.z); r.spin += dt * 22; r.m.rotation.set(Math.PI / 2, 0, r.spin);
    const k = G.chem.idx(r.x, r.z);
    if (k >= 0 && k !== r.lastK) { r.lastK = k; G.chem.cut(k); G.chem.applyCell(k, r.el); }
    const far = Math.hypot(r.x - r.lastFx[0], r.z - r.lastFx[1]);
    if (r.el === 1 && world.waterAt(r.x, r.z) && !world.onIce(r.x, r.z) && far > 2.2) { G.elemental.arrowLand(r.x, r.z, 1); r.lastFx = [r.x, r.z]; }   // frost: an ice path across water
    if (r.el === 0 && far > 1.5) { G.bosses.arrowNear(r.x, r.y, r.z, 0); r.lastFx = [r.x, r.z]; }   // ember: lights braziers on the way
    for (const c of G.chemWorld.crystals) if (r.el === 3 && Math.hypot(c.x - r.x, c.z - r.z) < 0.8) G.chem.applyCell(c.k, 3);
    for (const e of G.enemies.list) if (!e.dead && !r.hitSet.has(e) && Math.hypot(e.x - r.x, e.z - r.z) < (e.r || 0.5) + 0.45) { r.hitSet.add(e); e.es = e.es || newStatus(); const rr = applyElement(e.es, r.el); G.enemies.hit(e, 10, e.x - r.x || 0.01, e.z - r.z, 3, { el: r.el }); if (rr) G.elemental.onEnemyHit(e, { el: r.el }); }
    for (const t of G.bosses.targets()) if (!r.hitSet.has(t.ref) && Math.hypot(t.x - r.x, t.z - r.z) < t.r + 0.4) { r.hitSet.add(t.ref); t.hit(10, t.x - r.x || 0.01, t.z - r.z, 2, { el: r.el }); }
    if (Math.random() < 0.7) particles.add.spawn({ x: r.x, y: r.y, z: r.z, vy: 0.2, drag: 3, life: 0.3, size: 0.07, col: new THREE.Color(['#ff7a3a', '#8fd8ff', '#9be36b', '#ffe27a'][r.el]) });
    return true;
  }

  function update(dt) {
    for (const id of TOOL_ORDER) cd[id] = Math.max(0, cd[id] - dt);
    P.throwT = Math.max(0, (P.throwT || 0) - dt); P.wardHitT = Math.max(0, (P.wardHitT || 0) - dt);
    if (P.ward > 0) { P.ward -= dt; shell.visible = P.ward > 0; shell.position.set(P.x, P.y + 1.0, P.z); shell.rotation.y += dt; shell.material.opacity = 0.32 + 0.1 * Math.sin(performance.now() * 0.01) * Math.min(1, P.ward);
      G.enemies.deflect(P.x, P.z, P.yaw, 1.7, Math.PI * 2);
      for (const e of G.enemies.list) if (!e.dead && e.st === 'lunge' && Math.hypot(e.x - P.x, e.z - P.z) < 1.5) { e.st = 'stagger'; e.t = 0.9; e.vx = e.vz = 0; G.num(e.x, e.y + 1.8, e.z, 'BLOCKED', false, '#d2c6b8'); sfx('thunk'); } }
    for (let i = lobs.length - 1; i >= 0; i--) { const L = lobs[i]; L.t += dt; const u = Math.min(1, L.t / L.dur), gy = world.heightAt(L.tx, L.tz);
      L.m.position.set(L.sx + (L.tx - L.sx) * u, L.sy + (gy + 0.1 - L.sy) * u + Math.sin(u * Math.PI) * L.peak, L.sz + (L.tz - L.sz) * u); L.m.rotation.x += dt * 9;
      if (u >= 1) { scene.remove(L.m); lobs.splice(i, 1); land(L); } }
    for (let i = snares.length - 1; i >= 0; i--) { const s = snares[i]; s.t -= dt;
      if (!s.held) { const e = G.enemies.list.find(e => !e.dead && Math.hypot(e.x - s.x, e.z - s.z) < s.r + (e.r || 0.5)); if (e) { s.held = e; s.holdT = 3; e.es = e.es || newStatus(); e.es.stun = 3; e.vx = e.vz = 0; if (e.tele) { e.tele.kill = true; e.tele = null; } G.num(e.x, e.y + 1.8, e.z, 'SNARED', false, '#c8955a'); sfx('thunk'); s.g.scale.setScalar(0.6); } }
      else { s.holdT -= dt; if (!s.held.dead) { s.g.position.set(s.held.x, world.heightAt(s.held.x, s.held.z), s.held.z); s.held.es.stun = Math.max(s.held.es.stun, 0.1); } if (s.holdT <= 0 || s.held.dead) s.t = 0; }
      if (s.t <= 0) { scene.remove(s.g); snares.splice(i, 1); } }
    for (let i = pillars.length - 1; i >= 0; i--) { const p = pillars[i]; p.t -= dt; const want = p.t > 0.6 ? 1 : Math.max(0, p.t / 0.6); p.grow += (want - p.grow) * (1 - Math.exp(-(want > p.grow ? 14 : 6) * dt));
      const h = Math.max(0.4, p.hgt); p.m.scale.y = Math.max(0.01, p.grow); p.m.position.set(p.x, p.base - 0.2 + h * p.grow / 2, p.z); p.stand.top = p.base - 0.2 + h * p.grow;
      if (p.t <= 0) { scene.remove(p.m); pillars.splice(i, 1); const si = G.chemWorld.stands.indexOf(p.stand); if (si >= 0) G.chemWorld.stands.splice(si, 1); G.chemWorld.dropCol(p.col); } }
    for (let i = rangs.length - 1; i >= 0; i--) if (!rangStep(rangs[i], dt)) { scene.remove(rangs[i].m); rangs.splice(i, 1); sfx('ui'); }
    for (let i = vines.length - 1; i >= 0; i--) { const v = vines[i]; v.t += dt; const k = v.t < 0.12 ? v.t / 0.12 : Math.max(0, 1 - (v.t - 0.12) / 0.2); v.m.scale.z = Math.max(0.01, v.L * k); if (v.t > 0.32) { scene.remove(v.m); vines.splice(i, 1); } }
    // pulls (hooked foes, crates)
    for (const e of G.enemies.list) if (e.pull) { e.pull.t -= dt; const k = 1 - Math.exp(-14 * dt); e.x += (e.pull.tx - e.x) * k; e.z += (e.pull.tz - e.z) * k; e.vx = e.vz = 0; if (e.pull.t <= 0) e.pull = null; }
    for (const c of G.chemWorld.crates) if (c.pull) { c.pull.t -= dt; const k = 1 - Math.exp(-10 * dt); c.x += (c.pull.tx - c.x) * k; c.z += (c.pull.tz - c.z) * k; c.y0 = world.baseHeight(c.x, c.z); if (c.pull.t <= 0) c.pull = null; }
  }
  function reset() { for (const id of TOOL_ORDER) cd[id] = 0; for (const p of pillars) p.t = Math.min(p.t, 0.6); }
  return { equip, swapPrev, use, update, reset, cd, get equipped() { return equipped; }, get prev() { return prev; }, cdFrac: id => cd[id] / TOOLS[id].cd, pillars, snares };
}
