# INKBOLT — BUILD CONTRACT (authoritative)

Read `Source/BRIEF.md` fully first. This file fixes the interfaces so seven agents can build in
parallel. If something here conflicts with the brief, the brief wins on *numbers/look*; this file
wins on *interfaces/file ownership*.

Root: `/home/runner/.reason/workspace/sessions/7cb5e95f-f966-4c63-a7d3-9730104cdfaa/repo/Inkbolt`

## 0. Ground rules

- **Classic browser scripts. No ES modules, no bundler, no npm.**
- three.js r128 is global `THREE` (`vendor/three.min.js`), `THREE.BufferGeometryUtils` (`vendor/BufferGeometryUtils.js`).
- Each source file is one IIFE attaching to a global namespace:
  ```js
  (function (root) {
    'use strict';
    var NS = root.INK = root.INK || {};
    NS.game = NS.game || {};
    NS.game.Player = Player;
    function Player(game) { /* ... */ }
  })(typeof window !== 'undefined' ? window : globalThis);
  ```
- `src/data/*.js` and `src/core/*.js` must ALSO run in Node (`node --test`). End them with:
  ```js
  if (typeof module === 'object' && module.exports) module.exports = API;
  ```
  and never touch DOM/localStorage without a guard.
- Modern JS is fine (ES2020, classes, template strings, `?.` OK).
- **No runtime asset downloads.** Everything is generated in code. No GLBs, no images, no audio
  files. Font is embedded base64 at build time (dev build uses `vendor/archivo-latin.woff2`).
- **Never** allocate per-frame objects in hot loops (reuse scratch `THREE.Vector3`, arrays).
- No emoji, no music, no blood/gore, no faces or eyes on robots, no horns, no real brands.
- You are one of seven agents in the same checkout. **Touch only the files you own.** Never revert
  or "clean up" another agent's file. Do not run `git` commands, do not commit, do not install
  packages. Verify your own files with `node --check <file>`.
- Coordinate system: **Y up**, X/Z horizontal, 1 unit = 1 metre.
- Zone grid: 32 x 32 chars, 1 char = 1 m. Cell (col,row) centre is world
  `x = col - 16 + 0.5`, `z = row - 16 + 0.5`. Y=0 is the zone floor.

## 1. File ownership

| Owner | Files |
|---|---|
| `base-core` | `Source/src/game/input.js`, `player.js`, `zones.js` |
| `combat` | `Source/src/game/weapons.js`, `fx.js` |
| `ai-bosses` | `Source/src/game/ai.js`, `bosses.js` |
| `data-core` | `Source/src/data/*.js`, `Source/src/data/zones/*.js`, `Source/src/core/*.js`, `Source/tests/unit/*.test.js` |
| `art-a` | `Source/src/assets/toon.js`, `geom.js`, `bots.js`, `weaponmodels.js`, `decals.js` |
| `art-b` | `Source/src/assets/kits.js`, `common.js`, `bosmodels.js` |
| `ui` | `Source/src/ui/hud.js`, `menus.js`, `ui.css` |
| integrator (me) | `Source/src/game/world.js`, `render.js`, `audio.js`, `platform.js`, `game.js`, `boot.js`, `index.src.html`, `tools/build.js`, `README.txt`, packaging |

## 2. Namespace layout

```
window.INK
  data    WEAPONS[] GRENADES[] ENEMIES{} BOSSES{} UPGRADES[] UNLOCKS{} THEMES{} LEVELS[] ZONE_TEMPLATES{}
  core    rng damage gems upgrades saves levelgen
  assets  toon geom bots weaponmodels kits common decals bosmodels
  game    Input Player Zones Weapons AI Bosses FX Audio Platform World Render Game
  ui      HUD Menus
```

## 3. Data schemas (fixed)

### 3.1 `INK.data.WEAPONS` — array, one object per weapon, exact brief values

