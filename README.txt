INKBOLT
=======

A comic-book first-person shooter you can play in a browser, offline, from one file.
Clear the town. Crush the trash bots.

WHAT IS IN THIS FOLDER
----------------------

Play Inkbolt.html
    The whole game in one file: every model, texture, sound and line of code is
    inside it. Double-click it, or open it in Chrome, Edge, Firefox or Safari.
    It needs no internet connection and shows no ads.

index.html / inkbolt-*.zip
    The upload builds. Each zip contains a single index.html already wired to
    that store's SDK (CrazyGames, Poki) or to no SDK at all (itch.io).

Artwork/
    Store covers and the logo plate, rendered from the game's own models:
       cover-1920x1080.png
       cover-800x1200.png
       cover-800x800.png
       logo-1024.png

SUBMISSION-GUIDE.md
    Store copy, tags, controls and the exact upload steps for each site.

Source/
    Everything used to build the game.
      Source/BRIEF.md              the design brief this build follows
      Source/CONTRACT.md           the module interfaces
      Source/index.src.html        the development shell
      Source/src/                  game source (data, core, assets, game, ui)
      Source/src/assets/           procedural models, materials and decal atlas
      Source/tests/                unit tests and browser smoke scripts
      Source/tools/build.js        makes Play Inkbolt.html and the upload builds
      Source/tools/package.sh      rebuilds everything and re-zips the uploads
      vendor/                      three.js r128, BufferGeometryUtils, Archivo font

HOW TO PLAY
-----------

Desktop
    Mouse look          move the mouse
    Move                W A S D
    Jump                Space
    Sprint              Shift (you cannot fire while sprinting)
    Fire                Left mouse
    Aim / scope / block Right mouse
    Reload              R
    Weapon slots        1 to 9, mouse wheel cycles
    Grenade             Q (hold to cook, release to throw)
    Quick melee         F
    Pause               Esc

Phone or tablet
    Left thumb          floating stick (push past the edge to sprint)
    Right side          drag to look, Fire button to shoot
    On-screen buttons   Aim, Reload, Swap (hold for the weapon wheel),
                        Grenade, Jump

The loop: clear a zone, the gate rolls up, follow the teal arrows, cash in gems
at the Upgrade Bench, then take on the next level. Every fifth level is a boss.

BUILDING IT YOURSELF
--------------------

You need Node.js 18 or newer.

    node Source/tools/build.js          # writes Play Inkbolt.html and build/*
    bash Source/tools/package.sh        # rebuilds and re-zips the three uploads

Unit tests (pure logic, no browser):

    cd Source && node --test tests/unit

NOTES
-----

No music. No blood. No faces on robots. No real brands.
All sound is synthesised in the browser with WebAudio; no audio files ship.
All 3D models are built procedurally in code at load time, so there are no GLB
or texture files to download: the whole game is one HTML file.
The game saves up to three slots in localStorage (or the CrazyGames data module
when that SDK is present). Settings live under the same prefix, inkbolt.

three.js r128 is bundled under the MIT licence (see three-LICENSE.txt).
Archivo is used under the SIL Open Font License.
