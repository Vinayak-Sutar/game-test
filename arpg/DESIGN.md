# Riftwalk: design

A methodical, souls-like spellcasting ARPG in an isometric view. The look and VFX follow Last Epoch; the fights follow
Elden Ring; spells combine the way they do in Avowed. You win by reading an enemy, setting it up, and cashing in.
Spamming spells loses.

This is the working design. **Milestone 1 ("The Duel") is built**: the full combat foundation, so the feel of the
three spells, the combos, poise, the Ward and stamina can be playtested against the reshaped enemies in the current
valley. Milestones 2 and 3 are below.

### Pillars
1. **Every action is a commitment.** Spells and sword swings have windups and recovery. Only a dash (stamina) gets you out, so a cast at the wrong moment gets punished.
2. **Read, then answer.** Enemies telegraph, and each threat has a specific answer in your kit:
   - **gold glow** = interruptible windup (Spark it);
   - **red flare** = unblockable (dodge or jump);
   - **projectile** = Ward or dodge;
   - **floor ring** = jump or leave it.
3. **Set up, then cash in.** Raw spell damage is modest; combos do the real damage. The order is **Control → Setup → Payoff**. Example: Bind a foe, then burst it.
4. **Resources make you weave.** Mana doesn't come back on its own during a fight; sword hits and combos refill it. Stamina gates dodging, swinging and warding. Flasks are few.
5. **Fewer, smarter enemies.** Hand-placed groups, each with a moveset, poise, weaknesses and a reason to use a particular tool.

### Player kit (keyboard and mouse; touch mirrors it)

| Input | Action |
|---|---|
| WASD | move |
| **LMB** | sword: a 3-hit light combo; **hold for a charged heavy** (big poise damage). Hits refill mana. **Riposte:** LMB on a staggered foe in front of you does a critical strike (×3). |
| **RMB, 1, 2, 3** | 4 spell quick-slots |
| **Shift** | dash along WASD: i-frames; costs stamina |
| **Space** | jump: clears floor shockwaves |
| **F** | **Ward** (off-hand seal). Tap for a 0.25 s perfect window: projectiles fly back to the shooter and melee attackers take big poise damage. Hold to keep a barrier: a real shield (blocks all damage from the front at a stamina cost of 10 + 0.6 × damage; it breaks at 0). |
| **Middle mouse / E** | hard lock-on (souls-style); press again or kill the target to release |
| **Q / R** | health flask / mana flask |
| **Tab** (Milestone 2) | grimoire wheel: every learned spell, with time slowed to 30% (not paused, to keep the tension). Click to cast; press a slot key to equip. |

### Resources

| Resource | Size | How it works |
|---|---|---|
| **Health** | 200 | No regeneration; flasks only. Ordinary hits take 8–15% of your health. |
| **Mana** | 100 | **No regeneration in combat**, slow regeneration after 5 s out of combat. Refilled by sword hits (+6 light, +14 heavy), by combos (+10) and by the mana flask (+60). |
| **Stamina** | 100 | Recovers 40/s after a 0.5 s pause. Costs: dash 25, light swing 12, heavy 28, spell cast 8, ward 10/s plus 10 + 0.6 × damage per blocked hit. At 0 you're **exhausted** for 1 s: no dash. |
| **Flasks** | 3 health + 2 mana | Refilled at shrines (Milestone 2, where you choose the split). |

### Casting (Avowed-style: tap is quick, hold is deliberate)
- **Tap (< 0.18 s), soft lock.** The cast goes to the hard-locked target, or else the enemy nearest the cursor (within 3 m of it), or else the cursor point. Bolts home slightly; ground spells land at the target's feet.
- **Hold, aim.** The spell's shape shows on the ground: a circle, a line or a cone, clamped to the spell's range. You move at 50% while aiming. Release to cast; dash or LMB cancels for free. Some spells **charge** while held.
- **Windup, then recovery.** Each spell has a cast time (0.15–0.6 s) shown by a seal glow and pose, then a short recovery. A heavy enemy hit during the windup **interrupts** the cast and refunds half its mana. Melee enemies are drawn to punish anyone casting within 5 m of them.

### Statuses and combos
**Build-up meters** (Elden Ring-style): each elemental hit fills a meter on the enemy, shown on its target frame. At 100 it triggers:

