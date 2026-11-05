/* INKBOLT — synthesised SFX (integrator-owned). No music, ever. */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};

  // per-weapon sound shape: [bodyMs, lowpassHz, thumpHz, crackGain, tailMs]
  var SHOT = {
    pip:         [70, 1700, 240, 0.55, 90],
    handcannon:  [130, 700, 90, 1.0, 320],
    twintap:     [60, 1900, 300, 0.5, 80],
    buzz:        [55, 1400, 220, 0.45, 70],
    whisk:       [45, 1900, 320, 0.35, 50],
    hornet:      [65, 1500, 210, 0.6, 110],
    rivet:       [85, 1200, 160, 0.8, 160],
    triplet:     [80, 1250, 170, 0.8, 150],
    longtom:     [120, 900, 120, 1.0, 300],
    brick:       [95, 800, 110, 0.9, 200],
    needle:      [190, 600, 70, 1.2, 700],
    cancannon:   [140, 700, 80, 0.8, 400],
    katana:      [30, 3000, 0, 0.2, 40],
    fireaxe:     [30, 2600, 0, 0.2, 40],
    scrapper:    [140, 900, 100, 1.0, 260],
    default:     [70, 1400, 220, 0.6, 100]
  };

  function Audio() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.muted = false;
    this.volume = 1.0;
    this.voices = 0;
    this.maxVoices = 24;
    this.listener = { x: 0, y: 1.6, z: 0 };
    this.right = { x: 1, z: 0 };
    this.ready = false;
    this.duckGain = 1.0;
    this._gemChain = { t: 0, n: 0 };
    this._lastShot = 0;
    this.settings = null;
  }

  Audio.prototype.init = function (settings) {
    if (this.ready) return;
    this.settings = settings || this.settings;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -18;
      this.comp.knee.value = 12;
      this.comp.ratio.value = 4;
      this.comp.attack.value = 0.002;
      this.comp.release.value = 0.18;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.comp);
      this.comp.connect(this.ctx.destination);
      this.ready = true;
      this._noiseBuf = this._makeNoise(1.2);
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    } catch (e) {
      this.ready = false;
    }
  };

  Audio.prototype._makeNoise = function (seconds) {
    var rate = this.ctx.sampleRate;
    var len = Math.floor(rate * seconds);
    var buf = this.ctx.createBuffer(1, len, rate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  };

  Audio.prototype._ok = function () {
    if (!this.ready) return false;
    if (this.muted) return false;
    if (this.voices > this.maxVoices) return false;
    return true;
  };

  Audio.prototype._gainNode = function (pan) {
    var g = this.ctx.createGain();
    if (pan === undefined || pan === 0) return g;
    var p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) {
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      return { input: g, output: p, gain: g };
    }
    return g;
  };

  Audio.prototype._route = function (node, pan) {
    if (pan !== undefined && pan !== 0 && this.ctx.createStereoPanner) {
      var p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      p.connect(this.master);
    } else {
      node.connect(this.master);
    }
  };

  Audio.prototype._panFor = function (pos) {
    if (!pos || !this.listener) return 0;
    var dx = pos.x - this.listener.x;
    var dz = pos.z - this.listener.z;
    var d = Math.sqrt(dx * dx + dz * dz) + 0.0001;
    var pan = (dx * this.right.x + dz * this.right.z) / d;
    return Math.max(-0.85, Math.min(0.85, pan));
  };

  Audio.prototype._volFor = function (pos) {
    if (!pos) return 1;
    var dx = pos.x - this.listener.x, dz = pos.z - this.listener.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    return Math.max(0, 1 - d / 42);
  };

  Audio.prototype._voice = function (dur) {
    var self = this;
    this.voices++;
    setTimeout(function () { self.voices = Math.max(0, self.voices - 1); }, dur * 1000 + 40);
  };

  Audio.prototype._noiseHit = function (opts) {
    // opts: dur, lp, hp, gain, pan, attack, delay, sweepTo
    if (!this._ok()) return;
    var ctx = this.ctx;
    var pan = opts.pan === undefined ? 0 : opts.pan;
    var src = ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    src.playbackRate.value = opts.rate || 1;
    var flt = ctx.createBiquadFilter();
    flt.type = opts.type || 'lowpass';
    flt.frequency.value = opts.lp || 2000;
    flt.Q.value = opts.q === undefined ? 0.8 : opts.q;
    if (opts.sweepTo) {
      flt.frequency.setValueAtTime(flt.frequency.value, ctx.currentTime + (opts.delay || 0));
      flt.frequency.exponentialRampToValueAtTime(opts.sweepTo, ctx.currentTime + (opts.delay || 0) + opts.dur);
    }
    var g = ctx.createGain();
    var t0 = ctx.currentTime + (opts.delay || 0);
    var att = opts.attack === undefined ? 0.002 : opts.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(opts.gain, t0 + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(flt);
    flt.connect(g);
    this._route(g, pan);
    src.start(t0);
    src.stop(t0 + opts.dur + 0.02);
    this._voice(opts.dur + (opts.delay || 0));
  };

  Audio.prototype._tone = function (opts) {
    if (!this._ok()) return;
    var ctx = this.ctx;
    var o = ctx.createOscillator();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.freq, ctx.currentTime + (opts.delay || 0));
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, ctx.currentTime + (opts.delay || 0) + opts.dur);
    var g = ctx.createGain();
    var t0 = ctx.currentTime + (opts.delay || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(opts.gain, t0 + (opts.attack === undefined ? 0.004 : opts.attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    o.connect(g);
    this._route(g, opts.pan || 0);
    o.start(t0);
    o.stop(t0 + opts.dur + 0.02);
    this._voice(opts.dur + (opts.delay || 0));
  };

  Audio.prototype.shot = function (id, pos) {
    if (!this._ok()) return;
    var s = SHOT[id] || SHOT.default;
    var pan = this._panFor(pos);
    var vol = this._volFor(pos);
    var now = performance.now();
    if (now - this._lastShot < 12) return;
    this._lastShot = now;
    var bodyMs = s[0], lp = s[1], thump = s[2], crack = s[3], tail = s[4];
    var k = 1 + (Math.random() * 0.08 - 0.04);
    // 1. transient click
    this._noiseHit({ dur: 0.012, lp: 6000, gain: 0.5 * crack * vol, pan: pan, attack: 0.0005 });
    // 2. filtered noise body
    this._noiseHit({ dur: bodyMs / 1000 * k, lp: lp, hp: 100, gain: 0.85 * vol, pan: pan, type: 'lowpass', q: 1.2 });
    // 3. low thump + tail
    if (thump) this._tone({ freq: thump * k, to: thump * 0.55, dur: bodyMs / 1000 * 1.6, gain: 0.5 * vol, type: 'sine', pan: pan });
    if (tail) this._noiseHit({ dur: tail / 1000, lp: lp * 0.6, gain: 0.28 * vol, pan: pan, delay: 0.02, attack: 0.01 });
  };

  Audio.prototype.reload = function (id) {
    if (!this._ok()) return;
    var heavy = id === 'brick' || id === 'needle' || id === 'longtom' || id === 'handcannon' || id === 'cancannon';
    var t = heavy ? 0.11 : 0.08;
    this._noiseHit({ dur: 0.03, lp: 3200, gain: 0.35, attack: 0.001 });
    this._noiseHit({ dur: 0.035, lp: 2400, gain: 0.4, attack: 0.001, delay: t });
    if (heavy) this._noiseHit({ dur: 0.05, lp: 1800, gain: 0.45, attack: 0.001, delay: t * 2.2 });
  };

  Audio.prototype.hit = function (kind) {
    if (!this._ok()) return;
    if (kind === 'kill') {
      this._tone({ freq: 1320, to: 880, dur: 0.09, gain: 0.5, type: 'square' });
      this._tone({ freq: 1720, to: 1160, dur: 0.06, gain: 0.25, type: 'square' });
    } else if (kind === 'core') {
      this._tone({ freq: 1560, to: 1300, dur: 0.07, gain: 0.55, type: 'triangle' });
    } else {
      this._tone({ freq: 1900, to: 1700, dur: 0.045, gain: 0.32, type: 'triangle' });
    }
  };

  Audio.prototype.botStep = function (type) {
    if (!this._ok()) return;
    this._noiseHit({ dur: 0.035, lp: 2200, gain: 0.16, attack: 0.002 });
  };

  Audio.prototype.death = function (type, pos) {
    if (!this._ok()) return;
    var pan = this._panFor(pos);
    this._noiseHit({ dur: 0.14, lp: 2600, gain: 0.5, pan: pan, type: 'bandpass', q: 1.4 });
    this._noiseHit({ dur: 0.3, lp: 1200, gain: 0.3, pan: pan, type: 'lowpass', delay: 0.04 });
    this._tone({ freq: 320, to: 160, dur: 0.25, gain: 0.25, type: 'triangle', pan: pan });
  };

  Audio.prototype.gate = function () {
    if (!this._ok()) return;
    this._noiseHit({ dur: 0.7, lp: 900, gain: 0.5, type: 'lowpass', rate: 0.8, attack: 0.05 });
    this._tone({ freq: 70, to: 55, dur: 0.55, gain: 0.4, type: 'sine', delay: 0.55 });
    this._noiseHit({ dur: 0.06, lp: 2400, gain: 0.5, delay: 0.62 });
  };

  Audio.prototype.gem = function () {
    if (!this._ok()) return;
    var now = performance.now();
    if (now - this._gemChain.t > 500) this._gemChain.n = 0;
    this._gemChain.t = now;
    var n = this._gemChain.n = Math.min(6, this._gemChain.n + 1);
    this._tone({ freq: 880 + n * 55, to: 920 + n * 55, dur: 0.07, gain: 0.22, type: 'sine', attack: 0.002 });
    this._noiseHit({ dur: 0.03, lp: 5200, gain: 0.12, type: 'highpass' });
  };

  Audio.prototype.explosion = function (pos) {
    if (!this._ok()) return;
    var pan = this._panFor(pos);
    this._noiseHit({ dur: 0.5, lp: 500, gain: 0.9, pan: pan, attack: 0.004 });
    this._tone({ freq: 110, to: 40, dur: 0.6, gain: 0.7, type: 'sine', pan: pan });
    this._noiseHit({ dur: 0.9, lp: 1400, gain: 0.35, pan: pan, delay: 0.08 });
  };

  Audio.prototype.flash = function (pos) {
    if (!this._ok()) return;
    var pan = this._panFor(pos);
    this._noiseHit({ dur: 0.09, lp: 9000, gain: 0.8, type: 'highpass', pan: pan, attack: 0.001 });
    this._tone({ freq: 1200, to: 300, dur: 1.2, gain: 0.16, type: 'sine', pan: pan });
  };

  Audio.prototype.pickup = function () {
    if (!this._ok()) return;
    this._tone({ freq: 620, to: 980, dur: 0.12, gain: 0.28, type: 'triangle' });
  };

  Audio.prototype.uiClick = function () {
    if (!this._ok()) return;
    this._noiseHit({ dur: 0.02, lp: 5000, gain: 0.2, attack: 0.0005 });
  };

  Audio.prototype.dup = function (amount) { this.duck(amount); };

  Audio.prototype.duck = function (x) {
    if (!this.ready) return;
    this.duckGain = Math.max(0, x === undefined ? 0.25 : x);
    var t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * this.duckGain, t, 0.08);
  };

  Audio.prototype.mute = function (b) {
    this.muted = !!b;
    if (!this.ready) return;
    var t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * this.duckGain, t, 0.05);
  };

  Audio.prototype.setListener = function (pos, forward) {
    this.listener.x = pos.x; this.listener.y = pos.y; this.listener.z = pos.z;
    if (forward) {
      this.right.x = -forward.z;
      this.right.z = forward.x;
    }
  };

  Audio.prototype.suspend = function () { if (this.ready && this.ctx.state === 'running') this.ctx.suspend(); };
  Audio.prototype.resume = function () { if (this.ready && this.ctx.state === 'suspended') this.ctx.resume(); };

  NS.game.Audio = Audio;
})(typeof window !== 'undefined' ? window : globalThis);
