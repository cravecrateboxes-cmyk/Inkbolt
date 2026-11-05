/* INKBOLT — deterministic RNG (pure, Node-safe)
 * mulberry32 is the studio standard: tiny, fast, good enough for a game,
 * and stable across browsers so a slot seed reproduces the same run.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.core = NS.core || {};

  // mulberry32(seed) -> function returning a float in [0, 1)
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // FNV-1a over a string, folded to 32 bits. Used for stable salts.
  function hashStr(str) {
    var h = 0x811C9DC5;
    str = String(str == null ? '' : str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  // Mix a slot seed and a level (and optional salt) into one 32-bit seed.
  function seedFor(slotSeed, level, salt) {
    var s = (slotSeed >>> 0) ^ Math.imul((level | 0) + 1, 0x9E3779B1) >>> 0;
    if (salt != null) s = (s ^ hashStr(salt)) >>> 0;
    // one avalanche round so neighbouring levels look unrelated
    s ^= s >>> 16;
    s = Math.imul(s, 0x7FEB352D);
    s ^= s >>> 15;
    s = Math.imul(s, 0x846CA68B);
    s ^= s >>> 16;
    return s >>> 0;
  }

  function float(rng, min, max) {
    return min + (max - min) * rng();
  }

  // inclusive on both ends
  function int(rng, min, max) {
    if (max < min) { var t = min; min = max; max = t; }
    return min + Math.floor(rng() * (max - min + 1));
  }

  function chance(rng, p) {
    return rng() < p;
  }

  function pick(rng, arr) {
    if (!arr || !arr.length) return undefined;
    return arr[Math.floor(rng() * arr.length)];
  }

  // Fisher-Yates, returns a new array (input untouched).
  function shuffle(rng, arr) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  // Weighted pick. weights may be an array parallel to items or a function.
  function weighted(rng, items, weights) {
    if (!items || !items.length) return undefined;
    var total = 0, i;
    if (typeof weights === 'function') {
      for (i = 0; i < items.length; i++) total += Math.max(0, weights(items[i], i));
    } else {
      for (i = 0; i < items.length; i++) total += Math.max(0, weights[i]);
    }
    if (total <= 0) return items[Math.floor(rng() * items.length)];
    var roll = rng() * total;
    for (i = 0; i < items.length; i++) {
      var w = Math.max(0, typeof weights === 'function' ? weights(items[i], i) : weights[i]);
      roll -= w;
      if (roll < 0) return items[i];
    }
    return items[items.length - 1];
  }

  function shuffleInPlace(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // A refillable bag: every item appears once per cycle, order reshuffled.
  function bag(rng, items) {
    var source = items.slice();
    var pool = [];
    return function next() {
      if (!pool.length) pool = shuffle(rng, source);
      return pool.pop();
    };
  }

  var api = {
    mulberry32: mulberry32,
    hashStr: hashStr,
    seedFor: seedFor,
    float: float,
    int: int,
    chance: chance,
    pick: pick,
    shuffle: shuffle,
    shuffleInPlace: shuffleInPlace,
    weighted: weighted,
    bag: bag
  };

  NS.core.rng = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
