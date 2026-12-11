# Riftwalk (working title) — isometric ARPG prototype

A methodical, souls-like spellcasting ARPG in an isometric view: Last Epoch's look, Elden Ring's fights, spells that
combine as in Avowed. Read the enemy, set it up, cash in. The design is in [DESIGN.md](DESIGN.md). Built with the same
Knight and the same faceted art kit as **The Game** (`../pebble-knight`). Everything is made in code; the only file asset is the
Knight's base body (`assets/human/`, CC0, see `CREDITS.md`).

## Run it

Live: https://vinayak-sutar.github.io/game-test/arpg/ (it lives in the same repo as The Game, in `arpg/`).

Locally, ES modules and the body mesh need to be served over http:

```
node arpg/tools/serve.mjs
```

Then open http://localhost:8080. Any static server works (for example `npx serve` or `python -m http.server`).
`node tools/stamp.mjs` (run before every commit) also versions this game's modules and writes `arpg/version.json`. The game compares that with its own build on launch and whenever the tab comes back. On the title screen it reloads into a newer build by itself; mid-run it shows a "Refresh now" banner. **Force refresh** (title screen) and **Refresh** (top-right) clear the caches and reload, skipping the browser cache.

If you have made a character in The Game on the same browser and site, Riftwalk dresses the Knight as that character.
It reads the same saved roster. It always gives the Knight a sword in the right hand and an Ember Seal in the left.

## Controls

Every key can be changed in **Keys** (title screen, or the button at the top right).

| | Mouse + keyboard | Controller | Touch |
|---|---|---|---|
| Move | W A S D | left stick | left stick |
| Sword | LMB: tap for a 3-hit light combo; hold to charge a heavy (big poise damage). On a staggered foe in front of you: **riposte** (×3). Hits refill a little mana. | RB | big button |
| Spells | 12 quick-slots: **1 2 3 F**, **Q E R 4**, **Z X C RMB**. **Tap**: cast at your target (the locked foe, else the foe nearest the cursor, else the cursor). **Hold**: the spell's shape shows on the ground; release to cast there. | hold **LT**, then A / B / X / Y casts the current group of 4; D-pad ◀ ▶ switches group; the right stick aims a held cast | four spell buttons follow the current group; ⟳ switches group |
| Ward | **F** by default (the fourth slot of group 1, so LT + Y on a controller): hold it to raise the seal (5 mana). It works like a real shield: a blocked blow costs stamina (more for bigger blows), never health; if the stamina runs out your guard breaks and you reel. It turns by itself to face the foe that's attacking (or your lock-on target), and you can raise it in a sword swing's recovery. Raised up to 0.25 s before a blow lands (**perfect**; watch for the glint on the weapon): no cost, the attacker's poise takes a big hit, projectiles fly back, and you get the 5 mana back plus 8 and some stamina. Red-flare attacks, ground waves and area hazards (burning ground, falling rocks, glyphs) go straight through. | its face button | its spell button |
| Lock on | Tab or middle mouse (again to release) | R3 | automatic soft lock |
| Dash | Shift: along WASD; brief invulnerability; 25 stamina; cancels a cast (half its mana back) | B | » |
| Jump | Space: clears ground shockwaves | A | ⤒ |
| Flasks | V health, B mana. A drink takes 1.1 s and you crawl while drinking. | D-pad ▲ ▼ | red / blue buttons |
| Interact | G: rest at a shrine, pass a mist gate | X | ✋ |
| Grimoire | K, or click a spell slot | View | Grimoire button |
| Zoom | mouse wheel | — | — |

## Balance panel

**Balance** (top bar) changes the numbers so you can feel out an encounter with a different balance. It pauses the
game while open, and changes apply at once.
- **You**: max health, damage taken, sword and spell damage, poise damage (how fast foes stagger), max stamina,
  stamina recovery and costs, max mana, flask healing, the number of flasks.
- **Enemies** and **Bosses**: health and damage, set separately.

Values are kept on this device, also for a new game. The button stays lit while anything is off normal.
**All to normal** resets everything.

## Shrines, Shards and death

