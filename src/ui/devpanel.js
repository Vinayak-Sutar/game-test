// Dev panel: live look-dev and sim controls, persisted in settings.
import { BIOMES, BIOME_ORDER } from '../render/biomes.js';

export function buildDevPanel(el, S, onChange) {
  const rows = [
    ['h', 'Look'],
    ['select', 'biome', 'Biome', BIOME_ORDER.map(k => [k, BIOMES[k].name])],
    ['range', 'exposure', 'Exposure', 0.5, 1.8, 0.01],
    ['range', 'bloomMul', 'Bloom', 0, 2.5, 0.01],
    ['range', 'satMul', 'Saturation', 0.4, 1.6, 0.01],
    ['range', 'fogMul', 'Fog', 0, 3, 0.01],
    ['check', 'sunOverride', 'Custom sun'],
    ['range', 'sunAz', 'Sun direction', 0, 6.28, 0.01],
    ['range', 'sunEl', 'Sun height', 0.05, 1.45, 0.01],
    ['range', 'wind', 'Wind', 0, 3, 0.01],
    ['h', 'Camera'],
    ['range', 'lookMouse', 'Mouse look speed', 0.2, 3, 0.05],
    ['range', 'touchLook', 'Touch look speed', 0.3, 2.5, 0.05],
    ['range', 'lookPad', 'Gamepad look speed', 0.3, 2.5, 0.05],
    ['range', 'drawLook', 'Look speed while drawing ×', 0.3, 1.5, 0.05],
    ['check', 'aimAssist', 'Aim assist'],
    ['select', 'bowPC', 'Mouse bow', [['release', 'Right click: hold, release = shoot'], ['aim', 'Hold right = aim, left = shoot']]],
    ['select', 'camMode', 'View (V)', [['iso', 'Isometric'], ['third', 'Third person'], ['top', 'Top-down']]],
    ['range', 'pitch', 'Pitch°', 30, 80, 1],
    ['range', 'fov', 'FOV°', 20, 60, 1],
    ['range', 'dist', 'Distance', 8, 40, 0.1],
    ['range', 'yaw', 'Yaw°', 0, 359, 1],
    ['range', 'drawZoom', 'Draw zoom (− in / + out)', -0.3, 0.3, 0.01],
    ['select', 'occlusion', 'Knight behind objects', [['silhouette', 'Ghost'], ['both', 'Ghost + see-through'], ['cutout', 'See-through only']]],
    ['h', 'Sim'],
    ['range', 'timeScale', 'Time scale', 0.1, 1.5, 0.05],
    ['check', 'god', 'God mode'],
    ['check', 'ghost', 'Ghost (G)'],
    ['h', 'Combat'],
    ['check', 'chargeLoop', 'Limited arrows (melee refills)'],
    ['select', 'pathMode', 'Arrow path (3rd person)', [['clear', 'Clear'], ['faint', 'Faint'], ['off', 'Hidden']]],
    ['select', 'arcPreview', 'Lob arc preview (isometric)', [['full', 'Full arc + landing'], ['partial', 'First part only'], ['off', 'Off']]],
    ['check', 'passive', 'Enemies passive'],
    ['btns', [['e:ashling', 'Ashling'], ['e:mite', 'Lantern Mite'], ['e:bristle', 'Bristleback'], ['e:moth', 'Dusk Moth'], ['e:wisp', 'Glimmer Wisp'], ['e:shell', 'Shellback']]],
    ['btns', [['e:puff', 'Puffcap'], ['e:cinder', 'Cinderling'], ['e:hog', 'Kindlehog'], ['e:mirror', 'Mirror Beetle'], ['e:mud', 'Mudling']]],
    ['btns', [['pack', '3 Ashlings'], ['wave', 'Mixed wave'], ['chem', 'Chemistry trio'], ['fly', 'Flyers'], ['zoo', 'One of each'], ['clear', 'Clear']]],
    ['range', 'enemyHpK', 'Enemy HP ×', 0.25, 4, 0.25],
    ['btns', [['ehp', 'Heal all foes']]],
    ['h', 'Bosses'],
    ['btns', [['thorn', 'Thornback'], ['golem', 'Cinder Golem'], ['moth', 'Gloom Moth'], ['warden', 'Bramble Warden'], ['duelist', 'Hollow Duelist']]],
    ['btns', [['phase', 'Next phase'], ['endboss', 'End boss']]],
    ['btns', [['bhp100', 'Boss 100%'], ['bhp50', '50%'], ['bhp25', '25%'], ['bhp10', '10%']]],
    ['h', 'Performance'],
    ['select', 'quality', 'Quality', [['auto', 'Auto'], ['high', 'High'], ['med', 'Medium'], ['low', 'Low']]],
  ];
  const html = rows.map(r => {
    if (r[0] === 'h') return `<h4>${r[1]}</h4>`;
    if (r[0] === 'btns') return `<div class="row">${r[1].map(([a, n]) => `<button data-act="${a}">${n}</button>`).join('')}</div>`;
    if (r[0] === 'select') return `<label><span>${r[2]}</span><select data-k="${r[1]}">${r[3].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`;
    if (r[0] === 'check') return `<label class="ck"><input type="checkbox" data-k="${r[1]}"><span>${r[2]}</span></label>`;
    return `<label><span>${r[2]} <b data-v="${r[1]}"></b></span><input type="range" data-k="${r[1]}" min="${r[3]}" max="${r[4]}" step="${r[5]}"></label>`;
  }).join('') + `<div class="row"><button data-act="reset">Reset look</button><button data-act="close">Close</button></div><p class="fps" id="fpsOut"></p>`;
  el.innerHTML = html;
  const sync = () => {
    for (const i of el.querySelectorAll('[data-k]')) { const k = i.dataset.k; if (i.type === 'checkbox') i.checked = !!S[k]; else i.value = S[k]; }
    for (const b of el.querySelectorAll('[data-v]')) { const v = S[b.dataset.v]; b.textContent = typeof v === 'number' ? (Math.abs(v) >= 10 ? Math.round(v) : v.toFixed(2)) : ''; }
  };
  el.addEventListener('input', e => { const i = e.target, k = i.dataset.k; if (!k) return; S[k] = i.type === 'checkbox' ? i.checked : i.tagName === 'SELECT' ? i.value : +i.value; sync(); onChange(k); });
  el.addEventListener('click', e => { const a = e.target.dataset && e.target.dataset.act; if (a) onChange('@' + a); });
  el.addEventListener('pointerdown', e => e.stopPropagation());
  sync();
  return { sync };
}
