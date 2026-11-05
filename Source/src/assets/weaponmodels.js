/*
 * INKBOLT art (art-a): viewmodels, arms, throwables, projectiles, gems, pickups, pedestal.
 * Units are metres. Weapon origin = the hand (grip centre), barrel runs along +Z.
 * build(id) -> THREE.Group:
 *   userData.muzzle (Vector3), userData.eject (Vector3), userData.foreGrip (Vector3),
 *   userData.mag (Object3D holding the magazine mesh; move or rotate it for reload),
 *   userData.scope (Object3D, Needle only), userData.length, userData.id, userData.cls.
 * arms(weaponId?) -> THREE.Group: userData.handR (origin = right hand), userData.handL (at foreGrip).
 * throwable(id), projectile(id), gem(type), pickup(kind), pedestal() -> BufferGeometry.
 * Classic script. Attaches to window.INK.assets.weaponmodels. Needs global THREE at call time.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};

  var W_HULL = 0.006;   // viewmodel ink hull: 0.6 cm
  var VM_HULL = 0.009;  // first-person weapons: 0.9 cm ink outline so the silhouette reads at hip distance
  var P_HULL = 0.012;   // gems and pickups
  var C = {
    gun: '#2B2A33', amber: '#FFB21E', paper: '#FFFDF7', cream: '#FFF1D6', ink: '#15121C',
    teal: '#12C7B6', tang: '#FF8A3D', pink: '#FF7FB0', sand: '#F6D57A', purple: '#8A6CD8',
    ammo: '#2F7BEA', health: '#5BCF4A', gold: '#FFC23A', jar: '#F08A2E', tin: '#C9CFD6'
  };
  // Viewmodel two-tone: gunmetal parts go light above the grip line and mid-steel
  // on the frame band; the grip, trigger-guard-free lower parts and magazines stay dark.
  var VM_TONE = { hi: '#EEF2F7', mid: '#8F98A8' };

  function GM() { return NS.assets.geom; }
  function newB() { return new (GM().Builder)(); }

  // Shared panel rule: each gunmetal part takes one flat tone by its centre height,
  // so slide, frame and grip separate by value without per-triangle speckle.
  function tone(b, col, cy) {
    if (col !== C.gun || !b.vm || b.isMag) return col;
    return cy > 0.02 ? VM_TONE.hi : (cy > -0.03 ? VM_TONE.mid : col);
  }
  function bx(b, c, s, col, bev, rot) {
    var seg = bev > 0 ? 2 : 1;
    col = tone(b, col, c[1]);
    if (rot) b.addBoxR(c[0], c[1], c[2], s[0], s[1], s[2], col, bev || 0, seg, rot);
    else b.addBox(c[0], c[1], c[2], s[0], s[1], s[2], col, bev || 0, seg);
  }
  function ax(b, axis, c, rt, rb, h, seg, col, opts) {
    b.addAxCyl(axis, c[0], c[1], c[2], rt, rb, h, seg, tone(b, col, c[1]), opts);
  }

  // ------------------------------------------------------------ weapons
  // Each spec fills body builder b and magazine builder m and returns meta.
  var SPEC = {};

  SPEC.pip = function (b, m) {
    bx(b, [0, 0.075, 0.06], [0.05, 0.07, 0.2], C.gun, 0.012);
    bx(b, [0, 0.0, 0.03], [0.05, 0.05, 0.12], C.gun, 0.01);
    ax(b, 'z', [0, 0.075, 0.18], 0.016, 0.016, 0.06, 8, C.gun);
    bx(b, [0, 0.116, 0.14], [0.012, 0.02, 0.012], C.gun);
    bx(b, [0, 0.116, 0.0], [0.03, 0.012, 0.04], C.gun);
    bx(b, [0, -0.065, -0.04], [0.05, 0.14, 0.07], C.gun, 0.012, [0.2, 0, 0]);
    bx(b, [0, -0.005, 0.03], [0.04, 0.012, 0.07], C.gun);
    bx(b, [0, 0.075, 0.09], [0.056, 0.014, 0.12], C.amber);
    bx(m, [0, -0.13, -0.045], [0.048, 0.03, 0.07], C.gun, 0.006);
    bx(m, [0, -0.09, -0.045], [0.044, 0.08, 0.06], C.gun);
    return { muzzle: [0, 0.075, 0.22], eject: [0.03, 0.09, 0.06], fore: [0, -0.04, 0.02], length: 0.24 };
  };

  SPEC.handcannon = function (b, m) {
    bx(b, [0, 0.06, 0], [0.07, 0.11, 0.16], C.gun, 0.015);
    ax(b, 'z', [0, 0.07, 0.2], 0.028, 0.028, 0.14, 8, C.gun);
    ax(b, 'z', [0, 0.07, 0.27], 0.036, 0.036, 0.02, 8, C.gun);
    ax(b, 'z', [0, 0.03, 0.2], 0.012, 0.012, 0.13, 5, C.gun);
    bx(b, [0, 0.13, -0.05], [0.02, 0.03, 0.03], C.gun);
    bx(b, [0, -0.045, -0.05], [0.06, 0.14, 0.07], C.gun, 0.015, [0.2, 0, 0]);
    bx(b, [0, -0.01, 0.03], [0.04, 0.012, 0.07], C.gun);
    bx(b, [0, 0.07, 0.0], [0.076, 0.02, 0.14], C.amber);
    ax(m, 'z', [0, 0.07, 0.04], 0.065, 0.065, 0.10, 8, C.gun);
    return { muzzle: [0, 0.07, 0.28], eject: [0.04, 0.08, 0.04], fore: [0, -0.06, -0.02], length: 0.3 };
  };

  SPEC.twintap = function (b, m) {
    ax(b, 'z', [-0.022, 0.08, 0.16], 0.02, 0.02, 0.36, 8, C.gun);
    ax(b, 'z', [0.022, 0.08, 0.16], 0.02, 0.02, 0.36, 8, C.gun);
    bx(b, [0, 0.1, 0.16], [0.034, 0.01, 0.34], C.amber);
    bx(b, [0, 0.02, -0.06], [0.07, 0.09, 0.13], C.gun, 0.015);
    bx(b, [-0.02, 0.08, -0.13], [0.014, 0.03, 0.02], C.gun);
    bx(b, [0.02, 0.08, -0.13], [0.014, 0.03, 0.02], C.gun);
    bx(b, [0, -0.05, -0.08], [0.06, 0.13, 0.07], C.gun, 0.015, [0.2, 0, 0]);
    bx(b, [0, -0.02, -0.02], [0.04, 0.012, 0.06], C.gun);
    bx(m, [0, -0.03, -0.06], [0.05, 0.03, 0.07], C.gun, 0.005);
    return { muzzle: [0, 0.08, 0.34], eject: [0.04, 0.05, -0.04], fore: [0, 0.0, 0.14], length: 0.36 };
  };

  SPEC.buzz = function (b, m) {
    bx(b, [0, 0.04, 0.02], [0.06, 0.10, 0.22], C.gun, 0.015);
    bx(b, [0, 0.05, 0.19], [0.05, 0.07, 0.14], C.gun, 0.01);
    [0.15, 0.19, 0.23].forEach(function (z) {
      bx(b, [0.0255, 0.05, z], [0.006, 0.02, 0.02], C.ink);
      bx(b, [-0.0255, 0.05, z], [0.006, 0.02, 0.02], C.ink);
    });
    ax(b, 'z', [0, 0.05, 0.27], 0.014, 0.014, 0.04, 6, C.gun);
    bx(b, [0, 0.1, 0.22], [0.01, 0.02, 0.01], C.gun);
    bx(b, [0, -0.06, -0.04], [0.05, 0.13, 0.06], C.gun, 0.012, [0.2, 0, 0]);
    bx(b, [0, -0.01, 0.03], [0.04, 0.012, 0.06], C.gun);
    bx(b, [0, 0.03, -0.17], [0.035, 0.05, 0.08], C.gun, 0.008);
    bx(b, [0, 0.07, 0.03], [0.064, 0.012, 0.12], C.amber);
    bx(m, [0, -0.09, 0.1], [0.045, 0.16, 0.07], C.gun, 0.01);
    return { muzzle: [0, 0.05, 0.30], eject: [0.035, 0.06, 0.0], fore: [0, -0.1, 0.1], length: 0.31 };
  };

  SPEC.whisk = function (b, m) {
    bx(b, [0, 0.045, 0.06], [0.06, 0.10, 0.16], C.gun, 0.02);
    ax(b, 'z', [0, 0.045, 0.19], 0.018, 0.018, 0.10, 8, C.gun);
    bx(b, [0, 0.045, 0.23], [0.05, 0.06, 0.03], C.gun, 0.008);
    bx(b, [0, 0.1, 0.18], [0.01, 0.02, 0.01], C.gun);
    bx(b, [0, -0.05, -0.02], [0.05, 0.12, 0.065], C.gun, 0.012, [0.15, 0, 0]);
    bx(b, [0, -0.01, 0.03], [0.04, 0.012, 0.06], C.gun);
    bx(b, [0, 0.04, -0.14], [0.04, 0.06, 0.06], C.gun, 0.01);
    bx(b, [0, 0.05, 0.06], [0.064, 0.012, 0.10], C.amber);
    bx(m, [0, -0.07, 0.13], [0.045, 0.16, 0.06], C.gun, 0.01, [-0.25, 0, 0]);
    return { muzzle: [0, 0.045, 0.25], eject: [0.035, 0.06, 0.03], fore: [0, -0.06, 0.12], length: 0.26 };
  };

  SPEC.hornet = function (b, m) {
    bx(b, [0, 0.045, 0.02], [0.045, 0.09, 0.20], C.gun, 0.012);
    ax(b, 'z', [0, 0.045, 0.21], 0.016, 0.016, 0.24, 8, C.gun);
    ax(b, 'z', [0, 0.045, 0.16], 0.025, 0.025, 0.10, 8, C.gun);
    bx(b, [0, 0.11, 0.02], [0.035, 0.04, 0.09], C.gun, 0.01);
    bx(b, [0, 0.04, -0.18], [0.03, 0.05, 0.16], C.gun, 0.008);
    bx(b, [0, 0.04, -0.27], [0.04, 0.06, 0.02], C.gun);
    bx(b, [0, -0.05, -0.02], [0.045, 0.12, 0.055], C.gun, 0.01, [0.2, 0, 0]);
    bx(b, [0, -0.04, 0.17], [0.035, 0.07, 0.04], C.gun, 0.01);
    bx(b, [0, 0.05, 0.05], [0.049, 0.012, 0.12], C.amber);
    bx(m, [0, -0.1, 0.03], [0.035, 0.14, 0.05], C.gun, 0.01);
    return { muzzle: [0, 0.045, 0.33], eject: [0.03, 0.06, 0.0], fore: [0, -0.04, 0.17], length: 0.34 };
  };

  SPEC.rivet = function (b, m) {
    bx(b, [0, 0.05, 0.02], [0.07, 0.11, 0.22], C.gun, 0.015);
    [-1, 1].forEach(function (s) {
      [[0.085, -0.05], [0.085, 0.08], [0.015, -0.05], [0.015, 0.08]].forEach(function (p) {
        var n = [s, 0, 0];
        var t = new (GM().Builder)().addCyl(0, 0, 0, 0.009, 0.009, 0.012, 6, C.gun, { caps: false });
        b.addBuilder(t, GM().alignMat([s * 0.035, p[0], p[1]], n));
      });
    });
    bx(b, [0, 0.05, 0.22], [0.065, 0.075, 0.16], C.gun, 0.012);
    ax(b, 'z', [0, 0.05, 0.28], 0.014, 0.014, 0.30, 8, C.gun);
    bx(b, [0, 0.115, 0.0], [0.03, 0.02, 0.14], C.gun);
    bx(b, [0, 0.11, 0.37], [0.01, 0.02, 0.01], C.gun);
    bx(b, [0, 0.04, -0.2], [0.05, 0.08, 0.14], C.gun, 0.015);
    bx(b, [0, 0.04, -0.28], [0.055, 0.09, 0.02], C.gun, 0.008);
    bx(b, [0, -0.06, -0.03], [0.05, 0.13, 0.065], C.gun, 0.012, [0.2, 0, 0]);
    bx(b, [0, -0.01, 0.0], [0.04, 0.012, 0.06], C.gun);
    bx(b, [0, 0.05, 0.02], [0.074, 0.012, 0.12], C.amber);
    bx(m, [0, -0.09, 0.04], [0.05, 0.14, 0.07], C.gun, 0.012, [-0.1, 0, 0]);
    return { muzzle: [0, 0.05, 0.44], eject: [0.04, 0.07, -0.02], fore: [0, -0.02, 0.24], length: 0.46 };
  };

  SPEC.triplet = function (b, m) {
    ax(b, 'z', [-0.03, 0.07, 0.22], 0.016, 0.016, 0.44, 8, C.gun);
    ax(b, 'z', [0.03, 0.07, 0.22], 0.016, 0.016, 0.44, 8, C.gun);
    ax(b, 'z', [0, 0.12, 0.22], 0.016, 0.016, 0.44, 8, C.gun);
    bx(b, [0, 0.09, 0.36], [0.1, 0.12, 0.06], C.gun, 0.015);
    bx(b, [0, 0.06, -0.02], [0.08, 0.10, 0.16], C.gun, 0.015);
    bx(b, [0, 0.07, -0.02], [0.084, 0.012, 0.10], C.amber);
    bx(b, [0, 0.04, -0.2], [0.05, 0.08, 0.14], C.gun, 0.01);
    bx(b, [0, -0.06, -0.04], [0.05, 0.13, 0.065], C.gun, 0.012, [0.2, 0, 0]);
    bx(b, [0, -0.01, 0.0], [0.04, 0.012, 0.06], C.gun);
    bx(m, [0, -0.08, 0.06], [0.05, 0.12, 0.07], C.gun, 0.012);
    return { muzzle: [0, 0.07, 0.46], eject: [0.05, 0.08, -0.02], fore: [0, -0.03, 0.32], length: 0.46 };
  };

  SPEC.longtom = function (b, m) {
    bx(b, [0, 0.06, 0.0], [0.06, 0.10, 0.18], C.gun, 0.015);
    ax(b, 'z', [0, 0.07, 0.36], 0.016, 0.016, 0.56, 8, C.gun);
    ax(b, 'z', [0, 0.07, 0.63], 0.024, 0.024, 0.05, 8, C.gun);
    ax(b, 'z', [0, 0.15, 0.0], 0.026, 0.026, 0.22, 8, C.gun);
    ax(b, 'z', [0, 0.15, 0.12], 0.034, 0.034, 0.04, 8, C.gun);
    ax(b, 'z', [0, 0.15, 0.1], 0.036, 0.036, 0.012, 8, C.amber);
    bx(b, [0, 0.11, -0.04], [0.02, 0.05, 0.02], C.gun);
    bx(b, [0, 0.11, 0.06], [0.02, 0.05, 0.02], C.gun);
    ax(b, 'x', [0.05, 0.08, -0.03], 0.008, 0.008, 0.05, 5, C.gun);
    bx(b, [0, 0.04, -0.22], [0.05, 0.10, 0.20], C.gun, 0.015);
    bx(b, [0, -0.06, -0.04], [0.05, 0.13, 0.065], C.gun, 0.012, [0.2, 0, 0]);
    bx(b, [0, -0.01, 0.0], [0.04, 0.012, 0.06], C.gun);
    bx(m, [0, -0.07, 0.03], [0.045, 0.10, 0.06], C.gun, 0.01);
    return { muzzle: [0, 0.07, 0.68], eject: [0.04, 0.08, -0.02], fore: [0, -0.02, 0.22], length: 0.68, scope: [0, 0.15, 0.0] };
  };

  SPEC.brick = function (b, m) {
    bx(b, [0, 0.06, 0.02], [0.09, 0.13, 0.24], C.gun, 0.02);
    ax(b, 'z', [0, 0.06, 0.3], 0.04, 0.04, 0.22, 8, C.gun);
    ax(b, 'z', [0, 0.06, 0.44], 0.018, 0.018, 0.06, 8, C.gun);
    bx(b, [0, 0.14, 0.0], [0.03, 0.03, 0.12], C.gun, 0.01);
    ax(b, 'y', [-0.03, -0.07, 0.26], 0.01, 0.01, 0.14, 5, C.gun);
    ax(b, 'y', [0.03, -0.07, 0.26], 0.01, 0.01, 0.14, 5, C.gun);
    bx(b, [0, -0.07, -0.06], [0.05, 0.12, 0.065], C.gun, 0.012, [0.15, 0, 0]);
    bx(b, [0, -0.02, 0.0], [0.04, 0.012, 0.07], C.gun);
    bx(b, [0, 0.02, -0.2], [0.06, 0.10, 0.12], C.gun, 0.015);
    bx(b, [0, 0.06, 0.02], [0.094, 0.012, 0.16], C.amber);
    bx(m, [-0.075, 0.0, 0.0], [0.06, 0.12, 0.12], C.gun, 0.015);
    return { muzzle: [0, 0.06, 0.48], eject: [0.05, 0.08, 0.0], fore: [0, 0.0, 0.27], length: 0.48 };
  };

  SPEC.needle = function (b, m) {
    bx(b, [0, 0.05, -0.02], [0.06, 0.09, 0.20], C.gun, 0.012);
    ax(b, 'z', [0, 0.05, 0.31], 0.013, 0.013, 0.42, 8, C.gun);
    ax(b, 'z', [0, 0.05, 0.54], 0.02, 0.02, 0.04, 8, C.gun);
    ax(b, 'z', [0, 0.14, 0.02], 0.026, 0.026, 0.28, 8, C.gun);
    ax(b, 'z', [0, 0.14, -0.14], 0.03, 0.03, 0.03, 8, C.gun);
    ax(b, 'z', [0, 0.14, 0.15], 0.034, 0.034, 0.04, 8, C.gun);
    ax(b, 'z', [0, 0.14, 0.13], 0.036, 0.036, 0.012, 8, C.amber);
    bx(b, [0, 0.10, -0.04], [0.02, 0.04, 0.03], C.gun);
    bx(b, [0, 0.10, 0.10], [0.02, 0.04, 0.03], C.gun);
    ax(b, 'x', [0.05, 0.07, -0.03], 0.007, 0.007, 0.05, 5, C.gun);
    bx(b, [0, 0.02, -0.22], [0.05, 0.10, 0.22], C.gun, 0.015);
    bx(b, [0, 0.07, -0.2], [0.05, 0.02, 0.12], C.gun, 0.006);
    bx(b, [0, -0.06, -0.06], [0.05, 0.13, 0.065], C.gun, 0.012, [0.2, 0, 0]);
    bx(b, [0, -0.01, -0.02], [0.04, 0.012, 0.06], C.gun);
    bx(m, [0, -0.07, 0.02], [0.045, 0.07, 0.05], C.gun, 0.01);
    return { muzzle: [0, 0.05, 0.56], eject: [0.04, 0.08, -0.02], fore: [0, 0.0, 0.22], length: 0.56, scope: [0, 0.14, 0.02] };
  };

  SPEC.cancannon = function (b, m) {
    ax(b, 'z', [0, 0.09, 0.12], 0.085, 0.085, 0.70, 10, C.gun);
    ax(b, 'z', [0, 0.09, -0.26], 0.085, 0.12, 0.08, 10, C.gun);
    ax(b, 'z', [0, 0.09, 0.46], 0.1, 0.1, 0.04, 10, C.gun);
    ax(b, 'z', [0, 0.09, 0.1], 0.088, 0.088, 0.03, 10, C.amber);
    bx(b, [0, 0.2, 0.3], [0.03, 0.05, 0.05], C.gun);
    bx(b, [0, -0.06, -0.03], [0.06, 0.14, 0.07], C.gun, 0.015, [0.2, 0, 0]);
    bx(b, [0, -0.02, 0.0], [0.04, 0.012, 0.06], C.gun);
    bx(b, [0, 0.03, -0.2], [0.16, 0.12, 0.05], C.gun, 0.02);
    ax(m, 'z', [0, 0.09, -0.3], 0.05, 0.05, 0.10, 8, C.tin);
    return { muzzle: [0, 0.09, 0.50], eject: [0.04, 0.14, 0.0], fore: [0, -0.04, 0.2], length: 0.52 };
  };

  function unit3(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  SPEC.katana = function (b) {
    // Black-wrapped hilt with an amber guard, so the hilt reads against the scene.
    ax(b, 'z', [0, 0, -0.05], 0.018, 0.018, 0.22, 8, C.ink);
    ax(b, 'z', [0, 0, -0.18], 0.024, 0.024, 0.04, 8, C.ink);
    ax(b, 'z', [0, 0, 0.07], 0.05, 0.05, 0.012, 10, C.amber);
    ax(b, 'z', [0, 0, 0.08], 0.053, 0.053, 0.008, 10, C.ink);
    // Blade sweeps out to the screen right (local -x) and rises, so no link points
    // down the lens. Each 15 cm link is a flat paper box aligned to its own direction.
    var p = [0, 0, 0.09], tip = p, yaw = 0.55;
    for (var k = 0; k < 6; k++) {
      var phi = 0.05 * k + 0.03;
      var d = unit3([-Math.sin(yaw), Math.sin(phi), Math.cos(yaw) * Math.cos(phi)]);
      var c = [p[0] + d[0] * 0.075, p[1] + d[1] * 0.075, p[2] + d[2] * 0.075];
      var link = new (GM().Builder)().addBox(0, 0, 0, 0.05, 0.16, 0.012, C.paper, 0.004, 1);
      b.addBuilder(link, GM().alignMat(c, d));
      p = [p[0] + d[0] * 0.15, p[1] + d[1] * 0.15, p[2] + d[2] * 0.15];
      tip = p;
    }
    return { muzzle: tip, eject: [0, 0, 0], fore: [0, 0, -0.08], length: tip[2] };
  };

  SPEC.fireaxe = function (b, m) {
    ax(b, 'z', [0, 0, 0.2], 0.022, 0.022, 0.72, 8, C.ink);
    ax(b, 'z', [0, 0, -0.17], 0.03, 0.03, 0.04, 8, C.gun);
    bx(b, [0, 0.06, 0.5], [0.05, 0.10, 0.14], C.gun, 0.02);
    bx(b, [0, 0.06, 0.62], [0.03, 0.22, 0.12], C.gun, 0.02);
    bx(b, [0, 0.1, 0.41], [0.03, 0.05, 0.08], C.gun, 0.01);
    bx(b, [0, 0.06, 0.5], [0.054, 0.024, 0.15], C.amber);
    return { muzzle: [0, 0.06, 0.70], eject: [0, 0.06, 0.5], fore: [0, 0, -0.02], length: 0.72 };
  };

  // ------------------------------------------------------------ geometry cache
  var WEAPON_IDS = ['pip', 'handcannon', 'twintap', 'buzz', 'whisk', 'hornet', 'rivet', 'triplet',
    'longtom', 'brick', 'needle', 'cancannon', 'katana', 'fireaxe', 'scrapper'];
  var WALIAS = { 'hand cannon': 'handcannon', 'twin tap': 'twintap', 'long tom': 'longtom', 'can cannon': 'cancannon', 'fire axe': 'fireaxe' };
  var CLS = { pip: 'pistol', handcannon: 'pistol', twintap: 'pistol', buzz: 'smg', whisk: 'smg', hornet: 'smg', rivet: 'rifle',
    triplet: 'rifle', longtom: 'rifle', brick: 'rifle', needle: 'sniper', cancannon: 'rocket', katana: 'melee', fireaxe: 'melee',
    scrapper: 'shotgun' };

  function normWeapon(id) {
    var s = String(id || '').toLowerCase().trim();
    return WALIAS[s] || s.replace(/[\s_-]/g, '');
  }

  var wcache = Object.create(null);

  function weaponGeoms(id) {
    if (wcache[id]) return wcache[id];
    var b = newB(), m = newB();
    b.vm = true;
    m.isMag = true;
    var meta = SPEC[id](b, m);
    var entry = {
      body: b.hulled(VM_HULL).toGeometry(),
      mag: m.P.length ? m.hulled(VM_HULL).toGeometry() : null,
      meta: meta
    };
    wcache[id] = entry;
    return entry;
  }

  function v3(a) { var t = root.THREE; return new t.Vector3(a[0], a[1], a[2]); }

  // ------------------------------------------------------------ Blender GLB path
  // fps-weapons.glb: WPN_<ID> root, WPN_<ID>_Body + moving parts, sockets MUZZLE/EJECT/MAG/SCOPE/HAND_L/HAND_R,
  // actions <ID>_Idle/Draw/Fire/Reload. Returns null when the family is not loaded.
  function G() { return NS.assets.glb && NS.assets.glb.family('weapons'); }

  function fromGLB(key) {
    var F = G();
    if (!F) return null;
    var T = root.THREE, up = key.toUpperCase();
    var g = F.clone('WPN_' + up);
    if (!g) return null;
    var sock = {}, partsBy = {};
    g.traverse(function (o) {
      var u = o.userData || {};
      if (u.socket) sock[u.socket] = o;
      if (u.part) partsBy[u.part] = o;
    });
    var clips = {};
    ['Idle', 'Draw', 'Fire', 'Reload'].forEach(function (c) {
      var cl = F.clip(up + '_' + c);
      if (cl) clips[c] = cl;
    });
    var ud = {
      id: key, cls: CLS[key] || 'pistol', source: 'glb',
      muzzle: sock.MUZZLE || null, eject: sock.EJECT || null,
      foreGrip: sock.HAND_L ? sock.HAND_L.position.clone() : new T.Vector3(0, -0.04, 0.2),
      handL: sock.HAND_L || null,
      length: sock.MUZZLE ? sock.MUZZLE.position.z : 0.4,
      mag: partsBy.Mag || new T.Group(),
      parts: partsBy, clips: clips,
      mixer: (Object.keys(clips).length && T.AnimationMixer) ? new T.AnimationMixer(g) : null
    };
    if (sock.SCOPE) ud.scope = sock.SCOPE;
    g.userData = ud;
    g.traverse(function (o) { if (o.isMesh) o.frustumCulled = false; });
    return g;
  }

  // First-person work gloves from the GLB: right glove on the grip (fist for melee),
  // left glove on the weapon's HAND_L socket for two-handed classes.
  function gloves(gun) {
    var F = G();
    if (!F || !gun || !gun.userData) return null;
    var cls = gun.userData.cls, out = [];
    var r = F.clone(cls === 'melee' ? 'ARMS_FistR' : 'ARMS_GloveR');
    if (r) out.push(r);
    if (cls !== 'pistol' && cls !== 'melee' && gun.userData.handL) {
      var l = F.clone('ARMS_GloveL');
      if (l) { l.position.copy(gun.userData.handL.position); out.push(l); }
    }
    out.forEach(function (o) { o.traverse(function (m) { if (m.isMesh) m.frustumCulled = false; }); });
    return out;
  }

  function vcPart(nodeName) {
    var F = G();
    if (!F) return null;
    try { return F.vcGeometry(nodeName); } catch (e) { return null; }
  }

  function build(id) {
    var T = root.THREE;
    var key = normWeapon(id);
    if (key === 'arms') return arms();
    var fromG = null;
    try { fromG = fromGLB(key); } catch (e) { if (root.console) console.warn('weaponmodels: GLB ' + key + ' failed', e); }
    if (fromG) return fromG;
    if (!SPEC[key]) {
      if (typeof console !== 'undefined') console.warn('weaponmodels.build: unknown weapon "' + id + '", using pip');
      key = 'pip';
    }
    var e = weaponGeoms(key), mat = NS.assets.toon.worldMaterial();
    var g = new T.Group();
    g.name = 'WPN_' + key.toUpperCase();
    var body = new T.Mesh(e.body, mat);
    body.name = 'body';
    g.add(body);
    var mag = new T.Group();
    mag.name = 'mag';
    if (e.mag) mag.add(new T.Mesh(e.mag, mat));
    g.add(mag);
    var ud = {
      id: key,
      cls: CLS[key],
      muzzle: v3(e.meta.muzzle),
      eject: v3(e.meta.eject),
      foreGrip: v3(e.meta.fore),
      length: e.meta.length,
      mag: mag
    };
    if (e.meta.scope) {
      var sc = new T.Object3D();
      sc.name = 'scope';
      sc.position.set(e.meta.scope[0], e.meta.scope[1], e.meta.scope[2]);
      g.add(sc);
      ud.scope = sc;
    }
    g.userData = ud;
    return g;
  }

  // ------------------------------------------------------------ arms
  var armCache = null;

  function handGeom(side) {
    var b = newB();
    b.addBox(0, -0.02, 0.02, 0.10, 0.11, 0.10, C.gun, 0.03, 2);
    for (var i = 0; i < 4; i++) b.addBox(0.0, -0.035 - i * 0.022, 0.07, 0.085, 0.02, 0.03, C.gun, 0, 1);
    b.addBox(-0.035 * side, 0.03, 0.01, 0.04, 0.035, 0.07, C.gun, 0.01, 1);
    ax(b, 'z', [0, -0.02, -0.1], 0.062, 0.062, 0.03, 8, C.amber);
    b.addStick([0, -0.02, -0.12], [-0.18 * side, -0.2, -0.45], 0.065, 8, C.gun);
    return b.hulled(W_HULL).toGeometry();
  }

  function arms(weaponId) {
    var T = root.THREE;
    if (!armCache) armCache = { R: handGeom(1), L: handGeom(-1) };
    var mat = NS.assets.toon.worldMaterial();
    var g = new T.Group();
    g.name = 'ARMS';
    var hr = new T.Group(); hr.name = 'handR';
    hr.add(new T.Mesh(armCache.R, mat));
    var hl = new T.Group(); hl.name = 'handL';
    hl.add(new T.Mesh(armCache.L, mat));
    var fore = [0, -0.04, 0.2];
    if (weaponId) {
      var key = normWeapon(weaponId);
      if (SPEC[key]) fore = weaponGeoms(key).meta.fore;
    }
    hl.position.set(fore[0], fore[1], fore[2]);
    g.add(hr); g.add(hl);
    g.userData = { handR: hr, handL: hl };
    return g;
  }

  // ------------------------------------------------------------ throwables and projectiles
  function throwable(id) {
    var key = String(id || '').toLowerCase();
    var vg = vcPart(key === 'flash' || key === 'popflash' ? 'THR_FLASH_Body' : 'THR_FRAG_Body');
    if (vg) return vg;
    var b = newB();
    if (key === 'flash' || key === 'popflash') {
      b.addCyl(0, 0, 0, 0.045, 0.045, 0.12, 10, C.paper);
      b.addCyl(0, 0.02, 0, 0.047, 0.047, 0.02, 10, C.amber, { caps: false });
      b.addCyl(0, 0.065, 0, 0.04, 0.04, 0.01, 10, C.teal);
    } else {
      b.addCyl(0, 0, 0, 0.045, 0.045, 0.12, 10, C.gun);
      b.addCyl(0, 0.02, 0, 0.047, 0.047, 0.02, 10, C.amber, { caps: false });
      bx(b, [0.02, 0.07, 0], [0.02, 0.012, 0.04], C.gun);
    }
    return b.hulled(0.005).toGeometry();
  }

  function projectile(id) {
    var key = String(id || '').toLowerCase();
    var vg = vcPart(key === 'rocket' ? 'PRJ_ROCKET_Body' : key === 'jar' ? 'PRJ_JAR_Body' : 'PRJ_BOLT_Body');
    if (vg) return vg;
    var b = newB();
    if (key === 'rocket') {
      ax(b, 'z', [0, 0, 0], 0.05, 0.05, 0.30, 8, C.gun);
      ax(b, 'z', [0, 0, 0.36], 0, 0.05, 0.12, 8, C.gun);
      bx(b, [0, 0, -0.12], [0.14, 0.012, 0.07], C.gun);
      bx(b, [0, 0, -0.12], [0.012, 0.14, 0.07], C.gun);
      ax(b, 'z', [0, 0, 0.05], 0.052, 0.052, 0.03, 8, C.amber, { caps: false });
    } else if (key === 'jar') {
      b.addLathe(0, 0, 0, [[0, 0], [0.13, 0], [0.14, 0.05], [0.14, 0.16], [0.12, 0.2], [0, 0.2]], 8, C.jar,
        { colors: [C.jar, C.jar, C.jar, C.jar, C.cream] });
    } else {
      ax(b, 'z', [0, 0, 0], 0.012, 0.012, 0.26, 6, C.gun);
      ax(b, 'z', [0, 0, 0.2], 0, 0.02, 0.08, 6, C.amber);
    }
    return b.hulled(W_HULL).toGeometry();
  }

  // ------------------------------------------------------------ gems
  function gem(type) {
    var t = String(type || 'chip').toLowerCase(), b = newB();
    if (t === 'shard') {
      b.addLathe(0, 0, 0, [[0, -0.22], [0.1, -0.05], [0.1, 0.05], [0, 0.22]], 6, C.pink, { smooth: false });
      b.paint(function (x, y, z, nx, ny) {
        return (nx > 0.45 && ny > -0.3) ? C.paper : null;
      });
    } else if (t === 'core') {
      b.addLathe(0, 0, 0, [[0, -0.16], [0.1, -0.11], [0.15, 0], [0.1, 0.11], [0, 0.16]], 6, C.gold, { smooth: false });
      b.addTube(ring0(), 0.02, 3, C.paper, { caps: false });
    } else {
      b.addAxCyl('y', 0, 0, 0, 0.12, 0.12, 0.03, 6, C.teal);
    }
    return b.hulled(P_HULL).toGeometry();
  }

  function ring0() {
    var out = [];
    for (var k = 0; k <= 8; k++) {
      var a = Math.PI * 2 * k / 8;
      out.push([0.2 * Math.cos(a), 0, 0.2 * Math.sin(a)]);
    }
    return out;
  }

  // ------------------------------------------------------------ pickups and pedestal
  function pickup(kind) {
    var k = String(kind || 'ammo').toLowerCase(), b = newB();
    if (k === 'health') {
      b.addLathe(0, 0, 0, [[0, 0], [0.2, 0], [0.21, 0.03], [0.21, 0.46], [0.19, 0.5], [0.1, 0.52], [0, 0.52]], 8, C.health,
        { colors: [C.health, C.health, C.health, C.health, C.paper, C.paper] });
      b.addCyl(0, 0.25, 0, 0.215, 0.215, 0.1, 8, C.paper, { caps: false });
    } else if (k === 'crate') {
      bx(b, [0, 0.2, 0], [0.7, 0.4, 0.5], C.tang, 0.03);
      bx(b, [0, 0.2, 0.256], [0.72, 0.05, 0.02], C.gun);
      bx(b, [0, 0.405, 0], [0.72, 0.03, 0.52], C.gun);
      bx(b, [0, 0.1, 0.256], [0.5, 0.04, 0.02], C.amber);
    } else {
      bx(b, [0, 0.17, 0], [0.56, 0.34, 0.36], C.ammo, 0.03);
      bx(b, [0, 0.345, 0], [0.52, 0.03, 0.32], C.gun);
      bx(b, [0, 0.17, 0.181], [0.56, 0.05, 0.01], C.amber);
    }
    return b.hulled(P_HULL).toGeometry();
  }

  function pedestal() {
    var b = newB();
    bx(b, [0, 0.06, 0], [1.0, 0.12, 1.0], C.sand, 0.03);
    bx(b, [0, 0.55, 0], [0.7, 0.82, 0.7], C.cream, 0.03);
    b.addAxCyl('y', 0, 1.0, 0, 0.42, 0.42, 0.06, 8, C.teal);
    return b.hulled(P_HULL).toGeometry();
  }

  NS.assets.weaponmodels = {
    IDS: WEAPON_IDS.slice(),
    build: build,
    arms: arms,
    gloves: gloves,
    throwable: throwable,
    projectile: projectile,
    gem: gem,
    pickup: pickup,
    pedestal: pedestal,
    normWeapon: normWeapon
  };

  if (typeof module === 'object' && module.exports) module.exports = NS.assets.weaponmodels;
})(typeof window !== 'undefined' ? window : globalThis);
