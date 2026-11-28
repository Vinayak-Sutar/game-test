// Four candidate art directions. Each is a recipe: geometry profile, palette, material model,
// lighting and post-processing. Same assets, same scene — only the recipe changes.
import * as THREE from 'three';

/* ---------- shared procedural textures ---------- */
function canvasTex(w, h, draw, srgb = true, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Brush strokes: short curved dabs in random directions, light/dark around mid-grey.
export const brushTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * Math.PI, l = 10 + Math.random() * 26, v = 100 + Math.random() * 56 | 0;
    g.strokeStyle = `rgba(${v},${v},${v},${0.25 + Math.random() * 0.35})`; g.lineWidth = 3 + Math.random() * 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 4, y + Math.sin(a) * l * 0.5 - 4, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
}, false);
const paperTex = () => canvasTex(256, 256, (g, w, h) => {
  const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = 200 + Math.random() * 55 | 0; d.data[i] = v; d.data[i + 1] = v - 4; d.data[i + 2] = v - 14; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);
  for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(120,100,80,${Math.random() * 0.08})`; g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 40); g.stroke(); }
});
function toneRamp(steps) { const d = new Uint8Array(steps.length * 4); steps.forEach((v, i) => d.set([v, v, v, 255], i * 4)); const t = new THREE.DataTexture(d, steps.length, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }

/* ---------- material models ---------- */
let BRUSH = null;
// brush: scale = world-space stroke size (smaller = bigger strokes), k = value contrast, hue = warm/cool shift per stroke
export function painterlyMat(extra = {}, brush = { scale: 0.33, k: 0.62, hue: 0 }) {
  BRUSH = BRUSH || brushTex();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...extra });
  m.onBeforeCompile = sh => {
    sh.uniforms.tBrush = { value: BRUSH }; sh.uniforms.uBS = { value: brush.scale }; sh.uniforms.uBK = { value: brush.k }; sh.uniforms.uBH = { value: brush.hue };
    sh.vertexShader = 'varying vec3 vWPb; varying vec3 vWNb;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWPb = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNb = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'uniform sampler2D tBrush; uniform float uBS, uBK, uBH; varying vec3 vWPb; varying vec3 vWNb;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 bw = pow(abs(normalize(vWNb)), vec3(3.0)); bw /= bw.x + bw.y + bw.z;
        float b = texture2D(tBrush, vWPb.zy * uBS).r * bw.x + texture2D(tBrush, vWPb.xz * uBS).r * bw.y + texture2D(tBrush, vWPb.xy * uBS).r * bw.z;
        b = clamp((b - 0.5) * (1.0 + uBH * 2.0) + 0.5, 0.0, 1.0);
        diffuseColor.rgb *= (1.0 - uBK * 0.45) + b * uBK;
        diffuseColor.rgb *= mix(vec3(1.0) - uBH * vec3(0.08, 0.03, -0.12), vec3(1.0) + uBH * vec3(0.1, 0.03, -0.1), b);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.0, 0.9), b); }`)
      // warm light / cool shadow: tint the ambient part toward blue-violet
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= vec3(0.82, 0.9, 1.18);');
  };
  m.customProgramCacheKey = () => 'painterly';
  return m;
}
const MODELS = {
  painterly: () => painterlyMat(),
  paintedFacets: () => painterlyMat({ flatShading: true, roughness: 0.95 }, { scale: 0.2, k: 0.85, hue: 1 }),
  faceted: () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 }),
  clay: () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color('#fff4ea'), clearcoat: 0.18, clearcoatRoughness: 0.55 }),
  ink: (() => { let ramp = null; return () => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: (ramp = ramp || toneRamp([70, 150, 255])) }); })(),
};

