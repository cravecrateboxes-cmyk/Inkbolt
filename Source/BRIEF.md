# INKBOLT — Build Brief for a Comic-Style Browser FPS

This brief is for the model that builds the game's base and then improves it round by round until a beta ships. It is the third game from the studio that made **Boltstorm** (and briefed **Bolt Brigade**), so it uses the same pipeline (Blender via `bpy`, three.js r128, one quantized GLB per family, single-file offline build, CrazyGames / Poki / itch.io zips) and the same quality bar. Read the whole brief before writing code. Every number in it lives in a data table so it can be tuned later; where this brief gives a number, use it as the starting value.

**Working title: INKBOLT.** Tagline for stores: "Clear the town. Crush the trash bots."

**Logo concept (for later artwork):** the word INKBOLT set in Archivo Expanded Black, all caps, on an ink-black machined plate with 45-degree chamfered corners. The "O" is replaced by a hex bolt head seen from above, with a round bullet hole punched through its centre and a black ink splat bursting out of the hole onto the plate. The splat uses the same shape as the in-game wall splat decal. A short hazard-stripe tab in Pop Teal and ink sits on the plate's lower-left chamfer. The whole plate has a 6 px ink outline and a flat, offset-free cel shadow underneath (a flat darker tone, not a drop shadow). The mark must still read at 64 x 64 px: at that size it collapses to the bolt head with the splat.

---

## 1. Vision and core loop

**Vision.** INKBOLT is a fast, bright, first-person shooter that looks like a comic book come to life: flat pastel worlds, thick black outlines, cel-shaded light, and walls that take black ink splats and round bullet holes. A plague of trash robots (crawling tin cans, bin-lid gunners, bottle bombers, dumpster bruisers) has overrun ordinary places: a kid's bedroom, a kitchen counter, a school classroom, a warehouse grocery store, a military base. You clear each level zone by zone; every robot drops gems, every cleared zone opens a gate along a painted trail, and every fifth level ends with a giant trash boss with its own trick. Between levels you spend gems on upgrade cards, and new weapons arrive on a steady schedule, so each level feels like a step up. It runs at 60 fps on a laptop and a good phone, offline from one HTML file, with sound effects and no music.

**Core loop (5 steps).**
1. **Enter a zone.** The gate behind you shuts, robots drop in from chutes and trash cans, the zone counter shows how many are left.
2. **Fight.** Shoot, throw grenades, slash, use cover; robots telegraph every attack. Hits leave ink splats; robots collapse into black silhouettes and drop gems.
3. **Clear and advance.** When the last robot in the zone dies, loose gems fly to you, the gate rolls up, and teal trail arrows light the path to the next zone. Repeat until the exit hatch.
4. **Cash in.** The results card counts gems (double them with an optional ad), then the Upgrade Bench offers three stat cards at a time; buy what you can afford.
5. **Next level.** The game auto-saves, a new weapon or robot is introduced if one is due, and the next level loads. Every fifth level is a boss.

---

## 2. Look and feel

**One-sentence look (decide-before-you-design rule):** *a bright comic-book town printed with thick ink, where every hit leaves a black splat and every robot is made of recognisable trash.* The ink splat and the hex bolt are the devices the art and UI are built around.

### 2.1 Palette (global and Toy Town defaults)

| Name | Hex | Use |
|---|---|---|
| Ink | `#15121C` | Outlines, UI plates, splats, robot death silhouettes, all body text on light |
| Paper White | `#FFFDF7` | UI text on ink, crosshair, clouds |
| Cream Sky | `#FFF1D6` | Horizon band of the sky dome (3D only, never a UI background) |
| Sky Blue | `#8ED2FF` | Upper sky, water, ammo-box tints in the world |
| **Pop Teal (accent)** | `#12C7B6` | The studio accent for this game: active slot, focus rings, trail arrows, gate lights, hazard tab |
| Tangerine | `#FF8A3D` | Shop fronts, crates, warm props |
| Bubblegum | `#FF7FB0` | Billboards, awnings, Shard gems |
| Sand Yellow | `#F6D57A` | Ground, sand, lot paint |
| Lattice Purple | `#8A6CD8` | Water-tower legs, steel towers, cool props |
| Health Green | `#5BCF4A` | Health bar fill |
| Ammo Blue | `#2F7BEA` | Ammo box in HUD |
| Alert Red | `#F0443A` | Eliminated card, damage arcs, boss tells, low health |
| Amber | `#FFB21E` | Flat accent stripe on weapon viewmodels, core hit markers, robot "alert" antenna light |
| Gunmetal | `#2B2A33` | Weapon bodies and gloves (dark, chunky) |
| Shadow Tint | `#5E4F8C` | Colour multiplied into the darkest toon band (shadows read purple, not grey) |

Gems: Chip `#12C7B6` (teal), Shard `#FF7FB0` (pink), Core `#FFC23A` (gold). Each theme has its own four-colour palette (see section 6); Ink, Paper White, Pop Teal, Alert Red and the HUD colours never change.

Robot body colours (readable silhouettes at 30 m): Crawler tin `#C9CFD6` with rust `#D9663B`; Gunner bin green `#4FA36A`; Bomber bottle blue `#3E86D8`; Tosser jar orange `#F08A2E`; Shieldbot steel `#7D8796` with Tangerine shield; Drone can red `#E2483D`; Bruiser dumpster green `#2F7F5E`; Bin Hive lid grey `#6E7480`.

### 2.2 Outline and shading rules
- **Every** mesh (world, robots, weapons, pickups, clouds) has an ink outline made by the inverted-hull method baked in Blender (section 3.3). Target thickness: 2.5 px at 5 m on a 1080p screen; world props 1.5 to 3 cm hull offset, robots 1.5 cm, viewmodel 0.6 cm.
- Inside silhouettes, add **ink crease lines** only on hard edges above 50 degrees (modelled as thin black strips or palette-texture lines), never on every edge.
- Shading is **3-band cel**: `MeshToonMaterial` with a 3-pixel gradient map, NearestFilter, values 0.62 / 0.84 / 1.0. The darkest band is multiplied by Shadow Tint.
- **Soft flat shadows:** static props get shadow shapes baked into vertex colour in Blender (AO bake, then posterised to 2 steps). Dynamic objects get a flat ink blob shadow at 30% opacity. On the High preset only, one directional shadow map (1024, 30 m box around the player) for robots, no PCF filtering.
- No specular highlights, no environment reflections, no bloom, no SSAO, no depth of field. Comic flatness is the look; it is also the performance plan.
- Fog: linear, theme-coloured, start 45 m, end 120 m, so far geometry fades to a flat colour like a printed backdrop.

### 2.3 Typography
One family, as with Boltstorm: **Archivo** (variable, `wdth` 62 to 125, `wght` 100 to 900), embedded as a Latin-subset woff2.
- Display: Archivo at `wdth` 125, `wght` 900, all caps, letter-spacing 0. Used for the logo, banners, big numbers (timer, ammo, health, gems, prices).
- Text: Archivo at `wdth` 100, `wght` 600. Sentence case. Used for descriptions, settings labels, card text.
- Numbers: `font-variant-numeric: tabular-nums` everywhere a number changes.
- Size scale (px, phone to desktop via `clamp`): 13, 15, 18, 22, 30, 44, 68. Minimum on any screen: 13 px. No tiny spaced-out labels above headings.

### 2.4 HUD layout (desktop reference 1920 x 1080; all offsets inside `env(safe-area-inset-*)`)

| Element | Position | Spec |
|---|---|---|
| Scoreboard | Top centre, 16 px from top | Ink plate 280 x 56, chamfer 10 px. Left: "ZONE 2/4". Centre: timer `03:12` (display 30 px). Right: robots left, e.g. "7 LEFT". Below it a row of zone pips (filled teal for cleared). |
| Kill feed | Top right, 16 px in | Up to 4 entries, each a 36 px ink plate: weapon icon (inline SVG), robot name, gem gain "+2" with gem glyph. Slide in from the right in 120 ms, hold 4 s, fade 300 ms. |
| Gem counter | Top left | Gem glyph plus total, display 22 px. Pulses 1.0 to 1.12 scale on gain. |
| Health | Bottom left (desktop), top left under gems (phone) | Plate 280 x 30 with Health Green bar, number in display 26 px. Below 30 HP the bar turns Alert Red and the plate edge pulses at 2 Hz. |
| Ammo | Bottom right (desktop), above the fire button (phone) | Ammo Blue box 150 x 72 with ink outline: magazine count display 44 px, reserve "/ 120" text 18 px. Grenade icons (frag and flash counts) on a small plate to its left. |
| Weapon slots | Bottom centre (desktop), right edge column above the action buttons (phone) | One 56 x 44 plate per owned slot with key number in the corner. Active slot rises 6 px and gets a teal top edge. |
| Crosshair | Screen centre | Four white ticks, 6 px long, 2 px wide, 1 px ink outline, base gap 4 px; gap widens with current spread. Hit marker: white X for a hit, Amber X for a core hit, a thicker X with a 1-frame ink flash for a kill. |
| Damage arcs | Around the crosshair, 120 px radius | Red ink arcs pointing toward the attacker, 0.8 s. |
| Eliminated card | Upper centre | Alert Red plate with ink outline: "ELIMINATED BY" (text 15 px), robot name (display 44 px), the robot's silhouette icon, "Back in 3" countdown, "Retries left 2". |

The HUD hides whenever any overlay (pause, results, bench, settings) is open.

