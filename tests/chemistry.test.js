import test from 'node:test';
import assert from 'node:assert/strict';
import { createChemistry, M, EL, INFO, RULES } from '../src/logic/chemistry.js';
import { traceBeam } from '../src/logic/beams.js';

const grid = (fill = M.NONE, n = 20) => createChemistry(n, () => fill);
const run = (c, secs, wind, rnd = () => 0) => { for (let t = 0; t < secs; t += 0.05) c.step(0.05, wind, rnd); };

test('ember ignites every flammable material, nothing else', () => {
  for (const [m, inf] of Object.entries(INFO)) {
    const c = grid(+m); const r = c.applyCell(c.idx(5.5, 5.5), EL.EMBER);
    if (inf.burn) assert.equal(r, 'ignite', inf.name); else assert.notEqual(r, 'ignite', inf.name);
  }
});

test('fire spreads, faster downwind, burns out to ash and plants regrow', () => {
  const c = grid(M.DRY, 30); let downwind = 0, upwind = 0;
  c.on(e => { if (e.type === 'ignite') { if (e.i > 15) downwind++; if (e.i < 15) upwind++; } });
  c.apply(15.5, 15.5, EL.EMBER, 0.5);
  let s = 7; run(c, 2, { x: 1, z: 0 }, () => (s = (s * 16807) % 2147483647) / 2147483647);
  assert.ok(downwind > upwind, `downwind ${downwind} > upwind ${upwind}`);
  run(c, 6, { x: 1, z: 0 }, () => 1);   // no new ignitions: everything burning goes out
  assert.equal(c.burning.size, 0); assert.equal(c.at(15.5, 15.5), M.ASH);
  run(c, INFO[M.DRY].regrow + 1, { x: 0, z: 0 }, () => 1); assert.equal(c.at(15.5, 15.5), M.DRY);
});

test('sap burns like a fuse at a fixed speed, whatever the dice say', () => {
  const c = grid(M.NONE, 40); for (let i = 2; i < 32; i++) c.place(i, 10, M.SAP);
  c.apply(2.5, 10.5, EL.EMBER, 0.3); run(c, 1.0, { x: 0, z: 0 }, () => 1);
  const lit = [...c.burning].length + [...Array(40).keys()].filter(i => c.at(i + 0.5, 10.5) === M.NONE && i >= 2 && i < 32).length;
  assert.ok(lit >= 10, `fuse reached ${lit} cells in 1 s`);
});

test('frost: water → ice that melts back; puts fires out with steam; frosts dry land', () => {
  const c = grid(M.WATER); const ev = [];
  c.on(e => ev.push(e.type));
  c.apply(5.5, 5.5, EL.FROST, 0.4); assert.equal(c.at(5.5, 5.5), M.ICE);
  run(c, 23); assert.equal(c.at(5.5, 5.5), M.WATER);
  const g = grid(M.GRASS); g.apply(5.5, 5.5, EL.EMBER, 0.4); assert.ok(g.isBurning(5.5, 5.5));
  const gev = []; g.on(e => gev.push(e.type)); g.apply(5.5, 5.5, EL.FROST, 0.4);
  assert.ok(!g.isBurning(5.5, 5.5)); assert.ok(gev.includes('steam'));
  const d = grid(M.NONE); d.apply(5.5, 5.5, EL.FROST, 0.4); assert.ok(d.frosted(5.5, 5.5));
  d.apply(5.5, 5.5, EL.EMBER, 0.4); assert.ok(!d.frosted(5.5, 5.5));
});

test('heat then frost: stone cools with steam, a cracked wall shatters', () => {
  const s = grid(M.STONE); s.apply(5.5, 5.5, EL.EMBER, 0.4); assert.equal(s.at(5.5, 5.5), M.HOT);
  run(s, 9); assert.equal(s.at(5.5, 5.5), M.STONE);
  s.apply(5.5, 5.5, EL.EMBER, 0.4); const ev = []; s.on(e => ev.push(e.type)); s.apply(5.5, 5.5, EL.FROST, 0.4);
  assert.equal(s.at(5.5, 5.5), M.STONE); assert.ok(ev.includes('steam'));
  const w = grid(M.CRACKED); w.apply(5.5, 5.5, EL.FROST, 0.4); assert.equal(w.at(5.5, 5.5), M.CRACKED, 'frost alone does nothing');
  w.apply(5.5, 5.5, EL.EMBER, 0.4); assert.equal(w.at(5.5, 5.5), M.CRACKHOT);
  const wev = []; w.on(e => wev.push(e.type)); w.apply(5.5, 5.5, EL.FROST, 0.4);
  assert.equal(w.at(5.5, 5.5), M.NONE); assert.ok(wev.includes('shatter'));
});

test('spore: moss sprouts fungus; on water it makes a raft; on fire it is a toxic blast', () => {
  const m = grid(M.MOSS); m.apply(5.5, 5.5, EL.SPORE, 0.4); assert.equal(m.at(5.5, 5.5), M.MOSS); run(m, 1.3); assert.equal(m.at(5.5, 5.5), M.FUNGUS);
  assert.ok(INFO[M.FUNGUS].bounce > 0);
  const w = grid(M.WATER), ev = []; w.on(e => ev.push(e.type)); w.apply(5.5, 5.5, EL.SPORE, 0.4); assert.ok(ev.includes('raft'));
  const f = grid(M.GRASS); f.apply(5.5, 5.5, EL.EMBER, 0.4); assert.equal(f.applyCell(f.idx(5.5, 5.5), EL.SPORE), 'toxic');
});

test('glow charges crystals for a while; mud freezes and thaws', () => {
  const c = grid(M.CRYSTAL); c.apply(5.5, 5.5, EL.GLOW, 0.4); assert.equal(c.at(5.5, 5.5), M.CHARGED); run(c, 12.5); assert.equal(c.at(5.5, 5.5), M.CRYSTAL);
  const m = grid(M.MUD); assert.ok(INFO[M.MUD].slow < 1); m.apply(5.5, 5.5, EL.FROST, 0.4); assert.equal(m.at(5.5, 5.5), M.FMUD); assert.ok(INFO[M.FMUD].slip);
  run(m, 26); assert.equal(m.at(5.5, 5.5), M.MUD);
});

test('every rule points at a real material', () => {
  for (const [m, byEl] of Object.entries(RULES)) for (const r of Object.values(byEl)) {
    assert.ok(INFO[m]); if (r === 'ignite') continue;
    for (const k of ['to', 'then', 'grow']) if (r[k] != null) assert.ok(INFO[r[k]], `${INFO[m].name}.${k}`);
  }
});

test('beams: reflect off a 45° mirror into a receiver, stop at blocks', () => {
  const s = Math.SQRT1_2;
  const objs = [{ id: 'm', kind: 'mirror', x: 10, z: 0, nx: -s, nz: s, half: 0.6 }, { id: 'r', kind: 'receiver', x: 10, z: 8, r: 0.5 }];
  const a = traceBeam(0, 0, 1, 0, objs); assert.deepEqual(a.hits.map(h => h.id), ['m', 'r']); assert.ok(Math.abs(a.pts[1][0] - 10) < 1e-6);
  const b = traceBeam(0, 0, 1, 0, [{ id: 'w', kind: 'block', x: 5, z: 0, r: 0.5 }, ...objs]); assert.deepEqual(b.hits.map(h => h.id), ['w']);
  const c = traceBeam(0, 0, 1, 0, [{ id: 'm2', kind: 'mirror', x: 10, z: 3, nx: -1, nz: 0, half: 0.5 }]); assert.equal(c.hits.length, 0, 'a mirror off the line is missed');
});
