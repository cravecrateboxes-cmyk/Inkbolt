/* INKBOLT — four bosses, phases, tells, arena hazards (ai-bosses) */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var INK = 0x15121C;
  var PAPER = 0xFFFDF7;
  var TEAL = 0x12C7B6;
  var AMBER = 0xFFB21E;
  var RED = 0xF0443A;
  var WATER = 0x8ED2FF;
  var STEEL = 0x7D8796;

  var RING_CAP = 8;
  var SHELL_CAP = 8;

  var BOSS_DEFAULT = {
    skimmer: { name: 'Skimmer', level: 5, hp: 2500, gems: { core: 2, shard: 2 }, mechanic: 'hose' },
    tank: { name: 'Dumpster Tank', level: 10, hp: 4500, gems: { core: 3, shard: 3 }, mechanic: 'mortar' },
    colossus: { name: 'Cart Colossus', level: 15, hp: 7000, gems: { core: 4, shard: 4 }, mechanic: 'charge' },
    compactor: { name: 'Compactor Prime', level: 20, hp: 11000, gems: { core: 6, shard: 6 }, mechanic: 'magnet' }
  };

  var SIZE = {
    skimmer: { radius: 2.3, height: 2.2, coreY: 1.2 },
    tank: { radius: 2.8, height: 3.4, coreY: 1.55 },
    colossus: { radius: 2.6, height: 5.1, coreY: 2.1 },
    compactor: { radius: 2.7, height: 4.9, coreY: 1.7 }
  };

  var _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  var _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
  var _q1 = new THREE.Quaternion();
  var _q2 = new THREE.Quaternion();
  var _e1 = new THREE.Euler();
  var _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
  var _s1 = new THREE.Vector3(1, 1, 1);
  var _color = new THREE.Color();
  var _xAxis = new THREE.Vector3(1, 0, 0);
  var _yAxis = new THREE.Vector3(0, 1, 0);

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function len2(x, z) { return Math.sqrt(x * x + z * z); }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeIn(t) { return t * t; }

  // =====================================================================
  function Bosses(game) {
    this.game = game;
    this.boss = null;
    this.active = false;
    if (this.group) this.group.visible = false;
    this.phase = 1;
    this.hp = 0;
    this.maxHp = 0;
    this.t = 0;
    this._built = false;
    this.arena = null;
    this.magnetActive = false;
    this.coreOpen = false;
    this._expose = 0;
    this._told = 0;
    this._rings = [];
    this._shells = [];
    this._tellLamps = [];
    this._dir = 1;
    this._hazard = null;
    this._init();
  }

  Bosses.prototype._init = function () {
    if (!THREE) return;
    var scene = this.game.scene;
    if (!scene) return;
    this.group = new THREE.Group();
    this.group.name = 'BossHazards';
    scene.add(this.group);
    this._built = true;

    // hazard materials (unlit so they read over any theme)
    this.matBeam = new THREE.MeshBasicMaterial({ color: WATER, transparent: true, opacity: 0.72, depthWrite: false });
    this.matRed = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    this.matLane = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
    this.matTeal = new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.55, depthWrite: false });
    this.matSteel = new THREE.MeshBasicMaterial({ color: STEEL });
    this.matAmber = new THREE.MeshBasicMaterial({ color: AMBER });
    this.matTealLamp = new THREE.MeshBasicMaterial({ color: TEAL });
    this.matInk = new THREE.MeshBasicMaterial({ color: INK });

    // hose beams (2)
    this._beams = [];
    for (var i = 0; i < 2; i++) {
      var bm = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 0.16), this.matBeam);
      bm.visible = false;
      bm.frustumCulled = false;
      this.group.add(bm);
      this._beams.push(bm);
    }

    // landing / shock rings
    var ringGeo = new THREE.RingGeometry(0.84, 1, 30);
    ringGeo.rotateX(-Math.PI * 0.5);
    var ringMesh = new THREE.InstancedMesh(ringGeo, this.matRed, RING_CAP);
    ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ringMesh.frustumCulled = false;
    ringMesh.count = 0;
    ringMesh.name = 'BOSS_Rings';
    this.group.add(ringMesh);
    this._ringMesh = ringMesh;
    for (var r = 0; r < RING_CAP; r++) {
      this._rings.push({ active: false, x: 0, z: 0, y: 0.045, radius: 2.4, t: 0, life: 1.2 });
    }

    // mortar shells
    var shellGeo = new THREE.SphereGeometry(0.23, 8, 6);
    var shellMesh = new THREE.InstancedMesh(shellGeo, this.matInk, SHELL_CAP);
    shellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    shellMesh.frustumCulled = false;
    shellMesh.count = 0;
    shellMesh.name = 'BOSS_Shells';
    this.group.add(shellMesh);
    this._shellMesh = shellMesh;
    for (var s = 0; s < SHELL_CAP; s++) {
      this._shells.push({
        active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        target: new THREE.Vector3(), t: 0, dur: 1.2, ring: -1
      });
    }

    // charge lane
    var laneGeo = new THREE.PlaneGeometry(1, 1);
    laneGeo.rotateX(-Math.PI * 0.5);
    this._lane = new THREE.Mesh(laneGeo, this.matLane);
    this._lane.visible = false;
    this._lane.frustumCulled = false;
    this.group.add(this._lane);

    // magnet beam
    this._magnetBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.55, 1, 10, 1, true), this.matTeal);
    this._magnetBeam.visible = false;
    this._magnetBeam.frustumCulled = false;
    this.group.add(this._magnetBeam);

    // slam ring
    var slamGeo = new THREE.RingGeometry(0.9, 1, 40);
    slamGeo.rotateX(-Math.PI * 0.5);
    this._slamRing = new THREE.Mesh(slamGeo, this.matRed);
    this._slamRing.visible = false;
    this._slamRing.frustumCulled = false;
    this.group.add(this._slamRing);

    // flood plane
    this._flood = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      color: WATER, transparent: true, opacity: 0.58, depthWrite: false, side: THREE.DoubleSide
    }));
    this._flood.rotation.x = -Math.PI * 0.5;
    this._flood.visible = false;
    this.group.add(this._flood);

    // compactor pit walls
    this._walls = [];
    for (var w = 0; w < 4; w++) {
      var wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.matSteel);
      wall.visible = false;
      wall.frustumCulled = false;
      this.group.add(wall);
      this._walls.push(wall);
    }

    // tell lamps
    var lampGeo = new THREE.SphereGeometry(0.16, 8, 6);
    for (var l = 0; l < 4; l++) {
      var lamp = new THREE.Mesh(lampGeo, this.matAmber);
      lamp.visible = false;
      this.group.add(lamp);
      this._tellLamps.push(lamp);
    }

    this._hazard = null;
  };

  // ---------------------------------------------------------------- spawn
  Bosses.prototype.spawn = function (bossId, centerX, centerZ) {
    if (!this._built) return null;
    this.clear();
    var game = this.game;
    var id = bossId;
    var data = (NS.data && NS.data.BOSSES && NS.data.BOSSES[id]) ? NS.data.BOSSES[id] : null;
    var def = BOSS_DEFAULT[id] || BOSS_DEFAULT.skimmer;
    var size = SIZE[id] || SIZE.skimmer;

    var model = null;
    if (NS.assets && NS.assets.bosmodels && typeof NS.assets.bosmodels.build === 'function') {
      try { model = NS.assets.bosmodels.build(id); } catch (e) { model = null; }
    }
    var group;
    var parts = {};
    var animate = null;
    if (model && model.group) {
      group = model.group;
      parts = model.parts || {};
      animate = typeof model.animate === 'function' ? model.animate : null;
      if (!parts || !Object.keys(parts).length) {
        group.traverse(function (o) { if (o !== group && o.name) parts[o.name] = o; });
      }
    } else {
      group = new THREE.Group();
      var shell = new THREE.Mesh(new THREE.BoxGeometry(size.radius * 1.8, size.height, size.radius * 1.8),
        NS.assets && NS.assets.toon && NS.assets.toon.material ? NS.assets.toon.material(0x7D8796) : this.matSteel);
      shell.name = 'Shell';
      group.add(shell);
      parts.Shell = shell;
      var core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), this.matAmber);
      core.name = 'Core';
      core.position.set(0, size.coreY, 0.7);
      group.add(core);
      parts.Core = core;
    }
    if (game.scene) game.scene.add(group);

    var hp = (data && data.hp) || def.hp;
    // Brief 5.8: a loop is one full rotation of the four bosses (20 levels),
    // starting at level 25. Each loop adds +35% HP and one modifier. This is the
    // same count levelgen uses (bossLoopFor), so both agree on every level.
    var loop = 0;
    var levelNow = Math.max(1, game.levelIndex || 1);
    if (levelNow >= 25) loop = Math.floor((levelNow - 25) / 20) + 1;
    if (loop > 0) {
      var loopMul = Math.pow(1.35, loop);
      hp = Math.round(hp * loopMul);
    }
    var name = (data && data.name) || def.name;
    var gems = (data && data.gems) || def.gems;
    var b = {
      id: id,
      type: id,
      name: name,
      pos: new THREE.Vector3(centerX || 0, 0, centerZ || 0),
      data: data || def,
      group: group,
      parts: parts,
      model: { animate: animate },
      x: centerX || 0,
      z: centerZ || 0,
      baseY: 0,
      yaw: 0,
      radius: size.radius,
      height: size.height,
      coreY: size.coreY,
      hp: hp,
      maxHp: hp,
      phase: 1,
      state: 'enter',
      stateT: 0,
      tellT: 0,
      tellTotal: 0,
      attackKind: null,
      cool: 1.4,
      coreOpen: false,
      flash: 0,
      cycle: 0,
      stacks: [],
      stackDead: false,
      sweepT: 0,
      sweepDur: 1.8,
      sweepTick: 0,
      mortarLeft: 0,
      mortarT: 0,
      chargeDir: new THREE.Vector3(0, 0, 1),
      chargeT: 0,
      chargeHit: false,
      chargeQueue: 0,
      slamT: 0,
      slamR: 0,
      slamHit: false,
      magnetT: 0,
      magnetPoint: new THREE.Vector3(),
      floodOn: false,
      vulnT: 0,
      dying: false,
      dead: false,
      deathHooks: false,
      flashImmune: 0,
      clankT: 0,
      sparkT: 0,
      addTimer: 0,
      smokeT: 0,
      tiltMortar: 0,
      laneAxis: 'z',
      laneSign: 1,
      gems: gems,
      loop: loop
    };

    if (!id) b.id = 'skimmer';
    if (game.player && game.player.pos) {
      b.yaw = Math.atan2(game.player.pos.x - b.x, game.player.pos.z - b.z);
    }
    b.group.position.set(b.x, 0, b.z);
    b.pos.set(b.x, 0, b.z);
    group.rotation.y = b.yaw;
    group.updateMatrixWorld(true);
    this._baseRots = {};
    this._capturePartRots(parts);
    this._computeArena(b.x, b.z);
    this._arenaFull = { minX: this.arena.minX, maxX: this.arena.maxX, minZ: this.arena.minZ, maxZ: this.arena.maxZ,
      cx: this.arena.cx, cz: this.arena.cz, w: this.arena.w, d: this.arena.d };

    if (id === 'tank') this._initStacks(b, parts, group);
    if (id === 'compactor') this._hideWalls();

    this.boss = b;
    this.active = true;
    if (this.group) this.group.visible = true;
    this.phase = 1;
    this.hp = hp;
    this.maxHp = hp;
    this.coreOpen = false;
    this._expose = 0;
    this.magnetActive = false;
    this.t = 0;

    if (game.zones) {
      game.zones.bossActive = true;
      if (game.zones.startZoneInfo) game.zones.startZoneInfo.bossId = b.id;
    }
    this._puff(_v1.set(b.x, 1.4, b.z), 10, 0x2B2A33);
    return b;
  };

  Bosses.prototype._capturePartRots = function (parts) {
    this._baseRots = this._baseRots || {};
    for (var k in parts) {
      if (!Object.prototype.hasOwnProperty.call(parts, k)) continue;
      var p = parts[k];
      if (p && p.rotation) this._baseRots[k] = { x: p.rotation.x, y: p.rotation.y, z: p.rotation.z };
    }
  };

  Bosses.prototype._initStacks = function (b, parts, group) {
    var offsets = [[-1.25, 1.75, -0.4], [1.25, 1.75, -0.4], [0, 2.0, -1.35]];
    for (var i = 0; i < 3; i++) {
      var part = parts['Stack' + i] || null;
      var fallback = null;
      if (!part) {
        fallback = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 1.5, 8), this.matInk);
        fallback.name = 'StackFallback' + i;
        fallback.position.set(offsets[i][0], offsets[i][1], offsets[i][2]);
        group.add(fallback);
        part = fallback;
      }
      var stackHp = (b.data && b.data.stackHp) || 400;
      b.stacks.push({ hp: stackHp, maxHp: stackHp, alive: true, part: part, fallback: fallback, index: i });
    }
  };

  Bosses.prototype._resetStacks = function () {
    var b = this.boss;
    if (!b) return;
    for (var i = 0; i < b.stacks.length; i++) {
      var st = b.stacks[i];
      st.hp = st.maxHp;
      st.alive = true;
      if (st.part) st.part.visible = true;
    }
    b.stackDead = false;
  };

  Bosses.prototype._computeArena = function (cx, cz) {
    var z = this.game.zones;
    var half = 14;
    if (z) {
      var ab = z.arenaBounds;
      if (ab && ab.maxX !== undefined && ab.maxZ !== undefined) {
        this.arena = { minX: ab.minX, maxX: ab.maxX, minZ: ab.minZ, maxZ: ab.maxZ, cx: cx, cz: cz };
        this.arena.w = ab.maxX - ab.minX;
        this.arena.d = ab.maxZ - ab.minZ;
        return;
      }
      if (z.startZoneInfo) {
        var s = z.startZoneInfo.size;
        var w = s && typeof s === 'object' ? (s.w || s.width) : s;
        var d = s && typeof s === 'object' ? (s.d || s.depth || s.h) : s;
        if (w) half = Math.min(14, w * 0.5 - 1);
        if (d) half = Math.min(half, d * 0.5 - 1);
      }
    }
    this.arena = {
      minX: cx - half, maxX: cx + half,
      minZ: cz - half, maxZ: cz + half,
      cx: cx, cz: cz, w: half * 2, d: half * 2
    };
  };

  // ---------------------------------------------------------------- helpers
  Bosses.prototype._puff = function (point, count, hex) {
    var fx = this.game.fx;
    if (fx && typeof fx.puff === 'function') {
      try { fx.puff(point, count, hex === undefined ? INK : hex); } catch (e) { /* ignore */ }
    }
  };

  Bosses.prototype._word = function (text, point) {
    var fx = this.game.fx;
    if (fx && typeof fx.word === 'function') {
      try { fx.word(text, point); } catch (e) { /* ignore */ }
    }
  };

  Bosses.prototype._shake = function (deg) {
    var fx = this.game.fx;
    if (fx && typeof fx.shake === 'function') {
      try { fx.shake(deg); return; } catch (e) { /* ignore */ }
    }
    if (typeof this.game.shake === 'function') this.game.shake(deg);
  };

  Bosses.prototype._hitStop = function (ms) {
    if (typeof this.game.hitStop === 'function') this.game.hitStop(ms);
  };

  Bosses.prototype._audio = function (method, arg) {
    var a = this.game.audio;
    if (a && typeof a[method] === 'function') {
      try { a[method](arg); } catch (e) { /* ignore */ }
    }
  };

  Bosses.prototype._player = function () { return this.game.player; };

  Bosses.prototype._rand = function () {
    var r = this.game.rng;
    return typeof r === 'function' ? r() : Math.random();
  };

  Bosses.prototype._part = function (name) {
    var b = this.boss;
    return b && b.parts ? (b.parts[name] || null) : null;
  };

  Bosses.prototype._partWorld = function (name, out) {
    var part = this._part(name);
    if (part) {
      part.getWorldPosition(out);
      return true;
    }
    var b = this.boss;
    if (!b) return out.set(0, 0, 0);
    out.set(b.x, b.coreY, b.z);
    return false;
  };

  Bosses.prototype._hurtPlayer = function (amount, point, source) {
    var p = this.game.player;
    if (!p || !p.alive || !p.damage) return;
    var w = this.game.weapons;
    if (w && typeof w.absorbIncoming === 'function') {
      try {
        if (w.absorbIncoming(amount, { source: source, point: point, boss: this.boss })) return;
      } catch (e) { /* ignore */ }
    }
    try { p.damage(amount, { source: source, point: point, boss: this.boss }); } catch (e) { /* ignore */ }
  };

  Bosses.prototype._dmgMul = function () {
    var level = Math.max(1, this.game.levelIndex || (this.boss ? this.boss.data.level : 1));
    return Math.min(3, 1 + 0.04 * (level - 1));
  };

  Bosses.prototype._inArena = function (x, z, margin) {
    var a = this.arena;
    if (!a) return true;
    var m = margin === undefined ? 0.5 : margin;
    return x >= a.minX + m && x <= a.maxX - m && z >= a.minZ + m && z <= a.maxZ - m;
  };

  Bosses.prototype._clampArena = function (v, margin) {
    var a = this.arena;
    if (!a) return v;
    var m = margin === undefined ? 0.6 : margin;
    v.x = clamp(v.x, a.minX + m, a.maxX - m);
    v.z = clamp(v.z, a.minZ + m, a.maxZ - m);
    return v;
  };

  // ---------------------------------------------------------------- damage
  Bosses.prototype.damage = function (amount, opts) {
    var b = this.boss;
    if (!this.active || !b || b.dying) return 0;
    if (b.state === 'phase' || b.state === 'enter') return 0;
    opts = opts || {};
    var dmg = Math.max(0, amount || 0);
    if (dmg <= 0) return 0;

    // exhaust stacks are separate targets (tank)
    if (opts.stack !== undefined && opts.stack !== null) {
      var st = b.stacks[opts.stack];
      if (!st || !st.alive) return 0;
      st.hp -= dmg;
      this._puff(opts.point || _v1.set(b.x, 2.2, b.z), 3, 0x2B2A33);
      this._audio('hit', 'metal');
      if (st.hp <= 0) {
        st.hp = 0;
        st.alive = false;
        if (st.part) st.part.visible = false;
        this._puff(_v1.set(b.x, 2.4, b.z), 10, INK);
        this._shake(1.2);
        this._audio('hit', 'stackbreak');
      }
      var any = false;
      for (var i = 0; i < b.stacks.length; i++) if (b.stacks[i].alive) any = true;
      if (!any && !b.stackDead) this._tankOpen();
      return dmg;
    }

    var mul = (b.data && b.data.shellMul) || 0.25; // closed shell
    if (b.coreOpen && opts.core) {
      var weapon = opts.weaponId || opts.weapon;
      var coreMul = (b.data && b.data.coreMul) || 1.5;
      var sniperMul = (b.data && b.data.sniperCoreMul) || 2.5;
      if (weapon === 'needle') mul = sniperMul;
      else if (weapon === 'longtom') mul = Math.max(coreMul, 2.0);
      else mul = coreMul;
    }
    if (opts.preScaled) mul = 1;
    dmg *= mul;
    b.hp -= dmg;
    b.flash = 0.06;
    if (opts.point) this._puff(opts.point, opts.core ? 3 : 2, opts.core ? AMBER : INK);
    if (opts.core) this._audio('hit', 'core');

    if (b.hp <= 0) {
      b.hp = 0;
      this._die();
      return dmg;
    }
    if (b.phase === 1 && b.hp <= b.maxHp * 0.66) this._phaseUp();
    else if (b.phase === 2 && b.hp <= b.maxHp * 0.33) this._phaseUp();
    return dmg;
  };

  Bosses.prototype._phaseUp = function () {
    var b = this.boss;
    if (!b || b.dying) return;
    b.phase = Math.min(3, b.phase + 1);
    b.state = 'phase';
    b.stateT = 0;
    b.coreOpen = false;
    b.tiltMortar = 0;
    this.phase = b.phase;
    this.coreOpen = false;
    this._releaseAttacks();
    this._hitStop(35);
    this._shake(2.4);
    this._word('KA-CHUNK', _v1.set(b.x, b.coreY, b.z));
    this._puff(_v1.set(b.x, b.coreY, b.z), 22, PAPER);
    if (this.game.fx && typeof this.game.fx.explosion === 'function') {
      try { this.game.fx.explosion(_v1.set(b.x, b.coreY, b.z), 2.2); } catch (e) { /* ignore */ }
    }
    if (this.game.fx && typeof this.game.fx.deathPuff === 'function') {
      try { this.game.fx.deathPuff(_v1.set(b.x, b.coreY, b.z), 2.0); } catch (e) { /* ignore */ }
    }
    this._audio('hit', 'phase');
    if (b.id === 'tank') this._resetStacks();
    if (b.id === 'compactor') this._shrinkArena((b.data && b.data.wallsInward) || 4);
    if (b.id === 'skimmer' && b.phase >= 3) this._startFlood();
  };

  Bosses.prototype._die = function () {
    var b = this.boss;
    if (!b || b.dying) return;
    b.dying = true;
    b.dead = true;
    b.state = 'dying';
    b.stateT = 0;
    b.coreOpen = true;
    this.coreOpen = true;
    this.magnetActive = false;
    this._releaseAttacks();
    // A compacted pit must open back up: the exit gate sits on the original
    // arena edge, so a shrunken pit would leave it unreachable after the kill.
    this._restoreArena();
    this._puff(_v1.set(b.x, b.coreY, b.z), 30, INK);
    if (this.game.fx && typeof this.game.fx.explosion === 'function') {
      try { this.game.fx.explosion(_v1.set(b.x, b.coreY, b.z), 4.5); } catch (e) { /* ignore */ }
    }
    if (this.game.fx && typeof this.game.fx.deathPuff === 'function') {
      try { this.game.fx.deathPuff(_v1.set(b.x, b.coreY, b.z), 3.2); } catch (e) { /* ignore */ }
    }
    this._shake(3.2);
    this._hitStop(40);
    this._word('KA-CHUNK', _v1.set(b.x, b.coreY, b.z));
    this._audio('explosion');
    if (this.game.audio && typeof this.game.audio.death === 'function') {
      try { this.game.audio.death(b.id, _v1.set(b.x, b.coreY, b.z)); } catch (e) { /* ignore */ }
    }
  };

  Bosses.prototype._deathHooks = function () {
    var b = this.boss;
    if (!b || b.deathHooks) return;
    b.deathHooks = true;
    var game = this.game;
    if (typeof game.onBossKilled === 'function') {
      try { game.onBossKilled(b); }
      catch (e) { this._openArenaGate(); }
    } else {
      if (typeof game.addGems === 'function') {
        var total = 0;
        var g = b.gems || {};
        total = (g.core || 0) * 25 + (g.shard || 0) * 5;
        if (total) { try { game.addGems(total); } catch (e) { /* ignore */ } }
      }
      this._openArenaGate();
    }
    if (this.game.zones) {
      this.game.zones.bossActive = false;
      this.game.zones.bossDefeated = true;
    }
  };

  Bosses.prototype._openArenaGate = function () {
    var z = this.game.zones;
    if (!z) return;
    if (typeof z.onBossKilled === 'function') { try { z.onBossKilled(this.boss); return; } catch (e) { /* ignore */ } }
    if (typeof z.openBossGate === 'function') { try { z.openBossGate(); return; } catch (e) { /* ignore */ } }
    if (typeof z.openArenaGate === 'function') { try { z.openArenaGate(); return; } catch (e) { /* ignore */ } }
    if (typeof z.openGate === 'function') { try { z.openGate(); return; } catch (e) { /* ignore */ } }
    if (typeof z.arenaCleared === 'function') { try { z.arenaCleared(); return; } catch (e) { /* ignore */ } }
    if (typeof z.forceOpenGate === 'function') { try { z.forceOpenGate(); return; } catch (e) { /* ignore */ } }
    // Last-resort flags for zone implementations without a gate method.
    z.gateOpen = true;
    z.arenaClear = true;
    z.bossCleared = true;
  };

  // ---------------------------------------------------------------- update
  Bosses.prototype.update = function (dt) {
    var b = this.boss;
    if (!this.active || !b) return;
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    this.t += dt;
    b.stateT += dt;
    b.flash = Math.max(0, b.flash - dt);
    if (b.flashImmune > 0) b.flashImmune = Math.max(0, b.flashImmune - dt);

    var p = this.game.player;

    // group transform: boss owns floor placement, yaw and bob.
    var bob = b.id === 'skimmer' ? Math.sin(this.t * 2.4) * 0.12 : Math.sin(this.t * 1.6) * 0.035;
    var rise = 0;
    if (b.state === 'tell' && b.attackKind === 'slam') {
      rise = easeOut(clamp(b.stateT / (b.tellTotal || 0.8), 0, 1)) * 1.0;
    }
    b.group.position.set(b.x, b.baseY + bob + rise, b.z);
    b.pos.set(b.x, b.baseY + bob + rise, b.z);
    if (b.state !== 'attack' || b.attackKind !== 'charge') {
      if (p && p.pos) {
        var want = Math.atan2(p.pos.x - b.x, p.pos.z - b.z);
        var d = ((want - b.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (d < -Math.PI) d += Math.PI * 2;
        b.yaw += d * Math.min(1, dt * 2.6);
      }
    }
    b.group.rotation.y = b.yaw;
    b.group.rotation.z = 0;
    if (b.dying) {
      var k = clamp(b.stateT / 1.6, 0, 1);
      b.group.rotation.z = k * 0.6;
      b.group.position.y = b.baseY + bob - k * 0.45;
    }
    b.group.updateMatrixWorld(true);

    this._expose += ((b.coreOpen ? 1 : 0) - this._expose) * Math.min(1, dt * 5);
    if (b.model && typeof b.model.animate === 'function') {
      try { b.model.animate(this.t, b.phase, this._expose); } catch (e) { /* model is optional */ }
    }
    this._applyTellTilt(b, dt);

    if (b.state === 'enter') {
      if (b.stateT >= 1.3) { b.state = 'idle'; b.stateT = 0; b.cool = 1.4; }
    } else if (b.state === 'idle') {
      b.cool -= dt;
      if (p && p.alive && b.cool <= 0) this._beginTell();
    } else if (b.state === 'tell') {
      if (b.id === 'skimmer' && b.attackKind === 'sweep' && b.stateT < 0.05) this._audio('hit', 'hiss');
      if (b.id === 'colossus' && b.attackKind === 'charge' && b.stateT < 0.05) this._audio('hit', 'screech');
      if (b.id === 'compactor' && b.attackKind === 'magnet' && b.stateT < 0.05) this._audio('hit', 'hum');
      if (b.id === 'tank' && b.attackKind === 'mortar') {
        b.clankT -= dt;
        if (b.clankT <= 0) {
          b.clankT = 0.26;
          this._audio('hit', 'clank');
          this._partWorld('Mortar', _v1);
          this._puff(_v1, 2, AMBER);
        }
      }
      if (b.id === 'colossus' && b.attackKind === 'charge') {
        b.sparkT -= dt;
        if (b.sparkT <= 0) {
          b.sparkT = 0.14;
          this._puff(_v1.set(b.x, 0.12, b.z), 2, 0x2B2A33);
        }
      }
      if (b.stateT >= (b.tellTotal || 0.9)) this._startAttack();
    } else if (b.state === 'attack') {
      this._updateAttack(dt);
    } else if (b.state === 'vulnerable') {
      b.vulnT -= dt;
      if (b.vulnT <= 0) {
        b.coreOpen = false;
        this.coreOpen = false;
        b.state = 'idle';
        b.stateT = 0;
        b.cool = 1.3 - b.phase * 0.15;
        if (b.id === 'tank' && b.phase >= 3) this._resetStacks();
      }
    } else if (b.state === 'phase') {
      if (b.stateT >= 1.2) { b.state = 'idle'; b.stateT = 0; b.cool = 1.2; }
    } else if (b.state === 'stagger') {
      if (b.stateT >= 1.0) { b.state = 'idle'; b.stateT = 0; b.cool = 1.0; }
    } else if (b.state === 'dying') {
      if (!b.deathHooks && b.stateT >= 1.0) this._deathHooks();
      if (b.stateT >= 2.4) {
        this.active = false;
        if (b.group && b.group.parent) b.group.parent.remove(b.group);
        this._hideHazards();
      }
    }

    this._updateStacks(dt);
    this._updateRings(dt);
    this._updateShells(dt);
    this._updateLamps(dt);
    this._updateWalls(dt);
    this._updateAdds(dt);
    this._updatePlayerInteraction(dt);

    // copy public state for HUD
    this.phase = b.phase;
    this.hp = b.hp;
    this.maxHp = b.maxHp;
    this.coreOpen = b.coreOpen;
  };

  Bosses.prototype._applyTellTilt = function (b, dt) {
    var mortar = this._part('Mortar');
    var target = 0;
    if (b.id === 'tank' && (b.state === 'tell' || b.state === 'attack') && b.attackKind === 'mortar') target = -0.55;
    b.tiltMortar += (target - b.tiltMortar) * Math.min(1, dt * 8);
    if (mortar && this._baseRots && this._baseRots.Mortar && Math.abs(b.tiltMortar) > 0.002) {
      // add the tell tilt on top of the base pose; animate owns idle motion otherwise
      mortar.rotation.x = this._baseRots.Mortar.x + b.tiltMortar;
    }
  };

  Bosses.prototype._releaseAttacks = function () {
    this.magnetActive = false;
    this._magnetBeam.visible = false;
    this._lane.visible = false;
    this._slamRing.visible = false;
    for (var i = 0; i < this._beams.length; i++) this._beams[i].visible = false;
  };

  Bosses.prototype._beginTell = function () {
    var b = this.boss;
    if (!b) return;
    b.state = 'tell';
    b.stateT = 0;
    b.cycle++;
    this._releaseAttacks();

    if (b.id === 'skimmer') {
      b.attackKind = 'sweep';
      b.tellTotal = (b.data && b.data.sweepTell) || 1.0;
      b.sweepTick = 0;
    } else if (b.id === 'tank') {
      b.attackKind = 'mortar';
      b.tellTotal = 0.9;
      b.clankT = 0.3;
      b.mortarLeft = (b.data && b.data.shellsMin) || 3;
      b.mortarT = 0;
    } else if (b.id === 'colossus') {
      b.attackKind = 'charge';
      b.tellTotal = (b.data && b.data.chargeTell) || 1.1;
      b.sparkT = 0;
      b.chargeQueue = b.phase >= 3 ? 1 : 0;
      this._prepareCharge(b);
    } else {
      if (b.phase >= 3) b.attackKind = (b.cycle % 2 === 1) ? 'magnet' : 'slam';
      else b.attackKind = (b.cycle % 2 === 1) ? 'magnet' : 'slam';
      b.tellTotal = b.attackKind === 'magnet' ? ((b.data && b.data.pullTell) || 1.0) : ((b.data && b.data.slamTell) || 0.8);
      if (b.attackKind === 'slam') {
        this._slamRing.visible = false;
      }
    }
    if (b.loop > 0) b.tellTotal *= Math.max(0.6, 1 - 0.1 * b.loop);
    b.tiltMortar = b.id === 'tank' ? -0.1 : 0;
    this._audio('hit', 'bossTell');
  };

  Bosses.prototype._startAttack = function () {
    var b = this.boss;
    if (!b) return;
    b.state = 'attack';
    b.stateT = 0;
    b.tellT = 0;
    var p = this.game.player;

    if (b.attackKind === 'sweep') {
      b.sweepT = 0;
      b.sweepDur = b.phase >= 2 ? 2.1 : 1.8;
      b.sweepTicks = [0, 0];
    } else if (b.attackKind === 'mortar') {
      b.mortarT = 0;
      b.mortarLeft = 3 + (b.phase >= 2 ? 1 : 0) + (b.phase >= 3 ? 1 : 0);
    } else if (b.attackKind === 'charge') {
      // Keep the direction telegraphed by the lane; the player dodges the line.
      b.chargeT = 0;
      b.chargeHit = false;
      b.yaw = Math.atan2(b.chargeDir.x, b.chargeDir.z);
    } else if (b.attackKind === 'magnet') {
      b.magnetT = 0;
      this.magnetActive = true;
    } else if (b.attackKind === 'slam') {
      b.slamT = 0;
      b.slamR = 0.6;
      b.slamHit = false;
      this._slamRing.visible = true;
      this._shake(1.0);
    }
  };

  Bosses.prototype._updateAttack = function (dt) {
    var b = this.boss;
    if (!b) return;
    var p = this.game.player;
    var alive = !!(p && p.alive);

    if (b.attackKind === 'sweep') {
      this._updateSweep(b, dt, p);
      b.sweepT += dt;
      if (b.sweepT >= b.sweepDur) {
        this._releaseAttacks();
        this._beginVulnerable((b.data && b.data.vulnerabilityTime) || 3.0);
      }
      return;
    }

    if (b.attackKind === 'mortar') {
      b.mortarT -= dt;
      if (b.mortarLeft > 0 && b.mortarT <= 0) {
        this._spawnShell(b);
        b.mortarLeft--;
        b.mortarT = 0.22;
      }
      if (b.mortarLeft <= 0 && b.stateT > 1.0) {
        b.state = 'idle';
        b.stateT = 0;
        b.cool = 1.4 - b.phase * 0.12;
      }
      return;
    }

    if (b.attackKind === 'charge') {
      b.chargeT += dt;
      var speed = (b.data && b.data.chargeSpeed) || (9.5 + b.phase * 0.8);
      var step = speed * dt;
      var nx = b.x + b.chargeDir.x * step;
      var nz = b.z + b.chargeDir.z * step;
      var margin = 1.0;
      var a = this.arena;
      var blocked = a && (nx < a.minX + margin || nx > a.maxX - margin || nz < a.minZ + margin || nz > a.maxZ - margin);
      if (blocked) {
        this._stunColossus();
        return;
      }
      b.x = nx; b.z = nz;
      if (!b.chargeHit && alive) {
        var dx = p.pos.x - b.x, dz = p.pos.z - b.z;
        if (len2(dx, dz) < 2.4) {
          this._hurtPlayer(30 * this._dmgMul(), _v1.set(b.x, 1.2, b.z), b.name);
          b.chargeHit = true;
          this._shake(1.8);
          this._puff(_v1.set(p.pos.x, 1, p.pos.z), 6, INK);
        }
      }
      // wheel sparks on the ground
      if (this._rand() < 0.4) this._puff(_v1.set(b.x, 0.2, b.z), 2, 0x2B2A33);
      if (b.chargeT >= 1.55) {
        if (b.phase >= 3 && b.chargeQueue > 0) {
          b.chargeQueue--;
          b.state = 'tell';
          b.stateT = 0;
          b.tellTotal = 0.5;
          b.attackKind = 'charge';
          this._prepareCharge(b);
          return;
        }
        b.state = 'idle';
        b.stateT = 0;
        b.cool = 1.1;
      }
      return;
    }

    if (b.attackKind === 'magnet') {
      b.magnetT += dt;
      this._updateMagnet(b, dt, p);
      if (b.magnetT >= ((b.data && b.data.pullTime) || 2.5)) {
        this.magnetActive = false;
        this._magnetBeam.visible = false;
        b.state = 'idle';
        b.stateT = 0;
        b.cool = 0.9;
      }
      return;
    }

    if (b.attackKind === 'slam') {
      b.slamT += dt;
      var maxR = Math.min((b.data && b.data.slamRingRadius) || 9.0, Math.max(5.0, this.arena.w * 0.5 - 1.0));
      var k = clamp(b.slamT / 0.55, 0, 1);
      b.slamR = 0.6 + (maxR - 0.6) * easeOut(k);
      this._slamRing.visible = true;
      _v1.set(b.x, 0.06, b.z);
      this._slamRing.position.copy(_v1);
      this._slamRing.scale.set(b.slamR, 1, b.slamR);
      if (alive && !b.slamHit) {
        var pd = len2(p.pos.x - b.x, p.pos.z - b.z);
        if (Math.abs(pd - b.slamR) < 1.0) {
          if (p.grounded && p.pos.y < 0.35) {
            this._hurtPlayer(35 * this._dmgMul(), _v1.set(b.x, 0.1, b.z), b.name);
            b.slamHit = true;
            this._shake(2.2);
          } else {
            // jumped it: paper-white puff under the feet
            this._puff(_v1.set(p.pos.x, 0.05, p.pos.z), 4, PAPER);
          }
        }
      }
      if (b.slamT >= 0.62) {
        this._slamRing.visible = false;
        this._beginVulnerable((b.data && b.data.vulnerabilityTime) || 3.0);
      }
      return;
    }

    b.state = 'idle';
    b.stateT = 0;
  };

  Bosses.prototype._updateSweep = function (b, dt, p) {
    var local = this._part('Nozzle0');
    var origin = _v1.set(b.x, 0.56, b.z);
    if (local) local.getWorldPosition(origin);
    origin.y = 0.56;

    var k = clamp(b.sweepT / b.sweepDur, 0, 1);
    var baseAngle = b.yaw - 1.55 + k * 3.1;
    var beams = b.phase >= 2 ? 2 : 1;
    for (var i = 0; i < beams; i++) {
      var ang = baseAngle + i * Math.PI;
      var dx = Math.sin(ang), dz = Math.cos(ang);
      var len = 22;
      // keep the jet inside the arena walls
      if (this.arena) {
        var aa = this.arena;
        var lx = 99, lz = 99;
        if (dx > 1e-4) lx = (aa.maxX - b.x) / dx;
        else if (dx < -1e-4) lx = (aa.minX - b.x) / dx;
        if (dz > 1e-4) lz = (aa.maxZ - b.z) / dz;
        else if (dz < -1e-4) lz = (aa.minZ - b.z) / dz;
        len = Math.max(1.5, Math.min(len, Math.min(lx, lz)));
      }
      var beam = this._beams[i];
      beam.visible = true;
      _v2.set(dx, 0, dz);
      _q1.setFromUnitVectors(_xAxis, _v2);
      beam.quaternion.copy(_q1);
      _v3.set(b.x + dx * len * 0.5, 0.56, b.z + dz * len * 0.5);
      beam.position.copy(_v3);
      beam.scale.set(len, 0.5, 0.5);

      if (!p || !p.alive) continue;
      // line distance in XZ
      var px = p.pos.x - b.x, pz = p.pos.z - b.z;
      var t = px * dx + pz * dz;
      if (t < 0.5 || t > len) continue;
      var perp = Math.abs(px * dz - pz * dx);
      if (perp > 0.55) continue;
      // knee-height jet: jump it or stand behind cover
      if (!p.grounded || p.pos.y > 0.3) continue;
      if (this.game.world && this.game.world.raycast) {
        _v4.set(b.x, 0.58, b.z);
        _v5.set(p.pos.x, 0.55, p.pos.z);
        _v2.copy(_v5).sub(_v4);
        var dl = _v2.length();
        if (dl > 0.2) {
          _v2.multiplyScalar(1 / dl);
          var cover = this.game.world.raycast(_v4, _v2, dl - 0.2);
          if (cover) continue;
        }
      }
      if (!b.sweepTicks) b.sweepTicks = [0, 0];
      if (b.sweepTicks[i] <= 0) {
        this._hurtPlayer(18 * this._dmgMul(), _v1.set(p.pos.x, 0.5, p.pos.z), b.name);
        b.sweepTicks[i] = 0.55;
        this._shake(0.9);
        this._puff(_v1.set(p.pos.x, 0.45, p.pos.z), 5, WATER);
      }
    }
    if (b.sweepTicks) {
      b.sweepTicks[0] = Math.max(0, b.sweepTicks[0] - dt);
      b.sweepTicks[1] = Math.max(0, b.sweepTicks[1] - dt);
    }
  };

  Bosses.prototype._beginVulnerable = function (time) {
    var b = this.boss;
    if (!b || b.dying) return;
    if (b.loop > 0) time = Math.max(2.0, time - 0.5 * b.loop);
    b.state = 'vulnerable';
    b.stateT = 0;
    b.coreOpen = true;
    b.vulnT = time;
    this.coreOpen = true;
    this._releaseAttacks();
    this._puff(_v1.set(b.x, b.coreY, b.z), 12, AMBER);
    this._audio('hit', 'coreOpen');
  };

  Bosses.prototype._stunColossus = function () {
    var b = this.boss;
    if (!b || b.dying) return;
    b.coreOpen = true;
    b.state = 'vulnerable';
    b.stateT = 0;
    b.vulnT = (b.data && b.data.stunTime) || 4.0;
    this.coreOpen = true;
    this._releaseAttacks();
    this._puff(_v1.set(b.x, 1.2, b.z), 20, 0x2B2A33);
    this._shake(2.6);
    this._hitStop(35);
    this._audio('hit', 'clang');
  };

  Bosses.prototype._prepareCharge = function (b) {
    var p = this.game.player;
    var dx = p && p.pos ? p.pos.x - b.x : 0;
    var dz = p && p.pos ? p.pos.z - b.z : 1;
    if (Math.abs(dx) > Math.abs(dz)) {
      b.laneAxis = 'x';
      b.chargeDir.set(dx >= 0 ? 1 : -1, 0, 0);
    } else {
      b.laneAxis = 'z';
      b.chargeDir.set(0, 0, dz >= 0 ? 1 : -1);
    }
    b.yaw = Math.atan2(b.chargeDir.x, b.chargeDir.z);
    // lane from boss to the arena edge it will hit
    var a = this.arena;
    var len;
    var mx, mz, sx, sz;
    if (b.laneAxis === 'x') {
      len = b.chargeDir.x > 0 ? (a.maxX - b.x - 1) : (b.x - a.minX - 1);
      mx = b.x + b.chargeDir.x * len * 0.5;
      mz = b.z;
      this._lane.scale.set(Math.max(0.1, len), 1.1, 1);
      sx = mx; sz = mz;
    } else {
      len = b.chargeDir.z > 0 ? (a.maxZ - b.z - 1) : (b.z - a.minZ - 1);
      mx = b.x;
      mz = b.z + b.chargeDir.z * len * 0.5;
      this._lane.scale.set(1.1, Math.max(0.1, len), 1);
      sx = mx; sz = mz;
    }
    // PlaneGeometry was rotated -90deg around X; local Y maps to world Z.
    this._lane.rotation.set(0, 0, 0);
    this._lane.position.set(sx, 0.045, sz);
    this._lane.visible = true;
    this._puff(_v1.set(b.x, 0.1, b.z), 3, 0x2B2A33);
  };

  // ---------------------------------------------------------------- tank
  Bosses.prototype._tankOpen = function () {
    var b = this.boss;
    if (!b) return;
    b.stackDead = true;
    b.coreOpen = true;
    b.state = 'vulnerable';
    b.stateT = 0;
    b.vulnT = (b.data && b.data.lidOpenTime) || 5.0;
    this.coreOpen = true;
    this._releaseAttacks();
    this._puff(_v1.set(b.x, b.coreY, b.z), 18, PAPER);
    this._shake(1.8);
    this._audio('hit', 'lid');
    // crawlers scramble out of the open lid
    var ai = this.game.ai;
    var adds = (b.data && b.data.adds) || ['crawler', 'crawler', 'crawler', 'crawler'];
    if (b.loop > 0) adds = adds.concat(['crawler', 'crawler']);
    if (ai && typeof ai.spawn === 'function') {
      for (var i = 0; i < adds.length; i++) {
        var a = (Math.PI * 2 * i) / adds.length + 0.4;
        var x = b.x + Math.cos(a) * 2.6;
        var z = b.z + Math.sin(a) * 2.6;
        ai.spawn(adds[i], x, z);
      }
    }
  };

  Bosses.prototype._spawnShell = function (b) {
    var sh = null;
    for (var i = 0; i < SHELL_CAP; i++) {
      if (!this._shells[i].active) { sh = this._shells[i]; break; }
    }
    if (!sh) return;
    var p = this.game.player;
    var a = this.arena;
    var tx, tz;
    if (p && p.pos) {
      tx = p.pos.x + (this._rand() - 0.5) * 6.5;
      tz = p.pos.z + (this._rand() - 0.5) * 6.5;
    } else {
      tx = b.x; tz = b.z - 6;
    }
    tx = clamp(tx, a.minX + 1.2, a.maxX - 1.2);
    tz = clamp(tz, a.minZ + 1.2, a.maxZ - 1.2);
    var ty = 0;
    if (this.game.world && this.game.world.groundAt) ty = this.game.world.groundAt(tx, tz, 6) || 0;
    var origin = _v1.set(b.x, b.coreY + 0.8, b.z);
    var muzzle = this._part('Mortar');
    if (muzzle) muzzle.getWorldPosition(origin);
    var dur = (b.data && b.data.shellWarning) || 1.2;
    var g = 16;
    sh.active = true;
    sh.t = 0;
    sh.dur = dur;
    sh.pos.copy(origin);
    sh.target.set(tx, ty, tz);
    sh.vel.set((tx - origin.x) / dur, (ty - origin.y) / dur + 0.5 * g * dur, (tz - origin.z) / dur);
    sh.g = g;
    sh.ring = this._showRing(tx, tz, ty, (b.data && b.data.shellRadius) || 3.0, dur);
    this._puff(origin, 4, AMBER);
    this._audio('shot', 'mortar');
  };

  Bosses.prototype._updateShells = function (dt) {
    var count = 0;
    var b = this.boss;
    for (var i = 0; i < SHELL_CAP; i++) {
      var s = this._shells[i];
      if (!s.active) continue;
      s.t += dt;
      s.vel.y -= s.g * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.t >= s.dur) {
        s.active = false;
        var p = this.game.player;
        if (p && p.pos && p.alive) {
          var dx = p.pos.x - s.target.x, dz = p.pos.z - s.target.z;
          var d = len2(dx, dz);
          if (d < (b.data && b.data.shellRadius || 3.0)) this._hurtPlayer(((b.data && b.data.shellDamage) || 30) * this._dmgMul() * (1 - d / ((b.data && b.data.shellRadius) || 3.0)), s.target, b ? b.name : 'Mortar');
        }
        if (this.game.fx && typeof this.game.fx.explosion === 'function') {
          try { this.game.fx.explosion(s.target, (b.data && b.data.shellRadius) || 3.0); } catch (e) { /* ignore */ }
        }
        this._puff(s.target, 10, INK);
        this._shake(1.2);
        if (s.ring >= 0) this._rings[s.ring].active = false;
        continue;
      }
      _e1.set(s.t * 6, s.t * 8, 0, 'YXZ');
      _q1.setFromEuler(_e1);
      _m1.compose(s.pos, _q1, _s1);
      this._shellMesh.setMatrixAt(count++, _m1);
    }
    this._shellMesh.count = count;
    this._shellMesh.visible = count > 0;
    if (this._shellMesh.instanceMatrix) this._shellMesh.instanceMatrix.needsUpdate = true;
  };

  // ---------------------------------------------------------------- compactor
  Bosses.prototype._updateMagnet = function (b, dt, p) {
    var coil = this._part('Magnet') || this._part('Coil');
    var origin = _v2.set(b.x, b.coreY, b.z);
    if (coil) coil.getWorldPosition(origin);
    b.magnetPoint.copy(origin);
    this._magnetBeam.visible = true;
    if (!p || !p.pos) return;
    var target = _v3.set(p.pos.x, p.pos.y + 1.1, p.pos.z);
    var dx = target.x - origin.x, dy = target.y - origin.y, dz = target.z - origin.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    _v4.set(dx / len, dy / len, dz / len);
    _q1.setFromUnitVectors(_yAxis, _v4);
    this._magnetBeam.quaternion.copy(_q1);
    this._magnetBeam.position.set((origin.x + target.x) * 0.5, (origin.y + target.y) * 0.5, (origin.z + target.z) * 0.5);
    this._magnetBeam.scale.set(1, len, 1);

    if (!p.alive) return;
    var ddx = b.x - p.pos.x, ddz = b.z - p.pos.z;
    var dist = len2(ddx, ddz);
    if (dist > 2.4) {
      var pull = ((b.data && b.data.pullSpeed) || 4.0) * dt;
      p.pos.x += (ddx / dist) * Math.min(pull, dist - 2.4);
      p.pos.z += (ddz / dist) * Math.min(pull, dist - 2.4);
      if (this.game.world && this.game.world.solveCircle) this.game.world.solveCircle(p.pos, 0.35);
      if (this._rand() < 0.3) this._puff(_v1.set(p.pos.x + (this._rand() - 0.5), 0.1, p.pos.z + (this._rand() - 0.5)), 2, TEAL);
    }
    // grenades and rockets are caught by the magnet; weapons can query this.
    this.magnetActive = true;
  };

  Bosses.prototype.attractProjectile = function (point) {
    if (!this.magnetActive || !this.boss) return false;
    var dx = point.x - this.boss.magnetPoint.x;
    var dy = point.y - this.boss.magnetPoint.y;
    var dz = point.z - this.boss.magnetPoint.z;
    return (dx * dx + dy * dy + dz * dz) < 6.25; // 2.5 m
  };

  Bosses.prototype._shrinkArena = function (metres) {
    var a = this.arena;
    if (!a) return;
    var d = metres * 0.5;
    a.minX += d; a.maxX -= d; a.minZ += d; a.maxZ -= d;
    a.w = a.maxX - a.minX;
    a.d = a.maxZ - a.minZ;
    this._placeWalls();
    var p = this.game.player;
    if (p && p.pos) {
      p.pos.x = clamp(p.pos.x, a.minX + 0.4, a.maxX - 0.4);
      p.pos.z = clamp(p.pos.z, a.minZ + 0.4, a.maxZ - 0.4);
    }
    this._shake(1.2);
  };

  Bosses.prototype._placeWalls = function () {
    var a = this.arena;
    if (!a) return;
    var heights = 3.0, thick = 0.5;
    var w = this._walls;
    var positions = [
      { x: a.cx, z: a.minZ, sx: a.w, sz: thick },
      { x: a.cx, z: a.maxZ, sx: a.w, sz: thick },
      { x: a.minX, z: a.cz, sx: thick, sz: a.d },
      { x: a.maxX, z: a.cz, sx: thick, sz: a.d }
    ];
    for (var i = 0; i < 4; i++) {
      var m = w[i];
      m.visible = true;
      m.position.set(positions[i].x, heights * 0.5, positions[i].z);
      m.scale.set(positions[i].sx, heights, positions[i].sz);
    }
  };

  Bosses.prototype._hideWalls = function () {
    if (!this._walls) return;
    for (var i = 0; i < this._walls.length; i++) this._walls[i].visible = false;
  };

  Bosses.prototype._restoreArena = function () {
    var full = this._arenaFull;
    if (!full || !this.arena) return;
    this.arena.minX = full.minX; this.arena.maxX = full.maxX;
    this.arena.minZ = full.minZ; this.arena.maxZ = full.maxZ;
    this.arena.w = full.w; this.arena.d = full.d;
    this._hideWalls();
  };

  Bosses.prototype._updateWalls = function (dt) {
    var b = this.boss;
    if (b && b.id === 'compactor' && !b.dead) {
      // keep the player inside the closing pit even without fresh world boxes
      var p = this.game.player;
      if (p && p.pos) {
        var a = this.arena;
        if (p.pos.x < a.minX + 0.4) p.pos.x = a.minX + 0.4;
        if (p.pos.x > a.maxX - 0.4) p.pos.x = a.maxX - 0.4;
        if (p.pos.z < a.minZ + 0.4) p.pos.z = a.minZ + 0.4;
        if (p.pos.z > a.maxZ - 0.4) p.pos.z = a.maxZ - 0.4;
      }
    }
  };

  // ---------------------------------------------------------------- skimmer
  Bosses.prototype._startFlood = function () {
    var b = this.boss;
    if (!b) return;
    b.floodOn = true;
    var a = this.arena;
    this._flood.visible = true;
    this._flood.position.set(b.x, 0.035, a.maxZ - a.d * 0.28);
    this._flood.scale.set(a.w * 0.85, a.d * 0.45, 1);
    this._puff(_v1.set(b.x, 0.1, a.maxZ - 2), 14, WATER);
  };

  // ---------------------------------------------------------------- rings / lamps
  Bosses.prototype._showRing = function (x, z, y, radius, life) {
    var ring = null, idx = -1;
    for (var i = 0; i < this._rings.length; i++) {
      if (!this._rings[i].active) { ring = this._rings[i]; idx = i; break; }
    }
    if (!ring) return -1;
    ring.active = true;
    ring.x = x; ring.z = z; ring.y = (y || 0) + 0.05;
    ring.radius = radius || 2.6;
    ring.t = 0;
    ring.life = life || 1.2;
    return idx;
  };

  Bosses.prototype._updateRings = function (dt) {
    var count = 0;
    for (var i = 0; i < this._rings.length; i++) {
      var r = this._rings[i];
      if (!r.active) continue;
      r.t += dt;
      if (r.t >= r.life) { r.active = false; continue; }
      var pulse = 1 + Math.sin(r.t * 12) * 0.06;
      var s = r.radius * pulse;
      _m1.makeScale(s, 1, s);
      _m1.setPosition(r.x, r.y, r.z);
      this._ringMesh.setMatrixAt(count++, _m1);
    }
    this._ringMesh.count = count;
    this._ringMesh.visible = count > 0;
    if (this._ringMesh.instanceMatrix) this._ringMesh.instanceMatrix.needsUpdate = true;
  };

  Bosses.prototype._updateLamps = function (dt) {
    var b = this.boss;
    var any = false;
    if (!b) return;
    var tell = b.state === 'tell';
    var names = null;
    if (b.id === 'skimmer') names = ['Nozzle0', 'Nozzle1'];
    else if (b.id === 'tank') names = ['Mortar', 'Stack0'];
    else if (b.id === 'colossus') names = ['WheelL', 'WheelR'];
    else names = ['Coil', 'Magnet'];
    var pulse = 1.0 + Math.sin(this.t * 20) * 0.5;
    var used = 0;
    for (var i = 0; i < this._tellLamps.length; i++) {
      var lamp = this._tellLamps[i];
      if (!tell || used >= names.length) { lamp.visible = false; continue; }
      var part = this._part(names[used]);
      if (part) {
        part.getWorldPosition(_v1);
        lamp.position.copy(_v1);
      } else {
        lamp.position.set(b.x + (used - 0.5) * 1.2, b.coreY + 0.4, b.z + 0.5);
      }
      lamp.visible = true;
      lamp.scale.set(pulse, pulse, pulse);
      used++;
      any = true;
    }
    if (any && this._rand() < 0.15) this._puff(_v1, 2, AMBER);
  };

  // ---------------------------------------------------------------- adds / player
  Bosses.prototype._updateStacks = function (dt) {
    var b = this.boss;
    if (!b || b.id !== 'tank') return;
    b.smokeT -= dt;
    if (b.smokeT <= 0) {
      b.smokeT = 0.9;
      for (var i = 0; i < b.stacks.length; i++) {
        var st = b.stacks[i];
        if (!st.alive || !st.part) continue;
        st.part.getWorldPosition(_v1);
        this._puff(_v1, 2, 0x2B2A33);
      }
      if (b.coreOpen) this._puff(_v1.set(b.x, b.coreY, b.z), 2, PAPER);
    }
  };

  Bosses.prototype._updateAdds = function (dt) {
    var b = this.boss;
    if (!b || b.id !== 'colossus' || b.phase < 2 || b.dying) return;
    b.addTimer -= dt;
    if (b.addTimer > 0) return;
    b.addTimer = (b.data && b.data.bombEvery) || 5.5;
    var ai = this.game.ai;
    if (!ai || typeof ai.spawn !== 'function') return;
    if (typeof ai.aliveCount === 'function' && ai.aliveCount() > 18) return;
    var drops = (b.data && b.data.bombsPerDrop) || 2;
    for (var k = 0; k < drops; k++) {
      var basket = this._part('Basket');
      var x = b.x + (this._rand() - 0.5) * 2, z = b.z + (this._rand() - 0.5) * 2;
      if (basket) { basket.getWorldPosition(_v1); x = _v1.x; z = _v1.z; }
      ai.spawn('bomber', x, z);
    }
    this._puff(_v1.set(b.x, 1, b.z), 4, 0x15121C);
  };

  Bosses.prototype._updatePlayerInteraction = function (dt) {
    var b = this.boss;
    var p = this.game.player;
    if (!b || !p || !p.pos) return;
    // flood slow for the skimmer's phase 3 deep end
    if (b.floodOn && this._flood.visible) {
      var dx = p.pos.x - this._flood.position.x;
      var dz = p.pos.z - this._flood.position.z;
      var inside = Math.abs(dx) < this._flood.scale.x * 0.5 && Math.abs(dz) < this._flood.scale.y * 0.5;
      if (inside !== this._inWater) {
        this._inWater = inside;
        if (typeof p.setSpeedMul === 'function') {
          try { p.setSpeedMul(inside ? 0.6 : 1.0); } catch (e) { /* ignore */ }
        }
      }
      if (inside && this._rand() < 0.25) {
        this._puff(_v1.set(p.pos.x, 0.06, p.pos.z), 2, WATER);
      }
    }
    // solid boss body pushes the player out
    var dx2 = p.pos.x - b.x, dz2 = p.pos.z - b.z;
    var d2 = len2(dx2, dz2);
    var minD = b.radius + 0.45;
    if (d2 < minD && d2 > 0.001) {
      p.pos.x = b.x + (dx2 / d2) * minD;
      p.pos.z = b.z + (dz2 / d2) * minD;
      if (this.game.world && this.game.world.solveCircle) this.game.world.solveCircle(p.pos, 0.35);
    }
  };

  // Pop Flash: bosses stagger for 1 s, then are immune for 20 s (brief 5.3).
  Bosses.prototype.blind = function (center, radius) {
    var b = this.boss;
    if (!this.active || !b || b.dying) return false;
    if (b.flashImmune > 0 || b.state === 'stagger' || b.state === 'phase' || b.state === 'enter') return false;
    if (!center) return false;
    var rad = radius || 10;
    var dx = b.x - center.x, dz = b.z - center.z;
    var d = len2(dx, dz);
    if (d > rad + b.radius) return false;
    if (this.game.world && this.game.world.raycast && d > 0.25) {
      _v1.set(center.x, center.y + 0.4, center.z);
      _v2.set(b.x, b.baseY + 1.2, b.z);
      _v3.copy(_v2).sub(_v1);
      var dl = _v3.length();
      _v3.multiplyScalar(1 / (dl || 1));
      var blocked = this.game.world.raycast(_v1, _v3, dl - 0.3);
      if (blocked) return false;
    }
    b.flashImmune = 20.0;
    b.state = 'stagger';
    b.stateT = 0;
    b.coreOpen = false;
    b.tiltMortar = 0;
    this.coreOpen = false;
    this._releaseAttacks();
    this._puff(_v1.set(b.x, b.coreY, b.z), 14, PAPER);
    this._shake(1.4);
    this._audio('flash');
    return true;
  };

  // ---------------------------------------------------------------- queries
  Bosses.prototype.raycast = function (origin, dir, maxDist) {
    var b = this.boss;
    if (!this.active || !b || b.dying) return null;
    var max = maxDist === undefined ? 100 : maxDist;
    var best = null;
    var bestStack = null;

    // exhaust stacks first (tank)
    if (b.id === 'tank' && !b.stackDead) {
      for (var s = 0; s < b.stacks.length; s++) {
        var st = b.stacks[s];
        if (!st.alive || !st.part) continue;
        st.part.getWorldPosition(_v2);
        _v2.y += 0.85;
        var cr = 0.55;
        var ox = origin.x - _v2.x, oy = origin.y - _v2.y, oz = origin.z - _v2.z;
        var bb = ox * dir.x + oy * dir.y + oz * dir.z;
        var cc = ox * ox + oy * oy + oz * oz - cr * cr;
        var dd = bb * bb - cc;
        if (dd >= 0) {
          var t = -bb - Math.sqrt(dd);
          if (t > 0.02 && t < max) {
            max = t;
            bestStack = {
              boss: b, dist: t, point: _v1.set(origin.x + dir.x * t, origin.y + dir.y * t, origin.z + dir.z * t).clone(),
              core: false, stack: s, stackIndex: s
            };
          }
        }
      }
    }

    // body cylinder (bosses read as a broad upright mass, not a capsule)
    var r = b.radius * 0.82;
    var y0 = b.baseY + 0.3;
    var y1 = b.baseY + b.height - 0.2;
    var ox2 = origin.x - b.x, oz2 = origin.z - b.z;
    var a = dir.x * dir.x + dir.z * dir.z;
    if (a > 1e-8) {
      var bq = 2 * (ox2 * dir.x + oz2 * dir.z);
      var cq = ox2 * ox2 + oz2 * oz2 - r * r;
      var disc = bq * bq - 4 * a * cq;
      if (disc >= 0) {
        var sq = Math.sqrt(disc);
        var t0 = (-bq - sq) / (2 * a);
        var t1 = (-bq + sq) / (2 * a);
        var tt = t0 > 0.02 ? t0 : t1;
        if (tt > 0.02 && tt < max) {
          var yy = origin.y + dir.y * tt;
          if (yy >= y0 && yy <= y1) {
            max = tt;
            best = {
              boss: b, dist: tt, point: _v1.set(origin.x + dir.x * tt, yy, origin.z + dir.z * tt).clone(),
              core: false, stack: null
            };
          }
        }
      }
    }

    // Exposed core: a ray through it wins over the shell, but a nearer exhaust
    // stack stays the target. The core sits inside the body on purpose.
    if (b.coreOpen) {
      var corePoint;
      if (this._part('Core')) { this._partWorld('Core', _v2); corePoint = _v2; }
      else {
        _v2.set(0, b.coreY, 0.6).applyAxisAngle(_yAxis, b.yaw);
        _v2.x += b.x; _v2.y += b.baseY; _v2.z += b.z;
        corePoint = _v2;
      }
      var cr2 = 0.55;
      var cox = origin.x - corePoint.x, coy = origin.y - corePoint.y, coz = origin.z - corePoint.z;
      var b2 = cox * dir.x + coy * dir.y + coz * dir.z;
      var c2 = cox * cox + coy * coy + coz * coz - cr2 * cr2;
      var d2 = b2 * b2 - c2;
      if (d2 >= 0) {
        var t2 = -b2 - Math.sqrt(d2);
        var limit = maxDist === undefined ? 100 : maxDist;
        if (t2 > 0.02 && t2 < limit && !(best && best.stack !== null && best.stack !== undefined && best.dist < t2)) {
          best = {
            boss: b, dist: t2, point: _v1.set(origin.x + dir.x * t2, origin.y + dir.y * t2, origin.z + dir.z * t2).clone(),
            core: true, stack: null
          };
        }
      }
    }
    if (bestStack) return bestStack;
    return best;
  };

  Bosses.prototype.spheres = function (center, radius, cb) {
    var b = this.boss;
    if (!this.active || !b || b.dying || typeof cb !== 'function') return;
    var r = b.radius * 0.82;
    var y0 = b.baseY + 0.3, y1 = b.baseY + b.height - 0.2;
    if (y1 < y0) y1 = y0;
    var y = clamp(center.y, y0, y1);
    var dx = center.x - b.x, dy = center.y - y, dz = center.z - b.z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
    if (d <= radius) cb(b, d);
  };

  // ---------------------------------------------------------------- teardown
  Bosses.prototype.forcePhase = function (n) {
    var b = this.boss;
    if (!b) return;
    n = clamp(Math.round(n || 1), 1, 3);
    b.phase = n;
    this.phase = n;
    b.hp = Math.max(1, Math.round(b.maxHp * (n === 1 ? 1 : (n === 2 ? 0.66 : 0.33))));
    b.coreOpen = false;
    b.state = n === 1 ? 'idle' : 'phase';
    b.stateT = 0;
    this.coreOpen = false;
    this._expose = 0;
    this._releaseAttacks();
    if (b.id === 'tank') this._resetStacks();
    if (b.id === 'compactor') for (var i = 1; i < n; i++) this._shrinkArena((b.data && b.data.wallsInward) || 4);
    if (b.id === 'skimmer' && n >= 3) this._startFlood();
    if (n > 1) {
      this._hitStop(35);
      this._word('KA-CHUNK', _v1.set(b.x, b.coreY, b.z));
      this._shake(1.8);
    }
    this.hp = b.hp;
  };

  Bosses.prototype._hideHazards = function () {
    this._releaseAttacks();
    if (this._slamRing) this._slamRing.visible = false;
    if (this._flood) this._flood.visible = false;
    if (this._ringMesh) this._ringMesh.visible = false;
    if (this._shellMesh) this._shellMesh.visible = false;
    if (this._tellLamps) {
      for (var l = 0; l < this._tellLamps.length; l++) this._tellLamps[l].visible = false;
    }
    this._hideWalls();
    this.magnetActive = false;
  };

  Bosses.prototype.clear = function () {
    if (this.boss) {
      if (this.boss.group && this.boss.group.parent) this.boss.group.parent.remove(this.boss.group);
    }
    this._hideHazards();
    if (this._inWater) {
      this._inWater = false;
      var p = this.game.player;
      if (p && typeof p.setSpeedMul === 'function') { try { p.setSpeedMul(1.0); } catch (e) { /* ignore */ } }
    }
    if (this._ringMesh) this._ringMesh.count = 0;
    if (this._shellMesh) this._shellMesh.count = 0;
    for (var i = 0; i < this._rings.length; i++) this._rings[i].active = false;
    for (var j = 0; j < this._shells.length; j++) this._shells[j].active = false;
    this.boss = null;
    this.active = false;
    if (this.group) this.group.visible = false;
    this.phase = 1;
    this.hp = 0;
    this.maxHp = 0;
    this.coreOpen = false;
    this._expose = 0;
    this.magnetActive = false;
    this.arena = null;
    this._inWater = false;
    if (this.game.zones) this.game.zones.bossActive = false;
  };

  NS.game.Bosses = Bosses;
})(typeof window !== 'undefined' ? window : globalThis);