### 2.5 Animation feel
- **Snappy with overshoot.** UI elements enter with scale 0.92 to 1.04 to 1.0 over 160 ms; buttons press down 2 px and scale 0.985.
- **Weapon kick:** spring with stiffness 220 and damping 18 on viewmodel position and rotation; camera recoil returns over 0.18 s.
- **Screen shake:** 0.15 degrees on rifle and SMG shots, 1.5 degrees on explosions within 6 m, decaying over 0.25 s. A "Screen shake" setting can turn it off.
- **Hit-stop:** 35 ms freeze on melee hits and on killing a Bruiser, Bin Hive or boss phase.
- **Robot deaths:** the robot pops 0.3 m up, turns into a flat ink-black silhouette instantly, tips over in 0.5 s, then fades and sinks over 0.6 s while 3 to 6 black can and bolt chunks scatter. This is the reference video's "drop to black silhouette and fade", applied to robots.
- **Impacts:** every bullet that hits the world leaves a decal: a round bullet hole (black disc with a Paper White curl rim) plus, for 1 in 3 shots and every explosion, a black ink splat (4 shapes, 3 sizes). Ink puffs (flat black particles) on robot hits.
- **Comic words:** only for explosions and boss phase changes, from a fixed atlas of six hand-lettered words (BLAM, KRUNCH, CLANG, FWOOM, ZAP, KA-CHUNK). Never on ordinary hits.

### 2.6 What must NOT appear
- No realistic gore, no blood or blood-coloured fluid, no dismemberment of anything living. Robots break into cans, bolts and ink.
- No human, animal or living-body enemies; nothing modelled on a living body (no torsos, limbs shaped like arms, heads, hands, tails). Robots are built from trash: cans, bins, bottles, jars, lids, carts, dumpsters.
- **No faces and no eyes** on any robot or boss, and no sensor layouts that read as eyes (no pairs of glowing dots). Sensors are bars, strips, slots and antenna lights.
- **No horns** on bosses. Use antennae, exhaust stacks, crane arms, cart handles.
- No real brands, logos or real weapon model names. The grocery store is an invented warehouse club ("Stockpile Club").
- No music. No emoji. No text-wall tutorials. No lorem ipsum, no invented reviews or player counts.

---

## 3. Art and asset pipeline (Blender)

