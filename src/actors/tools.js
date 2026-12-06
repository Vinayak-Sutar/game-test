// The nine tools in the world (data and ring maths: logic/tools.js). Each has its own job and its own feel:
//   Ember Pot   — a firebomb: blast + knockback, leaves a burning pool      Frost Bell — a freezing shockwave + ice spikes
//   Spore Pouch — poison cloud + bouncy fungus caps you can jump on          Sunseed    — a light beacon: pulses daze foes,
//   Root Snare  — roots drag every foe in reach into a vortex and hold them               heal you, charge crystals
//   Vine Hook   — the traversal tool: zip to trees / rocks / posts / walls, jump mid-zip to FLING, chain it in the air;
//                 yanks small foes, flies you to big ones with a kick (cooldown 0.5 s)
//   Stone Ward  — shell: a hit as it forms = PARRY; press again (or wait) to burst it into shards, stronger per hit taken
//   Leaf-rang   — flies to the aim point, spins there as a buzzsaw, comes back (hits both ways); catch it = fast reload
//   Earth Wall  — a 5 m stepped rampart across the throw (knocks foes away, blocks foes / shots / beams, climbable);
//                 on water it becomes a bridge along the throw
// Using a tool works like Ashfall's grenade (begin / aim / release): a TAP throws at once at the nearest foe in range
// (a thrown tool follows it in flight), else straight ahead; HOLDING past HOLD_T shows a reticle (range ring, flight
// arc, blast circle / wall outline, or an aim line for the Hook and Leaf-rang) that you place, and letting go throws.
// Cancel with right-click, a dash, or (touch) by letting go on the ✕. See README "Tools".
import * as THREE from 'three';
import { TOOLS, TOOL_ORDER, lobFlight, LOB_RANGE } from '../logic/tools.js';
import { M } from '../logic/chemistry.js';
import { newStatus, applyElement } from '../logic/elements.js';
import { sfx } from '../core/audio.js';

