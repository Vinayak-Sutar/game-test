// The High Bastion (placeholder name): a castle built as a legacy dungeon. This file lays out its cells and what is
// in them; castle.js builds it. Heights in metres. The way through (first part):
//   Bastion Approach (shrine) → the bridge → the main gate, shut from inside (archers on the walls above)
//   → round by the moat bank → down the rubble into the breach → the flooded cistern (an ambush from the court above)
//   → up into the barracks (soldiers round corners, a shieldbearer holding the west corridor with an archer behind)
//   → the gate court: the Gatehouse shrine, and the winch that opens the main gate (the shortcut back to the start)
//   → the inner gate north of the mess hall: barred from the other side, for now
// Grid: c runs along +x, r along +z. The camera looks from +x+z, so low c / r is far up the screen; the castle rises
// that way from the approach at the bottom.
import { makeGrid, cellCentre } from './castlegrid.js';

const OUT = 3, LOW = 0, WALK = 8;   // outside ground and the castle's floors; the cistern; the rampart walks

export function buildCastle() {
  const g = makeGrid(64, 72, -48, -54);

  /* ---- outside: the approach, the moat bank, the bridge */
  g.fill(26, 59, 40, 71, OUT, 'out');          // the approach
  g.fill(36, 59, 56, 61, OUT, 'out');          // the bank path, east along the moat (no rail: mind the drop)
  g.fill(30, 54, 34, 58, OUT); g.para(29, 54, 29, 58, OUT); g.para(35, 54, 35, 58, OUT);   // the bridge

  /* ---- the outer wall: parapets either side of a rampart walk (archers), towers by the gate, a breach to the east */
  g.para(8, 50, 56, 50, WALK); g.para(8, 53, 56, 53, WALK); g.fill(9, 51, 55, 52, WALK);
  g.para(8, 51, 8, 52, WALK); g.para(56, 51, 56, 52, WALK);
  g.wall(28, 49, 29, 54); g.wall(35, 49, 36, 54);                 // gate towers
  g.fill(30, 50, 34, 53, OUT);                                      // the gate passage
  // the breach: the wall has fallen into the moat; rubble makes a way down from the bank
  g.fill(50, 49, 53, 54, LOW, 'wet'); g.wall(49, 49, 49, 54); g.wall(54, 49, 54, 54);
  g.stair(50, 55, 53, 58, 's');                                     // up from the rubble (r 54) to the bank (r 59)

  /* ---- the cistern: flooded, columns, a ledge on its west side (the gate court above) */
  g.fill(41, 37, 55, 48, LOW, 'wet');
  g.wall(56, 36, 56, 49); g.wall(41, 49, 48, 49); g.wall(55, 49, 55, 49); g.wall(41, 36, 42, 36); g.wall(46, 36, 56, 36);
  g.stair(43, 32, 45, 36, 'n'); g.wall(42, 32, 42, 35); g.wall(46, 32, 46, 35);   // up to the barracks

  /* ---- the gate court (inside the main gate) */
  g.fill(22, 36, 40, 49, OUT);
  g.wall(21, 32, 21, 49); g.wall(22, 32, 25, 35); g.wall(29, 32, 41, 35);          // its west and north walls
  g.fill(26, 32, 28, 35, OUT);                                                      // the passage up to the barracks
  g.para(40, 36, 40, 40, OUT); g.para(40, 45, 40, 49, OUT);                        // a rail over the cistern, broken where they drop
  g.wall(22, 49, 27, 49); g.wall(37, 49, 40, 49);

  /* ---- the barracks: a long corridor, the mess hall, the armoury, the bunk room */
  g.fill(23, 29, 56, 31, OUT);
  g.wall(22, 28, 57, 28); g.wall(22, 29, 22, 31); g.wall(57, 29, 57, 31); g.wall(47, 32, 57, 32);
  g.room(24, 18, 35, 27, OUT); g.fill(29, 28, 31, 28, OUT);       // the mess hall
  g.room(37, 20, 45, 27, OUT); g.fill(40, 28, 41, 28, OUT);       // the armoury
  g.room(47, 19, 55, 27, OUT); g.fill(50, 28, 52, 28, OUT);       // the bunk room
  g.fill(28, 17, 30, 17, OUT); g.fill(27, 12, 31, 16, OUT); g.wall(26, 11, 32, 11); g.wall(26, 12, 26, 16); g.wall(32, 12, 32, 16);   // beyond the inner gate
  g.finish();

  const C = (c, r) => cellCentre(g, c, r), UV = (c, r) => { const p = C(c, r); return [(p.x - p.z) / Math.SQRT2, -(p.x + p.z) / Math.SQRT2]; };
  const shrine = (id, c, r, name) => { const [u, v] = UV(c, r); return { id, u, v, name }; };
  const pack = (type, c, r, p) => { const [u, v] = UV(c, r); return [type, u, v, p]; };
  return {
    name: 'The High Bastion', grid: g, seed: 41,
    spawnCell: [32, 69], spawn: UV(32, 69),
    tint: { fog: '#1c1b24', sky: '#121119' },
    shrines: [shrine('approach', 37, 66, 'Bastion Approach'), shrine('gatehouse', 24, 46, 'The Gatehouse')],
    gates: [],
    packs: [
      pack('husk', 31, 61, 'gate'), pack('husk', 33, 60, 'gate'),
      pack('archer', 23, 52, 'wallW'), pack('archer', 18, 52, 'wallW'), pack('archer', 41, 52, 'wallE'),
      pack('skitter', 44, 60, 'bank'), pack('skitter', 46, 59, 'bank'), pack('husk', 53, 60, 'bank2'),
      pack('husk', 51, 51, 'breach'),
      pack('skitter', 47, 42, 'cist'), pack('skitter', 50, 45, 'cist'), pack('skitter', 44, 46, 'cist'),
      pack('soldier', 50, 30, 'cor'),
      pack('soldier', 50, 23, 'bunk'), pack('soldier', 53, 25, 'bunk'),
      pack('soldier', 27, 21, 'mess'), pack('soldier', 33, 25, 'mess'),
      pack('soldier', 40, 23, 'arm'),
      pack('shield', 35, 30, 'west'), pack('archer', 27, 30, 'west'),
      pack('soldier', 30, 40, 'court'), pack('soldier', 34, 44, 'court'), pack('husk', 26, 38, 'court'),
    ],
    braziers: [{ c: 23, r: 37 }, { c: 39, r: 37 }, { c: 37, r: 48 }, { c: 34, r: 30 }, { c: 48, r: 30 }, { c: 42, r: 38 }, { c: 54, r: 47 }, { c: 26, r: 19 }, { c: 54, r: 20 }, { c: 39, r: 62 }],
    props: [
      { kind: 'table', c: 28, r: 22, w: 1.4, d: 4.2, h: 0.85 }, { kind: 'table', c: 32, r: 22, w: 1.4, d: 4.2, h: 0.85 },
      { kind: 'crate', c: 48, r: 20, w: 1.3, d: 2.4, h: 0.6 }, { kind: 'crate', c: 48, r: 24, w: 1.3, d: 2.4, h: 0.6 }, { kind: 'crate', c: 54, r: 22, w: 1.3, d: 2.4, h: 0.6 }, { kind: 'crate', c: 54, r: 26, w: 1.3, d: 2.4, h: 0.6 },
      { kind: 'crate', c: 38, r: 21, h: 1.1 }, { kind: 'crate', c: 44, r: 26, h: 1.3 }, { kind: 'crate', c: 23, r: 48, h: 1.0 }, { kind: 'crate', c: 24, r: 48, h: 0.7 },
      { kind: 'column', c: 44, r: 40 }, { kind: 'column', c: 52, r: 40 }, { kind: 'column', c: 44, r: 45 }, { kind: 'column', c: 52, r: 45 },
    ],
    doors: [
      { id: 'maingate', cells: [30, 53, 34, 53], h: 4.2, outside: [32, 55] },   // opened by the winch in the gate court
      { id: 'innergate', cells: [28, 17, 30, 17], h: 3.6, barred: true, outside: [29, 19] },
    ],
    levers: [{ id: 'winch', c: 36, r: 47, door: 'maingate' }],
    // drop-down ambush: walk into the cistern's middle and soldiers leap from the court's broken rail
    ambushes: [{ id: 'cistern', rect: [45, 40, 51, 45], spawns: [['soldier', 41, 41, 3], ['soldier', 41, 43, 3], ['soldier', 41, 44, 3]] }],
    links: [{ c: 27, r: 70, region: 'valley', at: 'shrine:camp', name: 'Return to the Valley' }],
  };
}
