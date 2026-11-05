/* INKBOLT — combat feedback: decals, ink puffs, comic words, tracers,
 * muzzle flashes, explosions, flash-bang overlay and camera shake.
 *
 * Owner: combat.  Everything is pooled and built once; no geometry is
 * allocated while the player is shooting.  All materials are unlit flat
 * colour, matching the comic look (decals use the art agent's 512 atlas).
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var INK = 0x15121C;
  var PAPER = 0xFFFDF7;
  var AMBER = 0xFFB21E;
  var TEAL = 0x12C7B6;

  var HOLE_CAP = 256;
  var SPLAT_CAP = 128;
  var PUFF_CAP = 320;
  var TRACER_CAP = 64;
  var WORD_CAP = 6;
  var MUZZLE_CAP = 4;

  var WORDS = ['BLAM', 'KRUNCH', 'CLANG', 'FWOOM', 'ZAP', 'KA-CHUNK'];

  var TIER_CAPS = {
    high:   { decals: 256, particles: 1.00 },
    medium: { decals: 160, particles: 0.70 },
    low:    { decals: 96,  particles: 0.50 },
    potato: { decals: 64,  particles: 0.35 }
  };

  var _v1 = new THREE.Vector3();
  var _v2 = new THREE.Vector3();
  var _v3 = new THREE.Vector3();
  var _v4 = new THREE.Vector3();
  var _q1 = new THREE.Quaternion();
  var _q2 = new THREE.Quaternion();
  var _e1 = new THREE.Euler();
  var _m1 = new THREE.Matrix4();
  var _c1 = new THREE.Color();
  var _zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  var _zAxis = new THREE.Vector3(0, 0, 1);
  var _yAxis = new THREE.Vector3(0, 1, 0);

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }

  // ------------------------------------------------------------------ atlas
  function rectFrom(r) {
    if (!r) return null;
    var u, v, su, sv;
    if (Array.isArray(r)) { u = r[0]; v = r[1]; su = r[2]; sv = r[3]; }
    else if (r.u !== undefined) { u = r.u; v = r.v; su = r.su !== undefined ? r.su : r.sw; sv = r.sv !== undefined ? r.sv : r.sh; }
    else if (r.x !== undefined) { u = r.x; v = r.y; su = r.w; sv = r.h; }
    else return null;
    if (!isFinite(u) || !isFinite(v) || !isFinite(su) || !isFinite(sv)) return null;
    if (su > 1.001 || sv > 1.001) { u /= 512; v /= 512; su /= 512; sv /= 512; }
    return { u: u, v: v, su: su, sv: sv };
  }

  function rectsFrom(list) {
    var out = [];
    if (!list) return out;
    if (!Array.isArray(list)) list = [list];
    for (var i = 0; i < list.length; i++) {
      var r = rectFrom(list[i]);
      if (r) out.push(r);
    }
    return out;
  }

  function wordRect(wordMap, name) {
    if (!wordMap) return null;
    var r = wordMap[name];
    if (r) return rectFrom(r);
    // Some atlas builds key words in lower case, or ship a named list.
    var lower = String(name).toLowerCase();
    for (var k in wordMap) {
      if (!Object.prototype.hasOwnProperty.call(wordMap, k)) continue;
      if (String(k).toUpperCase() === name || String(k).toLowerCase() === lower) return rectFrom(wordMap[k]);
    }
    if (Array.isArray(wordMap)) {
      for (var i = 0; i < wordMap.length; i++) {
        var e = wordMap[i];
        if (!e) continue;
        if (String(e.name || e.id || '').toUpperCase() === name) return rectFrom(e);
      }
    }
    return null;
  }

  // A complete fallback atlas so FX never silently does nothing when the art
  // module is still loading (or an effect is fired from a test harness).
  function fallbackAtlas() {
    var doc = root.document;
    var uv = { splat: [], hole: [], word: {}, scope: null };
    if (!doc) {
      var data = new Uint8Array([255, 255, 255, 255]);
      var tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
      tex.needsUpdate = true;
      return { atlas: tex, uv: uv };
    }
    var S = 512;
    var canvas = doc.createElement('canvas');
    canvas.width = S; canvas.height = S;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, S, S);

    function tr(x, y, w, h) {
      return { u: x / S, v: 1 - (y + h) / S, su: w / S, sv: h / S };
    }

    // 4 splats along the top: chunky irregular ink blobs with satellites.
    for (var i = 0; i < 4; i++) {
      var ox = i * 128, oy = 0;
      var cx = ox + 64, cy = oy + 64;
      ctx.fillStyle = '#15121C';
      ctx.beginPath();
      for (var a = 0; a <= 30; a++) {
        var ang = (a / 30) * Math.PI * 2;
        var wob = 0.66 + 0.24 * Math.sin(a * 2.7 + i * 1.9) + 0.1 * Math.sin(a * 5.3 + i);
        var rad = 51 * wob;
        var px = cx + Math.cos(ang) * rad;
        var py = cy + Math.sin(ang) * rad;
        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      for (var d = 0; d < 5; d++) {
        var da = d * 2.3 + i * 1.7;
        var dr = 34 + (d % 3) * 9;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(da) * dr, cy + Math.sin(da) * dr, 3 + (d % 3) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      uv.splat.push(tr(ox + 10, oy + 10, 108, 108));
    }

    // 2 bullet holes: ink disc with a paper curl rim.
    for (var h = 0; h < 2; h++) {
      var hx = h * 128, hy = 128;
      var hcx = hx + 64, hcy = hy + 64;
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath(); ctx.arc(hcx, hcy, 45, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#15121C';
      ctx.beginPath(); ctx.arc(hcx, hcy, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#15121C';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(hcx, hcy, 42, 0.15, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hcx, hcy, 43, 2.7, 3.9);
      ctx.stroke();
      uv.hole.push(tr(hx + 14, hy + 14, 100, 100));
    }

    // 6 comic words in a 2 x 3 grid across the bottom.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px Archivo, Impact, "Arial Black", sans-serif';
    for (var w = 0; w < 6; w++) {
      var col = w % 2, row = Math.floor(w / 2);
      var wx = col * 256, wy = 256 + row * 85;
      var label = WORDS[w];
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#FFFDF7';
      ctx.lineWidth = 12;
      ctx.strokeText(label, wx + 128, wy + 44, 232);
      ctx.fillStyle = '#15121C';
      ctx.fillText(label, wx + 128, wy + 44, 232);
      uv.word[label] = tr(wx + 8, wy + 4, 240, 78);
    }

    var texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    return { atlas: texture, uv: uv };
  }

  // ------------------------------------------------------------- shader props
  // Per-instance alpha (and, for decals, a per-instance atlas rectangle) on a
  // normal MeshBasicMaterial.  r128 has no per-instance opacity, so this tiny
  // onBeforeCompile patch is the cheapest way to fade decals and puffs.
  function patchInstanced(mat, useAtlas) {
    mat.transparent = true;
    mat.onBeforeCompile = function (shader) {
      var vHead = '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;';
      var vBody = '#include <begin_vertex>\nvAlpha = aAlpha;';
      if (useAtlas) {
        vHead += '\nattribute vec4 aUvRect;\nvarying vec4 vUvRect;';
        vBody += '\nvUvRect = aUvRect;';
      }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', vHead)
        .replace('#include <begin_vertex>', vBody);

      var fHead = '#include <common>\nvarying float vAlpha;';
      if (useAtlas) fHead += '\nvarying vec4 vUvRect;';
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', fHead);

      if (useAtlas) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', [
          'vec2 inkUv = vUv * vUvRect.zw + vUvRect.xy;',
          'vec4 sampledDiffuseColor = texture2D( map, inkUv );',
          'diffuseColor *= sampledDiffuseColor;'
        ].join('\n'));
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\ngl_FragColor.a *= vAlpha;'
      );
    };
    mat.customProgramCacheKey = function () { return useAtlas ? 'ink-atlas-alpha' : 'ink-inst-alpha'; };
    return mat;
  }

  function makeAlphaAttr(cap) {
    return new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  }

  function initZeroMatrices(mesh, cap) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (var i = 0; i < cap; i++) mesh.setMatrixAt(i, _zeroM);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
  }

  // --------------------------------------------------------------------- FX
  function FX(game) {
    this.game = game;
    this.scene = game.scene;
    this.camera = game.camera;
    this.world = game.world;
    this.settings = game.settings;

    this.decalCap = 256;
    this.puffCap = PUFF_CAP;
    this.time = 0;

    this.root = new THREE.Group();
    this.root.name = 'fx';
    if (this.scene) this.scene.add(this.root);

    this.decals = null;              // built lazily, once assets are ready
    this.decalPool = { holes: null, splats: null, cap: this.decalCap };
    this._holeState = null;
    this._splatState = null;
    this._atlas = null;
    this._uv = null;
    this._holeRects = [];
    this._splatRects = [];

    this.words = null;
    this._wordSlots = [];
    this._wordGeoms = {};
    this._wordNext = 0;

    this._puff = null;
    this._puffState = null;

    this._tracer = null;
    this._tracerState = null;

    this._muzzlePool = [];
    this._muzzleIndex = 0;

    this._flashEl = null;
    this._flashT = 1e9;
    this._flashHold = 0;
    this._flashFade = 1.5;
    this._flashPeak = 0;

    this._shakeAmp = 0;
    this._shakeTime = 0;
    this._shakeDur = 0.25;
    this._shakePitch = 0;
    this._shakeYaw = 0;
    this._shakeRoll = 0;
    this._shakeEnabled = true;
    this._shakeSeed = Math.random() * 100;
    this._savedQ = new THREE.Quaternion();

    this.setTier((game.render && game.render.tier) || game.tier || 'high');
    this._buildPuffs();
    this._buildTracers();
    this._buildMuzzles();
    this._hookRender();
  }

  FX.prototype.setTier = function (tier) {
    var caps = null;
    if (typeof tier === 'string') caps = TIER_CAPS[tier] || TIER_CAPS.high;
    else if (tier && isFinite(tier.decals)) caps = { decals: tier.decals, particles: tier.particles || 1 };
    if (!caps) caps = TIER_CAPS.high;
    this.decalCap = Math.max(32, Math.floor(caps.decals));
    this.puffCap = Math.max(64, Math.round(PUFF_CAP * caps.particles));
    this.decalPool.cap = this.decalCap;
    if (this._puff) this._puff.count = Math.min(PUFF_CAP, this.puffCap);
    if (this.decals) {
      this.decals.holes.count = Math.min(HOLE_CAP, this.decalCap);
      this.decals.splats.count = Math.min(SPLAT_CAP, Math.max(16, Math.ceil(this.decalCap * 0.5)));
    }
  };

  FX.prototype.setShakeEnabled = function (on) {
    this._shakeEnabled = on !== false;
    if (!this._shakeEnabled) { this._shakeAmp = 0; this._shakePitch = 0; this._shakeYaw = 0; this._shakeRoll = 0; }
  };

  // The integrator's frame applies shake before player.applyCamera(), and the
  // camera is rebuilt in between.  Hook render() once so the tiny rotation is
  // present exactly when the world is drawn, then restore it.
  FX.prototype._hookRender = function () {
    var self = this;
    var render = this.game.render;
    if (!render || typeof render.render !== 'function' || render.__inkboltFxShake) return;
    var orig = render.render;
    render.__inkboltFxShake = true;
    render.render = function () {
      var cam = this.camera;
      var doShake = self._shakeAmp > 0 && (Math.abs(self._shakePitch) + Math.abs(self._shakeYaw) + Math.abs(self._shakeRoll) > 1e-7);
      if (!doShake || !cam) { orig.call(this); return; }
      self._savedQ.copy(cam.quaternion);
      _e1.set(self._shakePitch, self._shakeYaw, self._shakeRoll, 'YXZ');
      _q1.setFromEuler(_e1);
      cam.quaternion.multiply(_q1);
      orig.call(this);
      cam.quaternion.copy(self._savedQ);
    };
  };

  // ------------------------------------------------------------- fallback ties
  FX.prototype._ensureAtlas = function () {
    if (this._atlas) return;
    var atlas = null, uv = null;
    if (NS.assets && NS.assets.decals) {
      try {
        var entry = NS.assets.decals.atlas();
        if (entry && entry.isTexture) atlas = entry;
        else if (entry && entry.texture) { atlas = entry.texture; uv = entry.uv || null; }
      } catch (e) { atlas = null; }
      if (!uv) { try { uv = NS.assets.decals.UV || null; } catch (e2) { uv = null; } }
    }
    if (!atlas || !atlas.isTexture || !uv ||
        (!(uv.hole || uv.holes) && !(uv.splat || uv.splats))) {
      var fb = fallbackAtlas();
      atlas = fb.atlas;
      uv = fb.uv;
    }
    this._atlas = atlas;
    this._uv = uv || {};
    this._holeRects = rectsFrom(this._uv.hole || this._uv.holes);
    this._splatRects = rectsFrom(this._uv.splat || this._uv.splats);
    if (!this._holeRects.length) this._holeRects = rectsFrom(uv.hole);
    if (!this._splatRects.length) this._splatRects = rectsFrom(uv.splat);
  };

  FX.prototype._makeDecalMesh = function (cap, rects, life) {
    var geo = new THREE.PlaneGeometry(1, 1);
    var alpha = makeAlphaAttr(cap);
    var uvRect = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    uvRect.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', alpha);
    geo.setAttribute('aUvRect', uvRect);

    var mat = new THREE.MeshBasicMaterial({
      map: this._atlas,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      color: 0xffffff
    });
    patchInstanced(mat, true);
    var mesh = new THREE.InstancedMesh(geo, mat, cap);
    initZeroMatrices(mesh, cap);
    mesh.renderOrder = 2;
    mesh.count = Math.min(cap, this.decalCap);
    this.root.add(mesh);
    return {
      mesh: mesh, cap: cap, head: 0,
      alpha: alpha, uvRect: uvRect,
      age: new Float32Array(cap),
      ttl: new Float32Array(cap),
      life: life,
      rectIndex: new Uint8Array(cap),
      active: new Uint8Array(cap)
    };
  };

  FX.prototype._buildDecals = function () {
    if (this.decals) return;
    this._ensureAtlas();
    if (!this._holeRects.length) this._holeRects = [{ u: 0, v: 0.5, su: 0.25, sv: 0.25 }];
    if (!this._splatRects.length) this._splatRects = [{ u: 0, v: 0.8, su: 0.25, sv: 0.2 }];
    var holes = this._makeDecalMesh(HOLE_CAP, this._holeRects, 30);
    var splats = this._makeDecalMesh(SPLAT_CAP, this._splatRects, 40);
    this.decals = { holes: holes.mesh, splats: splats.mesh };
    this.decalPool = { holes: holes.mesh, splats: splats.mesh, cap: this.decalCap };
    this._holeState = holes;
    this._splatState = splats;
    this.setTier((this.game.render && this.game.render.tierName) || this.game.tier || 'high');
  };

  FX.prototype._spawnDecal = function (state, point, normal, size, life) {
    if (!state) return;
    var cap = Math.min(state.cap, this.decalCap);
    if (cap <= 0) return;
    var rects = state === this._holeState ? this._holeRects : this._splatRects;
    if (!rects.length) return;
    var idx = state.head % cap;
    state.head = (state.head + 1) % cap;
    var rectIndex = Math.floor(Math.random() * rects.length) % rects.length;
    var r = rects[rectIndex];
    state.rectIndex[idx] = rectIndex;

    _v1.set(point.x || 0, point.y || 0, point.z || 0);
    if (normal) _v2.set(normal.x || 0, normal.y || 0, normal.z || 0); else _v2.set(0, 1, 0);
    if (_v2.lengthSq() < 1e-6) _v2.set(0, 1, 0);
    _v2.normalize();
    _v1.addScaledVector(_v2, 0.012 + Math.random() * 0.008);
    _v1.x += rand(-0.012, 0.012);
    _v1.y += rand(-0.012, 0.012);
    _v1.z += rand(-0.012, 0.012);

    _q1.setFromUnitVectors(_zAxis, _v2);
    _e1.set(0, 0, Math.random() * Math.PI * 2, 'XYZ');
    _q2.setFromEuler(_e1);
    _q1.multiply(_q2);
    _v3.setScalar(size);
    _m1.compose(_v1, _q1, _v3);
    state.mesh.setMatrixAt(idx, _m1);
    state.mesh.instanceMatrix.needsUpdate = true;

    var uvr = state.uvRect.array;
    uvr[idx * 4] = r.u; uvr[idx * 4 + 1] = r.v; uvr[idx * 4 + 2] = r.su; uvr[idx * 4 + 3] = r.sv;
    state.uvRect.needsUpdate = true;
    state.alpha.array[idx] = 1;
    state.alpha.needsUpdate = true;
    state.age[idx] = 0;
    state.ttl[idx] = life || state.life;
    state.active[idx] = 1;
  };

  FX.prototype._tickDecal = function (state, dt) {
    if (!state) return;
    var cap = Math.min(state.cap, this.decalCap);
    var any = false, changed = false;
    for (var i = 0; i < cap; i++) {
      if (!state.active[i]) continue;
      any = true;
      state.age[i] += dt;
      var life = state.ttl[i];
      if (state.age[i] >= life) {
        state.active[i] = 0;
        state.alpha.array[i] = 0;
        state.mesh.setMatrixAt(i, _zeroM);
        state.mesh.instanceMatrix.needsUpdate = true;
        changed = true;
        continue;
      }
      var hold = life * 0.72;
      var a = 1;
      if (state.age[i] > hold) a = clamp(1 - (state.age[i] - hold) / Math.max(0.001, life - hold), 0, 1);
      if (Math.abs(state.alpha.array[i] - a) > 0.004) {
        state.alpha.array[i] = a;
        changed = true;
      }
    }
    if (changed || any) state.alpha.needsUpdate = true;
  };

  FX.prototype.bulletHole = function (point, normal) {
    this._buildDecals();
    var size = rand(0.15, 0.24);
    this._spawnDecal(this._holeState, point, normal, size, rand(24, 32));
  };

  FX.prototype.splat = function (point, normal, size) {
    this._buildDecals();
    this._spawnDecal(this._splatState, point, normal, size || rand(0.55, 1.05), rand(30, 42));
  };

  // ---------------------------------------------------------------- puffs
  FX.prototype._buildPuffs = function () {
    var tris = 8;
    var pos = new Float32Array(tris * 9);
    for (var i = 0; i < tris; i++) {
      var a0 = (i / tris) * Math.PI * 2;
      var a1 = ((i + 1) / tris) * Math.PI * 2;
      var r0 = i % 2 ? 0.44 : 0.3;
      var r1 = (i + 1) % 2 ? 0.44 : 0.3;
      var o = i * 9;
      pos[o] = 0; pos[o + 1] = 0; pos[o + 2] = 0;
      pos[o + 3] = Math.cos(a0) * r0; pos[o + 4] = Math.sin(a0) * r0; pos[o + 5] = 0;
      pos[o + 6] = Math.cos(a1) * r1; pos[o + 7] = Math.sin(a1) * r1; pos[o + 8] = 0;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var alpha = makeAlphaAttr(PUFF_CAP);
    geo.setAttribute('aAlpha', alpha);
    // White base so the per-instance ink/amber/teal colours show correctly.
    var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    patchInstanced(mat, false);
    var mesh = new THREE.InstancedMesh(geo, mat, PUFF_CAP);
    initZeroMatrices(mesh, PUFF_CAP);
    mesh.renderOrder = 3;
    mesh.count = this.puffCap;
    this.root.add(mesh);

    var colors = new Float32Array(PUFF_CAP * 3);
    for (var c = 0; c < PUFF_CAP; c++) {
      colors[c * 3] = 0.083; colors[c * 3 + 1] = 0.071; colors[c * 3 + 2] = 0.11;
    }
    mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

    this._puff = mesh;
    this._puffState = {
      cap: PUFF_CAP, head: 0, alpha: alpha,
      px: new Float32Array(PUFF_CAP), py: new Float32Array(PUFF_CAP), pz: new Float32Array(PUFF_CAP),
      vx: new Float32Array(PUFF_CAP), vy: new Float32Array(PUFF_CAP), vz: new Float32Array(PUFF_CAP),
      age: new Float32Array(PUFF_CAP), ttl: new Float32Array(PUFF_CAP),
      size: new Float32Array(PUFF_CAP), spin: new Float32Array(PUFF_CAP),
      rot: new Float32Array(PUFF_CAP), active: new Uint8Array(PUFF_CAP)
    };
  };

  FX.prototype._spawnPuff = function (x, y, z, vx, vy, vz, size, life, hex) {
    var st = this._puffState;
    if (!st) return;
    var cap = Math.min(st.cap, this.puffCap);
    if (cap <= 0) return;
    var i = st.head % cap;
    st.head = (st.head + 1) % cap;
    st.px[i] = x; st.py[i] = y; st.pz[i] = z;
    st.vx[i] = vx; st.vy[i] = vy; st.vz[i] = vz;
    st.size[i] = size; st.ttl[i] = life; st.age[i] = 0;
    st.spin[i] = rand(-3.5, 3.5);
    st.rot[i] = Math.random() * Math.PI * 2;
    st.alpha.array[i] = 1;
    st.active[i] = 1;
    if (hex !== undefined && this._puff.instanceColor) {
      _c1.setHex(hex);
      this._puff.setColorAt(i, _c1);
      this._puff.instanceColor.needsUpdate = true;
    }
    this._puff.count = cap;
  };

  FX.prototype.puff = function (point, count, hex) {
    if (!point || !this._puffState) return;
    var n = Math.max(1, Math.min(28, count || 6));
    var hx = hex === undefined ? INK : hex;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var up = rand(0.25, 2.1);
      var sp = rand(0.25, 2.3);
      this._spawnPuff(
        point.x + rand(-0.08, 0.08), point.y + rand(-0.08, 0.12), point.z + rand(-0.08, 0.08),
        Math.cos(a) * sp, up, Math.sin(a) * sp,
        rand(0.055, 0.17), rand(0.32, 0.68), hx
      );
    }
  };

  FX.prototype.deathPuff = function (point, size) {
    if (!point) return;
    var s = Math.max(0.6, size || 1);
    var n = 8 + Math.round(s * 4);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      var sp = rand(0.8, 3.2);
      this._spawnPuff(
        point.x + rand(-0.25, 0.25) * s, point.y + rand(0.15, 1.1) * s, point.z + rand(-0.25, 0.25) * s,
        Math.cos(a) * sp, rand(0.6, 3.2), Math.sin(a) * sp,
        rand(0.12, 0.36) * s, rand(0.45, 0.9), INK
      );
    }
    this._spawnPuff(point.x, point.y + 0.4 * s, point.z, 0, 1.7, 0, 0.5 * s, 0.55, INK);
  };

  FX.prototype._tickPuffs = function (dt) {
    var st = this._puffState;
    if (!st || !this._puff) return;
    var cap = Math.min(st.cap, this.puffCap);
    var cam = this.camera;
    var any = false;
    for (var i = 0; i < cap; i++) {
      if (!st.active[i]) continue;
      any = true;
      st.age[i] += dt;
      var life = st.ttl[i];
      if (st.age[i] >= life) {
        st.active[i] = 0;
        st.alpha.array[i] = 0;
        this._puff.setMatrixAt(i, _zeroM);
        this._puff.instanceMatrix.needsUpdate = true;
        continue;
      }
      st.vy[i] -= 5.2 * dt;
      st.vx[i] *= (1 - 2.1 * dt);
      st.vz[i] *= (1 - 2.1 * dt);
      st.px[i] += st.vx[i] * dt;
      st.py[i] += st.vy[i] * dt;
      st.pz[i] += st.vz[i] * dt;
      st.rot[i] += st.spin[i] * dt;
      var k = st.age[i] / life;
      var sc = st.size[i] * (0.55 + k * 1.3);
      st.alpha.array[i] = (1 - k) * (1 - k);
      if (cam) _q1.copy(cam.quaternion); else _q1.identity();
      _e1.set(0, 0, st.rot[i], 'XYZ');
      _q2.setFromEuler(_e1);
      _q1.multiply(_q2);
      _v1.set(st.px[i], st.py[i], st.pz[i]);
      _v2.set(sc, sc, sc);
      _m1.compose(_v1, _q1, _v2);
      this._puff.setMatrixAt(i, _m1);
      this._puff.instanceMatrix.needsUpdate = true;
    }
    if (any) st.alpha.needsUpdate = true;
  };

  // ---------------------------------------------------------------- words
  FX.prototype._buildWords = function () {
    if (this.words) return;
    this._ensureAtlas();
    var wordMap = this._uv.word || this._uv.words || null;
    var tex = this._atlas;
    var any = false;
    for (var w = 0; w < WORDS.length; w++) {
      var name = WORDS[w];
      var r = wordRect(wordMap, name);
      if (!r) continue;
      any = true;
      this._wordGeoms[name] = this._makeWordGeometry(r);
    }
    if (!any) {
      // Last resort: a wide paper plate with no atlas word.  Still readable as
      // a comic burst because of the ink border, and never crashes a boss phase.
      for (var q = 0; q < WORDS.length; q++) this._wordGeoms[WORDS[q]] = new THREE.PlaneGeometry(1, 1);
    }

    for (var i = 0; i < WORD_CAP; i++) {
      var mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0, depthWrite: false,
        depthTest: true, side: THREE.DoubleSide, fog: false, alphaTest: 0.01
      });
      var mesh = new THREE.Mesh(this._wordGeoms[WORDS[0]], mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 8;
      this.root.add(mesh);
      this._wordSlots.push({ mesh: mesh, mat: mat, age: 0, ttl: 1, point: new THREE.Vector3(), word: '', size: 1, active: false });
    }
    this.words = true;
  };

  FX.prototype._makeWordGeometry = function (r) {
    var geo = new THREE.PlaneGeometry(1, 1);
    var uv = geo.attributes.uv;
    for (var i = 0; i < uv.count; i++) {
      uv.setXY(i, r.u + uv.getX(i) * r.su, r.v + uv.getY(i) * r.sv);
    }
    uv.needsUpdate = true;
    geo.userData.aspect = r.sv > 1e-6 ? (r.su / r.sv) : 2.5;
    return geo;
  };

  FX.prototype.word = function (text, point) {
    if (!point) return;
    var key = String(text || '').toUpperCase();
    if (WORDS.indexOf(key) < 0) {
      if (key === 'KACHUNK') key = 'KA-CHUNK';
      else return;
    }
    this._buildWords();
    var slot = this._wordSlots[this._wordNext % WORD_CAP];
    this._wordNext = (this._wordNext + 1) % WORD_CAP;
    var geo = this._wordGeoms[key] || this._wordGeoms[WORDS[0]];
    if (!geo) return;
    slot.mesh.geometry = geo;
    slot.mesh.visible = true;
    slot.age = 0;
    slot.ttl = 0.09 + 0.5 + 0.28;
    slot.word = key;
    slot.active = true;
    slot.point.set(point.x, point.y, point.z);
    // Keep the word readable without letting a close melee CLANG swallow the
    // frame: billboard size follows distance, clamped at both ends.
    var dist = this.camera ? this.camera.position.distanceTo(slot.point) : 6;
    slot.size = clamp(dist * 0.28, 0.9, 2.4) * rand(0.92, 1.06);
    slot.mat.opacity = 0.001;
    slot.mesh.scale.setScalar(0.35);
  };

  FX.prototype._tickWords = function (dt) {
    if (!this.words) return;
    var cam = this.camera;
    for (var i = 0; i < this._wordSlots.length; i++) {
      var s = this._wordSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.ttl) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      var pop = 0.09, hold = 0.59, fade = 0.28;
      var scale;
      if (s.age < pop) {
        var t = s.age / pop;
        scale = 0.35 + (s.size - 0.35) * (t * t * (3 - 2 * t)) * 1.05;
        s.mat.opacity = t;
      } else if (s.age < hold) {
        var o = (s.age - pop) / 0.11;
        scale = s.size * (1 + Math.sin(Math.min(1, o) * Math.PI) * 0.04);
        s.mat.opacity = 1;
      } else {
        var f = clamp((s.age - hold) / fade, 0, 1);
        scale = s.size * (1 + 0.04 * (1 - f));
        s.mat.opacity = 1 - f;
      }
      var aspect = (s.mesh.geometry && s.mesh.geometry.userData.aspect) || 2.5;
      s.mesh.scale.set(scale, scale / aspect, 1);
      if (cam) {
        _v1.copy(s.point);
        _v2.copy(cam.position).sub(_v1);
        var d = _v2.length();
        if (d > 0.001) {
          _v2.multiplyScalar(1 / d);
          s.mesh.position.copy(s.point).addScaledVector(_v2, 0.28).addScaledVector(_yAxis, 0.65);
        } else {
          s.mesh.position.copy(s.point).addScaledVector(_yAxis, 0.65);
        }
        s.mesh.quaternion.copy(cam.quaternion);
      } else {
        s.mesh.position.copy(s.point);
      }
    }
  };

  // ---------------------------------------------------------------- tracers
  FX.prototype._buildTracers = function () {
    var positions = [];
    var colors = [];
    var cOuter = new THREE.Color(0.06, 0.05, 0.08);
    var cInner = new THREE.Color(1, 1, 1);

    function quad(axis, half, z0, z1, col) {
      var a, b, c, d;
      if (axis === 'x') {
        a = [-half, 0, z0]; b = [half, 0, z0]; c = [half, 0, z1]; d = [-half, 0, z1];
      } else {
        a = [0, -half, z0]; b = [0, half, z0]; c = [0, half, z1]; d = [0, -half, z1];
      }
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      positions.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      for (var i = 0; i < 6; i++) colors.push(col.r, col.g, col.b);
    }
    for (var pass = 0; pass < 2; pass++) {
      var half = pass === 0 ? 1.0 : 0.28;
      var col = pass === 0 ? cOuter : cInner;
      quad('x', half, 0, 1, col);
      quad('y', half, 0, 1, col);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
    var alpha = makeAlphaAttr(TRACER_CAP);
    geo.setAttribute('aAlpha', alpha);
    var mat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, side: THREE.DoubleSide
    });
    patchInstanced(mat, false);
    var mesh = new THREE.InstancedMesh(geo, mat, TRACER_CAP);
    initZeroMatrices(mesh, TRACER_CAP);
    mesh.count = TRACER_CAP;
    mesh.renderOrder = 4;
    this.root.add(mesh);

    var c = new Float32Array(TRACER_CAP * 3);
    for (var k = 0; k < TRACER_CAP; k++) { c[k * 3] = 1; c[k * 3 + 1] = 1; c[k * 3 + 2] = 1; }
    mesh.instanceColor = new THREE.InstancedBufferAttribute(c, 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

    this._tracer = mesh;
    this._tracerState = {
      head: 0, alpha: alpha,
      age: new Float32Array(TRACER_CAP), ttl: new Float32Array(TRACER_CAP),
      active: new Uint8Array(TRACER_CAP)
    };
  };

  FX.prototype.tracer = function (from, to, colorHex) {
    if (!this._tracer || !from || !to) return;
    _v1.set(to.x - from.x, to.y - from.y, to.z - from.z);
    var len = _v1.length();
    if (len < 0.08) return;
    _v1.multiplyScalar(1 / len);
    var st = this._tracerState;
    var i = st.head;
    st.head = (st.head + 1) % TRACER_CAP;
    _q1.setFromUnitVectors(_zAxis, _v1);
    _v2.set(from.x, from.y, from.z);
    var width = rand(0.045, 0.075);
    _v3.set(width, width, len);
    _m1.compose(_v2, _q1, _v3);
    this._tracer.setMatrixAt(i, _m1);
    this._tracer.instanceMatrix.needsUpdate = true;
    if (colorHex !== undefined && this._tracer.instanceColor) {
      _c1.setHex(colorHex);
      this._tracer.setColorAt(i, _c1);
      this._tracer.instanceColor.needsUpdate = true;
    }
    st.age[i] = 0;
    st.ttl[i] = 0.07;
    st.alpha.array[i] = 1;
    st.active[i] = 1;
    st.alpha.needsUpdate = true;
  };

  FX.prototype._tickTracers = function (dt) {
    var st = this._tracerState;
    if (!st) return;
    var any = false;
    for (var i = 0; i < TRACER_CAP; i++) {
      if (!st.active[i]) continue;
      any = true;
      st.age[i] += dt;
      if (st.age[i] >= st.ttl[i]) {
        st.active[i] = 0;
        st.alpha.array[i] = 0;
        this._tracer.setMatrixAt(i, _zeroM);
        this._tracer.instanceMatrix.needsUpdate = true;
      } else {
        st.alpha.array[i] = 1 - st.age[i] / st.ttl[i];
      }
    }
    if (any) st.alpha.needsUpdate = true;
  };

  // ---------------------------------------------------------- muzzle flash
  FX.prototype._buildMuzzles = function () {
    var pts = [];
    var spikes = 7;
    for (var i = 0; i < spikes * 2; i++) {
      var a = (i / (spikes * 2)) * Math.PI * 2;
      var r = i % 2 === 0 ? 0.5 : 0.16;
      pts.push(Math.cos(a) * r, Math.sin(a) * r, 0);
    }
    var pos = [];
    for (var s = 0; s < spikes * 2; s++) {
      var a0 = (s / (spikes * 2)) * Math.PI * 2;
      var a1 = ((s + 1) / (spikes * 2)) * Math.PI * 2;
      var r0 = s % 2 === 0 ? 0.5 : 0.16;
      var r1 = (s + 1) % 2 === 0 ? 0.5 : 0.16;
      pos.push(0, 0, 0, Math.cos(a0) * r0, Math.sin(a0) * r0, 0, Math.cos(a1) * r1, Math.sin(a1) * r1, 0);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    for (var k = 0; k < MUZZLE_CAP; k++) {
      var mat = new THREE.MeshBasicMaterial({
        color: AMBER, transparent: true, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, fog: false
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 9;
      this.root.add(mesh);
      this._muzzlePool.push({ mesh: mesh, mat: mat, age: 0, ttl: 0.075, active: false, scale: 1 });
    }
  };

  FX.prototype.muzzle = function (point) {
    if (!point || !this._muzzlePool.length) return;
    var f = this._muzzlePool[this._muzzleIndex % MUZZLE_CAP];
    this._muzzleIndex = (this._muzzleIndex + 1) % MUZZLE_CAP;
    f.mesh.position.set(point.x + rand(-0.02, 0.02), point.y + rand(-0.02, 0.02), point.z + rand(-0.02, 0.02));
    f.scale = rand(0.13, 0.23);
    f.mesh.rotation.z = Math.random() * Math.PI * 2;
    f.mesh.visible = true;
    f.mat.opacity = 1;
    f.age = 0;
    f.active = true;
  };

  FX.prototype._tickMuzzles = function (dt) {
    var cam = this.camera;
    for (var i = 0; i < this._muzzlePool.length; i++) {
      var f = this._muzzlePool[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.ttl) {
        f.active = false;
        f.mesh.visible = false;
        continue;
      }
      var k = f.age / f.ttl;
      f.mesh.scale.setScalar(f.scale * (1 + k * 0.8));
      f.mat.opacity = 1 - k;
      if (cam) f.mesh.quaternion.copy(cam.quaternion);
    }
  };

  // --------------------------------------------------------------- explosion
  FX.prototype.explosion = function (point, radius, bossPhase) {
    if (!point) return;
    var r = Math.max(1.2, radius || 4);
    var n = 18;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
      var sp = rand(1.8, 5.2);
      this._spawnPuff(
        point.x + Math.cos(a) * rand(0.1, 0.6), point.y + rand(0.15, 0.8), point.z + Math.sin(a) * rand(0.1, 0.6),
        Math.cos(a) * sp, rand(1.2, 3.6), Math.sin(a) * sp,
        rand(0.16, 0.42), rand(0.45, 0.85), INK
      );
    }
    // A big flat splat on the floor (or a wall springing out of the blast).
    var ground = null;
    if (this.game.world && this.game.world.raycast) {
      _v1.set(point.x, point.y + 0.9, point.z);
      _v2.set(0, -1, 0);
      ground = this.game.world.raycast(_v1, _v2, 4.5);
    }
    this._buildDecals();
    if (ground && ground.point) {
      this.splat(ground.point, ground.normal || _yAxis, Math.min(2.6, 0.9 + r * 0.32));
    } else {
      this.splat(point, _yAxis, Math.min(2.2, 0.8 + r * 0.22));
    }
    this.word('FWOOM', point);

    var d = 999;
    if (this.camera) d = this.camera.position.distanceTo(point);
    if (d < 12) this.shake(d <= 6 ? 1.5 : 1.5 * clamp(1 - (d - 6) / 6, 0, 1));
    if (bossPhase) {
      this.word('KA-CHUNK', point);
      this.hitStop(35);
    }
  };

  FX.prototype.bossPhase = function (point) {
    if (point) {
      this.word('KA-CHUNK', point);
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * Math.PI * 2;
        this._spawnPuff(point.x + Math.cos(a) * rand(0.3, 1.2), point.y + rand(0.2, 1.6), point.z + Math.sin(a) * rand(0.3, 1.2),
          Math.cos(a) * rand(1, 3), rand(0.6, 2.5), Math.sin(a) * rand(1, 3),
          rand(0.2, 0.45), rand(0.5, 0.9), INK);
      }
      this.deathPuff(point, 1.4);
    }
    this.hitStop(35);
    this.shake(1.5);
  };

  // ------------------------------------------------------------- flash-bang
  FX.prototype._ensureFlashEl = function () {
    if (this._flashEl) return this._flashEl;
    var doc = root.document;
    if (!doc || !doc.body) return null;
    var el = doc.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = [
      'position:fixed', 'left:0', 'top:0', 'width:100%', 'height:100%',
      'pointer-events:none', 'z-index:40', 'opacity:0', 'background:#FFFDF7',
      'transition:none', 'will-change:opacity'
    ].join(';');
    doc.body.appendChild(el);
    this._flashEl = el;
    return el;
  };

  FX.prototype.flashPlayer = function (duration, intensity) {
    var el = this._ensureFlashEl();
    if (!el) return;
    var reduce = !!(this.game.settings && this.game.settings.reduceFlash);
    var peak = isFinite(intensity) ? clamp(intensity, 0, 1) : 1;
    if (reduce) peak = Math.min(0.6, peak);
    this._flashPeak = peak;
    this._flashT = 0;
    var dur = isFinite(duration) ? Math.max(0.2, duration) : 1.2;
    this._flashHold = Math.min(1.6, Math.max(0.25, dur * 0.45));
    this._flashFade = 1.5;
    el.style.background = reduce
      ? 'repeating-linear-gradient(135deg, rgba(255,253,247,0.95) 0px, rgba(255,253,247,0.95) 9px, rgba(21,18,28,0.22) 9px, rgba(21,18,28,0.22) 12px)'
      : '#FFFDF7';
    el.style.opacity = '0';
  };

  FX.prototype.clearFlash = function () {
    this._flashT = 1e9;
    if (this._flashEl) this._flashEl.style.opacity = '0';
  };

  FX.prototype._tickFlash = function (dt) {
    if (!this._flashEl) return;
    this._flashT += dt;
    var opacity = 0;
    var atk = 0.045;
    if (this._flashT < atk) opacity = this._flashPeak * (this._flashT / atk);
    else if (this._flashT < atk + this._flashHold) opacity = this._flashPeak;
    else {
      var f = (this._flashT - atk - this._flashHold) / this._flashFade;
      opacity = this._flashPeak * clamp(1 - f, 0, 1);
    }
    this._flashEl.style.opacity = String(Math.round(opacity * 1000) / 1000);
  };

  // ------------------------------------------------------------------ shake
  FX.prototype.shake = function (deg) {
    if (!this._shakeEnabled) return;
    if (this.game.settings && this.game.settings.shake === false) return;
    var d = Math.max(0, deg || 0);
    if (d <= 0) return;
    this._shakeAmp = Math.max(this._shakeAmp, d);
    this._shakeTime = this._shakeDur;
  };

  FX.prototype.applyShake = function (camera, dt) {
    if (!this._shakeEnabled || (this.game.settings && this.game.settings.shake === false)) {
      this._shakeAmp = 0;
      this._shakePitch = this._shakeYaw = this._shakeRoll = 0;
      return;
    }
    if (this._shakeAmp <= 0) {
      this._shakePitch = this._shakeYaw = this._shakeRoll = 0;
      return;
    }
    this._shakeTime = Math.max(0, this._shakeTime - (dt || 0));
    var k = this._shakeTime / this._shakeDur;
    var env = k * k;
    var t = this.time * 60 + this._shakeSeed;
    var amp = this._shakeAmp * Math.PI / 180 * env;
    this._shakePitch = amp * (0.62 * Math.sin(t * 1.07) + 0.38 * Math.sin(t * 1.71 + 1.3));
    this._shakeYaw = amp * 0.82 * Math.sin(t * 1.31 + 0.7);
    this._shakeRoll = amp * 0.68 * Math.sin(t * 1.63 + 2.1);
    if (this._shakeTime <= 0) this._shakeAmp = 0;
  };

  // ------------------------------------------------------------------ update
  FX.prototype.update = function (dt) {
    dt = clamp(dt || 0, 0, 0.1);
    this.time += dt;
    if (this._holeState) this._tickDecal(this._holeState, dt);
    if (this._splatState) this._tickDecal(this._splatState, dt);
    this._tickPuffs(dt);
    this._tickWords(dt);
    this._tickTracers(dt);
    this._tickMuzzles(dt);
    this._tickFlash(dt);
  };

  FX.prototype.clear = function () {
    var states = [this._holeState, this._splatState];
    for (var s = 0; s < states.length; s++) {
      var st = states[s];
      if (!st) continue;
      for (var i = 0; i < st.cap; i++) {
        st.active[i] = 0;
        st.alpha.array[i] = 0;
        st.mesh.setMatrixAt(i, _zeroM);
      }
      st.alpha.needsUpdate = true;
      st.mesh.instanceMatrix.needsUpdate = true;
    }
    if (this._puffState) {
      var p = this._puffState;
      for (var j = 0; j < p.cap; j++) {
        p.active[j] = 0;
        p.alpha.array[j] = 0;
        this._puff.setMatrixAt(j, _zeroM);
      }
      p.alpha.needsUpdate = true;
      this._puff.instanceMatrix.needsUpdate = true;
    }
    if (this._tracerState) {
      var tr = this._tracerState;
      for (var k = 0; k < TRACER_CAP; k++) {
        tr.active[k] = 0;
        tr.alpha.array[k] = 0;
        this._tracer.setMatrixAt(k, _zeroM);
      }
      tr.alpha.needsUpdate = true;
      this._tracer.instanceMatrix.needsUpdate = true;
    }
    if (this.words) {
      for (var w = 0; w < this._wordSlots.length; w++) {
        this._wordSlots[w].active = false;
        this._wordSlots[w].mesh.visible = false;
      }
    }
    for (var m = 0; m < this._muzzlePool.length; m++) {
      this._muzzlePool[m].active = false;
      this._muzzlePool[m].mesh.visible = false;
    }
    this.clearFlash();
    this._shakeAmp = 0;
    this._shakePitch = this._shakeYaw = this._shakeRoll = 0;
  };

  FX.prototype.hitStop = function (ms) {
    if (this.game && typeof this.game.hitStop === 'function') this.game.hitStop(ms);
  };

  FX.prototype.arc = function (angle) {
    if (this.game && this.game.hud && typeof this.game.hud.damageArc === 'function') {
      try { this.game.hud.damageArc(angle); } catch (e) { /* HUD not mounted */ }
    }
  };

  FX.WORDS = WORDS;
  FX.TIER_CAPS = TIER_CAPS;
  NS.game.FX = FX;
})(typeof window !== 'undefined' ? window : globalThis);
