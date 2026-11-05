# INKBOLT — complete codebase

A comic-book first-person shooter that runs from a single offline HTML file.
This folder is the entire project: every line of source, every document, every
generated asset, the vendor libraries, the store builds and the QA evidence.

- **Play it:** double-click `Play Inkbolt.html` (no server, no network, no install).
- **Rebuild it:** `node Source/tools/build.js` then `bash Source/tools/package.sh`.
- **Test it:** `cd Source && node --test tests/unit` → 79 tests.
- **Rebuild the models:** `pip install bpy` (Python 3.11), then
  `python Source/blender/build_assets.py [--family bots|weapons|bosses]`.

---

## 1. 60-second orientation

| I want to… | Go to |
|---|---|
| Play the game | `Play Inkbolt.html` |
| Read the design spec it was built against | `Source/BRIEF.md` (the 70 KB brief) |
| Read the module interfaces | `CONTRACT.md` |
| Understand the architecture | §4 below, then `Source/index.src.html` for load order |
| Change gameplay numbers | `Source/src/data/*.js` |
| Change how it looks | `Source/src/assets/*.js`, `Source/src/ui/ui.css` |
| Add a level or arena | `Source/src/data/levels.js`, `Source/src/data/zone_templates.js` |
| Understand what is unfinished | `BUILD-NOTES.md` §Known gaps, and §7 below |
| See proof it works | `qa/screens/`, `qa/int/`, `qa/gaps/` |
| Ship to a store | `SUBMISSION-GUIDE.md`, `Upload to */` |

## 2. Tree

```
INKBOLT/
├─ Play Inkbolt.html          the whole game, 4.2 MB, every asset embedded
├─ README.txt                 player-facing readme + controls
├─ CODEBASE.md                this file
├─ BUILD-NOTES.md             what shipped, what was verified, what is still wrong
├─ CONTRACT.md                module interfaces and data schemas (23 KB)
├─ NOTES-ui.md                UI/HUD implementation notes
├─ SUBMISSION-GUIDE.md        store copy, tags, upload steps
├─ three-LICENSE.txt          MIT notice for the bundled three.js r128
│
├─ Source/                    ── everything you edit ──────────────────────
│  ├─ BRIEF.md                the original 70 KB design brief (verbatim upload)
│  ├─ index.src.html          development shell: <script> tags in load order
│  ├─ preview-assets.html     standalone viewer for models/decals (dev tool)
│  ├─ preview-kits.html       every theme kit piece on one page (dev tool)
│  ├─ preview-ui.html         HUD/menu component gallery (dev tool)
│  ├─ preview-glb.html        Blender GLB viewer: turnarounds, 30 m lineup, clips (dev tool)
│  ├─ blender/                bpy pipeline: build_assets.py (--family), inklib, fam_*.py, quantize_glb.py
│  ├─ assets/                 fps-bots.glb, fps-weapons.glb, fps-bosses.glb + family palettes
│  ├─ src/
│  │  ├─ boot.js              constructs the Game, paints a hard-boot error on the plate
│  │  ├─ data/                pure tables: weapons, enemies, bosses, levels, themes…
│  │  ├─ core/                pure logic, Node-safe: rng, damage, gems, saves, levelgen
│  │  ├─ assets/              GLB loader + palette toon material; procedural kits/decals; fallbacks
│  │  ├─ game/                runtime: player, zones, weapons, ai, bosses, fx, render
│  │  └─ ui/                  HUD + menus (DOM), stylesheet, logo SVG
│  ├─ tests/unit/             the 76-test suite (node:test)
│  └─ tools/
│     ├─ build.js             inlines everything (GLBs as base64) → Play Inkbolt.html + build/*.html
│     ├─ meshopt_glb.js       optional EXT_meshopt_compression pass (kept when >= 30% smaller)
│     ├─ package.sh           build + re-zip the three store uploads
│     └─ cover.html           renders the store covers from the game's own models
│
├─ vendor/                    three.js r128 (min), BufferGeometryUtils, GLTFLoader r128, meshopt decoder, Archivo woff2
├─ build/                     the three generated store builds (index.html payloads)
├─ Upload to CrazyGames/       ready-to-upload zip
├─ Upload to Poki/             ready-to-upload zip
├─ Upload to itch.io/          ready-to-upload zip
├─ Artwork/                   store covers 1920×1080 / 800×1200 / 800×800 + logo
└─ qa/                        screenshots and headless checks (evidence, not shipped)
   ├─ screens/                the canonical 1280×720 + 390×844 screen set
   ├─ int/                    post-visual-pass captures (desktop + portrait)
   ├─ gaps/                   boss-arena and defect captures
   ├─ vm/                     viewmodel framing captures
   └─ evidence/               mid-pass measurements from the UI round
```

