'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const W = require('../../src/data/weapons.js');
const G = require('../../src/data/grenades.js');
const E = require('../../src/data/enemies.js');
const B = require('../../src/data/bosses.js');
const UP = require('../../src/data/upgrades.js');
const THEMES = require('../../src/data/themes.js');
const LEVELS = require('../../src/data/levels.js');
const ZONES = require('../../src/data/zone_templates.js');

const KIT = new Set(('bookshelf books toyblock chest bed ball pencil sock fence shed gardenhose tree planter ' +
  'counter fridge microwave cereal sink cabinet table chair desk chalkboard globe blackboard ' +
  'poolslide lounger poolwater umbrella cabin pine rock bridge snowwall igloo iceblock sandbag ' +
  'hangar watchtower crate1 barrel car billboard lamppost shelf pallet bale crane girder cone ' +
  'mixer lane pinrack ballreturn locker curtain hospitalbed vending acunit watertank plank ' +
  'arcadecab prize ballpit pipe grate carstack tyre tyre_stack magnet conveyor chutemouth ' +
  'dumpster bin cart bench sign cratebox').split(/\s+/));

const HEX = /^#[0-9A-Fa-f]{6}$/;

test('weapon schema fields every subsystem expects', () => {
  for (const w of W) {
    for (const key of ['id', 'name', 'cls', 'slot', 'unlockLevel', 'mode', 'damage', 'rpm',
      'burst', 'burstGap', 'pellets', 'spreadHip', 'spreadAim', 'recoilV', 'recoilH',
      'reload', 'mag', 'reserve', 'falloff', 'coreMul', 'moveMul', 'sound']) {
      assert.ok(key in w, `${w.id} missing ${key}`);
    }
    assert.ok(['pistol', 'smg', 'rifle', 'sniper', 'rocket', 'melee', 'shotgun'].includes(w.cls), w.id);
    assert.ok(w.damage > 0);
    assert.ok(w.mag >= 0);
  }
  assert.equal(W.find((w) => w.id === 'needle').coreMul, 2.5);
  assert.equal(W.find((w) => w.id === 'needle').zoom, 3.5);
  assert.equal(W.find((w) => w.id === 'longtom').coreMul, 2.0);
  assert.equal(W.find((w) => w.id === 'needle').pierce, 2);
  assert.equal(W.find((w) => w.id === 'cancannon').splash, 120);
  assert.equal(W.find((w) => w.id === 'cancannon').splashRadius, 4);
  assert.equal(W.find((w) => w.id === 'fireaxe').chargeMul, 2);
  assert.equal(W.find((w) => w.id === 'katana').combo, 3);
});

test('grenades match brief 5.3', () => {
  assert.equal(G.length, 2);
  const frag = G.find((g) => g.id === 'frag');
  const flash = G.find((g) => g.id === 'flash');
  assert.equal(frag.damage, 150);
  assert.equal(frag.radius, 5);
  assert.equal(frag.fuse, 2.2);
  assert.equal(frag.selfMul, 0.35);
  assert.equal(frag.selfCap, 35);
  assert.equal(flash.damage, 10);
  assert.equal(flash.radius, 10);
  assert.equal(flash.fuse, 1.5);
  assert.equal(flash.blind, 3.5);
});

test('eight robots with the brief HP, speed, costs and gems', () => {
  const ids = Object.keys(E).filter((k) => E[k] && E[k].id);
  assert.deepEqual(ids.sort(), ['bomber', 'bruiser', 'crawler', 'drone', 'gunner', 'hive', 'shieldbot', 'tosser']);
  const expect = {
    crawler: { hp: 30, speed: 5.0, gems: 'chip', cost: 1, firstLevel: 1 },
    gunner: { hp: 55, speed: 3.0, gems: 'chip', cost: 2, firstLevel: 2 },
    bomber: { hp: 25, speed: 4.2, gems: 'chip', cost: 1.5, firstLevel: 3 },
    tosser: { hp: 60, speed: 2.6, gems: 'chip', cost: 2.5, firstLevel: 4 },
    drone: { hp: 35, speed: 4.5, gems: 'chip', cost: 2, firstLevel: 6 },
    shieldbot: { hp: 90, shield: 150, speed: 2.4, gems: 'shard', cost: 4, firstLevel: 7 },
    bruiser: { hp: 260, speed: 2.2, gems: 'shard', cost: 6, firstLevel: 8 },
    hive: { hp: 200, speed: 0, gems: 'shard', cost: 7, firstLevel: 11 }
  };
  for (const id of Object.keys(expect)) {
    for (const [key, value] of Object.entries(expect[id])) {
      assert.equal(E[id][key], value, `${id}.${key}`);
    }
    for (const key of ['radius', 'height', 'coreHeight', 'attack', 'damage', 'windup', 'cooldown', 'range']) {
      assert.ok(key in E[id], `${id} missing ${key}`);
    }
    assert.equal(typeof E[id].flying, 'boolean');
  }
  assert.equal(E.drone.flying, true);
  assert.equal(E.hive.stationary, true);
  assert.equal(E.shieldbot.shield, 150);
  assert.equal(E.bruiser.chargeSpeed, 9.0);
  assert.equal(E.hive.maxChildren, 3);
});

