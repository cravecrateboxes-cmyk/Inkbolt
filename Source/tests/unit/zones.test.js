'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const ZONES = require('../../src/data/zone_templates.js');
const levelgen = require('../../src/core/levelgen.js');
const LEVELS = require('../../src/data/levels.js');

const SOLID = '#=cCT';

function cells(t, ch) {
  const out = [];
  for (let y = 0; y < t.rows.length; y++) {
    for (let x = 0; x < t.rows[y].length; x++) if (t.rows[y][x] === ch) out.push([x, y]);
  }
  return out;
}

test('every template is a valid 32x32 playable zone', () => {
  const ids = ZONES.ids;
  assert.ok(ids.length >= 22, 'need at least 22 templates, have ' + ids.length);
  for (const id of ids) {
    const t = ZONES[id];
    assert.equal(t.rows.length, 32, id + ' height');
    for (const row of t.rows) assert.equal(row.length, 32, id + ' row width');

    const p = cells(t, 'P');
    const g = cells(t, 'G');
    assert.equal(p.length, 1, id + ' P count');
    assert.equal(g.length, 1, id + ' G count');
    assert.ok(g[0][0] === 0 || g[0][1] === 0 || g[0][0] === 31 || g[0][1] === 31, id + ' G on edge');

    // Border is solid except the gate cell.
    for (let x = 0; x < 32; x++) {
      assert.ok(t.rows[0][x] === '#' || t.rows[0][x] === 'G', id + ' top border');
      assert.ok(t.rows[31][x] === '#' || t.rows[31][x] === 'G', id + ' bottom border');
    }
    for (let y = 0; y < 32; y++) {
      assert.ok(t.rows[y][0] === '#' || t.rows[y][0] === 'G', id + ' left border');
      assert.ok(t.rows[y][31] === '#' || t.rows[y][31] === 'G', id + ' right border');
    }

    // Entry is inside the border, and the gate approach is open.
    assert.ok(p[0][0] > 0 && p[0][0] < 31 && p[0][1] > 0 && p[0][1] < 31, id + ' P on border');
    const [gx, gy] = g[0];
    const approach = gy === 0 ? [gx, 1] : gy === 31 ? [gx, 30] : gx === 0 ? [1, gy] : [30, gy];
    assert.ok(!SOLID.includes(t.rows[approach[1]][approach[0]]), id + ' gate approach blocked');

    // Required content.
    const cover = cells(t, '=').length + cells(t, 'c').length + cells(t, 'C').length + cells(t, 'T').length;
    assert.ok(cover >= 4, id + ' cover ' + cover);
    assert.ok(cells(t, 'S').length >= 4, id + ' spawns');
    assert.ok(cells(t, 'a').length >= 1, id + ' ammo');
    assert.ok(cells(t, 'h').length >= 1, id + ' health');

    const v = levelgen.validateZone(t);
    assert.deepEqual(v.errors, [], id + ' failed validation');
  }
});

test('boss arenas are open 26x26 floors with sparse cover', () => {
  const bossIds = ZONES.ids.filter((id) => ZONES[id].boss);
  assert.deepEqual(bossIds.sort(), ['boss_base', 'boss_pit', 'boss_pool', 'boss_warehouse']);
  for (const id of bossIds) {
    const t = ZONES[id];
    let interiorWalls = 0;
    let usable = 0;
    let cover = 0;
    for (let y = 1; y < 31; y++) {
      for (let x = 1; x < 31; x++) {
        const ch = t.rows[y][x];
        if (ch === '#') interiorWalls++;
        if (!SOLID.includes(ch)) usable++;
        if (ch === '=' || ch === 'c' || ch === 'C' || ch === 'T') cover++;
      }
    }
    assert.equal(interiorWalls, 0, id + ' has interior walls');
    assert.ok(usable >= 26 * 26, id + ' usable floor ' + usable);
    assert.ok(cover >= 4 && cover <= 60, id + ' cover is not sparse: ' + cover);
  }
});

test('the library covers the required archetypes', () => {
  const need = [
    'pl_deck',          // pool deck
    'cp_lot',           // parking lot
    'sp_aisles',        // warehouse aisles
    'rf_tanks',         // rooftop
    'boss_pit',         // pit
    'spiral_vault',     // spiral
    'courtyard',        // courtyard
    'tight_corridors',  // tight corridors
    'open_symmetry',    // large open symmetrical arena
    'boss_pool', 'boss_base', 'boss_warehouse', 'boss_pit'
  ];
  for (const id of need) assert.ok(ZONES[id], 'missing ' + id);
  assert.ok(ZONES.open_symmetry.rows.join('').split('=').length >= 5, 'symmetry needs cover');
});

test('every template layout is unique', () => {
  const seen = new Map();
  for (const id of ZONES.ids) {
    const key = ZONES[id].rows.join('\n');
    assert.ok(!seen.has(key), `${id} duplicates ${seen.get(key)}`);
    seen.set(key, id);
  }
});

test('a level never lists the same zone twice', () => {
  for (const l of LEVELS) {
    assert.equal(new Set(l.zones).size, l.zones.length, 'level ' + l.n + ' repeats a zone');
  }
});

test('templates named in levels all exist and are the right kind', () => {
  let refs = 0;
  for (const l of LEVELS) {
    for (const id of l.zones) {
      refs++;
      assert.ok(ZONES[id], `level ${l.n} references missing ${id}`);
    }
  }
  assert.ok(refs >= 60, 'expected a broad template spread, got ' + refs);
});

test('open_symmetry keeps cover on all four sides', () => {
  const rows = ZONES.open_symmetry.rows;
  const quadrantCover = [0, 0, 0, 0];
  for (let y = 1; y < 31; y++) {
    for (let x = 1; x < 31; x++) {
      if ('=cCT'.includes(rows[y][x])) {
        const q = (y < 16 ? 0 : 2) + (x < 16 ? 0 : 1);
        quadrantCover[q]++;
      }
    }
  }
  for (const n of quadrantCover) assert.ok(n >= 3, 'a quadrant has too little cover: ' + quadrantCover);
  // The centre cross must stay walkable.
  for (let y = 1; y < 31; y++) assert.ok(!'=#cCT'.includes(rows[y][16]), 'centre column blocked at ' + y);
});
