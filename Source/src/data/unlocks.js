/* INKBOLT — unlock schedule (brief 5.2). Owned weapons derive from `highest`. */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var UNLOCKS = {
    1: ['pip'],
    3: ['buzz'],
    4: ['frag'],
    5: ['rivet'],
    6: ['popflash'],
    7: ['katana'],
    8: ['handcannon'],
    9: ['needle'],
    10: ['whisk'],
    11: ['triplet'],
    12: ['cancannon'],
    13: ['longtom'],
    14: ['fireaxe'],
    16: ['twintap'],
    17: ['hornet'],
    18: ['brick'],
    25: ['scrapper']
  };

  // Cumulative owned list at a reached level (the highest level cleared).
  function unlocksAt(level) {
    var out = [];
    var L = Math.max(1, Math.floor(Number(level) || 1));
    for (var k in UNLOCKS) {
      if (!Object.prototype.hasOwnProperty.call(UNLOCKS, k)) continue;
      var n = Number(k);
      if (n <= L) {
        for (var i = 0; i < UNLOCKS[k].length; i++) out.push(UNLOCKS[k][i]);
      }
    }
    return out;
  }

  // The level at which a weapon id first becomes available (0 if unknown/never).
  function unlockLevelOf(id) {
    for (var k in UNLOCKS) {
      if (!Object.prototype.hasOwnProperty.call(UNLOCKS, k)) continue;
      if (UNLOCKS[k].indexOf(id) >= 0) return Number(k);
    }
    return 0;
  }

  NS.data.UNLOCKS = UNLOCKS;
  NS.data.unlocksAt = unlocksAt;
  NS.data.unlockLevelOf = unlockLevelOf;
  // Also hang the helpers off the table itself, non-enumerably, so Node
  // consumers (tests, tools) can call UNLOCKS.unlocksAt(...) directly.
  try {
    Object.defineProperty(UNLOCKS, 'unlocksAt', { value: unlocksAt, enumerable: false });
    Object.defineProperty(UNLOCKS, 'unlockLevelOf', { value: unlockLevelOf, enumerable: false });
  } catch (e) { UNLOCKS.unlocksAt = unlocksAt; UNLOCKS.unlockLevelOf = unlockLevelOf; }
  if (typeof module === 'object' && module.exports) module.exports = UNLOCKS;
})(typeof window !== 'undefined' ? window : globalThis);