```js
{
  id:'pip', name:'Pip', cls:'pistol',     // pistol|smg|rifle|sniper|rocket|melee
  slot:1, unlockLevel:1,
  mode:'semi',                            // semi|auto|burst|bolt|rocket|melee
  damage:18, rpm:300, burst:1, burstGap:0, pellets:1,
  spreadHip:0.8, spreadAim:0.3,           // cone half-angle, degrees
  recoilV:1.2, recoilH:0.3,               // degrees per shot
  reload:1.1, mag:12, reserve:Infinity,   // reserve Infinity = "Inf"
  falloff:'pistol',                       // pistol|smg|rifle|sniper|none
  coreMul:1.75, zoom:null, moveMul:1.0,
  sound:'pip',                            // key into audio synth table
  arc:null, range:null                    // melee only: degrees + metres
}
```
Extra fields allowed and used by weapons.js: `chargeTime`, `pierce`, `splash`, `splashRadius`,
`directDamage`, `blockReduction`, `combo`, `hipFireHipOnly`, `desc`.

### 3.2 `INK.data.GRENADES`

```js
[{ id:'frag', name:'Frag Can', damage:150, radius:5, fuse:2.2, throwSpeed:18,
   selfMul:0.35, selfCap:35, blind:false },
 { id:'flash', name:'Pop Flash', damage:10, radius:10, fuse:1.5, blind:3.5,
   blindClose:1.5, throwSpeed:18 }]
```

### 3.3 `INK.data.ENEMIES` — object keyed by id

ids: `crawler gunner bomber tosser shieldbot drone bruiser hive`

```js
{ id:'crawler', name:'Crawler', firstLevel:1, cost:1,
  hp:30, speed:5.0, radius:0.45, height:0.85, coreHeight:0.55, flying:false,
  attack:'lunge', damage:8, windup:0.35, cooldown:0.9, range:1.6,
  keepDist:null,                          // [min,max] for ranged
  gems:'chip',                            // chip|shard
  danger:1, desc:'Dented tin can on four spring legs.' }
```
ai.js owns the behaviour switch on `attack`:
`lunge | volley | explode | lob | bash | droneVolley | slam | charge | hiveSpawn`.

### 3.4 `INK.data.BOSSES` — keyed `skimmer tank colossus compactor`
```js
{ id:'skimmer', name:'Skimmer', level:5, hp:2500, gems:{core:2,shard:2},
  arena:'boss_pool', phases:3, mechanic:'hose', desc:'...' }
```

### 3.5 `INK.data.THEMES` — keyed by theme id

18+ themes, ids fixed:
`bedroom backyard kitchen classroom pool mountains hospital toytown arctic military carpark
stockpile construction bowling warehouse rooftops arcade drain junkyard recycling`

```js
{ id:'bedroom', name:"Kid's Bedroom", tiny:true, sky:'#8ED2FF', fog:'#FFE9C9',
  palette:{ main:'#8ED2FF', secondary:'#FFB4CF', accent:'#FFD45E', ground:'#C79A6B' },
  kit:{ wall:'bookshelf', low:'books', crate:'toyblock', container:'chest',
        landmark:'bed', decor:['ball','pencil','sock'] } }
```
`kit` kinds must come from the vocabulary art-b implements (section 6.4). Unknown kind must not
crash — art-b falls back to a coloured box.

### 3.6 `INK.data.LEVELS` — array index 0 = level 1, 20 rows exactly

```js
{ n:1, theme:'bedroom', tiny:true, boss:null,
  zones:['b_z1','b_z2','b_z3'],         // templates; last = arena for boss levels
  mix:{crawler:18},                      // total across level
  unlocks:['pip'], time:210 }
```

### 3.7 `INK.data.ZONE_TEMPLATES` — object keyed by id

