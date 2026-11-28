// Style Lab: one diorama, four art directions, switch live (1–4). All assets built in code by kit.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { rng, clamp, damp, angDiff } from '../core/util.js';
import { islandGeo, rockGeo, treeGeo, tuftGeo, blockGeo, columnGeo, brazierGeo } from './kit.js';
import { STYLES, material, knightMaterial, KuwaharaShader, GodRaysShader, InkShader, FinishShader, PAPER } from './styles.js';
import { buildKnight } from '../actors/knight.js';
import { flameTexture } from '../render/props.js';
import { buildParticles } from '../render/particles.js';

const $ = s => document.querySelector(s);
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.5, 400);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3;
scene.fog = new THREE.FogExp2('#ccc', 0.02);
const hemi = new THREE.HemisphereLight('#fff', '#444', 1), sun = new THREE.DirectionalLight('#fff', 3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 120 }); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
scene.add(hemi, sun, sun.target);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.target.set(0, 1, 0); controls.maxPolarAngle = 1.35; controls.minDistance = 6; controls.maxDistance = 42;
camera.position.set(10, 13, 14);

/* sky dome */
const skyU = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
  fragmentShader: `uniform vec3 uTop, uMid, uHor, uSun; varying vec3 vD; void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.7, y)) : mix(uMid, uHor, smoothstep(0.0, -0.4, y));
    float s = max(dot(normalize(vD), uSun), 0.0); c += vec3(1.0, 0.92, 0.8) * (pow(s, 700.0) * 4.0 + pow(s, 18.0) * 0.25); gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

/* post chain: every effect exists once and each style switches pieces on/off */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, 512, 512); gtao.blendIntensity = 1; composer.addPass(gtao);
// GTAO only hides points/lines during its depth-normal pass; hide sprites (flames) too or they cast square AO.
{ const ov = gtao.overrideVisibility.bind(gtao); gtao.overrideVisibility = function () { ov(); this.scene.traverse(o => { if (o.isSprite) o.visible = false; }); }; }
const gods = new ShaderPass(GodRaysShader); composer.addPass(gods);
const kuwa = new ShaderPass(KuwaharaShader); composer.addPass(kuwa);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.5, 0.85); composer.addPass(bloom);
composer.addPass(new OutputPass());
const ink = new ShaderPass(InkShader); composer.addPass(ink);
const fin = new ShaderPass(FinishShader); fin.uniforms.tPaper.value = PAPER.get(); composer.addPass(fin);
const fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa);
const normalRT = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1), type: THREE.HalfFloatType });
const normalMat = new THREE.MeshNormalMaterial();
const NO_INK = 1;   // layer for things that shouldn't get ink lines (grass, particles, flame)
camera.layers.enable(NO_INK);

/* diorama content (rebuilt per style) */
const world = new THREE.Group(); scene.add(world);
const particles = buildParticles(); scene.add(particles.group); particles.group.traverse(o => o.layers.set(NO_INK));
const knight = buildKnight(); scene.add(knight.root, knight.capeMesh);
const kOrig = []; knight.root.traverse(o => { if (o.isMesh && !o.userData.sil) kOrig.push([o, o.material]); });   // skip the see-through ghost twins kOrig.push([knight.capeMesh, knight.capeMesh.material]);
const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), blending: THREE.AdditiveBlending, depthWrite: false })); flame.layers.set(NO_INK); scene.add(flame);
const fire = new THREE.PointLight('#ff9a4a', 20, 12, 2); scene.add(fire);
let heightAt = () => 0, style = STYLES[0];

function place(geo, mat, x, z, { ry = 0, s = 1, y = null, cast = true } = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y ?? heightAt(x, z), z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = cast; m.receiveShadow = true; world.add(m); return m;
}
function build(st) {
  for (const c of [...world.children]) { world.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  const P = st.P, C = st.C, mat = material(st), r = rng(11);
  const isl = islandGeo(P, C); heightAt = isl.height;
  const ground = new THREE.Mesh(isl.geo, mat); ground.receiveShadow = true; ground.castShadow = true; world.add(ground);
  // rock outcrop on the mound
  [[-6.2, -4.2, 1.7, 0.2], [-4.6, -5.4, 1.1, 1.3], [-7.4, -2.6, 0.9, 2.2], [-5.2, -2.8, 0.6, 3.1], [3.5, 9.5, 0.8, 1]].forEach(([x, z, s, ry], i) => place(rockGeo(P, C, i + 3, s), mat, x, z, { ry, y: heightAt(x, z) - 0.15 * s }));
  // trees
  place(treeGeo(P, C, 5), mat, -1.5, -8.2, { s: 1.05 }); place(treeGeo(P, C, 9), mat, 9.5, -2.5, { s: 0.75, ry: 1.2 });
  // ruin: arch + columns + rubble + floor slabs
  const ry = -0.5;
  for (const [dx, h] of [[-1.3, 3.6], [1.3, 3.6]]) { const c = place(columnGeo(P, C, h), mat, 5 + Math.cos(ry) * dx, -6.5 - Math.sin(ry) * dx); c.rotation.y = ry; }
  const lintel = place(blockGeo(P, C, 3.6, 0.55, 1.0), mat, 5, -6.5, { y: heightAt(5, -6.5) + 4.2 }); lintel.rotation.y = ry;
  place(columnGeo(P, C, 1.6), mat, 8.4, -8.6, { ry: 0.4 });
  for (let i = 0; i < 6; i++) { const x = 3 + r() * 7, z = -9 + r() * 6, b = place(blockGeo(P, C, 0.5 + r() * 0.6, 0.35 + r() * 0.4, 0.4 + r() * 0.5, 0.9), mat, x, z); b.rotation.set(r() * 0.4, r() * 6, r() * 0.4); b.position.y += 0.1; }
  for (let i = 0; i < 5; i++) { const x = 2.5 + i * 0.95, z = -3.6 - i * 0.5, f = place(blockGeo(P, C, 0.9, 0.14, 0.9, 0.78), mat, x, z, { ry: ry + (r() - 0.5) * 0.2 }); f.position.y -= 0.03; }
  // brazier
  place(brazierGeo(P, C), material(st, { vertexColors: true }), 1.8, 3.2);
  flame.position.set(1.8, heightAt(1.8, 3.2) + 1.65, 3.2); flame.scale.set(0.5, 1.1, 1); fire.position.set(1.8, heightAt(1.8, 3.2) + 1.9, 3.2);
  // pond
  const wm = st.model === 'ink' ? new THREE.MeshToonMaterial({ color: C.water, transparent: true, opacity: 0.85 }) : new THREE.MeshPhysicalMaterial({ color: C.water, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.82, flatShading: P.flat, clearcoat: 1 });
  const pond = new THREE.Mesh(new THREE.CircleGeometry(3.1, P.flat ? 9 : 48).rotateX(-Math.PI / 2), wm); pond.position.set(5, heightAt(5, 5) + 0.42, 5); world.add(pond);
  // grass tufts
  const tuft = tuftGeo(P, C), gm = material(st, { side: THREE.DoubleSide }), spots = [];
  for (let t = 0; t < 4000 && spots.length < (P.smooth ? 420 : 900); t++) {
    const x = (r() - 0.5) * 26, z = (r() - 0.5) * 26, rr = Math.hypot(x, z); if (rr > 12.5) continue;
    if (Math.hypot(x - 5, z - 5) < 3.6 || Math.hypot(x + 6, z + 4) < 2.6 || Math.hypot(x - 5.5, z + 6.5) < 3.2 || Math.abs(z - x * 0.35 - 1.5) < 1.0) continue;
    spots.push([x, z]);
  }
  const im = new THREE.InstancedMesh(tuft, gm, spots.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  spots.forEach(([x, z], i) => { const s = 0.8 + r() * 0.8; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28); m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.03, z), q, new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m4); });
  im.receiveShadow = true; im.layers.set(NO_INK); world.add(im);
  // a few far floating chunks: the shattered sky
  [[-30, 4, -40, 3], [34, -6, -30, 4], [-38, -10, 20, 5], [26, 8, 36, 2.5]].forEach(([x, y, z, s], i) => { const g = place(rockGeo(P, C, 40 + i, s), mat, x, z, { y, cast: false }); g.rotation.x = Math.PI; g.position.y = y; });
  // knight materials in this style
  for (const [o, orig] of kOrig) o.material = knightMaterial(st, orig);
}

function applyStyle(i) {
  style = STYLES[i]; const L = style.light, G = style.post.grade;
  build(style);
  sun.color.set(L.sun); sun.intensity = L.sunI; hemi.color.set(L.hemiSky); hemi.groundColor.set(L.hemiGround); hemi.intensity = L.hemiI; renderer.toneMappingExposure = L.exposure;
  const sd = new THREE.Vector3(Math.cos(L.el) * Math.sin(L.az), Math.sin(L.el), Math.cos(L.el) * Math.cos(L.az)); sun.position.copy(sd).multiplyScalar(50); skyU.uSun.value.copy(sd);
  skyU.uTop.value.set(style.sky[0]); skyU.uMid.value.set(style.sky[1]); skyU.uHor.value.set(style.sky[2]);
  scene.fog.color.set(style.fog[0]); scene.fog.density = style.fog[1];
  gtao.enabled = style.post.ao > 0; gtao.blendIntensity = style.post.ao; gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.2, thickness: 1.2, scale: 1, samples: 16 });
  gods.enabled = style.post.godrays > 0; gods.uniforms.uK.value = style.post.godrays;
  kuwa.enabled = style.post.kuwahara > 0; kuwa.uniforms.uR.value = style.post.kuwahara;
  ink.enabled = style.post.outline > 0;
  [bloom.strength, bloom.threshold, bloom.radius] = style.post.bloom;
  const F = fin.uniforms; F.uSat.value = G.sat; F.uCon.value = G.con; F.uLift.value.set(...G.lift); F.uGain.value.set(...G.gain); F.uVig.value = G.vig; F.uPaper.value = G.paper;
  for (const b of document.querySelectorAll('#styles button')) b.classList.toggle('on', +b.dataset.i === i);
  $('#sName').textContent = style.name; $('#sDesc').textContent = style.desc;
  try { localStorage.setItem('tg_style', String(i)); } catch (_) {}
}

/* knight: walk with WASD, Space dash, hold F to draw */
const K = { x: -1, z: 2, yaw: 0.6, vx: 0, vz: 0, dashT: 0, draw: 0, whip: 0 }, keys = {};
addEventListener('keydown', e => { const k = e.key.toLowerCase(); keys[k] = true; if ('12345'.includes(k) && +k <= STYLES.length) applyStyle(+k - 1); if (k === ' ' && K.dashT <= 0) { K.dashT = 0.2; K.whip = 1; particles.puff(K.x, heightAt(K.x, K.z), K.z, 8); } if (k === 'r') controls.autoRotate = !controls.autoRotate; });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
function updKnight(dt, t) {
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z), fx = -Math.sin(az), fz = -Math.cos(az), rx = -fz, rz = fx;
  let mx = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), my = (keys.w ? 1 : 0) - (keys.s ? 1 : 0); const l = Math.hypot(mx, my) || 1; mx /= l; my /= l;
  let tvx = (rx * mx + fx * my) * 4.2, tvz = (rz * mx + fz * my) * 4.2;
  if (K.dashT > 0) { K.dashT -= dt; const s = 15; tvx = Math.sin(K.yaw) * s; tvz = Math.cos(K.yaw) * s; K.vx = tvx; K.vz = tvz; } else { K.vx = damp(K.vx, tvx, 12, dt); K.vz = damp(K.vz, tvz, 12, dt); }
  K.x += K.vx * dt; K.z += K.vz * dt; const rr = Math.hypot(K.x, K.z); if (rr > 12) { K.x *= 12 / rr; K.z *= 12 / rr; }
  const sp = Math.hypot(K.vx, K.vz); if (sp > 0.3 && K.dashT <= 0) K.yaw += angDiff(Math.atan2(K.vx, K.vz), K.yaw) * (1 - Math.exp(-10 * dt));
  K.draw = keys.f ? Math.min(1, K.draw + dt / 0.55) : 0;
  knight.root.position.set(K.x, heightAt(K.x, K.z), K.z);
  const whip = K.whip; K.whip = 0;
  knight.update({ dt, move: clamp(sp / 4.2, 0, 1.4), speed: sp, aim: K.draw > 0, aimYaw: K.yaw, yaw: K.yaw, draw: K.draw, perfect: false, dashT: K.dashT, elemCol: '#ff8a3d', wind: new THREE.Vector2(0.9, 0.3), whip, canFire: true });
  if (!controls.autoRotate) controls.target.lerp(new THREE.Vector3(K.x, heightAt(K.x, K.z) + 1, K.z), 1 - Math.exp(-3 * dt));
}

/* ui */
$('#styles').innerHTML = STYLES.map((s, i) => `<button data-i="${i}"><kbd>${i + 1}</kbd>${s.name}</button>`).join('');
$('#styles').addEventListener('click', e => { const b = e.target.closest('button'); if (b) applyStyle(+b.dataset.i); });
$('#rot').addEventListener('click', () => { controls.autoRotate = !controls.autoRotate; });
controls.autoRotateSpeed = 0.6;

let W = 1, H = 1;
function resize() {
  W = innerWidth; H = innerHeight; renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio(); composer.setPixelRatio(pr); composer.setSize(W, H);
  gtao.setSize(W * pr, H * pr); bloom.resolution.set(W * pr / 2, H * pr / 2);
  kuwa.uniforms.uRes.value.set(W * pr, H * pr); ink.uniforms.uRes.value.set(W * pr, H * pr); fxaa.material.uniforms.resolution.value.set(1 / (W * pr), 1 / (H * pr));
  fin.uniforms.uAspect.value = W / H; normalRT.setSize(W * pr, H * pr); particles.setScale(H * pr * 1.5);
}
addEventListener('resize', resize);

let last = performance.now(), T = 0; const sp = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
  updKnight(dt, T); controls.update();
  const fl = 0.85 + Math.sin(T * 11) * 0.08 + Math.random() * 0.07; flame.scale.set(0.5 * fl, 1.1 * fl, 1); fire.intensity = 22 * fl;
  if (Math.random() < dt * 10) particles.add.spawn({ x: flame.position.x, y: flame.position.y + 0.2, z: flame.position.z, vy: 1.4 + Math.random(), vx: 0.4, g: -0.3, drag: 0.6, life: 1.2, size: 0.06, col: new THREE.Color('#ffb050') });
  if (Math.random() < dt * 6) particles.add.spawn({ x: (Math.random() - 0.5) * 20, y: 0.5 + Math.random() * 3, z: (Math.random() - 0.5) * 20, vx: 0.3, vy: 0.05, drag: 0.2, life: 4, size: 0.05, a: 0.6, col: new THREE.Color('#fff4d0') });
  particles.update(dt);
  sun.target.position.copy(controls.target); sun.position.copy(skyU.uSun.value).multiplyScalar(50).add(controls.target);
  sky.position.copy(camera.position);
  if (gods.enabled) { sp.copy(skyU.uSun.value).multiplyScalar(200).add(camera.position).project(camera); gods.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); gods.uniforms.uOn.value = sp.z < 1 ? 1 : 0; }
  if (ink.enabled) {
    camera.layers.disable(NO_INK); scene.overrideMaterial = normalMat; const bg = scene.background; renderer.setRenderTarget(normalRT); renderer.setClearColor(0x000000, 1); renderer.clear(); sky.visible = false; renderer.render(scene, camera);
    sky.visible = true; scene.overrideMaterial = null; renderer.setRenderTarget(null); camera.layers.enable(NO_INK); scene.background = bg;
    ink.uniforms.tNormal.value = normalRT.texture; ink.uniforms.tDepth.value = normalRT.depthTexture; ink.uniforms.uNear.value = camera.near; ink.uniforms.uFar.value = camera.far;
  }
  composer.render(dt);
}

resize();
let start = 0; try { start = clamp(+(localStorage.getItem('tg_style') || 0), 0, STYLES.length - 1); } catch (_) {}
applyStyle(start);
requestAnimationFrame(frame);
window.__L = { applyStyle, STYLES, renderer, camera, controls, K, get style() { return style.id; } };
