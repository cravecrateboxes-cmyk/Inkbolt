/*
 * INKBOLT art (art-a): shared toon material, 3-band gradient and palette.
 * Classic script. Attaches to window.INK.assets.toon. Needs global THREE at call time.
 * No lights are created here; the integrator owns lights.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};

  var PAL = {
    ink: '#15121C', paper: '#FFFDF7', cream: '#FFF1D6', sky: '#8ED2FF', teal: '#12C7B6',
    tangerine: '#FF8A3D', bubblegum: '#FF7FB0', sand: '#F6D57A', purple: '#8A6CD8',
    health: '#5BCF4A', ammo: '#2F7BEA', red: '#F0443A', amber: '#FFB21E',
    gunmetal: '#2B2A33', shadow: '#5E4F8C',
    gemChip: '#12C7B6', gemShard: '#FF7FB0', gemCore: '#FFC23A',
    tin: '#C9CFD6', rust: '#D9663B', binGreen: '#4FA36A', bottleBlue: '#3E86D8',
    jarOrange: '#F08A2E', steel: '#7D8796', canRed: '#E2483D', dumpGreen: '#2F7F5E',
    lidGrey: '#6E7480'
  };

  function hexToRGB(h) {
    var n = parseInt(String(h).replace('#', ''), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  var SHADOW = hexToRGB(PAL.shadow);
  var TINT_K = 0.6;          // how far the darkest band leans toward Shadow Tint
  var BANDS = [0.62, 0.84, 1.0];

  var grad = null, worldMat = null, flat = Object.create(null);

  // 3x1 NearestFilter ramp. Darkest band 0.62 tinted toward #5E4F8C; then 0.84 and 1.0.
  function gradient() {
    if (grad) return grad;
    var TH = root.THREE;
    var mx = Math.max(SHADOW[0], SHADOW[1], SHADOW[2]);
    var mix = [0, 1, 2].map(function (i) { return (1 - TINT_K) + TINT_K * (SHADOW[i] / mx); });
    var px = [
      [BANDS[0] * mix[0], BANDS[0] * mix[1], BANDS[0] * mix[2]],
      [BANDS[1], BANDS[1], BANDS[1]],
      [BANDS[2], BANDS[2], BANDS[2]]
    ];
    var data = new Uint8Array(12);
    for (var i = 0; i < 3; i++) {
      for (var c = 0; c < 3; c++) data[i * 4 + c] = Math.round(px[i][c] * 255);
      data[i * 4 + 3] = 255;
    }
    var tex = new TH.DataTexture(data, 3, 1, TH.RGBAFormat, TH.UnsignedByteType);
    tex.minFilter = TH.NearestFilter;
    tex.magFilter = TH.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    grad = tex;
    return grad;
  }

  // The one shared material for every vertex-coloured mesh (zones, robots, weapons).
  function worldMaterial() {
    if (worldMat) return worldMat;
    var TH = root.THREE;
    worldMat = new TH.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: gradient(),
      fog: true
    });
    return worldMat;
  }

  function hexKey(c) {
    if (typeof c === 'number') return '#' + ('000000' + c.toString(16)).slice(-6);
    var s = String(c).toLowerCase();
    return s.charAt(0) === '#' ? s : '#' + s;
  }

  // Cached flat-colour MeshToonMaterial, one per hex.
  function material(c) {
    var key = hexKey(c);
    if (!flat[key]) {
      var TH = root.THREE;
      flat[key] = new TH.MeshToonMaterial({ color: key, gradientMap: gradient(), fog: true });
    }
    return flat[key];
  }

  NS.assets.toon = {
    PAL: PAL,
    palette: PAL,
    ink: PAL.ink,
    paper: PAL.paper,
    BANDS: BANDS,
    rgb: hexToRGB,
    gradient: gradient,
    worldMaterial: worldMaterial,
    material: material,
    inkMaterial: function () { return material(PAL.ink); }
  };

  if (typeof module === 'object' && module.exports) module.exports = NS.assets.toon;
})(typeof window !== 'undefined' ? window : globalThis);
