# The Game — systems sandbox

A 3D (Three.js) top-down action-adventure sandbox for discovering the game's mechanics, dynamics and look.
Plain ES modules, no build step. Play: `https://vinayak-sutar.github.io/game-test/`

## Controls (PC)
- **Move** WASD · **Right hand** left click · **Left hand** right click (what each does depends on the item: see *Hands* below) · **Strike** (a sword in the right hand) left click (3-hit combo, hold = charged spin; steer swings mid-attack with WASD)
- **Bow** (a left-hand item) right click: tap = quick shot (a fast snap draw, works anywhere, no target needed) · hold = draw (a thin aim line on the ground; its cone closes as the draw fills) · release to shoot; release when the string flashes white = perfect shot (×1.7, pierces 2). Taps fire at a steady rhythm (about 3 a second, one tap buffered) with a light kick and no camera movement; the camera's aim focus (draw zoom, the view sliding toward the landing point, the third-person over-the-shoulder close-in) only starts once a draw is held about a quarter second, and holds steady through follow-up held shots. Left click stays the sword. Dev panel *Mouse bow* also offers a Where Winds Meet style scheme (hold right to aim, left click to shoot). While drawing, the **mouse wheel raises or lowers the bow**: wheel down aims at the ground (down to right by your feet; frost on water there makes an ice road you can walk out on), wheel up lobs: the arrow flies a real ballistic arc (over walls, or steeply onto the water right in front of you) with a dotted arc preview and landing mark (Dev panel: full / first part only / off). Hovering an enemy aims at it. Bow taps during a swing are buffered and cancel its recovery · **Elements** 1–4
- **Jump** Space — in the air: click = **air slash** (a quick cut with a little hang, 2 per jump); keep holding the click = **plunge** (reverse-grip down-thrust: hands lift at the apex, drive straight down blade-first, kneel into a shockwave that cracks the ground; damage grows with the fall height; dash cancels the landing), Shift = air dash, drawing the bow slows your fall. Ground attacks (charges, slams, ground lines, lunges, fire) can be jumped over.
- **Dash** goes the way you push the stick / keys. Roaming, the Knight turns into it and lunges; in combat (locked on, bow up, mid-swing or just after, or within ~2 s of fighting while standing his ground) he keeps facing his foe and **side-steps** (leans into it, lead leg reaching, arms out for balance) or **hops back** (feet off the ground, blade up on guard), a little shorter than the lunge; diagonals blend the two. With no direction it lunges forward.
- **Dash key** tap Shift · **Sprint** hold Shift (after the dash) · **Walk** hold Ctrl · **Swap hands** Y = right hand, B = left hand (each hand has two slots) · **Spawn** P (enemies, bosses, god mode) · **Map** M · **Ghost** the HUD *Gh* button (or the Dev panel) · **Dev panel** ` · zoom with the wheel · Esc menu
- **Tools** pick: hold **Tab** and flick toward one, let go (tap Tab = previous tool) · use: **E** — tap = throw at the nearest foe (it follows them), hold = aim with the reticle, let go = throw; right-click or dash cancels
- **Guard** hold Q (tap it just before a blow lands = deflect) · **Flask** 5 · **Next element** V · **View** N switches Isometric ↔ Third person · **Lock on** T or middle-click · **Sheathe / draw** H
- **Weapon skills** R · F · C · X (clicking a slot on the bar also casts) · **Spells** 1 · 2 · 3 · 4, always · **Z** (tap) flips R F C X to the spell page and back, like the touch *Sk / Sp* button (the bar shows which page is up) · **Ability wheel** hold **G**, flick toward a slot, let go (tap G = cast the last wheel pick again; time slows while it is open) · **K** or the HUD *Skills* button opens the **Grimoire**
- **Rebinding:** Menu → **Keys** lists every keyboard action; click one and press the new key (Esc cancels). If that key already did something else the two swap, so nothing is left unbound. Saved on this device; *Reset to defaults* puts them back. Keys are physical positions, so other keyboard layouts keep the same hand shape. The mouse, arrows, Esc and ` stay fixed. All key names on this page are the defaults.
- Touch HUD (laid out after mobile action-RPG conventions: the most-used button in the corner under the right thumb, the rest on rings around it, rare actions in a menu, big targets): **Strike** sits in the bottom-right corner; **Dash**, **Bow** and **Guard** ring it, with **Jump** above; the four skill/spell buttons and the **Sk / Sp** page button make an outer ring. The **flask** (three pips) sits under the health bar. Left of them: the **tool** button and the **element** button (it shows the current element; tap it for a fan of the four). **Lock** appears only when something is in reach to lock on to. Everything else — Character, Skills (Grimoire), Spawn, View, Map, Sheathe, Ghost, Dev, Pause — is in the **☰** menu top right (the weapon also draws itself when you attack and sheathes itself after a calm spell).
- Touch: left thumb moves (analog: a light push walks, a full push runs; hold **Dash** to sprint), **Strike**, **Jump**, **Dash** buttons, **Bow** (a ring shows around it while held): drag to aim and draw a flat shot; **hold still** to draw at the nearest target (left stick steers), then **slide up to raise the bow into a lob, or down to shoot at the ground near you**; tap = quick shot (straight ahead if nothing is near). Four **skill buttons** arc around Strike: tap = cast (aims at the lock-on target or the nearest foe), drag = aim (a ground marker shows the skill's area), drag back onto the button and let go = cancel. The small **Sk / Sp** button beside them flips the four buttons between skills and spells; **hold it and drag** to open the ability wheel.

## Controls (gamepad, standard layout)
- **Left stick** move (analog: light push walks, full push runs) · **Right stick** aim · **RT** the left-hand item (bow: tap = quick shot, hold = draw; with the right stick centred it aims along your movement, else at the nearest target)
- **RB** guard (tap just before a blow = deflect) · while drawing the bow, **RB (hold) + right stick up/down** = set the trajectory (up = lob, down = at the ground near you; direction stays put)
- **X** the right-hand item, e.g. strike (hold = charged spin; in the air: tap = air slash, hold = plunge) · **A** jump · **B** dash (hold = sprint) · **D-pad right / left** swap the right / left hand · **D-pad down** tap = drink a flask, hold = sheathe / draw · **L3** next element · **hold D-pad up + right stick** pick a tool (tap = previous) · **Y** use the tool (tap = nearest foe, hold + right stick = aim, the push sets the distance; B cancels)
- **R3** lock on (flick the right stick to switch target) · in third person the **right stick turns the camera**
- **Start** menu / enter the sandbox · **Back** map
- **Hold LT + X / Y / B / A** = weapon skills 1–4 · **hold LB + X / Y / B / A** = spells 1–4 (while a trigger is held those buttons do nothing else; the diamond at the bottom right shows that page) · **hold LB + right stick** = the ability wheel (let go to cast; tap LB = the last wheel pick again)

## Hands (right / left items, Elden Ring-inspired)
Each hand holds its own item and has **two slots**; swapping flips that hand to its other slot (Y / B, D-pad right / left, or, on touch, the loadout bar under the ☰ menu: each half shows what that hand holds and what a tap swaps to). Set the four slots in **Character → Equipment** (Right hand 1/2, Left hand 1/2; each picker shows the item's stats). The default is today's Knight: tulwar in the right hand, recurve bow in the left with a round shield one swap away. Rules in `src/logic/gear.js`.

| Item | Hand | Right-hand button (left click / X / Strike) | Left-hand button (right click / RT / touch left button) |
|---|---|---|---|
| Sword (tulwar, khanda, longsword, gada) | either | combo, hold = heavy, air slash, plunge | off-hand slash (mirrored 3-hit chain) |
| Bow (longbow, recurve, greatbow) | left only | — | tap = quick shot, hold = draw, perfect release |
| Shield (buckler, round, tower) | left only | — | hold = block, tap just before a blow = **parry** |
| Seal (ember, rime, orbit, thorn, spark) | either | cast the ready spell (the last spell you cast) | cast the ready spell |

- **Swords differ:** tulwar fast · khanda harder, more balance damage · longsword longer reach · gada slow, heavy, breaks balance fast.
- **Dual wield:** a sword in each hand chains right–left–right–left and ends in a two-blade cut. Hold the left-hand button and strike = **flurry** (both blades, big balance damage). Guard with crossed blades.
- **Guard (Q / RB / Guard)** always uses the best guard you hold: shield > crossed blades > one blade > bare hands or a seal.

| Guard | Stamina per blocked point | Gets through | Deflect / parry window | Sweep | Slam | Walk while guarding |
|---|---|---|---|---|---|---|
| Tower Shield | 0.35 | nothing | 0.10 s | blocked | blocked (half damage) | slow |
| Round Shield | 0.5 | 10% of thrusts | 0.16 s | stumble | knockdown | — |
| Buckler | 0.7 | 10% strikes, 30% thrusts | 0.24 s | knockdown | knockdown | quick |
| Crossed blades | 0.7 | 10% strikes, 25% thrusts | 0.20 s | knockdown | knockdown | — |
| One blade | 0.8 | 30% of thrusts | 0.18 s | knockdown | knockdown | — |
| Bare / seal | 1.0 | 30% | 0.12 s | knockdown | knockdown | — |

- Elemental blows chip 20% through shields; perils go through every guard.
- **Parry** (a shield's deflect) breaks a lot of balance and leaves the foe open for 1 s. **Guard counter:** strike right after a block (0.7 s) or a parry (1 s) for a heavy swing with extra damage and balance damage (more behind a shield).
- **Seals:** without one, spells hit at 75% and cost 125%; with a seal, 100% power at 85% cost; a seal of the spell's own school (Ember = Pyromancy, Rime = Frost, Orbit = Gravity, Thorn = Wild, Spark = Storm) hits at 125%; a seal in each hand gives the better one +10%. Keys 1–4 still cast any spell.
- **Skills need gear:** bow skills need a bow in a left slot and sword skills need a sword; if it is the stowed item the skill swaps it out for you, otherwise it says "needs a bow / sword".
- **Swapping** is a quick reach: over the shoulder to the back (swords, shields, bows) or down to the belt (seals); the new item comes out mid-reach. Spells come out of the seal's hand, so a right-hand seal casts with the right arm (mirrored pose).

**Bosses answer every build:** see *How bosses read you* under Sandbox.

## Combat: reading foes, stamina, counters
Fights are meant to be methodical: watch the foe, not the floor. Like Elden Ring, nothing pops up on screen: you read the wind-up pose, what the body and the ground around it do, and the sound; when a blow lands, a thin motion trail shows where it went. Every enemy and boss attack is one of five kinds, each with one tell on the body and one best answer (rules in `src/logic/combat.js`, tells in `src/actors/tells.js`):

| Kind | Tell | Best answer | Also | Fails |
|---|---|---|---|---|
| **Strike** (swing, bite, spit) | its outline heats ember-orange through the wind-up, peaking as it swings | **Deflect** (guard pressed just in time) | guard, dodge | — |
| **Sweep** (low, wide) | dark dust kicked low and wide at its feet, a low rumble | **Jump** it, then strike in the air for a **Vault Stomp** | dodge | guarding knocks you down |
| **Thrust** (lunge, charge, dive) | it draws back while the air is pulled in along its line | **Pierce Step**: dash *into* it | dodge sideways | guarding lets 30% through |
| **Slam** (overhead, burst) | a long held pose; grit and pebbles float up off the ground around it, a deep breath | **Dodge** | — | a deflect only halves it |
| **Peril** (grab, unblockable) | dark smoke boils off it and its outline throbs crimson, a growl | **Dodge** only | — | guard and deflect |

- **Elemental charges**: an element gathering into a foe shows which element is coming. Hit the charge with the opposite element (Frost ↔ Ember, Glow ↔ Spore) and it **backfires**: the foe is Broken (and a boss takes 40).
- **Stamina** (gold bar): dashing, sprinting, swinging, jumping, skills and guarded blows spend it; it refills after half a second of rest. You may act while any is left; at 0 you are **winded** for a second (no dash or sprint, a guarded blow breaks your guard). Spells use Essence, not stamina.
- **Guard and deflect**: hold guard to block frontal strikes for stamina. Press it just before a strike or thrust lands to **deflect**: no damage, stamina back, the attacker knocked back and its balance hit. Deflect an elemental blow and your blade **catches** that element for 6 s. Spamming guard shrinks the deflect window.
- **Perfect dodge**: dash through a blow at the last moment: a beat of slow time, the dash's stamina back, and your next hit within 1.5 s is a critical.
- **Balance and Break**: every hit builds a foe's balance (armour soaks damage, not balance; Frost and hits from behind build it faster, poisoned foes recover it slowly). Full = **Broken** for 2.5 s: the next melee blow is a **Riposte** (×3, ×4 on bosses). A small gold bar shows over hurt foes; the boss's sits under its health bar. A blow from behind on a foe that isn't attacking is a **Backstab** (×2.5).
- **Poise**: small foes flinch from any hit, medium ones only from combo finishers, heavies and skills, big foes and bosses never — only a Break stops them.
- **Knockdown**: guarded sweeps and slams knock you down; tap dash to roll back up.
- **Flasks**: three, 45 HP each, a slow drink you can be punished for (foes rush it). Refilled at the camp brazier, on death and at every boss attempt.
- **Packs** attack two at a time; the rest circle at a distance until it is their turn, and back off after their own attack.
- **Spell counters**: Bramble Grasp trips a lunging foe, Skyhold lifts one out of its wind-up, Rime Ward sends melee strikes back as frost.
- **Menu (Esc) → Warnings**: *Subtle* (default: tells only; lobs and areas keep a faint outline) or *Clear* (the old filling ground markers as well, for learning a fight).

## Bow aim assist (Ashfall-style)
- **No explicit aim** (touch tap or hold-still, gamepad RT with the right stick centred): the bow targets the **nearest valid enemy** in range, else the way you move, else where you face. Dead, hidden or burrowed enemies and boss armour flagged *noTarget* are skipped; the lock is sticky so it doesn't flicker between two foes.
- **Hand aim** (touch drag, right stick): pulled gently onto an enemy within a few degrees; further off it stays manual. The mouse is fully manual (hovering an enemy aims at it).
- Assisted shots **lead moving targets**; a quick tap keeps the aim and target it had when pressed. The aim line's dot gets lock ticks on an assisted target.

## Sandbox: enemies and bosses
- **Spawn menu (P) / Dev panel:** every enemy on its own, plus groups: 3 Ashlings, 3 Mites, Mixed wave, Chemistry trio (Kindlehog, Mirror Beetle, Mudling), Flyers, Bruisers, One of each, Clear. Standing inside the **Enemy Pens** they appear around the pen centre, elsewhere in front of you. *Enemy HP ×* (Dev panel, 0.25–4) scales new and current foes; *Heal all foes* refills them.
- **Bosses:** Thornback, Cinder Golem, Gloom Moth, Bramble Warden, Hollow Duelist; *Boss 100% / 50% / 25% / 10%* sets its health (the phase follows), *Next phase*, *End boss*. The Dev panel line under the settings shows the boss's HP and phase and each foe's HP.

| Enemy | What it does | How to beat it |
|---|---|---|
| Ashling | melee grunt, wind-up then lunge | sidestep the lunge, punish the recovery |
| Lantern Mite | hovers at 6–9 m, spits slow orbs | swing to deflect the orb back |
| Bristleback | lines up and charges (long red lane) | dodge so it rams a wall, tree or Earth Wall: CRASH, dazed, ×1.6 |
| Dusk Moth | circles above sword reach, swoops through you | dodge the swoop; it rests on the ground after (×1.4), or shoot it |
| Glimmer Wisp | blinks away when you close in, casts 3-orb fans | a Glow hit pins it (no blink); arrows |
| Shellback | armoured tank (×0.15), spins up close, rams from range | Earth Wall, a blast or a heavy hit from behind flips it (belly ×2.2); fire makes it rear up (×1.5) |
| Puffcap | waddles up, swells, bursts into a spore cloud | kill it early: it bursts where it stands, poisoning its friends; burning when it bursts = Toxic Blast |
| Cinderling | keeps its distance, lobs fireballs that leave burning ground | fire heals it; Frost douses it (×2, stunned) |
| Kindlehog | curls up and rolls at you, leaving fire | freeze it (3 Frost or Frost Bell) = iceball; hit the iceball and it bowls through other foes (40 each), then shatters |
| Mirror Beetle | reflects frontal arrows back at you, fires light-bolt volleys | flank it (it turns slowly), or flip it with an Earth Wall / blast; a Glow arrow on its mirror overcharges it |
| Mudling | hides in water (or its own mud pool), immune while under, surfaces to spit | Frost on its pool (Frost arrow, Frost Bell) traps it in ice for 5 s (×1.6) |

| Boss | Gimmick |
|---|---|
| Bramble Warden | thorn armour (×0.25) until it burns: Ember, or grass fire at its roots, sets it ablaze for 8 s (×1.6, heart on its back ×2.2). Frost on the fire = Steam (70, puts it out). Root lanes, thorn volleys, a vine sweep you jump over. Phase 2: burrows under you, seeds Puffcaps — burst one beside the burning Warden for a Toxic Burst (×2.4). |
| Hollow Duelist | on guard: frontal sword hits are parried (it ripostes), frontal arrows deflected back. Flank it, break the guard with a heavy or finisher, sword-deflect its orbs back (stagger), or hit it while it is open after a combo or thrust (×1.5). Phase 2: splits into two — one is a decoy (one hit pops it; a Glow hit makes the fake flicker) — and adds a leaping slam. |
- **Weak points** glow: Thornback's back plates (×1.8 from behind; its face is armoured, ×0.2), the Golem's core once it is cooled (×3 from the front), the Moth's heart while it is exposed. Hitting one flashes it with a short hitstop.
- Thornback's daze and pillar crash slow time for a moment. Foes and bosses break apart into tumbling shards and rising wisps when they die.

### How bosses read you
No boss runs a fixed rotation any more. Each keeps a short, fading memory of how you fight it (`src/logic/bossbrain.js`) and weights its next attack toward the answer. It never reacts mid-attack to a button press, and a few seconds after you change style it notices. What your hands hold sets a floor: a tower shield reads as turtling from the first second, a bow or a seal as keeping away. With the Dev panel open, the fps line shows what the boss has read (`reads: tur 0.71 · par 0.00 · …`).

| Habit | What it watches | How bosses answer |
|---|---|---|
| Turtle | guarding up close, blocks | grabs and guard-breakers (below); every boss blow costs a guard ×1.5 stamina |
| Range | staying more than 8 m away, arrows and spells | gap-closers: charges, dives, burrows, thrusts, leaps, the Eruption Step |
| Parry | deflects and parries | delayed swings (the tell keeps building and peaks at the real release); the Duelist feints and delays more |
| Dodge | dashing, dodging its blows | sweeps and shadow lines, spirals, tracking attacks |
| Heal | a flask drunk within 7 m | its next pick is a gap-closer (never an instant punish) |
| Pressure | relentless melee | a "get off me" move: stomp, hoof sweep, eruption, vine sweep, Backstep Cut |
| Passive | not hitting it | shorter pauses between attacks |

New moves, one answer each:
- **Hollow Duelist: Guard-Break Kick** (peril, red flare): it steps in, knee up, and kicks through any guard. If it lands it follows with a cut; dodge it and it is left open. **Backstep Cut**: hops away from a relentless player straight into a counter-thrust.
- **Thornback: Horn Toss** (peril): head down, then a scoop that throws you in the air. Afterwards it stands with its head up, flank exposed.
- **Cinder Golem: Magma Fist** (fire strike, guard-breaker): one fist cocked and glowing. Blocked, it costs ×2.5 stamina and staggers even a tower shield; a deflect or parry beats it. **Eruption Step**: a heavy hop onto you from far away (the landing ring shows where), leaving lava.
- **Bramble Warden: Bramble Bind** (low peril): a green ring under you, then roots burst up and hold you (BOUND). Jump or dash out.
- **Gloom Moth: Spore Dust**: a pink cloud dropped on you. Guarding inside it saps stamina fast and stops it coming back; just move out.
- When a boss has clearly read a habit it shows it on its body: the Thornback paws the ground, the Golem's core flares, the Moth's wings shudder, the Warden's roots stir, the Duelist re-grips its sword.
- Ashlings slam more often against a shield.

## Elements (arrows)
| | On enemies | In the world |
|---|---|---|
| **Ember (1)** | burns (damage over time) | sets grass on fire — it spreads downwind, scorches the ground, burning enemies spread it further |
| **Frost (2)** | chills; 3 hits = **frozen** (sword or arrow then **shatters** it) | freezes water into a walkable ice floe; puts out fire |
| **Spore (3)** | poison stacks | leaves a poison cloud |
| **Glow (4)** | marks ("lit") | plants a light orb that lights the dark |
Reactions: Ember + Frost = **Steam** · Ember + Spore = **Toxic Blast** (also: fire into a spore cloud) · Ember + Glow = **Flare** (stuns) · hit a frozen foe = **Shatter**.

## Tools
Nine tools on a **real-time ring** (`src/logic/tools.js` maths, `src/ui/toolring.js` ring, `src/actors/tools.js` behaviour): picked by flick *direction*, a flick made before the ring has even appeared still counts, and the game never pauses (the Dev panel *Time scale* can slow it for comparison). Each sector shows its cooldown; the HUD slot by the element bar shows the equipped tool.

**Using a tool** is separate from picking one and works like Ashfall's grenade: a **tap** throws at once at the nearest foe in range (a thrown tool follows them in flight), or straight ahead; **holding** shows a reticle — the range ring, a beaded flight arc, the blast circle and a crosshair (the Hook and Leaf-rang show an aim line, and the Hook rings what it will catch) — and **letting go** throws there. Mouse: the reticle follows the cursor (third person: the crosshair). Gamepad: the right stick, and how far you push sets the distance. Touch: one **tool** button does it all — tap = throw at the nearest foe, drag from it = aim (let go on the **✕** to cancel), hold it still for a moment = the tool ring opens (slide to a tool and let go). The Stone Ward is instant.

Each tool has one clear job, and they all hit hard; cooldowns are short (the Vine Hook's is half a second).

| Tool | Kind | Cooldown | Does |
|---|---|---|---|
| Ember Pot | thrown | 3.5 s | a firebomb: blasts foes clear and leaves a **pool of fire** that burns anything standing in it; burns brambles and grass, heats stone, sets off barrels |
| Frost Bell | thrown | 4 s | a ringing **shockwave** with ice spikes: every foe in it is **frozen solid** (a hit shatters them); on water, a wide floe; puts fires out |
| Spore Pouch | thrown | 4 s | a poison cloud that sprouts **bouncy fungus caps** for 10 s (step on one to spring up ~2.7 m); a raft on water; fire on the cloud = Toxic Blast |
| Sunseed | thrown | 6 s | a **beacon of light** for 9 s: every 1.25 s it pulses, dazing and marking foes, **healing you** if you stand in it, and charging crystals |
| Root Snare | thrown | 5 s | roots burst up and drag **every** foe in reach into a vortex, then hold them for 3 s; it keeps catching foes that walk in for 6 s |
| Vine Hook | aimed | 0.5 s | the traversal tool: **zip** to a tree, rock, post or your Earth Wall along an arc (across water too). **Jump during the zip** (or just after) to **fling** yourself on past the anchor (~14 m), then hook the next one in the air. Yanks small foes and crates to you; flies you to a boss for a **vine kick** |
| Stone Ward | instant | 6 s | a stone shell for 2.5 s that blocks everything and sends shots back. A hit in its first 0.35 s is a **PARRY** (foes around are knocked back and dazed); every hit it takes charges it. Press again (or wait) to **burst** it into stone shards, harder for every hit it took |
| Leaf-rang | aimed | 3 s | flies to the aim point (homing a little), **spins there as a buzzsaw**, then comes back, hitting on both passes; cuts brambles and dry grass, carries your **arrow element** (Frost lays ice across water, Ember lights braziers). **Catch it** and it is ready again in 0.3 s |
| Earth Wall | thrown | 5 s | a **5 m stepped wall** across the throw (0.9 · 1.4 · 1.8 m, climb it from the ends or hook onto it): throws foes clear, blocks foes, shots and beams; **on water it is a 7 m bridge** along the throw. Two at a time, 12 s each |

## Chemistry (materials)
The island is a 1 m material grid (`src/logic/chemistry.js`, pure and unit-tested; shown and made physical by `src/actors/chemworld.js`). Arrows (and later tools) apply their element where they land or to what they strike.

| Material | Ember | Frost | Spore | Glow |
|---|---|---|---|---|
| grass, dry grass, moss | burns; fire spreads, downwind faster (dry grass races) | puts fire out (steam) | moss sprouts **fungus caps** (bounce pads) | — |
| bramble (blocks the way) | burns away (grows back) | puts fire out | — | — |
| sap | burns along like a **fuse**, fixed speed | — | — | — |
| water | melts ice (steam) | walkable **ice** | a **fungus raft** to stand on | — |
| mud (slows you) | — | **frozen mud**, slippery | — | — |
| stone | **heated** (hurts to stand on) | heated → **steam** | — | — |
| cracked wall | glows hot | hot → **shatters** | — | — |
| crystal | — | — | — | **charged**: shoots a light beam |
| dry land | thaws frost | **frost**: slippery, slopes slide you down | — | — |

- **Steam** clouds stop arrows, carry you up if you jump into them, and lift **crates** (stand on a crate and ride it).
- **Powder barrels** go off when fire reaches them or an Ember arrow hits; the blast shatters cracked walls and sets off other barrels.
- **Beams** from charged crystals bounce off **mirrors** (strike a mirror to turn it 45°), charge other crystals and open **doors** while light reaches their socket.
- Cracked walls, crystals, stone blocks and Earth Walls are solid you can **stand on** (climb from a pillar or a lifted crate); brambles and wood block you outright.
- Element Garden testbeds: a dry-grass field, a bramble hedge and a small bramble maze, a sap fuse to a barrel by a cracked wall, a stone slab with a crate, moss (the fungus bed), mud, a crystal grove (one crystal's beam, via a mirror, charges the next, which opens a door), and the pond. *Clear* in the spawn menu resets them.

## Puzzle Playground
Six vignettes around the pond (`src/sandbox/puzzles.js`, layouts in `src/sandbox/island.js` `PUZZLES`). Reach a vignette's **rune** to solve it (saved; it turns gold); strike its **reset stone** with the sword to put it back (*Reset puzzles* in the spawn menu does all six).

| Vignette | Ways in |
|---|---|
| Reach the islet | freeze the water · a fungus raft · an Earth Wall bridge · Vine Hook the islet post · burn the rope and the log falls as a bridge |
| Sealed vault | heat + frost the cracked wall · blow it with the powder barrel · a pillar to climb onto the wall · ride a steam-lifted crate up |
| Bramble thicket | burn through · cut through with the Leaf-rang · Vine Hook the post inside |
| High ledge | steam-lift the crate · Earth Wall, then jump · bounce off a fungus cap · Vine Hook the post on top |
| Light the gate | charge the crystal and strike the mirror twice so the beam reaches the gate's socket · Earth Wall to climb the wall · Vine Hook the post inside |
| Lantern row | light all three lanterns: Ember arrows · one Ember Leaf-rang through the row · the sap line plus an arrow · an Ember Pot |

## The Knight: armour and look
**Fitted armour.** Every piece is built to the body it sits on. The game measures the MakeHuman body (cross-sections all the way round each limb and the torso) and sweeps the plates over those outlines with a small clearance, so a plate follows the real chest and limbs instead of a box around them. Cloth layers (gambeson, mail, tunics, trousers) are skinned shells that move with the skin. When the body sliders change, the armour is refitted. Pieces on the right side are mirror copies of the left.

Open the **Armoury** from the main menu, the HUD (*Armour*) or **I**. There are eight original sets, from everyday clothes to full plate (Avowed, Elden Ring and God of War were references for quality and feel, not the designs). Every piece is tagged **Light**, **Medium** or **Heavy**; the *Full sets* row puts a whole set on in one tap, and every slot can be mixed.

Light and medium:
- **Drifter** (light): a linen shirt with the collar open and the sleeves rolled, a leather vest open down the front with buttons, a belt and pouch, wristbands (a laced bracer on the bow arm), trousers and low boots, a cloth headband knotted at the back with loose ends.
- **Duelist** (light): a fitted doublet with a button placket, a short standing collar and a short flared skirt, a sash from shoulder to hip knotted with a hanging end, gloves with wide cuffs, tall boots, a wide-brimmed hat turned up on one side.
- **Outrider** (medium): a long quilted gambeson closed with toggles, a quilted skirt in four swinging panels, a short mail collar, a baldric, belt and pouch, laced bracers and elbow pads, knee boots with buckled straps, a mail coif with a leather brow band.
- **Brigand** (medium): a cloth-covered brigandine vest studded with rivets, side buckles, over a mail shirt with short sleeves and a split mail hem; a small plate on the left shoulder; leather vambraces with steel splints and elbow cups; padded trousers, leather greaves and steel knee cops; an open helm with a nose guard and a mail aventail.

Heavier:
- **Bastion** (heavy knight plate, heavy): a sallet whose skull sweeps into a tail over the nape, a bevor over the chin and a dark eye slit; a fluted breastplate with a stop-rib over a quilted gambeson and a mail skirt, plackart, riveted faulds, a three-lame gorget; a big left pauldron with a raised neck guard and a smaller right one with a round armpit guard; a half-cape over the left shoulder and a cloth tabard; gauntlets, cuisses, poleyns, greaves and sabatons.
- **Magister** (battle-mage, medium): a long coat open in a deep V over a quilted doublet, with a standing collar and split tails whose hem carries a row of marks; plated shoulders and steel bracers; a sash with a knot and trailing ends, a strapped book on the hip and a hanging focus charm; a hood with a circlet; trousers and tall boots. Inlaid lines, the circlet stone and the tail marks **glow in the colour of the element you are attuned to**.
- **Pathfinder** (ranger, medium): a laced leather jerkin over a tunic, a **fur mantle**, a quiver strap, a belt with pouches and a knife across the back, layered leather on the left shoulder, a leather and cloth skirt; arm wraps with a long bracer on the bow arm; linen shin wraps and boots; a hood with a face scarf whose ends trail behind.
- **Revenant** (dark warrior, heavy): blackened plate with worn-bright edges, a keeled breastplate over stacked belly lames, a tall jagged collar, a spiked left pauldron, spiked couters and knees, knuckle spikes, pointed sabatons; a closed helm with a T-shaped slit, a crown of tines and two swept-back horns; torn cloth and a tattered cape. **Revenant Plate (Embered)** adds glowing seams.

How they are built: plate edges are rolled and worn bright (gilt is kept for a few rivets and buckles); the metal carries hammer dents, brushed streaks and scratches. Cloth that should move (tabards, the half-cape, coat tails, scarf ends, sash ends, torn skirts) is **simulated**: small verlet strips that swing and trail with the body and are pushed out of its capsules, so a tabard rides over the legs as they stride. Fur is shell fur (stacked offset layers cut away between strands). Hoods hide the hair but show the face. Saved characters wearing the old sets move to the closest new piece (Vanguard → Bastion, Sentinel → Revenant, Wanderer → Pathfinder).

Also pick the **weapon** (Tulwar, Khanda, Longsword, Gada), the **bow** (Longbow, Recurve, Greatbow; carried on the back) and a **theme** (Ashen Steel, Deep Indigo, Old Bronze, Black Iron, Bone Ivory, Verdigris). The theme's aura colour drives the eyes, gems, dash afterimages and dash streak. The look is saved on this device; old saved looks are converted to the new sets.

**Smooth transitions (inertialization).** When one move changes into another (a combo into a dash, a swing into a bow draw, a run into a jump, a hit reaction), the new pose no longer pops in. At the switch the game remembers, per bone, the difference between what was on screen and the new pose, and how fast it was moving. That difference is added on top of the new move and fades out with a critically damped spring, so the body carries its momentum and settles into the move (the technique from Gears of War, GDC 2016, in Daniel Holden's spring form; `src/actors/inertia.js`). Fast changes (dash, roll, hits) settle in about 0.05 s, ordinary ones in about 0.1 s.

**Characters** (HUD *Character*, main menu *Characters*): make, switch, duplicate, delete, export and import characters, saved on this device. Every armour slot can be taken off (*None*). Under it is a **realistic human body**: the MakeHuman base mesh (CC0), skinned to the Knight's skeleton so it moves with every animation, with two body types (Type A / Type B) and sliders for height, build, muscle, shoulders, waist, hips, head size and neck, plus 15 face sliders and presets (MakeHuman shape targets), hair and beard styles, skin, eye and hair colours, markings and underclothes. The body asset is `assets/human/` (built by `tools/mhconvert.mjs` from a MakeHuman checkout, see CREDITS.md); armour hides the body parts it covers.

## Spells
21 original spells in five schools, cast from the **off hand** (the sword stays in the right hand, so spells and swings weave together; quick casts are upper body only, so you can keep walking). Each spell costs **Essence** (the blue bar under health) and has a cooldown. Essence refills by itself after a short pause, and faster when your sword or arrows land. Casting a spell **sets your element**, so sword skills and arrows follow it. Cast types: *quick* (tap), *charge* (hold to grow, let go to release), *channel* (hold to pour; drains Essence while held), *self* (a buff or ward). Touch and wheel casts charge and channel by themselves.
- **Pyromancy** — *Cinder Bolt* (quick fire bolt; weave it between swings) · *Flame Lash* (a wide whip of fire) · *Furnace Breath* (channelled flame cone, steer it) · *Fallen Sun* (charge a small sun overhead and drop it) · *Pyre Bloom* (fire erupts in a ring around you) · *Kindle Blood* (12 s: sword hits burn and hit harder, Essence flows back twice as fast)
- **Frost** — *Rime Shards* (three piercing icicles) · *Glacier Spire* (an ice pillar bursts up under the target; strike it and it shatters, freezing everything near) · *Hoarfrost Breath* (channelled freezing mist) · *Winter's Hold* (encase one foe) · *Rime Ward* (an ice shell that stops every blow for 4 s, then bursts)
- **Gravity** — *Lodestar Well* (drags foes in and hangs the light ones) · *Skyhold* (lifts small and medium foes and hangs them for 4 s) · *Downfall* (slams everything hanging or flying; higher = harder) · *Orbit Stones* (five stones circle you, then fly at foes)
- **Wild** — *Bramble Grasp* (roots every foe in reach for 4 s; big foes only a moment) · *Thorn Eruption* (a line of thorns throws foes up and poisons them) · *Spore Bloom* (a wet cloud that poisons and soaks)
- **Storm** — *Sun Spear* (a piercing spear of light; lit foes are stunned) · *Arc Chain* (lightning jumps between up to five foes) · *Mending Light* (heal 36 over 5 s)

**Combos** (a name pops over the foe): **SKEWER** — shoot or throw anything at a hanging foe (×2, and it hangs longer) · **DOWNFALL** — slam a hanging foe down (scales with height, and the landing hurts everything near) · **WILDFIRE** — fire over rooted foes (×1.5, and the fire runs along the roots to every rooted foe near) · **CAUGHT** — any area hit on a rooted foe (×1.3) · **CONDUCT** — lightning on soaked or frozen foes (×1.5, and Arc Chain reaches twice as far between them) · **SUPERNOVA** — drop a Fallen Sun into a Lodestar Well (it swallows the sun, drags everything in, then goes off far bigger) · **SHATTERFALL** — a frozen foe dropped from the air shatters over everything near. Frost on a soaked foe freezes it at once. The old reactions (Steam, Toxic Blast, Shatter, Flare) still work.

**Loadout** (the **Grimoire**, HUD *Skills* / K; saved on this device): **4 skill quick slots** (R F C X · LT + face buttons · the touch buttons), **4 spell quick slots** (1 2 3 4, or R F C X on the spell page after tapping Z · LB + face buttons · the touch buttons on the spell page) and the **ability wheel**: 8 more slots for either. Pick a slot, then a card; it moves there and whatever was there swaps back. Quick slots always hold their own kind; ✕ (or right-click) empties a wheel slot. *Practice: no cooldowns, free spells* is at the bottom.

## Weapon skills
Fifteen original skills (eleven sword, four bow), four on the quick slots and more on the wheel (Grimoire / K; saved on this device). Each has a cooldown (landed sword hits shave a little off it) and takes the **colour and element** you have selected, spreading it where it lands (Ember sets grass alight, Frost freezes water, and so on). Most skills carry **hyper armour** (hits still hurt but don't break the move); a dash cancels a skill only in its recovery. Timing follows Elden Ring's weapon arts: a readable wind-up that coils and holds for a beat, a fast strike, a held impact pose, then a weighty recovery.
- **Earthsplitter** — leap and slam: a shockwave, a dust wall, a ring of stone spikes bursting out of the ground and glowing cracks that cool; an aftershock follows. From the air it becomes a dive.
- **Crescent Rend** — a wide cut that throws a crescent of force 17 m forward, piercing everything and leaving a glowing gash.
- **Cyclone Waltz** — two heavy, steerable sword turns (each one gathers, whips through the fast part of the turn, then settles), dragging foes in, then a planted finishing cut that bursts outward with hitstop.
- **Rising Fang** — a rising slash that launches foes into the air and carries you up after them (air slashes follow up).
- **Meteor Lunge** — a charged thrust that blinks through a line of foes (sonic rings, afterimages); the cuts open a beat later.
- **Thousand Cuts** — a storm of blade cuts fills the space around the nearest foe ahead, then all of them burst at once.
- **Storm Brand** — plant the blade in a rune circle; five bolts of your element strike the nearest foes.
- **Iron Vow** — a guard stance; a blow landing inside it is blocked and answered with a dashing cross-cut counter.
- **Rampant Leap** — a crouch, then a high bound toward the foe ahead with the blade overhead, and a cleave and ring of force where you land.
- **Gale Step** — vanish into a cut straight through a line of foes and out the far side (untouchable while dashing); a beat later the wind of it throws every foe cut aside.
- **Sunder** — a slow, unstoppable two-handed chop (the wind-up walks in on the foe). It goes through guards and shells, stuns, and leaves foes **SUNDERED**: every hit on them does 25% more for 6 s.
- **Arrow Rain** (bow) — loose one arrow high; a storm of arrows of your element falls over the target and keeps falling after you move on. They count as area hits (rooted foes: CAUGHT, or WILDFIRE with Ember).
- **Tri-Shot** (bow) — snap the bow up and loose three arrows in a spread.
- **Pinning Shot** (bow) — a heavy arrow that pins its target to the ground for 3 s (big foes a moment); pinned counts as rooted.
- **Skyhook Shot** (bow) — a barbed arrow that yanks a small or medium foe up and hangs it for 3 s; shoot it again to SKEWER it.
Bow skills fire real arrows (they stick, splash and carry your element) but don't refill Essence the way your own shots do.
The Grimoire has a *Practice* switch (no cooldowns, free spells). Effects come from `src/actors/vfx.js` (shockwave rings, dust walls, domes, light pillars, stone spikes, cooling cracks and scars, crescent waves, cyclones, lightning, cut lines, streak sparks, sigils), plus a screen flash and a chromatic pulse on big impacts.

## Camera and visibility
- **Views:** **N** switches between **Isometric** (the game view) and **Third person** (over the right shoulder). The Dev panel *View* also has **Top-down**. In isometric, middle-drag orbits the camera; the wheel zooms in both.
- **Third person camera:** the mouse looks around (the pointer is captured; click the game to capture it again, Esc frees it). Gamepad: right stick. On touch **View** is in the ☰ menu (on PC it is on the HUD bar).
- **Third person aiming: the crosshair decides the trajectory.** Each arrow is solved to land on the point under the crosshair: ground, the water surface (frost there makes ice), a rock, a trunk. Third person has its own ballistics (the isometric lob is unchanged): the camera ray picks the point, and the arrow is a **physical projectile**: it leaves the bow pointing straight at the crosshair point (45 m/s tap, 65 m/s full draw, 80 m/s perfect), then gravity pulls it down and quadratic air drag slows it, so close shots are fast and punchy and longer shots drop more and more (the path line shows exactly where it goes). Hits carry the arrow's speed: a close, fast hit does full damage and shoves hard, a long slowed one lands softer. With an assist or lock target the launch is raised just enough to meet its chest (toggle: *Assist / lock corrects for drop*). A red crosshair means a rock, trunk or wall would stop the arrow first. Everything is tunable in **Dev panel › Bow**: three speeds, gravity, air drag, impact, speed-affects-damage, drop correction, Reset bow. Aim assist reaches 35 m. While drawing, a thin dashed **arrow path** shows where the arrow will fly and land; Dev panel *Arrow path (3rd person)*: **Clear**, **Faint** (default) or **Hidden**. Aim at the ground near your feet to shoot straight down; at open sky the arrow flies along the view and falls naturally. A target the crosshair passes close to (not one behind an obstacle it rests on) pulls the shot onto its chest, leading it if it moves; the pull reaches 35 m and gets tighter with distance. A tap or a half draw wanders a little (up to ~1°, shown by the spread of the reticle); a full draw is dead on. A red reticle means something between the bow and the crosshair point (a rise in the ground, a prop) would stop the arrow. The manual trajectory controls (wheel, touch slide, RB + stick, D-pad) are only used in isometric; the ground aim line is hidden in third person. Drawing the bow **aims down sights**: the camera moves in close and out over the right shoulder and narrows a little (more at full draw), so the Knight, his arms and the bow sit in the lower left and never cover the crosshair (looking down at the ground, it swings further out). Arrows converge on the crosshair point. The reticle spreads at the start of a draw, closes as it fills, glows at full draw and warms in the perfect window. Leaves and branches between the camera and the Knight or the crosshair are thinned out (the see-through circle, always on in third person).
- **Third person on touch (CoD Mobile style):** left thumb moves; **drag anywhere on the right side to look**; the **Bow** button draws while held and turns the camera while you drag it (release to shoot, tap = quick shot). Looking slows a little while drawing and over a target.
- **Animation Lab** (menu → Animation Lab, or `animlab.html`): the Knight on a lit stage with a free camera (drag to orbit, wheel / pinch to zoom, view presets), every move on a loop — Idle, Walk, Run, Sprint, Bow, Bow walk, Combo, Heavy, Jump, Dash — with slow motion, pause / frame step, a turntable and a sword drawn / sheathed toggle. The floor scrolls at his travel speed, so a sliding foot is easy to spot.
- **The Knight's movement** is a battle-worn warrior's: hips low and knees never locked, leaning into the walk, the weight dropping onto each heel (the left lands a little heavier, an old injury), head steady, short heavy arm swing in armour, a pumping run; a bladed, breathing idle that shifts its weight and scans. The bow is drawn level: the arrow runs at jaw height, the bow arm near horizontal, the draw elbow straight back behind the arrow. A drawn sword is carried low with the tip trailing back, and the scabbard rides flat behind the hip, clear of the legs. Proportions: true-size head, longer and heavier legs, broader chest.
- **Dev panel** (` or the Dev button) is sorted into tabs: **Controls · Bow · Camera · World · Enemies · Bosses · System**, with short notes under the less obvious settings and a reset per section; it remembers the last tab.
- **Controls (☰ menu → Controls, also in the Dev panel):** look sensitivity for **mouse**, **touch** and **gamepad** (third person), a separate **while drawing the bow** multiplier, **Aim assist on/off** (off = no auto-target on taps, no pull onto enemies, no slow-down over them, no hover snap; tools still auto-target), and the **Arrow path** (clear / faint / hidden). Settings are saved.
- **Lock on** (T / middle-click / R3 / touch *Lock*): picks the enemy nearest the centre of the view. The camera frames you and it, the Knight keeps facing it and **strafes** or backs away instead of turning, swings and arrows go to it, and a white dot marks it. Flick the mouse or right stick sideways to switch target. Press again to release; it also drops when the target dies (it jumps to the next one) or is over 30 m away. Pressing it with nothing to lock recentres the third-person camera behind you. Lock on works in isometric too.
- While you draw, the lens eases in a little (Dev panel *Draw zoom*) and the camera slides toward and, if needed, pulls back to keep **where the arrow will land** on screen (flat line end or lob landing). It eases back after the shot.
- **Boss fights:** in isometric the camera leans toward the boss (at most 4.5 m, so the Knight stays near the centre) and zooms out only as far as needed to keep the Knight and the whole boss, feet to top, clear of the HUD (1x up close, up to 1.6x when far apart), easing in and out. In third person the camera keeps its shoulder view and pulls back with the boss's size (furthest for the Golem), sits a little higher so the boss shows above the Knight, and backs off further within ~6 m; locked on, it tilts up toward a tall or flying boss and the lock dot sits on its upper body.
- **Behind trees, rocks, props or cliffs** (isometric view only; third person has no outline) the Knight shows **through them as a cool, ghosted version of himself** (his own armour colours, dimmed, with a soft pale rim; Torchlight-style occlusion ghosting). Dev panel *Knight behind objects*: ghost (default), ghost + see-through circle, or see-through only.

## Phone fullscreen
iPhone/iPad: Safari → Share → *Add to Home Screen*, then launch from the Home Screen. Android: tap Fullscreen or install the app.

## Updates (testing on a phone)
The main menu shows the running build. **Check for updates** compares it with the build live on GitHub Pages (`version.json`); **Update now** / **Force refresh** clears the offline cache and reloads the new code. The app also checks quietly on launch and when it returns to the foreground.

Before each commit run `node tools/stamp.mjs "short note"`. It writes the build id and gives every module URL a content hash in the import map, so phones never keep running stale modules.

## Layout
- `index.html` — menu + HUD; `src/main.js` boots everything.
- `src/logic/` — pure game logic (no Three.js), unit-tested with `npm test`.
- `src/render/` — terrain, water, foliage, sky, props, particles, post-processing, biome presets.
- `src/actors/` — the Knight (procedural model + cloth cape), player controller, weapon skills and the cast runtime (`skills.js`), spells (`spells.js`, rules and data in `src/logic/spells.js`, loadout in `src/logic/loadout.js`) and the VFX library (`vfx.js`). UI: `src/ui/skillbar.js` (quick slots), `wheel.js` (ability wheel), `grimoire.js` (the panel).
- `src/sandbox/island.js` — sandbox island layout (zones, paths, ponds, props).
- `classic/` — the original 2D prototype ("Classic levels").
