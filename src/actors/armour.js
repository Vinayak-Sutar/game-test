// Armour for the Knight: four slots (head, body, arms, legs). Every piece is fitted to the body the character creator
// made (see fitarmour.js for the measuring and fitsets.js for the sets). Themes recolour the shared materials
// (weathered, muted; the aura colour is the only accent). Weapons and bows live in weapons.js.
import * as THREE from 'three';
import { MELEE, BOWS, DEFAULT_WEAPON, DEFAULT_BOW } from './weapons.js';
import { FIT_HEAD, FIT_BODY, FIT_ARMS, FIT_LEGS, LEGACY } from './fitsets.js';
export { MELEE, BOWS, LEGACY };

// ---------------------------------------------------------------- themes (weathered, muted; one aura accent)
export const THEMES = {
  knight:    { name: 'Knight Steel', metal: '#6a6f77', dark: '#26282d', trim: '#a8823f', cloth: '#6a1c22', leather: '#3a2a20', blade: '#d6dae2', aura: '#ffcf7a' },
  warden:    { name: 'Ashen Warden', metal: '#4a474e', dark: '#1c1a1f', trim: '#8a868e', cloth: '#4a3527', leather: '#2a211c', blade: '#bfc2ca', aura: '#ff8a3a', singed: true },
  ashen:     { name: 'Ashen Steel', metal: '#7e828a', dark: '#24262b', trim: '#a68c58', cloth: '#454b5a', leather: '#3a2f27', blade: '#c9ccd2', aura: '#5fe0d0' },
  indigo:    { name: 'Deep Indigo', metal: '#8a92a0', dark: '#20242b', trim: '#b8924a', cloth: '#283563', leather: '#3a2a22', blade: '#cfd6e0', aura: '#47d6ff' },
  bronze:    { name: 'Old Bronze', metal: '#8c6a48', dark: '#2a2119', trim: '#c9a35e', cloth: '#6b2a2a', leather: '#3a2a1e', blade: '#d2c8b8', aura: '#ffad4a' },
  blackiron: { name: 'Black Iron', metal: '#3b3c42', dark: '#16161a', trim: '#8e9099', cloth: '#5c1a1f', leather: '#221a17', blade: '#b6bac2', aura: '#ff4d6a' },
  ivory:     { name: 'Bone Ivory', metal: '#9e978a', dark: '#34302a', trim: '#7d6036', cloth: '#a2967a', leather: '#4f3d2b', blade: '#d6d2c8', aura: '#ffd27a' },
  verdigris: { name: 'Verdigris', metal: '#56796a', dark: '#1e2824', trim: '#b59a55', cloth: '#2d3b33', leather: '#33291f', blade: '#c8d1cb', aura: '#73ffb8' },
};

// ---------------------------------------------------------------- slots
// build(c): c.at(bone) → a fresh container on that bone; c.mesh(geo, mat, parent, x, y, z); c.m = materials;
// c.fit = the body's measurements (null until the body mesh has loaded); c.shell(region, thickness, material) = a layer
// on the skin. covers: body parts hidden under the piece.
export const SLOTS = {
  head: { name: 'Head', variants: FIT_HEAD },
  body: { name: 'Body', variants: FIT_BODY },
  arms: { name: 'Arms', variants: FIT_ARMS },
  legs: { name: 'Legs', variants: FIT_LEGS },
};

export const DEFAULT_LOOK = { head: 'vanguard', body: 'vanguard', arms: 'vanguard', legs: 'vanguard', weapon: DEFAULT_WEAPON, bow: DEFAULT_BOW, theme: 'knight' };
// a saved look with pieces from before the fitted sets → the closest new pieces
export function migrateLook(l) {
  const o = { ...l }; for (const k of Object.keys(LEGACY)) if (o[k] && o[k] !== 'none' && !SLOTS[k].variants[o[k]]) o[k] = LEGACY[k][o[k]] || DEFAULT_LOOK[k];
  return o;
}

export function applyTheme(m, th) {
  const T2 = THEMES[th] || THEMES.ashen;
  m.iron.color.set(T2.metal); m.dark.color.set(T2.dark); m.mail.color.set(T2.dark).lerp(new THREE.Color(T2.metal), 0.25);
  m.trim.color.set(T2.trim); m.cloth.color.set(T2.cloth); m.leather.color.set(T2.leather); m.blade.color.set(T2.blade);
  m.ember.emissive.set(T2.aura); m.eye.emissive.set(T2.aura).lerp(new THREE.Color('#ffffff'), 0.25);
  return T2;
}
