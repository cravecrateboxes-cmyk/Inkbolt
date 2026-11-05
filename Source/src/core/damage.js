/* INKBOLT — damage math (pure, Node-safe)
 * damage = base * (1 + 0.15*HeavySlugs) * falloff * hitZone * crit * blind
 * Kept pure so the tuning is unit-tested and never drifts from the brief.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.core = NS.core || {};

  // falloff: full damage out to `full`, linear down to `min` at `end`.
  var FALLOFF = {
    pistol: { full: 15, end: 35, min: 0.60 },
    smg: { full: 10, end: 25, min: 0.50 },
    rifle: { full: 30, end: 60, min: 0.70 },
    sniper: { full: Infinity, end: Infinity, min: 1.0 },
    none: { full: Infinity, end: Infinity, min: 1.0 }
  };

  var CORE_MUL = 1.75;
  var CORE_MUL_NEEDLE = 2.5;
  var CORE_MUL_LONGTOM = 2.0;
  var CRIT_MUL = 2.0;
  var BLIND_MUL = 1.25;
  var SELF_MUL = 0.35;
  var SELF_CAP = 35;

  function falloffMul(kind, dist) {
    var f = FALLOFF[kind] || FALLOFF.none;
    var d = Number(dist);
    if (!isFinite(d) || d <= f.full) return 1;
    if (d >= f.end) return f.min;
    var t = (d - f.full) / (f.end - f.full);
    return 1 + (f.min - 1) * t;
  }

  // Core multiplier for a weapon. Needle and Long Tom are called out in the
  // brief; the field on every weapon is authoritative so tuning stays in data.
  function coreMul(weapon) {
    if (!weapon) return CORE_MUL;
    if (typeof weapon.coreMul === 'number') return weapon.coreMul;
    if (weapon.id === 'needle') return CORE_MUL_NEEDLE;
    if (weapon.id === 'longtom') return CORE_MUL_LONGTOM;
    return CORE_MUL;
  }

  function hitZone(weapon, zone) {
    return zone === 'core' ? coreMul(weapon) : 1;
  }

  // opts: {dist, hitZone, upg, crit, blinded, shield, pellets}
  function weaponDamage(weapon, opts) {
    if (!weapon) return 0;
    opts = opts || {};
    var base = Number(weapon.damage) || 0;
    var upg = opts.upg || {};
    var heavy = (Number(upg.dmg) || 0) * 0.15;
    var dist = opts.dist == null ? 0 : Number(opts.dist);
    var mul = 1 + heavy;
    mul *= falloffMul(weapon.falloff || 'none', dist);

    if (opts.hitZone === 'core' && !opts.shield) {
      mul *= coreMul(weapon);
      var coreLvl = Number(upg.core) || 0;
      if (coreLvl > 0) mul *= 1 + 0.15 * coreLvl; // Core Finder
    }
    if (opts.crit) mul *= CRIT_MUL;
    if (opts.blinded) mul *= BLIND_MUL;

    var dmg = base * mul;
    return dmg;
  }

  // Full trigger pull for multi-pellet weapons (shotgun).
  function shotDamage(weapon, opts) {
    var pellets = Math.max(1, Number(weapon && weapon.pellets) || 1);
    return weaponDamage(weapon, opts) * pellets;
  }

  // Crit Chip: +6% chance per level, no base crit.
  function critChance(level) {
    return Math.min(1, Math.max(0, (Number(level) || 0) * 0.06));
  }

  // Resolve one hit including a crit roll. rng is any function -> [0,1).
  function rollDamage(weapon, opts, rng) {
    opts = opts || {};
    var crit = !!opts.crit;
    if (!crit && opts.critLevel > 0 && typeof rng === 'function') {
      crit = rng() < critChance(opts.critLevel);
    }
    var o = {};
    for (var k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) o[k] = opts[k];
    o.crit = crit;
    return weaponDamage(weapon, o);
  }

  // Shieldbot: damage eats shield HP first, remainder hits the body.
  function absorbShield(damage, shieldHp) {
    var d = Math.max(0, Number(damage) || 0);
    var s = Math.max(0, Number(shieldHp) || 0);
    var absorbed = Math.min(d, s);
    return {
      hp: d - absorbed,
      shield: s - absorbed,
      absorbed: absorbed,
      damaged: d,
      broke: s > 0 && s - absorbed <= 0
    };
  }

  // Rocket splash curve from brief 5.6: 120 * (1 - d/4)^0.7, Blast Wrap widens R.
  function splash(direct, radius, dist, radiusMul) {
    var r = Math.max(0, Number(radius) || 0) * (radiusMul == null ? 1 : Math.max(0, radiusMul));
    var d = Math.max(0, Number(dist) || 0);
    var max = Number(direct) || 0;
    if (r <= 0 || d >= r) return 0;
    if (d <= 0) return max;
    return max * Math.pow(1 - d / r, 0.7);
  }

  // Frag Can: linear 150 at the centre to 0 at the radius.
  function splashLinear(direct, radius, dist, radiusMul) {
    var r = Math.max(0, Number(radius) || 0) * (radiusMul == null ? 1 : Math.max(0, radiusMul));
    var d = Math.max(0, Number(dist) || 0);
    var max = Number(direct) || 0;
    if (r <= 0 || d >= r) return 0;
    return max * (1 - d / r);
  }

  // Partial cover halves splash damage (brief 5.3 / 5.6).
  var COVER_MUL = 0.5;
  function coverMul(blocked) {
    return blocked ? COVER_MUL : 1;
  }

  function splashCovered(direct, radius, dist, radiusMul, blocked) {
    return splash(direct, radius, dist, radiusMul) * coverMul(blocked);
  }

  function selfDamage(raw) {
    return Math.min(SELF_CAP, Math.max(0, Number(raw) || 0) * SELF_MUL);
  }

  // Explosion radius multiplier from Blast Wrap (+20% per level).
  function blastRadiusMul(level) {
    return 1 + 0.2 * Math.max(0, Number(level) || 0);
  }

  // Needle pierce: each robot after the first takes 30% less.
  function pierceMul(index) {
    return Math.pow(0.7, Math.max(0, Number(index) || 0));
  }

  // Knockback impulse for a rocket at a distance (used by player/ai).
  function knockbackMul(radius, dist) {
    var r = Math.max(0.001, Number(radius) || 0.001);
    var d = Math.max(0, Number(dist) || 0);
    if (d >= r) return 0;
    return 1 - d / r;
  }

  // Brief 6: after 3 failed attempts on one level, robot damage drops 10% for
  // that level only. Returns the multiplier applied to robot damage.
  function robotDamageScale(failedAttempts) {
    var n = Number(failedAttempts) || 0;
    return n >= 3 ? 0.9 : 1;
  }

  var api = {
    FALLOFF: FALLOFF,
    CORE_MUL: CORE_MUL,
    SELF_CAP: SELF_CAP,
    robotDamageScale: robotDamageScale,
    falloffMul: falloffMul,
    coreMul: coreMul,
    hitZone: hitZone,
    weaponDamage: weaponDamage,
    shotDamage: shotDamage,
    critChance: critChance,
    rollDamage: rollDamage,
    absorbShield: absorbShield,
    splash: splash,
    splashLinear: splashLinear,
    splashCovered: splashCovered,
    coverMul: coverMul,
    selfDamage: selfDamage,
    blastRadiusMul: blastRadiusMul,
    pierceMul: pierceMul,
    knockbackMul: knockbackMul
  };

  NS.core.damage = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