test('robot HP and damage scaling match brief 5.7', () => {
  const scale = require('../../src/data/enemies.js');
  // The module export is the table; the scaling helpers hang off INK.data.
  const S = require('../../src/data/enemies.js') && globalThis.INK.data.ENEMY_SCALE;
  assert.equal(S.hpAt(1), 1);
  assert.ok(Math.abs(S.hpAt(40) - 3.34) < 1e-9);
  assert.ok(Math.abs(S.hpAt(41) - 3.37) < 1e-9);
  assert.equal(S.damageAt(1), 1);
  assert.ok(Math.abs(S.damageAt(10) - 1.36) < 1e-9);
  assert.equal(S.damageAt(100), 3);
  assert.ok(scale);
});

test('four bosses with arenas that exist in the zone library', () => {
  const ids = Object.keys(B).filter((k) => B[k] && B[k].id);
  assert.deepEqual(ids.sort(), ['colossus', 'compactor', 'skimmer', 'tank']);
  for (const id of ids) {
    const b = B[id];
    assert.equal(b.phases, 3);
    assert.ok(b.hp >= 2500);
    assert.ok(b.gems.core > 0 && b.gems.shard > 0);
    assert.ok(ZONES[b.arena], `${id} arena ${b.arena} missing`);
    assert.equal(ZONES[b.arena].boss, true, `${id} arena not a boss template`);
    assert.ok(b.desc.length > 10);
  }
  assert.equal(B.skimmer.hp, 2500);
  assert.equal(B.tank.hp, 4500);
  assert.equal(B.colossus.hp, 7000);
  assert.equal(B.compactor.hp, 11000);
  // Loop HP: one full four-boss rotation is 20 levels.
  assert.equal(B.bossHpMulForLevel(5), 1);
  assert.ok(Math.abs(B.bossHpMulForLevel(25) - 1.35) < 1e-9);
  assert.ok(Math.abs(B.bossHpMulForLevel(44) - 1.35) < 1e-9);
  assert.ok(Math.abs(B.bossHpMulForLevel(45) - 1.35 * 1.35) < 1e-9);
});

test('20 theme palettes with valid hexes and kit kinds art-b implements', () => {
  const keys = Object.keys(THEMES);
  assert.ok(keys.length >= 18);
  for (const key of keys) {
    const t = THEMES[key];
    assert.equal(t.id, key);
    assert.ok(t.name && t.name.length > 2);
    for (const role of ['main', 'secondary', 'accent', 'ground']) {
      assert.match(t.palette[role], HEX, `${key}.${role}`);
    }
    assert.match(t.sky, HEX, `${key}.sky`);
    assert.match(t.fog, HEX, `${key}.fog`);
    for (const role of ['wall', 'low', 'crate', 'container', 'landmark']) {
      assert.ok(KIT.has(t.kit[role]), `${key}.kit.${role} = ${t.kit[role]} is not a kit kind`);
    }
    assert.ok(Array.isArray(t.kit.decor) && t.kit.decor.length >= 3, key + ' decor');
    for (const d of t.kit.decor) assert.ok(KIT.has(d), `${key} decor ${d}`);
  }
  assert.equal(THEMES.bedroom.palette.main, '#8ED2FF');
  assert.equal(THEMES.bedroom.palette.secondary, '#FFB4CF');
  assert.equal(THEMES.pool.palette.main, '#5BD3F0');
  assert.equal(THEMES.military.palette.main, '#9FB06A');
  assert.equal(THEMES.recycling.palette.accent, '#FFB21E');
  assert.equal(THEMES.bedroom.tiny, true);
  assert.equal(THEMES.toytown.tiny, false);
});

