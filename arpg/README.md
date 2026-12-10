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

| | Mouse + keyboard | Touch |
|---|---|---|
| Move | W A S D | left stick |
| Sword | LMB: tap for a 3-hit light combo; hold to charge a heavy (big poise damage). On a staggered foe in front of you: **riposte** (×3). Hits refill mana. | big button (same tap / hold) |
| Spells | RMB, 1, 2, 3 (four quick-slots). **Tap**: cast at your target (the locked foe, else the foe nearest the cursor, else the cursor). **Hold**: the spell's shape shows on the ground; release to cast there. Ember Bolt charges while held. LMB or a dash cancels the aim. | spell buttons: tap casts at the nearest foe, drag to aim |
| Ward | F: hold to raise the seal (blocks 70% of a hit from the front, drains stamina). Raised just as a blow lands (**perfect**, 0.18 s): no damage, the attacker's poise takes a big hit, and projectiles fly back. Red-flare attacks go straight through. | ◈ button (hold) |
| Lock on | middle mouse or E (again to release) | automatic soft lock |
| Dash | Shift: along WASD (your facing if standing still); brief invulnerability; costs 25 stamina; cancels a cast (half its mana back) | » button |
| Jump | Space: clears ground shockwaves | ⤒ button |
| Flasks | Q health (3), R mana (2); refilled when a room is cleared | red / blue buttons |
| Grimoire | K, or click a spell slot | Grimoire button |
| Zoom | mouse wheel | — |

## How a fight works

- **Stamina** (green bar over the quick-slots) pays for dashes, swings, casts, jumps and the Ward. It comes back after
  a short pause. At zero you're exhausted for a second.
- **Mana does not come back by itself while foes are near.** Sword hits (+6, heavy +14), ripostes (+20) and combos
  (+10) refill it, and so does the mana flask. Out of a fight it slowly returns.
- **Every cast has a windup.** A hit during it interrupts the cast and refunds half the mana. Melee foes come for you
  faster while you cast near them.
- **Enemy windups are colour-coded:** dull red is a normal attack; a **gold glow** can be interrupted by Spark;
  a **red flare** can't be warded, so dodge or jump.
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
| Ruin Colossus (boss) | slam, gold sweep, stomp, rock rain, red charge; summons Skitters | everything | — |

## The level

A valley of five rooms joined by paths, walled by cliffs. Enemies are placed by hand and sleep until you come close;
waking one wakes its pack. Clearing a room sets your rest point there and refills your flasks. If you die, every enemy
still alive goes back to its place at full health. Beat the Colossus in the ruin arena, then step into the rift gate to
run the valley again.

## Code map

| Path | What |
|---|---|
| `src/main.js` | boot, encounters, lock-on, camera, loop |
| `src/game/player.js` | movement, dash, jump, stamina, sword, riposte, Ward, flasks, the casting pipeline |
| `src/game/combat.js` | the rules of a hit (pure; tested in `tests/arpg-combat.test.js`) |
| `src/game/spells.js` | Frost Bind, Ember Bolt, Spark |
| `src/vfx/` | `particles.js` (instanced, velocity-stretched sprites) · `textures.js` (procedural sprite atlas and ground decals) · `fx.js` (shockwaves, slashes, lightning beams, trails, pillars, vortex, ice spikes, magic circles, decals, a light pool, screen shake, ripples, hitstop) · `reticle.js` (aim shapes, lock-on marker) |
| `src/engine/` | `post.js` (HDR bloom, screen ripples, chromatic pulse, grade) · `input.js` · `audio.js` (synthesised sounds) |
| `src/game/` | `enemies.js` (models, movesets, AI, telegraphs, boss) · `level.js` · `poses.js` (Knight poses) · `skills.js` (the old AoE skills, kept for later) · `loot.js` (not used for now) |
| `src/ui/hud.js` | orbs, stamina, quick-slots, painted icons, target frame, damage numbers and combo pops, bars, the Grimoire |
| `src/actors/`, `src/stylelab/`, `src/render/`, `src/core/`, `src/logic/gear.js`, `src/ui/roster.js` | copied from The Game: the Knight, its armour and body, and the art kit |

The copied files are kept unchanged, so improvements can be copied across between the two games.