- **Shrines** are rest points. Press G at one to light it, then rest: health, mana and flasks come back, every
  ordinary enemy returns, it becomes your respawn point, and the game saves (in this browser).
- The shrine menu has four tabs:
  - **Level up**: spend Shards on Vigor (health), Mind (mana), Endurance (stamina), Strength (sword and poise damage)
    or Attunement (spell damage and build-up). Each level costs more than the last, and gains shrink past 30 in one
    attribute.
  - **Flasks**: split 4 flasks between health (45% each) and mana (+40 each).
  - **Travel**: go to any shrine you have lit.
  - **Trials**: fight any boss. A trial costs nothing.
- **Shards** come from kills. When you die they stay where you fell (in a boss arena: at its gate). Walk over the green
  mark to take them back; die before you do and they are gone.
- **Mana is scarce.** Out of a fight it creeps back only to 30%. Beyond that it comes from sword hits, combos, perfect
  Wards (+8), perfect dodges (+6: dash through a blow that would have hit you), mana orbs (80% of fallen foes drop one:
  8 from a Husk, up to 25 from a Brute; walk near it and it flies to you) and mana flasks.

## How a fight works

- **Stamina** (green bar over the quick-slots) pays for dashes, swings, casts, jumps and the Ward. It comes back after
  a short pause. At zero you're exhausted for a second.
- **Mana does not come back by itself while foes are near.** Sword hits (+6, heavy +14), ripostes (+20) and combos
  (+10) refill it, and so does the mana flask. Out of a fight it slowly returns.
- **Every cast has a windup.** A hit during it interrupts the cast and refunds half the mana. Melee foes come for you
  faster while you cast near them.
- **Attacks are read from the body**, not the ground: a raised arm, a twisted torso, a weapon drawn back. Some
  attacks hold at the top for a random moment, and a foe stops turning just before its blow lands, so a late step
  aside works.
  - A small glint on the weapon marks the moment of the hit: white for a normal attack.
  - A **gold** glint and a rising hum: Spark interrupts it.
  - A **red** flash: unblockable, so dodge or jump.
- **Area attacks warn in the world:** a shadow grows where something will fall or land, cracks glow and embers rise
  where the ground will erupt, a faint rune ring turns under a spell.
- **Poise:** every hit wears it down (the thin gold bar under a health bar). When it breaks, the foe is **staggered**
  for 2.5 s: kneeling, marked RIPOSTE.
- **Build-up and statuses:** fire, frost and storm hits fill meters on the target frame. Full: **Burning** (damage over
  time), **Frostbite** (slow, +20% damage taken), **Charged** (the next hit from something else discharges it).
- **Combos** (each refunds 10 mana):

  | Combo | Trigger | Effect |
  |---|---|---|
  | Thaw | fire on a Rooted or Frostbitten foe | ×2.5 damage, 50 poise, ends the root |
  | Flashfire | storm on a Burning foe | an explosion that spreads fire build-up |
  | Discharge | sword on a Charged foe | a short stun, +15 mana |
  | Shatter | heavy sword on a Rooted or Frostbitten foe | breaks poise at once |

- **Weaknesses** show on the target frame once you've hit a foe with that element.

## Spells (3 to start)

| Spell | Role | Tap | Hold |
|---|---|---|---|
| Frost Bind | Control | ice grips the target's feet: Rooted 2.5 s (can't walk or turn) | place a 2 m circle; after a short warning everything inside is Rooted |
| Ember Bolt | Payoff | a quick bolt that curves into the target | charge up to 1 s, aim a line, release a heavy straight bolt that bursts |
| Spark | Answer | a near-instant zap; on a gold windup it interrupts and breaks poise (×3) | (tap only) |

The old AoE skills (Fireball, Meteor, Glacier, Chain Lightning and the rest) are listed in the Grimoire as not yet
found. They come back later as expensive finishers.

## Enemies

