'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const gems = require('../../src/core/gems.js');

test('gem values are 1, 5 and 25', () => {
  assert.equal(gems.gemValue('chip'), 1);
  assert.equal(gems.gemValue('shard'), 5);
  assert.equal(gems.gemValue('core'), 25);
  assert.equal(gems.gemValue('nope'), 0);
});

test('Chip-tier robot values at levels 1, 10 and 20', () => {
  for (const level of [1, 10, 20]) {
    assert.equal(gems.robotValue('crawler', level, {}), 1);
    assert.equal(gems.robotValue('gunner', level, {}), 2);
    assert.equal(gems.robotValue('bomber', level, {}), 2);
    assert.equal(gems.robotValue('tosser', level, {}), 3);
    assert.equal(gems.robotValue('drone', level, {}), 3);
  }
});

test('Shard-tier robots add floor(level / 4) Chips', () => {
  assert.equal(gems.robotValue('shieldbot', 1, {}), 5);
  assert.equal(gems.robotValue('shieldbot', 4, {}), 6);
  assert.equal(gems.robotValue('shieldbot', 10, {}), 7);
  assert.equal(gems.robotValue('shieldbot', 20, {}), 10);
  assert.equal(gems.robotValue('bruiser', 1, {}), 8);
  assert.equal(gems.robotValue('bruiser', 10, {}), 10);
  assert.equal(gems.robotValue('hive', 1, {}), 10);
  assert.equal(gems.robotValue('hive', 20, {}), 15);
  assert.equal(gems.shardTierBonus('crawler', 20), 0);
  assert.equal(gems.shardTierBonus('shieldbot', 20), 5);
});

test('Gem Press adds 10% per level, rounded down, min +1 on shard tier', () => {
  // Shard tier: 5 -> floor(5.5)=5, but the minimum is +1.
  assert.equal(gems.robotValue('shieldbot', 1, { press: 1 }), 6);
  // 5 + 2 level chips = 7; floor(7 * 1.2) = 8.
  assert.equal(gems.robotValue('shieldbot', 10, { press: 2 }), 8);
  // 2 shards + 2 level chips = 12 -> floor(14.4) = 14.
  assert.equal(gems.robotValue('hive', 10, { press: 2 }), 14);
  // Chip tier gets no minimum: floor(1 * 1.1) = 1.
  assert.equal(gems.robotValue('crawler', 10, { press: 1 }), 1);
  assert.equal(gems.robotValue('tosser', 10, { press: 1 }), 3);
  assert.equal(gems.robotValue('bruiser', 10, { press: 5 }), Math.floor(10 * 1.5));
});

test('robotDrop lists sum exactly to robotValue', () => {
  const cases = [
    ['crawler', 1, {}], ['gunner', 10, {}], ['shieldbot', 10, {}],
    ['bruiser', 20, { press: 3 }], ['hive', 20, { press: 5 }], ['tosser', 1, { press: 1 }]
  ];
  for (const [id, level, upg] of cases) {
    const list = gems.robotDrops(id, level, upg);
    const total = list.reduce((n, kind) => n + gems.gemValue(kind), 0);
    assert.equal(total, gems.robotValue(id, level, upg), `${id} L${level}`);
  }
  // A Bruiser still pays a Shard and three Chips.
  assert.ok(gems.robotDrops('bruiser', 1, {}).includes('shard'));
  assert.equal(gems.robotDrops('bruiser', 1, {}).filter((g) => g === 'chip').length, 3);
});

test('clear bonus is 15 + 5 per level', () => {
  assert.equal(gems.clearBonus(1), 20);
  assert.equal(gems.clearBonus(5), 40);
  assert.equal(gems.clearBonus(10), 65);
  assert.equal(gems.clearBonus(20), 115);
});

test('no-death bonus is 25% floored, replay pays 50% floored', () => {
  assert.equal(gems.noDeathBonus(100), 25);
  assert.equal(gems.noDeathBonus(101), 25);
  assert.equal(gems.noDeathBonus(0), 0);
  assert.equal(gems.noDeathBonus(-5), 0);
  assert.equal(gems.replayMul(100), 50);
  assert.equal(gems.replayMul(101), 50);
  assert.equal(gems.replayMul(0), 0);
});

test('level payout combines kills, clear bonus, no-death and replay', () => {
  const mix = { crawler: 10, shieldbot: 2 };
  // 10*1 + 2*5 = 20, + clear bonus 20 at level 1 = 40.
  assert.equal(gems.levelPayout(mix, 1, {}), 40);
  // No death: 40 + 10 = 50.
  assert.equal(gems.levelPayout(mix, 1, {}, { noDeath: true }), 50);
  // Replay: half of 40 = 20.
  assert.equal(gems.levelPayout(mix, 1, {}, { replay: true }), 20);
});

test('unknown robots fall back to a Chip instead of NaN', () => {
  assert.equal(gems.robotValue('mystery', 1, {}), 1);
  assert.equal(gems.robotBaseValue('mystery'), 1);
});
