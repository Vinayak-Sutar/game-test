// Look-dev presets. Each one drives sun, sky, fog, grade, foliage tint and ambient particles.
export const BIOMES = {
  meadow: {
    name: 'Sunny meadow',
    sun: { color: '#fff1d6', intensity: 3.2, az: 0.85, el: 0.92 }, hemi: { sky: '#bcd8ff', ground: '#6b5a3c', intensity: 1.15 },
    sky: { top: '#5d93d8', mid: '#a9cdf2', horizon: '#f4dcc0' }, fog: { color: '#cfdff0', density: 0.0105 }, clouds: '#f6efe6',
    exposure: 1.0, bloom: { strength: 0.35, threshold: 0.86, radius: 0.5 },
    grade: { sat: 1.12, contrast: 1.06, lift: [0.01, 0.0, 0.02], gain: [1.03, 1.0, 0.96], vignette: 0.32 },
    grass: ['#55762c', '#c3cf6a'], terrainTint: '#ffffff', water: ['#2a6b7a', '#7fc4c8'], particles: 'pollen', torch: 0.4,
  },
  dusk: {
    name: 'Golden dusk',
    sun: { color: '#ffb46a', intensity: 3.0, az: 2.4, el: 0.28 }, hemi: { sky: '#8a7fb8', ground: '#5a3a28', intensity: 0.9 },
    sky: { top: '#36457a', mid: '#c27a6a', horizon: '#ffc27a' }, fog: { color: '#d89a7a', density: 0.014 }, clouds: '#f0a878',
    exposure: 1.05, bloom: { strength: 0.55, threshold: 0.8, radius: 0.6 },
    grade: { sat: 1.15, contrast: 1.1, lift: [0.03, 0.0, 0.04], gain: [1.08, 0.98, 0.9], vignette: 0.4 },
    grass: ['#5a6a26', '#c8a64e'], terrainTint: '#fff0dc', water: ['#3a4a6a', '#e8a070'], particles: 'motes', torch: 0.9,
  },
  crypt: {
    name: 'Dark crypt',
    sun: { color: '#9fb4ff', intensity: 1.3, az: 1.6, el: 0.75 }, hemi: { sky: '#46507a', ground: '#18141c', intensity: 0.75 },
    sky: { top: '#070912', mid: '#18203a', horizon: '#2e3854' }, fog: { color: '#1e2640', density: 0.022 }, clouds: '#2e3650',
    exposure: 1.3, bloom: { strength: 0.8, threshold: 0.7, radius: 0.7 },
    grade: { sat: 0.85, contrast: 1.15, lift: [0.0, 0.01, 0.03], gain: [0.95, 0.98, 1.08], vignette: 0.6 },
    grass: ['#26342a', '#5a6e52'], terrainTint: '#a8aec4', water: ['#0a1420', '#2a4a5a'], particles: 'fireflies', torch: 1.6,
  },
  ember: {
    name: 'Ember wastes',
    sun: { color: '#ff8a50', intensity: 1.6, az: 3.6, el: 0.45 }, hemi: { sky: '#6a2a24', ground: '#1a0a08', intensity: 0.6 },
    sky: { top: '#1a0a0a', mid: '#5a1a12', horizon: '#c2481e' }, fog: { color: '#4a1c14', density: 0.022 }, clouds: '#5a2418',
    exposure: 1.05, bloom: { strength: 0.9, threshold: 0.7, radius: 0.65 },
    grade: { sat: 0.92, contrast: 1.14, lift: [0.03, 0.01, 0.02], gain: [1.06, 0.97, 0.9], vignette: 0.5 },
    grass: ['#4a3a24', '#8a7040'], terrainTint: '#b0948a', water: ['#3a0a04', '#ff6a2a'], particles: 'embers', torch: 1.3,
  },
};
export const BIOME_ORDER = ['meadow', 'dusk', 'crypt', 'ember'];