| Element | Status | Effect |
|---|---|---|
| Fire | **Burning** | 6 s of damage over time |
| Frost | **Frostbite** | 40% slower, takes +20% damage |
| Storm | **Charged** | 8 s; the next hit from something else discharges it |
| — | **Rooted** | Applied directly by Frost Bind. The target can't move (it can still swing at anyone in reach) and counts as frost-afflicted. |

**Combos** use up the state that triggered them. Each pops a name over the enemy with its own VFX and sound, and refunds 10 mana:

| Combo | Trigger | Effect |
|---|---|---|
| **Thaw** | fire hit on Rooted or Frostbitten | ×2.5 damage burst, 50 poise damage, ends the root |
| **Flashfire** | storm hit on Burning | 3 m explosion that spreads 60 fire build-up to others |
| **Discharge** | sword hit on Charged | 0.8 s stun, plus 15 extra mana |
| **Shatter** | heavy sword hit on Rooted or Frostbitten | instantly breaks poise, so a riposte opens |

### Poise and stagger
- Enemies have **poise**: Husk 30, Shieldbearer 70, Brute 140, boss 450. It recovers after 2 s without damage.
- Poise damage per hit:

  | Light | Heavy | Spark | Spark on a gold windup | Charged Ember | Thaw |
  |---|---|---|---|---|---|
  | 10 | 35 | 20 | ×3, interrupts at once | 30 | 50 |

- **Poise broken = staggered** for 2.5 s: the enemy kneels and a riposte marker appears. A riposte deals ×3 damage, with a camera punch and hitstop. This is the big reward moment.

### Starting spells (3), one per role

| Spell | Role | Tap | Hold | Numbers |
|---|---|---|---|---|
| **Frost Bind** | Control | Ice grips the target's feet: **Rooted** 2.5 s | Place a 2 m circle; after a 0.4 s warning, everyone inside is Rooted | Cost 22, cooldown 7 s, cast 0.35 s, range 10 m, +40 frost build-up |
| **Ember Bolt** | Payoff | Fast homing bolt, 22 damage | **Charge** up to 1 s, then aim a line: a straight, non-homing bolt with 60 damage, a 2 m burst and 30 poise | Cost 10 (charged 18), cast 0.25 s, +35 fire build-up (charged 70) |
| **Spark** | Answer | Near-instant zap, range 6 m. On a **gold-glowing windup it interrupts and staggers.** | Tap only, because speed is the point | Cost 8, cast 0.12 s, +45 storm build-up |

**Unlock pool** (Milestone 2: a choice of 2 at shrines, bosses and spell altars):
- **Stone Ward+:** a reflect upgrade for Ward.
- **Blink:** short teleport that leaves a decoy.
- **Gust:** pushes enemies away, or off ledges.
- **Frost Lance:** pierces in a line.
- **Ember Trap:** a rune that triggers when an enemy steps on it.
- **Venom Dart:** poison build-up.
- **Mend:** heal over 1 s of casting.
- **Lure:** draws enemies to a spot.

**Late unlocks:** the existing AoE spells (Fireball, Meteor, Glacier, Chain Lightning, Singularity, Smite, Cyclone, Flame Rush, Teleport, Frost Nova, Static Orb). They're rebalanced as expensive finishers with long cooldowns, so they cash in setups rather than replace them. Their code stays in `skills.js`.

### Enemies (souls-like; weaknesses are discovered by hitting)
The target frame shows an enemy's weakness and resistance icons once you've hit it with that element.

| Enemy | Moveset | What it asks of you | Weak / strong |
|---|---|---|---|
| **Husk** | 2-hit string, then a lunge (**gold**) | fundamentals: Spark the lunge, riposte | weak to fire |
| **Shieldbearer** (new) | Blocks spells and sword hits from the front; shield bash (**gold**); overhead slam (**red**) | Bind it and walk round, use a heavy to break its guard, or Spark the shield (conducts: stagger) | weak to storm, strong vs fire from the front |
| **Brute** | Big sweep (**gold**), ground slam with a shockwave (jump it), grab (**red**) | Read and answer; Bind holds it only 1.2 s | weak to frost, resists fire |
| **Hollow Wisp** | Ranged orbs, reflectable with a Ward perfect; flees melee | Close the gap or Ward its orbs back; Bind can't hold it (it floats) | weak to storm |
| **Skitter pack** | Fast, fragile, comes in groups | Flashfire spreads through the pack | weak to fire |
| **Ruin Colossus** (Milestone 3 rework) | Poise windows, phases, reads your habits (bossbrain-style) | Everything | varies by phase |

