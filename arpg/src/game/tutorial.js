// The Proving Path: the tutorial. Six small rooms in a line, each closed by a rune barrier that opens when its lesson
// is done. An instruction card (top centre) shows the steps with the right glyphs for keyboard, controller or touch.
// Spells are learned on the way from tomes. Events come in through G.ev(name, data) from player.js / enemies.js / the
// HUD's text pops.
//   1 Footing    dash through a sweeping flame bar; jump a totem's shockwave
//   2 Blade      3-hit combo, charged heavy, break poise, riposte (Training Dummy)
//   3 Ward       (tome: Ward) perfect-Ward a Sentinel's orbs back; dodge its red orb
//   4 Reading    (tome: Spark) a Trainee: dodge its normal attack, Spark its gold windup, dodge its red flare; finish it
//   5 Weaving    (tome: Frost Bind, Ember Bolt) Thaw; a circle bind on two dummies; a full-charge bolt
//   6 Resources  mana from sword hits, a mana flask, then two real Husks
import * as THREE from 'three';
import { W as toWorld } from './level.js';
import { mistWall } from './world.js';
import { LAYOUTS } from './layouts.js';
import { SPELLS } from './spells.js';
import { NSPELL, GROUP, PAD_FACE, keyLabel } from '../engine/input.js';
import { sfx } from '../engine/audio.js';

const SLOT_OF = { frostbind: 0, emberbolt: 1, spark: 2, ward: 3 };   // where the tutorial puts each spell it teaches
const PADG = { dash: 'B', jump: 'A', sword: 'RB', interact: 'X', lock: 'R3', hpFlask: 'D-pad ▲', mpFlask: 'D-pad ▼', move: 'left stick' };
const TCHG = { dash: '»', jump: '⤒', sword: 'the big button', interact: '✋', lock: 'auto', hpFlask: 'the red flask', mpFlask: 'the blue flask', move: 'the stick' };