## 3. Size and shape

| | |
|---|---|
| Source (JS/CSS/HTML) | ~27,200 lines across 57 files |
| Shipping file | 4,207 KB, single file, zero external requests (GLBs embedded) |
| Dependencies | three.js r128 (vendored), Archivo font (vendored, subset) |
| Build | plain `<script>` files concatenated and inlined — no bundler, no transpiler |
| Tests | 79 tests in 9 suites, `node:test`, no browser needed |
| Levels | 20 authored + endless generated from 21 |

## 4. Architecture

The game is one global namespace, `INK`, assembled from immediately-invoked
files in the order listed in `Source/index.src.html`. There is no import system
and no build-time transformation: `Source/tools/build.js` reads that same list,
concatenates, inlines the CSS, the SVG logo, the font and three.js, and writes a
single HTML file. That is why a byte-identical rebuild is possible.

```
data/    tables only, no behaviour     →  INK.data
core/    pure functions, Node-safe     →  INK.core      (unit-tested)
assets/  geometry + materials          →  INK.assets    (no game state)
game/    runtime systems               →  INK.game      (needs THREE + DOM)
ui/      DOM overlay                   →  INK.ui        (reads game state only)
```

Layering rule: `data` and `core` never touch THREE or the DOM (except guarded
storage in `saves.js`), which is what makes them testable in Node.

### Module map

| File | Lines | Responsibility |
|---|---:|---|
| `src/boot.js` | 24 | entry point |
| **data** | | |
| `data/weapons.js` | 151 | 15 weapons: damage, RPM, spread, recoil, magazine, unlock |
| `data/enemies.js` | 97 | 8 robots: HP, speed, cost, behaviour tag |
| `data/bosses.js` | 79 | 4 bosses, phase thresholds, core HP |
| `data/grenades.js` | 37 | frag + flash |
| `data/upgrades.js` | 114 | 19 bench cards in 3 categories |
| `data/unlocks.js` | 60 | what level grants what |
| `data/levels.js` | 143 | 20 authored levels: theme, zones, mix, unlocks |
| `data/themes.js` | 216 | 20 palettes + kit specs |
| `data/zone_templates.js` | 2018 | 51 ASCII arenas (47 play + 4 boss), 32×32, 1 char = 1 m |
| **core** | | |
| `core/rng.js` | 128 | deterministic PRNG (mulberry-style), seeded per slot/level |
| `core/damage.js` | 186 | damage falloff, headshot/core multipliers, armour |
| `core/gems.js` | 123 | gem economy and caps |
| `core/upgrades.js` | 250 | stat stacking, draw-from-bag card selection |
| `core/saves.js` | 391 | 3 slots, backup, corrupt fallback, v1 migration |
| `core/levelgen.js` | 454 | endless levels 21+, up to 10 reseeds, validated |
| **assets** | | |
| `assets/toon.js` | 101 | 3-band toon material, baked ink hull, quality hooks |
| `assets/geom.js` | 469 | box/cylinder builders, hull baking, merge helpers |
| `assets/glb.js` | 290 | GLB families: load, dequantise, palette material, clip sampling |
| `assets/bots.js` | 417 | 8 robots from fps-bots.glb (parts, sockets, actions); procedural fallback |
| `assets/weaponmodels.js` | 543 | 15 viewmodels, gloves, throwables from fps-weapons.glb; fallback |
| `assets/kits.js` | 1501 | 78 prop kinds × 20 themes |
| `assets/common.js` | 300 | sky, clouds, trail arrow, gate, hatch, chute, gems, pickups |
| `assets/bosmodels.js` | 549 | 4 bosses from fps-bosses.glb, each with a Core part; fallback |
| `assets/decals.js` | 239 | decal atlas geometry (ink splats, holes) |
| **game** | | |
| `game/input.js` | 703 | keyboard, mouse, pointer lock, touch stick/look, slot keys |
| `game/player.js` | 589 | movement, collision slide, camera, health, stamina |
| `game/world.js` | 348 | swept collision grid + raycasting |
| `game/zones.js` | 2283 | ASCII→geometry, colliders, waves, gates, trail, pickups |
| `game/weapons.js` | 2870 | firing, spread, burst, reload, ADS, melee, throw, viewmodel |
| `game/fx.js` | 1127 | tracers, splats, puffs, comic words, hit-stop, shake |
| `game/ai.js` | 2257 | 8 robot behaviours, instanced parts, enemy projectiles |
| `game/bosses.js` | 1615 | 4 bosses, phases, tells, arena hazards |
| `game/audio.js` | 304 | WebAudio synth; no audio files exist |
| `game/render.js` | 280 | renderer, scenes, sky, quality tiers + auto-guard |
| `game/platform.js` | 110 | ad/SDK layer (CrazyGames, Poki, plain) |
| `game/game.js` | 996 | state machine, level flow, saves, gems, bench |
| **ui** | | |
| `ui/hud.js` | 541 | DOM HUD, driven per frame |
| `ui/menus.js` | 1321 | title, pause, results, bench, trail, garage, settings, fail |
| `ui/ui.css` | 928 | layout, responsive/container queries, touch layer |
| `ui/logo.svg` | 38 | wordmark, inlined at build |

