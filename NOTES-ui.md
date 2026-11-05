# UI notes (owner: ui)

Files: `Source/src/ui/hud.js`, `Source/src/ui/menus.js`, `Source/src/ui/ui.css`, `Source/src/ui/logo.svg`, `Source/preview-ui.html`.
Load order: `hud.js`, then `menus.js`. Both are classic scripts that attach to `INK.ui`.
`menus.js` carries a copy of the logo markup (`LOGO_SVG`); `logo.svg` is the source. Keep them in sync by hand.

## HUD (`new INK.ui.HUD(game)`)

- `mount()`, `update(dt)`, `show()`, `hide()`, `intro(levelDef)` (opens the `levelintro` screen)
- `pushKill(name, gems, weaponId)`, `hitMarker(kind)` with `hit | core | kill`, `pulseGems()`
- `damageArc(worldYaw)`: `worldYaw` is the yaw a player would turn to face the attacker, using the `player.yaw` convention (forward is `(-sin yaw, -cos yaw)`). `damageArcFrom(x, z)` does the same from a world position.
- `eliminated(killerName, retriesLeft)`, `clearEliminated()`, `setHealth(hp, max)`, `toast(text)`
- The HUD hides whenever `game.menus.isOpen` is true, or when the state is `title` or `menu`.

## Menus (`new INK.ui.Menus(game)`)

- `mount()`, `open(name, data, opts)` (`opts.reset` clears the stack first), `close()`, `clear()`, `refresh()`
- `refreshSettings(settings)`, `updateResults(data)`: re-render the open screen of that kind
- `wipe(ms, onMid, text)`: ink wipe; `onMid` fires at the midpoint. `setProgress(p)` drives the loader bar.
- `isOpen`, `current`
- Screens: `title continue trail garage levelintro pause results bench fail settings reset rotate controls clickresume`
- Touch layer: Fire, Aim (Block or Scope by weapon), Reload, Jump, Grenade (hold to cook, Frag or Flash toggle), Swap (tap cycles, hold opens a six-slot radial), Pause. Shown only when `game.input.isMobile` or a coarse pointer, and only in state `play` with no overlay.

## Game methods the UI calls

Every name below is a `game` method, except the `weapons` ones. Missing methods log one console warning and do nothing.

- `continueSlot(id)`, `newGame(slotId)`, `deleteSlot(id)`, `resetProgress()`, `returnToTitle()`
- `startLevel(n)`, `replayLevel(n)`, `restartLevel()`, `pause()`, `resume()`
- `openBench()`, `buyUpgrade(id)`, `rerollBench()`, `saveAndNext()`, `doubleGems()`, `revive()`
- `equipWeapon(cls, id)`, `setSetting(k, v)`
- `beginPlay()`: **not in the integrator's list.** The level-intro "Go" button and its 4.2 s timeout call it. Please add it, or tell me the name to call instead.

Other reads: `game.gems`, `game.save`, `game.settings`, `game.loadout`, `game.upgrades`, `game.zones` (`current`, `zoneCount`, `alive`), `game.levelIndex`, `game.state`, `game.stats`, `game.time`, `game.flash` (0 to 1), `game.camera.fov`, `game.platform.ads`, `game.bench` (fallback for bench data), `game.retriesLeft`, `game.reviveUsed`.
`game.input`: `setButton(action, down)` and `isMobile`. `game.weapons`: `equip(i)`, `cycle(1)`, `setGrenade(id)`, plus optional `grenade`, `grenades {frag, flash}`, `cook` (0 to 1), `current`, `mag`, `reserve`, `reloading`, `spread`, `slotInfo()`.

## Screen data shapes

- `title {slots}`: slots keyed `1..3` or an array. Falls back to `core.saves.list()`.
- `pause {level, zone, zones, gems}`. `zone` is 1-based; falls back to `game.zones`.
- `results`: `resultsData()` fields (`level, theme, boss, time, kills, corePct, deaths, robotsGems, clearBonus, noDeathBonus, totalGems, canDouble`). The `Double gems` button shows only when `canDouble` is true.
- `bench {cards:[{id,name,cat,effect,max,level,next,price,pips}], gems, rerollCost, buys}`. `price` and `level` are used when present.
- `fail {level, theme, gems}`. `levelintro {level: levelDef}`.

## Data and save assumptions

- `save.highest` is the highest cleared level (6 while level 7 is current). Owned weapons are those with `unlock <= max(level, highest + 1)`.
- `save.best` is `{n: seconds}`, used for the cleared-node best time. This is a schema addition; absent is fine.
- `save.seed` seeds `core.levelgen.generate(n, seed)` for trail nodes past 20.
- `LEVELS[n].boss` is a boss id string (for example `'skimmer'`).
- `UNLOCKS` uses `popflash`. The UI aliases it to the grenade id `flash`. data-core may prefer to align the names.
- `stats.elapsed` (seconds) is preferred for the timer; otherwise `game.time - stats.startedAt`.
- `zones.current` is 0-based. The HUD shows `current + 1`.
- Upgrade cards use `core.upgrades.cost` and `rerollCost` when present, and otherwise compute the same formulas.
- The rotate hint is shown once, recorded in `localStorage` under `inkbolt.rotateHint`.

## Gaps and limits

- Visual QA was not run: this machine has no browser, per the team rule. `preview-ui.html` is ready for the integrator to screenshot at 1280x720 (add `?clean` to hide the switcher, or `#trail`, `#results`, and so on to open a screen).
- A structural smoke test ran in Node against a DOM stub (scratch, not committed). It opened every screen with the data shapes above, pumped the HUD and touch layer, and found no runtime errors.
- The 64 px icon-only mark was not split out. `logo.svg` is the full INKBOLT plate. At 64 px the bolt head and splat are the parts that read.
- Phone touch positions and the portrait layouts are untested on a device.
- The floating stick and look-drag visuals belong to the Input agent. The UI renders only the buttons and the radial.
