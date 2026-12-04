// Animation Lab: the Knight on a lit stage with a free camera, every move on a loop, slow motion and frame stepping.
// The ground scrolls under him at his travel speed (a treadmill), so a foot that slides is easy to spot.
// Automation hook: window.__L = { set(anim), view(name), pause(on), step(dt), knight, time }.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildKnight, ELEM } from './actors/knight.js';
import { loadRoster, activeChar, NAKED } from './ui/roster.js';

const ANIMS = {
  idle: { name: 'Idle', desc: 'Rooted stance, slow breathing, weight shifting between the feet.' },
  walk: { name: 'Walk', desc: 'Ctrl-walk pace (2.3 m/s).', speed: 2.34 },
  jog: { name: 'Run', desc: 'Normal run (5.2 m/s).', speed: 5.2 },
  sprint: { name: 'Sprint', desc: 'Shift sprint (7.7 m/s).', speed: 7.7 },
  draw: { name: 'Bow', desc: 'Raise, draw to the anchor, hold, loose, follow-through.' },
  drawwalk: { name: 'Bow walk', desc: 'Drawing while walking (half speed).', speed: 2.6 },
  combo: { name: 'Combo', desc: 'Forehand, backhand, overhead finisher.' },
  heavy: { name: 'Heavy', desc: 'Charge, then the full spin.' },
  jump: { name: 'Jump', desc: 'Standing jump and landing.' },
  dash: { name: 'Dash', desc: 'Forward dash.' },
};
const VIEWS = { front: 0, '¾ front': Math.PI * 0.25, side: Math.PI / 2, '¾ back': Math.PI * 0.75, back: Math.PI, 'other side': -Math.PI / 2 };   // the Knight faces +z
const SWING = { 1: [0.09, 0.08, 0.26], 2: [0.08, 0.08, 0.26], 3: [0.16, 0.1, 0.4], heavy: [0, 0.24, 0.4] };

const cv = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#1d1a22'); scene.fog = new THREE.Fog('#1d1a22', 14, 40);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
scene.add(new THREE.HemisphereLight('#cfd8ff', '#3a2e28', 0.9));
const sun = new THREE.DirectionalLight('#fff1dc', 2.4); sun.position.set(4, 8, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 }); scene.add(sun);
const rim = new THREE.DirectionalLight('#9fb8ff', 1.2); rim.position.set(-4, 3, -5); scene.add(rim);
// ground: 1 m checker that scrolls with the travel speed
const gc = document.createElement('canvas'); gc.width = gc.height = 128; { const g = gc.getContext('2d'); g.fillStyle = '#4a4248'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#3e373d'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); g.strokeStyle = 'rgba(255,230,200,.12)'; g.strokeRect(0.5, 0.5, 127, 127); }
const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(20, 20); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.9 })); ground.receiveShadow = true; scene.add(ground);