/* ---------- the four recipes ---------- */
export const STYLES = [
  {
    id: 'painterly', name: 'Painterly stylized', desc: 'Brushy surfaces, Kuwahara paint filter, warm light / cool shadow.',
    P: { flat: false, smooth: false }, model: 'painterly',
    C: { grass: '#6f8f3a', grassLight: '#c9c56a', dirt: '#a9824e', cliff: '#7d6a5a', cliffDark: '#3a2c34', rock: '#8a8278', moss: '#7a8f3a', bark: '#5a4232', leaf: '#4f7d36', leafLight: '#b8c45a', stone: '#c9bca4', metal: '#4a4048', water: '#3f7d8a' },
    sky: ['#3f6aa8', '#9cbbd8', '#f0cf9e'], fog: ['#c7b89e', 0.018],
    light: { sun: '#ffd9a0', sunI: 3.4, az: 0.9, el: 0.75, hemiSky: '#9fb6e0', hemiGround: '#5a4630', hemiI: 0.9, exposure: 1.05 },
    post: { ao: 0.7, godrays: 0, kuwahara: 4, outline: 0, bloom: [0.35, 0.82, 0.5], grade: { sat: 1.15, con: 1.08, lift: [0.03, 0.01, 0.05], gain: [1.05, 1.0, 0.92], vig: 0.38, paper: 0.0 } },
    knight: 'painterly', cape: '#7a1e24',
  },
  {
    id: 'faceted', name: 'Faceted & atmospheric', desc: 'Low-poly facets, clean gradients, heavy fog and light shafts.',
    P: { flat: true, smooth: false }, model: 'faceted',
    C: { grass: '#5f9a5a', grassLight: '#b6d684', dirt: '#c49a6a', cliff: '#6a6a8a', cliffDark: '#2a2a48', rock: '#8a8aa0', moss: '#6aa060', bark: '#6a4a3a', leaf: '#3f8a66', leafLight: '#9ad08a', stone: '#d8d2c4', metal: '#40404a', water: '#4ab0c0' },
    sky: ['#2c3e6e', '#e3a38a', '#ffd6a0'], fog: ['#e8b896', 0.02],
    light: { sun: '#ffc690', sunI: 3.6, az: 2.6, el: 0.32, hemiSky: '#a6a8d8', hemiGround: '#5a3e48', hemiI: 0.85, exposure: 1.0 },
    post: { ao: 0.9, godrays: 0.55, kuwahara: 0, outline: 0, bloom: [0.5, 0.75, 0.6], grade: { sat: 1.1, con: 1.05, lift: [0.04, 0.02, 0.06], gain: [1.06, 0.98, 0.94], vig: 0.34, paper: 0.0 } },
    knight: 'faceted', cape: '#c23a3a',
  },
  {
    id: 'clay', name: 'Soft sculpted clay', desc: 'Smooth sculpted forms, soft sheen, deep ambient occlusion, pastel light.',
    P: { flat: false, smooth: true }, model: 'clay',
    C: { grass: '#8fbf78', grassLight: '#d8e6a0', dirt: '#d8b08a', cliff: '#c49a86', cliffDark: '#7a5a6a', rock: '#b8aaa0', moss: '#9ac286', bark: '#9a6a52', leaf: '#6fae7a', leafLight: '#c6e29a', stone: '#efe4d4', metal: '#6a5e6a', water: '#7ec8d0' },
    sky: ['#86b6e8', '#d8e8f4', '#ffe6d0'], fog: ['#e8e4f0', 0.012],
    light: { sun: '#fff0dc', sunI: 2.6, az: 0.7, el: 0.95, hemiSky: '#d8e4ff', hemiGround: '#a08070', hemiI: 1.25, exposure: 1.0 },
    post: { ao: 1.4, godrays: 0, kuwahara: 0, outline: 0, bloom: [0.25, 0.9, 0.5], grade: { sat: 1.05, con: 1.0, lift: [0.03, 0.03, 0.05], gain: [1.02, 1.0, 0.98], vig: 0.25, paper: 0.0 } },
    knight: 'clay', cape: '#e06a5a',
  },
  {
    id: 'ink', name: 'Ink-outlined graphic', desc: 'Three-tone toon shading, bold ink edges, paper grain.',
    P: { flat: false, smooth: false }, model: 'ink',
    C: { grass: '#8fae4a', grassLight: '#e0d878', dirt: '#d6a65a', cliff: '#a0705a', cliffDark: '#4a2e3a', rock: '#b0a090', moss: '#8aaa4a', bark: '#7a4a32', leaf: '#5a9a3a', leafLight: '#d0e070', stone: '#f0e2c4', metal: '#3a3440', water: '#58b8c8' },
    sky: ['#f2dcb0', '#f6e8c8', '#f8eed8'], fog: ['#f4e6c8', 0.012],
    light: { sun: '#ffffff', sunI: 3.0, az: 0.8, el: 0.85, hemiSky: '#ffffff', hemiGround: '#b0a090', hemiI: 0.9, exposure: 1.0 },
    post: { ao: 0, godrays: 0, kuwahara: 0, outline: 1, bloom: [0.15, 0.95, 0.4], grade: { sat: 1.12, con: 1.06, lift: [0.0, 0.0, 0.0], gain: [1.0, 1.0, 1.0], vig: 0.15, paper: 0.35 } },
    knight: 'ink', cape: '#c0302c',
  },
  {
    id: 'paintfacet', name: 'Painted facets (1 + 2)', desc: 'Low-poly facets hand-painted with brush strokes, light paint filter, golden fog and light shafts.',
    P: { flat: true, smooth: false }, model: 'paintedFacets',
    C: { grass: '#6a9a4e', grassLight: '#cdd47a', dirt: '#c49262', cliff: '#7c6a7c', cliffDark: '#2e2840', rock: '#908898', moss: '#7aa055', bark: '#6a4634', leaf: '#3f8050', leafLight: '#b0d482', stone: '#ddd2be', metal: '#463e48', water: '#4aa8b8' },
    sky: ['#34457a', '#e0a888', '#ffd8a4'], fog: ['#e6b898', 0.016],
    light: { sun: '#ffcc94', sunI: 3.6, az: 2.5, el: 0.42, hemiSky: '#a4a8d8', hemiGround: '#5a4048', hemiI: 0.85, exposure: 1.02 },
    post: { ao: 0.8, godrays: 0.45, kuwahara: 2, outline: 0, bloom: [0.45, 0.78, 0.6], grade: { sat: 1.12, con: 1.08, lift: [0.04, 0.02, 0.06], gain: [1.06, 0.99, 0.92], vig: 0.36, paper: 0.0 } },
    knight: 'painterly', cape: '#a82a2e',
  },
];
export const material = (style, extra) => { const m = MODELS[style.model](); if (extra) Object.assign(m, extra); return m; };

