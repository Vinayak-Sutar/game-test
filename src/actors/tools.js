// The nine tools in the world (data and ring maths: logic/tools.js). Thrown tools arc to the aim point; the Vine Hook
// and Leaf-rang fly along the aim; the Stone Ward is a shell around the Knight. Each has a cooldown; using one plays a
// quick off-hand throw on the Knight. See README "Tools".
// Using a tool works like Ashfall's grenade (begin / aim / release): a TAP throws at once at the nearest foe in range
// (a thrown tool follows it in flight), else straight ahead; HOLDING past HOLD_T shows a reticle (range ring, flight
// arc, blast circle, crosshair — or an aim line for the Hook and Leaf-rang) that you place, and letting go throws.
// Cancel with right-click, a dash, or (touch) by letting go on the ✕.
import * as THREE from 'three';
import { TOOLS, TOOL_ORDER, lobFlight, LOB_RANGE } from '../logic/tools.js';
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

  const HOLD_T = 0.16, DEAD = 0.18;
  const rangeOf = id => (TOOLS[id].kind === 'lob' ? LOB_RANGE : TOOLS[id].range || 8);
  let armed = null;   // { id, t, aiming, target: { x, z, track }, src }
  // where a tap would go: lob → the nearest foe in range (followed in flight); Hook → the nearest thing it can catch in
  // front; Leaf-rang → the nearest foe; else straight ahead
  function autoTarget(id) {
    const R = rangeOf(id), T = TOOLS[id], fy = P.yaw;
    if (id === 'hook') {
      let best = null, bd = R;
      const consider = (x, z, kind) => { const d = Math.hypot(x - P.x, z - P.z), a = Math.atan2(x - P.x, z - P.z); let da = a - fy; da = Math.atan2(Math.sin(da), Math.cos(da)); if (d < bd && d > 0.8 && Math.abs(da) < 1.2) { bd = d; best = { x, z, kind }; } };
      for (const e of G.enemies.list) if (!e.dead) consider(e.x, e.z, 'foe');
      for (const c of G.chemWorld.crates) consider(c.x, c.z, 'crate');
      for (const c of G.colliders) if (c.tree || c.anchor || c.kind === 'pillar') consider(c.x, c.z, 'anchor');
      if (best) return best;
    } else {
      const t = G.aim && G.aim.nearest(R); if (t) return { x: t.x, z: t.z, track: T.kind === 'lob' ? t.ref : null };
    }
    const k = T.kind === 'lob' ? 0.55 : 1; return { x: P.x + Math.sin(fy) * R * k, z: P.z + Math.cos(fy) * R * k };
  }
  // a held throw: src.abs = a ground point (mouse / crosshair), src.vec = { x, z, m } a direction and how far it is pushed
  function resolveAim(id, src) {
    const R = rangeOf(id);
    if (src && src.abs) { const dx = src.abs.x - P.x, dz = src.abs.z - P.z, d = Math.hypot(dx, dz); return d <= R ? { x: src.abs.x, z: src.abs.z } : { x: P.x + dx / d * R, z: P.z + dz / d * R }; }
    if (src && src.vec && src.vec.m > DEAD) { const l = Math.hypot(src.vec.x, src.vec.z) || 1, reach = TOOLS[id].kind === 'lob' ? Math.min(1, (src.vec.m - DEAD) / (1 - DEAD)) * R : R; return { x: P.x + src.vec.x / l * Math.max(1, reach), z: P.z + src.vec.z / l * Math.max(1, reach) }; }
    return autoTarget(id);
  }
  function begin() {
    const id = equipped, T = TOOLS[id];
    if (cd[id] > 0) { sfx('thunk', 0.3); G.denyTool && G.denyTool(); return false; }
    if (P.dashT > 0 || P.plunge || P.hp <= 0 || armed) return false;
    if (T.kind === 'self') { use({}); return false; }
    armed = { id, t: 0, aiming: false, target: null, src: null }; return true;
  }
  function aimFrom(src) { if (armed) armed.src = src; }
  function release() {
    if (!armed) return; const A = armed; armed = null;
    if (A.id !== equipped || cd[A.id] > 0) return;
    const tgt = A.aiming && A.target ? A.target : autoTarget(A.id);
    fire(A.id, tgt, A.aiming ? null : tgt.track);
  }
  function cancel() { if (!armed) return; armed = null; G.num && G.num(P.x, P.y + 2.4, P.z, 'cancelled', false, '#c9c0d8'); sfx('ui'); }
  // throw / cast the tool at a point (track: a foe a thrown tool follows in flight)
  function fire(id, tgt, track) {
    const T = TOOLS[id]; if (cd[id] > 0 || P.dashT > 0 || P.plunge || P.hp <= 0) return false;
    const ay = Math.atan2(tgt.x - P.x, tgt.z - P.z); P.yaw = ay; P.throwT = 0.32; P.drawing = false; P.atk = null; cd[id] = T.cd; const h = hand();
    if (T.kind === 'lob') {
      const f = lobFlight(P.x, P.z, tgt.x, tgt.z), m = new THREE.Mesh(potGeo[id], std(T.col, { emissive: T.col, emissiveIntensity: 0.4 })); m.castShadow = true; scene.add(m);
      lobs.push({ id, m, sx: h.x, sy: h.y, sz: h.z, px: P.x, pz: P.z, tx: f.x, tz: f.z, t: 0, dur: f.dur, peak: f.peak, track: track || null }); sfx('whoosh');
    } else if (id === 'hook') hook(ay);
    else if (id === 'rang') throwRang(ay, P.elem);
    return true;
  }

  // ---- the aim reticle (Ashfall's grenade aim, on the ground) ----
  const ret = new THREE.Group(); ret.visible = false; scene.add(ret);
  const flatMat = (o = 0.5) => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: o, depthWrite: false, toneMapped: false });
  const rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128).rotateX(-Math.PI / 2), flatMat(0.32)); ret.add(rangeRing);
  const blastFill = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), flatMat(0.1)); ret.add(blastFill);
  const blastRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), flatMat(0.7)); ret.add(blastRing);
  const cross = new THREE.Group(); for (const [x, z, w, d] of [[0.42, 0, 0.36, 0.07], [-0.42, 0, 0.36, 0.07], [0, 0.42, 0.07, 0.36], [0, -0.42, 0.07, 0.36]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), flatMat(0.95)); b.position.set(x, 0, z); cross.add(b); } ret.add(cross);
  // the flight arc: a trail of beads (reads at any zoom, unlike a 1 px line)
  const ARC_N = 20, arcLine = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), flatMat(0.85), ARC_N), arcM = new THREE.Matrix4(); arcLine.frustumCulled = false; scene.add(arcLine); arcLine.visible = false;
  const castLine = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), flatMat(0.6)); castLine.frustumCulled = false; scene.add(castLine); castLine.visible = false;
  const catchRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32).rotateX(-Math.PI / 2), flatMat(0.9)); scene.add(catchRing); catchRing.visible = false;
  function updReticle() {
    const A = armed, on = !!(A && A.aiming && A.target); ret.visible = on && TOOLS[A.id].kind === 'lob'; arcLine.visible = ret.visible; castLine.visible = on && TOOLS[A.id].kind === 'cast'; catchRing.visible = false;
    if (!on) return;
    const T = TOOLS[A.id], col = new THREE.Color(T.col), pulse = 0.65 + Math.sin(performance.now() * 0.007) * 0.2;
    for (const m of [rangeRing.material, blastFill.material, blastRing.material, castLine.material, catchRing.material, arcLine.material]) m.color.copy(col);
    for (const c of cross.children) c.material.color.copy(col);
    const t = A.target, gy = world.heightAt(t.x, t.z) + 0.06;
    if (T.kind === 'lob') {
      const R = rangeOf(A.id); rangeRing.position.set(P.x - t.x, world.heightAt(P.x, P.z) + 0.05 - gy, P.z - t.z); rangeRing.scale.setScalar(R);
      ret.position.set(t.x, gy, t.z); const r = T.r || 1; blastFill.scale.setScalar(r); blastRing.scale.setScalar(r); blastFill.material.opacity = 0.12 * pulse; blastRing.material.opacity = 0.75 * pulse;
      const h = hand(), f = lobFlight(P.x, P.z, t.x, t.z), drift = (performance.now() * 0.0012) % 1;
      for (let i = 0; i < ARC_N; i++) { const u = (i + drift) / ARC_N, s = 0.7 + 0.6 * Math.sin(u * Math.PI); arcM.makeScale(s, s, s).setPosition(h.x + (f.x - h.x) * u, h.y + (gy - h.y) * u + Math.sin(u * Math.PI) * f.peak, h.z + (f.z - h.z) * u); arcLine.setMatrixAt(i, arcM); }
      arcLine.instanceMatrix.needsUpdate = true;
    } else {
      const dx = t.x - P.x, dz = t.z - P.z, L = Math.min(Math.hypot(dx, dz), rangeOf(A.id)) || 0.1, a = Math.atan2(dx, dz);
      castLine.position.set(P.x, world.heightAt(P.x, P.z) + 0.08, P.z); castLine.rotation.y = a; castLine.scale.set(1, 1, A.id === 'hook' ? rangeOf('hook') : L); castLine.material.opacity = 0.55 * pulse;
      if (A.id === 'hook') { const c = hookTarget(a); if (c) { catchRing.visible = true; catchRing.position.set(c.x, world.heightAt(c.x, c.z) + 0.07, c.z); } }
    }
  }
  // what a hook thrown along `ay` would catch (same rules as hook())
  function hookTarget(ay) {
    const R = TOOLS.hook.range, dx = Math.sin(ay), dz = Math.cos(ay); let best = null, bd = R;
    const along = (x, z, r) => { const rx = x - P.x, rz = z - P.z, a = rx * dx + rz * dz; if (a < 0.3 || a > R) return null; return Math.abs(rx * dz - rz * dx) < r ? a : null; };
    for (const e of G.enemies.list) { if (e.dead) continue; const a = along(e.x, e.z, (e.r || 0.5) + 0.4); if (a != null && a < bd) { bd = a; best = e; } }
    for (const c of G.chemWorld.crates) { const a = along(c.x, c.z, 0.7); if (a != null && a < bd) { bd = a; best = c; } }
    for (const c of G.colliders) { if (!(c.tree || c.anchor || c.kind === 'pillar' || (!c.obj && c.r > 0.6 && !c.kind))) continue; const a = along(c.x, c.z, c.r + 0.3); if (a != null && a < bd) { bd = a; best = c; } }
    return best;
  }

  function equip(id) { if (!TOOLS[id] || id === equipped) return; prev = equipped; equipped = id; sfx('ui'); G.toast && G.toast(TOOLS[id].name, TOOLS[id].desc); }
  function swapPrev() { const p = prev; prev = equipped; equipped = p; sfx('ui'); G.toast && G.toast(TOOLS[equipped].name, ''); }
  // ctx: { aim: {x, z} } — the same aim the bow uses (cursor / crosshair point / stick / auto-aim on touch)
  function use(ctx) {
    const id = equipped, T = TOOLS[id];
    if (cd[id] > 0) { sfx('thunk', 0.3); return false; }
    if (P.dashT > 0 || P.plunge || P.hp <= 0) return false;
    if (id === 'ward') { cd[id] = T.cd; P.throwT = 0.2; P.ward = T.dur; shell.visible = true; sfx('thunk'); particles.burst(P.x, P.y + 1, P.z, 18, ['#d2c6b8', '#8a7f6e'], { s1: 4, up: 2, size: 0.1 }); return true; }
    const aim = ctx.aim || autoTarget(id); if (id === 'rang' && ctx.elem != null) { const e0 = P.elem; P.elem = ctx.elem; const r = fire(id, aim, null); P.elem = e0; return r; }
    return fire(id, aim, null);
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
    if (armed) { if (P.dashT > 0 || P.hp <= 0) cancel(); else { armed.t += dt; if (armed.t >= HOLD_T) armed.aiming = true; armed.target = armed.aiming ? resolveAim(armed.id, armed.src) : null; } }
    updReticle();
    P.throwT = Math.max(0, (P.throwT || 0) - dt); P.wardHitT = Math.max(0, (P.wardHitT || 0) - dt);
    if (P.ward > 0) { P.ward -= dt; shell.visible = P.ward > 0; shell.position.set(P.x, P.y + 1.0, P.z); shell.rotation.y += dt; shell.material.opacity = 0.32 + 0.1 * Math.sin(performance.now() * 0.01) * Math.min(1, P.ward);
      G.enemies.deflect(P.x, P.z, P.yaw, 1.7, Math.PI * 2);
      for (const e of G.enemies.list) if (!e.dead && e.st === 'lunge' && Math.hypot(e.x - P.x, e.z - P.z) < 1.5) { e.st = 'stagger'; e.t = 0.9; e.vx = e.vz = 0; G.num(e.x, e.y + 1.8, e.z, 'BLOCKED', false, '#d2c6b8'); sfx('thunk'); } }
    for (let i = lobs.length - 1; i >= 0; i--) { const L = lobs[i]; L.t += dt;
      if (L.track && !L.track.dead) { const f = lobFlight(L.px, L.pz, L.track.x, L.track.z); L.tx = f.x; L.tz = f.z; }   // a tapped throw follows its foe
      const u = Math.min(1, L.t / L.dur), gy = world.heightAt(L.tx, L.tz);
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
  return { equip, swapPrev, use, begin, aimFrom, release, cancel, autoTarget, update, reset, cd, get armed() { return armed; }, get equipped() { return equipped; }, get prev() { return prev; }, cdFrac: id => cd[id] / TOOLS[id].cd, pillars, snares };
}