export function createTutorial(G) {
  const T = { active: false, room: 0, got: new Set(), saved: null, R: null, barriers: [], exit: null, t: 0, cardTxt: '' };
  const card = document.createElement('div'); card.id = 'tut'; document.getElementById('hud').appendChild(card);

  /* ---------------- glyphs for the current device */
  const kbd = s => `<kbd>${s}</kbd>`;
  const k = what => { const I = G.input; if (I.pad) return kbd(PADG[what]); if (I.touch) return kbd(TCHG[what]); return kbd(what === 'sword' ? I.slotLabel(0) : what === 'move' ? 'W A S D' : keyLabel(I.binds[what])); };
  const sp = id => { const i = G.spellSlots.indexOf(id) + 1, I = G.input; if (i <= 0) return kbd('?');
    if (I.pad) { const g = Math.floor((i - 1) / GROUP); return kbd('LT + ' + PAD_FACE[(i - 1) % GROUP]) + (g !== I.group ? ` (group ${g + 1})` : ''); }
    if (I.touch) return kbd(SPELLS[id].name); return kbd(I.slotLabel(i)); };

  /* ---------------- the rooms */
  const ROOMS = [
    { title: 'Footing', hint: () => `Move with ${k('move')}. Dashes and jumps cost stamina (the green arc beside you, and the thin bar under your health): empty it and you must wait.`,
      steps: [
        { id: 'dash', need: 2, text: () => `A flame bar sweeps the room. Dash ${k('dash')} through it: while dashing you can't be hurt.` },
        { id: 'jump', need: 2, text: () => `The totem sends a shockwave along the ground. Jump ${k('jump')} over it.` },
      ],
      setup(R) {
        const c = R.room; R.barLen = c.r - 0.6; R.ang = 0;
        const bar = new THREE.Group(); bar.position.set(c.x, 0.5, c.z); G.level.scene.add(bar); R.bar = bar;
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, R.barLen), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(3) })); m.position.z = R.barLen / 2; bar.add(m);
        R.barL = G.fx.heldLight('#ff7a2a', 8, 7);
        const tot = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.6, 6), G.level.mat); tot.position.set(c.x, -2, c.z); tot.castShadow = true; G.level.scene.add(tot); R.tot = tot;
        R.hitCd = 0; R.pulse = 1.5; R.waveR = -1;
      },
      update(dt, R) {
        const P = G.P, c = R.room; R.hitCd -= dt;
        if (R.step === 0) {
          R.ang += dt * 1.15; R.bar.rotation.y = R.ang; const dx = Math.sin(R.ang), dz = Math.cos(R.ang);
          const m = R.barLen * 0.5; R.barL.set(c.x + dx * m, 1, c.z + dz * m);
          if (Math.random() < dt * 40) { const q = Math.random() * R.barLen; G.fx.P.fire(c.x + dx * q, 0.5, c.z + dz * q, 0.35, { n: 1 }); }
          const px = P.x - c.x, pz = P.z - c.z, along = Math.max(0, Math.min(R.barLen, px * dx + pz * dz)), d = Math.hypot(px - dx * along, pz - dz * along);
          if (d < 0.6 && G.pAbove() < 0.8 && R.hitCd <= 0) { R.hitCd = 0.7;
            if (P.dashT > 0 || P.inv > 0) { credit('dash'); G.num(P.x, 2.4, P.z, 'DODGED', { txt: true, col: '#ffe0a0' }); }
            else G.hurtPlayer(6, { x: c.x + dx * along, z: c.z + dz * along, kb: 7 }); }
        } else {
          if (R.bar.visible) { R.bar.visible = false; R.barL.release(0.3); }
          R.tot.position.y += (0.8 - R.tot.position.y) * Math.min(1, dt * 3);
          R.pulse -= dt; if (R.pulse <= 0) { R.pulse = 2.8; R.waveR = 0; R.waveHit = false; G.fx.ring(c.x, c.z, { r: 9, col: '#ffb070', k: 2.6, dur: 9 / 6.5, w: 0.05, ease: t => t }); G.fx.shake(0.12); sfx('slam', 60); }
          if (R.waveR >= 0) { R.waveR += dt * 6.5; const d = Math.hypot(P.x - c.x, P.z - c.z);
            if (!R.waveHit && Math.abs(d - R.waveR) < 0.45) { R.waveHit = true; if (G.pAbove() > 0.45) { credit('jump'); G.num(P.x, 2.4, P.z, 'JUMPED', { txt: true, col: '#ffe0a0' }); } else G.hurtPlayer(6, { x: c.x, z: c.z, kb: 5, ground: true }); }
            if (R.waveR > 9) R.waveR = -1; }
        }
      },
      done(R) { if (R.bar.visible) R.barL.release(0.3); },
    },
    { title: 'Blade', hint: () => `${k('lock')} locks on to a foe (again to let go).`,
      steps: [
        { id: 'combo', need: 1, text: () => `Tap ${k('sword')} three times in a row: a 3-hit combo. The third hit lands hardest.` },
        { id: 'heavy', need: 1, text: () => `Hold ${k('sword')}, then let go: a charged heavy. It hits poise hard.` },
        { id: 'stagger', need: 1, text: () => 'Break the dummy\'s poise (the gold bar under its health): it kneels, STAGGERED.' },
        { id: 'riposte', need: 1, text: () => `While it kneels, face it and press ${k('sword')}: a riposte, triple damage.` },
      ],
      setup(R) { R.dummy = foe('dummy', R.room, 0, 2.5); },
      ev(n, d, R) { if (n === 'sword') { if (d.combo === 3) credit('combo'); if (d.heavy) credit('heavy'); } if (n === 'stagger' && d.e === R.dummy) credit('stagger'); if (n === 'riposte') credit('riposte'); },
    },
    { title: 'Ward', hint: () => 'In the Proving Path your mana refills by itself until the last room. Ward is on F; you can move it to any quick-slot in the Grimoire.',
      steps: [
        { id: 'tome', need: 1, text: () => 'Take the spell tome.' },
        { id: 'perfect', need: 2, text: () => `Face the Sentinel and hold Ward ${sp('ward')} (5 mana). Raise it just as an orb arrives: a PERFECT WARD sends it back and pays your mana back.` },
        { id: 'red', need: 1, text: () => `A red orb ignores the Ward. Dash ${k('dash')} through it, or step aside.` },
      ],
      setup(R) { tome(R, ['ward'], 0, -1); },
      onStep(i, R) { if (i === 1) { R.sent = foe('sentinel', R.room, 0, R.room.r - 1.8); R.sent.script = ['orbSlow']; } if (i === 2) { R.sent.script = ['orbRed']; R.sent.si = 0; } },
      ev(n, d) { if (n === 'perfectWard' && d.shot) credit('perfect'); if (n === 'redDodged') credit('red'); },
      done(R) { if (R.sent) remove(R.sent); },
    },
    { title: 'Reading', hint: () => 'Watch the body: a raised arm or a drawn-back weapon means a blow is coming. A small glint marks the moment it lands.',
      steps: [
        { id: 'tome', need: 1, text: () => 'Take the spell tome.' },
        { id: 'n', need: 1, free: true, text: () => `A plain windup: dodge it ${k('dash')} as it swings, or perfect-Ward it.` },
        { id: 'gold', need: 1, free: true, text: () => `A gold glint and a rising hum: cast Spark ${sp('spark')} during the windup to interrupt it.` },
        { id: 'red', need: 1, free: true, text: () => 'A red flash: unblockable. Dodge it, or step out of its reach.' },
        { id: 'kill', need: 1, text: () => 'Now finish it. Strike after it misses, while it recovers.' },
      ],
      setup(R) { tome(R, ['spark'], 0, -1); },
      onStep(i, R) { if (i === 1) { R.tr = foe('trainee', R.room, 0, 3); R.tr.immortal = true; R.tr.script = ['tClaw', 'tLunge', 'tOver']; } if (i === 4) { R.tr.immortal = false; R.tr.script = null; } },
      ev(n, d, R) { if (!R.tr || d && d.e && d.e !== R.tr) return;
        if (n === 'foeMove' && !d.hit && d.near) credit(d.kind === 'red' ? 'red' : d.kind === 'n' ? 'n' : null);
        if (n === 'interrupt') credit('gold'); },
      update(dt, R) { if (R.tr && R.tr.dead && R.step === 4) credit('kill'); },
    },
    { title: 'Weaving', hint: () => 'In the Proving Path your mana refills by itself while you practise. Outside it, it won\'t.',
      steps: [
        { id: 'tome', need: 1, text: () => 'Take the spell tome.' },
        { id: 'thaw', need: 1, text: () => `Root a dummy with Frost Bind ${sp('frostbind')}, then hit it with Ember Bolt ${sp('emberbolt')}: THAW, a burst of fire damage.` },
        { id: 'circle', need: 1, text: () => `Hold Frost Bind ${sp('frostbind')} to aim a circle; let go over the three dummies. Root two at once.` },
        { id: 'charge', need: 1, text: () => `Hold Ember Bolt ${sp('emberbolt')} until the line fills, then let go: a full-charge bolt.` },
      ],
      setup(R) { tome(R, ['frostbind', 'emberbolt'], 0, -1);
        R.dums = [foe('dummy', R.room, -1.2, 3), foe('dummy', R.room, 1.2, 3), foe('dummy', R.room, 0, 4.6), foe('dummy', R.room, 4.5, 1)]; R.circleT = 0; },
      ev(n, d, R) { if (n === 'text' && d === 'THAW') credit('thaw');
        if (n === 'cast' && d.id === 'frostbind' && d.ctx.deliberate) { R.circleT = 1.2; R.pre = new Set(R.dums.filter(e => e.c.rooted > 0)); }
        if (n === 'cast' && d.id === 'emberbolt' && d.ctx.deliberate && (d.ctx.charge || 0) >= 0.95) credit('charge'); },
      update(dt, R) { if (R.circleT > 0) { R.circleT -= dt; if (R.dums.filter(e => e.c.rooted > 0 && !R.pre.has(e)).length >= 2) { R.circleT = 0; credit('circle'); } } },
      done(R) { for (const e of R.dums || []) remove(e); },
    },
    { title: 'Resources', hint: () => 'Mana is precious. It comes from sword hits, combos, perfect Wards, perfect dodges, the orbs fallen foes drop, and flasks. Rest at a shrine to refill everything.',
      steps: [
        { id: 'mana', need: 1, text: () => `Your mana is empty, and out of a fight it creeps back only to 30%. Hit the dummy with ${k('sword')} until you have 45 mana.` },
        { id: 'flask', need: 1, text: () => `Drink a mana flask ${k('mpFlask')}. It takes a moment and slows you: drink when it's safe.` },
        { id: 'husks', need: 1, text: () => 'A last test: two Husks.' },
      ],
      setup(R) { G.P.mana = 0; R.dummy = foe('dummy', R.room, 0, 1.5); },
      onStep(i, R) { if (i === 1) G.P.flask.mp = Math.max(1, G.P.flask.mp); if (i === 2) { remove(R.dummy); R.husks = [foe('husk', R.room, -2, R.room.r - 2.5, true), foe('husk', R.room, 2, R.room.r - 2.5, true)]; } },
      ev(n, d) { if (n === 'flask' && d.kind === 'mp') credit('flask'); },
      update(dt, R) { if (R.step === 0 && G.P.mana >= 45) credit('mana'); if (R.step === 2 && R.husks.every(e => e.dead)) credit('husks'); },
    },
  ];

  /* ---------------- helpers */
  const L = () => LAYOUTS.proving;
  function along(R, du, dv) {   // a point in the room: du across, dv toward the next room
    const c = R.room, n = G.level.rooms[R.i + 1], tx = n ? n.x - c.x : 0, tz = n ? n.z - c.z : 1, l = Math.hypot(tx, tz) || 1, fx = tx / l, fz = tz / l;
    return { x: c.x + fx * dv - fz * du, z: c.z + fz * dv + fx * du }; }
  function foe(type, room, du, dv, awake) {
    const R = T.R, p = along(R, du, dv), e = G.enemies.spawn(type, p.x, p.z, { yaw: Math.atan2(R.room.x - p.x, R.room.z - p.z), sleep: !awake && type === 'trainee' });
    if (type === 'dummy' || type === 'sentinel') { e.state = 'chase'; e.spawnT = 0; e.cd = 1.5; }
    return e; }
  function remove(e) { if (!e || e.dead) return; e.immortal = false; e.hp = 0; e.dead = true; e.state = 'dead'; e.t = 0; e.hitEl = 'light'; }
  function tome(R, ids, du, dv) {
    const p = along(R, du, dv), g = new THREE.Group(); g.position.set(p.x, 1.1, p.z); G.level.scene.add(g);
    const col = SPELLS[ids[0]].icon[0];
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.42), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.2) })); g.add(book);
    const L2 = G.fx.heldLight(col, 7, 6); L2.set(p.x, 1.4, p.z);
    R.tome = { g, x: p.x, z: p.z, ids, L: L2, t: 0 }; }
  function updTome(dt, R) {
    const t = R.tome; if (!t) return; t.t += dt; t.g.position.y = 1.1 + Math.sin(t.t * 2.4) * 0.15; t.g.rotation.y += dt * 1.5;
    if (Math.random() < dt * 14) G.fx.P.add({ x: t.x + (Math.random() - 0.5) * 0.6, y: 0.8, z: t.z + (Math.random() - 0.5) * 0.6, vy: 1.4, life: 0.9, size: 0.06, tile: 4, col: SPELLS[t.ids[0]].icon[0], k: 3 });
    if (Math.hypot(G.P.x - t.x, G.P.z - t.z) < 1.4) {
      for (const id of t.ids) T.got.add(id); applyLoadout();
      G.level.scene.remove(t.g); t.L.release(0.3); G.fx.pillar(t.x, t.z, { r: 1, h: 8, col: SPELLS[t.ids[0]].icon[0], k: 3, dur: 0.9 }); sfx('level');
      G.hud.banner('Spell learned', t.ids.map(id => SPELLS[id].name).join(' · ')); R.tome = null; credit('tome'); }
  }
  function applyLoadout() { G.spellSlots = Array(NSPELL).fill(null); for (const id of T.got) G.spellSlots[SLOT_OF[id]] = id; G.learned = new Set(T.got); G.hud.paintSlots(); }

  /* ---------------- progress */
  function credit(id) {
    const R = T.R; if (!R || !id) return; const D = ROOMS[R.i], i = D.steps.findIndex(s => s.id === id); if (i < 0 || R.cnt[i] >= D.steps[i].need) return;
    if (!(i === R.step || D.steps[i].free && D.steps.slice(0, i).every((s, j) => s.free || R.cnt[j] >= s.need))) return;
    R.cnt[i]++; if (R.cnt[i] >= D.steps[i].need) sfx('zap', 30);
    const next = D.steps.findIndex((s, j) => R.cnt[j] < s.need);
    if (next < 0) return finishRoom();
    if (next !== R.step) { R.step = next; D.onStep && D.onStep(next, R); }
  }
  function finishRoom() {
    const R = T.R, D = ROOMS[R.i]; D.done && D.done(R); R.finished = true;
    G.hud.toast('Lesson complete', D.title, '#ffd27a'); sfx('level'); openBarrier(R.i); T.room = R.i + 1; T.R = null;
  }
  function openBarrier(i) { const B = T.barriers[i]; if (!B || B.open) return; B.open = true; B.wall.remove(); G.fx.ring(B.x, B.z, { r: 4, col: '#ffd27a', k: 2.4, dur: 0.5 }); }
  function enterRoom(i) {
    const room = G.level.rooms[i], D = ROOMS[i]; if (!D) return;
    const R = T.R = { i, room, step: 0, cnt: D.steps.map(() => 0) }; D.setup && D.setup(R); D.onStep && D.onStep(0, R);
    G.hud.banner(D.title, `Lesson ${i + 1} of ${ROOMS.length}`);
  }

  /* ---------------- building the region (world.loadRegion calls G.onRegion) */
  function cleanup() { const R = T.R; if (!R) return; if (R.barL && R.bar && R.bar.visible) R.barL.release(0); if (R.tome) R.tome.L.release(0); T.R = null; }
  function build() {
    cleanup(); T.barriers = [];
    const Lp = L(), rooms = G.level.rooms;
    Lp.paths.forEach((p, i) => { const q = toWorld(...p.pts[0]), a = rooms[i], b = rooms[i + 1] || toWorld(...p.pts[p.pts.length - 1]);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z), open = i < T.room;
      const mw = mistWall(G.level.scene, q.x, q.z, yaw, '#ffcf7a', 7, 4); const wall = open ? { remove() {} } : G.level.addWall(q.x, q.z, yaw, 7.5);
      T.barriers.push({ x: q.x, z: q.z, ...mw, wall, open }); });
    const e = toWorld(...Lp.exit2); T.exit = { x: e.x, z: e.z };
    applyLoadout();
    if (T.room < ROOMS.length) { const r = rooms[T.room]; if (Math.hypot(G.P.x - r.x, G.P.z - r.z) < r.r) enterRoom(T.room); }
  }
  function start() { T.saved = { learned: new Set(G.learned), slots: G.spellSlots.slice() }; T.got = new Set(); T.room = 0; T.active = true; }
  function restore(all) {
    if (!T.saved) return; const learned = new Set(T.saved.learned); if (all) for (const id of Object.keys(SLOT_OF)) learned.add(id);
    G.learned = learned; G.spellSlots = T.saved.slots; if (all) for (const id of Object.keys(SLOT_OF)) if (!G.spellSlots.includes(id) && !G.spellSlots[SLOT_OF[id]]) G.spellSlots[SLOT_OF[id]] = id;
    G.saveSlots(); G.hud.paintSlots(); T.saved = null;
  }
  function finish() {
    cleanup(); T.active = false; restore(true); const S = G.save; S.tutorial = true; G.worldApi.save(); card.classList.remove('on');
    const back = S.started ? S.rest : null;
    G.worldApi.fade(() => { G.worldApi.loadRegion(back ? back.region : 'valley', back ? 'shrine:' + back.shrine : 'spawn');
      setTimeout(() => G.hud.toast('The Proving Path is behind you', back ? 'Back at your shrine.' : 'Light the shrine at the camp and rest there: it is where you level up.', '#ffd27a'), 900); });
  }
  G.onRegion = id => { if (id === 'proving') { if (!T.active) start(); build(); card.classList.add('on'); } else if (T.active) { cleanup(); T.active = false; restore(false); card.classList.remove('on'); } };
  G.ev = (n, d) => { if (!T.active || !T.R) return; const D = ROOMS[T.R.i]; D.ev && D.ev(n, d, T.R); };
  G.extraPrompt = () => T.active && T.room >= ROOMS.length && Math.hypot(G.P.x - T.exit.x, G.P.z - T.exit.z) < 3 ? { key: 'interact', text: 'Leave the Proving Path', act: finish } : null;

  function restartRoom() {
    const i = Math.min(T.room, ROOMS.length - 1), r = G.level.rooms[i];
    let at = 'spawn'; if (i > 0) { const p = G.level.rooms[i - 1], dx = r.x - p.x, dz = r.z - p.z, l = Math.hypot(dx, dz); at = { x: r.x - dx / l * (r.r - 1.6), z: r.z - dz / l * (r.r - 1.6) }; }
    G.worldApi.loadRegion('proving', at);
  }

  /* ---------------- per frame */
  function update(dt) {
    if (!T.active || G.worldApi.region !== 'proving') return;
    T.t += dt; for (const B of T.barriers) { B.mat.uniforms.uT.value = T.t; B.mat.uniforms.uA.value += ((B.open ? 0 : 1) - B.mat.uniforms.uA.value) * Math.min(1, dt * 2); }
    if (!T.R && T.room < ROOMS.length) { const r = G.level.rooms[T.room]; if (Math.hypot(G.P.x - r.x, G.P.z - r.z) < r.r - 0.8) enterRoom(T.room); }
    // practice mana: until the last room (which teaches scarcity) mana refills by itself, so a spell lesson never stalls
    if (T.room < ROOMS.length - 1 && !(G.P.action && G.P.action.spell)) G.P.mana = Math.min(G.P.maxMana, G.P.mana + dt * 30);
    const R = T.R; if (R) { updTome(dt, R); const D = ROOMS[R.i]; D.update && D.update(dt, R); }
    // the card
    let h;
    if (R) { const D = ROOMS[R.i]; h = `<h4>${R.i + 1} / ${ROOMS.length} · ${D.title}</h4><ul>` + D.steps.map((s, j) => { const ok = R.cnt[j] >= s.need, cur = j === R.step || s.free && !ok && R.step >= 0 && D.steps.slice(0, j).every((q, m) => q.free || R.cnt[m] >= q.need);
      return `<li class="${ok ? 'ok' : cur ? 'cur' : ''}">${s.text()}${s.need > 1 && !ok ? ` <b>${R.cnt[j]} / ${s.need}</b>` : ''}</li>`; }).filter((_, j) => j <= R.step || D.steps[j].free).join('') + `</ul><p>${D.hint()}</p>`; }
    else if (T.room >= ROOMS.length) h = `<h4>The Proving Path</h4><ul><li class="cur">Every lesson is done. Walk through the last gate and press ${k('interact')} to leave.</li></ul>`;
    else h = `<h4>The Proving Path</h4><ul><li class="cur">The barrier is open. Go on to the next room.</li></ul>`;
    if (h !== T.cardTxt) { T.cardTxt = h; card.innerHTML = h; }
  }

  const api = { T, update, restartRoom, finish, get active() { return T.active; }, get saved() { return T.saved; }, get room() { return T.room; }, credit, ROOMS,
    begin() { T.active = false; T.room = 0; } };   // (re)start from the first room on the next load
  G.tut = api; return api;
}
