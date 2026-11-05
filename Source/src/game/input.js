/* INKBOLT — input: keyboard, mouse, pointer lock, touch stick + look.
 * Classic script. Exposes INK.game.Input.
 *
 * Desktop : pointer lock on canvas click (drag-to-look fallback), WASD, mouse
 *           buttons, wheel cycle, 1-9 slots, Esc, Q grenade, F melee.
 * Touch   : floating stick in the left 45%, drag look on the right, tap fire,
 *           plus DOM buttons through setButton(action, down).
 * Both paths run at once and never fight: move is the sum of keyboard + stick,
 * look is mouse + touch deltas accumulated into lookDX/lookDY.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};

  var THREE = root.THREE;
  var TOUCH_GAIN = 1.65;          // thumb pixels -> equivalent mouse pixels at touchSens 1
  var STICK_DEAD = 0.14;
  var STICK_SPRINT = 0.90;
  var TAP_SLOP = 10;              // px a finger may move and still count as a tap
  var TAP_MS = 320;

  var ACTION_ALIAS = {
    shoot: 'fire', trigger: 'fire',
    scope: 'aim', block: 'aim', zoom: 'aim',
    use: 'interact', switch: 'reload', throw: 'grenade', knife: 'melee'
  };

  var KEY_ACTION = {
    Space: 'jump',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    KeyR: 'reload', KeyQ: 'grenade', KeyF: 'melee', KeyE: 'interact',
    Escape: 'pause'
  };

  function norm(action) {
    if (!action) return '';
    return ACTION_ALIAS[action] || action;
  }

  function editable(el) {
    if (!el) return false;
    var tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
  }

  function nowMs() {
    return (root.performance && root.performance.now) ? root.performance.now() : Date.now();
  }

  function Input(canvas) {
    this.canvas = canvas || (root.document && root.document.querySelector('canvas')) || null;
    this.attached = false;
    this.isMobile = false;
    this.usingTouch = false;
    this.pointerLocked = false;
    this._mouseSeen = false;
    this._lockDenied = false;
    this._suppressUnlockPause = false;
    this._requestingLock = false;
    this._lockWanted = false;

    /* frame state read by the game */
    this.move = { x: 0, y: 0 };
    this.lookDX = 0;
    this.lookDY = 0;
    this.slot = null;         // 0..8, one frame
    this.wheel = 0;           // signed clicks, one frame
    this.pause = false;       // one frame, read directly by game.js

    /* key / button state */
    this._down = {};
    this._keys = {};
    this._keyAxis = { x: 0, y: 0 };
    this._keySprint = false;
    this._edges = {};
    this._nextEdges = {};
    this._slotNext = null;
    this._wheelNext = 0;
    this._pauseNext = false;
    this._lookScale = 1;
    this._tapFire = 0;

    /* touch stick */
    this._touchId = -1;
    this._stick = {
      active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0, radius: 62,
      dx: 0, dy: 0, mag: 0, sprint: false
    };
    this.stick = this._stick;             // UI may draw this state
    this._lookers = {};                    // pointerId -> {lx,ly,sx,sy,t,moved}
    this._stickMesh = null;
    this._stickBase = null;
    this._stickKnob = null;

    this._bound = {};
    this._lastBegin = 0;
    this._begun = false;

    this._detectMobile();
  }

  /* ------------------------------------------------------------- detect */
  Input.prototype._detectMobile = function () {
    if (!root.document) { this.isMobile = false; return; }
    var coarse = false, fine = true;
    try {
      coarse = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
      fine = !!(root.matchMedia && root.matchMedia('(any-pointer: fine)').matches);
    } catch (e) { /* old browsers */ }
    var touch = ('ontouchstart' in root) || (root.navigator && root.navigator.maxTouchPoints > 0);
    var small = Math.min(root.innerWidth || 1024, root.innerHeight || 768) <= 900;
    this.isMobile = (coarse && !fine) || (touch && (coarse || small));
    this._touchOnly = coarse && !fine;
  };

  Input.prototype._game = function () {
    return NS.game.instance || null;
  };

  /* ------------------------------------------------------------- attach */
  Input.prototype.attach = function () {
    if (this.attached || !root.document) return;
    this.attached = true;
    var self = this;
    var doc = root.document;

    this._bound.keydown = function (e) { self._onKeyDown(e); };
    this._bound.keyup = function (e) { self._onKeyUp(e); };
    this._bound.blur = function () { self._releaseAll(); };
    this._bound.visibility = function () { if (doc.hidden) self._releaseAll(); };
    this._bound.mousedown = function (e) { self._onMouseDown(e); };
    this._bound.mouseup = function (e) { self._onMouseUp(e); };
    this._bound.mousemove = function (e) { self._onMouseMove(e); };
    this._bound.wheel = function (e) { self._onWheel(e); };
    this._bound.context = function (e) { if (e.preventDefault) e.preventDefault(); };
    this._bound.pointerdown = function (e) { self._onPointerDown(e); };
    this._bound.pointermove = function (e) { self._onPointerMove(e); };
    this._bound.pointerup = function (e) { self._onPointerUp(e); };
    this._bound.pointercancel = function (e) { self._onPointerUp(e, true); };
    this._bound.lockchange = function () { self._onLockChange(); };
    this._bound.lockerror = function () { self._onLockError(); };

    root.addEventListener('keydown', this._bound.keydown, false);
    root.addEventListener('keyup', this._bound.keyup, false);
    root.addEventListener('blur', this._bound.blur, false);
    root.addEventListener('mousemove', this._bound.mousemove, false);
    root.addEventListener('mouseup', this._bound.mouseup, false);
    doc.addEventListener('visibilitychange', this._bound.visibility, false);
    doc.addEventListener('pointerlockchange', this._bound.lockchange, false);
    doc.addEventListener('pointerlockerror', this._bound.lockerror, false);

    var c = this.canvas;
    if (c) {
      c.addEventListener('mousedown', this._bound.mousedown, false);
      c.addEventListener('wheel', this._bound.wheel, { passive: false });
      c.addEventListener('contextmenu', this._bound.context, false);
      c.addEventListener('pointerdown', this._bound.pointerdown, { passive: false });
      c.style.touchAction = 'none';
      if (c.style) c.style.userSelect = 'none';
    }
    root.addEventListener('pointermove', this._bound.pointermove, { passive: false });
    root.addEventListener('pointerup', this._bound.pointerup, false);
    root.addEventListener('pointercancel', this._bound.pointercancel, false);
  };

  Input.prototype.detach = function () {
    if (!this.attached || !root.document) return;
    this.attached = false;
    var doc = root.document;
    root.removeEventListener('keydown', this._bound.keydown, false);
    root.removeEventListener('keyup', this._bound.keyup, false);
    root.removeEventListener('blur', this._bound.blur, false);
    root.removeEventListener('mousemove', this._bound.mousemove, false);
    root.removeEventListener('mouseup', this._bound.mouseup, false);
    doc.removeEventListener('visibilitychange', this._bound.visibility, false);
    doc.removeEventListener('pointerlockchange', this._bound.lockchange, false);
    doc.removeEventListener('pointerlockerror', this._bound.lockerror, false);
    var c = this.canvas;
    if (c) {
      c.removeEventListener('mousedown', this._bound.mousedown, false);
      c.removeEventListener('wheel', this._bound.wheel, { passive: false });
      c.removeEventListener('contextmenu', this._bound.context, false);
      c.removeEventListener('pointerdown', this._bound.pointerdown, { passive: false });
    }
    root.removeEventListener('pointermove', this._bound.pointermove, { passive: false });
    root.removeEventListener('pointerup', this._bound.pointerup, false);
    root.removeEventListener('pointercancel', this._bound.pointercancel, false);
    this._hideStick();
    this._releaseAll();
    this.requestUnlock();
  };

  /* ------------------------------------------------------------- frame */
  // Rolls queued edges / slot / wheel. Safe to call twice in one frame.
  Input.prototype.beginFrame = function () {
    var t = nowMs();
    if (this._begun && t - this._lastBegin < 1.5) return;
    this._begun = true;
    this._lastBegin = t;

    this._edges = this._nextEdges;
    this._nextEdges = {};
    this.slot = this._slotNext;
    this._slotNext = null;
    this.wheel = this._wheelNext;
    this._wheelNext = 0;
    this.pause = this._pauseNext;
    this._pauseNext = false;
    if (this._tapFire > 0) this._tapFire--;

    this._composeMove();

    // Title, intro and menus do not drive the first-person camera; do not let
    // drags or stray mouse moves snap the view when play starts.
    var g = this._game();
    if (g && g.state && g.state !== 'play') {
      this.lookDX = 0;
      this.lookDY = 0;
    }
  };

  Input.prototype.endFrame = function () {
    this._begun = false;
  };

  Input.prototype._queueEdge = function (action) {
    action = norm(action);
    if (!action) return;
    this._nextEdges[action] = true;
    if (action === 'pause') this._pauseNext = true;
  };

  Input.prototype.held = function (action) {
    action = norm(action);
    if (action === 'sprint') {
      return !!(this._down.sprint || this._keySprint || this._stick.sprint);
    }
    if (action === 'fire' && this._tapFire > 0) return true;
    return !!this._down[action];
  };

  Input.prototype.pressed = function (action) {
    action = norm(action);
    return !!this._edges[action];
  };

  Input.prototype.consume = function (action) {
    action = norm(action);
    if (!this._edges[action]) return false;
    this._edges[action] = false;
    return true;
  };

  Input.prototype.consumeLook = function (out) {
    out = out || {};
    out.dx = this.lookDX;
    out.dy = this.lookDY;
    this.lookDX = 0;
    this.lookDY = 0;
    return out;
  };

  Input.prototype.setButton = function (action, down) {
    action = norm(action);
    if (!action) return;
    down = !!down;
    if (down) {
      if (!this._down[action]) this._queueEdge(action);
      this._down[action] = true;
      this.usingTouch = true;
    } else {
      this._down[action] = false;
    }
    if (action === 'sprint') this._composeMove();
  };

  Input.prototype.setJumpLookSens = function (v) {
    v = Number(v);
    if (!isFinite(v) || v <= 0) v = 1;
    this._lookScale = Math.max(0.1, Math.min(4, v));
  };

  /* ------------------------------------------------------------- lock */
  Input.prototype.requestLock = function () {
    if (!this.canvas || !this.canvas.requestPointerLock) return;
    if (this._touchOnly) return;
    if (this.pointerLocked) return;
    // Browsers require a user gesture. game.js asks at the end of the intro;
    // remember the wish and lock on the next canvas click instead of producing
    // a rejected pointer-lock promise / console error.
    this._lockWanted = true;
    var nav = root.navigator;
    if (nav && nav.userActivation && nav.userActivation.isActive === false) return;
    try {
      var p = this.canvas.requestPointerLock();
      if (p && typeof p.then === 'function') {
        var self = this;
        p.then(function () { self._lockDenied = false; }).catch(function () { self._lockDenied = true; });
      }
    } catch (e) {
      this._lockDenied = true;
    }
  };

  Input.prototype.requestUnlock = function () {
    if (!root.document) return;
    this._lockWanted = false;
    if (root.document.pointerLockElement) {
      this._suppressUnlockPause = true;
      try { root.document.exitPointerLock(); } catch (e) { /* ignore */ }
    }
    this.pointerLocked = false;
  };

  // Friendly aliases for menus / older glue.
  Input.prototype.releaseLock = Input.prototype.requestUnlock;
  Input.prototype.lock = Input.prototype.requestLock;

  Input.prototype._onLockChange = function () {
    var locked = !!(root.document && root.document.pointerLockElement === this.canvas);
    var was = this.pointerLocked;
    this.pointerLocked = locked;
    if (locked) {
      this._lockDenied = false;
      this._suppressUnlockPause = false;
      this._lockWanted = false;
      return;
    }
    if (was && !this._suppressUnlockPause && !this._lockDenied) {
      var g = this._game();
      if (g && g.state === 'play') this._queueEdge('pause');
    }
    this._suppressUnlockPause = false;
  };

  Input.prototype._onLockError = function () {
    this._lockDenied = true;
    this.pointerLocked = false;
  };

  /* ------------------------------------------------------------- mouse */
  Input.prototype._onMouseDown = function (e) {
    if (this._touchOnly) return;
    this._mouseSeen = true;
    if (nowMs() - (this._lastTouch || 0) < 700) return; // synthetic mouse after a tap

    var playing = this._isPlaying();
    if (!this.pointerLocked && playing && e.button === 0) {
      this.requestLock();
      this._dragStart = true;
      this._dragLX = e.clientX;
      this._dragLY = e.clientY;
    }
    if (e.button === 0) {
      if (!this._down.fire) this._queueEdge('fire');
      this._down.fire = true;
    } else if (e.button === 2) {
      if (!this._down.aim) this._queueEdge('aim');
      this._down.aim = true;
    }
    if (playing && e.preventDefault) e.preventDefault();
  };

  Input.prototype._onMouseUp = function (e) {
    if (e.button === 0) this._down.fire = false;
    else if (e.button === 2) this._down.aim = false;
    this._dragStart = false;
  };

  Input.prototype._onMouseMove = function (e) {
    if (this._touchOnly && !this._mouseSeen) return;
    this._mouseSeen = true;
    if (nowMs() - (this._lastTouch || 0) < 700) return;

    var dx = 0, dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else if (this._dragStart || (e.buttons && e.buttons !== 0)) {
      if (this._dragLX === undefined) { this._dragLX = e.clientX; this._dragLY = e.clientY; }
      dx = e.clientX - this._dragLX;
      dy = e.clientY - this._dragLY;
      this._dragLX = e.clientX;
      this._dragLY = e.clientY;
    } else {
      this._dragLX = undefined;
      this._dragLY = undefined;
      return;
    }
    var scale = this._lookScale;
    if (scale !== 1) { dx *= scale; dy *= scale; }
    this.lookDX += dx;
    this.lookDY += dy;
    if (this.pointerLocked && e.preventDefault) e.preventDefault();
  };

  Input.prototype._onWheel = function (e) {
    if (!this._isPlaying() && !this._isPaused()) return;
    if (e.preventDefault) e.preventDefault();
    var d = e.deltaY || e.deltaX || 0;
    if (!d) return;
    this._wheelNext += (d > 0 ? 1 : -1);
    if (this._wheelNext > 5) this._wheelNext = 5;
    if (this._wheelNext < -5) this._wheelNext = -5;
  };

  Input.prototype._isPlaying = function () {
    var g = this._game();
    return !g || !g.state || g.state === 'play' || g.state === 'dead';
  };

  Input.prototype._isPaused = function () {
    var g = this._game();
    return !!(g && g.state === 'paused');
  };

  /* ------------------------------------------------------------- keys */
  Input.prototype._onKeyDown = function (e) {
    if (editable(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var code = e.code || '';
    var playing = this._isPlaying();
    if (playing && (code === 'Space' || code === 'Tab' || code.indexOf('Arrow') === 0 ||
        code === 'PageUp' || code === 'PageDown' || code === 'Home' || code === 'End')) {
      if (e.preventDefault) e.preventDefault();
    }

    // WASD / arrows
    var ax = 0, ay = 0;
    if (code === 'KeyW' || code === 'ArrowUp') ay += 1;
    else if (code === 'KeyS' || code === 'ArrowDown') ay -= 1;
    if (code === 'KeyD' || code === 'ArrowRight') ax += 1;
    else if (code === 'KeyA' || code === 'ArrowLeft') ax -= 1;
    if (ax || ay) {
      this._keys[code] = true;
      this._keyAxis.x = 0;
      this._keyAxis.y = 0;
      if (this._keys.KeyA || this._keys.ArrowLeft) this._keyAxis.x -= 1;
      if (this._keys.KeyD || this._keys.ArrowRight) this._keyAxis.x += 1;
      if (this._keys.KeyW || this._keys.ArrowUp) this._keyAxis.y += 1;
      if (this._keys.KeyS || this._keys.ArrowDown) this._keyAxis.y -= 1;
      this._composeMove();
      // keep the edge for actions that also live on those keys? movement is held-only
      return;
    }

    if (!e.repeat) {
      var act = KEY_ACTION[code];
      if (act) {
        if (!this._down[act]) this._queueEdge(act);
        this._down[act] = true;
        if (act === 'pause') this._pauseNext = true;
      }
      if (code === 'KeyR') { /* reload is held by game.js, edge queued above */ }
      if (code === 'KeyQ') { /* grenade cook: down/up edges + held */ }
      if (code === 'KeyF') { /* melee edge */ }

      // number row + numpad, slot 0..8
      var slot = -1;
      if (code.indexOf('Digit') === 0 && code.length === 6) slot = Number(code.charAt(5)) - 1;
      else if (code.indexOf('Numpad') === 0 && code.length === 7) slot = Number(code.charAt(6)) - 1;
      if (slot >= 0 && slot <= 8) {
        this._slotNext = slot;
        this._queueEdge('slot');
      }
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      this._keySprint = true;
      this._composeMove();
    }
  };

  Input.prototype._onKeyUp = function (e) {
    var code = e.code || '';
    if (this._keys[code]) delete this._keys[code];
    this._keyAxis.x = 0;
    this._keyAxis.y = 0;
    if (this._keys.KeyA || this._keys.ArrowLeft) this._keyAxis.x -= 1;
    if (this._keys.KeyD || this._keys.ArrowRight) this._keyAxis.x += 1;
    if (this._keys.KeyW || this._keys.ArrowUp) this._keyAxis.y += 1;
    if (this._keys.KeyS || this._keys.ArrowDown) this._keyAxis.y -= 1;

    var act = KEY_ACTION[code];
    if (act && !editable(e.target)) this._down[act] = false;
    if (code === 'ShiftLeft' || code === 'ShiftRight') this._keySprint = false;
    this._composeMove();
  };

  Input.prototype._composeMove = function () {
    var kx = this._keyAxis.x, ky = this._keyAxis.y;
    var kl = Math.sqrt(kx * kx + ky * ky);
    if (kl > 1) { kx /= kl; ky /= kl; }
    var tx = this._stick.active ? this._stick.dx : 0;
    var ty = this._stick.active ? this._stick.dy : 0;
    var x = kx + tx, y = ky + ty;
    var l = Math.sqrt(x * x + y * y);
    if (l > 1) { x /= l; y /= l; }
    if (Math.abs(x) < 1e-4) x = 0;
    if (Math.abs(y) < 1e-4) y = 0;
    this.move.x = x;
    this.move.y = y;
  };

  /* ------------------------------------------------------------- touch */
  Input.prototype._onPointerDown = function (e) {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    this.usingTouch = true;
    this._lastTouch = nowMs();
    if (e.preventDefault) e.preventDefault();

    var w = root.innerWidth || 1024;
    var x = e.clientX, y = e.clientY;

    // Left 45% -> floating stick, but only one at a time.
    if (x < w * 0.45 && !this._stick.active) {
      var radius = Math.max(48, Math.min(82, Math.min(w, root.innerHeight || 800) * 0.105));
      this._stick.active = true;
      this._stick.id = e.pointerId;
      this._stick.ox = x;
      this._stick.oy = y;
      this._stick.x = x;
      this._stick.y = y;
      this._stick.radius = radius;
      this._stick.dx = 0;
      this._stick.dy = 0;
      this._stick.mag = 0;
      this._stick.sprint = false;
      this._touchId = e.pointerId;
      this._showStick(x, y, radius);
      this._composeMove();
      if (e.pointerId !== undefined && e.target && e.target.setPointerCapture) {
        try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      return;
    }

    // Right side -> look drag / tap fire.
    if (!this._lookers[e.pointerId]) {
      this._lookers[e.pointerId] = {
        lx: x, ly: y, sx: x, sy: y, t: nowMs(), moved: 0
      };
    }
  };

  Input.prototype._onPointerMove = function (e) {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    var s = this._stick;
    if (s.active && e.pointerId === s.id) {
      if (e.preventDefault) e.preventDefault();
      var dx = e.clientX - s.ox;
      var dy = e.clientY - s.oy;
      var len = Math.sqrt(dx * dx + dy * dy);
      var max = s.radius;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max; }
      var nx = dx / max, ny = dy / max;
      var mag = Math.min(1, len / max);
      if (mag < STICK_DEAD) { nx = 0; ny = 0; mag = 0; }
      else {
        var remap = (mag - STICK_DEAD) / (1 - STICK_DEAD);
        nx *= remap / (mag || 1);
        ny *= remap / (mag || 1);
        // keep the analog magnitude after dead-zone remap
        var rl = Math.sqrt(nx * nx + ny * ny);
        if (rl > 1) { nx /= rl; ny /= rl; rl = 1; }
      }
      s.x = s.ox + dx;
      s.y = s.oy + dy;
      s.dx = nx;                  // screen +x is strafe right
      s.dy = -ny;                 // screen up -> forward
      s.mag = mag;
      s.sprint = mag >= STICK_SPRINT;
      this._updateStick();
      this._composeMove();
      return;
    }

    var lk = this._lookers[e.pointerId];
    if (lk) {
      if (e.preventDefault) e.preventDefault();
      var mdx = e.clientX - lk.lx;
      var mdy = e.clientY - lk.ly;
      lk.lx = e.clientX;
      lk.ly = e.clientY;
      lk.moved += Math.abs(mdx) + Math.abs(mdy);
      var gain = this._touchSensRatio() * TOUCH_GAIN * this._lookScale;
      this.lookDX += mdx * gain;
      this.lookDY += mdy * gain;
    }
  };

  Input.prototype._onPointerUp = function (e, cancelled) {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    if (e.preventDefault) e.preventDefault();
    var s = this._stick;
    if (s.active && e.pointerId === s.id) {
      s.active = false;
      s.id = -1;
      s.dx = 0; s.dy = 0; s.mag = 0; s.sprint = false;
      this._touchId = -1;
      this._hideStick();
      this._composeMove();
      return;
    }
    var lk = this._lookers[e.pointerId];
    if (lk) {
      delete this._lookers[e.pointerId];
      var dt = nowMs() - lk.t;
      if (!cancelled && lk.moved <= TAP_SLOP && dt <= TAP_MS) {
        // Tap to fire: hold the trigger for two frames so game.js sees it.
        this._tapFire = 2;
        this._queueEdge('fire');
      }
    }
  };

  Input.prototype._touchSensRatio = function () {
    var p = null;
    var g = this._game();
    if (g && g.player) p = g.player;
    var mouse = p && isFinite(p.mouseSens) ? p.mouseSens : 1;
    var touch = p && isFinite(p.touchSens) ? p.touchSens : 1;
    if (mouse < 0.05) mouse = 0.05;
    return touch / mouse;
  };

  /* ------------------------------------------------------------- stick DOM */
  Input.prototype._ensureStickDom = function () {
    if (this._stickMesh || !root.document || !root.document.body) return;
    var base = root.document.createElement('div');
    base.id = 'ink-touch-stick';
    base.setAttribute('aria-hidden', 'true');
    base.style.cssText =
      'position:fixed;left:0;top:0;width:124px;height:124px;margin:0;padding:0;' +
      'border:3px solid rgba(21,18,28,0.92);border-radius:50%;' +
      'background:rgba(255,253,247,0.26);box-sizing:border-box;pointer-events:none;' +
      'z-index:40;display:none;transform:translate(-50%,-50%);' +
      'box-shadow:inset 0 0 0 3px rgba(18,199,182,0.30);';
    var knob = root.document.createElement('div');
    knob.style.cssText =
      'position:absolute;left:50%;top:50%;width:46%;height:46%;border-radius:50%;' +
      'border:3px solid #15121C;background:#12C7B6;box-sizing:border-box;' +
      'transform:translate(-50%,-50%);will-change:transform;';
    base.appendChild(knob);
    root.document.body.appendChild(base);
    this._stickMesh = base;
    this._stickBase = base;
    this._stickKnob = knob;
  };

  Input.prototype._showStick = function (x, y, radius) {
    this._ensureStickDom();
    if (!this._stickMesh) return;
    this._stickMesh.style.display = 'block';
    this._stickMesh.style.left = x + 'px';
    this._stickMesh.style.top = y + 'px';
    this._stickMesh.style.width = (radius * 2) + 'px';
    this._stickMesh.style.height = (radius * 2) + 'px';
    if (this._stickKnob) this._stickKnob.style.transform = 'translate(-50%,-50%)';
  };

  Input.prototype._updateStick = function () {
    if (!this._stickMesh || !this._stickKnob) return;
    var s = this._stick;
    var dx = s.x - s.ox, dy = s.y - s.oy;
    this._stickKnob.style.transform = 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + dy.toFixed(1) + 'px))';
    this._stickMesh.style.borderColor = s.sprint ? 'rgba(18,199,182,0.95)' : 'rgba(21,18,28,0.92)';
    this._stickKnob.style.background = s.sprint ? '#FFFDF7' : '#12C7B6';
  };

  Input.prototype._hideStick = function () {
    if (this._stickMesh) this._stickMesh.style.display = 'none';
  };

  /* ------------------------------------------------------------- reset */
  Input.prototype._releaseAll = function () {
    this._down = {};
    this._keys = {};
    this._keyAxis.x = 0;
    this._keyAxis.y = 0;
    this._keySprint = false;
    this._lookers = {};
    this._stick.active = false;
    this._stick.id = -1;
    this._stick.dx = 0; this._stick.dy = 0; this._stick.mag = 0; this._stick.sprint = false;
    this._touchId = -1;
    this._dragStart = false;
    this._dragLX = undefined;
    this._dragLY = undefined;
    this._tapFire = 0;
    this._slotNext = null;
    this._wheelNext = 0;
    this._pauseNext = false;
    this._nextEdges = {};
    this.lookDX = 0;
    this.lookDY = 0;
    this._hideStick();
    this._composeMove();
  };

  NS.game.Input = Input;
})(typeof window !== 'undefined' ? window : globalThis);
