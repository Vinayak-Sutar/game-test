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
