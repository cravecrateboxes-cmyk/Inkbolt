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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
