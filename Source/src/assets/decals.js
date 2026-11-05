/*
 * INKBOLT art (art-a): decal atlas drawn in code on a 512 x 512 canvas.
 * Layout (canvas pixels, origin top-left):
 *   splat x4   128 x 128 at y 0
 *   hole  x2   128 x 128 at y 128
 *   scope      256 x 256 at (256,128)
 *   word  x6   256 x 64  at (0,256) (0,320) (0,384) (0,448) (256,384) (256,448)
 * atlas() -> { texture: THREE.CanvasTexture, uv }; decals.UV === uv.
 * uv entries are { u, v, su, sv, w, h } in texture space (bottom-left origin, flipY on).
 * scopeTexture() -> full-frame scope overlay CanvasTexture.
 * Words draw in Archivo when the font is loaded; call atlas() after document.fonts is ready.
 * Classic script. Attaches to window.INK.assets.decals.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};

  var SIZE = 512;
  var INK = '#15121C', PAPER = '#FFFDF7', AMBER = '#FFB21E', TEAL = '#12C7B6';
  var PINK = '#FF7FB0', TANG = '#FF8A3D', GREEN = '#5BCF4A', SAND = '#F6D57A';

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Layout table (pixels).
  var L = {
    splat: [[0, 0, 128], [128, 0, 128], [256, 0, 128], [384, 0, 128]],
    hole: [[0, 128, 128], [128, 128, 128]],
    scope: [256, 128, 256],
    word: {
      'BLAM': [0, 256, 256, 64],
      'KRUNCH': [0, 320, 256, 64],
      'CLANG': [0, 384, 256, 64],
      'FWOOM': [0, 448, 256, 64],
      'ZAP': [256, 384, 256, 64],
      'KA-CHUNK': [256, 448, 256, 64]
    }
  };

  var WORD_FILL = {
    'BLAM': PAPER, 'KRUNCH': AMBER, 'CLANG': PAPER, 'FWOOM': PINK, 'ZAP': TEAL, 'KA-CHUNK': PAPER
  };

  function rect(x, y, w, h) {
    return { u: x / SIZE, v: 1 - (y + h) / SIZE, su: w / SIZE, sv: h / SIZE, w: w, h: h };
  }

  // Shared UV table, fixed at load so it is known before any canvas exists.
  var UV = {
    splat: L.splat.map(function (r) { return rect(r[0], r[1], r[2], r[2]); }),
    hole: L.hole.map(function (r) { return rect(r[0], r[1], r[2], r[2]); }),
    word: {},
    scope: rect(L.scope[0], L.scope[1], L.scope[2], L.scope[2])
  };
  Object.keys(L.word).forEach(function (k) {
    var r = L.word[k];
    UV.word[k] = rect(r[0], r[1], r[2], r[3]);
  });

  // ------------------------------------------------------------ drawing
  function splat(ctx, cx, cy, R, seed, spikes) {
    var r = rng(seed), N = 40, pts = [], i;
    for (i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2;
      var base = 0.66 + 0.16 * r();
      if (i % spikes === 0) base += 0.18 + 0.2 * r();
      if (i % spikes === 2) base -= 0.12 * r();
      var rr = Math.min(base, 1.2) * R;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    ctx.fillStyle = INK;
    ctx.beginPath();
    var m0 = [(pts[N - 1][0] + pts[0][0]) / 2, (pts[N - 1][1] + pts[0][1]) / 2];
    ctx.moveTo(m0[0], m0[1]);
    for (i = 0; i < N; i++) {
      var p = pts[i], q = pts[(i + 1) % N];
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    ctx.closePath();
    ctx.fill();
    for (var k = 0; k < 5; k++) {
      var ang = r() * Math.PI * 2, d = R * (0.95 + 0.42 * r()), rad = R * (0.03 + 0.05 * r());
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function hole(ctx, cx, cy, R, seed, cracks) {
    var r = rng(seed), N = 30, i;
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2, rr = R * (0.9 + 0.1 * r());
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    // paper curl rim on the lower arc, outlined in ink
    var a0 = Math.PI * 0.12, a1 = Math.PI * 0.88, rr2 = R + 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(cx, cy, rr2, a0, a1); ctx.stroke();
    ctx.strokeStyle = PAPER; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, rr2, a0, a1); ctx.stroke();
    if (cracks) {
      ctx.strokeStyle = INK; ctx.lineWidth = 4;
      for (i = 0; i < 4; i++) {
        var ca = r() * Math.PI * 2, len = R * (1.2 + 0.4 * r());
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ca) * R * 0.8, cy + Math.sin(ca) * R * 0.8);
        ctx.lineTo(cx + Math.cos(ca) * len, cy + Math.sin(ca) * len);
        ctx.stroke();
      }
    }
  }

  function word(ctx, text, x, y, w, h) {
    var fs = 64, fam = 'Archivo, "Arial Black", Impact, sans-serif';
    ctx.font = 'italic 900 ' + fs + 'px ' + fam;
    var m = ctx.measureText(text).width || 1;
    var size = Math.min(fs, (w - 40) / m * fs, (h - 18) / 0.72);
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.transform(1, 0, -0.18, 1, 0, 0);
    ctx.font = 'italic 900 ' + size + 'px ' + fam;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, size * 0.22);
    ctx.strokeStyle = INK;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = WORD_FILL[text] || PAPER;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function scopeRing(ctx, cx, cy, R) {
    ctx.lineCap = 'butt';
    ctx.strokeStyle = INK;
    ctx.lineWidth = R * 0.12;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.94, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = Math.max(2, R * 0.025);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.8, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = R * 0.03;
    var g0 = R * 0.14, g1 = R * 0.78;
    ctx.beginPath();
    ctx.moveTo(cx - g1, cy); ctx.lineTo(cx - g0, cy);
    ctx.moveTo(cx + g0, cy); ctx.lineTo(cx + g1, cy);
    ctx.moveTo(cx, cy - g1); ctx.lineTo(cx, cy - g0);
    ctx.moveTo(cx, cy + g0); ctx.lineTo(cx, cy + g1);
    ctx.stroke();
  }

  function makeCanvas(w, h) {
    var c = root.document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  var atlasEntry = null, scopeTex = null;

  function drawAtlas(c) {
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, SIZE, SIZE);
    var seeds = [11, 23, 37, 51], spikes = [5, 4, 6, 5];
    L.splat.forEach(function (s, i) {
      splat(ctx, s[0] + 64, s[1] + 64, 36, seeds[i], spikes[i]);
    });
    L.hole.forEach(function (h, i) {
      hole(ctx, h[0] + 64, h[1] + 64, 30, 101 + i * 17, i === 1);
    });
    ctx.save();
    ctx.translate(L.scope[0], L.scope[1]);
    scopeRing(ctx, L.scope[2] / 2, L.scope[2] / 2, L.scope[2] * 0.42);
    ctx.restore();
    Object.keys(L.word).forEach(function (k) {
      var r = L.word[k];
      word(ctx, k, r[0], r[1], r[2], r[3]);
    });
  }

  // Full-frame overlay: ink outside a ring, crosshair inside.
  function drawScope(c) {
    var ctx = c.getContext('2d'), S = c.width, cx = S / 2, cy = S / 2, R = S * 0.42;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(21,18,28,0.86)';
    ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    scopeRing(ctx, cx, cy, R);
    return c;
  }

  // ------------------------------------------------------------ public API
  function atlas() {
    if (atlasEntry) return atlasEntry;
    var T = root.THREE;
    var c = makeCanvas(SIZE, SIZE);
    drawAtlas(c);
    var tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    atlasEntry = { texture: tex, uv: UV, canvas: c };
    return atlasEntry;
  }

  function scopeTexture() {
    if (scopeTex) return scopeTex;
    var T = root.THREE;
    var c = makeCanvas(512, 512);
    drawScope(c);
    scopeTex = new T.CanvasTexture(c);
    scopeTex.needsUpdate = true;
    return scopeTex;
  }

  NS.assets.decals = {
    UV: UV,
    LAYOUT: L,
    atlas: atlas,
    scopeTexture: scopeTexture,
    canvas: function () { return atlas().canvas; },
    words: Object.keys(L.word)
  };

  if (typeof module === 'object' && module.exports) module.exports = NS.assets.decals;
})(typeof window !== 'undefined' ? window : globalThis);
