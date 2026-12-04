// Dev panel: every live setting, sorted into tabs (Controls · Bow · Camera · World · Enemies · Bosses · System).
// Each tab is a list of rows: ['h', title] sub-heading · ['note', text] a short dim explanation ·
// ['range', key, label, min, max, step, unit?] · ['select', key, label, [[value, name]…]] · ['check', key, label] ·
// ['btns', [[action, name]…]] (actions reach main.js as '@action'). Values persist in settings; the last tab is remembered.
import { BIOMES, BIOME_ORDER } from '../render/biomes.js';

export const DEV_TABS = [
  ['controls', 'Controls', [
    ['h', 'Look speed (third person)'],
    ['range', 'lookMouse', 'Mouse', 0.2, 3, 0.05, '×'],
    ['range', 'touchLook', 'Touch', 0.3, 2.5, 0.05, '×'],
    ['range', 'lookPad', 'Gamepad', 0.3, 2.5, 0.05, '×'],
    ['range', 'drawLook', 'While drawing the bow', 0.3, 1.5, 0.05, '×'],
    ['note', 'Lower = steadier aim while the bow is drawn.'],
    ['h', 'Aiming'],
    ['check', 'aimAssist', 'Aim assist'],
    ['note', 'Off: no auto-target on taps, no pull onto enemies, no slow-down over them. Lock-on (Q) still works.'],
    ['select', 'bowPC', 'Mouse bow', [['release', 'Right click: hold, release = shoot'], ['aim', 'Hold right = aim, left = shoot']]],
  ]],
  ['bow', 'Bow', [
    ['h', 'Arrow path'],
    ['select', 'pathMode', 'Third person', [['clear', 'Clear'], ['faint', 'Faint'], ['off', 'Hidden']]],
    ['select', 'arcPreview', 'Isometric lob', [['full', 'Full arc + landing'], ['partial', 'First part only'], ['off', 'Off']]],
    ['h', 'Arrow physics (third person)'],
    ['note', 'The arrow leaves the bow aimed at the crosshair; gravity and air drag bend it from there.'],
    ['range', 'bowTap', 'Speed: tap shot', 15, 120, 1, ' m/s'],
    ['range', 'bowFull', 'Speed: full draw', 15, 140, 1, ' m/s'],
    ['range', 'bowPerfect', 'Speed: perfect shot', 15, 160, 1, ' m/s'],
    ['range', 'bowGrav', 'Gravity', 0, 40, 0.5, ' m/s²'],
    ['range', 'bowDrag', 'Air drag', 0, 0.06, 0.001, ''],
    ['note', 'More drag = arrows slow down and drop sooner (shorter range). 0 = no air.'],
    ['h', 'Hit feel'],
    ['range', 'bowImpact', 'Impact (shove, shake, flash)', 0.3, 3, 0.05, '×'],
    ['check', 'bowSpeedDmg', 'Speed affects damage (close = full, far = softer)'],
    ['check', 'bowAssistComp', 'Assist / lock corrects for drop'],
    ['btns', [['resetBow', 'Reset bow']]],
    ['h', 'Ammo'],
    ['check', 'chargeLoop', 'Limited arrows (melee refills)'],
  ]],
  ['camera', 'Camera', [
    ['select', 'camMode', 'View (V)', [['iso', 'Isometric'], ['third', 'Third person'], ['top', 'Top-down']]],
    ['h', 'Isometric'],
    ['range', 'pitch', 'Pitch', 30, 80, 1, '°'],
    ['range', 'fov', 'Field of view', 20, 60, 1, '°'],
    ['range', 'dist', 'Distance', 8, 40, 0.1, ''],
    ['range', 'yaw', 'Yaw', 0, 359, 1, '°'],
    ['range', 'drawZoom', 'Draw zoom (− in / + out)', -0.3, 0.3, 0.01, ''],
    ['h', 'Visibility'],
    ['select', 'occlusion', 'Knight behind objects', [['silhouette', 'Ghost'], ['both', 'Ghost + see-through'], ['cutout', 'See-through only']]],
    ['btns', [['resetCam', 'Reset camera']]],
  ]],
  ['world', 'World', [
    ['h', 'Look'],
    ['select', 'biome', 'Biome', BIOME_ORDER.map(k => [k, BIOMES[k].name])],
    ['range', 'exposure', 'Exposure', 0.5, 1.8, 0.01, ''],
    ['range', 'bloomMul', 'Bloom', 0, 2.5, 0.01, ''],
    ['range', 'satMul', 'Saturation', 0.4, 1.6, 0.01, ''],
    ['range', 'fogMul', 'Fog', 0, 3, 0.01, ''],
    ['h', 'Sun & wind'],
    ['check', 'sunOverride', 'Custom sun'],
    ['range', 'sunAz', 'Sun direction', 0, 6.28, 0.01, ''],
    ['range', 'sunEl', 'Sun height', 0.05, 1.45, 0.01, ''],
    ['range', 'wind', 'Wind', 0, 3, 0.01, ''],
    ['btns', [['reset', 'Reset look']]],
  ]],
  ['enemies', 'Enemies', [
    ['check', 'passive', 'Enemies passive'],
    ['range', 'enemyHpK', 'Enemy HP', 0.25, 4, 0.25, '×'],
    ['btns', [['ehp', 'Heal all foes'], ['clear', 'Clear all']]],
    ['h', 'Spawn one'],
    ['btns', [['e:ashling', 'Ashling'], ['e:mite', 'Lantern Mite'], ['e:bristle', 'Bristleback']]],
    ['btns', [['e:moth', 'Dusk Moth'], ['e:wisp', 'Glimmer Wisp'], ['e:shell', 'Shellback']]],
    ['btns', [['e:puff', 'Puffcap'], ['e:cinder', 'Cinderling'], ['e:hog', 'Kindlehog']]],
    ['btns', [['e:mirror', 'Mirror Beetle'], ['e:mud', 'Mudling']]],
    ['h', 'Groups'],
    ['btns', [['pack', '3 Ashlings'], ['wave', 'Mixed wave'], ['chem', 'Chemistry trio']]],
    ['btns', [['fly', 'Flyers'], ['zoo', 'One of each']]],
  ]],
  ['bosses', 'Bosses', [
    ['h', 'Fight'],
    ['btns', [['thorn', 'Thornback'], ['golem', 'Cinder Golem'], ['moth', 'Gloom Moth']]],
    ['btns', [['warden', 'Bramble Warden'], ['duelist', 'Hollow Duelist']]],
    ['h', 'Current boss'],
    ['btns', [['phase', 'Next phase'], ['endboss', 'End boss']]],
    ['btns', [['bhp100', '100%'], ['bhp50', '50%'], ['bhp25', '25%'], ['bhp10', '10%']]],
  ]],
  ['system', 'System', [
    ['h', 'Simulation'],
    ['range', 'timeScale', 'Time scale', 0.1, 1.5, 0.05, '×'],
    ['check', 'god', 'God mode'],
    ['check', 'ghost', 'Ghost (G)'],
    ['h', 'Performance'],
    ['select', 'quality', 'Quality', [['auto', 'Auto'], ['high', 'High'], ['med', 'Medium'], ['low', 'Low']]],
  ]],
];

