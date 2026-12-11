// Region layouts. Each region is its own level, built by level.js and swapped by world.js.
// Coordinates are authored in screen terms (u right, v up the screen, away from the camera) and turned into world x / z.
//   rooms:   circles { id, u, v, r, floor ('stone' | 'dirt' | grass), cols (columns), braz (braziers) }
//   paths:   { a: room id, b: room id | null, pts: [[u, v], …] } capsules joining rooms (b null = a dead-end corridor)
//   shrines: { id, u, v, name }            rest points
//   gates:   { id, boss, u, v, along }      mist walls across a corridor, leading into a boss arena
//   packs:   [type, u, v, packId]           enemies, asleep until you come close (waking one wakes its pack)
//   spawn:   [u, v]                         where you arrive in the region for the first time
//   rift:    true                           the rift gate (the run's end) at the far side of the first room
//   tint:    the region's light (fog, sky)

import { buildCastle } from './castlemap.js';

export const LAYOUTS = {
  /* ---------------------------------------------------------------- the valley: camp → glade → ruins → hollow → court */
  valley: {
    name: 'The Valley',
    rooms: [
      { id: 'camp', u: 0, v: 0, r: 9, floor: 'dirt', braz: 2 },
      { id: 'glade', u: 5, v: 25, r: 11 },
      { id: 'ruins', u: -7, v: 50, r: 11, floor: 'stone', cols: 7, braz: 2 },
      { id: 'hollow', u: 6, v: 75, r: 12 },
      { id: 'court', u: 0, v: 100, r: 10, floor: 'stone', cols: 6, braz: 2 },
    ],
    paths: [
      { a: 'camp', b: 'glade', pts: [[0, 6], [1, 12], [4, 17]] },
      { a: 'glade', b: 'ruins', pts: [[5, 33], [0, 38], [-5, 43]] },
      { a: 'ruins', b: 'hollow', pts: [[-6, 58], [-3, 63], [3, 68]] },
      { a: 'hollow', b: 'court', pts: [[5, 84], [2, 89], [0, 92]] },
      { a: 'court', b: null, pts: [[0, 108], [0, 116]] },
      { a: 'camp', b: null, pts: [[-7, -3], [-12, -6], [-16, -7]] },   // the road to the castle
    ],
    shrines: [
      { id: 'camp', u: 2.5, v: 2, name: 'Camp' },
      { id: 'ruins', u: -9, v: 46, name: 'The Broken Court' },
      { id: 'hollow', u: 3, v: 70, name: 'The Hollow' },
      { id: 'court', u: 3, v: 97, name: 'The Last Court' },
    ],
    links: [{ u: -15.5, v: -7, region: 'castle', at: 'spawn', name: 'Take the road to the castle' }],
    gates: [   // a boss behind each: beat it to pass (you come out on the far side)
      { id: 'gatekeeper', boss: 'gatekeeper', u: 0, v: 38, along: [-1, 1] },
      { id: 'witch', boss: 'witch', u: -3, v: 63, along: [3, 5] },
      { id: 'ravager', boss: 'ravager', u: 2, v: 89, along: [-2, 3] },
      { id: 'colossus', boss: 'colossus', u: 0, v: 112, along: [0, 1] },
    ],
    packs: [
      // the glade
      ['husk', 3, 27, 'glade'], ['husk', 7, 28, 'glade'], ['husk', 5, 24, 'glade'], ['wisp', 6, 32, 'glade'],
      // the broken court
      ['shield', -7, 49, 'ruins'], ['husk', -10, 51, 'ruins'], ['husk', -4, 51, 'ruins'],
      // the hollow
      ['brute', 6, 76, 'hollow'], ['wisp', 2, 81, 'hollow'], ['skitter', 9, 72, 'hollow'], ['skitter', 10, 73, 'hollow'], ['skitter', 9, 74, 'hollow'], ['skitter', 11, 72, 'hollow'],
      // along the paths
      ['husk', 2, 13, 'p0'], ['husk', 3.4, 13.6, 'p0'],
      ['skitter', -3, 41, 'p1'], ['skitter', -2.2, 41.8, 'p1'], ['skitter', -4, 41.6, 'p1'],
      ['husk', 1, 65.5, 'p2'], ['wisp', 0, 67, 'p2'],
      ['shield', 4.5, 85, 'p3'], ['husk', 3.5, 84, 'p3'],
    ],
    spawn: [0, -2],
    tint: { fog: '#1b1a26', sky: '#15141d' },
  },

  /* ---------------------------------------------------------------- the Proving Path: six small rooms in a line (tutorial.js) */
  proving: {
    name: 'The Proving Path', seed: 23,
    rooms: [
      { id: 'footing', u: 0, v: 0, r: 8.5, floor: 'dirt', braz: 2 },
      { id: 'blade', u: 3, v: 21, r: 7.5, floor: 'stone', braz: 2 },
      { id: 'ward', u: -2, v: 41, r: 8, braz: 2 },
      { id: 'reading', u: 2, v: 62, r: 8.5, floor: 'stone', braz: 2 },
      { id: 'weaving', u: -2, v: 83, r: 8.5, braz: 2 },
      { id: 'resources', u: 0, v: 104, r: 9, floor: 'stone', braz: 2 },
    ],
    paths: [
      { a: 'footing', b: 'blade', pts: [[1.5, 10.5]], w: 3 },
      { a: 'blade', b: 'ward', pts: [[0.5, 31]], w: 3 },
      { a: 'ward', b: 'reading', pts: [[0, 51.5]], w: 3 },
      { a: 'reading', b: 'weaving', pts: [[0, 72.5]], w: 3 },
      { a: 'weaving', b: 'resources', pts: [[-1, 93.5]], w: 3 },
      { a: 'resources', b: null, pts: [[0, 113], [0, 120]], w: 3 },
    ],
    shrines: [], gates: [], packs: [], spawn: [0, -5], exit2: [0, 118],
    tint: { fog: '#1a1c24', sky: '#14151c' },
  },

  /* ---------------------------------------------------------------- boss arenas: one stone ring each */
  arena_gatekeeper: {
    name: 'The Gate Hall', boss: 'gatekeeper', seed: 31,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 15, floor: 'stone', cols: 8, braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -14], [0, -19]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -13], bossAt: [0, 4], exit: [0, -17],
    tint: { fog: '#1e1a1a', sky: '#161214' },
  },
  arena_witch: {
    name: 'The Lantern Garden', boss: 'witch', seed: 47,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 16, braz: 6 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -15], [0, -20]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -14], bossAt: [0, 5], exit: [0, -18],
    tint: { fog: '#1a1a26', sky: '#12121c' },
  },
  arena_ravager: {
    name: 'The Hollow Den', boss: 'ravager', seed: 59,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 17, floor: 'dirt', braz: 3 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -16], [0, -21]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -15], bossAt: [0, 5], exit: [0, -19],
    tint: { fog: '#201a18', sky: '#17120f' },
  },
  arena_colossus: {
    name: 'The Ruin Arena', boss: 'colossus',
    rooms: [{ id: 'arena', u: 0, v: 0, r: 17, floor: 'stone', cols: 10, braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -16], [0, -21]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -15], bossAt: [0, 2], exit: [0, -19], rift: true, onward: { region: 'reaches', at: [-7, 12], name: 'the Far Reaches' },
    tint: { fog: '#201820', sky: '#17121a' },
  },

  /* ---------------------------------------------------------------- the Far Reaches (region 2; placeholder name): past the Colossus */
  reaches: {
    name: 'The Far Reaches', seed: 71,
    rooms: [
      { id: 'landing', u: 0, v: 0, r: 9, floor: 'stone', braz: 2 },
      { id: 'ravine', u: -6, v: 24, r: 11, floor: 'dirt' },
      { id: 'wood', u: 5, v: 50, r: 12 },
      { id: 'shore', u: -3, v: 76, r: 11, floor: 'dirt', braz: 2 },
      { id: 'ridge', u: -1, v: 108, r: 10, floor: 'stone', braz: 2 },
      { id: 'temple', u: 5, v: 136, r: 11, floor: 'stone', cols: 6 },
      { id: 'grove', u: 0, v: 164, r: 11 },
      { id: 'steps', u: -4, v: 196, r: 10, floor: 'stone', braz: 4 },
      { id: 'plateau', u: 2, v: 224, r: 11, floor: 'stone', cols: 6 },
    ],
    paths: [
      { a: 'landing', b: 'ravine', pts: [[0, 7], [-2, 12], [-5, 15]] },
      { a: 'ravine', b: 'wood', pts: [[-4, 34], [0, 38], [4, 40]] },
      { a: 'wood', b: 'shore', pts: [[4, 61], [1, 65], [-2, 67]] },
      { a: 'shore', b: 'ridge', pts: [[-3, 86], [-3, 94], [-2, 99]] },
      { a: 'ridge', b: 'temple', pts: [[0, 117], [2, 122], [4, 126]] },
      { a: 'temple', b: 'grove', pts: [[4, 146], [2, 150], [1, 154]] },
      { a: 'grove', b: 'steps', pts: [[0, 174], [0, 182], [-2, 187]] },
      { a: 'steps', b: 'plateau', pts: [[-3, 205], [0, 210], [2, 214]] },
      { a: 'plateau', b: null, pts: [[2, 234], [2, 242]] },
    ],
    shrines: [
      { id: 'landing', u: 2.5, v: 2, name: 'The Landing' },
      { id: 'wood', u: 8, v: 53, name: 'The Old Wood' },
      { id: 'shore', u: 0, v: 79, name: 'The Shore' },
      { id: 'ridge', u: 2, v: 110, name: 'The Ridge' },
      { id: 'temple', u: 9, v: 139, name: 'The Sunken Temple' },
      { id: 'grove', u: 3, v: 167, name: 'The Grove' },
      { id: 'steps', u: -1, v: 198, name: 'The Burning Steps' },
      { id: 'plateau', u: 5, v: 226, name: 'The High Plateau' },
    ],
    gates: [   // as in the valley: beat the boss behind each to pass
      { id: 'hound', boss: 'hound', u: -1.5, v: 37, along: [4, 2] },
      { id: 'bladewolf', boss: 'bladewolf', u: 1, v: 64, along: [-3, 2] },
      { id: 'titan', boss: 'titan', u: -3, v: 90, along: [0, 1] },
      { id: 'paladin', boss: 'paladin', u: 2, v: 122, along: [2, 5] },
      { id: 'ronin', boss: 'ronin', u: 2, v: 150, along: [-1, 2] },
      { id: 'vanara', boss: 'vanara', u: 0, v: 178, along: [0, 1] },
      { id: 'ascetic', boss: 'ascetic', u: 0, v: 210, along: [3, 5] },
      { id: 'sovereign', boss: 'sovereign', u: 2, v: 238, along: [0, 1] },
    ],
    packs: [
      ['husk', -8, 22, 'ravine'], ['husk', -4, 26, 'ravine'], ['shield', -6, 28, 'ravine'], ['wisp', -9, 29, 'ravine'],
      ['skitter', -1, 12, 'p0'], ['skitter', -2, 13, 'p0'], ['skitter', -0.5, 13.6, 'p0'],
      ['brute', 5, 52, 'wood'], ['husk', 2, 47, 'wood'], ['husk', 8, 47, 'wood'], ['wisp', 9, 55, 'wood'],
      ['shield', -4, 73, 'shore'], ['husk', -1, 74, 'shore'], ['wisp', -6, 79, 'shore'],
      ['brute', -2, 106, 'ridge'], ['husk', -5, 110, 'ridge'], ['husk', 2, 104, 'ridge'],
      ['shield', 3, 134, 'temple'], ['shield', 7, 134, 'temple'], ['wisp', 5, 140, 'temple'], ['wisp', 1, 138, 'temple'],
      ['skitter', -2, 162, 'grove'], ['skitter', -1, 163, 'grove'], ['skitter', -3, 163, 'grove'], ['brute', 2, 166, 'grove'], ['husk', -4, 168, 'grove'],
      ['husk', -6, 194, 'steps'], ['husk', -2, 194, 'steps'], ['wisp', -5, 199, 'steps'], ['wisp', -1, 200, 'steps'],
      ['shield', 0, 222, 'plateau'], ['brute', 4, 222, 'plateau'], ['wisp', 2, 228, 'plateau'], ['skitter', -1, 226, 'plateau'], ['skitter', 0, 227, 'plateau'],
    ],
    spawn: [0, -2],
    tint: { fog: '#1a1e24', sky: '#12161c' },
  },
  arena_hound: {
    name: 'The Ash Ravine', boss: 'hound', seed: 83,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 18, floor: 'dirt', braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -17], [0, -22]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -15], bossAt: [0, 5], exit: [0, -20],
    tint: { fog: '#22181a', sky: '#181012' },
  },
  arena_bladewolf: {
    name: 'The Moonless Glade', boss: 'bladewolf', seed: 89,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 17, cols: 6 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -16], [0, -21]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -14], bossAt: [0, 5], exit: [0, -19],
    tint: { fog: '#161a22', sky: '#0f1218' },
  },
  arena_paladin: {
    name: 'The Hall of Oaths', boss: 'paladin', seed: 101,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 17, floor: 'stone', cols: 8, braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -16], [0, -21]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -14], bossAt: [0, 5], exit: [0, -19],
    tint: { fog: '#1e1c22', sky: '#16141a' },
  },
  arena_ronin: {
    name: 'The Red Courtyard', boss: 'ronin', seed: 103,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 16, floor: 'dirt', braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -15], [0, -20]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -13], bossAt: [0, 5], exit: [0, -18],
    tint: { fog: '#22161a', sky: '#170f12' },
  },
  arena_vanara: {
    name: 'The Old Grove', boss: 'vanara', seed: 107,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 19, braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -18], [0, -23]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -16], bossAt: [0, 5], exit: [0, -21],
    tint: { fog: '#1a2018', sky: '#121810' },
  },
  arena_ascetic: {
    name: 'The Burning Ghat', boss: 'ascetic', seed: 109,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 16, floor: 'stone', braz: 6 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -15], [0, -20]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -13], bossAt: [0, 5], exit: [0, -18],
    tint: { fog: '#24201e', sky: '#1a1614' },
  },
  arena_sovereign: {
    name: 'The Storm Plateau', boss: 'sovereign', seed: 113,
    rooms: [{ id: 'arena', u: 0, v: 0, r: 21, floor: 'stone', cols: 6, braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -20], [0, -25]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -18], bossAt: [0, 7], exit: [0, -23],
    tint: { fog: '#1a1e2a', sky: '#10141e' },
  },
  arena_titan: {
    name: 'The Drowned Pier', boss: 'titan', seed: 97,
    rooms: [{ id: 'pier', u: 0, v: 0, r: 9.5, floor: 'stone', cols: 4, braz: 2 }],
    paths: [{ a: 'pier', b: null, pts: [[0, -9], [0, -14]] }],
    lake: { u: 0, v: 13, r: 25 },
    shrines: [], gates: [], packs: [], spawn: [0, -7], bossAt: [0, 14.5], exit: [0, -12],
    tint: { fog: '#16202a', sky: '#10161e' },
  },
};


