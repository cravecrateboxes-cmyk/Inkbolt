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

  // Palette-textured toon material for the Blender GLB families (brief 3.1/3.3).
  // Vertex colour RGB carries the posterised AO bake; vertex alpha 0 marks the
  // baked inverted hull, which skips lighting so the outline stays pure Ink.
  var palMats = Object.create(null);
  // Instance colour: pure white = normal, near-white (Paper) = the hit/tell flash, which
  // replaces the body colour instead of multiplying it (a multiply by Paper is invisible);
  // any other tint (blind) multiplies. The hull never flashes.
  function inkPatch(shader) {
    shader.vertexShader = 'varying vec3 vInstC;\n' + shader.vertexShader.replace(
      '#include <color_vertex>',
      '#if defined( USE_COLOR_ALPHA )\n\tvColor = vec4( 1.0 );\n#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )\n' +
      '\tvColor = vec3( 1.0 );\n#endif\n#ifdef USE_COLOR\n\tvColor *= color;\n#endif\n' +
      '#ifdef USE_INSTANCING_COLOR\n\tvInstC = instanceColor.xyz;\n#else\n\tvInstC = vec3( 1.0 );\n#endif'
    );
    shader.fragmentShader = 'varying vec3 vInstC;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#if defined( USE_COLOR_ALPHA )\n\tfloat inkLit = step( 0.5, vColor.a );\n\tdiffuseColor.rgb *= vColor.rgb;\n' +
      '#else\n\tfloat inkLit = 1.0;\n#endif\n' +
      '\tfloat inkFlash = inkLit * step( 0.95, min( vInstC.r, min( vInstC.g, vInstC.b ) ) ) *\n' +
      '\t\tstep( 0.004, 3.0 - vInstC.r - vInstC.g - vInstC.b );\n' +
      '\tdiffuseColor.rgb = mix( diffuseColor.rgb * mix( vec3( 1.0 ), vInstC, inkLit ), vInstC, inkFlash );'
    ).replace(
      'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
      'gl_FragColor = vec4( mix( diffuseColor.rgb, outgoingLight, inkLit ), 1.0 );'
    );
  }
  function paletteMaterial(tex, key) {
    key = key || (tex ? tex.uuid : 'none');
    if (palMats[key]) return palMats[key];
    var TH = root.THREE;
    var m = new TH.MeshToonMaterial({
      color: 0xffffff, map: tex || null, vertexColors: true, gradientMap: gradient(), fog: true
    });
    m.onBeforeCompile = inkPatch;
    m.customProgramCacheKey = function () { return 'inkpal'; };
    m.name = 'PAL_' + String(key).toUpperCase();
    palMats[key] = m;
    return m;
  }

  NS.assets.toon = {
    paletteMaterial: paletteMaterial,
    inkPatch: inkPatch,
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
