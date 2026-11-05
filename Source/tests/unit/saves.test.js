'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const saves = require('../../src/core/saves.js');

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    key(i) { return [...map.keys()][i] ?? null; },
    get length() { return map.size; }
  };
}

function fresh() {
  const s = fakeStorage();
  saves.setStorage(s);
  return s;
}

test('newSlot has the v1 schema and default loadout', () => {
  fresh();
  const s = saves.newSlot(1);
  assert.equal(s.v, 1);
  assert.equal(s.id, 1);
  assert.equal(s.level, 1);
  assert.equal(s.highest, 0);
  assert.equal(s.gems, 0);
  assert.deepEqual(s.upgrades, {});
  assert.equal(s.loadout.pistol, 'pip');
  assert.deepEqual(s.stats, { kills: 0, deaths: 0, time: 0, coreHits: 0 });
  assert.ok(Number.isInteger(s.seed));
  assert.ok(s.saved > 0);
});

test('create, write, load and list a slot', () => {
  const store = fresh();
  const s = saves.newSlot(1);
  s.level = 7;
  s.highest = 6;
  s.gems = 182;
  s.upgrades = { dmg: 2, hp: 1 };
  assert.equal(saves.writeSlot(s), true);
  assert.equal(saves.hasAny(), true);
  assert.ok(store.map.has('inkbolt.slot1'));
  assert.ok(s.saved > 0);

  const back = saves.loadSlot(1);
  assert.equal(back.level, 7);
  assert.equal(back.highest, 6);
  assert.equal(back.gems, 182);
  assert.deepEqual(back.upgrades, { dmg: 2, hp: 1 });

  const all = saves.list();
  assert.equal(all.length, 1);
  assert.equal(all[0].id, 1);
  assert.equal(saves.newest().id, 1);
});

test('three slots, replacement and delete', () => {
  fresh();
  for (let i = 1; i <= 3; i++) {
    const s = saves.newSlot(i);
    s.highest = i;
    assert.equal(saves.writeSlot(s), true);
  }
  assert.equal(saves.list().length, 3);
  assert.equal(saves.firstFreeSlot(), 0);

  // Overwriting slot 2 keeps one entry per slot.
  const two = saves.loadSlot(2);
  two.highest = 9;
  saves.writeSlot(two);
  assert.equal(saves.list().length, 3);
  assert.equal(saves.loadSlot(2).highest, 9);

  assert.equal(saves.deleteSlot(2), true);
  assert.equal(saves.loadSlot(2), null);
  assert.equal(saves.list().length, 2);
  assert.equal(saves.firstFreeSlot(), 2);

  // Out-of-range ids are refused.
  assert.equal(saves.writeSlot({ id: 4, level: 2 }), false);
  assert.equal(saves.loadSlot(0), null);
  assert.equal(saves.deleteSlot(9), false);
});

test('every write keeps a .bak copy of the previous value', () => {
  const store = fresh();
  const s = saves.newSlot(1);
  s.gems = 10;
  saves.writeSlot(s);
  s.gems = 25;
  saves.writeSlot(s);

  const bak = JSON.parse(store.map.get('inkbolt.slot1.bak'));
  assert.equal(bak.gems, 10);
  assert.equal(JSON.parse(store.map.get('inkbolt.slot1')).gems, 25);
});

test('corrupt live JSON falls back to the backup', () => {
  const store = fresh();
  const s = saves.newSlot(1);
  s.gems = 40;
  saves.writeSlot(s);
  s.gems = 80;
  saves.writeSlot(s);
  store.map.set('inkbolt.slot1', '{ this is not json');

  const back = saves.loadSlot(1);
  assert.ok(back, 'expected the backup to load');
  assert.equal(back.gems, 40);
  // The live key is repaired on read.
  assert.equal(JSON.parse(store.map.get('inkbolt.slot1')).gems, 40);
});

test('missing or double-corrupt data returns null', () => {
  const store = fresh();
  assert.equal(saves.loadSlot(1), null);
  store.map.set('inkbolt.slot1', 'nope');
  store.map.set('inkbolt.slot1.bak', 'also nope');
  assert.equal(saves.loadSlot(1), null);
});

test('v0/partial slots migrate to v1 with defaults filled in', () => {
  const store = fresh();
  store.map.set('inkbolt.slot2', JSON.stringify({ v: 0, id: 2, level: 7, gems: 12 }));
  const s = saves.loadSlot(2);
  assert.equal(s.v, 1);
  assert.equal(s.level, 7);
  assert.equal(s.highest, 6);
  assert.equal(s.gems, 12);
  assert.deepEqual(s.upgrades, {});
  assert.equal(s.loadout.pistol, 'pip');
  assert.deepEqual(s.stats, { kills: 0, deaths: 0, time: 0, coreHits: 0 });
  assert.ok(s.seed >= 0);
});

test('settings default exactly to the brief values and merge on save', () => {
  fresh();
  assert.deepEqual(saves.settings(), {
    sfx: true,
    mouseSens: 1.0,
    touchSens: 1.0,
    fov: 85,
    invertY: false,
    graphics: 'auto',
    shake: true,
    headBob: true,
    reduceFlash: false
  });
  saves.saveSettings({ fov: 100, graphics: 'low', shake: false });
  const s = saves.settings();
  assert.equal(s.fov, 100);
  assert.equal(s.graphics, 'low');
  assert.equal(s.shake, false);
  // Unspecified keys keep their defaults.
  assert.equal(s.mouseSens, 1.0);
  assert.equal(s.sfx, true);
});

test('resetAll clears slots, settings and backups', () => {
  const store = fresh();
  for (let i = 1; i <= 3; i++) saves.writeSlot(saves.newSlot(i));
  saves.saveSettings({ fov: 90 });
  const before = store.map.size;
  assert.ok(before >= 4);
  saves.resetAll();
  const left = [...store.map.keys()].filter((k) => k.indexOf('inkbolt.') === 0);
  assert.deepEqual(left, []);
  assert.equal(saves.list().length, 0);
  assert.equal(saves.settings().fov, 85);
});

test('a throwing storage backend is guarded, never fatal', () => {
  saves.setStorage({
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); },
    removeItem() { throw new Error('denied'); },
    key() { throw new Error('denied'); },
    get length() { throw new Error('denied'); }
  });
  assert.equal(saves.loadSlot(1), null);
  assert.equal(saves.writeSlot(saves.newSlot(1)), false);
  assert.deepEqual(saves.list(), []);
  assert.equal(saves.settings().fov, 85);
  assert.doesNotThrow(() => saves.resetAll());
});

test('useMemory gives a usable store without localStorage', () => {
  saves.setStorage(null);
  saves.useMemory();
  const s = saves.newSlot(3);
  s.gems = 5;
  assert.equal(saves.writeSlot(s), true);
  assert.equal(saves.loadSlot(3).gems, 5);
  saves.resetAll();
});

test('ago() formats both elapsed times and timestamps', () => {
  assert.equal(saves.ago(0), 'just now');
  assert.equal(saves.ago(20 * 1000), 'just now');
  assert.equal(saves.ago(60 * 1000), '1 min ago');
  assert.equal(saves.ago(12 * 60 * 1000), '12 min ago');
  assert.equal(saves.ago(3 * 60 * 60 * 1000), '3 hours ago');
  assert.equal(saves.ago(2 * 24 * 60 * 60 * 1000), '2 days ago');
  assert.equal(saves.ago(Date.now() - 12 * 60 * 1000), '12 min ago');
  assert.equal(saves.ago(-10), 'just now');
});
