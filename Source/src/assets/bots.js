/*
 * INKBOLT art (art-a): the eight trash robots.
 * build(id) -> { id, name, parts:[{name, role, geometry, pivot, pos, count, slots, rest}], radius, height, coreY, hover }
 *   Body: geometry in bot-local space (feet y=0, faces +Z), pos [0,0,0].
 *   Every other part: geometry authored around its own pivot at the origin (hinge, axle, hip).
 *     Rotate about the origin, then place at each slot.pos (bot-local) with slot.yaw about Y.
 *   count = number of instances; geometry is identical for all instances of a part.
 * group(id) -> THREE.Group with one Mesh per slot (for direct use, e.g. the title scene).
 * Classic script. Attaches to window.INK.assets.bots.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};

  var HULL = 0.015;   // robots: 1.5 cm ink hull

  var COL = {
    tin: '#C9CFD6', rust: '#D9663B', bin: '#4FA36A', bottle: '#3E86D8', jar: '#F08A2E',
    steel: '#7D8796', shield: '#FF8A3D', can: '#E2483D', dump: '#2F7F5E', lid: '#6E7480',
    gun: '#2B2A33', paper: '#FFFDF7', cream: '#FFF1D6', amber: '#FFB21E', ink: '#15121C',
    sand: '#F6D57A', bubble: '#FF7FB0', teal: '#12C7B6', tangerine: '#FF8A3D', purple: '#8A6CD8'
  };

  function GM() { return NS.assets.geom; }
  function newB() { return new (GM().Builder)(); }

  // helpers over the builder
  function bx(b, c, s, col, bev, rot, seg) {
    if (rot) b.addBoxR(c[0], c[1], c[2], s[0], s[1], s[2], col, bev || 0, seg || 1, rot);
    else b.addBox(c[0], c[1], c[2], s[0], s[1], s[2], col, bev || 0, seg || 1);
  }
  function cy(b, c, rt, rb, h, seg, col, axis, opts) {
    if (axis && axis !== 'y') b.addAxCyl(axis, c[0], c[1], c[2], rt, rb, h, seg, col, opts);
    else b.addCyl(c[0], c[1], c[2], rt, rb, h, seg, col, opts);
  }
  // small cylinder standing on a surface point p, pointing along normal n
  function rivet(b, p, n, r, h, col) {
    var t = new (GM().Builder)().addCyl(0, 0, 0, r, r, h, 6, col, { caps: false });
    var c = [p[0] + n[0] * h * 0.3, p[1] + n[1] * h * 0.3, p[2] + n[2] * h * 0.3];
    b.addBuilder(t, GM().alignMat(c, n));
  }

  var SLOT = function (x, y, z, yaw) { return { pos: [x, y, z], yaw: yaw || 0 }; };

  // ----------------------------------------------------------------- robots
  // Each returns { parts:[{name, role, b, slots, rest}], coreY, hover }.

  function crawler() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    b.addLathe(0, 0, 0, [[0, 0.30], [0.28, 0.30], [0.32, 0.34], [0.32, 0.84], [0.30, 0.88], [0.27, 0.92], [0, 0.92]], 8, COL.tin);
    b.paint(function (x, y, z, nx, ny) {
      var a = Math.atan2(z, x);
      if (Math.abs(ny) > 0.5) return null;
      if (y > 0.42 && y < 0.56 && a > 0.4 && a < 1.3) return COL.rust;
      if (y > 0.66 && y < 0.72 && a > 3.0 && a < 3.6) return COL.rust;
      return null;
    });
    b.addLathe(0, 0, 0, [[0.315, 0.5], [0.335, 0.5], [0.335, 0.62], [0.315, 0.62]], 8, COL.cream);
    for (var k = 0; k < 4; k++) {
      var t = k * Math.PI / 2 + 0.2, n = [Math.cos(t), 0, Math.sin(t)];
      rivet(b, [0.32 * n[0], 0.78, 0.32 * n[2]], n, 0.016, 0.02, COL.gun);
    }
    b.addStick([0, 0.92, -0.12], [0, 1.02, -0.12], 0.012, 5, COL.gun);
    bx(b, [0, 1.04, -0.12], [0.12, 0.03, 0.03], COL.amber);
    bx(b, [0, 0.6, 0.33], [0.14, 0.035, 0.02], COL.amber);

    var leg = { name: 'Leg', role: 'leg', b: newB(), slots: [] };
    var pts = GM().helixPoints([0, 0, 0], [0.2, -0.3, 0], 0.03, 2, 4);
    leg.b.addTube(pts, 0.012, 4, COL.gun);
    for (var h = 0; h < 4; h++) {
      var th = Math.PI / 4 + h * Math.PI / 2;
      leg.slots.push(SLOT(0.22 * Math.cos(th), 0.30, 0.22 * Math.sin(th), -th));
    }
    return { parts: [body, leg], coreY: 0.6, hover: 0 };
  }

  function gunner() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    bx(b, [0, 0.685, 0], [0.72, 1.03, 0.66], COL.bin, 0.05, null, 2);
    for (var x = -0.2; x <= 0.21; x += 0.2) bx(b, [x, 0.7, 0.335], [0.04, 0.8, 0.02], COL.gun);
    bx(b, [0, 1.12, 0.345], [0.5, 0.04, 0.03], COL.gun);
    b.addStick([-0.25, 1.2, -0.2], [-0.25, 1.4, -0.2], 0.012, 5, COL.gun);
    bx(b, [-0.25, 1.42, -0.2], [0.14, 0.03, 0.03], COL.amber);
    bx(b, [0, 0.5, 0.345], [0.3, 0.05, 0.02], COL.amber);

    var lid = { name: 'Lid', role: 'lid', b: newB(), slots: [SLOT(0, 1.2, -0.33)] };
    bx(lid.b, [0, 0.035, 0.33], [0.74, 0.07, 0.68], COL.bin, 0.03, null, 1);

    var gun = { name: 'Gun', role: 'gun', b: newB(), slots: [SLOT(0, 0.9, 0.33)] };
    bx(gun.b, [0, 0, 0], [0.14, 0.14, 0.14], COL.gun, 0.02);
    gun.b.addAxCyl('z', 0, 0, 0.36, 0.06, 0.06, 0.72, 8, COL.gun);
    gun.b.addAxCyl('z', 0, 0, 0.8, 0.085, 0.06, 0.08, 8, COL.gun);

    var wheel = { name: 'Leg', role: 'leg', b: newB(), slots: [SLOT(-0.3, 0.085, -0.15), SLOT(0.3, 0.085, -0.15)] };
    wheel.b.addAxCyl('x', 0, 0, 0, 0.085, 0.085, 0.07, 8, COL.gun);
    return { parts: [body, lid, gun, wheel], coreY: 0.55, hover: 0 };
  }

  function bomber() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    var bottle = [[0, 0.42], [0.26, 0.42], [0.30, 0.46], [0.355, 0.58], [0.37, 0.70], [0.345, 0.84],
      [0.24, 0.97], [0.13, 1.07], [0.13, 1.16], [0.165, 1.18], [0.165, 1.25], [0, 1.25]];
    var bcols = [];
    for (var i = 0; i < bottle.length - 1; i++) bcols.push(i >= 9 ? COL.gun : COL.bottle);
    b.addLathe(0, 0, 0, bottle, 8, COL.bottle, { colors: bcols });
    b.addLathe(0, 0, 0, [[0.325, 0.5], [0.38, 0.5], [0.38, 0.64], [0.37, 0.64]], 8, COL.cream);
    b.addStick([0, 1.25, 0], [0, 1.36, 0], 0.012, 5, COL.gun);
    bx(b, [0, 1.38, 0], [0.12, 0.03, 0.03], COL.amber);
    bx(b, [0, 0.8, 0.35], [0.12, 0.06, 0.02], COL.amber);
    bx(b, [0, 0.36, 0], [0.42, 0.12, 0.42], COL.gun, 0.02);
    var roller = { name: 'Leg', role: 'leg', b: newB(), slots: [SLOT(0, 0.2, 0)] };
    roller.b.addAxCyl('x', 0, 0, 0, 0.2, 0.2, 0.36, 10, COL.gun);
    return { parts: [body, roller], coreY: 0.85, hover: 0 };
  }

  function tosser() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    bx(b, [0, 0.31, -0.02], [0.86, 0.2, 0.94], COL.gun, 0.03);
    b.addLathe(0, 0, 0, [[0, 0.4], [0.26, 0.4], [0.30, 0.46], [0.34, 0.62], [0.34, 0.9], [0.31, 1.0], [0.31, 1.04], [0, 1.04]],
      8, COL.jar, { colors: [COL.jar, COL.jar, COL.jar, COL.jar, COL.jar, COL.cream, COL.cream] });
    b.addLathe(0, 0, 0, [[0.335, 0.6], [0.36, 0.6], [0.36, 0.84], [0.335, 0.84]], 8, COL.cream);
    bx(b, [0, 0.92, 0.33], [0.3, 0.04, 0.03], COL.amber);

    var tread = { name: 'Leg', role: 'leg', b: newB(), slots: [SLOT(-0.42, 0.13, 0), SLOT(0.42, 0.13, 0)] };
    bx(tread.b, [0, 0, 0], [0.16, 0.26, 0.98], COL.gun, 0.07, null, 2);

    var arm = { name: 'Arm', role: 'arm', b: newB(), slots: [SLOT(0, 0.4, -0.3)] };
    arm.b.addStick([0, 0, 0], [0, 0.69, 0.58], 0.035, 6, COL.gun);
    arm.b.addLathe(0, 0.69, 0.58, [[0, 0], [0.13, 0], [0.15, 0.1], [0.15, 0.14], [0, 0.14]], 8, COL.gun);
    return { parts: [body, tread, arm], coreY: 0.9, hover: 0 };
  }

  function shieldbot() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    b.addLathe(0, 0, 0, [[0, 0.4], [0.28, 0.4], [0.33, 0.46], [0.37, 0.9], [0.41, 0.93], [0.41, 0.98], [0, 0.98]],
      8, COL.steel, { colors: [COL.steel, COL.steel, COL.steel, COL.steel, COL.gun, COL.gun] });
    b.addLathe(0, 0, 0, [[0.33, 0.5], [0.36, 0.5], [0.36, 0.55], [0.33, 0.55]], 8, COL.gun);
    b.addLathe(0, 0, 0, [[0.36, 0.8], [0.39, 0.8], [0.39, 0.84], [0.36, 0.84]], 8, COL.gun);
    [0.6, 2.5, 3.7, 5.6].forEach(function (t) {
      var n = [Math.cos(t), 0, Math.sin(t)];
      rivet(b, [0.36 * n[0], 0.65, 0.36 * n[2]], n, 0.016, 0.02, COL.gun);
    });
    bx(b, [-0.3, 0.3, 0], [0.06, 0.2, 0.2], COL.gun, 0.01);
    bx(b, [0.3, 0.3, 0], [0.06, 0.2, 0.2], COL.gun, 0.01);
    b.addStick([0, 0.98, -0.22], [0, 1.2, -0.22], 0.012, 5, COL.gun);
    bx(b, [0, 1.22, -0.22], [0.12, 0.03, 0.03], COL.amber);
    var hp = [];
    for (var k = 0; k <= 6; k++) {
      var th = Math.PI * k / 6;
      hp.push([-0.36 * Math.cos(th), 0.98 + 0.25 * Math.sin(th), 0]);
    }
    b.addTube(hp, 0.016, 5, COL.gun);
    bx(b, [0, 0.8, -0.36], [0.14, 0.035, 0.02], COL.amber);

    var shield = { name: 'Shield', role: 'shield', b: newB(), slots: [SLOT(0, 0.62, 0.42)] };
    var sb = shield.b, ph = Math.PI / 8;
    sb.addAxCyl('z', 0, 0, 0, 0.52, 0.52, 0.05, 8, COL.shield, { phase: ph, smooth: false });
    sb.addAxCyl('z', 0, 0, 0.026, 0.43, 0.43, 0.02, 8, COL.cream, { phase: ph, smooth: false });
    bx(sb, [0, 0, 0.04], [0.6, 0.09, 0.03], COL.gun);
    bx(sb, [0, 0, -0.05], [0.12, 0.12, 0.06], COL.gun, 0.01);

    var wheel = { name: 'Leg', role: 'leg', b: newB(), slots: [SLOT(-0.3, 0.12, 0), SLOT(0.3, 0.12, 0)] };
    wheel.b.addAxCyl('x', 0, 0, 0, 0.12, 0.12, 0.08, 8, COL.gun);
    return { parts: [body, wheel, shield], coreY: 0.8, hover: 0 };
  }

  function drone() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    b.addLathe(0, 0, 0, [[0, 0.1], [0.2, 0.1], [0.22, 0.14], [0.22, 0.66], [0.2, 0.7], [0.14, 0.74], [0, 0.74]], 8, COL.can);
    b.addLathe(0, 0, 0, [[0.222, 0.28], [0.24, 0.28], [0.24, 0.46], [0.222, 0.46]], 8, COL.cream);
    bx(b, [0, 0.52, 0.23], [0.22, 0.04, 0.03], COL.amber);
    var hubs = [[0.34, 0.84, 0.34], [-0.34, 0.84, 0.34], [0.34, 0.84, -0.34], [-0.34, 0.84, -0.34]];
    hubs.forEach(function (h) { b.addStick([0, 0.74, 0], h, 0.018, 5, COL.gun); });

    var rotor = { name: 'Rotor', role: 'rotor', b: newB(), slots: hubs.map(function (h) { return SLOT(h[0], h[1], h[2]); }) };
    rotor.b.addCyl(0, 0.03, 0, 0.05, 0.05, 0.06, 6, COL.gun);
    bx(rotor.b, [0, 0.06, 0], [0.36, 0.02, 0.07], COL.paper, 0);
    bx(rotor.b, [0, 0.06, 0], [0.07, 0.02, 0.36], COL.paper, 0);
    return { parts: [body, rotor], coreY: 0.5, hover: 3.0 };
  }

  function bruiser() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    bx(b, [0, 1.4, 0], [1.5, 1.0, 1.1], COL.dump, 0.07, null, 2);
    [-0.5, 0, 0.5].forEach(function (x) { bx(b, [x, 1.4, 0.56], [0.08, 0.9, 0.03], COL.gun); });
    b.addStick([-0.55, 1.9, 0.3], [-0.55, 2.15, 0.3], 0.018, 5, COL.gun);
    bx(b, [-0.55, 2.17, 0.3], [0.16, 0.04, 0.04], COL.amber);
    bx(b, [0, 1.25, 0.575], [0.5, 0.05, 0.02], COL.amber);

    var lid = { name: 'Lid', role: 'lid', b: newB(), slots: [SLOT(0, 1.9, -0.55)] };
    bx(lid.b, [0, 0.04, 0.55], [1.46, 0.08, 1.08], COL.dump, 0.03, null, 1);

    var stack = { name: 'Stack', role: 'stack', b: newB(), slots: [SLOT(-0.45, 1.9, -0.35), SLOT(0.45, 1.9, -0.35)] };
    stack.b.addCyl(0, 0.225, 0, 0.07, 0.07, 0.45, 8, COL.gun);

    var leg = { name: 'Leg', role: 'leg', b: newB(), slots: [] };
    leg.b.addCyl(0, -0.65, 0, 0.1, 0.1, 0.4, 8, COL.gun);
    leg.b.addCyl(0, -0.225, 0, 0.06, 0.06, 0.45, 6, COL.tin);
    leg.b.addCyl(0, -0.875, 0, 0.16, 0.16, 0.05, 8, COL.gun);
    [[-0.55, -0.38], [0.55, -0.38], [-0.55, 0.38], [0.55, 0.38]].forEach(function (p) {
      leg.slots.push(SLOT(p[0], 0.9, p[1]));
    });
    return { parts: [body, leg, lid, stack], coreY: 1.45, hover: 0 };
  }

  function hive() {
    var body = { name: 'Body', role: 'body', b: newB(), slots: [SLOT(0, 0, 0)] };
    var b = body.b;
    b.addLathe(0, 0, 0, [[0, 0], [0.4, 0], [0.44, 0.06], [0.5, 0.92], [0.53, 0.98], [0.54, 1.02], [0, 1.02]],
      10, COL.lid, { colors: [COL.lid, COL.lid, COL.lid, COL.lid, COL.gun, COL.gun] });
    b.addLathe(0, 0, 0, [[0.44, 0.26], [0.47, 0.26], [0.47, 0.30], [0.44, 0.30]], 10, COL.gun);
    b.addLathe(0, 0, 0, [[0.46, 0.66], [0.495, 0.66], [0.495, 0.70], [0.46, 0.70]], 10, COL.gun);
    bx(b, [0, 0.8, 0.495], [0.36, 0.06, 0.03], COL.amber);

    var lid = { name: 'Lid', role: 'lid', b: newB(), slots: [SLOT(0, 1.02, -0.52)], rest: -0.35 };
    lid.b.addCyl(0, 0.03, 0.52, 0.56, 0.56, 0.06, 12, COL.lid);
    bx(lid.b, [0, 0.08, 0.52], [0.12, 0.04, 0.04], COL.gun);

    var stack = { name: 'Stack', role: 'stack', b: newB(), slots: [SLOT(0, 1.02, 0)] };
    stack.b.addLathe(-0.18, 0, 0.05, [[0, 0], [0.14, 0], [0.15, 0.04], [0.15, 0.22], [0.12, 0.26], [0.06, 0.28], [0, 0.28]], 8, COL.tin);
    stack.b.addLathe(0.16, 0, -0.08, [[0, 0], [0.1, 0], [0.11, 0.1], [0.12, 0.2], [0.06, 0.3], [0.05, 0.4], [0.045, 0.46], [0, 0.46]], 8, COL.sand);
    stack.b.addLathe(0.02, 0, 0.22, [[0, 0], [0.16, 0], [0.2, 0.1], [0.18, 0.22], [0.1, 0.3], [0, 0.32]], 8, COL.bubble);
    stack.b.addLathe(0.05, 0, -0.14, [[0, 0], [0.1, 0], [0.105, 0.03], [0.105, 0.16], [0.08, 0.18], [0, 0.18]], 8, COL.tangerine);
    stack.b.addLathe(-0.12, 0, -0.22, [[0, 0], [0.12, 0], [0.14, 0.08], [0.12, 0.16], [0, 0.18]], 8, COL.purple);
    return { parts: [body, lid, stack], coreY: 0.8, hover: 0 };
  }

  var BUILDERS = {
    crawler: crawler, gunner: gunner, bomber: bomber, tosser: tosser,
    shieldbot: shieldbot, drone: drone, bruiser: bruiser, hive: hive
  };
  var NAMES = {
    crawler: 'Crawler', gunner: 'Gunner', bomber: 'Bomber', tosser: 'Tosser',
    shieldbot: 'Shieldbot', drone: 'Drone', bruiser: 'Bruiser', hive: 'Bin Hive'
  };
  var ALIAS = { binhive: 'hive', 'bin hive': 'hive', 'bin-hive': 'hive', shield: 'shieldbot' };

  function normId(id) {
    var s = String(id || '').toLowerCase().trim();
    return ALIAS[s] || s;
  }

  function finishParts(list) {
    return list.map(function (p) {
      var geometry = p.b.hulled(HULL).toGeometry();
      var slots = p.slots.length ? p.slots : [SLOT(0, 0, 0)];
      return {
        name: p.name,
        role: p.role,
        geometry: geometry,
        pivot: [0, 0, 0],
        pos: slots[0].pos.slice(),
        count: slots.length,
        slots: slots,
        rest: p.rest || 0
      };
    });
  }

  // Bounds in bot-local space, using each slot transform.
  function measure(parts) {
    var r = 0, h = 0;
    parts.forEach(function (p) {
      var a = p.geometry.attributes.position.array;
      p.slots.forEach(function (s) {
        var c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
        for (var i = 0; i < a.length; i += 3) {
          var x = a[i], y = a[i + 1], z = a[i + 2];
          var xr = x * c + z * sn, zr = -x * sn + z * c;
          var X = xr + s.pos[0], Y = y + s.pos[1], Z = zr + s.pos[2];
          r = Math.max(r, Math.sqrt(X * X + Z * Z));
          h = Math.max(h, Y);
        }
      });
    });
    return { radius: Math.ceil(r * 100) / 100, height: Math.ceil(h * 100) / 100 };
  }

  var cache = Object.create(null);

  // ------------------------------------------------------------ Blender GLB path
  // fps-bots.glb: root node BOT_<ID>, part nodes BOT_<ID>_<Part>[_n] (instances share a mesh,
  // extras.role), sockets BOT_<ID>_CORE / _GUN / _LAMP, actions <ID>_Idle/Walk/Windup/Attack/Hit/Death.
  var GLB_ID = { crawler: 'CRAWLER', gunner: 'GUNNER', bomber: 'BOMBER', tosser: 'TOSSER',
    shieldbot: 'SHIELDBOT', drone: 'DRONE', bruiser: 'BRUISER', hive: 'HIVE' };
  var CLIPS = ['Idle', 'Walk', 'Windup', 'Attack', 'Hit', 'Death'];
  var LOOP = { Idle: true, Walk: true };

  function fromGLB(key) {
    var G = NS.assets.glb && NS.assets.glb.family('bots');
    if (!G) return null;
    var T = root.THREE;
    var up = GLB_ID[key];
    var rootNode = G.node('BOT_' + up);
    if (!rootNode) return null;
    var byPart = Object.create(null), order = [], sockets = {}, nodes = Object.create(null);
    rootNode.children.forEach(function (n) {
      var ud = n.userData || {};
      if (ud.socket) { sockets[ud.socket] = n.position.toArray(); return; }
      if (!ud.part) return;
      if (!byPart[ud.part]) { byPart[ud.part] = { name: ud.part, role: ud.role || 'body', nodes: [] }; order.push(ud.part); }
      byPart[ud.part].nodes.push(n);
      nodes[n.name] = n;
    });
    var parts = order.map(function (pn) {
      var p = byPart[pn];
      p.nodes.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      var slots = p.nodes.map(function (n) {
        var e = new T.Euler().setFromQuaternion(n.quaternion, 'YXZ');
        return { pos: n.position.toArray(), yaw: 0, rest: [e.x, e.y, e.z], node: n.name,
          quat: n.quaternion.toArray() };
      });
      return {
        name: p.name, role: p.role, geometry: G.geometry(p.nodes[0]), pivot: [0, 0, 0],
        pos: slots[0].pos.slice(), count: slots.length, slots: slots, rest: 0
      };
    });
    var anim = { clips: Object.create(null) };
    CLIPS.forEach(function (c) {
      var clip = G.clip(up + '_' + c);
      if (!clip) return;
      var s = NS.assets.glb.sampleClip(clip, nodes, 30);
      s.loop = !!LOOP[c];
      anim.clips[c] = s;
    });
    // corpse pose: the last frame of Death, per node
    var death = anim.clips.Death, deathPose = Object.create(null);
    if (death) {
      Object.keys(death.data).forEach(function (nn) {
        var a = death.data[nn], f = (death.frames - 1) * 7;
        deathPose[nn] = new T.Matrix4().compose(new T.Vector3(a[f], a[f + 1], a[f + 2]),
          new T.Quaternion(a[f + 3], a[f + 4], a[f + 5], a[f + 6]), new T.Vector3(1, 1, 1));
      });
    }
    var m = measure(parts);
    return {
      id: key, name: NAMES[key], parts: parts, radius: m.radius, height: m.height,
      coreY: sockets.CORE ? sockets.CORE[1] : undefined, hover: key === 'drone' ? 3.0 : 0,
      material: G.material, anim: anim, deathPose: deathPose, sockets: sockets, source: 'glb'
    };
  }

  function build(id) {
    var key = normId(id);
    if (!BUILDERS[key]) {
      if (typeof console !== 'undefined') console.warn('bots.build: unknown robot "' + id + '", using crawler');
      key = 'crawler';
    }
    if (cache[key]) return cache[key];
    var g = null;
    try { g = fromGLB(key); } catch (e) { if (root.console) console.warn('bots: GLB ' + key + ' failed', e); g = null; }
    if (g) { cache[key] = g; return g; }
    var spec = BUILDERS[key]();
    var parts = finishParts(spec.parts);
    var m = measure(parts);
    cache[key] = {
      id: key,
      name: NAMES[key],
      parts: parts,
      radius: m.radius,
      height: m.height,
      coreY: spec.coreY,
      hover: spec.hover
    };
    return cache[key];
  }

  // Ready-made Group: one Mesh per slot, using the shared toon material.
  function group(id, clipName) {
    var T = root.THREE, info = build(id), mat = NS.assets.toon.worldMaterial();
    if (info.source === 'glb') {
      var G = NS.assets.glb.family('bots');
      var gg = G.clone('BOT_' + GLB_ID[info.id]);
      if (gg) {
        gg.position.set(0, 0, 0);
        var clip = G.clip(GLB_ID[info.id] + '_' + (clipName || 'Idle'));
        if (clip && T.AnimationMixer) {
          var mixer = new T.AnimationMixer(gg);
          var act = mixer.clipAction(clip);
          act.play();
          gg.userData.mixer = mixer;
          gg.userData.action = act;
        }
        return gg;
      }
    }
    var g = new T.Group();
    g.name = 'BOT_' + info.id.toUpperCase();
    info.parts.forEach(function (p) {
      p.slots.forEach(function (s, i) {
        var m = new T.Mesh(p.geometry, mat);
        m.name = p.name + (p.count > 1 ? i + 1 : '');
        m.position.set(s.pos[0], s.pos[1], s.pos[2]);
        m.rotation.y = s.yaw;
        g.add(m);
      });
    });
    return g;
  }

  NS.assets.bots = {
    IDS: Object.keys(BUILDERS),
    build: build,
    group: group,
    normId: normId
  };

  if (typeof module === 'object' && module.exports) module.exports = NS.assets.bots;
})(typeof window !== 'undefined' ? window : globalThis);
