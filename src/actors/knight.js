// The Knight: procedural armoured model, procedural animation, bow, and a verlet cloth cape.
import * as THREE from 'three';
import { clamp, lerp, angDiff } from '../core/util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SLOTS, THEMES, DEFAULT_LOOK, applyTheme, MELEE, BOWS, SHIELDS, SEALS, migrateLook } from './armour.js';
import { famOf, handsLook } from '../logic/gear.js';
const HELD = { ...MELEE, ...SEALS }, ANY = { ...MELEE, ...SEALS, ...SHIELDS };
import { bodyMats, applyBodyColours, buildHead, buildFlaps, normAppearance, BODY_TYPES, COVERS, DEFAULT_APPEARANCE } from './body.js';
import { loadHuman, humanData, buildHuman, PARTS } from './human.js';
import { armourTextures } from '../render/armourtex.js';
import { createInertializer } from './inertia.js';
import { measureBody, at as fitAt } from './fitarmour.js';
import { createStrip, bodyCapsules, invRoot } from './cloth.js';
export { SLOTS, THEMES, DEFAULT_LOOK, MELEE, BOWS };

export const ELEM = [
  { k: 'fire', name: 'Ember', col: '#ff8a3d' }, { k: 'frost', name: 'Frost', col: '#8fd8ff' },
  { k: 'spore', name: 'Spore', col: '#9be36b' }, { k: 'glow', name: 'Glow', col: '#ffe27a' },
];

function capeTexture(th) {   // returns { map, emi }: the cloth, and (for a singed theme) the glowing burnt hem
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const e = document.createElement('canvas'); e.width = 128; e.height = 256; const ge = e.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, 128, 256);
  const base = new THREE.Color((th && th.cloth) || '#6e1a20'), dk = base.clone().multiplyScalar(0.55), md = base.clone().multiplyScalar(0.85);
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#' + dk.getHexString()); gr.addColorStop(0.5, '#' + base.getHexString()); gr.addColorStop(1, '#' + md.getHexString());
  g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 9; i++) { const x = 8 + i * 14 + Math.random() * 4; const fg = g.createLinearGradient(x - 6, 0, x + 6, 0); fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(0.5, 'rgba(0,0,0,.22)'); fg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = fg; g.fillRect(x - 6, 0, 12, 256); }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,220,200' : '0,0,0'},.05)`; g.fillRect(Math.random() * 128, Math.random() * 256, 1, 2); }
  const depth = []; for (let x = 0; x < 128; x += 3) depth.push(8 + Math.random() * 26 * (0.4 + 0.6 * Math.abs(Math.sin(x * 0.11))));
  if (th && th.singed) {   // burnt hem: charred band above the tatters, an ember rim right at the torn edge (also in the glow map)
    for (let x = 0, i = 0; x < 128; x += 3, i++) { const y = 256 - depth[i];
      const ch = g.createLinearGradient(0, y - 46, 0, y); ch.addColorStop(0, 'rgba(10,8,8,0)'); ch.addColorStop(1, 'rgba(10,8,8,.85)'); g.fillStyle = ch; g.fillRect(x, y - 46, 3, 46);
      for (const [cx, a] of [[g, 1], [ge, 1]]) { const em = cx.createLinearGradient(0, y - 12, 0, y); em.addColorStop(0, 'rgba(255,110,40,0)'); em.addColorStop(1, `rgba(255,${120 + Math.random() * 60 | 0},50,${a})`); cx.fillStyle = em; cx.fillRect(x, y - 12, 3, 12); } }
  } else { g.fillStyle = (th && th.trim) || '#b8873a'; g.fillRect(0, 214, 128, 5); g.fillStyle = (th && th.aura) || 'rgba(255,140,60,.5)'; g.globalAlpha = 0.5; g.fillRect(0, 219, 128, 2); g.globalAlpha = 1; }
  // tattered hem → alpha
  g.globalCompositeOperation = 'destination-out';
  for (let x = 0, i = 0; x < 128; x += 3, i++) g.fillRect(x, 256 - depth[i], 3 + Math.random() * 2, depth[i]);
  const mk = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  return { map: mk(c), emi: mk(e) };
}

// Full-body strike poses. Each swing = coil (anticipation) → hit (strike end) → follow (overshoot), then back to idle.
// Keys: ty/tp torso yaw/pitch · hy hip drop · lf/lfk front (left) leg hip/knee · lb/lbk back (right) leg · ax/ay/ae sword arm
// (shoulder pitch/yaw, elbow) · ox/oy/oz off-hand arm · hop (overhead jump height).
const POSE0 = { ty: 0, tp: 0.05, hy: 0, lf: 0, lfk: 0.1, lb: 0, lbk: 0.1, ax: -0.2, ay: 0, ae: -0.3, ox: 0, oy: 0, oz: 0.1, oe: -0.5 };   // oe: off-hand elbow
const P_ = o => ({ ...POSE0, ...o });
export const mkPose = P_;   // skills build their own pose sets from the same keys
const POSES = {
  1: { // forehand: coil right, uncoil across to the left with a lunge
    coil: P_({ ty: -0.95, tp: 0.08, hy: -0.06, lf: -0.3, lfk: 0.35, lb: 0.25, lbk: 0.25, ax: -1.2, ay: -1.85, ae: -1.15, ox: -0.7, oy: 0.5, oz: 0.5 }),
    hit: P_({ ty: 0.8, tp: 0.22, hy: -0.14, lf: -0.85, lfk: 0.65, lb: 0.55, lbk: 0.3, ax: -1.42, ay: 1.2, ae: -0.08, ox: -0.25, oy: -0.7, oz: 0.8 }),
    follow: P_({ ty: 1.05, tp: 0.18, hy: -0.12, lf: -0.8, lfk: 0.6, lb: 0.5, lbk: 0.3, ax: -1.3, ay: 1.6, ae: -0.45, ox: -0.2, oy: -0.8, oz: 0.8 }) },
  2: { // backhand: coil across the body, rip back out to the right, rising
    coil: P_({ ty: 0.9, tp: 0.1, hy: -0.08, lf: -0.6, lfk: 0.5, lb: 0.4, lbk: 0.3, ax: -1.05, ay: 1.45, ae: -1.35, ox: -0.3, oy: -0.5, oz: 0.6 }),
    hit: P_({ ty: -0.75, tp: 0.15, hy: -0.12, lf: -0.3, lfk: 0.3, lb: 0.7, lbk: 0.45, ax: -1.85, ay: -1.35, ae: -0.08, ox: -0.8, oy: 0.6, oz: 0.5 }),
    follow: P_({ ty: -0.95, tp: 0.1, hy: -0.1, lf: -0.3, lfk: 0.3, lb: 0.65, lbk: 0.4, ax: -2.1, ay: -1.6, ae: -0.4, ox: -0.8, oy: 0.6, oz: 0.5 }) },
  3: { // overhead finisher: rear back and hop, slam straight down
    coil: P_({ ty: -0.25, tp: -0.32, hy: 0.04, lf: -0.25, lfk: 0.2, lb: 0.15, lbk: 0.1, ax: -3.05, ay: 0.25, ae: -1.1, ox: -2.6, oy: -0.25, oz: 0.2 }), hop: 0.28,
    hit: P_({ ty: 0.05, tp: 0.6, hy: -0.26, lf: -1.0, lfk: 1.0, lb: 0.65, lbk: 0.55, ax: -0.4, ay: 0.08, ae: -0.04, ox: -0.7, oy: -0.2, oz: 0.3 }),
    follow: P_({ ty: 0.05, tp: 0.66, hy: -0.28, lf: -1.0, lfk: 1.05, lb: 0.65, lbk: 0.6, ax: -0.22, ay: 0.08, ae: -0.1, ox: -0.6, oy: -0.2, oz: 0.3 }) },
  heavy: { // charged spin: deep coil and crouch, then a full turn with the blade held out
    coil: P_({ ty: -1.35, tp: 0.18, hy: -0.2, lf: -0.6, lfk: 0.75, lb: 0.6, lbk: 0.45, ax: -1.45, ay: -1.95, ae: -0.7, ox: -1.3, oy: 0.95, oz: 0.6 }), spin: true,
    hit: P_({ ty: 0.25, tp: 0.12, hy: -0.16, lf: -0.5, lfk: 0.55, lb: 0.5, lbk: 0.4, ax: -1.52, ay: 0.4, ae: -0.04, ox: -1.45, oy: -0.9, oz: 0.6 }),
    follow: P_({ ty: 0.5, tp: 0.1, hy: -0.14, lf: -0.45, lfk: 0.5, lb: 0.45, lbk: 0.35, ax: -1.45, ay: 0.9, ae: -0.3, ox: -1.2, oy: -0.9, oz: 0.6 }) },
};
POSES.air = POSES[1];
// dual flurry: both blades raised crossed on one side, then flung out in an X across the front
POSES.flurry = { coil: P_({ ty: -0.7, tp: 0.05, hy: -0.08, lf: -0.4, lfk: 0.4, lb: 0.3, lbk: 0.3, ax: -2.3, ay: -0.8, ae: -1.2, ox: -2.3, oy: 0.8, oz: 0.1, oe: -1.2 }),
  hit: P_({ ty: 0.15, tp: 0.32, hy: -0.18, lf: -0.9, lfk: 0.75, lb: 0.6, lbk: 0.35, ax: -1.35, ay: 1.45, ae: -0.08, ox: -1.35, oy: -1.45, oz: 0.1, oe: -0.08 }),
  follow: P_({ ty: 0.2, tp: 0.28, hy: -0.16, lf: -0.85, lfk: 0.7, lb: 0.55, lbk: 0.35, ax: -1.2, ay: 1.7, ae: -0.3, ox: -1.2, oy: -1.7, oz: 0.1, oe: -0.3 }) };
POSES.plunge = { coil: P_({ tp: -0.2, ax: -2.9, ay: 0.1, ae: -0.9, ox: -2.5, oy: -0.2, oz: 0.2, lf: -1.0, lfk: 1.4, lb: -0.6, lbk: 1.5 }),
  hit: P_({ tp: 0.75, ax: -0.15, ay: 0.05, ae: -0.02, ox: -0.5, oy: -0.2, oz: 0.3, lf: -0.6, lfk: 1.2, lb: -0.2, lbk: 1.3 }),
  follow: P_({ tp: 0.6, hy: -0.25, ax: -0.2, ae: -0.1, ox: -0.6, lf: -1.0, lfk: 1.0, lb: 0.6, lbk: 0.6 }) };
// Proportions (a grown warrior, not a chibi): leg bone lengths, the hip height they give, the head scale.
// (Armour is fitted to the body mesh, see fitarmour.js, so nothing is stretched to fit.)
const THIGH = 0.48, SHIN = 0.44, HIP_H = THIGH + SHIN + 0.11, HEAD_S = 0.95;
// the off hand's swings: the same poses mirrored (torso turns the other way, legs swap, arms trade places); 'b' = both
// blades: the off arm copies the sword arm
const MIRROR = new WeakMap(), BOTH = new WeakMap();
const mirrorOne = q => ({ ...q, ty: -q.ty, lf: q.lb, lfk: q.lbk, lb: q.lf, lbk: q.lfk, ax: q.ox, ay: -q.oy, ae: q.oe, ox: q.ax, oy: -q.ay, oz: 0.1, oe: q.ae });
const bothOne = q => ({ ...q, ox: q.ax, oy: -q.ay, oz: 0.1, oe: q.ae });
const handPose = (K, hand) => { if (hand !== 'l' && hand !== 'b') return K; const M = hand === 'l' ? MIRROR : BOTH, f = hand === 'l' ? mirrorOne : bothOne;
  if (!M.has(K)) { const o = {}; for (const k in K) o[k] = K[k] && typeof K[k] === 'object' ? f(K[k]) : K[k]; M.set(K, o); } return M.get(K); };
