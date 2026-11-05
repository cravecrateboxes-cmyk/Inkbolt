/* INKBOLT common props: sky dome, clouds, trail arrow, zone gate, exit hatch, spawn chute,
 * gems, pickups, ink chunks and the weapon pedestal. Classic script, no modules.
 * Exposes INK.assets.common:
 *   sky(hexTop, hexHorizon) -> THREE.Mesh   inside-out dome, vertex colours, no fog. Keep it centred on
 *                                           the camera; radius 400.
 *   cloud(i) -> geometry                    i = 0..2 puff shapes (cloud() = shape 0). Flat ink-outlined discs.
 *   trailArrow() -> geometry                Pop Teal chevron lying on the floor, tip toward +Z, origin at its centre.
 *   gate(theme) -> THREE.Group              zone gate, 2.0 m wide, 3.0 m tall, origin at the floor centre, opening
 *                                           faces +Z. userData.setOpen(t) 0..1 rolls the shutter up into the header;
 *                                           userData.open() / close(); userData.lights = [left, right] teal lamps.
 *   hatch(theme) -> THREE.Group             exit hatch on the floor, 1.4 m square. userData.setOpen(t) 0..1 lifts it.
 *   exitHatch = hatch                       alias.
 *   chute() -> THREE.Group                  spawn chute, 2.4 m pipe. userData.shake(t, amount) jitters its lid;
 *                                           userData.lid is the lid mesh.
 *   gem(type) -> geometry                   'chip' | 'shard' | 'core', origin at the gem's centre.
 *   pickup(kind) -> geometry                'ammo' | 'health' | 'crate', origin at the floor centre.
 *   chunk(i) -> geometry                    i = 0..5 robot shell chunks, origin at the base.
 *   pedestal() -> THREE.Group               weapon pedestal, origin at the floor centre.
 * Every mesh uses the shared toon world material (INK.assets.toon.worldMaterial()) when it exists.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};
  var COMMON = NS.assets.common = NS.assets.common || {};

  // brief palette (section 2.1)
  var INKC = '#15121C', PAPER = '#FFFDF7', CREAM = '#FFF1D6', TEAL = '#12C7B6', BUBBLE = '#FF7FB0',
      AMBER = '#FFB21E', GUN = '#2B2A33', STEEL = '#C9CFD6', STEELD = '#7D8796', GOLD = '#FFC23A',
      AMMO = '#2F7BEA', HEALTH = '#5BCF4A', GRENADE = '#4FA36A', RUST = '#D9663B', SHADOW = '#5E4F8C';
  var OUT = 0.015;

  function Bld() {
    var K = NS.assets.kits;
    if (!K || !K.builder) throw new Error('common: kits.js must be loaded first');
    return new K.builder.Builder();
  }
  var matCache = null;
  function material() {
    if (matCache) return matCache;
    var toon = NS.assets.toon;
    matCache = (toon && toon.worldMaterial) ? toon.worldMaterial() : new root.THREE.MeshLambertMaterial({ vertexColors: true });
    return matCache;
  }
  function meshOf(name, b, x, y, z, outline) {
    var m = new root.THREE.Mesh(b.build({ outline: outline === undefined ? OUT : outline }), material());
    m.name = name;
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  }
  function clamp01(v) { return v > 0 ? (v < 1 ? v : 1) : 0; }
  function rgbOf(hex) {
    var K = NS.assets.kits;
    return K.builder.hexRGB(hex);
  }
  function mixRGB(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function palette(theme) {
    var K = NS.assets.kits;
    return K && K.palette ? K.palette(theme || 'bedroom') : { main: rgbOf('#8ED2FF'), sec: rgbOf('#FFB4CF'), acc: rgbOf('#FFD45E'), gnd: rgbOf('#C79A6B') };
  }

  // ---------------------------------------------------------------- sky dome
  // Vertex-coloured inside-out dome: zenith colour fades to the horizon colour, then a short skirt below the
  // horizon stays at the horizon colour so the fog colour reads as the ground line.
  function sky(hexTop, hexHorizon) {
    var T = root.THREE, R = 400, segU = 24, segV = 8, rows = segV + 2, span = Math.PI / 2 + 0.2;
    var top = rgbOf(hexTop || '#8ED2FF'), hor = rgbOf(hexHorizon || '#FFF1D6');
    var pos = [], col = [], r, u, idx = [];
    for (r = 0; r < rows; r++) {
      var phi = span * r / (rows - 1);
      var t = Math.min(1, phi / (Math.PI / 2));
      var c = mixRGB(top, hor, Math.pow(t, 1.4));
      for (u = 0; u <= segU; u++) {
        var az = Math.PI * 2 * u / segU;
        pos.push(R * Math.sin(phi) * Math.cos(az), R * Math.cos(phi), R * Math.sin(phi) * Math.sin(az));
        col.push(c[0], c[1], c[2]);
      }
    }
    for (r = 0; r < rows - 1; r++) {
      for (u = 0; u < segU; u++) {
        var a = r * (segU + 1) + u, b = a + 1, cc = a + segU + 1, d = cc + 1;
        // wound so the triangles face outward (seen from the inside they are back faces)
        idx.push(a, b, d, a, d, cc);
      }
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    var m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
    m.name = 'Sky';
    m.frustumCulled = false;
    m.renderOrder = -10;
    return m;
  }
  COMMON.sky = sky;

  // ---------------------------------------------------------------- clouds
  var CLOUDS = [
    [[0, 0, 1.2], [1.1, 0.2, 0.9], [-1.0, -0.1, 0.8], [0.2, -0.6, 0.7]],
    [[0, 0, 1.0], [0.9, 0.3, 0.7], [-0.8, 0.3, 0.8]],
    [[0, 0, 0.8], [0.9, -0.2, 0.8], [1.6, 0.1, 0.5], [-0.7, 0, 0.6]]
  ];
  function cloud(i) {
    var k = ((i | 0) % CLOUDS.length + CLOUDS.length) % CLOUDS.length;
    var b = Bld();
    CLOUDS[k].forEach(function (p) { b.cyl(p[0], 0, p[1], p[2], p[2], 0.35, 8, PAPER); });
    return b.build({ outline: 0.04 });
  }
  COMMON.cloud = cloud;

  // ---------------------------------------------------------------- trail arrow
  function trailArrow() {
    var b = Bld(), arm = 0.21;
    // two flat arms meeting at the tip (0, 0, 0.3); each is a bar rotated into place
    var L = Bld(), Rr = Bld();
    L.box(-arm, 0, -0.07, arm, 0.03, 0.07, TEAL, 0);
    Rr.box(-arm, 0, -0.07, arm, 0.03, 0.07, TEAL, 0);
    b.add(L, { ry: 3 * Math.PI / 4, t: [-0.15, 0, 0.15] });
    b.add(Rr, { ry: Math.PI / 4, t: [0.15, 0, 0.15] });
    return b.build({ outline: 0.01 });
  }
  COMMON.trailArrow = trailArrow;

  // ---------------------------------------------------------------- zone gate
  function gate(theme) {
    var T = root.THREE, P = palette(theme), W = 2.0, H = 3.0;
    var grp = new T.Group();
    grp.name = 'ZoneGate';
    var posts = Bld();
    posts.box(-1.2, 0, -0.25, -1.0, H, 0.25, P.main, 0);
    posts.box(1.0, 0, -0.25, 1.2, H, 0.25, P.main, 0);
    var header = Bld();
    header.box(-1.2, H - 0.2, -0.25, 1.2, H + 0.1, 0.25, P.acc, 0);
    var shutter = Bld();
    var slats = 6, s;
    for (s = 0; s < slats; s++) {
      var y0 = s * H / slats, y1 = (s + 1) * H / slats - 0.02;
      shutter.box(-1.0, y0, -0.05, 1.0, y1, 0.05, s % 2 ? P.acc : P.main, 0);
    }
    var lightL = Bld(), lightR = Bld();
    lightL.box(-1.12, H - 0.5, 0.24, -1.04, H - 0.42, 0.34, TEAL, 0);
    lightR.box(1.04, H - 0.5, 0.24, 1.12, H - 0.42, 0.34, TEAL, 0);
    var mPosts = meshOf('Posts', posts, 0, 0, 0);
    var mHeader = meshOf('Header', header, 0, 0, 0);
    var mShutter = meshOf('Shutter', shutter, 0, 0, 0);
    var mLightL = meshOf('LightL', lightL, 0, 0, 0);
    var mLightR = meshOf('LightR', lightR, 0, 0, 0);
    grp.add(mPosts, mHeader, mShutter, mLightL, mLightR);
    grp.userData.width = W;
    grp.userData.height = H;
    grp.userData.lights = [mLightL, mLightR];
    grp.userData.setOpen = function (t) {
      var k = clamp01(t);
      // the bottom edge rises to the header; the top stays in place, so the shutter stays inside the frame
      mShutter.position.y = k * 0.9 * H;
      mShutter.scale.y = 1 - 0.9 * k;
    };
    grp.userData.open = function () { grp.userData.setOpen(1); };
    grp.userData.close = function () { grp.userData.setOpen(0); };
    grp.userData.setOpen(0);
    return grp;
  }
  COMMON.gate = gate;

  // ---------------------------------------------------------------- exit hatch
  function hatch(theme) {
    var T = root.THREE, P = palette(theme), S = 0.7;
    var grp = new T.Group();
    grp.name = 'ExitHatch';
    var frame = Bld();
    frame.box(-S - 0.12, 0, -S - 0.12, S + 0.12, 0.08, -S, P.acc, 0);
    frame.box(-S - 0.12, 0, S, S + 0.12, 0.08, S + 0.12, P.acc, 0);
    frame.box(-S - 0.12, 0, -S, -S, 0.08, S, P.acc, 0);
    frame.box(S, 0, -S, S + 0.12, 0.08, S, P.acc, 0);
    var door = Bld();
    door.box(-S, 0, 0, S, 0.1, 2 * S, P.main, 0.02);
    door.box(-0.18, 0.1, S * 1.2, 0.18, 0.14, S * 1.7, GUN, 0.01);
    grp.add(meshOf('Frame', frame, 0, 0, 0));
    var doorM = meshOf('Door', door, 0, 0, -S);
    grp.add(doorM);
    grp.userData.door = doorM;
    grp.userData.setOpen = function (t) { doorM.rotation.x = -clamp01(t) * 1.4; };
    grp.userData.setOpen(0);
    return grp;
  }
  COMMON.hatch = hatch;
  COMMON.exitHatch = hatch;

  // ---------------------------------------------------------------- spawn chute
  function chute() {
    var T = root.THREE, grp = new T.Group();
    grp.name = 'SpawnChute';
    var pipe = Bld();
    pipe.cyl(0, 0, 0, 0.7, 0.62, 2.4, 14, STEEL);
    pipe.cyl(0, 0.3, 0, 0.74, 0.74, 0.12, 14, TEAL);
    pipe.cyl(0, 1.9, 0, 0.66, 0.66, 0.12, 14, AMBER);
    grp.add(meshOf('Pipe', pipe, 0, 0, 0));
    var lidB = Bld();
    lidB.cyl(0, -0.07, 0, 0.8, 0.8, 0.14, 14, GUN);
    lidB.box(-0.2, 0.06, -0.8, 0.2, 0.12, -0.5, TEAL, 0);
    var lid = meshOf('Lid', lidB, 0, 2.4, 0);
    grp.add(lid);
    grp.userData.lid = lid;
    grp.userData.shake = function (t, amount) {
      var a = clamp01(amount);
      lid.position.x = Math.sin(t * 45) * 0.03 * a;
      lid.rotation.z = Math.sin(t * 38) * 0.04 * a;
    };
    return grp;
  }
  COMMON.chute = chute;

  // ---------------------------------------------------------------- gems
  // An octahedron with per-face colours, origin at its centre. Faces point outward via the hint.
  function octa(b, rx, ry, rz, colA, colB) {
    var top = [0, ry, 0], bot = [0, -ry, 0];
    var eq = [[rx, 0, 0], [0, 0, rz], [-rx, 0, 0], [0, 0, -rz]];
    for (var i = 0; i < 4; i++) {
      var p = eq[i], q = eq[(i + 1) % 4], col = (i % 2) ? colB : colA;
      var mc = [(p[0] + q[0]) / 3, (p[1] + q[1]) / 3, (p[2] + q[2]) / 3];
      b.tri(top, p, q, col, null, [mc[0], 1, mc[2]]);
      b.tri(bot, q, p, col, null, [mc[0], -1, mc[2]]);
    }
  }

  // Blender versions from fps-weapons.glb (PKP_*), baked to vertex colours for the
  // shared toon material; null when the family is not loaded.
  function glbPart(node) {
    var F = NS.assets.glb && NS.assets.glb.family('weapons');
    if (!F) return null;
    try { return F.vcGeometry(node); } catch (e) { return null; }
  }

  function gem(type) {
    var gg = glbPart(type === 'shard' ? 'PKP_GEM_SHARD_Body' : type === 'core' ? 'PKP_GEM_CORE_Body' : 'PKP_GEM_CHIP_Body');
    if (gg) return gg;
    var b = Bld();
    if (type === 'shard') {
      octa(b, 0.09, 0.22, 0.09, BUBBLE, '#FF9CC4');
    } else if (type === 'core') {
      octa(b, 0.16, 0.24, 0.16, GOLD, AMBER);
      b.torus(0, 0, 0, 0.17, 0.018, 12, 3, AMBER, 'y');
    } else {
      // chip: a flat teal coin
      b.cyl(0, -0.015, 0, 0.11, 0.11, 0.03, 6, TEAL);
    }
    return b.build({ outline: 0.008 });
  }
  COMMON.gem = gem;

  // ---------------------------------------------------------------- pickups
  function pickup(kind) {
    var gp = glbPart(kind === 'health' ? 'PKP_HEALTH_Body' : kind === 'crate' ? 'PKP_CRATE_Body' : 'PKP_AMMO_Body');
    if (gp) return gp;
    var b = Bld();
    if (kind === 'health') {
      b.cyl(0, 0, 0, 0.16, 0.16, 0.32, 14, HEALTH);
      b.cyl(0, 0.32, 0, 0.14, 0.14, 0.03, 14, GUN);
      b.box(-0.035, 0.12, 0.15, 0.035, 0.26, 0.18, PAPER, 0);
      b.box(-0.1, 0.17, 0.15, 0.1, 0.21, 0.18, PAPER, 0);
    } else if (kind === 'crate') {
      b.box(-0.3, 0, -0.2, 0.3, 0.25, 0.2, GUN, 0.02);
      b.box(-0.31, 0.1, -0.21, 0.31, 0.14, 0.21, AMBER, 0);
      b.ellipsoid(-0.1, 0.27, 0, 0.07, 0.07, 0.07, 6, 4, GRENADE);
      b.ellipsoid(0.1, 0.27, 0, 0.07, 0.07, 0.07, 6, 4, GRENADE);
      b.cyl(0.1, 0.33, 0, 0.012, 0.012, 0.04, 4, STEEL);
    } else {
      // ammo box: blue case with a paper label and three cartridges on top
      b.box(-0.25, 0, -0.15, 0.25, 0.22, 0.15, AMMO, 0.03);
      b.box(-0.26, 0.14, -0.16, 0.26, 0.18, 0.16, PAPER, 0);
      [-0.12, 0, 0.12].forEach(function (x) { b.cyl(x, 0.22, 0, 0.035, 0.035, 0.09, 6, AMBER); });
    }
    return b.build({ outline: 0.012 });
  }
  COMMON.pickup = pickup;

  // ---------------------------------------------------------------- ink chunks
  var CHUNKS = [
    { s: [0.22, 0.10, 0.18], c: STEEL },
    { s: [0.14, 0.14, 0.14], c: RUST },
    { s: [0.30, 0.06, 0.12], c: GUN },
    { s: [0.12, 0.20, 0.10], c: PAPER },
    { s: [0.18, 0.08, 0.26], c: TEAL },
    { s: [0.10, 0.10, 0.10], c: STEELD }
  ];
  function chunk(i) {
    var k = ((i | 0) % CHUNKS.length + CHUNKS.length) % CHUNKS.length, C = CHUNKS[k], s = C.s;
    var b = Bld();
    b.box(-s[0] / 2, 0, -s[2] / 2, s[0] / 2, s[1], s[2] / 2, C.c, Math.min(0.03, s[1] * 0.3));
    b.rivet([s[0] * 0.25, s[1], 0], [0, 1, 0], 0.012, 0.01, INKC);
    return b.build({ outline: 0.012 });
  }
  COMMON.chunk = chunk;

  // ---------------------------------------------------------------- weapon pedestal
  function pedestal() {
    var T = root.THREE, grp = new T.Group();
    var gpd = glbPart('PKP_PEDESTAL_Body');
    if (gpd) {
      grp.name = 'WeaponPedestal';
      grp.add(new T.Mesh(gpd, NS.assets.toon.worldMaterial()));
      return grp;
    }
    grp.name = 'WeaponPedestal';
    var base = Bld(), plate = Bld();
    base.cyl(0, 0, 0, 0.5, 0.55, 0.35, 14, GUN);
    base.cyl(0, 0.2, 0, 0.56, 0.56, 0.05, 14, AMBER);
    plate.cyl(0, 0.35, 0, 0.45, 0.45, 0.06, 14, PAPER);
    plate.torus(0, 0.42, 0, 0.4, 0.03, 14, 3, TEAL, 'y');
    grp.add(meshOf('Base', base, 0, 0, 0), meshOf('Plate', plate, 0, 0, 0));
    return grp;
  }
  COMMON.pedestal = pedestal;

  if (typeof module === 'object' && module.exports) module.exports = COMMON;
})(typeof window !== 'undefined' ? window : globalThis);
