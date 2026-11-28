# The Game — systems sandbox

A 3D (Three.js) top-down action-adventure sandbox for discovering the game's mechanics, dynamics and look.
Plain ES modules, no build step. Play: `https://vinayak-sutar.github.io/game-test/`

## Controls (PC)
WASD move · **left click** strike (3-hit combo; hold to charge a heavy spin; steer swings mid-attack with WASD / left stick) · **right click** hold to charge the bow; release when the ring at your feet flashes white for a **perfect shot** (more damage, pierces 2 enemies) · Space/Shift **dash** (invulnerable burst) · 1–4 elements · **M** map · **G** ghost · **`** dev panel (spawn Ashlings / Lantern Mites, toggles) · wheel zoom · Esc menu.
**Spawn enemies and bosses:** press **B** or the **Spawn** button (top right): Ashling, Lantern Mite, Wave, Clear all, and Thornback / Cinder Golem / Gloom Moth (takes you to the arena), plus Next phase, End boss and God mode.
Arrows are unlimited. (Dev panel → *Limited arrows* turns on the experimental melee-refills-arrows loop.) Swing into an enemy orb to deflect it.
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
