/* INKBOLT boss models: four giant trash robots built procedurally from the kits builder.
 * Classic script, no modules. Exposes INK.assets.bosmodels:
 *   build(id) -> { group, parts, animate(t, phase, open) }   id: skimmer | tank | colossus | compactor
 *   ids       -> ['skimmer', 'tank', 'colossus', 'compactor']
 * group:   THREE.Group, origin at the floor centre (y = 0), the model stands on it, forward is +Z.
 *          Yaw and bob belong to the caller.
 * parts:   { name: THREE.Mesh } keyed by name; mesh.name equals its key; each mesh is pivoted at the
 *          joint it rotates about. Names per boss are listed in the BOSSES table below.
 * animate: call every frame. Poses parts only (idle motion, lids, crusher, arms), returns nothing.
 *          phase 1..3 (optional) speeds the motion up; open 0..1 (optional, default 0) exposes the
 *          core: 1 = lids, shells and crusher fully open. No damage or HP logic lives here.
 * Geometry: flat 3-band toon with baked ink hulls (kits builder). Faceless, hornless, no eyes.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};
  var BM = NS.assets.bosmodels = NS.assets.bosmodels || {};

  // palette from brief section 2.1 (hex strings are accepted by the builder)
  var INKC = '#15121C', PAPER = '#FFFDF7', CREAM = '#FFF1D6', SKY = '#8ED2FF', TEAL = '#12C7B6',
      TANG = '#FF8A3D', BUBBLE = '#FF7FB0', SAND = '#F6D57A', PURPLE = '#8A6CD8', AMBER = '#FFB21E',
      GUN = '#2B2A33', STEEL = '#C9CFD6', STEELD = '#7D8796', RED = '#F0443A', DUMP = '#2F7F5E',
      GOLD = '#FFC23A', POOL = '#5BD3F0';
  var OUT = 0.02;          // hull thickness for boss parts (metres)
  var PI = Math.PI;

  // parts each boss exposes (the AI looks these up; missing ones are tolerated)
  var BOSSES = {
    skimmer: ['Base', 'Shell', 'Lid', 'Core', 'Hose0', 'Hose1', 'Nozzle0', 'Nozzle1', 'Chair0', 'Chair1'],
    tank: ['Base', 'WheelL', 'WheelR', 'Shell', 'Lid', 'Core', 'Stack0', 'Stack1', 'Stack2', 'Mortar'],
    colossus: ['Base', 'Shell', 'Core', 'ArmL', 'ArmR', 'WheelL', 'WheelR', 'Basket'],
    compactor: ['Base', 'LegL', 'LegR', 'Shell', 'Core', 'Crusher', 'Magnet', 'Coil', 'Antenna']
  };

  // ---------------------------------------------------------------- plumbing
  function Bld() {
    var K = NS.assets.kits;
    if (!K || !K.builder) throw new Error('bosmodels: kits.js must be loaded first');
    return new K.builder.Builder();
  }
  var matCache = null;
  function material() {
    if (matCache) return matCache;
    var toon = NS.assets.toon;
    matCache = (toon && toon.worldMaterial) ? toon.worldMaterial() : new root.THREE.MeshLambertMaterial({ vertexColors: true });
    return matCache;
  }
  function clamp01(v) { return v > 0 ? (v < 1 ? v : 1) : 0; }
  function speed(phase) { return phase >= 3 ? 1.6 : (phase >= 2 ? 1.25 : 1); }

  function Rig(id) {
    this.id = id;
    this.group = new root.THREE.Group();
    this.group.name = 'BOSS_' + id.toUpperCase();
    this.parts = {};
  }
  // builder b -> mesh named `name`, pivot at (x, y, z); geometry is relative to that pivot
  Rig.prototype.add = function (name, b, x, y, z) {
    var g = b.build({ outline: OUT });
    var m = new root.THREE.Mesh(g, material());
    m.name = name;
    m.position.set(x || 0, y || 0, z || 0);
    this.parts[name] = m;
    this.group.add(m);
    return m;
  };

  // rivets spread evenly along a line on a face; dir is the outward normal
  function rivetLine(b, x0, y0, z0, x1, y1, z1, dir, n, col) {
    for (var i = 0; i < n; i++) {
      var f = n === 1 ? 0.5 : i / (n - 1);
      b.rivet([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f], dir, 0.022, 0.02, col);
    }
  }
  // square ring of points at height y (for lofts)
  function ring(hx, hz, y) { return [[-hx, y, -hz], [hx, y, -hz], [hx, y, hz], [-hx, y, hz]]; }
  function rails(b, hx, hz, y, r, col) {
    b.beam([-hx, y, -hz], [hx, y, -hz], r, r, 5, col);
    b.beam([-hx, y, hz], [hx, y, hz], r, r, 5, col);
    b.beam([-hx, y, -hz], [-hx, y, hz], r, r, 5, col);
    b.beam([hx, y, -hz], [hx, y, hz], r, r, 5, col);
  }

  // one wheel, axle along x, centred on its pivot
  function wheelB(col) {
    var b = Bld();
    b.beam([-0.05, 0, 0], [0.05, 0, 0], 0.14, 0.14, 8, col || GUN);
    b.beam([-0.06, 0, 0], [0.06, 0, 0], 0.07, 0.07, 6, STEEL);
    return b;
  }

  // one welded shopping cart; origin at its floor centre, length along z, rim at y 1.2
  function cartB(col) {
    var b = Bld(), w = 0.52, d = 0.78, y0 = 0.5, y1 = 1.2, i, x, z;
    b.box(-w, y0 - 0.05, -d, w, y0, d, STEELD, 0.01);
    [y0, (y0 + y1) / 2, y1].forEach(function (y) {
      b.beam([-w, y, -d], [w, y, -d], 0.022, 0.022, 5, col);
      b.beam([-w, y, d], [w, y, d], 0.022, 0.022, 5, col);
      b.beam([-w, y, -d], [-w, y, d], 0.022, 0.022, 5, col);
      b.beam([w, y, -d], [w, y, d], 0.022, 0.022, 5, col);
    });
    for (i = -2; i <= 2; i++) {
      z = i * d * 0.4;
      b.beam([-w, y0, z], [-w, y1, z], 0.014, 0.014, 4, col);
      b.beam([w, y0, z], [w, y1, z], 0.014, 0.014, 4, col);
    }
    for (i = -1; i <= 1; i++) {
      x = i * w * 0.6;
      b.beam([x, y0, -d], [x, y1, -d], 0.014, 0.014, 4, col);
      b.beam([x, y0, d], [x, y1, d], 0.014, 0.014, 4, col);
    }
    b.beam([-w, y1, -d], [-w, y1 + 0.3, -d - 0.12], 0.02, 0.02, 5, col);
    b.beam([w, y1, -d], [w, y1 + 0.3, -d - 0.12], 0.02, 0.02, 5, col);
    b.beam([-w, y1 + 0.3, -d - 0.12], [w, y1 + 0.3, -d - 0.12], 0.024, 0.024, 5, col);
    [[-w + 0.05, -d + 0.12], [w - 0.05, -d + 0.12], [-w + 0.05, d - 0.12], [w - 0.05, d - 0.12]].forEach(function (q) {
      b.beam([q[0], 0.14, q[1]], [q[0], y0 - 0.05, q[1]], 0.02, 0.02, 5, STEELD);
    });
    return b;
  }

  // the four wheels of a cart placed in world space (cart = {x, z, yaw}); only rear wheels when rearOnly
  function cartWheels(b, cart, rearOnly, col) {
    var c = Math.cos(cart.yaw), s = Math.sin(cart.yaw), w = 0.47, d = 0.66;
    var list = rearOnly ? [[-w, -d], [w, -d]] : [[-w, -d], [w, -d], [-w, d], [w, d]];
    list.forEach(function (q) {
      var lx = q[0], lz = q[1];
      b.add(wheelB(col), { ry: cart.yaw, t: [cart.x + lx * c + lz * s, 0.14, cart.z - lx * s + lz * c] });
    });
  }

  // ---------------------------------------------------------------- skimmer (pool cleaner)
  function hoseB(side) {
    var b = Bld(), P0 = [0, 0, 0], P3 = [1.6 * side, -0.5, 1.3], C = [1.0 * side, 0.1, 0.3], n = 14, i, prev = null;
    function pt(t) {
      var u = 1 - t;
      return [u * u * P0[0] + 2 * u * t * C[0] + t * t * P3[0],
              u * u * P0[1] + 2 * u * t * C[1] + t * t * P3[1],
              u * u * P0[2] + 2 * u * t * C[2] + t * t * P3[2]];
    }
    for (i = 0; i <= n; i++) {
      var p = pt(i / n);
      if (prev) b.beam(prev, p, 0.07, 0.07, 7, TEAL);
      if (i % 2 === 0) b.torus(p[0], p[1], p[2], 0.09, 0.02, 7, 3, GUN, 'z');
      prev = p;
    }
    return b;
  }

  function chairB() {
    var b = Bld();
    b.box(-0.3, 0, -0.45, 0.3, 0.08, 0.45, SAND, 0.02);
    b.box(-0.3, 0.08, -0.05, 0.3, 0.95, 0.05, TEAL, 0.02);
    b.box(-0.3, 0.5, -0.06, 0.3, 0.56, 0.06, BUBBLE, 0);
    return b;
  }

  function buildSkimmer() {
    var R = new Rig('skimmer'), i, a, x, z;
    var base = Bld(), shell = Bld(), lid = Bld(), core = Bld();
    // Base: cleaner tub on rollers, racing stripes and rivets (origin at the floor centre)
    base.box(-1.45, 0, -0.95, 1.45, 0.32, 0.95, PAPER, 0.07);
    base.box(-1.47, 0.12, 0.9, 1.47, 0.2, 1.0, TEAL, 0);
    base.box(-1.47, 0.12, -1.0, 1.47, 0.2, -0.9, TEAL, 0);
    rivetLine(base, -1.3, 0.3, 0.98, 1.3, 0.3, 0.98, [0, 0, 1], 8, STEELD);
    rivetLine(base, -1.3, 0.3, -0.98, 1.3, 0.3, -0.98, [0, 0, -1], 8, STEELD);
    [-0.7, 0.7].forEach(function (zz) {
      base.beam([-1.5, 0.08, zz], [1.5, 0.08, zz], 0.08, 0.08, 10, GUN);
    });
    [-1.1, 1.1].forEach(function (xx) {
      base.cyl(xx, 0.32, -0.4, 0.2, 0.2, 0.12, 12, GUN);
      base.cyl(xx, 0.32, 0.4, 0.2, 0.2, 0.12, 12, GUN);
    });
    // Shell: pump drum with an open top, bands and a grille of vents
    shell.beam([0, 0, 0], [0, 0.92, 0], 0.62, 0.62, 22, TANG, { cap0: false, cap1: false });
    shell.beam([0, 0.35, 0], [0, 0.42, 0], 0.635, 0.635, 22, PAPER, { cap0: false, cap1: false });
    shell.beam([0, 0.7, 0], [0, 0.77, 0], 0.635, 0.635, 22, TEAL, { cap0: false, cap1: false });
    for (i = 0; i < 10; i++) {
      a = i * PI * 2 / 10;
      x = Math.cos(a) * 0.63; z = Math.sin(a) * 0.63;
      shell.box(x - 0.045, 0.48, z - 0.045, x + 0.045, 0.66, z + 0.045, GUN, 0);
    }
    for (i = 0; i < 6; i++) {
      a = i * PI * 2 / 6 + 0.3;
      shell.rivet([Math.cos(a) * 0.63, 0.9, Math.sin(a) * 0.63], [Math.cos(a), 0, Math.sin(a)], 0.02, 0.02, PAPER);
    }
    // Lid: hinged dome that lifts at the back edge during the vulnerable window (pivot at the hinge)
    lid.ellipsoid(0, 0, 0.6, 0.66, 0.2, 0.62, 22, 10, TEAL, { dome: true, base: true });
    lid.box(-0.3, 0.1, 0.35, 0.3, 0.16, 0.85, PAPER, 0.02);
    // Core: gold core inside the drum (visible once the lid is up)
    core.ellipsoid(0, 0.55, 0, 0.38, 0.38, 0.38, 16, 10, GOLD);
    core.torus(0, 0.55, 0, 0.42, 0.03, 16, 4, AMBER, 'y');
    // Hoses, nozzles and folded lounge chairs
    var hose0 = hoseB(1), hose1 = hoseB(-1), nz0 = Bld(), nz1 = Bld(), chair = chairB();
    nz0.beam([0, 0, 0], [0, 0, 0.3], 0.12, 0.09, 10, GUN);
    nz0.beam([0, 0, 0.26], [0, 0, 0.34], 0.1, 0.1, 10, AMBER);
    nz1.beam([0, 0, 0], [0, 0, 0.3], 0.12, 0.09, 10, GUN);
    nz1.beam([0, 0, 0.26], [0, 0, 0.34], 0.1, 0.1, 10, AMBER);

    R.add('Base', base, 0, 0, 0);
    var shellM = R.add('Shell', shell, 0, 0.32, 0);
    var lidM = R.add('Lid', lid, 0, 1.24, -0.6);
    var coreM = R.add('Core', core, 0, 0.32, 0);
    var h0 = R.add('Hose0', hose0, 0.62, 0.6, 0);
    var h1 = R.add('Hose1', hose1, -0.62, 0.6, 0);
    R.add('Nozzle0', nz0, 2.22, 0.1, 1.3);
    R.add('Nozzle1', nz1, -2.22, 0.1, 1.3);
    R.add('Chair0', chair, 2.0, 0, -0.45);
    R.add('Chair1', chairB(), -2.0, 0, -0.45);

    return {
      group: R.group, parts: R.parts,
      animate: function (t, phase, open) {
        var o = clamp01(open), sp = speed(phase);
        lidM.rotation.x = -o * 1.0;
        h0.rotation.y = Math.sin(t * 1.7 * sp) * 0.04;
        h1.rotation.y = Math.sin(t * 1.7 * sp + 1.6) * 0.04;
        coreM.position.y = 0.32 + 0.02 * Math.sin(t * 2.0 * sp);
        shellM.rotation.y = 0;
      }
    };
  }

  // ---------------------------------------------------------------- tank (tracked dumpster)
  function buildTank() {
    var R = new Rig('tank'), z;
    var base = Bld(), shell = Bld(), lid = Bld(), core = Bld(), mort = Bld(), stk = Bld(), sprk = Bld();
    // Base: chassis and tracks with tread links, rear sprockets
    base.box(-1.15, 0.5, -2.0, 1.15, 0.85, 2.0, GUN, 0.05);
    base.box(-1.4, 0, -2.25, -1.12, 0.7, 2.25, GUN, 0.1);
    base.box(1.12, 0, -2.25, 1.4, 0.7, 2.25, GUN, 0.1);
    for (z = -2.1; z <= 2.1 + 1e-6; z += 0.35) {
      base.box(-1.43, 0.68, z - 0.05, -1.09, 0.74, z + 0.05, STEELD, 0.01);
      base.box(1.09, 0.68, z - 0.05, 1.43, 0.74, z + 0.05, STEELD, 0.01);
    }
    base.box(-1.16, 0.58, 1.98, 1.16, 0.66, 2.04, TANG, 0);
    [-1.26, 1.26].forEach(function (x) { base.beam([x - 0.11, 0.4, -2.0], [x + 0.11, 0.4, -2.0], 0.32, 0.32, 14, GUN); });
    // Shell: dumpster body with an open top so the core shows when the lid lifts
    shell.box(-1.0, 0.85, 1.78, 1.0, 2.2, 1.9, DUMP, 0.05);
    shell.box(-1.0, 0.85, -1.9, 1.0, 2.2, -1.78, DUMP, 0.05);
    shell.box(-1.0, 0.85, -1.9, -0.88, 2.2, 1.9, DUMP, 0.05);
    shell.box(0.88, 0.85, -1.9, 1.0, 2.2, 1.9, DUMP, 0.05);
    shell.box(-0.9, 0.82, -1.78, 0.9, 0.95, 1.78, GUN, 0);
    shell.box(-1.03, 1.5, -1.92, -1.0, 1.58, 1.92, TANG, 0);
    shell.box(1.0, 1.5, -1.92, 1.03, 1.58, 1.92, TANG, 0);
    for (z = -1.6; z <= 1.6 + 1e-6; z += 0.4) {
      shell.box(-1.05, 0.95, z - 0.04, -1.0, 2.1, z + 0.04, STEELD, 0.01);
      shell.box(1.0, 0.95, z - 0.04, 1.05, 2.1, z + 0.04, STEELD, 0.01);
    }
    rivetLine(shell, -1.0, 2.12, 1.93, 1.0, 2.12, 1.93, [0, 0, 1], 9, PAPER);
    rivetLine(shell, -1.0, 2.12, -1.93, 1.0, 2.12, -1.93, [0, 0, -1], 9, PAPER);
    // Lid: pivot at the back top edge, the lid spans forward from it
    lid.box(-1.02, 0, 0, 1.02, 0.1, 3.8, DUMP, 0.03);
    lid.box(-1.0, 0.1, 0.2, 1.0, 0.16, 3.6, STEELD, 0.01);
    lid.box(-0.5, 0.1, 1.5, 0.5, 0.22, 2.2, GUN, 0.02);
    // Core: glowing furnace inside the open body
    core.box(-0.6, 1.2, -0.7, 0.6, 1.8, 0.7, AMBER, 0.08);
    core.box(-0.66, 1.5, -0.76, 0.66, 1.56, 0.76, TANG, 0);
    // Stacks: three exhaust stacks behind the body
    stk.beam([0, 0, 0], [0, 2.6, 0], 0.16, 0.13, 12, GUN);
    stk.cyl(0, 0, 0, 0.22, 0.22, 0.12, 12, GUN);
    stk.beam([0, 1.2, 0], [0, 1.32, 0], 0.2, 0.2, 12, TANG);
    stk.cyl(0, 2.5, 0, 0.2, 0.2, 0.1, 12, GUN);
    // Mortar: tube on the front deck, pivot at the mount, tilts up
    mort.cyl(0, -0.12, -0.2, 0.3, 0.3, 0.22, 12, GUN);
    mort.beam([0, 0, 0], [0, 0, 1.7], 0.22, 0.18, 12, GUN);
    mort.beam([0, 0, 1.55], [0, 0, 1.7], 0.2, 0.2, 12, TANG);
    // Track sprockets at the front (spin)
    sprk.beam([-0.11, 0, 0], [0.11, 0, 0], 0.32, 0.32, 14, GUN);
    sprk.beam([-0.12, 0, 0], [0.12, 0, 0], 0.12, 0.12, 8, STEEL);

    R.add('Base', base, 0, 0, 0);
    R.add('WheelL', sprk, -1.26, 0.4, 2.0);
    R.add('WheelR', wheelBTank(), 1.26, 0.4, 2.0);
    R.add('Shell', shell, 0, 0, 0);
    var lidM = R.add('Lid', lid, 0, 2.2, -1.9);
    R.add('Core', core, 0, 0, 0);
    R.add('Stack0', stk, -0.62, 0.85, -2.05);
    R.add('Stack1', stk, 0, 0.85, -2.05);
    R.add('Stack2', stk, 0.62, 0.85, -2.05);
    var mortM = R.add('Mortar', mort, 0, 0.95, 2.05);
    var wl = R.parts.WheelL, wr = R.parts.WheelR;

    function wheelBTank() { return sprk; }

    return {
      group: R.group, parts: R.parts,
      animate: function (t, phase, open) {
        var o = clamp01(open), sp = speed(phase);
        lidM.rotation.x = -o * 1.25;
        mortM.rotation.x = -0.4 - 0.2 * (0.5 + 0.5 * Math.sin(t * 0.9 * sp)) - 0.1 * o;
        wl.rotation.x = t * 2.5 * sp;
        wr.rotation.x = t * 2.5 * sp;
      }
    };
  }

  // ---------------------------------------------------------------- colossus (shopping-cart giant)
  function buildColossus() {
    var R = new Rig('colossus');
    var base = Bld(), shell = Bld(), core = Bld(), arm = Bld(), armR = Bld(), bsk = Bld();
    var lower = [
      { x: 0, z: 1.5, yaw: 0 },
      { x: 0, z: -1.5, yaw: PI },
      { x: -1.5, z: 0, yaw: PI / 2 },
      { x: 1.5, z: 0, yaw: -PI / 2 }
    ];
    var upper = [
      { x: 0.9, z: 0.9, yaw: PI / 4, y: 1.2 },
      { x: -0.9, z: 0.9, yaw: -PI / 4, y: 1.2 },
      { x: -0.9, z: -0.9, yaw: PI / 4, y: 1.2 },
      { x: 0.9, z: -0.9, yaw: -PI / 4, y: 1.2 }
    ];
    // Base: ground pad and the static wheels of every cart except the spinning front pair
    base.box(-1.9, 0, -1.9, 1.9, 0.08, 1.9, GUN, 0.03);
    lower.forEach(function (k, idx) {
      cartWheels(base, k, idx === 0, GUN);
    });
    // Shell: lower carts (wheels live in Base or are spinning), upper carts welded on top, a skirt and a ceiling
    lower.forEach(function (k) {
      shell.add(cartB(GUN), { ry: k.yaw, t: [k.x, 0, k.z] });
    });
    upper.forEach(function (k) {
      shell.add(cartB(GUN), { ry: k.yaw, t: [k.x, k.y, k.z] });
    });
    // third level, turned the other way, so the stack reads as welded wreckage
    upper.forEach(function (k) {
      shell.add(cartB(GUN), { ry: -k.yaw, t: [k.x, 2.4, k.z] });
    });
    shell.box(-0.72, 0.42, 0.66, 0.72, 1.15, 0.7, STEEL, 0.01);
    shell.box(-0.72, 0.42, -0.7, 0.72, 1.15, -0.66, STEEL, 0.01);
    shell.box(-0.72, 0.42, -0.7, -0.68, 1.15, 0.7, STEEL, 0.01);
    shell.box(0.68, 0.42, -0.7, 0.72, 1.15, 0.7, STEEL, 0.01);
    shell.box(-0.72, 1.12, -0.72, 0.72, 1.18, 0.72, STEEL, 0.02);
    // welds where the carts meet
    [[-0.9, 1.2, 0.9], [0.9, 1.2, 0.9], [-0.9, 1.2, -0.9], [0.9, 1.2, -0.9],
     [-0.9, 2.4, 0.9], [0.9, 2.4, 0.9], [-0.9, 2.4, -0.9], [0.9, 2.4, -0.9]].forEach(function (p) {
      shell.ellipsoid(p[0], p[1] + 0.02, p[2], 0.1, 0.1, 0.1, 8, 6, GUN);
    });
    shell.box(-1.55, 1.12, -0.12, -0.9, 1.2, 0.12, TANG, 0);
    shell.box(0.9, 1.12, -0.12, 1.55, 1.2, 0.12, TANG, 0);
    // Core: checkout conveyor with an amber belt (exposed when the shell lifts)
    core.box(-0.6, 0.42, -0.85, 0.6, 0.66, 0.85, GUN, 0.03);
    core.box(-0.56, 0.66, -0.8, 0.56, 0.72, 0.8, AMBER, 0.02);
    core.beam([-0.6, 0.6, -0.85], [0.6, 0.6, -0.85], 0.09, 0.09, 8, STEEL);
    core.beam([-0.6, 0.6, 0.85], [0.6, 0.6, 0.85], 0.09, 0.09, 8, STEEL);
    for (var s = -0.5; s <= 0.5 + 1e-6; s += 0.25) core.box(s, 0.72, -0.8, s + 0.05, 0.75, 0.8, TANG, 0);
    // Front wheels, spinning (axles along x), from the front lower cart
    // Basket on top: tapered wire basket
    bsk.loft(ring(0.6, 0.6, 0), ring(0.9, 0.9, 1.1), BUBBLE);
    [0, 0.55, 1.1].forEach(function (y) {
      var hx = 0.6 + 0.3 * y / 1.1;
      rails(bsk, hx, hx, y, 0.03, STEEL);
    });
    bsk.beam([-0.5, 1.2, 0.9], [0.5, 1.28, 0.95], 0.04, 0.04, 6, STEEL);
    // Arms: cart handles on shoulders, reaching out and down, faceless
    arm.beam([0, 0, 0], [-0.9, 0.5, 0.3], 0.09, 0.08, 8, GUN);
    arm.beam([-0.9, 0.5, 0.3], [-1.5, -0.4, 0.5], 0.08, 0.07, 8, GUN);
    arm.beam([-1.5, -0.4, 0.15], [-1.5, -0.4, 0.85], 0.06, 0.06, 8, STEEL);
    armR.beam([0, 0, 0], [0.9, 0.5, 0.3], 0.09, 0.08, 8, GUN);
    armR.beam([0.9, 0.5, 0.3], [1.5, -0.4, 0.5], 0.08, 0.07, 8, GUN);
    armR.beam([1.5, -0.4, 0.15], [1.5, -0.4, 0.85], 0.06, 0.06, 8, STEEL);

    R.add('Base', base, 0, 0, 0);
    var shellM = R.add('Shell', shell, 0, 0, 0);
    R.add('Core', core, 0, 0, 0);
    var armLM = R.add('ArmL', arm, -1.15, 2.9, 0);
    var armRM = R.add('ArmR', armR, 1.15, 2.9, 0);
    var bskM = R.add('Basket', bsk, 0, 3.6, 0);
    var wl = R.add('WheelL', wheelB(GUN), -0.47, 0.14, 2.16);
    var wr = R.add('WheelR', wheelB(GUN), 0.47, 0.14, 2.16);

    return {
      group: R.group, parts: R.parts,
      animate: function (t, phase, open) {
        var o = clamp01(open), sp = speed(phase);
        shellM.position.y = o * 1.0;
        bskM.rotation.z = Math.sin(t * 0.9 * sp) * 0.035;
        armLM.rotation.z = 0.02 + Math.sin(t * 1.3 * sp) * 0.08;
        armRM.rotation.z = -0.02 - Math.sin(t * 1.3 * sp) * 0.08;
        wl.rotation.x = t * 1.8 * sp;
        wr.rotation.x = t * 1.8 * sp;
      }
    };
  }

  // ---------------------------------------------------------------- compactor (walking compactor)
  function buildCompactor() {
    var R = new Rig('compactor'), i;
    var base = Bld(), shell = Bld(), core = Bld(), crush = Bld(), mag = Bld(), coil = Bld(), ant = Bld();
    var leg = Bld(), legR = Bld();
    // Base: chassis with drive pods
    base.box(-1.6, 0.85, -1.35, 1.6, 1.1, 1.35, GUN, 0.05);
    base.cyl(-1.45, 0.4, -1.1, 0.25, 0.25, 0.5, 12, GUN);
    base.cyl(1.45, 0.4, -1.1, 0.25, 0.25, 0.5, 12, GUN);
    base.cyl(-1.45, 0.4, 1.1, 0.25, 0.25, 0.5, 12, GUN);
    base.cyl(1.45, 0.4, 1.1, 0.25, 0.25, 0.5, 12, GUN);
    base.box(-1.62, 0.9, 1.3, 1.62, 1.04, 1.36, AMBER, 0);
    // Legs: pivot at the hip; thigh, knee, foot pad (relative to the hip)
    function legGeo(b) {
      b.beam([0, 0, 0], [0, -0.92, 0], 0.16, 0.13, 18, GUN);
      b.ellipsoid(0, -0.92, 0, 0.12, 0.12, 0.12, 14, 8, STEEL);
      b.box(-0.28, -1.04, -0.25, 0.28, -0.96, 0.4, GUN, 0.02);
      b.box(-0.26, -1.0, 0.4, 0.26, -0.96, 0.42, AMBER, 0);
    }
    legGeo(leg); legGeo(legR);
    // Shell: hollow drum with an open bottom; teal and amber trim, rivets
    shell.box(-1.8, 1.2, 1.5, 1.8, 3.9, 1.7, STEEL, 0.06);
    shell.box(-1.8, 1.2, -1.7, 1.8, 3.9, -1.5, STEEL, 0.06);
    shell.box(-1.8, 1.2, -1.5, -1.5, 3.9, 1.5, STEEL, 0.04);
    shell.box(1.5, 1.2, -1.5, 1.8, 3.9, 1.5, STEEL, 0.04);
    shell.box(-1.8, 3.85, -1.7, 1.8, 4.0, 1.7, GUN, 0.08);
    shell.box(-1.82, 2.0, 1.7, 1.82, 2.1, 1.74, TEAL, 0);
    shell.box(1.8, 2.0, -1.5, 1.84, 2.1, 1.5, TEAL, 0);
    for (i = 0; i < 6; i++) {
      var x0 = -1.6 + i * 0.53;
      shell.box(x0, 1.45, 1.7, x0 + 0.26, 1.65, 1.74, i % 2 ? GUN : AMBER, 0);
    }
    rivetLine(shell, -1.6, 3.5, 1.74, 1.6, 3.5, 1.74, [0, 0, 1], 8, PAPER);
    rivetLine(shell, -1.6, 3.5, -1.74, 1.6, 3.5, -1.74, [0, 0, -1], 8, PAPER);
    // Core: teal crusher chamber inside the drum, visible when the crusher slides away
    core.box(-1.2, 1.3, -1.2, 1.2, 2.6, 1.2, TEAL, 0.08);
    core.box(-1.26, 2.55, -1.26, 1.26, 2.62, 1.26, GUN, 0.01);
    // Crusher: plate closing the bottom of the chamber, with ribbed teeth
    crush.box(-1.75, 1.05, -1.65, 1.75, 1.22, 1.65, GUN, 0.04);
    crush.box(-1.7, 1.02, -1.6, 1.7, 1.06, 1.6, AMBER, 0);
    for (i = 0; i < 6; i++) {
      var tx = -1.5 + i * 0.6;
      crush.box(tx, 0.98, -1.5, tx + 0.12, 1.05, 1.5, STEELD, 0.01);
    }
    // Magnet: crane arm from the roof corner to a magnet head
    mag.beam([0, 0, 0], [0.9, 0.6, 0], 0.1, 0.1, 8, GUN);
    mag.beam([0.9, 0.6, 0], [1.9, -0.85, 0], 0.09, 0.09, 8, GUN);
    mag.cyl(1.9, -1.15, 0, 0.42, 0.42, 0.3, 16, GUN);
    mag.cyl(1.9, -1.2, 0, 0.44, 0.44, 0.05, 16, STEELD);
    // Coil: teal ring around the magnet head (its own pivot at the head)
    coil.torus(0, 0, 0, 0.45, 0.07, 16, 6, TEAL, 'y');
    // Antenna: scrap-rod antenna with tin bits and an amber tip
    ant.beam([0, 0, 0], [0, 1.0, 0], 0.035, 0.03, 8, GUN);
    ant.box(-0.06, 0.3, -0.06, 0.06, 0.36, 0.06, STEEL, 0);
    ant.box(-0.05, 0.6, -0.05, 0.1, 0.68, 0.05, STEELD, 0);
    ant.box(-0.08, 0.84, -0.04, 0.02, 0.9, 0.04, STEEL, 0);
    ant.ellipsoid(0, 1.02, 0, 0.05, 0.05, 0.05, 6, 4, AMBER);

    R.add('Base', base, 0, 0, 0);
    var legLM = R.add('LegL', leg, -1.2, 1.04, 0);
    var legRM = R.add('LegR', legR, 1.2, 1.04, 0);
    R.add('Shell', shell, 0, 0, 0);
    R.add('Core', core, 0, 0, 0);
    var crushM = R.add('Crusher', crush, 0, 0, 0);
    var magM = R.add('Magnet', mag, 1.5, 3.9, 0);
    var coilM = R.add('Coil', coil, 3.4, 2.9, 0);
    var antM = R.add('Antenna', ant, -1.2, 4.0, -0.8);

    return {
      group: R.group, parts: R.parts,
      animate: function (t, phase, open) {
        var o = clamp01(open), sp = speed(phase);
        legLM.rotation.x = Math.sin(t * 2.2 * sp) * 0.14;
        legRM.rotation.x = Math.sin(t * 2.2 * sp + PI) * 0.14;
        crushM.position.x = o * 2.2;
        magM.rotation.z = Math.sin(t * 0.7 * sp) * 0.06;
        var pulse = 1 + 0.04 * Math.sin(t * 6 * sp);
        coilM.scale.set(pulse, pulse, pulse);
        antM.rotation.z = Math.sin(t * 3 * sp) * 0.07;
      }
    };
  }

  // ---------------------------------------------------------------- public API
  var BUILDERS = { skimmer: buildSkimmer, tank: buildTank, colossus: buildColossus, compactor: buildCompactor };

  // ---------------------------------------------------------------- Blender GLB path
  // fps-bosses.glb: BOSS_<ID> root with part nodes BOSS_<ID>_<Part> (extras.part) pivoted where the
  // procedural rigs pivot, so the same idle/expose motion applies, written relative to each rest pose.
  var GLB_ID = { skimmer: 'SKIMMER', tank: 'TANK', colossus: 'COLOSSUS', compactor: 'COMPACTOR' };

  function fromGLB(id) {
    var F = NS.assets.glb && NS.assets.glb.family('bosses');
    if (!F || !GLB_ID[id]) return null;
    var g = F.clone('BOSS_' + GLB_ID[id]);
    if (!g) return null;
    var parts = {}, rest = {};
    g.children.forEach(function (o) {
      var u = o.userData || {};
      if (!u.part) return;
      o.name = u.part;
      parts[u.part] = o;
      rest[u.part] = { p: o.position.clone(), r: o.rotation.clone() };
    });
    g.name = 'BOSS_' + id.toUpperCase();
    g.position.set(0, 0, 0);
    function P(n) { return parts[n] || null; }
    function rx(n, v) { var o = P(n); if (o) o.rotation.x = rest[n].r.x + v; }
    function ry(n, v) { var o = P(n); if (o) o.rotation.y = rest[n].r.y + v; }
    function rz(n, v) { var o = P(n); if (o) o.rotation.z = rest[n].r.z + v; }
    function py(n, v) { var o = P(n); if (o) o.position.y = rest[n].p.y + v; }
    function px(n, v) { var o = P(n); if (o) o.position.x = rest[n].p.x + v; }
    var anim = {
      skimmer: function (t, sp, o) {
        rx('Lid', -o * 1.0);
        ry('Hose0', Math.sin(t * 1.7 * sp) * 0.04);
        ry('Hose1', Math.sin(t * 1.7 * sp + 1.6) * 0.04);
        py('Core', 0.02 * Math.sin(t * 2.0 * sp));
      },
      tank: function (t, sp, o) {
        rx('Lid', -o * 1.25);
        var m = P('Mortar');
        if (m) m.rotation.x = -0.4 - 0.2 * (0.5 + 0.5 * Math.sin(t * 0.9 * sp)) - 0.1 * o;
        rx('WheelL', t * 2.5 * sp);
        rx('WheelR', t * 2.5 * sp);
      },
      colossus: function (t, sp, o) {
        py('Shell', o * 1.0);
        rz('Basket', Math.sin(t * 0.9 * sp) * 0.035);
        rz('ArmL', 0.02 + Math.sin(t * 1.3 * sp) * 0.08);
        rz('ArmR', -0.02 - Math.sin(t * 1.3 * sp) * 0.08);
        rx('WheelL', t * 1.8 * sp);
        rx('WheelR', t * 1.8 * sp);
      },
      compactor: function (t, sp, o) {
        rx('LegL', Math.sin(t * 2.2 * sp) * 0.14);
        rx('LegR', Math.sin(t * 2.2 * sp + PI) * 0.14);
        px('Crusher', o * 2.2);
        rz('Magnet', Math.sin(t * 0.7 * sp) * 0.06);
        var c = P('Coil');
        if (c) { var k = 1 + 0.04 * Math.sin(t * 6 * sp); c.scale.set(k, k, k); }
        rz('Antenna', Math.sin(t * 3 * sp) * 0.07);
      }
    }[id];
    return {
      group: g, parts: parts, source: 'glb',
      animate: function (t, phase, open) { anim(t, speed(phase), clamp01(open)); }
    };
  }

  BM.ids = ['skimmer', 'tank', 'colossus', 'compactor'];
  BM.parts = BOSSES;
  BM.build = function (id) {
    var m = null;
    try { m = fromGLB(id); } catch (e) { if (root.console) console.warn('bosmodels: GLB ' + id + ' failed', e); }
    if (m) return m;
    var fn = BUILDERS[id];
    if (!fn) throw new Error('bosmodels: unknown boss ' + id);
    return fn();
  };

  if (typeof module === 'object' && module.exports) module.exports = BM;
})(typeof window !== 'undefined' ? window : globalThis);