### World loop (Milestone 2)
- **Shrines** heal you, refill flasks (you set the split), let you level up and swap spells, and **respawn the enemies**.
- **Death** drops your currency where you fell. Reach the spot to recover it; die again first and it's lost.
- **Levelling** at shrines, spending currency on:

  | Attribute | Raises |
  |---|---|
  | Vigor | health |
  | Mind | mana |
  | Endurance | stamina |
  | Attunement | status build-up and combo power |
  | Strength | sword damage and poise damage |

- **The valley** becomes hand-placed encounters (no waves). There's a shrine at the camp and one before the arena, plus shortcuts and optional spell altars.

### Milestone 3+
- Colossus rework with poise windows and habit-reading.
- Environment combos: oil puddles ignite (Fire), shallow water conducts (Storm) and freezes into a slow patch (Frost), braziers.
- More enemies; gear.

---

## Milestone 1 ("The Duel"): what's built

- **Rules** (`src/game/combat.js`, pure, unit-tested in `tests/arpg-combat.test.js`): build-up and statuses, the four
  combos, poise and stagger, riposte, weaknesses and resistances, the Shieldbearer's front guard, Spark interrupts,
  stamina, the Ward, interrupt refunds.
- **Player** (`src/game/player.js`): stamina; a 3-hit light combo and a charged heavy; riposte; Ward (perfect window,
  held barrier, guard break); health and mana flasks; mana only from hits and combos in a fight; the casting pipeline
  (tap = soft lock, hold = aim and charge, windup, interrupt with half refund, input buffering); dash and jump.
- **Spells** (`src/game/spells.js`): Frost Bind, Ember Bolt, Spark. Reticles and the lock-on marker in `src/vfx/reticle.js`.
- **Enemies** (`src/game/enemies.js`): Husk, Skitter, Shieldbearer (new), Brute, Hollow Wisp and the Colossus, each
  with its moveset, gold / red windups, poise, stagger and weaknesses. Wisp orbs reflect off a perfect Ward.
- **World**: hand-placed sleeping packs (no waves). Clearing a room sets your rest point and refills the flasks.
  Dying resets every living enemy.
- **HUD**: stamina, sword and four spell quick-slots, flasks, the target frame (health, poise, build-up, statuses,
  weaknesses found), combo pops, RIPOSTE markers, the Grimoire (the old AoE skills are listed as not yet found).

Not in Milestone 1: shrines, death currency, levelling choices, the Tab spell wheel, unlocks, the Colossus rework.

---

## Milestone 2, part A: what's built

- **Ward is a spell** (`spells.js`, `guard: true`): put it on any slot and hold that slot. Raising it costs 5 mana; a
  perfect Ward refunds that and adds 8.

## Milestone 3, push D: body parts, three beasts, the Far Reaches

- **Parts** (`bosses/parts.js`, pure, tested). A boss def lists `parts: [{ id, label, node, r, dmgK, poise, hp,
  ownerPoise, ripostable, exposed(e) }]`. `enemies.js` adds a proxy target per part:
  - the proxy follows the model node named in `model().parts`;
  - it is hidden (untargetable) while `exposed()` is false;
  - a hit on it goes to the boss's health (× `dmgK`, poise × `ownerPoise`) and wears down the part's own poise or
    health;
  - a break calls `def.onPartBreak(e, id, 'poise' | 'sever')`;
  - one swing or blast hits a boss once, however many of its parts it touches.

  Related flags:
  - `untargetable` bosses are hit only through their parts;
  - `anchor` bosses are never pushed or moved;
  - a move with `needs: <part>` stops being chosen once that part is severed.
- **Lake arenas** (`level.js`): `layout.lake { u, v, r }` sinks the ground outside the walkable area and lays a water
  sheet over it.
- **Region 2**: `reaches`. A beaten Colossus arena opens an "onward" mist to it (`layout.onward`). `BOSSES[].from` says
  which region's gate leads in, so leaving an arena returns you there.
- **Bosses**: Threefold Hound (`hound.js`), Blade-Jaw Wolf (`bladewolf.js`), Drowned Titan (`titan.js`). Details are
  in the README.
- **Glare pass**: falling rocks, slam rings and long ground waves are dimmer, and a wave ring keeps a thin absolute
  width.