| Enemy | Moves | Answer | Weak / resists |
|---|---|---|---|
| Husk | 2-hit claws, gold lunge | Spark the lunge, riposte | weak to fire |
| Skitter | fast bites, in packs | Flashfire spreads through them | weak to fire |
| Shieldbearer | blocks everything from the front; gold shield bash; red overhead | Bind it and walk round, break its guard with a heavy, or Spark it (lightning goes through the shield) | weak to storm |
| Brute | gold sweep, slam with a shockwave (jump it), red grab | read and answer; Bind holds it only half as long | weak to frost, resists fire |
| Hollow Wisp | three orbs, blinks away from melee | close in, or perfect-Ward the orbs back | weak to storm; can't be Rooted |
| Bastion Soldier | two quick cuts, then sometimes a held gold thrust; a gold lunge from range | don't roll the third early: it waits for you | weak to light |
| Bastion Archer | an aimed arrow and a three-arrow volley; keeps its distance, posted on walls | close in, or get out of its line of sight | weak to fire |

## The world

The world is split into regions; only one is loaded at a time.
- **The valley**: camp → glade → ruins → hollow → court. Its enemies are placed by hand and sleep until you come
  close; waking one wakes its pack.
- **Boss arenas**: a mist gate at the valley's end leads into the Colossus arena. Beating a boss lights a shrine in its
  arena and opens the way out; the rift gate there ends the run.

- **The Proving Path** (the tutorial): a new game starts here; it can be replayed or skipped from the title screen.
  Six small rooms, each closed by a rune barrier that opens when its lesson is done:

  | Room | Lesson |
  |---|---|
  | Footing | dash through a sweeping flame bar; jump a shockwave |
  | Blade | combo, charged heavy, break poise, riposte |
  | Ward | learn Ward; send two orbs back with a perfect Ward; dodge a red orb |
  | Reading | learn Spark; answer a normal, a gold and a red attack; finish the Trainee |
  | Weaving | learn Frost Bind and Ember Bolt; Thaw, a circle bind on two dummies, a full-charge bolt |
  | Resources | earn mana with the sword; drink a mana flask; two real Husks |

  The card at the top shows the steps with the keys of whatever you are playing on (keyboard, controller or touch).
  Dying restarts the room.

- **The High Bastion** (a castle, the first legacy dungeon; first part): from the valley camp, follow the short road
  west (down-left on screen) to its end and press the interact key: "Take the road to the castle".
  - Real heights: the approach and court are 3 m up, the flooded cistern at 0, the rampart walks at 8.
  - Walking off a ledge drops you. A fall over 4 m hurts, and the chasm around the walls kills.
  - Foes never leave their floor. A blow lands only on its own floor, and foes wake only if they can see you or
    are very close. Archers on the walls shoot down at you.
  - The way in:
    1. The main gate is shut, with archers above it.
    2. Go round by the moat bank, down the breach and into the cistern (mind the ambush).
    3. Climb up through the barracks into the gate court.
    4. The winch there raises the main gate. This is a shortcut, and it is saved.
  - Two shrines: Bastion Approach and the Gatehouse. The inner gate past the mess hall is barred, for now.

## Bosses

Four bosses, each behind a mist gate on the valley road, and each in Trials. They follow souls-style rules:

- **Delayed strikes**: a weapon held up for a random moment. The blade or lantern brightens while it waits.
- **Variable strings**: the same opener can end after one hit or after five.
- **Uneven rhythms** that catch a panic roll.
- **Tracking, then a late lock**: the boss turns with you until about 0.25 s before the hit. Dash sideways late, not
  early.
- **Punish windows that match the commitment**: a big whiff leaves a long opening; a poke leaves almost none.
- **Reads**: drink a flask within reach of the Gatekeeper and he lunges. Bosses punish hugging and standing behind
  them.
- **Phase 2 at 55%** (the tick on the boss bar): a roar, a push-back wave, then new moves, faster.
- **Poise**: break it to stagger the boss, then riposte for triple damage.

