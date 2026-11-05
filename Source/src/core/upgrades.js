/* INKBOLT — upgrade cards & stat helpers (pure, Node-safe)
 * cost = round5(base * 1.5^level). Cards are drawn from a shuffled bag so
 * every card appears in rotation instead of relying on pure luck.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.core = NS.core || {};

  var DEFAULT_COUNT = 3;
  var _bag = [];
  var _pool = null;

  function dataPool() {
    if (_pool) return _pool;
    if (root.INK && root.INK.data && root.INK.data.UPGRADES) {
      _pool = root.INK.data.UPGRADES;
      return _pool;
    }
    if (typeof require === 'function') {
      try {
        _pool = require('../data/upgrades.js');
        return _pool;
      } catch (e) { /* fall through */ }
    }
    return [];
  }

  function round5(x) {
    return Math.round(x / 5) * 5;
  }

  function cost(base, level) {
    var b = Math.max(0, Number(base) || 0);
    var l = Math.max(0, Number(level) || 0);
    return round5(b * Math.pow(1.5, l));
  }

  function rerollCost(k) {
    return 10 + 10 * Math.max(0, Math.floor(Number(k) || 0));
  }

  function isMaxed(card, owned) {
    return (Number(owned && owned[card.id]) || 0) >= card.max;
  }

  function available(list, owned) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (!isMaxed(list[i], owned)) out.push(list[i]);
    }
    return out;
  }

  function shuffle(rng, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // draw(rng, owned, count [, pool]) -> distinct non-maxed upgrade objects.
  function draw(rng, owned, count, poolArg) {
    var list = poolArg || dataPool();
    var n = count == null ? DEFAULT_COUNT : Math.max(0, Math.floor(count));
    owned = owned || {};
    var avail = available(list || [], owned);
    if (!avail.length || n === 0) return [];

    var byId = {};
    var availIds = {};
    var i;
    for (i = 0; i < avail.length; i++) { byId[avail[i].id] = avail[i]; availIds[avail[i].id] = true; }

    // Drop cards that got maxed since the bag was filled.
    var kept = [];
    for (i = 0; i < _bag.length; i++) if (availIds[_bag[i]]) kept.push(_bag[i]);
    _bag = kept;

    var out = [];
    var guard = 0;
    while (out.length < n && guard++ < 2000) {
      if (!_bag.length) {
        var fresh = [];
        for (i = 0; i < avail.length; i++) {
          if (out.indexOf(avail[i].id) < 0) fresh.push(avail[i].id);
        }
        if (!fresh.length) break;
        _bag = shuffle(rng, fresh);
      }
      var id = _bag.pop();
      if (!byId[id] || out.indexOf(byId[id]) >= 0) continue;
      out.push(byId[id]);
    }
    return out;
  }

  function resetBag() { _bag = []; }
  function bagIds() { return _bag.slice(); }

  function levelOf(upg, id) {
    return Math.max(0, Number(upg && upg[id]) || 0);
  }

  // Deep Mags: +20% magazine size, rounded up. 30 -> 36 -> 42.
  function applyMag(mag, level) {
    return Math.ceil(Math.max(0, Number(mag) || 0) * (1 + 0.2 * Math.max(0, Number(level) || 0)));
  }

  function maxHealth(level) {
    return 100 + 20 * Math.max(0, Number(level) || 0);
  }

  // Reload TIME multiplier (lower is faster): +15% speed per level.
  function reloadMul(level) {
    return Math.pow(1 / 1.15, Math.max(0, Number(level) || 0));
  }

  function reloadSpeedMul(level) {
    return 1 / reloadMul(level);
  }

  function recoilMul(level) {
    return Math.max(0.1, 1 - 0.15 * Math.max(0, Number(level) || 0));
  }

  function spreadMul(level) {
    return Math.max(0.1, 1 - 0.12 * Math.max(0, Number(level) || 0));
  }

  function damageMul(level) {
    return 1 + 0.15 * Math.max(0, Number(level) || 0);
  }

  function coreMul(level) {
    return 1 + 0.15 * Math.max(0, Number(level) || 0);
  }

  function critChance(level) {
    return 0.06 * Math.max(0, Number(level) || 0);
  }

  function blastMul(level) {
    return 1 + 0.2 * Math.max(0, Number(level) || 0);
  }

  function meleeMul(level) {
    return 1 + 0.2 * Math.max(0, Number(level) || 0);
  }

  function moveMul(level) {
    return 1 + 0.08 * Math.max(0, Number(level) || 0);
  }

  function jumpMul(level) {
    return 1 + 0.15 * Math.max(0, Number(level) || 0);
  }

  function magnetMul(level) {
    return 1 + 0.5 * Math.max(0, Number(level) || 0);
  }

  function pressMul(level) {
    return 1 + 0.1 * Math.max(0, Number(level) || 0);
  }

  function flashBlindMul(level) {
    return Math.pow(0.7, Math.max(0, Number(level) || 0));
  }

  function staminaMul(level) {
    return 1 + 0.25 * Math.max(0, Number(level) || 0);
  }

  function regenRate(level) {
    return 1.5 * Math.max(0, Number(level) || 0);
  }

  function leechHeal(level) {
    return 3 * Math.max(0, Number(level) || 0);
  }

  function extraGrenades(level) {
    return Math.max(0, Math.floor(Number(level) || 0));
  }

  // Generic apply helper used by HUD copy and by weapons/player.
  function effectValue(id, level) {
    switch (id) {
      case 'dmg': return damageMul(level);
      case 'reload': return reloadSpeedMul(level);
      case 'recoil': return recoilMul(level);
      case 'spread': return spreadMul(level);
      case 'mag': return 1 + 0.2 * level;
      case 'core': return coreMul(level);
      case 'crit': return critChance(level);
      case 'blast': return blastMul(level);
      case 'edge': return meleeMul(level);
      case 'hp': return maxHealth(level);
      case 'regen': return regenRate(level);
      case 'speed': return moveMul(level);
      case 'jump': return jumpMul(level);
      case 'leech': return leechHeal(level);
      case 'magnet': return magnetMul(level);
      case 'press': return pressMul(level);
      case 'cans': return extraGrenades(level);
      case 'flash': return flashBlindMul(level);
      case 'stamina': return staminaMul(level);
      default: return level;
    }
  }

  var api = {
    round5: round5,
    cost: cost,
    rerollCost: rerollCost,
    draw: draw,
    drawCards: draw,
    resetBag: resetBag,
    bagIds: bagIds,
    available: available,
    isMaxed: isMaxed,
    applyMag: applyMag,
    maxHealth: maxHealth,
    reloadMul: reloadMul,
    reloadSpeedMul: reloadSpeedMul,
    recoilMul: recoilMul,
    spreadMul: spreadMul,
    damageMul: damageMul,
    coreMul: coreMul,
    critChance: critChance,
    blastMul: blastMul,
    meleeMul: meleeMul,
    moveMul: moveMul,
    jumpMul: jumpMul,
    magnetMul: magnetMul,
    pressMul: pressMul,
    flashBlindMul: flashBlindMul,
    staminaMul: staminaMul,
    regenRate: regenRate,
    leechHeal: leechHeal,
    extraGrenades: extraGrenades,
    effectValue: effectValue
  };

  NS.core.upgrades = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