// Convert one of the Knight's standard materials into this style's material model (keeps colour/maps/emissive).
const KCACHE = new Map();
export function knightMaterial(style, orig) {
  if (orig.emissiveIntensity > 1.5 || style.knight === 'faceted') return orig;   // glowing bits stay as authored
  const key = style.id + ':' + orig.uuid; if (KCACHE.has(key)) return KCACHE.get(key);
  const base = { color: orig.color.clone(), map: orig.map, alphaTest: orig.alphaTest, side: orig.side, transparent: orig.transparent };
  let m;
  if (style.knight === 'ink') { m = new THREE.MeshToonMaterial({ ...base, gradientMap: toneRamp([70, 150, 255]) }); m.color.multiplyScalar(1.6); }
  else if (style.knight === 'clay') m = new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.45, metalness: 0.1, sheen: 0.6, sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.3 });
  else m = painterlyMatFor(base, orig);
  KCACHE.set(key, m); return m;
}
function painterlyMatFor(base, orig) { const m = painterlyMat({ vertexColors: false, color: base.color, map: base.map, alphaTest: base.alphaTest, side: base.side, metalness: Math.min(0.5, orig.metalness || 0), roughness: 0.75 }); return m; }

/* ---------- post-process shaders ---------- */
export const KuwaharaShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uR: { value: 4 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uR; varying vec2 vUv;
    void main(){ vec2 px = 1.0 / uRes; vec3 m[4]; vec3 s[4]; for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
      float n = 0.0;
      for (int j = 0; j <= 6; j++) for (int i = 0; i <= 6; i++) {
        if (float(i) > uR || float(j) > uR) continue;
        vec3 c0 = texture2D(tDiffuse, vUv + vec2(-float(i), -float(j)) * px).rgb; m[0] += c0; s[0] += c0 * c0;
        vec3 c1 = texture2D(tDiffuse, vUv + vec2( float(i), -float(j)) * px).rgb; m[1] += c1; s[1] += c1 * c1;
        vec3 c2 = texture2D(tDiffuse, vUv + vec2( float(i),  float(j)) * px).rgb; m[2] += c2; s[2] += c2 * c2;
        vec3 c3 = texture2D(tDiffuse, vUv + vec2(-float(i),  float(j)) * px).rgb; m[3] += c3; s[3] += c3 * c3;
        n += 1.0; }
      float best = 1e9; vec3 outc = vec3(0.0);
      for (int k = 0; k < 4; k++) { vec3 mu = m[k] / n; vec3 v = abs(s[k] / n - mu * mu); float sv = v.r + v.g + v.b; if (sv < best) { best = sv; outc = mu; } }
      gl_FragColor = vec4(outc, 1.0); }`,
};
export const GodRaysShader = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uK: { value: 0.5 }, uOn: { value: 1 } },
  vertexShader: KuwaharaShader.vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uK, uOn; varying vec2 vUv;
    void main(){ vec3 base = texture2D(tDiffuse, vUv).rgb; vec2 d = (vUv - uSun) / 48.0; vec2 p = vUv; float w = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < 48; i++) { p -= d; vec3 c = texture2D(tDiffuse, p).rgb; float l = max(0.0, dot(c, vec3(0.33)) - 0.75); acc += c * l * w; w *= 0.965; }
      gl_FragColor = vec4(base + acc * uK * 0.12 * uOn, 1.0); }`,
};
// Edge detection on a normal+depth buffer → ink lines (drawn after tone mapping).
export const InkShader = {
  uniforms: { tDiffuse: { value: null }, tNormal: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.5 }, uFar: { value: 400 }, uInk: { value: new THREE.Color('#2a1c22') }, uOn: { value: 1 }, uW: { value: 1.2 } },
  vertexShader: KuwaharaShader.vertexShader,
  fragmentShader: `#include <packing>
    uniform sampler2D tDiffuse, tNormal, tDepth; uniform vec2 uRes; uniform float uNear, uFar, uOn, uW; uniform vec3 uInk; varying vec2 vUv;
    float ld(vec2 uv){ float z = texture2D(tDepth, uv).x; return perspectiveDepthToViewZ(z, uNear, uFar); }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (uOn < 0.5) { gl_FragColor = vec4(c, 1.0); return; }
      vec2 px = uW / uRes; float d0 = ld(vUv); vec3 n0 = texture2D(tNormal, vUv).xyz;
      float de = 0.0, ne = 0.0;
      for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(px.x, 0.0) : i == 1 ? vec2(-px.x, 0.0) : i == 2 ? vec2(0.0, px.y) : vec2(0.0, -px.y);
        de += abs(ld(vUv + o) - d0); ne += distance(texture2D(tNormal, vUv + o).xyz, n0); }
      float e = max(smoothstep(0.35, 0.9, ne), smoothstep(0.04, 0.12, de / max(1.0, -d0) ));
      gl_FragColor = vec4(mix(c, uInk, e * 0.9), 1.0); }`,
};
export const FinishShader = {
  uniforms: { tDiffuse: { value: null }, tPaper: { value: null }, uPaper: { value: 0 }, uSat: { value: 1 }, uCon: { value: 1 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uVig: { value: 0.3 }, uAspect: { value: 1.7 } },
  vertexShader: KuwaharaShader.vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse, tPaper; uniform float uPaper, uSat, uCon, uVig, uAspect; uniform vec3 uLift, uGain; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; c = c * uGain + uLift * (1.0 - c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat); c = (c - 0.5) * uCon + 0.5;
      c *= mix(vec3(1.0), texture2D(tPaper, vUv * vec2(uAspect, 1.0) * 2.5).rgb * 1.08, uPaper);
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0); c *= 1.0 - smoothstep(0.35, 1.05, length(d)) * uVig;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
};
export const PAPER = { tex: null, get() { return this.tex || (this.tex = paperTex()); } };
