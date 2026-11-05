#!/usr/bin/env bash
# INKBOLT packaging: single-file Play build + three upload zips.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

node Source/tools/build.js

rm -rf "Upload to CrazyGames" "Upload to Poki" "Upload to itch.io"
mkdir -p "Upload to CrazyGames" "Upload to Poki" "Upload to itch.io"

cp build/crazygames.html "Upload to CrazyGames/index.html"
cp build/poki.html "Upload to Poki/index.html"
cp build/itch.html "Upload to itch.io/index.html"

(cd "Upload to CrazyGames" && zip -q -X "inkbolt-crazygames.zip" index.html)
(cd "Upload to Poki" && zip -q -X "inkbolt-poki.zip" index.html)
(cd "Upload to itch.io" && zip -q -X "inkbolt-itch.zip" index.html)

cp "Upload to CrazyGames/inkbolt-crazygames.zip" .
cp "Upload to Poki/inkbolt-poki.zip" .
cp "Upload to itch.io/inkbolt-itch.zip" .

echo "--- sizes"
ls -lh "Play Inkbolt.html" *.zip
