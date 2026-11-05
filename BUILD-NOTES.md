# INKBOLT — build notes

## What shipped

`Play Inkbolt.html` — the complete game in one offline file (1.69 MB),
plus three upload builds wired to their store SDKs:

- `Upload to CrazyGames/inkbolt-crazygames.zip` (470 KB)
- `Upload to Poki/inkbolt-poki.zip` (470 KB)
- `Upload to itch.io/inkbolt-itch.zip` (470 KB)

Everything is procedural and embedded: three.js r128, the Archivo variable font,
every robot, weapon, prop, boss, decal and sound effect. There are no GLB, image
or audio files to load, and the Play build has no external script tags at all.

## Verified

| Check | Result |
|---|---|
| `cd Source && node --test tests/unit` | **76 / 76 pass** (8 suites: damage, data, gems, upgrades, saves, unlocks, levelgen, zones) |
| `node --check` on every source file | pass |
| `Play Inkbolt.html` opened from `file://` | boots to title, no console errors, no external requests |
| itch.io zip unpacked and opened | boots, title scene renders |
| Game flow (headless WebGL) | new game → intro → play → zone spawns 3 robots → kill credits stats/gems → zone clear → gate state `clear` → next zone → level complete → results → bench → purchase applies → next level loads (theme changes to backyard) |
| Screenshot sets | 1280×720 and 390×844 for title, title+continue, play, pause, results, bench, trail, garage, settings, fail |
| Renderer | one merged static mesh per zone, instanced robots/gems/decals, two-pass viewmodel, quality tiers with auto-guard |

Screenshots are in `qa/screens/`; ad-hoc art checks in `qa/`. These are QA
evidence, not shipped assets.

## Known gaps (honest list)

1. **Art polish is uneven.** The first-person weapon now reads as a comic object
   (light steel body, ink hull, amber accents) and level 1 has a floor treatment
   and a rooftop horizon, but the far horizon ring sits inside the fog at the
   High tier, and several kit props are still simple boxes. The Shieldbot and
   Hive remain the weakest robot silhouettes.
2. **Intermittent light-grey mass during a weapon switch.** A timed capture of
   the Needle occasionally shows a large pale shape at the bottom centre while
   the weapon is being drawn; the settled frame is clean. The source was not
   identified in this pass.
3. **Landscape phone scoreboard** (844×390): measured in a fresh capture — the
   three groups do not overlap, but the plate narrows the zone word to `Z 1/3`
   by design (container query under 310 px), which reads cryptically.
4. **Phone trail map**: the level detail panel's PLAY button sits just below the
   fold (measured at y=799, bottom 855, viewport 844); it is reachable by
   scrolling, but the primary action is not visible at rest.
5. **Blender GLB pipeline: robots, weapons, pickups and bosses done** (see the
   asset pass below). Theme kits and `fps-common` are still built procedurally
   in `Source/src/assets/kits.js` and `common.js`.
6. **Bosses now render and die, but only Skimmer was driven to completion.**
   All four arenas were entered and captured; 10/15/20 were confirmed spawned and
   sized, not fought to the end.
7. **Mobile touch controls were exercised with the touch HUD, not real fingers.**
   The portrait HUD was captured with the touch layout active, but there was no
   real touch emulation, so simultaneous stick + look + fire was not tested.
8. **Audio was not audited** beyond the synth engine running without console
   errors; no listening test was possible.
9. **Ads are unverified against real SDKs.** The hooks match the brief and the
   plain builds hide ad buttons; the CrazyGames/Poki scripts were not loaded.

## Visual pass (second round)

Four Claude Haiku 5.5 (xhigh) agents were run on isolated copies of the tree and
integrated one at a time, each verified by screenshot before merge:

- **Viewmodel** (`weapons.js`, `weaponmodels.js`): light-steel bodies with baked
  ink hulls, dark grips, amber accents; per-class framing at 26–27% screen height
  with zero centre-column vertices at 1280×720; hidden on the title; portrait
  pose at bottom-centre-left with a recoil clamp so the gun stays in frame during
  a burst. The arm rig is no longer drawn in first person.
- **Phone HUD + menus** (`hud.js`, `ui.css`, `_sTrail`/`_sBench` in `menus.js`):
  portrait slot column on the right edge, separated ammo/grenade plates, health
  top-left (per brief §2.4), three-column scoreboard, four-tick crosshair,
  settings that fit without scrolling, trail map labels on plates with a scroll
  cue, bench cards with current→next values and single-line actions.
