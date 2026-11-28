# The Game — design notebook (prototype phase)

Working title: **The Game**. Hero: **Knight**. Story and lore come later (written by the owner).
Current direction: *inspired by* Death's Door's combat and presentation — not a copy. We take principles, not assets, names or designs.

## Art pillars
1. **Shape first.** Low-poly, faceted forms built in code. Silhouettes are read from far away, so every prop has one clear shape.
2. **Muted world, loud accents.** The environment sits in desaturated greys, olives and slate. Saturated colour is reserved for what matters: the Knight's ember cracks and cape, elements, enemy telegraphs, pickups.
3. **Value contrast over detail.** Characters are brighter/higher contrast than the ground. Shadows are crisp and cool; practical lights (braziers, embers) are warm and bloom.
4. **Atmosphere in layers.** Fog with distance, light shafts, floating dust/ash, the cloud sea under the island.
5. **Hand-made texture, not photos.** Surfaces get painted brush breakup in the shader (from the Style Lab "Painted facets" mix). No scanned textures.
6. **Fixed telephoto 3/4 camera.** Narrow FOV, far away → near-orthographic diorama look. Small combat zoom only.

## Animation pillars
- **Anticipation → strike → recovery.** Short wind-up (≈70 ms), near-instant strike, readable recovery.
- **Smears & arcs.** Every swing draws a crisp arc; heavier attacks draw bigger, longer arcs.
- **Impact sells hits.** Hitstop (35–90 ms), white flash, knockback, camera kick, sparks.
- **Squash & stretch** on roll, landing and heavy attacks.
- **Deaths dissolve** into shards and rising wisps (souls), never ragdolls.

## Combat loop (prototype)
| Verb | Input (PC) | Notes |
|---|---|---|
| Sword combo (steerable mid-swing with the move stick) | LMB tap ×3 | 3-hit chain, last hit is heavier. Each hit that connects refills **1 Ember charge**. |
| Heavy swing | hold LMB, release | Wide arc, more damage and knockback. |
| Bow | hold RMB, release | Unlimited. Charge ring at the feet fills; release while it flashes white (0.2 s window) = perfect: ×1.7 damage, pierces 2 enemies. Element by 1–4. Optional experiment: *Limited arrows* (melee hits refill 4 Ember charges). |
| Jump | Space | Air slash (tap, hangs), plunge (hold, shockwave 30 dmg), one air dash, bow hover. Ground attacks miss while airborne. |
| Dash | Shift | Short invulnerable burst (0.2 s) with ember afterimages; cancels attack recovery. |
| Deflect | swing into a projectile | Sends it back. |

The *melee fuels ranged* loop is kept as an optional experiment (dev panel → Limited arrows); default is free arrows.

## Elements v1 (logic in `src/logic/elements.js`, world in `src/actors/elemental.js`)
Statuses: burn (DoT), chill → frozen at 3 stacks, poison stacks (DoT), lit. Reactions: Steam (fire+frost), Toxic Blast (fire+spore), Flare (fire+glow, stuns), Shatter (hit a frozen target).
World: fire spreads through grass cells (wind-biased), scorches terrain and removes grass; frost freezes ponds into walkable floes (puzzle: build a path across water), spore clouds detonate when fire touches them, glow orbs light the dark.

## Enemy prototypes
- **Ashling** — melee grunt. Approaches, telegraphs (eye flare + ground arc), lunges. Punishable after the lunge.
- **Lantern Mite** — ranged pest. Keeps distance, glows, spits a slow orb that can be deflected back.
- Next ideas: Kindlehog (fire trail, freeze it to bowl it), Mirror Beetle (reflects glow arrows), Mudling (hides in water; freeze the pond).

## Bosses (3D prototypes, dev panel → Bosses)
| Boss | Core read | Ways to win |
|---|---|---|
| **Thornback** | Armoured face takes 20% damage. Telegraphs a charge lane, stomps (ring + rock spray). Phase 2 chains charges. | Bait the charge into a pillar → dazed (×2.4 damage), the pillar shatters (finite!). Frost arrow also dazes. Hit its flanks/back. |
| **Cinder Golem** | Fire heals it, heat aura hurts. Slams leave lava, lobs magma (landing circles), phase 2 erupts fire rings. | 3 Frost hits → cooled (×2 damage, slower). Ember on a cooled golem = Steam (60). Frost arrows crust lava pools over. |
| **Gloom Moth** | Bark shell (12% damage), flies high: arrows reach, sword only when it rests after a dive. P2 summons Lantern Mites + ground lines. P3 snuffs the braziers → darkness. | Break the shell with Frost→Ember (Steam) or a charged heavy swing. In the dark it only takes full damage near a lit brazier (relight with Ember arrows) or after a Glow arrow. Deflect its orbs back. |

## Sandbox tools
Map (M) teleport · Ghost (G) · Dev panel (`): biome/look sliders, camera, time scale, god mode, quality, **combat spawns**.