```js
{ id:'b_z1', name:'Toy Box Spill', w:32, h:32, rows:[ /* 32 strings of 32 chars */ ],
  boss:false }
```
Symbols: `#` wall (3 m), `=` low wall (1 m), `c` crate (1 m cube), `C` container (2x2x2.5),
`T` landmark (footprint 3x3 unless the template places `T` in a 1-cell gap — then 1x1), `p` decor
(no collision), `S` robot spawn, `P` player entry, `G` exit gate, `a` ammo box, `h` health can,
`^` ramp up, `.` floor. Every row exactly 32 chars; border rows/cols must be `#`.
Required: >=4 cover pieces, >=1 `a`, >=1 `S`, exactly one `P` and one `G`, `G` on an edge
(edge gate wall becomes the roll-up gate). Provide **at least 22** templates including 4 boss arenas
(`boss_pool`, `boss_base`, `boss_warehouse`, `boss_pit`, each >= 26x26 usable floor).

### 3.8 `INK.data.UPGRADES` — 19 entries, `INK.data.UNLOCKS` — level->weapon ids
```js
{ id:'dmg', cat:'Weapon', name:'Heavy Slugs', max:6, base:40,
  effect:'+15% weapon damage', apply:'damage', per:0.15 }
INK.data.UNLOCKS = {1:['pip'],3:['buzz'],4:['frag'],5:['rivet'],6:['popflash'],
  7:['katana'],8:['handcannon'],9:['needle'],10:['whisk'],11:['triplet'],12:['cancannon'],
  13:['longtom'],14:['fireaxe'],16:['twintap'],17:['hornet'],18:['brick'],25:['scrapper']}
```

## 4. Core API (pure, Node-tested)

```js
INK.core.rng.mulberry32(seed) -> function(): number in [0,1)
INK.core.damage.weaponDamage(weapon, opts) -> number
   opts: { dist:number, hitZone:'body'|'core', upg:{dmg,core,blast,...}, crit:boolean,
           blinded:boolean, shield:boolean }
INK.core.damage.falloffMul(kind, dist) -> number
INK.core.damage.splash(direct, radius, dist, radiusMul) -> number
INK.core.damage.selfDamage(raw) -> number   // 35% capped at 35
INK.core.gems.robotValue(robotId, level, upg) -> number
INK.core.gems.clearBonus(level) -> number
INK.core.gems.noDeathBonus(earned) -> number
INK.core.gems.replayMul(x) -> number
INK.core.upgrades.cost(base, level) -> number      // round5(base*1.5^level)
INK.core.upgrades.draw(rng, owned, count) -> upgrade[]   // distinct, not maxed
INK.core.upgrades.rerollCost(k) -> number
INK.core.upgrades.applyMag(mag, level) -> number
INK.core.saves.list() -> slot[] | []
INK.core.saves.loadSlot(i) -> slot | null
INK.core.saves.writeSlot(slot) -> boolean
INK.core.saves.deleteSlot(i)
INK.core.saves.settings() -> settings
INK.core.saves.saveSettings(s)
INK.core.saves.resetAll()
INK.core.saves.ago(ms) -> '12 min ago'
INK.core.levelgen.generate(level, slotSeed) -> LEVELS-shaped object  // validated per brief
```
`unit tests` must cover: damage at ranges 0/10/25/40/70, core muls, Heavy Slugs, crit, splash
including cover, self-damage cap, shield absorption, blind bonus; unlock progression 1..25; gem
values at L1/L10/L20; save create/load/delete/corrupt-fallback/3-slot/migration/reset; upgrade cost
formula, max-level exclusion, 3 distinct cards, reroll cost, Deep Mags 30->36->42; levelgen 200
seeds deterministic and valid. Run `cd Source && node --test tests/unit`.

## 5. `game` object (the integrator's glue; read-only to you)

Created by `INK.game.Game` in `game.js`. Fields every subsystem may use:

