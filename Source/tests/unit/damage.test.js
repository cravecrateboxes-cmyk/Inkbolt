'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const W = require('../../src/data/weapons.js');
const damage = require('../../src/core/damage.js');

const byId = (id) => W.find((w) => w.id === id);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

test('weapon table has every gun and melee weapon with its brief damage', () => {
  assert.equal(W.length, 15);
  assert.equal(byId('pip').damage, 18);
  assert.equal(byId('handcannon').damage, 55);
  assert.equal(byId('twintap').damage, 16);
  assert.deepEqual([byId('twintap').burst, byId('twintap').burstGap], [2, 0.06]);
  assert.equal(byId('buzz').damage, 11);
  assert.equal(byId('whisk').damage, 8);
  assert.equal(byId('hornet').damage, 14);
  assert.equal(byId('rivet').damage, 22);
  assert.equal(byId('triplet').damage, 26);
  assert.equal(byId('longtom').damage, 60);
  assert.equal(byId('brick').damage, 26);
  assert.equal(byId('needle').damage, 160);
  assert.equal(byId('cancannon').damage, 140);
  assert.equal(byId('katana').damage, 45);
  assert.equal(byId('fireaxe').damage, 75);
  assert.equal(byId('scrapper').damage, 9);
  assert.equal(byId('scrapper').pellets, 9);
  assert.equal(byId('pip').reserve, Infinity);
});

test('Pip damage at the five test ranges', () => {
  const pip = byId('pip');
  assert.equal(damage.weaponDamage(pip, { dist: 0 }), 18);
  assert.equal(damage.weaponDamage(pip, { dist: 10 }), 18);
  assert.ok(near(damage.weaponDamage(pip, { dist: 25 }), 14.4));
  assert.ok(near(damage.weaponDamage(pip, { dist: 40 }), 10.8));
  assert.ok(near(damage.weaponDamage(pip, { dist: 70 }), 10.8));
});

test('SMG, rifle and sniper falloff tables', () => {
  const buzz = byId('buzz');
  assert.equal(damage.weaponDamage(buzz, { dist: 0 }), 11);
  assert.equal(damage.weaponDamage(buzz, { dist: 10 }), 11);
  assert.ok(near(damage.weaponDamage(buzz, { dist: 25 }), 5.5));
  assert.ok(near(damage.weaponDamage(buzz, { dist: 70 }), 5.5));

  const rivet = byId('rivet');
  assert.equal(damage.weaponDamage(rivet, { dist: 0 }), 22);
  assert.equal(damage.weaponDamage(rivet, { dist: 30 }), 22);
  assert.ok(near(damage.weaponDamage(rivet, { dist: 40 }), 19.8));
  assert.ok(near(damage.weaponDamage(rivet, { dist: 60 }), 15.4));
  assert.ok(near(damage.weaponDamage(rivet, { dist: 70 }), 15.4));

  const needle = byId('needle');
  for (const d of [0, 10, 25, 40, 70]) {
    assert.equal(damage.weaponDamage(needle, { dist: d }), 160);
  }
});

test('falloffMul matches the table endpoints', () => {
  assert.equal(damage.falloffMul('pistol', 0), 1);
  assert.equal(damage.falloffMul('pistol', 15), 1);
  assert.ok(near(damage.falloffMul('pistol', 35), 0.6));
  assert.equal(damage.falloffMul('smg', 25), 0.5);
  assert.ok(near(damage.falloffMul('rifle', 45), 0.85));
  assert.equal(damage.falloffMul('sniper', 999), 1);
  assert.equal(damage.falloffMul('unknown', 999), 1);
});

test('core hits: Pip x1.75, Long Tom x2.0, Needle x2.5', () => {
  assert.ok(near(damage.weaponDamage(byId('pip'), { dist: 0, hitZone: 'core' }), 31.5));
  assert.ok(near(damage.weaponDamage(byId('longtom'), { dist: 0, hitZone: 'core' }), 120));
  assert.ok(near(damage.weaponDamage(byId('needle'), { dist: 0, hitZone: 'core' }), 400));
  assert.equal(damage.weaponDamage(byId('pip'), { dist: 0, hitZone: 'body' }), 18);
  assert.equal(damage.hitZone(byId('pip'), 'core'), 1.75);
  assert.equal(damage.hitZone(byId('pip'), 'body'), 1);
});

test('a shielded target cannot be core-hit', () => {
  const shielded = damage.weaponDamage(byId('needle'), { dist: 0, hitZone: 'core', shield: true });
  assert.ok(near(shielded, 160));
});

test('Heavy Slugs 0 to 6 scales weapon damage by +15% per level', () => {
  const pip = byId('pip');
  const expected = [18, 20.7, 23.4, 26.1, 28.8, 31.5, 34.2];
  for (let lvl = 0; lvl <= 6; lvl++) {
    assert.ok(near(damage.weaponDamage(pip, { dist: 0, upg: { dmg: lvl } }), expected[lvl]), 'level ' + lvl);
  }
});