| Boss | Teaches | Phase 2 | Weak / resists |
|---|---|---|---|
| **The Gatekeeper** (greatblade duelist) | delayed overheads, 1–4 cut strings, a gold thrust (Spark it), a shoulder check if you hug him, a turning cut if you sit behind him | the blade ignites: cuts leave burning ground; a red leaping slam with a shockwave to jump | weak to storm; resists fire in phase 2 |
| **The Lantern Witch** (floating caster) | seeker orbs (perfect-Ward them back), a glyph field (walk the gaps), blinks when you close in (Frost Bind stops them), a gold Grand Rite (Spark it or jump the wave) | two decoys that look like her (one hit breaks one), spiral orbs, a faster glyph field | weak to fire |
| **The Ravager** (four-legged beast) | a gold pounce (Spark it; Bind stops the leap), claw flurries of 2–5 on an uneven rhythm ending in a delayed swipe, a tail whip if you stay behind, a red maul | a howl, longer flurries, pounces chain into flurries | weak to frost; resists storm |
| **The Ruin Colossus** (giant) | each leg has its own poise: hit one side until it breaks and the Colossus kneels for a core strike; stomp waves, a delayed hammer fist with aftershocks, a gold sweep, rock rain, a red charge | the core opens (more damage taken): a core beam sweeps the arena at waist height (jump or dash through), the floor breaks in a pattern with safe tiles | — |

Beating a boss lights a shrine in its arena and opens the mist behind you.

### The Far Reaches (beyond the Colossus)

When the Colossus falls, a second mist opens in its arena. It leads to a new region with three shrines, new packs and
eight more bosses, each behind a mist gate. All of them are also in Trials (grouped by region). Names are placeholders.

Some bosses have **body parts**: heads, hands and the like that you target and hit separately. The part you're hitting
shows under the boss bar. One swing hits a boss once, however many parts it touches.