```js
game.THREE            // the three namespace
game.renderer         // WebGLRenderer
game.scene            // world scene
game.camera           // world PerspectiveCamera
game.vmScene, game.vmCamera
game.input            // Input instance
game.player           // Player instance
game.ai               // AI instance
game.bosses           // Bosses instance
game.zones            // Zones instance
game.weapons          // Weapons instance
game.fx               // FX instance
game.audio            // Audio instance
game.hud              // HUD
game.menus            // Menus
game.platform         // Platform
game.world            // World (collision/raycast)  [section 5.2]
game.state            // 'title'|'intro'|'play'|'paused'|'dead'|'results'|'bench'|'fail'|'menu'
game.levelIndex       // 1-based current level
game.levelDef         // LEVELS row for current level
game.theme            // THEMES[levelDef.theme]
game.upgrades         // {dmg:2,hp:1,...}
game.gems             // number
game.save             // current save slot object
game.loadout          // {pistol,smg,rifle,sniper,rocket,melee,grenade}
game.rng              // seeded fn
game.time, game.dt, game.frame
game.tier             // 'high'|'medium'|'low'|'potato'
game.stats            // {kills,deaths,cores,shots,hits,startedAt}
game.addGems(n)       // also HUD pulse
game.spendGems(n) -> bool
game.onBotKilled(bot) // zone count + gems + killfeed; called by AI
game.onZoneCleared(i) // called by Zones
game.hitStop(ms)      // freeze timescale briefly
game.shake(deg)       // screen shake request
game.showScreen(name, data, opts)
game.toast(text)
game.startLevel(n)
game.reloadWeapons()  // re-read upgrades after Bench purchase
game.settings         // settings object (mutable)
```

### 5.1 Events
`Zones` calls `game.onZoneCleared(index)` exactly once per zone; `AI` calls `game.onBotKilled(bot)`
exactly once per death; player death calls `game.onPlayerDeath(sourceInfo)`.

### 5.2 `game.world` — collision & raycast (integrator-owned)

```js
world.addBox(minX, minZ, maxX, maxZ, topY, bottomY=0, tag='wall')  // axis-aligned
world.clear()
world.solveCircle(pos, radius)          // pushes live Vec3 out of boxes (XZ), mutates pos
world.solveCapsule(pos, radius, height, stepUp) // returns {grounded:boolean}; resolves XZ + feet
world.groundAt(x, z, fromY) -> number   // top of highest box under fromY, else 0
world.raycast(origin, dir, maxDist) -> {dist, point:Vec3, normal:Vec3, box} | null
world.raycastSphere(origin, dir, radius, maxDist) -> same|null   // inflated by radius
world.boxes                             // array of boxes
```
All robots/player collisions must go through these — never invent coordinates.

## 6. Module APIs

### 6.1 `INK.game.Input` (base-core)

```js
new INK.game.Input(canvas)
input.attach(); input.detach()
input.beginFrame()            // call once per frame BEFORE reading: rolls edges
input.move                    // {x,y} normalised -1..1 (WASD / stick)
input.lookDX, input.lookDY    // accumulated pixels since last frame (consumed by player)
input.held(action) -> bool    // fire|aim|jump|sprint|reload|grenade|melee|interact
input.pressed(action) -> bool // edge this frame
input.consume(action) -> bool // edge + clears it
input.slot -> 0..8 | null     // pressed number key / wheel delta as input.wheel
input.isMobile, input.pointerLocked
input.setButton(action, down) // mobile DOM buttons call this
input.setJumpLookSens(v)
input.requestLock()
```
Touch: left 45% of screen = floating stick, right side drag = look, buttons are DOM (UI agent
renders them, calls `input.setButton`). Pointer lock on click; if denied, drag-to-look.

### 6.2 `INK.game.Player` (base-core)

```js
new INK.game.Player(game)
player.spawn(x, z, yaw)
player.update(dt)
player.damage(amount, info)   // info {source, point}
player.health, player.maxHealth, player.alive, player.pos (Vec3 feet),
player.eye, player.vel, player.yaw, player.pitch, player.grounded
player.applyCamera()          // sets game.camera pos/quat incl bob, recoil handled by weapons
player.protect(seconds)
player.setSpeedMul(mul)       // weapons call while aiming / Brick
```
Movement per brief 5.1. Stamina, coyote, jump buffer, landing dip, head bob, step-up via
`world.solveCapsule`.

