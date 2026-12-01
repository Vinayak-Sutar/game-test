// Puzzle Playground: six small vignettes around the pond, each solvable at least three ways with the bow's elements,
// the tools and the chemistry (layouts: sandbox/island.js PUZZLES). Reach a vignette's rune to solve it (saved);
// strike its reset stone to put it back. Built on the chemistry world layer (actors/chemworld.js).
import * as THREE from 'three';
import { M } from '../logic/chemistry.js';
import { sfx } from '../core/audio.js';

const KEY = 'tg_puzzles_v1';
export function createPuzzles(G, CW, defs) {
  const { scene, world, particles } = G, chem = CW.chem, N = world.N, P = G.player.P;
  let solved = new Set(); try { solved = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (_) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...solved])); } catch (_) {} };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...o });
  const stone = std('#8d877d'), wood = std('#7a5634'), runeMat = () => std('#5a6a7a', { emissive: '#9fd8ff', emissiveIntensity: 1.6 });
  const list = [];

  function runeStone(x, z, y) {
    const g = new THREE.Group(), ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.7, 6), stone); ped.position.y = 0.35; g.add(ped);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), runeMat()); gem.position.y = 1.1; g.add(gem);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.position.set(x, world.baseHeight(x, z) + (y || 0), z); scene.add(g);   // y: height above the ground (a rune on a ledge)
    return { x, z, g, gem, y: g.position.y };
  }
  function resetStone(x, z) {
    const g = new THREE.Group(), ob = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.3, 4), stone); ob.position.y = 0.65; g.add(ob);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 5, 16), std('#b08a45', { metalness: 0.8, roughness: 0.35, emissive: '#6a4a1a', emissiveIntensity: 0.4 })); ring.position.y = 1.0; ring.rotation.x = Math.PI / 2; g.add(ring);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.position.set(x, world.baseHeight(x, z), z); scene.add(g);
    CW.addCol({ x, z, r: 0.3, h: 1.3, kind: 'resetstone' }); return { x, z, g, ring };
  }
  // the islet's rope-and-log: burn the rope and the log falls across the water as a bridge
  function logBridge(L) {
    const lenB = Math.hypot(L.to[0] - L.x, L.to[1] - L.z), yaw = Math.atan2(L.to[0] - L.x, L.to[1] - L.z);
    const pivot = new THREE.Group(); pivot.position.set(L.x, world.baseHeight(L.x, L.z), L.z); pivot.rotation.y = yaw; scene.add(pivot);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, lenB, 9), wood); log.position.y = lenB / 2; log.castShadow = log.receiveShadow = true; pivot.add(log);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 5, 12), std('#c9b46a')); rope.position.y = 1.4; rope.rotation.x = Math.PI / 2; pivot.add(rope);
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 6), wood); stake.position.set(L.rope[0] + 0.5, world.baseHeight(L.rope[0] + 0.5, L.rope[1] + 0.5) + 0.8, L.rope[1] + 0.5); scene.add(stake);
    return { ...L, len: lenB, yaw, pivot, log, ropeM: rope, fall: 0, down: false, stands: [] };   // (L.rope stays the cell)
  }
  function layBridge(b) {
    for (let t = 0.6; t < b.len; t += 0.55) { const x = b.x + Math.sin(b.yaw) * t, z = b.z + Math.cos(b.yaw) * t, w = world.waterAt(x, z), top = Math.max(world.baseHeight(x, z), w ? w.level : -9) + 0.28;
      const s = { x, z, r: 0.5, top }; CW.stands.push(s); b.stands.push(s); }
  }
  function lantern(x, z) {
    const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.3, 6), std('#3a3a40', { metalness: 0.6 })); p.position.y = 0.65; g.add(p);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.38, 6, 1, true), std('#3a3a40', { metalness: 0.6, side: THREE.DoubleSide })); cage.position.y = 1.45; g.add(cage);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: '#ffb04a', toneMapped: false })); flame.position.y = 1.45; flame.visible = false; g.add(flame);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.position.set(x, world.baseHeight(x, z), z); scene.add(g);
    CW.addCol({ x, z, r: 0.22, h: 1.7, kind: 'lantern' }); return { x, z, g, flame, lit: 0 };
  }

  for (const d of defs) {
    const V = { d, id: d.id, name: d.name, objs: {} };
    for (const r of d.rects || []) CW.rect(...r);
    for (const [cx, cz, r0, r1, m] of d.rings || []) for (let j = Math.floor(cz - r1); j <= Math.ceil(cz + r1); j++) for (let i = Math.floor(cx - r1); i <= Math.ceil(cx + r1); i++) { const dd = Math.hypot(i + 0.5 - cx, j + 0.5 - cz); if (dd >= r0 && dd <= r1) chem.place(i, j, m); }
    for (const w of d.walls || []) CW.wall(...w);
    for (const b of d.blocks || []) CW.block(...b);
    for (const c of d.crystals || []) CW.crystal(...c);
    for (const m of d.mirrors || []) CW.mirror(...m);
    for (const dr of d.doors || []) CW.door(...dr);
    for (const c of d.crates || []) CW.crate(...c);
    for (const b of d.barrels || []) CW.barrel(...b);
    for (const p of d.posts || []) { const po = CW.post(p[0], p[1]); if (p[2] != null) po.g.position.y = world.baseHeight(p[0], p[1]) + p[2]; }
    V.rune = runeStone(d.rune[0], d.rune[1], d.rune[2]);
    V.reset = resetStone(...d.reset);
    if (d.log) V.log = logBridge(d.log);
    if (d.lanterns) { V.lanterns = d.lanterns.map(([x, z]) => lantern(x, z)); V.rune.g.visible = false; V.revealed = false; }
    list.push(V);
  }
  for (const V of list) paint(V);
  function paint(V) { const s = solved.has(V.id); V.rune.gem.material.emissive.set(s ? '#ffd27a' : '#9fd8ff'); V.rune.gem.material.color.set(s ? '#8a6a2a' : '#5a6a7a'); }

  function resetV(V) {
    const [x0, z0, x1, z1] = V.d.area; CW.resetArea(x0, z0, x1, z1);
    if (V.log) { V.log.fall = 0; V.log.down = false; V.log.ropeM.visible = true; for (const s of V.log.stands) { const i = CW.stands.indexOf(s); if (i >= 0) CW.stands.splice(i, 1); } V.log.stands.length = 0; }
    if (V.lanterns) { for (const l of V.lanterns) { l.lit = 0; l.flame.visible = false; } V.revealed = false; V.rune.g.visible = false; }
    particles.burst(V.reset.x, world.baseHeight(V.reset.x, V.reset.z) + 1, V.reset.z, 16, ['#ffd27a', '#ffffff'], { s1: 4, size: 0.08 }); sfx('perfect', 0.5);
    G.toast && G.toast(V.name, 'reset');
  }
  // a sword strike on a reset stone resets that vignette
  function melee(px, pz, yawA, range, arc) {
    for (const V of list) { const r = V.reset, dx = r.x - px, dz = r.z - pz, d = Math.hypot(dx, dz); if (d > range + 0.5) continue; let da = Math.atan2(dx, dz) - yawA; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > arc / 2 + 0.5) continue; resetV(V); }
  }

  function update(dt) {
    const t = performance.now() * 0.001;
    for (const V of list) {
      V.rune.gem.rotation.y += dt * 1.2; V.rune.gem.position.y = 1.1 + Math.sin(t * 2 + V.rune.x) * 0.08;
      if (V.log && !V.log.down) {
        const k = chem.idx(V.log.rope[0] + 0.5, V.log.rope[1] + 0.5), cut = chem.burning.has(k) || chem.mat[k] !== chem.base[k];
        if (cut || V.log.fall > 0) { V.log.ropeM.visible = false; V.log.fall = Math.min(1, V.log.fall + dt * (0.6 + V.log.fall * 2.5)); V.log.pivot.rotation.x = V.log.fall * Math.PI / 2;
          if (V.log.fall >= 1) { V.log.down = true; layBridge(V.log); G.shake(0.35); sfx('hit', true); const w = world.waterAt(V.log.to[0] - 2, V.log.to[1]); particles.burst(V.log.to[0] - 2, (w ? w.level : 2) + 0.2, V.log.to[1], 30, ['#e8f6ff', '#a8d8f0'], { s1: 4, up: 4, size: 0.09, g: 12 }); } }
      }
      if (V.lanterns) {
        for (const l of V.lanterns) { const k = chem.idx(l.x, l.z); if (chem.burning.has(k) && l.lit <= 0) { l.lit = 30; sfx('perfect', 0.3); } if (l.lit > 0) { l.lit -= dt; l.flame.visible = l.lit > 0; l.flame.scale.setScalar(0.9 + Math.sin(t * 13 + l.x) * 0.15); } }
        if (!V.revealed && V.lanterns.every(l => l.lit > 0)) { V.revealed = true; V.rune.g.visible = true; G.flash(V.rune.x, V.rune.y + 1, V.rune.z, '#9fd8ff', 14, 0.6); sfx('perfect'); particles.burst(V.rune.x, V.rune.y + 0.6, V.rune.z, 24, ['#9fd8ff', '#ffffff'], { s1: 4, up: 3, size: 0.08 }); }
      }
      if (V.rune.g.visible && !V.near) {
        const near = Math.hypot(P.x - V.rune.x, P.z - V.rune.z) < 1.8 && Math.abs(P.y - V.rune.y) < 1.3;
        if (near) { V.near = true; const first = !solved.has(V.id); solved.add(V.id); save(); paint(V); sfx('perfect'); G.flash(V.rune.x, V.rune.y + 1.1, V.rune.z, '#ffd27a', 20, 0.6); particles.burst(V.rune.x, V.rune.y + 1.1, V.rune.z, 30, ['#ffd27a', '#ffffff'], { s1: 5, up: 3, size: 0.09 });
          G.toast && G.toast(first ? 'Solved: ' + V.name : V.name, `${solved.size}/${list.length} vignettes`); }
      }
      if (V.near && Math.hypot(P.x - V.rune.x, P.z - V.rune.z) > 2.5) V.near = false;
    }
  }
  return { list, update, melee, resetV, resetAll: () => list.forEach(resetV), get solved() { return [...solved]; }, clearSaved: () => { solved.clear(); save(); list.forEach(paint); } };
}
