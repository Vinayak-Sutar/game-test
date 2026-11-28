// Procedural placeholder props (dummies, targets, braziers, pillars, fences, signs, tents, look-dev spheres).
// Each returns { obj, collider?, fire?, dummy? } so gameplay and lighting can hook in.
import * as THREE from 'three';
import { xray } from './xray.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/util.js';

const M = {
  wood: new THREE.MeshStandardMaterial({ color: '#6a5646', roughness: 0.9, flatShading: true }),
  darkwood: new THREE.MeshStandardMaterial({ color: '#3e3230', roughness: 0.9, flatShading: true }),
  straw: new THREE.MeshStandardMaterial({ color: '#a8946a', roughness: 1, flatShading: true }),
  cloth: new THREE.MeshStandardMaterial({ color: '#8a2e2a', roughness: 0.95 }),
  canvas: new THREE.MeshStandardMaterial({ color: '#b0a690', roughness: 0.95, side: THREE.DoubleSide, flatShading: true }),
  marble: new THREE.MeshStandardMaterial({ color: '#b8b2a6', roughness: 0.8, flatShading: true }),
  iron: new THREE.MeshStandardMaterial({ color: '#3a3a40', roughness: 0.4, metalness: 0.85 }),
  gold: new THREE.MeshStandardMaterial({ color: '#d8a84a', roughness: 0.28, metalness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: '#7d7a76', roughness: 0.9, flatShading: true }),
  ember: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff6a1a', emissiveIntensity: 3 }),
  coal: new THREE.MeshStandardMaterial({ color: '#1c1410', roughness: 1, emissive: '#ff4a10', emissiveIntensity: 0.6 }),
};
for (const k in M) if (k !== 'ember' && k !== 'coal') xray(M[k]);   // props go see-through around the Knight
export const PROP_MATS = M;

function targetTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  ['#efe6d0', '#b8322a', '#efe6d0', '#b8322a', '#d8a84a'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(64, 64, 62 - i * 13, 0, Math.PI * 2); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function signTexture(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#6a4a30'; g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(30,18,10,${0.15 + Math.random() * 0.2})`; g.beginPath(); const y = Math.random() * 128; g.moveTo(0, y); g.bezierCurveTo(170, y + 6, 340, y - 6, 512, y); g.stroke(); }
  g.fillStyle = '#f3e2c0'; g.font = '600 54px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let flameTex = null;
export function flameTexture() {
  if (flameTex) return flameTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 100, 2, 32, 84, 58); gr.addColorStop(0, 'rgba(255,245,210,.95)'); gr.addColorStop(0.2, 'rgba(255,180,70,.7)'); gr.addColorStop(0.55, 'rgba(255,80,20,.3)'); gr.addColorStop(1, 'rgba(255,40,0,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(60, 60, 64, 110, 32, 126); g.bezierCurveTo(0, 110, 4, 60, 32, 2); g.fill();
  flameTex = new THREE.CanvasTexture(c); flameTex.colorSpace = THREE.SRGBColorSpace; return flameTex;
}
function flame(scale) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.set(0.42 * scale, 1.0 * scale, 1); return s;
}

let TT = null;
export function makeProp(p, world) {
  const y = world.heightAt(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y, p.z); g.rotation.y = p.ry || 0;
  const add = (geo, mat, x = 0, yy = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, yy, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const out = { obj: g, kind: p.k };
  switch (p.k) {
    case 'dummy': {
      add(new THREE.CylinderGeometry(0.06, 0.07, 1.9, 6), M.darkwood, 0, 0.95);
      const body = new THREE.Group(); body.position.y = 0.2; g.add(body);
      const bm = (geo, mat, yy) => { const m = new THREE.Mesh(geo, mat); m.position.y = yy; m.castShadow = true; body.add(m); return m; };
      bm(new THREE.CapsuleGeometry(0.26, 0.55, 4, 10), M.straw, 1.05); bm(new THREE.SphereGeometry(0.2, 12, 10), M.straw, 1.68);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), M.darkwood); arm.rotation.z = Math.PI / 2; arm.position.y = 1.3; body.add(arm);
      bm(new THREE.TorusGeometry(0.27, 0.03, 6, 16), M.cloth, 0.78).rotation.x = Math.PI / 2;
      out.collider = { x: p.x, z: p.z, r: 0.35 }; out.dummy = { body, hp: 100, max: 100, wob: 0, wobV: 0, flash: 0, x: p.x, z: p.z, y };
      break;
    }
    case 'target': {
      TT = TT || targetTexture();
      const face = add(new THREE.CylinderGeometry(0.75, 0.75, 0.18, 24), [M.straw, new THREE.MeshStandardMaterial({ map: TT, roughness: 0.9 }), M.straw], 0, 1.35, 0);
      face.rotation.x = Math.PI / 2; face.rotation.z = 0; g.lookAt(80, y, 116);
      for (const s of [-1, 1]) { const leg = add(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), M.darkwood, s * 0.45, 0.8, -0.25); leg.rotation.x = 0.25; }
      out.collider = { x: p.x, z: p.z, r: 0.8 }; out.dummy = { body: face, hp: 999, max: 999, wob: 0, wobV: 0, flash: 0, x: p.x, z: p.z, y: y + 0.6, target: true };
      break;
    }
    case 'brazier': case 'torch': {
      const tall = p.k === 'torch';
      if (tall) { add(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), M.darkwood, 0, 1.1); add(new THREE.CylinderGeometry(0.16, 0.08, 0.25, 8, 1, true), M.iron, 0, 2.25); }
      else { add(new THREE.CylinderGeometry(0.1, 0.16, 0.9, 8), M.iron, 0, 0.45); add(new THREE.CylinderGeometry(0.55, 0.3, 0.35, 14, 1, true), M.iron, 0, 1.05); add(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 14), M.coal, 0, 1.0); }
      const f = flame(tall ? 0.8 : 1.15); f.position.y = tall ? 2.65 : 1.55; g.add(f);
      out.fire = { x: p.x, y: y + (tall ? 2.6 : 1.6), z: p.z, sprite: f, base: f.scale.clone(), seed: Math.random() * 10, power: tall ? 1 : 1.5 };
      out.collider = { x: p.x, z: p.z, r: tall ? 0.2 : 0.55 };
      break;
    }
    case 'pillar': {
      const h = p.tall ? 5.2 : 4.2, r = rng(Math.round(p.x * 13 + p.z)), hh = p.broken ? h * (0.35 + r() * 0.3) : h;
      const shaft = new THREE.CylinderGeometry(0.42, 0.48, hh, 20, 6); shaft.translate(0, hh / 2 + 0.3, 0);
      const sp = shaft.attributes.position; for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getZ(i), sp.getX(i)), k = 1 - 0.06 * Math.max(0, Math.cos(a * 10)); sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); }
      shaft.computeVertexNormals();
      const parts = [shaft, new THREE.BoxGeometry(1.2, 0.3, 1.2).translate(0, 0.15, 0)];
      if (!p.broken) parts.push(new THREE.BoxGeometry(1.15, 0.28, 1.15).translate(0, hh + 0.44, 0), new THREE.CylinderGeometry(0.62, 0.45, 0.2, 20).translate(0, hh + 0.24, 0));
      add(mergeGeometries(parts.map(x => x.toNonIndexed())), M.marble);
      if (p.broken) for (let i = 0; i < 3; i++) { const c = add(new THREE.DodecahedronGeometry(0.3 + r() * 0.25, 0), M.marble, (r() - 0.5) * 2.4, 0.2, (r() - 0.5) * 2.4); c.rotation.set(r() * 3, r() * 3, r() * 3); }
      out.collider = { x: p.x, z: p.z, r: 0.6 };
      break;
    }
    case 'fence': {
      add(new THREE.BoxGeometry(0.12, 1.1, 0.12), M.darkwood, -1.4, 0.55); add(new THREE.BoxGeometry(0.12, 1.1, 0.12), M.darkwood, 1.4, 0.55);
      add(new THREE.BoxGeometry(3.4, 0.1, 0.06), M.wood, 0, 0.85); add(new THREE.BoxGeometry(3.4, 0.1, 0.06), M.wood, 0, 0.45);
      break;
    }
    case 'sign': {
      add(new THREE.CylinderGeometry(0.07, 0.08, 2.1, 6), M.darkwood, 0, 1.05);
      const plank = add(new THREE.BoxGeometry(1.9, 0.48, 0.06), [M.wood, M.wood, M.wood, M.wood, new THREE.MeshStandardMaterial({ map: signTexture(p.text), roughness: 0.85 }), M.wood], 0, 1.75, 0.08);
      plank.rotation.y = Math.PI / 4; out.collider = { x: p.x, z: p.z, r: 0.2 };
      break;
    }
    case 'tent': {
      const cone = new THREE.ConeGeometry(2.1, 2.6, 6, 1, true); add(cone, M.canvas, 0, 1.3);
      add(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 5), M.darkwood, 0, 1.6);
      out.collider = { x: p.x, z: p.z, r: 2 };
      break;
    }
    case 'sphere': {
      const mat = { iron: M.iron, gold: M.gold, cloth: M.cloth, stone: M.stone, wood: M.wood, ember: M.ember }[p.mat];
      add(new THREE.CylinderGeometry(0.5, 0.6, 0.6, 16), M.marble, 0, 0.3); add(new THREE.SphereGeometry(0.7, 32, 20), mat, 0, 1.3);
      out.collider = { x: p.x, z: p.z, r: 0.7 };
      break;
    }
  }
  return out;
}