const knight = buildKnight(); knight.setBaseScale(1.12);
scene.add(knight.root, knight.capeMesh, knight.trailMesh, knight.ghostGroup, knight.shadow);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
const cam = { yaw: Math.PI * 0.25, pitch: 0.12, dist: 6, spin: false };
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
// orbit: drag / wheel / pinch
let drag = null, pinch = null;
cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; cam.yaw -= (e.clientX - drag.x) * 0.008; cam.pitch = Math.max(-0.3, Math.min(1.2, cam.pitch + (e.clientY - drag.y) * 0.006)); drag.x = e.clientX; drag.y = e.clientY; });
cv.addEventListener('pointerup', () => { drag = null; });
cv.addEventListener('wheel', e => { cam.dist = Math.max(1.6, Math.min(14, cam.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: true });
cv.addEventListener('touchmove', e => { if (e.touches.length !== 2) { pinch = null; return; } const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) cam.dist = Math.max(1.6, Math.min(14, cam.dist * pinch / d)); pinch = d; drag = null; }, { passive: true });

// ---- the driver: builds the same state object the game passes to knight.update ----
let anim = 'idle', T = 0, paused = false, slow = 1, scroll = 0;
const base = () => ({ move: 0, speed: 0, aim: false, aimYaw: 0, yaw: 0, draw: 0, perfect: false, dashT: 0, roll: 0, dash: 0, dashRel: 0, elemCol: ELEM[0].col, wind: new THREE.Vector2(0.4, 0.2), canFire: true, heightAt: () => 0, ground: 0, rel: 0, mvYaw: 0, elev: 0, charges: 0, trailCol: '#fff0d8', squash: 0 });
function state(t) {
  const st = base(), A = ANIMS[anim];
  if (A.speed) { st.speed = A.speed; st.move = Math.min(1.4, A.speed / 5.2); }
  if (anim === 'draw' || anim === 'drawwalk') {   // 0.25 raise · 0.6 draw · 0.9 hold · 0.5 release · 0.5 rest
    const c = t % 2.75; st.aim = c < 2.25; st.canFire = true;
    if (c >= 0.25 && c < 0.85) st.draw = (c - 0.25) / 0.6; else if (c >= 0.85 && c < 1.75) { st.draw = 1; st.perfect = c < 1.05; }
    else if (c >= 1.75 && c < 2.25) st.rel = (c - 1.75) / 0.5;
    st.elev = 0;
  }
  if (anim === 'combo' || anim === 'heavy') {
    const seq = anim === 'combo' ? [1, 2, 3] : ['heavy'], charge = anim === 'heavy' ? 1.1 : 0;
    const len = k => SWING[k][0] + SWING[k][1] + SWING[k][2] + (k === 'heavy' ? charge : 0);
    let c = t % (seq.reduce((s, k) => s + len(k), 0) + 0.7);
    for (const k of seq) { const [a, b, r] = SWING[k], ca = a + (k === 'heavy' ? charge : 0);
      if (c < len(k)) { st.atk = { kind: k, ph: c < ca ? c / Math.max(1e-3, ca) : c < ca + b ? 1 + (c - ca) / b : 2 + (c - ca - b) / r, charge: k === 'heavy' ? Math.min(1, c / charge) : 0 }; break; }
      c -= len(k); }
  }
  if (anim === 'jump') {   // vy 9.2, gravity 26 up / 34 down (the game's numbers), then the 0.34 s landing
    const c = t % 2.0, up = 9.2 / 26, hMax = 9.2 * 9.2 / 52, down = Math.sqrt(2 * hMax / 34);
    if (c < up + down) { const rising = c < up, vy = rising ? 9.2 - 26 * c : -34 * (c - up), h = rising ? 9.2 * c - 13 * c * c : hMax - 17 * (c - up) ** 2;
      st.air = { vy, t: c, h: Math.max(0, h), run: 0, jumped: true }; st.liftY = Math.max(0, h); }
    else if (c < up + down + 0.34) st.land = { k: 1 - (c - up - down) / 0.34, v: 34 * down, moving: 0 };
  }
  if (anim === 'dash') { const c = t % 1.0; if (c < 0.2) { st.dash = c / 0.2; st.speed = 0; } }
  return st;
}
let last = performance.now();
function frame(dt) {
  T += dt;
  const st = state(T); st.dt = Math.max(1e-4, dt);
  knight.root.position.set(0, st.liftY || 0, 0); knight.root.rotation.y = 0;
  knight.update(st);
  scroll += (st.speed || 0) * dt;   // (st.dt keeps the springs alive while paused) gt.offset.y = (scroll / 2) % 1;   // texture repeat 20 over 40 m = 2 m per tile
  if (cam.spin) cam.yaw += dt * 0.5;
  const ty = cam.ty ?? 0.95, tx = cam.tx ?? 0, tz = cam.tz ?? 0; camera.position.set(tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, ty + Math.sin(cam.pitch) * cam.dist, tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist); camera.lookAt(tx, ty, tz);
  renderer.render(scene, camera);
}
function loop(now) { const dt = paused ? 0 : Math.min(0.05, (now - last) / 1000) * slow; last = now; frame(dt); requestAnimationFrame(loop); }
requestAnimationFrame(loop);

// ---- UI ----
const $ = s => document.querySelector(s);
const setAnim = k => { anim = k; T = 0; for (const b of document.querySelectorAll('#anims button')) b.classList.toggle('on', b.dataset.a === k); $('#nName').textContent = ANIMS[k].name; $('#nDesc').textContent = ANIMS[k].desc; };
for (const [k, a] of Object.entries(ANIMS)) { const b = document.createElement('button'); b.textContent = a.name; b.dataset.a = k; b.onclick = () => setAnim(k); $('#anims').appendChild(b); }
for (const [k, y] of Object.entries(VIEWS)) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => { cam.yaw = y; cam.spin = false; $('#spin').classList.remove('on'); }; $('#views').appendChild(b); }
$('#pause').onclick = () => { paused = !paused; $('#pause').textContent = paused ? 'Play' : 'Pause'; };
$('#step').onclick = () => { paused = true; $('#pause').textContent = 'Play'; frame(1 / 30); };
$('#slow').oninput = e => { slow = +e.target.value; $('#slowV').textContent = slow + '×'; };
$('#spin').onclick = () => { cam.spin = !cam.spin; $('#spin').classList.toggle('on', cam.spin); };
// the saved characters (made on the main menu's Characters screen); "bare" shows the body with the armour off
const roster = loadRoster(); let bare = false;
const dress = () => { const c = roster.list.find(x => x.id === $('#who').value) || activeChar(roster); knight.equip(bare ? { ...c.look, ...NAKED } : c.look); knight.setAppearance(c.ap); };
$('#who').innerHTML = roster.list.map(c => `<option value="${c.id}"${c.id === roster.active ? ' selected' : ''}>${c.name.replace(/[<&]/g, '')}</option>`).join('');
$('#who').onchange = dress; $('#bare').onclick = () => { bare = !bare; $('#bare').classList.toggle('on', bare); dress(); }; dress();
$('#sword').onclick = () => { const on = !knight.sheathed; knight.setSheathed(on, false); $('#sword').textContent = 'Sword: ' + (on ? 'sheathed' : 'drawn'); };
const qp = new URLSearchParams(location.search);
setAnim(ANIMS[qp.get('anim')] ? qp.get('anim') : 'idle'); if (qp.get('view') && VIEWS[qp.get('view')] != null) cam.yaw = VIEWS[qp.get('view')];
window.__L = { sword: drawn => knight.setSheathed(!drawn, false), set: setAnim, view: v => { cam.yaw = typeof v === 'number' ? v : VIEWS[v]; }, cam, pause: on => { paused = on; }, seek: t => { T = t; }, step: dt => frame(dt), knight, get time() { return T; } };
