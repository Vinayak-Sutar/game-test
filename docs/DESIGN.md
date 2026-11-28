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
| Sword combo | LMB tap ×3 | 3-hit chain, last hit is heavier. Each hit that connects refills **1 Ember charge**. |
| Heavy swing | hold LMB, release | Wide arc, more damage and knockback. |
| Bow | hold RMB, release | Costs **1 Ember charge** (4 max). Perfect release on the flash. Element by 1–4. |
| Roll | Space / Shift | Invulnerable during the roll. |
| Deflect | swing into a projectile | Sends it back. |

The *melee fuels ranged* loop is the core idea we're testing (toggle it in the dev panel to compare with free arrows).

## Enemy prototypes
- **Ashling** — melee grunt. Approaches, telegraphs (eye flare + ground arc), lunges. Punishable after the lunge.
- **Lantern Mite** — ranged pest. Keeps distance, glows, spits a slow orb that can be deflected back.
- Next ideas: Kindlehog (fire trail, freeze it to bowl it), Mirror Beetle (reflects glow arrows), Mudling (hides in water; freeze the pond).

## Sandbox tools
Map (M) teleport · Ghost (G) · Dev panel (`): biome/look sliders, camera, time scale, god mode, quality, **combat spawns**.
