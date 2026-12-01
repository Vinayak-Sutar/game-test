// Sandbox island layout: pure data. Coordinates in metres, x east, z south. Island spans 0..160.
export const WORLD_N = 160;
export const ISLAND = { cx: 80, cz: 78, r: 70 };

export const ZONES = [
  { id: 'camp',   name: 'Camp',              x: 80,  z: 116, r: 15, h: 2.0, floor: 'dirt',  desc: 'Spawn, dummies, archery range' },
  { id: 'garden', name: 'Element Garden',    x: 38,  z: 86,  r: 19, h: 1.6, floor: 'grass', desc: 'Fire, frost, spore, glow testbeds' },
  { id: 'puzzle', name: 'Puzzle Playground', x: 44,  z: 42,  r: 17, h: 2.6, floor: 'grass', desc: 'Multi-solution vignettes' },
  { id: 'pens',   name: 'Enemy Pens',        x: 124, z: 80,  r: 16, h: 2.0, floor: 'dirt',  desc: 'Spawn and study enemies' },
  { id: 'arena',  name: 'Boss Arena',        x: 86,  z: 32,  r: 19, h: 5.0, floor: 'dirt',  raised: true, desc: 'Boss fights' },
  { id: 'plaza',  name: 'Look-dev Plaza',    x: 124, z: 120, r: 13, h: 2.6, floor: 'stone', desc: 'Lighting and materials' },
];

// Dirt paths between zones (with a bend point so they don't look ruled).
export const PATHS = [
  ['camp', 'garden', [58, 108]],
  ['garden', 'puzzle', [36, 64]],
  ['camp', 'pens', [104, 104]],
  ['camp', 'arena', [84, 74]],
  ['camp', 'plaza', [102, 124]],
  ['puzzle', 'arena', [64, 34]],
];

export const PONDS = [
  { x: 30, z: 80, r: 7.5, zone: 'garden' },
  { x: 46, z: 40, r: 9, zone: 'puzzle', islet: 2.8 },
];

// Props per zone (procedural placeholders until real art). Positions are absolute.
export const PROPS = [
  // camp: dummies + archery range
  ...[[74, 112], [78, 110], [82, 110], [86, 112]].map(([x, z]) => ({ k: 'dummy', x, z })),
  ...[[72, 100, 10], [80, 96, 20], [88, 92, 30]].map(([x, z, d]) => ({ k: 'target', x, z, label: d + ' m' })),
  { k: 'brazier', x: 72, z: 120 }, { k: 'brazier', x: 88, z: 120 },
  { k: 'tent', x: 70, z: 124, ry: 0.5 }, { k: 'tent', x: 91, z: 125, ry: -0.6 },
  // plaza: ruins, material spheres, torches
  ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return { k: 'pillar', x: 124 + Math.cos(a) * 9, z: 120 + Math.sin(a) * 9, broken: i % 3 === 1 }; }),
  ...['iron', 'gold', 'cloth', 'stone', 'wood', 'ember'].map((m, i) => ({ k: 'sphere', mat: m, x: 119 + (i % 3) * 5, z: 117 + Math.floor(i / 3) * 6 })),
  { k: 'torch', x: 116, z: 112 }, { k: 'torch', x: 132, z: 112 }, { k: 'torch', x: 116, z: 128 }, { k: 'torch', x: 132, z: 128 },
  // arena ring of columns
  ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return { k: 'pillar', x: 86 + Math.cos(a) * 12.5, z: 32 + Math.sin(a) * 12.5, tall: true }; }),
  { k: 'brazier', x: 80, z: 46 }, { k: 'brazier', x: 92, z: 46 }, { k: 'brazier', x: 73, z: 27 }, { k: 'brazier', x: 99, z: 27 },
  // pens: fence ring
  ...Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2; return { k: 'fence', x: 124 + Math.cos(a) * 12, z: 80 + Math.sin(a) * 12, ry: -a }; }),
  // signposts at each zone entrance
  { k: 'sign', x: 69, z: 106, text: 'Camp' }, { k: 'sign', x: 50, z: 94, text: 'Element Garden' }, { k: 'sign', x: 52, z: 54, text: 'Puzzle Playground' },
  { k: 'sign', x: 110, z: 88, text: 'Enemy Pens' }, { k: 'sign', x: 82, z: 56, text: 'Boss Arena' }, { k: 'sign', x: 112, z: 116, text: 'Look-dev Plaza' },
];

