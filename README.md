# The Game — systems sandbox

A 3D (Three.js) top-down action-adventure sandbox for discovering the game's mechanics, dynamics and look.
Plain ES modules, no build step. Play: `https://vinayak-sutar.github.io/game-test/`

## Controls (PC)
WASD move · **left click** strike (3-hit combo; hold to charge a heavy spin) · **right click** hold the bow, release to loose (perfect on the flash) · Space/Shift roll · 1–4 elements · **M** map · **G** ghost · **`** dev panel (spawn Ashlings / Lantern Mites, toggles) · wheel zoom · Esc menu.
Melee hits refill **Ember charges** (the diamonds under HP); each arrow spends one. Swing into an enemy orb to deflect it.
Touch: left thumb moves, **Strike** button (hold = heavy), right stick aims the bow (tap = auto-aim), **Roll**, pinch zoom. Gamepad: sticks, X strike, RT bow, A roll.

Design direction and combat notes: `docs/DESIGN.md`. Art direction candidates: **Style Lab** (menu).

## Phone fullscreen
iPhone/iPad: Safari → Share → *Add to Home Screen*, then launch from the Home Screen. Android: tap Fullscreen or install the app.

## Layout
- `index.html` — menu + HUD; `src/main.js` boots everything.
- `src/logic/` — pure game logic (no Three.js), unit-tested with `npm test`.
- `src/render/` — terrain, water, foliage, sky, props, particles, post-processing, biome presets.
- `src/actors/` — the Knight (procedural model + cloth cape) and player controller.
- `src/sandbox/island.js` — sandbox island layout (zones, paths, ponds, props).
- `classic/` — the original 2D prototype ("Classic levels").
- `assets/` — CC0 textures/models, see `CREDITS.md`.
