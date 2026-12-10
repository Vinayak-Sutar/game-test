# Credits

Everything in the game (the Knight and his armour, the island, trees, rocks, grass, water, sky, props, effects, UI and
sound) is built in code in `src/`, except the character's base body below. No image files are loaded.

| Asset | Source | Used for |
|---|---|---|
| MakeHuman base mesh, default skeleton weights and shape targets (CC0 1.0) | [MakeHuman](https://github.com/makehumancommunity/makehuman) (`makehuman/data`: `3dobjs/base.obj`, `rigs/default*.mhskel/.mhw`, `targets/`) | the realistic body under the armour: packed into `assets/human/` by `tools/mhconvert.mjs` (body mesh, weights folded onto the Knight's bones, male / female × muscle × weight shapes, face and body detail targets, hands curled into a grip) |

| Library / font | Source | Used for |
|---|---|---|
| three.js r170 | [threejs.org](https://threejs.org) (MIT) | renderer, loaded from jsDelivr |
| Cinzel, Inter | Google Fonts (OFL) | UI type |

(Earlier builds shipped CC0 Poly Haven textures and models; the faceted art direction replaced them and they were removed.)