test('Core Finder adds 15% core damage per level on top of the zone multiplier', () => {
  const dmg = damage.weaponDamage(byId('pip'), { dist: 0, hitZone: 'core', upg: { core: 4 } });
  assert.ok(near(dmg, 18 * 1.75 * 1.6));
  const body = damage.weaponDamage(byId('pip'), { dist: 0, hitZone: 'body', upg: { core: 4 } });
  assert.equal(body, 18);
});

test('crit doubles, blind adds 25%, and they stack', () => {
  const pip = byId('pip');
  assert.equal(damage.weaponDamage(pip, { dist: 0, crit: true }), 36);
  assert.ok(near(damage.weaponDamage(pip, { dist: 0, blinded: true }), 22.5));
  assert.ok(near(damage.weaponDamage(pip, { dist: 0, crit: true, blinded: true }), 45));
  assert.ok(near(damage.critChance(5), 0.3));
  assert.equal(damage.critChance(0), 0);

  // Fixed RNG: 0.29 crits at 30%, 0.31 does not.
  const withCrit = damage.rollDamage(pip, { dist: 0, critLevel: 5 }, () => 0.29);
  const noCrit = damage.rollDamage(pip, { dist: 0, critLevel: 5 }, () => 0.31);
  assert.equal(withCrit, 36);
  assert.equal(noCrit, 18);
});

test('shotguns pay per pellet and the full pull is nine pellets', () => {
  const scrapper = byId('scrapper');
  assert.equal(damage.weaponDamage(scrapper, { dist: 0 }), 9);
  assert.equal(damage.shotDamage(scrapper, { dist: 0 }), 81);
  assert.equal(damage.shotDamage(scrapper, { dist: 0, hitZone: 'core' }), 141.75);
});

test('Shieldbot shield absorbs damage first', () => {
  const a = damage.absorbShield(100, 150);
  assert.deepEqual(a, { hp: 0, shield: 50, absorbed: 100, damaged: 100, broke: false });

  const b = damage.absorbShield(200, 150);
  assert.deepEqual(b, { hp: 50, shield: 0, absorbed: 150, damaged: 200, broke: true });

  const c = damage.absorbShield(20, 0);
  assert.equal(c.hp, 20);
  assert.equal(c.shield, 0);
  assert.equal(c.broke, false);
});

test('rocket splash at 0, 2, 4 and 4.1 m, including Blast Wrap radius', () => {
  assert.equal(damage.splash(120, 4, 0), 120);
  assert.ok(near(damage.splash(120, 4, 2), 120 * Math.pow(0.5, 0.7), 1e-9));
  assert.equal(damage.splash(120, 4, 4), 0);
  assert.equal(damage.splash(120, 4, 4.1), 0);

  const wide = damage.splash(120, 4, 4, 1.6);
  assert.ok(near(wide, 120 * Math.pow(0.375, 0.7), 1e-9));
  assert.equal(damage.splash(120, 4, 6.4, 1.6), 0);
});

test('grenade splash is linear and cover halves it', () => {
  assert.equal(damage.splashLinear(150, 5, 0), 150);
  assert.equal(damage.splashLinear(150, 5, 2.5), 75);
  assert.equal(damage.splashLinear(150, 5, 5), 0);
  assert.equal(damage.coverMul(true), 0.5);
  assert.equal(damage.coverMul(false), 1);
  assert.equal(damage.splashCovered(120, 4, 2, 1, true), damage.splash(120, 4, 2, 1) * 0.5);
});

test('blast radius multiplier and knockback', () => {
  assert.equal(damage.blastRadiusMul(0), 1);
  assert.ok(near(damage.blastRadiusMul(3), 1.6));
  assert.equal(damage.knockbackMul(4, 0), 1);
  assert.equal(damage.knockbackMul(4, 2), 0.5);
  assert.equal(damage.knockbackMul(4, 4), 0);
});

test('self damage is 35% capped at 35', () => {
  assert.equal(damage.selfDamage(100), 35);
  assert.equal(damage.selfDamage(150), 35);
  assert.equal(damage.selfDamage(40), 14);
  assert.equal(damage.selfDamage(0), 0);
  assert.equal(damage.selfDamage(-10), 0);
});

test('Needle pierce drops 30% per robot', () => {
  assert.equal(damage.pierceMul(0), 1);
  assert.ok(near(damage.pierceMul(1), 0.7));
  assert.ok(near(damage.pierceMul(2), 0.49));
});

test('unknown or missing weapon data never returns NaN', () => {
  assert.equal(damage.weaponDamage(null, {}), 0);
  const noFalloff = { damage: 10 };
  assert.equal(damage.weaponDamage(noFalloff, { dist: 999 }), 10);
  assert.equal(damage.falloffMul('none', 500), 1);
});

test("robot damage eases 10% only after three failed attempts", () => {
  assert.equal(damage.robotDamageScale(0), 1);
  assert.equal(damage.robotDamageScale(2), 1);
  assert.equal(damage.robotDamageScale(3), 0.9);
  assert.equal(damage.robotDamageScale(7), 0.9);
  assert.equal(damage.robotDamageScale(undefined), 1);
});
