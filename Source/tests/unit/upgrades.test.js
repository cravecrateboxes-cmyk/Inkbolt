'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const UP = require('../../src/data/upgrades.js');
const up = require('../../src/core/upgrades.js');
const rng = require('../../src/core/rng.js');
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('all 19 upgrade cards from the brief are present', () => {
  assert.equal(UP.length, 19);
  const ids = UP.map((u) => u.id);
  assert.deepEqual(ids.slice().sort(), [
    'blast', 'cans', 'core', 'crit', 'dmg', 'edge', 'flash', 'hp', 'jump', 'leech',
    'mag', 'magnet', 'press', 'recoil', 'regen', 'reload', 'speed', 'spread', 'stamina'
  ]);
  for (const u of UP) {
    assert.ok(['Weapon', 'Chassis', 'Module'].includes(u.cat), u.id);
    assert.ok(u.max > 0 && u.base > 0, u.id);
    assert.ok(u.effect.length > 4, u.id);
    assert.equal(typeof u.per, 'number', u.id);
  }
});

test('cost = round5(base * 1.5^level)', () => {
  assert.equal(up.cost(40, 0), 40);
  assert.equal(up.cost(40, 1), 60);
  assert.equal(up.cost(40, 2), 90);
  assert.equal(up.cost(40, 3), 135);
  assert.equal(up.cost(40, 4), 205);
  assert.equal(up.cost(40, 5), 305);
  assert.equal(up.cost(30, 1), 45);
  assert.equal(up.cost(35, 2), 80);
  for (const u of UP) {
    for (let lvl = 0; lvl < u.max; lvl++) {
      const expected = Math.round((u.base * Math.pow(1.5, lvl)) / 5) * 5;
      assert.equal(up.cost(u.base, lvl), expected, `${u.id} lvl ${lvl}`);
    }
  }
});

test('reroll cost starts at 10 and rises by 10 each time', () => {
  assert.equal(up.rerollCost(0), 10);
  assert.equal(up.rerollCost(1), 20);
  assert.equal(up.rerollCost(2), 30);
  assert.equal(up.rerollCost(5), 60);
});

test('Deep Mags grows 30 to 36 to 42', () => {
  assert.equal(up.applyMag(30, 0), 30);
  assert.equal(up.applyMag(30, 1), 36);
  assert.equal(up.applyMag(30, 2), 42);
  assert.equal(up.applyMag(30, 3), 48);
  assert.equal(up.applyMag(5, 1), 6);
  assert.equal(up.applyMag(12, 1), 15);
});

test('health, reload and the other stat helpers follow the card text', () => {
  assert.equal(up.maxHealth(0), 100);
  assert.equal(up.maxHealth(6), 220);
  assert.equal(up.reloadMul(0), 1);
  assert.ok(near(up.reloadMul(1), 1 / 1.15));
  assert.ok(near(up.reloadSpeedMul(2), 1.15 * 1.15));
  assert.ok(near(up.recoilMul(4), 0.4));
  assert.ok(near(up.spreadMul(4), 0.52));
  assert.ok(near(up.damageMul(6), 1.9));
  assert.ok(near(up.moveMul(4), 1.32));
  assert.ok(near(up.jumpMul(3), 1.45));
  assert.ok(near(up.magnetMul(3), 2.5));
  assert.ok(near(up.blastMul(3), 1.6));
  assert.ok(near(up.flashBlindMul(2), 0.49));
  assert.equal(up.regenRate(2), 3);
  assert.equal(up.leechHeal(3), 9);
  assert.equal(up.extraGrenades(3), 3);
  assert.ok(near(up.critChance(5), 0.3));
});

test('draw returns exactly three distinct cards', () => {
  up.resetBag();
  const r = rng.mulberry32(1234);
  const cards = up.draw(r, {}, 3);
  assert.equal(cards.length, 3);
  const ids = cards.map((c) => c.id);
  assert.equal(new Set(ids).size, 3);
  for (const c of cards) {
    assert.ok(UP.includes(c));
    assert.ok(c.id && c.cat && c.name && c.effect && c.max && c.base);
  }
});

test('draw never offers a maxed card', () => {
  up.resetBag();
  const owned = {};
  for (const u of UP) owned[u.id] = u.max;
  assert.deepEqual(up.draw(rng.mulberry32(7), owned, 3), []);

  owned.dmg = 6;
  const r = rng.mulberry32(7);
  for (let i = 0; i < 40; i++) {
    const cards = up.draw(r, owned, 3);
    assert.ok(cards.every((c) => c.id !== 'dmg'), 'offered a maxed dmg card');
  }

  // Only two cards remain available: at most two come back.
  const almost = {};
  for (const u of UP) almost[u.id] = u.max;
  almost.dmg = 0;
  almost.hp = 0;
  const two = up.draw(rng.mulberry32(99), almost, 3);
  assert.equal(two.length, 2);
  assert.deepEqual(two.map((c) => c.id).sort(), ['dmg', 'hp']);
});

test('the shuffled bag shows every card over time', () => {
  up.resetBag();
  const r = rng.mulberry32(2024);
  const seen = new Set();
  for (let i = 0; i < 8; i++) { // 8 * 3 = 24 draws from 19 cards
    for (const c of up.draw(r, {}, 3)) seen.add(c.id);
  }
  assert.equal(seen.size, 19);
});

test('draw is deterministic for a given rng and bag state', () => {
  up.resetBag();
  const a = up.draw(rng.mulberry32(55), {}, 3).map((c) => c.id);
  up.resetBag();
  const b = up.draw(rng.mulberry32(55), {}, 3).map((c) => c.id);
  assert.deepEqual(a, b);
});

test('effectValue reports the actual number for each card', () => {
  assert.ok(near(up.effectValue('dmg', 2), 1.3));
  assert.equal(up.effectValue('mag', 2), 1.4);
  assert.equal(up.effectValue('hp', 1), 120);
  assert.equal(up.effectValue('cans', 2), 2);
  assert.equal(up.effectValue('unknown', 3), 3);
});