## Balance panel (tuning)

`game/tuning.js` (pure, tested) holds the multipliers. They are saved in `localStorage 'rw.tune'`, apart from the
save game. The hooks:
- `world.applyStats`: max health, mana and stamina; sword, spell and poise multipliers; the flask pool;
- `combat.js` stamina: `costK` and `regenK` on the stamina object;
- `player.js`: flask healing; `hurtPlayer` scales a hit by damage taken × boss or enemy damage (by the source);
- `enemies.js` `spawn`: enemy and boss health (training foes are left alone).

Changing a value keeps your bars' fill, gives you any flasks gained, and rescales living foes' health. Body-part
sever thresholds are not scaled.

## Reading attacks (after push G): no ground markers

Attacks read from the body, in the Lies of P style. Nothing is painted on the ground. The playtest feedback was
that the old red / gold / orange zones felt like indicators.
- `tele()` still builds every attack's hit shape (used by `inShape`), but by default it draws nothing.
  `localStorage 'rw.zones' = '1'` brings the old shapes back for testing.
- **Normal foes** have a pose per move (`MOVES[id].pose`): `{ w, s }`, wind-up and strike values for
  `[arm0 x, arm0 z, arm1 x, arm1 z, lean, twist, crouch]`.
  - The foe eases into the wind-up, faster toward its end, then holds there; it snaps into the strike, then eases
    back.
  - `holdR` adds a random hold (husk lunge, soldier held thrust, brute slam and sweep, shield overhead).
  - The foe stops turning 0.2 s before the hit.
- **Cues kept:**
  - a small glint 0.2 s before a hit (white, gold, or red);
  - the gold wind-up hum;
  - a short red flash as an unblockable attack starts, and again as it lands;
  - the swing trail at the hit.
- **Area attacks** use in-world cues (`o.cue`):
  - `shadow`: boss leaps onto you, thrown or falling rocks;
  - `embers`: the Colossus's quake;
  - `glyph`: the Witch's cells, the Paladin's and Sovereign's strikes;
  - `water`: the Titan's flood.

  The Colossus's beam shows only its core charging.
- **Bosses** already animate wind-ups from their pose tables. Their quickest single blows now take at least
  0.36 s (punishes) or 0.4 s.

## Milestone 4, push G: real heights and the castle's outer part

- **Heights** are kept everywhere, but old regions are unchanged: their level reports `groundAt = 0`, nothing solid
  above the floor, and clear sight. So every height rule reduces to the old flat behaviour.
  - `P.y` and `e.y` are world heights. `G.pAbove()` is the height above the floor (jumps, ground waves, hazards).
  - Effects take `y` as a height above the floor under them (`fx.setGround`). World-space sources (shots, hands,
    the blade tip) pass `abs: true` or subtract the floor.
- **The castle grid** (`castlegrid.js`, 1.5 m cells):
  - you step up at most 0.55 m;
  - a drop over 0.6 m is a ledge: the player walks off it, foes never do;
  - stairs are smooth ramps (the mesh shows steps), so foot IK looks right;
  - sight is sampled every 0.5 m; walls block it, and parapets block only their lower half, so archers lean over;
  - one floor per cell (no bridges over walkways), which keeps the floor height single-valued.
- **Same floor** (`SAME = 1.7 m`):
  - blows, waves and separation apply only on one floor;
  - melee foes facing you from another floor hold their attacks;
  - shots and bolts fly in 3D, aimed at the chest.
- **Falls**: a drop over 4 m deals `(drop − 4) × 14 + 10` and a short stun. Below −12 m you die ("FELL").
- **The camera** follows the floor you stand on, not your jumps. The aim plane sits at that floor.
- **Lock-on and Spark** need line of sight.
- **The wall cut-out** (`render/xray.js`): it dithers away whatever stands between the camera and the knight, in
  castles only. Walls are also built low where a floor lies just behind them from the camera.
- **Castle things**:
  - portcullises (`doors`), which block bodies and sight;
  - winches (`levers`), whose opened gates are saved in `S.flags` as `region:door:id`;
  - barred gates ("from the other side");
  - drop-down ambushes, which spring once per rest, with foes leaping from a ledge (`spawn` `drop`);
  - roads between regions (`links`).

  The prompt shown is the nearest one.
