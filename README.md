# The Game — systems sandbox

A 3D (Three.js) top-down action-adventure sandbox for discovering the game's mechanics, dynamics and look.
Plain ES modules, no build step. Play: `https://vinayak-sutar.github.io/game-test/`

## Controls (PC)
WASD move · hold left mouse to draw the bow, release to loose (release right as it flashes = perfect shot) · Space/Shift dash · 1–4 elements · **M** map (click to teleport) · **G** ghost mode · **`** dev panel · mouse wheel zoom · Esc menu.
Touch: left thumb moves, right stick aims and fires (tap = auto-aim), Dash button, pinch to zoom. Gamepad: sticks, RT draw, A dash.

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
