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
| Slot | Variants (first set) | Silhouette idea |
|---|---|---|
| Helm | **Kula Khud** (spiked dome, nasal bar, plumes, mail curtain) · **Mukut** (crowned guardian mask, ear discs) · **Pagri** (armoured turban, jewelled crest, kalgi plume) | the head is the first read: spike, crown or plume |
| Chest | **Char Aina** (four mirror plates over mail, sun boss) · **Kavach** (golden scale cuirass, sun disc) · **Bagtar** (studded war coat, crossed belts) | plate vs scale vs padded mass |
| Shoulders | **Simha** (lion-head pauldrons with manes) · **Tiered** (three flared lames) · **Mantle** (cloth over the shoulders) | widest point of the body |
| Arms | **Dastana** (long vambraces, elbow fins, flared hand guards) · **Bazuband** (gold armlets, wrapped forearms) | how heavy the hands read |
| Legs | **Greaves** (knee cops, shin plates, curled-toe sabatons) · **Dhoti** (flowing wrap, shin wraps, jutti shoes) | armoured vs light, which changes how the run reads |
| Back | **Dhal** (round shield with four bosses) · **Cape** · **none** | the back silhouette when running away from camera |
| Weapon | **Tulwar** · **Khanda** · **Straight blade** | the swing arc's shape |

All feet share one sole height, so the foot grounding works with any leg piece.

## Colour themes (recolour any combination)
| Theme | Metal | Trim | Cloth | Aura |
|---|---|---|---|---|
| Damascus (default) | blue steel | gold | indigo | peacock teal |
| Chola Bronze | bronze | pale gold | maroon | saffron |
| Kali Iron | blackened iron | silver | crimson | crimson |
| Himalayan Lapis | silver-white | lapis | saffron | sky |
| Yaksha Jade | verdigris bronze | gold | ivory | jade |

The aura colour drives the eyes, gems, dash afterimages, the dash streak and the heavy charge.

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
- `src/actors/armour.js`: slots, variants (code-built meshes), themes.
- `src/actors/knight.js`: skeleton + animation; `equip(look)` rebuilds only the changed slots.
- `src/ui/armoury.js`: the Armoury screen (main menu and HUD); the look is saved on the device.