// the bosses and the arenas they wait in (Trials lists these)
// from: the region whose gate leads in (you leave the arena on the gate's far side)
export const BOSSES = [
  { id: 'gatekeeper', name: 'The Gatekeeper', region: 'arena_gatekeeper', gate: 'gatekeeper', from: 'valley' },
  { id: 'witch', name: 'The Lantern Witch', region: 'arena_witch', gate: 'witch', from: 'valley' },
  { id: 'ravager', name: 'The Ravager', region: 'arena_ravager', gate: 'ravager', from: 'valley' },
  { id: 'colossus', name: 'The Ruin Colossus', region: 'arena_colossus', gate: 'colossus', from: 'valley' },
  { id: 'hound', name: 'The Threefold Hound', region: 'arena_hound', gate: 'hound', from: 'reaches' },
  { id: 'bladewolf', name: 'The Blade-Jaw Wolf', region: 'arena_bladewolf', gate: 'bladewolf', from: 'reaches' },
  { id: 'titan', name: 'The Drowned Titan', region: 'arena_titan', gate: 'titan', from: 'reaches' },
  { id: 'paladin', name: 'The Oathbound Paladin', region: 'arena_paladin', gate: 'paladin', from: 'reaches' },
  { id: 'ronin', name: 'The Crimson Ronin', region: 'arena_ronin', gate: 'ronin', from: 'reaches' },
  { id: 'vanara', name: 'The Vanara Champion', region: 'arena_vanara', gate: 'vanara', from: 'reaches' },
  { id: 'ascetic', name: 'The Ash Ascetic', region: 'arena_ascetic', gate: 'ascetic', from: 'reaches' },
  { id: 'sovereign', name: 'The Storm Sovereign', region: 'arena_sovereign', gate: 'sovereign', from: 'reaches' },
];
export const REGION_NAMES = { valley: 'The Valley', reaches: 'The Far Reaches', castle: 'The High Bastion' };
LAYOUTS.castle = buildCastle();
