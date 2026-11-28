// Look presets. Art rule: muted world, loud accents. `pal` colours the code-built faceted world;
// the rest drives sun, sky, fog, grade, grass and ambient particles.
export const BIOMES = {
  hollow: {
    name: 'Grey hollow',
    pal: { grass: '#5d6b4a', grassLight: '#8b9366', dirt: '#77685a', rock: '#6d6b70', rockDark: '#25232b', sand: '#968c78', leaf: '#46583f', leafLight: '#7c8f63', bark: '#46392f', stone: '#a6a197', moss: '#66764a' },
    sun: { color: '#fff3e2', intensity: 3.1, az: 0.75, el: 0.82 }, hemi: { sky: '#bcc4d2', ground: '#46403c', intensity: 0.85 },
    sky: { top: '#56626f', mid: '#a6adb0', horizon: '#d6d0c4' }, fog: { color: '#b4b8b6', density: 0.017 }, clouds: '#d8d6d0',
    exposure: 1.02, bloom: { strength: 0.5, threshold: 0.82, radius: 0.55 },
    grade: { sat: 0.9, contrast: 1.16, lift: [0.0, 0.01, 0.03], gain: [1.03, 1.0, 0.97], vignette: 0.42 },
    grass: ['#56644a', '#a8ac7a'], water: ['#2f4c55', '#7c9ea2'], particles: 'ash', torch: 1.0,
  },
  meadow: {
    name: 'Bright meadow',
    pal: { grass: '#6a8a46', grassLight: '#b4bf6a', dirt: '#9a7e5c', rock: '#82807e', rockDark: '#2e2c34', sand: '#b8a882', leaf: '#4f7a3e', leafLight: '#a6c26a', bark: '#5a4232', stone: '#cfc6b4', moss: '#7a9a4a' },
    sun: { color: '#fff1d6', intensity: 3.3, az: 0.85, el: 0.92 }, hemi: { sky: '#bcd8ff', ground: '#6b5a3c', intensity: 1.05 },
    sky: { top: '#5d8fc8', mid: '#a9c8e4', horizon: '#f0dcc0' }, fog: { color: '#cad8e2', density: 0.012 }, clouds: '#f6efe6',
    exposure: 1.0, bloom: { strength: 0.35, threshold: 0.86, radius: 0.5 },
    grade: { sat: 1.05, contrast: 1.06, lift: [0.01, 0.0, 0.02], gain: [1.03, 1.0, 0.96], vignette: 0.32 },
    grass: ['#55762c', '#c3cf6a'], water: ['#2a6b7a', '#7fc4c8'], particles: 'pollen', torch: 0.5,
  },
  dusk: {
    name: 'Golden dusk',
    pal: { grass: '#6a6a40', grassLight: '#c0a35a', dirt: '#8f6a4c', rock: '#7c6a72', rockDark: '#2e2238', sand: '#b0906a', leaf: '#4f5a38', leafLight: '#b09a52', bark: '#4e3428', stone: '#c8b49a', moss: '#7a7a40' },
    sun: { color: '#ffb46a', intensity: 3.2, az: 2.4, el: 0.32 }, hemi: { sky: '#8a7fb8', ground: '#5a3a28', intensity: 0.85 },
    sky: { top: '#34437a', mid: '#c27a6a', horizon: '#ffc27a' }, fog: { color: '#d4987a', density: 0.016 }, clouds: '#f0a878',
    exposure: 1.05, bloom: { strength: 0.6, threshold: 0.78, radius: 0.6 },
    grade: { sat: 1.05, contrast: 1.1, lift: [0.03, 0.0, 0.05], gain: [1.08, 0.98, 0.9], vignette: 0.42 },
    grass: ['#5a5a26', '#c8a64e'], water: ['#3a4a6a', '#e8a070'], particles: 'motes', torch: 1.0,
  },
  crypt: {
    name: 'Dark crypt',
    pal: { grass: '#2f3a34', grassLight: '#55665a', dirt: '#3e3a40', rock: '#4a4c58', rockDark: '#121218', sand: '#5a5a60', leaf: '#26332e', leafLight: '#4a5e52', bark: '#2a2428', stone: '#6e7080', moss: '#3a4a3e' },
    sun: { color: '#9fb4ff', intensity: 1.4, az: 1.6, el: 0.75 }, hemi: { sky: '#46507a', ground: '#18141c', intensity: 0.7 },
    sky: { top: '#070912', mid: '#18203a', horizon: '#2e3854' }, fog: { color: '#1e2640', density: 0.024 }, clouds: '#2e3650',
    exposure: 1.3, bloom: { strength: 0.85, threshold: 0.68, radius: 0.7 },
    grade: { sat: 0.85, contrast: 1.15, lift: [0.0, 0.01, 0.03], gain: [0.95, 0.98, 1.08], vignette: 0.6 },
    grass: ['#26342a', '#5a6e52'], water: ['#0a1420', '#2a4a5a'], particles: 'fireflies', torch: 1.6,
  },
  ember: {
    name: 'Ember wastes',
    pal: { grass: '#4a3e30', grassLight: '#7a6040', dirt: '#5a3e32', rock: '#4a3a3a', rockDark: '#180c0c', sand: '#6a4a3a', leaf: '#3a2e24', leafLight: '#7a5a34', bark: '#2a1a14', stone: '#7a6458', moss: '#4a4030' },
    sun: { color: '#ff8a50', intensity: 1.8, az: 3.6, el: 0.45 }, hemi: { sky: '#6a2a24', ground: '#1a0a08', intensity: 0.6 },
    sky: { top: '#1a0a0a', mid: '#5a1a12', horizon: '#c2481e' }, fog: { color: '#4a1c14', density: 0.022 }, clouds: '#5a2418',
    exposure: 1.05, bloom: { strength: 0.9, threshold: 0.7, radius: 0.65 },
    grade: { sat: 0.92, contrast: 1.14, lift: [0.03, 0.01, 0.02], gain: [1.06, 0.97, 0.9], vignette: 0.5 },
    grass: ['#4a3a24', '#8a7040'], water: ['#3a0a04', '#ff6a2a'], particles: 'embers', torch: 1.3,
  },
};
export const BIOME_ORDER = ['hollow', 'meadow', 'dusk', 'crypt', 'ember'];