const TAU = Math.PI * 2, ECOL = ['#ff7a3a', '#8fd8ff', '#9be36b', '#ffe27a'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// what fungus caps can sprout on
const SPROUTS = new Set([M.NONE, M.GRASS, M.DRY, M.MOSS, M.MUD, M.ASH, M.STONE, M.FUNGUS, M.SAP]);

export function createTools(G) {
  const { scene, world, particles } = G, P = G.player.P;
  const cd = Object.fromEntries(TOOL_ORDER.map(id => [id, 0]));
  let equipped = 'ember', prev = 'frost';
  const lobs = [], snares = [], walls = [], rangs = [], vines = [], pools = [], spikes = [], waves = [], suns = [], shards = [];
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true, ...o });
  const glow = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false, ...o });
  const potGeo = { ember: new THREE.SphereGeometry(0.16, 8, 6), frost: new THREE.ConeGeometry(0.16, 0.28, 8), spore: new THREE.SphereGeometry(0.15, 7, 5), seed: new THREE.OctahedronGeometry(0.14, 0), root: new THREE.DodecahedronGeometry(0.15, 0), pillar: new THREE.DodecahedronGeometry(0.2, 0) };
  const hand = () => ({ x: P.x + Math.sin(P.yaw) * 0.35 + Math.cos(P.yaw) * 0.25, y: P.y + 1.45, z: P.z + Math.cos(P.yaw) * 0.35 - Math.sin(P.yaw) * 0.25 });
  const foes = () => G.enemies.list.filter(e => !e.dead);
  const bossesIn = (x, z, r) => G.bosses.targets().filter(t => Math.hypot(t.x - x, t.z - z) - t.r < r);
  const stun = (e, t) => { e.es = e.es || newStatus(); e.es.stun = Math.max(e.es.stun, t); e.vx = e.vz = 0; if (e.tele) { e.tele.kill = true; e.tele = null; } };
  const pondAt = (x, z) => { const b = world.baseHeight(x, z); return world.ponds.find(p => Math.hypot(x - p.x, z - p.z) < p.r && b < p.level) || null; };   // looks under ice too

  // ---- shared juice: an expanding ground ring ----
  const waveGeo = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
  function ring(x, z, r, col, dur = 0.35, y) { const m = new THREE.Mesh(waveGeo, glow(col, { opacity: 0.9, side: THREE.DoubleSide })); m.position.set(x, (y ?? world.heightAt(x, z)) + 0.1, z); m.renderOrder = 4; scene.add(m); waves.push({ m, r, t: 0, dur }); }

  // ---- Stone Ward: wraps G.hurtPlayer. A hit in the first PARRY_T = perfect parry; every hit taken charges the burst ----
  const PARRY_T = 0.35;
  const shellMat = std('#b8ad9c', { transparent: true, opacity: 0.45, depthWrite: false, emissive: '#3a3226', emissiveIntensity: 0.3 });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), shellMat); shell.visible = false; scene.add(shell);
  const hurt0 = G.hurtPlayer;
  G.hurtPlayer = (dmg, fx, fz, kind) => {
    const k = kind && typeof kind === 'object' ? kind.kind : kind;
    if (P.ward > 0 && k !== 'ground' && k !== 'sweep' && k !== 'peril') { wardTake(); return true; }   // (true: the blow is spent on the shell)
    return hurt0(dmg, fx, fz, kind);
  };
  function wardTake() {
    if (P.wardHitT > 0) return; P.wardHitT = 0.12;
    if (P.wardAge < PARRY_T) {   // perfect parry: everything close is knocked back and dazed
      P.wardStore += 3; G.num(P.x, P.y + 2.6, P.z, 'PARRY!', true, '#fff4d0'); G.hitstop(0.12); G.slowmo && G.slowmo(0.45, 0.3); G.shake(0.4); G.flash(P.x, P.y + 1.2, P.z, '#fff0c8', 10, 0.3); sfx('perfect'); sfx('clink');
      for (const e of foes()) if (Math.hypot(e.x - P.x, e.z - P.z) < 4.5) { G.enemies.hit(e, 12, e.x - P.x || 0.01, e.z - P.z, 9); stun(e, 1.6); }
      for (const t of bossesIn(P.x, P.z, 4)) t.hit(18, t.x - P.x || 0.01, t.z - P.z, 4);
      ring(P.x, P.z, 4.5, '#fff4d0', 0.35);
    } else { P.wardStore += 1; sfx('clink'); G.shake(0.15); G.num(P.x, P.y + 2.4, P.z, '+' + P.wardStore, false, '#d2c6b8'); }
    particles.burst(P.x, P.y + 1.2, P.z, 14, ['#d2c6b8', '#ffffff'], { s1: 5, size: 0.08 });
  }
  function wardUp() {
    const T = TOOLS.ward; cd.ward = T.cd; P.throwT = 0.2; P.ward = T.dur; P.wardAge = 0; P.wardStore = 0; shell.visible = true; shell.scale.setScalar(0.4);
    sfx('thunk'); sfx('rumble'); particles.burst(P.x, P.y + 1, P.z, 18, ['#d2c6b8', '#8a7f6e'], { s1: 4, up: 2, size: 0.1 });
  }
  const shardGeo = new THREE.TetrahedronGeometry(0.16, 0), shardMat = std('#b8ad9c', { emissive: '#ffcf8a', emissiveIntensity: 0.25 });
  function wardBurst() {
    const pow = P.wardStore || 0, n = 16, dmg = 8 + pow * 5; P.ward = 0; shell.visible = false;
    for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * 0.15, m = new THREE.Mesh(shardGeo, shardMat); m.castShadow = true; scene.add(m); shards.push({ m, x: P.x, y: P.y + 1, z: P.z, vx: Math.sin(a) * 15, vz: Math.cos(a) * 15, vy: 1.5 + Math.random() * 2, t: 0.5, dmg, hit: new Set() }); }
    G.enemies.deflect(P.x, P.z, P.yaw, 2.5, TAU);
    G.shake(0.3 + Math.min(0.4, pow * 0.06)); if (pow >= 3) G.hitstop(0.06); sfx('shatter'); G.flash(P.x, P.y + 1, P.z, '#ffdca0', 10 + pow * 3, 0.3); ring(P.x, P.z, 3.5, '#d2c6b8', 0.3);
    particles.burst(P.x, P.y + 1, P.z, 26, ['#d2c6b8', '#8a7f6e', '#ffffff'], { s1: 7, up: 2, size: 0.11, g: 10 });
    G.num(P.x, P.y + 2.6, P.z, pow ? 'BURST ×' + pow : 'BURST', pow >= 3, '#e8dcc8');
  }

  // ---- aiming (Ashfall's grenade) ----
  const HOLD_T = 0.16, DEAD = 0.18;
  const rangeOf = id => (TOOLS[id].kind === 'lob' ? LOB_RANGE : TOOLS[id].range || 8);
  let armed = null;   // { id, t, aiming, target: { x, z, track }, src }
  // where a tap would go: lob → the nearest foe in range (followed in flight); Hook → the nearest thing it can catch in
  // front; Leaf-rang → the nearest foe; else straight ahead
  function autoTarget(id) {
    const R = rangeOf(id), T = TOOLS[id], fy = P.yaw;
    if (id === 'hook') {
      let best = null, bd = R;
      const consider = (x, z, kind) => { const d = Math.hypot(x - P.x, z - P.z), a = Math.atan2(x - P.x, z - P.z); let da = a - fy; da = Math.atan2(Math.sin(da), Math.cos(da)); if (d < bd && d > 0.9 && Math.abs(da) < 1.2) { bd = d; best = { x, z, kind }; } };
      for (const e of foes()) consider(e.x, e.z, 'foe');
      for (const t of G.bosses.targets()) consider(t.x, t.z, 'boss');
      for (const c of G.chemWorld.crates) consider(c.x, c.z, 'crate');
      for (const c of G.colliders) if (isAnchor(c)) consider(c.x, c.z, 'anchor');
      if (best) return best;
    } else {
      const t = G.aim && G.aim.nearest(R, true); if (t) return { x: t.x, z: t.z, track: T.kind === 'lob' ? t.ref : null };
    }
    const k = T.kind === 'lob' ? 0.55 : 1; return { x: P.x + Math.sin(fy) * R * k, z: P.z + Math.cos(fy) * R * k };
  }
  // a held throw: src.abs = a ground point (mouse / crosshair), src.vec = { x, z, m } a direction and how far it is pushed
  function resolveAim(id, src) {
    const R = rangeOf(id), push = TOOLS[id].kind === 'lob' || id === 'rang';
    if (src && src.abs) { const dx = src.abs.x - P.x, dz = src.abs.z - P.z, d = Math.hypot(dx, dz); return d <= R ? { x: src.abs.x, z: src.abs.z } : { x: P.x + dx / d * R, z: P.z + dz / d * R }; }
    if (src && src.vec && src.vec.m > DEAD) { const l = Math.hypot(src.vec.x, src.vec.z) || 1, reach = push ? Math.min(1, (src.vec.m - DEAD) / (1 - DEAD)) * R : R; return { x: P.x + src.vec.x / l * Math.max(1, reach), z: P.z + src.vec.z / l * Math.max(1, reach) }; }
    return autoTarget(id);
  }
  function begin() {
    const id = equipped, T = TOOLS[id];
    if (id === 'ward' && P.ward > 0) { wardBurst(); return false; }   // press again: burst now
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
      const f = lobFlight(P.x, P.z, tgt.x, tgt.z), m = new THREE.Mesh(potGeo[id], std(T.col, { emissive: T.col, emissiveIntensity: 0.6 })); m.castShadow = true; scene.add(m);
      lobs.push({ id, m, sx: h.x, sy: h.y, sz: h.z, px: P.x, pz: P.z, tx: f.x, tz: f.z, t: 0, dur: f.dur, peak: f.peak, track: track || null, ay, col: new THREE.Color(T.col) }); sfx('whoosh');
    } else if (id === 'hook') hook(ay);
    else if (id === 'rang') throwRang(ay, P.elem, Math.hypot(tgt.x - P.x, tgt.z - P.z));
    return true;
  }

  // ---- the aim reticle (Ashfall's grenade aim, on the ground) ----
  const ret = new THREE.Group(); ret.visible = false; scene.add(ret);
  const flatMat = (o = 0.5) => glow('#ffffff', { opacity: o });
  const rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128).rotateX(-Math.PI / 2), flatMat(0.32)); ret.add(rangeRing);
  const blastFill = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), flatMat(0.1)); ret.add(blastFill);
  const blastRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), flatMat(0.7)); ret.add(blastRing);
  const wallGhost = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flatMat(0.3)); ret.add(wallGhost);
  const wallEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, toneMapped: false })); wallGhost.add(wallEdge);
  const cross = new THREE.Group(); for (const [x, z, w, d] of [[0.42, 0, 0.36, 0.07], [-0.42, 0, 0.36, 0.07], [0, 0.42, 0.07, 0.36], [0, -0.42, 0.07, 0.36]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), flatMat(0.95)); b.position.set(x, 0, z); cross.add(b); } ret.add(cross);
  // the flight arc: a trail of beads (reads at any zoom, unlike a 1 px line)
  const ARC_N = 20, arcLine = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), flatMat(0.85), ARC_N), arcM = new THREE.Matrix4(); arcLine.frustumCulled = false; scene.add(arcLine); arcLine.visible = false;
  const castLine = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), flatMat(0.6)); castLine.frustumCulled = false; scene.add(castLine); castLine.visible = false;
  const catchRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32).rotateX(-Math.PI / 2), flatMat(0.9)); scene.add(catchRing); catchRing.visible = false;
  function updReticle() {
    const A = armed, on = !!(A && A.aiming && A.target), T = on ? TOOLS[A.id] : null;
    ret.visible = on && (T.kind === 'lob' || A.id === 'rang'); arcLine.visible = on && T.kind === 'lob'; castLine.visible = on && T.kind === 'cast'; catchRing.visible = false;
    if (!on) return;
    const col = new THREE.Color(T.col), pulse = 0.65 + Math.sin(performance.now() * 0.007) * 0.2;
    for (const m of [rangeRing.material, blastFill.material, blastRing.material, castLine.material, catchRing.material, arcLine.material, wallGhost.material, wallEdge.material]) m.color.copy(col);
    for (const c of cross.children) c.material.color.copy(col);
    const t = A.target, gy = world.heightAt(t.x, t.z) + 0.06, a = Math.atan2(t.x - P.x, t.z - P.z);
    const isWall = A.id === 'pillar'; wallGhost.visible = isWall; blastFill.visible = blastRing.visible = !isWall; rangeRing.visible = T.kind === 'lob'; cross.visible = T.kind === 'lob';
    if (T.kind === 'lob') {
      const R = rangeOf(A.id); rangeRing.position.set(P.x - t.x, world.heightAt(P.x, P.z) + 0.05 - gy, P.z - t.z); rangeRing.scale.setScalar(R);
      ret.position.set(t.x, gy, t.z); const r = T.r || 1; blastFill.scale.setScalar(r); blastRing.scale.setScalar(r); blastFill.material.opacity = 0.12 * pulse; blastRing.material.opacity = 0.75 * pulse;
      if (isWall) { const br = !!pondAt(t.x, t.z); wallGhost.rotation.y = a; wallGhost.scale.set(br ? 1.5 : 5, 1, br ? 7 : 1.1); wallGhost.material.opacity = 0.22 * pulse; }
      const h = hand(), f = lobFlight(P.x, P.z, t.x, t.z), drift = (performance.now() * 0.0012) % 1;
      for (let i = 0; i < ARC_N; i++) { const u = (i + drift) / ARC_N, s = 0.7 + 0.6 * Math.sin(u * Math.PI); arcM.makeScale(s, s, s).setPosition(h.x + (f.x - h.x) * u, h.y + (gy - h.y) * u + Math.sin(u * Math.PI) * f.peak, h.z + (f.z - h.z) * u); arcLine.setMatrixAt(i, arcM); }
      arcLine.instanceMatrix.needsUpdate = true;
    } else {
      const L = clamp(Math.hypot(t.x - P.x, t.z - P.z), 0.1, rangeOf(A.id));
      castLine.position.set(P.x, world.heightAt(P.x, P.z) + 0.08, P.z); castLine.rotation.y = a; castLine.material.opacity = 0.55 * pulse;
      if (A.id === 'hook') { castLine.scale.set(1, 1, rangeOf('hook')); const c = hookScan(a); if (c) { catchRing.visible = true; catchRing.position.set(c.x, world.heightAt(c.x, c.z) + 0.07, c.z); catchRing.scale.setScalar(c.kind === 'boss' ? 2 : 1); } }
      else {   // Leaf-rang: the line to where it will spin, and the buzzsaw circle there
        const ap = clamp(L, 4, rangeOf('rang')), x = P.x + Math.sin(a) * ap, z = P.z + Math.cos(a) * ap; castLine.scale.set(1, 1, ap);
        ret.position.set(x, world.heightAt(x, z) + 0.06, z); blastFill.scale.setScalar(1.4); blastRing.scale.setScalar(1.4); blastFill.material.opacity = 0.1 * pulse; blastRing.material.opacity = 0.7 * pulse;
      }
    }
  }

  function equip(id) { if (!TOOLS[id] || id === equipped) return; prev = equipped; equipped = id; sfx('ui'); G.toast && G.toast(TOOLS[id].name, TOOLS[id].desc); }
  function swapPrev() { const p = prev; prev = equipped; equipped = p; sfx('ui'); G.toast && G.toast(TOOLS[equipped].name, ''); }
  // ctx: { aim: {x, z}, elem } — instant use (tests, the Dev panel)
  function use(ctx) {
    const id = equipped;
    if (id === 'ward' && P.ward > 0) { wardBurst(); return true; }
    if (cd[id] > 0) { sfx('thunk', 0.3); return false; }
    if (P.dashT > 0 || P.plunge || P.hp <= 0) return false;
    if (id === 'ward') { wardUp(); return true; }
    const aim = ctx.aim || autoTarget(id); if (id === 'rang' && ctx.elem != null) { const e0 = P.elem; P.elem = ctx.elem; const r = fire(id, aim, null); P.elem = e0; return r; }
    return fire(id, aim, null);
  }

  // ---- thrown tools land ----
  function land(L) {
    const x = L.tx, z = L.tz;
    if (L.id === 'ember') firebomb(x, z);
    else if (L.id === 'frost') frostBell(x, z);
    else if (L.id === 'spore') sporeBurst(x, z);
    else if (L.id === 'seed') sunseed(x, z);
    else if (L.id === 'root') rootSnare(x, z);
    else if (L.id === 'pillar') raiseWall(x, z, L.ay);
  }

  // Ember Pot: blast + knockback + a burning pool
  const poolGeo = new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2);
  function firebomb(x, z) {
    const r = TOOLS.ember.r, y = world.heightAt(x, z);
    G.elemental.areaElement(x, z, 0, r);
    for (const e of foes()) { const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) || 0.01; if (d < r + 0.6) { G.enemies.hit(e, 14, dx || 0.01, dz, 8); const k = r + 1.6; e.pull = { tx: x + dx / d * k, tz: z + dz / d * k, t: 0.22 }; } }   // blown clear of the blast
    for (const t of bossesIn(x, z, r)) t.hit(12, t.x - x || 0.01, t.z - z, 3, { el: 0 });
    G.flash(x, y + 1, z, '#ff8a3a', 12, 0.4); G.shake(0.4); G.hitstop(0.05); sfx('boom'); ring(x, z, r + 0.6, '#ffb070', 0.3);
    particles.burst(x, y + 0.5, z, 34, ['#ffd27a', '#ff7a2a', '#ff4a1a', '#3a2a24'], { s1: 7, up: 6, size: 0.16, l1: 0.9, g: 5 });
    if (!world.waterAt(x, z)) { const m = new THREE.Mesh(poolGeo, glow('#ff6a1a', { opacity: 0.5, blending: THREE.AdditiveBlending })); m.position.set(x, y + 0.05, z); m.scale.setScalar(r * 0.8); m.renderOrder = 3; scene.add(m); pools.push({ x, z, y, r: r * 0.8, t: 4.5, tick: 0.2, m }); }
  }
  // Frost Bell: a ringing shockwave — foes in it freeze solid (a hit shatters them), ice spikes, a wide floe on water
  const spikeGeo = new THREE.ConeGeometry(0.17, 1, 5).translate(0, 0.5, 0), spikeMat = std('#cdefff', { emissive: '#4aa8e0', emissiveIntensity: 0.4, transparent: true, opacity: 0.88 });
  function frostBell(x, z) {
    const r = TOOLS.frost.r, y = world.heightAt(x, z), w = world.waterAt(x, z);
    G.elemental.areaElement(x, z, 1, r);
    if (w) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, fx = x + Math.sin(a) * 2.2, fz = z + Math.cos(a) * 2.2; if (world.waterAt(fx, fz) && !world.onIce(fx, fz)) G.elemental.arrowLand(fx, fz, 1); }
    for (const e of foes()) if (Math.hypot(e.x - x, e.z - z) < r + e.r) { e.es = e.es || newStatus(); e.es.frozen = Math.max(e.es.frozen, 3.2); e.es.chill = 0; e.es.burn = 0; stun(e, 0); G.num(e.x, e.y + 2.1, e.z, 'FROZEN', true, '#bfeaff'); }
    for (const t of bossesIn(x, z, r)) t.hit(10, t.x - x || 0.01, t.z - z, 1, { el: 1 });
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + Math.random() * 0.3, d = r * (0.35 + Math.random() * 0.6), sx = x + Math.sin(a) * d, sz = z + Math.cos(a) * d, m = new THREE.Mesh(spikeGeo, spikeMat);
      m.position.set(sx, world.heightAt(sx, sz) - 0.05, sz); m.rotation.set(0.4 * Math.cos(a), Math.random() * 6, -0.4 * Math.sin(a)); m.scale.set(1, 0.01, 1); m.castShadow = true; scene.add(m); spikes.push({ m, t: 0, delay: d * 0.05, life: 1.3, h: 0.6 + Math.random() * 0.8 }); }
    G.flash(x, y + 1, z, '#9fdcff', 8, 0.35); G.shake(0.3); sfx('chime'); ring(x, z, r, '#bfeaff', 0.35); ring(x, z, r * 0.6, '#ffffff', 0.25);
    particles.burst(x, y + 0.4, z, 26, ['#ffffff', '#bfeaff', '#8fd8ff'], { s1: 6, up: 3, size: 0.09, g: 4 });
  }
  // Spore Pouch: the poison cloud, plus fungus caps you (and the foes standing there) bounce on
  function sporeBurst(x, z) {
    const r = TOOLS.spore.r, y = world.heightAt(x, z);
    G.elemental.areaElement(x, z, 2, r);
    if (!world.waterAt(x, z)) { let n = 0;
      for (const [ox, oz] of [[0, 0], [1.3, 0.4], [-1.1, 0.9], [0.2, -1.4], [-0.9, -0.8]]) { const px = x + ox, pz = z + oz, k = G.chem.idx(px, pz); if (k < 0 || world.waterAt(px, pz) || !SPROUTS.has(G.chem.mat[k])) continue; G.chem.temp(k, M.FUNGUS, 10); n++; }
      if (n) G.num(x, y + 1.8, z, 'BOUNCE CAPS', false, '#d07a4a'); }
    for (const e of foes()) if (Math.hypot(e.x - x, e.z - z) < r + e.r) { stun(e, 0.7); e.pop = 1.4; }
    G.shake(0.15); sfx('poof'); ring(x, z, r, '#9be36b', 0.4);
    particles.burst(x, y + 0.4, z, 30, ['#9be36b', '#c8f08a', '#5a8a2a'], { s1: 3, up: 2.5, size: 0.14, l1: 1.2, g: -0.5 });
  }
  // Sunseed: a beacon of light — pulses daze and mark foes, heal you, charge crystals
  const beamGeo = new THREE.CylinderGeometry(0.4, 0.75, 14, 14, 1, true).translate(0, 7, 0), coreGeo = new THREE.OctahedronGeometry(0.24, 0);
  function sunseed(x, z) {
    const r = TOOLS.seed.r, y = world.heightAt(x, z);
    G.elemental.areaElement(x, z, 3, r);
    const beam = new THREE.Mesh(beamGeo, glow('#ffe7a0', { opacity: 0.22, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.set(x, y, z); scene.add(beam);
    const core = new THREE.Mesh(coreGeo, std('#fff2b0', { emissive: '#ffd24a', emissiveIntensity: 2.2 })); core.position.set(x, y + 0.6, z); scene.add(core);
    suns.push({ x, z, y, r, t: 9, pulse: 0.15, beam, core });
    G.flash(x, y + 1.5, z, '#ffe27a', 9, 0.4); sfx('sun');
  }
  function sunPulse(s) {
    ring(s.x, s.z, s.r, '#ffe27a', 0.5); sfx('sun'); G.flash(s.x, s.y + 1.2, s.z, '#ffe8a8', 5, 0.25);
    for (const e of foes()) if (Math.hypot(e.x - s.x, e.z - s.z) < s.r + e.r) { e.es = e.es || newStatus(); applyElement(e.es, 3); stun(e, 0.6); G.enemies.hit(e, 4, e.x - s.x || 0.01, e.z - s.z, 1.5, { el: 3 }); }
    for (const t of bossesIn(s.x, s.z, s.r)) t.hit(5, t.x - s.x || 0.01, t.z - s.z, 0, { el: 3 });
    for (const c of G.chemWorld.crystals) if (Math.hypot(c.x - s.x, c.z - s.z) < s.r) G.chem.applyCell(c.k, 3);
    if (Math.hypot(P.x - s.x, P.z - s.z) < s.r && P.hp > 0 && P.hp < P.max) { const h = Math.min(4, P.max - P.hp); P.hp += h; G.num(P.x, P.y + 2.3, P.z, '+' + h, false, '#9be36b'); }
  }
  // Root Snare: roots burst up and drag every foe in reach into a vortex, then hold them; the rest stays a trap
  const tendrilGeo = new THREE.ConeGeometry(0.13, 1.6, 5).translate(0, 0.8, 0), rootMat = std('#7a5a34', { emissive: '#2a1a08', emissiveIntensity: 0.3 });
  function rootSnare(x, z) {
    const T = TOOLS.root, r = T.r, y = world.heightAt(x, z), g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    const tend = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, m = new THREE.Mesh(tendrilGeo, rootMat); m.position.set(Math.sin(a) * r * 0.85, -0.05, Math.cos(a) * r * 0.85); m.castShadow = true; m.scale.set(1, 0.01, 1); g.add(m); tend.push({ m, a, ph: Math.random() * 6 }); }
    for (let i = 0; i < 5; i++) { const v = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 5, 12, Math.PI * 1.3), rootMat); v.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.4, 0, i * 1.3); v.position.y = 0.05 + i * 0.04; g.add(v); }
    const s = { x, z, r, t: 6, age: 0, g, tend, grab: [] }; snares.push(s);
    for (const e of foes()) if (Math.hypot(e.x - x, e.z - z) < r + e.r) grab(s, e);
    for (const t of bossesIn(x, z, r)) t.hit(10, x - t.x || 0.01, z - t.z, 0);
    G.shake(0.3); sfx('roots'); ring(x, z, r, '#c8955a', 0.35);
    particles.burst(x, y + 0.2, z, 24, ['#7a5a34', '#9be36b', '#5a4024'], { s1: 4, up: 3, size: 0.09, g: 10 });
    if (s.grab.length > 1) G.num(x, y + 2.4, z, 'ROOTED ×' + s.grab.length, true, '#c8955a');
  }
  function grab(s, e) { s.grab.push({ e, hold: 3.2, rr: 0.35 + s.grab.length * 0.45 }); stun(e, 3.4); G.enemies.hit(e, 6, s.x - e.x || 0.01, s.z - e.z, 0); if (s.grab.length === 1) G.num(e.x, e.y + 1.8, e.z, 'ROOTED', false, '#c8955a'); }

  // Earth Wall: a stepped rampart across the throw (a bridge along it on water)
  const segGeo = new THREE.BoxGeometry(1, 1, 1), wallMat = std('#9a8f7e');
  function raiseWall(x, z, ay) {
    if (walls.length >= 2) sinkWall(walls[0]);
    const pond = pondAt(x, z), bridge = !!pond;
    const ux = bridge ? Math.sin(ay) : Math.cos(ay), uz = bridge ? Math.cos(ay) : -Math.sin(ay), th = Math.atan2(-uz, ux), c = Math.cos(th), s = Math.sin(th), nx = -uz, nz = ux;
    const n = bridge ? 7 : 5, depth = bridge ? 1.5 : 1.1, steps = [0.9, 1.4, 1.8, 1.4, 0.9];
    const W = { segs: [], t: 12, age: 0, x, z, ux, uz, bridge };
    for (let i = 0; i < n; i++) {
      const o = i - (n - 1) / 2, sx = x + ux * o, sz = z + uz * o, b = world.baseHeight(sx, sz), top = bridge ? Math.max(pond.level + 0.28, b + 0.2) : b + steps[i];
      const m = new THREE.Mesh(segGeo, wallMat); m.rotation.y = th; m.rotation.z = (Math.random() - 0.5) * 0.05; m.scale.set(1.02, 0.01, depth); m.castShadow = m.receiveShadow = true; scene.add(m);
      const seg = { x: sx, z: sz, base: Math.min(b, top - 0.3), top, grow: 0, popped: false, delay: Math.abs(o) * 0.055, m, stand: { x: sx, z: sz, hw: 0.51, hd: depth / 2, top: b - 1, c, s }, cols: [] };
      G.chemWorld.stands.push(seg.stand);
      if (!bridge) for (const q of [-0.25, 0.25]) seg.cols.push(G.chemWorld.addCol({ x: sx + ux * q, z: sz + uz * q, r: 0.5, h: 0.05, kind: 'pillar', obj: seg, noBody: true }));
      W.segs.push(seg);
    }
    walls.push(W);
    if (!bridge) {   // foes along the line are thrown clear of it
      for (const e of foes()) { const rx = e.x - x, rz = e.z - z, al = rx * ux + rz * uz, pp = rx * nx + rz * nz; if (Math.abs(al) < n / 2 + e.r && Math.abs(pp) < depth / 2 + e.r + 0.4) { const sg = pp >= 0 ? 1 : -1; e.x = x + ux * al + nx * sg * (depth / 2 + e.r + 0.2); e.z = z + uz * al + nz * sg * (depth / 2 + e.r + 0.2); G.enemies.hit(e, 16, nx * sg, nz * sg, 8, { reaction: 'pillar' }); stun(e, 1.0); G.num(e.x, e.y + 2, e.z, 'LAUNCHED', true, '#d8c8a8'); } }
      for (const t of G.bosses.targets()) { const rx = t.x - x, rz = t.z - z; if (Math.abs(rx * ux + rz * uz) < n / 2 + t.r && Math.abs(rx * nx + rz * nz) < depth / 2 + t.r) t.hit(20, rx * nx + rz * nz >= 0 ? nx : -nx, rx * nx + rz * nz >= 0 ? nz : -nz, 4); }
    }
    G.shake(0.45); sfx('rumble'); sfx('slam', 0.6); G.hitstop(0.04);
  }
  function sinkWall(W) { W.t = Math.min(W.t, 0.6); }
  function dropWall(W) { for (const s of W.segs) { scene.remove(s.m); const si = G.chemWorld.stands.indexOf(s.stand); if (si >= 0) G.chemWorld.stands.splice(si, 1); for (const c of s.cols) G.chemWorld.dropCol(c); } walls.splice(walls.indexOf(W), 1); }

  // ---- Vine Hook ----
  const isAnchor = c => c.tree || c.anchor || (c.kind === 'pillar' && (!c.obj || !c.obj.stand || c.obj.grow > 0.5)) || (!c.obj && c.r > 0.6 && !c.kind);
  // the first thing along `ay` it would catch (a forgiving line: wider further out)
  function hookScan(ay) {
    const R = TOOLS.hook.range, dx = Math.sin(ay), dz = Math.cos(ay); let best = null, bd = 1e9;
    const along = (x, z, r) => { const rx = x - P.x, rz = z - P.z, a = rx * dx + rz * dz; if (a < 0.4 || a > R + r) return null; const pp = Math.abs(rx * dz - rz * dx); return pp < r + 0.35 + a * 0.06 ? a + pp * 2 : null; };   // score: near, and close to the line
    const take = (a, o) => { if (a != null && a < bd) { bd = a; best = o; } };
    for (const e of foes()) take(along(e.x, e.z, e.r || 0.5), { kind: 'foe', e, x: e.x, z: e.z });
    for (const t of G.bosses.targets()) take(along(t.x, t.z, t.r), { kind: 'boss', t, x: t.x, z: t.z });
    for (const c of G.chemWorld.crates) take(along(c.x, c.z, 0.5), { kind: 'crate', c, x: c.x, z: c.z });
    for (const c of G.colliders) if (isAnchor(c)) take(along(c.x, c.z, c.r), { kind: 'anchor', c, x: c.x, z: c.z });
    return best;
  }
  let lastZip = [0, 1];
  function hook(ay) {
    const R = TOOLS.hook.range, b = hookScan(ay), dx = Math.sin(ay), dz = Math.cos(ay);
    sfx('vine');
    if (!b) { cd.hook = 0.25; vine(() => ({ x: P.x + dx * R, y: P.y + 1.2, z: P.z + dz * R }), { hold: 0.05 }); return; }
    sfx('latch');
    if (b.kind === 'foe') {   // small foes are yanked to your feet, dazed
      const e = b.e, tx = P.x + dx * 1.4, tz = P.z + dz * 1.4; e.pull = { tx, tz, t: 0.28 }; stun(e, 0.9); e.st = 'stagger'; e.t = 0.9; G.enemies.hit(e, 6, P.x - e.x || 0.01, P.z - e.z, 0); G.num(e.x, e.y + 1.9, e.z, 'YANK', false, '#7ed957');
      vine(() => ({ x: e.x, y: e.y + 1, z: e.z }), { hold: 0.22 }); return;
    }
    if (b.kind === 'crate') { const c = b.c; c.pull = { tx: P.x + dx * 1.4, tz: P.z + dz * 1.4, t: 0.35 }; vine(() => ({ x: c.x, y: c.y0 + 0.6 + c.lift, z: c.z }), { hold: 0.3 }); return; }
    if (b.kind === 'boss') {   // too big to pull: you fly to it and kick
      const t = b.t, l = Math.hypot(t.x - P.x, t.z - P.z) || 1, stop = t.r + 1.0; zipTo(t.x - (t.x - P.x) / l * stop, t.z - (t.z - P.z) / l * stop, null, { kind: 'boss', boss: t }, () => ({ x: t.x, y: (t.y || world.heightAt(t.x, t.z)) + 1.2, z: t.z })); return;
    }
    const c = b.c, seg = c.obj && c.obj.stand ? c.obj : null;
    if (seg) { zipTo(seg.x, seg.z, seg.top, { kind: 'wall' }, () => ({ x: seg.x, y: seg.top + 0.2, z: seg.z })); return; }   // onto your own Earth Wall
    const l = Math.hypot(c.x - P.x, c.z - P.z) || 1, stop = Math.min(l - 0.2, c.r + 0.75);
    zipTo(c.x - (c.x - P.x) / l * stop, c.z - (c.z - P.z) / l * stop, null, { kind: 'anchor' }, () => ({ x: c.x, y: world.heightAt(c.x, c.z) + 1.4, z: c.z }));
  }
  function zipTo(x, z, ty, meta, at) {
    const d = Math.hypot(x - P.x, z - P.z), gy = ty ?? world.heightAt(x, z);
    const Z = { sx: P.x, sz: P.z, sy: P.y, tx: x, tz: z, ty: gy, t: 0, dur: 0.12 + d / 24, arc: 0.4 + d * 0.07 + Math.max(0, gy - P.y) * 0.35, fling: false, ...meta };
    P.zip = Z; P.air = true; P.airDash = false; P.mom = false; P.atk = null; P.drawing = false; P.plunge = null; lastZip = [(x - P.x) / (d || 1), (z - P.z) / (d || 1)];
    vine(at, { while: () => P.zip === Z }); sfx('dash');
  }
  G.zipEnd = Z => {
    P.flingT = 0.2;
    if (Z.kind === 'boss') {   // the vine kick
      const t = Z.boss; t.hit(22, lastZip[0], lastZip[1], 6); G.hitstop(0.09); G.shake(0.35); sfx('hit', true); G.num(t.x, (t.y || P.y) + 2.6, t.z, 'VINE KICK', true, '#7ed957');
      particles.burst(P.x + lastZip[0] * 0.8, P.y + 1.2, P.z + lastZip[1] * 0.8, 16, ['#ffffff', '#9be36b'], { s1: 6, size: 0.1 });
      P.vy = 6.5; P.vx = -lastZip[0] * 5; P.vz = -lastZip[1] * 5; P.mom = true; return;
    }
    if (Z.fling) { fling(); return; }
    if (Z.kind === 'wall') { P.vy = 2.5; P.vx = P.vz = 0; return; }   // stick the landing on the wall top
    P.vy = 4.2; P.vx *= 0.12; P.vz *= 0.12;
  };
  // jump during a zip (or right after) flings you on past the anchor: chain hooks to cross the map
  function fling() {
    P.vy = 12; P.vx = lastZip[0] * 13; P.vz = lastZip[1] * 13; P.mom = true; P.air = true; P.airDash = false; P.jumped = true; P.airT = 0; P.flingT = 0; P.squash = -0.12;
    sfx('dash'); sfx('vine'); particles.burst(P.x, P.y + 0.6, P.z, 14, ['#7ed957', '#d8ffb0', '#ffffff'], { s1: 4, up: 1, size: 0.09 }); G.shake(0.12);
  }
  G.fling = fling;
  // the vine itself: a sagging, whipping rope of segments from the hand (instanced)
  const VSEG = 14, VMAX = 4, vineMat = std('#5aa83a', { emissive: '#1e4a10', emissiveIntensity: 0.4 });
  const vineIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.05, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2), vineMat, VSEG * VMAX); vineIM.frustumCulled = false; vineIM.count = 0; scene.add(vineIM);
  const leafIM = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.02, 3).scale(1, 1, 1.8), std('#8fe36b'), 3 * VMAX); leafIM.frustumCulled = false; leafIM.count = 0; scene.add(leafIM);
  const vm = new THREE.Matrix4(), vq = new THREE.Vector3(), vr = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), vs = new THREE.Vector3();
  function vine(at, o) { if (vines.length >= VMAX) vines.shift(); vines.push({ at, t: 0, out: 0.09, hold: o.hold || 0, while: o.while || null, back: 0.14, k: 0, ph: Math.random() * 6 }); }
  function drawVines(dt) {
    let n = 0, nl = 0; const h = hand();
    for (let i = vines.length - 1; i >= 0; i--) {
      const v = vines[i]; v.t += dt; const holding = v.while ? v.while() : v.t < v.out + v.hold;
      if (v.t < v.out) v.k = v.t / v.out; else if (holding) v.k = 1; else { v.k -= dt / v.back; if (v.k <= 0) { vines.splice(i, 1); continue; } }
      const e = v.at(), ex = h.x + (e.x - h.x) * v.k, ey = h.y + (e.y - h.y) * v.k, ez = h.z + (e.z - h.z) * v.k, L = Math.hypot(ex - h.x, ey - h.y, ez - h.z);
      const sag = v.t < v.out ? 0.5 * (1 - v.k) + 0.08 : holding ? 0.06 + L * 0.006 : 0.35, whip = v.t < v.out + 0.08 ? 0.18 : 0.03, px = -(ez - h.z) / (L || 1), pz = (ex - h.x) / (L || 1);
      const pt = (u, out) => { const w = Math.sin(u * Math.PI * 3 + v.t * 40 + v.ph) * whip * Math.sin(u * Math.PI); return out.set(h.x + (ex - h.x) * u + px * w, h.y + (ey - h.y) * u - Math.sin(u * Math.PI) * sag, h.z + (ez - h.z) * u + pz * w); };
      pt(0, vq);
      for (let s = 1; s <= VSEG; s++) { pt(s / VSEG, vr); const len = vq.distanceTo(vr); vm.lookAt(vr, vq, UP); vm.scale(vs.set(1, 1, Math.max(0.001, len))); vm.setPosition(vq); vineIM.setMatrixAt(n++, vm);
        if (s % 5 === 0 && nl < leafIM.instanceMatrix.count) { vm.makeRotationY(s + v.ph); vm.setPosition(vr); leafIM.setMatrixAt(nl++, vm); } vq.copy(vr); }
    }
    vineIM.count = n; leafIM.count = nl; vineIM.instanceMatrix.needsUpdate = true; leafIM.instanceMatrix.needsUpdate = true;
  }

  // ---- Leaf-rang: out to the aim point, a buzzsaw spin there, back to the hand (hits both ways); catch = fast reload ----
  const leafGeo = new THREE.ConeGeometry(0.3, 0.06, 3).rotateX(Math.PI / 2);
  function throwRang(ay, el, dist) {
    if (rangs.length) return false; const h = hand(), m = new THREE.Mesh(leafGeo, std('#a6d86b', { emissive: ECOL[el], emissiveIntensity: 0.7 })); m.castShadow = true; scene.add(m);
    rangs.push({ m, x: h.x, y: h.y - 0.3, z: h.z, dx: Math.sin(ay), dz: Math.cos(ay), out: 0, apex: clamp(dist || 99, 4, TOOLS.rang.range), ph: 'out', spinT: 0, cx: 0, cz: 0, age: 0, el, hitSet: new Set(), tick: new Map(), lastK: -1, lastFx: [h.x, h.z], spin: 0 }); sfx('whoosh'); return true;
  }
  function rangHit(r, e, dmg, knock) { e.es = e.es || newStatus(); const rr = applyElement(e.es, r.el); G.enemies.hit(e, dmg, e.x - r.x || 0.01, e.z - r.z, knock, { el: r.el }); if (rr) G.elemental.onEnemyHit(e, { el: r.el }); }
  function rangStep(r, dt) {
    r.age += dt; let vx = 0, vz = 0;
    if (r.ph === 'out') {
      const sp = 20; let tgt = null, bd = 4.5;   // a little homing toward a foe ahead
      for (const e of foes()) { if (r.hitSet.has(e)) continue; const rx = e.x - r.x, rz = e.z - r.z, d = Math.hypot(rx, rz); if (d < bd && (rx * r.dx + rz * r.dz) / (d || 1) > 0.8) { bd = d; tgt = e; } }
      if (tgt) { const a = Math.atan2(r.dx, r.dz), b = Math.atan2(tgt.x - r.x, tgt.z - r.z); let da = Math.atan2(Math.sin(b - a), Math.cos(b - a)); da = clamp(da, -3 * dt, 3 * dt); r.dx = Math.sin(a + da); r.dz = Math.cos(a + da); }
      vx = r.dx * sp; vz = r.dz * sp; r.out += sp * dt; if (r.out >= r.apex) { r.ph = 'spin'; r.spinT = 0.45; r.cx = r.x + vx * dt; r.cz = r.z + vz * dt; sfx('buzz'); }
      r.x += vx * dt; r.z += vz * dt;
    } else if (r.ph === 'spin') {   // the buzzsaw: hits everything close every 0.12 s
      r.spinT -= dt; const a = r.age * 18; r.x = r.cx + Math.sin(a) * 0.45; r.z = r.cz + Math.cos(a) * 0.45;
      for (const e of foes()) if (Math.hypot(e.x - r.cx, e.z - r.cz) < 1.4 + e.r && (r.tick.get(e) || 0) <= r.age) { r.tick.set(e, r.age + 0.12); rangHit(r, e, 4, 1); }
      for (const t of G.bosses.targets()) if (Math.hypot(t.x - r.cx, t.z - r.cz) < 1.4 + t.r && (r.tick.get(t.ref) || 0) <= r.age) { r.tick.set(t.ref, r.age + 0.15); t.hit(4, t.x - r.cx || 0.01, t.z - r.cz, 0, { el: r.el }); }
      if (Math.random() < dt * 30) particles.add.spawn({ x: r.cx + (Math.random() - 0.5), y: r.y, z: r.cz + (Math.random() - 0.5), vy: 0.6, vx: (Math.random() - 0.5) * 4, vz: (Math.random() - 0.5) * 4, drag: 3, life: 0.3, size: 0.06, col: new THREE.Color(Math.random() < 0.5 ? '#a6d86b' : ECOL[r.el]) });
      if (r.spinT <= 0) { r.ph = 'back'; r.hitSet.clear(); }
    } else {
      const sp = 23, tx = P.x - r.x, tz = P.z - r.z, l = Math.hypot(tx, tz) || 1; if (l < 0.9) return 'caught'; if (r.age > 5) return 'lost';
      vx = tx / l * sp; vz = tz / l * sp; r.x += vx * dt; r.z += vz * dt;
    }
    r.y += ((world.heightAt(r.x, r.z) + 1.0) - r.y) * Math.min(1, dt * 6);
    r.m.position.set(r.x, r.y, r.z); r.spin += dt * (r.ph === 'spin' ? 40 : 22); r.m.rotation.set(Math.PI / 2, 0, r.spin); r.m.scale.setScalar(r.ph === 'spin' ? 1.35 : 1);
    const k = G.chem.idx(r.x, r.z);
    if (k >= 0 && k !== r.lastK) { r.lastK = k; G.chem.cut(k); G.chem.applyCell(k, r.el); }
    const far = Math.hypot(r.x - r.lastFx[0], r.z - r.lastFx[1]);
    if (r.el === 1 && world.waterAt(r.x, r.z) && !world.onIce(r.x, r.z) && far > 2.2) { G.elemental.arrowLand(r.x, r.z, 1); r.lastFx = [r.x, r.z]; }   // frost: an ice path across water
    if (r.el === 0 && far > 1.5) { G.bosses.arrowNear(r.x, r.y, r.z, 0); r.lastFx = [r.x, r.z]; }   // ember: lights braziers on the way
    for (const c of G.chemWorld.crystals) if (r.el === 3 && Math.hypot(c.x - r.x, c.z - r.z) < 0.8) G.chem.applyCell(c.k, 3);
    if (r.ph !== 'spin') {
      for (const e of foes()) if (!r.hitSet.has(e) && Math.hypot(e.x - r.x, e.z - r.z) < (e.r || 0.5) + 0.5) { r.hitSet.add(e); rangHit(r, e, 12, 3); }
      for (const t of G.bosses.targets()) if (!r.hitSet.has(t.ref) && Math.hypot(t.x - r.x, t.z - r.z) < t.r + 0.4) { r.hitSet.add(t.ref); t.hit(12, t.x - r.x || 0.01, t.z - r.z, 2, { el: r.el }); }
    }
    if (Math.random() < 0.7) particles.add.spawn({ x: r.x, y: r.y, z: r.z, vy: 0.2, drag: 3, life: 0.3, size: 0.07, col: new THREE.Color(ECOL[r.el]) });
    return true;
  }

  function update(dt) {
    for (const id of TOOL_ORDER) cd[id] = Math.max(0, cd[id] - dt);
    if (armed) { if (P.dashT > 0 || P.hp <= 0) cancel(); else { armed.t += dt; if (armed.t >= HOLD_T) armed.aiming = true; armed.target = armed.aiming ? resolveAim(armed.id, armed.src) : null; } }
    updReticle();
    P.throwT = Math.max(0, (P.throwT || 0) - dt); P.wardHitT = Math.max(0, (P.wardHitT || 0) - dt);
    // Stone Ward
    if (P.ward > 0) {
      P.ward -= dt; P.wardAge += dt; const par = P.wardAge < PARRY_T;
      shell.position.set(P.x, P.y + 1.0, P.z); shell.rotation.y += dt; shell.scale.setScalar(Math.min(1, 0.4 + P.wardAge / 0.12 * 0.6));
      shellMat.emissiveIntensity = par ? 1.4 : 0.3 + Math.min(1, P.wardStore * 0.12); shellMat.emissive.set(par ? '#fff0c8' : '#7a5a30'); shellMat.opacity = 0.32 + 0.1 * Math.sin(performance.now() * 0.01) * Math.min(1, P.ward);
      G.enemies.deflect(P.x, P.z, P.yaw, 1.7, TAU);
      for (const e of foes()) if (e.st === 'lunge' && Math.hypot(e.x - P.x, e.z - P.z) < 1.5) { e.st = 'stagger'; e.t = 0.9; e.vx = e.vz = 0; G.num(e.x, e.y + 1.8, e.z, 'BLOCKED', false, '#d2c6b8'); wardTake(); }
      if (P.ward <= 0) wardBurst();
    }
    for (let i = shards.length - 1; i >= 0; i--) { const s = shards[i]; s.t -= dt; s.vy -= 12 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.m.position.set(s.x, s.y, s.z); s.m.rotation.x += dt * 14; s.m.rotation.z += dt * 9;
      for (const e of foes()) if (!s.hit.has(e) && Math.hypot(e.x - s.x, e.z - s.z) < e.r + 0.35) { s.hit.add(e); G.enemies.hit(e, s.dmg, s.vx, s.vz, 7); }
      for (const t of G.bosses.targets()) if (!s.hit.has(t.ref) && Math.hypot(t.x - s.x, t.z - s.z) < t.r + 0.3) { s.hit.add(t.ref); t.hit(s.dmg, s.vx, s.vz, 2); }
      if (s.t <= 0 || s.y < world.heightAt(s.x, s.z)) { scene.remove(s.m); shards.splice(i, 1); particles.puff(s.x, Math.max(s.y, world.heightAt(s.x, s.z)), s.z, 2, '#a89c88', { s: 0.5 }); } }
    // thrown tools in flight (with a trail)
    for (let i = lobs.length - 1; i >= 0; i--) { const L = lobs[i]; L.t += dt;
      if (L.track && !L.track.dead) { const f = lobFlight(L.px, L.pz, L.track.x, L.track.z); L.tx = f.x; L.tz = f.z; }   // a tapped throw follows its foe
      const u = Math.min(1, L.t / L.dur), gy = world.heightAt(L.tx, L.tz);
      L.m.position.set(L.sx + (L.tx - L.sx) * u, L.sy + (gy + 0.1 - L.sy) * u + Math.sin(u * Math.PI) * L.peak, L.sz + (L.tz - L.sz) * u); L.m.rotation.x += dt * 9;
      if (Math.random() < 0.8) particles.add.spawn({ x: L.m.position.x, y: L.m.position.y, z: L.m.position.z, vy: 0.3, drag: 3, life: 0.35, size: 0.08, col: L.col });
      if (u >= 1) { scene.remove(L.m); lobs.splice(i, 1); land(L); } }
    // fire pools
    for (let i = pools.length - 1; i >= 0; i--) { const p = pools[i]; p.t -= dt; p.tick -= dt; p.m.material.opacity = 0.45 * Math.min(1, p.t / 0.8) * (0.8 + 0.2 * Math.sin(performance.now() * 0.02));
      if (Math.random() < dt * 22) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * p.r; particles.add.spawn({ x: p.x + Math.sin(a) * d, y: p.y + 0.1, z: p.z + Math.cos(a) * d, vy: 1.6 + Math.random() * 1.4, g: -0.4, drag: 1.2, life: 0.5, size: 0.17, col: new THREE.Color(Math.random() < 0.35 ? '#ffd27a' : '#ff6a1a') }); }
      if (p.tick <= 0) { p.tick = 0.5; for (const e of foes()) if (Math.hypot(e.x - p.x, e.z - p.z) < p.r + e.r) { e.es = e.es || newStatus(); applyElement(e.es, 0); G.enemies.hit(e, 3, 0, 0, 0, { dot: true }); } for (const t of bossesIn(p.x, p.z, p.r)) t.hit(3, 0.01, 0, 0, { el: 0 }); }
      if (p.t <= 0) { scene.remove(p.m); p.m.material.dispose(); pools.splice(i, 1); } }
    // frost spikes
    for (let i = spikes.length - 1; i >= 0; i--) { const s = spikes[i]; s.t += dt; const up = clamp((s.t - s.delay) / 0.09, 0, 1), down = clamp((s.life - s.t) / 0.25, 0, 1); s.m.scale.set(down, Math.max(0.01, s.h * up * down), down);
      if (s.t >= s.life) { scene.remove(s.m); spikes.splice(i, 1); particles.burst(s.m.position.x, s.m.position.y + 0.3, s.m.position.z, 3, ['#ffffff', '#bfeaff'], { s1: 2, size: 0.05 }); } }
    // sunseeds
    for (let i = suns.length - 1; i >= 0; i--) { const s = suns[i]; s.t -= dt; s.pulse -= dt; const f = Math.min(1, s.t / 0.6);
      s.beam.material.opacity = (0.16 + 0.08 * Math.sin(performance.now() * 0.006)) * f; s.beam.scale.set(f, 1, f); s.core.position.y = s.y + 0.6 + Math.sin(performance.now() * 0.004) * 0.12; s.core.rotation.y += dt * 2;
      if (s.pulse <= 0 && s.t > 0.3) { s.pulse = 1.25; sunPulse(s); }
      if (s.t <= 0) { scene.remove(s.beam, s.core); s.beam.material.dispose(); suns.splice(i, 1); } }
    // root snares: rise, sway, drag the caught into a vortex, keep catching
    for (let i = snares.length - 1; i >= 0; i--) { const s = snares[i]; s.t -= dt; s.age += dt; const rise = Math.min(1, s.age / 0.18) * Math.min(1, Math.max(0, s.t) / 0.3);
      for (const q of s.tend) { q.m.scale.set(1, Math.max(0.01, rise * (0.85 + 0.15 * Math.sin(s.age * 5 + q.ph))), 1); const lean = 0.45 + 0.25 * Math.sin(s.age * 3 + q.ph); q.m.rotation.set(-lean * Math.cos(q.a), 0, lean * Math.sin(q.a)); }
      for (const g of s.grab) { const e = g.e; if (e.dead || g.hold <= 0) continue; g.hold -= dt; if (e.es) e.es.stun = Math.max(e.es.stun, 0.1); e.vx = e.vz = 0;
        if (g.hold > 2.6) { const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz) + 7 * dt, nd = d + (g.rr - d) * (1 - Math.exp(-7 * dt)); e.x = s.x + Math.sin(a) * nd; e.z = s.z + Math.cos(a) * nd; } }
      if (s.t > 0.3) for (const e of foes()) if (Math.hypot(e.x - s.x, e.z - s.z) < s.r * 0.55 + e.r && !s.grab.some(g => g.e === e && g.hold > 0)) { grab(s, e); sfx('roots'); }
      if (s.age > 0.05 && Math.random() < dt * 8) { const a = Math.random() * TAU; particles.add.spawn({ x: s.x + Math.sin(a) * s.r * 0.8, y: world.heightAt(s.x, s.z) + 0.2, z: s.z + Math.cos(a) * s.r * 0.8, vx: Math.cos(a) * 2, vz: -Math.sin(a) * 2, vy: 0.4, drag: 2, life: 0.5, size: 0.07, col: new THREE.Color('#9be36b') }); }
      if (s.t <= 0) { scene.remove(s.g); snares.splice(i, 1); } }
    // Earth Walls: rise in a wave from the middle, sink when done
    for (let i = walls.length - 1; i >= 0; i--) { const W = walls[i]; W.t -= dt; W.age += dt;
      for (const s of W.segs) { const want = W.t > 0.6 ? (W.age > s.delay ? 1 : 0) : Math.max(0, W.t / 0.6); s.grow += (want - s.grow) * (1 - Math.exp(-(want > s.grow ? 16 : 6) * dt));
        const H = s.top - s.base + 0.2; s.m.scale.y = Math.max(0.01, H * s.grow); s.m.position.set(s.x, s.base - 0.2 + H * s.grow / 2, s.z); s.stand.top = s.base - 0.2 + H * s.grow;
        if (!s.popped && s.grow > 0.05) { s.popped = true; particles.burst(s.x, s.base + 0.2, s.z, 10, ['#9a8f7e', '#6a6058', '#c8bfae'], { s1: 4, up: 4, size: 0.12, g: 12 }); particles.puff(s.x, s.base, s.z, 4, '#8a8478', { s: 1.2 }); } }
      if (W.t <= 0) dropWall(W); }
    for (let i = rangs.length - 1; i >= 0; i--) { const res = rangStep(rangs[i], dt); if (res === true) continue; const r = rangs[i]; scene.remove(r.m); rangs.splice(i, 1);
      if (res === 'caught') { cd.rang = Math.min(cd.rang, 0.3); sfx('catch'); particles.burst(P.x, P.y + 1.3, P.z, 8, ['#a6d86b', '#ffffff'], { s1: 2, size: 0.06 }); } }
    drawVines(dt);
    for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.m.scale.setScalar(0.2 + (w.r - 0.2) * (1 - (1 - k) ** 3)); w.m.material.opacity = 0.9 * (1 - k); if (k >= 1) { scene.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); } }
    // pulls (hooked foes, crates)
    for (const e of G.enemies.list) if (e.pull) { e.pull.t -= dt; const k = 1 - Math.exp(-14 * dt); e.x += (e.pull.tx - e.x) * k; e.z += (e.pull.tz - e.z) * k; e.vx = e.vz = 0; if (e.pull.t <= 0) e.pull = null; }
    for (const c of G.chemWorld.crates) if (c.pull) { c.pull.t -= dt; const k = 1 - Math.exp(-10 * dt); c.x += (c.pull.tx - c.x) * k; c.z += (c.pull.tz - c.z) * k; c.y0 = world.baseHeight(c.x, c.z); if (c.pull.t <= 0) c.pull = null; }
  }
  function reset() {
    for (const id of TOOL_ORDER) cd[id] = 0; for (const W of walls) sinkWall(W);
    for (const p of pools) p.t = Math.min(p.t, 0.01); for (const s of suns) s.t = Math.min(s.t, 0.01); for (const s of snares) s.t = Math.min(s.t, 0.01);
    if (P.ward > 0) { P.ward = 0; shell.visible = false; }
  }
  return { equip, swapPrev, use, begin, aimFrom, release, cancel, autoTarget, update, reset, cd, get armed() { return armed; }, get equipped() { return equipped; }, get prev() { return prev; }, cdFrac: id => Math.min(1, cd[id] / TOOLS[id].cd), walls, pillars: walls, snares, suns, pools, hookScan };
}
