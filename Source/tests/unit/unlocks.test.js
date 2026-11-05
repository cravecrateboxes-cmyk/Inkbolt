'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const U = require('../../src/data/unlocks.js');
const W = require('../../src/data/weapons.js');
const G = require('../../src/data/grenades.js');

const EXPECTED = {
  1: ['pip'],
  2: ['pip'],
  3: ['pip', 'buzz'],
  4: ['pip', 'buzz', 'frag'],
  5: ['pip', 'buzz', 'frag', 'rivet'],
  6: ['pip', 'buzz', 'frag', 'rivet', 'popflash'],
  7: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana'],
  8: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon'],
  9: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle'],
  10: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk'],
  11: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet'],
  12: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet', 'cancannon'],
  13: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet', 'cancannon', 'longtom'],
  14: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet', 'cancannon', 'longtom', 'fireaxe'],
  15: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet', 'cancannon', 'longtom', 'fireaxe'],
  16: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet', 'cancannon', 'longtom', 'fireaxe', 'twintap'],
  17: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet', 'cancannon', 'longtom', 'fireaxe', 'twintap', 'hornet'],
  18: ['pip', 'buzz', 'frag', 'rivet', 'popflash', 'katana', 'handcannon', 'needle', 'whisk', 'triplet', 'cancannon', 'longtom', 'fireaxe', 'twintap', 'hornet', 'brick'],
  20: null,
  25: null
};

test('owned weapons at every level 1..25 match the brief', () => {
  const cumulative = [];
  for (let lvl = 1; lvl <= 25; lvl++) {
    if (U[lvl]) cumulative.push(...U[lvl]);
    if (EXPECTED[lvl]) {
      assert.deepEqual(cumulative, EXPECTED[lvl], 'level ' + lvl);
    }
    assert.deepEqual(U.unlocksAt(lvl), cumulative, 'unlocksAt ' + lvl);
  }
  assert.equal(cumulative.length, 17);
  assert.ok(cumulative.includes('scrapper'));
  // Nothing unlocks at 19, 20-24 except the listed rows.
  assert.equal(U[19], undefined);
  assert.equal(U[20], undefined);
  assert.equal(U[26], undefined);
});

test('no weapon unlocks twice and every id exists', () => {
  const seen = [];
  for (const k of Object.keys(U)) {
    for (const id of U[k]) {
      assert.ok(!seen.includes(id), 'duplicate unlock ' + id);
      seen.push(id);
      const found = W.some((w) => w.id === id) || G.some((g) => g.id === id || g.unlockId === id);
      assert.ok(found, 'unlock id missing from the tables: ' + id);
    }
  }
  assert.equal(seen.length, 17);
});

test('weapon unlockLevel fields agree with the unlock table', () => {
  for (const w of W) {
    const lvl = U.unlockLevelOf(w.id);
    assert.equal(lvl, w.unlockLevel, w.id);
  }
  assert.equal(U.unlockLevelOf('frag'), 4);
  assert.equal(U.unlockLevelOf('popflash'), 6);
  assert.equal(U.unlockLevelOf('pip'), 1);
  assert.equal(U.unlockLevelOf('nope'), 0);
});

test('unlocksAt clamps below level 1', () => {
  assert.deepEqual(U.unlocksAt(0), ['pip']);
  assert.deepEqual(U.unlocksAt(-4), ['pip']);
});