| Boss | How it fights | Phase 2 | Weak / resists |
|---|---|---|---|
| **The Threefold Hound** (three heads) | each head is a part with its own health and its own attacks: the left snaps and lunges, the right seizes (red grab), the centre roars (a push-back blast and a wave) and spits fire orbs (perfect-Ward them back). A gold pounce (Spark it) and a tail sweep if you stay behind. **Sever a head and its attacks are gone**; sever all three and it falls | Threefold Bite strings from the living heads; a fire sweep across the front while the centre head lives | weak to frost; resists fire |
| **The Blade-Jaw Wolf** (a blade in its jaws) | fast; circles you. Slashes of 2–3 on an uneven rhythm, a whirling spin, a **delayed leaping cleave** (the circle locks late), and a backflip into a gold lunge (Spark it) | the blade glows: slashes send a cutting wind ahead (Ward it back); a triple spin ending in a delayed cleave | weak to fire; resists frost |
| **The Drowned Titan** (a giant in a lake) | its body is out of reach. A hand rises over you, hangs, and **slams; it then rests on the pier for ~2 s: hit it**. Break a hand and the Titan slumps and **lays its head on the pier**: strike it (a riposte on the head is the big hit). It also sweeps an arm low across the pier (jump), slaps the lake into a wave (jump) and spits stones | parts of the pier flood (step off); Drowning Grasp, a red grab along a line | weak to storm; resists frost |
| **The Oathbound Paladin** (sword, tower shield, light) | uneven sword cuts (a shield bash if you hug him); a hurled spear of light (perfect-Ward it back); circles of light that rise under you one after another (area: step out, the Ward can't stop them); a **gold Prayer**: Spark him or he heals 8%; a shield charge when you keep away | the sword is wreathed in light (longer reach); Crossing Blades fly in from both sides; three circles; a volley of spears | weak to fire; resists storm |
| **The Crimson Ronin** (red armour, swift) | **Iaido**: he holds his draw for a varying time (0.3–1.4 s), then cuts through you in one dash; fast cut strings; dashes across the arena (sometimes twice); a **gold Counter Stance**: strike him and he parries and cuts back at once, so wait it out or Spark it | **afterimages**: a red ghost replays each cut 0.4 s later; quicker draws; Crimson Flurry (five cuts, then a delayed draw) | weak to frost; resists fire |
| **The Vanara Champion** (giant ape, gold crown, great mace) | heavy mace swings (the last sometimes delayed); a **red leaping pound** with a wave (jump it); a whirling mace spin that walks you down (gold at the start: Spark it); a hurled boulder; a red lunging grab | **he grows** to 1.5×: slower, far longer reach, harder hits; Earth-Splitter: two leaping pounds, each with a wide wave | weak to storm; resists fire |
| **The Ash Ascetic** (gaunt ash-smeared sorcerer, bone staff, hand drum) | a caster who keeps away: ember bolts in a fan (Ward them back); a **drum rhythm**, a ground wave on every beat (jump in time); an **ash cloud** that closes your view for a while as he slips away; a **gold summoning** of ash wraiths (Spark it; at most three); a staff sweep and a blink if you hug him | the **Pyre Ring**: fire closes in from the edge (get in close to him); **Smoke Step**: he vanishes and strikes from behind you; five bolts; the last drum beat comes late | weak to frost; resists fire |
| **The Storm Sovereign** (crowned rider on a white war elephant) | mounted: a **gold trample charge** (Spark it), a rearing stomp with a wave (jump), a trunk sweep, a rear kick; the rider calls **lightning onto you** three times (area: keep moving) and hurls bolts (Ward them back to hit him). **The rider is out of sword reach**: break a **foreleg** and the elephant kneels, then strike or riposte the rider. Spells reach him any time | **he dismounts** and the elephant leaves: on foot with a thunderbolt weapon. Thunder cuts, a gold lightning dash, storm strikes that follow you (five), Storm Nova (area, then a wave) | weak to frost; resists storm (more on foot) |

## Code map

| Path | What |
|---|---|
| `src/main.js` | boot, title, lock-on, camera, loop |
| `src/game/tutorial.js` | the Proving Path: rooms, lessons, barriers, spell tomes, the instruction card |
| `src/game/bosses/` | `engine.js` (pure move timelines, selection, reads, strings, phases; tested in `tests/arpg-bosses.test.js`) · `runtime.js` (telegraphs, hits, waves, fire) · one file per boss: moves and model |
| `src/game/world.js` | regions, shrines, mist gates, Shards and the death drop, the save |
| `src/game/layouts.js` | region layouts (rooms, paths, shrines, gates, packs) and the boss list |
| `src/game/castlegrid.js` | the castle grid: 1.5 m cells with heights (floor, wall, stair, parapet, chasm), floor height, push-out, line of sight, lifts (pure; tested in `tests/arpg-castle.test.js`) |
| `src/game/castle.js` · `castlemap.js` | builds a castle region from a grid (mesh, braziers, props, portcullises) with the same API as `level.js` · the High Bastion's layout |
| `src/game/stats.js` | attributes, levels, mana and flask numbers (pure; tested in `tests/arpg-stats.test.js`) |
| `src/ui/menus.js` | the shrine menu and the Keys panel |
| `src/game/player.js` | movement, dash, jump, stamina, sword, riposte, Ward, flasks, the casting pipeline |
| `src/game/combat.js` | the rules of a hit (pure; tested in `tests/arpg-combat.test.js`) |
| `src/game/spells.js` | Frost Bind, Ember Bolt, Spark, Ward |
| `src/vfx/` | `particles.js` (instanced, velocity-stretched sprites) · `textures.js` (procedural sprite atlas and ground decals) · `fx.js` (shockwaves, slashes, lightning beams, trails, pillars, vortex, ice spikes, magic circles, decals, a light pool, screen shake, ripples, hitstop) · `reticle.js` (aim shapes, lock-on marker) |
| `src/engine/` | `post.js` (HDR bloom, screen ripples, chromatic pulse, grade) · `input.js` (remappable keys, 12 quick-slots, gamepad with spell groups) · `audio.js` (synthesised sounds) |
| `src/game/` | `enemies.js` (models, movesets, AI, telegraphs, boss) · `level.js` · `poses.js` (Knight poses) · `skills.js` (the old AoE skills, kept for later) · `loot.js` (not used for now) |
| `src/ui/hud.js` | health / mana / stamina bars on the skill bar, the stamina arc, quick-slots, painted icons, target frame, damage numbers and combo pops, bars, the Grimoire |
| `src/actors/`, `src/stylelab/`, `src/render/`, `src/core/`, `src/logic/gear.js`, `src/ui/roster.js` | copied from The Game: the Knight, its armour and body, and the art kit |

The copied files are kept unchanged, so improvements can be copied across between the two games.
