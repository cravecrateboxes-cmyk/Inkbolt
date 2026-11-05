'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const levelgen = require('../../src/core/levelgen.js');
const ZONES = require('../../src/data/zone_templates.js');
const THEMES = require('../../src/data/themes.js');
const ENEMIES = require('../../src/data/enemies.js');
const BOSSES = require('../../src/data/bosses.js');
const LEVELS = require('../../src/data/levels.js');

test('200 generated levels (21..60, 5 seeds each) are deterministic and valid', () => {
  let count = 0;
  for (let level = 21; level <= 60; level++) {
    for (let s = 0; s < 5; s++) {
      const seed = 1000 + s * 7919 + level * 13;
      const a = levelgen.generate(level, seed);
      const b = levelgen.generate(level, seed);
      count++;

      assert.equal(a.n, level);
      assert.equal(a.generated, true);
      assert.equal(a.tiny, false);
      assert.ok(THEMES[a.theme], `L${level} theme ${a.theme}`);
      assert.equal(a.zones.length, levelgen.zoneCountFor(level), `L${level} zone count`);
      assert.ok(a.mix && Object.keys(a.mix).length > 0, `L${level} empty mix`);
      assert.deepEqual(a.unlocks, []);

      // Deterministic per seed.
      assert.deepEqual(a, b, `L${level} seed ${seed} not deterministic`);
      assert.deepEqual(a.zones, b.zones);

      // Every zone exists and passes the structural validator.
      for (const zid of a.zones) {
        assert.ok(ZONES[zid], `L${level} missing zone ${zid}`);
        const v = levelgen.validateZone(ZONES[zid]);
        assert.deepEqual(v.errors, [], `L${level} zone ${zid}`);
      }
      const v = levelgen.validateLevel(a);
      assert.deepEqual(v.errors, [], `L${level} seed ${seed}`);

      // Every mix id is a real robot, caps hold, budget respected.
      let points = 0;
      for (const [id, n] of Object.entries(a.mix)) {
        assert.ok(ENEMIES[id], `L${level} unknown robot ${id}`);
        points += ENEMIES[id].cost * n;
        assert.ok(n > 0);
      }
      assert.ok(a.mix.bruiser === undefined || a.mix.bruiser <= 2 * a.zones.length);
      assert.ok(a.mix.hive === undefined || a.mix.hive <= a.zones.length);
      assert.ok(points <= levelgen.budgetFor(level) * a.zones.length + 1e-9,
        `L${level} overspent ${points}`);

      // Boss cadence.
      if (level % 5 === 0) {
        assert.ok(a.boss, `L${level} missing boss`);
        assert.ok(BOSSES[a.boss]);
        const last = a.zones[a.zones.length - 1];
        assert.equal(ZONES[last].boss, true);
        assert.equal(last, BOSSES[a.boss].arena);
      } else {
        assert.equal(a.boss, null);
        assert.ok(a.zones.every((z) => !ZONES[z].boss));
      }
    }
  }
  assert.equal(count, 200);
});

test('zone count grows with the loop and caps at 7', () => {
  assert.equal(levelgen.zoneCountFor(21), 4);
  assert.equal(levelgen.zoneCountFor(29), 4);
  assert.equal(levelgen.zoneCountFor(30), 5);
  assert.equal(levelgen.zoneCountFor(31), 5);
  assert.equal(levelgen.zoneCountFor(41), 6);
  assert.equal(levelgen.zoneCountFor(51), 7);
  assert.equal(levelgen.zoneCountFor(60), 7);
  assert.equal(levelgen.zoneCountFor(90), 7);
  const def = levelgen.generate(51, 42);
  assert.equal(def.zones.length, 7);
});

test('enemy budget is 8 + 1.6 per level', () => {
  assert.ok(Math.abs(levelgen.budgetFor(21) - 41.6) < 1e-9);
  assert.ok(Math.abs(levelgen.budgetFor(30) - 56) < 1e-9);
  const def = levelgen.generate(30, 7);
  let points = 0;
  for (const [id, n] of Object.entries(def.mix)) points += ENEMIES[id].cost * n;
  assert.ok(points <= levelgen.budgetFor(30) * def.zones.length + 1e-6);
});