- **The High Bastion, outer part** (`castlemap.js`). The loop is the first shortcut:
  1. The approach, with the main gate shut and archers above it.
  2. The moat bank, then the breach down into the flooded cistern (the ambush).
  3. The barracks: corners, a shieldbearer with an archer behind it in the west corridor.
  4. The gate court and its winch, which opens the main gate.
- **New foes**:
  - The **Soldier** has a two-cut string, then sometimes a held gold thrust (it punishes an early roll), and a gold
    lunge from range.
  - The **Archer** keeps 11 m away. It fires an aimed arrow and a volley, and moves to find a line of sight. It
    wakes at 16 m.

## Milestone 3, push F: the Ash Ascetic and the Storm Sovereign

- **Engine**: `maxPhase` on a move limits it to early phases (the mounted moves); tested.
- **Parts**: `swordOk(owner)` makes a part unreachable by the sword until it returns true (the rider, until the
  elephant kneels). Spells and reflected bolts always reach it; the sword shows "OUT OF REACH".
- **Ash cloud**: `G.ashT` (seconds) closes the view to a circle around the knight (`#ash`, a radial-gradient
  overlay drawn by the HUD). It is cleared on every region load.
- **The Ascetic** (`ascetic.js`):
  - summons up to three wraiths (husks), which fall with him;
  - the Pyre Ring is a shrinking fire circle around the arena's centre that burns you if you are outside it;
  - Smoke Step hides his model and makes him untargetable, then he reappears behind you.
- **The Sovereign** (`sovereign.js`): one entity, untargetable while mounted.
  - The forelegs and the rider are parts. Breaking a foreleg's poise makes the elephant kneel: a 5 s stagger, the
    rider lowered and within sword reach.
  - Phase 2 is the dismount: the elephant model is detached to the scene and walks off. The boss becomes the rider:
    targetable, with a smaller radius and the foot moveset.
- **Keeping the knight visible** (a playtest found him lost in the Ascetic fight):
  - a faint warm ring under him that strengthens when two or more foes are close;
  - the x-ray outline (`knight.setSilhouette`) is now on, so he shows through anything in front of him;
  - small foes glint smaller and dimmer than bosses and elites;
  - the drum's rings and the Ascetic's smoke are dimmer, and the ash circle is wider.
- **Region 2**: a last stretch past the Vanara gate (the Burning Steps, the High Plateau) with two shrines and two
  gates.

## Milestone 3, push E: three warriors, souls-style bars

- **Vitals** (reworked for a top-down view; first tried as Elden Ring-style bars at the top left):
  - Health (left) and mana (right, mirrored) sit on the skill bar, either side of the level, with a thin stamina bar
    under health. The eyes are already at the skill bar for cooldowns, and it is the convention of isometric ARPGs.
  - Stamina is also an arc beside the knight while it is being spent, since it is the gauge you check every second
    of a fight. It fades a moment after it refills, and flashes red when you are exhausted.
  - The arc has a thick dark backing and bright green, because players of an isometric souls-like (No Rest for the
    Wicked) found its small near-character ring got lost in fog and busy ground.
  - A pale chunk shows what you just lost, holds for about 0.5 s, then drains. Health glows red below 30%.
- **Shared boss kit** (`bosses/kit.js`):
  - `posed()` animates joints between windup and strike poses;
  - `echo()` is an afterimage: a red ghost that replays a cut 0.4 s later, telegraphed;
  - `lob()` throws an object in an arc onto a target circle.
- **Runtime**: a hit with `aoe: true` is an area blast, so the Ward can't stop it.
- **Bosses**: Oathbound Paladin (`paladin.js`), Crimson Ronin (`ronin.js`), Vanara Champion (`vanara.js`).
  - The Ronin's Counter Stance uses `def.onHit` to parry sword strokes and start its counter move. A Spark still
    breaks the stance.
  - The Vanara's phase 2 grows `e.scale`, and its moves scale their reach with it (`make`).
- **Region 2**: a second stretch past the Titan gate (the Ridge, the Sunken Temple, the Grove), with three shrines
  and gates for the Paladin, the Ronin and the Vanara.

## After Milestone 2: shield, flinch, mana sources