### 6.3 `INK.game.Zones` (base-core)

```js
new INK.game.Zones(game)
zones.buildLevel(levelDef, themeId)  // clear old, choose templates, build all zones lazily
zones.loadZone(i)                    // build geometry if needed, teleport player to P, reset waves
zones.update(dt)
zones.zoneCount, zones.current, zones.alive (bots alive this zone), zones.state
zones.onBotKilled(bot)               // decrement, advance waves
zones.flowDir(x, z) -> {x,z}         // normalised BFS flow-field dir toward player cell
zones.clear()                        // wipe all zone meshes/bots for level change
zones.worldGroup                     // THREE.Group holding static zone geometry
zones.startZoneInfo                  // {entry:{x,z}, gate:{x,z}, size}
```
Behaviour per brief 5.9: gate closes, waves 1..3 spawn `game.ai.spawn`, gate opens on clear,
trail arrows light toward gate, stepping into open gate loads next zone (call
`game.zones.nextZone()` internally), last zone gate opens exit hatch -> `game.clearLevel()`.
Ammo boxes / health cans from ASCII must be pickups the player can walk over.
Theme kit pieces are built by `INK.assets.kits.piece(themeId, kind, size)` returning
BufferGeometry; merge all static pieces of a zone into ONE geometry (toon vertex-colour material
`INK.assets.toon.worldMaterial()`), except gate/hatch/trail which are separate animated objects.

### 6.4 `INK.assets.kits` (art-b)

```js
INK.assets.kits.piece(themeId, kind, size) -> THREE.BufferGeometry
   size: {w,h,d} metres (w/d footprint, h height). Already includes ink outline hull and
   vertex colours. Origin at centre-bottom (x,z centre, y 0 at floor).
INK.assets.kits.list() -> ['bookshelf', ...]   // every kind it implements
```
Must implement at least these kinds (fallback = bevelled coloured box):
`bookshelf books toyblock chest bed ball pencil sock fence shed gardenhose tree planter
counter fridge microwave cereal sink cabinet table chair desk chalkboard globe blackboard
poolslide lounger poolwater umbrella cabin pine rock bridge snowwall igloo iceblock sandbag
hangar watchtower crate1 barrel car billboard lamppost shelf pallet bale crane girder cone
mixer lane pinrack ballreturn locker curtain hospitalbed vending acunit watertank plank
arcadecab prize ballpit pipe grate carstack tyre tyre_stack magnet conveyor chutemouth
dumpster bin cart bench sign cratebox`
`piece()` must be deterministic (no Math.random).

### 6.5 `INK.assets` others

```js
INK.assets.toon.worldMaterial() -> shared MeshToonMaterial (vertexColors, gradientMap, fog)
INK.assets.toon.material(hex) -> cached MeshToonMaterial for unlit-ish flat colours
INK.assets.toon.gradient() -> the 3-band DataTexture (0.62/0.84/1.0)
INK.assets.geom.boxGeom(w,h,d,colorHex, bevel) -> BufferGeometry (position, normal, color)
INK.assets.geom.merge(geoms) -> BufferGeometry
INK.assets.geom.hull(geom, thickness) -> BufferGeometry with inverted-hull ink shell merged
INK.assets.geom.colorize(geom, hex)
INK.assets.geom.paintFaces(geom, hex) // flat per-face colour helper
INK.assets.bots.build(id) -> { parts:[{name:'Body', geometry}], radius, height, coreY, hover }
INK.assets.weaponmodels.build(weaponId) -> THREE.Group (muzzle at +Z, origin at hand)
INK.assets.weaponmodels.arms() -> THREE.Group
INK.assets.weaponmodels.throwable(id) -> geometry
INK.assets.decals.atlas() -> THREE.Texture 512x512 (4 splats, 2 holes, 6 words, scope ring)
INK.assets.decals.UV -> { splat:[{u,v,su,sv}], hole:[...], word:{BLAM:{...}}, scope:{...} }
INK.assets.common.sky(hexTop, hexHorizon) -> Mesh
INK.assets.common.cloud() -> geometry
INK.assets.common.trailArrow() -> geometry
INK.assets.common.gate(theme) -> Group with `open(t)` / `close(t)` friendly structure
INK.assets.common.chute() -> Group
INK.assets.common.gem(type) -> geometry  // chip|shard|core
INK.assets.common.pickup(kind) -> geometry // ammo|health|crate
INK.assets.common.chunk(i) -> geometry
INK.assets.common.pedestal() -> Group
INK.assets.bosmodels.build(id) -> { group, parts:{...}, animate(t, phase) }
```

