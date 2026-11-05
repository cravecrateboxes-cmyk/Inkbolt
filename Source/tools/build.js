/* INKBOLT build: dev manifest check -> single-file Play build -> upload folders */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'Source');
const VENDOR = path.join(ROOT, 'vendor');

const FILES = [
  'src/data/weapons.js',
  'src/data/grenades.js',
  'src/data/enemies.js',
  'src/data/bosses.js',
  'src/data/upgrades.js',
  'src/data/unlocks.js',
  'src/data/themes.js',
  'src/data/levels.js',
  'src/data/zone_templates.js',
  'src/core/rng.js',
  'src/core/damage.js',
  'src/core/gems.js',
  'src/core/upgrades.js',
  'src/core/saves.js',
  'src/core/levelgen.js',
  'src/assets/toon.js',
  'src/assets/geom.js',
  'src/assets/glb.js',
  'src/assets/bots.js',
  'src/assets/weaponmodels.js',
  'src/assets/kits.js',
  'src/assets/common.js',
  'src/assets/bosmodels.js',
  'src/assets/decals.js',
  'src/game/world.js',
  'src/game/render.js',
  'src/game/audio.js',
  'src/game/platform.js',
  'src/game/input.js',
  'src/game/player.js',
  'src/game/fx.js',
  'src/game/weapons.js',
  'src/game/ai.js',
  'src/game/bosses.js',
  'src/game/zones.js',
  'src/game/game.js',
  'src/ui/hud.js',
  'src/ui/menus.js',
  'src/boot.js'
];

function read(p) { return fs.readFileSync(p, 'utf8'); }
function exists(p) { return fs.existsSync(p); }

function check() {
  let missing = 0;
  for (const f of FILES) {
    if (!exists(path.join(SRC, f))) { console.log('MISSING ' + f); missing++; }
  }
  if (!exists(path.join(SRC, 'src/ui/ui.css'))) { console.log('MISSING src/ui/ui.css'); missing++; }
  if (!exists(path.join(VENDOR, 'three.min.js'))) { console.log('MISSING vendor/three.min.js'); missing++; }
  if (!exists(path.join(VENDOR, 'GLTFLoader.js'))) { console.log('MISSING vendor/GLTFLoader.js'); missing++; }
  console.log(missing ? missing + ' missing files' : 'all ' + (FILES.length + 2) + ' source files present');
  process.exit(missing ? 1 : 0);
}

const GLB_FAMILIES = ['bots', 'weapons', 'bosses'];

function glbEmbed() {
  const parts = [];
  for (const fam of GLB_FAMILIES) {
    const p = path.join(SRC, 'assets', 'fps-' + fam + '.glb');
    if (!exists(p)) { console.log('note: ' + path.relative(ROOT, p) + ' missing, ' + fam + ' use procedural models'); continue; }
    const b64 = fs.readFileSync(p).toString('base64');
    parts.push(JSON.stringify(fam) + ':' + JSON.stringify(b64));
    console.log('embedded fps-' + fam + '.glb  ' + (fs.statSync(p).size / 1024).toFixed(0) + ' KB');
  }
  return 'window.INK_GLB={' + parts.join(',') + '};';
}

function safeInline(code) {
  return code.replace(/<\/script>/gi, '<\\/script>');
}

function build() {
  const three = read(path.join(VENDOR, 'three.min.js'));
  const bgu = read(path.join(VENDOR, 'BufferGeometryUtils.js'));
  const gltf = read(path.join(VENDOR, 'GLTFLoader.js'));
  const meshopt = read(path.join(VENDOR, 'meshopt_decoder.js'));
  // Blender GLB families (Source/assets/fps-*.glb), embedded as base64 (brief 4.2)
  const glbJs = glbEmbed();
  const cssRaw = read(path.join(SRC, 'src/ui/ui.css'));

  let fontB64 = '';
  const fontPath = path.join(VENDOR, 'archivo-latin.woff2');
  if (exists(fontPath)) fontB64 = fs.readFileSync(fontPath).toString('base64');

  let css = cssRaw;
  if (fontB64) {
    css = css.replace(/url\(\s*['"]?[^'")]*archivo[^'")]*['"]?\s*\)\s*format\(\s*['"]woff2['"]\s*\)/gi,
      "url(data:font/woff2;base64," + fontB64 + ") format('woff2')");
    css = css.replace(/url\(\s*['"][^'"]*archivo[^'"]*\.woff2['"]\s*\)/gi,
      "url(data:font/woff2;base64," + fontB64 + ")");
  }

  // capture the markup from index.src.html (everything inside <body>, without scripts)
  let shell = read(path.join(SRC, 'index.src.html'));
  const bodyMatch = shell.match(/<body>([\s\S]*)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1] : '<canvas id="view"></canvas>';
  body = body.replace(/<script[^>]*><\/script>/gi, '').trim();

  const gameJs = FILES.map(f => '\n/* ==== ' + f + ' ==== */\n' + read(path.join(SRC, f))).join('\n');

  const page = (platform) => {
    let platformTag = '';
    if (platform === 'crazygames') {
      platformTag = '<script>window.__PLATFORM__="crazygames";</script>\n' +
        '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n';
    } else if (platform === 'poki') {
      platformTag = '<script>window.__PLATFORM__="poki";</script>\n' +
        '<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n';
    } else {
      platformTag = '<script>window.__PLATFORM__="none";</script>\n';
    }
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#15121C">
<title>INKBOLT</title>
<style>
${css}
</style>
</head>
<body>
${body}
${platformTag}<script>
/* three.js r128 (MIT) */
${safeInline(three)}
/* BufferGeometryUtils (MIT) */
${safeInline(bgu)}
/* GLTFLoader r128 (MIT) */
${safeInline(gltf)}
/* meshoptimizer decoder (MIT) */
${safeInline(meshopt)}
${glbJs}
${safeInline(gameJs)}
</script>
</body>
</html>
`;
  };

  const outDir = path.join(ROOT, 'build');
  fs.mkdirSync(outDir, { recursive: true });
  const play = page('none');
  fs.writeFileSync(path.join(ROOT, 'Play Inkbolt.html'), play);
  fs.writeFileSync(path.join(outDir, 'crazygames.html'), page('crazygames'));
  fs.writeFileSync(path.join(outDir, 'poki.html'), page('poki'));
  fs.writeFileSync(path.join(outDir, 'itch.html'), page('none'));

  const kb = (n) => (n / 1024).toFixed(0) + ' KB';
  console.log('built Play Inkbolt.html  ' + kb(Buffer.byteLength(play)));
  console.log('built build/crazygames.html, build/poki.html, build/itch.html');
  if (!fontB64) console.log('WARNING: Archivo font missing, using fallback stack');
}

if (process.argv.includes('--check')) check();
else build();
