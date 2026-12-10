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
    ],
    shrines: [
      { id: 'camp', u: 2.5, v: 2, name: 'Camp' },
      { id: 'ruins', u: -9, v: 46, name: 'The Broken Court' },
      { id: 'hollow', u: 3, v: 70, name: 'The Hollow' },
      { id: 'court', u: 3, v: 97, name: 'The Last Court' },
    ],
    gates: [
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
      ['skitter', -2, 40, 'p1'], ['skitter', -1, 40.8, 'p1'], ['skitter', -3, 40.6, 'p1'],
      ['husk', 0, 64, 'p2'], ['wisp', -1, 67, 'p2'],
      ['shield', 2, 88, 'p3'], ['husk', 3.8, 87, 'p3'],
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
  arena_colossus: {
    name: 'The Ruin Arena', boss: 'colossus',
    rooms: [{ id: 'arena', u: 0, v: 0, r: 17, floor: 'stone', cols: 10, braz: 4 }],
    paths: [{ a: 'arena', b: null, pts: [[0, -16], [0, -21]] }],
    shrines: [], gates: [], packs: [], spawn: [0, -15], bossAt: [0, 2], exit: [0, -19], rift: true,
    tint: { fog: '#201820', sky: '#17121a' },
  },
};

// the bosses and the arenas they wait in (Trials lists these)
export const BOSSES = [
  { id: 'colossus', name: 'The Ruin Colossus', region: 'arena_colossus', gate: 'colossus' },
];