- **World** (`zones.js`): per-theme floor fill, border line and pattern (rugs,
  lanes, tiles, grates, emblems) plus two rings of themed horizon silhouettes at
  54–88 m that skip the gate sightline. Static geometry worst case 60,304
  triangles across all 51 templates (budget 80k), colliders/spawns/waves parity
  checked against the previous file.

Also fixed in this pass: the results headline now reports the level's earnings
instead of the wallet balance, so the row breakdown always sums to the total.

## Recoil stability fix (after the visual pass)

The recoil spring in `_updateViewModel` used explicit Euler on the raw frame
delta. The game loop caps `dt` at 0.1 s, but at that step the spring's
amplification is about 2.34× per frame, so a single slow frame (shader compile,
alt-tab, low-end phone) threw the viewmodel thousands of units off-camera and it
never returned. Reproduced in a headless burst capture: holder z went
−1.81 → −176 → −28,905 across three shots and the gun left the frame.

Fixed by clamping the viewmodel delta and integrating the six kick springs in
fixed 1/120 s substeps, with a bounds/non-finite guard as a last resort. Worst
holder offset over 12 shots on forced 0.1 s frames is now 6 mm, settling within
6.5 mm. Regression check: `node qa/vm-stability.js` (headless, exit 0 on pass).

## Boss pass (visual + functional)

Bosses had only ever been checked in Node. Driving the real clear path into all
four arenas (`qa/boss-face.js`, `qa/boss-kill.js`) confirmed they spawn, render
and can be finished:

| Boss | Level | Rendered size (w × h × d) | HP | Result |
|---|---|---|---|---|
| Skimmer | 5 | 4.7 × 1.5 × 2.7 m | 2,500 | renders as a pool-cleaner with hose arms on a float |
| Dumpster Tank | 10 | 2.9 × 3.5 × 6.0 m | 4,500 | tracked dumpster, stacks and a core hatch |
| Cart Colossus | 15 | 5.5 × 5.0 × 4.7 m | 7,000 | used as the chase target |
| Compactor Prime | 20 | 5.8 × 5.1 × 3.6 m | 11,000 | used as the chase target |

Skimmer was driven to 0 HP through the three phases (2,500 → 1,625 → 750 → 0);
the zone went `boss → clear`, the hatch fired, and the level ended on
`LEVEL 5 CLEARED · Pool · BOSS DOWN`. Phase changes show KA-CHUNK, which is one
of the brief's six fixed comic words.

One HUD bug fell out of this: on a boss zone the scoreboard read `0 LEFT` while
the boss was alive, because it counts robots and a boss is not a robot — it read
as "zone cleared". The right slot now reports boss health (`82% BOSS`) whenever
`zones.state === 'boss'`, and falls back to `N LEFT` the moment the fight ends.
The first attempt showed `100% BOSS 1/3`, which overlapped the timer inside the
360 px plate; the phase was dropped from the caption for width.

## Blender GLB pipeline (asset pass)

The brief's `bpy` pipeline now exists and its GLBs ship in every build.

```
python3.11 -m venv bpyenv && bpyenv/bin/pip install bpy     # Blender 5.0 as a module
bpyenv/bin/python Source/blender/build_assets.py            # all families
bpyenv/bin/python Source/blender/build_assets.py --family bots [--only crawler,gunner]
node Source/tools/build.js                                  # embeds the GLBs as base64
```

| File | Role |
|---|---|
| `Source/blender/build_assets.py` | CLI: `--family bots|weapons|bosses`, `--only`, triangle report against brief 3.2 |
| `Source/blender/inklib.py` | palette (64x64, 8 px cells, one per family), bevelled primitives (bmesh bevel, worn-edge cells), baked inverted hull (cheap proxies, alpha 0), 2-step AO bake into vertex colour, parts/sockets, Blender actions with part attachments, glTF export |
| `Source/blender/fam_bots.py`, `fam_weapons.py`, `fam_bosses.py` | one function per model |
| `Source/blender/quantize_glb.py` | KHR_mesh_quantization (positions short + dequant child node, normals byte, UV ushort, colour ubyte, rotations short) |
| `Source/tools/meshopt_glb.js` | EXT_meshopt_compression, kept only when it saves >= 30% (vendor/meshopt_*.js, MIT) |
| `Source/src/assets/glb.js` | loads embedded or fetched GLBs, palette toon material, dequantised geometry, clip sampling, palette-baked vertex-colour geometry |
| `Source/preview-glb.html` | turnarounds, 30 m lineup, weapon sheets, boss sheets, any clip at any time (`?view=bot&id=gunner&clip=Walk&t=0.3`) |
| `Source/tests/unit/glb.test.js` | every node, part, socket and action the game asks for exists |

