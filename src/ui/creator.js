// Character screen: the saved characters (create, switch, copy, delete, export/import) and an editor for the active one:
// body, face, hair, skin & underclothes, and equipment (every armour slot can be emptied to show the body). Changes show
// on the Knight live and are saved on this device as you go; "Undo changes" returns to how the character was when the
// screen opened. Opens from the main menu, the HUD and the I key; while open the camera frames the character.
import { SLOTS, THEMES, DEFAULT_LOOK, MELEE, BOWS, FIT_SETS } from '../actors/armour.js';
import { BODY_TYPES, BODY_SLIDERS, FACE_SLIDERS, FACE_PRESETS, HAIR_STYLES, BEARD_STYLES, MARKS, UNDER_STYLES, SKIN_TONES, HAIR_COLOURS, EYE_COLOURS,
  UNDER_COLOURS, PAINT_COLOURS, defaultAppearance, randomAppearance, randomFace } from '../actors/body.js';
import { loadRoster, saveRoster, activeChar, newChar, makeChar, exportText, importText, NAKED } from './roster.js';
import { ITEMS, GUARDS, SEAL, famOf, itemsFor, validate, handsLook } from '../logic/gear.js';
import { SCHOOLS } from '../logic/spells.js';

const TABS = [['chars', 'Characters'], ['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['skin', 'Skin & cloth'], ['gear', 'Equipment']];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clone = o => JSON.parse(JSON.stringify(o));
const ARMOUR = Object.keys(SLOTS);

export function initCreator({ panel, knight, onToggle, onHands }) {
  const R = loadRoster(); let cur = activeChar(R), tab = 'chars', snap = clone(cur), io = null, delArm = false, raf = 0, saveT = 0;
  // While Body, Face, Hair or Skin is open the armour comes off so you can see what you are shaping (the saved
  // equipment is unchanged); "Show armour" keeps it on. Characters and Equipment always show the real look.
  let showArmour = false;
  const BARE_TABS = ['body', 'face', 'hair', 'skin'], bareNow = () => !panel.hidden && BARE_TABS.includes(tab) && !showArmour;
  const dressUp = () => knight.equip(bareNow() ? { ...cur.look, ...NAKED } : cur.look);
  const wear = () => { dressUp(); knight.setAppearance(cur.ap); };
  wear();
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => saveRoster(R), 250); };
  const reshape = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; knight.setAppearance(cur.ap); }); save(); };   // slider drags: one rebuild per frame
  const pickChar = id => { R.active = id; cur = activeChar(R); snap = clone(cur); delArm = false; wear(); save(); };

  // ---- pieces ----
  const btns = (list, attr, on) => `<div class="cc-opts">${list.map(([v, n, wt]) => `<button class="cc-o${v === on ? ' on' : ''}" data-${attr}="${v}">${esc(n)}${wt ? `<i class="cc-wt ${wt}">${wt}</i>` : ''}</button>`).join('')}</div>`;
  const fmt = (v, step) => (step >= 0.01 ? (+v).toFixed(2) : (+v).toFixed(3));
  const slider = (attr, k, label, min = -1, max = 1, step = 0.02, v = 0) => `<label class="cc-sl"><span>${label}</span><input type="range" data-${attr}="${k}" min="${min}" max="${max}" step="${step}" value="${v}"><b>${fmt(v, step)}</b></label>`;
  const swatches = (key, list) => `<div class="cc-sws">${list.map(c => `<button class="cc-sw${c === cur.ap[key] ? ' on' : ''}" data-col="${key}" data-v="${c}" style="background:${c}" title="${c}"></button>`).join('')}<input type="color" data-colin="${key}" value="${cur.ap[key]}" title="Any colour"></div>`;
  const pieces = l => ARMOUR.filter(s => l[s] && l[s] !== 'none').length;
  const pct = k => (k >= 1 ? '+' : '') + Math.round((k - 1) * 100) + '%';
  const itemStat = id => { const I = ITEMS[id], f = famOf(id);
    if (f === 'sword') return `Damage ${pct(I.dmgK)} · speed ${pct(I.speedK)} · reach ${pct(I.reachK)} · balance damage ${pct(I.balK)}. In the left hand: dual wield (crossed-blade guard).`;
    if (f === 'shield') { const G2 = GUARDS[I.guard]; return `Block: ${Math.round(G2.cost * 100)}% stamina per blow · parry window ${G2.win.toFixed(2)} s · sweeps ${G2.sweep === 'guard' ? 'blocked' : G2.sweep === 'stagger' ? 'blocked with a stumble' : 'knock you down'} · slow walk while blocking ×${G2.speed}`; }
    if (f === 'seal') return `Spells at full power and ${Math.round((1 - SEAL.seal.cost) * 100)}% cheaper; ${SCHOOLS[I.school].name} spells ${pct(SEAL.school)}. Its hand button casts your last spell.`;
    if (f === 'bow') return 'Right click / RT: tap = quick shot, hold = draw, let go on the white flash = perfect shot.';
    return `Empty: spells ${pct(SEAL.bare.power)} power, ${pct(SEAL.bare.cost)} cost without a seal.`; };
  // hands: pick an item for a slot (validated: a bow only in the left hand, the right hand never empty)
  const setHands = h => { cur.look.hands = validate(h); Object.assign(cur.look, handsLook(cur.look.hands)); knight.equip(cur.look); save(); onHands && onHands(cur.look.hands); };
  const tabs = {
    chars: () => `<div class="cc-cards">${R.list.map(c => `<button class="cc-card${c.id === R.active ? ' on' : ''}" data-pick="${c.id}"><i style="background:${c.ap.skin}"></i><i style="background:${c.ap.hairCol}"></i><b>${esc(c.name)}</b><small>${BODY_TYPES[c.ap.type].name} · ${pieces(c.look)}/4 armour</small></button>`).join('')}</div>
      <div class="cc-row"><button class="cc-o" data-act="dup">Duplicate</button><button class="cc-o${delArm ? ' warn' : ''}" data-act="del"${R.list.length < 2 ? ' disabled' : ''}>${delArm ? 'Tap again to delete' : 'Delete'}</button></div>
      <h4>New character</h4><div class="cc-row"><button class="cc-o" data-new="a">Type A</button><button class="cc-o" data-new="b">Type B</button><button class="cc-o" data-new="rand">Random</button></div>
      <h4>Back up / share</h4><div class="cc-row"><button class="cc-o" data-act="exp1">Export this</button><button class="cc-o" data-act="expall">Export all</button><button class="cc-o" data-act="imp">Import</button></div>
      ${io ? `<textarea class="cc-io" spellcheck="false" placeholder="Paste exported text here">${esc(io.text)}</textarea><div class="cc-row">${io.mode === 'imp' ? '<button class="cc-o" data-act="doimp">Add to my characters</button>' : '<button class="cc-o" data-act="copy">Copy</button>'}<button class="cc-o" data-act="closeio">Close</button></div>${io.msg ? `<p class="cc-msg">${esc(io.msg)}</p>` : ''}` : ''}`,
    body: () => `${btns(Object.entries(BODY_TYPES).map(([k, T]) => [k, T.name]), 'type', cur.ap.type)}
      ${BODY_SLIDERS.map(([k, n, a = -1, b = 1, st = 0.02]) => slider('ap', k, n, a, b, st, cur.ap[k])).join('')}
      <div class="cc-row"><button class="cc-o" data-act="randbody">Randomise body</button><button class="cc-o" data-act="resetbody">Reset body</button></div>`,
    face: () => `<h4>Presets</h4>${btns(Object.entries(FACE_PRESETS).map(([k, P]) => [k, P.name]), 'preset', null)}
      ${FACE_SLIDERS.map(([k, n]) => slider('face', k, n, -1, 1, 0.02, cur.ap.face[k])).join('')}
      <h4>Eyes</h4>${swatches('eyes', EYE_COLOURS)}
      <div class="cc-row"><button class="cc-o" data-act="randface">Randomise face</button></div>`,
    hair: () => `<h4>Hair</h4>${btns(Object.entries(HAIR_STYLES), 'hair', cur.ap.hair)}<h4>Beard</h4>${btns(Object.entries(BEARD_STYLES), 'beard', cur.ap.beard)}
      <h4>Colour</h4>${swatches('hairCol', HAIR_COLOURS)}${slider('ap', 'brows', 'Brows', 0, 1, 0.02, cur.ap.brows)}`,
    skin: () => `<h4>Skin</h4>${swatches('skin', SKIN_TONES)}<h4>Markings</h4>${btns(Object.entries(MARKS), 'marks', cur.ap.marks)}
      ${/paint|band|stripes|mask/i.test(cur.ap.marks) ? swatches('markCol', PAINT_COLOURS) : ''}
      <h4>Underclothes</h4>${btns(Object.entries(UNDER_STYLES), 'under', cur.ap.under)}${swatches('underCol', UNDER_COLOURS)}
      <label class="cc-ck"><input type="checkbox" data-chk="top"${cur.ap.top ? ' checked' : ''}> Chest wrap</label>`,
    gear: () => `<div class="cc-row"><button class="cc-o" data-act="strip">Remove all armour</button><button class="cc-o" data-act="fullset">Default armour</button></div>
      <h4>Full sets</h4><div class="cc-opts">${FIT_SETS.map(S => `<button class="cc-o${ARMOUR.every(k => cur.look[k] === S.look[k]) ? ' on' : ''}" data-set="${S.id}">${esc(S.name)}<i class="cc-wt ${S.weight}">${S.weight}</i></button>`).join('')}</div>
      <p class="cc-note">Two items per hand; the swap keys flip a hand between them. Left click uses the right hand, right click the left.</p>
      ${[['r', 0, 'Right hand 1'], ['r', 1, 'Right hand 2'], ['l', 0, 'Left hand 1'], ['l', 1, 'Left hand 2']].map(([s, i, nm]) => { const id = cur.look.hands[s][i];
        return `<h4>${nm}${cur.look.hands[s + 'i'] === i ? ' <i class="cc-wt">in hand</i>' : ''}</h4><div class="cc-opts">${itemsFor(s).map(v => `<button class="cc-o${v === id ? ' on' : ''}" data-hand="${s}${i}" data-v="${v}">${esc(ITEMS[v].name)}</button>`).join('')}</div><small class="cc-stat">${esc(itemStat(id))}</small>`; }).join('')}
      ${ARMOUR.map(k => [k, SLOTS[k], true]).map(([k, S, canEmpty]) =>
        `<h4>${S.name}</h4>${btns([...(canEmpty ? [['none', 'None']] : []), ...Object.entries(S.variants).map(([v, V]) => [v, V.name, V.weight])], 'slot-' + k, cur.look[k])}`).join('')}
      <h4>Theme</h4><div class="cc-opts">${Object.entries(THEMES).map(([k, T]) => `<button class="cc-t${cur.look.theme === k ? ' on' : ''}" data-theme="${k}" title="${T.name}"><span style="background:${T.metal}"></span><span style="background:${T.trim}"></span><span style="background:${T.cloth}"></span><span class="au" style="background:${T.aura};box-shadow:0 0 8px ${T.aura}"></span><b>${T.name}</b></button>`).join('')}</div>`,
  };
  function render() {
    const sc = panel.querySelector('.cc-body'), top = sc ? sc.scrollTop : 0;
    panel.innerHTML = `<div class="cc-head"><input class="cc-name" maxlength="24" value="${esc(cur.name)}" aria-label="Character name"><button class="ib x" data-close title="Close (I / Esc)">✕</button></div>
      <div class="cc-tabs">${TABS.map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
      ${BARE_TABS.includes(tab) ? `<button class="cc-o cc-arm${showArmour ? ' on' : ''}" data-act="armview">${showArmour ? 'Armour shown · tap to hide it' : 'Armour hidden while editing · tap to show it'}</button>` : ''}
      <div class="cc-body">${tabs[tab]()}</div>
      <div class="cc-foot"><button class="btn" data-act="revert">Undo changes</button><button class="btn main" data-close>Done</button></div>`;
    if (sc && panel.querySelector('.cc-body')) panel.querySelector('.cc-body').scrollTop = top;
  }

  // ---- events ----
  panel.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.classList.contains('cc-name')) { cur.name = t.value.slice(0, 24) || 'Wanderer'; save(); return; }
    if (d.ap) { cur.ap[d.ap] = +t.value; t.nextElementSibling.textContent = fmt(t.value, +t.step); reshape(); return; }
    if (d.face) { cur.ap.face[d.face] = +t.value; t.nextElementSibling.textContent = fmt(t.value, +t.step); reshape(); return; }
    if (d.colin) { cur.ap[d.colin] = t.value; for (const b of panel.querySelectorAll(`[data-col="${d.colin}"]`)) b.classList.remove('on'); reshape(); }
  });
  panel.addEventListener('change', e => { const d = e.target.dataset; if (d.chk) { cur.ap[d.chk] = e.target.checked; reshape(); } });
  panel.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    const d = b.dataset, ap = cur.ap;
    if (d.close != null) return close();
    if (d.tab) { tab = d.tab; io = null; delArm = false; render(); dressUp(); return; }
    if (d.act === 'armview') { showArmour = !showArmour; render(); dressUp(); return; }
    if (d.act !== 'del') delArm = false;
    if (d.pick) pickChar(d.pick);
    else if (d.new) { const c = newChar(R, d.new === 'rand' ? undefined : d.new, d.new === 'rand'); pickChar(c.id); tab = 'body'; }
    else if (d.type) { ap.type = d.type; ap.top = d.type === 'b'; reshape(); }
    else if (d.preset) { ap.face = { ...Object.fromEntries(FACE_SLIDERS.map(([k]) => [k, 0])), ...FACE_PRESETS[d.preset] }; delete ap.face.name; reshape(); }
    else if (d.hair || d.beard || d.marks || d.under) { for (const k of ['hair', 'beard', 'marks', 'under']) if (d[k]) ap[k] = d[k]; reshape(); }
    else if (d.col) { ap[d.col] = d.v; reshape(); }
    else if (d.set) { const S = FIT_SETS.find(q => q.id === d.set); if (S) { Object.assign(cur.look, S.look); knight.equip(cur.look); save(); } }
    else if (d.hand) { const h = JSON.parse(JSON.stringify(cur.look.hands)), s = d.hand[0], i = +d.hand[1]; h[s][i] = d.v; if (d.v !== 'none') h[s + 'i'] = i; setHands(h); }
    else if (d.theme) { cur.look.theme = d.theme; knight.equip({ theme: d.theme }); save(); }
    else { const sk = [...b.attributes].map(a => a.name).find(n => n.startsWith('data-slot-'));
      if (sk) { const k = sk.slice(10); cur.look[k] = b.getAttribute(sk); knight.equip({ [k]: cur.look[k] }); save(); }
      else switch (d.act) {
        case 'dup': { const c = makeChar(cur.name + ' copy', clone(cur.ap), clone(cur.look)); R.list.push(c); pickChar(c.id); break; }
        case 'del': if (R.list.length > 1) { if (!delArm) { delArm = true; break; } R.list = R.list.filter(c => c.id !== cur.id); delArm = false; pickChar(R.list[0].id); } break;
        case 'exp1': case 'expall': io = { mode: 'exp', text: exportText(R, d.act === 'exp1') }; break;
        case 'imp': io = { mode: 'imp', text: '' }; break;
        case 'doimp': try { const n = importText(R, panel.querySelector('.cc-io').value); pickChar(R.active); io = { mode: 'exp', text: '', msg: `Added ${n} character${n > 1 ? 's' : ''}.` }; } catch (err) { io = { mode: 'imp', text: panel.querySelector('.cc-io').value, msg: 'Could not read that: ' + err.message }; } break;
        case 'copy': { const ta = panel.querySelector('.cc-io'); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(() => {}, () => {}); io.msg = ok || navigator.clipboard ? 'Copied.' : 'Select the text and copy it.'; break; }
        case 'closeio': io = null; break;
        case 'randbody': { const r = randomAppearance(ap.type); for (const [k] of BODY_SLIDERS) ap[k] = r[k]; reshape(); break; }
        case 'resetbody': { const r = defaultAppearance(ap.type); for (const [k] of BODY_SLIDERS) ap[k] = r[k]; reshape(); break; }
        case 'randface': ap.face = randomFace(); reshape(); break;
        case 'strip': Object.assign(cur.look, NAKED); knight.equip(cur.look); save(); break;
        case 'fullset': for (const k of ARMOUR) cur.look[k] = DEFAULT_LOOK[k]; knight.equip(cur.look); save(); break;
        case 'revert': { const s2 = clone(snap); cur.name = s2.name; cur.ap = s2.ap; cur.look = s2.look; wear(); save(); break; }
      } }
    render(); dressUp();
  });
  for (const ev of ['pointerdown', 'keydown', 'keyup', 'wheel']) panel.addEventListener(ev, e => e.stopPropagation(), { passive: ev !== 'keydown' });
  function open() { snap = clone(cur); panel.hidden = false; render(); dressUp(); onToggle && onToggle(true); }
  function close() { panel.hidden = true; io = null; delArm = false; knight.equip(cur.look); saveRoster(R); onToggle && onToggle(false); }
  return { open, close, toggle: () => (panel.hidden ? open() : close()), get isOpen() { return !panel.hidden; }, get zoom() { return !panel.hidden && (tab === 'face' || tab === 'hair') ? 'head' : 'body'; }, get current() { return clone(cur); },
    get hands() { return clone(cur.look.hands); }, setHands(h) { setHands(h); if (!panel.hidden) render(); } };
}