test('bosses rotate every five levels with +35% HP per loop', () => {
  assert.equal(levelgen.bossFor(25), 'skimmer');
  assert.equal(levelgen.bossFor(30), 'tank');
  assert.equal(levelgen.bossFor(35), 'colossus');
  assert.equal(levelgen.bossFor(40), 'compactor');
  assert.equal(levelgen.bossFor(45), 'skimmer');
  assert.equal(levelgen.bossFor(50), 'tank');

  assert.equal(levelgen.bossFor(26), null);
  assert.equal(levelgen.bossFor(5), 'skimmer');
  assert.equal(levelgen.bossFor(10), 'tank');
  assert.equal(levelgen.bossFor(15), 'colossus');
  assert.equal(levelgen.bossFor(20), 'compactor');

  assert.equal(levelgen.bossLoopFor(24), 0);
  assert.equal(levelgen.bossLoopFor(25), 1);
  assert.equal(levelgen.bossLoopFor(44), 1);
  assert.equal(levelgen.bossLoopFor(41), 1);
  assert.equal(levelgen.bossLoopFor(45), 2);
  assert.ok(Math.abs(levelgen.hpMulForLoop(1) - 1.35) < 1e-9);
  assert.ok(Math.abs(levelgen.hpMulForLoop(2) - 1.35 * 1.35) < 1e-9);

  const l25 = levelgen.generate(25, 3);
  assert.equal(l25.boss, 'skimmer');
  assert.equal(l25.bossLoop, 1);
  assert.ok(Math.abs(l25.bossHpMul - 1.35) < 1e-9);
  const l45 = levelgen.generate(45, 3);
  assert.equal(l45.boss, 'skimmer');
  assert.equal(l45.bossLoop, 2);
  assert.ok(l45.bossHpMul > 1.8);
});

test('themes rotate through a fixed shuffled order per slot', () => {
  const seed = 987654;
  const themes = [];
  for (let level = 21; level <= 40; level++) themes.push(levelgen.generate(level, seed).theme);
  assert.equal(new Set(themes).size, 20, 'a 20-level loop should show every theme');
  for (const t of themes) assert.ok(THEMES[t]);
  // Same slot -> same order; a different slot -> a different starting order.
  const again = [];
  for (let level = 21; level <= 40; level++) again.push(levelgen.generate(level, seed).theme);
  assert.deepEqual(themes, again);
  const other = [];
  for (let level = 21; level <= 40; level++) other.push(levelgen.generate(level, seed + 1).theme);
  assert.notDeepEqual(themes, other);
});

test('generation clamps low levels instead of crashing', () => {
  const def = levelgen.generate(3, 11);
  assert.equal(def.n, 3);
  assert.ok(def.zones.length >= 4);
  assert.ok(levelgen.validateLevel(def).ok);
});

test('mirrored variants are real, valid templates', () => {
  // Find a generated level that used a mirror (all slots do within a few levels).
  let found = null;
  for (let level = 21; level < 40 && !found; level++) {
    const def = levelgen.generate(level, 4242);
    const m = def.zones.find((z) => z.indexOf('__m') >= 0);
    if (m) found = { def, m };
  }
  assert.ok(found, 'expected at least one mirrored variant');
  assert.ok(ZONES[found.m]);
  assert.deepEqual(levelgen.validateZone(ZONES[found.m]).errors, []);
  assert.equal(ZONES[found.m].variantOf !== undefined, true);
});

test('authored levels still validate through the same checker', () => {
  for (const l of LEVELS) {
    for (const zid of l.zones) {
      assert.deepEqual(levelgen.validateZone(ZONES[zid]).errors, [], `L${l.n} ${zid}`);
    }
  }
});