**fps-bots.glb (576 KB, quantized).** All eight robots rebuilt from trash with
secondary parts and wear (dented ribbed cans, torn labels, duct tape, stickers,
newspaper under a lid, bottle-cap feet, crimped crown cap, wire cage, hazard
stripes, rivets/bolts). Faceless: one sensor bar each, weak-point vents placed
off the face line (Shieldbot's core is on its back, so flanking pays). Heights
follow `src/data/enemies.js`. Sockets CORE / GUN / LAMP (the alert light now sits
on the antenna tip). Actions `<ROBOT>_Idle/Walk/Windup/Attack/Hit/Death`; the AI
samples them per rigid part with 0.15 s crossfades, Walk phase-locked to the
distance walked, Windup rescaled to each robot's windup time, and the corpse
silhouette is the last frame of Death. Triangles (incl. hull): Crawler 1190,
Gunner 1992, Bomber 1300, Tosser 1716, Shieldbot 1940, Drone 1084, Bruiser 3092,
Hive 2070 — all inside the brief budgets.

**fps-weapons.glb (514 KB, meshopt).** All 15 weapons (Scrapper included, it used
to fall back to the Pip), each a hero side-profile model with its own moving
parts and MUZZLE/EJECT/MAG/SCOPE/HAND_L/HAND_R sockets, and actions
`<ID>_Idle/Draw/Fire/Reload` (slide/bolt cycles, revolver hammer + cylinder
index and swing-out with a speed loader, triplet barrel rotation, Brick feed-cover
and box swap, Needle bolt lift-and-pull, Can Cannon breech hatch with a can
loaded from behind, pump racks and per-shell loads). Reload clips equal each
weapon's reload time; `weapons.js` rescales them for Quick Hands. First-person
work gloves (right grip, left support, melee fist) replace the box gloves.
Also: Frag Can, Pop Flash, rocket, jar, bolt, Chip/Shard/Core gems, ammo box,
health can, grenade crate, weapon pedestal.

**fps-bosses.glb (688 KB, meshopt).** Skimmer, Dumpster Tank, Cart Colossus,
Compactor Prime at 7.6k-16.7k triangles, every part pivoted where `bosses.js`
expects it; `bosmodels.animate()` drives them relative to rest. All four
verified spawning in their arenas (levels 5, 10, 15, 20) and changing phase.

**Fixes found on the way.** Instanced robot colours were allocated from
`count = 0`, so every robot rendered black on drivers with robust buffer access;
the Paper hit flash was a no-op multiply (now a real flash; the hull stays Ink);
a broken Shieldbot shield stayed visible.

Single-file build: 4.2 MB (was 1.69 MB), all three families embedded, verified
from `file://`. Unit tests: 79/79.

**Still open in this area.** The arms are rigid gloves on the weapon, not the
brief's 22-bone skinned rig with per-weapon arm actions (the viewmodel pose and
kicks stay procedural in `weapons.js`, which already handled them); theme kits
and `fps-common` are still procedural (`kits.js`, `common.js`); no ink crease
strips beyond the modelled panel lines; the intermittent pale mass during a
weapon switch (gap 2) was looked for again and not reproduced.

## Model split

- **DeepSeek V4.1 (max effort)** — base/engine: input, player movement and
  collision use, zone construction and wave/gate flow; combat: weapons, viewmodel,
  projectiles, FX pools, decals, comic words; AI: eight robots, state machine,
  four bosses; data/core: all tables, damage/gem/upgrade/save/levelgen logic and
  the 76-test suite.
- **Claude Haiku 5.5 (xhigh)** — all art and UI: toon material and ink-hull
  geometry, robots, weapons, theme kits (78 kinds × 20 themes), common props,
  boss models, decal atlas, logo, HUD, every menu screen, responsive CSS.
- **Integrator** — world collision/raycast, renderer/sky/clouds/quality tiers,
  audio synth, platform layer, game state machine, save/bench/gem glue, build and
  packaging, visual QA and integration fixes.

## Rebuild

```
node Source/tools/build.js      # Play Inkbolt.html + build/*.html
bash Source/tools/package.sh    # rebuild + re-zip the three uploads
cd Source && node --test tests/unit
```