### 3.1 Setup
- Install Blender from the Python package (`pip install bpy`), as Bolt Brigade's brief notes; the Blender website may be blocked.
- All models are built **procedurally** by one script, `Source/blender/build_assets.py` (as Boltstorm's `blender_assets.py` did), split into functions per family so a single family can be rebuilt: `python build_assets.py --family bots`.
- Every model uses **one palette texture** (64 x 64 PNG, nearest filtering) per family. UVs point at palette cells; no painted textures except the decal atlas (512 x 512: 4 splats, 2 bullet holes, 6 comic words, scope ring) and HUD icons (inline SVG in the HTML).
- Modelling style: chunky, slightly oversized, bevelled (bevel modifier, 2 segments, 1 to 3 cm) with chamfered corners on machined parts and visible rivets/bolts, to tie into the studio family.

### 3.2 What to model

| Family (GLB) | Contents | Triangle budget per asset (including outline hull) |
|---|---|---|
| `fps-weapons.glb` | **Arms:** one shared rig of chunky gloves (4-finger work gloves, Gunmetal with Amber cuff stripe) and short sleeves, skinned to 22 bones. **Weapons:** Pip, Hand Cannon, Twin Tap, Buzz, Whisk, Hornet, Rivet, Triplet, Long Tom, Brick, Needle, Can Cannon, Fire Axe, Katana, each with a detachable magazine or shell part and sockets. **Throwables:** Frag Can, Pop Flash. **Projectiles:** rocket, Tosser jar, Gunner bolt. **Pickups:** Chip, Shard and Core gems, ammo box, health can, grenade crate, weapon pedestal. | Arms 3,000. Pistols 1,500. SMGs 2,000. Rifles 2,500. Needle 3,000. Can Cannon 3,000. Axe 1,000. Katana 900. Grenades 400. Rocket 300. Gems 60 / 120 / 200. Pickups 300. Pedestal 600. |
| `fps-bots.glb` | Crawler, Gunner, Bomber, Tosser, Shieldbot, Drone, Bruiser, Bin Hive. Each split into rigid parts for instancing (see 4.6). | Crawler 1,200. Gunner 2,000. Bomber 1,400. Tosser 2,000. Shieldbot 2,400. Drone 1,200. Bruiser 3,200. Bin Hive 2,400. |
| `fps-bosses.glb` | Skimmer, Dumpster Tank, Cart Colossus, Compactor Prime, each split into named moving parts. | 12,000 to 20,000 each. |
| `fps-kit-<theme>.glb` (one per theme) | That theme's wall, floor, cover, landmark and decoration pieces mapped to the ASCII level symbols (section 5.12), plus its gate and exit hatch variants. | Small prop 50 to 300. Medium prop 300 to 1,200. Landmark (water tower, bed, fridge, ski lift) 1,500 to 4,000. Whole unique kit at most 40,000. |
| `fps-common.glb` | Sky dome, cloud puffs (3 shapes), trail arrow, zone gate base, spawn chute, ink chunk set (6 pieces). | Sky 400. Cloud 300. Others under 300. |

Scene totals: at most 200,000 visible triangles on phones and 400,000 on desktop; at most 80,000 triangles of static level geometry visible per zone.

**Arms and weapon animations** (Blender actions on the arms rig, one set per weapon, named `<WEAPON>_<Action>`): `Idle` (loop, 2 s), `Draw` (0.3 s), `Holster` (0.2 s), `Fire` (one cycle), `Reload` (length equal to the weapon's reload time; the game rescales it when Quick Hands changes reload speed), `Sprint` (loop), and for melee `Swing1`, `Swing2`, `Swing3`, `Charge`, `Block`. Throwables: `Throw` (0.45 s) and `Cook` (loop).

**Sockets** (empties exported in the GLB): `MUZZLE`, `EJECT`, `MAG`, `SCOPE` on weapons; `CORE` (the weak point) and `GUN` on robots; `HAND_R`, `HAND_L` on the arms.

### 3.3 Outline method (baked)
For each mesh: duplicate it, add a Solidify modifier (thickness equal to the family's hull offset from section 2.2: 1.5 to 3 cm for props, 1.5 cm for robots and bosses, 0.6 cm for the viewmodel; offset -1; **flip normals on**), assign the palette cell for Ink, and join it back into the same object. With back-face culling on, the flipped shell shows only as an outline behind the model. This keeps **one mesh, one material, one draw call** per part, works with InstancedMesh, and needs no post-processing pass. The hull's vertex colour alpha is 0, and a small `onBeforeCompile` patch on the toon material skips lighting where alpha is 0, so the hull stays pure Ink.

### 3.4 Export
- One GLB per family, Y-up, modifiers applied, no cameras or lights, vertex colours on, tangents off.
- Compress with `quantize_glb.py` (KHR_mesh_quantization, proven in Boltstorm and supported by the r128 GLTFLoader). Optional: try `gltfpack -cc` (meshopt); adopt it only if it saves at least 30% and the meshopt decoder (about 20 KB) is shipped too.
- Size targets: weapons 1.2 MB, bots 0.6 MB, bosses 0.8 MB, each theme kit 0.35 MB, common 0.2 MB. The first download (code, three.js, fonts, common, weapons, bots, the Toy Town kit for the title scene and the Bedroom kit for level 1) stays under 6 MB.
- Naming: `BOT_CRAWLER_Body`, `BOT_CRAWLER_Leg`, `BOSS_SKIMMER_Shell`, `WPN_RIVET`, `WPN_RIVET_Mag`, `KIT_BEDROOM_Wall`, `KIT_BEDROOM_Landmark_Bed`. The loader finds parts by these names; the unit tests check every name the game asks for exists.

---

## 4. Technical plan

### 4.1 three.js version
**Pin r128**, as Boltstorm did, from `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js` during development and copied locally at build time. r128 has everything this game needs: `MeshToonMaterial` with `gradientMap`, `InstancedMesh` with `instanceColor`, `GLTFLoader` with KHR_mesh_quantization, `BufferGeometryUtils.mergeBufferGeometries`, and `examples/js` script files that load without a bundler. A newer version is not justified: it would mean ES modules and import maps, which complicate the single-file offline build, and nothing in this plan needs WebGPU or newer features.

### 4.2 Scene and asset loading
- **Boot:** show the title plate on a flat Ink background immediately (under 300 ms), then load in this order: `fps-common`, `fps-weapons`, `fps-bots`, the title-scene kit (`toytown`). Title scene appears when those are ready.
- **Per level:** load that level's theme kit when the player picks Continue or a level (show a short ink-wipe transition with a progress bar on the plate); prefetch the next level's kit during the Upgrade Bench. Bosses load when the first boss level is reached.
- The single-file build embeds every GLB as base64 and decodes it with `GLTFLoader.parse`; the upload builds load GLBs from `assets/` with `GLTFLoader.load`. Same code path after the ArrayBuffer is in hand.
- **Two scenes, two cameras:** the world scene with the player camera (FOV from settings, 70 to 100), and a viewmodel scene with its own camera at a fixed 58 degree FOV rendered after `renderer.clearDepth()`, so weapons never clip into walls and FOV changes don't distort the arms.
- Only the **current zone, the next zone and the trail between them** are visible; other zone groups have `visible = false`.

### 4.3 Collision
- **World:** every level piece registers one or more axis-aligned boxes (AABB) from the ASCII layout (section 5.12). Boxes go into a uniform grid with 2 m cells for lookup.
- **Player:** a capsule, radius 0.35 m, height 1.7 m, eye height 1.55 m. Resolve against AABBs with a sweep in up to 3 iterations per frame; step-up 0.35 m; slopes are ramps modelled as stepped boxes no steeper than 0.35 m per 0.6 m.
- **Robots:** circles on the XZ plane versus AABBs, plus soft separation between robots (push apart at 60% overlap per frame). Drones use spheres and a fixed hover height.
- **Shots:** hitscan rays tested analytically against robot capsules (body) and spheres (core) and against AABBs; no `Raycaster` against meshes. Projectiles (rockets, jars, grenades, Gunner bolts) step as spheres each frame with gravity where needed; grenades bounce with restitution 0.35.
- Fixed timestep 1/60 s for physics with up to 4 sub-steps per frame; rendering uses the latest state.

### 4.4 Enemy AI states

| State | Enter when | Behaviour | Exit to |
|---|---|---|---|
| Spawn | Dropped from a chute or trash can | 0.8 s telegraph (chute shakes, ink puff), invulnerable, cannot act | Idle or Alert |
| Idle / Patrol | No target | Wander between 2 to 4 authored points at 40% speed | Alert on sight or sound |
| Alert | Sees player (120 degree cone, 25 m, line of sight checked every 0.2 s, staggered across robots) or hears a shot within 20 m | Antenna light flashes Amber for a 0.4 s reaction delay | Chase |
| Chase | Has target | Follows the zone flow field (below) toward the player | Attack windup when in range and holding an attack token |
| Keep distance | Gunner, Tosser, Drone | Strafes to stay 8 to 16 m away, prefers cover cells | Windup |
| Windup | About to attack | Clear tell: body flashes Paper White twice, part extends (gun raises, lid lifts), 0.35 to 0.9 s by type | Attack |
| Attack | Windup done | Fires, lobs, slams or charges | Recover |
| Recover | After attack | 0.4 to 1.2 s, cannot attack, takes normal damage | Chase |
| Stagger | Takes at least 25% max HP in one hit, or a melee charged hit | 0.6 s stunned, knocked back | Chase |
| Blinded | Caught in a Pop Flash | Stops attacking, spins slowly, takes x1.25 damage, 3.5 s (1.5 s if facing away) | Chase |
| Dead | HP at or below 0 | Death silhouette sequence, drop gems | Removed to pool |

- **Navigation:** each zone has a 0.5 m grid built from its AABBs. A flow field toward the player's cell is recomputed by BFS every 0.25 s (zones are at most 40 x 40 m, so at most 6,400 cells). Robots follow the field and use straight lines when they have line of sight.
- **Attack tokens:** at most `3 + floor(level / 5)` robots may be in Windup or Attack at once (bosses do not use tokens). This keeps fights readable and fair.
- **Spawn rules:** never within 6 m of the player, never within 4 m in the player's view, never inside a box.

### 4.5 Object pooling
Pre-allocate at load, never allocate during play: hitscan tracers 64, enemy projectiles 96, rockets 8, grenades 8, decals 256 (ring buffer, oldest recycled), gems 240, ink-puff and spark particles 320 (one instanced quad mesh), robot chunk pieces 96, comic words 6, robot instances per type 40, corpses per type 16, damage arcs 6, kill-feed rows 4. Vectors and matrices are module-level scratch objects.

### 4.6 Instancing
- Each robot part (`Body`, `Leg`, `Gun`, `Lid`, `Shield`, `Rotor`) is one `InstancedMesh` with capacity 40. A Crawler is 1 Body instance plus 4 Leg instances. Part matrices are composed from the robot's transform plus procedural animation (leg bob, lid flap, rotor spin), like Boltstorm's rigid-part bots.
- `instanceColor` drives the 60 ms Paper White hit flash and the Ink death colour.
- Corpses use a separate black, unlit, transparent InstancedMesh per type with a per-instance opacity attribute (added with `onBeforeCompile`).
- Gems are one InstancedMesh (three gem types share one mesh at three scales with instance colours). Clouds, decals and blob shadows are one InstancedMesh each.
- Static level geometry is **merged per zone** into one or two meshes with `mergeBufferGeometries` (all kit pieces share the theme palette material).

**Draw-call budget (phone): 120 maximum, target 70.** Sky 1, clouds 1, static zones 2 to 6, gates 2, decals 1, blob shadows 1, robot parts up to 20, corpses up to 8, projectiles 3, gems 1, particles 2, pickups 2, boss 4 to 8, viewmodel 3 to 5.

### 4.7 Performance guard
- Measure the rolling average frame time over 2 s.
- If it is above 18.5 ms for 3 s, step down one tier; if below 12 ms for 10 s, step up one tier, at most once per level, and never back to a tier that already failed this session.

| Tier | Pixel ratio | Shadow map | Decal cap | Particles | Fog end | Robot cap on screen |
|---|---|---|---|---|---|---|
| High (desktop default) | min(dpr, 2) | On (1024) | 256 | 100% | 120 m | 40 |
| Medium (phone default) | min(dpr, 1.5) | Off | 160 | 70% | 100 m | 32 |
| Low | 1.0 | Off | 96 | 50% | 80 m | 24 |
| Potato | 0.85 | Off | 64 | 35% | 60 m | 20 |

Settings has Graphics: Auto (the guard runs), High, Low (guard off, fixed tier). Targets: 60 fps at 1280 x 720 desktop on integrated graphics; 60 fps on an iPhone 12 / Pixel 7 class phone at Medium.

### 4.8 File layout

Source (many small files, for clarity and tests):
```
Inkbolt/Source/
  blender/build_assets.py        procedural Blender models, one function per family
  blender/quantize_glb.py        mesh quantization (from Boltstorm)
  assets/*.glb                   exported GLBs
  src/data/weapons.js            weapon table (section 5.2)
  src/data/enemies.js            robot and boss tables
  src/data/upgrades.js           upgrade cards
  src/data/unlocks.js            unlock-by-level table
  src/data/levels.js             levels 1-20 and theme palettes
  src/data/zones/*.txt           ASCII zone layouts
  src/core/damage.js  gems.js  upgrades.js  saves.js  levelgen.js  rng.js   (pure logic, no DOM; runs in Node)
  src/game/render.js  player.js  weapons.js  ai.js  bosses.js  fx.js  audio.js  zones.js  input.js  platform.js
  src/ui/hud.js  menus.js  ui.css
  src/index.src.html             shell, fonts, markup
  tools/build.py                 concatenates src into the shipped files and makes the zips
  tools/standalone.py            the single-file offline build
  tests/unit/*.test.js           node:test unit tests
  tests/e2e/*.spec.js            Playwright smoke, screenshots, performance
```

Shipped upload build (few files, each zip uploads as it is):
```
index.html        markup, CSS, fonts (base64 woff2) and all game code inline
three.min.js      r128
GLTFLoader.js     r128 examples/js
three-LICENSE.txt
assets/           the GLB files (common, weapons, bots, bosses, one per theme)
```

---

## 5. Systems in detail

### 5.1 Movement and jump

| Parameter | Value |
|---|---|
| Walk speed | 6.0 m/s |
| Sprint speed | 9.0 m/s (Shift; weapon lowers, cannot fire; 4 s stamina, refills in 2 s after 1 s rest) |
| Ground acceleration / friction | 60 m/s^2 / 10 per second |
| Air control | 35% of ground acceleration |
| Jump velocity | 6.2 m/s (about 1.07 m apex) |
| Gravity | 18 m/s^2 |
| Coyote time / jump buffer | 0.10 s / 0.12 s |
| Step-up height | 0.35 m |
| Landing dip | camera dips 4 cm per 1 m fallen, max 12 cm, springs back in 0.2 s |
| Head bob | 1.2 cm vertical at walk, 2.0 cm at sprint; "Head bob" setting can turn it off |
| Fall damage | none |
| Mouse look | 0.0022 rad per pixel at sensitivity 1.0; vertical clamp +/-88 degrees |

### 5.2 Weapons

Spread is the cone half-angle in degrees (hip / aimed). Recoil is vertical kick in degrees per shot plus a random horizontal kick. Moving adds +50% spread, being airborne adds +100%. "Inf" reserve means the weapon never runs dry. RPM is rounds per minute. All values live in `src/data/weapons.js`.

| # | Weapon | Class / slot | Damage | Rate (RPM) | Spread | Recoil | Reload (s) | Mag / reserve | Sound layers | Unlock level |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Pip | Pistol, semi / 1 | 18 | 300 | 0.8 / 0.3 | 1.2, +/-0.3 | 1.1 | 12 / Inf | click transient, 2.4 kHz noise snap, short bright tail | 1 |
| 2 | Hand Cannon | Pistol, revolver / 1 | 55 | 110 | 0.5 / 0.15 | 4.0, +/-0.8 | 2.2 | 6 / 36 | 120 to 50 Hz thump, noise crack, metal ring | 8 |
| 3 | Twin Tap | Pistol, 2-round burst / 1 | 16 x2 | 220 bursts/min | 1.0 / 0.4 | 0.9 per shot | 1.3 | 16 / 96 | double tick, tight snap, slide clack | 16 |
| 4 | Buzz | SMG, auto / 2 | 11 | 900 | 2.2 / 1.2 | 0.5, +/-0.4 | 1.6 | 30 / 180 | fast buzz noise, low rattle, casing ticks | 3 |
| 5 | Whisk | SMG, compact auto / 2 | 8 | 1,100 | 3.2 / 2.0 | 0.35, +/-0.6 | 1.4 | 40 / 240 | thin high buzz, tin rattle | 10 |
| 6 | Hornet | SMG, precision auto / 2 | 14 | 750 | 1.4 / 0.6 | 0.6, +/-0.25 | 1.8 | 32 / 192 | sharp snap, mid thud, bolt clack | 17 |
| 7 | Rivet | Rifle, auto / 3 | 22 | 600 | 1.4 / 0.4 | 0.9, +/-0.3 | 2.0 | 30 / 180 | punchy crack, low body, rivet-gun clank | 5 |
| 8 | Triplet | Rifle, 3-round burst / 3 | 26 x3 | 1,000 in burst, 0.32 s cycle | 1.0 / 0.25 | 0.8 per shot | 2.2 | 24 / 144 | three cracks, rising pitch, burst-end clack | 11 |
| 9 | Long Tom | Rifle, semi marksman, 1.5x aim zoom / 3 | 60 | 240 | 0.6 / 0.05 | 2.8, +/-0.4 | 2.4 | 10 / 60 | heavy crack, long tail, bolt slap | 13 |
| 10 | Brick | Rifle, heavy auto, -10% move speed / 3 | 26 | 500 | 2.0 / 0.8 | 1.1, +/-0.5 | 3.4 | 60 / 240 | deep chug, metal stomp, belt rattle | 18 |
| 11 | Needle | Sniper, bolt action, 3.5x scope / 4 | 160 | 45 | 4.0 hip / 0 scoped | 6.0 | 3.0 | 5 / 25 | huge crack, 0.6 s echo tail, bolt cycle | 9 |
| 12 | Can Cannon | Rocket launcher / 5 | 140 direct + 120 splash | 40 | 0.3 | 5.0 | 2.6 | 1 / 8 | whoosh launch, hiss trail loop, boom on hit | 12 |
| 13 | Frag Can | Grenade / Q | 150 splash (5 m) | throw 0.45 s | n/a | n/a | n/a | carry 3 | tin pin pop, bounce clinks, boom | 4 |
| 14 | Pop Flash | Flash-bang / Q | 10 (10 m) + blind | throw 0.45 s | n/a | n/a | n/a | carry 2 | pin pop, sharp bang, high ring | 6 |
| 15 | Katana | Melee / 6 | 45 (third hit x1.6) | 0.38 s per swing | arc 100 degrees, 2.6 m | n/a | n/a | n/a | air swish, steel ring on hit | 7 |
| 16 | Fire Axe | Melee / 6 | 75 (charged 150) | 0.75 s per swing | arc 70 degrees, 2.3 m | n/a | n/a | n/a | heavy whoosh, crunch, metal clang | 14 |
| 17 | (open) Shotgun "Scrapper" | Slot 9 reserved | 9 x 9 pellets | 70 | 6.0 / 4.5 | 3.5 | 0.5 per shell | 6 / 36 | boom, pump clack | Endless, 25 |

**Damage formula** (`src/core/damage.js`, unit tested):
`damage = base x (1 + 0.15 x HeavySlugs) x falloff(distance) x hitZone x crit x blindBonus`
- `hitZone`: core hit x1.75 (Needle x2.5, Long Tom x2.0); body x1.0; Shieldbot shield absorbs damage into shield HP first.
- `falloff`: pistol full to 15 m then linear to 60% at 35 m; SMG full to 10 m then to 50% at 25 m; rifle full to 30 m then to 70% at 60 m; sniper none.
- `crit`: chance 0% base (+6% per Crit Chip level), x2 damage.
- `blindBonus`: x1.25 on blinded robots.
- Level difficulty is not in this formula; robots scale through their HP (section 5.7).

**Feel rules:** first shot after 0.4 s of not firing is perfectly accurate (spread x0.25). Recoil climbs over the first 6 shots of auto weapons and recovers at 12 degrees per second. Each weapon draws in 0.3 s and holsters in 0.2 s. Reload can be cancelled by switching weapons. Aim (right mouse) zooms FOV by 0.85 (Long Tom 0.67), slows move to 70%, and uses the aimed spread.

**Carrying:** one weapon per class (pistol, SMG, rifle, sniper, rocket, melee), chosen in the Garage. Slots 7 and 8 choose which grenade Q throws (Frag or Flash); slot 9 is reserved for future weapons. Mouse wheel cycles owned slots; F does a quick melee with the equipped melee weapon (or a 20-damage shove if none). Ammo, grenades and health refill at every level start; ammo boxes in zones and a 20% ammo drop chance on kills keep you supplied.

**Unlock table** (`src/data/unlocks.js`): `{1:['pip'],3:['buzz'],4:['frag'],5:['rivet'],6:['popflash'],7:['katana'],8:['handcannon'],9:['needle'],10:['whisk'],11:['triplet'],12:['cancannon'],13:['longtom'],14:['fireaxe'],16:['twintap'],17:['hornet'],18:['brick'],25:['scrapper']}`. A newly unlocked weapon sits on a pedestal at the start of Zone 1 of its level with a one-line card ("New: Buzz SMG. Press 2."); it is auto-equipped if its slot was empty.

### 5.3 Grenades and the flash-bang
- **Throw:** Q throws at 18 m/s along the view direction plus 4 degrees up; hold Q to cook (fuse ticks shown as a ring on the HUD icon) and release to throw. Frag fuse 2.2 s, Pop Flash fuse 1.5 s. Grenades bounce (restitution 0.35) and roll to a stop.
- **Frag Can:** 150 damage at the centre, falling off linearly to 0 at 5 m (Blast Wrap upgrade +20% radius per level), blocked by AABBs between centre and target (partial cover x0.5). Self-damage at 35%, capped at 35.
- **Pop Flash, robots:** every robot within 10 m with line of sight to the detonation is Blinded for 3.5 s (1.5 s if facing away). Bosses take a 1.0 s stagger instead and are then immune to flash for 20 s.
- **Pop Flash, player:** if the detonation is within 12 m, in line of sight and within 70 degrees of the view direction, a Paper White overlay covers the screen at `opacity = (1 - d/12) x angleFactor`, holds for up to 1.6 s, then fades over 1.5 s; all SFX duck by 12 dB with a filtered high-noise ring (non-musical). The Flash Shield upgrade cuts duration by 30% per level. A **Reduce flash** setting caps the overlay at 60% and replaces solid white with an ink-hatch pattern.

### 5.4 Melee (Katana and Fire Axe)
- Hit check: all robots in the arc and range at the active frame; the first target takes full damage, others take 60%.
- **Lunge assist:** if a robot is within 3.2 m and 25 degrees of the crosshair, the swing slides the player up to 1.2 m toward it.
- **Katana:** windup 0.08 s, active 0.10 s, recovery 0.20 s; a 3-hit combo (third hit x1.6 and a 2 m lunge) if the next click comes within 0.5 s. Right mouse **blocks**: 60% less frontal damage; the first 0.2 s of a block is a **parry** that reflects Gunner and Drone bolts back at their shooter for double damage.
- **Fire Axe:** windup 0.18 s, active 0.12 s, recovery 0.45 s. Hold for 0.8 s to **charge**: x2 damage, 6 m/s knockback, guaranteed Stagger. One axe hit breaks any Shieldbot shield outright.
- Melee hits trigger 35 ms hit-stop and a CLANG decal on the robot instead of a bullet hole.

### 5.5 Sniper zoom (Needle)
- Right mouse (or the mobile Scope button) toggles the scope in 0.22 s: FOV becomes base / 3.5, the viewmodel hides, and a comic scope ring (ink ring with crosshair lines, from the decal atlas) frames the screen.
- Look sensitivity scales by `zoomFOV / baseFOV`. Sway: 0.15 degree figure-eight at 0.5 Hz; hold Shift while scoped to steady for up to 2 s (then 1 s cooldown).
- Hitscan with pierce 2 (passes through two robots, 30% less damage each). Core hits x2.5.
- On mobile while scoped, releasing the fire button fires (aim with the right drag, then lift).

### 5.6 Rocket splash (Can Cannon)
- Projectile at 28 m/s with no gravity, sphere radius 0.15 m, 2 s life.
- On impact: 140 to the robot hit directly, plus splash `120 x (1 - d/4)^0.7` within 4 m (Blast Wrap +20% radius per level), blocked by cover (x0.5 if the centre-to-target ray hits an AABB).
- Self-damage 35% of splash, capped at 35; knockback impulse up to 9 m/s away from the centre, so rocket jumps work.
- Leaves a large ink splat and the FWOOM comic word; 1.5 degree screen shake within 6 m.

### 5.7 Robot enemies

HP and damage scale per level: HP multiplier `1 + 0.06 x (L - 1)` up to level 40 (x3.34 at L40), then `3.34 + 0.03 x (L - 40)`; damage multiplier `min(3, 1 + 0.04 x (L - 1))`.

| Robot | Built from | First level | HP (L1) | Speed (m/s) | Attack | Damage | Gems | Notes |
|---|---|---|---|---|---|---|---|---|
| Crawler | Dented tin can on 4 spring legs | 1 | 30 | 5.0 | Lunge bite after 0.35 s windup | 8 | 1 Chip | Comes in packs of 3 to 6; zigzags |
| Gunner | Wheelie bin with a pipe gun | 2 | 55 | 3.0 | 3-bolt volley, bolts at 22 m/s (dodgeable) | 6 per bolt | 2 Chips | Keeps 8 to 16 m, uses cover |
| Bomber | Fizzing bottle on a roller | 3 | 25 | 4.2 | Rushes, 0.6 s fuse flash, explodes (3 m) | 35 | 2 Chips | Shoot it early: its blast also hurts robots |
| Tosser | Jar-head catapult on treads | 4 | 60 | 2.6 | Lobs a jar that bursts into an ink puddle (2.5 m, 2 s) | 20 + 5/s | 3 Chips | Red ring marks the landing spot 0.8 s ahead |
| Drone | Soda can with a 4-rotor lid | 6 | 35 | 4.5 (flying) | Strafing bolt bursts | 5 per bolt | 3 Chips | Hovers 3 m up; one rocket splash kills groups |
| Shieldbot | Steel bucket behind a stop-sign shield | 7 | 90 + shield 150 | 2.4 | Shield bash 0.6 s windup | 18 | 1 Shard | Shield blocks frontal shots; flank it, grenade it, or axe it |
| Bruiser | Dumpster on piston legs | 8 | 260 | 2.2, charge 9.0 | Slam (3 m) or charge with a 0.9 s floor-scrape tell | 25 slam / 30 charge | 1 Shard + 3 Chips | Staggers only from charged axe, rocket direct hit or 25% chunk |
| Bin Hive | Overflowing trash can, stationary | 11 | 200 | 0 | Spits a Crawler every 6 s (max 3 alive from it) | n/a | 2 Shards | Lid flips open to show its core during each spawn |

Gem types: **Chip = 1, Shard = 5, Core = 25.** Gem drops scale with level: `extra Chips = floor(L / 4)` added to every Shard-tier robot.

### 5.8 Bosses (every 5 levels)

All bosses are big trash robots, faceless and hornless, each with one readable tell before its big attack and a glowing core that opens during a vulnerable window. Damage to the closed shell is x0.25; to the open core x1.5 (sniper x2.5). Each boss has 3 phases at 100%, 66% and 33% HP; each phase change triggers 35 ms hit-stop, a KA-CHUNK word, and a short shell-blowout.

| Boss | Level | HP | Gems | Arena | Mechanic | Tell | Vulnerable window |
|---|---|---|---|---|---|---|---|
| **Skimmer** (pool-cleaner robot built from a pump, hoses and folded lounge chairs) | 5 (Pool) | 2,500 | 2 Cores + 2 Shards | Pool deck with an empty deep end and lounge-chair cover | **Hose sweep:** a water jet sweeps the deck at knee height; jump it or hide behind chairs. Phase 2 adds a second hose; phase 3 floods the deep end (slows you 40% in water). | Hose nozzles flash Amber and a hiss rises for 1.0 s | Pump lid lifts for 3 s after each sweep |
| **Dumpster Tank** (tracked dumpster with three exhaust stacks and a mortar tube) | 10 (Military Base) | 4,500 | 3 Cores + 3 Shards | Parade ground with sandbag walls and two hangars | **Mortar rings:** lobs 3 to 5 shells; red rings mark impacts 1.2 s ahead. Destroy all 3 exhaust stacks (400 HP each) to force the lid open. Lid opening also releases 4 Crawlers. | Mortar tube tilts up with three clanks | Lid open 5 s after the stacks are gone (stacks regrow in phase 3) |
| **Cart Colossus** (a giant built from welded shopping carts around a checkout conveyor core) | 15 (Stockpile Club warehouse) | 7,000 | 4 Cores + 4 Shards | Long warehouse aisles with tall shelves | **Aisle charge:** charges down an aisle; if it hits a shelf end it is stunned for 4 s. Phase 2 drops Bomber bottles from its basket; phase 3 charges twice in a row. | Wheels spin up with a screech and sparks for 1.1 s; its target aisle's floor lights Alert Red | Conveyor core exposed while stunned |
| **Compactor Prime** (a walking trash compactor with a magnet crane arm and a scrap antenna) | 20 (Recycling Plant) | 11,000 | 6 Cores + 6 Shards | Square pit with conveyor edges | **Magnet pull:** the arm pulls the player 4 m/s toward it for 2.5 s and catches grenades and rockets (they detonate harmlessly on the magnet). **Compaction:** each phase moves the pit walls 4 m inward. Phase 3 alternates pull and a 360 degree slam ring you must jump. | Magnet coil glows Pop Teal and hums (noise band) for 1.0 s; slam ring is preceded by the body rising 1 m | Crusher plate opens for 3 s after each slam |

After level 20 the four bosses rotate on every fifth level with +35% HP per loop and one added modifier per loop (faster tells by 10%, an extra add wave, or a shorter vulnerable window by 0.5 s, minimum 2 s).

### 5.9 Zones and trail gates
- A level is an ordered list of zones `Z1 ... Zn` joined by trail segments 8 to 20 m long. Each zone has an **entry trigger**, one to three **waves**, an **exit gate** (a hazard-striped roll-up shutter in the theme's colours with two Pop Teal lights), and authored spawn points.
- **Entering a zone:** the player crosses the entry trigger; the gate behind closes in 0.6 s (keeps robots contained, stops backtracking); wave 1 spawns after 1.0 s.
- **Waves:** the next wave spawns when the alive count drops to 2 or fewer (or after 25 s). Bin Hive children count toward the zone.
- **Clearing:** when the zone's last robot dies: 0.4 s pause, all loose gems in the zone fly to the player, the gate rolls up over 1.2 s with a heavy shutter sound, and **painted trail arrows** light up along the ground in Pop Teal toward the next zone, one every 2 m, in sequence.
- **Exit:** the last zone's gate opens onto the **exit hatch**; stepping in ends the level. In boss levels, the last zone is the boss arena; its gate opens only when the boss dies.
- Checkpoints: the player's respawn point is the entry trigger of the current zone.

### 5.10 Gem drops and pickup
- Each robot drops its gems at death with a small pop (upward 3 to 5 m/s, random spread), bouncing once.
- **Magnet:** gems within 2.5 m (Gem Magnet +50% per level) fly to the player at 14 m/s. Gems never despawn; zone clear vacuums them all.
- **Level-clear bonus:** `15 + 5 x L` gems. **No-death bonus:** +25% of gems earned in the level. **Replays** of cleared levels pay 50% gems.
- Gem Press upgrade adds +10% per level to robot drops (rounded down per robot, minimum 1 extra on Shard-tier robots).
- Expected income: level 1 about 45 gems, level 5 about 150, level 10 about 280, level 20 about 600.

### 5.11 Upgrade cards (the Upgrade Bench)

Modelled on Boltstorm's list: stat cards with a category band, a name, a plain effect with a number, and level pips. After each level the **Upgrade Bench** shows three random cards that are not at max level. Each card shows its gem price. Buy one and a fresh three are drawn; you may buy up to 3 cards per visit while gems last. **Reroll** costs 10 gems (+10 for each further reroll in the same visit). **Save gems** leaves the bench. Upgrades belong to the save slot and persist across levels.

Price: `cost = round5(base x 1.5^currentLevel)`.

| ID | Category | Card name | Effect per level | Max | Base cost |
|---|---|---|---|---|---|
| `dmg` | Weapon | Heavy Slugs | +15% weapon damage | 6 | 40 |
| `reload` | Weapon | Quick Hands | +15% reload speed | 4 | 30 |
| `recoil` | Weapon | Steady Grip | -15% recoil | 4 | 30 |
| `spread` | Weapon | Tight Choke | -12% spread | 4 | 30 |
| `mag` | Weapon | Deep Mags | +20% magazine size (rounded up) | 4 | 35 |
| `core` | Weapon | Core Finder | +15% core-hit damage | 4 | 40 |
| `crit` | Weapon | Targeting Chip | +6% chance to deal double damage | 5 | 45 |
| `blast` | Weapon | Blast Wrap | +20% explosion radius (grenades, rockets) | 3 | 45 |
| `edge` | Weapon | Edge Hone | +20% melee damage | 4 | 35 |
| `hp` | Chassis | Armor Plating | +20 max health | 6 | 35 |
| `regen` | Chassis | Nanite Welders | Repair 1.5 health per second after 3 s without damage | 3 | 50 |
| `speed` | Chassis | Servo Legs | +8% move speed | 4 | 35 |
| `jump` | Chassis | Spring Boots | +15% jump height; level 3 adds a double jump | 3 | 40 |
| `leech` | Chassis | Salvage Protocol | Each kill repairs 3 health | 3 | 45 |
| `magnet` | Module | Gem Magnet | +50% gem pickup range | 3 | 25 |
| `press` | Module | Gem Press | +10% gems from robots | 5 | 50 |
| `cans` | Module | Spare Cans | +1 grenade carried (both types) | 3 | 40 |
| `flash` | Module | Flash Shield | -30% flash-bang blind time on you | 2 | 25 |
| `stamina` | Module | Sprint Cells | +25% sprint stamina | 3 | 25 |

Card copy rule: the effect line always contains its number and says what changes ("+15% weapon damage"), and the card shows current to next value ("Damage 115% to 130%").

### 5.12 Level construction (ASCII zones)
Zones are authored as ASCII grids, 1 character = 1 m, at most 40 x 40, in `src/data/zones/*.txt`. Symbols: `#` wall (3 m), `=` low wall (1 m), `c` crate (1 m cube), `C` container (2 x 2 x 2.5 m), `T` landmark (theme hero prop, uses its own footprint), `p` decoration slot (no collision), `S` robot spawn, `P` entry, `G` exit gate, `a` ammo box, `h` health can, `^` ramp up. Each theme kit maps symbols to its own meshes (bedroom: `#` = bookshelf or bedroom wall, `c` = toy block, `C` = toy chest, `=` = book stack, `T` = the bed). "Tiny" themes scale props x6 around the player so a kitchen counter reads as a cliff.

### 5.13 Death and respawn
- Player health 100 (+20 per Armor Plating).
- At 0 HP: the view tips and goes to grey-tinted ink, the Eliminated card shows "ELIMINATED BY [robot name]" and a 3 s countdown. The player respawns at the current zone's entry with full health and 2 s of protection; the zone resets (its robots respawn at full health; collected gems stay).
- **Retries:** 3 per level, shown on the card. When they run out, the **Fail screen** offers Retry level (from the level-start save), **Revive** (rewarded ad, once per level attempt: respawn on the spot at 60% health with 3 s protection, no zone reset), and Trail Map.
- Death hooks `Plat.stop()` when the card appears and `Plat.start()` on respawn.

### 5.14 Save and load
- Storage: CrazyGames data module when present, `localStorage` otherwise (Boltstorm's `Store` object), keys prefixed `inkbolt.`. Every write also keeps a `.bak` copy of the previous version; on a parse failure, load the backup.
- **Up to 3 slots** (`inkbolt.slot1` to `inkbolt.slot3`). Starting a new game with 3 full slots asks which to replace (with a confirm step).
- **Auto-save** at every level start (after the Upgrade Bench) and after each Bench purchase, so bought upgrades are never lost.
- Slot schema (version field for migrations):
```json
{"v":1,"id":1,"level":7,"highest":6,"gems":182,"upgrades":{"dmg":2,"hp":1},
 "loadout":{"pistol":"pip","smg":"buzz","rifle":"rivet","melee":"katana","grenade":"frag"},
 "stats":{"kills":412,"deaths":3,"time":1835,"coreHits":120},"seed":918273,"saved":1730800000000}
```
  Owned weapons are derived from `highest` and the unlock table, not stored.
- Settings (`inkbolt.settings`): `{sfx:true, mouseSens:1.0, touchSens:1.0, fov:85, invertY:false, graphics:"auto", shake:true, headBob:true, reduceFlash:false}`.

### 5.15 Sound (effects only, no music)
- **No music anywhere**, same rule as Boltstorm: no menu theme, no level loops, no melodic stings. UI sounds are short noise ticks and mechanical clicks, not tones in a sequence.
- All SFX are synthesised in WebAudio at load (as Boltstorm's `tn()` and `nz()` helpers did) and cached as `AudioBuffer`s, so no audio files ship.
- **Layering:** every gunshot is 3 layers (transient click 5 ms, filtered noise body 40 to 120 ms, mechanical or tail layer) as listed in the weapon table, with +/-4% random pitch per shot. Reloads are 2 to 3 clacks timed to the animation (mag out, mag in, slide or bolt). Robots: servo whine while moving (one shared loop per type, gain by nearest robot), tin footstep clanks, a can-crunch and bolt-rattle on death. Gates: a heavy shutter roll plus a latch clunk. Gems: a dry glassy tick, pitch rising +1 semitone per gem within 0.5 s, capped at +6.
- **Mix:** master bus with a compressor; at most 24 voices, oldest quiet voice stolen first; stereo panning by direction (equal-power `StereoPannerNode`, not HRTF, for phone performance) and distance gain falling to 0 at 40 m. Flash-bang ducking per section 5.3.
- The Sound effects switch mutes the master bus; ads mute it too (section 8).

### 5.16 Levels after 20 (generator)
`src/core/levelgen.js` builds level L > 20 from a seeded generator (`mulberry32(slotSeed ^ L)`):
- Theme: rotate through all 18 theme kits in a fixed shuffled order per slot.
- Zone count: `min(7, 4 + floor((L - 20) / 10))`. Zones are picked from the authored template library (at least 30 ASCII zones from levels 1 to 20), mirrored or rotated, and re-skinned by the theme kit.
- Enemy budget per zone: `8 + 1.6 x L` points; costs Crawler 1, Bomber 1.5, Gunner 2, Drone 2, Tosser 2.5, Shieldbot 4, Bruiser 6, Bin Hive 7; at most 2 Bruisers and 1 Bin Hive per zone.
- **Validation** (reject and reseed up to 10 times): a path exists from `P` to `G` (BFS on the nav grid); every spawn is at least 8 m from `P`; at least 4 cover pieces; no spawn enclosed by walls; at least one ammo box per zone.
- Every fifth level is a boss level (section 5.8 rotation).

---

## 6. Level plan (levels 1 to 20)

Enemy mix counts are totals across the level; "Unlocks" are weapons granted at the start of that level (section 5.2). Palettes are four hex colours per theme: main, secondary, accent prop, ground.

| L | Theme | Scale | Zones | Enemy mix | Unlocks | Boss | Theme palette |
|---|---|---|---|---|---|---|---|
| 1 | Kid's Bedroom (toy box spill) | Tiny | 3 | 18 Crawler | Pip | | `#8ED2FF` `#FFB4CF` `#FFD45E` `#C79A6B` |
| 2 | Backyard (grass, fence line, garden hose) | Tiny | 3 | 16 Crawler, 4 Gunner | | | `#7FD36B` `#FFFFFF` `#FF8A3D` `#B98A5A` |
| 3 | Kitchen (counters, fridge, cereal boxes) | Tiny | 3 | 14 Crawler, 6 Gunner, 3 Bomber | Buzz | | `#FFF0A8` `#5FC6E8` `#F0443A` `#E9D3B0` |
| 4 | Classroom (desks, chalkboard, globe) | Tiny | 4 | 14 Crawler, 6 Gunner, 4 Bomber, 2 Tosser | Frag Can | | `#2F6B4F` `#F6D57A` `#FF7FB0` `#D7B98E` |
| 5 | Pool (deck, slide, lounge chairs) | Full | 3 + arena | 12 Crawler, 6 Gunner, 4 Bomber, 2 Tosser | Rivet | **Skimmer** | `#5BD3F0` `#FFFFFF` `#FF8A3D` `#F6D57A` |
| 6 | Mountains (pine slopes, cabins, rope bridge) | Full | 4 | 12 Crawler, 6 Gunner, 4 Bomber, 3 Tosser, 4 Drone | Pop Flash | | `#7AA7E0` `#3F8F6A` `#FF8A3D` `#E8E2D2` |
| 7 | Hospital (wards, curtains, vending machines) | Full | 4 | 12 Crawler, 6 Gunner, 4 Bomber, 2 Tosser, 4 Drone, 2 Shieldbot | Katana | | `#BFEFE6` `#FFFFFF` `#F0443A` `#DDE6EA` |
| 8 | Toy Town (the reference town: shops, water tower on purple lattice legs, fenced yard, billboards) | Full | 4 | 12 Crawler, 8 Gunner, 4 Bomber, 3 Tosser, 4 Drone, 2 Shieldbot, 1 Bruiser | Hand Cannon | | `#FF8A3D` `#FF7FB0` `#8A6CD8` `#F6D57A` |
| 9 | Arctic Land (ice floes, igloo huts, snow walls) | Full | 4 | 12 Crawler, 8 Gunner, 5 Bomber, 3 Tosser, 5 Drone, 3 Shieldbot, 2 Bruiser | Needle | | `#DFF4FF` `#7FB8F0` `#FF8A3D` `#FFFFFF` |
| 10 | Military Base (sandbags, hangars, watch towers) | Full | 3 + arena | 12 Crawler, 8 Gunner, 5 Bomber, 4 Tosser, 4 Drone, 3 Shieldbot, 2 Bruiser | Whisk | **Dumpster Tank** | `#9FB06A` `#E8D9A8` `#F0443A` `#C9B68A` |
| 11 | Car Park and Billboards (the reference parking lot) | Full | 5 | 14 Crawler, 8 Gunner, 6 Bomber, 4 Tosser, 5 Drone, 3 Shieldbot, 2 Bruiser, 1 Bin Hive | Triplet | | `#8ED2FF` `#FF7FB0` `#FFD45E` `#9AA0AA` |
| 12 | Stockpile Club (warehouse grocery floor, giant aisles, pallet stacks) | Full, huge | 5 | 16 Crawler, 8 Gunner, 6 Bomber, 4 Tosser, 6 Drone, 4 Shieldbot, 2 Bruiser, 1 Bin Hive | Can Cannon | | `#FF6B4A` `#FFF0A8` `#2F7BEA` `#D9D4C7` |
| 13 | Construction Site (girders, cement mixers, cranes) | Full | 5 | 14 Crawler, 10 Gunner, 6 Bomber, 5 Tosser, 6 Drone, 4 Shieldbot, 3 Bruiser, 1 Bin Hive | Long Tom | | `#FFC23A` `#8A6CD8` `#F0443A` `#C8B9A0` |
| 14 | Bowling Alley (lanes, pin racks, ball returns) | Full | 5 | 14 Crawler, 10 Gunner, 6 Bomber, 4 Tosser, 6 Drone, 5 Shieldbot, 3 Bruiser, 2 Bin Hive | Fire Axe | | `#2C2A6E` `#FF7FB0` `#12C7B6` `#E8C68E` |
| 15 | Stockpile Club Warehouse (loading docks, freezer aisle) | Full, huge | 4 + arena | 14 Crawler, 8 Gunner, 6 Bomber, 4 Tosser, 6 Drone, 4 Shieldbot, 2 Bruiser, 1 Bin Hive | | **Cart Colossus** | `#BFE6FF` `#FF6B4A` `#FFD45E` `#CFCFCF` |
| 16 | Rooftops (water tanks, AC units, plank bridges) | Full | 5 | 16 Crawler, 10 Gunner, 6 Bomber, 5 Tosser, 8 Drone, 5 Shieldbot, 3 Bruiser, 2 Bin Hive | Twin Tap | | `#8ED2FF` `#FF8A3D` `#8A6CD8` `#BDB3A6` |
| 17 | Arcade (cabinets, prize counter, ball pit) | Full | 5 | 16 Crawler, 10 Gunner, 7 Bomber, 5 Tosser, 8 Drone, 5 Shieldbot, 4 Bruiser, 2 Bin Hive | Hornet | | `#3A2F7A` `#12C7B6` `#FF7FB0` `#5B4F9E` |
| 18 | Storm Drain (pipes, grates, shallow water) | Full | 6 | 18 Crawler, 10 Gunner, 8 Bomber, 5 Tosser, 8 Drone, 6 Shieldbot, 4 Bruiser, 2 Bin Hive | Brick | | `#6FB7A8` `#A9C9D6` `#FFC23A` `#7D8C8A` |
| 19 | Junkyard (car stacks, tyre walls, crane magnet) | Full | 6 | 18 Crawler, 12 Gunner, 8 Bomber, 6 Tosser, 8 Drone, 6 Shieldbot, 5 Bruiser, 3 Bin Hive | | | `#D9663B` `#8A6CD8` `#F6D57A` `#A6927A` |
| 20 | Recycling Plant (conveyors, sorting chutes, bale stacks) | Full | 4 + arena | 16 Crawler, 10 Gunner, 8 Bomber, 6 Tosser, 8 Drone, 6 Shieldbot, 4 Bruiser, 2 Bin Hive | | **Compactor Prime** | `#4FA36A` `#12C7B6` `#FFB21E` `#B4BCB8` |

**Theme kits: 18.** Car Park and Billboards (L11) reuses the Toy Town kit with a lot-and-billboard variant; Stockpile Club floor (L12) and warehouse (L15) share one kit with a loading-dock variant. Every other row has its own kit.

Pacing targets: level 1 takes 3 to 4 minutes, mid levels 6 to 8 minutes, boss levels 8 to 10 minutes. Tuning target: level 1 is cleared on the first try by 90% of players, levels 6 to 9 by 65%, each boss by 50% on the first try. After 3 failed attempts on one level, robot damage drops 10% for that level only (silent).

---

## 7. Menus and screens

Menu quality bar: Boltstorm's (staged 3D title scene, premium buttons with bevel, hover and press states and keyboard focus, saved-run cards, real settings switches). Studio-family UI: ink machined plates, 45-degree chamfered corners (`clip-path`), hazard-stripe details in Pop Teal and Ink, Archivo only, Paper White text. INKBOLT's own look: a 3 px ink outline around every plate and a flat cel "under-plate" (the plate repeated 4 px lower in a darker tone, as a printed shadow, not a blurred one), plus small ink-splat corner marks on primary buttons.

| Screen | Contents |
|---|---|
| **Title** | Staged 3D scene: the Toy Town parking lot under the water tower at bright noon, puffy outlined clouds drifting. Five robots (Crawler, Gunner, Bruiser, Bomber, Drone) stand in a loose line **facing the player** 8 to 14 m away, idling (antenna lights blink, lids rattle, the Drone bobs). The camera is first person, holding Pip in the viewmodel with idle sway; the mouse or device tilt adds 2 degrees of parallax. Logo plate top left. Buttons: **Continue** (newest slot, if any), New game, Trail map, Garage, Settings. Below Continue, up to 3 Continue cards. In portrait, the camera pulls back 3 m and widens to keep all five robots in frame. |
| **Continue cards** | One card per slot: "Level 7 · Hospital", gem total, "Saved 12 min ago" (Boltstorm's `ago()`), a small theme colour strip, and a delete control with a confirm step. |
| **Trail Map** | A comic map drawn as a dotted ink trail across theme "islands": 20 level nodes, boss nodes twice the size with the boss silhouette. Cleared nodes show the best time; locked nodes are ink-hatched; the next node pulses Pop Teal. Tapping a cleared node offers Replay (50% gems). After level 20 the trail continues with generated nodes, five shown ahead at a time. |
| **Garage (loadout)** | One row per class (pistol, SMG, rifle, sniper, rocket, melee, grenade). Each owned weapon is a plate with its render, name, and four stat bars with numbers (damage, fire rate, handling, range). Tap to equip. Locked weapons show an ink silhouette and "Unlocks at level 9". A second tab lists owned upgrades with levels. |
| **Level intro** | Ink-wipe in, theme name, "Level 7", zone count, and a one-line card for any new weapon or robot ("New robot: Shieldbot. Flank it, or break the shield with the axe."). |
| **Pause** | **Resume is always the first and topmost button.** Then Restart level, Settings, Trail map, Quit to title. Shows current level, zone, gems and the controls card. |
| **Results** | Level cleared plate: time, kills, core-hit percentage, deaths, gems earned with a breakdown (robots, clear bonus, no-death bonus). **Double gems** button (rewarded ad, shown only if ads are available). Next: Upgrade Bench. Boss levels add the boss render and a KA-CHUNK. |
| **Upgrade Bench** | Three upgrade cards (section 5.11) with category band, name, effect line with numbers, current to next value, level pips and price. Gem total top right. Reroll (10 gems), Save gems. |
| **Fail** | "Out of retries" plate, Retry level, Revive (rewarded, once per attempt), Trail map. |
| **Settings** | Switches and sliders: Sound effects (on/off switch), Mouse sensitivity (0.1 to 3.0, default 1.0, shows the number), Touch look sensitivity (0.1 to 3.0), Field of view (70 to 100 degrees, default 85, shows the number), Invert Y, Graphics (Auto / High / Low), Screen shake, Head bob, Reduce flash. **Reset progress** at the bottom: a red button that opens a confirm plate ("Delete all 3 save slots and settings? This cannot be undone." with Cancel focused by default and Delete). |
| **Rotate hint** | First time gameplay starts in portrait on a phone: a dismissible plate "Turn your phone sideways for a wider view." Gameplay still works upright. |

**Responsive rules (upright and sideways must never break):**
- Flexible CSS only: grid and flex, `min-width: 0`, no fixed pixel heights, `100dvh` with a `100vh` fallback, safe-area insets, `viewport-fit=cover`.
- Handle rotation live: on `resize` and `orientationchange`, re-layout every open overlay, resize the renderer, update both camera aspects and the title camera framing in the same frame. Handle the iPhone browser bar collapsing.
- Every overlay scrolls when taller than the screen; the main button stays reachable; tap targets at least 48 px; nothing under the notch or home bar.
- Phone sideways: menus use two columns (cards left, actions right). Phone upright: one column, actions at the bottom within thumb reach.
- Every menu works with keyboard (Tab, Enter, arrows, Esc) and mouse, with visible teal focus rings.
- Test viewports: 360 x 640, 390 x 844, 430 x 932, 667 x 375, 844 x 390, 932 x 430, 744 x 1133, 1280 x 720, 1920 x 1080, 2560 x 1080.

**Controls.**
- Desktop: mouse look (pointer lock on canvas click; if denied, drag to look), left mouse fire, right mouse aim / scope / block, WASD move, Space jump, Shift sprint (steady while scoped), R reload, 1 to 9 slots, mouse wheel cycle, Q grenade (hold to cook), F quick melee, Esc pause.
- Mobile: left stick (appears where the thumb lands in the left 45% of the screen; pushing past 90% sprints), right-side drag to look, Fire button (88 px, bottom right), Aim/Scope (Block when a melee weapon is out), Reload, Swap (tap cycles, hold opens a 6-slot radial), Grenade (tap throws, hold cooks, small toggle for Frag/Flash), Jump. Light aim assist on mobile only: look speed slows to 60% while the crosshair is over a robot. Buttons can be moved and resized later (not in beta scope).

---

## 8. Ads and platform layer

Reuse Boltstorm's `Plat` object (CrazyGames SDK v3 when `window.CrazyGames.SDK` exists and `__PLATFORM__ === 'crazygames'`, Poki SDK v2 when `window.PokiSDK` exists and `__PLATFORM__ === 'poki'`, plain build otherwise). The build injects `window.__PLATFORM__` and the matching SDK script tag per zip; the itch.io zip and the single-file Play build have no SDK and `Plat.ads = false` (all ad buttons hidden).

| Hook | Exact point in the game |
|---|---|
| `Plat.init()` | First thing at boot, before asset loading. |
| `Plat.loaded()` | When common, weapons, bots and the title kit are loaded and the title scene has rendered its first frame. |
| `Plat.start()` | When the level intro ends and control is given; on Resume from pause; on respawn after the Eliminated countdown; after a revive. |
| `Plat.stop()` | On pause, on the Eliminated card, on the Fail screen, on Results, on returning to any menu, and when the tab is hidden. |
| `Plat.happy()` | On each boss kill and on clearing level 20. |
| `Plat.midgame()` | When the player presses **Next level** on the Upgrade Bench, if the level just cleared is a multiple of 3 (3, 6, 9, ...). The next level loads after the promise resolves. Never during play. Skip it if the previous midgame ended less than 3 minutes ago (replays count toward the every-3rd-level rule the same as new levels). |
| `Plat.rewarded()` **Double gems** | Results screen button, once per result. On success add the level's gems again and animate the counter; on failure show "Ad not available right now" and keep the button. |
| `Plat.rewarded()` **Revive** | Fail screen button, once per level attempt. On success revive in place at 60% health with 3 s protection. |
| Cloud saves | CrazyGames `sdk.data` through `Store` (section 5.14); Poki and itch use `localStorage`. |

Ad rules: mute all audio on `adStarted` and restore after; pause the game loop; **release pointer lock before every ad** and show a "Click to resume" plate afterwards (browsers need a user gesture to lock again). Timeouts: midgame resolves after 45 s, rewarded fails after 60 s (as in Boltstorm). No dark patterns: no fake timers, no guilt text, every rewarded ad is optional.

---

## 9. Testing plan

**Unit tests** (`node --test tests/unit`, on the pure modules in `src/core` and `src/data`):
- **Damage math:** each weapon's damage at 0, 10, 25, 40, 70 m; core multipliers; Heavy Slugs levels 0 to 6; crit doubling with a fixed RNG; rocket splash at 0, 2, 4, 4.1 m and through cover; frag self-damage cap; Shieldbot shield absorption; blind bonus.
- **Unlock table:** each level 1 to 25 returns exactly the expected owned weapons; no weapon unlocks twice; every unlocked ID exists in the weapon table and the GLB name list.
- **Gem values:** each robot's drop at L1, L10, L20; Gem Press levels; clear and no-death bonuses; replay at 50%; expected level income within +/-15% of section 5.10.
- **Save slots:** create, load, overwrite, delete; 3-slot limit and replacement; corrupted JSON falls back to the backup; version migration from `v:1`; reset clears all keys.
- **Upgrades:** cost formula at each level; max-level cards never offered; three distinct cards drawn; reroll cost increments; effects applied correctly (e.g. Deep Mags 30 to 36 to 42).
- **Level generator:** 500 seeds for levels 21 to 60 all pass validation, are deterministic per seed, and respect enemy caps.

**Headless Chromium smoke test** (Playwright, served over `http://localhost`, not `file://`): for each level 1 to 20 and generated levels 21, 25, 30, load `index.html?level=N&autotest=1`. A test hook `window.__TEST__` exposes `state()`, `killZone()`, `teleport(zone)`, `damagePlayer(n)`. For every zone: kill all robots, assert the gate opens within 2 s and the trail lights, walk the trail, assert the next zone starts. Assert the level completes, results show, a save is written, no console errors or warnings, and no unhandled promise rejections. For boss levels, drive each phase via `__TEST__.bossPhase(n)`. Also test real input: simulated WASD, mouse movement, clicks and touch drags for one full zone in level 1.

**Screenshot check:** for every screen (title, Continue cards with 3 full slots, Trail Map at level 20 and 47, Garage with every weapon owned, level intro, HUD in play, Eliminated card, pause, results with a 7-digit gem total, Upgrade Bench with max-level pips, Fail, Settings, Reset confirm), capture at **phone upright 390 x 844, phone sideways 844 x 390 and desktop 1920 x 1080**, plus the full viewport list in section 7 in CI. Rotate while each screen is open and capture again. Automatic checks: no horizontal overflow (`scrollWidth <= innerWidth`), every button fully inside the viewport and safe area, tap targets at least 48 px. Then **look at the screenshots** and critique them against the design rules before calling anything done.

**Performance check:** in headless Chromium with GPU emulation and on real hardware where available, record per level: draw calls (`renderer.info.render.calls`, budget 120 phone / 200 desktop), triangles, frame time p50 and p95 over 30 s of scripted combat (target p95 under 16.7 ms on desktop; on phone-class settings under 20 ms), JS heap after 10 levels (no growth above 10%), and zero allocations in the hot loop (check GC pauses). Fail the build if the budget is exceeded.

---

## 10. Milestones

| Milestone | Scope | Done-check |
|---|---|---|
| **M1: Playable greybox** | One Toy Town level with 2 zones in greybox boxes (outlined toon shading on), player movement and jump, Pip and Buzz, Crawler with full AI states, zone gate and trail, hitscan with bullet-hole and splat decals, basic HUD (health, ammo, crosshair, timer). | Desktop and phone (touch controls) both play the level start to finish at 60 fps on a laptop; the smoke test kills both zones and sees both gates open; damage unit tests pass; no console errors. |
| **M2: Combat complete** | All 14 guns and melee weapons with their table values, animations from Blender, sounds; frag and Pop Flash; Katana and Fire Axe; Needle scope; Can Cannon splash; all 8 robot types in instanced form; gems with magnet; Upgrade Bench with all 19 cards; death and respawn; first real Blender assets (weapons, arms, bots). | A debug "armoury" level spawns each robot and lets every weapon be fired; unit tests for damage, gems and upgrades pass; draw calls under 120 with 40 robots on screen. |
| **M3: Levels 1 to 5 and the first boss** | Theme kits for Bedroom, Backyard, Kitchen, Classroom, Pool; levels 1 to 5 from ASCII zones; unlock table; level intro cards; Skimmer with 3 phases; results and auto-save. | Smoke test clears levels 1 to 5 including the Skimmer; a fresh player can reach level 5 in 25 to 30 minutes in a manual playthrough; screenshot set for HUD and boss at the three viewports reviewed. |
| **M4: Levels 6 to 20 and all bosses** | Remaining 13 theme kits (18 in total, see section 6); levels 6 to 20; Dumpster Tank, Cart Colossus, Compactor Prime; level generator for 21+ with validation; dynamic difficulty easing. | Smoke test clears levels 1 to 20 and generated levels 21, 25, 30; generator unit test passes 500 seeds; every level holds the performance budget. |
| **M5: Menus, saves, platform, polish** | Title scene, Continue cards, Trail Map, Garage, pause, results, Fail, Settings with reset confirm; 3 save slots with backups; Plat layer and ad hooks with stand-in ad code; performance guard; all SFX; juice pass (hit-stop, shake, comic words); rotate handling. | Full screenshot matrix passes automatic checks and a visual review; save/load and ad-hook tests pass with stand-in SDKs; rotation test passes on every screen. |
| **M6: Beta release package** | Single-file Play build, three upload zips, covers and logo rendered from the game's models, submission guide, README. | Each zip loads from a local http server with its stand-in SDK and plays level 1; the single file plays offline from disk; zip sizes logged; the final review checklist (section 13) is answered. |

---

## 11. Work split and model capability

This brief is written for a single frontier-level coding model that works through the whole project. Use that model for all of the work, and keep these rules:

- **Architecture and the FPS core** (movement, camera, weapon feel, viewmodel, the four bosses) get the most care. Review them before moving on.
- **Every UI, screen, HUD, menu and artwork item** must follow the design rules in section 12, and be checked by screenshot on phone (upright and sideways) and desktop.
- **Back-end systems** (Blender pipeline, damage and AI, level generation, saves, platform layer, automated tests) should be built and tested in that order, with tests written alongside each system.
- **Packaging** (build scripts, zip files, the single-file build) comes last in each round and is checked by running the built file.
- Report after each milestone which systems changed and what was tested.

---

## 12. Design rules

Download **Impeccable** (github.com/pbakaus/impeccable) and **taste-skill** (github.com/Leonxlnx/taste-skill), read their written rules, and apply them to **all artwork** (covers, key art, logo, store images, in-game models and colour), **the look of the game**, the title scene, **menus, HUD**, results and bench screens, and **all wording** players see. Skip them for pure back-end work (saves, build scripts, tests). If a skill cannot be found, download it again or ask.

**Avoid AI slop (as in the Boltstorm prompt), for everything players or store visitors see:**
- **Artwork comes from the game itself.** Render covers and key art from the real Blender models and level kits, composed on purpose: the player's Rivet in the foreground, a Bruiser and a pack of Crawlers charging across the Toy Town lot, ink splats on the wall, the water tower behind, the logo plate. Readable at thumbnail size. No generic AI images, stock scenes or random neon renders.
- **Skip the usual tells:** gradient text, glass or blurred panels, glowing neon edges on black, cream-and-terracotta UI palettes (the cream sky stays in 3D only), purple-to-blue gradients, icon-topped identical cards, small spaced-out labels above every heading, numbered 01/02/03 markers, emoji, hard offset block shadows, default fonts such as Inter or Space Grotesk, everything centred.
- **Commit to real choices:** the palette in section 2.1 with Pop Teal as the one accent, Archivo with the size scale in 2.3, flat colour fields, real hierarchy (one primary button per screen), and a point of view: comic ink on machined plates.
- **If a competitor's game could use the same screen unchanged, rework it.**
- **Look, critique, fix:** take screenshots at each viewport, critique them against both skills' rules, fix the top three problems, look again. Never call a screen done from the code alone.
- **Real wording:** short, plain, specific ("Clear the zone to open the gate"), no lorem ipsum, no invented reviews, ratings or player numbers.

---

## 13. Deliverables and round reports

**Each release** (beta and later) is one folder named **Inkbolt** with the Boltstorm layout:
- `Play Inkbolt.html`: the complete single-file game, every asset embedded, runs offline, no ads.
- `Upload to CrazyGames/`, `Upload to Poki/`, `Upload to itch.io/`: one zip each, ready to upload as they are, each carrying only that site's SDK.
- `Artwork/`: covers at 1920 x 1080, 800 x 1200 and 800 x 800, plus the logo plate as PNG (transparent) at 1024 px wide.
- `SUBMISSION-GUIDE.md`: steps per site, store title, short and long description, controls, tags, and the save and ad notes for the forms.
- `Source/`: Blender script, GLBs, game source, build tools and tests.
- `README.txt`: what each file is, in plain words.

**After every round, the builder reports back:**
1. What changed this round (features, fixes), in short bullets.
2. Test results: unit tests passed / total, smoke test per level (pass/fail), screenshot checks (pass/fail per screen and viewport), with the paths to the screenshots.
3. Performance numbers: draw calls, triangles, frame time p50/p95 at phone upright, phone sideways and desktop, for the busiest level tested, and file sizes (single file, each zip, each GLB).
4. What was not tested (for example real phones, real ad SDKs on the live sites) and why.
5. Known issues, ranked by severity.
6. Which model did which job.
7. The proposed scope of the next round, mapped to the milestone table.

---

## 14. Open questions for the user

1. **Name:** keep INKBOLT, or prefer another title?
2. **Level order:** is the order in section 6 right (home themes first, outdoor next, warehouse and plant last), or should a favourite theme come earlier?
3. **Monetisation balance:** are a midgame ad after every 3rd level, double gems on results and one revive per level the right amount, or should the first midgame wait until after level 6?
