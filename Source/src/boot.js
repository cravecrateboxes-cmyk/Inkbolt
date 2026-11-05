/* INKBOLT — boot */
(function (root) {
  'use strict';
  function boot() {
    var canvas = document.getElementById('view');
    if (!canvas) return;
    var game = new INK.game.Game({ canvas: canvas });
    root.game = game;
    root.INK.game.instance = game;
    try {
      game.boot();
    } catch (e) {
      // A hard boot error must never leave a blank canvas: show it on the title plate.
      if (root.console) console.error(e);
      var plate = document.getElementById('boot-error');
      if (plate) {
        plate.style.display = 'block';
        plate.textContent = 'INKBOLT failed to start: ' + (e && e.message ? e.message : e);
      }
    }
  }
  // Load the Blender GLB families first (embedded base64 in the single-file build,
  // fetched from assets/ in the dev shell); any family that fails falls back to
  // the procedural models, so the game always boots.
  function start() {
    var glb = root.INK && root.INK.assets && root.INK.assets.glb;
    var p = glb && glb.load ? glb.load() : null;
    if (p && p.then) p.then(boot, boot);
    else boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof window !== 'undefined' ? window : globalThis);
