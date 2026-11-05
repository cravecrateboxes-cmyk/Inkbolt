/* INKBOLT — first-person player: movement, camera, health, stamina.
 * Classic script. Exposes INK.game.Player.
 *
 * Brief 5.1 numbers: walk 6.0, sprint 9.0 (4 s stamina, 1 s rest then 2 s
 * refill), ground accel 60 / friction 10, air control 35%, jump 6.2,
 * gravity 18, coyote 0.10 s, jump buffer 0.12 s, step-up 0.35 m,
 * mouse 0.0022 rad/px at sens 1.0, pitch +/-88 deg.
 * Capsule radius 0.35, height 1.7, eye 1.55.
 *
 * All world collision goes through game.world.solveCapsule / groundAt.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var RAD = Math.PI / 180;
  var WALK = 6.0;
  var SPRINT_MUL = 1.5;          // 9.0 at the base 6.0
  var ACCEL = 60.0;
  var FRICTION = 10.0;
  var AIR_CONTROL = 0.35;
  var JUMP = 6.2;
  var GRAVITY = 18.0;
  var COYOTE = 0.10;
  var JUMP_BUFFER = 0.12;
  var STEP_UP = 0.35;
  var RADIUS = 0.35;
  var HEIGHT = 1.7;
  var EYE = 1.55;

  var _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  var _v1 = new THREE.Vector3();
  var _v2 = new THREE.Vector3();

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function isGroundedResult(res) {
    if (res === true) return true;
    if (res === false || res === null || res === undefined) return false;
    return !!(res.grounded || res.onGround);
  }
  var RECOIL_RECOVER_DPS = 12;
  function moveToward(v, target, step) {
    if (v > target) return Math.max(target, v - step);
    if (v < target) return Math.min(target, v + step);
    return v;
  }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function Player(game) {
    this.game = game;
    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.position = this.pos;      // friendly alias
    this.velocity = this.vel;

    this.radius = RADIUS;
    this.height = HEIGHT;
    this.eye = EYE;
    this.eyeHeight = EYE;

    this.yaw = 0;
    this.pitch = 0;
    this.health = 100;
    this.maxHealth = 100;
    this.dead = false;

    this.grounded = true;
    this.sprinting = false;
    this.aiming = false;
    this.speed = 0;
    this.moveSpeed = WALK;

    this.baseSpeed = WALK;
    this.jumpMul = 1;
    this.speedMul = 1;
    this.regen = 0;

    this.staminaMax = 4;
    this.stamina = 4;
    this.staminaRest = 0;

    this.mouseSens = 1;
    this.touchSens = 1;
    this.invertY = false;
    this.headBob = true;

    this._coyote = 0;
    this._jumpBuffer = 0;
    this._airJumps = 0;
    this._maxAirJumps = 0;
    this._wasGrounded = true;
    this._fallPeak = 0;
    this._landOffset = 0;
    this._bobPhase = 0;
    this._bobAmp = 0;
    this._bobY = 0;
    this._bobX = 0;
    this._roll = 0;
    this._recoilPitch = 0;
    this._recoilYaw = 0;
    this._protectTimer = 0;
    this._sinceDamage = 999;
    this._deathCalled = false;
    this._exhausted = false;
    this._fxStep = 0;

    this._upgHp = 0;
    this._refreshStats();
    this.applyCamera();
  }

  /* player.alive is derived from dead so game.js can set either safely. */
  Object.defineProperty(Player.prototype, 'alive', {
    get: function () { return !this.dead; },
    set: function (v) { this.dead = !v; },
    configurable: true
  });
  Object.defineProperty(Player.prototype, 'onGround', {
    get: function () { return this.grounded; },
    configurable: true
  });
  Object.defineProperty(Player.prototype, 'protected', {
    get: function () { return this._protectTimer > 0; },
    configurable: true
  });
  Object.defineProperty(Player.prototype, 'invulnerable', {
    get: function () { return this._protectTimer > 0; },
    configurable: true
  });

  Player.prototype._refreshStats = function () {
    var g = this.game || {};
    var upg = g.upgrades || {};
    var hp = upg.hp || 0;
    this._upgHp = hp;
    this.maxHealth = 100 + 20 * hp;
    this.staminaMax = 4 * (1 + 0.25 * (upg.stamina || 0));
    if (this.stamina > this.staminaMax) this.stamina = this.staminaMax;
    if (this.health > this.maxHealth) this.health = this.maxHealth;
    this._maxAirJumps = (upg.jump || 0) >= 3 ? 1 : 0;
  };

  Player.prototype._groundY = function (x, z, fromY) {
    var w = this.game && this.game.world;
    if (w && typeof w.groundAt === 'function') {
      var y = w.groundAt(x, z, fromY === undefined ? 50 : fromY);
      return isFinite(y) ? y : 0;
    }
    return 0;
  };

  /* ------------------------------------------------------------- spawn */
  Player.prototype.spawn = function (x, z, yaw) {
    x = isFinite(x) ? x : 0;
    z = isFinite(z) ? z : 0;
    this._refreshStats();
    this.pos.set(x, this._groundY(x, z, 60), z);
    this.vel.set(0, 0, 0);
    this.yaw = isFinite(yaw) ? yaw : 0;
    this.pitch = 0;
    this.health = this.maxHealth;
    this.dead = false;
    this._deathCalled = false;
    this.grounded = true;
    this._wasGrounded = true;
    this.sprinting = false;
    this.aiming = false;
    this.speed = 0;
    this.stamina = this.staminaMax;
    this.staminaRest = 0;
    this._exhausted = false;
    this._coyote = COYOTE;
    this._jumpBuffer = 0;
    this._airJumps = this._maxAirJumps;
    this._fallPeak = this.pos.y;
    this._landOffset = 0;
    this._bobPhase = 0;
    this._bobAmp = 0;
    this._bobY = 0;
    this._bobX = 0;
    this._roll = 0;
    this._recoilPitch = 0;
    this._recoilYaw = 0;
    this._protectTimer = 0;
    this._sinceDamage = 999;
    this._speedMul = 1;
    this.speedMul = 1;
    this.applyCamera();
  };

  Player.prototype.respawn = function (x, z, yaw) { this.spawn(x, z, yaw); };

  /* Teleport between zones without healing or resetting protection. */
  Player.prototype.teleport = function (x, z, yaw) {
    x = isFinite(x) ? x : 0;
    z = isFinite(z) ? z : 0;
    this.pos.set(x, this._groundY(x, z, 60), z);
    this.vel.set(0, 0, 0);
    if (isFinite(yaw)) this.yaw = yaw;
    this.pitch = 0;
    this.grounded = true;
    this._wasGrounded = true;
    this._coyote = COYOTE;
    this._jumpBuffer = 0;
    this._airJumps = this._maxAirJumps;
    this._fallPeak = this.pos.y;
    this._landOffset = 0;
    this._bobAmp = 0;
    this._bobY = 0;
    this._bobX = 0;
    this._roll = 0;
    this._recoilPitch = 0;
    this._recoilYaw = 0;
    this.sprinting = false;
    this.applyCamera();
  };

  /* ------------------------------------------------------------- config */
  Player.prototype.setSpeedMul = function (m) {
    m = Number(m);
    if (!isFinite(m) || m <= 0) m = 1;
    this.speedMul = clamp(m, 0.15, 2.0);
  };

  Player.prototype.protect = function (seconds) {
    seconds = Number(seconds);
    if (!isFinite(seconds) || seconds <= 0) return;
    if (seconds > this._protectTimer) this._protectTimer = seconds;
  };

  Player.prototype.recoil = function (v, h) {
    v = Number(v) || 0;
    h = Number(h) || 0;
    this._recoilPitch = clamp(this._recoilPitch + v, -18, 24);
    this._recoilYaw = clamp(this._recoilYaw + h, -10, 10);
  };

  Player.prototype.setJumpLookSens = function (v) {
    if (this.game && this.game.input && this.game.input.setJumpLookSens) {
      this.game.input.setJumpLookSens(v);
    }
  };

  /* ------------------------------------------------------------- damage */
  Player.prototype.damage = function (amount, info) {
    if (this.dead) return 0;
    amount = Number(amount);
    if (!isFinite(amount) || amount <= 0) return 0;
    if (this._protectTimer > 0) return 0;

    var before = this.health;
    this.health = Math.max(0, this.health - amount);
    this._sinceDamage = 0;
    this._lastHurt = info || null;
    if (this.health <= 0 && !this._deathCalled) {
      this._deathCalled = true;
      this.health = 0;
      this.dead = true;
      this.sprinting = false;
      this.aiming = false;
      this.vel.set(0, 0, 0);
      var source = (info && info.source) ? info.source : null;
      var g = this.game;
      if (g && typeof g.onPlayerDeath === 'function') {
        g.onPlayerDeath({ source: source, point: info && info.point, info: info });
      }
    }
    return before - this.health;
  };

  Player.prototype.heal = function (amount) {
    if (this.dead) return 0;
    amount = Number(amount);
    if (!isFinite(amount) || amount <= 0) return 0;
    var before = this.health;
    this.health = Math.min(this.maxHealth, this.health + amount);
    return this.health - before;
  };

  /* ------------------------------------------------------------- update */
  Player.prototype.update = function (dt) {
    var g = this.game;
    if (!dt || dt <= 0) return;
    // game.revive() writes player.dead = false directly; re-arm the death hook.
    if (!this.dead && this._deathCalled && this.health > 0) this._deathCalled = false;
    if (this.dead) { this.sprinting = false; this.aiming = false; return; }
    dt = Math.min(dt, 0.1);

    var input = g && g.input;
    this._protectTimer = Math.max(0, this._protectTimer - dt);
    this._sinceDamage += dt;

    // Nanite Welders: repair after 3 s without damage.
    if (this.regen > 0 && this._sinceDamage > 3 && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + this.regen * dt);
    }

    // Keep upgrade-driven max health in sync if the Bench changed it.
    var upgHp = (g && g.upgrades && g.upgrades.hp) || 0;
    if (upgHp !== this._upgHp) this._refreshStats();

    this._readLook(input);

    var mx = input ? input.move.x : 0;
    var my = input ? input.move.y : 0;
    var ml = Math.sqrt(mx * mx + my * my);
    if (ml > 1) { mx /= ml; my /= ml; ml = 1; }
    if (ml < 0.001) { mx = 0; my = 0; ml = 0; }

    var aimHeld = !!(input && input.held('aim'));
    this.aiming = aimHeld;
    var sprintHeld = !!(input && input.held('sprint'));
    var wantSprint = sprintHeld && ml > 0.1 && !this.aiming && !this._exhausted && this.stamina > 0;
    this.sprinting = wantSprint;
    if (this.sprinting) {
      this.stamina -= dt;
      if (this.stamina <= 0) { this.stamina = 0; this._exhausted = true; this.sprinting = false; }
      this.staminaRest = 0;
    } else {
      this.staminaRest += dt;
      if (this.staminaRest >= 1 && this.stamina < this.staminaMax) {
        this.stamina = Math.min(this.staminaMax, this.stamina + (this.staminaMax / 2) * dt);
      }
      if (this.stamina >= this.staminaMax * 0.99) {
        this.stamina = this.staminaMax;
        this._exhausted = false;
      }
    }

    var base = (this.baseSpeed || WALK);
    var speed = (this.sprinting ? base * SPRINT_MUL : base) * (this.speedMul || 1);
    if (this.aiming) speed *= 0.7;
    this.moveSpeed = speed;

    var fwdX = -Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw);
    var rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
    var dirX = fwdX * my + rightX * mx;
    var dirZ = fwdZ * my + rightZ * mx;

    var airborne = !this.grounded;
    var accel = airborne ? ACCEL * AIR_CONTROL : ACCEL;

    if (ml > 0.001) {
      var tvx = dirX * speed, tvz = dirZ * speed;
      var ax = tvx - this.vel.x, az = tvz - this.vel.z;
      var al = Math.sqrt(ax * ax + az * az);
      if (al > 0.0001) {
        var maxA = accel * dt;
        var k = al > maxA ? maxA / al : 1;
        this.vel.x += ax * k;
        this.vel.z += az * k;
      }
    } else if (!airborne) {
      // friction 10/s
      var fr = Math.max(0, 1 - FRICTION * dt);
      this.vel.x *= fr;
      this.vel.z *= fr;
      if (Math.abs(this.vel.x) < 0.01) this.vel.x = 0;
      if (Math.abs(this.vel.z) < 0.01) this.vel.z = 0;
    }

    // --- jump timing -----------------------------------------------------
    var jumpNow = false;
    if (input) {
      if (input.consume) jumpNow = input.consume('jump');
      else jumpNow = input.pressed('jump');
    }
    if (this.grounded) {
      this._coyote = COYOTE;
      this._airJumps = this._maxAirJumps;
    } else {
      this._coyote = Math.max(0, this._coyote - dt);
    }
    if (jumpNow) this._jumpBuffer = JUMP_BUFFER;
    else this._jumpBuffer = Math.max(0, this._jumpBuffer - dt);

    var jumpSpeed = JUMP * Math.sqrt(Math.max(0.5, this.jumpMul || 1));
    if (this._jumpBuffer > 0) {
      if (this.grounded || this._coyote > 0) {
        this.vel.y = jumpSpeed;
        this.grounded = false;
        this._coyote = 0;
        this._jumpBuffer = 0;
        this._airJumps = this._maxAirJumps;
        this._fallPeak = this.pos.y;
      } else if (this._airJumps > 0) {
        this._airJumps--;
        this.vel.y = jumpSpeed;
        this._jumpBuffer = 0;
        this._fallPeak = Math.max(this._fallPeak, this.pos.y);
      }
    }

    // --- gravity ---------------------------------------------------------
    this.vel.y -= GRAVITY * dt;
    if (this.vel.y < -30) this.vel.y = -30;
    if (this.grounded && this.vel.y < 0) this.vel.y = -2;   // stay glued going down steps

    // --- integrate with world collision ---------------------------------
    var steps = Math.min(4, Math.max(1, Math.ceil(dt / 0.0167)));
    var sdt = dt / steps;
    var wasGrounded = this.grounded;
    for (var i = 0; i < steps; i++) {
      this._moveStep(sdt);
    }

    if (!this.grounded && this.pos.y > this._fallPeak) this._fallPeak = this.pos.y;
    if (this.grounded && !wasGrounded) {
      var drop = Math.max(0, this._fallPeak - this.pos.y);
      var dip = Math.min(0.12, 0.04 * drop);
      if (dip > 0.001) this._landOffset = -dip;
      this._fallPeak = this.pos.y;
      this._airJumps = this._maxAirJumps;
    }
    this._wasGrounded = this.grounded;

    // --- view feel -------------------------------------------------------
    var hs = Math.sqrt(this.vel.x * this.vel.x + this.vel.z * this.vel.z);
    this.speed = hs;
    var bobOn = this.headBob !== false && (!g || !g.settings || g.settings.headBob !== false);
    var bobTarget = 0;
    if (bobOn && this.grounded && hs > 0.25) {
      bobTarget = this.sprinting ? 0.020 : 0.012;
      bobTarget *= clamp(hs / Math.max(0.1, base), 0.35, 1);
    }
    this._bobAmp += (bobTarget - this._bobAmp) * Math.min(1, dt * 10);
    if (this._bobAmp < 0.00005) this._bobAmp = 0;
    if (this._bobAmp > 0 && this.grounded) {
      this._bobPhase += hs * dt * 1.55;
      this._bobY = Math.sin(this._bobPhase * 2) * this._bobAmp;
      this._bobX = Math.cos(this._bobPhase) * this._bobAmp * 0.35;
    } else {
      this._bobY += (0 - this._bobY) * Math.min(1, dt * 12);
      this._bobX += (0 - this._bobX) * Math.min(1, dt * 12);
      if (Math.abs(this._bobY) < 0.00002) this._bobY = 0;
      if (Math.abs(this._bobX) < 0.00002) this._bobX = 0;
    }

    // landing dip returns over ~0.2 s
    this._landOffset *= Math.exp(-dt * 13);
    if (Math.abs(this._landOffset) < 0.00002) this._landOffset = 0;

    // subtle strafe tilt
    var lat = this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw);
    var rollTarget = -clamp(lat / 9, -1, 1) * (1.2 * RAD);
    if (this.aiming) rollTarget *= 0.45;
    this._roll += (rollTarget - this._roll) * Math.min(1, dt * 9);
    if (Math.abs(this._roll) < 0.00004) this._roll = 0;

    // Recoil is a real aim offset that recovers linearly at 12 deg/s (brief 5.2),
    // so sustained fire lifts the view and a single shot settles in a beat.
    var step = RECOIL_RECOVER_DPS * dt;
    this._recoilPitch = moveToward(this._recoilPitch, 0, step);
    this._recoilYaw = moveToward(this._recoilYaw, 0, step);

    // keep yaw bounded for camera/HUD precision (it stays continuous visually)
    this.yaw = wrapAngle(this.yaw);
    this.pitch = clamp(this.pitch, -88 * RAD, 88 * RAD);
  };

  Player.prototype._readLook = function (input) {
    if (!input) return;
    var dx = input.lookDX || 0;
    var dy = input.lookDY || 0;
    if (input.consumeLook) input.consumeLook();
    else { input.lookDX = 0; input.lookDY = 0; }
    if (!dx && !dy) return;
    var sens = 0.0022 * (isFinite(this.mouseSens) && this.mouseSens > 0 ? this.mouseSens : 1);
    this.yaw -= dx * sens;
    var inv = this.invertY ? -1 : 1;
    this.pitch -= dy * sens * inv;
    this.pitch = clamp(this.pitch, -88 * RAD, 88 * RAD);
  };

  Player.prototype._moveStep = function (dt) {
    var g = this.game;
    var world = g && g.world;
    var px = this.vel.x * dt;
    var py = this.vel.y * dt;
    var pz = this.vel.z * dt;
    var bx = this.pos.x, by = this.pos.y, bz = this.pos.z;
    var grounded = false;

    if (world && typeof world.solveCapsule === 'function') {
      if (world.solveCapsule.length >= 5) {
        // integrator's full signature: resolve horizontal + vertical in one go
        _v1.set(px, py, pz);
        var res = world.solveCapsule(this.pos, this.radius, this.height, STEP_UP, _v1);
        grounded = isGroundedResult(res);
      } else {
        this.pos.x += px;
        this.pos.y += py;
        this.pos.z += pz;
        var res2 = world.solveCapsule(this.pos, this.radius, this.height, STEP_UP);
        grounded = isGroundedResult(res2);
      }
    } else {
      this.pos.x += px;
      this.pos.y += py;
      this.pos.z += pz;
      var floor = this._groundY(this.pos.x, this.pos.z, this.pos.y + 0.3);
      if (this.pos.y <= floor + 0.0001) { this.pos.y = floor; grounded = true; }
    }

    // Kill the velocity we lost to a wall/step so the next step slides cleanly.
    var actualX = this.pos.x - bx;
    var actualZ = this.pos.z - bz;
    if (Math.abs(actualX - px) > 0.0015) this.vel.x = actualX / dt;
    if (Math.abs(actualZ - pz) > 0.0015) this.vel.z = actualZ / dt;

    this.grounded = grounded;
    if (grounded) {
      if (this.vel.y < 0) this.vel.y = 0;
    }

    // Step assist: the world solver can stop the capsule just short of a low
    // step because its centre is still outside the step top. When forward
    // progress was blocked and groundAt() reports a surface within step-up
    // range, place the capsule on it. Collision is still resolved by the world
    // solver immediately afterwards (solveCircle).
    var intended = Math.sqrt(px * px + pz * pz);
    if (grounded && intended > 0.0008) {
      var progress = (actualX * px + actualZ * pz) / (intended * intended);
      if (progress < 0.4) {
        var ux = px / intended, uz = pz / intended;
        var ax = this.pos.x + ux * 0.42;
        var az = this.pos.z + uz * 0.42;
        var top = world && world.groundAt ? world.groundAt(ax, az, this.pos.y + STEP_UP + 0.02) : 0;
        if (top > this.pos.y + 0.03 && top <= this.pos.y + STEP_UP + 0.005) {
          this.pos.x = ax;
          this.pos.z = az;
          this.pos.y = top;
          this.vel.y = 0;
          this.grounded = true;
          if (world && world.solveCircle) world.solveCircle(this.pos, this.radius - 0.01);
        }
      }
    }

    // safety net: a broken solver should never drop us into the void
    if (this.pos.y < -8) {
      this.pos.y = this._groundY(this.pos.x, this.pos.z, 60);
      this.vel.y = 0;
      this.grounded = true;
    }
  };

  /* ------------------------------------------------------------- camera */
  Player.prototype.applyCamera = function () {
    var g = this.game;
    var cam = g && g.camera;
    if (!cam) return;
    var pitch = this.pitch + this._recoilPitch * RAD;
    pitch = clamp(pitch, -88 * RAD, 88 * RAD);
    var yaw = this.yaw + this._recoilYaw * RAD;

    var bobY = this._bobY;
    var bobX = this._bobX;
    if (this.headBob === false || (g.settings && g.settings.headBob === false)) { bobY = 0; bobX = 0; }
    var rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    cam.position.set(
      this.pos.x + rightX * bobX,
      this.pos.y + this.eye + bobY + this._landOffset,
      this.pos.z + rightZ * bobX
    );
    cam.rotation.order = 'YXZ';
    _euler.set(pitch, yaw, this._roll, 'YXZ');
    cam.quaternion.setFromEuler(_euler);
  };

  Player.prototype.getEyePosition = function (out) {
    out = out || _v2;
    out.set(this.pos.x, this.pos.y + this.eye + this._bobY + this._landOffset, this.pos.z);
    return out;
  };

  Player.prototype.getViewDir = function (out) {
    out = out || _v1;
    var pitch = clamp(this.pitch + this._recoilPitch * RAD, -88 * RAD, 88 * RAD);
    var yaw = this.yaw + this._recoilYaw * RAD;
    var cp = Math.cos(pitch);
    out.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    return out;
  };

  NS.game.Player = Player;
})(typeof window !== 'undefined' ? window : globalThis);