### 6.6 `INK.game.Weapons` (combat)

```js
new INK.game.Weapons(game)
weapons.buildLoadout(loadout, upgrades)
weapons.update(dt)
weapons.equip(slotIndex)          // 0..5 by class order: pistol smg rifle sniper rocket melee
weapons.cycle(dir)
weapons.triggerDown(), weapons.triggerUp()
weapons.setAim(bool)              // right mouse held
weapons.reload()
weapons.quickMelee()
weapons.setGrenade(id)            // 'frag'|'flash'
weapons.grenadeDown(), weapons.grenadeUp()   // hold to cook
weapons.current                   // weapon data object
weapons.spread                    // current crosshair spread in degrees (HUD reads)
weapons.mag, weapons.reserve, weapons.reloading, weapons.aiming, weapons.zoomed
weapons.slotInfo()                // [{id,name,active,key}] for HUD
weapons.hide()/show()             // title screen
```
All firing: hitscan via `game.ai.raycast` (returns nearest bot hit incl core) then
`game.world.raycast` for the impact point; apply `game.ai.damage(bot, amount, {point, core})`;
`game.fx.tracer`, `game.fx.bulletHole`, `game.fx.splat`; `game.audio.shot(id)`.
Viewmodel lives in `game.vmScene` and must not clip walls. Recoil/kick handled here and added to
the camera via `game.player.recoil(v,h)`.

### 6.7 `INK.game.FX` (combat)

```js
new INK.game.FX(game)
fx.update(dt)
fx.tracer(from, to, colorHex)
fx.bulletHole(point, normal)
fx.splat(point, normal, size)      // 1 in 3 shots + explosions
fx.blood? NO. fx.puff(point, count, hex)   // flat ink particles
fx.word(text, point)               // BLAM KRUNCH CLANG FWOOM ZAP KA-CHUNK
fx.explosion(point, radius)
fx.shake(deg)                      // forwards game.shake
fx.hitStop(ms)                     // forwards game.hitStop
fx.muzzle(point)                   // small flash quad
fx.decalPool                       // instanced decals, cap by tier
```

### 6.8 `INK.game.AI` (ai-bosses)

```js
new INK.game.AI(game)
ai.spawn(typeId, x, z) -> bot
ai.update(dt)
ai.damage(bot, amount, opts)     // opts {point, core, crit, blind, source}
ai.raycast(origin, dir, maxDist) -> {bot, dist, point, core:boolean} | null
ai.spheres(center, radius, cb)    // robots within radius (grenades)
ai.aliveCount(), ai.bots, ai.clear()
ai.blind(center, radius, sourceFacingDir)
```
Bots rendered as `InstancedMesh` per part (`INK.assets.bots.build`), `instanceColor` for white hit
flash and ink death. All AI states per brief 4.4, attack tokens, flow-field chasing, telegraphs.
On death: ink silhouette corpse + chunks + `game.onBotKilled(bot)` (which spawns gems).
Bosses separate (6.9).

### 6.9 `INK.game.Bosses` (ai-bosses)

