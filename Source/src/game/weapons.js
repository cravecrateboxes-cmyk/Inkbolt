/* INKBOLT — weapon handling, firing, viewmodel, reloads, melee and throwables.
 *
 * Owner: combat.  Data-driven from INK.data.WEAPONS / INK.data.GRENADES and
 * INK.core.damage.  The viewmodel lives in game.vmScene (rendered after
 * clearDepth by render.js); world effects go through INK.game.FX.
 *
 * One rule for this file: the shooting path allocates nothing.  Meshes are
 * pooled, all vectors are module scratch, and per-shot strings are reused.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var DEG = Math.PI / 180;
  var PI2 = Math.PI * 2;
  var CLASS_ORDER = ['pistol', 'smg', 'rifle', 'sniper', 'rocket', 'melee'];
  var MAX_RANGE = 140;
  var DRAW_TIME = 0.3;
  var HOLSTER_TIME = 0.2;
  var SPRING_K = 220;
  var SPRING_D = 18;
  var ROCKET_CAP = 8;
  var GRENADE_CAP = 8;
  var SHELL_CAP = 12;
  var VM_SCALE = 0.8;    // fallback gun scale
  var VM_ARMS = false;   // the full arm rig's forearm reads as a black wedge in first person
  var ARM_SCALE = 0.28;  // only used if VM_ARMS is re-enabled
  // Hip pose: the hand's screen position as NDC (x right, y up) at VM_DEPTH from the viewmodel camera.
  var VM_HIP = [0.58, -0.36];
  var VM_DEPTH = 0.72;
  // Per class: hip scale, and the toe-in (radians) that turns the barrel toward the crosshair.
  var VM_CLASS = {
    pistol: { s: 0.66, yaw: 0.5 }, smg: { s: 0.72, yaw: 0.5 }, rifle: { s: 0.68, yaw: 0.44, x: -0.02 },
    sniper: { s: 0.6, yaw: 0.46, x: -0.02 }, rocket: { s: 0.56, yaw: 0.44, x: -0.02 }, melee: { s: 0.78, yaw: 0.12, px: -0.03 },
    shotgun: { s: 0.66, yaw: 0.44, x: -0.02 }
  };

  var INK = 0x15121C;
  var PAPER = 0xFFFDF7;
  var AMBER = 0xFFB21E;
  var TEAL = 0x12C7B6;
  var HEALTH = 0x5BCF4A;

  var _v0 = new THREE.Vector3();
  var _v1 = new THREE.Vector3();
  var _v2 = new THREE.Vector3();
  var _v3 = new THREE.Vector3();
  var _v4 = new THREE.Vector3();
  var _origin = new THREE.Vector3();
  var _dir = new THREE.Vector3();
  var _dir2 = new THREE.Vector3();
  var _pierceOrigin = new THREE.Vector3();
  var _right = new THREE.Vector3();
  var _up = new THREE.Vector3();
  var _muzzleWorld = new THREE.Vector3();
  var _targetPoint = new THREE.Vector3();
  var _wallPoint = new THREE.Vector3();
  var _blastCenter = new THREE.Vector3();
  var _worldUp = new THREE.Vector3(0, 1, 0);
  var _q1 = new THREE.Quaternion();
  var _q2 = new THREE.Quaternion();
  var _e1 = new THREE.Euler();
  var _m1 = new THREE.Matrix4();

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }

  function byId(list, id) {
    if (!list) return null;
    if (list.byId && list.byId[id]) return list.byId[id];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  var SHOVE = {
    id: 'shove', name: 'Shove', cls: 'melee', mode: 'melee',
    damage: 20, arc: 80, range: 2.2, sound: 'katana',
    windup: 0.06, active: 0.08, recovery: 0.18,
    combo: 0, comboMul: 1, lungeRange: 2.0, lungeAngle: 35, lungeDist: 0.7,
    blockReduction: 0, parryWindow: 0
  };

  // --------------------------------------------------------------- class
  function Weapons(game) {
    this.game = game;
    this.THREE = THREE;

    this.slots = [null, null, null, null, null, null];
    this.currentIndex = -1;
    this.current = null;
    this._slot = null;

    this.mag = 0;
    this.reserve = 0;
    this.reloading = false;
    this.aiming = false;
    this.zoomed = false;
    this.blocking = false;
    this.spread = 0;

    this.grenades = { frag: 0, flash: 0 };
    this.grenade = 'frag';
    this._lastLoadoutGrenade = 'frag';
    this.cooking = false;
    this.cook = 0;

    this._upgrades = (game && game.upgrades) || {};
    this._statsRef = null;
    this._visible = true;
    this._hidden = false;
    this._now = 0;
    this.time = 0;

    this._triggerHeld = false;
    this._aimHeld = false;
    this._firedSincePress = false;
    this._cooldown = 0;
    this._sinceShot = 10;
    this._burstShots = 0;
    this._bursting = false;
    this._burstLeft = 0;
    this._critShot = false;

    this._reloadElapsed = 0;
    this._reloadTime = 0;
    this._reloadPhase = 0;
    this._drawing = false;
    this._drawT = 0;
    this._holstering = false;
    this._holsterT = 0;
    this._pendingIndex = -1;

    this._comboStep = 0;
    this._comboT = 0;
    this._swing = null;
    this._quickActive = false;
    this._quickT = 0;
    this._quickHitDone = false;
    this._quickData = null;
    this._chargeHeld = false;
    this._chargeT = 0;
    this._blockT = 0;
    this._lookScale = 1;
    this._cycleT = 0;
    this._cycleDur = 0;

    this._steadyUse = 0;
    this._steadyRest = 0;
    this._steadyExhausted = false;
    this._steady = false;
    this._swayAimX = 0;
    this._swayAimY = 0;

    this._kickX = 0; this._kickVX = 0;
    this._kickY = 0; this._kickVY = 0;
    this._kickZ = 0; this._kickVZ = 0;
    this._kickRX = 0; this._kickRVX = 0;
    this._kickRY = 0; this._kickRVY = 0;
    this._kickRZ = 0; this._kickRVZ = 0;

    this._prevYaw = 0;
    this._prevPitch = 0;
    this._swayX = 0;
    this._swayY = 0;
    this._bobT = 0;

    this._flashT = 0;
    this._flashScale = 0.12;

    this._shotState = {
      hit: false, body: false, core: false, splatted: false,
      wallPuffs: 0, end: new THREE.Vector3()
    };
    this._meleeBots = [];
    this._meleeDist = [];
    this._meleeDists = [];
    this._meleeCount = 0;
    this._meleeBosses = [];
    this._meleeBossDist = [];
    this._meleeBossCount = 0;

    this._slotInfo = [];

    this._vmRoot = null;
    this._holder = null;
    this._gun = null;
    this._vmGunId = null;
    this._muzzleObj = null;
    this._ejectObj = null;
    this._magObj = null;
    this._magBaseY = 0;
    this._muzzleFlash = null;
    this._shells = [];
    this._handGroup = null;
    this._handType = null;

    this._scopeEl = null;
    this._scopeCtx = null;
    this._scopeVisible = false;

    this._grenadeGeoms = {};
    this._grenadeMats = {};
    this._grenadeEntries = [];
    this._rockets = [];
    this._handThrowT = 0;

    this._fovActive = false;
    this._baseFov = 85;
    this._recoilScale = 1;

    this._buildViewModelRoot();
    this._buildRockets();
    this._buildGrenades();
    this._buildShells();
    this._makeFlashTexture();
    this._hookRender();

    var p = game && game.player;
    if (p) {
      this._prevYaw = p.yaw || 0;
      this._prevPitch = p.pitch || 0;
      this._baseFov = (game.settings && game.settings.fov) || 85;
    }
  }

  // ------------------------------------------------------------- scratch pool
  Weapons.prototype._rand = function () {
    if (this.game && typeof this.game.rng === 'function') return this.game.rng();
    return Math.random();
  };

  Weapons.prototype._audio = function (name, arg) {
    var a = this.game && this.game.audio;
    if (!a) return;
    var fn = a[name];
    if (typeof fn !== 'function') return;
    try {
      if (arguments.length > 1) fn.call(a, arg);
      else fn.call(a);
    } catch (e) { /* audio must never break combat */ }
  };

  Weapons.prototype._hud = function (name, arg) {
    var h = this.game && this.game.hud;
    if (!h || typeof h[name] !== 'function') return;
    try { h[name](arg); } catch (e) { /* HUD may not be mounted */ }
  };

  // =============================================================== viewmodel
  Weapons.prototype._mat = function (hex) {
    if (NS.assets && NS.assets.toon && NS.assets.toon.material) {
      try { return NS.assets.toon.material(hex); } catch (e) { /* fall through */ }
    }
    return new THREE.MeshBasicMaterial({ color: hex });
  };

  Weapons.prototype._worldMat = function () {
    if (NS.assets && NS.assets.toon && NS.assets.toon.worldMaterial) {
      try { return NS.assets.toon.worldMaterial(); } catch (e) { /* fall through */ }
    }
    return new THREE.MeshBasicMaterial({ vertexColors: true });
  };

  Weapons.prototype._buildViewModelRoot = function () {
    if (!this.game || !this.game.vmScene) return;
    var g = this.game;
    this._vmRoot = new THREE.Group();
    this._vmRoot.name = 'weaponsVM';
    g.vmScene.add(this._vmRoot);
    this._holder = new THREE.Group();
    this._holder.name = 'weaponHolder';
    this._vmRoot.add(this._holder);
    this._applyHolderBase(0, 0);
  };

  Weapons.prototype._vmAspect = function () {
    var c = this.game && this.game.vmCamera;
    return c && isFinite(c.aspect) && c.aspect > 0 ? c.aspect : 1.777;
  };

  Weapons.prototype._vmTan = function () {
    var c = this.game && this.game.vmCamera;
    return Math.tan(((c && c.fov) || 58) * 0.5 * DEG);
  };

  // Hip x and y come from the NDC hand target, so the pose follows the aspect ratio.
  // ADS stays centred on the sights.
  // 0 at portrait, 1 at 16:9 and wider. Portrait uses a near-forward gun and a hip
  // further left, so long guns stay out of the centre column.
  Weapons.prototype._vmWide = function () {
    return Math.max(0, Math.min(1, (this._vmAspect() - 0.5) / 0.5));
  };

  Weapons.prototype._vmX = function (aim) {
    // Phone HUD owns the right edge: hold from centre-left, away from slots/ammo.
    if (this._vmAspect() < 0.8) return -0.2 * VM_DEPTH * this._vmTan() * this._vmAspect() * (1 - aim);
    var dx = (this._vmCfg && this._vmCfg.x) || 0;
    // px: an offset that applies only at portrait, where the frame is narrow.
    dx += ((this._vmCfg && this._vmCfg.px) || 0) * (1 - this._vmWide());
    var hx = 0.6 + (VM_HIP[0] - 0.6) * this._vmWide();
    return (hx * VM_DEPTH * this._vmTan() * this._vmAspect() + dx) * (1 - aim);
  };

  Weapons.prototype._vmY = function (aim) {
    var hy = this._vmAspect() < 0.8 ? -0.68 : ((this._vmCfg && this._vmCfg.y) || VM_HIP[1]);
    return hy * VM_DEPTH * this._vmTan() * (1 - aim) - 0.11 * aim;
  };

  Weapons.prototype._vmScale = function () {
    // Portrait narrows the view, so the gun shrinks to stay inside the frame.
    var fit = this._vmAspect() < 0.8 ? 0.6 : Math.max(0.7, Math.min(1, this._vmAspect() / 1.2));
    return ((this._vmCfg && this._vmCfg.s) || VM_SCALE) * fit;
  };

  Weapons.prototype._vmToe = function () {
    // Negative toe turns a left-held muzzle inward, toward the crosshair.
    if (this._vmAspect() < 0.8) return -0.25;
    var y = (this._vmCfg && this._vmCfg.yaw) || 0.06;
    return 0.1 + (y - 0.1) * this._vmWide();
  };

  Weapons.prototype._applyHolderBase = function (aim, sprint) {
    // Local origin is the right hand.  Held in camera space (vmCamera at 0,0,0).
    var h = this._holder;
    if (!h) return;
    h.position.set(this._vmX(aim), this._vmY(aim) - sprint * 0.055, -0.72 + 0.03 * aim + sprint * 0.07);
    h.rotation.set(-0.025 + sprint * 0.12, Math.PI + this._vmToe() * (1 - aim), 0.012 - 0.02 * aim - sprint * 0.08);
  };

  // A compact comic glove around the grip and (for long guns) the fore-grip.
  // The asset arm rig's forearm is deliberately not drawn in first person: at
  // viewmodel distance it reads as a giant black wedge over the frame.
  Weapons.prototype._buildGloves = function (gun, data) {
    if (!gun) return;
    // Blender work gloves (fps-weapons.glb ARMS_*) when the family is loaded
    var WM = NS.assets && NS.assets.weaponmodels;
    if (WM && WM.gloves && gun.userData && gun.userData.source === 'glb') {
      var gl = null;
      try { gl = WM.gloves(gun); } catch (e) { gl = null; }
      if (gl && gl.length) {
        for (var gi = 0; gi < gl.length; gi++) gun.add(gl[gi]);
        return;
      }
    }
    var geoms = [];
    var GUN = 0x2B2A33;
    var AMBER = 0xFFB21E;
    var boxGeom = NS.assets && NS.assets.geom && NS.assets.geom.boxGeom;
    var merge = NS.assets && NS.assets.geom && NS.assets.geom.merge;
    var self = this;

    function addBox(list, w, h, d, x, y, z, hex, rx, rz) {
      var g;
      if (boxGeom) {
        try { g = boxGeom(w, h, d, hex, 0.01); } catch (e) { g = null; }
      }
      if (!g) g = new THREE.BoxGeometry(w, h, d);
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      g.translate(x, y, z);
      list.push(g);
    }

    // Right glove wrapping the pistol grip (origin = hand). Keep it compact:
    // a first-person hand that fills the frame is worse than no hand at all.
    addBox(geoms, 0.04, 0.05, 0.042, 0.0, -0.03, 0.0, GUN, 0, 0);
    addBox(geoms, 0.016, 0.024, 0.024, 0.026, -0.025, 0.015, GUN, 0, -0.18);
    addBox(geoms, 0.018, 0.032, 0.024, -0.023, -0.03, 0.01, GUN, 0, 0.2);
    addBox(geoms, 0.045, 0.018, 0.032, 0.0, -0.068, 0.0, AMBER, 0, 0);

    if (!geoms.length) return;
    var merged = null;
    if (merge && geoms.length > 1) {
      try { merged = merge(geoms); } catch (e) { merged = null; }
    }
    var mat = this._worldMat();
    if (merged) {
      var mesh = new THREE.Mesh(merged, mat);
      mesh.frustumCulled = false;
      gun.add(mesh);
    } else {
      for (var i = 0; i < geoms.length; i++) {
        var m = new THREE.Mesh(geoms[i], mat);
        m.frustumCulled = false;
        gun.add(m);
      }
    }
  };

  Weapons.prototype._fallbackWeapon = function (data) {
    var grp = new THREE.Group();
    grp.name = 'fallback_' + data.id;
    var len = data.cls === 'pistol' ? 0.26 : data.cls === 'sniper' ? 0.7 : data.cls === 'rocket' ? 0.58 : data.cls === 'melee' ? 0.72 : 0.48;
    var bodyMat = this._mat(0x2B2A33);
    var accentMat = this._mat(0xFFB21E);
    var paperMat = this._mat(0xFFFDF7);
    function box(w, h, d, x, y, z, mat) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      grp.add(m);
      return m;
    }
    if (data.cls === 'melee') {
      box(0.035, 0.045, len * 0.42, 0, 0, len * 0.15, bodyMat);
      var blade = box(0.014, 0.13, len * 0.7, 0, 0.02, len * 0.55, data.id === 'katana' ? paperMat : bodyMat);
      blade.rotation.x = 0.04;
      if (data.id === 'fireaxe') box(0.03, 0.25, 0.16, 0, 0.1, len * 0.78, bodyMat);
    } else {
      box(0.07, 0.085, len * 0.48, 0, 0.01, len * 0.22, bodyMat);
      box(0.045, 0.045, len * 0.42, 0, 0.02, len * 0.65, bodyMat);
      box(0.055, 0.17, 0.075, 0, -0.11, 0.05, bodyMat);
      box(0.06, 0.05, 0.12, 0, -0.06, len * 0.25, data.cls === 'rocket' ? accentMat : bodyMat);
      box(0.012, 0.02, len * 0.5, 0.036, 0.025, len * 0.42, accentMat);
      if (data.id === 'needle' || data.id === 'longtom') {
        box(0.034, 0.034, len * 0.36, 0, 0.075, len * 0.28, bodyMat);
        box(0.043, 0.043, 0.02, 0, 0.075, len * 0.46, accentMat);
      }
    }
    grp.userData = {
      id: data.id, cls: data.cls,
      muzzle: new THREE.Vector3(0, 0.045, len * 0.94),
      eject: new THREE.Vector3(0.045, 0.05, len * 0.22),
      length: len,
      mag: new THREE.Group()
    };
    return grp;
  };

  Weapons.prototype._fallbackArms = function () {
    var grp = new THREE.Group();
    var gunMat = this._mat(0x2B2A33);
    var cuffMat = this._mat(0xFFB21E);
    var handMat = this._mat(0x2B2A33);
    function limb(x, y, z, rx, ry, rz) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.3), gunMat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      grp.add(m);
      var cuff = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.05), cuffMat);
      cuff.position.set(x, y, z + 0.09);
      cuff.rotation.set(rx, ry, rz);
      grp.add(cuff);
      var hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.1), handMat);
      hand.position.set(x * 0.7, y * 0.8, z - 0.03);
      grp.add(hand);
    }
    limb(0.08, -0.08, -0.1, 0.25, -0.35, 0);
    limb(-0.12, -0.04, -0.08, 0.1, 0.55, 0);
    grp.userData = { handR: grp, handL: grp };
    return grp;
  };

  Weapons.prototype._findSocket = function (gun, vectorName, groupName) {
    var ud = gun.userData || {};
    if (ud[vectorName] && ud[vectorName].isVector3) {
      var o = new THREE.Object3D();
      o.position.copy(ud[vectorName]);
      gun.add(o);
      return o;
    }
    if (ud[vectorName] && ud[vectorName].isObject3D) return ud[vectorName];
    var needle = String(groupName || vectorName).toUpperCase();
    var found = null;
    gun.traverse(function (o) {
      if (found) return;
      if (o.name && o.name.toUpperCase().indexOf(needle) >= 0) found = o;
    });
    return found;
  };

  Weapons.prototype._makeFlashTexture = function () {
    if (this._flashTex || !root.document) return;
    var c = root.document.createElement('canvas');
    c.width = c.height = 64;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    ctx.translate(32, 32);
    ctx.fillStyle = '#FFFDF7';
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * PI2;
      var r = i % 2 === 0 ? 31 : 9;
      var x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFB21E';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, PI2);
    ctx.fillStyle = '#FFB21E';
    ctx.fill();
    var tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._flashTex = tex;
  };

  Weapons.prototype._clearViewModel = function () {
    if (!this._holder) return;
    if (this._muzzleFlash && this._muzzleFlash.material) {
      try { this._muzzleFlash.material.dispose(); } catch (e) { /* ignore */ }
    }
    this._muzzleFlash = null;
    this._muzzleObj = null;
    this._ejectObj = null;
    this._magObj = null;
    if (this._vmMixer) this._vmMixer.stopAllAction();
    this._vmMixer = null;
    this._gun = null;
    while (this._holder.children.length) this._holder.remove(this._holder.children[0]);
  };

  Weapons.prototype._buildViewModelFor = function (slot) {
    if (!this._holder) return;
    this._clearViewModel();
    var data = slot.data;
    var gun = null;
    if (NS.assets && NS.assets.weaponmodels && NS.assets.weaponmodels.build) {
      try { gun = NS.assets.weaponmodels.build(data.id); } catch (e) { gun = null; }
    }
    if (!gun || !gun.isObject3D) gun = this._fallbackWeapon(data);
    var arms = null;
    if (NS.assets && NS.assets.weaponmodels && NS.assets.weaponmodels.arms) {
      try { arms = NS.assets.weaponmodels.arms(data.id); } catch (e) { arms = null; }
    }
    if (!arms || !arms.isObject3D) arms = this._fallbackArms();

    this._vmCfg = VM_CLASS[data.cls] || VM_CLASS.pistol;
    gun.scale.setScalar(this._vmScale());
    arms.scale.setScalar(ARM_SCALE);
    arms.position.set(0, 0, 0);
    if (arms.userData && arms.userData.handL) {
      arms.userData.handL.position.multiplyScalar(VM_SCALE / ARM_SCALE);
    }
    arms.visible = VM_ARMS;
    if (!VM_ARMS) this._buildGloves(gun, data);
    this._holder.add(arms);
    this._holder.add(gun);
    this._gun = gun;
    this._vmGunId = data.id;

    this._muzzleObj = this._findSocket(gun, 'muzzle', 'muzzle');
    if (!this._muzzleObj) {
      this._muzzleObj = new THREE.Object3D();
      this._muzzleObj.position.set(0, 0.05, 0.45);
      gun.add(this._muzzleObj);
    }
    this._ejectObj = this._findSocket(gun, 'eject', 'eject');
    this._magObj = (gun.userData && gun.userData.mag && gun.userData.mag.isObject3D) ? gun.userData.mag : null;
    this._magBaseY = this._magObj ? this._magObj.position.y : 0;
    // GLB weapons animate their own parts (slide, bolt, mag, hatch) with Blender actions
    this._vmMixer = (gun.userData && gun.userData.mixer) || null;
    if (this._vmMixer) this._magObj = null;

    this._makeFlashTexture();
    var mat = new THREE.SpriteMaterial({
      map: this._flashTex || null,
      color: this._flashTex ? 0xffffff : AMBER,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    var spr = new THREE.Sprite(mat);
    spr.visible = false;
    spr.renderOrder = 12;
    var size = data.cls === 'pistol' ? 0.105 : data.cls === 'shotgun' ? 0.2 : data.cls === 'rifle' ? 0.14 : data.cls === 'sniper' ? 0.17 : 0.16;
    this._flashScale = size;
    spr.scale.set(size, size, 1);
    this._muzzleObj.add(spr);
    this._muzzleFlash = spr;

    this._applyHolderBase(0, 0);
    this._holder.visible = this._visible;
    this._drawing = false;
    this._drawT = 0;
    this._holstering = false;
    this._holsterT = 0;
    this._kickX = this._kickY = this._kickZ = 0;
    this._kickVX = this._kickVY = this._kickVZ = 0;
    this._kickRX = this._kickRY = this._kickRZ = 0;
    this._kickRVX = this._kickRVY = this._kickRVZ = 0;
    this._flashT = 0;
  };

  // ============================================================== loadout
  Weapons.prototype._newSlot = function (index, data, oldSlot, refill) {
    var upg = this._upgrades || {};
    var magSize = data.mag || 0;
    if (NS.core && NS.core.upgrades && NS.core.upgrades.applyMag) {
      magSize = NS.core.upgrades.applyMag(magSize, upg.mag || 0);
    } else {
      magSize = Math.ceil(magSize * (1 + 0.2 * (upg.mag || 0)));
    }
    if (magSize < 1 && data.cls !== 'melee') magSize = 1;
    var mag = magSize;
    var reserve = data.reserve;
    if (oldSlot && !refill && oldSlot.data.id === data.id) {
      mag = Math.min(oldSlot.mag, magSize);
      reserve = oldSlot.reserve;
    }
    return {
      index: index,
      cls: data.cls,
      data: data,
      magSize: magSize,
      baseReserve: data.reserve,
      mag: mag,
      reserve: reserve
    };
  };

  Weapons.prototype._clearProjectiles = function () {
    var i;
    for (i = 0; i < this._rockets.length; i++) {
      this._rockets[i].active = false;
      this._rockets[i].mesh.visible = false;
    }
    for (i = 0; i < this._grenadeEntries.length; i++) {
      this._grenadeEntries[i].active = false;
      this._grenadeEntries[i].mesh.visible = false;
    }
    for (i = 0; i < this._shells.length; i++) {
      this._shells[i].active = false;
      this._shells[i].mesh.visible = false;
    }
    this.cooking = false;
    this.cook = 0;
    this._handThrowT = 0;
    if (this._handGroup) this._handGroup.visible = false;
  };

  Weapons.prototype.buildLoadout = function (loadout, upgrades) {
    var game = this.game || {};
    loadout = loadout || game.loadout || {};
    this._clearProjectiles();
    this._upgrades = upgrades || game.upgrades || this._upgrades || {};

    // A brand new level attempt (game.startLevel replaces stats) refills ammo.
    // A Bench purchase calls buildLoadout with the same stats object, so it
    // preserves the magazine the player was carrying.
    var newAttempt = game.stats !== this._statsRef;
    this._statsRef = game.stats;

    var oldSlots = this.slots || [];
    var oldById = {};
    var oldCurrentId = this.current ? this.current.id : null;
    var i;
    for (i = 0; i < oldSlots.length; i++) {
      if (oldSlots[i]) oldById[oldSlots[i].data.id] = oldSlots[i];
    }

    var slots = [null, null, null, null, null, null];
    for (i = 0; i < CLASS_ORDER.length; i++) {
      var cls = CLASS_ORDER[i];
      var id = loadout[cls];
      if (!id) continue;
      var data = byId(NS.data && NS.data.WEAPONS, id);
      if (!data) continue;
      slots[i] = this._newSlot(i, data, oldById[id], newAttempt);
    }
    this.slots = slots;

    this._cancelReload();
    this.reloading = false;
    this._bursting = false;
    this._burstLeft = 0;
    this._swing = null;
    this._quickActive = false;
    this._chargeHeld = false;
    this.zoomed = false;
    this.aiming = false;
    this.blocking = false;
    this._aimHeld = false;
    this._setLookScale(1);
    this._resetFov();
    this._refreshGrenadeMax(newAttempt);
    if ((loadout.grenade === 'frag' || loadout.grenade === 'flash') &&
        (newAttempt || loadout.grenade !== this._lastLoadoutGrenade)) {
      this.grenade = loadout.grenade;
    }
    if (loadout.grenade === 'frag' || loadout.grenade === 'flash') this._lastLoadoutGrenade = loadout.grenade;

    // Keep the same weapon equipped if it is still owned.
    var nextIndex = -1;
    if (oldCurrentId) {
      for (i = 0; i < slots.length; i++) {
        if (slots[i] && slots[i].data.id === oldCurrentId) { nextIndex = i; break; }
      }
    }
    if (nextIndex < 0) {
      for (i = 0; i < slots.length; i++) {
        if (slots[i]) { nextIndex = i; break; }
      }
    }

    if (nextIndex >= 0) {
      var oldId = oldCurrentId;
      this._activateSlot(nextIndex, false);
      if (oldId !== this.current.id) {
        this._drawing = false;
        this._drawT = 0;
      }
    } else {
      this.currentIndex = -1;
      this.current = null;
      this._slot = null;
      this.mag = 0;
      this.reserve = 0;
      this._clearViewModel();
    }
    this._refreshSlotInfo();
    if (newAttempt) this.addAmmo();
  };

  Weapons.prototype._refreshGrenadeMax = function (newAttempt) {
    var cans = (this._upgrades && this._upgrades.cans) || 0;
    var oldMax = this._grenadeMax || { frag: 3, flash: 2 };
    var fragMax = 3 + cans;
    var flashMax = 2 + cans;
    var list = NS.data && NS.data.GRENADES;
    if (list) {
      var f = byId(list, 'frag'), fl = byId(list, 'flash');
      if (f) fragMax = (f.carry || 3) + cans;
      if (fl) flashMax = (fl.carry || 2) + cans;
    }
    this._grenadeMax = { frag: fragMax, flash: flashMax };
    if (newAttempt) {
      this.grenades.frag = fragMax;
      this.grenades.flash = flashMax;
    } else {
      // Spare Cans: the newly bought capacity arrives full.
      if (this.grenades.frag < fragMax) this.grenades.frag = fragMax;
      if (this.grenades.flash < flashMax) this.grenades.flash = flashMax;
      this.grenades.frag = Math.min(this.grenades.frag, fragMax);
      this.grenades.flash = Math.min(this.grenades.flash, flashMax);
    }
    if (!this.grenades.frag && !this.grenades.flash) {
      // never leave the HUD without a valid selected type
      this.grenade = 'frag';
    }
  };

  Weapons.prototype.addAmmo = function (weaponId) {
    var i;
    for (i = 0; i < this.slots.length; i++) {
      var s = this.slots[i];
      if (!s) continue;
      if (weaponId && s.data.id !== weaponId) continue;
      s.mag = s.magSize;
      s.reserve = s.baseReserve;
    }
    if (!weaponId) {
      var max = this._grenadeMax || { frag: 3, flash: 2 };
      this.grenades.frag = max.frag;
      this.grenades.flash = max.flash;
    }
    this._syncAmmo();
  };

  Weapons.prototype._syncAmmo = function () {
    if (!this._slot) return;
    this.mag = this._slot.mag;
    this.reserve = this._slot.reserve;
  };

  Weapons.prototype._activateSlot = function (index, draw) {
    var slot = this.slots[index];
    if (!slot) return;
    this._cancelReload();
    this._cancelSwing();
    this.currentIndex = index;
    this._slot = slot;
    this.current = slot.data;
    this._aimHeld = false;
    this._syncAmmo();
    this._bursting = false;
    this._burstLeft = 0;
    this._cooldown = 0;
    this._triggerHeld = false;
    this._chargeHeld = false;
    this.zoomed = false;
    this.aiming = false;
    this.blocking = false;
    this._fovActive = false;
    this._setLookScale(1);
    this._resetFov();
    if (this._scopeEl) this._scopeEl.style.display = 'none';
    if (!this._gun || this._vmGunId !== slot.data.id) this._buildViewModelFor(slot);
    else this._applyHolderBase(0, 0);
    this._drawing = !!draw;
    this._drawT = 0;
    if (draw) this._vmClip('Draw');
    this._holstering = false;
    this._holsterT = 0;
    this._pendingIndex = -1;
    this._refreshSlotInfo();
  };

  Weapons.prototype.equip = function (slotIndex) {
    slotIndex = Number(slotIndex);
    if (!isFinite(slotIndex)) return;
    var idx = Math.floor(slotIndex);
    if (idx === 6) { this.setGrenade('frag'); return; }
    if (idx === 7) { this.setGrenade('flash'); return; }
    if (idx < 0 || idx >= this.slots.length) return;
    if (!this.slots[idx]) return;
    if (this._pendingIndex === idx) return;
    if (idx === this.currentIndex) return;
    this._cancelReload();
    this._cancelSwing();
    this._chargeHeld = false;
    this._triggerHeld = false;
    this.cooking = false;
    this.cook = 0;
    if (this._handGroup) this._handGroup.visible = false;
    if (this.zoomed) this._forceUnscope();
    this._pendingIndex = idx;
    if (this.currentIndex >= 0 && this._holder && this._gun) {
      this._holstering = true;
      this._holsterT = 0;
    } else {
      this._activateSlot(idx, true);
    }
  };

  Weapons.prototype.cycle = function (dir) {
    if (!dir) return;
    var step = dir > 0 ? 1 : -1;
    var start = this.currentIndex < 0 ? 0 : this.currentIndex;
    for (var i = 1; i <= this.slots.length; i++) {
      var idx = (start + step * i + this.slots.length * 4) % this.slots.length;
      if (this.slots[idx]) { this.equip(idx); return; }
    }
  };

  Weapons.prototype._refreshSlotInfo = function () {
    this._slotInfo.length = 0;
    for (var i = 0; i < this.slots.length; i++) {
      var s = this.slots[i];
      if (!s) continue;
      this._slotInfo.push({
        id: s.data.id,
        name: s.data.name,
        active: i === this.currentIndex,
        key: i + 1
      });
    }
  };

  Weapons.prototype.slotInfo = function () {
    for (var i = 0; i < this._slotInfo.length; i++) {
      var s = this.slots[this._slotInfo[i].key - 1];
      this._slotInfo[i].active = !!s && s.index === this.currentIndex;
    }
    return this._slotInfo;
  };

  Weapons.prototype.hide = function () {
    this._visible = false;
    this._hidden = true;
    this.triggerUp();
    this.setAim(false);
    this._forceUnscope();
    this.cooking = false;
    this.cook = 0;
    this._chargeHeld = false;
    this._swing = null;
    this._quickActive = false;
    this._bursting = false;
    if (this._holder) this._holder.visible = false;
    if (this._handGroup) this._handGroup.visible = false;
    if (this._scopeEl) this._scopeEl.style.display = 'none';
  };

  Weapons.prototype.show = function () {
    this._visible = true;
    this._hidden = false;
    if (this.game && this.game.state === 'title') this._clearProjectiles();
    if (this._holder) this._holder.visible = true;
    if (!this._gun && this._slot) this._buildViewModelFor(this._slot);
  };

  // ================================================================ aiming
  Weapons.prototype.setAim = function (want) {
    want = !!want;
    if (this._aimHeld === want) return;
    this._aimHeld = want;
    var w = this.current;
    if (!w) { this.aiming = false; this.blocking = false; return; }

    if (!want) {
      if (w.cls === 'sniper' && this.zoomed) {
        // Scope is a toggle: releasing the button keeps the scope up.
        return;
      }
      this.aiming = false;
      this.blocking = false;
      return;
    }

    if (w.cls === 'sniper' && w.zoom) {
      if (this.zoomed) {
        this.zoomed = false;
        this.aiming = false;
        this._setLookScale(1);
        this._fovActive = true;
      } else {
        this._baseFov = (this.game.settings && this.game.settings.fov) || 85;
        this.zoomed = true;
        this.aiming = true;
        this._setLookScale(1 / (w.zoom || 3.5));
        this._fovActive = true;
        this._drawScope();
        if (this._scopeEl && this.game.state === 'play') this._scopeEl.style.display = 'block';
      }
      return;
    }

    this.aiming = true;
    this._fovActive = true;
    if (w.cls === 'melee' && w.blockReduction) {
      this.blocking = true;
      this._blockT = 0;
      if (this.game.ai && this.game.ai.parryBolts && this.game.player) {
        var look = _dir;
        if (this.game.player.getViewDir) this.game.player.getViewDir(look);
        try { this.game.ai.parryBolts(this.game.player.pos, look, 3.2); } catch (e) { /* ignore */ }
      }
    } else {
      this.blocking = false;
    }
  };

  Weapons.prototype._setLookScale = function (v) {
    if (Math.abs(this._lookScale - v) < 0.0001) return;
    this._lookScale = v;
    var p = this.game && this.game.player;
    if (p && p.setJumpLookSens) {
      try { p.setJumpLookSens(v); } catch (e) { /* ignore */ }
    }
  };

  Weapons.prototype._resetFov = function () {
    var cam = this.game && this.game.camera;
    if (!cam) return;
    var base = (this.game.settings && this.game.settings.fov) || 85;
    this._baseFov = base;
    if (Math.abs(cam.fov - base) > 0.001) {
      cam.fov = base;
      cam.updateProjectionMatrix();
    }
    this._fovActive = false;
  };

  Weapons.prototype._forceUnscope = function () {
    if (this.zoomed) {
      this.zoomed = false;
      this.aiming = false;
      this._setLookScale(1);
    }
    if (this._scopeEl) this._scopeEl.style.display = 'none';
    this._fovActive = false;
    this._resetFov();
  };

  Weapons.prototype._updateFov = function (dt) {
    var cam = this.game.camera;
    if (!cam) return;
    if (!this._fovActive) {
      this._baseFov = cam.fov;
      return;
    }
    var w = this.current;
    var target = this._baseFov;
    if (this.zoomed && w && w.zoom) target = this._baseFov / w.zoom;
    else if (this.aiming && w) target = this._baseFov * (w.id === 'longtom' ? 0.67 : 0.85);
    var speed = this.zoomed ? 20 : 14;
    var k = 1 - Math.exp(-dt * speed);
    cam.fov += (target - cam.fov) * k;
    if (Math.abs(cam.fov - target) < 0.01) {
      cam.fov = target;
      if (!this.aiming && !this.zoomed) this._fovActive = false;
    }
    cam.updateProjectionMatrix();
    this._updateScopeSteady(dt);
  };

  Weapons.prototype._updateScopeSteady = function (dt) {
    var w = this.current;
    if (!this.zoomed || !w) {
      this._steady = false;
      this._steadyUse = 0;
      this._steadyRest = 0;
      this._steadyExhausted = false;
      return;
    }
    var held = this.game.input && this.game.input.held('sprint');
    if (this._steadyExhausted) {
      this._steady = false;
      if (!held) {
        this._steadyRest += dt;
        if (this._steadyRest >= 1) {
          this._steadyExhausted = false;
          this._steadyUse = 0;
          this._steadyRest = 0;
        }
      }
    } else if (held) {
      this._steadyUse += dt;
      this._steady = true;
      if (this._steadyUse >= (w.steadyTime || 2.0)) {
        this._steadyExhausted = true;
        this._steady = false;
      }
    } else {
      this._steady = false;
      this._steadyUse = Math.max(0, this._steadyUse - dt * 1.5);
    }
    var sw = this._steady ? 0 : (w.sway || 0.15);
    this._swayAimY = sw * Math.sin(this.time * PI2 * 0.5);
    this._swayAimX = sw * Math.sin(this.time * PI2 * 0.25 + 1.0);
  };

  // ================================================================= spread
  Weapons.prototype._computeSpread = function () {
    var w = this.current;
    if (!w || w.cls === 'melee') { this.spread = 0; return; }
    if (this.zoomed) { this.spread = 0; return; }
    var base = this.aiming ? w.spreadAim : w.spreadHip;
    var p = this.game.player;
    if (p) {
      var vx = p.vel ? p.vel.x : 0;
      var vz = p.vel ? p.vel.z : 0;
      var moving = Math.sqrt(vx * vx + vz * vz) > 1.0;
      if (!p.grounded) base *= 2.0;
      else if (moving) base *= 1.5;
    }
    var upg = this._upgrades || {};
    var spreadLvl = upg.spread || 0;
    if (NS.core && NS.core.upgrades && NS.core.upgrades.spreadMul) base *= NS.core.upgrades.spreadMul(spreadLvl);
    else base *= Math.max(0.1, 1 - 0.12 * spreadLvl);
    if (this._sinceShot >= 0.4) base *= 0.25;
    this.spread = Math.max(0, base);
  };

  Weapons.prototype._aimDirection = function (out) {
    var p = this.game.player;
    if (p && p.getViewDir) p.getViewDir(out);
    else if (this.game.camera) this.game.camera.getWorldDirection(out);
    else out.set(0, 0, -1);

    if (this.zoomed) {
      _right.crossVectors(out, _worldUp);
      if (_right.lengthSq() < 1e-8) _right.set(1, 0, 0); else _right.normalize();
      _up.crossVectors(_right, out).normalize();
      out.addScaledVector(_right, Math.tan(this._swayAimY * DEG));
      out.addScaledVector(_up, Math.tan(this._swayAimX * DEG));
      out.normalize();
    }

    var spread = this.spread;
    if (spread > 0.0001) {
      _right.crossVectors(out, _worldUp);
      if (_right.lengthSq() < 1e-8) _right.set(1, 0, 0); else _right.normalize();
      _up.crossVectors(_right, out).normalize();
      var tan = Math.tan(spread * DEG);
      var r = tan * Math.sqrt(Math.random());
      var a = Math.random() * PI2;
      out.addScaledVector(_right, Math.cos(a) * r);
      out.addScaledVector(_up, Math.sin(a) * r);
      out.normalize();
    }
    return out;
  };

  // ================================================================ trigger
  Weapons.prototype._canAct = function () {
    var g = this.game;
    if (!g || g.state !== 'play' || this._hidden || !this._visible) return false;
    if (this._drawing || this._holstering || this._pendingIndex >= 0) return false;
    return true;
  };

  Weapons.prototype._canShoot = function () {
    if (!this._canAct() || !this.current) return false;
    if (this.current.cls === 'melee') return false;
    if (this.reloading) return false;
    var p = this.game.player;
    if (p && p.sprinting) return false;
    return true;
  };

  Weapons.prototype.triggerDown = function () {
    if (this._triggerHeld) return;
    this._triggerHeld = true;
    this._firedSincePress = false;
    if (!this._canAct() || !this.current) return;
    var w = this.current;

    if (w.cls === 'melee') {
      if (w.id === 'fireaxe' && w.chargeTime) {
        if (!this._swing) {
          this._chargeHeld = true;
          this._chargeT = 0;
        }
      } else {
        this._startSwing(false, false);
      }
      return;
    }

    if (this.reloading && w.shellReload && this.mag > 0) {
      this._cancelReload();
    }
    if (this.reloading) return;
    if (this.mag <= 0) {
      this.reload();
      this._audio('uiClick');
      return;
    }
    if (w.cls === 'sniper' && this.zoomed && this.game.input && this.game.input.isMobile) {
      // Mobile: aim with the drag, lift the fire button to shoot.
      return;
    }
    if (w.mode === 'auto') {
      this._tryFire();
    } else if (w.mode === 'burst') {
      if (this._cooldown <= 0 && !this._bursting) this._startBurst();
    } else {
      this._tryFire();
    }
  };

  Weapons.prototype.triggerUp = function () {
    var was = this._triggerHeld;
    this._triggerHeld = false;
    if (!was) return;
    if (this._chargeHeld) {
      var w = this.current;
      this._chargeHeld = false;
      var charged = !!(w && w.chargeTime && this._chargeT >= w.chargeTime);
      this._startSwing(false, charged);
    }
    if (this.current && this.current.cls === 'sniper' && this.zoomed &&
        this.game.input && this.game.input.isMobile && !this._firedSincePress) {
      if (this._canShoot() && this._cooldown <= 0 && this.mag > 0) this._fireShot();
    }
  };

  Weapons.prototype.reload = function () {
    var w = this.current;
    var slot = this._slot;
    if (!w || !slot || w.cls === 'melee') return;
    if (this.reloading || this._drawing || this._holstering || this._pendingIndex >= 0) return;
    if (!isFinite(slot.reserve) && slot.mag >= slot.magSize) return;
    if (slot.mag >= slot.magSize) return;
    if (isFinite(slot.reserve) && slot.reserve <= 0) return;

    this.reloading = true;
    this._bursting = false;
    this._burstLeft = 0;
    this._reloadElapsed = 0;
    this._reloadPhase = 0;
    var lvl = (this._upgrades && this._upgrades.reload) || 0;
    var mul = 1;
    if (NS.core && NS.core.upgrades && NS.core.upgrades.reloadMul) mul = NS.core.upgrades.reloadMul(lvl);
    else mul = Math.pow(1 / 1.15, lvl);
    this._reloadTime = Math.max(0.08, (w.reload || 1) * mul);
    this._audio('reload', w.id);
    this._vmClip('Reload', this._reloadTime);
  };

  // Play one of the gun's Blender actions (<ID>_Fire / _Reload / _Draw) on the viewmodel.
  // dur rescales the clip (Quick Hands); parts return to rest when the action ends.
  Weapons.prototype._vmClip = function (name, dur) {
    var m = this._vmMixer, g = this._gun;
    if (!m || !g || !g.userData || !g.userData.clips) return false;
    var clip = g.userData.clips[name];
    if (!clip) return false;
    m.stopAllAction();
    var a = m.clipAction(clip);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = false;
    a.timeScale = dur ? clip.duration / Math.max(0.05, dur) : 1;
    a.play();
    return true;
  };

  Weapons.prototype._cancelReload = function () {
    if (this.reloading && this._vmMixer) this._vmMixer.stopAllAction();
    this.reloading = false;
    this._reloadElapsed = 0;
    this._reloadPhase = 0;
    if (this._magObj) this._magObj.position.y = this._magBaseY;
  };

  Weapons.prototype._finishReload = function () {
    var slot = this._slot;
    var w = this.current;
    if (!slot || !w) { this.reloading = false; return; }
    var need = slot.magSize - slot.mag;
    if (need <= 0) { this.reloading = false; return; }
    var take = need;
    if (isFinite(slot.reserve)) take = Math.min(take, slot.reserve);
    slot.mag += take;
    if (isFinite(slot.reserve)) slot.reserve -= take;
    this._syncAmmo();
    this.reloading = false;
    this._reloadPhase = 1;
    if (this._magObj) this._magObj.position.y = this._magBaseY;
  };

  Weapons.prototype._updateReload = function (dt) {
    if (!this.reloading) return;
    var w = this.current;
    var slot = this._slot;
    if (!w || !slot) { this.reloading = false; return; }
    var shell = !!(w.shellReload && w.pellets > 1);
    this._reloadElapsed += dt;
    if (this._reloadTime <= 0.0001) this._reloadTime = 0.5;
    this._reloadPhase = clamp(this._reloadElapsed / this._reloadTime, 0, 1);

    if (shell) {
      if (this._reloadElapsed >= this._reloadTime) {
        this._reloadElapsed = 0;
        this._reloadPhase = 0;
        if (slot.mag < slot.magSize && (slot.reserve > 0 || !isFinite(slot.reserve))) {
          this._vmClip('Reload', this._reloadTime);
          slot.mag++;
          if (isFinite(slot.reserve)) slot.reserve--;
          this._syncAmmo();
          this._audio('hit', 'shell');
        }
        if (slot.mag >= slot.magSize || (isFinite(slot.reserve) && slot.reserve <= 0)) {
          this._finishReload();
        }
      }
    } else if (this._reloadElapsed >= this._reloadTime) {
      this._finishReload();
    }
  };

  // =============================================================== shooting
  Weapons.prototype._startBurst = function () {
    var w = this.current;
    if (!w) return;
    this._bursting = true;
    this._burstLeft = Math.max(1, w.burst || 2);
    this._cooldown = 0;
    this._fireShot();
  };

  Weapons.prototype._tryFire = function () {
    if (!this._canShoot()) return;
    if (this._cooldown > 0) return;
    if (this.mag <= 0) {
      this.reload();
      this._audio('uiClick');
      return;
    }
    this._fireShot();
  };

  Weapons.prototype._fireShot = function () {
    var w = this.current;
    var slot = this._slot;
    if (!w || !slot || !this._canAct()) return;
    if (this.reloading) return;
    if (this.game.player && this.game.player.sprinting) return;
    if (this._cooldown > 0 && w.mode !== 'burst') return;
    if (slot.mag <= 0) return;

    slot.mag--;
    this._syncAmmo();
    this._triggerHeld = this._triggerHeld || false;
    this._firedSincePress = true;
    this._sinceShot = 0;
    this._burstShots++;
    this._rollCrit();
    this._audio('shot', w.sound || w.id);
    this._viewKick(w);
    this._flashMuzzle(w);
    this._vmClip('Fire');
    this._ejectShell();
    if (this.game.stats) this.game.stats.shots = (this.game.stats.shots || 0) + 1;

    // The bullet leaves before this shot's kick is added to the view, so the
    // first shot of a burst goes exactly where the player aimed.
    if (w.mode === 'rocket') this._launchRocket(w);
    else this._castShot(w);
    this._recoil(w);
    if (w.id === 'needle') { this._cycleT = 0.48; this._cycleDur = 0.48; }
    else if (w.pellets > 1) { this._cycleT = 0.36; this._cycleDur = 0.36; }

    if (w.mode === 'burst') {
      this._burstLeft--;
      if (this._burstLeft > 0) this._cooldown = Math.max(w.burstGap || 0.05, 0.035);
      else {
        this._bursting = false;
        this._cooldown = w.cycle || (60 / Math.max(1, w.rpm || 300));
      }
    } else {
      this._cooldown = w.mode === 'rocket' ? 0.2 : 60 / Math.max(1, w.rpm || 300);
    }

    this._computeSpread();
    this._updateEmptyReload();
  };

  Weapons.prototype._rollCrit = function () {
    var upg = this._upgrades || {};
    var lvl = upg.crit || 0;
    var chance = 0;
    if (NS.core && NS.core.damage && NS.core.damage.critChance) chance = NS.core.damage.critChance(lvl);
    else chance = Math.min(1, lvl * 0.06);
    this._critShot = chance > 0 && this._rand() < chance;
  };

  Weapons.prototype._recoil = function (w) {
    var upg = this._upgrades || {};
    var rl = upg.recoil || 0;
    var rMul = 1;
    if (NS.core && NS.core.upgrades && NS.core.upgrades.recoilMul) rMul = NS.core.upgrades.recoilMul(rl);
    else rMul = Math.max(0.1, 1 - 0.15 * rl);
    var climb = [0.55, 0.7, 0.84, 0.96, 1.06, 1.15];
    var idx = Math.min(climb.length - 1, Math.max(0, this._burstShots - 1));
    var c = climb[idx];
    var aimed = this.aiming || this.zoomed;
    var v = (w.recoilV || 0) * c * rMul * (aimed ? 0.72 : 1);
    var h = (Math.random() * 2 - 1) * (w.recoilH || 0) * c * rMul;
    var p = this.game.player;
    if (p && p.recoil) {
      try { p.recoil(v, h); } catch (e) { /* ignore */ }
    }
    var shake = w.cls === 'rifle' || w.cls === 'smg' ? 0.15 : w.cls === 'sniper' ? 0.2 : w.cls === 'rocket' ? 0.3 : 0.08;
    if (this.game.fx && this.game.fx.shake) this.game.fx.shake(shake);
  };

  Weapons.prototype._viewKick = function (w) {
    var cls = w.cls;
    var forward = cls === 'pistol' ? 1.05 : cls === 'smg' ? 0.72 : cls === 'rifle' ? 1.2 : cls === 'sniper' ? 2.1 : cls === 'rocket' ? 2.4 : 1.0;
    if (w.pellets > 1) forward *= 1.45;
    this._kickVZ += forward;
    this._kickVY += 0.32;
    this._kickX -= 0.06;
    this._kickRVX += (cls === 'pistol' ? 0.7 : cls === 'sniper' ? 1.5 : 0.95);
    this._kickRVZ += (Math.random() * 2 - 1) * 0.3;
  };

  Weapons.prototype._flashMuzzle = function (w) {
    if (!this._muzzleFlash) return;
    this._flashT = 0.055;
    this._muzzleFlash.visible = true;
    this._muzzleFlash.material.opacity = 1;
    var size = this._flashScale * rand(0.8, 1.25) * (w.pellets > 1 ? 1.3 : 1);
    this._muzzleFlash.scale.set(size, size, 1);
    this._muzzleFlash.material.rotation = Math.random() * PI2;
  };

  Weapons.prototype._castShot = function (w) {
    var p = this.game.player;
    if (p && p.getEyePosition) p.getEyePosition(_origin);
    else if (this.game.camera) this.game.camera.getWorldPosition(_origin);
    else _origin.set(0, 1.5, 0);

    var viewDir = _v4;
    if (p && p.getViewDir) p.getViewDir(viewDir);
    else if (this.game.camera) this.game.camera.getWorldDirection(viewDir);
    else viewDir.set(0, 0, -1);
    _right.crossVectors(viewDir, _worldUp).normalize();
    _up.crossVectors(_right, viewDir).normalize();
    _muzzleWorld.copy(_origin).addScaledVector(_right, 0.16).addScaledVector(_up, -0.12).addScaledVector(viewDir, 0.55);

    var st = this._shotState;
    st.hit = false; st.body = false; st.core = false; st.killed = false;
    st.splatted = false; st.wallPuffs = 0;

    var pellets = Math.max(1, w.pellets || 1);
    for (var i = 0; i < pellets; i++) {
      this._aimDirection(_dir);
      this._castRay(w, _origin, _dir, st);
      if (this.game.fx && this.game.fx.tracer) {
        this.game.fx.tracer(_muzzleWorld, st.end, w.cls === 'sniper' ? 0xfffdf7 : 0xffb21e);
      }
    }

    if (st.core) {
      this._hud('hitMarker', 'core');
      this._audio('hit', 'core');
    } else if (st.body) {
      this._hud('hitMarker', 'hit');
    }
  };

  Weapons.prototype._castRay = function (w, start, dir, st) {
    var maxTargets = 1 + (w.pierce || 0);
    var travelled = 0;
    var origin = start;
    var iter;
    for (iter = 0; iter < maxTargets; iter++) {
      var remaining = MAX_RANGE - travelled;
      if (remaining <= 0.1) break;

      var aiHit = null, bossHit = null;
      if (this.game.ai && this.game.ai.raycast) aiHit = this.game.ai.raycast(origin, dir, remaining);
      if (this.game.bosses && this.game.bosses.raycast) bossHit = this.game.bosses.raycast(origin, dir, remaining);

      var target = null, isBoss = false;
      if (aiHit && bossHit) {
        if (aiHit.dist <= bossHit.dist) target = aiHit;
        else { target = bossHit; isBoss = true; }
      } else if (aiHit) target = aiHit;
      else if (bossHit) { target = bossHit; isBoss = true; }

      var wall = null;
      if (this.game.world && this.game.world.raycast) wall = this.game.world.raycast(origin, dir, remaining);
      var targetDist = target ? target.dist : Infinity;
      var wallDist = wall ? wall.dist : Infinity;

      if (wall && wallDist <= targetDist) {
        this._wallImpact(wall, st);
        st.end.copy(wall.point || _wallPoint.set(origin.x + dir.x * wallDist, origin.y + dir.y * wallDist, origin.z + dir.z * wallDist));
        break;
      }

      if (!target) {
        _targetPoint.copy(origin).addScaledVector(dir, remaining);
        st.end.copy(_targetPoint);
        break;
      }

      st.end.copy(target.point);
      if (isBoss) {
        this._damageBoss(target, w, travelled + target.dist, st);
        break;
      }

      this._damageBot(target, w, travelled + target.dist, st, iter);
      if (iter < maxTargets - 1) {
        var skip = target.bot && target.bot.data ? target.bot.data.radius * 2 + 0.18 : 1.0;
        // Do not let a pierced round pass through a wall that starts right
        // behind the robot it just left.
        if (this.game.world && this.game.world.raycast) {
          _pierceOrigin.copy(target.point).addScaledVector(dir, 0.02);
          var behind = this.game.world.raycast(_pierceOrigin, dir, skip);
          if (behind) {
            this._wallImpact(behind, st);
            st.end.copy(behind.point || _pierceOrigin);
            break;
          }
        }
        travelled += target.dist + skip;
        _pierceOrigin.copy(target.point).addScaledVector(dir, skip);
        origin = _pierceOrigin;
      } else {
        break;
      }
    }
  };

  Weapons.prototype._wallImpact = function (wall, st) {
    var point = wall.point || _wallPoint;
    var normal = wall.normal || _worldUp;
    if (!wall.point) _wallPoint.set(0, 0, 0);
    var fx = this.game.fx;
    if (fx) {
      if (fx.bulletHole) fx.bulletHole(point, normal);
      if (!st.splatted && Math.random() < (1 / 3)) {
        st.splatted = true;
        if (fx.splat) fx.splat(point, normal, rand(0.55, 1.0));
      }
      if (st.wallPuffs < 2 && fx.puff) {
        fx.puff(point, 2, 0x15121C);
        st.wallPuffs++;
      }
    }
  };

  Weapons.prototype._damageBot = function (hit, w, dist, st, pierceIndex) {
    var bot = hit.bot;
    if (!bot || bot.dead) return;
    var core = !!hit.core;
    var shield = (bot.shield || 0) > 0;
    var amount = this._damageAt(w, dist, core && !shield, shield);
    if (pierceIndex > 0) amount *= Math.pow(0.7, pierceIndex);
    if (amount <= 0) return;

    var applied = 0;
    if (this.game.ai && this.game.ai.damage) {
      try {
        applied = this.game.ai.damage(bot, amount, {
          point: hit.point, core: core, crit: this._critShot,
          source: w.id, weaponId: w.id, blind: false
        });
      } catch (e) { applied = 0; }
    }
    if (applied > 0 && this.game.stats) this.game.stats.hits = (this.game.stats.hits || 0) + 1;
    if (core) {
      if (bot) bot.coreHit = true;
      if (!bot.dead && this.game.stats) this.game.stats.cores = (this.game.stats.cores || 0) + 1;
    }
    st.hit = true;
    if (core) st.core = true; else st.body = true;
    var fx = this.game.fx;
    if (fx && fx.puff) fx.puff(hit.point, core ? 5 : 2, core ? AMBER : INK);
    if (bot.dead) {
      st.killed = true;
      if (bot.type === 'bruiser' && this.game.hitStop) this.game.hitStop(35);
      if (this.game.fx && this.game.fx.deathPuff) this.game.fx.deathPuff(bot.pos, bot.data ? bot.data.height : 1);
    }
  };

  Weapons.prototype._damageBoss = function (hit, w, dist, st) {
    var core = !!hit.core;
    var amount = this._damageAt(w, dist, false, false);
    if (core) {
      var coreLvl = (this._upgrades && this._upgrades.core) || 0;
      amount *= 1 + 0.15 * coreLvl;
    }
    var opts = {
      point: hit.point, core: core, crit: this._critShot,
      weaponId: w.id, source: w.id
    };
    if (hit.stack !== undefined && hit.stack !== null) opts.stack = hit.stack;
    if (this.game.bosses && this.game.bosses.damage) {
      try { this.game.bosses.damage(amount, opts); } catch (e) { /* ignore */ }
    }
    st.hit = true;
    if (core) st.core = true; else st.body = true;
    if (this.game.stats) {
      this.game.stats.hits = (this.game.stats.hits || 0) + 1;
      if (core) this.game.stats.cores = (this.game.stats.cores || 0) + 1;
    }
    if (this.game.fx && this.game.fx.puff) this.game.fx.puff(hit.point, core ? 6 : 3, core ? AMBER : INK);
  };

  Weapons.prototype._damageAt = function (w, dist, core, shield) {
    var upg = this._upgrades || {};
    if (NS.core && NS.core.damage && NS.core.damage.weaponDamage) {
      return NS.core.damage.weaponDamage(w, {
        dist: dist,
        hitZone: core ? 'core' : 'body',
        upg: upg,
        crit: this._critShot,
        blinded: false,
        shield: !!shield
      });
    }
    var base = w.damage || 0;
    base *= 1 + 0.15 * (upg.dmg || 0);
    if (core) base *= w.coreMul || 1.75;
    if (this._critShot) base *= 2;
    return base;
  };

  // =================================================================== melee
  Weapons.prototype._cancelSwing = function () {
    this._swing = null;
    this._comboT = 0;
    this._comboStep = 0;
    this._quickActive = false;
    this._quickT = 0;
    this._quickHitDone = false;
  };

  Weapons.prototype._startSwing = function (quick, charged) {
    if (!quick && !this._canAct()) return;
    if (this._swing && !this._swing.quick) return;
    var w = this.current;
    var data = quick ? ((w && w.cls === 'melee') ? w : SHOVE) : w;
    if (!data || (data.cls !== 'melee' && data !== SHOVE)) return;
    if (!quick && this._quickActive) return;

    var step = 0;
    if (!quick && data.combo) {
      if (this._comboT > 0) step = (this._comboStep + 1) % data.combo;
      else step = 0;
    }
    this._comboStep = step;
    this._comboT = 0;
    this._swing = {
      quick: !!quick,
      charged: !!charged,
      step: step,
      data: data,
      phase: 'windup',
      t: 0,
      didHit: false
    };
    this._audio('shot', data.sound || 'katana');
  };

  Weapons.prototype.quickMelee = function () {
    if (!this._canAct() || this._quickActive || this._swing) return;
    var slash = this.slots[5] ? this.slots[5].data : null;
    var data = slash || SHOVE;
    this._quickActive = true;
    this._quickT = 0;
    this._quickHitDone = false;
    this._quickData = data;
    this._audio('shot', data.sound || 'katana');
  };

  Weapons.prototype._updateMelee = function (dt) {
    var w = this.current;
    if (this._comboT > 0) {
      this._comboT -= dt;
      if (this._comboT <= 0) { this._comboT = 0; this._comboStep = 0; }
    }
    if (this._chargeHeld && w && w.chargeTime) {
      this._chargeT = Math.min(w.chargeTime, this._chargeT + dt);
    }
    if (this._swing) {
      var s = this._swing;
      var data = s.data;
      s.t += dt;
      var windup = s.phase === 'windup' ? (data.windup || 0.1) : 0;
      var active = s.phase === 'active' ? (data.active || 0.1) : 0;
      var recovery = s.phase === 'recovery' ? (data.recovery || 0.2) : 0;
      if (s.phase === 'windup') {
        if (s.t >= windup) {
          s.phase = 'active';
          s.t = 0;
          this._meleeLunge(data, s);
          this._performMeleeStrike(data, s.step, s.charged, false);
        }
      } else if (s.phase === 'active') {
        if (s.t >= active) { s.phase = 'recovery'; s.t = 0; }
      } else if (s.phase === 'recovery') {
        if (s.t >= recovery) {
          this._swing = null;
          this._comboT = data.comboWindow || 0.5;
        }
      }
    }
    if (this._quickActive) {
      this._quickT += dt;
      if (!this._quickHitDone && this._quickT >= 0.11) {
        this._quickHitDone = true;
        this._meleeLunge(this._quickData || SHOVE, { step: 0, charged: false, quick: true });
        this._performMeleeStrike(this._quickData || SHOVE, 0, false, true);
      }
      if (this._quickT >= 0.34) {
        this._quickActive = false;
        this._quickT = 0;
        this._quickHitDone = false;
      }
    }
  };

  Weapons.prototype._meleeLunge = function (data, swing) {
    var p = this.game.player;
    if (!p || !p.pos || !this.game.ai || !this.game.ai.spheres) return;
    if (!data.lungeRange || data.lungeRange <= 0) return;
    var eye = _origin;
    if (p.getEyePosition) p.getEyePosition(eye);
    var look = _dir;
    if (p.getViewDir) p.getViewDir(look);
    var cosLimit = Math.cos((data.lungeAngle || 25) * DEG);
    var bestX = 0, bestZ = 0, bestDist = 1e9;
    var lunge = swing && swing.step === 2 && data.thirdLunge ? data.thirdLunge : (data.lungeDist || 1.2);
    var self = this;
    this.game.ai.spheres(eye, (data.lungeRange || 3.2) + 1.5, function (bot) {
      if (!bot || bot.dead) return;
      var dx = bot.pos.x - eye.x, dz = bot.pos.z - eye.z;
      var hd = Math.sqrt(dx * dx + dz * dz);
      if (hd < 0.2 || hd > (data.lungeRange || 3.2) + (bot.data ? bot.data.radius : 0.5)) return;
      var dot = (dx / hd) * look.x + (dz / hd) * look.z;
      if (dot < cosLimit) return;
      if (hd < bestDist) { bestDist = hd; bestX = dx / hd; bestZ = dz / hd; }
    });
    if (bestDist > 1e8) return;
    var step = Math.min(lunge, Math.max(0, bestDist - 0.75));
    if (step <= 0.02) return;
    p.pos.x += bestX * step;
    p.pos.z += bestZ * step;
    if (this.game.world && this.game.world.solveCircle) {
      try { this.game.world.solveCircle(p.pos, 0.35); } catch (e) { /* ignore */ }
    }
  };

  Weapons.prototype._performMeleeStrike = function (data, step, charged, quick) {
    this._rollCrit();
    var p = this.game.player;
    if (!p || !p.pos) return;
    var eye = _origin;
    if (p.getEyePosition) p.getEyePosition(eye);
    var look = _dir;
    if (p.getViewDir) p.getViewDir(look);

    var range = data.range || 2.3;
    var arc = data.arc || 80;
    var cosLimit = Math.cos((arc * 0.5) * DEG);
    var list = this._meleeBots;
    var dists = this._meleeDists;
    var count = 0;
    var self = this;
    var eyeX = eye.x, eyeZ = eye.z;
    var lx = look.x, lz = look.z;

    if (this.game.ai && this.game.ai.spheres) {
      this.game.ai.spheres(eye, range + 1.2, function (bot, surfaceDist) {
        if (!bot || bot.dead || count >= 10) return;
        var dx = bot.pos.x - eyeX, dz = bot.pos.z - eyeZ;
        var hd = Math.sqrt(dx * dx + dz * dz);
        if (hd < 0.05 || hd > range + (bot.data ? bot.data.radius : 0.5)) return;
        var dot = (dx / hd) * lx + (dz / hd) * lz;
        if (dot < cosLimit) return;
        list[count] = bot;
        dists[count] = hd;
        self._meleeDist[count] = surfaceDist;
        count++;
      });
    }
    // insertion sort nearest first
    for (var i = 1; i < count; i++) {
      var b = list[i], d = dists[i], sd = this._meleeDist[i];
      var j = i - 1;
      while (j >= 0 && dists[j] > d) {
        list[j + 1] = list[j];
        dists[j + 1] = dists[j];
        this._meleeDist[j + 1] = this._meleeDist[j];
        j--;
      }
      list[j + 1] = b;
      dists[j + 1] = d;
      this._meleeDist[j + 1] = sd;
    }

    var edge = (this._upgrades && this._upgrades.edge) || 0;
    var edgeMul = 1 + 0.2 * edge;
    var base = (data.damage || 20) * edgeMul;
    if (!quick && step === 2 && data.comboMul) base *= data.comboMul;
    if (charged) base *= data.chargeMul || 2;
    if (this._critShot) base *= 2;
    if (data === SHOVE) base = 20 * edgeMul;

    var anyHit = false;
    var killed = false;
    for (var k = 0; k < count; k++) {
      var bot = list[k];
      var dmg = k === 0 ? base : base * 0.6;
      var point = _targetPoint.set(bot.pos.x, bot.pos.y + (bot.data ? bot.data.height * 0.58 : 0.6), bot.pos.z);
      var applied = 0;
      if (this.game.ai && this.game.ai.damage) {
        try {
          applied = this.game.ai.damage(bot, dmg, {
            point: point,
            core: false,
            crit: this._critShot,
            source: data.id,
            weaponId: data.id,
            melee: true,
            breakShield: !!data.shieldBreak,
            forceStagger: !!(charged && data.chargeKnockback),
            knockback: data.chargeKnockback || 0
          });
        } catch (e) { applied = 0; }
      }
      if (applied > 0) {
        anyHit = true;
        killed = killed || bot.dead;
        if (this.game.stats) this.game.stats.hits = (this.game.stats.hits || 0) + 1;
        if (k === 0) {
          if (this.game.fx && this.game.fx.word) this.game.fx.word('CLANG', point);
          if (this.game.fx && this.game.fx.puff) this.game.fx.puff(point, 5, INK);
        }
      }
    }

    // Bosses in the same arc.
    var bcount = 0;
    var blist = this._meleeBosses, bdist = this._meleeBossDist;
    if (this.game.bosses && this.game.bosses.spheres) {
      this.game.bosses.spheres(eye, range + 1.2, function (boss, d) {
        if (!boss || bcount >= 4) return;
        var dx = boss.x - eyeX, dz = boss.z - eyeZ;
        var hd = Math.sqrt(dx * dx + dz * dz);
        if (hd < 0.05 || hd > range + boss.radius) return;
        var dot = (dx / hd) * lx + (dz / hd) * lz;
        if (dot < cosLimit) return;
        blist[bcount] = boss;
        bdist[bcount] = hd;
        bcount++;
      });
    }
    for (var bi = 0; bi < bcount; bi++) {
      var boss = blist[bi];
      var bdmg = bi === 0 ? base : base * 0.6;
      var bpt = _targetPoint.set(boss.x, boss.coreY || 1.3, boss.z);
      if (this.game.bosses && this.game.bosses.damage) {
        try {
          this.game.bosses.damage(bdmg, {
            point: bpt, core: false, weaponId: data.id, melee: true, source: data.id
          });
        } catch (e) { /* ignore */ }
      }
      anyHit = true;
      if (this.game.stats) this.game.stats.hits = (this.game.stats.hits || 0) + 1;
      if (bi === 0 && this.game.fx && this.game.fx.word) this.game.fx.word('CLANG', bpt);
    }

    if (anyHit) {
      this._hud('hitMarker', 'hit');
      this._audio('hit', killed ? 'kill' : 'core');
      if (killed && this.game.hitStop) this.game.hitStop(35);
      if (this.game.fx && this.game.fx.shake) this.game.fx.shake(charged ? 0.35 : 0.12);
    }
  };

  // ============================================================== throwing
  Weapons.prototype.setGrenade = function (id) {
    if (id !== 'frag' && id !== 'flash') return;
    this.grenade = id;
    if (this._handGroup) this._setHandType(id);
    if (this.cooking) this.cooking = false;
    this.cook = 0;
  };

  Weapons.prototype.grenadeDown = function () {
    if (!this._canAct() || this.cooking) return;
    var id = this.grenade;
    if ((this.grenades[id] || 0) <= 0) {
      var other = id === 'frag' ? 'flash' : 'frag';
      if ((this.grenades[other] || 0) > 0) this.setGrenade(other);
      else this._audio('uiClick');
      return;
    }
    if (this.zoomed) this._forceUnscope();
    this.cooking = true;
    this._cookT = 0;
    this.cook = 0;
    this._ensureHand();
    this._setHandType(this.grenade);
    if (this._handGroup) this._handGroup.visible = true;
    this._audio('uiClick');
  };

  Weapons.prototype.grenadeUp = function () {
    if (!this.cooking) return;
    var id = this.grenade;
    if ((this.grenades[id] || 0) <= 0) { this.cooking = false; this.cook = 0; return; }
    var data = byId(NS.data && NS.data.GRENADES, id);
    var fuse = (data && data.fuse) || 2.2;
    if (this._cookT >= fuse - 0.06) {
      // It goes off in the hand. That is the risk of cooking.
      this.cooking = false;
      this.cook = 0;
      this._consumeGrenade(id);
      this._explodeAt(this._handPosition(_v1), data, id);
      if (this._handGroup) this._handGroup.visible = false;
      return;
    }
    this._throwGrenade(id, Math.max(0.08, fuse - this._cookT));
    this._consumeGrenade(id);
    this.cooking = false;
    this.cook = 0;
    this._handThrowT = 0.45;
    if (this._handGroup) this._handGroup.visible = false;
    this._audio('uiClick');
  };

  Weapons.prototype._consumeGrenade = function (id) {
    if (this.grenades[id] > 0) this.grenades[id]--;
    if (this.grenades[id] <= 0) {
      var other = id === 'frag' ? 'flash' : 'frag';
      if (this.grenades[other] > 0) this.setGrenade(other);
    }
  };

  Weapons.prototype._handPosition = function (out) {
    var p = this.game.player;
    if (p && p.getEyePosition) p.getEyePosition(out);
    else out.set(0, 1.5, 0);
    var look = _v4;
    if (p && p.getViewDir) p.getViewDir(look);
    else look.set(0, 0, -1);
    out.addScaledVector(look, 0.38);
    out.y -= 0.1;
    return out;
  };

  Weapons.prototype._throwGrenade = function (id, fuse) {
    var data = byId(NS.data && NS.data.GRENADES, id);
    if (!data) return;
    var g = null;
    for (var i = 0; i < this._grenadeEntries.length; i++) {
      if (!this._grenadeEntries[i].active) { g = this._grenadeEntries[i]; break; }
    }
    if (!g) g = this._grenadeEntries[0];
    var p = this.game.player;
    var eye = _origin;
    if (p && p.getEyePosition) p.getEyePosition(eye); else this.game.camera.getWorldPosition(eye);
    var look = _v4;
    if (p && p.getViewDir) p.getViewDir(look); else this.game.camera.getWorldDirection(look);
    look.y += 0.07;
    look.normalize();
    g.pos.copy(eye).addScaledVector(look, 0.42);
    g.pos.y -= 0.08;
    g.vel.copy(look).multiplyScalar(data.throwSpeed || 18);
    if (p && p.vel) {
      g.vel.x += p.vel.x * 0.35;
      g.vel.z += p.vel.z * 0.35;
    }
    g.type = id;
    g.data = data;
    g.fuse = fuse;
    g.age = 0;
    g.active = true;
    g.spin.set(rand(-4, 4), rand(-4, 4), rand(-4, 4));
    g.mesh.geometry = this._grenadeGeoms[id];
    g.mesh.material = this._grenadeMats[id];
    g.mesh.visible = true;
    g.mesh.position.copy(g.pos);
  };

  Weapons.prototype._updateGrenades = function (dt) {
    if (this.cooking) {
      var w = byId(NS.data && NS.data.GRENADES, this.grenade);
      var fuse = (w && w.fuse) || 2.2;
      this._cookT += dt;
      this.cook = clamp(this._cookT / fuse, 0, 1);
      if (this._cookT >= fuse) {
        this.cooking = false;
        this.cook = 0;
        this._consumeGrenade(this.grenade);
        this._explodeAt(this._handPosition(_v1), w, this.grenade);
        if (this._handGroup) this._handGroup.visible = false;
      }
    } else {
      this.cook = 0;
    }

    for (var i = 0; i < this._grenadeEntries.length; i++) {
      var g = this._grenadeEntries[i];
      if (!g.active) continue;
      g.age += dt;
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this._explodeAt(g.pos, g.data, g.type);
        g.active = false;
        g.mesh.visible = false;
        continue;
      }
      if (this.game.bosses && this.game.bosses.magnetActive && this.game.bosses.attractProjectile) {
        try {
          if (this.game.bosses.attractProjectile(g.pos)) {
            g.active = false;
            g.mesh.visible = false;
            if (this.game.fx && this.game.fx.puff) this.game.fx.puff(g.pos, 6, 0x8A6CD8);
            continue;
          }
        } catch (e) { /* ignore */ }
      }
      this._stepGrenade(g, dt);
    }
  };

  Weapons.prototype._stepGrenade = function (g, dt) {
    var world = this.game.world;
    g.vel.y -= 18 * dt;
    var speed = g.vel.length();
    if (speed > 0.001) {
      _dir.copy(g.vel).multiplyScalar(1 / speed);
      var travel = speed * dt;
      var wall = world && world.raycast ? world.raycast(g.pos, _dir, travel + 0.16) : null;
      if (wall && wall.dist <= travel + 0.16) {
        g.pos.copy(wall.point).addScaledVector(wall.normal || _worldUp, 0.12);
        var dot = g.vel.dot(wall.normal || _worldUp);
        if (dot < 0) {
          g.vel.addScaledVector(wall.normal || _worldUp, -(1 + 0.35) * dot);
          g.vel.multiplyScalar(0.72);
        }
      } else {
        g.pos.addScaledVector(g.vel, dt);
      }
    }
    var floor = 0;
    if (world && world.groundAt) {
      try { floor = world.groundAt(g.pos.x, g.pos.z, g.pos.y + 0.6); } catch (e) { floor = 0; }
    }
    if (g.pos.y < floor + 0.11) {
      g.pos.y = floor + 0.11;
      if (g.vel.y < 0) g.vel.y = -g.vel.y * 0.35;
      g.vel.x *= 0.78;
      g.vel.z *= 0.78;
      if (Math.abs(g.vel.y) < 0.6) g.vel.y = 0;
    }
    g.mesh.position.copy(g.pos);
    g.mesh.rotation.x += g.spin.x * dt;
    g.mesh.rotation.y += g.spin.y * dt;
    g.mesh.rotation.z += g.spin.z * dt;
  };

  Weapons.prototype._explodeAt = function (center, data, type) {
    if (!center || !data) return;
    _blastCenter.copy(center);
    center = _blastCenter;
    var fx = this.game.fx;
    var radius = data.radius || (type === 'flash' ? 10 : 5);
    var upg = this._upgrades || {};
    var blast = 1;
    if (NS.core && NS.core.damage && NS.core.damage.blastRadiusMul) blast = NS.core.damage.blastRadiusMul(upg.blast || 0);
    radius *= blast;

    if (fx && fx.explosion) {
      try { fx.explosion(center, radius); } catch (e) { /* ignore */ }
    }
    if (type === 'flash') this._audio('flash', center);
    else this._audio('explosion', center);
    var viewDir = _v4;
    var p = this.game.player;
    if (p && p.getViewDir) p.getViewDir(viewDir); else viewDir.set(0, 0, -1);

    if (this.game.ai && this.game.ai.spheres) {
      var self = this;
      this.game.ai.spheres(center, radius, function (bot, d) {
        if (!bot || bot.dead) return;
        var dd = Math.max(0, d);
        var blocked = self._coverBlocked(center, bot.pos.x, bot.pos.y + (bot.data ? bot.data.height * 0.55 : 0.6), bot.pos.z);
        if (type === 'flash') {
          var dmg = 10 * Math.max(0, 1 - dd / radius) * (blocked ? 0.5 : 1);
          if (dmg > 0) self.game.ai.damage(bot, dmg, { point: center, source: 'flash', blind: false, explosion: true });
        } else {
          var raw = 150 * Math.max(0, 1 - dd / radius);
          if (blocked) raw *= 0.5;
          if (raw > 0) self.game.ai.damage(bot, raw, { point: center, source: 'frag', explosion: true, blind: false });
        }
      });
    }
    if (type === 'flash' && this.game.ai && this.game.ai.blind) {
      try { this.game.ai.blind(center, radius, viewDir); } catch (e) { /* ignore */ }
    }
    if (this.game.bosses) {
      if (type === 'flash' && this.game.bosses.blind) {
        try { this.game.bosses.blind(center, radius); } catch (e) { /* ignore */ }
      } else if (this.game.bosses.spheres) {
        var selfB = this;
        this.game.bosses.spheres(center, radius, function (boss, d) {
          if (!boss) return;
          var n = Math.max(0, d);
          var raw = 150 * Math.max(0, 1 - n / radius);
          if (raw <= 0) return;
          try { selfB.game.bosses.damage(raw, { point: center, core: false, weaponId: 'frag', source: 'frag', explosion: true }); } catch (e) { /* ignore */ }
        });
      }
    }

    var player = this.game.player;
    if (!player || !player.pos || !player.alive) return;
    var eye = _origin;
    if (player.getEyePosition) player.getEyePosition(eye);
    var dx = eye.x - center.x, dy = eye.y - center.y, dz = eye.z - center.z;
    var pd = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var blockedSelf = this._coverBlocked(center, eye.x, eye.y, eye.z);

    if (type === 'flash') {
      var pr = data.playerRadius || 12;
      if (pd <= pr) {
        var dot = 0;
        if (pd > 0.01) dot = (-dx / pd) * viewDir.x + (-dy / pd) * viewDir.y + (-dz / pd) * viewDir.z;
        var cosAngle = Math.cos((data.playerAngle || 70) * DEG);
        if (dot >= cosAngle && !blockedSelf) {
          var intensity = clamp(1 - pd / pr, 0, 1) * clamp((dot - cosAngle) / (1 - cosAngle), 0, 1);
          var fLvl = (this._upgrades && this._upgrades.flash) || 0;
          var durMul = 1;
          if (NS.core && NS.core.upgrades && NS.core.upgrades.flashBlindMul) durMul = NS.core.upgrades.flashBlindMul(fLvl);
          var dur = (data.blind || 3.5) * durMul;
          if (fx && fx.flashPlayer) {
            try { fx.flashPlayer(dur, intensity); } catch (e) { /* ignore */ }
          }
          this._duckThenRestore(dur + 1.5);
        }
        var fdam = 10 * Math.max(0, 1 - pd / radius) * (blockedSelf ? 0.5 : 1);
        if (fdam > 0 && player.damage) player.damage(fdam, { source: 'Pop Flash', point: center });
      }
      return;
    }

    if (pd < radius) {
      var rawSelf = 150 * (1 - pd / radius);
      if (blockedSelf) rawSelf *= 0.5;
      var selfDmg = rawSelf;
      if (NS.core && NS.core.damage && NS.core.damage.selfDamage) selfDmg = NS.core.damage.selfDamage(rawSelf);
      else selfDmg = Math.min(35, rawSelf * 0.35);
      if (selfDmg > 0 && player.damage) player.damage(selfDmg, { source: 'Frag Can', point: center });
    }
  };

  Weapons.prototype._duckThenRestore = function (seconds) {
    var a = this.game && this.game.audio;
    if (!a || !a.duck) return;
    try { a.duck(0.25); } catch (e) { return; }
    setTimeout(function () {
      try { a.duck(1); } catch (e) { /* ignore */ }
    }, Math.max(500, seconds * 1000));
  };

  Weapons.prototype._coverBlocked = function (from, x, y, z) {
    var world = this.game.world;
    if (!world || !world.raycast) return false;
    _v1.set(x - from.x, y - from.y, z - from.z);
    var len = _v1.length();
    if (len < 0.2) return false;
    _v1.multiplyScalar(1 / len);
    var hit = world.raycast(from, _v1, len - 0.3);
    return !!hit;
  };

  // ================================================================= rockets
  Weapons.prototype._launchRocket = function (w) {
    // Defensive: if this is called twice because of a mode typo, reuse the
    // first inactive slot rather than allocating.
    var r = null;
    for (var i = 0; i < this._rockets.length; i++) {
      if (!this._rockets[i].active) { r = this._rockets[i]; break; }
    }
    if (!r) r = this._rockets[0];
    var p = this.game.player;
    if (p && p.getEyePosition) p.getEyePosition(_origin); else this.game.camera.getWorldPosition(_origin);
    this._aimDirection(_dir);
    _right.crossVectors(_dir, _worldUp).normalize();
    _up.crossVectors(_right, _dir).normalize();
    r.pos.copy(_origin).addScaledVector(_dir, 0.5).addScaledVector(_up, -0.08);
    r.dir.copy(_dir);
    r.speed = w.projectileSpeed || 28;
    r.radius = w.projectileRadius || 0.15;
    r.life = w.projectileLife || 2;
    r.age = 0;
    r.trail = 0;
    r.active = true;
    r.data = w;
    r.mesh.visible = true;
    r.mesh.position.copy(r.pos);
    _q1.setFromUnitVectors(_v0.set(0, 0, 1), _dir);
    r.mesh.quaternion.copy(_q1);
  };

  Weapons.prototype._updateRockets = function (dt) {
    for (var i = 0; i < this._rockets.length; i++) {
      var r = this._rockets[i];
      if (!r.active) continue;
      if (this.game.bosses && this.game.bosses.magnetActive && this.game.bosses.attractProjectile) {
        try {
          if (this.game.bosses.attractProjectile(r.pos)) {
            r.active = false;
            r.mesh.visible = false;
            if (this.game.fx && this.game.fx.puff) this.game.fx.puff(r.pos, 8, 0x8A6CD8);
            continue;
          }
        } catch (e) { /* ignore */ }
      }
      r.age += dt;
      if (r.age >= r.life) {
        this._detonateRocket(r, null, null, 0);
        continue;
      }
      var travel = r.speed * dt;
      var guard = 0;
      while (travel > 0.0001 && r.active && guard++ < 12) {
        var step = Math.min(0.55, travel);
        var aiHit = this.game.ai && this.game.ai.raycast ? this.game.ai.raycast(r.pos, r.dir, step + r.radius) : null;
        var bossHit = this.game.bosses && this.game.bosses.raycast ? this.game.bosses.raycast(r.pos, r.dir, step + r.radius) : null;
        var wall = this.game.world && this.game.world.raycast ? this.game.world.raycast(r.pos, r.dir, step + r.radius) : null;
        var target = null, isBoss = false;
        if (aiHit && bossHit) {
          if (aiHit.dist <= bossHit.dist) target = aiHit; else { target = bossHit; isBoss = true; }
        } else if (aiHit) target = aiHit;
        else if (bossHit) { target = bossHit; isBoss = true; }
        var targetDist = target ? target.dist : Infinity;
        var wallDist = wall ? wall.dist : Infinity;
        if (wall && wallDist <= targetDist) {
          r.pos.copy(wall.point || r.pos);
          this._detonateRocket(r, null, null, wallDist);
          break;
        }
        if (target) {
          r.pos.copy(target.point || r.pos);
          this._detonateRocket(r, isBoss ? null : target, isBoss ? target : null, targetDist);
          break;
        }
        r.pos.addScaledVector(r.dir, step);
        travel -= step;
      }
      if (!r.active) continue;
      r.mesh.position.copy(r.pos);
      r.trail -= dt;
      if (r.trail <= 0) {
        r.trail = 0.035;
        if (this.game.fx && this.game.fx.puff) this.game.fx.puff(r.pos, 1, 0x5E4F8C);
      }
    }
  };

  Weapons.prototype._detonateRocket = function (r, botHit, bossHit, hitDist) {
    if (!r.active) return;
    r.active = false;
    r.mesh.visible = false;
    var w = r.data;
    var center = r.pos;
    var radius = (w.splashRadius || 4) * (this._blastMul());
    var directBot = botHit ? botHit.bot : null;
    var directBoss = bossHit ? bossHit.boss : null;

    if (botHit) {
      var core = !!botHit.core;
      var dmg = this._damageAt(w, hitDist, core, (directBot.shield || 0) > 0);
      if (this.game.ai && this.game.ai.damage) {
        try {
          this.game.ai.damage(directBot, dmg, { point: botHit.point, core: core, source: 'cancannon', weaponId: 'cancannon', crit: this._critShot });
        } catch (e) { /* ignore */ }
      }
      if (this.game.stats) this.game.stats.hits = (this.game.stats.hits || 0) + 1;
      if (this.game.fx && this.game.fx.puff) this.game.fx.puff(botHit.point, 9, INK);
      if (this.game.stats) {
        this.game.stats.hits = (this.game.stats.hits || 0) + 1;
        if (botHit.core) this.game.stats.cores = (this.game.stats.cores || 0) + 1;
      }
    } else if (bossHit) {
      var bdmg = this._damageAt(w, hitDist || 0, false, false);
      if (bossHit.core) bdmg *= 1 + 0.15 * ((this._upgrades && this._upgrades.core) || 0);
      var bopts = { point: bossHit.point, core: !!bossHit.core, weaponId: 'cancannon', source: 'cancannon' };
      if (bossHit.stack !== undefined && bossHit.stack !== null) bopts.stack = bossHit.stack;
      if (this.game.bosses && this.game.bosses.damage) {
        try { this.game.bosses.damage(bdmg, bopts); } catch (e) { /* ignore */ }
      }
      if (this.game.stats) {
        this.game.stats.hits = (this.game.stats.hits || 0) + 1;
        if (bossHit.core) this.game.stats.cores = (this.game.stats.cores || 0) + 1;
      }
    }

    var self = this;
    if (this.game.ai && this.game.ai.spheres) {
      this.game.ai.spheres(center, radius, function (bot, d) {
        if (!bot || bot.dead || bot === directBot) return;
        var blocked = self._coverBlocked(center, bot.pos.x, bot.pos.y + (bot.data ? bot.data.height * 0.55 : 0.6), bot.pos.z);
        var raw = 120;
        if (NS.core && NS.core.damage && NS.core.damage.splash) raw = NS.core.damage.splash(w.splash || 120, w.splashRadius || 4, d, self._blastMul());
        else raw = (w.splash || 120) * Math.pow(Math.max(0, 1 - d / radius), 0.7);
        if (blocked) raw *= 0.5;
        if (raw > 0) {
          try { self.game.ai.damage(bot, raw, { point: center, source: 'cancannon', explosion: true, blind: false }); } catch (e) { /* ignore */ }
        }
      });
    }
    if (this.game.bosses && this.game.bosses.spheres) {
      this.game.bosses.spheres(center, radius, function (boss, d) {
        if (!boss || boss === directBoss) return;
        var raw = 120;
        if (NS.core && NS.core.damage && NS.core.damage.splash) raw = NS.core.damage.splash(w.splash || 120, w.splashRadius || 4, d, self._blastMul());
        if (raw <= 0) return;
        try { self.game.bosses.damage(raw, { point: center, core: false, weaponId: 'cancannon', source: 'cancannon', explosion: true }); } catch (e) { /* ignore */ }
      });
    }

    var p = this.game.player;
    if (p && p.pos && p.alive) {
      var eye = _origin;
      if (p.getEyePosition) p.getEyePosition(eye);
      var dx = eye.x - center.x, dy = eye.y - center.y, dz = eye.z - center.z;
      var pd = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (pd < radius) {
        var rawSelf = 120;
        if (NS.core && NS.core.damage && NS.core.damage.splash) rawSelf = NS.core.damage.splash(w.splash || 120, w.splashRadius || 4, pd, this._blastMul());
        var selfDmg = rawSelf;
        if (NS.core && NS.core.damage && NS.core.damage.selfDamage) selfDmg = NS.core.damage.selfDamage(rawSelf);
        else selfDmg = Math.min(35, rawSelf * 0.35);
        if (selfDmg > 0 && p.damage) p.damage(selfDmg, { source: 'Can Cannon', point: center });
        if (p.vel && pd > 0.01) {
          var kb = 9 * clamp(1 - pd / radius, 0, 1);
          p.vel.x += (dx / pd) * kb;
          p.vel.z += (dz / pd) * kb;
          p.vel.y += 4.2 * clamp(1 - pd / radius, 0, 1);
        }
      }
    }

    if (this.game.fx && this.game.fx.explosion) {
      try { this.game.fx.explosion(center, radius); } catch (e) { /* ignore */ }
    }
    this._audio('explosion', center);
  };

  Weapons.prototype._blastMul = function () {
    if (NS.core && NS.core.damage && NS.core.damage.blastRadiusMul) {
      return NS.core.damage.blastRadiusMul((this._upgrades && this._upgrades.blast) || 0);
    }
    return 1 + 0.2 * ((this._upgrades && this._upgrades.blast) || 0);
  };

  // ============================================================ incoming
  // AI calls this before applying player damage and treats true as fully
  // handled.  For a block we apply the reduced damage ourselves and return
  // true; for a parry we let the AI reflect the bolt and return true.
  Weapons.prototype.absorbIncoming = function (amount, info) {
    var w = this.current;
    if (!w || w.cls !== 'melee' || !w.blockReduction) return false;
    if (!this.blocking) return false;
    if (info && (info.explosion || (info.bot && info.bot.type === 'bomber') ||
        info.source === 'frag' || info.source === 'rocket' || info.source === 'cancannon' || info.source === 'Frag Can' || info.source === 'Can Cannon')) return false;
    var p = this.game.player;
    if (!p || !p.pos) return false;
    var src = (info && info.bot && info.bot.pos) ? info.bot.pos : (info && info.point ? info.point : null);
    if (src) {
      var look = _dir;
      if (p.getViewDir) p.getViewDir(look);
      var dx = src.x - p.pos.x, dz = src.z - p.pos.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d > 0.05) {
        var dot = (dx / d) * look.x + (dz / d) * look.z;
        if (dot < 0.3) return false;
      }
    }
    if (this._blockT <= (w.parryWindow || 0.2)) {
      if (this.game.fx && this.game.fx.word) this.game.fx.word('CLANG', info && info.point ? info.point : p.pos);
      this._audio('hit', 'parry');
      return true;
    }
    var reduced = amount * (1 - w.blockReduction);
    if (p.damage) p.damage(reduced, info || { source: 'block' });
    if (this.game.fx && this.game.fx.word) this.game.fx.word('CLANG', info && info.point ? info.point : p.pos);
    this._audio('hit', 'core');
    return true;
  };

  Weapons.prototype.tryParry = function (bot, point) {
    var w = this.current;
    var p = this.game.player;
    if (!w || w.cls !== 'melee' || !this.blocking || !p) return false;
    if (!w.parryWindow || this._blockT > w.parryWindow) return false;
    if (bot && bot.pos) {
      var look = _dir;
      if (p.getViewDir) p.getViewDir(look);
      var dx = bot.pos.x - p.pos.x, dz = bot.pos.z - p.pos.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d > 0.2) {
        var dot = (dx / d) * look.x + (dz / d) * look.z;
        if (dot < 0.3) return false;
      }
    }
    if (this.game.fx && this.game.fx.word) this.game.fx.word('CLANG', point || p.pos);
    this._audio('hit', 'parry');
    return true;
  };

  // ============================================================== viewmodel
  Weapons.prototype._updateViewModel = function (dt) {
    var h = this._holder;
    if (!h) return;
    // The frame delta is capped at 0.1 s by the game loop, but the recoil
    // spring below is explicit Euler: at dt = 0.1 s its amplification is
    // ~2.3x per frame, so one slow frame (shader compile, alt-tab, low-end
    // phone) threw the viewmodel thousands of units away and it never came
    // back. Clamp here too and substep the spring at a fixed 1/120 s step.
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    var p = this.game.player;
    var w = this.current;
    this.time += dt;
    if (this._vmMixer) this._vmMixer.update(dt);

    var aimTarget = (this.aiming || this.zoomed) ? 1 : 0;
    if (!this._aimLerp) this._aimLerp = 0;
    this._aimLerp += (aimTarget - this._aimLerp) * Math.min(1, dt * 14);

    var sprint = 0;
    if (p) sprint = (p.sprinting && !this._aimLerp) ? 1 : 0;
    if (!this._sprintLerp) this._sprintLerp = 0;
    this._sprintLerp += (sprint - this._sprintLerp) * Math.min(1, dt * 10);

    var aim = this._aimLerp;
    var sprintL = this._sprintLerp;

    // Look sway (lag behind mouse movement) and walk bob.
    var px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0;
    if (p) {
      var dyaw = p.yaw - this._prevYaw;
      while (dyaw > Math.PI) dyaw -= PI2;
      while (dyaw < -Math.PI) dyaw += PI2;
      var dpitch = p.pitch - this._prevPitch;
      this._prevYaw = p.yaw;
      this._prevPitch = p.pitch;
      var tx = clamp(dyaw * 24, -1, 1);
      var ty = clamp(dpitch * 24, -1, 1);
      this._swayX += (tx - this._swayX) * Math.min(1, dt * 11);
      this._swayY += (ty - this._swayY) * Math.min(1, dt * 11);

      var speed = Math.sqrt((p.vel ? p.vel.x * p.vel.x + p.vel.z * p.vel.z : 0));
      var bobAmt = p.grounded ? clamp(speed / 6, 0, 1.6) : 0;
      this._bobT += dt * (5.5 + speed * 0.85);
      var bobFade = 1 - aim * 0.78;
      px += Math.sin(this._bobT) * 0.011 * bobAmt * bobFade;
      py += Math.abs(Math.cos(this._bobT)) * -0.009 * bobAmt * bobFade;
      rz += Math.sin(this._bobT) * 0.012 * bobAmt * bobFade;
      px += -this._swayX * 0.022 * (1 - aim * 0.7);
      py += this._swayY * 0.014 * (1 - aim * 0.7);
      ry += -this._swayX * 0.04 * (1 - aim * 0.7);
      rx += this._swayY * 0.035 * (1 - aim * 0.7);
    }

    // idle breathing
    px += Math.sin(this.time * 1.35) * 0.003;
    py += Math.cos(this.time * 1.7) * 0.0025;

    // aim + sprint transforms on top of the base pose
    if (this._gun) this._gun.scale.setScalar(this._vmScale());
    h.position.set(
      this._vmX(aim) + px,
      this._vmY(aim) + py - sprintL * 0.055,
      -0.72 + 0.03 * aim + pz + sprintL * 0.07
    );
    h.rotation.set(-0.025 + rx + sprintL * 0.12, Math.PI + this._vmToe() * (1 - aim) + ry, 0.012 - 0.02 * aim + rz - sprintL * 0.08);

    // draw / holster
    if (this._drawing) {
      this._drawT += dt;
      var dp = clamp(this._drawT / DRAW_TIME, 0, 1);
      var de = easeOut(dp);
      // Small swing: a large draw rotation carries the gun through the lens.
      h.position.y -= (1 - de) * 0.12;
      h.position.z -= (1 - de) * 0.1;
      h.rotation.x += (1 - de) * 0.18;
      h.rotation.z += (1 - de) * 0.1;
      if (dp >= 1) { this._drawing = false; this._drawT = 0; }
    }
    if (this._holstering) {
      this._holsterT += dt;
      var hp = clamp(this._holsterT / HOLSTER_TIME, 0, 1);
      h.position.y -= hp * 0.12;
      h.position.z += hp * 0.04;
      h.rotation.x += hp * 0.18;
      h.rotation.z -= hp * 0.1;
      if (hp >= 1) {
        this._holstering = false;
        this._holsterT = 0;
        if (this._pendingIndex >= 0) {
          var idx = this._pendingIndex;
          this._pendingIndex = -1;
          this._activateSlot(idx, true);
        }
      }
    }

    // spring kick (stiffness 220, damping 18), substepped for stability
    var steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    var sdt = dt / steps;
    for (var si = 0; si < steps; si++) {
      var ax = -SPRING_K * this._kickX - SPRING_D * this._kickVX;
      this._kickVX += ax * sdt; this._kickX += this._kickVX * sdt;
      var ay2 = -SPRING_K * this._kickY - SPRING_D * this._kickVY;
      this._kickVY += ay2 * sdt; this._kickY += this._kickVY * sdt;
      var az2 = -SPRING_K * this._kickZ - SPRING_D * this._kickVZ;
      this._kickVZ += az2 * sdt; this._kickZ += this._kickVZ * sdt;
      var arx = -SPRING_K * this._kickRX - SPRING_D * this._kickRVX;
      this._kickRVX += arx * sdt; this._kickRX += this._kickRVX * sdt;
      var ary = -SPRING_K * this._kickRY - SPRING_D * this._kickRVY;
      this._kickRVY += ary * sdt; this._kickRY += this._kickRVY * sdt;
      var arz = -SPRING_K * this._kickRZ - SPRING_D * this._kickRVZ;
      this._kickRVZ += arz * sdt; this._kickRZ += this._kickRVZ * sdt;
    }
    // Last-resort guard: never let a bad delta leave the gun off-screen.
    if (!isFinite(this._kickX + this._kickY + this._kickZ +
        this._kickRX + this._kickRY + this._kickRZ) ||
        Math.abs(this._kickX) > 0.6 || Math.abs(this._kickY) > 0.6 ||
        Math.abs(this._kickZ) > 0.6 || Math.abs(this._kickRX) > 1.2 ||
        Math.abs(this._kickRY) > 1.2 || Math.abs(this._kickRZ) > 1.2) {
      this._kickX = this._kickY = this._kickZ = 0;
      this._kickVX = this._kickVY = this._kickVZ = 0;
      this._kickRX = this._kickRY = this._kickRZ = 0;
      this._kickRVX = this._kickRVY = this._kickRVZ = 0;
    }
    h.position.x += this._kickX;
    h.position.y += this._kickY;
    h.position.z += this._kickZ;
    h.rotation.x += this._kickRX;
    h.rotation.y += this._kickRY;
    h.rotation.z += this._kickRZ;

    // Keep the compact phone pose on-screen during camera-space recoil.
    // Clamp presentation only: the recoil spring and gameplay remain untouched.
    if (this._vmAspect() < 0.8) {
      var phoneX = this._vmX(aim), phoneY = this._vmY(aim);
      h.position.x = clamp(h.position.x, phoneX - 0.012, phoneX + 0.012);
      h.position.y = clamp(h.position.y, phoneY - 0.012, phoneY - 0.006);
      h.position.z = clamp(h.position.z, -0.75, -0.69);
      h.rotation.x = clamp(h.rotation.x, -0.055, 0.055);
      h.rotation.y = clamp(h.rotation.y, Math.PI + this._vmToe() * (1 - aim) - 0.035, Math.PI + this._vmToe() * (1 - aim) + 0.035);
      h.rotation.z = clamp(h.rotation.z, -0.035, 0.045);
    }

    // reload pose and magazine drop
    this._reloadPhase = this.reloading ? clamp(this._reloadElapsed / Math.max(0.001, this._reloadTime), 0, 1) : 0;
    if (this.reloading) {
      var rp = Math.sin(this._reloadPhase * Math.PI);
      h.position.y -= rp * 0.065;
      h.position.z += rp * 0.025;
      h.rotation.x += rp * 0.24;
      h.rotation.z += rp * 0.16;
      if (this._magObj) {
        var drop = Math.sin(clamp(this._reloadPhase * 1.35, 0, 1) * Math.PI);
        this._magObj.position.y = this._magBaseY - drop * 0.2;
      }
    } else if (this._magObj) {
      this._magObj.position.y = this._magBaseY;
    }

    // melee swing and quick shove poses
    if (this._swing) {
      this._applySwingPose(h, this._swing, dt);
    }
    if (this._quickActive) {
      var qp = clamp(this._quickT / 0.34, 0, 1);
      var qs = Math.sin(qp * Math.PI);
      h.position.z -= qs * 0.11;
      h.position.y -= qs * 0.03;
      h.rotation.x -= qs * 0.35;
      h.rotation.z += qs * 0.25;
    }
    if (this.blocking && w && w.cls === 'melee') {
      h.position.set(0.08, -0.17, -0.4);
      h.rotation.set(0.18, Math.PI + 0.1, 0.42);
    }
    if (this._chargeHeld) {
      var cp = clamp(this._chargeT / ((w && w.chargeTime) || 0.8), 0, 1);
      h.rotation.x -= cp * 0.5;
      h.position.y += cp * 0.03;
      h.rotation.z += Math.sin(this.time * 26) * 0.004 * cp;
    }

    // throw pose
    if (this._handThrowT > 0) {
      this._handThrowT = Math.max(0, this._handThrowT - dt);
      var tp = 1 - this._handThrowT / 0.45;
      var ts = Math.sin(tp * Math.PI);
      h.position.z += ts * 0.06;
      h.rotation.x -= ts * 0.3;
    }

    // bolt / pump cycle after a shot
    if (this._cycleT > 0 && this._cycleDur > 0) {
      var cyc = 1 - this._cycleT / this._cycleDur;
      var cw = Math.sin(cyc * Math.PI);
      h.rotation.z += cw * 0.28;
      h.position.y -= cw * 0.022;
      h.position.x += cw * 0.018;
    }

    // muzzle flash life
    if (this._muzzleFlash) {
      if (this._flashT > 0) {
        this._flashT -= dt;
        if (this._flashT <= 0) this._muzzleFlash.visible = false;
        else this._muzzleFlash.material.opacity = clamp(this._flashT / 0.055, 0, 1);
      }
    }

    // grenade in the off hand while cooking
    if (this._handGroup) {
      if (this.cooking) {
        this._handGroup.visible = true;
        var wobble = Math.sin(this.time * 12) * 0.004 * (0.4 + this.cook);
        this._handGroup.position.set(-0.24, -0.19 + wobble, -0.4);
        this._handGroup.rotation.set(0.2, 0.4, 0.4 + this.cook * 0.2);
      } else if (this._handThrowT <= 0) {
        this._handGroup.visible = false;
      }
    }

    // shells
    for (var i = 0; i < this._shells.length; i++) {
      var s = this._shells[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age > 0.9 || s.mesh.position.y < -1.0) { s.active = false; s.mesh.visible = false; continue; }
      s.vy -= 2.4 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.spin * dt;
      s.mesh.rotation.z += s.spin * 0.7 * dt;
    }
  };

  Weapons.prototype._applySwingPose = function (h, s, dt) {
    var data = s.data;
    var dur = s.phase === 'windup' ? (data.windup || 0.1) : s.phase === 'active' ? (data.active || 0.1) : (data.recovery || 0.2);
    var k = clamp(s.t / Math.max(0.001, dur), 0, 1);
    var yaw = 0, pitch = 0, roll = 0, shift = 0;
    var axe = data.id === 'fireaxe';
    if (s.phase === 'windup') {
      if (axe) { pitch = -1.15 * k; shift = -0.03 * k; }
      else { roll = -0.95 * k; yaw = 0.38 * k; shift = 0.07 * k; }
    } else if (s.phase === 'active') {
      if (axe) { pitch = -1.15 + 2.3 * k; shift = -0.03 + 0.12 * k; }
      else { roll = -0.95 + 2.05 * k; yaw = 0.38 - 0.68 * k; shift = 0.07 - 0.16 * k; }
    } else {
      if (axe) pitch = 1.15 * (1 - k); else roll = 1.1 * (1 - k);
    }
    if (s.quick) {
      roll *= 0.55;
      pitch *= 0.55;
      shift *= 0.4;
    }
    h.rotation.x += pitch;
    h.rotation.y += yaw * (s.step === 1 ? -1 : 1);
    h.rotation.z += roll * (s.step === 1 ? -1 : 1);
    h.position.x += shift * (s.step === 1 ? -1 : 1);
  };

  Weapons.prototype._ejectShell = function () {
    var w = this.current;
    if (!w || w.cls === 'melee' || w.mode === 'rocket') return;
    if (!this._gun || !this._ejectObj || !this._shells.length) return;
    if (this._vmRoot) this._vmRoot.updateMatrixWorld(true);
    this._ejectObj.getWorldPosition(_v1);
    if (this._vmRoot) this._vmRoot.worldToLocal(_v1);
    var s = null;
    for (var i = 0; i < this._shells.length; i++) {
      if (!this._shells[i].active) { s = this._shells[i]; break; }
    }
    if (!s) return;
    s.active = true;
    s.age = 0;
    s.mesh.visible = true;
    s.mesh.position.copy(_v1);
    s.vx = rand(0.06, 0.16);
    s.vy = rand(0.05, 0.16);
    s.vz = rand(0.08, 0.18);
    s.spin = rand(-18, 18);
  };

  // ============================================================== projectiles
  Weapons.prototype._buildRockets = function () {
    if (!this.game.scene) return;
    var geom = null;
    if (NS.assets && NS.assets.weaponmodels && NS.assets.weaponmodels.projectile) {
      try { geom = NS.assets.weaponmodels.projectile('rocket'); } catch (e) { geom = null; }
    }
    if (!geom || !geom.isBufferGeometry) {
      geom = new THREE.CylinderGeometry(0.055, 0.055, 0.3, 8);
      geom.rotateX(Math.PI / 2);
    }
    var mat = this._worldMat();
    for (var i = 0; i < ROCKET_CAP; i++) {
      var mesh = new THREE.Mesh(geom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.game.scene.add(mesh);
      this._rockets.push({
        active: false, mesh: mesh,
        pos: new THREE.Vector3(), dir: new THREE.Vector3(),
        speed: 28, radius: 0.15, life: 2, age: 0, trail: 0, data: null
      });
    }
  };

  Weapons.prototype._ensureGrenadeGeoms = function () {
    if (this._grenadeGeoms.frag && this._grenadeGeoms.flash) return;
    var list = (NS.data && NS.data.GRENADES) || [];
    for (var i = 0; i < list.length; i++) {
      var id = list[i].id;
      var geom = null;
      if (NS.assets && NS.assets.weaponmodels && NS.assets.weaponmodels.throwable) {
        try { geom = NS.assets.weaponmodels.throwable(id); } catch (e) { geom = null; }
      }
      if (!geom || !geom.isBufferGeometry) {
        geom = new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10);
        geom.translate(0, 0.02, 0);
      }
      var mat = geom.getAttribute && geom.getAttribute('color') ? this._worldMat() : this._mat(id === 'flash' ? 0xFFF1D6 : 0xC9CFD6);
      this._grenadeGeoms[id] = geom;
      this._grenadeMats[id] = mat;
    }
  };

  Weapons.prototype._buildGrenades = function () {
    if (!this.game.scene) return;
    this._ensureGrenadeGeoms();
    for (var i = 0; i < GRENADE_CAP; i++) {
      var mesh = new THREE.Mesh(this._grenadeGeoms.frag, this._grenadeMats.frag);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.game.scene.add(mesh);
      this._grenadeEntries.push({
        active: false, mesh: mesh,
        pos: new THREE.Vector3(), vel: new THREE.Vector3(), spin: new THREE.Vector3(),
        type: 'frag', data: null, fuse: 0, age: 0
      });
    }
  };

  Weapons.prototype._ensureHand = function () {
    if (this._handGroup || !this.game.vmScene) return;
    this._ensureGrenadeGeoms();
    var g = new THREE.Group();
    g.name = 'grenadeHand';
    var frag = new THREE.Mesh(this._grenadeGeoms.frag, this._grenadeMats.frag);
    var flash = new THREE.Mesh(this._grenadeGeoms.flash, this._grenadeMats.flash);
    frag.visible = false;
    flash.visible = false;
    g.add(frag);
    g.add(flash);
    g.visible = false;
    this.game.vmScene.add(g);
    this._handGroup = g;
    this._handFrag = frag;
    this._handFlash = flash;
    this._setHandType(this.grenade);
  };

  Weapons.prototype._setHandType = function (id) {
    if (!this._handGroup) return;
    this._handFrag.visible = id === 'frag';
    this._handFlash.visible = id === 'flash';
  };

  Weapons.prototype._buildShells = function () {
    if (!this.game.vmScene) return;
    var geo = new THREE.BoxGeometry(0.018, 0.018, 0.052);
    var mat = this._mat(AMBER);
    for (var i = 0; i < SHELL_CAP; i++) {
      var mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.game.vmScene.add(mesh);
      this._shells.push({ active: false, mesh: mesh, age: 0, vx: 0, vy: 0, vz: 0, spin: 0 });
    }
  };

  // ================================================================ scoping
  Weapons.prototype._ensureScope = function () {
    if (this._scopeEl || !root.document) return;
    var parent = (this.game.hud && this.game.hud.root) || root.document.body;
    var c = root.document.createElement('canvas');
    c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:-1;display:none;';
    parent.appendChild(c);
    this._scopeEl = c;
    this._scopeCtx = c.getContext('2d');
    var self = this;
    this._onScopeResize = function () {
      if (self.zoomed) self._drawScope();
    };
    try { root.addEventListener('resize', this._onScopeResize); } catch (e) { /* ignore */ }
  };

  Weapons.prototype._drawScope = function () {
    this._ensureScope();
    if (!this._scopeEl) return;
    var c = this._scopeEl;
    var w = root.innerWidth || 1280;
    var h = root.innerHeight || 720;
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    }
    var ctx = this._scopeCtx;
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var cx = w / 2, cy = h / 2;
    var R = Math.min(w, h) * 0.435;
    ctx.fillStyle = 'rgba(21,18,28,0.9)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, PI2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#15121C';
    ctx.lineWidth = Math.max(4, R * 0.055);
    ctx.beginPath(); ctx.arc(cx, cy, R - ctx.lineWidth * 0.5, 0, PI2); ctx.stroke();
    ctx.strokeStyle = '#FFFDF7';
    ctx.lineWidth = Math.max(2, R * 0.012);
    ctx.beginPath(); ctx.arc(cx, cy, R - ctx.lineWidth * 3, 0, PI2); ctx.stroke();
    ctx.strokeStyle = '#15121C';
    ctx.lineWidth = Math.max(2, R * 0.012);
    var g0 = R * 0.09, g1 = R * 0.73;
    ctx.beginPath();
    ctx.moveTo(cx - g1, cy); ctx.lineTo(cx - g0, cy);
    ctx.moveTo(cx + g0, cy); ctx.lineTo(cx + g1, cy);
    ctx.moveTo(cx, cy - g1); ctx.lineTo(cx, cy - g0);
    ctx.moveTo(cx, cy + g0); ctx.lineTo(cx, cy + g1);
    ctx.stroke();
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath(); ctx.arc(cx, cy, 1.8, 0, PI2); ctx.fill();
    ctx.fillStyle = '#FFB21E';
    ctx.beginPath(); ctx.arc(cx, cy, 0.9, 0, PI2); ctx.fill();
  };

  // =============================================================== pre-render
  Weapons.prototype._hookRender = function () {
    var render = this.game && this.game.render;
    if (!render || typeof render.render !== 'function' || render.__inkboltWeapons) return;
    var self = this;
    var orig = render.render;
    render.__inkboltWeapons = true;
    render.render = function () {
      self._preRender();
      return orig.call(this);
    };
  };

  Weapons.prototype._preRender = function () {
    var g = this.game;
    if (!g) return;
    var state = g.state;
    if (state === 'title' && this.zoomed) this._forceUnscope();
    var menuBlock = state === 'paused' || state === 'results' || state === 'bench' || state === 'fail' || state === 'dead' || state === 'menu';
    if (menuBlock) {
      if (this.zoomed) this._forceUnscope();
      this.cooking = false;
      this.cook = 0;
      this._handThrowT = 0;
      this._triggerHeld = false;
      this._chargeHeld = false;
      this._swing = null;
      this._quickActive = false;
      this._bursting = false;
    }
    // The title menu has no gun in hand: keep the viewmodel off the menu.
    var visible = this._visible && !this._hidden && !menuBlock && state !== 'title';
    if (this._holder) this._holder.visible = visible && !this.zoomed;
    if (this._handGroup) this._handGroup.visible = visible && this.cooking;
    if (this._scopeEl) this._scopeEl.style.display = (visible && this.zoomed) ? 'block' : 'none';
  };

  // ================================================================== update
  Weapons.prototype.update = function (dt) {
    dt = clamp(dt || 0, 0, 0.1);
    this._now += dt;
    this._sinceShot += dt;
    // The climb pattern restarts only once the view kick has recovered (or
    // after a long pause), so a quick re-tap keeps the burst's climb.
    if (this._burstShots > 0 && this._sinceShot >= 0.4) {
      var pl = this.game && this.game.player;
      var kick = pl ? Math.max(Math.abs(pl._recoilPitch || 0), Math.abs(pl._recoilYaw || 0)) : 0;
      if (kick < 0.05 || this._sinceShot >= 1.5) this._burstShots = 0;
    }
    if (this._cooldown > 0) this._cooldown = Math.max(0, this._cooldown - dt);
    if (this._cycleT > 0) this._cycleT = Math.max(0, this._cycleT - dt);
    if (this._comboT > 0) this._comboT = Math.max(0, this._comboT - dt);

    var state = this.game.state;
    var inPlay = state === 'play';
    var w = this.current;

    this._updateMelee(dt);
    this._updateReload(dt);
    this._computeSpread();
    this._updateAimState(dt);

    if (inPlay && w && this._canAct() && !this.reloading) {
      if (this._triggerHeld && w.mode === 'auto' && this._cooldown <= 0 && this.mag > 0) {
        this._fireShot();
      } else if (this._bursting && this._cooldown <= 0 && this.mag > 0) {
        this._fireShot();
      }
    }
    if (inPlay && w && w.cls !== 'melee' && this._slot &&
        !this.reloading && this._slot.mag <= 0 && !this._drawing && !this._holstering) {
      if (!isFinite(this._slot.reserve) || this._slot.reserve > 0) this.reload();
    }

    this._updateGrenades(dt);
    this._updateRockets(dt);
    this._updateViewModel(dt);
    this._updateFov(dt);

    var p = this.game.player;
    if (p && p.setSpeedMul) {
      var mul = w ? (w.moveMul || 1) : 1;
      try { p.setSpeedMul(mul); } catch (e) { /* ignore */ }
    }
    this._syncAmmo();
  };

  Weapons.prototype._updateAimState = function (dt) {
    if (this.blocking) this._blockT += dt;
    if (!this.current) { this.aiming = false; this.blocking = false; return; }
    if (this.current.cls !== 'melee') this.blocking = false;
    if (this.game.state !== 'play' && this.current.cls === 'melee') this.blocking = false;
    if (!this.blocking) this._blockT = 0;
  };

  Weapons.prototype._updateEmptyReload = function () {
    var w = this.current;
    var slot = this._slot;
    if (!w || !slot || w.cls === 'melee' || this.reloading) return;
    if (slot.mag <= 0) {
      this._bursting = false;
      this._burstLeft = 0;
      if (!isFinite(slot.reserve) || slot.reserve > 0) this.reload();
    }
  };

  // ================================================================= public
  Weapons.prototype.grenadeCount = function (id) {
    return Math.max(0, Math.floor(this.grenades[id] || 0));
  };

  Weapons.prototype.maxGrenades = function (id) {
    return (this._grenadeMax && this._grenadeMax[id]) || 0;
  };

  NS.game.Weapons = Weapons;
})(typeof window !== 'undefined' ? window : globalThis);
