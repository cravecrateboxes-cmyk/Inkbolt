/* INKBOLT — gem economy (pure, Node-safe)
 * Chip = 1, Shard = 5, Core = 25.
 * Shard-tier robots also drop floor(level/4) extra Chips.
 * Gem Press adds +10% per level, rounded down, with a minimum of +1 on
 * shard-tier robots (brief 5.10).
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.core = NS.core || {};

  var GEM_VALUE = { chip: 1, shard: 5, core: 25 };

  var ROBOT_GEMS = {
    crawler:   { chips: 1, shards: 0, cores: 0, tier: 'chip' },
    gunner:    { chips: 2, shards: 0, cores: 0, tier: 'chip' },
    bomber:    { chips: 2, shards: 0, cores: 0, tier: 'chip' },
    tosser:    { chips: 3, shards: 0, cores: 0, tier: 'chip' },
    drone:     { chips: 3, shards: 0, cores: 0, tier: 'chip' },
    shieldbot: { chips: 0, shards: 1, cores: 0, tier: 'shard' },
    bruiser:   { chips: 3, shards: 1, cores: 0, tier: 'shard' },
    hive:      { chips: 0, shards: 2, cores: 0, tier: 'shard' },
    binhive:   { chips: 0, shards: 2, cores: 0, tier: 'shard' }
  };

  function defFor(robotId) {
    return ROBOT_GEMS[robotId] || ROBOT_GEMS.crawler;
  }

  function gemValue(kind) {
    return GEM_VALUE[kind] || 0;
  }

  // Base drop before level scaling and Gem Press.
  function robotBaseValue(robotId) {
    var d = defFor(robotId);
    return d.chips + d.shards * GEM_VALUE.shard + d.cores * GEM_VALUE.core;
  }

  // Extra Chips granted to shard-tier robots at this level.
  function shardTierBonus(robotId, level) {
    var d = defFor(robotId);
    if (d.tier !== 'shard') return 0;
    return Math.max(0, Math.floor((Number(level) || 1) / 4));
  }

  // robotValue(robotId, level, upg) -> gem units (1 per Chip, 5 per Shard...)
  function robotValue(robotId, level, upg) {
    var d = defFor(robotId);
    var base = d.chips + d.shards * GEM_VALUE.shard + d.cores * GEM_VALUE.core;
    base += shardTierBonus(robotId, level);
    var press = Math.max(0, Number(upg && upg.press) || 0);
    if (press <= 0) return base;
    var scaled = Math.floor(base * (1 + 0.1 * press));
    if (d.tier === 'shard') scaled = Math.max(scaled, base + 1);
    return scaled;
  }

  // Concrete gem list for one kill, so the world can spawn pickups whose total
  // exactly equals robotValue(). Extra Gem Press value becomes extra Chips.
  function robotDrops(robotId, level, upg) {
    var d = defFor(robotId);
    var list = [];
    var i;
    for (i = 0; i < d.cores; i++) list.push('core');
    for (i = 0; i < d.shards; i++) list.push('shard');
    for (i = 0; i < d.chips; i++) list.push('chip');
    var beforeChips = d.chips;
    var bonus = shardTierBonus(robotId, level);
    for (i = 0; i < bonus; i++) list.push('chip');
    var total = robotValue(robotId, level, upg);
    // Everything above the listed gems and level-bonus chips becomes extra Chips.
    var extra = total - (d.cores * GEM_VALUE.core + d.shards * GEM_VALUE.shard + beforeChips + bonus);
    for (i = 0; i < extra; i++) list.push('chip');
    return list;
  }

  function clearBonus(level) {
    return 15 + 5 * Math.max(1, Number(level) || 1);
  }

  function noDeathBonus(earned) {
    return Math.floor(Math.max(0, Number(earned) || 0) * 0.25);
  }

  function replayMul(gems) {
    return Math.floor(Math.max(0, Number(gems) || 0) * 0.5);
  }

  // Total gems a level pays out: kills + clear bonus (+ optional no-death),
  // then replay at 50%. Used by results and by the tuning tests.
  function levelPayout(mix, level, upg, opts) {
    opts = opts || {};
    var robots = 0;
    if (mix) {
      for (var id in mix) {
        if (!Object.prototype.hasOwnProperty.call(mix, id)) continue;
        robots += robotValue(id, level, upg) * (Number(mix[id]) || 0);
      }
    }
    // Brief 5.10: the no-death bonus is 25% of the gems earned from robots,
    // not of the clear bonus.
    var total = robots + clearBonus(level);
    if (opts.noDeath) total += noDeathBonus(robots);
    if (opts.replay) total = replayMul(total);
    return total;
  }

  // Replays pay 50% per drop. Returns the whole gems to bank for a drop of `n`
  // and the fraction to carry forward, so a level's total is exact.
  function replayPay(carry, n) {
    var sum = (Number(carry) || 0) + (Number(n) || 0) * 0.5;
    var pay = Math.floor(sum + 1e-9);
    return { pay: pay, carry: Math.max(0, sum - pay) };
  }

  var api = {
    GEM_VALUE: GEM_VALUE,
    ROBOT_GEMS: ROBOT_GEMS,
    gemValue: gemValue,
    robotBaseValue: robotBaseValue,
    shardTierBonus: shardTierBonus,
    robotValue: robotValue,
    robotDrops: robotDrops,
    clearBonus: clearBonus,
    noDeathBonus: noDeathBonus,
    replayMul: replayMul,
    replayPay: replayPay,
    levelPayout: levelPayout
  };

  NS.core.gems = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