- **Ward is a real shield** (`combat.js` `wardHit`, `blockCost`). A blocked hit costs stamina, never health. A broken
  guard still stops the blow, but leaves you reeling for 0.9 s. These go through it: red attacks, ground waves, and
  anything without an attacker (burning ground, falling rocks, glyphs, the tutorial's flame bar).
- **Making the perfect Ward reliable**:
  - the window is 0.25 s;
  - the perfect cone is wider (230°) than the block cone (180°);
  - a raised Ward turns to the foe winding up (or the lock-on target);
  - it can cut into a sword swing's recovery or a heavy's charge;
  - every enemy and boss blow shows a glint on the weapon 0.2 s before it lands (white / gold / red).
- **Flinch** (`enemies.js` `flinch`): a clean hit makes a small foe reel (0.38 s, or 0.62 s for a heavy), which
  cancels a normal windup.
  - Exceptions: bosses, still foes, elites hit by a light attack, red windups, and gold windups unless hit by a heavy.
  - After three reels within 2.5 s, the next hit is shrugged off: 1.4 s of armour, and it answers at once.
- **Attack turns**: at most two melee foes (and two casters) wind up at once. The others hang back, circle and wait.
- **Mana sources**:
  - a perfect dodge (once per dash, +6 mana, +15 stamina);
  - a perfect Ward (+8 and +10 stamina);
  - mana orbs from 80% of fallen foes (`stats.js` `manaDrop`; `pickups.js`), which fly to you when you're near
    unless your mana is full.
- **12 quick-slots in 3 groups of 4.**
  - Keyboard: 1 2 3 F, Q E R 4, Z X C and RMB (Ward on F by default); all keys can be remapped (`input.js`, saved as `rw_keys_v2`).
  - Controller: hold LT and press a face button to cast the current group; the D-pad switches group.
  - Touch: the four buttons follow the current group.
- **Stricter mana** (`stats.js`):
  - out-of-combat regen stops at 30%;
  - flask +40 over a 1.1 s drink, during which you crawl;
  - a pool of 4 flasks split at shrines;
  - sword +3 / +8 / +12 (light / heavy / riposte);
  - combos +5, Discharge +10;
  - spell costs raised.
- **Shrines, Shards and the save** (`world.js`, `menus.js`): resting, levelling five attributes, the flask split,
  travel, Trials, the death drop, and the save `rw_save_v1`.
- **Regions**: `level.js` builds from a layout (`layouts.js`) and disposes it when you leave. Mist gates lead into
  boss arenas.

## Milestone 2, part B: the tutorial

- **The Proving Path** (`tutorial.js`, layout `proving`): six rooms behind rune barriers, with the lessons listed in
  the README. Spells come from tomes along the way. The tutorial uses its own loadout and restores yours (plus the
  four spells) when you leave.
- **Training foes** (`enemies.js`):

  | Foe | Behaviour |
  |---|---|
  | Training Dummy | never attacks; immortal, so its health refills |
  | Sentinel | a stone that throws slow orbs, or red ones |
  | Trainee | slow attacks in a fixed order: normal, gold, red |

  Any foe can take a fixed move order (`script`) and can be made immortal.
- **Events**: `G.ev(name, data)` is how the game reports what happened. The tutorial is the first listener; the
  bosses' reads will use the same hook. Events come from:
  - the player: `sword`, `riposte`, `perfectWard`, `cast`, `flask`;
  - enemies: `stagger`, `interrupt`, `foeMove`, `redDodged`;
  - text pops: `text`.

## Milestone 2, part C: the bosses

- **Engine** (`bosses/engine.js`, pure): a move is data, as described at the top of the file. The engine provides:
  - `timeline()`: hit times, with a random hold for delayed strikes;
  - `tracking()`: the boss stops turning `lockAt` seconds before each hit;
  - `select()`: picks by range, phase and cooldown; reads win when their condition holds, and the flask / cast reads
    share a 7 s cooldown;
  - `follow()`: strings branch on distance, phase and chance;
  - `phaseOf()`: phase 2 at 55%.
- **Runtime** (`bosses/runtime.js`):
  - runs the timelines and draws a telegraph for each hit;
  - handles lunges and leaps, ground waves (jump them) and burning ground;
  - plays the phase-2 transition;
  - drops the current move at once when the boss is interrupted, stunned or staggered.
- **Bosses**: Gatekeeper, Lantern Witch, Ravager and Ruin Colossus. The moves and teaching goals are in the README.
  Each has its own arena (`arena_*` layouts) behind a valley gate.
- **Boss bar**: a tick at 55% and "II" in phase 2. The Colossus's poise bar shows its weaker leg.