test('20 levels with the brief mixes, unlocks, bosses and zone counts', () => {
  assert.equal(LEVELS.length, 20);
  const check = {
    1: { theme: 'bedroom', zones: 3, mix: { crawler: 18 }, boss: null },
    2: { theme: 'backyard', zones: 3, mix: { crawler: 16, gunner: 4 }, boss: null },
    3: { theme: 'kitchen', zones: 3, mix: { crawler: 14, gunner: 6, bomber: 3 }, boss: null },
    4: { theme: 'classroom', zones: 4, mix: { crawler: 14, gunner: 6, bomber: 4, tosser: 2 }, boss: null },
    5: { theme: 'pool', zones: 4, boss: 'skimmer' },
    8: { theme: 'toytown', zones: 4, boss: null },
    10: { theme: 'military', zones: 4, boss: 'tank' },
    12: { theme: 'stockpile', zones: 5, boss: null },
    15: { theme: 'warehouse', zones: 5, boss: 'colossus' },
    18: { theme: 'drain', zones: 6, boss: null },
    20: { theme: 'recycling', zones: 5, boss: 'compactor' }
  };
  for (const [n, want] of Object.entries(check)) {
    const l = LEVELS[Number(n) - 1];
    assert.equal(l.n, Number(n));
    assert.equal(l.theme, want.theme);
    assert.equal(l.zones.length, want.zones, 'zones at ' + n);
    assert.equal(l.boss, want.boss, 'boss at ' + n);
    if (want.mix) assert.deepEqual(l.mix, want.mix, 'mix at ' + n);
  }

  for (let i = 0; i < LEVELS.length; i++) {
    const l = LEVELS[i];
    assert.equal(l.n, i + 1);
    assert.ok(THEMES[l.theme], 'theme ' + l.theme);
    assert.equal(typeof l.time, 'number');
    assert.ok(Array.isArray(l.unlocks));
    for (let zi = 0; zi < l.zones.length; zi++) {
      const zid = l.zones[zi];
      assert.ok(ZONES[zid], `${l.n} missing zone ${zid}`);
      const isArenaSlot = !!l.boss && zi === l.zones.length - 1;
      if (!isArenaSlot) {
        assert.equal(ZONES[zid].boss, false, `${l.n} uses a boss arena outside the boss slot: ${zid}`);
      }
    }
    if (l.boss) {
      assert.ok(B[ l.boss ], 'boss ' + l.boss);
      const last = l.zones[l.zones.length - 1];
      assert.equal(ZONES[last].boss, true, `${l.n} last zone is not an arena`);
      assert.equal(ZONES[last].id, B[l.boss].arena);
    }
    for (const id of Object.keys(l.mix)) assert.ok(E[id], `${l.n} unknown robot ${id}`);
    for (const id of l.unlocks) {
      assert.ok(W.some((w) => w.id === id) || G.some((g) => g.id === id || g.unlockId === id), `${l.n} unlock ${id}`);
    }
  }
  // Boss levels are every fifth level.
  for (const l of LEVELS) assert.equal(!!l.boss, l.n % 5 === 0, 'boss cadence at ' + l.n);
});

test('upgrades data exposes the fields the bench and HUD read', () => {
  assert.equal(UP.length, 19);
  for (const u of UP) {
    assert.ok(u.id && u.cat && u.name && u.effect);
    assert.ok(Number.isInteger(u.max) && Number.isInteger(u.base));
    assert.ok(u.apply);
  }
  assert.equal(UP.find((u) => u.id === 'hp').base, 35);
  assert.equal(UP.find((u) => u.id === 'press').max, 5);
  assert.equal(UP.find((u) => u.id === 'mag').max, 4);
});

test('zone library exposes a clean keyed object plus non-enumerable helpers', () => {
  const keys = Object.keys(ZONES);
  assert.ok(keys.length >= 22);
  assert.ok(ZONES.ids.length === keys.length);
  assert.equal(keys.filter((k) => ZONES[k].boss).length, 4);
  assert.ok(!keys.includes('ids'));
  for (const key of keys) {
    assert.equal(ZONES[key].id, key);
    assert.equal(ZONES[key].w, 32);
    assert.equal(ZONES[key].h, 32);
    assert.equal(ZONES[key].rows.length, 32);
    assert.ok(ZONES[key].name && ZONES[key].intent);
  }
});