// Chemistry testbeds in the Element Garden (cells are 1 m; materials from logic/chemistry.js M:
// DRY 2, BRAMBLE 3, WOOD 4, SAP 5, MUD 8, STONE 9, MOSS 12). Stage 5 adds the puzzle vignettes.
export const CHEM_LAYOUT = {
  rects: [
    [41, 73, 46, 78, 2],    // dry grass field: fire races across it, downwind fastest
    [49, 80, 50, 88, 3],    // bramble hedge: only fire gets through (it grows back)
    [41, 92, 46, 92, 5], [46, 93, 46, 95, 5],   // sap fuse to the powder barrel
    [38, 95, 41, 98, 9],    // stone slab: heat it (Ember), then Frost = steam; the crate rides the steam up
    [26, 90, 29, 93, 12],   // moss: Spore grows bouncy fungus caps
    [43, 82, 46, 85, 8],    // mud: slows you; Frost turns it slippery
    // bramble maze: burn or cut your way through
    [51, 88, 51, 88, 3], [53, 88, 54, 88, 3], [51, 95, 54, 95, 3], [51, 89, 51, 94, 3], [54, 89, 54, 94, 3], [52, 90, 53, 90, 3], [53, 92, 53, 93, 3], [52, 94, 52, 94, 3],
  ],
  walls: [[45, 98, 49, 98]],                // cracked wall: heat + frost shatters it, or blow it up
  barrels: [[46.5, 96.5]],
  crystals: [[30, 99, 90], [26, 95, 0]],   // [i, j, beam heading°]: Glow charges it; the second one's beam (via its mirror) charges the first
  mirrors: [[36.5, 99.5, -45], [26.5, 99.5, 135]],   // strike to turn 45°
  doors: [[34.8, 104.5, 0, 3]],             // opens while light reaches its socket
  crates: [[40.5, 96.5]],
};

// Puzzle Playground: six vignettes around the pond, each with 3+ ways in (README "Puzzle Playground").
// area: [x0, z0, x1, z1] reset by its stone · rune: [x, z, height above ground] · posts: Vine Hook anchors [x, z, height]
// rects/rings: materials (see CHEM_LAYOUT) · blocks: stone [x, z, w, d, h] · others as in CHEM_LAYOUT
export const PUZZLES = [
  { id: 'islet', name: 'Reach the islet', area: [32.5, 38.6, 50, 46], rune: [46.2, 39.4], reset: [34.5, 43.5],
    posts: [[45.2, 41.2]], rects: [[33, 39, 35, 41, 2], [36, 40, 36, 40, 5]],
    log: { x: 36.9, z: 40.5, to: [44.2, 40.5], rope: [36, 40] } },             // ice · raft · pillars · hook · burn the rope
  { id: 'vault', name: 'Sealed vault', area: [54, 36, 62, 44], rune: [58.9, 39.9], reset: [55.2, 37.2],
    walls: [[57, 38, 60, 38], [57, 41, 60, 41], [57, 39, 57, 40], [60, 39, 60, 40]],
    barrels: [[55.9, 39.9]], rects: [[55, 41, 56, 42, 9]], crates: [[56.45, 41.5]] },   // heat+frost · barrel · pillar climb · steam crate
  { id: 'thicket', name: 'Bramble thicket', area: [48, 46, 57, 55], rune: [52.5, 50.5], reset: [48.8, 47],
    rings: [[52.5, 50.5, 1.6, 3.1, 3]], posts: [[53.3, 51.4]] },                 // burn · Leaf-rang · hook the post
  { id: 'ledge', name: 'High ledge', area: [35, 47, 44, 56], rune: [40.2, 51.2, 2.5], reset: [35.8, 54.8],
    blocks: [[40, 51, 3, 3, 2.5]], posts: [[39.2, 50.3, 2.5]], rects: [[36, 50, 37, 51, 9], [39, 53, 41, 54, 12]], crates: [[37.95, 51]] },   // steam crate · pillar + jump · fungus bounce · hook
  { id: 'gate', name: 'Light the gate', area: [30, 29, 40, 38.5], rune: [35, 33], reset: [31.5, 33.5],
    blocks: [[33.05, 33, 0.8, 4.6, 2.4], [36.95, 32.8, 0.8, 4.2, 2.4], [35, 31.1, 4.7, 0.8, 2.4]], doors: [[34.7, 35.4, 0, 2.8]],
    crystals: [[29, 37, 90]], mirrors: [[36.3, 37.5, 135]], posts: [[34.4, 32.3]] },   // charge + strike the mirror twice · pillar climb · hook
  { id: 'lanterns', name: 'Lantern row', area: [48, 26, 57, 34], rune: [52.5, 31.8], reset: [56.2, 32],
    lanterns: [[50.5, 29.5], [52.5, 29.5], [54.5, 29.5]], rects: [[50, 29, 51, 29, 5], [52, 29, 52, 29, 5], [54, 29, 54, 29, 5]] },   // 3 ember arrows · ember Leaf-rang · sap line + arrow · Ember Pot
];