const SHIELD_CARRY = { x: -0.55, y: -0.95, z: 0.25, e: -1.45 };   // left arm while carrying a shield
const mixPose = (a, b, t) => { const o = {}; for (const k in POSE0) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
const easeOut = t => 1 - (1 - t) ** 3, easeInOut = t => t * t * (3 - 2 * t);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function buildKnight() {
  // Rim light so the dark armour reads against any ground (top-down cameras flatten silhouettes).
  const RIM = { uRim: { value: new THREE.Color('#ffd7a8').multiplyScalar(0.5) } };
  const mats = {
    iron: new THREE.MeshStandardMaterial({ color: '#7a7a84', metalness: 0.75, roughness: 0.48, flatShading: true }),
    dark: new THREE.MeshStandardMaterial({ color: '#2c2b31', metalness: 0.6, roughness: 0.45, flatShading: true }),
    leather: new THREE.MeshStandardMaterial({ color: '#3b2a22', roughness: 0.85, flatShading: true }),
    trim: new THREE.MeshStandardMaterial({ color: '#b8873a', metalness: 1, roughness: 0.3, flatShading: true }),
    blade: new THREE.MeshStandardMaterial({ color: '#d4d8e0', metalness: 0.9, roughness: 0.22, flatShading: true, emissive: '#000000' }),
    ember: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff5a14', emissiveIntensity: 3.5 }),
    eye: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb050', emissiveIntensity: 7 }),
    wood: new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.6 }),
    tip: new THREE.MeshStandardMaterial({ color: '#222', emissive: '#ff8a3d', emissiveIntensity: 2 }),
    cloth: new THREE.MeshStandardMaterial({ color: '#2d3a7c', roughness: 0.92, flatShading: true, side: THREE.DoubleSide }),
    mail: new THREE.MeshStandardMaterial({ color: '#3a3e46', metalness: 0.7, roughness: 0.62, flatShading: true, side: THREE.DoubleSide }),
    edge: new THREE.MeshStandardMaterial({ color: '#a4a8b0', metalness: 0.9, roughness: 0.3 }),            // rolled and worn plate edges: brighter, polished
    cloth2: new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.94, side: THREE.DoubleSide }),  // second cloth (linings, sashes, wraps)
    quilt: new THREE.MeshStandardMaterial({ color: '#8a7a62', roughness: 0.95 }),
    linen: new THREE.MeshStandardMaterial({ color: '#c2b69c', roughness: 0.95, side: THREE.DoubleSide }),           // shirts                          // padded and stitched (gambeson, coats)
    rag: new THREE.MeshStandardMaterial({ color: '#5a1a20', roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.5 }),   // torn cloth strips
    coat: new THREE.MeshStandardMaterial({ color: '#2d3a7c', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ff8a3d', emissiveIntensity: 1.3 }),   // coat tails: hem band with glowing marks
    rune: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff8a3d', emissiveIntensity: 2.2 }),   // inlaid marks that glow with the attuned element
    fur: new THREE.MeshStandardMaterial({ color: '#5a4a3a', roughness: 1, vertexColors: true }),
  };
  // worked surfaces instead of flat plastic: smooth shading, hammered/brushed metal with polished and dull patches,
  // ring mail, woven cloth, grained leather (procedural textures, see render/armourtex.js)
  { const AT = armourTextures(), nS = new THREE.Vector2(0.32, 0.32);
    for (const [k, rough] of [['iron', 0.72], ['dark', 0.7], ['trim', 0.5], ['blade', 0.3]]) { const m = mats[k]; m.flatShading = false; m.normalMap = AT.metalN; m.normalScale = nS; m.roughnessMap = AT.metalR; m.roughness = rough; }
    mats.iron.metalness = 0.85; mats.dark.metalness = 0.7;
    AT.mailMap.repeat.set(5, 4); AT.mailN.repeat.set(5, 4);
    Object.assign(mats.mail, { flatShading: false, map: AT.mailMap, normalMap: AT.mailN, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.5 });
    AT.clothN.repeat.set(4, 4); Object.assign(mats.cloth, { flatShading: false, normalMap: AT.clothN, normalScale: new THREE.Vector2(0.6, 0.6) });
    AT.leatherN.repeat.set(2, 2); Object.assign(mats.leather, { flatShading: false, normalMap: AT.leatherN, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.75 });
    mats.edge.normalMap = AT.metalN; mats.edge.normalScale = nS; mats.edge.roughnessMap = AT.metalR;
    AT.quiltN.repeat.set(5, 5); Object.assign(mats.quilt, { normalMap: AT.quiltN, normalScale: new THREE.Vector2(0.9, 0.9) });
    Object.assign(mats.cloth2, { normalMap: AT.clothN, normalScale: new THREE.Vector2(0.6, 0.6) });
    Object.assign(mats.linen, { normalMap: AT.clothN, normalScale: new THREE.Vector2(0.45, 0.45) });
    Object.assign(mats.rag, { alphaMap: AT.tatter, normalMap: AT.clothN, normalScale: new THREE.Vector2(0.5, 0.5) });
    Object.assign(mats.coat, { map: AT.bandMap, emissiveMap: AT.glyphMap });
    // fur: shells cut away between strands (the strand map's value below the shell's height), roots darker
    AT.furMap.repeat.set(9, 9); mats.fur.alphaMap = AT.furMap;
    mats.fur.onBeforeCompile = sh => { Object.assign(sh.uniforms, RIM); sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader
      .replace('#include <alphamap_fragment>', 'float lvF = clamp((vColor.r - 0.55) / 0.45, 0.0, 1.0); if (lvF > 0.02 && texture2D(alphaMap, vAlphaMapUv).g < lvF * 0.92 + 0.04) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5); totalEmissiveRadiance += uRim * rim * 0.6; }'); };
    mats.fur.customProgramCacheKey = () => 'knight-fur';
    for (const m of [mats.iron, mats.dark, mats.trim, mats.blade, mats.mail, mats.cloth, mats.leather, mats.edge, mats.quilt, mats.cloth2, mats.rag, mats.coat, mats.fur]) m.needsUpdate = true; }
  Object.assign(mats, bodyMats());   // skin, eyes, hair, underclothes (body.js)
  // cloth strips get their own copies without the rim light (a thin strip seen edge-on would glow all over)
  for (const k of ['cloth', 'cloth2', 'leather', 'quilt']) { mats[k + 'S'] = mats[k].clone(); mats[k + 'S'].side = THREE.DoubleSide; }
  const all = Object.values(mats);
  for (const m of [mats.iron, mats.dark, mats.leather, mats.trim, mats.wood, mats.blade, mats.cloth, mats.mail, mats.skin, mats.lip, mats.scar, mats.under, mats.underDark, mats.edge, mats.cloth2, mats.quilt, mats.linen]) {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, RIM);
      sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  { float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5); totalEmissiveRadiance += uRim * rim; }');
    };
    m.customProgramCacheKey = () => 'knight-rim';
  }
  // root → tumble (pivot at the tucked body's centre) → body. Rolling rotates `tumble`, so the Knight somersaults
  // around his middle instead of swinging around his feet.
  const PIV = 0.55, root = new THREE.Group(), tumble = new THREE.Group(), body = new THREE.Group();
  root.add(tumble); tumble.add(body); tumble.position.y = PIV; body.position.y = -PIV;
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  // ---- skeleton (bones only; every visual piece comes from an armour slot, see armour.js) ----
  const hips = grp(body, 0, HIP_H, 0);
  const legs = [-1, 1].map(s => { const hip = grp(hips, s * 0.12, 0, 0), knee = grp(hip, 0, -THIGH, 0), ankle = grp(knee, 0, -SHIN, 0); return { hip, knee, ankle }; });
  const torso = grp(hips, 0, 0, 0);
  const head = grp(torso, 0, 0.6, 0); head.scale.setScalar(HEAD_S);   // true to life: a big head reads as a cartoon
  const neckMesh = mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 12), mats.dark, head, 0, 0.0, 0);   // armoured neck (hidden when bareheaded)
  const arms = [-1, 1].map(s => { const sh = grp(torso, s * 0.33, 0.47, 0), el = grp(sh, 0, -0.32, 0); sh.rotation.order = 'YXZ'; return { sh, el }; });   // yaw last → clean sweeps
  // sword in the right hand: built along +Y, flipped so it extends the arm (swings read as one long arc)
  const sword = grp(arms[0].el, 0, -0.33, 0.02); sword.rotation.x = Math.PI - 0.35; const swordQ0 = sword.quaternion.clone(); const bladeTip = grp(sword, 0, 1.18, 0), stepTmp = new THREE.Vector3();
  // sheathed: the weapon hangs at the left hip, grip up-front, blade down-back
  const sheath = grp(hips, 0.22, 0.04, 0.09); sheath.rotation.order = 'YXZ'; sheath.rotation.set(-1.74, -0.42, 0.2);   // carried flat and angled out behind the hip: the tip stays above knee height and clear of the legs (a steep scabbard reads as a pole between the feet from behind)
  // the left hand: a second sword or a seal in the hand (mirrors the right), a shield strapped on the forearm
  const swordL = grp(arms[1].el, 0, -0.33, 0.02); swordL.rotation.x = Math.PI - 0.35; const bladeTipL = grp(swordL, 0, 1.18, 0);
  const shieldL = grp(arms[1].el, 0.075, -0.17, 0.0); shieldL.rotation.set(Math.PI / 2, Math.PI / 2, 0);   // shield up = the forearm's front, face = out past the arm: upright when the forearm is level
  // where the inactive items ride: the left sword's own sheath on the right hip, other swords across the back, a stowed
  // shield on the back under the bow, seals at the belt
  const sheathR = grp(hips, -0.22, 0.04, 0.09); sheathR.rotation.order = 'YXZ'; sheathR.rotation.set(-1.74, 0.42, -0.2);
  const backSword = grp(torso, 0.05, 0.3, -0.25); backSword.rotation.set(0, 0, 2.5);
  const backSword2 = grp(torso, -0.05, 0.3, -0.27); backSword2.rotation.set(0, 0, -2.5);
  const shieldBack = grp(torso, 0, 0.2, -0.27); shieldBack.rotation.set(0.12, Math.PI, 0);
  const beltR = grp(hips, -0.17, 0.02, 0.15); beltR.rotation.set(2.6, 0, 0.3); const beltL = grp(hips, 0.17, 0.02, 0.15); beltL.rotation.set(2.6, 0, -0.3);
  const BONES = { sheath, head, torso, hips, sword, swordL, shieldL, sheathR, backSword, backSword2, shieldBack, beltR, beltL, thighR: legs[0].hip, thighL: legs[1].hip, shinR: legs[0].knee, shinL: legs[1].knee, footR: legs[0].ankle, footL: legs[1].ankle,
    armUpR: arms[0].sh, armLoR: arms[0].el, armUpL: arms[1].sh, armLoL: arms[1].el };
  // transitions: every switch between animations (combo → dash, swing → bow, run → jump, skill step → skill step …)
  // eases from the pose on screen into the new one, keeping the old motion's momentum (inertia.js)
  const inert = createInertializer([root, body, tumble, hips, torso, head, sword, swordL, shieldL, ...arms.flatMap(A => [A.sh, A.el]), ...legs.flatMap(L => [L.hip, L.knee, L.ankle])], [hips, tumble]);
  const poseIds = new WeakMap(); let poseN = 0;
  const poseId = p => { if (!p) return ''; if (!poseIds.has(p)) poseIds.set(p, ++poseN); return poseIds.get(p); };
  // which animation is playing, and how soft the blend into it should be (halflife, s)
  function transition(st) {
    const A = st.atk, pl = st.plunge;
    const key = [A ? A.kind + ':' + poseId(A.pose) : '', pl ? pl.ph : '', st.dash > 0 ? 1 : 0, st.air ? 1 : 0, st.roll > 0 ? 1 : 0, (st.hurt || 0) > 0 ? 1 : 0, st.aim ? 1 : 0, S.shAnim ? 1 : 0].join('|');
    const restart = A && S.trPh != null && A.ph < S.trPh - 0.3;   // the same move started again (combo 1 → 1, a skill step repeating)
    S.trPh = A ? A.ph : null;
    const prev = S.trKey; S.trKey = key;
    if (prev == null || (prev === key && !restart)) return 0;
    if (pl && pl.ph === 'land') return 0.03;           // impacts stay sharp
    if ((st.hurt || 0) > 0 || st.dash > 0 || st.roll > 0) return 0.055;
    if (A) return A.kind === 'skill' ? 0.075 : 0.06;    // attacks: quick, so inputs still feel instant
    if (st.air) return 0.07;
    return 0.11;                                      // settling back into locomotion / aiming
  }
  // bow (held by the left/+x arm), built along an arc in the local YZ plane
  const bow = grp(root, 0, 0, 0);   // positioned at the left hand each frame, faces the aim; limbs come from the bow registry
  const TIP = [0.72, -0.12];       // upper string tip [y, z] of the equipped bow (lower tip mirrors it)
  const strGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.72, -0.12), new THREE.Vector3(0, 0, -0.12), new THREE.Vector3(0, -0.72, -0.12)]);
  // stowed bow: across the back while it isn't drawn (same model, its own resting string)
  const bowBackO = grp(torso, 0.02, 0.33, -0.3); bowBackO.rotation.z = 0.8; const bowBack = grp(bowBackO, 0, 0, 0); bowBack.rotation.y = Math.PI / 2;
  const backStrGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.72, -0.12), new THREE.Vector3(0, -0.72, -0.12)]);
  bowBack.add(new THREE.Line(backStrGeo, new THREE.LineBasicMaterial({ color: '#d8ccb0' })));
  BONES.bow = bow; BONES.bowBack = bowBack;
  const str = new THREE.Line(strGeo, new THREE.LineBasicMaterial({ color: '#e8dcc0' })); bow.add(str);
  // the line is 1 px; two thin strands make the string readable at game zoom (they also carry the perfect flash)
  const strandGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 4).translate(0, 0.5, 0), strandMat = new THREE.MeshBasicMaterial({ color: '#e8dcc0' });
  const strands = [0, 1].map(() => { const m = new THREE.Mesh(strandGeo, strandMat); m.castShadow = false; bow.add(m); return m; });
  const stA = new THREE.Vector3(), stB = new THREE.Vector3(), stQ = new THREE.Quaternion();
  function updStrands(sp) {
    stB.set(sp.getX(1), sp.getY(1), sp.getZ(1));
    for (const [i, k] of [[0, 0], [1, 2]]) { stA.set(sp.getX(k), sp.getY(k), sp.getZ(k)); const m = strands[i]; m.position.copy(stA); const dv = stB.clone().sub(stA), L = dv.length(); m.scale.set(1, L, 1); m.quaternion.copy(stQ.setFromUnitVectors(UPV, dv.normalize())); }
  }
  const arrow = grp(bow, 0, 0, 0);
  mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.8, 5), mats.wood, arrow, 0, 0, 0.4).rotation.x = Math.PI / 2;
  const tipM = mesh(new THREE.ConeGeometry(0.028, 0.09, 6), mats.tip, arrow, 0, 0, 0.83); tipM.rotation.x = Math.PI / 2;
  for (const r of [0, 2.1, 4.2]) { const f = mesh(new THREE.PlaneGeometry(0.035, 0.12), mats.tip, arrow, Math.cos(r) * 0.02, Math.sin(r) * 0.02, 0.08); f.rotation.set(Math.PI / 2, 0, r); f.castShadow = false; }

  // cape cloth: 7 x 10 verlet grid
  const CW = 7, CH = 12, seg = 0.1, cape = [];
  let CWID = 0.62; const capeGeo = new THREE.PlaneGeometry(CWID, 1, CW - 1, CH - 1);   // shoulder to shoulder, behind the pauldrons (refitted to the body's shoulders, see fitBody)
  const capeTex0 = capeTexture(), capeMat = new THREE.MeshStandardMaterial({ map: capeTex0.map, emissiveMap: capeTex0.emi, emissive: '#ffffff', emissiveIntensity: 1.6, envMapIntensity: 0.3, side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.5 });   // matte cloth: no sky sheen
  const capeMesh = new THREE.Mesh(capeGeo, capeMat); capeMesh.castShadow = true; capeMesh.receiveShadow = true; capeMesh.frustumCulled = false; capeMesh.renderOrder = 2;   // drawn with the Knight, after the ghost twins (else his body ghosts through his own cape)
  all.push(capeMat);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 0.45 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz / 0.55; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uA; varying vec2 vP; void main(){ float d = length(vP); gl_FragColor = vec4(0.06, 0.04, 0.08, uA * (1.0 - smoothstep(0.35, 1.0, d))); }' }));
  shadow.renderOrder = 1; shadow.frustumCulled = false;
  const S = { phase: 0, aimBlend: 0, flash: 0, ghost: false, emberPulse: 0, hop: 0, draw: 0, rel: 0, relK: 0, rollHide: false };
  // Blade trail: a ribbon between the mid-blade and the tip, sampled every frame while striking.
  const TN = 18, TLIFE = 0.13, trail = [], trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 6), 3).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('a', new THREE.BufferAttribute(new Float32Array(TN * 2), 1).setUsage(THREE.DynamicDrawUsage));
  { const idx = []; for (let i = 0; i < TN - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } trailGeo.setIndex(idx); }
  const trailMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color('#fff0d8') } },
    vertexShader: 'attribute float a; varying float vA; void main(){ vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(mix(uCol, vec3(1.0), vA * vA * 0.6) * (0.5 + vA), vA * 0.85); }' });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat); trailMesh.frustumCulled = false; trailMesh.renderOrder = 6;
  const vIn = new THREE.Vector3(), vTip = new THREE.Vector3();
  function updTrail(dt, on, col, life = TLIFE) {
    for (const h of trail) h.age += dt;
    while (trail.length && (trail[trail.length - 1].age > life || trail.length > TN)) trail.pop();
    const src = S.trailL ? swordL : sword; if (src !== S.trailSrc) { S.trailSrc = src; trail.length = 0; }   // an off-hand swing trails the left blade
    if (on) { src.updateWorldMatrix(true, false); vIn.set(0, 0.55, 0).applyMatrix4(src.matrixWorld); vTip.set(0, 1.22, 0).applyMatrix4(src.matrixWorld); trail.unshift({ a: vIn.clone(), b: vTip.clone(), age: 0 }); if (trail.length > TN) trail.pop(); trailMat.uniforms.uCol.value.set(col || '#fff0d8'); }
    const P = trailGeo.attributes.position, A = trailGeo.attributes.a, n = trail.length;
    trailMesh.visible = n > 1;
    for (let i = 0; i < TN; i++) { const h = trail[Math.min(i, n - 1)]; if (!h) break; const k = 1 - h.age / life, f = 1 - i / Math.max(1, n - 1);
      P.setXYZ(i * 2, h.a.x, h.a.y, h.a.z); P.setXYZ(i * 2 + 1, h.b.x, h.b.y, h.b.z); A.setX(i * 2, k * f * 0.15); A.setX(i * 2 + 1, i < n ? k * f : 0); }
    P.needsUpdate = true; A.needsUpdate = true; trailGeo.setDrawRange(0, Math.max(0, (n - 1) * 6));
  }
  const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  const anchorLocal = Array.from({ length: CW }, (_, i) => new THREE.Vector3(lerp(-CWID / 2, CWID / 2, i / (CW - 1)), 0.54, -0.25));

  function initCape() {
    cape.length = 0; torso.updateWorldMatrix(true, false);
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
      const a = anchorLocal[i].clone().applyMatrix4(torso.matrixWorld); a.y -= j * seg;
      cape.push({ x: a.x, y: a.y, z: a.z, px: a.x, py: a.y, pz: a.z });
    }
  }

  function simCape(dt, wind, yaw, whip, rolling) {
    if (!cape.length) initCape();
    torso.updateWorldMatrix(true, false);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), ox = root.position.x, oz = root.position.z, oy = root.position.y;
    const steps = 2, h = Math.min(dt, 1 / 30) / steps;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < CW; i++) { const a = tmpV.copy(anchorLocal[i]).applyMatrix4(torso.matrixWorld); const p = cape[i]; p.x = p.px = a.x; p.y = p.py = a.y; p.z = p.pz = a.z; }
      for (let k = CW; k < cape.length; k++) {
        const p = cape[k], vx = (p.x - p.px) * 0.985, vy = (p.y - p.py) * 0.985, vz = (p.z - p.pz) * 0.985;
        p.px = p.x; p.py = p.y; p.pz = p.z;
        const flutter = Math.sin(performance.now() * 0.004 + k * 0.7) * 0.6;
        p.x += vx + (wind.x * (1 + flutter)) * h * h; p.y += vy - 9.8 * h * h; p.z += vz + (wind.y * (1 + flutter)) * h * h;
        if (whip) { p.px += fx * whip * 0.02 * (k / cape.length); p.py -= whip * 0.012 * (k / cape.length); p.pz += fz * whip * 0.02 * (k / cape.length); }
      }
      for (let it = 0; it < 5; it++) {
        const sat = (a, b, rest) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6, f = (d - rest) / d; const wa = a.pin ? 0 : 0.5, wb = 0.5 + (a.pin ? 0.5 : 0); if (!a.fixed) { a.x += dx * f * wa; a.y += dy * f * wa; a.z += dz * f * wa; } b.x -= dx * f * wb; b.y -= dy * f * wb; b.z -= dz * f * wb; };
        for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
          const k = j * CW + i, p = cape[k]; p.fixed = j === 0; p.pin = j === 0;
          if (i < CW - 1 && j > 0) sat(p, cape[k + 1], CWID / (CW - 1));
          if (j < CH - 1) sat(p, cape[k + CW], seg);
          if (j < CH - 1 && i < CW - 1) sat(p, cape[k + CW + 1], Math.hypot(seg, CWID / (CW - 1)));
        }
        // keep the cloth behind the body and off the ground
        for (let k = CW; k < cape.length; k++) {
          const p = cape[k], lx = p.x - ox, lz = p.z - oz, fwd = lx * fx + lz * fz, side = lx * fz - lz * fx, hy = p.y - oy;
          const limit = (S.capeZ ?? -0.2) - Math.max(0, 0.9 - hy) * 0.12;
          if (!rolling && fwd > limit && Math.abs(side) < 0.4) { const push = limit - fwd; p.x += fx * push; p.z += fz * push; }
          const gy = oy + 0.04; if (p.y < gy) p.y = gy;
        }
      }
    }
    const pa = capeGeo.attributes.position;
    for (let k = 0; k < cape.length; k++) pa.setXYZ(k, cape[k].x, cape[k].y, cape[k].z);
    pa.needsUpdate = true; capeGeo.computeVertexNormals(); capeGeo.computeBoundingSphere();
  }

  // ---- archer IK -------------------------------------------------------------------------------------
  // Two-bone IK per arm (shoulder → elbow → hand) toward world-space targets, with a pole for the elbow.
  // The bow hand sits on the arrow line at arm's length; the draw hand travels string → jaw anchor with the
  // draw, follows through past the jaw on release, then eases back to the string. Blended in by `a`.
  const kV = Array.from({ length: 14 }, () => new THREE.Vector3()), kM = new THREE.Matrix4(), kQ = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  function solveArm(A, T, Pole, la, lb, w) {
    const sh = A.sh; sh.parent.updateWorldMatrix(true, false); kM.copy(sh.parent.matrixWorld).invert();
    const t = kV[0].copy(T).applyMatrix4(kM), p = kV[1].copy(Pole).applyMatrix4(kM), s0 = sh.position;
    const dir = kV[2].subVectors(t, s0); let dd = dir.length(); dir.divideScalar(dd || 1); dd = clamp(dd, 0.08, la + lb - 0.004);
    const pd = kV[3].subVectors(p, s0); pd.addScaledVector(dir, -pd.dot(dir)); if (pd.lengthSq() < 1e-8) pd.set(0, -1, 0); pd.normalize();
    const cb = clamp((la * la + dd * dd - lb * lb) / (2 * la * dd), -1, 1), sb = Math.sqrt(1 - cb * cb);
    const u = kV[4].copy(dir).multiplyScalar(cb).addScaledVector(pd, sb);            // upper arm direction
    const E = kV[5].copy(s0).addScaledVector(u, la), H = kV[6].copy(s0).addScaledVector(dir, dd);
    const f = kV[7].subVectors(H, E).normalize();                                     // forearm direction
    const z = kV[8].copy(f).addScaledVector(u, -f.dot(u)); if (z.lengthSq() < 1e-8) z.copy(pd).negate(); z.normalize();
    const y = kV[9].copy(u).negate(), x = kV[10].crossVectors(y, z);
    kM.makeBasis(x, y, z); kQ.setFromRotationMatrix(kM);
    sh.quaternion.slerp(kQ, w); A.el.rotation.set(lerp(A.el.rotation.x, -Math.acos(clamp(u.dot(f), -1, 1)), w), 0, 0);
  }
  const aF = new THREE.Vector3(), aL = new THREE.Vector3(), aShL = new THREE.Vector3(), aShR = new THREE.Vector3(), aHead = new THREE.Vector3(), aA = new THREE.Vector3(), aHb = new THREE.Vector3(), aHd = new THREE.Vector3(), aT1 = new THREE.Vector3(), aT2 = new THREE.Vector3(), aPole = new THREE.Vector3();
  const sm = t => t * t * (3 - 2 * t);
  function archerIK(st, a, d, rel) {
    root.updateMatrixWorld(true);
    head.rotation.y = 1.22 * a; head.rotation.x = 0.12 * a; head.rotation.z = -0.1 * a;   // eyes on the target while the torso turns side-on; cheek tilts onto the string
    S.ev = lerp(S.ev || 0, clamp(st.elev || 0, -0.85, 1.0), 1 - Math.exp(-12 * st.dt)); const ev = S.ev;   // bow pitch (visual caps ~57 up, ~49 down)
    aF.set(Math.sin(st.aimYaw) * Math.cos(ev), Math.sin(ev), Math.cos(st.aimYaw) * Math.cos(ev)); aL.set(Math.cos(st.aimYaw), 0, -Math.sin(st.aimYaw));   // forward (pitched), Knight's left
    torso.rotation.x -= (ev > 0 ? 0.22 : 0.4) * ev * a;   // lean back into a high shot, hunch over a shot at your feet
    arms[1].sh.getWorldPosition(aShL); arms[0].sh.getWorldPosition(aShR); head.getWorldPosition(aHead);
    S.ready = lerp(S.ready || 0, d > 0 || rel > 0 ? 1 : 0, 1 - Math.exp(-12 * st.dt));
    const rd = sm(S.ready), jit = S.strain || 0;
    // anchor: under the jaw on the draw side; the arrow runs from here toward the target
    // (anchored from the shoulder line, not the helmet: the arrow runs level at jaw height, so the bow arm is near
    // horizontal and the draw elbow sits straight back behind the arrow, at shoulder height)
    aA.copy(aHead); aA.y = (aShL.y + aShR.y) * 0.5 + 0.1 + jit * 0.5; aA.addScaledVector(aF, 0.05).addScaledVector(aL, -0.085);
    // bow hand: where the arrow line meets the bow arm's reach
    const w0 = aT1.subVectors(aA, aShL), wf = w0.dot(aF), disc = wf * wf - w0.lengthSq() + 0.6 * 0.6;
    const tr = clamp(-wf + Math.sqrt(Math.max(0, disc)), 0.45, 0.85);
    aHb.copy(aA).addScaledVector(aF, tr).addScaledVector(UPV, -0.04 + jit);
    if (rel > 0) aHb.addScaledVector(aF, 0.03 * Math.sin(Math.min(1, rel * 3) * Math.PI)).addScaledVector(UPV, -0.05 * sm(Math.min(1, rel * 1.5)));   // bow hand pushes, then settles
    // relaxed stance (between shots): bow lowered and canted forward, draw hand resting on the string
    aT2.copy(aF).multiplyScalar(0.75).addScaledVector(UPV, -0.62).addScaledVector(aL, 0.12).normalize();
    aT1.copy(aShL).addScaledVector(aT2, 0.58); aHb.lerp(aT1, 1 - rd);
    const rest = aT2.copy(aHb).addScaledVector(aF, -0.13);   // string at rest, just behind the grip
    // draw hand
    if (rel > 0) {
      const from = aHd.copy(rest).lerp(aA, 1 - (1 - (S.relFrom ?? 1)) ** 2);
      const ft = aT1.copy(from).addScaledVector(aF, -0.16).addScaledVector(aL, -0.06).addScaledVector(UPV, 0.03);   // follow-through past the jaw
      from.lerp(ft, 1 - (1 - Math.min(1, rel / 0.22)) ** 3);
      from.lerp(rest, sm(clamp((rel - 0.45) / 0.55, 0, 1)));
    } else aHd.copy(rest).lerp(aA, 1 - (1 - d) ** 2);   // fast off the string, slowing into the anchor
    aHd.addScaledVector(UPV, -0.03 * (1 - rd));
    solveArm(arms[1], aHb, aPole.copy(aShL).addScaledVector(aL, 0.5).addScaledVector(UPV, -0.2), 0.32, 0.34, a);   // bow elbow turned out, not down
    solveArm(arms[0], aHd, aPole.copy(aShR).addScaledVector(aF, -0.35).addScaledVector(aL, -0.8).addScaledVector(UPV, -0.12 * rd), 0.32, 0.3, a);   // draw elbow out and back behind the head, level with the arrow
    // (the guide is mostly sideways: the anchor sits above and ahead of the shoulder, so a pure "back" guide projects to "up")
  }

  // ---- foot grounding (runs after every animation) -------------------------------------------------------
  // The standard game recipe: measure each sole against the ground, offset the pelvis by what the lowest foot
  // needs (down for a planted foot over a dip, up if a knee would go into the ground; clamped + smoothed),
  // then two-bone IK (hip→knee→ankle) puts each foot on the ground keeping the animation's knee direction,
  // and planted soles are turned flat to the slope. Measured from the animated pose each frame, no feedback.
  const SOLE = [new THREE.Vector3(0, -0.078, -0.1), new THREE.Vector3(0, -0.078, 0.05), new THREE.Vector3(0, -0.078, 0.2)];
  const gV = Array.from({ length: 12 }, () => new THREE.Vector3()), gM = new THREE.Matrix4(), gQ = new THREE.Quaternion();
  function soleInfo(L, hAt) {   // lowest clearance of the sole above the ground, and the sole's lowest world height
    let clear = 1e9, low = 1e9;
    for (const p of SOLE) { const w = L.ankle.localToWorld(gV[0].copy(p)); clear = Math.min(clear, w.y - hAt(w.x, w.z)); low = Math.min(low, w.y); }
    return { clear, low };
  }
  function solveLeg(L, T, Pole, a, b) {
    const hip = L.hip; hip.parent.updateWorldMatrix(true, false); gM.copy(hip.parent.matrixWorld).invert();
    const t = gV[1].copy(T).applyMatrix4(gM), p = gV[2].copy(Pole).applyMatrix4(gM), s0 = hip.position;
    const dir = gV[3].subVectors(t, s0); let d = dir.length(); dir.divideScalar(d || 1); d = clamp(d, 0.12, a + b - 0.002);
    const pd = gV[4].subVectors(p, s0); pd.addScaledVector(dir, -pd.dot(dir)); if (pd.lengthSq() < 1e-8) pd.set(0, 0, 1); pd.normalize();
    const cb = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sb = Math.sqrt(1 - cb * cb);
    const u = gV[5].copy(dir).multiplyScalar(cb).addScaledVector(pd, sb);                 // thigh direction (knee towards the pole)
    const E = gV[6].copy(s0).addScaledVector(u, a), H = gV[7].copy(s0).addScaledVector(dir, d);
    const f = gV[8].subVectors(H, E).normalize();                                          // shin direction
    const zb = gV[9].copy(f).addScaledVector(u, -f.dot(u)); if (zb.lengthSq() < 1e-8) zb.copy(pd); zb.normalize().negate();   // knee bends toward local -z
    const y = gV[10].copy(u).negate(), x = gV[11].crossVectors(y, zb);
    gM.makeBasis(x, y, zb); gQ.setFromRotationMatrix(gM); hip.quaternion.copy(gQ);
    L.knee.rotation.set(Math.acos(clamp(u.dot(f), -1, 1)), 0, 0);
  }
  const kneeW = new THREE.Vector3(), hipW = new THREE.Vector3(), ankW = new THREE.Vector3(), mid = new THREE.Vector3(), pole = new THREE.Vector3(), fwdW = new THREE.Vector3();
  function groundFeet(st) {
    const hAt = st.heightAt;
    const on = !!hAt && !st.air && !(st.roll > 0) && !S.ghostMode;
    S.pelvis = lerp(S.pelvis || 0, on ? (S.pelvisT || 0) : 0, 1 - Math.exp(-14 * st.dt));
    if (!on) { hips.position.y += S.pelvis / (root.scale.y * body.scale.y); return; }
    root.updateMatrixWorld(true);
    const pitch0 = legs.map(L => { fwdW.set(0, 0, 1).transformDirection(L.ankle.matrixWorld); return Math.atan2(fwdW.y, Math.hypot(fwdW.x, fwdW.z) || 1); });   // animated foot pitch (heel/toe roll)
    const ref = st.ground ?? root.position.y; let want = 0, up = 0;
    const info = legs.map(L => {
      const si = soleInfo(L, hAt), planted = 1 - clamp((si.low - ref - 0.02) / 0.08, 0, 1);   // the animation puts this foot on the floor
      const sink = Math.max(0, -si.clear + 0.004), float = Math.max(0, si.clear - 0.004) * planted;
      L.knee.getWorldPosition(kneeW); up = Math.max(up, hAt(kneeW.x, kneeW.z) + 0.07 - kneeW.y);   // kneeling: knee stays above ground
      want = Math.min(want, -float);   // a planted foot over a dip pulls the pelvis down
      return { sink, float, planted };
    });
    S.pelvisT = clamp(want + up, -0.32, 0.25);
    hips.position.y += S.pelvis / (root.scale.y * body.scale.y);
    root.updateMatrixWorld(true);
    // legs: reach the ground (IK), keeping the animated knee direction
    legs.forEach((L, i) => {
      const it = info[i], si = soleInfo(L, hAt);
      let dy = -si.clear + 0.004;                                   // raise a sunk foot onto the ground
      if (dy < 0) dy = it.planted > 0.5 ? dy * it.planted : 0;      // lower a planted foot that floats; swinging feet stay in the air
      if (Math.abs(dy) < 0.002) return;
      L.hip.getWorldPosition(hipW); L.knee.getWorldPosition(kneeW); L.ankle.getWorldPosition(ankW);
      mid.addVectors(hipW, ankW).multiplyScalar(0.5); pole.subVectors(kneeW, mid);
      if (pole.lengthSq() < 1e-5) { const ry = rootYaw(); pole.set(Math.sin(ry), 0, Math.cos(ry)); };
      pole.normalize().multiplyScalar(0.6).add(kneeW);
      const ar = L.ankle.rotation.x; solveLeg(L, ankW.add(gV[0].set(0, dy, 0)), pole, THIGH, SHIN); L.ankle.rotation.x = ar;
    });
    // soles: planted feet lie flat on the slope; then a last check for a toe or heel still clipping
    root.updateMatrixWorld(true);
    for (let pass = 0; pass < 3; pass++) legs.forEach((L, i) => {   // repeat: re-flattening can tip a toe/heel back in on steep ground
      const si = soleInfo(L, hAt); if (si.clear > 0.05) return;
      L.ankle.getWorldPosition(ankW); fwdW.set(0, 0, 1).transformDirection(L.ankle.matrixWorld);
      const hz = Math.hypot(fwdW.x, fwdW.z) || 1, fx = fwdW.x / hz, fz = fwdW.z / hz;
      const slope = Math.atan2(hAt(ankW.x + fx * 0.25, ankW.z + fz * 0.25) - hAt(ankW.x - fx * 0.25, ankW.z - fz * 0.25), 0.5);
      const pitch = Math.atan2(fwdW.y, hz), k = 1 - clamp(si.clear / 0.05, 0, 1);
      L.ankle.rotation.x = clamp(L.ankle.rotation.x + (pitch - (pitch0[i] + slope)) * k, -0.9, 0.9);   // animated roll + the slope
      L.ankle.updateMatrixWorld(true);
      const s2 = soleInfo(L, hAt);
      if (s2.clear < -0.003) { L.ankle.getWorldPosition(ankW); L.hip.getWorldPosition(hipW); L.knee.getWorldPosition(kneeW); mid.addVectors(hipW, ankW).multiplyScalar(0.5); pole.subVectors(kneeW, mid).normalize().multiplyScalar(0.6).add(kneeW); const ar = L.ankle.rotation.x; solveLeg(L, ankW.add(gV[0].set(0, -s2.clear + 0.004, 0)), pole, THIGH, SHIN); L.ankle.rotation.x = ar; }
    });
  }

  // Bow follows the left hand and faces the aim; the string's middle and the arrow nock follow the right hand.
  const hL = new THREE.Vector3(), hR = new THREE.Vector3(), restNock = new THREE.Vector3(0, 0, -0.12), grip = new THREE.Vector3(0, 0, 0.06), tmpQ = new THREE.Vector3();
  // the root's facing, read from its quaternion: while the pose blend runs (inertia.js) it writes the quaternion,
  // and past 90° the Euler it reads back is the (π, π − yaw, π) twin, so root.rotation.y alone points the wrong way
  const fwdV = new THREE.Vector3(), rootYaw = () => { fwdV.set(0, 0, 1).applyQuaternion(root.quaternion); return Math.atan2(fwdV.x, fwdV.z); };
  function placeBow(st) {
    const a = S.aimBlend, show = (a > 0.04 || S.rel > 0) && !S.rollHide;
    if (S.noBow) { bow.visible = false; bowBackO.visible = false; arrow.visible = false; return; }
    bow.visible = show; bowBackO.visible = !show; if (!show) { arrow.visible = false; return; }
    root.updateMatrixWorld(true);
    arms[1].el.localToWorld(hL.set(0, -0.34, 0.02)); arms[0].el.localToWorld(hR.set(0, -0.3, 0));
    root.worldToLocal(hL);
    const sc = easeOut(Math.min(1, a * 1.6)) * (S.rel > 0 && a < 0.2 ? 1 - S.rel : 1);   // summon: grows out of the hand
    bow.position.copy(hL); bow.rotation.order = 'YXZ'; bow.rotation.set(-(S.ev || 0), (ry => Math.atan2(Math.sin(st.aimYaw - ry), Math.cos(st.aimYaw - ry)))(rootYaw()), 0.08); const rk = S.rel > 0 ? Math.min(1, S.rel) : 0, bend = S.rel > 0 ? -Math.sin(rk * 34) * 0.35 * (1 - rk) * (1 - rk) : easeOut(Math.min(1, st.draw || 0));   // limbs bend with the draw, spring back on release
    const s0 = Math.max(0.001, sc); bow.scale.set(s0, s0 * (1 - bend * 0.06), s0 * (1 + bend * 0.75));
    bow.updateMatrixWorld(true);
    const nock = bow.worldToLocal(hR.clone());
    const sp = strGeo.attributes.position;
    if (S.rel > 0) {   // string snaps forward past rest and quivers
      const k = 1 - Math.min(1, S.rel); sp.setXYZ(1, 0, 0, TIP[1] + Math.sin(S.rel * 58) * 0.09 * k * k);
      arrow.visible = false;
    } else {
      const holding = a > 0.6 && st.canFire, t = holding ? 1 : 0;
      tmpQ.copy(restNock).lerp(nock, t); sp.setXYZ(1, tmpQ.x, tmpQ.y, Math.min(tmpQ.z, TIP[1] + 0.07));
      arrow.visible = holding && nock.z < 0.1;
      arrow.position.copy(tmpQ); arrow.lookAt(bow.localToWorld(grip.clone()));
    }
    sp.needsUpdate = true; updStrands(sp);
  }
  // ---- seen through occluders (Torchlight-2-style ghosting) ----
  // Every Knight mesh gets a twin drawn with an inverted depth test (GreaterDepth), so it only shows where
  // something is in front of him. Twins draw after the world but before the Knight (renderOrder 1 vs 2), so
  // his own body never triggers it. Look: the Knight's own colours (steel, leather, glowing embers) with
  // simple shading, dimmed and cooled, at partial opacity, plus a soft pale rim. A stencil mark makes each
  // pixel draw once, so overlapping limbs don't stack darker.
  const ghostU = { uFeet: { value: -1e5 }, uOn: { value: 0 } }, ghostMats = new Map();
  const ghostFor = src => {
    if (ghostMats.has(src)) return ghostMats.get(src);
    const base = src.color || new THREE.Color('#9aa4b0'), em = src.emissive || new THREE.Color(0);   // live references: themes recolour the ghost too
    const m = new THREE.ShaderMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false, transparent: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
      uniforms: { uBase: { value: base }, uEm: { value: em }, uFeet: ghostU.uFeet, uOn: ghostU.uOn },
      vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV; varying float vY;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
 vec4 wp = modelMatrix * vec4(transformed, 1.0); vY = wp.y; vec4 mv = viewMatrix * wp; vV = -mv.xyz; vN = normalize(normalMatrix * objectNormal); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uBase, uEm; uniform float uFeet, uOn; varying vec3 vN; varying vec3 vV; varying float vY;
        void main(){ if (uOn < 0.5 || vY < uFeet) discard;
          vec3 n = normalize(vN), v = normalize(vV);
          float lit = 0.5 + 0.5 * max(0.0, dot(n, normalize(vec3(0.35, 0.8, 0.5))));
          float rim = pow(1.0 - abs(dot(n, v)), 2.4);
          vec3 body = mix(uBase * lit, vec3(0.3, 0.38, 0.52) * lit, 0.45) * 0.42 + uEm * 0.35;   // own colours, cooled and dimmed
          vec3 c = mix(body, vec3(0.62, 0.74, 0.92), rim * 0.75);
          gl_FragColor = vec4(c, 0.62 + rim * 0.3);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    ghostMats.set(src, m); return m;
  };
  const addTwins = () => root.traverse(o => {
    if (!o.isMesh || o.userData.sil || o.userData.twinned) return; o.userData.twinned = true; o.renderOrder = 2;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    const sm = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, ghostFor(src)) : new THREE.Mesh(o.geometry, ghostFor(src)); if (o.isSkinnedMesh) sm.bind(o.skeleton, o.bindMatrix); sm.userData.sil = true; sm.renderOrder = 1; sm.castShadow = sm.receiveShadow = false; sm.frustumCulled = false; o.add(sm);
  });
  addTwins();
  for (const m of strands) m.renderOrder = 2;
  function setSilhouette(on) { ghostU.uOn.value = on ? 1 : 0; ghostU.uFeet.value = (S.groundY ?? -1e5) + 0.55; }
  function setGhost(on) { S.ghost = on; S.ghostMode = on; for (const m of all) { m.transparent = on; m.opacity = on ? 0.35 : 1; m.depthWrite = !on; m.needsUpdate = true; } }

  // st: { move, speed, aim(bool), aimYaw, yaw, draw(0..1), perfect(bool), dashT, elemCol, dt, wind, whip, hurt }
  function update(st) {
    const dt = st.dt;
    inert.begin();
    // ---- locomotion: walk / run / sprint gait -------------------------------------------------------------
    // Distance-driven phase (feet plant, no sliding). Each leg: stance (foot on the ground, moving back at
    // ground speed; heel strike → roll → toe-off) then swing (knee folds, foot recovers forward). The share of
    // the cycle in stance (duty) drops from ~0.62 walking to ~0.4 running and ~0.34 sprinting, so running has
    // a short flight with both feet off the ground. Walking rises over the planted leg; running compresses
    // into it. Arms counter-swing with the opposite leg; the sword arm stays straighter so the blade trails.
    const v = st.air ? 0 : (st.speed || 0);
    const m = clamp(v / 1.1, 0, 1), run = clamp((v - 2.4) / 2.2, 0, 1), sprint = clamp((v - 5.6) / 1.6, 0, 1);
    const stepLen = lerp(lerp(0.42 + 0.14 * v, 0.95, run), 1.2, sprint);           // metres per step
    const sf = st.strafe, back = sf != null && Math.abs(sf) > 2.0;   // locked on: strafing, or backpedalling (step cycle runs in reverse)
    if (!st.air) S.phase += (back ? -1 : 1) * (v * dt / stepLen) * Math.PI;                              // π per step
    S.aimBlend = lerp(S.aimBlend, st.aim ? 1 : 0, 1 - Math.exp(-(st.aim ? 12 : 5) * dt));   // raise quickly, lower gently
    const turn = Math.atan2(Math.sin(st.yaw - (S.prevYaw ?? st.yaw)), Math.cos(st.yaw - (S.prevYaw ?? st.yaw))) / Math.max(dt, 1e-3); S.prevYaw = st.yaw;
    S.bank = lerp(S.bank || 0, clamp(turn * 0.04, -0.25, 0.25) * m * (0.6 + run * 0.6), 1 - Math.exp(-8 * dt));
    root.rotation.y = st.yaw;
    const ph = S.phase, sw = Math.sin(ph) * m;
    const duty = lerp(lerp(0.62, 0.4, run), 0.34, sprint), A = Math.asin(Math.min(0.9, stepLen * 0.5 / (THIGH + SHIN))) * 0.95;
    const kSt = lerp(0.22, 0.48, run), kSw = lerp(lerp(0.85, 1.55, run), 2.0, sprint), toe = lerp(0.38, 0.62, run), fwdBias = -0.05 - 0.07 * run - 0.06 * sprint;
    let stanceArc = 0, contact = 0; const legHip = [0, 0];
    const WEAR = [0.72, 1];   // battle-worn: the left leg lands a little heavier than the right (an old injury), subtle
    const legPose = (L, i, off) => {
      const p = ((ph / (2 * Math.PI) + off) % 1 + 1) % 1; let hipA, kneeA, roll;
      if (p < duty) {   // stance
        const q = p / duty; hipA = lerp(-A, A * 0.85, q); kneeA = kSt * Math.sin(Math.PI * q);
        roll = q < 0.15 ? lerp(-0.28, 0, q / 0.15) : q > 0.7 ? lerp(0, toe, (q - 0.7) / 0.3) : 0;   // heel strike → flat → toe-off
        stanceArc = Math.max(stanceArc, Math.sin(Math.PI * q)); if (q < 0.3) contact = Math.max(contact, Math.sin(q / 0.3 * Math.PI) * WEAR[i]);   // weight dropping onto the heel
        if (S.lastP && S.lastP[i] > 0.8 && p < 0.2 && m > 0.6) S.stepI = i;   // footfall
      } else {          // swing
        const q = (p - duty) / (1 - duty), e = q * q * (3 - 2 * q);
        hipA = lerp(A * 0.85, -A * 1.05, e); kneeA = kSw * Math.pow(Math.sin(Math.PI * Math.min(1, q * 1.12)), 0.85); roll = lerp(toe, -0.22, Math.min(1, q * 1.6));
      }
      (S.lastP = S.lastP || [0, 0])[i] = p;
      legHip[i] = hipA;
      L.hip.rotation.set((hipA + fwdBias) * m, 0, (i ? 1 : -1) * 0.035 * m);   // all three axes (the foot IK writes a full quaternion that must not linger); feet a little wide
      L.knee.rotation.x = 0.1 + kneeA * m;
      L.ankle.rotation.x = (-(hipA + fwdBias + kneeA) + roll) * m - L.knee.rotation.x * 0.25 * (1 - m);   // keep the foot level, plus the roll
    };
    S.stepI = -1; legPose(legs[0], 0, 0); legPose(legs[1], 1, 0.5);
    if (S.stepI >= 0) { legs[S.stepI].ankle.getWorldPosition(stepTmp); api.stepEvt = { x: stepTmp.x, y: stepTmp.y - 0.08, z: stepTmp.z }; }
    const breathe = Math.sin(performance.now() * 0.0021) * (1 - m);
    // weight: a walk rises a little over the planted leg but mostly DROPS onto each heel (armour has mass); a run compresses
    // hard into the planted leg. Hips sit low, knees never lock.
    const bob = m * ((0.014 * stanceArc - 0.034 * contact) * (1 - run) - (0.06 * run + 0.02 * sprint) * stanceArc + 0.03 * run);
    hips.position.y = HIP_H - 0.055 * m - 0.05 * run * m - 0.04 * sprint + bob + breathe * 0.006;
    hips.position.x = -0.035 * m * (1 - run * 0.5) * Math.sin(ph);
    const pelvisYaw = 0.16 * m * (1 - 0.3 * run) * Math.sin(ph);
    S.hipTurn = lerp(S.hipTurn || 0, sf == null ? 0 : clamp(back ? angDiff(sf, Math.PI) : sf, -1.1, 1.1) * m, 1 - Math.exp(-10 * dt));   // legs turn toward the travel, chest stays on the target
    hips.rotation.y = pelvisYaw + S.hipTurn; hips.rotation.z = 0.065 * m * (1 - 0.4 * run) * Math.cos(ph);   // hip drops on the swing side
    const twist = clamp(Math.atan2(Math.sin(st.aimYaw - st.yaw), Math.cos(st.aimYaw - st.yaw)), -1.2, 1.2) * S.aimBlend;
    const lean = 0.11 * m + 0.16 * run * m + 0.12 * sprint;   // leaning into the walk, driving forward in a run
    torso.rotation.set(lean * (back ? 0.4 : 1) + breathe * 0.015 + contact * 0.03 * m * (1 - run), twist - pelvisYaw * 1.3 - S.hipTurn, -S.bank - 0.03 * m * Math.cos(ph));   // shoulders counter the hips; a small nod as the weight lands
    head.rotation.set(-0.05 * S.aimBlend - torso.rotation.x * 0.75 + 0.06 * m * (1 - S.aimBlend), -torso.rotation.y * 0.6 * (1 - S.aimBlend), 0);   // head held steady, eyes a little down the road
    S.legHip = legHip; S.run = run; S.sprint = sprint; S.m = m;
    // veteran idle: bladed stance (left foot forward, right back and turned out), knees soft, weight low and on the back
    // leg; slow, deep breathing lifts the chest and shoulders; every few seconds the weight rolls between the feet and the
    // head turns to scan. Blends out as you move.
    { const id = (1 - m) * (st.air ? 0 : 1) * (S.noStance ? 0 : 1), now = performance.now() / 1000;
      const br = Math.sin(now * 1.6), shift = Math.sin(now * 0.55) * 0.6 + Math.sin(now * 0.23) * 0.4, scan = Math.sin(now * 0.31) * 0.7 + Math.sin(now * 0.13) * 0.3;
      if (id > 0.01) {
        const toward = (o, x, y, z) => o.rotation.set(lerp(o.rotation.x, x, id), lerp(o.rotation.y, y, id), lerp(o.rotation.z, z, id));
        toward(legs[1].hip, -0.16, -0.05, 0.1); toward(legs[0].hip, 0.12, 0.22, -0.11);   // front (left) leg forward, back leg turned out
        legs[1].knee.rotation.x = lerp(legs[1].knee.rotation.x, 0.22, id); legs[0].knee.rotation.x = lerp(legs[0].knee.rotation.x, 0.36, id);
        for (const L of legs) L.ankle.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x) * id + L.ankle.rotation.x * (1 - id);
        hips.position.y -= (0.06 + 0.008 * br) * id; hips.position.x += 0.03 * shift * id; hips.rotation.z += 0.03 * shift * id; hips.rotation.y += 0.18 * id;
        torso.rotation.x += (0.1 - 0.025 * br) * id; torso.rotation.z -= 0.035 * shift * id; torso.rotation.y += 0.1 * id;
        head.rotation.x += (0.1 + 0.02 * br) * id; head.rotation.y += (-0.28 + 0.22 * scan) * id;
      }
      S.idleK = id; S.breath = br; }
    // ---- jump ------------------------------------------------------------------------------------------
    // push-off (legs extend through the toes, arms drive up) → rise (standing: both knees tuck; running: the
    // forward leg drives its knee up, the other trails back, like a leap) → apex float → fall (legs reach for
    // the ground as it gets close, arms out for balance) → landing (knees and hips absorb by impact speed).
    if (st.air && !S.wasAir) S.jumpLead = (S.legHip && S.legHip[1] < S.legHip[0]) ? 1 : 0;   // the leg that was forward leads
    S.wasAir = !!st.air;
    if (st.air) {
      const J = st.air, t = J.t || 0, up = clamp(J.vy / 9, -1, 1), rise = Math.max(0, up), fall = Math.max(0, -up);
      const runK = clamp((J.run || 0) / 0.9, 0, 1), push = J.jumped ? clamp(1 - t / 0.11, 0, 1) : 0;
      const reach = fall * (1 - clamp(((J.h ?? 2) - 0.15) / 1.1, 0, 1));            // legs extend as the ground nears
      const tuck = 0.55 + 0.45 * Math.max(rise, 1 - Math.abs(up) * 1.5);              // tightest rising and at the apex
      // [lead hip, lead knee, trail hip, trail knee]
      const stand = [-0.85 * tuck, 1.55 * tuck, -0.72 * tuck, 1.45 * tuck], leap = [-1.05, 1.3 - 0.3 * fall, 0.5 - 0.25 * fall, 0.6];
      let Lp = stand.map((v2, i) => lerp(v2, leap[i], runK));
      const land = [-0.38, 0.32, -0.12 + 0.2 * runK, 0.42];
      Lp = Lp.map((v2, i) => lerp(v2, land[i], reach));
      Lp = Lp.map((v2, i) => lerp(v2, [0.0, 0.08, 0.25, 0.12][i], push));             // push-off: legs straight, trail leg back
      const Ld = legs[S.jumpLead ?? 0], Lt = legs[1 - (S.jumpLead ?? 0)];
      Ld.hip.rotation.set(Lp[0], 0, 0); Ld.knee.rotation.x = Lp[1]; Lt.hip.rotation.set(Lp[2], 0, 0); Lt.knee.rotation.x = Lp[3];
      const toes = lerp(lerp(0.35, -0.12, reach), 0.65, push);                         // pointed toes on take-off, flexed to land
      for (const L of legs) L.ankle.rotation.x = toes - (L.hip.rotation.x + L.knee.rotation.x) * 0.35;
      hips.position.y = HIP_H + 0.04 * push; hips.rotation.set(0, 0, 0);
      torso.rotation.x += 0.08 * rise + 0.12 * runK - 0.06 * fall - 0.08 * push; head.rotation.x += 0.12 * fall;
      S.jumpArms = { push, rise, fall, runK, lead: S.jumpLead ?? 0 };
    } else S.jumpArms = null;
    // landing absorb: a quick dip (knees + hips), then recover; lighter when landing into a run
    if (!st.air && st.land) {
      const tt = 1 - st.land.k, amt = clamp(st.land.v / 13, 0.25, 1) * (1 - 0.5 * clamp(st.land.moving, 0, 1));
      const depth = amt * (tt < 0.22 ? easeOut(tt / 0.22) : 1 - easeInOut((tt - 0.22) / 0.78));
      hips.position.y -= 0.24 * depth; torso.rotation.x += 0.3 * depth; head.rotation.x -= 0.15 * depth;
      for (const L of legs) { L.hip.rotation.x -= 0.45 * depth; L.knee.rotation.x += 0.85 * depth; }
      S.landDepth = depth;
    } else S.landDepth = 0;
    const a = S.aimBlend, d = st.draw;
    // --- bow: archer stance. Torso opens sideways (left shoulder to the target), head stays on target,
    // bow arm locks out toward the aim, draw hand travels from the string to the cheek. On release the
    // draw hand flies back and the bow arm kicks.
    const rel = st.rel || 0, relK = rel > 0 ? Math.sin(Math.min(1, rel) * Math.PI) : 0, still = 1 - Math.min(1, st.move);
    const strain = d >= 1 && !st.perfect ? Math.sin(performance.now() * 0.05) * 0.015 : 0;
    const hipTurn = -0.45 * a * still; hips.rotation.y += hipTurn; torso.rotation.y += -1.28 * a - hipTurn; torso.rotation.x += a * 0.04;
    legs[1].hip.rotation.z = 0.1 * a * still; legs[0].hip.rotation.z = -0.1 * a * still;
    legs[1].hip.rotation.x = lerp(legs[1].hip.rotation.x, -0.32, a * still); legs[1].knee.rotation.x = lerp(legs[1].knee.rotation.x, 0.2, a * still);
    legs[0].hip.rotation.x = lerp(legs[0].hip.rotation.x, 0.3, a * still); legs[0].knee.rotation.x = lerp(legs[0].knee.rotation.x, 0.15, a * still);
    // arms: armoured and heavy. Walking they hang out from the plate with bent elbows and a short swing; running they
    // pump, elbows near 90 degrees, driving forward and back (not flailing across the body).
    const armK = lerp(0.42, 0.95, run) + 0.25 * sprint, airArms = st.air ? 1 : 0, LH = S.legHip || [0, 0];
    const swL = LH[0] * armK * m, swR = LH[1] * armK * m * 0.75;   // left arm with the right leg, right (sword) arm with the left leg
    arms[1].sh.rotation.set(swL - 0.06 * m - airArms * 0.9, 0, 0.16 + 0.04 * run * m + airArms * 0.5);
    arms[1].el.rotation.set(-(0.42 + lerp(0, 0.95, run) * m + 0.25 * sprint) + Math.min(0, swL) * 0.5, 0, 0);
    arms[0].sh.rotation.set(swR - 0.06 * m - airArms * 0.9, 0, -0.16 - 0.04 * run * m - airArms * 0.5);
    arms[0].el.rotation.set(-(0.45 + lerp(0, 0.75, run) * m + 0.2 * sprint) + Math.min(0, swR) * 0.4, 0, 0);
    if (S.idleK > 0.01 && !S.jumpArms) { const k = S.idleK, arm = sheathed && !S.shAnim ? 0 : 1, br = (S.breath || 0) * 0.025;
      // sword hand: sheathed, it rests near the hilt at the left hip; drawn, the blade is held low and ready across the body
      arms[0].sh.rotation.set(lerp(arms[0].sh.rotation.x, lerp(-0.28, -0.5, arm), k), lerp(arms[0].sh.rotation.y, lerp(0.45, 0.3, arm), k), lerp(arms[0].sh.rotation.z, lerp(-0.12, -0.18, arm) - br, k)); arms[0].el.rotation.x = lerp(arms[0].el.rotation.x, lerp(-1.05, -0.75, arm), k);
      arms[1].sh.rotation.set(lerp(arms[1].sh.rotation.x, -0.08, k), arms[1].sh.rotation.y, lerp(arms[1].sh.rotation.z, 0.22 + br, k)); arms[1].el.rotation.x = lerp(arms[1].el.rotation.x, -0.5, k); }
    if (offFam === 'sword' && !sheathed && !S.shAnim && S.idleK > 0.01 && !S.jumpArms) { const k = S.idleK;   // dual: the off blade is held low and ready too
      arms[1].sh.rotation.set(lerp(arms[1].sh.rotation.x, -0.5, k), lerp(arms[1].sh.rotation.y, -0.3, k), lerp(arms[1].sh.rotation.z, 0.18, k)); arms[1].el.rotation.x = lerp(arms[1].el.rotation.x, -0.75, k); }
    if (offFam === 'shield' && !S.jumpArms) { const k = st.air ? 0.4 : 0.85;   // a shield is carried in front of the body, forearm across, not swung
      arms[1].sh.rotation.set(lerp(arms[1].sh.rotation.x, SHIELD_CARRY.x, k), lerp(arms[1].sh.rotation.y, SHIELD_CARRY.y, k), lerp(arms[1].sh.rotation.z, SHIELD_CARRY.z, k)); arms[1].el.rotation.x = lerp(arms[1].el.rotation.x, SHIELD_CARRY.e, k); }
    if (S.jumpArms) {
      const J = S.jumpArms, fwdArm = J.lead === 0 ? 1 : 0;   // arm opposite the lead leg swings forward
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1, fwd = i === fwdArm ? 1 : 0;
        const x = lerp(lerp(-0.55 - 0.35 * J.rise, -0.3, J.fall), lerp(-0.2, -1.25 + 0.6 * (1 - fwd), J.runK), J.runK * (1 - J.fall)) - 0.9 * J.push;
        arms[i].sh.rotation.set(x, 0, side * (0.25 + 0.45 * J.fall + 0.2 * J.rise) * (1 - 0.5 * J.runK));
        arms[i].el.rotation.set(-0.35 - 0.6 * J.runK * fwd - 0.2 * J.rise, 0, 0);
      }
    } else if (S.landDepth > 0.01) { for (const A2 of arms) { A2.sh.rotation.x -= 0.35 * S.landDepth; A2.el.rotation.x -= 0.3 * S.landDepth; } }
    if (rel > 0 && !(S.rel > 0)) S.relFrom = S.draw;   // draw amount at the moment of release (follow-through starts there)
    S.strain = strain;
    S.draw = d; S.rel = rel; S.relK = relK;
    mats.tip.emissive.set(st.elemCol); mats.tip.emissiveIntensity = 1.5 + d * 3 + (st.perfect ? 6 : 0);
    strandMat.color.set(st.perfect && Math.sin(performance.now() * 0.04) > -0.3 ? '#ffffff' : d > 0.02 ? '#cfc09e' : '#a89a80');
    str.material.color.set(st.perfect && Math.sin(performance.now() * 0.04) > -0.3 ? '#ffffff' : d > 0.02 ? '#fff1b8' : '#e8dcc0');
    // ember cracks flare on full draw, flash on hit
    S.emberPulse = lerp(S.emberPulse, st.perfect ? 1 : d >= 1 ? 0.6 : 0, 1 - Math.exp(-10 * dt));
    mats.ember.emissiveIntensity = 3 + Math.sin(performance.now() * 0.004) * 0.6 + S.emberPulse * 8;
    mats.eye.emissiveIntensity = 7 + S.emberPulse * 10;
    S.flash = Math.max(0, S.flash - dt * 5);
    for (const m of [mats.iron, mats.dark]) { m.emissive.setRGB(S.flash * 1.2, S.flash * 0.15, S.flash * 0.1); }
    sword.visible = a < 0.4; swordL.visible = shieldL.visible = a < 0.4;
    // --- melee: full-body coil → strike → follow-through → recover (ph 0..1..2..3) ---
    mats.blade.emissive.setRGB(0, 0, 0); let trailOn = false; S.hop = 0;
    if (st.atk && !(a > 0.5)) {
      const K = handPose(st.atk.pose || POSES[st.atk.kind] || POSES[1], st.atk.mirror ? 'l' : st.atk.hand), ph = st.atk.ph, ch = st.atk.charge || 0; S.trailL = st.atk.hand === 'l';
      const base = { ty: torso.rotation.y, tp: torso.rotation.x, hy: 0, lf: legs[1].hip.rotation.x, lfk: legs[1].knee.rotation.x, lb: legs[0].hip.rotation.x, lbk: legs[0].knee.rotation.x,
        ax: arms[0].sh.rotation.x, ay: arms[0].sh.rotation.y, ae: arms[0].el.rotation.x, ox: arms[1].sh.rotation.x, oy: arms[1].sh.rotation.y, oz: arms[1].sh.rotation.z, oe: arms[1].el.rotation.x };
      let Q, spin = 0, glow = 0;
      if (ph < 1) {   // anticipation: snap into the coil, then hold (a charged heavy trembles)
        if (st.atk.kind === 'heavy') {
          // charging stance: snap most of the way into the coil, then wind tighter as the charge builds;
          // walking while charging = a low, crouched shuffle (legs keep stepping instead of sliding)
          const coilK = 0.62 + 0.38 * easeInOut(ch), now = performance.now();
          Q = mixPose(base, K.coil, Math.min(1, easeOut(Math.min(1, ph * 4))) * coilK);
          Q.ty -= 0.25 * ch; Q.hy -= 0.08 * ch + Math.sin(now * 0.006) * 0.012; Q.ax -= 0.25 * ch; Q.ay -= 0.2 * ch;
          // moving while charging: short crouched steps in the direction of travel (forward/back = stride,
          // sideways = side-steps), feet lifting clear, knees kept bent; stance blends back in when standing
          // ~0.5 m per step at the slow charge pace (≈1.7 steps/s): deliberate, weighty steps; the phase is
          // driven by distance, so the stride always matches the ground covered (no running on the spot)
          const mv = clamp((st.speed || 0) / 0.45, 0, 1);
          S.shPh = (S.shPh || 0) + (st.speed || 0) * dt / 0.5 * Math.PI;
          const rel = (st.mvYaw ?? st.yaw) - st.yaw, fw = Math.cos(rel), sd = Math.sin(rel), sph = Math.sin(S.shPh), cph = Math.cos(S.shPh);
          if (mv > 0.01) {
            const liftF = Math.pow(Math.max(0, cph), 1.6), liftB = Math.pow(Math.max(0, -cph), 1.6);   // a foot lifts only mid-swing, stays planted otherwise
            Q.lf = lerp(Q.lf, Q.lf * 0.6 - sph * 0.3 * fw, mv); Q.lfk = lerp(Q.lfk, 0.7 + liftF * 0.55, mv);
            Q.lb = lerp(Q.lb, Q.lb * 0.6 + sph * 0.3 * fw, mv); Q.lbk = lerp(Q.lbk, 0.65 + liftB * 0.55, mv);
            Q.hy += 0.025 * (liftF + liftB) * mv - 0.02 * mv;   // rise slightly as a foot passes, settle on plant
            Q.ty += sph * 0.06 * fw * mv;   // shoulders counter the stepping a little
          }
          S.shZ = [(-sph * 0.26 * sd - 0.08) * mv, (sph * 0.26 * sd + 0.08) * mv];   // hip abduction for side-steps (legs[0], legs[1])
          glow = 0.25 + ch * 0.75 + (ch >= 1 ? Math.sin(now * 0.03) * 0.25 : 0);
        } else { Q = mixPose(base, K.coil, easeOut(Math.min(1, ph * 1.6))); glow = ch * 0.9; }
        S.hop = K.hop ? Math.sin(Math.min(1, ph) * Math.PI / 2) * K.hop : 0;
        if (ch) { Q.ty += Math.sin(performance.now() * 0.06) * 0.025 * ch; Q.ax += Math.sin(performance.now() * 0.05) * 0.03 * ch; }
      } else if (ph < 2) {   // strike: most of the travel in the first frames (ease-out quart)
        const s2 = ph - 1, t = 1 - (1 - s2) ** 4; Q = mixPose(K.coil, K.hit, t); spin = K.spin ? easeOut(s2) * Math.PI * 2 : 0; glow = 1; trailOn = true; S.hop = K.hop ? (1 - t) * K.hop : 0;
      } else {   // follow-through overshoot, then settle back to idle
        const s3 = ph - 2;
        if (s3 < 0.3) { Q = mixPose(K.hit, K.follow, easeOut(s3 / 0.3)); trailOn = s3 < 0.12; } else Q = mixPose(K.follow, base, easeInOut((s3 - 0.3) / 0.7));
        glow = 0.5 * (1 - s3);
      }
      if (st.atk.spin != null) spin = st.atk.spin;   // skills drive the turn themselves
      if (st.atk.glow != null) glow = Math.max(glow, st.atk.glow);
      if (st.atk.trail != null) trailOn = st.atk.trail;
      torso.rotation.y = Q.ty; torso.rotation.x = Q.tp;
      if (!st.atk.upper) { hips.position.y += Q.hy; legs[1].hip.rotation.x = Q.lf; legs[1].knee.rotation.x = Q.lfk; legs[0].hip.rotation.x = Q.lb; legs[0].knee.rotation.x = Q.lbk; }   // upper-body casts: the legs keep walking
      if (S.shZ && st.atk.kind === 'heavy' && st.atk.ph < 1) { legs[0].hip.rotation.z = S.shZ[0]; legs[1].hip.rotation.z = S.shZ[1]; for (const L2 of legs) L2.ankle.rotation.x = -(L2.hip.rotation.x + L2.knee.rotation.x) * 0.85; } else S.shZ = null;
      arms[0].sh.rotation.set(Q.ax, Q.ay, 0); arms[0].el.rotation.set(Q.ae, 0, 0); arms[1].sh.rotation.set(Q.ox, Q.oy, Q.oz); arms[1].el.rotation.set(Q.oe, 0, 0);
      head.rotation.y = -Q.ty * 0.55;   // keep the eyes on the target while the body twists
      root.rotation.y = st.yaw + spin;
      mats.blade.emissive.set(st.trailCol || '#fff0d8').multiplyScalar(glow * 0.9);
    } else head.rotation.y = 0;
    // --- plunge: apex wind-up (sword overhead, knees tucked, leaning back) → dive (blade straight down,
    // body stretched and pitched forward) → impact (kneel, sword planted) → pull the sword out and rise ---
    // --- plunge: a straight down-thrust, reverse grip, blade pointing at the ground the whole time (no arcs,
    // no flips). Apex: both hands lift to the face, knees tuck. Dive: hands drive straight down, legs extend,
    // body stretches. Impact: kneel with the blade planted. Recovery: pull it out, flip the grip back, rise.
    S.plTilt = 0; S.plStretch = 0; sword.quaternion.copy(swordQ0);
    if (st.plunge) {
      const pl = st.plunge, t = pl.t;
      //            torsoX hipF   kneeF  hipB   kneeB  headX  hipsDY  handY  handZ
      const RISE = [0.12, -1.35, 1.95, -0.95, 1.8, 0.4, 0.0, 1.78, 0.34];
      const FALL = [0.22, -0.25, 0.45, -0.1, 0.6, 0.45, 0.0, 0.98, 0.36];
      const LAND = [0.55, -1.3, 1.6, 0.6, 1.75, 0.4, -0.44, 0.66, 0.5];
      const mixA = (A, B, k) => A.map((v, i) => v + (B[i] - v) * k);
      let Q = RISE, w = 1, grip = 1;
      if (pl.ph === 'rise') { w = easeOut(Math.min(1, t / 0.1)); S.plStretch = -0.05 * w; }   // grip is reversed from the first frame: the blade never sweeps
      else if (pl.ph === 'fall') { const k = easeOut(Math.min(1, t / 0.06)); Q = mixA(RISE, FALL, k); S.plStretch = 0.13 * k; trailOn = true; mats.blade.emissive.set('#fff0d8').multiplyScalar(0.9); }
      else {
        const k = t / 0.42;
        Q = k < 0.06 ? mixA(FALL, LAND, easeOut(k / 0.06)) : LAND;
        if (k > 0.55) { const r = sm(Math.min(1, (k - 0.55) / 0.45)); Q = Q.slice(); Q[7] += 0.5 * Math.sin(r * Math.PI * 0.5); w = 1 - r; grip = 1 - sm(Math.min(1, (k - 0.55) / 0.3)); }   // pull the blade up, then settle
        mats.blade.emissive.set('#ffd9a8').multiplyScalar(Math.max(0, 0.8 - k * 2));
      }
      const L = (o, key, v) => { o[key] = lerp(o[key], v, w); };
      L(torso.rotation, 'x', Q[0]); torso.rotation.y *= 1 - w; L(head.rotation, 'x', Q[5]); head.rotation.y *= 1 - w;
      L(legs[1].hip.rotation, 'x', Q[1]); L(legs[1].knee.rotation, 'x', Q[2]); L(legs[0].hip.rotation, 'x', Q[3]); L(legs[0].knee.rotation, 'x', Q[4]);
      for (const G2 of legs) { G2.hip.rotation.z *= 1 - w; L(G2.ankle.rotation, 'x', pl.ph === 'land' ? -(G2.hip.rotation.x + G2.knee.rotation.x) * 0.9 : 0.3); }
      hips.position.y += Q[6] * w;
      // arms by IK: both hands on the hilt, centred in front of the body, moving on a straight vertical line
      root.updateMatrixWorld(true);
      const H = root.localToWorld(aHd.set(0, Q[7] + (pl.ph === 'land' ? Q[6] * 0 : 0), Q[8]));
      const H2 = aHb.copy(H).addScaledVector(UPV, 0.11);
      const pR = root.localToWorld(aPole.set(-0.75, Q[7] + 0.2, -0.15)); solveArm(arms[0], H, pR, 0.32, 0.3, w);
      const pL = root.localToWorld(aT1.set(0.75, Q[7] + 0.2, -0.15)); solveArm(arms[1], H2, pL, 0.32, 0.34, w);
      // reverse grip: turn the blade to point straight down (slightly forward), whatever the forearm does
      arms[0].el.updateMatrixWorld(true); arms[0].el.getWorldQuaternion(kQ);
      aT2.set(Math.sin(root.rotation.y) * 0.1, -1, Math.cos(root.rotation.y) * 0.1).normalize();
      const want = new THREE.Quaternion().setFromUnitVectors(UPV, aT2);
      sword.quaternion.slerp(kQ.invert().multiply(want), grip);
      sword.visible = true;
    }
    // --- drawn blade on the move: carried low with the tip angled back and out, clear of the legs (a hanging blade would
    // point straight at the ground and swing between the knees) ---
    if (!sheathed && !S.shAnim && !st.plunge && !st.atk && a < 0.5) {
      const w = clamp(m * 1.3, 0, 1) * (1 - a * 2);
      if (w > 0.01) {
        root.updateMatrixWorld(true); arms[0].el.getWorldQuaternion(kQ);
        const yw = root.rotation.y, fx = Math.sin(yw), fz = Math.cos(yw), rx = -Math.cos(yw), rz = Math.sin(yw);   // forward, the Knight's right
        const back = lerp(0.72, 0.85, run), down = lerp(0.6, 0.42, run);
        aT2.set(-fx * back + rx * 0.22, -down, -fz * back + rz * 0.22).normalize();
        const want = new THREE.Quaternion().setFromUnitVectors(UPV, aT2);
        sword.quaternion.slerp(kQ.invert().multiply(want), w);
      }
    }
    // --- dash: low lean, long stride, arms swept back, stretched along the motion ---
    const dsh = st.dash > 0 ? Math.sin(Math.min(1, st.dash * 1.25) * Math.PI * 0.5) * (1 - Math.max(0, st.dash - 0.7) / 0.3) : 0;
    // sarpa (snake) dash: sink → low explosive surge (lead knee forward, trail leg long behind, off hand on guard,
    // blade trailing low) → skid out rising, feet planted. Driven by the dash progress (st.dash 0..1).
    // The dash's direction relative to the facing (st.dashRel) blends three moves: the forward lunge, a side step and a back hop.
    S.dashHop = 0; body.rotation.z = 0;
    if (st.dash > 0) {
      const q = st.dash, sink = q < 0.15 ? easeOut(q / 0.15) : 1, skid = q > 0.72 ? easeInOut((q - 0.72) / 0.28) : 0, w0 = Math.min(1, sink * 1.2) * (1 - 0.65 * skid);
      const rl = st.dashRel || 0, cF = Math.cos(rl), sS = Math.sin(rl), wF = Math.max(0, cF) ** 1.5, wB = Math.max(0, -cF) ** 1.5, wSd = Math.abs(sS) ** 1.5, sgn = sS >= 0 ? 1 : -1;
      const low = sink * (1 - 0.55 * skid);
      // forward: sarpa (snake) lunge — sink, low explosive surge (lead knee forward, trail leg long behind, off hand on guard,
      // blade trailing low), skid out rising
      if (wF > 0.01) { const w = w0 * wF;
        hips.position.y -= 0.21 * low * wF; torso.rotation.x = lerp(torso.rotation.x, 0.66 - 0.4 * skid, w); torso.rotation.y = lerp(torso.rotation.y, -0.25, w); head.rotation.x = lerp(head.rotation.x, -0.55 + 0.3 * skid, w);
        legs[1].hip.rotation.set(lerp(legs[1].hip.rotation.x, -1.15 + 0.35 * skid, w), 0, 0.05 * w); legs[1].knee.rotation.x = lerp(legs[1].knee.rotation.x, 1.15 - 0.35 * skid, w);
        legs[0].hip.rotation.set(lerp(legs[0].hip.rotation.x, 0.95 - 0.5 * skid, w), 0, -0.05 * w); legs[0].knee.rotation.x = lerp(legs[0].knee.rotation.x, 0.12 + 0.5 * skid, w);
        arms[1].sh.rotation.set(lerp(arms[1].sh.rotation.x, -1.35, w), 0, 0.15 * w); arms[1].el.rotation.x = lerp(arms[1].el.rotation.x, -0.25, w);   // off hand forward, on guard
        arms[0].sh.rotation.set(lerp(arms[0].sh.rotation.x, 0.8, w), lerp(arms[0].sh.rotation.y, -0.35, w), -0.2 * w); arms[0].el.rotation.x = lerp(arms[0].el.rotation.x, -0.12, w);   // blade trails
      }
      // side step: lean into the step from the feet up, lead leg reaching out, trail leg pushing long, arms out for balance,
      // eyes and guard kept on the target; skid back under the hips
      if (wSd > 0.01) { const w = w0 * wSd, lead = sgn > 0 ? legs[1] : legs[0], trail = sgn > 0 ? legs[0] : legs[1], push = sink * (1 - skid);
        hips.position.y -= 0.17 * low * wSd; body.rotation.z += -sgn * (0.26 * push - 0.06 * skid) * wSd;
        lead.hip.rotation.set(lerp(lead.hip.rotation.x, -0.25, w), 0, lerp(lead.hip.rotation.z, sgn * (0.62 - 0.4 * skid), w)); lead.knee.rotation.x = lerp(lead.knee.rotation.x, 0.75 - 0.3 * skid, w);
        trail.hip.rotation.set(lerp(trail.hip.rotation.x, 0.12, w), 0, lerp(trail.hip.rotation.z, -sgn * (0.42 - 0.3 * skid), w)); trail.knee.rotation.x = lerp(trail.knee.rotation.x, 0.08 + 0.35 * skid, w);
        torso.rotation.x = lerp(torso.rotation.x, 0.3, w); torso.rotation.z = lerp(torso.rotation.z, sgn * 0.18 * push, w); torso.rotation.y = lerp(torso.rotation.y, -sgn * 0.15, w);
        head.rotation.z = lerp(head.rotation.z, sgn * 0.22 * push, w); head.rotation.x = lerp(head.rotation.x, -0.2, w);
        const lA = sgn > 0 ? arms[1] : arms[0], tA = sgn > 0 ? arms[0] : arms[1];
        lA.sh.rotation.set(lerp(lA.sh.rotation.x, -0.9, w), lerp(lA.sh.rotation.y, 0, w), lerp(lA.sh.rotation.z, sgn * 0.35, w)); lA.el.rotation.x = lerp(lA.el.rotation.x, -0.9, w);
        tA.sh.rotation.set(lerp(tA.sh.rotation.x, -0.35, w), lerp(tA.sh.rotation.y, 0, w), lerp(tA.sh.rotation.z, -sgn * 1.0 * push, w)); tA.el.rotation.x = lerp(tA.el.rotation.x, -0.35, w);
      }
      // back hop: sink, spring back with the feet off the ground, torso kept forward on guard (blade up across the body),
      // one leg reaching back to catch the landing, land in a crouch
      if (wB > 0.01) { const w = w0 * wB, air = q > 0.12 && q < 0.62 ? Math.sin((q - 0.12) / 0.5 * Math.PI) : 0;
        S.dashHop += 0.16 * air * wB; hips.position.y -= (0.12 * low + 0.1 * skid * (1 - skid) * 4) * wB;
        torso.rotation.x = lerp(torso.rotation.x, 0.42 - 0.15 * air, w); head.rotation.x = lerp(head.rotation.x, -0.32, w); torso.rotation.y = lerp(torso.rotation.y, 0.1, w);
        legs[0].hip.rotation.set(lerp(legs[0].hip.rotation.x, 0.55 * (1 - skid) + 0.1, w), 0, -0.06 * w); legs[0].knee.rotation.x = lerp(legs[0].knee.rotation.x, 0.5 + 0.4 * air, w);
        legs[1].hip.rotation.set(lerp(legs[1].hip.rotation.x, -0.45 - 0.25 * air, w), 0, 0.06 * w); legs[1].knee.rotation.x = lerp(legs[1].knee.rotation.x, 0.85 + 0.3 * air, w);
        arms[1].sh.rotation.set(lerp(arms[1].sh.rotation.x, -1.05, w), lerp(arms[1].sh.rotation.y, 0.2, w), lerp(arms[1].sh.rotation.z, 0.35, w)); arms[1].el.rotation.x = lerp(arms[1].el.rotation.x, -1.1, w);
        arms[0].sh.rotation.set(lerp(arms[0].sh.rotation.x, -1.15, w), lerp(arms[0].sh.rotation.y, 0.55, w), lerp(arms[0].sh.rotation.z, -0.2, w)); arms[0].el.rotation.x = lerp(arms[0].el.rotation.x, -1.2, w);   // blade up across the body
      }
      for (const L of legs) L.ankle.rotation.x = lerp(L.ankle.rotation.x, -(L.hip.rotation.x + L.knee.rotation.x) * 0.7, w0);
    }
    // --- tool throw: the off hand winds up behind the head and snaps forward ---
    if (st.throwK > 0) { const t = st.throwK, w = Math.sin(t * Math.PI), A = arms[1], wind = t < 0.42;
      A.sh.rotation.set(lerp(A.sh.rotation.x, wind ? -2.8 : -1.0, w), lerp(A.sh.rotation.y, 0.25, w), lerp(A.sh.rotation.z, 0.2, w)); A.el.rotation.x = lerp(A.el.rotation.x, wind ? -1.4 : -0.2, w); torso.rotation.y += (wind ? 0.35 : -0.3) * w; }
    // --- hurt: snap back from the hit ---
    if (st.hurt > 0) { torso.rotation.x -= st.hurt * 0.9; head.rotation.x -= st.hurt * 0.5; }
    // --- roll: crouch (anticipation) → tucked forward somersault around the centre → land and rise ---
    tumble.rotation.x = S.plTilt || 0; tumble.position.y = PIV + S.hop + (S.dashHop || 0) + (st.lift || 0);
    if (st.roll > 0) {
      const r = st.roll; let tk, ang = 0, hop = 0;
      if (r < 0.15) tk = easeInOut(r / 0.15);
      else if (r < 0.82) { const f = (r - 0.15) / 0.67; tk = 1; ang = easeInOut(f) * Math.PI * 2; hop = Math.sin(f * Math.PI) * 0.12; }
      else tk = 1 - easeInOut((r - 0.82) / 0.18);
      tumble.rotation.x = ang; tumble.position.y = PIV + hop - tk * 0.08;
      hips.position.y = lerp(hips.position.y, HIP_H - 0.29, tk);
      torso.rotation.x = lerp(torso.rotation.x, 0.85, tk); torso.rotation.y *= 1 - tk; head.rotation.x = lerp(head.rotation.x, 0.55, tk);
      legs.forEach((L, i) => { L.hip.rotation.x = lerp(L.hip.rotation.x, -1.75 + i * 0.15, tk); L.knee.rotation.x = lerp(L.knee.rotation.x, 2.3, tk); });
      arms.forEach((A, i) => { const s = i ? 1 : -1; A.sh.rotation.set(lerp(A.sh.rotation.x, -1.25, tk), lerp(A.sh.rotation.y, s * 0.35, tk), lerp(A.sh.rotation.z, 0, tk)); A.el.rotation.x = lerp(A.el.rotation.x, -1.7, tk); });
      S.rollHide = tk > 0.3;
    } else S.rollHide = false;
    S.emberPulse = Math.max(S.emberPulse, (st.charges || 0) / 4 * 0.35);
    { const sq = st.squash || 0, dk = st.dash > 0 ? 0.14 * Math.sin(st.dash * Math.PI) : 0, rl = st.dashRel || 0, kz = dk * Math.abs(Math.cos(rl)), kx = dk * Math.abs(Math.sin(rl)), pst = S.plStretch || 0;
      body.scale.set(1 + sq - kz * 0.4 + kx - pst * 0.5, 1 - sq - dk * 0.3 + pst, 1 + sq + kz - kx * 0.4 - pst * 0.5); }
    if (a > 0.01 && !S.rollHide && !st.plunge && !(st.atk && a <= 0.5)) archerIK(st, a, d, rel);
    if (S.shAnim) {
      const A = S.shAnim; A.t += dt; const q = Math.min(1, A.t / A.dur), w = Math.sin(q * Math.PI);
      arms[0].sh.rotation.set(lerp(arms[0].sh.rotation.x, -0.55, w), lerp(arms[0].sh.rotation.y, -1.0, w), lerp(arms[0].sh.rotation.z, -0.05, w));
      arms[0].el.rotation.x = lerp(arms[0].el.rotation.x, -1.45, w); torso.rotation.y += 0.25 * w; head.rotation.x += 0.1 * w;
      if (q >= 0.5 && !A.swapped) { A.swapped = true; if (weaponBox) (A.to ? sheath : sword).add(weaponBox); if (offBox && offFam === 'sword') (A.to ? sheathR : swordL).add(offBox); rebuildGhosts(); }
      if (q >= 1) S.shAnim = null;
    }
    if (S.swAnim) {   // swapping a hand: reach to where the item rides (over the shoulder to the back, or down to the belt), the new one comes out at the midpoint
      const A = S.swAnim; A.t += dt; const q = Math.min(1, A.t / A.dur), w = Math.sin(q * Math.PI), i = A.side === 'r' ? 0 : 1, s = i ? 1 : -1, arm = arms[i];
      const T = A.hip ? { x: 0.5, y: 0, z: s * 0.3, e: -0.85 } : { x: -2.75, y: s * -0.35, z: s * 0.25, e: -2.0 };
      arm.sh.rotation.set(lerp(arm.sh.rotation.x, T.x, w), lerp(arm.sh.rotation.y, T.y, w), lerp(arm.sh.rotation.z, T.z, w)); arm.el.rotation.x = lerp(arm.el.rotation.x, T.e, w);
      torso.rotation.y += s * 0.22 * w; head.rotation.y -= s * 0.12 * w;
      if (q < 0.5) { if (i) swordL.visible = shieldL.visible = false; else sword.visible = false; }
      if (q >= 1) S.swAnim = null;
    }
    { const tr = transition(st); inert.apply(dt, S.noInert ? 0 : tr); }
    groundFeet(st);
    if (flaps.length) {
      const hx = [legs[0].hip.rotation.x, legs[1].hip.rotation.x], fwd = Math.min(0, ...hx), back = Math.max(0, ...hx), k = 1 - Math.exp(-16 * dt), sway = Math.sin(performance.now() * 0.003) * 0.03;
      S.flapF = lerp(S.flapF || 0, clamp(fwd * 0.8 + 0.04 - hips.rotation.x * 0.5, -1.1, 0.25) + sway, k);
      S.flapB = lerp(S.flapB || 0, clamp(back * 0.92 + 0.05 + (st.speed || 0) * 0.04 - hips.rotation.x, -0.25, 1.1) - sway, k);
      for (const f of flaps) f.rotation.x = f.userData.flap === 'front' ? S.flapF : S.flapB;
    }
    placeBow(st);
    if (st.ground != null) { S.groundY = st.ground; const hgt = Math.max(0, root.position.y - st.ground); shadow.position.set(root.position.x, st.ground + 0.04, root.position.z); shadow.scale.setScalar(1 / (1 + hgt * 0.45)); shadow.material.uniforms.uA.value = 0.45 / (1 + hgt * 0.8); }
    simCape(dt, st.wind, st.yaw, st.whip || 0, st.roll > 0);
    if (strips.length) {   // cloth strips (tabards, coat tails, scarves …), pushed out of the body's capsules
      root.updateWorldMatrix(true, false); const sc = root.matrixWorld.getMaxScaleOnAxis(), inv = invRoot(root);
      if (!S.caps || S.capsFit !== fit) { S.caps = bodyCapsules(BONES, fit); S.capsFit = fit; }
      S.caps.update(sc);
      for (const { st: s2 } of strips) { s2.floor = (S.groundY ?? -1e9) + 0.03; s2.step(dt, sc, S.caps.caps, st.wind, inv); }
    }
    if (st.elemCol) {   // inlaid marks glow with the attuned element
      const k = 1 - Math.exp(-5 * dt), pulse = 0.85 + 0.15 * Math.sin(performance.now() * 0.0025);
      mats.rune.emissive.lerp(tmpC.set(st.elemCol), k); mats.coat.emissive.copy(mats.rune.emissive); mats.rune.emissiveIntensity = 2.2 * pulse; mats.coat.emissiveIntensity = 1.3 * pulse;
    }
    updTrail(dt, trailOn, st.trailCol, st.trailLife); updGhosts(dt);
  }
  // dash afterimages: clones of the current armour, tinted with the look's aura colour; rebuilt on equip
  const ghostGroup = new THREE.Group(); let src = [], ghosts = [];
  function rebuildGhosts() {
    for (const G2 of ghosts) ghostGroup.remove(G2.g);
    src = []; root.traverse(o => src.push(o));
    ghosts = Array.from({ length: 5 }, () => {
      const gm = new THREE.MeshBasicMaterial({ color: S.aura || '#38e0cf', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const g = root.clone(true), list = []; g.traverse(o => { list.push(o); if (o.isMesh) { o.material = gm; o.castShadow = false; o.receiveShadow = false; } });
      for (const o of list) if (o.isSkinnedMesh) o.bind(new THREE.Skeleton(o.skeleton.bones.map(b => list[src.indexOf(b)]), o.skeleton.boneInverses), o.bindMatrix);   // skinned to the copy's own bones
      g.visible = false; ghostGroup.add(g); return { g, list, gm, t: 0 };
    });
  }
  let gi = 0;
  function afterimage() {
    const G2 = ghosts[gi++ % ghosts.length];
    for (let i = 0; i < src.length && i < G2.list.length; i++) { const a = src[i], b = G2.list[i]; b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); b.visible = a.visible && !a.isLine && !a.isSprite && !a.userData.sil; }
    G2.g.visible = true; G2.t = 0.3;
  }
  function updGhosts(dt) { for (const G2 of ghosts) { if (G2.t <= 0) { G2.g.visible = false; continue; } G2.t -= dt; G2.gm.opacity = 0.1 * Math.pow(Math.max(0, G2.t / 0.3), 1.6); } }
  // ---- armour slots ----
  let weaponBox = null, offBox = null, offFam = 'none', sheathed = false;
  function setSheathed(on, anim = true) {
    if (on === sheathed && !S.shAnim) return;
    sheathed = on;
    if (anim) S.shAnim = { t: 0, to: on, swapped: false, dur: 0.38 };
    else { S.shAnim = null; if (weaponBox) (on ? sheath : sword).add(weaponBox); if (offBox && offFam === 'sword') (on ? sheathR : swordL).add(offBox); rebuildGhosts(); }
  }
  const look = {}, slotBoxes = {}, flaps = [], strips = [], SLOT_KEYS = [...Object.keys(SLOTS), 'weapon', 'bow', 'offhand', 'stowR', 'stowL'];
  const HAND_SLOTS = ['weapon', 'bow', 'offhand', 'stowR', 'stowL'];
  // After a slot is built, its parts are merged per material within each bone container (and within each swinging
  // flap on its own), so a richly sculpted piece costs a few draw calls instead of dozens (each mesh also gets a ghost
  // twin and a shadow pass).
  function compact(box) {
    const flapsIn = []; box.traverse(o => { if (o !== box && o.userData.flap) flapsIn.push(o); });
    for (const f of flapsIn) compact(f);
    box.updateMatrixWorld(true); const inv = box.matrixWorld.clone().invert(), byMat = new Map();
    box.traverse(o => {
      if (!o.isMesh || o.userData.sil) return;
      for (let p = o.parent; p && p !== box; p = p.parent) if (p.userData.flap) return;   // a flap keeps its own parts
      if (!byMat.has(o.material)) byMat.set(o.material, []); byMat.get(o.material).push(o);
    });
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map(o => { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); g.morphAttributes = {};
        return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); });
      let merged = null; try { merged = mergeGeometries(geos, false); } catch (e) { merged = null; }
      if (!merged) continue;
      for (const o of list) { o.parent.remove(o); o.geometry.dispose(); }
      mesh(merged, mat, box);
    }
    for (const o of [...box.children]) if (!o.isMesh && !o.userData.flap && !o.children.length) box.remove(o);   // empty sub-groups
  }
  // A layer that follows the skin (gambeson, mail, leather, boots): the body mesh's own vertices pushed out along their
  // normals by th wherever sd(part, x, y, z) > 0 (metres inside the region, rest pose, body space), skinned to the same
  // bones so it bends exactly with the body. Edges dip under the skin like the underclothes, so hems are clean lines.
  function makeShell(slot, sd, th, mat, o = {}) {
    if (!skin || !lastH || !fit) return null;
    const Hd = humanData(), NB = Hd.NB, pos = lastH.pos, sn = skin.layers.skin.attributes.normal.array, d = new Float32Array(NB);
    for (let i = 0; i < NB; i++) d[i] = fit.vPart[i] < 0 ? -1 : sd(PARTS[fit.vPart[i]], pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const P = new Float32Array(NB * 3), ramp = o.ramp ?? 0.01;
    for (let i = 0; i < NB; i++) { const off = d[i] >= 0 ? th * (0.4 + 0.6 * Math.min(1, d[i] / ramp)) : Math.max(d[i] * 0.6, -0.004);
      for (let k = 0; k < 3; k++) P[i * 3 + k] = pos[i * 3 + k] + sn[i * 3 + k] * off; }
    for (let i = 0; i < NB; i++) {   // hem: outside vertices slide along the skin to the edge line
      if (d[i] > 0) continue; let bj = -1, bd = 0; for (let e = skin.adj0[i]; e < skin.adj0[i + 1]; e++) { const j = skin.adj[e]; if (d[j] > bd) { bd = d[j]; bj = j; } }
      if (bj < 0) continue; const t = d[i] / (d[i] - bd);
      for (let k = 0; k < 3; k++) P[i * 3 + k] = pos[i * 3 + k] + (pos[bj * 3 + k] - pos[i * 3 + k]) * t + sn[i * 3 + k] * th * 0.4;
    }
    const uv = new Float32Array(NB * 2); for (let i = 0; i < NB; i++) { uv[i * 2] = (Math.atan2(pos[i * 3], pos[i * 3 + 2]) * 0.18 + pos[i * 3]) * (o.uvK || 1); uv[i * 2 + 1] = pos[i * 3 + 1] * (o.uvK || 1); }
    const L0 = skin.layers.skin, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', L0.attributes.skinIndex); g.setAttribute('skinWeight', L0.attributes.skinWeight);
    const idx = []; for (let q = 0; q < Hd.Q; q++) { const v = Hd.quads.subarray ? Hd.quads.subarray(q * 4, q * 4 + 4) : Hd.quads.slice(q * 4, q * 4 + 4); if (d[v[0]] > 0 || d[v[1]] > 0 || d[v[2]] > 0 || d[v[3]] > 0) for (let k = 0; k < 6; k++) idx.push(skin.tri[q * 6 + k]); }
    if (!idx.length) return null;
    g.setIndex(idx); g.computeVertexNormals();
    const sm = new THREE.SkinnedMesh(g, mat); sm.bind(skin.skeleton, new THREE.Matrix4()); sm.frustumCulled = false; sm.castShadow = true; sm.receiveShadow = true;
    const box = new THREE.Group(); box.userData.slot = slot; box.userData.noCompact = true; box.add(sm); body.add(box); slotBoxes[slot].push(box);
    return sm;
  }
  function buildSlot(slot, variant) {
    for (const g of slotBoxes[slot] || []) { if (g.parent) g.parent.remove(g); g.traverse(o => { if (o.isMesh && !o.userData.sil && o.geometry) o.geometry.dispose(); }); }
    slotBoxes[slot] = []; for (let i = strips.length - 1; i >= 0; i--) if (strips[i].slot === slot) strips.splice(i, 1);
    const vs = slot === 'weapon' ? HELD : slot === 'bow' ? BOWS : HAND_SLOTS.includes(slot) ? ANY : SLOTS[slot].variants;
    if (slot === 'bow') S.noBow = variant === 'none';
    if (slot === 'offhand') { offBox = null; offFam = famOf(variant); }
    if (slot === 'weapon' && variant === 'none') weaponBox = null;
    if (variant === 'none' && (SLOTS[slot] || HAND_SLOTS.includes(slot))) { if (slot === 'body') capeMesh.visible = false; refreshFlaps(); return; }   // unequipped: the body shows
    const V = vs[variant] || Object.values(vs)[0];
    const c = { m: mats, mesh, at: name => { const g = new THREE.Group(); g.userData.slot = slot; BONES[name].add(g); slotBoxes[slot].push(g); return g; },
      fit, shell: (sd, th, mat, o) => makeShell(slot, sd, th, mat, o),
      cloth: (bone, o) => { const st = createStrip({ ...o, bone: BONES[bone], mat: mats[Object.keys(mats).find(k => mats[k] === o.mat) + 'S'] || o.mat }); root.add(st.mesh); slotBoxes[slot].push(st.mesh); strips.push({ slot, st }); return st; } };
    if (slot === 'weapon') {
      weaponBox = c.at('sword'); V.build(c, weaponBox); bladeTip.position.y = V.tip || 1.18;
      if (V.sheath) {   // scabbard following the blade's centreline (curved blades get a curved sheath)
        const sh = V.sheath, pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(0, 0.12 + t * sh.len, -sh.curve * t * t)); }
        const box = c.at('sheath'), tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.042, 6); tube.scale(0.62, 1, (sh.wide || 1));
        mesh(tube, mats.leather, box); mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), mats.trim, box, 0, 0.14, 0).scale.set(0.7, 1, 1.15 * (sh.wide || 1));
        mesh(new THREE.ConeGeometry(0.035, 0.08, 6), mats.trim, box, 0, 0.12 + sh.len + 0.02, -sh.curve).rotation.x = Math.PI;
      }
      if (sheathed) sheath.add(weaponBox);
    }
    else if (slot === 'offhand') {   // the left hand's sword, seal or shield
      const f = famOf(variant);
      if (f === 'shield') { offBox = c.at('shieldL'); V.build(c, offBox); }
      else { offBox = c.at('swordL'); V.build(c, offBox); bladeTipL.position.y = V.tip || 1.18; if (f === 'sword' && sheathed) sheathR.add(offBox); }
    }
    else if (slot === 'stowR' || slot === 'stowL') {
      const f = famOf(variant), R2 = slot === 'stowR';
      const at = f === 'shield' ? 'shieldBack' : f === 'seal' ? (R2 ? 'beltR' : 'beltL') : (R2 ? 'backSword' : 'backSword2');
      V.build(c, c.at(at));
    }
    else if (slot === 'bow') {
      V.build(c, c.at('bow')); V.build(c, c.at('bowBack'));
      TIP[0] = V.tips[0]; TIP[1] = V.tips[1]; restNock.set(0, 0, TIP[1]);
      const sp = strGeo.attributes.position; sp.setXYZ(0, 0, TIP[0], TIP[1]); sp.setXYZ(1, 0, 0, TIP[1]); sp.setXYZ(2, 0, -TIP[0], TIP[1]); sp.needsUpdate = true; updStrands(sp);
      const bp = backStrGeo.attributes.position; bp.setXYZ(0, 0, TIP[0], TIP[1]); bp.setXYZ(1, 0, -TIP[0], TIP[1]); bp.needsUpdate = true;
    } else V.build(c);
    for (const g of slotBoxes[slot]) if (!HAND_SLOTS.includes(slot) && !g.userData.noCompact) compact(g);
    if (slot === 'body') capeMesh.visible = !!V.cape;
    refreshFlaps();
  }
  function refreshFlaps() { flaps.length = 0; root.traverse(o => { if (o.userData.flap) flaps.push(o); }); }
  // ---- the body under the armour: the MakeHuman mesh (human.js) skinned to the bones, one mesh per body part so armour
  // can hide what it covers, plus the head details and loincloth (body.js); rebuilt when the settings they use change ----
  let appearance = null, baseScale = 1, ghostT = 0, detailT = 0, lastSkinT = -1e9, skin = null, shX = 0.2, lastH = null, fit = null; const bodyBoxes = {}; let bodyKeys = {};
  const KDIM = { hipX: 0.12, hipY: HIP_H, thigh: THIGH, shin: SHIN, shY: HIP_H + 0.47, upArm: 0.32, wrist: 0.275, headY: HIP_H + 0.6, headS: HEAD_S };
  const skinKey = p => JSON.stringify([p.type, p.build, p.muscle, p.shoulders, p.waist, p.hips, p.neck, p.face, p.under, p.top]);
  function buildSkin() {
    const Hd = humanData(), H = buildHuman(appearance, KDIM), NB = Hd.NB; shX = H.shX;
    fit = measureBody(H, Hd, KDIM);   // cross-sections the fitted armour is built around
    if (!skin) {
      const tri = new Uint16Array(Hd.Q * 6);
      for (let q = 0; q < Hd.Q; q++) { const a = Hd.quads[q * 4], b = Hd.quads[q * 4 + 1], c = Hd.quads[q * 4 + 2], d = Hd.quads[q * 4 + 3]; tri.set([a, b, c, a, c, d], q * 6); }
      const sIdx = new THREE.BufferAttribute(Uint16Array.from(Hd.skinIdx), 4), sW = new THREE.BufferAttribute(Hd.skinW, 4, true), triA = new THREE.BufferAttribute(tri, 1);
      const layer = (colour) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NB * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NB * 3), 3));
        if (colour) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NB * 3).fill(1), 3)); g.setAttribute('skinIndex', sIdx); g.setAttribute('skinWeight', sW); g.setIndex(triA); return g; };
      const skeleton = new THREE.Skeleton(Hd.bones.map(n => BONES[n]), Hd.bones.map(() => new THREE.Matrix4()));
      const nb = Array.from({ length: NB }, () => new Set()); for (let q = 0; q < Hd.Q; q++) for (let k = 0; k < 4; k++) { const a = Hd.quads[q * 4 + k], b = Hd.quads[q * 4 + (k + 1) % 4]; nb[a].add(b); nb[b].add(a); }   // quad edges
      const adj0 = new Uint32Array(NB + 1); nb.forEach((s2, i) => { adj0[i + 1] = adj0[i] + s2.size; }); const adj = new Uint16Array(adj0[NB]); nb.forEach((s2, i) => adj.set([...s2], adj0[i]));
      skin = { tri, adj0, adj, skeleton, layers: { skin: layer(true), cloth: layer(false), trim: layer(false) }, meshes: [] };
      mats.skin.vertexColors = true;   // lips tinted per vertex
      for (const [ln, g] of Object.entries(skin.layers)) PARTS.forEach((part, p) => {
        const quads = []; for (let q = 0; q < Hd.Q; q++) if (H.qPart[q] === p) quads.push(q);
        if (!quads.length) return;
        const pg = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) pg.setAttribute(k, g.attributes[k]);
        pg.setIndex(new THREE.BufferAttribute(new Uint16Array(quads.length * 6), 1));
        const sm = new THREE.SkinnedMesh(pg, ln === 'skin' ? mats.skin : mats.under); sm.bind(skeleton, new THREE.Matrix4());
        sm.frustumCulled = false; sm.castShadow = ln === 'skin'; sm.receiveShadow = true; Object.assign(sm.userData, { body: part, quads, layer: ln }); body.add(sm); skin.meshes.push(sm);
      });
      bodyBoxes.skin = skin.meshes;
    }
    const L = skin.layers, sp = L.skin.attributes.position, sn = L.skin.attributes.normal, col = L.skin.attributes.color.array;
    sp.array.set(H.pos); sp.needsUpdate = true; L.skin.computeVertexNormals();
    for (let i = 0; i < NB; i++) { const k = H.lip[i]; col[i * 3] = 1 - 0.16 * k; col[i * 3 + 1] = 1 - 0.38 * k; col[i * 3 + 2] = 1 - 0.4 * k; }
    L.skin.attributes.color.needsUpdate = true;
    // cloth shells: lifted off the skin inside, sunk under it outside (the edge is where the two meet)
    for (const [ln, sd, base, thick] of [['cloth', H.cloth, 0.0022, 0.0022], ['trim', H.trim, 0.003, 0.0035]]) {
      const p = L[ln].attributes.position, a = p.array;
      for (let i = 0; i < NB; i++) { const d = sd[i], off = d >= 0 ? Math.min(d * 0.6, base) + thick * Math.min(1, d / 0.004) : Math.max(d * 0.6, -0.004);
        for (let k = 0; k < 3; k++) a[i * 3 + k] = H.pos[i * 3 + k] + sn.array[i * 3 + k] * off; }
      for (let i = 0; i < NB; i++) {   // edge vertices slide along the skin to the hem line (between them and their deepest covered neighbour)
        if (sd[i] > 0) continue; let bj = -1, bd = 0; for (let e = skin.adj0[i]; e < skin.adj0[i + 1]; e++) { const j = skin.adj[e]; if (sd[j] > bd) { bd = sd[j]; bj = j; } }
        if (bj < 0) continue; const t = sd[i] / (sd[i] - bd);
        for (let k = 0; k < 3; k++) a[i * 3 + k] = H.pos[i * 3 + k] + (H.pos[bj * 3 + k] - H.pos[i * 3 + k]) * t - sn.array[i * 3 + k] * 0.0005;
      }
      p.needsUpdate = true; L[ln].computeVertexNormals();
    }
    for (const sm of skin.meshes) {   // the part's quads (cloth layers: only those it covers)
      const { quads, layer } = sm.userData, sd = layer === 'cloth' ? H.cloth : layer === 'trim' ? H.trim : null, ix = sm.geometry.index, arr = ix.array; let n = 0;
      for (const q of quads) { if (sd && !(sd[Hd.quads[q * 4]] > 0 || sd[Hd.quads[q * 4 + 1]] > 0 || sd[Hd.quads[q * 4 + 2]] > 0 || sd[Hd.quads[q * 4 + 3]] > 0)) continue; arr.set(skin.tri.subarray(q * 6, q * 6 + 6), n); n += 6; }
      ix.needsUpdate = true; sm.geometry.setDrawRange(0, n); sm.userData.empty = !n;
      if (layer !== 'skin') sm.material = layer === 'trim' || appearance.under === 'loin' ? mats.underDark : mats.under;
    }
    Hd.bones.forEach((n, k) => { const r = H.rest[n]; skin.skeleton.boneInverses[k].makeTranslation(-r[0], -r[1], -r[2]); });
    return H;
  }
  function buildDetails(H) {
    for (const g of bodyBoxes.head || []) { if (g.parent) g.parent.remove(g); g.traverse(o => { if (o.isMesh && !o.userData.sil && o.geometry) o.geometry.dispose(); }); }
    const list = bodyBoxes.head = [], c = { m: mats, mesh, at: (bone, part) => { const g = new THREE.Group(); g.userData.body = part; BONES[bone].add(g); list.push(g); return g; } };
    buildHead(c, appearance, H.HM); buildFlaps(c, appearance, H.flapZ);
    for (const g of list) compact(g);
  }
  // fit: bare shoulders sit where the body's are; a cuirass needs the armour's own (wider) shoulder line
  function fitBody() {
    if (!appearance) return;
    arms[0].sh.position.x = -shX; arms[1].sh.position.x = shX;   // shoulders where the body's are (the armour is fitted to it)
    if (fit) {   // the cape hangs from just behind the shoulder blades, as wide as the shoulders
      const back = fitAt(fit.torso, 0.5).zb - 0.045; CWID = Math.min(0.62, 2 * (shX + 0.04)); S.capeZ = back - 0.03;
      anchorLocal.forEach((a, i) => a.set(lerp(-CWID / 2, CWID / 2, i / (CW - 1)), 0.54, back));
    }
    const hid = new Set(); for (const s of Object.keys(COVERS)) { const v = look[s]; if (!v || v === 'none') continue; const V = SLOTS[s].variants[v]; for (const p of (V && V.covers) || COVERS[s]) hid.add(p); }
    for (const list of Object.values(bodyBoxes)) for (const g of list) g.visible = !hid.has(g.userData.body) && !g.userData.empty;
    neckMesh.visible = hid.has('head');   // the armoured neck only under a closed helm (not hoods, hats, bands)
  }
  function applyScale() { root.scale.setScalar(baseScale * (appearance ? appearance.height * BODY_TYPES[appearance.type].height : 1)); }
  function setAppearance(ap) {
    appearance = normAppearance(ap); let built = false;
    if (humanData()) {
      const kS = skinKey(appearance), kH = JSON.stringify([kS, appearance.hair, appearance.beard, appearance.brows, appearance.marks]);
      const now = performance.now(), rapid = now - lastSkinT < 250;
      if (kS !== bodyKeys.skin) { bodyKeys.skin = kS; const first = !skin; lastH = buildSkin(); lastSkinT = now; built = built || first;
        // the armour is fitted to the body: refit it (while a slider is dragged, a moment after it stops)
        const refit = () => { for (const k of Object.keys(SLOTS)) if (look[k] && look[k] !== 'none') buildSlot(k, look[k]); fitBody(); addTwins(); refreshFlaps(); clearTimeout(ghostT); ghostT = setTimeout(rebuildGhosts, 300); };
        clearTimeout(S.refitT); if (rapid && !first) S.refitT = setTimeout(refit, 200); else { refit(); built = true; } }
      if (kH !== bodyKeys.head) {   // while a slider is dragged the hair and beard catch up a moment later
        bodyKeys.head = kH; clearTimeout(detailT);
        if (rapid) detailT = setTimeout(() => { buildDetails(lastH); fitBody(); addTwins(); refreshFlaps(); clearTimeout(ghostT); ghostT = setTimeout(rebuildGhosts, 300); }, 160);
        else { buildDetails(lastH); built = true; }
      }
    }
    applyBodyColours(mats, appearance); head.scale.setScalar(HEAD_S * (1 + 0.06 * appearance.headSize)); applyScale(); fitBody();
    if (built) { addTwins(); refreshFlaps(); clearTimeout(ghostT); ghostT = setTimeout(rebuildGhosts, 300); }   // afterimages lag a moment behind slider drags
    return normAppearance(appearance);
  }
  // the body mesh streams in after start-up (assets/human); until then only the armour shows
  loadHuman().then(() => { bodyKeys = {}; if (appearance) setAppearance(appearance); }).catch(e => console.warn('human body failed to load', e));
  function equip(nl = {}) {
    let built = false; nl = migrateLook(nl);
    for (const k of SLOT_KEYS) { const want = nl[k] || look[k] || DEFAULT_LOOK[k]; if (want !== look[k] || !slotBoxes[k]) { look[k] = want; buildSlot(k, want); built = true; } }
    const th = nl.theme || look.theme || DEFAULT_LOOK.theme;
    if (th !== look.theme) { look.theme = th; const T2 = applyTheme(mats, th); S.aura = T2.aura; { const ct = capeTexture(T2); capeMat.map = ct.map; capeMat.emissiveMap = ct.emi; } capeMat.needsUpdate = true; for (const G2 of ghosts) G2.gm.color.set(T2.aura); }
    if (built) { addTwins(); rebuildGhosts(); fitBody(); }
    return { ...look };
  }
  equip(DEFAULT_LOOK); setAppearance(DEFAULT_APPEARANCE);
  setSheathed(true, false);   // roaming look: the weapon starts at the hip
  // hands (logic/gear.js): the loadout's active items in the hands, the others stowed
  const setHands = h => equip(handsLook(h));
  // the swap animation (called after setHands: the stowed slot now holds what was just put away)
  const swapAnim = side => { const away = side === 'r' ? look.stowR : look.stowL; S.swAnim = { side, t: 0, dur: 0.32, hip: famOf(away) === 'seal' }; };
  const api = { bones: BONES, get fit() { return fit; }, setHands, swapAnim, get offFam() { return offFam; }, bladeTipL, handR: v => arms[0].el.localToWorld(v.set(0, -0.34, 0.02)), setSheathed, get sheathed() { return sheathed; }, get sheathing() { return !!S.shAnim; }, set noStance(v) { S.noStance = v; }, set noInertia(v) { S.noInert = v; }, get animKey() { return S.trKey; }, equip, get look() { return { ...look }; }, setAppearance, get appearance() { return normAppearance(appearance); },
    setBaseScale: s => { baseScale = s; applyScale(); }, headPos: v => head.getWorldPosition(v), get aura() { return S.aura; }, dbgLegs: () => legs.map(L => [+L.hip.rotation.x.toFixed(2), +L.hip.rotation.z.toFixed(2), +L.knee.rotation.x.toFixed(2)]),
    // sole points of each sabaton (heel, mid, toe) in world space, for grounding checks
    dbgFeet: () => { root.updateMatrixWorld(true); return legs.map(L => [[0, -0.078, -0.1], [0, -0.078, 0.05], [0, -0.078, 0.2]].map(([x, y, z]) => L.ankle.localToWorld(new THREE.Vector3(x, y, z)).toArray())); }, root, yaw: rootYaw, capeMesh, trailMesh, ghostGroup, shadow, afterimage, update, setGhost, setSilhouette, flash: () => { S.flash = 1; }, handL: v => arms[1].el.localToWorld(v.set(0, -0.34, 0.02)), resetCape: () => { initCape(); inert.reset(); for (const { st } of strips) st.reset(); }, arrowTip: tipM, bladeTip, mats };
  return api;
}