export function buildDevPanel(el, S, onChange) {
  const row = r => {
    if (r[0] === 'h') return `<h4>${r[1]}</h4>`;
    if (r[0] === 'note') return `<p class="note">${r[1]}</p>`;
    if (r[0] === 'btns') return `<div class="row">${r[1].map(([a, n]) => `<button data-act="${a}">${n}</button>`).join('')}</div>`;
    if (r[0] === 'select') return `<label><span>${r[2]}</span><select data-k="${r[1]}">${r[3].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`;
    if (r[0] === 'check') return `<label class="ck"><input type="checkbox" data-k="${r[1]}"><span>${r[2]}</span></label>`;
    return `<label><span>${r[2]} <b data-v="${r[1]}" data-u="${r[6] || ''}" data-step="${r[5]}"></b></span><input type="range" data-k="${r[1]}" min="${r[3]}" max="${r[4]}" step="${r[5]}"></label>`;
  };
  el.innerHTML = `<div class="devHead"><b>Settings</b><button data-act="close" title="Close (\`)">✕</button></div>`
    + `<div class="devTabs">${DEV_TABS.map(([id, name]) => `<button data-tab="${id}">${name}</button>`).join('')}</div>`
    + DEV_TABS.map(([id, , rows]) => `<section data-sec="${id}">${rows.map(row).join('')}</section>`).join('')
    + `<p class="fps" id="fpsOut"></p>`;
  const fmt = (v, step) => { const d = String(step).includes('.') ? String(step).split('.')[1].length : 0; return v.toFixed(Math.min(3, d)); };
  const show = id => {
    if (!DEV_TABS.some(t => t[0] === id)) id = 'controls';
    S.devTab = id;
    for (const b of el.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === id);
    for (const s of el.querySelectorAll('[data-sec]')) s.hidden = s.dataset.sec !== id;
  };
  const sync = () => {
    for (const i of el.querySelectorAll('[data-k]')) { const k = i.dataset.k; if (i.type === 'checkbox') i.checked = !!S[k]; else i.value = S[k]; }
    for (const b of el.querySelectorAll('[data-v]')) { const v = S[b.dataset.v]; b.textContent = typeof v === 'number' ? fmt(v, b.dataset.step) + b.dataset.u : ''; }
  };
  el.addEventListener('input', e => { const i = e.target, k = i.dataset.k; if (!k) return; S[k] = i.type === 'checkbox' ? i.checked : i.tagName === 'SELECT' ? i.value : +i.value; sync(); onChange(k); });
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-tab],[data-act]'); if (!t) return;
    if (t.dataset.tab) { show(t.dataset.tab); onChange('@tab'); return; }
    onChange('@' + t.dataset.act);
  });
  el.addEventListener('pointerdown', e => e.stopPropagation());
  show(S.devTab || 'controls'); sync();
  return { sync, show };
}
