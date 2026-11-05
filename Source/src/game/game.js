/* INKBOLT — game state machine, level flow, saves, gems, bench (integrator-owned) */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var GEM_CAP = { chip: 120, shard: 80, core: 40 };
  var GEM_COLOR = { chip: 0x12c7b6, shard: 0xff7fb0, core: 0xffc23a };

  function noop() {}

  /* ---------------------------------------------------------------- gems */
  function GemSystem(game) {
    this.game = game;
    this.list = [];
    this.meshes = { chip: null, shard: null, core: null };
    this.counts = { chip: 0, shard: 0, core: 0 };
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3(1, 1, 1);
    this._p = new THREE.Vector3();
    this._e = new THREE.Euler();
    this.max = GEM_CAP.chip + GEM_CAP.shard + GEM_CAP.core;
    this._built = false;
  }

  GemSystem.prototype.build = function () {
    if (this._built) return;
    var toon = NS.assets && NS.assets.toon;
    var common = NS.assets && NS.assets.common;
    if (!toon || !common) return;
    var mat = toon.worldMaterial();
    var types = ['chip', 'shard', 'core'];
    for (var i = 0; i < types.length; i++) {
      var t = types[i];
      var geom = null;
      try { geom = common.gem(t); } catch (e) { geom = null; }
      if (!geom || !geom.isBufferGeometry) {
        geom = new THREE.OctahedronGeometry(t === 'chip' ? 0.16 : t === 'shard' ? 0.22 : 0.3, 0);
        var colors = new Float32Array(geom.attributes.position.count * 3);
        var c = new THREE.Color(GEM_COLOR[t]);
        for (var v = 0; v < colors.length; v += 3) { colors[v] = c.r; colors[v + 1] = c.g; colors[v + 2] = c.b; }
        geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      var mesh = new THREE.InstancedMesh(geom, mat, GEM_CAP[t]);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.game.render.worldGroup.add(mesh);
      this.meshes[t] = mesh;
      this.counts[t] = 0;
    }
    this._built = true;
  };

  GemSystem.prototype.clear = function () {
    this.list.length = 0;
    var types = ['chip', 'shard', 'core'];
    for (var i = 0; i < types.length; i++) {
      this.counts[types[i]] = 0;
      if (this.meshes[types[i]]) this.meshes[types[i]].count = 0;
    }
  };

  // Level clear: every loose gem is banked, as the zone-clear vacuum would do.
  GemSystem.prototype.collectAll = function () {
    var list = this.list.slice();
    this.list.length = 0;
    var total = 0;
    for (var i = 0; i < list.length; i++) total += list[i].value || 0;
    if (total > 0) this.game.addGems(total);
  };

  GemSystem.prototype.spawnValue = function (value, x, y, z, pop) {
    var rest = value;
    var types = [];
    while (rest >= 25 && types.length < 8) { types.push('core'); rest -= 25; }
    while (rest >= 5 && types.length < 12) { types.push('shard'); rest -= 5; }
    while (rest > 0 && types.length < 16) { types.push('chip'); rest -= 1; }
    if (!types.length) types.push('chip');
    for (var i = 0; i < types.length; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = pop === false ? 0 : 1.6 + Math.random() * 2.2;
      this.list.push({
        type: types[i],
        x: x, y: y + 0.35, z: z,
        vx: Math.cos(a) * sp, vy: 3 + Math.random() * 2.2, vz: Math.sin(a) * sp,
        t: Math.random() * 6.28, target: false, value: types[i] === 'core' ? 25 : types[i] === 'shard' ? 5 : 1
      });
    }
  };

  GemSystem.prototype.update = function (dt) {
    if (!this._built) this.build();
    var p = this.game.player;
    if (!p) return;
    var magnet = 2.5 * (1 + 0.5 * (this.game.upgrades.magnet || 0));
    var px = p.pos.x, py = p.pos.y + 1.1, pz = p.pos.z;
    for (var i = this.list.length - 1; i >= 0; i--) {
      var g = this.list[i];
      g.t += dt;
      var dx = px - g.x, dy = py - g.y, dz = pz - g.z;
      var d2 = dx * dx + dy * dy + dz * dz;
      if (this.game._vacuum || d2 < magnet * magnet) g.target = true;
      if (g.target) {
        var d = Math.sqrt(d2) + 1e-5;
        var sp = 14;
        g.x += (dx / d) * sp * dt;
        g.y += (dy / d) * sp * dt;
        g.z += (dz / d) * sp * dt;
        if (d < 0.7) {
          this.list.splice(i, 1);
          this.game.addGems(g.value);
          if (this.game.audio) this.game.audio.gem();
          continue;
        }
      } else {
        g.vy -= 12 * dt;
        g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
        var floor = this.game.world.groundAt(g.x, g.z, g.y + 0.2) + 0.2;
        if (g.y < floor) { g.y = floor; g.vy = -g.vy * 0.42; if (Math.abs(g.vy) < 0.5) g.vy = 0; }
        if (g.y <= floor + 0.001) { g.vx *= 0.9; g.vz *= 0.9; }
      }
    }
    this._render();
  };

  GemSystem.prototype._render = function () {
    var counts = { chip: 0, shard: 0, core: 0 };
    for (var i = 0; i < this.list.length; i++) {
      var g = this.list[i];
      var mesh = this.meshes[g.type];
      if (!mesh) continue;
      var n = counts[g.type];
      if (n >= mesh.instanceMatrix.count) continue;
      var bob = Math.sin(g.t * 2.6) * 0.05;
      this._p.set(g.x, g.y + 0.16 + bob, g.z);
      this._e.set(0, g.t * 1.6, 0);
      this._q.setFromEuler(this._e);
      this._s.setScalar(g.type === 'core' ? 1.1 : 1);
      this._m.compose(this._p, this._q, this._s);
      mesh.setMatrixAt(n, this._m);
      counts[g.type] = n + 1;
    }
    var types = ['chip', 'shard', 'core'];
    for (var t = 0; t < types.length; t++) {
      var m = this.meshes[types[t]];
      if (!m) continue;
      m.count = counts[types[t]];
      if (m.count) m.instanceMatrix.needsUpdate = true;
    }
  };

  /* ---------------------------------------------------------------- game */
  function Game(opts) {
    opts = opts || {};
    this.canvas = opts.canvas || document.getElementById('view');
    this.state = 'boot';
    this.time = 0;
    this.dt = 0;
    this.frame = 0;
    this.freeze = 0;
    this.levelIndex = 1;
    this.gems = 0;
    this.upgrades = {};
    this.loadout = {};
    this.stats = { kills: 0, deaths: 0, cores: 0, shots: 0, hits: 0, heads: 0, time: 0 };
    this.settings = null;
    this.retries = 3;
    this.lastFrame = 0;
    this._vacuum = false;
    this._titleT = 0;
    this._introT = 0;
    this._deadT = 0;
    this._shake = 0;
    this._shakeSeed = Math.random() * 100;
    this._gemFlash = 0;
    this.slotId = 1;
    this.flash = 0;
    this.stats.elapsed = 0;
  }

  Game.prototype.boot = function () {
    var self = this;
    this.settings = NS.core && NS.core.saves ? NS.core.saves.settings() : {
      sfx: true, mouseSens: 1.0, touchSens: 1.0, fov: 85, invertY: false,
      graphics: 'auto', shake: true, headBob: true, reduceFlash: false
    };

    this.render = new NS.game.Render(this.canvas);
    this.renderer = this.render.renderer;
    this.scene = this.render.scene;
    this.camera = this.render.camera;
    this.vmScene = this.render.vmScene;
    this.vmCamera = this.render.vmCamera;
    this.tier = this.render.tierName;

    this.world = new NS.game.World();
    this.audio = new NS.game.Audio();
    this.audio.settings = this.settings;

    this.platform = new NS.game.Platform();
    this.platform.init();

    this.fx = new NS.game.FX(this);
    this.gemsys = new GemSystem(this);
    this.gemsys.build();

    this.input = new NS.game.Input(this.canvas);
    this.player = new NS.game.Player(this);
    this.zones = new NS.game.Zones(this);
    this.ai = new NS.game.AI(this);
    this.bosses = new NS.game.Bosses(this);
    this.weapons = new NS.game.Weapons(this);
    this.hud = new NS.ui.HUD(this);
    this.menus = new NS.ui.Menus(this);
    this.hud.mount();
    this.menus.mount();
    this.input.attach();
    this.applySettings();

    NS.game.instance = this;
    this._installTestHooks();

    // default loadout so the title viewmodel works before any save is loaded
    this.loadout = { pistol: 'pip', smg: 'buzz', rifle: 'rivet', sniper: 'needle', rocket: 'cancannon', melee: 'katana', grenade: 'frag' };
    this.weapons.buildLoadout(this.loadout);
    this.buildTitle();

    this.state = 'title';
    this.menus.open('title', { slots: this.slots() });
    this.platform.loaded();

    this.lastFrame = performance.now();
    var tick = function (now) { self.tick(now); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };

  Game.prototype.applySettings = function () {
    var s = this.settings;
    if (!s) return;
    if (this.render) {
      this.render.setFov(s.fov || 85);
      if (s.graphics === 'high' || s.graphics === 'low') {
        this.render.guardOk = false;
        this.render.applyTier(s.graphics === 'low' ? 'low' : 'high');
      } else {
        this.render.guardOk = true;
        this.render.applyTier(this.render.defaultTier);
      }
      this.render.tierName = this.render.tierName;
      this.tier = this.render.tierName;
    }
    if (this.audio) this.audio.mute(!s.sfx);
    this._applyPlayerSettings();
  };

  Game.prototype._applyPlayerSettings = function () {
    if (this.player) {
      this.player.headBob = this.settings.headBob !== false;
      this.player.mouseSens = this.settings.mouseSens || 1;
      this.player.touchSens = this.settings.touchSens || 1;
      this.player.invertY = !!this.settings.invertY;
    }
    if (this.fx && this.fx.setShakeEnabled) this.fx.setShakeEnabled(this.settings.shake !== false);
  };

  Game.prototype.setSetting = function (key, value) {
    this.settings[key] = value;
    NS.core.saves.saveSettings(this.settings);
    this.applySettings();
    if (this.menus && this.menus.refreshSettings) this.menus.refreshSettings(this.settings);
  };

  /* -------------------------------------------------------------- title */
  Game.prototype.buildTitle = function () {
    var self = this;
    this.world.clear();
    this.ai.clear();
    this.zones.clear();
    this.gemsys.clear();
    if (this.bosses) this.bosses.clear();
    if (this.fx && this.fx.clear) this.fx.clear();

    var theme = (NS.data.THEMES && (NS.data.THEMES.toytown || NS.data.THEMES.carpark)) || null;
    if (theme) {
      this.render.setSky(theme.sky || 0x8ed2ff, 0x8ed2ff);
      this.render.setFog(theme.fog || 0xfff1d6);
    }
    this.player.speedMul = 1;
    this.player.pos.set(0, 0, 2.5);
    this.player.vel.set(0, 0, 0);
    this.player.yaw = 0;
    this.player.pitch = -0.02;
    this.player.health = 100;
    this.player.applyCamera();
    this.render.setFov(52);
    this._titleBots = [];
    this.camera.position.set(0, 1.62, 2.6);

    var group = new THREE.Group();
    group.name = 'titleWorld';
    var mat = NS.assets.toon.worldMaterial();
    var kit = NS.assets.kits;
    var Geom = NS.assets.geom;

    // ground
    var groundGeom = Geom.boxGeom(80, 0.3, 80, theme ? theme.palette.ground : 0xf6d57a, 0);
    groundGeom.translate(0, -0.15, -12);
    group.add(new THREE.Mesh(groundGeom, mat));
    // lot paint
    for (var i = -3; i <= 3; i++) {
      var line = Geom.boxGeom(0.35, 0.02, 8, 0xfffdf7, 0);
      line.translate(i * 3.2, 0.02, -9);
      group.add(new THREE.Mesh(line, mat));
    }

    var addPiece = function (kind, x, z, w, h, d, ry, scale) {
      var g = null;
      try { g = kit.piece(theme.id, kind, { w: w, h: h, d: d }); } catch (e) { g = null; }
      if (!g) g = Geom.boxGeom(w, h, d, theme ? theme.palette.accent : 0xff8a3d, 1);
      var m = new THREE.Mesh(g, mat);
      m.position.set(x, 0, z);
      if (ry) m.rotation.y = ry;
      group.add(m);
      return m;
    };

    addPiece('watertank', -18, -30, 7, 15, 7, 0.3);
    addPiece('billboard', 15, -22, 8, 7, 0.6, -0.5);
    addPiece('billboard', -14, -16, 6, 5, 0.5, 0.9);
    addPiece('fence', 9, -5, 7, 1.3, 0.25, 0);
    addPiece('fence', -9, -5, 7, 1.3, 0.25, 0);
    addPiece('cratebox', 4.3, -6.5, 1.4, 1.4, 1.4, 0.2);
    addPiece('cratebox', 5.9, -7.2, 1.1, 1.1, 1.1, -0.3);
    addPiece('barrel', -4.6, -7, 0.9, 1.2, 0.9, 0);
    addPiece('bench', 13, -6, 2.2, 0.9, 0.9, 0.4);

    // robots facing the camera
    var cast = [
      { id: 'crawler', x: -2.4, z: -5.6, s: 1.15 },
      { id: 'gunner', x: 0.3, z: -6.6, s: 1.2 },
      { id: 'bruiser', x: 3.0, z: -6.9, s: 1.3 },
      { id: 'bomber', x: 5.4, z: -5.3, s: 1.15 },
      { id: 'drone', x: 7.1, z: -6.3, s: 1.1 }
    ];
    for (var c = 0; c < cast.length; c++) {
      var castDef = cast[c];
      var bg = null;
      try {
        if (NS.assets.bots.group) bg = NS.assets.bots.group(castDef.id);
      } catch (e) { bg = null; }
      if (!bg) {
        var built = null;
        try { built = NS.assets.bots.build(castDef.id); } catch (e2) { built = null; }
        if (!built) continue;
        bg = new THREE.Group();
        for (var pi = 0; pi < built.parts.length; pi++) {
          var part = built.parts[pi];
          var mesh = new THREE.Mesh(part.geometry, mat);
          if (part.pivot) {
            var holder = new THREE.Group();
            holder.position.copy(part.pivot);
            holder.add(mesh);
            bg.add(holder);
          } else {
            bg.add(mesh);
          }
        }
      }
      bg.position.set(castDef.x, castDef.id === 'drone' ? 0.9 : 0, castDef.z);
      bg.scale.setScalar(castDef.s);
      bg.userData.bob = Math.random() * 6.28;
      bg.userData.type = castDef.id;
      bg.userData.baseY = bg.position.y;
      group.add(bg);
      this._titleBots.push(bg);
    }
    this.titleGroup = group;
    this.render.worldGroup.add(group);

    if (this.weapons && this.weapons.show) this.weapons.show();
    this.weapons.equip(0);
  };

  /* --------------------------------------------------------- level flow */
  Game.prototype.slots = function () {
    var list = NS.core.saves.list();
    for (var i = 0; i < list.length; i++) {
      var lvl = list[i].level || 1;
      var def = NS.data.LEVELS[lvl - 1];
      var themeId = def ? def.theme : null;
      if (!themeId) {
        try { themeId = NS.core.levelgen.generate(lvl, list[i].seed || 1).theme; } catch (e) { themeId = 'toytown'; }
      }
      list[i].themeName = NS.data.THEMES[themeId] ? NS.data.THEMES[themeId].name : 'The Trail';
      list[i].agoText = NS.core.saves.ago(list[i].saved);
    }
    return list;
  };

  Game.prototype.newGame = function (slotId) {
    slotId = slotId || this._freeSlot();
    var slot = NS.core.saves.loadSlot(slotId) || NS.core.saves.newSlot(slotId);
    slot.level = 1; slot.highest = 0; slot.gems = 0; slot.upgrades = {};
    slot.loadout = { pistol: 'pip', smg: 'buzz', rifle: 'rivet', sniper: 'needle', rocket: 'cancannon', melee: 'katana', grenade: 'frag' };
    slot.stats = { kills: 0, deaths: 0, time: 0, coreHits: 0 };
    slot.seed = Math.floor(Math.random() * 1e9);
    NS.core.saves.writeSlot(slot);
    this.slotId = slot.id;
    this.loadFromSlot(slot);
    this.startLevel(1);
  };

  Game.prototype._freeSlot = function () {
    var list = NS.core.saves.list();
    for (var i = 1; i <= 3; i++) {
      var found = false;
      for (var j = 0; j < list.length; j++) if (list[j].id === i) found = true;
      if (!found) return i;
    }
    return 1;
  };

  Game.prototype.continueSlot = function (id) {
    var slot = NS.core.saves.loadSlot(id);
    if (!slot) { this.newGame(); return; }
    this.slotId = id;
    this.loadFromSlot(slot);
    this.startLevel(Math.max(1, slot.level || 1));
  };

  Game.prototype.loadFromSlot = function (slot) {
    this.save = slot;
    this.gems = slot.gems || 0;
    this.upgrades = slot.upgrades || {};
    this.loadout = slot.loadout || this.loadout;
    this.stats = { kills: 0, deaths: 0, cores: 0, shots: 0, hits: 0, heads: 0, time: 0 };
    this._resetStatMark();
    this.stats.totalKills = (slot.stats && slot.stats.kills) || 0;
    this.maxLevel = slot.highest || 0;
  };

  Game.prototype.persist = function () {
    if (!this.save) return;
    this.save.gems = this.gems;
    this.save.upgrades = this.upgrades;
    this.save.loadout = this.loadout;
    this.save.highest = Math.max(this.save.highest || 0, this.state === 'bench' ? this.levelIndex : Math.max(0, this.levelIndex - 1));
    this._flushStats();
    NS.core.saves.writeSlot(this.save);
  };

  // Lifetime stats take only what this attempt added since the last flush, so
  // the many persist() calls on the bench and garage never double-count.
  Game.prototype._flushStats = function () {
    if (!this.save) return;
    var sv = this.save.stats = this.save.stats || { kills: 0, deaths: 0, time: 0, coreHits: 0 };
    var s = this.stats, m = this._statMark || { kills: 0, deaths: 0, cores: 0, timeR: 0 };
    var timeR = Math.round(s.time || 0);
    sv.kills = (sv.kills || 0) + ((s.kills || 0) - m.kills);
    sv.deaths = (sv.deaths || 0) + ((s.deaths || 0) - m.deaths);
    sv.time = (sv.time || 0) + (timeR - m.timeR);
    sv.coreHits = (sv.coreHits || 0) + ((s.cores || 0) - m.cores);
    this._statMark = { kills: s.kills || 0, deaths: s.deaths || 0, cores: s.cores || 0, timeR: timeR };
  };

  Game.prototype._resetStatMark = function () {
    this._statMark = { kills: 0, deaths: 0, cores: 0, timeR: 0 };
  };

  Game.prototype.startLevel = function (n, replay) {
    n = Math.max(1, Math.floor(n));
    this.levelIndex = n;
    this.menus.close();
    if (this.titleGroup) {
      this.render.worldGroup.remove(this.titleGroup);
      this.titleGroup = null;
    }
    if (this._titleBots) this._titleBots.length = 0;
    this.levelDef = NS.data.LEVELS[n - 1];
    this.replay = !!replay;
    if (!this.levelDef) {
      try { this.levelDef = NS.core.levelgen.generate(n, this.save ? this.save.seed : 12345); }
      catch (e) {
        this.levelDef = { n: n, theme: 'toytown', zones: ['arena_open'], mix: { crawler: 20 }, unlocks: [], boss: null, tiny: false };
      }
    }
    this.theme = NS.data.THEMES[this.levelDef.theme] || NS.data.THEMES.toytown;
    if (this.theme) {
      this.render.setSky(this.theme.sky || 0x8ed2ff, 0x8ed2ff);
      this.render.setFog(this.theme.fog || 0xfff1d6);
    }

    this.levelIndex = n;
    this.render.setFov(this.settings.fov || 85);
    this.retries = 3;
    this.stats = { kills: 0, deaths: 0, cores: 0, shots: 0, hits: 0, heads: 0, time: 0 };
    this.stats.gemsEarned = 0;
    this.stats.zoneKills = 0;
    this._resetStatMark();
    this._reviveUsed = false;
    // Brief 6: robot damage eases 10% on a level that has failed three times.
    var fails = (this.save && this.save.fails && this.save.fails[n]) || 0;
    this.robotDamageScale = (NS.core && NS.core.damage && NS.core.damage.robotDamageScale)
      ? NS.core.damage.robotDamageScale(fails) : (fails >= 3 ? 0.9 : 1);
    this._vacuumT = 0;
    this._vacuum = false;
    this._gemCarry = 0;

    this.applyUpgrades();
    this.weapons.buildLoadout(this.loadout);
    if (this.weapons.addAmmo) this.weapons.addAmmo();
    this.player.spawn(0, 10, 0);

    this.gemsys.clear();
    if (this.fx && this.fx.clear) this.fx.clear();
    if (this.bosses) this.bosses.clear();
    this.ai.clear();

    this.zones.buildLevel(this.levelDef, this.levelDef.theme);
    this.zones.loadZone(0);
    var info = this.zones.startZoneInfo;
    if (info && info.entry) this.player.spawn(info.entry.x, info.entry.z, this.zones.entryYaw || 0);

    this.state = 'intro';
    this._introT = 3.0;
    if (this.hud) this.hud.intro(this.levelDef);
    if (this.audio) this.audio.resume();
    if (this.hud && this.hud.setHealth) this.hud.setHealth(this.player.health, this.player.maxHealth);

    if (this.save) {
      this.save.level = n;
      NS.core.saves.writeSlot(this.save);
    }
  };

  Game.prototype.applyUpgrades = function () {
    var upg = this.upgrades || {};
    this.player.maxHealth = 100 + 20 * (upg.hp || 0);
    if (this.player.health > this.player.maxHealth) this.player.health = this.player.maxHealth;
    this.player.baseSpeed = 6.0 * (1 + 0.08 * (upg.speed || 0));
    this.player.jumpMul = 1 + 0.15 * (upg.jump || 0);
    this.player.regen = (upg.regen || 0) > 0 ? 1.5 * (upg.regen || 0) : 0;
    this.weapons.buildLoadout(this.loadout);
  };

  Game.prototype.nextLevel = function () {
    var self = this;
    var n = this.levelIndex + 1;
    var go = function () { self.startLevel(n); };
    if (n > 1 && (this.levelIndex % 3 === 0)) {
      this.menus.close();
      this.platform.midgame().then(go).catch(go);
    } else {
      go();
    }
  };

  Game.prototype.returnToTitle = function () {
    this.state = 'title';
    this.persist();
    this.menus.close();
    this.buildTitle();
    this.menus.open('title', { slots: this.slots() });
    this.platform.stop();
  };

  Game.prototype.openScreen = function (name, data) { this.menus.open(name, data); };
  Game.prototype.closeScreen = function () { this.menus.close(); };

  Game.prototype.beginPlay = function () {
    if (this.state === 'intro') this._introT = 0;
  };

  Game.prototype.deleteSlot = function (id) {
    try { NS.core.saves.deleteSlot(id); } catch (e) {}
    if (this.save && this.save.id === id) this.save = null;
    if (this.menus) this.menus.open('title', { slots: this.slots() });
  };

  Game.prototype.saveAndNext = function () {
    this.persist();
    this.nextLevel();
  };

  Game.prototype.resetProgress = function () {
    try { NS.core.saves.resetAll(); } catch (e) {}
    this.upgrades = {};
    this.gems = 0;
    this.save = null;
    if (root.location) root.location.reload();
  };

  Game.prototype.pause = function () {
    if (this.state !== 'play') return;
    this.state = 'paused';
    this.platform.stop();
    this.input.requestUnlock && this.input.requestUnlock();
    this.menus.open('pause', { level: this.levelIndex, zone: this.zones.current + 1, zones: this.zones.zoneCount, gems: this.gems });
  };

  Game.prototype.resume = function () {
    if (this.state !== 'paused') return;
    this.state = 'play';
    this.menus.close();
    this.platform.start();
  };

  Game.prototype.restartLevel = function () {
    this.startLevel(this.levelIndex, this.replay);
  };

  /* -------------------------------------------------------------- combat */
  Game.prototype.onBotKilled = function (bot) {
    if (!bot) return;
    var upg = this.upgrades || {};
    var val = 1;
    try { val = NS.core.gems.robotValue(bot.type, this.levelIndex, upg); } catch (e) { val = 2; }
    if (bot.gemValue) val = bot.gemValue;
    this.stats.kills++;
    if (bot.coreHit) this.stats.cores++;
    this.gemsys.spawnValue(val, bot.pos.x, bot.pos.y + 0.4, bot.pos.z);
    if (this.hud) {
      var w = this.weapons.current ? this.weapons.current.id : 'pip';
      if (this.hud.pushKill) this.hud.pushKill(bot.name || bot.type, val, w);
      if (this.hud.hitMarker) this.hud.hitMarker('kill');
    }
    if (this.audio) this.audio.death(bot.type, bot.pos);
    if (this.zones) this.zones.onBotKilled(bot);
  };

  Game.prototype.onBossKilled = function (boss) {
    var gems = 2;
    try {
      var bd = NS.data.BOSSES[boss.type || boss.id];
      if (bd && bd.gems) gems = bd.gems.core * 25 + (bd.gems.shard || 0) * 5;
    } catch (e) { gems = 150; }
    this.stats.kills++;
    this.gemsys.spawnValue(gems, boss.pos.x, boss.pos.y + 1, boss.pos.z);
    this.platform.happy();
    if (this.hud && this.hud.pushKill) this.hud.pushKill(boss.name || 'BOSS', gems, this.weapons.current ? this.weapons.current.id : 'pip');
    if (this.zones) this.zones.onBossKilled();
  };

  Game.prototype.onZoneCleared = function (index) {
    // Game-time vacuum window: it must stop while paused or hit-stopped.
    this._vacuumT = 3.2;
    this._vacuum = true;
    if (this.audio) this.audio.gate();
    if (this.hud && this.hud.toast) {
      this.hud.toast(index + 1 >= this.zones.zoneCount ? 'Zone clear. Find the exit.' : 'Zone clear. The gate is open.');
    }
  };

  Game.prototype.onPlayerDeath = function (info) {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this._deadT = 3.0;
    this.stats.deaths++;
    this.retries = Math.max(0, this.retries - 1);
    this.platform.stop();
    var killer = (info && info.source) ? (info.source.name || info.source.type || 'the trash') : 'the trash';
    if (this.hud) this.hud.eliminated(killer, { retries: this.retries, robotId: info && info.source ? info.source.type : null });
    if (this.player) this.player.dead = true;
  };

  Game.prototype.respawn = function () {
    var info = this.zones.startZoneInfo;
    var entry = info && info.entry ? info.entry : { x: 0, z: 10 };
    this.player.spawn(entry.x, entry.z, this.zones.entryYaw || 0);
    this.player.health = this.player.maxHealth;
    this.player.dead = false;
    this.player.protect(2.0);
    this.zones.loadZone(this.zones.current);
    if (this.hud) { this.hud.clearEliminated(); if (this.hud.setHealth) this.hud.setHealth(this.player.health, this.player.maxHealth); }
    this.state = 'play';
    this.platform.start();
  };

  Game.prototype.failLevel = function () {
    this.state = 'fail';
    if (this.save) {
      var fails = this.save.fails = this.save.fails || {};
      fails[this.levelIndex] = (fails[this.levelIndex] || 0) + 1;
    }
    this.persist();
    this.menus.open('fail', { level: this.levelIndex, theme: this.theme ? this.theme.name : '', gems: this.gems });
  };

  Game.prototype.revive = function () {
    var self = this;
    // Brief 5.13: one revive per level attempt (reset in startLevel).
    if (this._reviveUsed) { if (this.hud) this.hud.toast('No revive left this attempt.'); return; }
    this.platform.rewarded().then(function (res) {
      if (self._reviveUsed) return;
      if (res === 'ok' || res === 'unavailable') {
        // stand-in builds revive without an ad so the flow is testable
        self._reviveUsed = true;
        self.player.dead = false;
        self.player.health = Math.round(self.player.maxHealth * 0.6);
        self.player.protect(3.0);
        if (self.hud) { self.hud.clearEliminated(); if (self.hud.setHealth) self.hud.setHealth(self.player.health, self.player.maxHealth); }
        self.state = 'play';
        self.platform.start();
      } else {
        if (self.hud) self.hud.toast('Ad not available right now.');
      }
    });
  };

  Game.prototype.clearLevel = function () {
    if (this.state === 'results' || this.state === 'bench') return;
    // Anything still on the floor is the player's: take it before the tally.
    if (this.gemsys && this.gemsys.collectAll) this.gemsys.collectAll();
    var earned = this.stats.gemsEarned || 0;   // replays already paid 50% in addGems
    var clearBonus = 0, noDeath = 0;
    try {
      clearBonus = NS.core.gems.clearBonus(this.levelIndex);
    } catch (e) { clearBonus = 15 + 5 * this.levelIndex; }
    if (this.replay) clearBonus = Math.round(clearBonus * 0.5);
    noDeath = this.stats.deaths === 0 ? Math.round(earned * 0.25) : 0;
    this.gems += clearBonus + noDeath;
    this.stats.gemsEarned = earned + clearBonus + noDeath;
    this.stats.clearBonus = clearBonus;
    this.stats.noDeathBonus = noDeath;
    this.stats.robotsGems = earned;
    this.state = 'results';
    this._vacuum = false;
    this.platform.stop();
    if (this.levelDef.boss) this.platform.happy();
    this.persist();
    this.menus.open('results', this.resultsData());
  };

  Game.prototype.resultsData = function () {
    var time = this.stats.time || 0;
    return {
      level: this.levelIndex,
      theme: this.theme ? this.theme.name : '',
      boss: this.levelDef.boss,
      time: time,
      kills: this.stats.kills,
      corePct: this.stats.shots ? Math.round((this.stats.cores / Math.max(1, this.stats.shots)) * 100) : 0,
      deaths: this.stats.deaths,
      gems: this.stats.gemsEarned,
      robotsGems: this.stats.robotsGems || 0,
      clearBonus: this.stats.clearBonus || 0,
      noDeathBonus: this.stats.noDeathBonus || 0,
      // The headline must be this level's earnings, not the wallet balance:
      // the rows are robotsGems + clearBonus + noDeathBonus.
      totalGems: this.stats.gemsEarned || 0,
      canDouble: this.platform.ads || !!root.__STANDIN_ADS__,
      doubled: false
    };
  };

  Game.prototype.doubleGems = function () {
    var self = this;
    this.platform.rewarded().then(function (res) {
      if (res === 'ok' || res === 'unavailable') {
        self.gems += self.stats.gemsEarned;
        self.stats.gemsEarned *= 2;
        if (self.menus && self.menus.updateResults) self.menus.updateResults(self.resultsData());
        if (self.hud) self.hud.pulseGems();
      } else if (self.hud) {
        self.hud.toast('Ad not available right now.');
      }
    });
  };

  /* ---------------------------------------------------------------- bench */
  Game.prototype.openBench = function () {
    this.state = 'bench';
    var bag = [];
    try { bag = NS.core.upgrades.draw(this._benchRng(), this.upgrades, 3); } catch (e) { bag = []; }
    this.bench = { cards: bag, rerolls: 0, buys: 0 };
    this.menus.open('bench', this.benchData());
    this.persist();
  };

  Game.prototype.benchData = function () {
    var cards = this.bench ? this.bench.cards : [];
    var owned = this.upgrades || {};
    var out = [];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var lvl = owned[c.id] || 0;
      out.push({
        id: c.id, name: c.name, cat: c.cat, effect: c.effect, max: c.max,
        level: lvl, next: lvl + 1, price: NS.core.upgrades.cost(c.base, lvl),
        pips: c.max
      });
    }
    return { cards: out, gems: this.gems, rerollCost: NS.core.upgrades.rerollCost(this.bench ? this.bench.rerolls : 0), buys: this.bench ? this.bench.buys : 0 };
  };

  Game.prototype._benchRng = function () {
    if (!this._benchGen) {
      try { this._benchGen = NS.core.rng.mulberry32((this.save && this.save.seed) || 12345, 77); }
      catch (e) { this._benchGen = Math.random; }
    }
    return this._benchGen;
  };

  Game.prototype.buyUpgrade = function (id) {
    if (!this.bench) return false;
    if (this.bench.buys >= 3) { if (this.hud) this.hud.toast('Three upgrades per visit.'); return false; }
    var card = null;
    for (var i = 0; i < this.bench.cards.length; i++) if (this.bench.cards[i].id === id) card = this.bench.cards[i];
    if (!card) return false;
    var lvl = this.upgrades[id] || 0;
    if (lvl >= card.max) return false;
    var price = NS.core.upgrades.cost(card.base, lvl);
    if (this.gems < price) { if (this.hud) this.hud.toast('Not enough gems.'); return false; }
    this.gems -= price;
    this.upgrades[id] = lvl + 1;
    this.bench.buys++;
    this.applyUpgrades();
    this.persist();
    this.bench.cards = NS.core.upgrades.draw(this._benchRng(), this.upgrades, 3);
    this.menus.open('bench', this.benchData());
    if (this.audio) this.audio.pickup();
    return true;
  };

  Game.prototype.rerollBench = function () {
    if (!this.bench) return;
    var cost = NS.core.upgrades.rerollCost(this.bench.rerolls);
    if (this.gems < cost) { if (this.hud) this.hud.toast('Not enough gems.'); return; }
    this.gems -= cost;
    this.bench.rerolls++;
    this.bench.cards = NS.core.upgrades.draw(this._benchRng(), this.upgrades, 3);
    this.persist();
    this.menus.open('bench', this.benchData());
  };

  Game.prototype.gemsLabel = function () {
    var n = this.gems;
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
    if (n >= 1e5) return (n / 1e3).toFixed(0) + 'K';
    return String(n);
  };

  Game.prototype.addGems = function (n) {
    var v = n;
    if (this.replay && NS.core && NS.core.gems && NS.core.gems.replayPay) {
      // Replays pay 50% per drop, carrying the fraction so the total is exact.
      var r = NS.core.gems.replayPay(this._gemCarry, n);
      v = r.pay;
      this._gemCarry = r.carry;
      if (v <= 0) return;
    } else if (this.replay) {
      v = Math.floor(n / 2);
    }
    this.gems += v;
    this.stats.gemsEarned = (this.stats.gemsEarned || 0) + v;
    this._gemFlash = 1;
    if (this.hud) this.hud.pulseGems();
  };

  Game.prototype.spendGems = function (n) {
    if (this.gems < n) return false;
    this.gems -= n;
    return true;
  };

  Game.prototype.equipWeapon = function (cls, id) {
    this.loadout[cls] = id;
    this.weapons.buildLoadout(this.loadout);
    this.persist();
  };

  /* ------------------------------------------------------------- helpers */
  Game.prototype.hitStop = function (ms) {
    this.freeze = Math.max(this.freeze, ms / 1000);
  };

  Game.prototype.setTimeScale = function (v, ms) {
    this.hitStop(ms || 0);
  };

  Game.prototype.shake = function (deg) {
    if (this.settings && this.settings.shake === false) return;
    if (this.fx && this.fx.shake) { this.fx.shake(deg); return; }
    this._shake = Math.max(this._shake, deg);
  };

  Game.prototype.toast = function (text) {
    if (this.hud && this.hud.toast) this.hud.toast(text);
  };

  Game.prototype.replayLevel = function (n) {
    this.startLevel(n, true);
  };

  Game.prototype._installTestHooks = function () {
    var self = this;
    root.__TEST__ = {
      state: function () { return self.state; },
      killZone: function () {
        if (!self.ai) return;
        var list = (self.ai.bots || []).slice();
        for (var i = 0; i < list.length; i++) {
          if (self.ai.damage) self.ai.damage(list[i], 999999, { noStagger: true, forceStagger: false });
        }
        if (self.ai.bots && self.ai.bots.length && self.ai.clear) self.ai.clear();
        if (self.zones && self.zones.debugKill) self.zones.debugKill();
      },
      teleport: function (i) { if (self.zones) self.zones.loadZone(i); },
      damagePlayer: function (n) { if (self.player) self.player.damage(n || 50, { source: { name: 'test' } }); },
      bossPhase: function (n) { if (self.bosses && self.bosses.forcePhase) self.bosses.forcePhase(n); },
      addGems: function (n) { self.addGems(n || 50); },
      setLevel: function (n) { self.startLevel(n); },
      start: function (n) { self.newGame(); if (n) self.startLevel(n); },
      zones: function () { return { current: self.zones.current, count: self.zones.zoneCount, alive: self.zones.alive }; },
      shots: function (n) { for (var i = 0; i < (n || 5); i++) { if (self.weapons) { self.weapons.triggerDown(); self.weapons.triggerUp(); } } },
      gems: function () { return self.gems; },
      player: function () { return { x: self.player.pos.x, y: self.player.pos.y, z: self.player.pos.z, hp: self.player.health, state: self.state }; },
      bench: function () { return self.benchData(); },
      buy: function (id) { return self.buyUpgrade(id); },
      next: function () { self.nextLevel(); }
    };
  };

  /* ----------------------------------------------------------------- loop */
  Game.prototype.tick = function (now) {
    var dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;
    this.dt = dt;
    this.frame++;
    this.time += dt;

    if (this.input && this.input.beginFrame) this.input.beginFrame();

    if (this.freeze > 0) {
      this.freeze -= dt;
      this._renderFrame(dt, true);
      return;
    }

    if (this._vacuumT > 0) {
      this._vacuumT -= dt;
      if (this._vacuumT <= 0) { this._vacuumT = 0; this._vacuum = false; }
    }

    var playing = this.state === 'play';
    if (playing) {
      this.stats.time += dt;
      this.stats.elapsed = this.stats.time;
      if (this.player) this.player.update(dt);
      if (this.weapons) this.weapons.update(dt);
      if (this.ai) this.ai.update(dt);
      if (this.bosses) this.bosses.update(dt);
      if (this.zones) this.zones.update(dt);
      this.gemsys.update(dt);
      this._handleInput(dt);
    } else if (this.state === 'dead') {
      if (this.fx) this.fx.update(dt);
      this._deadT -= dt;
      if (this._deadT <= 0) {
        if (this.retries > 0) this.respawn();
        else this.failLevel();
      }
    } else if (this.state === 'title') {
      this._titleT += dt;
      this._updateTitle(dt);
      if (this.weapons) this.weapons.update(dt);
    } else if (this.state === 'intro') {
      this._introT -= dt;
      if (this.player) this.player.applyCamera();
      if (this.zones) this.zones.update(dt);
      if (this.weapons) this.weapons.update(dt);
      if (this._introT <= 0) {
        this.state = 'play';
        this.stats.time = 0;
        this.platform.start();
        this.input.requestLock && this.input.requestLock();
      }
    } else if (this.state === 'results' || this.state === 'bench' || this.state === 'paused' || this.state === 'fail') {
      if (this.fx) this.fx.update(dt);
    }

    if (this.fx) this.fx.update(dt);
    if (this.hud) this.hud.update(dt);
    this._renderFrame(dt, false);
  };

  Game.prototype._handleInput = function (dt) {
    var input = this.input;
    if (!input) return;
    if (input.pause || (input.consume && input.consume('pause'))) { this.pause(); return; }
    if (!this.weapons) return;
    var slot = input.slot;
    if (slot !== null && slot !== undefined) this.weapons.equip(slot);
    if (input.wheel) this.weapons.cycle(input.wheel > 0 ? 1 : -1);
    if (input.held('reload')) this.weapons.reload();
    if (input.held('aim')) this.weapons.setAim(true); else this.weapons.setAim(false);
    if (input.held('fire')) this.weapons.triggerDown(); else this.weapons.triggerUp();
    if (input.pressed('jump')) { /* player reads jump internally */ }
    if (input.pressed('melee')) this.weapons.quickMelee();
    if (input.pressed('grenade')) this.weapons.grenadeDown();
    if (!input.held('grenade')) this.weapons.grenadeUp();
  };

  Game.prototype._updateTitle = function (dt) {
    if (!this._titleBots) return;
    var t = this._titleT;
    for (var i = 0; i < this._titleBots.length; i++) {
      var b = this._titleBots[i];
      var ud = b.userData;
      b.position.y = (ud.baseY || 0) + Math.sin(t * 1.4 + ud.bob) * (ud.type === 'drone' ? 0.15 : 0.02);
      b.rotation.z = Math.sin(t * 0.9 + ud.bob) * 0.015;
      if (ud.mixer) ud.mixer.update(dt || 0);   // GLB robots play their Idle action
    }
    // slow first-person sway
    var cam = this.camera;
    cam.position.set(Math.sin(t * 0.35) * 0.05, 1.62 + Math.sin(t * 0.6) * 0.012, 2.5 + Math.cos(t * 0.3) * 0.03);
    cam.rotation.set(-0.04 + Math.sin(t * 0.4) * 0.006, Math.sin(t * 0.25) * 0.02, 0);
    if (this.weapons && this.weapons.setAim) this.weapons.setAim(false);
  };

  Game.prototype._renderFrame = function (dt, frozen) {
    var fx = this.fx;
    if (fx && fx.applyShake && !frozen) fx.applyShake(this.camera, dt);
    if (!frozen && this.state !== 'title' && this.player) this.player.applyCamera();
    if (this._shake > 0 && !(fx && fx.applyShake)) {
      this._shake = Math.max(0, this._shake - dt * 6);
      var s = this._shake * 0.01745 * 0.05;
      this.camera.rotation.z += Math.sin(this.time * 60 + this._shakeSeed) * s;
    }
    if (this.render) {
      this.render.update(dt);
      this.render.render();
      this.tier = this.render.tierName;
    }
    if (this.audio && this.player) {
      var dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      this.audio.setListener(this.camera.position, dir);
    }
    if (this.input && this.input.endFrame) this.input.endFrame();
  };

  NS.game.Game = Game;
  NS.game.GemSystem = GemSystem;
})(typeof window !== 'undefined' ? window : globalThis);
