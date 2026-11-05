/* INKBOLT — zones: ASCII arena build, waves, gates, trail, nav flow, pickups.
 * Classic script. Exposes INK.game.Zones.
 *
 * One zone (32 x 32 m) exists at a time. Cell (col,row) centre is world
 * (col - 15.5, row - 15.5), Y=0 is the floor. Every static piece is merged into
 * one vertex-coloured BufferGeometry; gate, hatch, trail and pickups stay
 * separate because they animate.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var GRID = 32;                 // cells per side (contract 0 / 3.7)
  var CELLS = GRID * GRID;
  var MAXD = 65535;
  var GATE_H = 3.0;              // wall height
  var GATE_W = 3.0;              // default opening width (three border cells)
  var INK = '#15121C';
  var TEAL = '#12C7B6';
  var PAPER = '#FFFDF7';
  var AMBER = '#FFB21E';
  var C_ANCHORED = true;         // 'C' = marker at the near corner of its 2x2 footprint

  var _m4 = new THREE.Matrix4();
  var _q = new THREE.Quaternion();
  var _v = new THREE.Vector3();
  var _v2 = new THREE.Vector3();
  var _v3 = new THREE.Vector3();
  var _scale = new THREE.Vector3(1, 1, 1);
  var _e = new THREE.Euler(0, 0, 0, 'YXZ');

  var _cTeal = new THREE.Color(0x12c7b6);
  var _cOff = new THREE.Color(0x1d3b38);
  var _cPaper = new THREE.Color(0xfffdf7);
  var _trailMat = null;
  var _tealMat = null;
  var _glowMat = null;

  function tealMat() {
    if (!_tealMat) _tealMat = new THREE.MeshBasicMaterial({ color: 0x12c7b6, fog: false });
    return _tealMat;
  }
  function glowMat() {
    if (!_glowMat) _glowMat = new THREE.MeshBasicMaterial({
      color: 0x12c7b6, transparent: true, opacity: 0.22, depthWrite: false, fog: false
    });
    return _glowMat;
  }
  function trailMat() {
    if (!_trailMat) _trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.96, depthWrite: false,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    return _trailMat;
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rgb(hex) {
    if (typeof hex === 'number') return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
    var n = parseInt(String(hex || '#ffffff').replace('#', ''), 16);
    if (!isFinite(n)) n = 0xffffff;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function hex(r, g, b) {
    function c(v) { v = Math.max(0, Math.min(255, Math.round(v * 255))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + c(r) + c(g) + c(b);
  }
  function shade(color, k) {
    var c = rgb(color);
    return hex(c[0] * k, c[1] * k, c[2] * k);
  }
  function cellX(col) { return col - 15.5; }
  function cellZ(row) { return row - 15.5; }
  function cellCol(x) { return Math.floor(x + 16); }
  function cellRow(z) { return Math.floor(z + 16); }
  function idx(col, row) { return row * GRID + col; }
  function inGrid(col, row) { return col >= 0 && col < GRID && row >= 0 && row < GRID; }

  /* ---------------------------------------------------------------- ctor */
  function Zones(game) {
    this.game = game;
    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'ZoneWorld';
    if (game.scene) game.scene.add(this.worldGroup);
    else if (game.render && game.render.worldGroup) game.render.worldGroup.add(this.worldGroup);

    this.levelDef = null;
    this.theme = null;
    this.themeId = null;
    this.zoneCount = 0;
    this.current = 0;
    this.state = 'idle';           // idle | waves | boss | clearing | clear | done
    this.alive = 0;
    this.startZoneInfo = null;
    this.entryYaw = 0;

    this._time = 0;
    this._built = false;
    this._ids = [];
    this._plans = [];
    this._template = null;
    this._rows = [];
    this._blocked = new Uint8Array(CELLS);
    this._botBlocked = new Uint8Array(CELLS);
    this._gateSkip = {};
    this._spawnCells = [];
    this._pickupCells = [];
    this._entryCell = { col: 16, row: 29 };
    this._gateCell = { col: 16, row: 0 };
    this._entryPt = { x: 0.5, z: 13.5 };
    this._gatePt = { x: 0.5, z: -15.5 };
    this._hatchPt = null;
    this._gateOut = { x: 0, z: -1 };

    this._gate = null;
    this._gateBox = null;
    this._gateTopY = GATE_H;
    this._hatch = null;
    this._trail = null;
    this._pickups = [];
    this._pickupGeos = {};

    this._waves = [];
    this._waveIndex = -1;
    this._waveStart = 0;
    this._entryDelay = 0;
    this._spawnQueue = [];
    this._spawnTimer = 0;
    this._waveSpawned = true;
    this._advanceTimer = -1;
    this._entryTriggered = false;
    this._clearAt = 0;
    this._onClearedCalled = false;
    this._transitioning = false;
    this._bossSpawned = false;
    this._bossKilled = false;
    this._bossSeen = false;
    this._bossDelay = 0;
    this._bossRetry = 0;
    this._bossId = null;
    this._arenaCentre = { x: 0.5, z: 0.5 };
    this._isBoss = false;
    this._arenaZone = -1;

    this._navTimer = 0;
    this._flowX = new Float32Array(CELLS);
    this._flowZ = new Float32Array(CELLS);
    this._dist = new Uint16Array(CELLS);
    this._queue = new Int32Array(CELLS);
    this._prev = new Int32Array(CELLS);
    this._flowOut = { x: 0, z: 0 };

    this._fallbackRng = mulberry32(0x51f15eed);

    // The integrator normally seeds this; make zones deterministic regardless.
    if (!game.rng && NS.core && NS.core.rng) {
      var seed = (game.save && game.save.seed) || 12345;
      try { game.rng = NS.core.rng.mulberry32(seed); } catch (e) { /* fallback below */ }
    }
  }

  Zones.prototype._rand = function () {
    var r = this.game && this.game.rng;
    return typeof r === 'function' ? r() : this._fallbackRng();
  };

  Zones.prototype._playable = function () {
    var s = this.game && this.game.state;
    return !s || s === 'play';
  };

  /* -------------------------------------------------------------- level */
  Zones.prototype.buildLevel = function (levelDef, themeId) {
    var g = this.game;
    this._disposeZone();
    if (g.ai && g.ai.clear) g.ai.clear();
    if (g.bosses && g.bosses.clear) g.bosses.clear();
    if (g.world && g.world.clear) g.world.clear();

    this.levelDef = levelDef || { n: 1, theme: 'toytown', zones: ['arena_open'], mix: { crawler: 12 }, boss: null };
    this.themeId = themeId || this.levelDef.theme || 'toytown';
    this.theme = (NS.data && NS.data.THEMES && NS.data.THEMES[this.themeId]) ||
      (g.theme && g.theme.id === this.themeId ? g.theme : null) ||
      this._fallbackTheme(this.themeId);

    this._ids = (this.levelDef.zones && this.levelDef.zones.length) ? this.levelDef.zones.slice() : ['arena_open'];
    this.zoneCount = this._ids.length;
    this.current = 0;
    this.state = 'idle';
    this.alive = 0;
    this.startZoneInfo = null;
    this.entryYaw = 0;
    this._built = false;
    this._entryTriggered = false;
    this._transitioning = false;
    this._bossKilled = false;
    this._bossSpawned = false;
    this._bossSeen = false;

    this._isBoss = !!this.levelDef.boss;
    this._arenaZone = this._isBoss ? this.zoneCount - 1 : -1;
    this._bossId = this._resolveBossId();

    // Kept as a hook for a later pass, but disabled for beta: a coherent 3 m
    // room reads better than a broken 6.6 m one. Colliders and drawings match.
    this._tiny = !!(this.levelDef.tiny || (this.theme && this.theme.tiny));
    this._scaleH = 1;
    this._scaleXZ = 1;
    this._scaleXZLand = 1;
    this._scaleDecor = 1;

    var mix = this.levelDef.mix;
    if (!mix || Object.keys(mix).length === 0) {
      if (!this._isBoss) mix = { crawler: 12 };
      else mix = {};
    }
    this._plans = this._planZones(mix, this.zoneCount, this._isBoss);
    this._navTimer = 0;
    return this;
  };

  Zones.prototype._resolveBossId = function () {
    var b = this.levelDef && this.levelDef.boss;
    if (typeof b === 'string') return b;
    if (b && typeof b === 'object') return b.id || b.type || null;
    if (!this._isBoss) return null;
    var n = (this.levelDef && this.levelDef.n) || (this.game && this.game.levelIndex) || 5;
    // Same rotation the level generator uses (Skimmer, Tank, Colossus, Compactor).
    var lg = NS.core && NS.core.levelgen;
    if (lg && typeof lg.bossFor === 'function') {
      try { var id = lg.bossFor(n); if (id) return id; } catch (e) { /* fall through */ }
    }
    if (n >= 15) return n >= 20 ? 'compactor' : 'colossus';
    if (n >= 10) return 'tank';
    return 'skimmer';
  };

  Zones.prototype._fallbackTheme = function (themeId) {
    return {
      id: themeId || 'toytown', name: 'Inkbolt', tiny: false,
      palette: { main: '#FF8A3D', secondary: '#FF7FB0', accent: '#8A6CD8', ground: '#F6D57A' },
      kit: {
        wall: 'wall', low: 'low', crate: 'crate1', container: 'cratebox',
        landmark: 'watertank', decor: ['barrel', 'crate1', 'sign']
      }
    };
  };

  Zones.prototype._planZones = function (mix, count, isBoss) {
    var plans = [];
    for (var z = 0; z < count; z++) plans.push({ types: [], waves: [] });
    var normal = isBoss ? Math.max(0, count - 1) : count;
    if (normal <= 0) return plans;

    var pool = [];
    for (var key in mix) {
      if (!Object.prototype.hasOwnProperty.call(mix, key)) continue;
      var n = Math.max(0, Math.floor(Number(mix[key]) || 0));
      for (var i = 0; i < n; i++) pool.push(key);
    }
    // Fisher-Yates, deterministic from game.rng.
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(this._rand() * (j + 1));
      var t = pool[j]; pool[j] = pool[k]; pool[k] = t;
    }
    var base = Math.floor(pool.length / normal);
    var extra = pool.length % normal;
    var at = 0;
    for (var zi = 0; zi < normal; zi++) {
      var size = base + (zi < extra ? 1 : 0);
      var types = pool.slice(at, at + size);
      at += size;
      plans[zi].types = types;
      plans[zi].waves = this._splitWaves(types);
    }
    return plans;
  };

  Zones.prototype._splitWaves = function (types) {
    var n = types.length;
    if (!n) return [];
    var waveCount = n <= 3 ? 1 : (n <= 8 ? 2 : 3);
    var base = Math.floor(n / waveCount);
    var extra = n % waveCount;
    var out = [], at = 0;
    for (var w = 0; w < waveCount; w++) {
      var size = base + (w < extra ? 1 : 0);
      out.push(types.slice(at, at + size));
      at += size;
    }
    return out;
  };

  Zones.prototype.clear = function () {
    this._disposeZone();
    var g = this.game;
    if (g.ai && g.ai.clear) g.ai.clear();
    if (g.bosses && g.bosses.clear) g.bosses.clear();
    if (g.world && g.world.clear) g.world.clear();
    this.levelDef = null;
    this.theme = null;
    this.themeId = null;
    this.zoneCount = 0;
    this.current = 0;
    this.state = 'idle';
    this.alive = 0;
    this.startZoneInfo = null;
    this.entryYaw = 0;
    this._built = false;
    this._ids = [];
    this._plans = [];
    this._template = null;
    this._rows = [];
    this._entryTriggered = false;
    this._transitioning = false;
    this._clearAt = 0;
    this._onClearedCalled = false;
    this._bossSpawned = false;
    this._bossKilled = false;
    this._bossSeen = false;
    this._waves = [];
    this._spawnQueue = [];
    this._waveIndex = -1;
    this._aliveOwned = 0;
    this.bossActive = false;
    this.bossDefeated = false;
    this.bossCleared = false;
  };

  /* --------------------------------------------------------------- zone */
  Zones.prototype.loadZone = function (index) {
    if (!this.levelDef || !this.zoneCount) return;
    var i = clamp(Math.floor(index || 0), 0, this.zoneCount - 1);
    var g = this.game;

    this._disposeZone();
    if (g.ai && g.ai.clear) g.ai.clear();
    if (g.world && g.world.clear) g.world.clear();
    if (this._isBossZone(i) && g.bosses && g.bosses.clear) g.bosses.clear();

    this.current = i;
    this.state = 'idle';
    this.alive = 0;
    this.startZoneInfo = null;
    this.entryYaw = 0;
    this._built = false;
    this._entryTriggered = false;
    this._transitioning = false;
    this._onClearedCalled = false;
    this._clearAt = 0;
    this._waveIndex = -1;
    this._waveSpawned = true;
    this._spawnQueue = [];
    this._spawnTimer = 0;
    this._advanceTimer = -1;
    this._waves = (this._plans[i] && this._plans[i].waves) ? this._plans[i].waves : [];
    this._entryDelay = 0;
    this._bossSpawned = false;
    this._bossKilled = false;
    this._bossSeen = false;
    this._bossDelay = 0;
    this._bossRetry = 0;
    this._aliveOwned = 0;
    this.bossActive = false;
    this.bossDefeated = false;
    this.bossCleared = false;
    this._pickupGeos = {};
    this._gateBox = null;
    this._gateTopY = GATE_H;
    this._gate = null;
    this._hatch = null;
    this._trail = null;
    this._pickups = [];

    var tpl = this._templateFor(i);
    this._template = tpl;
    this._rows = tpl.rows;
    this._scanLayout(tpl);
    this._buildStatic(tpl);
    this._buildGate();
    if (this._isLastZone(i)) this._buildHatch();
    this._buildTrail();
    this._buildPickups();
    this._buildNav();
    this._built = true;

    this.startZoneInfo = {
      entry: { x: this._entryPt.x, z: this._entryPt.z },
      gate: { x: this._gatePt.x, z: this._gatePt.z },
      zy: { x: 0, y: 0, z: 0 },
      size: GRID,
      width: GRID,
      height: GRID,
      entryCell: { col: this._entryCell.col, row: this._entryCell.row },
      gateCell: { col: this._gateCell.col, row: this._gateCell.row },
      boss: !!this._isBossZone(i)
    };

    var p = g.player;
    if (p && p.teleport) p.teleport(this._entryPt.x, this._entryPt.z, this.entryYaw);
    else if (p && p.pos) { p.pos.set(this._entryPt.x, 0, this._entryPt.z); p.yaw = this.entryYaw; }
    return this.startZoneInfo;
  };

  Zones.prototype._isLastZone = function (i) {
    return i === this.zoneCount - 1;
  };
  Zones.prototype._isBossZone = function (i) {
    return this._isBoss && i === this._arenaZone;
  };

  /* ------------------------------------------------------------ template */
  Zones.prototype._templateFor = function (i) {
    var id = this._ids[i] || ('zone_' + i);
    var store = NS.data && NS.data.ZONE_TEMPLATES;
    var t = null;
    if (store) {
      if (store[id]) t = store[id];
      else if (Object.prototype.toString.call(store) === '[object Array]') {
        for (var k = 0; k < store.length; k++) if (store[k] && store[k].id === id) { t = store[k]; break; }
      }
    }
    var rows = t && t.rows;
    if (!rows || !rows.length) rows = this._fallbackRows(id, this._isBossZone(i));
    var grid = [];
    for (var r = 0; r < GRID; r++) {
      var row = rows[r] !== undefined && rows[r] !== null ? String(rows[r]) : '';
      var arr = row.split('');
      while (arr.length < GRID) arr.push(r === 0 || r === GRID - 1 ? '#' : '.');
      if (arr.length > GRID) arr.length = GRID;
      grid.push(arr);
    }
    // Guarantee a closed border except where a gate is authored.
    for (var c = 0; c < GRID; c++) {
      if (grid[0][c] !== 'G') grid[0][c] = grid[0][c] === '.' ? '#' : grid[0][c];
      if (grid[GRID - 1][c] !== 'G') grid[GRID - 1][c] = grid[GRID - 1][c] === '.' ? '#' : grid[GRID - 1][c];
    }
    for (var rr = 0; rr < GRID; rr++) {
      if (grid[rr][0] !== 'G') grid[rr][0] = grid[rr][0] === '.' ? '#' : grid[rr][0];
      if (grid[rr][GRID - 1] !== 'G') grid[rr][GRID - 1] = grid[rr][GRID - 1] === '.' ? '#' : grid[rr][GRID - 1];
    }
    return {
      id: id,
      name: (t && t.name) || 'Zone ' + (i + 1),
      grid: grid,
      rows: grid.map(function (a) { return a.join(''); }),
      boss: !!(t && t.boss)
    };
  };

  Zones.prototype._fallbackRows = function (id, isBoss) {
    var rng = mulberry32(hashStr(String(id)));
    var g = [];
    for (var r = 0; r < GRID; r++) {
      var row = [];
      for (var c = 0; c < GRID; c++) {
        row.push(r === 0 || r === GRID - 1 || c === 0 || c === GRID - 1 ? '#' : '.');
      }
      g.push(row);
    }
    var ec = 16, er = 29;
    g[er][ec] = 'P';
    g[0][16] = 'G';
    if (isBoss) {
      // open arena: a handful of low cover pieces away from the centre
      var cover = [[5, 6, '='], [26, 6, '='], [5, 25, '='], [26, 25, '='], [9, 9, 'c'], [22, 22, 'c']];
      for (var i = 0; i < cover.length; i++) g[cover[i][1]][cover[i][0]] = cover[i][2];
    } else {
      // deterministic scatter with a guaranteed clear P -> G lane
      for (var s = 0; s < 26; s++) {
        var sc = 3 + Math.floor(rng() * 26);
        var sr = 4 + Math.floor(rng() * 23);
        if (sc >= 14 && sc <= 18) continue;                 // entry lane
        if (g[sr][sc] !== '.') continue;
        var roll = rng();
        g[sr][sc] = roll < 0.42 ? 'c' : (roll < 0.62 ? '=' : (roll < 0.7 ? 'C' : (roll < 0.75 ? 'T' : 'p')));
      }
      var spawns = [[4, 6], [27, 6], [4, 22], [27, 22], [9, 12], [22, 12], [12, 20], [19, 20]];
      for (var sp = 0; sp < spawns.length; sp++) {
        var pc = spawns[sp][0], pr = spawns[sp][1];
        if (g[pr][pc] === '.') g[pr][pc] = 'S';
      }
      g[24][5] = 'a';
      g[24][26] = 'h';
      g[6][24] = 'a';
      // make sure the lane itself stays clear
      for (var lr = 1; lr < er; lr++) {
        if (g[lr][15] !== 'S' && g[lr][15] !== 'a' && g[lr][15] !== 'h') g[lr][15] = '.';
        if (g[lr][16] !== 'S' && g[lr][16] !== 'a' && g[lr][16] !== 'h') g[lr][16] = '.';
        if (g[lr][17] !== 'S' && g[lr][17] !== 'a' && g[lr][17] !== 'h') g[lr][17] = '.';
      }
      g[0][16] = 'G';
      g[er][ec] = 'P';
    }
    return g.map(function (row) { return row.join(''); });
  };

  /* --------------------------------------------------------------- scan */
  Zones.prototype._scanLayout = function (tpl) {
    var g = tpl.grid;
    this._blocked.fill(0);
    this._gateSkip = {};
    this._spawnCells = [];
    this._pickupCells = [];

    // Find P and G.
    var pCell = null, gCell = null;
    for (var r = 0; r < GRID; r++) {
      for (var c = 0; c < GRID; c++) {
        if (g[r][c] === 'P' && !pCell) pCell = { col: c, row: r };
        else if (g[r][c] === 'G' && !gCell) gCell = { col: c, row: r };
      }
    }
    if (!pCell) {
      pCell = { col: 16, row: GRID - 3 };
      g[pCell.row][pCell.col] = 'P';
    }
    if (!gCell) {
      gCell = { col: pCell.col, row: 0 };
      g[0][gCell.col] = 'G';
    }
    // Gate must sit on the border. Move an interior gate to the nearest border cell.
    var edge = this._edgeOf(gCell);
    if (!edge) {
      var candidates = [
        { col: gCell.col, row: 0 }, { col: gCell.col, row: GRID - 1 },
        { col: 0, row: gCell.row }, { col: GRID - 1, row: gCell.row }
      ];
      var best = candidates[0], bd = 1e9;
      for (var ci = 0; ci < candidates.length; ci++) {
        var cd = (candidates[ci].col - gCell.col) * (candidates[ci].col - gCell.col) +
          (candidates[ci].row - gCell.row) * (candidates[ci].row - gCell.row);
        if (cd < bd) { bd = cd; best = candidates[ci]; }
      }
      g[gCell.row][gCell.col] = '.';
      gCell = best;
      g[gCell.row][gCell.col] = 'G';
      edge = this._edgeOf(gCell);
    }
    this._entryCell = pCell;
    this._gateCell = gCell;
    this._entryPt = { x: cellX(pCell.col), z: cellZ(pCell.row) };
    this._gatePt = { x: cellX(gCell.col), z: cellZ(gCell.row) };
    this._gateOut = { x: edge.x, z: edge.z };

    // Widen the gate into a 3-cell opening when the neighbouring border cells are '#'
    // (the authored templates put G in the border row/col).
    var tangent = edge.x !== 0 ? { x: 0, z: 1 } : { x: 1, z: 0 };
    var openCols = [gCell.col], openRows = [gCell.row];
    for (var s = -1; s <= 1; s += 2) {
      var nc = gCell.col + tangent.x * s;
      var nr = gCell.row + tangent.z * s;
      if (!inGrid(nc, nr)) continue;
      if (g[nr][nc] === '#' || g[nr][nc] === '.') {
        g[nr][nc] = '#';
        this._gateSkip[idx(nc, nr)] = 1;
        openCols.push(nc); openRows.push(nr);
      }
    }
    this._gateSkip[idx(gCell.col, gCell.row)] = 1;
    var minC = Math.min.apply(null, openCols), maxC = Math.max.apply(null, openCols);
    var minR = Math.min.apply(null, openRows), maxR = Math.max.apply(null, openRows);
    this._gateWidth = edge.x !== 0 ? (maxR - minR + 1) : (maxC - minC + 1);
    this._gateWidth = Math.max(1, this._gateWidth);
    // Gate centre is the centre of the opening span.
    this._gatePt = {
      x: edge.x !== 0 ? cellX(gCell.col) : ((minC + maxC) / 2 - 15.5),
      z: edge.x !== 0 ? ((minR + maxR) / 2 - 15.5) : cellZ(gCell.row)
    };
    var gTop = GATE_H;
    this._gateTop = gTop;

    // Occupancy: solid symbols + border, with gate opening cells walkable.
    for (var rr = 0; rr < GRID; rr++) {
      for (var cc = 0; cc < GRID; cc++) {
        var ch = g[rr][cc];
        var k = idx(cc, rr);
        var gateHere = !!this._gateSkip[k] || ch === 'G';
        var solid = ch === '#' || ch === '=' || ch === 'c' || ch === 'C' || ch === 'T';
        var border = rr === 0 || rr === GRID - 1 || cc === 0 || cc === GRID - 1;
        if (gateHere) this._blocked[k] = 0;
        else if (solid || border) this._blocked[k] = 1;
        else this._blocked[k] = 0;

        if (ch === 'C') {
          var fp = this._containerFootprint(cc, rr);
          for (var fr = fp.r0; fr <= fp.r1; fr++) {
            for (var fc = fp.c0; fc <= fp.c1; fc++) if (inGrid(fc, fr)) this._blocked[idx(fc, fr)] = 1;
          }
        } else if (ch === 'T') {
          for (var tr = rr - 1; tr <= rr + 1; tr++) {
            for (var tc = cc - 1; tc <= cc + 1; tc++) if (inGrid(tc, tr)) this._blocked[idx(tc, tr)] = 1;
          }
        }
      }
    }
    // Entry cell always walkable.
    this._blocked[idx(pCell.col, pCell.row)] = 0;

    // Robots are circles and cannot climb the stepped ramp colliders; keep
    // them off ramp cells while the player and trail may use them.
    this._botBlocked.set(this._blocked);
    for (var br = 0; br < GRID; br++) {
      for (var bc = 0; bc < GRID; bc++) {
        if (g[br][bc] === '^') this._botBlocked[idx(bc, br)] = 1;
      }
    }

    // Collect authored spawn and pickup cells once the footprint map exists.
    for (var sr = 0; sr < GRID; sr++) {
      for (var sc = 0; sc < GRID; sc++) {
        if (g[sr][sc] === 'S' && !this._blocked[idx(sc, sr)]) this._spawnCells.push({ col: sc, row: sr });
        if (g[sr][sc] === 'a') this._pickupCells.push({ col: sc, row: sr, kind: 'ammo' });
        if (g[sr][sc] === 'h') this._pickupCells.push({ col: sc, row: sr, kind: 'health' });
      }
    }
    // No authored spawns: use open floor far from the entry.
    if (!this._spawnCells.length) {
      for (var fr2 = 7; fr2 < GRID - 3; fr2 += 5) {
        for (var fc2 = 6; fc2 < GRID - 3; fc2 += 6) {
          if (!this._blocked[idx(fc2, fr2)] && g[fr2][fc2] !== '^' && Math.abs(fc2 - pCell.col) + Math.abs(fr2 - pCell.row) > 8) {
            this._spawnCells.push({ col: fc2, row: fr2 });
          }
        }
      }
    }

    this.entryYaw = Math.atan2(
      -(this._gatePt.x - this._entryPt.x),
      -(this._gatePt.z - this._entryPt.z)
    );

    // trail from P toward G, then to the hatch if last
    this._hatchPt = {
      x: this._gatePt.x + this._gateOut.x * 3.2,
      z: this._gatePt.z + this._gateOut.z * 3.2
    };
  };

  Zones.prototype._edgeOf = function (cell) {
    if (cell.row === 0) return { x: 0, z: -1 };
    if (cell.row === GRID - 1) return { x: 0, z: 1 };
    if (cell.col === 0) return { x: -1, z: 0 };
    if (cell.col === GRID - 1) return { x: 1, z: 0 };
    return null;
  };

  Zones.prototype._containerFootprint = function (col, row) {
    if (C_ANCHORED) {
      return { c0: col, c1: col + 1, r0: row, r1: row + 1, cx: cellX(col) + 0.5, cz: cellZ(row) + 0.5, w: 2, d: 2 };
    }
    return { c0: col - 1, c1: col + 1, r0: row - 1, r1: row + 1, cx: cellX(col), cz: cellZ(row), w: 2, d: 2 };
  };

  /* ---------------------------------------------------------- static art */
  Zones.prototype._buildStatic = function (tpl) {
    var g = tpl.grid;
    var palette = (this.theme && this.theme.palette) || {};
    var groundColor = palette.ground || '#F6D57A';
    var geoms = [];

    // Ground slab: one flat colour field, top exactly at y=0.
    var slab = this._boxGeom(GRID, 0.24, GRID, groundColor, 0, { hull: 0 });
    slab.translate(0, -0.24, 0);
    geoms.push(slab);

    // Ground is one flat colour field; no tile seams or edge trim.

    // Threshold/apron outside the gate so the opening never looks into the void.
    var apronW = 3.6, apronD = this._isLastZone(this.current) ? 6.4 : 1.8;
    var apCx = this._gatePt.x + this._gateOut.x * (apronD * 0.5 - 0.4);
    var apCz = this._gatePt.z + this._gateOut.z * (apronD * 0.5 - 0.4);
    var apron = this._boxGeom(
      this._gateOut.x !== 0 ? apronD : apronW,
      0.2,
      this._gateOut.x !== 0 ? apronW : apronD,
      groundColor, 0, { hull: 0 }
    );
    apron.translate(apCx, -0.2, apCz);
    geoms.push(apron);

    // Comic floor paint (edge line, pattern, scuffs), merged into this same static mesh.
    this._pushFloorArt(geoms, tpl);
    this._pushHorizon(geoms);

    // Walls, cover, landmarks, decoration, ramps.
    this._prepareRamps(g);
    var wallKind = (this.theme && this.theme.kit && this.theme.kit.wall) || 'wall';
    var lowKind = (this.theme && this.theme.kit && this.theme.kit.low) || 'low';
    var wallH = 3 * this._scaleH;
    var wallW = 1 * this._scaleXZ;
    var lowH = 1 * this._scaleH;
    var wallTri = this._pieceTri(wallKind, { w: wallW, h: wallH, d: wallW });
    var lowTri = this._pieceTri(lowKind, { w: wallW, h: lowH, d: wallW });
    this._wallFeature = this._featureMap(g, '#', wallTri, 24000, 2, 42);
    this._lowFeature = this._featureMap(g, '=', lowTri, 15000, 1, 28);

    for (var r = 0; r < GRID; r++) {
      for (var c = 0; c < GRID; c++) {
        var ch = g[r][c];
        if (ch === '.' || ch === 'S' || ch === 'P' || ch === 'G' || ch === 'a' || ch === 'h') continue;
        var k = idx(c, r);
        var x = cellX(c), z = cellZ(r);
        if (ch === '#') {
          if (this._gateSkip[k]) continue;
          // Continuous shell first (1.04 m, 2 cm overlap into each neighbour),
          // then a themed feature shifted toward the open side so wall runs
          // never show sky between props.
          this._pushCheapWall(geoms, 1.04, wallH, 1.04, x, z,
            palette.main || '#8ED2FF', palette.secondary || '#FFB4CF', palette.accent || '#FFD45E');
          if (this._wallFeature[k]) {
            var woff = this._openOffset(c, r, g, 0.07);
            this._pushPiece(geoms, wallKind, { w: 1, h: wallH, d: 1 }, x + woff.x, 0, z + woff.z, palette.main || '#8ED2FF');
          }
          this._addBox(x - 0.5, z - 0.5, x + 0.5, z + 0.5, wallH, 0, 'wall');
        } else if (ch === '=') {
          this._pushCheapWall(geoms, 1.04, lowH, 1.04, x, z,
            palette.secondary || '#FF7FB0', palette.accent || '#FFD45E', shade(palette.secondary || '#FF7FB0', 0.8));
          if (this._lowFeature[k]) {
            var loff = this._openOffset(c, r, g, 0.06);
            this._pushPiece(geoms, lowKind, { w: 1, h: lowH, d: 1 }, x + loff.x, 0, z + loff.z, palette.secondary || '#FF7FB0');
          }
          this._addBox(x - 0.5, z - 0.5, x + 0.5, z + 0.5, lowH, 0, 'low');
        } else if (ch === 'c') {
          var crateKind = (this.theme && this.theme.kit && this.theme.kit.crate) || 'crate1';
          this._pushPiece(geoms, crateKind, { w: wallW, h: lowH, d: wallW }, x, 0, z, palette.accent || '#FF8A3D');
          this._addBox(x - 0.5, z - 0.5, x + 0.5, z + 0.5, lowH, 0, 'crate');
        } else if (ch === 'C') {
          var fp = this._containerFootprint(c, r);
          var contKind = (this.theme && this.theme.kit && this.theme.kit.container) || 'cratebox';
          var contH = 2.5 * this._scaleH;
          this._pushPiece(geoms, contKind, { w: fp.w * this._scaleXZ, h: contH, d: fp.d * this._scaleXZ }, fp.cx, 0, fp.cz, palette.main || '#8ED2FF');
          this._addBox(fp.cx - 1, fp.cz - 1, fp.cx + 1, fp.cz + 1, contH, 0, 'container');
        } else if (ch === 'T') {
          var narrow = this._landmarkIsNarrow(c, r, g);
          var lw = narrow ? 1.0 : 3.0;
          var landKind = (this.theme && this.theme.kit && this.theme.kit.landmark) || 'watertank';
          var lh = this._landmarkHeight(landKind, narrow) * this._scaleH;
          this._pushPiece(geoms, landKind, { w: lw * this._scaleXZLand, h: lh, d: lw * this._scaleXZLand }, x, 0, z, palette.accent || '#FF8A3D');
          this._addBox(x - lw / 2, z - lw / 2, x + lw / 2, z + lw / 2, lh, 0, 'landmark');
        } else if (ch === '^') {
          this._buildRamp(geoms, c, r, g);
        } else if (ch === 'p') {
          var deco = (this.theme && this.theme.kit && this.theme.kit.decor) || ['crate1'];
          if (!deco.length) deco = ['crate1'];
          var kind = deco[Math.floor(this._rand() * deco.length) % deco.length];
          var dh = (0.55 + this._rand() * 0.75) * this._scaleH;
          var dw = (0.55 + this._rand() * 0.5) * this._scaleDecor;
          var ox = (this._rand() - 0.5) * 0.35;
          var oz = (this._rand() - 0.5) * 0.35;
          this._pushPiece(geoms, kind, { w: dw, h: dh, d: dw }, x + ox, 0, z + oz, palette.secondary || '#FF7FB0');
        }
      }
    }

    var merged = this._mergeGeoms(geoms);
    for (var gi = 0; gi < geoms.length; gi++) {
      if (geoms[gi] && geoms[gi] !== merged && geoms[gi].dispose) geoms[gi].dispose();
    }
    if (!merged) return;
    var mesh = new THREE.Mesh(merged, NS.assets.toon.worldMaterial());
    mesh.name = 'zone-static';
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    this.worldGroup.add(mesh);
    this._staticMesh = mesh;
  };

  /* --------------------------------------- comic floor paint and horizon backdrop */
  // Both are merged into the zone's one static mesh. Floor paint is flat colour a few
  // millimetres above the ground slab (its top is FLOOR_TOP) on levels that never share a
  // plane, so nothing shimmers. It stays inside the arena: edge line on cells 2 and 29,
  // pattern on cells 3 to 28. The backdrop stands 54 to 88 m out, past the walls and any
  // cell, and only ever reaches the sky. Neither touches colliders, spawns or the RNG.
  var FLOOR_TOP = -0.12;                  // ground slab top after its -0.24 translate (box is centred on its origin)
  var PAINT = { fill: 0.002, under: 0.005, base: 0.009, detail: 0.014, top: 0.021 };
  var EDGE_LO = 2, EDGE_HI = 29, FIELD_LO = 3, FIELD_HI = 28;

  function mixHex(a, b, t) {
    var A = rgb(a), B = rgb(b);
    return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }
  function desatHex(c, k) {
    var R = rgb(c), l = 0.3 * R[0] + 0.59 * R[1] + 0.11 * R[2];
    return hex(l + (R[0] - l) * k, l + (R[1] - l) * k, l + (R[2] - l) * k);
  }
  function floorColour(tok, P) {
    if (tok === 'gLight') return mixHex(P.ground, PAPER, 0.22);
    if (tok === 'gDark') return shade(P.ground, 0.86);
    if (tok === 'gGrout') return mixHex(P.ground, INK, 0.34);
    if (tok === 'snow') return mixHex(P.ground, PAPER, 0.7);
    if (tok === 'ice') return mixHex(P.main, PAPER, 0.45);
    if (tok === 'ink') return INK;
    if (tok === 'paper') return PAPER;
    return P[tok] || P.ground;            // main, secondary, accent, ground
  }

  // Per-theme floor: fill colour, pattern (style), two pattern colours, edge line, scuff ink.
  var FLOOR_STYLE = {
    bedroom:      { style: 'rug',    fill: 'ground', a: 'secondary', b: 'accent', edge: 'accent',    scuff: 'gGrout',   n: 4 },
    backyard:     { style: 'patch',  fill: 'ground', a: 'gDark',     b: 'gLight', edge: 'gDark',     scuff: 'gGrout',   n: 5 },
    kitchen:      { style: 'tiles',  fill: 'gDark',  a: 'gLight',    edge: 'secondary', scuff: 'gGrout',   n: 4 },
    classroom:    { style: 'emblem', fill: 'ground', a: 'main',      b: 'accent', edge: 'paper',     scuff: 'gDark', n: 4 },
    pool:         { style: 'pool',   fill: 'ground', a: 'gLight',    water: 'main', edge: 'paper', scuff: 'gGrout',   n: 3 },
    mountains:    { style: 'patch',  fill: 'ground', a: 'secondary', b: 'snow',   edge: 'main',      scuff: 'gDark', n: 4 },
    hospital:     { style: 'tiles',  fill: 'gDark',  a: 'paper',     edge: 'accent',    scuff: 'gDark', n: 4 },
    toytown:      { style: 'lines',  fill: 'ground', a: 'paper',     step: 4, width: 0.22, edge: 'accent', scuff: 'gDark', n: 4 },
    arctic:       { style: 'patch',  fill: 'ground', a: 'ice',       b: 'main',   edge: 'secondary', scuff: 'secondary', n: 4 },
    military:     { style: 'lines',  fill: 'ground', a: 'secondary', step: 4, width: 0.3, dir: 'x', edge: 'accent', scuff: 'gGrout', n: 4 },
    carpark:      { style: 'lines',  fill: 'ground', a: 'paper',     step: 3, width: 0.18, edge: 'accent', scuff: 'gGrout', n: 6 },
    stockpile:    { style: 'tiles',  fill: 'gDark',  a: 'gLight',    edge: 'accent',    scuff: 'gGrout',   n: 3 },
    construction: { style: 'patch',  fill: 'ground', a: 'gDark',     b: 'ink',    edge: 'accent',    scuff: 'gGrout', n: 6 },
    bowling:      { style: 'lanes',  fill: 'gDark',  a: 'gLight',    edge: 'secondary', scuff: 'gDark', n: 3 },
    warehouse:    { style: 'lines',  fill: 'ground', a: 'accent',    step: 6, width: 0.5, edge: 'accent', scuff: 'gDark', n: 3 },
    rooftops:     { style: 'tiles',  fill: 'ground', a: 'gDark',     edge: 'accent',    scuff: 'gGrout',   n: 3 },
    arcade:       { style: 'tiles',  fill: 'ground', a: 'gDark',     spark: 'accent', edge: 'secondary', scuff: 'gGrout', n: 3 },
    drain:        { style: 'grates', fill: 'ground', a: 'gGrout',    edge: 'accent',    scuff: 'gGrout',   n: 5 },
    junkyard:     { style: 'patch',  fill: 'ground', a: 'gDark',     b: 'ink',    edge: 'accent',    scuff: 'gGrout', n: 9 },
    recycling:    { style: 'lanes',  fill: 'gDark',  a: 'main',      edge: 'accent',    scuff: 'gDark', n: 4 }
  };
  var FLOOR_DEFAULT = { style: 'tiles', fill: 'ground', a: 'gLight', edge: 'accent', scuff: 'gDark', n: 3 };

  // Backdrop silhouettes per theme (see HZ below).
  var HORIZON = {
    bedroom: ['roofs', 'roofs', 'fence'], backyard: ['trees', 'roofs'], kitchen: ['blocks'],
    classroom: ['blocks', 'trees'], pool: ['trees', 'blocks'], mountains: ['hills', 'pines'],
    hospital: ['blocks'], toytown: ['blocks', 'poles'], arctic: ['hills', 'pines'],
    military: ['sheds', 'towers'], carpark: ['blocks', 'poles'], stockpile: ['sheds', 'blocks'],
    construction: ['towers', 'blocks'], bowling: ['blocks', 'poles'], warehouse: ['sheds', 'poles'],
    rooftops: ['blocks', 'towers'], arcade: ['blocks', 'poles'], drain: ['towers', 'sheds'],
    junkyard: ['towers', 'blocks'], recycling: ['sheds', 'towers']
  };
  // Each shape stands on y = 0 at the origin, facing +z, drawn with the kit Builder.
  // R: seeded rng. c: tones { wall, roof, trim, glass }. hs: height scale.
  var HZ = {
    roofs: function (B, R, c, hs) {
      var w = 6 + 3 * R(), d = 6 + 2 * R(), h = (7 + 3 * R()) * hs, rh = 3 + 1.6 * R();
      var hw = w / 2 + 0.5, dz = d / 2 + 0.3;
      B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, c.wall, 0);
      B.poly([[-hw, h, -dz], [0, h + rh, -dz], [0, h + rh, dz], [-hw, h, dz]], c.roof, [-1, 1, 0]);
      B.poly([[hw, h, -dz], [hw, h, dz], [0, h + rh, dz], [0, h + rh, -dz]], c.roof, [1, 1, 0]);
      B.poly([[-hw, h, dz], [hw, h, dz], [0, h + rh, dz]], c.roof, [0, 0, 1]);
      B.poly([[hw, h, -dz], [-hw, h, -dz], [0, h + rh, -dz]], c.roof, [0, 0, -1]);
      B.box(w * 0.22, h, -d * 0.2, w * 0.22 + 0.8, h + rh * 0.9, -d * 0.2 + 0.8, c.trim, 0);
      B.box(-w * 0.3, h * 0.3, d / 2, -w * 0.3 + 1.4, h * 0.3 + 2, d / 2 + 0.05, c.glass, 0);
      B.box(w * 0.1, h * 0.3, d / 2, w * 0.1 + 1.4, h * 0.3 + 2, d / 2 + 0.05, c.glass, 0);
    },
    blocks: function (B, R, c, hs) {
      var w = 7 + 5 * R(), d = 6 + 4 * R(), h = (10 + 6 * R()) * hs;
      B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, c.wall, 0);
      B.box(-w / 2 - 0.25, h, -d / 2 - 0.25, w / 2 + 0.25, h + 0.7, d / 2 + 0.25, c.trim, 0);
      for (var k = 0; k < 3; k++) {
        var y = h * (0.25 + 0.22 * k);
        B.box(-w / 2 + 0.7, y, d / 2, w / 2 - 0.7, y + 1.1, d / 2 + 0.06, c.glass, 0);
      }
    },
    towers: function (B, R, c, hs) {
      var h = (13 + 5 * R()) * hs, jl = 6 + 4 * R();
      B.box(-0.7, 0, -0.7, 0.7, h, 0.7, c.roof, 0);
      B.box(-jl, h - 0.6, -0.5, jl * 0.6, h - 0.1, 0.5, c.roof, 0);
      B.box(-jl - 1.6, h - 1.4, -0.9, -jl + 0.2, h - 0.6, 0.9, c.wall, 0);
    },
    sheds: function (B, R, c, hs) {
      var w = 13 + 6 * R(), d = 9 + 3 * R(), h = (4 + 2 * R()) * hs;
      B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, c.wall, 0);
      B.beam([-w / 2, h, 0], [w / 2, h, 0], d / 2, d / 2, 10, c.roof, null);
    },
    hills: function (B, R, c, hs) {
      var rx = (10 + 6 * R()) * hs, ry = (6 + 4 * R()) * hs, rz = 10 + 5 * R();
      B.ellipsoid(0, 0, 0, rx, ry, rz, 8, 4, c.wall, { dome: true, base: true });
    },
    pines: function (B, R, c, hs) {
      var h = (8 + 3 * R()) * hs, r = 2 + 0.8 * R();
      B.cyl(0, 0, 0, 0.3, 0.3, h * 0.35, 6, c.trim);
      B.cyl(0, h * 0.25, 0, r, 0, h * 0.5, 8, c.wall);
      B.cyl(0, h * 0.5, 0, r * 0.7, 0, h * 0.5, 8, c.roof);
    },
    trees: function (B, R, c, hs) {
      var r = (2.6 + 1.4 * R()) * (0.8 + 0.4 * hs), h = (6 + 3 * R()) * hs;
      B.cyl(0, 0, 0, 0.35, 0.35, h * 0.6, 6, c.trim);
      B.ellipsoid(0, h, 0, r, r * 0.9, r, 7, 4, c.wall, null);
    },
    poles: function (B, R, c, hs) {
      var h = (9 + 3 * R()) * hs;
      B.cyl(0, 0, 0, 0.22, 0.22, h, 6, c.roof);
      B.box(-1.8, h - 0.4, -0.2, 0.3, h - 0.1, 0.2, c.roof, 0);
      B.box(-1.6, h - 0.9, -0.35, -0.9, h - 0.4, 0.35, c.trim, 0);
    },
    fence: function (B, R, c, hs) {
      var L = 16 + 6 * R(), h = (7 + 2 * R()) * hs, t = 0.5;
      B.box(-L / 2, 0, -t / 2, L / 2, h, t / 2, c.wall, 0);
      B.box(-L / 2 - 0.1, h, -t / 2 - 0.25, L / 2 + 0.1, h + 0.5, t / 2 + 0.25, c.trim, 0);
    }
  };

  Zones.prototype._paletteOf = function () {
    var p = (this.theme && this.theme.palette) || {};
    return {
      main: p.main || '#8ED2FF', secondary: p.secondary || '#FFB4CF',
      accent: p.accent || '#FFD45E', ground: p.ground || '#C79A6B'
    };
  };

  // Flat fan (a convex polygon at height y) with its normal pointing up.
  Zones.prototype._fan = function (geoms, pts, y, col) {
    var GB = NS.assets.geom && NS.assets.geom.Builder;
    var n = pts.length;
    if (!GB || n < 3) return;
    var B = new GB(), C = rgb(col), cx = 0, cz = 0, i;
    for (i = 0; i < n; i++) { cx += pts[i][0]; cz += pts[i][1]; }
    cx /= n; cz /= n;
    var mid = [cx, y, cz], below = [cx, y - 1, cz];
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      B.tri(mid, [p[0], y, p[1]], [q[0], y, q[1]], C, below);
    }
    geoms.push(B.toGeometry());
  };
  Zones.prototype._disc = function (geoms, cx, cz, r, col, level, k) {
    var pts = [], n = k || 24, i;
    for (i = 0; i < n; i++) {
      var a = i * Math.PI * 2 / n;
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
    this._fan(geoms, pts, FLOOR_TOP + level, col);
  };
  Zones.prototype._blobPts = function (cx, cz, rx, rz, rnd, k) {
    var pts = [], ph = rnd() * Math.PI * 2, i;
    for (i = 0; i < k; i++) {
      var a = ph + i * Math.PI * 2 / k, s = 0.8 + 0.3 * rnd();
      pts.push([cx + Math.cos(a) * rx * s, cz + Math.sin(a) * rz * s]);
    }
    return pts;
  };
  // Axis-aligned slab from y0 to y1 (absolute), merged later.
  Zones.prototype._slab = function (geoms, x0, z0, x1, z1, y0, y1, col) {
    var b = this._boxGeom(x1 - x0, y1 - y0, z1 - z0, col, 0, { hull: 0 });
    b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    geoms.push(b);
  };
  // Paint rectangle with its top at FLOOR_TOP + level. rim > 0 adds an ink underlay.
  Zones.prototype._paintRect = function (geoms, x0, z0, x1, z1, col, rim, level) {
    var top = FLOOR_TOP + (level || PAINT.base);
    if (rim) this._slab(geoms, x0 - rim, z0 - rim, x1 + rim, z1 + rim, FLOOR_TOP - 0.03, FLOOR_TOP + PAINT.under, INK);
    this._slab(geoms, x0, z0, x1, z1, top - 0.006, top, col);
  };

  Zones.prototype._pushFloorArt = function (geoms, tpl) {
    var S = FLOOR_STYLE[this.themeId] || FLOOR_DEFAULT, P = this._paletteOf();
    var rnd = mulberry32(hashStr('floor:' + this.themeId + ':' + tpl.id));
    var fill = floorColour(S.fill, P), a = floorColour(S.a, P), b = floorColour(S.b || S.a, P);
    var edge = floorColour(S.edge, P), scuff = floorColour(S.scuff, P);
    var fx0 = cellX(FIELD_LO) - 0.5, fx1 = cellX(FIELD_HI) + 0.5;   // pattern field
    var e0 = cellX(EDGE_LO), e1 = cellX(EDGE_HI), hw = 0.08, i, k, q;

    // One fill over the whole interior, a hair above the slab. Walls hide its outer edge.
    this._slab(geoms, -16, -16, 16, 16, FLOOR_TOP - 0.03, FLOOR_TOP + PAINT.fill, fill);
    // Edge line one cell inside the walls, with an ink rim.
    this._paintRect(geoms, e0 - hw, e0 - hw, e1 + hw, e0 + hw, edge, 0.035, PAINT.base);
    this._paintRect(geoms, e0 - hw, e1 - hw, e1 + hw, e1 + hw, edge, 0.035, PAINT.base);
    this._paintRect(geoms, e0 - hw, e0 + hw, e0 + hw, e1 - hw, edge, 0.035, PAINT.base);
    this._paintRect(geoms, e1 - hw, e0 + hw, e1 + hw, e1 - hw, edge, 0.035, PAINT.base);

    var avoidCentre = 0;
    switch (S.style) {
      case 'rug': {
        var rx0 = cellX(9) - 0.5, rx1 = cellX(22) + 0.5, rz0 = cellZ(10) - 0.5, rz1 = cellZ(21) + 0.5;
        this._paintRect(geoms, rx0, rz0, rx1, rz1, a, 0.06, PAINT.base);
        var fr = 0.55, fw = 0.22;
        this._paintRect(geoms, rx0 + fr, rz0 + fr, rx1 - fr, rz0 + fr + fw, b, 0, PAINT.detail);
        this._paintRect(geoms, rx0 + fr, rz1 - fr - fw, rx1 - fr, rz1 - fr, b, 0, PAINT.detail);
        this._paintRect(geoms, rx0 + fr, rz0 + fr + fw, rx0 + fr + fw, rz1 - fr - fw, b, 0, PAINT.detail);
        this._paintRect(geoms, rx1 - fr - fw, rz0 + fr + fw, rx1 - fr, rz1 - fr - fw, b, 0, PAINT.detail);
        break;
      }
      case 'lines': {
        var step = S.step || 4, lw = S.width || 0.2;
        for (q = FIELD_LO + 1; q <= FIELD_HI; q += step) {
          if (S.dir === 'x') this._paintRect(geoms, fx0, cellZ(q) - lw / 2, fx1, cellZ(q) + lw / 2, a, 0, PAINT.base);
          else this._paintRect(geoms, cellX(q) - lw / 2, fx0, cellX(q) + lw / 2, fx1, a, 0, PAINT.base);
        }
        break;
      }
      case 'lanes': {
        for (q = FIELD_LO; q <= FIELD_HI; q += 2) {
          if (((q - FIELD_LO) / 2) % 2) continue;
          this._paintRect(geoms, cellX(q) - 0.5 + 0.06, fx0, cellX(q + 1) + 0.5 - 0.06, fx1, a, 0, PAINT.base);
        }
        break;
      }
      case 'emblem': {
        avoidCentre = 5.4;
        this._disc(geoms, 0, 0, 4.6, a, PAINT.base, 32);
        this._disc(geoms, 0, 0, 4.1, edge, PAINT.detail, 32);
        this._disc(geoms, 0, 0, 3.4, b, PAINT.top, 32);
        break;
      }
      case 'grates': {
        for (var gr = FIELD_LO + 1; gr <= FIELD_HI - 1; gr += 4) {
          for (var gc = FIELD_LO + 1; gc <= FIELD_HI - 1; gc += 4) {
            var gx = cellX(gc), gz = cellZ(gr);
            this._paintRect(geoms, gx - 1.1, gz - 0.22, gx + 1.1, gz + 0.22, a, 0, PAINT.base);
          }
        }
        break;
      }
      case 'patch': {
        var placed = [];
        for (var t = 0; t < 60 && placed.length < 9; t++) {
          var rr = 1.2 + 1.6 * rnd(), rzz = rr * (0.55 + 0.5 * rnd()), mg = rr * 1.2;
          var cx = fx0 + mg + (fx1 - fx0 - 2 * mg) * rnd(), cz = fx0 + mg + (fx1 - fx0 - 2 * mg) * rnd();
          var clash = false;
          for (k = 0; k < placed.length; k++) {
            if (Math.hypot(placed[k][0] - cx, placed[k][1] - cz) < placed[k][2] + rr + 0.4) { clash = true; break; }
          }
          if (clash) continue;
          placed.push([cx, cz, rr]);
          this._fan(geoms, this._blobPts(cx, cz, rr, rzz, rnd, 9), FLOOR_TOP + PAINT.base, placed.length % 2 ? a : b);
        }
        break;
      }
      case 'pool': {
        var wx0 = cellX(9) - 0.5, wx1 = cellX(22) + 0.5, wz0 = cellZ(10) - 0.5, wz1 = cellZ(21) + 0.5;
        this._tileField(geoms, S, a, edge, P, rnd, function (x0, z0, x1, z1) {
          return x0 < wx1 && x1 > wx0 && z0 < wz1 && z1 > wz0;
        });
        this._paintRect(geoms, wx0, wz0, wx1, wz1, floorColour(S.water, P), 0, PAINT.base);
        var rim = 0.12;
        this._paintRect(geoms, wx0 - rim, wz0 - rim, wx1 + rim, wz0, edge, 0, PAINT.detail);
        this._paintRect(geoms, wx0 - rim, wz1, wx1 + rim, wz1 + rim, edge, 0, PAINT.detail);
        this._paintRect(geoms, wx0 - rim, wz0, wx0, wz1, edge, 0, PAINT.detail);
        this._paintRect(geoms, wx1, wz0, wx1 + rim, wz1, edge, 0, PAINT.detail);
        break;
      }
      default:
        this._tileField(geoms, S, a, edge, P, rnd, null);
    }

    // A handful of flat ink scuffs and flecks on the top level.
    for (k = 0; k < (S.n || 4); k++) {
      var sx = fx0 + 1.6 + (fx1 - fx0 - 3.2) * rnd(), sz = fx0 + 1.6 + (fx1 - fx0 - 3.2) * rnd();
      var sr = 0.22 + 0.22 * rnd();
      if (avoidCentre && Math.hypot(sx, sz) < avoidCentre) continue;
      this._fan(geoms, this._blobPts(sx, sz, sr * 1.5, sr, rnd, 8), FLOOR_TOP + PAINT.top, scuff);
      var flecks = 1 + Math.floor(rnd() * 2);
      for (i = 0; i < flecks; i++) {
        var fa = rnd() * Math.PI * 2, fd = sr * (1.5 + 0.7 * rnd());
        this._disc(geoms, sx + Math.cos(fa) * fd, sz + Math.sin(fa) * fd, 0.08 + 0.1 * rnd(), scuff, PAINT.top, 8);
      }
    }
  };

  // Checker of 2 x 2 cell tiles over the field, on the fill colour as grout.
  // skip(x0, z0, x1, z1) can drop a tile. S.spark sprinkles accent squares on some tiles.
  Zones.prototype._tileField = function (geoms, S, a, edge, P, rnd, skip) {
    var LO = FIELD_LO, HI = FIELD_HI, T = 2, gap = 0.05;
    for (var r = LO; r <= HI; r += T) {
      for (var c = LO; c <= HI; c += T) {
        if (((c - LO) / T + (r - LO) / T) % 2 !== 0) continue;
        var x0 = cellX(c) - 0.5 + gap, x1 = cellX(c + T - 1) + 0.5 - gap;
        var z0 = cellZ(r) - 0.5 + gap, z1 = cellZ(r + T - 1) + 0.5 - gap;
        if (skip && skip(x0, z0, x1, z1)) continue;
        this._paintRect(geoms, x0, z0, x1, z1, a, 0, PAINT.base);
        if (S.spark && rnd() < 0.14) {
          this._paintRect(geoms, x0 + 0.3, z0 + 0.3, x1 - 0.3, z1 - 0.3, floorColour(S.spark, P), 0, PAINT.detail);
        }
      }
    }
  };

  Zones.prototype._horizonTones = function (P, far) {
    var fog = (this.theme && this.theme.fog) || '#FFE9C9';
    function tone(c, k) {
      var t = desatHex(c, 0.55);
      return far ? mixHex(t, fog, 0.4) : shade(t, k);
    }
    return {
      wall: tone(mixHex(P.main, P.secondary, 0.4), 0.9),
      roof: tone(mixHex(P.accent, P.secondary, 0.35), 0.78),
      trim: tone(mixHex(P.ground, PAPER, 0.4), 0.95),
      glass: tone(mixHex(INK, P.main, 0.5), 1)
    };
  };

  // Two rings of silhouettes around the arena: a near ring (54 to 62 m, 8 to 14 m tall)
  // and a far, hazier ring (74 to 88 m, taller). Each ring is one merged, hulled geometry.
  Zones.prototype._pushHorizon = function (geoms) {
    var KB = NS.assets.kits && NS.assets.kits.builder;
    if (!KB || !KB.Builder) return;
    var kinds = HORIZON[this.themeId] || ['blocks'];
    var R = mulberry32(hashStr('horizon:' + this.themeId));
    var P = this._paletteOf();
    var gateAng = Math.atan2(this._gateOut.z, this._gateOut.x);   // keep the exit sightline open
    var rings = [
      { n: 22, r0: 54, r1: 62, hs: 1.0, outline: 0.3, far: false },
      { n: 18, r0: 74, r1: 88, hs: 1.45, outline: 0.43, far: true }
    ];
    for (var ri = 0; ri < rings.length; ri++) {
      var ring = rings[ri], tones = this._horizonTones(P, ring.far);
      var B = new KB.Builder(), spin = R() * Math.PI * 2;
      for (var i = 0; i < ring.n; i++) {
        var ang = spin + (i + 0.3 + 0.4 * R()) * Math.PI * 2 / ring.n;
        var rad = ring.r0 + (ring.r1 - ring.r0) * R();
        var kind = kinds[Math.floor(R() * kinds.length)];
        var shape = new KB.Builder();
        (HZ[kind] || HZ.blocks)(shape, R, tones, ring.hs);
        var da = Math.abs(Math.atan2(Math.sin(ang - gateAng), Math.cos(ang - gateAng)));
        if (da < 0.42) continue;
        B.add(shape, { ry: ang, t: [Math.cos(ang) * rad, FLOOR_TOP, Math.sin(ang) * rad] });
      }
      geoms.push(B.build({ outline: ring.outline }));
    }
  };

  Zones.prototype._landmarkIsNarrow = function (col, row, g) {
    var blocked = 0;
    for (var r = row - 1; r <= row + 1; r++) {
      for (var c = col - 1; c <= col + 1; c++) {
        if (r === row && c === col) continue;
        if (!inGrid(c, r)) { blocked++; continue; }
        var ch = g[r][c];
        if (ch === '#' || ch === '=' || ch === 'c' || ch === 'C' || ch === 'T') blocked++;
      }
    }
    return blocked >= 5;
  };

  // Turn each connected '^' field into one coherent stepped incline that rises
  // toward the gate. A 1 m high block in every ramp cell would create a
  // jagged, unclimbable mound, so the height is derived from the depth of the
  // whole field instead. Bot navigation treats ramp cells as blocked because
  // robots are circles with no step-up; the player can climb the steps.
  Zones.prototype._prepareRamps = function (g) {
    this._rampHeights = {};
    var seen = {};
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var sr = 0; sr < GRID; sr++) {
      for (var sc = 0; sc < GRID; sc++) {
        if (g[sr][sc] !== '^' || seen[idx(sc, sr)]) continue;
        var cells = [];
        var q = [{ col: sc, row: sr }];
        seen[idx(sc, sr)] = 1;
        var minC = sc, maxC = sc, minR = sr, maxR = sr;
        while (q.length) {
          var cur = q.pop();
          cells.push(cur);
          if (cur.col < minC) minC = cur.col;
          if (cur.col > maxC) maxC = cur.col;
          if (cur.row < minR) minR = cur.row;
          if (cur.row > maxR) maxR = cur.row;
          for (var d = 0; d < 4; d++) {
            var nc = cur.col + dirs[d][0], nr = cur.row + dirs[d][1];
            if (!inGrid(nc, nr) || seen[idx(nc, nr)]) continue;
            if (g[nr][nc] !== '^') continue;
            seen[idx(nc, nr)] = 1;
            q.push({ col: nc, row: nr });
          }
        }
        // Ascend toward the gate along the dominant axis.
        var cx = (minC + maxC) / 2, cz = (minR + maxR) / 2;
        var gdx = this._gatePt.x - cellX(Math.round(cx));
        var gdz = this._gatePt.z - cellZ(Math.round(cz));
        var axisX = Math.abs(gdx) > Math.abs(gdz);
        var sign = axisX ? (gdx >= 0 ? 1 : -1) : (gdz >= 0 ? 1 : -1);
        var depth = axisX ? (maxC - minC + 1) : (maxR - minR + 1);
        if (depth <= 0) depth = 1;
        var maxH = Math.min(1.0, Math.max(0.3, depth * 0.3));
        for (var ci = 0; ci < cells.length; ci++) {
          var cc = cells[ci];
          var level = axisX ? (sign > 0 ? cc.col - minC : maxC - cc.col)
            : (sign > 0 ? cc.row - minR : maxR - cc.row);
          level = clamp(level, 0, depth - 1);
          var h = maxH * ((level + 1) / depth);
          this._rampHeights[idx(cc.col, cc.row)] = { h: h, level: level, maxH: maxH };
        }
      }
    }
  };

  // Theme landmarks span 3x3 but are not all three metres tall: a bed, a pool
  // basin and a billboard need different heights. The collider uses the same
  // value, so the silhouette and collision match.
  Zones.prototype._landmarkHeight = function (kind, narrow) {
    if (narrow) return 2.0;
    var H = {
      bed: 1.5, tree: 3.4, sink: 1.3, globe: 1.8, poolwater: 0.55,
      pine: 3.4, vending: 2.2, watertank: 4.2, rock: 2.0, watchtower: 4.5,
      billboard: 4.0, conveyor: 1.2, crane: 5.0, lane: 0.25,
      chutemouth: 2.0, ballpit: 0.8, magnet: 2.6
    };
    return H[kind] || 3.0;
  };

  Zones.prototype._buildRamp = function (geoms, col, row, g) {
    var x = cellX(col), z = cellZ(row);
    var palette = (this.theme && this.theme.palette) || {};
    var info = this._rampHeights[idx(col, row)] || { h: 0.3, level: 0 };
    var h = info.h;
    var colA = palette.accent || '#FF8A3D';
    var colB = shade(colA, 0.78);
    var box = this._boxGeom(1, h, 1, info.level % 2 ? colB : colA, 0);
    box.translate(x, 0, z);
    geoms.push(box);
    this._addBox(x - 0.5, z - 0.5, x + 0.5, z + 0.5, h, 0, 'ramp');
  };

  Zones.prototype._pieceTri = function (kind, size) {
    var kits = NS.assets && NS.assets.kits;
    if (!kits || !kits.piece) return 96;
    try {
      var g = kits.piece(this.themeId, kind, size);
      if (g && g.attributes && g.attributes.position) return g.attributes.position.count / 3;
    } catch (e) { /* fall through */ }
    return 96;
  };

  // Deterministic, evenly spread feature cells for a symbol, capped by a
  // triangle budget so a heavy theme kit cannot blow the 80k static budget.
  Zones.prototype._featureMap = function (g, symbol, pieceTri, totalBudget, minFeatures, maxFeatures) {
    var cells = [];
    for (var r = 0; r < GRID; r++) {
      for (var c = 0; c < GRID; c++) {
        if (g[r][c] !== symbol) continue;
        if (symbol === '#' && this._gateSkip[idx(c, r)]) continue;
        cells.push(idx(c, r));
      }
    }
    var out = {};
    if (!cells.length) return out;
    var cap = clamp(Math.floor(totalBudget / Math.max(90, pieceTri)), minFeatures, maxFeatures);
    var stride = Math.max(1, Math.ceil(cells.length / cap));
    for (var i = 0; i < cells.length; i += stride) out[cells[i]] = 1;
    return out;
  };

  // Cheap 1 x h x 1 wall panel with ink outline, cap and foot bands. About 72
  // triangles instead of a full themed prop repeated on every border cell.
  // Direction of the nearest open floor neighbour, used to sit themed props in
  // front of the continuous wall shell rather than inside it.
  Zones.prototype._openOffset = function (col, row, g, amount) {
    var dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    for (var i = 0; i < dirs.length; i++) {
      var nc = col + dirs[i][0], nr = row + dirs[i][1];
      if (!inGrid(nc, nr)) continue;
      var ch = g[nr][nc];
      if (ch !== '#' && ch !== '=' && ch !== 'c' && ch !== 'C' && ch !== 'T') {
        return { x: dirs[i][0] * amount, z: dirs[i][1] * amount };
      }
    }
    return { x: 0, z: 0 };
  };

  Zones.prototype._pushCheapWall = function (geoms, w, h, d, x, z, main, cap, base) {
    var body = this._boxGeom(w, h, d, main, 0);
    body.translate(x, 0, z);
    geoms.push(body);
    var capH = Math.min(0.12, h * 0.12);
    var top = this._boxGeom(w, capH, d, cap, 0);
    top.translate(x, h - capH * 0.55, z);
    geoms.push(top);
    var footH = Math.min(0.1, h * 0.1);
    var foot = this._boxGeom(w, footH, d, base, 0);
    foot.translate(x, 0, z);
    geoms.push(foot);
  };

  Zones.prototype._boxGeom = function (w, h, d, color, bevel, opts) {
    var G = NS.assets && NS.assets.geom;
    if (G && G.boxGeom) {
      try { return G.boxGeom(w, h, d, color, bevel || 0, opts || {}); } catch (e) { /* fallback */ }
    }
    var geo = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    geo.translate(0, h / 2, 0);
    var n = geo.attributes.position.count;
    var col = new Float32Array(n * 3);
    var c = rgb(color);
    for (var i = 0; i < n; i++) { col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return geo;
  };

  Zones.prototype._pushPiece = function (list, kind, size, x, y, z, fallbackColor) {
    var geo = null;
    var kits = NS.assets && NS.assets.kits;
    if (kits && kits.piece) {
      try { geo = kits.piece(this.themeId, kind, size); } catch (e) { geo = null; }
      if (geo && geo.isBufferGeometry) geo = geo.clone();
      else geo = null;
    }
    if (!geo) {
      geo = this._boxGeom(size.w, size.h, size.d, fallbackColor, 0.03);
    }
    geo.translate(x, y || 0, z);
    list.push(geo);
  };

  Zones.prototype._addBox = function (minX, minZ, maxX, maxZ, topY, bottomY, tag) {
    var w = this.game && this.game.world;
    if (!w || typeof w.addBox !== 'function') return null;
    return w.addBox(minX, minZ, maxX, maxZ, topY, bottomY || 0, tag || 'wall');
  };

  /* ------------------------------------------------------------ merge */
  Zones.prototype._mergeGeoms = function (geoms) {
    var list = [];
    for (var i = 0; i < geoms.length; i++) if (geoms[i] && geoms[i].isBufferGeometry) list.push(geoms[i]);
    if (!list.length) return null;
    var G = NS.assets && NS.assets.geom;
    if (G && G.merge) {
      try {
        var m = G.merge(list);
        if (m && m.isBufferGeometry && m.attributes && m.attributes.position && m.attributes.color) return m;
      } catch (e) { /* fall through to local merge */ }
    }
    return this._localMerge(list);
  };

  Zones.prototype._localMerge = function (geoms) {
    var positions = [], normals = [], colors = [];
    for (var i = 0; i < geoms.length; i++) {
      var src = geoms[i];
      var geo = src.index ? src.toNonIndexed() : src.clone();
      var pos = geo.attributes.position;
      if (!pos) continue;
      var nor = geo.attributes.normal;
      var col = geo.attributes.color;
      var n = pos.count;
      for (var v = 0; v < n; v++) {
        positions.push(pos.getX(v), pos.getY(v), pos.getZ(v));
        if (nor) normals.push(nor.getX(v), nor.getY(v), nor.getZ(v));
        else normals.push(0, 1, 0);
        if (col) colors.push(col.getX(v), col.getY(v), col.getZ(v));
        else colors.push(1, 1, 1);
      }
      if (geo !== src && geo.dispose) geo.dispose();
    }
    if (!positions.length) return null;
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    out.computeBoundingSphere();
    return out;
  };

  /* ------------------------------------------------------------- gate */
  Zones.prototype._buildGate = function () {
    var theme = this.theme || this._fallbackTheme(this.themeId);
    var palette = theme.palette || {};
    var accent = palette.accent || '#8A6CD8';
    var yaw = Math.atan2(this._gateOut.x, this._gateOut.z);
    var W = this._gateWidth || GATE_W;
    if (W < 1.2) W = 1.2;
    var H = GATE_H;
    var group = new THREE.Group();
    group.name = 'zone-gate';
    group.position.set(this._gatePt.x, 0, this._gatePt.z);
    group.rotation.y = yaw;

    var frameGeoms = [];
    // posts + header
    var post = this._boxGeom(0.34, H + 0.25, 0.72, INK, 0.02);
    post.translate(-W / 2 - 0.12, 0, 0);
    frameGeoms.push(post);
    var post2 = this._boxGeom(0.34, H + 0.25, 0.72, INK, 0.02);
    post2.translate(W / 2 + 0.12, 0, 0);
    frameGeoms.push(post2);
    var header = this._boxGeom(W + 1.0, 0.52, 0.78, INK, 0.02);
    header.translate(0, H, 0);
    frameGeoms.push(header);
    var tab = this._boxGeom(W * 0.72, 0.2, 0.82, accent, 0.015);
    tab.translate(0, H + 0.12, 0);
    frameGeoms.push(tab);
    // guide rails
    var rail = this._boxGeom(0.08, H - 0.08, 0.34, shade(accent, 0.65), 0.01);
    rail.translate(-W / 2 + 0.07, 0, 0);
    frameGeoms.push(rail);
    var rail2 = this._boxGeom(0.08, H - 0.08, 0.34, shade(accent, 0.65), 0.01);
    rail2.translate(W / 2 - 0.07, 0, 0);
    frameGeoms.push(rail2);
    var frame = this._mergeGeoms(frameGeoms);
    for (var f = 0; f < frameGeoms.length; f++) frameGeoms[f].dispose();
    if (frame) group.add(new THREE.Mesh(frame, NS.assets.toon.worldMaterial()));

    // Tiny themes draw 6.6 m walls around a 3 m gate; fill the wall above the
    // header so the opening does not look like a missing tooth.
    var wallTop = 3 * this._scaleH;
    if (wallTop > H + 0.4) {
      var infillGeoms = [];
      var infillH = wallTop - H - 0.3;
      var infill = this._boxGeom(W + 0.9, infillH, 1.0, palette.main || '#8ED2FF', 0);
      infill.translate(0, H + 0.3, 0);
      infillGeoms.push(infill);
      var icap = this._boxGeom(W + 1.0, 0.12, 1.06, palette.secondary || '#FFB4CF', 0);
      icap.translate(0, wallTop - 0.06, 0);
      infillGeoms.push(icap);
      var infillGeo = this._mergeGeoms(infillGeoms);
      for (var ig = 0; ig < infillGeoms.length; ig++) infillGeoms[ig].dispose();
      if (infillGeo) group.add(new THREE.Mesh(infillGeo, NS.assets.toon.worldMaterial()));
      // Static lintel collider (the gate collider is only the shutter below it).
      var lintelDepth = 0.5;
      if (this._gateOut.x !== 0) {
        this._addBox(this._gatePt.x - lintelDepth, this._gatePt.z - W / 2 - 0.1, this._gatePt.x + lintelDepth, this._gatePt.z + W / 2 + 0.1, wallTop, H + 0.25, 'lintel');
      } else {
        this._addBox(this._gatePt.x - W / 2 - 0.1, this._gatePt.z - lintelDepth, this._gatePt.x + W / 2 + 0.1, this._gatePt.z + lintelDepth, wallTop, H + 0.25, 'lintel');
      }
    }

    // shutter, built downward from a top pivot so it rolls up into the header
    var shutterGeoms = [];
    var slats = 6, sh = H / slats;
    for (var i = 0; i < slats; i++) {
      var col = i % 2 === 0 ? accent : INK;
      var slat = this._boxGeom(W - 0.12, sh - 0.018, 0.16, col, 0.012);
      slat.translate(0, -(i + 0.5) * sh, 0);
      shutterGeoms.push(slat);
    }
    var bottomBar = this._boxGeom(W - 0.08, 0.1, 0.2, TEAL, 0.01);
    bottomBar.translate(0, -H + 0.06, 0);
    shutterGeoms.push(bottomBar);
    var shutterGeo = this._mergeGeoms(shutterGeoms);
    for (var sg = 0; sg < shutterGeoms.length; sg++) shutterGeoms[sg].dispose();
    var shutter = new THREE.Mesh(shutterGeo, NS.assets.toon.worldMaterial());
    shutter.position.y = H - 0.05;
    group.add(shutter);

    // two Pop Teal lights, visible from both sides
    var lightGeoms = [];
    for (var l = -1; l <= 1; l += 2) {
      var lx = l * (W / 2 - 0.22);
      var lg = this._boxGeom(0.2, 0.2, 0.82, TEAL, 0, { hull: 0 });
      lg.translate(lx, H - 0.52, 0);
      lightGeoms.push(lg);
    }
    var lightGeo = this._mergeGeoms(lightGeoms);
    for (var lg2 = 0; lg2 < lightGeoms.length; lg2++) lightGeoms[lg2].dispose();
    var lightMesh = new THREE.Mesh(lightGeo, tealMat());
    group.add(lightMesh);

    var glowGeoms = [];
    for (var gl = -1; gl <= 1; gl += 2) {
      var gx = gl * (W / 2 - 0.22);
      var gg = this._boxGeom(0.5, 0.5, 0.9, TEAL, 0, { hull: 0 });
      gg.translate(gx, H - 0.52, 0);
      glowGeoms.push(gg);
    }
    var glowGeo = this._mergeGeoms(glowGeoms);
    for (var ggi = 0; ggi < glowGeoms.length; ggi++) glowGeoms[ggi].dispose();
    var glow = new THREE.Mesh(glowGeo, glowMat());
    glow.renderOrder = 2;
    group.add(glow);

    this.worldGroup.add(group);

    // collider across the opening (deactivated while the shutter is up)
    var halfW = W / 2 + 0.08;
    this._gateTopY = Math.max(GATE_H, wallTop);
    var box = null;
    if (this._gateOut.x !== 0) {
      box = this._addBox(this._gatePt.x - 0.36, this._gatePt.z - halfW, this._gatePt.x + 0.36, this._gatePt.z + halfW, this._gateTopY, 0, 'gate');
    } else {
      box = this._addBox(this._gatePt.x - halfW, this._gatePt.z - 0.36, this._gatePt.x + halfW, this._gatePt.z + 0.36, this._gateTopY, 0, 'gate');
    }

    this._gate = {
      group: group,
      shutter: shutter,
      lightMesh: lightMesh,
      glow: glow,
      open01: 0,
      target: 0,
      duration: 0.6,
      passable: false,
      center: { x: this._gatePt.x, z: this._gatePt.z },
      width: W,
      outward: { x: this._gateOut.x, z: this._gateOut.z }
    };
    this._gateBox = box;
    this._setGateBox(false);
  };

  Zones.prototype._setGateBox = function (passable) {
    var b = this._gateBox;
    if (!b) return;
    if (passable) { b.minY = -40; b.maxY = -39; }
    else { b.minY = 0; b.maxY = this._gateTopY || GATE_H; }
  };

  Zones.prototype._setGateTarget = function (open, duration) {
    if (!this._gate) return;
    this._gate.target = open ? 1 : 0;
    this._gate.duration = Math.max(0.05, duration || (open ? 1.2 : 0.6));
  };

  Zones.prototype._updateGate = function (dt) {
    var gate = this._gate;
    if (!gate) return;
    var step = dt / Math.max(0.05, gate.duration);
    if (gate.open01 < gate.target) gate.open01 = Math.min(gate.target, gate.open01 + step);
    else if (gate.open01 > gate.target) gate.open01 = Math.max(gate.target, gate.open01 - step);
    var t = gate.open01;
    if (gate.shutter) {
      gate.shutter.scale.y = Math.max(0.025, 1 - t * 0.975);
      gate.shutter.position.y = GATE_H - 0.05;
    }
    var passable = t > 0.94;
    if (passable !== gate.passable) {
      gate.passable = passable;
      this._setGateBox(passable);
    }
    if (gate.lightMesh) {
      var pulse = 1 + Math.sin(this._time * (passable ? 5.2 : 2.2)) * (passable ? 0.08 : 0.03);
      gate.lightMesh.scale.set(pulse, pulse, pulse);
    }
    if (gate.glow) {
      gate.glow.material.opacity = 0.13 + t * 0.24 + Math.sin(this._time * 3.1) * 0.025;
    }
    if (this._hatch && this._hatch.light) {
      var hp = 1 + Math.sin(this._time * 4.4 + 1.1) * (t > 0.9 ? 0.08 : 0.025);
      this._hatch.light.scale.set(hp, hp, hp);
    }
  };

  /* ------------------------------------------------------------ hatch */
  Zones.prototype._buildHatch = function () {
    var group = new THREE.Group();
    group.name = 'zone-exit-hatch';
    var yaw = Math.atan2(this._gateOut.x, this._gateOut.z);
    group.position.set(this._hatchPt.x, 0, this._hatchPt.z);
    group.rotation.y = yaw;
    var accent = (this.theme && this.theme.palette && this.theme.palette.accent) || '#FF8A3D';

    var geoms = [];
    var base = this._boxGeom(3.4, 0.16, 3.4, INK, 0.02);
    base.translate(0, 0, 0);
    geoms.push(base);
    var inner = this._boxGeom(2.8, 0.06, 2.8, shade(accent, 0.55), 0);
    inner.translate(0, 0.16, 0);
    geoms.push(inner);
    for (var i = -1; i <= 1; i += 2) {
      var strip = this._boxGeom(2.95, 0.035, 0.16, accent, 0, { hull: 0 });
      strip.translate(0, 0.23, i * 1.22);
      geoms.push(strip);
      var strip2 = this._boxGeom(0.16, 0.035, 2.95, accent, 0, { hull: 0 });
      strip2.translate(i * 1.22, 0.23, 0);
      geoms.push(strip2);
    }
    // centre hatch square + chevrons pointing inward
    var centre = this._boxGeom(1.35, 0.04, 1.35, shade(accent, 0.7), 0, { hull: 0 });
    centre.translate(0, 0.25, 0);
    geoms.push(centre);
    for (var c = -1; c <= 1; c += 2) {
      var ch = this._boxGeom(0.75, 0.05, 0.18, TEAL, 0, { hull: 0 });
      ch.rotateY(c * 0.65);
      ch.translate(c * 0.33, 0.29, 0.38);
      geoms.push(ch);
    }
    var meshGeo = this._mergeGeoms(geoms);
    for (var gi = 0; gi < geoms.length; gi++) geoms[gi].dispose();
    var frame = new THREE.Mesh(meshGeo, NS.assets.toon.worldMaterial());
    group.add(frame);

    var lightGeoms = [];
    var bar = this._boxGeom(1.0, 0.14, 0.14, TEAL, 0, { hull: 0 });
    bar.translate(0, 0.36, -1.55);
    lightGeoms.push(bar);
    var bar2 = this._boxGeom(1.0, 0.14, 0.14, TEAL, 0, { hull: 0 });
    bar2.translate(0, 0.36, 1.55);
    lightGeoms.push(bar2);
    var lightGeo = this._mergeGeoms(lightGeoms);
    for (var li = 0; li < lightGeoms.length; li++) lightGeoms[li].dispose();
    var light = new THREE.Mesh(lightGeo, tealMat());
    group.add(light);

    this.worldGroup.add(group);
    this._hatch = { group: group, light: light };
  };

  /* ------------------------------------------------------------- trail */
  Zones.prototype._buildTrail = function () {
    var path = this._pathCells(this._entryCell, this._gateCell);
    if (!path.length) return;
    var pts = this._simplifyPath(path);
    if (!pts.length) return;
    var samples = [];
    var total = 0;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i].x - pts[i - 1].x, dz = pts[i].z - pts[i - 1].z;
      total += Math.sqrt(dx * dx + dz * dz);
    }
    if (total < 1.0) return;
    var spacing = 2.0;
    for (var d = 1.0; d < total - 0.5; d += spacing) {
      var at = 0, seg = 0, segLen = 0, tx = 0, tz = 0;
      while (seg < pts.length - 1) {
        tx = pts[seg + 1].x - pts[seg].x;
        tz = pts[seg + 1].z - pts[seg].z;
        segLen = Math.sqrt(tx * tx + tz * tz);
        if (at + segLen >= d) break;
        at += segLen;
        seg++;
      }
      if (seg >= pts.length - 1) break;
      var f = segLen > 0.0001 ? (d - at) / segLen : 0;
      var x = pts[seg].x + (pts[seg + 1].x - pts[seg].x) * f;
      var z = pts[seg].z + (pts[seg + 1].z - pts[seg].z) * f;
      // direction toward the next waypoint (arrow points to the gate)
      var nx = pts[seg + 1].x - pts[seg].x;
      var nz = pts[seg + 1].z - pts[seg].z;
      var nl = Math.sqrt(nx * nx + nz * nz) || 1;
      samples.push({ x: x, z: z, dx: nx / nl, dz: nz / nl });
    }
    if (!samples.length) return;

    var geo = this._trailGeom();
    var mesh = new THREE.InstancedMesh(geo, trailMat(), samples.length);
    mesh.name = 'zone-trail';
    mesh.visible = false;
    mesh.renderOrder = 3;
    for (var s = 0; s < samples.length; s++) {
      var sm = samples[s];
      var gy = 0;
      if (this.game.world && this.game.world.groundAt) {
        gy = this.game.world.groundAt(sm.x, sm.z, 4) || 0;
      }
      var yaw = Math.atan2(sm.dx, sm.dz);
      _e.set(0, yaw, 0, 'YXZ');
      _q.setFromEuler(_e);
      _v.set(sm.x, gy + 0.035, sm.z);
      _m4.compose(_v, _q, _scale);
      mesh.setMatrixAt(s, _m4);
      mesh.setColorAt(s, _cOff);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.worldGroup.add(mesh);
    this._trail = { mesh: mesh, count: samples.length, next: 0, start: 0, lit: false };
  };

  Zones.prototype._trailGeom = function () {
    var geoms = [];
    // two flat bars making a chevron that points along local +Z
    for (var s = -1; s <= 1; s += 2) {
      var bar = this._boxGeom(0.15, 0.035, 0.68, PAPER, 0, { hull: 0 });
      bar.rotateY(s * 0.61);
      bar.translate(s * 0.19, 0.018, 0.02);
      geoms.push(bar);
    }
    var tail = this._boxGeom(0.13, 0.03, 0.3, PAPER, 0, { hull: 0 });
    tail.translate(0, 0.018, -0.28);
    geoms.push(tail);
    var geo = this._mergeGeoms(geoms);
    for (var i = 0; i < geoms.length; i++) geoms[i].dispose();
    return geo;
  };

  Zones.prototype._pathCells = function (start, end) {
    var startIdx = idx(start.col, start.row);
    var endIdx = idx(end.col, end.row);
    this._prev.fill(-1);
    var q = this._queue;
    var head = 0, tail = 0;
    q[tail++] = startIdx;
    this._prev[startIdx] = startIdx;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < tail) {
      var cur = q[head++];
      if (cur === endIdx) break;
      var cr = Math.floor(cur / GRID), cc = cur % GRID;
      for (var d = 0; d < 4; d++) {
        var nc = cc + dirs[d][0], nr = cr + dirs[d][1];
        if (!inGrid(nc, nr)) continue;
        var ni = idx(nc, nr);
        if (this._prev[ni] !== -1) continue;
        if (this._blocked[ni] && ni !== endIdx) continue;
        this._prev[ni] = cur;
        q[tail++] = ni;
      }
    }
    if (this._prev[endIdx] === -1) return [];
    var out = [];
    var at = endIdx;
    while (at !== startIdx) {
      out.push({ col: at % GRID, row: Math.floor(at / GRID) });
      at = this._prev[at];
      if (out.length > CELLS) break;
    }
    out.push(start);
    out.reverse();
    return out;
  };

  Zones.prototype._simplifyPath = function (cells) {
    if (!cells.length) return [];
    var pts = cells.map(function (c) { return { x: cellX(c.col), z: cellZ(c.row), col: c.col, row: c.row }; });
    if (pts.length <= 2) return pts;
    var out = [pts[0]];
    var i = 0;
    while (i < pts.length - 1) {
      var j = pts.length - 1;
      while (j > i + 1 && !this._losCells(pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  };

  Zones.prototype._losCells = function (a, b) {
    var dx = b.x - a.x, dz = b.z - a.z;
    var len = Math.sqrt(dx * dx + dz * dz);
    var steps = Math.max(2, Math.ceil(len / 0.25));
    for (var s = 1; s < steps; s++) {
      var t = s / steps;
      var x = a.x + dx * t, z = a.z + dz * t;
      var c = cellCol(x), r = cellRow(z);
      if (!inGrid(c, r)) return false;
      var i = idx(c, r);
      if (this._blocked[i]) {
        if (i === idx(this._gateCell.col, this._gateCell.row)) continue;
        return false;
      }
    }
    return true;
  };

  Zones.prototype._updateTrail = function () {
    var tr = this._trail;
    if (!tr || !tr.lit) return;
    var want = Math.min(tr.count, Math.floor((this._time - tr.start) / 0.045) + 1);
    while (tr.next < want) {
      tr.mesh.setColorAt(tr.next, _cTeal);
      tr.next++;
    }
    if (tr.next > 0) tr.mesh.instanceColor.needsUpdate = true;
    if (tr.next >= tr.count) {
      trailMat().opacity = 0.86 + Math.sin(this._time * 4.0) * 0.08;
    }
  };

  /* ----------------------------------------------------------- pickups */
  Zones.prototype._buildPickups = function () {
    for (var i = 0; i < this._pickupCells.length; i++) {
      var pc = this._pickupCells[i];
      var x = cellX(pc.col), z = cellZ(pc.row);
      var geo = this._pickupGeom(pc.kind);
      if (!geo) continue;
      var mesh = new THREE.Mesh(geo, NS.assets.toon.worldMaterial());
      mesh.name = 'pickup-' + pc.kind;
      mesh.position.set(x, 0.32, z);
      this.worldGroup.add(mesh);
      this._pickups.push({
        kind: pc.kind, x: x, z: z, mesh: mesh,
        phase: this._rand() * 6.28, taken: false, baseY: 0.32
      });
    }
  };

  Zones.prototype._pickupGeom = function (kind) {
    if (this._pickupGeos[kind]) return this._pickupGeos[kind];
    var geo = null;
    var common = NS.assets && NS.assets.common;
    if (common && common.pickup) {
      try {
        var g = common.pickup(kind);
        if (g && g.isBufferGeometry) geo = g.clone();
      } catch (e) { geo = null; }
    }
    if (!geo) {
      var geoms = [];
      if (kind === 'ammo') {
        var body = this._boxGeom(0.62, 0.36, 0.44, AMBER, 0.03);
        body.translate(0, 0, 0);
        geoms.push(body);
        var lid = this._boxGeom(0.64, 0.09, 0.46, '#2F7BEA', 0.02);
        lid.translate(0, 0.36, 0);
        geoms.push(lid);
        var stripe = this._boxGeom(0.3, 0.12, 0.46, PAPER, 0, { hull: 0 });
        stripe.translate(0, 0.2, 0.005);
        geoms.push(stripe);
        var hatch = this._boxGeom(0.24, 0.05, 0.24, INK, 0, { hull: 0 });
        hatch.translate(0, 0.4, 0);
        geoms.push(hatch);
      } else {
        var can = this._boxGeom(0.44, 0.52, 0.44, '#5BCF4A', 0.03);
        geoms.push(can);
        var cap = this._boxGeom(0.22, 0.08, 0.22, INK, 0.01);
        cap.translate(0, 0.52, 0);
        geoms.push(cap);
        var cross1 = this._boxGeom(0.1, 0.3, 0.46, PAPER, 0, { hull: 0 });
        cross1.translate(0, 0.19, 0);
        geoms.push(cross1);
        var cross2 = this._boxGeom(0.3, 0.1, 0.46, PAPER, 0, { hull: 0 });
        cross2.translate(0, 0.25, 0);
        geoms.push(cross2);
      }
      geo = this._mergeGeoms(geoms);
      for (var i = 0; i < geoms.length; i++) geoms[i].dispose();
    }
    this._pickupGeos[kind] = geo;
    return geo;
  };

  Zones.prototype._updatePickups = function (dt) {
    var p = this.game && this.game.player;
    for (var i = 0; i < this._pickups.length; i++) {
      var pk = this._pickups[i];
      if (pk.taken) continue;
      pk.mesh.position.y = pk.baseY + Math.sin(this._time * 2.4 + pk.phase) * 0.075;
      pk.mesh.rotation.y = this._time * 0.85 + pk.phase;
      if (!this._playable() || !p || p.dead) continue;
      var dx = p.pos.x - pk.x, dz = p.pos.z - pk.z;
      if (dx * dx + dz * dz < 1.15 * 1.15 && Math.abs(p.pos.y - 0.2) < 1.8) {
        this._collectPickup(pk, p);
      }
    }
  };

  Zones.prototype._collectPickup = function (pk, player) {
    pk.taken = true;
    pk.mesh.visible = false;
    var g = this.game;
    if (pk.kind === 'ammo') {
      var w = g.weapons;
      if (w && typeof w.addAmmo === 'function') {
        try { w.addAmmo(); } catch (e) { /* ignore */ }
      }
    } else {
      if (player && typeof player.heal === 'function') player.heal(25);
      else if (player) player.health = Math.min(player.maxHealth || 100, (player.health || 0) + 25);
    }
  };

  /* --------------------------------------------------------------- nav */
  Zones.prototype._buildNav = function () {
    this._navTimer = 0;
    this._computeFlow();
    if (this._isBossZone(this.current)) {
      var c = this._nearestWalkableCell(16, 16);
      this._arenaCentre = { x: cellX(c.col), z: cellZ(c.row) };
    }
  };

  Zones.prototype._nearestWalkableCell = function (col, row) {
    if (inGrid(col, row) && !this._botBlocked[idx(col, row)]) return { col: col, row: row };
    for (var rad = 1; rad <= 10; rad++) {
      for (var dr = -rad; dr <= rad; dr++) {
        for (var dc = -rad; dc <= rad; dc++) {
          if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
          var c = col + dc, r = row + dr;
          if (inGrid(c, r) && !this._botBlocked[idx(c, r)]) return { col: c, row: r };
        }
      }
    }
    return { col: 16, row: 16 };
  };

  Zones.prototype._computeFlow = function () {
    var p = this.game && this.game.player;
    var pc = 16, pr = 16;
    if (p && p.pos) {
      pc = cellCol(p.pos.x);
      pr = cellRow(p.pos.z);
    }
    var near = this._nearestWalkableCell(pc, pr);
    var start = idx(near.col, near.row);
    var dist = this._dist;
    dist.fill(MAXD);
    var q = this._queue;
    var head = 0, tail = 0;
    dist[start] = 0;
    q[tail++] = start;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < tail) {
      var cur = q[head++];
      var cr = Math.floor(cur / GRID), cc = cur % GRID;
      var nd = dist[cur] + 1;
      for (var d = 0; d < 4; d++) {
        var nc = cc + dirs[d][0], nr = cr + dirs[d][1];
        if (!inGrid(nc, nr)) continue;
        var ni = idx(nc, nr);
        if (this._botBlocked[ni] || dist[ni] !== MAXD) continue;
        dist[ni] = nd;
        q[tail++] = ni;
      }
    }

    var fx = this._flowX, fz = this._flowZ;
    fx.fill(0); fz.fill(0);
    var diag = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (var r = 0; r < GRID; r++) {
      for (var c = 0; c < GRID; c++) {
        var i = idx(c, r);
        if (this._botBlocked[i] || dist[i] === MAXD) continue;
        var best = dist[i], bx = 0, bz = 0;
        for (var k = 0; k < 8; k++) {
          var dc2 = diag[k][0], dr2 = diag[k][1];
          var nc2 = c + dc2, nr2 = r + dr2;
          if (!inGrid(nc2, nr2)) continue;
          var ni2 = idx(nc2, nr2);
          if (this._botBlocked[ni2]) continue;
          if (dc2 !== 0 && dr2 !== 0) {
            if (this._botBlocked[idx(c + dc2, r)] || this._botBlocked[idx(c, r + dr2)]) continue;
          }
          var nd2 = dist[ni2];
          if (nd2 < best) {
            best = nd2; bx = dc2; bz = dr2;
          }
        }
        if (bx || bz) {
          var l = Math.sqrt(bx * bx + bz * bz) || 1;
          fx[i] = bx / l;
          fz[i] = bz / l;
        }
      }
    }
  };

  // Cover for ranged robots: the nearest walkable cell within searchR of the
  // robot that the player cannot see (grid line test blocked by walls, crates
  // or containers) and that lies between minD and maxD metres from the player.
  // `hidden(x, z)`, when given, is the authoritative 3D test (eye-height ray vs
  // world boxes, the same test as robot sight); the grid line is a fast filter.
  Zones.prototype.findCover = function (bx, bz, px, pz, minD, maxD, searchR, hidden) {
    if (!this._built) return null;
    var bc = cellCol(bx), br = cellRow(bz);
    var R = Math.max(1, Math.ceil(searchR || 6));
    var player = { x: px, z: pz };
    var best = null, bestD = Infinity;
    for (var dr = -R; dr <= R; dr++) {
      for (var dc = -R; dc <= R; dc++) {
        var c = bc + dc, r = br + dr;
        if (!inGrid(c, r)) continue;
        var i = idx(c, r);
        if (this._botBlocked[i] || this._blocked[i]) continue;
        var x = cellX(c), z = cellZ(r);
        var d = Math.sqrt((x - bx) * (x - bx) + (z - bz) * (z - bz));
        if (d >= bestD || d > R) continue;
        var dp = Math.sqrt((x - px) * (x - px) + (z - pz) * (z - pz));
        if (dp < minD || dp > maxD) continue;
        if (this._losCells(player, { x: x, z: z })) continue; // visible: not cover
        if (typeof hidden === 'function' && !hidden(x, z)) continue;
        best = { x: x, z: z };
        bestD = d;
      }
    }
    return best;
  };

  Zones.prototype.flowDir = function (x, z, out) {
    out = out || this._flowOut;
    var c = cellCol(x), r = cellRow(z);
    if (!inGrid(c, r)) { out.x = 0; out.z = 0; return out; }
    var i = idx(c, r);
    out.x = this._flowX[i];
    out.z = this._flowZ[i];
    return out;
  };

  Zones.prototype._updateNav = function (dt) {
    this._navTimer += dt;
    if (this._navTimer >= 0.25) {
      this._navTimer = 0;
      this._computeFlow();
    }
  };

  /* -------------------------------------------------------------- waves */
  Zones.prototype._beginEntry = function () {
    if (this._entryTriggered || !this._built) return;
    this._entryTriggered = true;
    this._setGateTarget(false, 0.6);
    if (this.game.audio && this.game.audio.gate) {
      try { this.game.audio.gate(); } catch (e) { /* ignore */ }
    }
    this.alive = 0;
    if (this._isBossZone(this.current)) {
      this.state = 'boss';
      this._bossDelay = 0.8;
      this._bossRetry = 0;
    } else {
      this.state = 'waves';
      this._waveIndex = -1;
      this._entryDelay = 1.0;
      this._advanceTimer = -1;
    }
  };

  Zones.prototype._startWave = function (k) {
    this._waveIndex = k;
    this._waveStart = this._time;
    this._spawnFailT = 0;
    this._advanceTimer = -1;
    var types = (this._waves[k] || []).slice();
    this._spawnQueue = types;
    this._spawnTimer = 0;
    this._waveSpawned = types.length === 0;
    this.alive = this._readAlive();
  };

  Zones.prototype._readAlive = function () {
    var ai = this.game && this.game.ai;
    if (ai && typeof ai.aliveCount === 'function') {
      var n = ai.aliveCount();
      return isFinite(n) ? Math.max(0, n | 0) : 0;
    }
    return this._aliveOwned || 0;
  };

  // Walkable cells used when a template has no 'S' spawn marks, so a wave can
  // never be stuck waiting for a spawn that does not exist.
  Zones.prototype._fallbackSpawnCells = function () {
    if (this._fallbackFor === this._template && this._fallbackSpawns) return this._fallbackSpawns;
    var out = [];
    for (var r = 1; r < GRID - 1; r++) {
      for (var c = 1; c < GRID - 1; c++) {
        var i = idx(c, r);
        if (this._blocked[i] || this._botBlocked[i]) continue;
        out.push({ col: c, row: r });
      }
    }
    this._fallbackFor = this._template;
    this._fallbackSpawns = out;
    return out;
  };

  // `relaxed` drops the view check and shrinks the distance to 3 m; the waves
  // use it after a long wait so a zone can never stall on spawn placement.
  Zones.prototype._findSpawnCell = function (relaxed) {
    var cells = this._spawnCells.length ? this._spawnCells : this._fallbackSpawnCells();
    if (!cells.length) return null;
    var p = this.game && this.game.player;
    if (!p || !p.pos) return null;
    var px = p.pos.x, pz = p.pos.z;
    var start = Math.floor(this._rand() * cells.length);
    var vx = 0, vz = 0;
    if (p.getViewDir) {
      var vd = p.getViewDir(_v3);
      vx = vd.x; vz = vd.z;
    }
    var minD2 = relaxed ? 9 : 36;
    var bots = (this.game.ai && this.game.ai.bots) || [];
    for (var n = 0; n < cells.length; n++) {
      var cell = cells[(start + n) % cells.length];
      var x = cellX(cell.col), z = cellZ(cell.row);
      var dx = x - px, dz = z - pz;
      var d2 = dx * dx + dz * dz;
      if (d2 <= minD2) continue;                  // never within 6 m (3 m relaxed)
      if (!relaxed && d2 < 16) {
        var dl = Math.sqrt(d2) || 1;
        if ((dx / dl) * vx + (dz / dl) * vz > 0.64) continue; // never within 4 m in view
      }
      var occupied = false;
      for (var b = 0; b < bots.length; b++) {
        var bot = bots[b];
        if (!bot || !bot.pos) continue;
        var bdx = bot.pos.x - x, bdz = bot.pos.z - z;
        if (bdx * bdx + bdz * bdz < 0.64) { occupied = true; break; }
      }
      if (occupied) continue;
      return { x: x, z: z };
    }
    return null;
  };

  Zones.prototype._updateWaves = function (dt) {
    if (this._waveIndex < 0) {
      this._entryDelay -= dt;
      if (this._entryDelay <= 0) this._startWave(0);
      return;
    }

    if (this._spawnQueue.length) {
      this._spawnTimer -= dt;
      if (this._spawnTimer <= 0) {
        this._spawnFailT = this._spawnFailT || 0;
        var cell = this._findSpawnCell(this._spawnFailT > 2.5);
        if (cell) {
          var ai = this.game && this.game.ai;
          var bot = ai && ai.spawn ? ai.spawn(this._spawnQueue[0], cell.x, cell.z) : null;
          if (bot) {
            bot.zone = this.current;
            bot.zoneIndex = this.current;
            this._spawnQueue.shift();
            this._aliveOwned = (this._aliveOwned || 0) + 1;
            this._spawnTimer = 0.09;
            this._spawnFailT = 0;
            if (!this._spawnQueue.length) this._waveSpawned = true;
          } else {
            this._spawnTimer = 0.22;
            this._spawnFailT += 0.22;
          }
        } else {
          this._spawnTimer = 0.25;
          this._spawnFailT += 0.25;
        }
      }
      return;
    }
    if (!this._waveSpawned) this._waveSpawned = true;

    var last = this._waveIndex >= this._waves.length - 1;
    if (last) {
      if (this.alive <= 0) this._beginClear();
      return;
    }

    if (this._advanceTimer >= 0) {
      this._advanceTimer -= dt;
      if (this._advanceTimer <= 0) {
        this._startWave(this._waveIndex + 1);
      }
      return;
    }
    if (this.alive <= 2 || this._time - this._waveStart >= 25) {
      this._advanceTimer = 0.6;
    }
  };

  Zones.prototype._updateBoss = function (dt) {
    var g = this.game;
    if (!this._bossSpawned) {
      this._bossDelay -= dt;
      if (this._bossDelay <= 0) {
        this._bossRetry -= dt;
        if (this._bossRetry <= 0) {
          var b = g.bosses;
          if (b && typeof b.spawn === 'function' && this._bossId) {
            try {
              var res = b.spawn(this._bossId, this._arenaCentre.x, this._arenaCentre.z);
              if (res || b.active || b.boss) { this._bossSpawned = true; this._bossSeen = true; }
            } catch (e) { /* retry */ }
          } else if (b && (b.active || b.boss)) {
            this._bossSpawned = true;
            this._bossSeen = true;
          }
          this._bossRetry = 0.5;
        }
      }
      return;
    }
    var bb = g.bosses;
    if (this._bossKilled) { this._beginClear(); return; }
    if (bb) {
      var boss = bb.boss;
      if (boss) {
        this._bossSeen = true;
        if (boss.dead || (typeof boss.hp === 'number' && boss.hp <= 0)) this._beginClear();
      } else if (this._bossSeen && !bb.active) {
        this._beginClear();
      }
    }
  };

  Zones.prototype._beginClear = function () {
    if (!this._built) return;
    if (this.state === 'clearing' || this.state === 'clear' || this.state === 'done') return;
    this.state = 'clearing';
    this._clearAt = this._time + 0.4;
    this.alive = 0;
    this._spawnQueue = [];
  };

  Zones.prototype._finishClear = function () {
    if (this._onClearedCalled) return;
    this._onClearedCalled = true;
    this.state = 'clear';
    this._setGateTarget(true, 1.2);
    if (this._trail) {
      this._trail.lit = true;
      this._trail.start = this._time;
      this._trail.next = 0;
      this._trail.mesh.visible = true;
      for (var i = 0; i < this._trail.count; i++) this._trail.mesh.setColorAt(i, _cOff);
      if (this._trail.mesh.instanceColor) this._trail.mesh.instanceColor.needsUpdate = true;
    }
    var g = this.game;
    if (g && typeof g.onZoneCleared === 'function') g.onZoneCleared(this.current);
  };

  Zones.prototype.onBotKilled = function (bot) {
    this._lastKillAt = this._time;
    if (this.state === 'waves') {
      this.alive = this._readAlive();
    } else if (this._aliveOwned > 0 && bot && bot.zone === this.current) {
      this._aliveOwned--;
      this.alive = Math.max(0, this.alive - 1);
    }
  };

  Zones.prototype.onBossKilled = function () {
    this._bossKilled = true;
    if (this.state === 'boss') this._beginClear();
  };

  Zones.prototype.debugKill = function () {
    if (!this._built) return;
    var g = this.game;
    this._spawnQueue = [];
    this._waveSpawned = true;
    this._bossKilled = true;
    this._aliveOwned = 0;
    if (g && g.ai && g.ai.clear) g.ai.clear();
    this.alive = 0;
    if (this.state === 'idle') this._beginEntry();
    this._beginClear();
  };

  /* -------------------------------------------------------------- exit */
  Zones.prototype.nextZone = function () {
    if (this._transitioning) return;
    this._transitioning = true;
    if (this.current + 1 < this.zoneCount) {
      this.loadZone(this.current + 1);
    } else {
      this._finishLevel();
    }
  };

  Zones.prototype._finishLevel = function () {
    this.state = 'done';
    var g = this.game;
    if (g && typeof g.clearLevel === 'function') g.clearLevel();
    else if (g && typeof g.onLevelComplete === 'function') g.onLevelComplete();
  };

  Zones.prototype._nearGate = function (p) {
    if (!p || !p.pos || !this._gate) return false;
    var gate = this._gate;
    var dx = p.pos.x - gate.center.x;
    var dz = p.pos.z - gate.center.z;
    var along = Math.abs(gate.outward.x !== 0 ? dx : dz);
    var across = Math.abs(gate.outward.x !== 0 ? dz : dx);
    return along < 1.35 && across < gate.width * 0.5 + 0.35;
  };

  Zones.prototype._checkExit = function () {
    if (this.state !== 'clear' || !this._gate || !this._gate.passable) return;
    var p = this.game && this.game.player;
    if (!p || !p.pos) return;
    var nearGate = this._nearGate(p);
    if (this._isLastZone(this.current)) {
      var hx = this._hatchPt.x, hz = this._hatchPt.z;
      var hdx = p.pos.x - hx, hdz = p.pos.z - hz;
      if (nearGate || hdx * hdx + hdz * hdz < 1.8 * 1.8) {
        if (this._transitioning) return;
        this._transitioning = true;
        this._finishLevel();
      }
    } else if (nearGate) {
      if (this._transitioning) return;
      this._transitioning = true;
      this.loadZone(this.current + 1);
    }
  };

  /* ------------------------------------------------------------- update */
  Zones.prototype.update = function (dt) {
    if (!dt || dt <= 0) return;
    if (!this._built) return;
    this._time += dt;

    this._updateGate(dt);
    this._updateTrail();
    this._updatePickups(dt);
    this._updateNav(dt);

    if (!this._playable()) return;

    if (this.state === 'idle') {
      var p = this.game && this.game.player;
      if (p && p.pos && !p.dead) {
        var dx = p.pos.x - this._entryPt.x;
        var dz = p.pos.z - this._entryPt.z;
        if (dx * dx + dz * dz < 2.2 * 2.2) this._beginEntry();
      }
      return;
    }

    if (this.state === 'waves') {
      this.alive = this._readAlive();
      this._updateWaves(dt);
    } else if (this.state === 'boss') {
      this.alive = 0;
      this._updateBoss(dt);
    } else if (this.state === 'clearing') {
      if (this._time >= this._clearAt) this._finishClear();
    } else if (this.state === 'clear') {
      this.alive = 0;
      this._checkExit();
    }
  };

  /* -------------------------------------------------------------- misc */
  Zones.prototype._disposeZone = function () {
    var group = this.worldGroup;
    for (var i = group.children.length - 1; i >= 0; i--) {
      var child = group.children[i];
      group.remove(child);
      child.traverse(function (o) {
        if (o.isMesh && o.geometry && o.geometry.dispose) o.geometry.dispose();
      });
    }
    this._staticMesh = null;
    this._gate = null;
    this._gateBox = null;
    this._hatch = null;
    this._trail = null;
    this._pickups = [];
    this._pickupGeos = {};
  };

  // Used by AI to keep lobbed jars on the arena / inside the walls.
  Zones.prototype.clampToZone = function (x, z) {
    return {
      x: clamp(x, -GRID / 2 + 0.6, GRID / 2 - 0.6),
      z: clamp(z, -GRID / 2 + 0.6, GRID / 2 - 0.6)
    };
  };

  NS.game.Zones = Zones;
})(typeof window !== 'undefined' ? window : globalThis);
