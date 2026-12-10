# Riftwalk (working title) — isometric ARPG prototype

An isometric action RPG in the spirit of Path of Exile, Diablo IV and Last Epoch, built with the same Knight and the
same faceted art kit as **The Game** (`../pebble-knight`). Everything is made in code; the only file asset is the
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
| Skills | LMB, RMB, 1, 2, 3, 4 (hold to repeat) | right buttons: tap casts at the nearest foe, drag to aim, hold to repeat |
| Dash | Shift: goes the way you're moving (WASD), not toward the mouse; your facing if standing still. 2 charges (pips above the bar), brief invulnerability, cancels a cast | » button |
| Jump | Space: clears ground shockwaves such as the Colossus stomp | ⤒ button |
| Potion | Q | red button |
| Skill book | K, or click a slot | Skills button |
| Zoom | mouse wheel | — |

## Skills (12)

Any skill fits any of the six slots (the skill book saves your bar). This set is a first pass: the spells will be redesigned around smaller, more deliberate casts.

| Skill | Element | What it does |
|---|---|---|
| Rive | Physical | 3-strike sword combo; the third strike cracks the ground. Hits restore mana. |
| Cyclone | Physical | Hold to spin and cut everything around you; you can move while spinning. |
| Fireball | Fire | Projectile that explodes and sets foes burning. |
| Meteor | Fire | A burning rock falls on the target and leaves the ground on fire. |
| Flame Rush | Fire | Dash through foes, leaving burning ground. |
| Glacier | Cold | Ice erupts in a line ahead; it chills foes, freezes them, and shatters. |
| Frost Nova | Cold | Two rings of ice burst out around you and freeze foes. |
| Chain Lightning | Lightning | A bolt leaps between up to 5 foes and shocks them (+20% damage taken). |
| Static Orb | Lightning | A slow orb lashes nearby foes, then bursts. |
| Teleport | Lightning | Blink to the cursor; a shocking pulse where you arrive. |
| Singularity | Void | A rift drags foes in and grinds them, then collapses in a blast. |
| Smite | Holy | A pillar of light on the target; heals you per foe hit. |

**Statuses:**
- **Burning:** damage over time.
- **Chill:** builds up into **Frozen**. Frozen foes can't act and take +25% damage.
- **Shocked:** foes take +20% damage.

## Loot and progress

- **Gold** bursts out of foes and gets pulled to you.
- **Health and mana globes** restore you.
- **Items** have a loot beam in their rarity colour: magic (blue), rare (yellow) or legendary (orange). Walking over one equips it at once:
  - its affixes add % element damage, crit, health, mana, regen or cooldown recovery;
  - each legendary changes a skill. For example, Fireball splits in three, Meteor calls two more rocks, Glacier ends in a Frost Nova, and Rive's third strike sends a blade wave.
- **Levelling up** raises damage, health and mana, and fully restores you.

## The level

A valley of five rooms joined by paths, walled by cliffs:

| Room | What happens |
|---|---|
| Camp | where you start |
| Glade, Broken Court, Hollow | waves of enemies |
| Ruin arena | the boss, the **Ruin Colossus** |

**Enemies:**
- **Husk:** melee.
- **Skitter:** a fast swarm.
- **Brute:** elite; its slam is telegraphed.
- **Hollow Wisp:** ranged; its orbs can be dodged.

Clearing a room saves your progress there.

**The Colossus:**
- Attacks: slam, sweep, stomp, rock rain and a charge, each shown first by a red ground telegraph that fills up until it hits.
- It summons Skitters at 66% and 33% health.
- Below 50% health it gets faster.

Beat it, then step into the rift gate to run the valley again.

## Code map

| Path | What |
|---|---|
| `src/main.js` | boot, player, casting, encounters, camera, loop |
| `src/vfx/` | `particles.js` (instanced, velocity-stretched sprites) · `textures.js` (procedural sprite atlas and ground decals) · `fx.js` (shockwaves, slashes, lightning beams, trails, pillars, vortex, ice spikes, magic circles, decals, a light pool, screen shake, ripples, hitstop) |
| `src/engine/` | `post.js` (HDR bloom, screen ripples, chromatic pulse, grade) · `input.js` · `audio.js` (synthesised sounds) |
| `src/game/` | `skills.js` (the 12 skills) · `enemies.js` (models, AI, telegraphs, boss) · `level.js` · `loot.js` · `poses.js` (Knight cast poses) |
| `src/ui/hud.js` | orbs, skill bar, painted icons, damage numbers, bars, skill book |
| `src/actors/`, `src/stylelab/`, `src/render/`, `src/core/`, `src/logic/gear.js`, `src/ui/roster.js` | copied from The Game: the Knight, its armour and body, and the art kit |

The copied files are kept unchanged, so improvements can be copied across between the two games.
