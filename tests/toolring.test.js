import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, TOOL_ORDER, sectorFor, sectorAngle, createFlick, lobFlight, LOB_RANGE } from '../src/logic/tools.js';

test('nine tools, every one defined, cooldowns positive', () => {
  assert.equal(TOOL_ORDER.length, 9);
  for (const id of TOOL_ORDER) { assert.ok(TOOLS[id], id); assert.ok(TOOLS[id].cd > 0); assert.ok(['lob', 'cast', 'self'].includes(TOOLS[id].kind)); }
});

test('sectors: up is 0, then clockwise; the dead zone picks nothing', () => {
  assert.equal(sectorFor(0, -100), 0);
  assert.equal(sectorFor(0, 10), -1);
  const n = 9;
  for (let i = 0; i < n; i++) { const a = sectorAngle(i, n); assert.equal(sectorFor(Math.sin(a) * 80, -Math.cos(a) * 80), i, `centre of ${i}`); }
  // just either side of a boundary between 0 and 1
  const b = Math.PI / n; assert.equal(sectorFor(Math.sin(b - 0.02) * 80, -Math.cos(b - 0.02) * 80), 0); assert.equal(sectorFor(Math.sin(b + 0.02) * 80, -Math.cos(b + 0.02) * 80), 1);
});

test('flick: mouse-ahead picks before the ring shows; a quick still tap is a tap', () => {
  const f = createFlick();
  f.start(); f.update(0.03); f.move(60, 0); assert.equal(f.visible, false, 'ring not drawn yet'); const r = f.end();
  assert.equal(r.pick, sectorFor(60, 0)); assert.equal(r.tap, false);
  f.start(); f.update(0.1); const t = f.end(); assert.equal(t.tap, true); assert.equal(t.pick, -1);
  f.start(); f.update(0.5); const slow = f.end(); assert.equal(slow.tap, false, 'held long without a flick is not a tap');
  f.start(); f.move(50, 0); f.move(-50, 0); assert.equal(f.end().pick, sectorFor(50, 0), 'returning to centre keeps the last sector');
  f.start(); f.update(0.2); assert.equal(f.visible, true); f.set(0, -0.9 * 80); assert.equal(f.end().pick, 0, 'stick (absolute) input');
});

test('lob flight is clamped to range and lasts longer when far', () => {
  const a = lobFlight(0, 0, 100, 0); assert.ok(Math.abs(a.x - LOB_RANGE) < 1e-9); assert.equal(a.dist, LOB_RANGE);
  const b = lobFlight(0, 0, 3, 4); assert.equal(b.x, 3); assert.equal(b.z, 4); assert.ok(b.dur < a.dur);
});