```js
new INK.game.Bosses(game)
bosses.spawn(bossId, centerX, centerZ)
bosses.update(dt)
bosses.damage(amount, {core, point})
bosses.active, bosses.boss
bosses.phase, bosses.hp, bosses.maxHp
bosses.clear()
```
Per brief 5.8: 4 bosses, 3 phases, tells, vulnerable windows, arena hazards (hose sweep, mortar
rings, aisle charge, magnet pull + slam ring). Mesh groups from `INK.assets.bosmodels`.

### 6.10 `INK.game.Audio` (integrator)
`audio.init() audio.shot(id) audio.reload(id) audio.hit(kind) audio.botStep(id) audio.death(id)
audio.gate() audio.gem() audio.explosion() audio.flash() audio.duck(x) audio.mute(b) audio.setListener(v)`

### 6.11 `INK.ui.HUD` (ui)

```js
new INK.ui.HUD(game); hud.mount(); hud.update(dt); hud.show(); hud.hide();
hud.pushKill(name, gems, weaponId); hud.pulseGems(); hud.hitMarker(kind);
hud.damageArc(worldAngle); hud.eliminated(name); hud.clearEliminated();
hud.toast(text); hud.intro(levelDef)  // level intro plate + new-weapon card
```
Reads game state each frame. Must match brief 2.4 layout exactly (scoreboard, kill feed, gems,
health, ammo, slots, crosshair, arcs, eliminated card). DOM only. Hides under any overlay.

### 6.12 `INK.ui.Menus` (ui)

```js
new INK.ui.Menus(game); menus.mount(); menus.open(name, data); menus.close();
menus.isOpen, menus.current
```
Screens: `title, continue, trail, garage, levelintro, pause, results, bench, fail, settings,
rotate, reset, controls`. All actions call `game.*` methods (listed in 5) — never implement
gameplay logic in UI. Keyboard nav, focus rings, 48px targets, responsive per brief 7.
Also owns the mobile control DOM (buttons calling `game.input.setButton`).

## 7. Look bible (all art + UI agents)

Palette (use these exact hexes):
```
ink #15121C   paper #FFFDF7   cream #FFF1D6   sky #8ED2FF   teal #12C7B6
tangerine #FF8A3D   bubblegum #FF7FB0   sand #F6D57A   purple #8A6CD8
health #5BCF4A   ammo #2F7BEA   red #F0443A   amber #FFB21E
gunmetal #2B2A33   shadow #5E4F8C
```
Gems: chip #12C7B6, shard #FF7FB0, core #FFC23A.

- Every mesh has a baked ink inverted-hull outline (thin at distance). Bevel every box 1-3 cm.
- 3-band toon: 0.62 / 0.84 / 1.0, NearestFilter gradient; darkest band tinted toward #5E4F8C.
- No specular, no bloom, no AO, no reflections, no soft shadows.
- UI: ink machined plates, 45° chamfer `clip-path`, 3px ink outline, flat 4px lower "cel shadow"
  plate, Pop Teal accent, Paper White text, Archivo (variable), flat colour fields, one primary
  action per screen. No gradient text, no glass, no glow, no emoji, no 01/02/03 markers, no
  centered-everything, no hard offset block shadows.
- Art must come from the game's own models: no stock/AI imagery.
- Wording: short, plain, specific. No lorem, no fake stats/reviews.

## 8. Test hooks (integrator installs; subsystems must expose enough state)

`window.__TEST__ = { state(), killZone(), teleport(i), damagePlayer(n), bossPhase(n),
addGems(n), setLevel(n), start(n), zones(), shots(n) }` — HUD/menus can be opened via
`game.showScreen(Name)`.

## 9. Definition of done for each agent

- Files listed under your ownership exist, are self-contained, and `node --check` passes.
- No `TODO` stubs left in the behaviour you own; every branch you claim is implemented.
- You did not modify a file you do not own.
- Your subsystem works with the documented contract without needing another agent's private
  internals. If you truly need a contract change, write it in `NOTES-<owner>.md` at the repo root
  (never edit CONTRACT.md).
