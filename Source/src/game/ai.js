/* INKBOLT — robot AI, instanced rigid-part bots, enemy projectiles (ai-bosses) */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var CAP = 40;            // robots per type, per brief 4.5
  var CORPSE_CAP = 16;     // corpses per type
  var BOLT_CAP = 96;
  var JAR_CAP = 8;
  var PUDDLE_CAP = 8;
  var RING_CAP = 12;
  var CHUNK_CAP = 96;
  var LAMP_CAP = 40;
  var CHUTE_CAP = 32;

  var INK = 0x15121C;
  var PAPER = 0xFFFDF7;
  var AMBER = 0xFFB21E;
  var RED = 0xF0443A;
  var SKY = 0x8ED2FF;
  var HEALTH = 0x5BCF4A;
  var BLIND_TINT = 0xB9D6FF;

  var LEG_ROLES = ['body', 'leg', 'lid', 'gun', 'shield', 'rotor', 'stack', 'antenna', 'core'];

  // Fallbacks mirror INK.data.ENEMIES so the AI still works while data loads.
  var DEFAULT = {
    crawler: { name: 'Crawler', hp: 30, speed: 5.0, radius: 0.45, height: 0.85, coreHeight: 0.55, flying: false, attack: 'lunge', damage: 8, windup: 0.35, cooldown: 0.9, range: 1.6, keepDist: null, gems: 'chip' },
    gunner: { name: 'Gunner', hp: 55, speed: 3.0, radius: 0.55, height: 1.35, coreHeight: 0.9, flying: false, attack: 'volley', damage: 6, windup: 0.55, cooldown: 1.8, range: 22, keepDist: [8, 16], gems: 'chip' },
    bomber: { name: 'Bomber', hp: 25, speed: 4.2, radius: 0.42, height: 0.9, coreHeight: 0.55, flying: false, attack: 'explode', damage: 35, windup: 0.6, cooldown: 1.2, range: 2.6, keepDist: null, gems: 'chip' },
    tosser: { name: 'Tosser', hp: 60, speed: 2.6, radius: 0.5, height: 1.15, coreHeight: 0.75, flying: false, attack: 'lob', damage: 20, windup: 0.7, cooldown: 2.2, range: 16, keepDist: [8, 16], gems: 'chip' },
    shieldbot: { name: 'Shieldbot', hp: 90, speed: 2.4, radius: 0.6, height: 1.4, coreHeight: 0.85, flying: false, attack: 'bash', damage: 18, windup: 0.6, cooldown: 1.6, range: 1.9, keepDist: null, gems: 'shard' },
    drone: { name: 'Drone', hp: 35, speed: 4.5, radius: 0.45, height: 0.6, coreHeight: 0.35, flying: true, attack: 'droneVolley', damage: 5, windup: 0.45, cooldown: 1.4, range: 20, keepDist: [8, 16], gems: 'chip' },
    bruiser: { name: 'Bruiser', hp: 260, speed: 2.2, radius: 0.85, height: 1.7, coreHeight: 1.0, flying: false, attack: 'slam', damage: 25, windup: 0.9, cooldown: 2.4, range: 3.2, keepDist: null, gems: 'shard' },
    hive: { name: 'Bin Hive', hp: 200, speed: 0, radius: 0.7, height: 1.5, coreHeight: 0.8, flying: false, attack: 'hiveSpawn', damage: 0, windup: 1.0, cooldown: 6.0, range: 0, keepDist: null, gems: 'shard' }
  };

  var RECOVER = {
    crawler: 0.5, gunner: 0.7, bomber: 0.4, tosser: 0.9,
    shieldbot: 0.8, drone: 0.6, bruiser: 1.2, hive: 0.7
  };

  // ---- scratch (no per-frame allocation) ----
  var _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  var _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3();
  var _q1 = new THREE.Quaternion();
  var _e1 = new THREE.Euler();
  var _mRoot = new THREE.Matrix4(), _mPivot = new THREE.Matrix4(), _mRot = new THREE.Matrix4();
  var _mNeg = new THREE.Matrix4(), _mOff = new THREE.Matrix4(), _mPart = new THREE.Matrix4();
  var _mOut = new THREE.Matrix4();
  var _color = new THREE.Color();
  var _up = new THREE.Vector3(0, 1, 0);

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerpAngle(a, b, t) {
    var d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  function len2(x, z) { return Math.sqrt(x * x + z * z); }

  function roleOf(name) {
    var n = String(name || '').toLowerCase();
    if (/leg|foot|wheel|track|roller|piston/.test(n)) return 'leg';
    if (/shield|sign|guard|door/.test(n)) return 'shield';
    if (/lid|flap|jaw|hinge/.test(n)) return 'lid';
    if (/rotor|prop|fan|blade/.test(n)) return 'rotor';
    if (/stack|exhaust|chimney|vent/.test(n)) return 'stack';
    if (/antenna|aerial|sensor/.test(n)) return 'antenna';
    if (/core|light|lamp|bulb/.test(n)) return 'core';
    if (/gun|barrel|pipe|cannon|nozzle|muzzle/.test(n)) return 'gun';
    return 'body';
  }

  // Merge part geometries into one silhouette for the death corpse. Each part
  // geometry is authored around its own pivot, so bake its rest slot transform
  // before merging. Handles indexed/non-indexed inputs, position/normal/color only.
  function mergeSilhouette(parts) {
    var pieces = [];
    var i, j, g, c;
    var total = 0;
    var rot = new THREE.Matrix4();
    var yawM = new THREE.Matrix4();
    var eul = new THREE.Euler();
    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      g = p.geometry;
      if (!g) continue;
      if (g.index) g = g.toNonIndexed();
      else g = g.clone();
      if (!g.getAttribute('position')) continue;
      if (p.deathM) {
        // GLB robots: the corpse is the last frame of the <ROBOT>_Death action
        g.applyMatrix4(p.deathM);
      } else {
        eul.set(p.restX || 0, p.restY || 0, p.restZ || 0, 'YXZ');
        rot.makeRotationFromEuler(eul);
        yawM.makeRotationY(p.yaw || 0);
        rot.premultiply(yawM);
        rot.setPosition(p.baseX || 0, p.baseY || 0, p.baseZ || 0);
        g.applyMatrix4(rot);
      }
      pieces.push(g);
      total += g.getAttribute('position').count;
    }
    if (!pieces.length || total === 0) return null;
    var pos = new Float32Array(total * 3);
    var nor = new Float32Array(total * 3);
    var col = new Float32Array(total * 3);
    var off = 0;
    for (i = 0; i < pieces.length; i++) {
      g = pieces[i];
      var ap = g.getAttribute('position');
      var an = g.getAttribute('normal');
      var ac = g.getAttribute('color');
      for (j = 0; j < ap.count; j++) {
        c = (off + j) * 3;
        pos[c] = ap.getX(j); pos[c + 1] = ap.getY(j); pos[c + 2] = ap.getZ(j);
        if (an) { nor[c] = an.getX(j); nor[c + 1] = an.getY(j); nor[c + 2] = an.getZ(j); }
        else { nor[c] = 0; nor[c + 1] = 1; nor[c + 2] = 0; }
        if (ac) { col[c] = ac.getX(j); col[c + 1] = ac.getY(j); col[c + 2] = ac.getZ(j); }
        else { col[c] = 1; col[c + 1] = 1; col[c + 2] = 1; }
      }
      off += ap.count;
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    for (i = 0; i < pieces.length; i++) pieces[i].dispose();
    return out;
  }

  // =====================================================================
  function AI(game) {
    this.game = game;
    this.bots = [];
    this.pools = {};
    this.boltPool = [];
    this.jarPool = [];
    this.puddles = [];
    this.rings = [];
    this.chunks = [];
    this.corpses = [];
    this.spawners = [];
    this.level = Math.max(1, game.levelIndex || 1);
    this.tokenMax = 3 + Math.floor(this.level / 5);
    this.dmgMul = Math.min(3, 1 + 0.04 * (this.level - 1));
    this.hpMul = 1;
    this._seq = 1;
    this._snapshot = [];
    this._lastShots = 0;
    this._time = 0;
    this._noise = false;
    this._slowed = false;
    this._built = false;
    this.group = null;
    this._init();
  }

  AI.prototype._init = function () {
    if (!THREE) return;
    var game = this.game;
    var scene = game.scene;
    if (!scene) return;
    this.group = new THREE.Group();
    this.group.name = 'AI';
    scene.add(this.group);

    var mat;
    if (NS.assets && NS.assets.toon && typeof NS.assets.toon.worldMaterial === 'function') {
      mat = NS.assets.toon.worldMaterial();
    }
    if (!mat) mat = new THREE.MeshToonMaterial({ color: 0xffffff });
    this.material = mat;

    // Shared corpse material: flat ink, per-instance opacity via aOpacity.
    var corpseMat = new THREE.MeshBasicMaterial({ color: INK, transparent: true, depthWrite: false });
    corpseMat.onBeforeCompile = function (shader) {
      shader.vertexShader = 'attribute float aOpacity;\nvarying float vOpacity;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvOpacity = aOpacity;'
      );
      shader.fragmentShader = 'varying float vOpacity;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\ngl_FragColor.a *= vOpacity;'
      );
    };
    this.corpseMaterial = corpseMat;

    var types = ['crawler', 'gunner', 'bomber', 'tosser', 'shieldbot', 'drone', 'bruiser', 'hive'];
    for (var i = 0; i < types.length; i++) this._buildPool(types[i], mat, corpseMat);

    this._buildChute();
    this._buildChunks();
    this._buildBolts();
    this._buildJars();
    this._buildPuddles();
    this._buildRings();
    this._built = true;
  };

  AI.prototype._fallbackGeom = function (h, r) {
    if (NS.assets && NS.assets.geom && typeof NS.assets.geom.boxGeom === 'function') {
      try { return NS.assets.geom.boxGeom(r * 1.5, h, r * 1.5, 0x9AA0AA, 0.02); } catch (e) { /* fall through */ }
    }
    return new THREE.BoxGeometry(r * 1.5, h, r * 1.5);
  };

  AI.prototype._buildPool = function (type, mat, corpseMat) {
    var data = this._dataFor(type);
    var built = null;
    if (NS.assets && NS.assets.bots && typeof NS.assets.bots.build === 'function') {
      try { built = NS.assets.bots.build(type); } catch (e) { built = null; }
    }
    if (!built || !built.parts || !built.parts.length) {
      built = {
        parts: [{ name: 'Body', geometry: this._fallbackGeom(data.height, data.radius) }],
        radius: data.radius, height: data.height, coreY: data.coreHeight
      };
    }

    var raw = built.parts;
    var parts = [];
    var legTotal = 0;
    var i, s;
    function readRot(rest, outE) {
      outE.set(0, 0, 0);
      if (!rest) return;
      if (typeof rest === 'number') { outE.x = rest; return; }
      if (Array.isArray(rest)) { outE.set(rest[0] || 0, rest[1] || 0, rest[2] || 0); return; }
      if (rest.x !== undefined || rest.y !== undefined || rest.z !== undefined) {
        outE.set(rest.x || 0, rest.y || 0, rest.z || 0);
      }
    }
    var restE = new THREE.Euler();
    for (i = 0; i < raw.length; i++) {
      var rp = raw[i];
      var role = rp.role || roleOf(rp.name);
      var slots = rp.slots && rp.slots.length ? rp.slots : null;
      var count = rp.count || (slots ? slots.length : 1);
      count = Math.max(1, count);
      for (s = 0; s < count; s++) {
        var slot = slots ? slots[s] : null;
        var bx = 0, by = 0, bz = 0, byaw = 0;
        if (slot && slot.pos) { bx = slot.pos[0] || 0; by = slot.pos[1] || 0; bz = slot.pos[2] || 0; byaw = slot.yaw || 0; }
        else if (rp.pos) { bx = rp.pos[0] || 0; by = rp.pos[1] || 0; bz = rp.pos[2] || 0; }
        readRot((slot && slot.rest) || rp.rest, restE);
        var nodeName = slot && slot.node ? slot.node : null;
        parts.push({
          name: rp.name, geometry: rp.geometry, role: role,
          index: parts.length, slot: s,
          baseX: bx, baseY: by, baseZ: bz, yaw: byaw,
          restX: restE.x, restY: restE.y, restZ: restE.z,
          roleIndex: (role === 'leg' ? legTotal : 0),
          nodeName: nodeName,
          restQ: slot && slot.quat ? slot.quat : null,
          deathM: nodeName && built.deathPose ? built.deathPose[nodeName] || null : null
        });
        if (role === 'leg') legTotal++;
      }
    }

    var meshes = [];
    for (i = 0; i < parts.length; i++) {
      var mesh = new THREE.InstancedMesh(parts[i].geometry, built.material || mat, CAP);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.name = 'BOT_' + type.toUpperCase() + '_' + parts[i].name + '_' + parts[i].slot;
      // initialise instance colours to white so instanceColor exists on all drivers.
      // r128 sizes instanceColor from mesh.count on the first setColorAt, so this
      // must run while count is still CAP (at count 0 the buffer was empty and
      // every robot rendered black on drivers with robust buffer access).
      for (var c = 0; c < CAP; c++) mesh.setColorAt(c, _color.setHex(0xffffff));
      if (mesh.instanceColor) mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.group.add(mesh);
      meshes.push(mesh);
    }

    // Antenna reaction lamp.
    var lampMat = new THREE.MeshBasicMaterial({ color: AMBER });
    var lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 6, 5), lampMat, LAMP_CAP);
    lamp.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lamp.frustumCulled = false;
    lamp.count = 0;
    lamp.name = 'BOT_' + type.toUpperCase() + '_Lamp';
    this.group.add(lamp);

    // Corpse silhouette.
    var cgeo = mergeSilhouette(parts);
    var corpseMesh = null;
    var opacity = null;
    if (cgeo) {
      opacity = new THREE.InstancedBufferAttribute(new Float32Array(CORPSE_CAP), 1);
      opacity.setUsage(THREE.DynamicDrawUsage);
      cgeo.setAttribute('aOpacity', opacity);
      corpseMesh = new THREE.InstancedMesh(cgeo, corpseMat, CORPSE_CAP);
      corpseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      corpseMesh.frustumCulled = false;
      corpseMesh.count = 0;
      corpseMesh.renderOrder = 2;
      corpseMesh.name = 'BOT_' + type.toUpperCase() + '_Corpse';
      this.group.add(corpseMesh);
    }

    var pool = {
      type: type, data: data,
      radius: built.radius || data.radius,
      height: built.height || data.height,
      coreY: (built.coreY !== undefined ? built.coreY : data.coreHeight),
      hover: built.hover || data.hover || 3.0,
      parts: parts, meshes: meshes, units: [],
      lamp: lamp, corpseMesh: corpseMesh, corpseOpacity: opacity,
      corpses: [],
      anim: built.anim && built.anim.clips && built.anim.clips.Idle ? built.anim : null,
      lampLocal: built.sockets && built.sockets.LAMP ? built.sockets.LAMP : null
    };
    this.pools[type] = pool;
  };

  AI.prototype._buildChute = function () {
    var geo = new THREE.CylinderGeometry(0.85, 0.62, 0.7, 9, 1, true);
    var mat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    var mesh = new THREE.InstancedMesh(geo, mat, CHUTE_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = 'BOT_Chutes';
    this.group.add(mesh);
    this.chuteMesh = mesh;
  };

  AI.prototype._buildChunks = function () {
    var geo;
    if (NS.assets && NS.assets.common && typeof NS.assets.common.chunk === 'function') {
      try { geo = NS.assets.common.chunk(0); } catch (e) { geo = null; }
    }
    if (!geo) geo = new THREE.BoxGeometry(0.13, 0.16, 0.11);
    var mat = new THREE.MeshBasicMaterial({ color: INK });
    var mesh = new THREE.InstancedMesh(geo, mat, CHUNK_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = 'BOT_Chunks';
    this.group.add(mesh);
    this.chunkMesh = mesh;
  };

  AI.prototype._buildBolts = function () {
    var geo = new THREE.CylinderGeometry(0.05, 0.05, 0.62, 6);
    var mat = new THREE.MeshBasicMaterial({ color: AMBER });
    var mesh = new THREE.InstancedMesh(geo, mat, BOLT_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = 'BOT_Bolts';
    this.group.add(mesh);
    this.boltMesh = mesh;
    for (var i = 0; i < BOLT_CAP; i++) {
      this.boltPool.push({ active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, damage: 0, bot: null, owner: 0 });
    }
    this._boltCursor = 0;
  };

  AI.prototype._buildJars = function () {
    var geo = new THREE.SphereGeometry(0.24, 8, 6);
    geo.scale(1, 1.15, 1);
    var mat = new THREE.MeshBasicMaterial({ color: 0xF08A2E });
    var mesh = new THREE.InstancedMesh(geo, mat, JAR_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = 'BOT_Jars';
    this.group.add(mesh);
    this.jarMesh = mesh;
    for (var i = 0; i < JAR_CAP; i++) {
      this.jarPool.push({
        active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        target: new THREE.Vector3(), t: 0, dur: 0.8, ring: -1
      });
    }
    this._jarCursor = 0;
  };

  AI.prototype._buildPuddles = function () {
    var geo = new THREE.CircleGeometry(1, 24);
    geo.rotateX(-Math.PI * 0.5);
    var mat = new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.6, depthWrite: false });
    var mesh = new THREE.InstancedMesh(geo, mat, PUDDLE_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = 'BOT_Puddles';
    this.group.add(mesh);
    this.puddleMesh = mesh;
    for (var i = 0; i < PUDDLE_CAP; i++) {
      this.puddles.push({ active: false, x: 0, z: 0, y: 0, radius: 2.5, life: 0, tick: 0 });
    }
  };

  AI.prototype._buildRings = function () {
    var geo = new THREE.RingGeometry(0.78, 1, 28);
    geo.rotateX(-Math.PI * 0.5);
    var mat = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    var mesh = new THREE.InstancedMesh(geo, mat, RING_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = 'BOT_LandingRings';
    this.group.add(mesh);
    this.ringMesh = mesh;
    for (var i = 0; i < RING_CAP; i++) {
      this.rings.push({ active: false, x: 0, z: 0, y: 0.03, r: 2.4, t: 0 });
    }
  };

  AI.prototype._dataFor = function (type) {
    var base = DEFAULT[type] || DEFAULT.crawler;
    var live = NS.data && NS.data.ENEMIES ? NS.data.ENEMIES[type] : null;
    if (!live) return base;
    var d = {};
    for (var k in base) if (Object.prototype.hasOwnProperty.call(base, k)) d[k] = base[k];
    for (var j in live) if (Object.prototype.hasOwnProperty.call(live, j)) d[j] = live[j];
    return d;
  };

  AI.prototype._rand = function () {
    var r = this.game.rng;
    return typeof r === 'function' ? r() : Math.random();
  };

  // ---------------------------------------------------------------- spawn
  AI.prototype.spawn = function (typeId, x, z) {
    var pool = this.pools[typeId];
    if (!pool || !this._built) return null;
    if (pool.units.length >= CAP) return null;
    var game = this.game;
    var data = pool.data;
    var level = Math.max(1, game.levelIndex || this.level);
    var hpMul = level <= 40 ? 1 + 0.06 * (level - 1) : 3.34 + 0.03 * (level - 40);
    var maxHp = Math.round(data.hp * hpMul);

    if (game.world && typeof game.world.solveCircle === 'function') {
      var p = _v1.set(x, 0, z);
      game.world.solveCircle(p, data.radius + 0.05);
      x = p.x; z = p.z;
    }

    var bot = {
      uid: this._seq++,
      type: typeId,
      name: data.name,
      data: data,
      pos: new THREE.Vector3(x, data.flying ? (pool.hover || 3.0) : 0, z),
      baseY: data.flying ? (pool.hover || 3.0) : 0,
      yaw: this._rand() * Math.PI * 2,
      facing: 0,
      hp: maxHp,
      maxHp: maxHp,
      shield: typeId === 'shieldbot' ? (data.shield || 150) : 0,
      shieldMax: typeId === 'shieldbot' ? (data.shield || 150) : 0,
      state: 'spawn',
      stateT: 0,
      token: false,
      cool: 0.5 + this._rand() * 0.8,
      flash: 0,
      blindT: 0,
      blinded: false,
      walk: this._rand() * 6,
      rotor: this._rand() * 6,
      lean: 0,
      roll: 0,
      extend: 0,
      lidOpen: 0,
      gunRaise: 0,
      shieldLift: 0,
      coreOpen: false,
      dead: false,
      killed: false,
      losCd: (this._seq % 5) * 0.04,
      canSee: false,
      wanderT: 0,
      wanderX: x,
      wanderZ: z,
      knockX: 0,
      knockZ: 0,
      staggerT: 0.6,
      recoverT: 0.7,
      strafe: this._rand() < 0.5 ? -1 : 1,
      strafeT: 0.6 + this._rand(),
      mine: false,
      attackKind: null,
      attackDir: new THREE.Vector3(),
      attackHit: false,
      burstLeft: 0,
      burstT: 0,
      windupTotal: data.windup || 0.5,
      flash2: false,
      children: [],
      spawnFrom: data.flying ? 5.4 : 2.4,
      lastCol: -1,
      slot: -1,
      homeX: x, homeZ: z,
      tokenWait: 0,
      cover: null, coverT: 0, coverHold: 0,
      flankSide: 0,
      magnetImmune: false
    };
    bot.facing = bot.yaw;
    bot.state = 'spawn';
    this._addUnit(pool, bot);
    this.bots.push(bot);

    // chute telegraph puff at the drop point
    this._puff(bot.pos, 3, 0x2B2A33);
    return bot;
  };

  AI.prototype._addUnit = function (pool, bot) {
    bot.slot = pool.units.length;
    pool.units.push(bot);
  };

  AI.prototype._removeUnit = function (pool, bot) {
    var idx = bot.slot;
    if (idx < 0 || idx >= pool.units.length) return;
    var last = pool.units[pool.units.length - 1];
    pool.units[idx] = last;
    last.slot = idx;
    pool.units.pop();
    bot.slot = -1;
  };

  // ---------------------------------------------------------------- helpers
  AI.prototype._eye = function (bot, out) {
    return out.set(bot.pos.x, bot.pos.y + bot.data.height * 0.86, bot.pos.z);
  };

  AI.prototype._player = function () {
    return this.game.player;
  };

  AI.prototype._playerEye = function (out) {
    var p = this.game.player;
    if (!p || !p.pos) return out.set(0, 1.5, 0);
    return out.set(p.pos.x, p.pos.y + 1.5, p.pos.z);
  };

  AI.prototype._puff = function (point, count, hex) {
    var fx = this.game.fx;
    if (fx && typeof fx.puff === 'function') {
      try { fx.puff(point, count, hex === undefined ? INK : hex); } catch (e) { /* fx not ready */ }
    }
  };

  AI.prototype._word = function (text, point) {
    var fx = this.game.fx;
    if (fx && typeof fx.word === 'function') {
      try { fx.word(text, point); } catch (e) { /* ignore */ }
    }
  };

  AI.prototype._shake = function (deg) {
    var fx = this.game.fx;
    if (fx && typeof fx.shake === 'function') {
      try { fx.shake(deg); return; } catch (e) { /* ignore */ }
    }
    if (typeof this.game.shake === 'function') this.game.shake(deg);
  };

  AI.prototype._hitStop = function (ms) {
    if (typeof this.game.hitStop === 'function') this.game.hitStop(ms);
  };

  AI.prototype._audio = function (method, arg) {
    var a = this.game.audio;
    if (a && typeof a[method] === 'function') {
      try { a[method](arg); } catch (e) { /* ignore */ }
    }
  };

  AI.prototype._los = function (bot) {
    var game = this.game;
    if (!game.world || typeof game.world.raycast !== 'function') return true;
    var from = this._eye(bot, _v1);
    var to = this._playerEye(_v2);
    var dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 0.001) return true;
    _v3.set(dx / dist, dy / dist, dz / dist);
    var hit = game.world.raycast(from, _v3, dist - 0.25);
    return !hit;
  };

  AI.prototype._canSee = function (bot) {
    var p = this.game.player;
    if (!p || !p.alive || !p.pos) return false;
    var dx = p.pos.x - bot.pos.x;
    var dz = p.pos.z - bot.pos.z;
    var dist = len2(dx, dz);
    if (dist > 25) return false;
    // Within 6 m a robot notices you whatever way it faces (footsteps, the
    // shots themselves), so flankers beside the player still engage.
    if (dist > 0.75 && dist > 6) {
      var fx = Math.sin(bot.yaw), fz = Math.cos(bot.yaw);
      var dot = (dx / dist) * fx + (dz / dist) * fz;
      if (dot < 0.5) return false; // 120 degree cone
    }
    return this._los(bot);
  };

  AI.prototype._flow = function (bot, out) {
    var z = this.game.zones;
    if (z && typeof z.flowDir === 'function') {
      var f = z.flowDir(bot.pos.x, bot.pos.z);
      if (f && (f.x || f.z)) { out.x = f.x; out.z = f.z; return true; }
    }
    var p = this.game.player;
    if (p && p.pos) {
      var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
      var d = len2(dx, dz);
      if (d > 0.001) { out.x = dx / d; out.z = dz / d; return true; }
    }
    out.x = 0; out.z = 0;
    return false;
  };

  AI.prototype._avoid = function (bot, dx, dz, out) {
    var game = this.game;
    out.x = dx; out.z = dz;
    if (!game.world || typeof game.world.raycast !== 'function') return;
    var len = len2(dx, dz);
    if (len < 0.001) return;
    _v1.set(bot.pos.x, bot.pos.y + bot.data.height * 0.45, bot.pos.z);
    _v2.set(dx / len, 0, dz / len);
    var hit = game.world.raycast(_v1, _v2, 1.5 + bot.data.radius);
    if (hit && hit.normal) {
      out.x = dx + hit.normal.x * 1.4;
      out.z = dz + hit.normal.z * 1.4;
      var l2 = len2(out.x, out.z);
      if (l2 > 0.001) { out.x /= l2; out.z /= l2; }
    }
  };

  AI.prototype._move = function (bot, dx, dz, speed, dt) {
    if (speed <= 0 || (dx === 0 && dz === 0)) return 0;
    var len = len2(dx, dz);
    if (len > 0.001) { dx /= len; dz /= len; }
    var step = speed * dt;
    bot.pos.x += dx * step;
    bot.pos.z += dz * step;
    if (this.game.world && typeof this.game.world.solveCircle === 'function') {
      this.game.world.solveCircle(bot.pos, bot.data.radius * 0.92);
    }
    if (bot.data.flying) {
      this._solveFlyer(bot, dt);
    } else {
      var g = 0;
      if (this.game.world && typeof this.game.world.groundAt === 'function') {
        g = this.game.world.groundAt(bot.pos.x, bot.pos.z, bot.pos.y + 0.45);
      }
      bot.pos.y += (g - bot.pos.y) * Math.min(1, dt * 14);
      if (Math.abs(bot.pos.y - g) < 0.01) bot.pos.y = g;
    }
    var yaw = Math.atan2(dx, dz);
    bot.yaw = lerpAngle(bot.yaw, yaw, Math.min(1, dt * 7));
    bot.facing = bot.yaw;
    bot.walk += step * 3.2;
    return step;
  };

  // Drones are spheres at hover height. They clear crates (1 m) but not walls
  // (3 m). Cache the nearby boxes briefly so no array is allocated per frame.
  AI.prototype._solveFlyer = function (bot, dt) {
    var world = this.game.world;
    if (!world || typeof world.boxesNear !== 'function') return;
    bot.boxT = (bot.boxT || 0) - dt;
    if (!bot.boxList || bot.boxT <= 0) {
      bot.boxList = world.boxesNear(bot.pos.x, bot.pos.z, 2.5);
      bot.boxT = 0.35;
    }
    var r = bot.data.radius * 0.9;
    var y = bot.pos.y;
    for (var i = 0; i < bot.boxList.length; i++) {
      var b = bot.boxList[i];
      if (b.maxY < y - 0.25 || b.minY > y + bot.data.height) continue;
      var cx = bot.pos.x < b.minX ? b.minX : (bot.pos.x > b.maxX ? b.maxX : bot.pos.x);
      var cz = bot.pos.z < b.minZ ? b.minZ : (bot.pos.z > b.maxZ ? b.maxZ : bot.pos.z);
      var dx = bot.pos.x - cx, dz = bot.pos.z - cz;
      var d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        var d = Math.sqrt(d2);
        bot.pos.x += (dx / d) * (r - d);
        bot.pos.z += (dz / d) * (r - d);
      } else {
        var pxl = bot.pos.x - b.minX, pxr = b.maxX - bot.pos.x;
        var pzl = bot.pos.z - b.minZ, pzr = b.maxZ - bot.pos.z;
        var m = Math.min(pxl, pxr, pzl, pzr);
        if (m === pxl) bot.pos.x = b.minX - r;
        else if (m === pxr) bot.pos.x = b.maxX + r;
        else if (m === pzl) bot.pos.z = b.minZ - r;
        else bot.pos.z = b.maxZ + r;
      }
    }
  };

  AI.prototype._facePlayer = function (bot, dt, rate) {
    var p = this.game.player;
    if (!p || !p.pos) return;
    var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
    if (len2(dx, dz) < 0.001) return;
    var yaw = Math.atan2(dx, dz);
    bot.yaw = lerpAngle(bot.yaw, yaw, Math.min(1, dt * (rate || 5)));
    bot.facing = bot.yaw;
  };

  // ---------------------------------------------------------------- damage
  AI.prototype.damage = function (bot, amount, opts) {
    if (!bot || bot.dead || bot.state === 'spawn' || bot.state === 'dead') return 0;
    opts = opts || {};
    var dmg = Math.max(0, amount || 0);
    if (dmg <= 0) return 0;

    if (bot.blindT > 0) dmg *= 1.25;

    // Shieldbot: frontal shield absorbs first.
    if (bot.type === 'shieldbot' && bot.shield > 0 && !opts.ignoreShield) {
      var frontal = true;
      var p = opts.point;
      if (p && p.x !== undefined) {
        var ax = p.x - bot.pos.x, az = p.z - bot.pos.z;
        var al = len2(ax, az);
        if (al > 0.001) {
          var dot = (ax / al) * Math.sin(bot.yaw) + (az / al) * Math.cos(bot.yaw);
          frontal = dot > 0.1;
        }
      }
      if (frontal) {
        var absorbed = Math.min(bot.shield, dmg);
        bot.shield -= absorbed;
        dmg -= absorbed;
        bot.flash = 0.06;
        this._puff(bot.pos, 2, 0xFF8A3D);
        if (bot.shield <= 0) {
          bot.shield = 0;
          this._stagger(bot, 0.9, opts.point, 4);
          this._puff(bot.pos, 10, 0xFF8A3D);
          this._audio('hit', 'shieldbreak');
        }
        if (dmg <= 0.01) return absorbed;
      }
    }

    if (opts.melee) {
      // Axe/katana hits land cleanly; a charged axe breaks a shield outright.
      if (bot.type === 'shieldbot' && bot.shield > 0 && opts.breakShield) {
        dmg += bot.shield;
        bot.shield = 0;
        this._stagger(bot, 0.9, opts.point, 5);
      }
    }

    bot.hp -= dmg;
    bot.flash = 0.06;
    if (opts.point) this._puff(opts.point, 2, 0x15121C);

    var heavy = dmg >= bot.maxHp * 0.25;
    if ((heavy || opts.forceStagger) && !opts.noStagger && bot.state !== 'stagger') {
      if (bot.type !== 'bruiser' || heavy || opts.forceStagger) {
        this._stagger(bot, 0.6, opts.point, Math.max(5.5, opts.knockback || 0));
        if (bot.type === 'bruiser') this._hitStop(35);
      }
    }

    if (bot.hp <= 0) this._kill(bot, opts);
    return dmg;
  };

  AI.prototype._stagger = function (bot, time, point, knock) {
    if (bot.dead) return;
    this._releaseToken(bot);
    if (bot.type === 'hive') bot.coreOpen = false;
    bot.state = 'stagger';
    bot.stateT = 0;
    bot.staggerT = time;
    bot.attackKind = null;
    bot.extend = 0;
    var k = knock || 5;
    if (point) {
      var dx = bot.pos.x - point.x, dz = bot.pos.z - point.z;
      var d = len2(dx, dz);
      if (d > 0.001) {
        bot.knockX = (dx / d) * k;
        bot.knockZ = (dz / d) * k;
      } else {
        // melee passes the bot centre: shove it backwards relative to facing
        bot.knockX = -Math.sin(bot.yaw) * k;
        bot.knockZ = -Math.cos(bot.yaw) * k;
      }
    } else {
      bot.knockX = -Math.sin(bot.yaw) * k;
      bot.knockZ = -Math.cos(bot.yaw) * k;
    }
    this._puff(bot.pos, 4, 0x2B2A33);
  };

  AI.prototype._kill = function (bot, opts) {
    if (bot.dead) return;
    bot.dead = true;
    bot.hp = 0;
    bot.state = 'dead';
    bot.attackKind = null;
    bot.coreOpen = false;
    this._releaseToken(bot);
    var pool = this.pools[bot.type];
    if (pool) this._removeUnit(pool, bot);
    var idx = this.bots.indexOf(bot);
    if (idx >= 0) this.bots.splice(idx, 1);

    this._spawnCorpse(bot);
    var n = 3 + Math.floor(this._rand() * 4);
    this._spawnChunks(bot, n);
    this._puff(bot.pos, 8, 0x15121C);
    if (this.game.audio && typeof this.game.audio.death === 'function') {
      try { this.game.audio.death(bot.type, bot.pos); } catch (e) { /* ignore */ }
    }

    if (bot.killed) return;
    bot.killed = true;
    if (typeof this.game.onBotKilled === 'function') {
      try { this.game.onBotKilled(bot); } catch (e) { /* integrator logs */ }
    }
  };

  AI.prototype._spawnCorpse = function (bot) {
    var pool = this.pools[bot.type];
    if (!pool || !pool.corpseMesh) return;
    var rec = {
      x: bot.pos.x, y: bot.pos.y, z: bot.pos.z, yaw: bot.yaw,
      age: 0, life: 1.45, height: bot.data.height, radius: bot.data.radius
    };
    if (pool.corpses.length >= CORPSE_CAP) pool.corpses.shift();
    pool.corpses.push(rec);
  };

  AI.prototype._spawnChunks = function (bot, count) {
    for (var i = 0; i < count; i++) {
      if (this.chunks.length >= CHUNK_CAP) this.chunks.shift();
      var a = this._rand() * Math.PI * 2;
      var sp = 1.2 + this._rand() * 2.4;
      this.chunks.push({
        x: bot.pos.x + (this._rand() - 0.5) * bot.data.radius,
        y: bot.pos.y + bot.data.height * (0.4 + this._rand() * 0.4),
        z: bot.pos.z + (this._rand() - 0.5) * bot.data.radius,
        vx: Math.cos(a) * sp, vy: 2.4 + this._rand() * 2.8, vz: Math.sin(a) * sp,
        rx: this._rand() * 6, ry: this._rand() * 6, rz: this._rand() * 6,
        sx: 0.7 + this._rand() * 0.8, sy: 0.7 + this._rand() * 0.8, sz: 0.7 + this._rand() * 0.8,
        age: 0, life: 1.1 + this._rand() * 0.4
      });
    }
  };

  AI.prototype._releaseToken = function (bot) {
    bot.token = false;
  };

  AI.prototype._tokenCount = function () {
    var n = 0;
    for (var i = 0; i < this.bots.length; i++) if (this.bots[i].token) n++;
    return n;
  };

  AI.prototype._acquireToken = function (bot) {
    if (bot.token) return true;
    if (this._tokenCount() >= this.tokenMax) return false;
    bot.token = true;
    return true;
  };

  // ---------------------------------------------------------------- update
  AI.prototype.update = function (dt) {
    if (!this._built) return;
    var game = this.game;
    if (!(dt > 0)) { this._sync(); return; }
    if (dt > 0.1) dt = 0.1;
    this._time += dt;
    this._dt = dt;
    this.level = Math.max(1, game.levelIndex || this.level);
    this.tokenMax = 3 + Math.floor(this.level / 5);
    this.hpMul = this.level <= 40 ? 1 + 0.06 * (this.level - 1) : 3.34 + 0.03 * (this.level - 40);
    this.dmgMul = Math.min(3, 1 + 0.04 * (this.level - 1)) * (game.robotDamageScale || 1);

    this._readNoise();

    var player = game.player;
    var playerAlive = !!(player && player.alive);

    // Snapshot: a bomber blast may remove other bots mid-loop. Reused array,
    // no allocation in the hot path.
    var snap = this._snapshot;
    snap.length = 0;
    for (var s = 0; s < this.bots.length; s++) snap.push(this.bots[s]);
    for (var i = 0; i < snap.length; i++) {
      var bot = snap[i];
      if (bot.dead) continue;
      this._updateBot(bot, dt, playerAlive);
    }
    snap.length = 0;

    this._separate();
    this._sync();
    this._updateCorpses(dt);
    this._updateChunks(dt);
    this._updateBolts(dt);
    this._updateJars(dt);
    this._updatePuddles(dt);
    this._updateRings(dt);
    this._updateChute();
  };

  AI.prototype._readNoise = function () {
    var st = this.game.stats;
    var shots = st && typeof st.shots === 'number' ? st.shots : 0;
    if (shots < this._lastShots) this._lastShots = shots; // level reset
    this._noise = shots > this._lastShots;
    this._lastShots = shots;
  };

  AI.prototype._updateBot = function (bot, dt, playerAlive) {
    var game = this.game;
    var p = game.player;
    bot.stateT += dt;
    bot.flash = Math.max(0, bot.flash - dt);
    if (bot.blindT > 0) bot.blindT = Math.max(0, bot.blindT - dt);
    bot.blinded = bot.blindT > 0;
    bot.cool = Math.max(0, bot.cool - dt);

    // perception, staggered every 0.2 s
    bot.losCd -= dt;
    if (bot.losCd <= 0) {
      // keep the 0.2 s cadence but stagger phases across the pack
      bot.losCd = 0.16 + (bot.uid % 5) * 0.02;
      bot.canSee = playerAlive ? this._canSee(bot) : false;
    }

    if (!playerAlive) {
      if (bot.state !== 'idle' && bot.state !== 'spawn') {
        bot.state = 'idle';
        bot.stateT = 0;
        if (bot.type === 'hive') bot.coreOpen = false;
        this._releaseToken(bot);
      }
    }

    // canisters: keep eyes forward while alive
    if (bot.blindT > 0 && bot.state !== 'stagger' && bot.state !== 'dead') {
      if (bot.state !== 'blinded' && bot.state !== 'spawn') {
        bot.state = 'blinded';
        bot.stateT = 0;
        this._releaseToken(bot);
      }
    }

    if (bot.type === 'hive' && playerAlive && bot.state === 'idle' && p && p.pos) {
      var hdx = p.pos.x - bot.pos.x, hdz = p.pos.z - bot.pos.z;
      if (len2(hdx, hdz) < 22) this._enterAlert(bot);
    }

    var dxp = 0, dzp = 0, distP = 999;
    if (p && p.pos) {
      dxp = p.pos.x - bot.pos.x;
      dzp = p.pos.z - bot.pos.z;
      distP = len2(dxp, dzp);
    }

    switch (bot.state) {
      case 'spawn':
        this._spawnUpdate(bot, dt);
        break;
      case 'idle':
        this._idleUpdate(bot, dt, distP);
        break;
      case 'alert':
        this._alertUpdate(bot, dt, playerAlive);
        break;
      case 'blinded':
        this._blindedUpdate(bot, dt);
        break;
      case 'stagger':
        this._staggerUpdate(bot, dt);
        break;
      case 'windup':
        this._windupUpdate(bot, dt, distP);
        break;
      case 'attack':
        if (!playerAlive) {
          bot.state = 'idle'; bot.stateT = 0; this._releaseToken(bot);
        } else if (this._updateAttack(bot, dt, distP)) {
          bot.state = 'recover';
          bot.stateT = 0;
          bot.recoverT = RECOVER[bot.type] || 0.7;
          this._releaseToken(bot);
          bot.cool = bot.type === 'hive'
            ? Math.max(0.1, (bot.data.spawnEvery || 6) - 1.7)
            : (bot.data.cooldown || 1.2);
        }
        break;
      case 'recover':
        bot.lean += (0 - bot.lean) * Math.min(1, dt * 8);
        if (bot.stateT >= (bot.recoverT || 0.7)) {
          bot.state = 'chase'; bot.stateT = 0;
        }
        break;
      case 'chase':
      default:
        this._chaseUpdate(bot, dt, distP);
        break;
    }

    // decay animation and knockback
    if (bot.knockX || bot.knockZ) {
      bot.pos.x += bot.knockX * dt;
      bot.pos.z += bot.knockZ * dt;
      bot.knockX *= Math.max(0, 1 - dt * 7);
      bot.knockZ *= Math.max(0, 1 - dt * 7);
      if (Math.abs(bot.knockX) < 0.05) bot.knockX = 0;
      if (Math.abs(bot.knockZ) < 0.05) bot.knockZ = 0;
      if (game.world && typeof game.world.solveCircle === 'function') {
        game.world.solveCircle(bot.pos, bot.data.radius * 0.92);
      }
    }

    // animation targets
    bot.rotor += dt * (bot.state === 'spawn' ? 6 : 26);
    var lidTarget = bot.coreOpen ? 1 : 0;
    if (!bot.coreOpen && (bot.state === 'windup' || bot.state === 'attack')) {
      if (bot.type === 'bomber' || bot.type === 'hive' || bot.type === 'gunner') lidTarget = 0.28;
    }
    if (bot.type === 'bomber' && bot.state === 'windup') lidTarget = 0.25 + Math.sin(this._time * 40) * 0.15;
    bot.lidOpen += (lidTarget - bot.lidOpen) * Math.min(1, dt * 10);
    var gunTarget = (bot.state === 'windup' || bot.state === 'attack') ? clamp(bot.extend, 0, 1) : 0;
    bot.gunRaise += (gunTarget - bot.gunRaise) * Math.min(1, dt * 9);
    var shieldTarget = (bot.type === 'shieldbot' && bot.shield > 0 &&
      (bot.state === 'windup' || bot.state === 'attack' || bot.state === 'chase')) ? 1 : 0;
    bot.shieldLift += (shieldTarget - bot.shieldLift) * Math.min(1, dt * 8);
    if (bot.state === 'chase') {
      bot.lean += (0 - bot.lean) * Math.min(1, dt * 4);
      bot.roll += (bot.strafe * 0.08 - bot.roll) * Math.min(1, dt * 4);
    } else {
      bot.lean += (0 - bot.lean) * Math.min(1, dt * 8);
      bot.roll += (0 - bot.roll) * Math.min(1, dt * 6);
    }
  };

  AI.prototype._spawnUpdate = function (bot, dt) {
    if (bot.stateT >= 0.8) {
      bot.state = 'idle';
      bot.stateT = 0;
      bot.pos.y = bot.baseY;
      this._puff(bot.pos, 4, 0x2B2A33);
      bot.canSee = this._canSee(bot);
      if (bot.canSee) { bot.state = 'alert'; bot.stateT = 0; }
      return;
    }
    var t = clamp(bot.stateT / 0.8, 0, 1);
    var ease = t * t;
    bot.pos.y = bot.baseY + bot.spawnFrom * (1 - ease);
    bot.rotor += dt * 10;
  };

  AI.prototype._idleUpdate = function (bot, dt, distP) {
    if (bot.canSee) { this._enterAlert(bot); return; }
    // hearing: a gunshot within 20 m wakes it without requiring line of sight
    if (this._noise && distP < 20) { this._enterAlert(bot); return; }
    if (bot.data.speed <= 0) return;

    bot.wanderT -= dt;
    if (bot.wanderT <= 0) {
      bot.wanderT = 1.4 + this._rand() * 2.2;
      var a = this._rand() * Math.PI * 2;
      var rr = this._rand() * 4.5;
      bot.wanderX = bot.homeX + Math.cos(a) * rr;
      bot.wanderZ = bot.homeZ + Math.sin(a) * rr;
    }
    var dx = bot.wanderX - bot.pos.x, dz = bot.wanderZ - bot.pos.z;
    if (len2(dx, dz) > 0.55) {
      this._avoid(bot, dx, dz, _v4);
      this._move(bot, _v4.x, _v4.z, bot.data.speed * 0.4, dt);
    }
  };

  AI.prototype._enterAlert = function (bot) {
    if (bot.state === 'alert' || bot.state === 'chase') return;
    bot.state = 'alert';
    bot.stateT = 0;
    bot.flash = 0.06;
    bot.strafe = this._rand() < 0.5 ? -1 : 1;
    this._puff(bot.pos, 3, AMBER);
  };

  AI.prototype._alertUpdate = function (bot, dt, playerAlive) {
    this._facePlayer(bot, dt, 6);
    if (bot.stateT >= 0.4) {
      bot.state = playerAlive ? 'chase' : 'idle';
      bot.stateT = 0;
    }
  };

  AI.prototype._blindedUpdate = function (bot, dt) {
    bot.yaw += dt * 1.6;
    bot.facing = bot.yaw;
    if (bot.blindT <= 0) {
      bot.state = 'chase';
      bot.stateT = 0;
    }
  };

  AI.prototype._staggerUpdate = function (bot, dt) {
    if (bot.stateT >= (bot.staggerT || 0.6)) {
      bot.state = bot.blindT > 0 ? 'blinded' : 'chase';
      bot.stateT = 0;
    }
  };

  AI.prototype._chaseUpdate = function (bot, dt, distP) {
    var p = this.game.player;
    if (!p || !p.pos || !p.alive) { bot.state = 'idle'; return; }
    var type = bot.type;
    var data = bot.data;
    var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
    var nx = distP > 0.001 ? dx / distP : 0;
    var nz = distP > 0.001 ? dz / distP : 1;

    // Keep-distance robots strafe and back off.
    var keep = data.keepDist;
    var moveX = 0, moveZ = 0;
    var strafing = false;
    var cover = keep ? this._coverMove(bot, dt, keep, p) : 0;
    if (cover === 1) {
      moveX = _coverDir.x; moveZ = _coverDir.z;
    } else if (keep && cover === 0) {
      bot.strafeT -= dt;
      if (bot.strafeT <= 0) {
        bot.strafeT = 1.0 + this._rand() * 1.2;
        bot.strafe *= -1;
      }
      if (distP < keep[0] - 0.5) {
        moveX = -nx + (-nz) * bot.strafe * 0.55;
        moveZ = -nz + (nx) * bot.strafe * 0.55;
      } else if (distP > keep[1] || !bot.canSee) {
        if (bot.canSee) { moveX = nx + (-nz) * bot.strafe * 0.5; moveZ = nz + (nx) * bot.strafe * 0.5; }
        else { this._flow(bot, _v4); moveX = _v4.x; moveZ = _v4.z; }
      } else {
        moveX = -nz * bot.strafe;
        moveZ = nx * bot.strafe;
        strafing = true;
        if (!bot.canSee) { this._flow(bot, _v4); moveX = _v4.x; moveZ = _v4.z; }
      }
    } else if (!keep) {
      if (bot.canSee && distP < 9 && !bot.token && this._tokenCount() >= this.tokenMax) {
        // The attack slots are full: flank instead of piling onto the front.
        var fd = this._flankDirection(bot, p);
        moveX = fd.x; moveZ = fd.z;
      } else if (bot.canSee && distP < 18) { moveX = nx; moveZ = nz; }
      else { this._flow(bot, _v4); moveX = _v4.x; moveZ = _v4.z; }
    }

    if (type === 'crawler') {
      // zigzag while closing
      var zig = Math.sin(this._time * 6 + bot.uid) * 0.45;
      moveX += -nz * zig; moveZ += nx * zig;
    }

    if (type === 'bomber' || type === 'crawler' || type === 'shieldbot') {
      this._avoid(bot, moveX, moveZ, _v5);
      moveX = _v5.x; moveZ = _v5.z;
    }

    var speed = data.speed;
    if (strafing) speed *= 0.8;
    if (moveX || moveZ) this._move(bot, moveX, moveZ, speed, dt);
    else this._facePlayer(bot, dt, 5);

    if (bot.canSee || distP < 3) this._facePlayer(bot, dt, 6);

    // attack decision
    if (bot.cool > 0) return;
    if (this._tokenCount() >= this.tokenMax && !bot.token) return;
    if (!this._canStartAttack(bot, distP)) return;
    if (!this._acquireToken(bot)) return;
    this._beginWindup(bot, distP);
  };

  // Ranged robots (Gunner, Tosser, Drone) take cover when they are spotted and
  // cannot attack yet, hold there, and step out again when they can fire.
  // Returns 0 = no cover behaviour, 1 = moving to cover, 2 = holding cover.
  var _coverDir = { x: 0, z: 0 };
  var _hideEye = new THREE.Vector3(), _hideDir = new THREE.Vector3();
  // Eye-height ray from the player to a candidate cell (chest height), the same
  // kind of test robots use to see the player, so "cover" really breaks sight.
  AI.prototype._hiddenTest = function (px, pz) {
    var world = this.game.world;
    return function (x, z) {
      if (!world || typeof world.raycast !== 'function') return true;
      _hideEye.set(px, 1.55, pz);
      _hideDir.set(x - px, 1.1 - 1.55, z - pz);
      var len = _hideDir.length();
      if (len < 0.01) return false;
      _hideDir.multiplyScalar(1 / len);
      return !!world.raycast(_hideEye, _hideDir, len - 0.25);
    };
  };

  AI.prototype._coverMove = function (bot, dt, keep, p) {
    var z = this.game.zones;
    var needCover = bot.canSee && (bot.cool > 0 || (this._tokenCount() >= this.tokenMax && !bot.token));
    if (needCover) {
      bot.coverHold = 0;
      if (!bot.cover || bot.coverT <= 0) {
        bot.coverT = 0.7;
        bot.cover = (z && z.findCover)
          ? z.findCover(bot.pos.x, bot.pos.z, p.pos.x, p.pos.z, keep[0] - 1.5, keep[1] + 2, 6, this._hiddenTest(p.pos.x, p.pos.z))
          : null;
      }
      bot.coverT -= dt;
      if (!bot.cover) return 0;
      var dx = bot.cover.x - bot.pos.x, dz = bot.cover.z - bot.pos.z;
      var d = len2(dx, dz);
      if (d > 0.45) { _coverDir.x = dx / d; _coverDir.z = dz / d; return 1; }
      return 2;
    }
    if (!bot.cover) return 0;
    if (bot.canSee) { bot.cover = null; return 0; }     // can fire now: leave cover
    bot.coverHold = (bot.coverHold || 0) + dt;          // hidden: hold, then peek
    if (bot.coverHold > 2.4) { bot.cover = null; bot.coverHold = 0; return 0; }
    return 2;
  };

  // Chasers without an attack token circle the player on their assigned flank
  // (about 90 degrees off the player's facing) instead of crowding the front.
  var _flankDir = { x: 0, z: 0 };
  AI.prototype._flankDirection = function (bot, p) {
    if (!bot.flankSide) bot.flankSide = (bot.uid % 2) ? 1 : -1;
    var yaw = p.yaw || 0;
    var fwd = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    var jitter = ((bot.uid % 7) - 3) * 0.12;
    var a = fwd + bot.flankSide * (Math.PI / 2 + jitter);
    var tx = p.pos.x + Math.cos(a) * 4.6;
    var tz = p.pos.z + Math.sin(a) * 4.6;
    var dx = tx - bot.pos.x, dz = tz - bot.pos.z;
    var d = len2(dx, dz);
    if (d < 0.35) { _flankDir.x = 0; _flankDir.z = 0; return _flankDir; }
    _flankDir.x = dx / d; _flankDir.z = dz / d;
    return _flankDir;
  };

  AI.prototype._canStartAttack = function (bot, distP) {
    var type = bot.type;
    var data = bot.data;
    if (type === 'hive') return true;
    if (!bot.canSee) return false;
    if (type === 'bruiser') return distP <= 14;
    if (type === 'bomber') return distP <= 5.5;
    if (type === 'gunner' || type === 'tosser' || type === 'drone') return distP <= data.range;
    return distP <= data.range + 0.5;
  };

  AI.prototype._beginWindup = function (bot, distP) {
    var type = bot.type;
    var data = bot.data;
    bot.state = 'windup';
    bot.stateT = 0;
    bot.extend = 0;
    bot.flash2 = false;
    bot.flash = 0.06;
    bot.attackHit = false;
    bot.windupTotal = Math.max(0.3, data.windup || 0.5);

    if (type === 'bruiser') {
      bot.attackKind = distP > 5.5 ? 'charge' : 'slam';
      if (bot.attackKind === 'charge') bot.windupTotal = 0.9;
    } else if (type === 'gunner') {
      bot.attackKind = 'volley';
    } else if (type === 'bomber') {
      bot.attackKind = 'explode';
      bot.windupTotal = 0.6;
    } else if (type === 'tosser') {
      bot.attackKind = 'lob';
    } else if (type === 'shieldbot') {
      bot.attackKind = 'bash';
      bot.windupTotal = 0.6;
    } else if (type === 'drone') {
      bot.attackKind = 'droneVolley';
      bot.windupTotal = 0.45;
    } else if (type === 'hive') {
      bot.attackKind = 'hiveSpawn';
      bot.windupTotal = Math.max(0.35, data.windup || 0.8);
      bot.coreOpen = true;
    } else {
      bot.attackKind = 'lunge';
      bot.windupTotal = 0.35;
    }

    // store a rough attack direction (snapshot at the tell, so it stays readable)
    var p = this.game.player;
    if (p && p.pos) {
      var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
      var d = len2(dx, dz) || 1;
      bot.attackDir.set(dx / d, 0, dz / d);
    }
    this._puff(bot.pos, 3, AMBER);
  };

  AI.prototype._windupUpdate = function (bot, dt, distP) {
    var p = this.game.player;
    var total = bot.windupTotal;
    bot.extend = clamp(bot.stateT / total, 0, 1);

    if (!bot.flash2 && bot.stateT > total * 0.55) {
      bot.flash2 = true;
      bot.flash = 0.06;
      if (bot.type === 'hive') this._puff(bot.pos, 5, AMBER);
    }

    if (bot.type === 'bomber') {
      if (p && p.pos) {
        var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
        this._avoid(bot, dx, dz, _v4);
        this._move(bot, _v4.x, _v4.z, bot.data.speed, dt);
      }
    } else if (bot.type === 'bruiser' && bot.attackKind === 'charge') {
      // floor-scrape tell: sparks at the feet while the wheels spin up
      if (this._rand() < 0.55) this._puff(bot.pos, 2, 0x2B2A33);
      this._facePlayer(bot, dt, 8);
    } else if (bot.type === 'hive') {
      // lid opens and shows the core while it winds up
    } else if (bot.type === 'gunner' || bot.type === 'tosser' || bot.type === 'drone') {
      this._facePlayer(bot, dt, 7);
    }

    if (bot.stateT >= total) {
      this._startAttack(bot, distP);
    }
  };

  AI.prototype._startAttack = function (bot, distP) {
    var type = bot.type;
    var data = bot.data;
    bot.state = 'attack';
    bot.stateT = 0;
    bot.attackHit = false;
    var p = this.game.player;

    if (type === 'bomber') {
      this._explodeBot(bot);
      return;
    }
    if (type === 'gunner') {
      bot.burstLeft = data.bolts || 3;
      bot.burstT = 0;
      return;
    }
    if (type === 'drone') {
      bot.burstLeft = data.bolts || 4;
      bot.burstT = 0;
      return;
    }
    if (type === 'tosser') {
      this._throwJar(bot);
      return;
    }
    if (type === 'hive') {
      this._hiveSpawn(bot);
      return;
    }
    if (type === 'shieldbot') {
      bot.attackDir.set(Math.sin(bot.yaw), 0, Math.cos(bot.yaw));
      this._audio('botStep', 'shieldbot');
      bot.shieldLift = 1;
      return;
    }
    if (type === 'bruiser') {
      if (bot.attackKind === 'charge') {
        if (p && p.pos) {
          var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
          var d = len2(dx, dz) || 1;
          bot.attackDir.set(dx / d, 0, dz / d);
        }
        this._audio('botStep', 'bruiser');
      } else {
        this._slam(bot);
      }
      return;
    }
    // crawler lunge
    if (p && p.pos) {
      var ldx = p.pos.x - bot.pos.x, ldz = p.pos.z - bot.pos.z;
      var ld = len2(ldx, ldz) || 1;
      bot.attackDir.set(ldx / ld, 0, ldz / ld);
    }
    bot.lean = -0.35;
    this._puff(bot.pos, 3, 0x2B2A33);
  };

  AI.prototype._updateAttack = function (bot, dt, distP) {
    var p = this.game.player;
    var t = bot.type;
    var data = bot.data;

    if (t === 'gunner' || t === 'drone') {
      if (bot.burstLeft > 0) {
        bot.burstT -= dt;
        if (bot.burstT <= 0) {
          bot.burstT = t === 'drone' ? 0.1 : 0.13;
          bot.burstLeft--;
          var bSpeed = data.boltSpeed || (t === 'drone' ? 18 : 22);
          var bDmg = data.boltDamage || (t === 'drone' ? 5 : 6);
          this._fireBolt(bot, bSpeed, bDmg, t === 'drone' ? 1.8 : 1.4);
        }
      }
      return bot.burstLeft <= 0 && bot.stateT > (t === 'drone' ? 0.55 : 0.6);
    }

    if (t === 'crawler') {
      if (!bot.attackHit) {
        bot.pos.x += bot.attackDir.x * 11 * dt;
        bot.pos.z += bot.attackDir.z * 11 * dt;
        if (this.game.world) this.game.world.solveCircle(bot.pos, data.radius * 0.9);
        if (distP < 1.35 && p && Math.abs((p.pos.y + 0.5) - (bot.pos.y + 0.4)) < 1.2) {
          this._hurtPlayer(data.damage * this.dmgMul, bot.pos, bot.name, bot);
          bot.attackHit = true;
          this._puff(p.pos, 3, 0x15121C);
        }
      }
      return bot.stateT > 0.3;
    }

    if (t === 'shieldbot') {
      if (!bot.attackHit) {
        bot.pos.x += bot.attackDir.x * 7.5 * dt;
        bot.pos.z += bot.attackDir.z * 7.5 * dt;
        if (this.game.world) this.game.world.solveCircle(bot.pos, data.radius * 0.9);
        if (distP < 1.9) {
          this._hurtPlayer(data.damage * this.dmgMul, bot.pos, bot.name, bot);
          bot.attackHit = true;
          this._shake(0.8);
        }
      }
      return bot.stateT > 0.36;
    }

    if (t === 'bruiser') {
      if (bot.attackKind === 'charge') {
        if (!bot.attackHit) {
          var step = (data.chargeSpeed || 9.0) * dt;
          var beforeX = bot.pos.x, beforeZ = bot.pos.z;
          bot.pos.x += bot.attackDir.x * step;
          bot.pos.z += bot.attackDir.z * step;
          if (this.game.world) {
            this.game.world.solveCircle(bot.pos, data.radius * 0.95);
          }
          var moved = len2(bot.pos.x - beforeX, bot.pos.z - beforeZ);
          if (distP < 2.1 && p) {
            this._hurtPlayer(30 * this.dmgMul, bot.pos, bot.name, bot);
            bot.attackHit = true;
            this._shake(1.5);
          }
          if (moved < step * 0.35) {
            // hit a shelf/wall: stun and expose
            this._stagger(bot, 0.9, null, 0);
            this._puff(bot.pos, 10, 0x2B2A33);
            this._shake(2);
            this._audio('hit', 'clang');
            return true;
          }
        }
        return bot.stateT > 1.25;
      }
      return true;
    }

    if (t === 'hive') {
      // lid stays open during the spawn animation, then shuts
      if (bot.stateT > 0.8) bot.coreOpen = false;
      return bot.stateT > 1.0;
    }

    return true;
  };

  AI.prototype._slam = function (bot) {
    var p = this.game.player;
    var hit = false;
    if (p && p.pos) {
      var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
      var d = len2(dx, dz);
      if (d < (bot.data.slamRadius || 3.0) && p.grounded) {
        this._hurtPlayer(bot.data.damage * this.dmgMul, bot.pos, bot.name, bot);
        hit = true;
      }
    }
    this._puff(bot.pos, 12, 0x2B2A33);
    this._shake(hit ? 1.5 : 0.7);
    this._audio('hit', 'slam');
    // flat shock ring on the floor
    this._floorRing(bot.pos.x, bot.pos.z, bot.pos.y + 0.04, 3.0, 0.35);
  };

  AI.prototype._floorRing = function (x, z, y, r, life) {
    var ring = null;
    for (var i = 0; i < this.rings.length; i++) if (!this.rings[i].active) { ring = this.rings[i]; break; }
    if (!ring) return;
    ring.active = true;
    ring.x = x; ring.z = z; ring.y = y;
    ring.r = r; ring.t = 0; ring.life = life || 0.4; ring.kind = 'shock';
  };

  AI.prototype._explodeBot = function (bot) {
    var p = this.game.player;
    var R = bot.data.blastRadius || 3.0;
    if (p && p.pos) {
      var dx = p.pos.x - bot.pos.x, dz = p.pos.z - bot.pos.z;
      var dist = len2(dx, dz);
      if (dist < R) {
        var mul = 1 - dist / R;
        this._hurtPlayer(bot.data.damage * this.dmgMul * (0.45 + 0.55 * mul), bot.pos, bot.name, bot);
      }
    }
    // the blast also hurts robots; snapshot because a kill removes an entry
    var others = this.bots.slice();
    for (var i = 0; i < others.length; i++) {
      var other = others[i];
      if (other === bot || other.dead) continue;
      var ox = other.pos.x - bot.pos.x, oz = other.pos.z - bot.pos.z;
      var od = len2(ox, oz);
      if (od < R) {
        this.damage(other, 55 * (1 - od / R), { point: bot.pos, noStagger: false });
      }
    }
    if (this.game.fx && typeof this.game.fx.explosion === 'function') {
      try { this.game.fx.explosion(bot.pos, R); } catch (e) { /* ignore */ }
    }
    this._puff(bot.pos, 14, 0x15121C);
    this._shake(1.5);
    this._audio('explosion');
    this._kill(bot, {});
  };

  AI.prototype._hiveSpawn = function (bot) {
    // prune dead children
    var alive = [];
    for (var i = 0; i < bot.children.length; i++) {
      var c = bot.children[i];
      if (c && !c.dead) alive.push(c);
    }
    bot.children = alive;
    if (alive.length >= (bot.data.maxChildren || 3)) return;
    var a = this._rand() * Math.PI * 2;
    var rr = 1.5 + this._rand();
    var child = this.spawn(bot.data.childType || 'crawler', bot.pos.x + Math.cos(a) * rr, bot.pos.z + Math.sin(a) * rr);
    if (child) {
      child.homeX = bot.pos.x; child.homeZ = bot.pos.z;
      bot.children.push(child);
    }
    this._puff(bot.pos, 8, 0x15121C);
    this._audio('gate');
  };

  // ---------------------------------------------------------------- projectiles
  AI.prototype._fireBolt = function (bot, speed, damage, spreadDeg) {
    var b = null, i;
    for (i = 0; i < BOLT_CAP; i++) {
      var idx = (this._boltCursor + i) % BOLT_CAP;
      if (!this.boltPool[idx].active) {
        b = this.boltPool[idx];
        this._boltCursor = (idx + 1) % BOLT_CAP;
        break;
      }
    }
    if (!b) return;
    var p = this.game.player;
    this._eye(bot, _v1);
    var tx, ty, tz;
    if (p && p.pos) {
      var lead = 0.18;
      tx = p.pos.x + (p.vel ? p.vel.x : 0) * lead;
      ty = p.pos.y + 1.15;
      tz = p.pos.z + (p.vel ? p.vel.z : 0) * lead;
    } else {
      tx = _v1.x + Math.sin(bot.yaw) * 10;
      ty = _v1.y;
      tz = _v1.z + Math.cos(bot.yaw) * 10;
    }
    var dx = tx - _v1.x, dy = ty - _v1.y, dz = tz - _v1.z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dx /= d; dy /= d; dz /= d;
    // dodgeable spread
    var sp = (spreadDeg === undefined ? 1.4 : spreadDeg) * Math.PI / 180;
    var a = (this._rand() - 0.5) * sp;
    var b2 = (this._rand() - 0.5) * sp;
    var cosA = Math.cos(a), sinA = Math.sin(a);
    var nx = dx * cosA - dz * sinA;
    var nz = dx * sinA + dz * cosA;
    var ny = dy + b2;
    var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    b.active = true;
    b.pos.copy(_v1);
    b.vel.set(nx / nl * speed, ny / nl * speed, nz / nl * speed);
    b.life = 2.4;
    b.damage = damage * this.dmgMul;
    b.bot = bot;
    b.owner = 0;
    this._puff(_v1, 2, AMBER);
  };

  AI.prototype._updateBolts = function (dt) {
    var p = this.game.player;
    var game = this.game;
    var count = 0;
    for (var i = 0; i < BOLT_CAP; i++) {
      var b = this.boltPool[i];
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) { b.active = false; continue; }
      var speed = b.vel.length();
      if (speed < 0.001) { b.active = false; continue; }
      _v1.copy(b.pos);
      _v2.copy(b.vel).multiplyScalar(dt);
      var stepLen = _v2.length();
      _v3.copy(_v2).multiplyScalar(1 / stepLen);
      var wall = game.world && game.world.raycast ? game.world.raycast(_v1, _v3, stepLen + 0.05) : null;
      var wallDist = wall ? wall.dist : stepLen + 1;
      var hitSomething = false;

      if (b.owner === 1) {
        // reflected bolt: damage robots
        var hr = this.raycast(_v1, _v3, Math.min(stepLen, wallDist));
        if (hr) {
          this.damage(hr.bot, b.damage, { point: hr.point, core: hr.core, source: 'parry' });
          this._puff(hr.point, 3, AMBER);
          hitSomething = true;
        }
      } else if (p && p.pos && p.alive) {
        var ph = this._rayPlayer(_v1, _v3, Math.min(stepLen, wallDist), p);
        if (ph) {
          var parried = false;
          var w = game.weapons;
          if (w && typeof w.tryParry === 'function') {
            try { parried = !!w.tryParry(b.bot, ph); } catch (e) { parried = false; }
          }
          if (parried) {
            b.owner = 1;
            b.vel.multiplyScalar(-1.5);
            b.damage *= 2;
            b.life = 2.2;
            this._puff(ph, 4, PAPER);
            this._audio('hit', 'parry');
          } else {
            this._hurtPlayer(b.damage, ph, b.bot ? b.bot.name : 'bolt', b.bot);
            this._puff(ph, 3, AMBER);
            hitSomething = true;
          }
        }
      }

      if (wall && wall.dist <= stepLen) {
        this._puff(wall.point, 2, 0x15121C);
        hitSomething = true;
      }
      if (hitSomething) { b.active = false; continue; }
      b.pos.add(_v2);
      count++;
    }
    this.boltMesh.count = count;
    this.boltMesh.visible = count > 0;
    // matrices are written in a second pass so count stays dense
    var slot = 0;
    for (var j = 0; j < BOLT_CAP; j++) {
      var bb = this.boltPool[j];
      if (!bb.active) continue;
      var sp = bb.vel.length() || 1;
      _v1.copy(bb.vel).multiplyScalar(1 / sp);
      _q1.setFromUnitVectors(_up, _v1);
      _mOut.compose(bb.pos, _q1, _v3.set(1, 1, 1));
      this.boltMesh.setMatrixAt(slot++, _mOut);
    }
    if (this.boltMesh.instanceMatrix) this.boltMesh.instanceMatrix.needsUpdate = true;
  };

  AI.prototype._rayPlayer = function (origin, dir, maxDist, p) {
    // vertical capsule, radius 0.35, height 1.7 (brief 4.3)
    var r = 0.36;
    var y0 = p.pos.y + r;
    var y1 = p.pos.y + 1.7 - r;
    var ox = origin.x - p.pos.x, oz = origin.z - p.pos.z;
    var a = dir.x * dir.x + dir.z * dir.z;
    var b = 2 * (ox * dir.x + oz * dir.z);
    var c = ox * ox + oz * oz - r * r;
    var best = maxDist;
    var found = false;
    var t;
    if (a > 1e-8) {
      var disc = b * b - 4 * a * c;
      if (disc >= 0) {
        var sq = Math.sqrt(disc);
        var t0 = (-b - sq) / (2 * a);
        var t1 = (-b + sq) / (2 * a);
        if (t0 > 0 && t0 < best) {
          var y = origin.y + dir.y * t0;
          if (y >= y0 && y <= y1) { best = t0; found = true; }
        }
        if (!found && t1 > 0 && t1 < best) {
          var y2 = origin.y + dir.y * t1;
          if (y2 >= y0 && y2 <= y1) { best = t1; found = true; }
        }
      }
    }
    // caps
    var caps = [y0, y1];
    for (var i = 0; i < 2; i++) {
      _v4.set(p.pos.x, caps[i], p.pos.z);
      var ocx = origin.x - _v4.x, ocy = origin.y - _v4.y, ocz = origin.z - _v4.z;
      var bb = ocx * dir.x + ocy * dir.y + ocz * dir.z;
      var cc = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
      var dd = bb * bb - cc;
      if (dd >= 0) {
        t = -bb - Math.sqrt(dd);
        if (t > 0 && t < best) { best = t; found = true; }
      }
    }
    if (!found) return null;
    _v5.copy(origin).addScaledVector(dir, best);
    return _v5.clone();
  };

  AI.prototype._hurtPlayer = function (amount, point, source, bot) {
    var p = this.game.player;
    if (!p || !p.alive || !p.damage) return;
    var w = this.game.weapons;
    if (w && typeof w.absorbIncoming === 'function') {
      try {
        if (w.absorbIncoming(amount, { source: source, point: point, bot: bot })) return;
      } catch (e) { /* ignore */ }
    }
    try { p.damage(amount, { source: source, point: point, bot: bot }); } catch (e) { /* ignore */ }
  };

  AI.prototype.parryBolts = function (origin, facingDir, radius) {
    var n = 0;
    var r2 = (radius || 3.2) * (radius || 3.2);
    for (var i = 0; i < BOLT_CAP; i++) {
      var b = this.boltPool[i];
      if (!b.active || b.owner !== 0) continue;
      var dx = b.pos.x - origin.x, dz = b.pos.z - origin.z;
      if (dx * dx + dz * dz > r2) continue;
      if (facingDir) {
        var dl = len2(dx, dz) || 1;
        var dot = (dx / dl) * facingDir.x + (dz / dl) * facingDir.z;
        if (dot < 0.15) continue;
      }
      b.owner = 1;
      b.vel.multiplyScalar(-1.5);
      b.damage *= 2;
      b.life = 2.2;
      n++;
    }
    return n;
  };

  AI.prototype._throwJar = function (bot) {
    var jar = null;
    for (var i = 0; i < JAR_CAP; i++) {
      if (!this.jarPool[i].active) { jar = this.jarPool[i]; break; }
    }
    if (!jar) return;
    var p = this.game.player;
    var tx, tz, ty;
    if (p && p.pos) {
      var lead = 0.55;
      tx = p.pos.x + (p.vel ? p.vel.x : 0) * lead;
      tz = p.pos.z + (p.vel ? p.vel.z : 0) * lead;
    } else {
      tx = bot.pos.x + Math.sin(bot.yaw) * 8;
      tz = bot.pos.z + Math.cos(bot.yaw) * 8;
    }
    var zone = this.game.zones;
    if (zone && zone.startZoneInfo && zone.startZoneInfo.size) {
      // keep it on the arena
      tx = clamp(tx, -14.5, 14.5);
      tz = clamp(tz, -14.5, 14.5);
    }
    ty = 0;
    if (this.game.world && this.game.world.groundAt) {
      ty = this.game.world.groundAt(tx, tz, 5) || 0;
    }
    jar.active = true;
    jar.t = 0;
    jar.dur = bot.data.lobAhead || 0.8;
    this._eye(bot, _v1);
    jar.pos.copy(_v1);
    jar.target.set(tx, ty, tz);
    var g = 18;
    jar.vel.set(
      (tx - _v1.x) / jar.dur,
      (ty - _v1.y) / jar.dur + 0.5 * g * jar.dur,
      (tz - _v1.z) / jar.dur
    );
    jar.g = g;
    jar.dps = bot.data.puddleDps || 5;
    jar.puddleR = bot.data.puddleRadius || 2.5;
    jar.puddleTime = bot.data.puddleTime || 2.0;
    jar.ring = this._showRing(tx, tz, ty, 2.5, jar.dur);
    this._audio('shot', 'tosser');
  };

  AI.prototype._updateJars = function (dt) {
    var count = 0;
    var scale = _v3.set(1, 1, 1);
    for (var i = 0; i < JAR_CAP; i++) {
      var j = this.jarPool[i];
      if (!j.active) continue;
      j.t += dt;
      j.vel.y -= j.g * dt;
      j.pos.addScaledVector(j.vel, dt);
      if (j.pos.y <= j.target.y + 0.18 || j.t >= j.dur + 0.1) {
        j.active = false;
        this._spawnPuddle(j.target.x, j.target.z, j.target.y, j);
        this._puff(j.target, 10, 0x15121C);
        this._audio('explosion');
        if (j.ring >= 0) this.rings[j.ring].active = false;
        continue;
      }
      _q1.setFromAxisAngle(_up, this._time * 7 + i);
      _mOut.compose(j.pos, _q1, scale);
      this.jarMesh.setMatrixAt(count++, _mOut);
    }
    this.jarMesh.count = count;
    this.jarMesh.visible = count > 0;
    if (this.jarMesh.instanceMatrix) this.jarMesh.instanceMatrix.needsUpdate = true;
  };

  AI.prototype._showRing = function (x, z, y, r, time) {
    var ring = null, idx = -1;
    for (var i = 0; i < this.rings.length; i++) {
      if (!this.rings[i].active) { ring = this.rings[i]; idx = i; break; }
    }
    if (!ring) return -1;
    ring.active = true;
    ring.kind = 'landing';
    ring.x = x; ring.z = z; ring.y = (y || 0) + 0.04;
    ring.r = r || 2.5;
    ring.t = 0;
    ring.life = time || 0.8;
    return idx;
  };

  AI.prototype._updateRings = function (dt) {
    var count = 0;
    var scale = _v3;
    for (var i = 0; i < this.rings.length; i++) {
      var ring = this.rings[i];
      if (!ring.active) continue;
      ring.t += dt;
      if (ring.t >= ring.life) { ring.active = false; continue; }
      var k = clamp(ring.t / ring.life, 0, 1);
      var s = ring.kind === 'shock' ? ring.r * (0.35 + k * 0.9) : ring.r * (1 + Math.sin(this._time * 12) * 0.06);
      _mOut.makeScale(s, 1, s);
      _mOut.setPosition(ring.x, ring.y, ring.z);
      this.ringMesh.setMatrixAt(count++, _mOut);
    }
    this.ringMesh.count = count;
    this.ringMesh.visible = count > 0;
    if (this.ringMesh.instanceMatrix) this.ringMesh.instanceMatrix.needsUpdate = true;
  };

  AI.prototype._spawnPuddle = function (x, z, y, src) {
    var p = null;
    for (var i = 0; i < PUDDLE_CAP; i++) {
      if (!this.puddles[i].active) { p = this.puddles[i]; break; }
    }
    if (!p) return;
    p.active = true;
    p.x = x; p.z = z; p.y = (y || 0) + 0.035;
    p.radius = (src && src.puddleR) || 2.5;
    p.life = (src && src.puddleTime) || 2.0;
    p.maxLife = p.life;
    p.dps = (src && src.dps) || 5;
    p.tick = 0;
    // impact damage
    var pl = this.game.player;
    if (pl && pl.pos) {
      var dx = pl.pos.x - x, dz = pl.pos.z - z;
      var d = len2(dx, dz);
      if (d < p.radius) this._hurtPlayer(20 * this.dmgMul * (1 - d / p.radius), _v1.set(x, p.y, z), 'Tosser jar', null);
    }
  };

  AI.prototype._updatePuddles = function (dt) {
    var count = 0;
    var pl = this.game.player;
    for (var i = 0; i < PUDDLE_CAP; i++) {
      var p = this.puddles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      if (pl && pl.pos && pl.alive) {
        var dx = pl.pos.x - p.x, dz = pl.pos.z - p.z;
        if (dx * dx + dz * dz < p.radius * p.radius) {
          p.tick -= dt;
          if (p.tick <= 0) {
            p.tick = 0.5;
            this._hurtPlayer((p.dps || 5) * 0.5 * this.dmgMul, _v1.set(p.x, p.y, p.z), 'Ink puddle', null);
          }
        }
      }
      var s = p.radius * (1 - Math.max(0, ((p.maxLife || 2) - p.life) / (p.maxLife || 2)) * 0.08);
      _mOut.makeScale(s, 1, s);
      _mOut.setPosition(p.x, p.y, p.z);
      this.puddleMesh.setMatrixAt(count++, _mOut);
    }
    this.puddleMesh.count = count;
    this.puddleMesh.visible = count > 0;
    if (this.puddleMesh.instanceMatrix) this.puddleMesh.instanceMatrix.needsUpdate = true;
  };

  // ---------------------------------------------------------------- animation sync
  AI.prototype._sync = function () {
    for (var key in this.pools) {
      if (!Object.prototype.hasOwnProperty.call(this.pools, key)) continue;
      var pool = this.pools[key];
      var units = pool.units;
      var meshes = pool.meshes;
      var parts = pool.parts;
      var mr = meshes.length;
      var i, j;
      // per-bot root matrix
      for (i = 0; i < units.length; i++) {
        var bot = units[i];
        var speed = bot.data.speed || 0;
        var bob = 0;
        if (bot.data.flying) {
          bob = Math.sin(this._time * 2.2 + bot.uid) * 0.14;
        } else if (bot.state === 'spawn') {
          bob = 0;
        } else {
          var moving = (bot.state === 'chase' || bot.state === 'windup' || bot.state === 'attack');
          bob = moving ? Math.abs(Math.sin(bot.walk)) * 0.035 : Math.sin(this._time * 2 + bot.uid) * 0.012;
        }
        _v1.set(bot.pos.x, bot.pos.y + bob, bot.pos.z);
        _e1.set(bot.lean, bot.yaw, bot.roll, 'YXZ');
        _q1.setFromEuler(_e1);
        _mRoot.compose(_v1, _q1, _v3.set(1, 1, 1));

        var animOn = pool.anim ? this._animPick(bot, pool) : false;
        for (j = 0; j < parts.length; j++) {
          var part = parts[j];
          if (animOn && part.nodeName) this._partAnim(bot, pool, part, _mPart);
          else this._partLocal(bot, part, _mPart);
          _mOut.multiplyMatrices(_mRoot, _mPart);
          meshes[j].setMatrixAt(i, _mOut);
        }

        var colHex = 0xffffff;
        if (bot.flash > 0) colHex = PAPER;
        else if (bot.blindT > 0) colHex = BLIND_TINT;
        if (colHex !== bot.lastCol) {
          bot.lastCol = colHex;
          _color.setHex(colHex);
          for (j = 0; j < mr; j++) meshes[j].setColorAt(i, _color);
          for (j = 0; j < mr; j++) if (meshes[j].instanceColor) meshes[j].instanceColor.needsUpdate = true;
        }
      }

      for (j = 0; j < mr; j++) {
        meshes[j].count = units.length;
        meshes[j].visible = units.length > 0;
        if (meshes[j].instanceMatrix) meshes[j].instanceMatrix.needsUpdate = true;
      }

      // antenna lamps
      var lamp = pool.lamp;
      var lampCount = 0;
      for (i = 0; i < units.length; i++) {
        var b2 = units[i];
        var on = b2.state === 'alert' || b2.state === 'windup';
        if (!on) continue;
        var pulse = 0.6 + 0.7 * Math.abs(Math.sin(this._time * 16));
        if (pool.lampLocal) {
          var ll = pool.lampLocal, cy2 = Math.cos(b2.yaw), sy2 = Math.sin(b2.yaw);
          _v1.set(b2.pos.x + ll[0] * cy2 + ll[2] * sy2, b2.pos.y + ll[1] + 0.03, b2.pos.z - ll[0] * sy2 + ll[2] * cy2);
          pulse *= 0.55;
        } else {
          _v1.set(b2.pos.x, b2.pos.y + b2.data.height + 0.1, b2.pos.z);
        }
        _mOut.makeScale(pulse, pulse, pulse);
        _mOut.setPosition(_v1.x, _v1.y, _v1.z);
        lamp.setMatrixAt(lampCount++, _mOut);
      }
      lamp.count = lampCount;
      lamp.visible = lampCount > 0;
      if (lamp.instanceMatrix) lamp.instanceMatrix.needsUpdate = true;
    }
  };

  // ------------------------------------------------ GLB action playback (rigid parts)
  // State -> <ROBOT>_<Action> clip, sampled per part node at 30 fps with a 0.15 s
  // crossfade between clips. Walk is phase-locked to the distance walked.
  var _pA = new Float32Array(7), _pB = new Float32Array(7);
  var _aq = new THREE.Quaternion(), _ap = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
  var _xm = new THREE.Matrix4();

  function clipTime(self, bot, pool, name) {
    var c = pool.anim.clips[name];
    if (!c) return 0;
    var d = c.dur, t;
    if (name === 'Walk' && bot.type !== 'drone' && bot.type !== 'hive') {
      var ph = (bot.walk || 0) / (Math.PI * 2);
      t = (ph - Math.floor(ph)) * d;
    } else if (name === 'Windup') {
      t = clamp((bot.stateT || 0) / Math.max(0.05, bot.data.windup || 0.5), 0, 1) * d;
    } else if (name === 'Attack' || name === 'Hit') {
      t = Math.min(bot.stateT || 0, d);
    } else {
      var rate = bot.state === 'blinded' ? 0.5 : 1;
      t = (self._time * rate + bot.uid * 0.37) % d;
    }
    return t;
  }

  AI.prototype._animPick = function (bot, pool) {
    var clips = pool.anim.clips, name = 'Idle';
    switch (bot.state) {
      case 'chase': name = clips.Walk ? 'Walk' : 'Idle'; break;
      case 'windup': name = clips.Windup ? 'Windup' : 'Idle'; break;
      case 'attack': name = clips.Attack ? 'Attack' : 'Idle'; break;
      case 'stagger': name = clips.Hit ? 'Hit' : 'Idle'; break;
      default: name = 'Idle';
    }
    if (bot._clip !== name) {
      if (bot._clip) {
        bot._clipPrev = bot._clip;
        bot._clipPrevT = bot._clipT || 0;
        bot._clipFade = 1;
      }
      bot._clip = name;
    }
    bot._clipT = clipTime(this, bot, pool, name);
    if (bot._clipFade > 0) bot._clipFade = Math.max(0, bot._clipFade - (this._dt || 0.016) / 0.15);
    return true;
  };

  function sampleInto(clip, nodeName, t, rest, out) {
    var a = clip ? clip.data[nodeName] : null;
    if (!a) {
      out[0] = rest.baseX; out[1] = rest.baseY; out[2] = rest.baseZ;
      var q = rest.restQ || [0, 0, 0, 1];
      out[3] = q[0]; out[4] = q[1]; out[5] = q[2]; out[6] = q[3];
      return;
    }
    var f = t * clip.fps, i0 = Math.floor(f), k = f - i0;
    if (i0 >= clip.frames - 1) { i0 = clip.frames - 1; k = 0; }
    if (i0 < 0) { i0 = 0; k = 0; }
    var i1 = Math.min(i0 + 1, clip.frames - 1), o0 = i0 * 7, o1 = i1 * 7;
    for (var c = 0; c < 3; c++) out[c] = a[o0 + c] + (a[o1 + c] - a[o0 + c]) * k;
    var d = a[o0 + 3] * a[o1 + 3] + a[o0 + 4] * a[o1 + 4] + a[o0 + 5] * a[o1 + 5] + a[o0 + 6] * a[o1 + 6];
    var sgn = d < 0 ? -1 : 1, l = 0;
    for (c = 3; c < 7; c++) { out[c] = a[o0 + c] + (a[o1 + c] * sgn - a[o0 + c]) * k; l += out[c] * out[c]; }
    l = Math.sqrt(l) || 1;
    for (c = 3; c < 7; c++) out[c] /= l;
  }

  AI.prototype._partAnim = function (bot, pool, part, out) {
    var clips = pool.anim.clips;
    sampleInto(clips[bot._clip], part.nodeName, bot._clipT, part, _pA);
    var w = bot._clipFade || 0;
    if (w > 0 && bot._clipPrev) {
      sampleInto(clips[bot._clipPrev], part.nodeName, bot._clipPrevT, part, _pB);
      var d = _pA[3] * _pB[3] + _pA[4] * _pB[4] + _pA[5] * _pB[5] + _pA[6] * _pB[6];
      var sg = d < 0 ? -1 : 1, l = 0, c;
      for (c = 0; c < 3; c++) _pA[c] = _pA[c] + (_pB[c] - _pA[c]) * w;
      for (c = 3; c < 7; c++) { _pA[c] = _pA[c] + (_pB[c] * sg - _pA[c]) * w; l += _pA[c] * _pA[c]; }
      l = Math.sqrt(l) || 1;
      for (c = 3; c < 7; c++) _pA[c] /= l;
    }
    _ap.set(_pA[0], _pA[1], _pA[2]);
    _aq.set(_pA[3], _pA[4], _pA[5], _pA[6]);
    out.compose(_ap, _aq, _one);
    // procedural layers the actions leave to the game: rotor spin, the Hive lid core reveal
    if (part.role === 'rotor') {
      out.multiply(_xm.makeRotationY(bot.rotor || 0));
    } else if (part.role === 'lid' && bot.coreOpen) {
      out.multiply(_xm.makeRotationX(-(bot.lidOpen || 0) * 1.25));
    } else if (part.role === 'shield' && bot.type === 'shieldbot' && !(bot.shield > 0)) {
      out.multiply(_xm.makeScale(0.0001, 0.0001, 0.0001));
    }
  };

  AI.prototype._partLocal = function (bot, part, out) {
    var tx = 0, ty = 0, tz = 0;
    var rx = 0, ry = 0, rz = 0;
    var role = part.role;
    if (role === 'leg') {
      var idx = part.roleIndex >= 0 ? part.roleIndex : 0;
      var amp = bot.state === 'chase' || bot.state === 'windup' ? 0.55 : 0.16;
      rx = Math.sin(bot.walk + idx * Math.PI * 0.5) * amp;
    } else if (role === 'lid') {
      rx = -bot.lidOpen * 1.25;
      if (bot.type === 'bomber' && bot.state === 'windup') rx += Math.sin(this._time * 38) * 0.08;
    } else if (role === 'gun') {
      rx = -bot.gunRaise * 0.55;
      if (bot.state === 'attack' && (bot.type === 'gunner' || bot.type === 'drone')) {
        rx += Math.sin(bot.stateT * 40) * 0.06;
      }
      ty = bot.gunRaise * 0.02;
    } else if (role === 'shield') {
      tz = bot.shieldLift * 0.13;
      ty = bot.shieldLift * 0.06;
      rx = -bot.shieldLift * 0.12;
    } else if (role === 'arm') {
      rx = -bot.gunRaise * 1.25;
    } else if (role === 'rotor') {
      ry = bot.rotor;
    } else if (role === 'stack') {
      rx = Math.sin(this._time * 9 + bot.uid) * 0.07;
      rz = Math.cos(this._time * 7 + bot.uid) * 0.05;
    } else if (role === 'body') {
      rx = bot.lean;
      rz = bot.roll;
    }

    _e1.set(part.restX + rx, part.restY + ry, part.restZ + rz, 'YXZ');
    _mRot.makeRotationFromEuler(_e1);
    if (part.yaw) {
      _mPivot.makeRotationY(part.yaw);
      _mRot.premultiply(_mPivot);
    }
    _mPivot.makeTranslation(part.baseX, part.baseY, part.baseZ);
    _mOff.makeTranslation(tx, ty, tz);
    out.copy(_mPivot).multiply(_mRot).multiply(_mOff);
  };

  // ---------------------------------------------------------------- death fx
  AI.prototype._updateCorpses = function (dt) {
    for (var key in this.pools) {
      if (!Object.prototype.hasOwnProperty.call(this.pools, key)) continue;
      var pool = this.pools[key];
      var list = pool.corpses;
      var mesh = pool.corpseMesh;
      var op = pool.corpseOpacity;
      if (!mesh || !op) { list.length = 0; continue; }
      var count = 0;
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        c.age += dt;
        if (c.age >= c.life) continue;
        var pop = c.age < 0.16 ? (c.age / 0.16) * 0.3 : 0.3 - Math.min(0.3, (c.age - 0.16) * 0.5);
        var tilt = Math.min(1, Math.max(0, (c.age - 0.1) / 0.5)) * Math.PI * 0.5;
        var fade = clamp(1 - (c.age - 0.85) / 0.6, 0, 1);
        var sink = Math.max(0, c.age - 0.85) * 0.45;
        _v1.set(c.x, c.y + pop - sink, c.z);
        _e1.set(tilt, c.yaw, 0, 'YXZ');
        _q1.setFromEuler(_e1);
        _mOut.compose(_v1, _q1, _v3.set(1, 1, 1));
        mesh.setMatrixAt(count, _mOut);
        op.array[count] = fade;
        count++;
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
      if (op) op.needsUpdate = true;
      // prune finished
      for (var k = list.length - 1; k >= 0; k--) if (list[k].age >= list[k].life) list.splice(k, 1);
    }
  };

  AI.prototype._updateChunks = function (dt) {
    var count = 0;
    for (var i = 0; i < this.chunks.length; i++) {
      var c = this.chunks[i];
      c.age += dt;
      if (c.age >= c.life) continue;
      c.vy -= 18 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      var ground = 0;
      if (this.game.world && this.game.world.groundAt) ground = this.game.world.groundAt(c.x, c.z, c.y + 0.4) || 0;
      if (c.y < ground + 0.06) {
        c.y = ground + 0.06;
        c.vy = Math.abs(c.vy) * 0.35;
        c.vx *= 0.7; c.vz *= 0.7;
        if (c.vy < 0.4) c.vy = 0;
      }
      c.rx += dt * 5; c.ry += dt * 7;
      _e1.set(c.rx, c.ry, c.rz, 'YXZ');
      _q1.setFromEuler(_e1);
      _mOut.compose(_v1.set(c.x, c.y, c.z), _q1, _v3.set(c.sx, c.sy, c.sz));
      this.chunkMesh.setMatrixAt(count++, _mOut);
    }
    this.chunkMesh.count = count;
    this.chunkMesh.visible = count > 0;
    if (this.chunkMesh.instanceMatrix) this.chunkMesh.instanceMatrix.needsUpdate = true;
  };

  AI.prototype._updateChute = function () {
    var count = 0;
    for (var key in this.pools) {
      if (!Object.prototype.hasOwnProperty.call(this.pools, key)) continue;
      var units = this.pools[key].units;
      for (var i = 0; i < units.length; i++) {
        var bot = units[i];
        if (bot.state !== 'spawn') continue;
        var t = clamp(bot.stateT / 0.8, 0, 1);
        var s = 1 - t * 0.15;
        _v1.set(bot.pos.x, bot.pos.y + bot.data.height + 0.55, bot.pos.z);
        _e1.set(0, this._time * 4 + bot.uid, 0.05 * Math.sin(this._time * 30 + bot.uid), 'YXZ');
        _q1.setFromEuler(_e1);
        _mOut.compose(_v1, _q1, _v3.set(s, 1, s));
        this.chuteMesh.setMatrixAt(count++, _mOut);
        if (count >= CHUTE_CAP) break;
      }
      if (count >= CHUTE_CAP) break;
    }
    this.chuteMesh.count = count;
    this.chuteMesh.visible = count > 0;
    if (this.chuteMesh.instanceMatrix) this.chuteMesh.instanceMatrix.needsUpdate = true;
  };

  AI.prototype._separate = function () {
    var bots = this.bots;
    for (var i = 0; i < bots.length; i++) {
      var a = bots[i];
      if (a.dead || a.data.flying) continue;
      for (var j = i + 1; j < bots.length; j++) {
        var b = bots[j];
        if (b.dead || b.data.flying) continue;
        var dx = b.pos.x - a.pos.x;
        var dz = b.pos.z - a.pos.z;
        var min = (a.data.radius + b.data.radius) * 0.92;
        var d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-6) continue;
        var d = Math.sqrt(d2);
        var overlap = (min - d) * 0.6;
        var nx = dx / d, nz = dz / d;
        a.pos.x -= nx * overlap * 0.5; a.pos.z -= nz * overlap * 0.5;
        b.pos.x += nx * overlap * 0.5; b.pos.z += nz * overlap * 0.5;
        if (this.game.world) {
          this.game.world.solveCircle(a.pos, a.data.radius * 0.9);
          this.game.world.solveCircle(b.pos, b.data.radius * 0.9);
        }
      }
    }
  };

  // ---------------------------------------------------------------- queries
  AI.prototype._rayBot = function (bot, origin, dir, maxDist) {
    var data = bot.data;
    var r = data.radius;
    var maxDist0 = maxDist;
    var rr = Math.min(r, data.height * 0.45);
    var y0 = bot.pos.y + rr;
    var y1 = bot.pos.y + data.height - rr;
    if (y1 < y0 + 0.02) y1 = y0 + 0.02;
    var best = maxDist;
    var bestPoint = null;

    // body cylinder (XZ circle, vertical extent)
    var ox = origin.x - bot.pos.x;
    var oz = origin.z - bot.pos.z;
    var a = dir.x * dir.x + dir.z * dir.z;
    if (a > 1e-8) {
      var b = 2 * (ox * dir.x + oz * dir.z);
      var c = ox * ox + oz * oz - r * r;
      var disc = b * b - 4 * a * c;
      if (disc >= 0) {
        var sq = Math.sqrt(disc);
        var t0 = (-b - sq) / (2 * a);
        var t1 = (-b + sq) / (2 * a);
        var tt = t0 > 0.02 ? t0 : t1;
        if (tt > 0.02 && tt < best) {
          var yy = origin.y + dir.y * tt;
          if (yy >= y0 && yy <= y1) { best = tt; bestPoint = _v4.set(origin.x + dir.x * tt, yy, origin.z + dir.z * tt); }
        }
      }
    }
    // end caps as spheres
    var caps = [y0, y1];
    for (var ci = 0; ci < 2; ci++) {
      _v2.set(bot.pos.x, caps[ci], bot.pos.z);
      _v3.set(origin.x - _v2.x, origin.y - _v2.y, origin.z - _v2.z);
      var bb = _v3.dot(dir);
      var cc = _v3.lengthSq() - r * r;
      var dd = bb * bb - cc;
      if (dd >= 0) {
        var t = -bb - Math.sqrt(dd);
        if (t > 0.02 && t < best) {
          best = t;
          bestPoint = _v4.set(origin.x + dir.x * t, origin.y + dir.y * t, origin.z + dir.z * t);
        }
      }
    }

    // Core sphere: a ray through the weak point wins over the body surface,
    // because the sphere sits inside the capsule. Walls are the caller's job.
    if (!(bot.type === 'hive' && !bot.coreOpen) && !(bot.type === 'shieldbot' && bot.shield > 0)) {
      var cr = clamp(data.radius * 0.4, 0.17, 0.34);
      var cy = bot.pos.y + (data.coreHeight !== undefined ? data.coreHeight : data.height * 0.6);
      var cox = origin.x - bot.pos.x, coy = origin.y - cy, coz = origin.z - bot.pos.z;
      var b2 = cox * dir.x + coy * dir.y + coz * dir.z;
      var c2 = cox * cox + coy * coy + coz * coz - cr * cr;
      var d2 = b2 * b2 - c2;
      if (d2 >= 0) {
        var t2 = -b2 - Math.sqrt(d2);
        if (t2 > 0.02 && t2 < maxDist0) {
          return {
            dist: t2, core: true,
            point: _v4.set(origin.x + dir.x * t2, origin.y + dir.y * t2, origin.z + dir.z * t2).clone()
          };
        }
      }
    }

    if (!bestPoint) return null;
    return { dist: best, core: false, point: bestPoint.clone() };
  };

  AI.prototype.raycast = function (origin, dir, maxDist) {
    if (!origin || !dir) return null;
    var max = maxDist === undefined ? 100 : maxDist;
    var best = null;
    for (var i = 0; i < this.bots.length; i++) {
      var bot = this.bots[i];
      if (bot.dead || bot.state === 'spawn') continue;
      var hit = this._rayBot(bot, origin, dir, max);
      if (!hit) continue;
      if (!best || hit.dist < best.dist) {
        best = { bot: bot, dist: hit.dist, point: hit.point, core: hit.core };
        max = hit.dist;
      }
    }
    return best;
  };

  AI.prototype.spheres = function (center, radius, cb) {
    if (typeof cb !== 'function') return;
    for (var i = 0; i < this.bots.length; i++) {
      var bot = this.bots[i];
      if (bot.dead || bot.state === 'spawn') continue;
      var r = bot.data.radius;
      var rr2 = Math.min(r, bot.data.height * 0.45);
      var y0 = bot.pos.y + rr2, y1 = bot.pos.y + bot.data.height - rr2;
      if (y1 < y0) y1 = y0;
      var y = clamp(center.y, y0, y1);
      var dx = center.x - bot.pos.x;
      var dy = center.y - y;
      var dz = center.z - bot.pos.z;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
      if (d <= radius) cb(bot, d);
    }
  };

  AI.prototype.blind = function (center, radius, sourceFacingDir) {
    if (!center) return 0;
    // A boss caught in the flash staggers instead of blinding (contract 5.3).
    if (this.game.bosses && typeof this.game.bosses.blind === 'function') {
      try { this.game.bosses.blind(center, radius); } catch (e) { /* ignore */ }
    }
    var n = 0;
    var rad = radius || 10;
    for (var i = 0; i < this.bots.length; i++) {
      var bot = this.bots[i];
      if (bot.dead || bot.state === 'spawn') continue;
      var dx = bot.pos.x - center.x, dz = bot.pos.z - center.z;
      var d = len2(dx, dz);
      if (d > rad) continue;
      // line of sight to the flash
      if (this.game.world && this.game.world.raycast && d > 0.2) {
        _v1.set(center.x, center.y + 0.3, center.z);
        _v2.set(bot.pos.x, bot.pos.y + bot.data.height * 0.75, bot.pos.z);
        _v3.copy(_v2).sub(_v1);
        var len = _v3.length();
        _v3.multiplyScalar(1 / len);
        var blocked = len > 0.5 ? this.game.world.raycast(_v1, _v3, len - 0.3) : null;
        if (blocked) continue;
      }
      var facingFlash = true;
      if (d > 0.15) {
        facingFlash = (dx / d) * Math.sin(bot.yaw) + (dz / d) * Math.cos(bot.yaw) > 0.0;
      }
      var dur = facingFlash ? 3.5 : 1.5;
      bot.blindT = Math.max(bot.blindT, dur);
      bot.flash = 0.06;
      this._releaseToken(bot);
      bot.state = 'blinded';
      bot.stateT = 0;
      bot.coreOpen = false;
      n++;
    }
    return n;
  };

  AI.prototype.aliveCount = function () { return this.bots.length; };

  AI.prototype.clear = function () {
    if (!this._built) { this.bots.length = 0; return; }
    for (var key in this.pools) {
      if (!Object.prototype.hasOwnProperty.call(this.pools, key)) continue;
      var pool = this.pools[key];
      pool.units.length = 0;
      pool.corpses.length = 0;
      for (var m = 0; m < pool.meshes.length; m++) {
        pool.meshes[m].count = 0;
        pool.meshes[m].visible = false;
        if (pool.meshes[m].instanceMatrix) pool.meshes[m].instanceMatrix.needsUpdate = true;
      }
      if (pool.corpseMesh) { pool.corpseMesh.count = 0; pool.corpseMesh.visible = false; }
      pool.lamp.count = 0;
      pool.lamp.visible = false;
    }
    this.bots.length = 0;
    this.spawners.length = 0;
    this.chunks.length = 0;
    this.chunkMesh.count = 0;
    this.boltMesh.count = 0;
    this.jarMesh.count = 0;
    this.puddleMesh.count = 0;
    this.ringMesh.count = 0;
    this.chuteMesh.count = 0;
    for (var i = 0; i < BOLT_CAP; i++) this.boltPool[i].active = false;
    for (var j = 0; j < JAR_CAP; j++) this.jarPool[j].active = false;
    for (var k = 0; k < PUDDLE_CAP; k++) this.puddles[k].active = false;
    for (var r = 0; r < RING_CAP; r++) this.rings[r].active = false;
    this._lastShots = this.game.stats && this.game.stats.shots ? this.game.stats.shots : 0;
  };

  NS.game.AI = AI;
})(typeof window !== 'undefined' ? window : globalThis);
