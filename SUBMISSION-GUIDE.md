# INKBOLT — submission guide

One folder, three zips, a single-file build and the artwork. Everything is
already wired: each zip carries only its own store's SDK.

---

## Store copy

**Title:** INKBOLT

**Tagline:** Clear the town. Crush the trash bots.

**Short description (under 200 characters):**
A comic-book FPS about clearing ordinary places of a plague of trash robots.
Shoot, splat, loot gems, upgrade your guns and push to the next boss.

**Long description:**

The town has a trash problem, and the trash is armed.

INKBOLT is a fast, bright first-person shooter printed like a comic book: flat
pastel places, thick ink outlines, and walls that take black splats and round
bullet holes. Tin cans crawl, wheelie bins shoot, bottles rush you, dumpsters
charge. Clear each zone, follow the teal trail through the gate, and cash the
gems you earned at the Upgrade Bench.

- Fight through 20 hand-built levels across 18 themes, from a kid's bedroom
  (you are six times too small) to a supermarket warehouse and a recycling pit.
- 15 weapons, from the reliable Pip to the scoped Needle and the Can Cannon.
- 8 trash robots, each with a tell you can learn, and four giant bosses with
  their own trick.
- Gems, upgrade cards and a bench visit after every level.
- Runs in the browser, saves three slots, no music and no downloads.

**Tags:** fps, shooter, first-person, comic, low-poly, robots, level-based,
upgrades, single-player, 3d, browser, mobile

**Controls:**
Desktop — WASD move, mouse look, left mouse fire, right mouse aim/scope,
R reload, Space jump, Shift sprint, 1–9 weapons, wheel cycle, Q grenade (hold to
cook), F quick melee, Esc pause.
Mobile — floating left stick, drag right to look, on-screen Fire, Aim, Reload,
Swap (hold for the weapon wheel), Grenade and Jump.

---

## Upload steps

### Play (single file, no ads)
`Play Inkbolt.html` is the complete offline build. It runs from disk with no
server and no network. Use it for itch.io downloads, playtests and archiving.

### CrazyGames
1. Use `Upload to CrazyGames/inkbolt-crazygames.zip` exactly as it is. It
   contains one `index.html` with the CrazyGames SDK v3 script tag and
   `window.__PLATFORM__ = "crazygames"` already set.
2. In the developer dashboard choose **HTML5 game**, upload the zip, and set
   the title, description and tags above.
3. The game calls `sdkGameLoadingStart` / `sdkGameLoadingStop`, `gameplayStart`
   / `gameplayStop`, `happytime`, and `ad.requestAd` for the midgame and
   rewarded placements. Cloud saves use the SDK data module when it exists and
   fall back to localStorage.
4. Ads: one midgame at most every third cleared level (never during play, never
   more than once every three minutes), a **Double gems** rewarded button on the
   results screen, and one **Revive** per level attempt on the fail screen. If an
   ad fails, the game says "Ad not available right now" and keeps the button.
5. The first download is one HTML file (see the size printed by
   `bash Source/tools/package.sh`), so there is no separate asset preload step.

### Poki
1. Use `Upload to Poki/inkbolt-poki.zip`. It carries the Poki SDK v2 script tag
   and `window.__PLATFORM__ = "poki"`.
2. Upload as an HTML5 game, 16:9 with a responsive letterbox. The game fills
   `100dvh`, handles rotation live, and keeps every tap target at 48 px or more.
3. `commercialBreak()` runs at the same points as CrazyGames' midgame;
   `rewardedBreak()` powers Double gems and Revive.
4. Poki has no cloud save: the three slots live in localStorage.

### itch.io
1. Use `Upload to itch.io/inkbolt-itch.zip` and tick **This file will be played
   in the browser**.
2. Viewport: 1280 × 720 minimum, fullscreen available. Mobile is supported but
   the page should recommend landscape.
3. No SDK is present, so no ads are shown and all ad buttons are hidden.

---

## Save and ad notes for the forms

**Saves.** Up to three slots under `inkbolt.slot1..3`, written at every level
start and every bench purchase, with a `.bak` copy of the previous version.
Settings live in `inkbolt.settings`. The CrazyGames build uses the SDK data
module for slots; the Poki and itch builds use localStorage.

**Data collected.** None. No accounts, no analytics, no third-party requests
apart from the store SDK script the build already includes.

**Ads.** Only the three placements described above. No pop-ups on load, no ad
between every death, no fake timers, no guilt copy. Every rewarded ad is
optional and the game is fully playable without one.

---

## What to check before pressing publish

- [ ] The zip uploads and the game boots to the title screen.
- [ ] Continue works with an existing slot, and New game starts level 1.
- [ ] Level 1 can be cleared; the gate opens and the trail lights.
- [ ] The bench buys a card, saves, and the next level starts.
- [ ] Pause, Settings, Trail map and Garage open and close on phone (portrait
      and landscape) and desktop.
- [ ] No console errors in a ten-minute session.
- [ ] The SDK debug console shows the ad calls firing at the documented points.