## 5. Build, test, package

```bash
# rebuild the single-file game and the three store payloads
node Source/tools/build.js

# rebuild and re-zip the three upload folders
bash Source/tools/package.sh

# pure-logic tests (no browser, no WebGL)
cd Source && node --test tests/unit
```

Requires Node 18+ (the committed GLBs are embedded as they are). Rebuilding the GLBs
themselves needs `pip install bpy` on Python 3.11; nothing is fetched at build time.

**Reproducibility:** building `Play Inkbolt.html` from this source produces a
byte-identical file — SHA-256
`11b933f1b262d8b2f12aefa61184d384edab1d196521b85ad6b7cebeb4cd67b4` — and each
store zip contains exactly the matching `build/*.html` payload.

## 6. Controls

Desktop: WASD move, mouse look, Space jump, Shift sprint (can't fire),
LMB fire, RMB aim/scope/block, R reload, 1–9 slots, wheel cycle, Q grenade
(hold to cook), F melee, Esc pause.

Phone: floating left stick (push past the edge to sprint), right-side drag to
look, on-screen Aim / Reload / Swap / Grenade / Jump.

## 7. Known gaps

Carried forward from `BUILD-NOTES.md`, unchanged by packaging:

1. Art polish is uneven — the far horizon ring sits inside the fog at the High
   tier; several kit props are still simple boxes; Shieldbot and Hive are the
   weakest silhouettes.
2. An intermittent pale mass appears at bottom-centre *during* a weapon switch
   in timed captures; the settled frame is clean and the source was not found.
3. Landscape phone (844×390) abbreviates the zone label to `Z 1/3`.
4. Phone trail map: the detail panel's PLAY button sits just below the fold.
5. The Blender/GLB pipeline covers robots, weapons, pickups and bosses; theme kits
   and `fps-common` are still procedural, and the arms are rigid gloves rather
   than the brief's 22-bone skinned rig.
6. Bosses render and die, but only Skimmer (level 5) was driven to 0 HP; 10/15/20
   were confirmed spawned and sized, not fought to the end.
7. Mobile touch was exercised through the touch HUD, not real fingers.
8. Audio was not listened to; the synth engine runs clean.
9. Ads were never loaded against the live CrazyGames/Poki SDKs.

## 8. Provenance

Built in one session with a two-model split, then integrated and QA'd by hand:

- **DeepSeek V4.1 (max effort)** — engine and systems: input, player, zones,
  combat, AI, bosses, data tables, pure core, tests.
- **Claude Haiku 5.5 (xhigh)** — all art and UI: toon material, ink hulls,
  robots, weapons, theme kits, props, boss models, decals, logo, HUD, every
  menu, responsive CSS, store covers.
- **Integrator** — world collision/raycast, renderer/quality tiers, audio synth,
  platform layer, game state machine, save/bench/gem glue, build and packaging,
  all integration fixes, headless visual QA and the recoil stability fix.

The reference clip that started it is not part of this archive (27 MB video);
the brief it was interpreted into is `Source/BRIEF.md`, verbatim.
