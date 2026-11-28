// One door for every asset: CC0 files today, code-built ("proc:") assets later.
// Anything that fails to load falls back to a procedural stand-in so the sandbox always runs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const texLoader = new THREE.TextureLoader(), gltfLoader = new GLTFLoader();
const cache = new Map();
let maxAniso = 4;
export const setAniso = n => { maxAniso = n; };

function procTexture(color = '#777', normal = false) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = normal ? '#8080ff' : color; g.fillRect(0, 0, 64, 64);
  if (!normal) for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},.06)`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = normal ? THREE.NoColorSpace : THREE.SRGBColorSpace; return t;
}

export function texture(path, { srgb = true, fallback = '#777' } = {}) {
  const key = 'tex:' + path; if (cache.has(key)) return cache.get(key);
  const p = new Promise(res => {
    texLoader.load(path, t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; res(t); },
      undefined, () => { console.warn('asset fallback', path); const t = procTexture(fallback, !srgb); t.wrapS = t.wrapT = THREE.RepeatWrapping; res(t); });
  });
  cache.set(key, p); return p;
}

export function gltf(path) {
  const key = 'gltf:' + path; if (cache.has(key)) return cache.get(key);
  const p = new Promise(res => gltfLoader.load(path, g => res(g.scene), undefined, () => { console.warn('asset fallback', path); res(null); }));
  cache.set(key, p); return p;
}

export const TEX = {
  grass: ['assets/tex/aerial_grass_rock_diff.jpg', 'assets/tex/aerial_grass_rock_nor.jpg', '#5a7a3a'],
  dirt: ['assets/tex/forest_leaves_02_diff.jpg', 'assets/tex/forest_leaves_02_nor.jpg', '#6a5238'],
  rock: ['assets/tex/rock_face_03_diff.jpg', 'assets/tex/rock_face_03_nor.jpg', '#6e6860'],
  sand: ['assets/tex/coast_sand_rocks_02_diff.jpg', 'assets/tex/coast_sand_rocks_02_nor.jpg', '#b8a586'],
};
export const MODELS = { rocks: 'assets/models/rock_moss_set_01/rock_moss_set_01_1k.gltf', fern: 'assets/models/fern_02/fern_02_1k.gltf' };

export async function loadTerrainSet() {
  const out = {};
  await Promise.all(Object.entries(TEX).map(async ([k, [d, n, fb]]) => { out[k] = await texture(d, { fallback: fb }); out[k + 'N'] = await texture(n, { srgb: false }); }));
  return out;
}
