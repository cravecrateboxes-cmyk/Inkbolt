/* INKBOLT — endless level generator for levels after 20 (brief 5.16).
 * Deterministic per (level, slotSeed): theme rotation, authored zone picks
 * (mirrored for variety), enemy budget with per-zone caps, validation and up
 * to 10 reseeds. Returns the same shape as INK.data.LEVELS rows.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.core = NS.core || {};

  var THEME_ORDER = [
    'bedroom', 'backyard', 'kitchen', 'classroom', 'pool', 'mountains', 'hospital',
    'toytown', 'arctic', 'military', 'carpark', 'stockpile', 'construction',
    'bowling', 'warehouse', 'rooftops', 'arcade', 'drain', 'junkyard', 'recycling'
  ];

  var ENEMY_IDS = ['crawler', 'gunner', 'bomber', 'tosser', 'drone', 'shieldbot', 'bruiser', 'hive'];
  var BOSS_IDS = ['skimmer', 'tank', 'colossus', 'compactor'];

  var _data = null;
  function data() {
    if (_data) return _data;
    if (root.INK && root.INK.data && root.INK.data.ZONE_TEMPLATES) {
      _data = root.INK.data;
    } else if (typeof require === 'function') {
      _data = {
        THEMES: require('../data/themes.js'),
        LEVELS: require('../data/levels.js'),
        ZONE_TEMPLATES: require('../data/zone_templates.js'),
        ENEMIES: require('../data/enemies.js'),
        BOSSES: require('../data/bosses.js')
      };
    } else {
      _data = {};
    }
    return _data;
  }

  var R = {
    mulberry32: function (seed) {
      var a = seed >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    hashStr: function (str) {
      var h = 0x811C9DC5;
      str = String(str == null ? '' : str);
      for (var i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      return h >>> 0;
    },
    seedFor: function (slotSeed, level, salt) {
      var s = (slotSeed >>> 0) ^ (Math.imul((level | 0) + 1, 0x9E3779B1) >>> 0);
      if (salt != null) s = (s ^ R.hashStr(salt)) >>> 0;
      s ^= s >>> 16;
      s = Math.imul(s, 0x7FEB352D);
      s ^= s >>> 15;
      s = Math.imul(s, 0x846CA68B);
      s ^= s >>> 16;
      return s >>> 0;
    },
    shuffle: function (rng, arr) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(rng() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
  };

  // ---------------------------------------------------------------- helpers
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function themes() { return data().THEMES || {}; }
  function templates() { return data().ZONE_TEMPLATES || {}; }
  function enemies() { return data().ENEMIES || {}; }
  function bosses() { return data().BOSSES || {}; }

  function themeIds() {
    var t = themes();
    var ids = Object.keys(t);
    return ids.length ? ids : THEME_ORDER;
  }

  function playIds() {
    var t = templates();
    var out = [];
    for (var id in t) {
      if (!Object.prototype.hasOwnProperty.call(t, id)) continue;
      var z = t[id];
      if (z && z.rows && !z.boss) out.push(id);
    }
    if (!out.length) {
      // Node fallback if the data object is oddly shaped.
      out = (t.playIds || []).slice();
    }
    return out.sort();
  }

  function bossIds() {
    var t = templates();
    var out = [];
    for (var id in t) {
      if (!Object.prototype.hasOwnProperty.call(t, id)) continue;
      var z = t[id];
      if (z && z.rows && z.boss) out.push(id);
    }
    return out.sort();
  }

  function zoneCountFor(level) {
    var L = Math.max(21, Math.floor(Number(level) || 21));
    return Math.min(7, 4 + Math.floor((L - 20) / 10));
  }

  function budgetFor(level) {
    return 8 + 1.6 * Math.max(21, Number(level) || 21);
  }

  function bossFor(level) {
    var L = Math.floor(Number(level) || 1);
    if (L % 5 !== 0) return null;
    // Rotate the four bosses every five levels, starting with Skimmer at 25.
    var idx = Math.floor((L - 25) / 5);
    if (idx < 0) {
      // Levels 5, 10, 15, 20 use their authored boss.
      var authored = { 5: 'skimmer', 10: 'tank', 15: 'colossus', 20: 'compactor' };
      return authored[L] || BOSS_IDS[((L / 5) - 1) % BOSS_IDS.length];
    }
    return BOSS_IDS[idx % BOSS_IDS.length];
  }

  function bossLoopFor(level) {
    var L = Math.floor(Number(level) || 1);
    if (L < 25) return 0;
    return Math.floor((L - 25) / 20) + 1;
  }

  function hpMulForLoop(loop) {
    return Math.pow(1.35, Math.max(0, loop || 0));
  }

  function themeFor(level, slotSeed) {
    var order = R.shuffle(R.mulberry32(R.seedFor(slotSeed, 0, 'themes')), themeIds());
    var L = Math.max(1, Math.floor(Number(level) || 1));
    return order[(L - 21 + order.length * 1024) % order.length] || order[0];
  }

  // ---------------------------------------------------------------- transforms
  function transformed(base, mode) {
    if (!mode) return base;
    var id = base.id + '__m' + mode;
    var existing = templates()[id];
    if (existing) return existing;
    var rows = base.rows.slice();
    if (mode & 1) { // mirror horizontally
      rows = rows.map(function (r) { return r.split('').reverse().join(''); });
    }
    if (mode & 2) { // mirror vertically
      rows = rows.slice().reverse();
    }
    var t = {
      id: id, name: base.name, w: base.w, h: base.h, boss: false,
      intent: (base.intent || '') + ' (mirrored)',
      variantOf: base.id, rows: rows
    };
    try {
      Object.defineProperty(templates(), id, { value: t, enumerable: false, configurable: true });
    } catch (e) {
      templates()[id] = t;
    }
    return t;
  }

  // ---------------------------------------------------------------- validation
  var SOLID = { '#': 1, '=': 1, 'c': 1, 'C': 1, 'T': 1 };

  function gridBlocks(tpl) {
    var rows = tpl.rows;
    var H = rows.length, W = rows[0].length;
    var block = [];
    for (var y = 0; y < H; y++) {
      block.push([]);
      for (var x = 0; x < W; x++) {
        var ch = rows[y][x];
        block[y][x] = !!SOLID[ch];
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
          block[y][x] = ch !== 'G';
        }
      }
    }
    // Containers are 2x2 anchored at the marker; landmarks are 3x3 centred.
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        var c = rows[y][x];
        if (c === 'C') {
          for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) {
            if (y + dy < H && x + dx < W) block[y + dy][x + dx] = true;
          }
        } else if (c === 'T') {
          for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
            var yy = y + dy, xx = x + dx;
            if (yy >= 0 && yy < H && xx >= 0 && xx < W) block[yy][xx] = true;
          }
        }
      }
    }
    return block;
  }

  function collect(tpl, ch) {
    var out = [];
    for (var y = 0; y < tpl.rows.length; y++) {
      for (var x = 0; x < tpl.rows[y].length; x++) if (tpl.rows[y][x] === ch) out.push([x, y]);
    }
    return out;
  }

  function validateZone(tpl) {
    var errors = [];
    if (!tpl || !tpl.rows) return { ok: false, errors: ['missing rows'] };
    var rows = tpl.rows;
    if (rows.length !== 32) errors.push('height ' + rows.length);
    for (var y = 0; y < rows.length; y++) {
      if (typeof rows[y] !== 'string' || rows[y].length !== 32) errors.push('row ' + y + ' width');
    }
    if (errors.length) return { ok: false, errors: errors };

    var ps = collect(tpl, 'P'), gs = collect(tpl, 'G');
    if (ps.length !== 1) errors.push('P count ' + ps.length);
    if (gs.length !== 1) errors.push('G count ' + gs.length);
    if (gs.length) {
      var gx = gs[0][0], gy = gs[0][1];
      if (!(gx === 0 || gy === 0 || gx === 31 || gy === 31)) errors.push('G not on edge');
    }
    // Border: solid except the gate cell.
    for (var x = 0; x < 32; x++) {
      var top = rows[0][x], bot = rows[31][x];
      if (top !== '#' && top !== 'G') errors.push('top border ' + x);
      if (bot !== '#' && bot !== 'G') errors.push('bottom border ' + x);
    }
    for (y = 0; y < 32; y++) {
      if (rows[y][0] !== '#' && rows[y][0] !== 'G') errors.push('left border ' + y);
      if (rows[y][31] !== '#' && rows[y][31] !== 'G') errors.push('right border ' + y);
    }

    var cover = 0, ammo = 0;
    for (y = 0; y < 32; y++) {
      for (x = 0; x < 32; x++) {
        var c = rows[y][x];
        if (c === '=' || c === 'c' || c === 'C' || c === 'T') cover++;
        if (c === 'a') ammo++;
      }
    }
    if (cover < 4) errors.push('cover ' + cover);
    if (ammo < 1) errors.push('no ammo');
    var spawns = collect(tpl, 'S');
    if (spawns.length < 1) errors.push('no spawns');

    var block = gridBlocks(tpl);
    var start = ps.length ? ps[0] : null;
    var seen = null;
    if (start) {
      seen = [];
      for (y = 0; y < 32; y++) seen.push(new Array(32).fill(false));
      var q = [start];
      seen[start[1]][start[0]] = true;
      for (var qi = 0; qi < q.length; qi++) {
        var cx = q[qi][0], cy = q[qi][1];
        var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var d = 0; d < 4; d++) {
          var nx = cx + dirs[d][0], ny = cy + dirs[d][1];
          if (nx < 0 || ny < 0 || nx > 31 || ny > 31) continue;
          if (seen[ny][nx]) continue;
          var ch = rows[ny][nx];
          if (block[ny][nx] && ch !== 'G') continue;
          seen[ny][nx] = true;
          q.push([nx, ny]);
        }
      }
      if (gs.length && !seen[gs[0][1]][gs[0][0]]) errors.push('no P->G path');
      for (var si = 0; si < spawns.length; si++) {
        var sx = spawns[si][0], sy = spawns[si][1];
        if (!seen[sy][sx]) errors.push('spawn unreachable ' + sx + ',' + sy);
        var dist = Math.sqrt((sx - start[0]) * (sx - start[0]) + (sy - start[1]) * (sy - start[1]));
        if (dist < 8) errors.push('spawn close ' + sx + ',' + sy);
      }
    }
    return { ok: errors.length === 0, errors: errors };
  }

  // ---------------------------------------------------------------- enemy mix
  function buildMix(rng, level, zoneTotal) {
    var E = enemies();
    var mix = {};
    var budget = budgetFor(level);
    for (var z = 0; z < zoneTotal; z++) {
      var left = budget;
      var caps = { bruiser: 2, hive: 1 };
      var used = { bruiser: 0, hive: 0 };
      var guard = 0;
      while (left >= 1 && guard++ < 400) {
        var options = [];
        for (var i = 0; i < ENEMY_IDS.length; i++) {
          var id = ENEMY_IDS[i];
          var def = E[id];
          if (!def) continue;
          if (def.firstLevel && level < def.firstLevel) continue;
          var cost = Number(def.cost) || 1;
          if (cost > left) continue;
          if (caps[id] && used[id] >= caps[id]) continue;
          options.push({ id: id, cost: cost, weight: 1 / cost });
        }
        if (!options.length) break;
        var total = 0;
        for (i = 0; i < options.length; i++) total += options[i].weight;
        var roll = rng() * total;
        var chosen = options[options.length - 1];
        for (i = 0; i < options.length; i++) {
          roll -= options[i].weight;
          if (roll <= 0) { chosen = options[i]; break; }
        }
        mix[chosen.id] = (mix[chosen.id] || 0) + 1;
        if (caps[chosen.id]) used[chosen.id]++;
        left -= chosen.cost;
      }
    }
    return mix;
  }

  // ---------------------------------------------------------------- generate
  function build(level, slotSeed, attempt) {
    var L = Math.max(1, Math.floor(Number(level) || 1));
    var seed = R.seedFor(slotSeed, L, 'levelgen');
    var rng = R.mulberry32((seed ^ Math.imul(attempt + 1, 0x9E3779B1)) >>> 0);
    var boss = L % 5 === 0 ? bossFor(L) : null;
    var count = Math.min(7, 4 + Math.floor((Math.max(21, L) - 20) / 10));
    var nonBoss = boss ? Math.max(2, count - 1) : count;
    var pool = R.shuffle(rng, playIds());
    var zones = [];
    var picked = 0;
    for (var i = 0; i < pool.length && picked < nonBoss; i++) {
      var base = templates()[pool[i]];
      if (!base) continue;
      var mode = Math.floor(rng() * 4); // 0..3: identity / mirror X / mirror Y / both
      var tpl = transformed(base, mode);
      var check = validateZone(tpl);
      if (!check.ok) continue;
      zones.push(tpl.id);
      picked++;
    }
    // Reseed attempt fallback: take any valid play templates, no mirrors.
    if (zones.length < nonBoss) {
      var safe = playIds();
      for (var s = 0; s < safe.length && zones.length < nonBoss; s++) {
        var t = templates()[safe[s]];
        if (!t || validateZone(t).ok !== true) continue;
        if (zones.indexOf(safe[s]) >= 0) continue;
        zones.push(safe[s]);
      }
    }
    if (boss) {
      var b = bosses()[boss];
      var arena = b && b.arena ? b.arena : (bossIds()[0] || 'boss_pool');
      if (!templates()[arena]) arena = bossIds()[0];
      // The arena is intentionally not mirrored: its shape is authored.
      zones.push(arena);
    }
    var theme = themeFor(L, slotSeed);
    var mix = buildMix(rng, L, zones.length);
    var loop = boss ? bossLoopFor(L) : 0;
    return {
      n: L,
      theme: theme,
      tiny: false,
      boss: boss,
      zones: zones,
      mix: mix,
      unlocks: [],
      time: 240 + zones.length * 45,
      generated: true,
      bossLoop: loop,
      bossHpMul: boss ? hpMulForLoop(loop) : 1,
      seed: (L ^ (slotSeed >>> 0)) >>> 0
    };
  }

  function generate(level, slotSeed) {
    var L = Math.max(1, Math.floor(Number(level) || 1));
    var seed = (Number(slotSeed) || 0) >>> 0;
    var last = null;
    for (var attempt = 0; attempt < 10; attempt++) {
      var def = build(L, seed, attempt);
      last = def;
      if (validateLevel(def).ok) return def;
    }
    return last;
  }

  function validateLevel(def) {
    var errors = [];
    if (!def) return { ok: false, errors: ['missing level'] };
    if (!def.zones || !def.zones.length) errors.push('no zones');
    var t = templates();
    for (var i = 0; i < (def.zones || []).length; i++) {
      var z = t[def.zones[i]];
      if (!z) { errors.push('missing zone ' + def.zones[i]); continue; }
      var v = validateZone(z);
      if (!v.ok) errors.push(def.zones[i] + ': ' + v.errors.join(', '));
    }
    var E = enemies();
    var points = 0;
    for (var id in def.mix || {}) {
      if (!Object.prototype.hasOwnProperty.call(def.mix, id)) continue;
      var d = E[id];
      if (!d) { errors.push('unknown enemy ' + id); continue; }
      points += (Number(d.cost) || 1) * (Number(def.mix[id]) || 0);
      if ((id === 'bruiser' && def.mix[id] > 2 * def.zones.length) ||
          (id === 'hive' && def.mix[id] > def.zones.length)) {
        errors.push('cap exceeded ' + id);
      }
    }
    var cap = budgetFor(def.n) * def.zones.length + 0.001;
    if (points > cap) errors.push('budget ' + points.toFixed(1) + ' > ' + cap.toFixed(1));
    if (!def.boss && def.n % 5 === 0) errors.push('boss missing');
    return { ok: errors.length === 0, errors: errors };
  }

  var api = {
    generate: generate,
    validateZone: validateZone,
    validateLevel: validateLevel,
    zoneCountFor: zoneCountFor,
    budgetFor: budgetFor,
    bossFor: bossFor,
    bossLoopFor: bossLoopFor,
    hpMulForLoop: hpMulForLoop,
    themeFor: themeFor,
    buildMix: buildMix,
    THEME_ORDER: THEME_ORDER,
    ENEMY_IDS: ENEMY_IDS
  };

  NS.core.levelgen = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
