# The Knight: character design (modular, Indian-inspired)

Working notes for the playable warrior. The story is yours; this covers **look, armour slots, colour
themes and motion**. Attributes and powers attached to armour are *dynamics* and are only stubbed here.

## Pillars
1. **Reads as powerful from a top-down camera.** Broad shoulders, layered plates and a clear head shape do
   more than surface detail. Every piece is designed for its silhouette first.
2. **Motion carries the cool.** Cloth (sash, cape, turban tails, plumes) trails every move; poses are
   grounded and wide, never stiff.
3. **One signature glow.** Each look has a single *aura* colour (eyes, gems, dash, charge); everything else
   is metal, cloth and leather, so the glow means something.
4. **Fully modular.** No fixed colour theme: every slot swaps independently and any theme recolours the set.

## Visual language and references
- **Mughal and Rajput battle armour.** The *kula khud* helmet (dome, spike, sliding nasal bar, plume
  holders, mail curtain or *camail*); the *char aina* ("four mirrors": hinged plates over mail); *dastana*
  vambraces with a flared hand guard; the padded and studded *bagtar* coat; gold-damascened steel.
- **Temple guardians (dvarapala) and South Indian bronzes.** Crowned helms, fierce masks, ear discs, lion
  (yali or simha) heads on the shoulders, and the *tribhanga* (three-bend) stance as a source for idle poses.
- **Pahari and Rajasthani painting.** Saturated indigo, maroon, saffron and lapis cloth against warm
  metals, with gold borders on everything.
- **Weapons.** The curved *tulwar* with a disc pommel, the broad *khanda* with a basket hilt, and the round
  *dhal* shield carried on the back.
- **Precedent.** *Raji: An Ancient Epic* grounded its look in Rajasthani architecture and Pahari painting.
  We take the same route for the character: historical pieces, stylised.

## Slots (each swaps on its own)
Few, bold pieces. Following Elden Ring's lesson, a set reads from its **silhouette**: a tall helm or hood, broad
pauldrons, a long tabard or cape. Indian motifs are carried by those big shapes, not by small details.

| Slot | Variants | Silhouette idea |
|---|---|---|
| Head | **Warden Helm** (great helm, cross-slit visor, crest ridge) · **Garuda Helm** (hooked beak visor, feathered crest) · **Ascetic Hood** (deep hood over a half mask) · **Kula Khud** (spiked dome, mail curtain) | the first read from a top-down camera |
| Body | **Banner Knight** (plate cuirass, broad pauldrons, long tabard front and back) · **Wolf Mantle** (dark cuirass, heavy mantle and fur collar, cape) · **Ascetic Wraps** (light: wraps, sash, one shoulder guard) · **Sun Kavach** (golden sculpted cuirass, sun boss, layered pauldrons) | mass and outline; shoulders and cape belong to the body piece |
| Arms | **Plate Gauntlets** (flared cuffs) · **Wrapped Bracers** · **Dastana** (long vambraces, elbow fins) | how heavy the hands read |
| Legs | **Plate Greaves** (big knee cops) · **War Trousers** (wrapped shins) · **Tasset Legs** (great thigh plates) | armoured vs light; changes how the run reads |

Weapons and bows are a separate registry (`src/actors/weapons.js`): **Tulwar**, **Khanda**, **Longsword**,
**Gada** (mace); bows **Longbow**, **Recurve** (Indian composite), **Greatbow**. Adding one is one entry. The
bow is stowed across the back and swaps to the hand when drawn. Tabards hinge at the belt and swing with the
legs (no clipping). All feet share one sole height, so foot grounding works with any leg piece.

## Colour themes (recolour any combination)
Weathered and muted; the aura is the only bright accent (eyes, gems, dash afterimages and streak, charge).
Ashen Steel (default) · Damascus Indigo · Chola Bronze · Kali Black Iron · Ascetic Ivory · Yaksha Verdigris.

## Motion direction (Kalaripayattu and Gatka)
Kalaripayattu builds its forms on animal stances (*vadivu*) such as elephant, lion, snake, horse, peacock
and rooster, each tied to a quality. Gatka moves continuously, turning, striking and guarding in one flow.
We map them onto moves:
- **Idle: gaja (elephant).** A wide, rooted stance, weight low, sword held low and ready, slow breath.
- **Dash: sarpa (snake).** A low, explosive surge: body near the ground, lead hand forward on guard, blade
  trailing; skids out with the feet planted.
- **Heavy charge: simha (lion).** Coiled and low, winding tighter as it charges, with slow stalking steps.
- **Jump and plunge: mayura / kukkuta (peacock / rooster).** Light, alert, the knees drive up.
- **Combos: Gatka flow.** Each swing carries into the next turn (next pass on the combat animations).

## Dynamics hooks (later)
Every armour piece will carry **tags** (for example *weight*, *element affinity*, a *passive*). Nothing is
numeric yet. When we design dynamics, the Armoury reads the tags and the player and combat code apply them.

## In the build
- `src/actors/armour.js`: armour slots, variants (code-built meshes), themes.
- `src/actors/weapons.js`: melee weapons and bows (registry).
- `src/actors/knight.js`: skeleton + animation; `equip(look)` rebuilds only the changed slots.
- `src/ui/armoury.js`: the Armoury screen (main menu and HUD); the look is saved on the device.
