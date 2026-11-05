/* INKBOLT environment kits: flat-pastel themed props, built procedurally.
 * Classic script, no modules. Exposes INK.assets.kits:
 *   piece(themeId, kind, size) -> THREE.BufferGeometry  (ink outline baked, vertex-coloured)
 *   list()                     -> every kind name this file implements
 *   palette(themeId)           -> { main, sec, acc, gnd, ... } RGB triples
 *   builder                    -> { Builder, hexRGB, shade, INK_RGB, vec } for other art files
 * Units: metres, Y up, origin centred on x/z, y = 0 at the floor. Deterministic: no Math.random.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};
  var KITS = NS.assets.kits = NS.assets.kits || {};

  var PI2 = Math.PI * 2;

  // ---------------------------------------------------------------- colour and vectors
  function hexRGB(hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function rgbOf(c) { return typeof c === 'string' ? hexRGB(c) : c; }
  // k < 1 darkens, k > 1 lightens toward white.
  function shade(c, k) {
    c = rgbOf(c);
    if (k <= 1) return [c[0] * k, c[1] * k, c[2] * k];
    var t = Math.min(1, k - 1);
    return [c[0] + (1 - c[0]) * t, c[1] + (1 - c[1]) * t, c[2] + (1 - c[2]) * t];
  }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function scl(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  var INK_RGB = hexRGB('#15121C');

  // ---------------------------------------------------------------- Builder
  // Accumulates triangles (position, colour, optional smooth normals), then build()
  // emits a non-indexed BufferGeometry: the body plus a baked inverted-hull ink outline.
  function Builder() { this.tris = []; }

  Builder.prototype.count = function () { return this.tris.length; };

  // One triangle. n: optional per-vertex normals (smooth shading; winding follows them).
  // hint: direction the face should point (winding is flipped to match). col: hex or RGB.
  Builder.prototype.tri = function (a, b, c, col, n, hint) {
    var fn = cross(sub(b, a), sub(c, a));
    if (dot(fn, fn) < 1e-16) return this;
    var flip;
    if (n) flip = dot(fn, add3(add3(n[0], n[1]), n[2])) < 0;
    else flip = hint ? dot(fn, hint) < 0 : false;
    if (flip) {
      var t = b; b = c; c = t;
      if (n) n = [n[0], n[2], n[1]];
    }
    this.tris.push({ p: [a, b, c], n: n ? [n[0], n[1], n[2]] : null, c: rgbOf(col) });
    return this;
  };

  // Quad a-b-c-d. n: optional four normals. hint: facing direction for flat quads.
  Builder.prototype.quad = function (a, b, c, d, col, hint, n) {
    if (n) {
      this.tri(a, b, c, col, [n[0], n[1], n[2]]);
      this.tri(a, c, d, col, [n[0], n[2], n[3]]);
    } else {
      this.tri(a, b, c, col, null, hint);
      this.tri(a, c, d, col, null, hint);
    }
    return this;
  };

  // Convex planar polygon fan.
  Builder.prototype.poly = function (pts, col, hint) {
    for (var i = 1; i + 1 < pts.length; i++) this.tri(pts[0], pts[i], pts[i + 1], col, null, hint);
    return this;
  };

  // Axis-aligned box between two corners. bevel > 0 gives a chamfered (bevelled) box:
  // 6 inset faces, 12 chamfer strips and 8 corner triangles (44 triangles).
  Builder.prototype.box = function (x0, y0, z0, x1, y1, z1, col, bevel) {
    var lo = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)];
    var hi = [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)];
    var ext = sub(hi, lo);
    var b = Math.min(Math.max(bevel || 0, 0), Math.min(ext[0], ext[1], ext[2]) * 0.45);
    var self = this, k, i, j, s, q;
    if (b < 1e-6) {
      var cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (k = 0; k < 3; k++) {
        i = (k + 1) % 3; j = (k + 2) % 3;
        for (s = -1; s <= 1; s += 2) {
          var ps = [];
          for (q = 0; q < 4; q++) {
            var p = [0, 0, 0];
            p[k] = s > 0 ? hi[k] : lo[k];
            p[i] = cs[q][0] < 0 ? lo[i] : hi[i];
            p[j] = cs[q][1] < 0 ? lo[j] : hi[j];
            ps.push(p);
          }
          var h = [0, 0, 0]; h[k] = s;
          self.poly(ps, col, h);
        }
      }
      return this;
    }
    // Chamfered: a point is described per axis as [sign, inner]; inner = inset by b.
    function V(ax, sg, inner) {
      if (inner) return sg > 0 ? hi[ax] - b : lo[ax] + b;
      return sg > 0 ? hi[ax] : lo[ax];
    }
    function P(xs, ys, zs) { return [V(0, xs[0], xs[1]), V(1, ys[0], ys[1]), V(2, zs[0], zs[1])]; }
    var cc = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (k = 0; k < 3; k++) {
      i = (k + 1) % 3; j = (k + 2) % 3;
      for (s = -1; s <= 1; s += 2) {
        var fp = [];
        for (q = 0; q < 4; q++) {
          var ax3 = [[0, 0], [0, 0], [0, 0]];
          ax3[k] = [s, 0]; ax3[i] = [cc[q][0], 1]; ax3[j] = [cc[q][1], 1];
          fp.push(P(ax3[0], ax3[1], ax3[2]));
        }
        var hn = [0, 0, 0]; hn[k] = s;
        self.poly(fp, col, hn);
      }
    }
    for (i = 0; i < 3; i++) {
      for (j = i + 1; j < 3; j++) {
        var c3 = 3 - i - j;
        for (var si = -1; si <= 1; si += 2) {
          for (var sj = -1; sj <= 1; sj += 2) {
            var p1 = [], p2 = [], p3 = [], p4 = [];
            p1[i] = [si, 0]; p1[j] = [sj, 1]; p1[c3] = [-1, 1];
            p2[i] = [si, 0]; p2[j] = [sj, 1]; p2[c3] = [1, 1];
            p3[i] = [si, 1]; p3[j] = [sj, 0]; p3[c3] = [1, 1];
            p4[i] = [si, 1]; p4[j] = [sj, 0]; p4[c3] = [-1, 1];
            var hv = [0, 0, 0]; hv[i] = si; hv[j] = sj;
            self.poly([P(p1[0], p1[1], p1[2]), P(p2[0], p2[1], p2[2]),
                       P(p3[0], p3[1], p3[2]), P(p4[0], p4[1], p4[2])], col, hv);
          }
        }
      }
    }
    for (var sx = -1; sx <= 1; sx += 2) {
      for (var sy = -1; sy <= 1; sy += 2) {
        for (var sz = -1; sz <= 1; sz += 2) {
          var qx = [[sx, 0], [sy, 1], [sz, 1]];
          var qy = [[sx, 1], [sy, 0], [sz, 1]];
          var qz = [[sx, 1], [sy, 1], [sz, 0]];
          self.poly([P(qx[0], qx[1], qx[2]), P(qy[0], qy[1], qy[2]), P(qz[0], qz[1], qz[2])],
                    col, [sx, sy, sz]);
        }
      }
    }
    return this;
  };

  // Tapered cylinder from a to b (radius r0 at a, r1 at b). Smooth radial normals unless
  // opt.flat. opt.cap0 / opt.cap1 = false drop an end cap.
  Builder.prototype.beam = function (a, b, r0, r1, seg, col, opt) {
    opt = opt || {};
    if (r1 === undefined || r1 === null) r1 = r0;
    seg = Math.max(3, (seg | 0) || 8);
    var ax = sub(b, a), L = len(ax);
    if (L < 1e-6) return this;
    var A = scl(ax, 1 / L);
    var ref = Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    var U = norm(cross(A, ref)), V = cross(A, U);
    var dr = r1 - r0, flat = !!opt.flat;
    var pa = [], pb = [], na = [], rad = [], i, j;
    for (i = 0; i < seg; i++) {
      var t = (i / seg) * PI2;
      var r = add3(scl(U, Math.cos(t)), scl(V, Math.sin(t)));
      rad.push(r);
      pa.push(add3(a, scl(r, r0)));
      pb.push(add3(b, scl(r, r1)));
      na.push(norm(sub(scl(r, L), scl(A, dr))));
    }
    for (i = 0; i < seg; i++) {
      j = (i + 1) % seg;
      if (flat) this.quad(pa[i], pa[j], pb[j], pb[i], col, add3(rad[i], rad[j]));
      else this.quad(pa[i], pa[j], pb[j], pb[i], col, null, [na[i], na[j], na[j], na[i]]);
    }
    var c0 = opt.cap0 !== false && r0 > 1e-4;
    var c1 = opt.cap1 !== false && r1 > 1e-4;
    for (i = 0; i < seg; i++) {
      j = (i + 1) % seg;
      if (c0) this.tri(a, pa[i], pa[j], col, null, scl(A, -1));
      if (c1) this.tri(b, pb[i], pb[j], col, null, A);
    }
    return this;
  };

  // Upright cylinder (or cone when r1 = 0) standing on (cx, y0, cz).
  Builder.prototype.cyl = function (cx, y0, cz, r0, r1, h, seg, col, opt) {
    return this.beam([cx, y0, cz], [cx, y0 + h, cz], r0, r1, seg, col, opt);
  };

  // Ellipsoid centred at (cx,cy,cz). opt.dome: upper half only; opt.base: close the dome with a disc.
  Builder.prototype.ellipsoid = function (cx, cy, cz, rx, ry, rz, segU, segV, col, opt) {
    opt = opt || {};
    segU = Math.max(3, (segU | 0) || 8);
    segV = Math.max(2, (segV | 0) || 6);
    var vEnd = opt.dome ? Math.ceil(segV / 2) : segV;
    var grid = [], v, u;
    for (v = 0; v <= vEnd; v++) {
      var th = Math.PI * v / segV, st = Math.sin(th), ct = Math.cos(th);
      var row = [];
      for (u = 0; u <= segU; u++) {
        var ph = PI2 * u / segU, dx = st * Math.cos(ph), dy = ct, dz = st * Math.sin(ph);
        row.push({
          p: [cx + rx * dx, cy + ry * dy, cz + rz * dz],
          n: norm([dx / rx, dy / ry, dz / rz])
        });
      }
      grid.push(row);
    }
    for (v = 0; v < vEnd; v++) {
      for (u = 0; u < segU; u++) {
        var A = grid[v][u], Bp = grid[v][u + 1], C = grid[v + 1][u + 1], D = grid[v + 1][u];
        this.quad(A.p, Bp.p, C.p, D.p, col, null, [A.n, Bp.n, C.n, D.n]);
      }
    }
    if (opt.dome && opt.base) {
      for (u = 0; u < segU; u++) {
        this.tri([cx, cy, cz], grid[vEnd][u].p, grid[vEnd][u + 1].p, col, null, [0, -1, 0]);
      }
    }
    return this;
  };

  // Torus. plane 'y' lies flat (XZ), 'z' stands facing z (XY), 'x' faces x (ZY).
  Builder.prototype.torus = function (cx, cy, cz, R, r, segU, segV, col, plane) {
    segU = Math.max(3, (segU | 0) || 10);
    segV = Math.max(3, (segV | 0) || 6);
    var g = [], u, v;
    for (u = 0; u <= segU; u++) {
      var ph = PI2 * u / segU, cu = Math.cos(ph), su = Math.sin(ph);
      var row = [];
      for (v = 0; v <= segV; v++) {
        var th = PI2 * v / segV, cv = Math.cos(th), sv = Math.sin(th);
        var rr = R + r * cv, A = rr * cu, Bq = rr * su, O = r * sv;
        var nA = cv * cu, nB = cv * su, nO = sv;
        var p, n;
        if (plane === 'z') { p = [cx + A, cy + Bq, cz + O]; n = [nA, nB, nO]; }
        else if (plane === 'x') { p = [cx + O, cy + Bq, cz + A]; n = [nO, nB, nA]; }
        else { p = [cx + A, cy + O, cz + Bq]; n = [nA, nO, nB]; }
        row.push({ p: p, n: n });
      }
      g.push(row);
    }
    for (u = 0; u < segU; u++) {
      for (v = 0; v < segV; v++) {
        var a = g[u][v], b = g[u + 1][v], c = g[u + 1][v + 1], d = g[u][v + 1];
        this.quad(a.p, b.p, c.p, d.p, col, null, [a.n, b.n, c.n, d.n]);
      }
    }
    return this;
  };

  // Loft between two matching convex rings of points (bot[i] to top[i]); flat sides and caps.
  Builder.prototype.loft = function (bot, top, col, opt) {
    opt = opt || {};
    var n = bot.length, i, j, cen = [0, 0, 0], bc = [0, 0, 0], tc = [0, 0, 0];
    for (i = 0; i < n; i++) {
      cen = add3(cen, add3(bot[i], top[i]));
      bc = add3(bc, bot[i]); tc = add3(tc, top[i]);
    }
    cen = scl(cen, 1 / (2 * n));
    bc = scl(bc, 1 / n); tc = scl(tc, 1 / n);
    for (i = 0; i < n; i++) {
      j = (i + 1) % n;
      var mid = scl(add3(add3(bot[i], bot[j]), add3(top[i], top[j])), 0.25);
      this.quad(bot[i], bot[j], top[j], top[i], col, sub(mid, cen));
    }
    var ax = norm(sub(tc, bc));
    if (opt.cap0 !== false) this.poly(bot, col, scl(ax, -1));
    if (opt.cap1 !== false) this.poly(top, col, ax);
    return this;
  };

  // Extrude a convex 2D polygon [[u,v],...] between t0 and t1 along a mapped axis.
  // map(u, v, t) -> [x, y, z].
  Builder.prototype.extrude = function (poly2, map, t0, t1, col, opt) {
    var bot = [], top = [], i;
    for (i = 0; i < poly2.length; i++) {
      bot.push(map(poly2[i][0], poly2[i][1], t0));
      top.push(map(poly2[i][0], poly2[i][1], t1));
    }
    return this.loft(bot, top, col, opt);
  };

  // Small raised stud pointing along dir from the surface point p.
  Builder.prototype.rivet = function (p, dir, r, depth, col) {
    var n = norm(dir);
    return this.beam(p, add3(p, scl(n, depth)), r, r * 0.8, 6, col, { cap0: false });
  };

  // Append another Builder's triangles with a rigid transform: scale, then rotate
  // (Z, then X, then Y), then translate. xf = { s:[sx,sy,sz], rx, ry, rz, t:[x,y,z] }.
  Builder.prototype.add = function (other, xf) {
    xf = xf || {};
    var s = xf.s || [1, 1, 1], t = xf.t || [0, 0, 0];
    var cX = Math.cos(xf.rx || 0), sX = Math.sin(xf.rx || 0);
    var cY = Math.cos(xf.ry || 0), sY = Math.sin(xf.ry || 0);
    var cZ = Math.cos(xf.rz || 0), sZ = Math.sin(xf.rz || 0);
    function rot(x, y, z) {
      var x1 = x * cZ - y * sZ, y1 = x * sZ + y * cZ, z1 = z;
      var y2 = y1 * cX - z1 * sX, z2 = y1 * sX + z1 * cX, x2 = x1;
      return [x2 * cY + z2 * sY, y2, -x2 * sY + z2 * cY];
    }
    function P(p) {
      var r = rot(p[0] * s[0], p[1] * s[1], p[2] * s[2]);
      return [r[0] + t[0], r[1] + t[1], r[2] + t[2]];
    }
    function N(n) { return rot(n[0], n[1], n[2]); }
    var src = other.tris;
    for (var i = 0; i < src.length; i++) {
      var T = src[i];
      this.tris.push({
        p: [P(T.p[0]), P(T.p[1]), P(T.p[2])],
        n: T.n ? [N(T.n[0]), N(T.n[1]), N(T.n[2])] : null,
        c: T.c
      });
    }
    return this;
  };

  // Turn the accumulated triangles into a BufferGeometry: body (flat or smooth normals,
  // per-triangle colour) plus an inverted-hull ink shell `outline` metres thick. The shell
  // reuses the body's averaged vertex normals, so corners stay closed; vertices on the floor
  // do not push below it.
  Builder.prototype.build = function (opt) {
    opt = opt || {};
    var outline = opt.outline === undefined ? 0.015 : opt.outline;
    var tris = this.tris, i, k, key;
    function vkey(p) {
      return Math.round(p[0] * 1e4) + ':' + Math.round(p[1] * 1e4) + ':' + Math.round(p[2] * 1e4);
    }
    var acc = null;
    if (outline > 0) {
      acc = {};
      for (i = 0; i < tris.length; i++) {
        var T = tris[i];
        var fn = cross(sub(T.p[1], T.p[0]), sub(T.p[2], T.p[0]));
        for (k = 0; k < 3; k++) {
          key = vkey(T.p[k]);
          var e = acc[key];
          if (!e) e = acc[key] = { n: [0, 0, 0], p: T.p[k] };
          e.n = add3(e.n, fn);
        }
      }
      for (key in acc) {
        var en = norm(acc[key].n);
        if (acc[key].p[1] < 1e-4) en[1] = 0;
        acc[key].n = en;
      }
    }
    var pos = [], nor = [], col = [];
    for (i = 0; i < tris.length; i++) {
      var B0 = tris[i];
      var gn = norm(cross(sub(B0.p[1], B0.p[0]), sub(B0.p[2], B0.p[0])));
      for (k = 0; k < 3; k++) {
        var pk = B0.p[k], nk = B0.n ? B0.n[k] : gn;
        pos.push(pk[0], pk[1], pk[2]);
        nor.push(nk[0], nk[1], nk[2]);
        col.push(B0.c[0], B0.c[1], B0.c[2]);
      }
    }
    if (acc) {
      for (i = 0; i < tris.length; i++) {
        var H = tris[i];
        var order = [0, 2, 1];
        for (k = 0; k < 3; k++) {
          var hp = H.p[order[k]];
          var hn = acc[vkey(hp)].n;
          pos.push(hp[0] + hn[0] * outline, hp[1] + hn[1] * outline, hp[2] + hn[2] * outline);
          nor.push(-hn[0], -hn[1], -hn[2]);
          col.push(INK_RGB[0], INK_RGB[1], INK_RGB[2]);
        }
      }
    }
    var g = new root.THREE.BufferGeometry();
    g.setAttribute('position', new root.THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new root.THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new root.THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.userData = { tris: pos.length / 9 };
    return g;
  };

  // ---------------------------------------------------------------- palettes
  // Brief section 6: main, secondary, accent prop, ground. Used when INK.data.THEMES is absent.
  var FALLBACK = {
    bedroom: ['#8ED2FF', '#FFB4CF', '#FFD45E', '#C79A6B'],
    backyard: ['#7FD36B', '#FFFFFF', '#FF8A3D', '#B98A5A'],
    kitchen: ['#FFF0A8', '#5FC6E8', '#F0443A', '#E9D3B0'],
    classroom: ['#2F6B4F', '#F6D57A', '#FF7FB0', '#D7B98E'],
    pool: ['#5BD3F0', '#FFFFFF', '#FF8A3D', '#F6D57A'],
    mountains: ['#7AA7E0', '#3F8F6A', '#FF8A3D', '#E8E2D2'],
    hospital: ['#BFEFE6', '#FFFFFF', '#F0443A', '#DDE6EA'],
    toytown: ['#FF8A3D', '#FF7FB0', '#8A6CD8', '#F6D57A'],
    arctic: ['#DFF4FF', '#7FB8F0', '#FF8A3D', '#FFFFFF'],
    military: ['#9FB06A', '#E8D9A8', '#F0443A', '#C9B68A'],
    carpark: ['#8ED2FF', '#FF7FB0', '#FFD45E', '#9AA0AA'],
    stockpile: ['#FF6B4A', '#FFF0A8', '#2F7BEA', '#D9D4C7'],
    construction: ['#FFC23A', '#8A6CD8', '#F0443A', '#C8B9A0'],
    bowling: ['#2C2A6E', '#FF7FB0', '#12C7B6', '#E8C68E'],
    warehouse: ['#BFE6FF', '#FF6B4A', '#FFD45E', '#CFCFCF'],
    rooftops: ['#8ED2FF', '#FF8A3D', '#8A6CD8', '#BDB3A6'],
    arcade: ['#3A2F7A', '#12C7B6', '#FF7FB0', '#5B4F9E'],
    drain: ['#6FB7A8', '#A9C9D6', '#FFC23A', '#7D8C8A'],
    junkyard: ['#D9663B', '#8A6CD8', '#F6D57A', '#A6927A'],
    recycling: ['#4FA36A', '#12C7B6', '#FFB21E', '#B4BCB8']
  };
  var paletteCache = {};

  function palette(themeId) {
    var TH = NS.data && NS.data.THEMES;
    var t = TH && TH[themeId];
    var src = t && t.palette
      ? [t.palette.main, t.palette.secondary, t.palette.accent, t.palette.ground]
      : (FALLBACK[themeId] || FALLBACK.bedroom);
    var key = src.join(',');
    if (paletteCache[key]) return paletteCache[key];
    var main = hexRGB(src[0]), sec = hexRGB(src[1]), acc = hexRGB(src[2]), gnd = hexRGB(src[3]);
    var p = {
      main: main, sec: sec, acc: acc, gnd: gnd,
      mainD: shade(main, 0.72), mainL: shade(main, 1.14),
      secD: shade(sec, 0.72), secL: shade(sec, 1.14),
      accD: shade(acc, 0.72), accL: shade(acc, 1.14),
      gndD: shade(gnd, 0.72), gndL: shade(gnd, 1.12),
      ink: INK_RGB,
      paper: hexRGB('#FFFDF7'),
      cream: hexRGB('#FFF1D6'),
      teal: hexRGB('#12C7B6'),
      gunmetal: hexRGB('#2B2A33'),
      steel: hexRGB('#C9CFD6'),
      steelD: hexRGB('#7D8796'),
      glass: shade(hexRGB('#5E4F8C'), 1.0)
    };
    paletteCache[key] = p;
    return p;
  }

  // ---------------------------------------------------------------- deterministic helpers
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------- kinds registry
  var KINDS = {};
  function def(name, fn) { KINDS[name] = fn; }

  // ctx: B (Builder), theme, kind, w, h, d, hw, hd (half sizes), p (palette), rnd (seeded
  // 0..1), outline (hull thickness, m). Each kind draws into ctx.B around the origin.

  // ---------------------------------------------------------------- kind helpers
  var RED = hexRGB('#F0443A');
  var AMBER = hexRGB('#FFB21E');
  var GLASS = hexRGB('#3E4C6B');
  function ID3(u, v, t) { return [u, v, t]; }   // profile in (x,y), extruded along z
  function ZY(u, v, t) { return [t, v, u]; }    // profile in (z,y), extruded along x
  function bevelBox(c, x0, y0, z0, x1, y1, z1, col, b) {
    c.B.box(x0, y0, z0, x1, y1, z1, col, b === undefined ? 0.02 : b);
  }
  function slab(c, x0, y0, z0, x1, y1, z1, col) { c.B.box(x0, y0, z0, x1, y1, z1, col, 0); }
  // accent stripe lying on the front (+z) face at plane zf
  function band(c, zf, x0, y0, x1, y1, col) { c.B.box(x0, y0, zf, x1, y1, zf + 0.012, col, 0); }
  // accent stripe lying on the side (+x) face at plane xf
  function bandX(c, xf, z0, y0, z1, y1, col) { c.B.box(xf, y0, z0, xf + 0.012, y1, z1, col, 0); }
  function rivets(c, pts, dir, col) { for (var i = 0; i < pts.length; i++) c.B.rivet(pts[i], dir, 0.014, 0.012, col); }
  function rectRing(hx, hz, y) { return [[-hx, y, -hz], [hx, y, -hz], [hx, y, hz], [-hx, y, hz]]; }
  // hollow rectangular frame of four slabs
  function ringSlabs(c, hx, hz, y0, y1, t, col) {
    c.B.box(-hx, y0, hz - t, hx, y1, hz, col, 0);
    c.B.box(-hx, y0, -hz, hx, y1, -hz + t, col, 0);
    c.B.box(-hx, y0, -hz + t, -hx + t, y1, hz - t, col, 0);
    c.B.box(hx - t, y0, -hz + t, hx, y1, hz - t, col, 0);
  }
  // four horizontal rails around a rectangle
  function ringBeams(c, hx, hz, y, r, col) {
    c.B.beam([-hx, y, -hz], [hx, y, -hz], r, r, 6, col);
    c.B.beam([-hx, y, hz], [hx, y, hz], r, r, 6, col);
    c.B.beam([-hx, y, -hz], [-hx, y, hz], r, r, 6, col);
    c.B.beam([hx, y, -hz], [hx, y, hz], r, r, 6, col);
  }
  // vertical round posts from the floor up to y1 at [x, z] pairs
  function posts(c, pts, y1, r, col) {
    for (var i = 0; i < pts.length; i++) c.B.beam([pts[i][0], 0, pts[i][1]], [pts[i][0], y1, pts[i][1]], r, r, 6, col);
  }

  // ---------------------------------------------------------------- bedroom
  def('bookshelf', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, t = 0.05, base = 0.08;
    var n = Math.max(2, Math.round(h / 0.75)), i, step;
    bevelBox(c, -hw, 0, -hd, -hw + t, h, hd, p.main, 0.015);
    bevelBox(c, hw - t, 0, -hd, hw, h, hd, p.main, 0.015);
    bevelBox(c, -hw, h - 0.05, -hd, hw, h, hd, p.main, 0.02);
    bevelBox(c, -hw, 0, -hd, hw, base, hd, p.mainD, 0.01);
    slab(c, -hw + t, base, -hd, hw - t, h - 0.05, -hd + 0.03, p.mainD);
    step = (h - base - 0.05) / n;
    for (i = 1; i < n; i++) {
      var ys = base + i * step;
      bevelBox(c, -hw + t, ys - 0.03, -hd + 0.03, hw - t, ys + 0.03, hd, p.main, 0.01);
    }
    var cols = [p.sec, p.acc, p.mainL, p.gnd, p.paper, p.secD, p.accD];
    var xa = -hw + t + 0.012, xb = hw - t - 0.012;
    for (i = 0; i < n; i++) {
      var yb = base + i * step + (i > 0 ? 0.03 : 0), yt = base + (i + 1) * step - (i + 1 < n ? 0.03 : 0);
      var x = xa;
      while (x < xb - 0.03) {
        var sw = Math.min(0.03 + c.rnd() * 0.035, xb - x);
        var sh = (yt - yb) * (0.55 + c.rnd() * 0.4);
        var col = cols[Math.floor(c.rnd() * cols.length)];
        c.B.quad([x, yb, hd + 0.003], [x + sw, yb, hd + 0.003], [x + sw, yb + sh, hd + 0.003], [x, yb + sh, hd + 0.003], col, [0, 0, 1]);
        x += sw + 0.004;
      }
    }
    band(c, hd, -hw + 0.02, 0.02, hw - 0.02, base - 0.02, p.acc);
  });

  def('books', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, n = 4, i;
    var cols = [p.sec, p.acc, p.mainL, p.gnd], fr = [], tot = 0;
    for (i = 0; i < n; i++) { var f = 0.8 + c.rnd() * 0.4; fr.push(f); tot += f; }
    var y = 0;
    for (i = 0; i < n; i++) {
      var bh = h * fr[i] / tot, yt = i === n - 1 ? h : y + bh;
      var sw = c.w * (0.8 + c.rnd() * 0.16), dx = (c.rnd() - 0.5) * c.w * 0.12;
      var dz = c.d * (0.78 + c.rnd() * 0.2);
      c.B.box(dx - sw / 2, y, -dz / 2, dx + sw / 2, yt, dz / 2, cols[i % cols.length], 0.02);
      c.B.box(dx - sw / 2 + 0.05, y + (yt - y) * 0.3, dz / 2, dx + sw / 2 - 0.05, yt - (yt - y) * 0.3, dz / 2 + 0.012, p.cream, 0);
      y = yt;
    }
  });

  def('toyblock', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.main, Math.min(0.07, h * 0.1));
    slab(c, -hw * 0.58, h, -hd * 0.58, hw * 0.58, h + 0.012, hd * 0.58, p.paper);
    slab(c, -hw * 0.34, h + 0.012, -hd * 0.34, hw * 0.34, h + 0.024, hd * 0.34, p.acc);
    band(c, hd, -hw + 0.12, h * 0.42, hw - 0.12, h * 0.58, p.sec);
    rivets(c, [[-hw * 0.8, h * 0.15, hd], [hw * 0.8, h * 0.15, hd]], [0, 0, 1], p.paper);
  });

  def('chest', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    var bodyH = h * 0.6, rr = Math.min(hd * 0.95, h * 0.4);
    bevelBox(c, -hw, 0, -hd, hw, bodyH, hd, p.main, 0.05);
    c.B.beam([-hw + 0.02, bodyH, 0], [hw - 0.02, bodyH, 0], rr, rr, 12, p.sec);
    band(c, hd, -hw + 0.1, bodyH * 0.3, hw - 0.1, bodyH * 0.42, p.acc);
    c.B.beam([-hw * 0.35, bodyH * 0.74, hd + 0.02], [hw * 0.35, bodyH * 0.74, hd + 0.02], 0.025, 0.025, 6, p.gunmetal);
    rivets(c, [[-hw * 0.8, bodyH * 0.12, hd], [hw * 0.8, bodyH * 0.12, hd]], [0, 0, 1], p.paper);
  });

  def('bed', function (c) {
    var p = c.p, h = c.h, bw = c.w * 0.62, bl = c.d * 0.8, hx = bw / 2, hz = bl / 2;
    var fl = h * 0.24, z0, z1;
    posts(c, [[-hx + 0.06, -hz + 0.06], [hx - 0.06, -hz + 0.06], [-hx + 0.06, hz - 0.06], [hx - 0.06, hz - 0.06]], fl - 0.1, 0.05, p.gnd);
    bevelBox(c, -hx, fl - 0.1, -hz, hx, fl, hz, p.main, 0.03);
    slab(c, hx, fl - 0.08, -hz + 0.1, hx + 0.012, fl - 0.03, hz - 0.1, p.acc);
    slab(c, -hx - 0.012, fl - 0.08, -hz + 0.1, -hx, fl - 0.03, hz - 0.1, p.acc);
    bevelBox(c, -hx - 0.02, 0, -hz - 0.02, hx + 0.02, h * 0.9, -hz + 0.14, p.sec, 0.05);
    rivets(c, [[-hx * 0.6, h * 0.7, -hz + 0.14], [hx * 0.6, h * 0.7, -hz + 0.14]], [0, 0, 1], p.paper);
    bevelBox(c, -hx + 0.04, fl, -hz + 0.14, hx - 0.04, fl + 0.2, hz - 0.02, p.paper, 0.05);
    z0 = -hz + 0.2; z1 = z0 + bl * 0.2;
    bevelBox(c, -hx + 0.1, fl + 0.2, z0, -0.03, fl + 0.34, z1, p.cream, 0.06);
    bevelBox(c, 0.03, fl + 0.2, z0, hx - 0.1, fl + 0.34, z1, p.paper, 0.06);
    z0 = -hz + bl * 0.42;
    bevelBox(c, -hx + 0.02, fl + 0.2, z0, hx - 0.02, fl + 0.3, hz + 0.02, p.acc, 0.03);
    bevelBox(c, -hx + 0.02, fl + 0.3, z0, hx - 0.02, fl + 0.36, z0 + bl * 0.1, p.accL, 0.02);
    slab(c, -hx + 0.04, fl + 0.3, z0 + bl * 0.24, hx - 0.04, fl + 0.312, z0 + bl * 0.29, p.sec);
    slab(c, -hx + 0.04, fl + 0.3, z0 + bl * 0.36, hx - 0.04, fl + 0.312, z0 + bl * 0.41, p.sec);
  });

  def('ball', function (c) {
    var p = c.p, rx = c.w / 2, ry = c.h / 2, rz = c.d / 2;
    c.B.ellipsoid(0, ry, 0, rx, ry, rz, 8, 6, p.acc);
    c.B.torus(0, ry, 0, rx * 1.01, Math.min(rx, rz) * 0.1, 8, 3, p.sec, 'y');
  });

  def('pencil', function (c) {
    var p = c.p, r = Math.min(c.w, c.d) / 2, h = c.h;
    c.B.cyl(0, h * 0.06, 0, r, r, h * 0.74, 6, p.acc);
    c.B.cyl(0, 0, 0, r, r, h * 0.06, 6, p.sec);
    c.B.cyl(0, h * 0.8, 0, r, r * 0.4, h * 0.2, 6, p.cream);
    c.B.cyl(0, h * 0.96, 0, r * 0.4, 0, h * 0.04, 6, p.gunmetal);
  });

  def('sock', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, r = hw * 0.55;
    c.B.cyl(-hw * 0.2, 0, 0, r, r, h * 0.8, 9, p.sec);
    c.B.cyl(-hw * 0.2, h * 0.7, 0, r * 1.08, r * 1.08, h * 0.1, 9, p.acc);
    bevelBox(c, -hw, 0, -hd * 0.5, hw * 0.9, h * 0.22, hd * 0.7, p.sec, 0.04);
  });

  // ---------------------------------------------------------------- backyard
  def('fence', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, t = Math.min(0.05, hd * 0.8), i;
    slab(c, -hw, h * 0.2, -t / 2, hw, h * 0.3, t / 2, p.sec);
    slab(c, -hw, h * 0.62, -t / 2, hw, h * 0.72, t / 2, p.sec);
    var n = Math.max(3, Math.floor(c.w / 0.16)), pw = 0.09;
    for (i = 0; i <= n; i++) {
      var x = -hw + pw / 2 + (c.w - pw) * i / n;
      slab(c, x - pw / 2, 0, -t / 2, x + pw / 2, h * 0.92, t / 2, p.sec);
    }
    bevelBox(c, -hw - 0.02, h * 0.92, -t * 0.8, hw + 0.02, h, t * 0.8, p.acc, 0.01);
  });

  def('shed', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, ov = 0.12, rh = Math.min(hw * 0.7, h * 0.45);
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.main, 0.03);
    c.B.extrude([[-hw - ov, h], [hw + ov, h], [0, h + rh]], ID3, -hd - ov, hd + ov, p.acc);
    bevelBox(c, -hw * 0.3, 0, hd, hw * 0.3, h * 0.68, hd + 0.03, p.sec, 0.02);
    rivets(c, [[hw * 0.2, h * 0.35, hd + 0.03]], [0, 0, 1], p.acc);
    slab(c, hw * 0.45, h * 0.5, hd, hw * 0.8, h * 0.78, hd + 0.02, p.paper);
    band(c, hd, -hw, 0.08, hw, 0.14, p.acc);
  });

  def('gardenhose', function (c) {
    var p = c.p, r = Math.min(c.w, c.d) / 2, t = 0.022;
    c.B.torus(0, t, 0, r * 0.82, t, 9, 3, p.acc, 'y');
    c.B.torus(0, t * 3, 0, r * 0.5, t, 9, 3, p.acc, 'y');
    c.B.beam([r * 0.9, 0, 0], [r * 0.9, 0.12, 0], 0.035, 0.025, 6, p.gunmetal);
  });

  def('tree', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, tr = Math.min(hw, hd);
    c.B.cyl(0, 0, 0, tr * 0.22, tr * 0.14, h * 0.42, 8, p.gnd);
    c.B.ellipsoid(0, h * 0.6, 0, hw * 0.95, h * 0.3, hd * 0.95, 10, 8, p.main);
    c.B.ellipsoid(hw * 0.25, h * 0.82, hd * 0.1, hw * 0.6, h * 0.2, hd * 0.6, 8, 6, p.mainL);
    c.B.ellipsoid(-hw * 0.5, h * 0.5, hd * 0.45, 0.07, 0.07, 0.07, 5, 4, p.acc);
    c.B.ellipsoid(hw * 0.4, h * 0.45, -hd * 0.4, 0.07, 0.07, 0.07, 5, 4, p.acc);
  });

  def('planter', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, tub = h * 0.5;
    c.B.loft(rectRing(hw * 0.78, hd * 0.78, 0), rectRing(hw, hd, tub), p.acc);
    ringSlabs(c, hw * 1.02, hd * 1.02, tub - 0.04, tub + 0.03, 0.05, p.accL);
    slab(c, -hw * 0.82, tub - 0.02, -hd * 0.82, hw * 0.82, tub + 0.01, hd * 0.82, p.gndD);
    c.B.ellipsoid(0, tub + h * 0.24, 0, hw * 0.7, h * 0.24, hd * 0.7, 8, 6, p.main);
    c.B.ellipsoid(-hw * 0.3, tub + h * 0.42, hd * 0.1, hw * 0.3, h * 0.12, hd * 0.3, 6, 4, p.mainL);
    c.B.ellipsoid(hw * 0.3, tub + h * 0.38, -hd * 0.1, 0.06, 0.06, 0.06, 5, 4, p.sec);
    c.B.ellipsoid(-hw * 0.1, tub + h * 0.3, hd * 0.4, 0.06, 0.06, 0.06, 5, 4, p.paper);
  });

  // ---------------------------------------------------------------- kitchen
  def('counter', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, kick = 0.08, top = h * 0.9, i;
    bevelBox(c, -hw, 0, -hd * 0.92, hw, kick, hd * 0.9, p.gunmetal, 0.005);
    bevelBox(c, -hw, kick, -hd * 0.95, hw, top, hd * 0.95, p.main, 0.02);
    bevelBox(c, -hw - 0.02, top, -hd, hw + 0.02, h, hd + 0.02, p.cream, 0.02);
    var doors = Math.max(2, Math.round(c.w / 0.6));
    for (i = 1; i < doors; i++) {
      var x = -hw + c.w * i / doors;
      slab(c, x - 0.008, kick + 0.04, hd * 0.95, x + 0.008, top - 0.04, hd * 0.95 + 0.012, p.mainD);
      c.B.rivet([x - 0.07, top * 0.7, hd * 0.95], [0, 0, 1], 0.018, 0.03, p.acc);
    }
    band(c, hd * 0.95, -hw + 0.05, kick + 0.02, hw - 0.05, kick + 0.06, p.acc);
    var sx = hw * 0.45;
    c.B.box(sx - 0.24, h - 0.01, -hd * 0.4, sx + 0.24, h + 0.01, hd * 0.55, p.steel, 0.01);
    c.B.box(sx - 0.19, h + 0.003, -hd * 0.35, sx + 0.19, h + 0.02, hd * 0.5, p.gunmetal, 0.01);
    c.B.beam([sx, h, -hd * 0.75], [sx, h + 0.32, -hd * 0.75], 0.022, 0.022, 6, p.steel);
    c.B.beam([sx, h + 0.32, -hd * 0.75], [sx, h + 0.32, -hd * 0.5], 0.018, 0.018, 6, p.steel);
    c.B.beam([sx - 0.07, h + 0.22, -hd * 0.75], [sx + 0.07, h + 0.22, -hd * 0.75], 0.015, 0.015, 6, p.acc);
  });

  def('sink', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h * 0.92, hd, p.main, 0.02);
    bevelBox(c, -hw - 0.02, h * 0.92, -hd - 0.02, hw + 0.02, h, hd + 0.02, p.cream, 0.02);
    c.B.box(-hw * 0.5, h, -hd * 0.4, hw * 0.5, h + 0.01, hd * 0.6, p.steel, 0.01);
    c.B.box(-hw * 0.4, h + 0.003, -hd * 0.3, hw * 0.4, h + 0.02, hd * 0.5, p.gunmetal, 0.01);
    c.B.beam([0, h, -hd * 0.8], [0, h + 0.3, -hd * 0.8], 0.02, 0.02, 6, p.steel);
    c.B.beam([0, h + 0.3, -hd * 0.8], [0, h + 0.3, -hd * 0.45], 0.017, 0.017, 6, p.steel);
    band(c, hd, -hw + 0.05, h * 0.3, hw - 0.05, h * 0.36, p.acc);
  });

  def('fridge', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, split = h * 0.6;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.main, 0.04);
    bevelBox(c, -hw * 0.97, split + 0.02, hd, hw * 0.97, h - 0.02, hd + 0.03, p.sec, 0.02);
    bevelBox(c, -hw * 0.97, 0.03, hd, hw * 0.97, split - 0.02, hd + 0.03, p.sec, 0.02);
    slab(c, -hw * 0.97, split - 0.02, hd + 0.02, hw * 0.97, split + 0.02, hd + 0.035, p.mainD);
    c.B.beam([hw * 0.8, split + 0.1, hd + 0.03], [hw * 0.8, split + 0.1, hd + 0.085], 0.012, 0.012, 5, p.gunmetal);
    c.B.beam([hw * 0.8, split + 0.5, hd + 0.03], [hw * 0.8, split + 0.5, hd + 0.085], 0.012, 0.012, 5, p.gunmetal);
    c.B.beam([hw * 0.8, split + 0.1, hd + 0.085], [hw * 0.8, split + 0.5, hd + 0.085], 0.024, 0.024, 6, p.gunmetal);
    c.B.beam([hw * 0.8, split - 0.5, hd + 0.03], [hw * 0.8, split - 0.5, hd + 0.085], 0.012, 0.012, 5, p.gunmetal);
    c.B.beam([hw * 0.8, split - 0.15, hd + 0.03], [hw * 0.8, split - 0.15, hd + 0.085], 0.012, 0.012, 5, p.gunmetal);
    c.B.beam([hw * 0.8, split - 0.5, hd + 0.085], [hw * 0.8, split - 0.15, hd + 0.085], 0.024, 0.024, 6, p.gunmetal);
    slab(c, -hw * 0.45, split + 0.6, hd + 0.03, -hw * 0.15, split + 0.7, hd + 0.045, p.acc);
    slab(c, -hw * 0.97, 0, -hd + 0.08, hw * 0.97, 0.06, hd - 0.08, p.gunmetal);
  });

  def('microwave', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.sec, 0.02);
    slab(c, -hw * 0.92, h * 0.14, hd, hw * 0.42, h * 0.86, hd + 0.014, p.gunmetal);
    slab(c, hw * 0.5, h * 0.14, hd, hw * 0.86, h * 0.86, hd + 0.014, p.steel);
    rivets(c, [[hw * 0.68, h * 0.3, hd], [hw * 0.68, h * 0.5, hd], [hw * 0.68, h * 0.7, hd]], [0, 0, 1], p.acc);
  });

  def('cereal', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.acc, 0.012);
    slab(c, -hw * 0.8, h * 0.3, hd, hw * 0.8, h * 0.72, hd + 0.012, p.paper);
    slab(c, -hw * 0.5, h * 0.45, hd + 0.012, hw * 0.5, h * 0.55, hd + 0.02, p.sec);
    slab(c, -hw - 0.005, h * 0.82, -hd - 0.005, hw + 0.005, h * 0.86, hd + 0.005, p.sec);
  });

  def('cabinet', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i;
    bevelBox(c, -hw, 0, -hd, hw, h * 0.94, hd, p.main, 0.02);
    bevelBox(c, -hw - 0.02, h * 0.94, -hd - 0.02, hw + 0.02, h, hd + 0.02, p.sec, 0.02);
    var doors = Math.max(1, Math.round(c.w / 0.5));
    for (i = 0; i < doors; i++) {
      var x0 = -hw + c.w * i / doors, x1 = -hw + c.w * (i + 1) / doors;
      if (i > 0) slab(c, x0 - 0.008, 0.04, hd, x0 + 0.008, h * 0.9, hd + 0.012, p.mainD);
      c.B.rivet([i === 0 ? x1 - 0.06 : x0 + 0.06, h * 0.55, hd], [0, 0, 1], 0.018, 0.03, p.acc);
    }
    band(c, hd, -hw + 0.04, h * 0.42, hw - 0.04, h * 0.48, p.acc);
  });

  def('table', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, lx = hw - 0.08, lz = hd - 0.08;
    bevelBox(c, -hw, h - 0.06, -hd, hw, h, hd, p.main, 0.02);
    slab(c, -hw + 0.1, h - 0.14, -hd + 0.1, hw - 0.1, h - 0.06, hd - 0.1, p.acc);
    posts(c, [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]], h - 0.14, 0.04, p.gnd);
  });

  def('chair', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, sh = h * 0.45;
    bevelBox(c, -hw, sh - 0.05, -hd, hw, sh, hd, p.sec, 0.02);
    bevelBox(c, -hw * 0.92, sh, hd - 0.08, hw * 0.92, h, hd, p.acc, 0.03);
    posts(c, [[-hw + 0.04, -hd + 0.04], [hw - 0.04, -hd + 0.04], [-hw + 0.04, hd - 0.04], [hw - 0.04, hd - 0.04]], sh - 0.05, 0.025, p.gnd);
    c.B.beam([-hw + 0.05, sh * 0.3, -hd + 0.04], [hw - 0.05, sh * 0.3, -hd + 0.04], 0.02, 0.02, 6, p.gnd);
  });

  // ---------------------------------------------------------------- classroom
  def('desk', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, topY = h * 0.92;
    bevelBox(c, -hw, topY, -hd, hw, h, hd, p.gnd, 0.02);
    bevelBox(c, -hw + 0.03, 0, -hd + 0.05, -hw + 0.1, topY, hd - 0.05, p.main, 0.01);
    bevelBox(c, hw - 0.1, 0, -hd + 0.05, hw - 0.03, topY, hd - 0.05, p.main, 0.01);
    bevelBox(c, -hw * 0.8, topY * 0.45, hd - 0.06, hw * 0.8, topY * 0.7, hd + 0.02, p.sec, 0.02);
    c.B.rivet([0, topY * 0.58, hd + 0.02], [0, 0, 1], 0.02, 0.03, p.acc);
  });

  function boardKind(c, boardCol, chalkCol) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.sec, 0.02);
    c.B.box(-hw + 0.06, h * 0.22, hd, hw - 0.06, h - 0.06, hd + 0.02, boardCol, 0);
    c.B.box(-hw + 0.04, h * 0.14, hd, hw - 0.04, h * 0.22, hd + 0.05, p.gnd, 0.01);
    var accents = [chalkCol, p.acc, p.mainL, chalkCol];
    for (i = 0; i < 7; i++) {
      var y = h * (0.3 + i * 0.09), x0 = -hw * 0.7 + c.rnd() * hw * 0.5, len = c.w * (0.12 + c.rnd() * 0.26);
      c.B.box(x0, y, hd + 0.02, Math.min(x0 + len, hw - 0.2), y + 0.02, hd + 0.03, accents[i % accents.length], 0);
    }
    c.B.torus(hw * 0.55, h * 0.78, hd + 0.02, 0.05, 0.008, 6, 3, chalkCol, 'z');
  }
  def('chalkboard', function (c) { boardKind(c, c.p.main, c.p.paper); });
  def('blackboard', function (c) { boardKind(c, c.p.ink, c.p.paper); });

  def('globe', function (c) {
    var p = c.p, hw = c.hw, h = c.h, rG = Math.min(hw, h * 0.3), gy = h * 0.7;
    c.B.cyl(0, 0, 0, hw * 0.8, hw * 0.8, h * 0.05, 10, p.gnd);
    c.B.cyl(0, h * 0.05, 0, 0.03, 0.03, h * 0.4, 6, p.steelD);
    c.B.ellipsoid(0, gy, 0, rG, rG, rG, 10, 8, p.main);
    c.B.torus(0, gy, 0, rG, 0.02, 12, 3, p.acc, 'y');
    c.B.torus(0, gy, 0, rG, 0.015, 12, 3, p.sec, 'z');
    c.B.ellipsoid(rG * 0.3, gy + rG * 0.5, rG * 0.7, rG * 0.3, rG * 0.15, rG * 0.2, 5, 4, p.gnd);
  });

  // ---------------------------------------------------------------- pool
  def('poolslide', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, top = h * 0.8, T = top + 0.1;
    var zb = hd * 0.92, zt = -hd * 0.35, xa = -hw * 0.3, xb = hw * 0.12, k;
    c.B.beam([-hw * 0.2, 0, -hd * 0.8], [-hw * 0.2, top, -hd * 0.8], 0.07, 0.06, 8, p.sec);
    c.B.beam([hw * 0.12, 0, -hd * 0.8], [hw * 0.12, top, -hd * 0.8], 0.07, 0.06, 8, p.sec);
    var lx = [-hw * 0.82, -hw * 0.66];
    for (k = 0; k < 2; k++) c.B.beam([lx[k], 0, -hd * 0.8], [lx[k], top + 0.35, -hd * 0.8], 0.025, 0.025, 6, p.steel);
    for (var yk = 0.3; yk < top; yk += 0.3) slab(c, lx[0], yk, -hd * 0.8 - 0.03, lx[1], yk + 0.035, -hd * 0.8 + 0.03, p.acc);
    bevelBox(c, -hw * 0.82, top, -hd, hw * 0.3, T, -hd * 0.35, p.sec, 0.02);
    c.B.extrude([[zt, T], [zb, 0.04], [zb, 0.16], [zt, T - 0.12]], ZY, xa, xb, p.acc);
    c.B.beam([xa, T + 0.05, zt], [xa, 0.1, zb], 0.025, 0.025, 6, p.main);
    c.B.beam([xb, T + 0.05, zt], [xb, 0.1, zb], 0.025, 0.025, 6, p.main);
  });

  def('poolwater', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    ringSlabs(c, hw, hd, 0, h, 0.12, p.sec);
    slab(c, -hw + 0.12, 0, -hd + 0.12, hw - 0.12, h * 0.6, hd - 0.12, p.main);
    slab(c, -hw * 0.6, h * 0.6, -hd * 0.3, -hw * 0.1, h * 0.6 + 0.006, -hd * 0.3 + 0.05, p.paper);
    slab(c, hw * 0.1, h * 0.6, hd * 0.2, hw * 0.55, h * 0.6 + 0.006, hd * 0.2 + 0.05, p.paper);
    slab(c, -hw * 0.2, h * 0.6, hd * 0.55, hw * 0.3, h * 0.6 + 0.006, hd * 0.55 + 0.05, p.paper);
  });

  def('lounger', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, seatH = h * 0.3, k, Bu = new Builder();
    posts(c, [[-hw + 0.06, -hd + 0.1], [hw - 0.06, -hd + 0.1], [-hw + 0.06, hd - 0.1], [hw - 0.06, hd - 0.1]], seatH, 0.03, p.gunmetal);
    bevelBox(c, -hw + 0.05, seatH - 0.04, -hd * 0.2, hw - 0.05, seatH, hd - 0.05, p.sec, 0.01);
    for (k = 0; k < 4; k++) {
      var z0 = -0.14 * (k + 1);
      Bu.box(-hw + 0.05, 0, z0, hw - 0.05, 0.035, z0 + 0.12, k % 2 ? p.sec : p.acc, 0.01);
    }
    c.B.add(Bu, { rx: 0.6, t: [0, seatH, -hd * 0.2] });
  });

  def('umbrella', function (c) {
    var p = c.p, hw = c.hw, h = c.h, r = hw, cy = h * 0.78;
    c.B.cyl(0, 0, 0, 0.04, 0.035, h * 0.9, 6, p.gunmetal);
    c.B.cyl(0, cy, 0, r, 0.05, h * 0.12, 10, p.acc);
    c.B.cyl(0, cy, 0, r + 0.01, r + 0.01, 0.03, 10, p.paper);
    c.B.ellipsoid(0, h * 0.94, 0, 0.05, 0.05, 0.05, 5, 3, p.sec);
  });

  // ---------------------------------------------------------------- mountains
  def('cabin', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, wallH = h * 0.6, rh = Math.min(hd * 0.9, h * 0.42), yy;
    bevelBox(c, -hw, 0, -hd, hw, wallH, hd, p.gnd, 0.02);
    for (yy = wallH * 0.2; yy < wallH * 0.9; yy += wallH * 0.2) {
      band(c, hd, -hw, yy, hw, yy + 0.05, p.gndD);
      bandX(c, hw, -hd, yy, hd, yy + 0.05, p.gndD);
    }
    c.B.extrude([[-hd - 0.15, wallH], [hd + 0.15, wallH], [0, wallH + rh]], ZY, -hw - 0.1, hw + 0.1, p.sec);
    bevelBox(c, -hw * 0.25, 0, hd, hw * 0.25, wallH * 0.65, hd + 0.03, p.acc, 0.02);
    slab(c, hw * 0.4, wallH * 0.5, hd, hw * 0.75, wallH * 0.8, hd + 0.02, p.paper);
    bevelBox(c, hw * 0.4, wallH, -hd * 0.5, hw * 0.4 + 0.25, wallH + rh * 0.8, -hd * 0.5 + 0.25, p.main, 0.01);
  });

  def('pine', function (c) {
    var p = c.p, hw = c.hw, h = c.h, r = hw * 0.95, i;
    c.B.cyl(0, 0, 0, hw * 0.14, hw * 0.1, h * 0.3, 8, p.gnd);
    for (i = 0; i < 3; i++) {
      var y0 = h * (0.18 + i * 0.2), rr = r * (1 - i * 0.28), hh = h * (0.4 - i * 0.02);
      c.B.cyl(0, y0, 0, rr, 0.02, hh, 9, i % 2 ? p.mainD : p.main);
    }
  });

  def('rock', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    c.B.ellipsoid(0, h * 0.42, 0, hw, h * 0.42, hd * 0.9, 9, 6, p.gnd);
    c.B.ellipsoid(hw * 0.4, h * 0.26, -hd * 0.25, hw * 0.5, h * 0.26, hd * 0.5, 7, 5, p.gndD);
    c.B.ellipsoid(-hw * 0.3, h * 0.4, hd * 0.4, hw * 0.35, h * 0.2, hd * 0.35, 6, 4, p.gnd);
    c.B.ellipsoid(hw * 0.1, h * 0.78, 0, hw * 0.3, h * 0.2, hd * 0.3, 6, 3, p.sec, { dome: true, base: true });
  });

  def('bridge', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i, n = 5, z;
    for (i = 0; i < n; i++) {
      var x0 = -hw + i * c.w / n + 0.02, x1 = -hw + (i + 1) * c.w / n - 0.02;
      c.B.box(x0, h * 0.22, -hd * 0.7, x1, h * 0.22 + 0.05, hd * 0.7, p.gnd, 0.01);
    }
    posts(c, [[-hw, -hd], [-hw, hd], [hw, -hd], [hw, hd]], h, 0.05, p.gndD);
    for (z = -hd; z <= hd + 1e-6; z += 2 * hd) {
      c.B.beam([-hw, h, z], [-hw * 0.5, h * 0.55, z], 0.022, 0.022, 5, p.acc);
      c.B.beam([-hw * 0.5, h * 0.55, z], [hw * 0.5, h * 0.55, z], 0.022, 0.022, 5, p.acc);
      c.B.beam([hw * 0.5, h * 0.55, z], [hw, h, z], 0.022, 0.022, 5, p.acc);
    }
  });

  // ---------------------------------------------------------------- arctic
  def('snowwall', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, bodyH = h * 0.7, n = Math.max(2, Math.round(c.w / 0.5)), i;
    bevelBox(c, -hw, 0, -hd, hw, bodyH, hd, p.main, 0.04);
    for (i = 0; i < n; i++) {
      var x = -hw + c.w * (i + 0.5) / n;
      c.B.ellipsoid(x, bodyH, 0, c.w / n * 0.55, h * 0.3, hd * 0.95, 6, 4, p.paper, { dome: true });
    }
    band(c, hd, -hw + 0.05, h * 0.2, hw - 0.05, h * 0.27, p.sec);
  });

  def('iceblock', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.main, Math.min(0.06, h * 0.15));
    c.B.beam([-hw * 0.3, h * 0.9, hd], [hw * 0.1, h * 0.1, hd], 0.012, 0.012, 4, p.sec);
    band(c, hd, -hw, h * 0.45, hw, h * 0.5, p.sec);
  });

  def('igloo', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, k, rings = 3;
    c.B.ellipsoid(0, 0, 0, hw, h, hd, 16, 10, p.paper, { dome: true, base: true });
    for (k = 1; k <= rings; k++) {
      var yk = h * k / (rings + 1), f = Math.sqrt(Math.max(0, 1 - Math.pow(yk / h, 2)));
      c.B.torus(0, yk, 0, Math.max(0.05, Math.min(hw, hd) * f), 0.025, 14, 4, p.sec, 'y');
    }
    var arch = [[-0.32, 0], [0.32, 0], [0.32, h * 0.5], [0, h * 0.62], [-0.32, h * 0.5]];
    c.B.extrude(arch, ID3, hd * 0.5, hd + 0.14, p.ink);
  });

  def('sandbag', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    var rows = Math.min(3, Math.max(1, Math.round(h / 0.35)));
    var cols = Math.min(4, Math.max(2, Math.round(c.w / 0.45)));
    var bw = c.w / cols, bh = h / rows, r, i;
    for (r = 0; r < rows; r++) {
      var odd = r % 2 === 1, nB = odd ? cols - 1 : cols, off = odd ? bw * 0.5 : 0;
      for (i = 0; i < nB; i++) {
        var x = -hw + bw * (i + 0.5) + off;
        c.B.ellipsoid(x, bh * (r + 0.5), 0, bw * 0.55, bh * 0.5, hd * 0.95, 5, 3, (i + r) % 2 ? p.gnd : p.gndD);
      }
    }
  });

  // ---------------------------------------------------------------- hospital
  def('hospitalbed', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, fl = h * 0.4, sx, sz;
    bevelBox(c, -hw, fl - 0.12, -hd, hw, fl, hd, p.sec, 0.02);
    bevelBox(c, -hw + 0.05, fl, -hd + 0.06, hw - 0.05, fl + 0.16, hd - 0.06, p.main, 0.04);
    bevelBox(c, -hw, fl, -hd, hw, h * 0.9, -hd + 0.1, p.sec, 0.02);
    bevelBox(c, -hw, fl - 0.05, hd - 0.1, hw, fl + 0.25, hd, p.sec, 0.02);
    for (sx = -1; sx <= 1; sx += 2) for (sz = -1; sz <= 1; sz += 2) {
      c.B.beam([sx * (hw - 0.1), 0.14, sz * (hd - 0.1)], [sx * (hw - 0.1), fl - 0.12, sz * (hd - 0.1)], 0.03, 0.03, 6, p.steel);
      c.B.cyl(sx * (hw - 0.1), 0, sz * (hd - 0.1), 0.06, 0.06, 0.14, 8, p.gunmetal);
    }
    for (sx = -1; sx <= 1; sx += 2) {
      c.B.beam([sx * hw, fl + 0.25, -hd + 0.25], [sx * hw, fl + 0.25, hd - 0.25], 0.025, 0.025, 6, p.steel);
      bandX(c, sx > 0 ? hw : -hw - 0.012, -hd + 0.2, fl - 0.1, hd - 0.2, fl - 0.05, p.acc);
    }
    bevelBox(c, -hw * 0.5, fl + 0.16, -hd + 0.14, hw * 0.5, fl + 0.26, -hd + 0.14 + hd * 0.4, p.paper, 0.04);
    c.B.beam([hw * 0.75, fl, -hd + 0.2], [hw * 0.75, h, -hd + 0.2], 0.02, 0.02, 6, p.steel);
  });

  def('curtain', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, n = Math.max(4, Math.floor(c.w / 0.22)), i;
    c.B.beam([-hw, h, 0], [hw, h, 0], 0.02, 0.02, 6, p.steel);
    var fw = c.w / n;
    for (i = 0; i < n; i++) {
      var x0 = -hw + i * fw, odd = i % 2 === 1;
      c.B.box(x0 + 0.01, 0.05, odd ? -0.02 : -0.04, x0 + fw - 0.01, h * 0.94, odd ? 0.04 : 0.02, odd ? p.main : p.mainL, 0);
    }
    slab(c, -hw, 0, -0.06, hw, 0.12, 0.06, p.acc);
  });

  def('locker', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.main, 0.02);
    slab(c, -0.01, h * 0.04, hd, 0.01, h * 0.96, hd + 0.012, p.mainD);
    slab(c, -hw * 0.7, h * 0.86, hd, hw * 0.7, h * 0.88, hd + 0.012, p.mainD);
    slab(c, -hw * 0.7, h * 0.9, hd, hw * 0.7, h * 0.92, hd + 0.012, p.mainD);
    c.B.beam([-0.1, h * 0.45, hd + 0.012], [-0.1, h * 0.55, hd + 0.02], 0.015, 0.015, 5, p.gunmetal);
    c.B.beam([0.1, h * 0.45, hd + 0.012], [0.1, h * 0.55, hd + 0.02], 0.015, 0.015, 5, p.gunmetal);
    slab(c, -hw * 0.5, h * 0.7, hd, -hw * 0.1, h * 0.76, hd + 0.012, p.acc);
    band(c, hd, -hw, 0.08, hw, 0.14, p.acc);
  });

  def('vending', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i, j, k = 0;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.acc, 0.03);
    slab(c, -hw * 0.72, h * 0.3, hd, hw * 0.55, h * 0.9, hd + 0.01, GLASS);
    var cols = [p.sec, p.paper, p.main, p.gnd, p.teal], cx = 3, cy = 4, gw = hw * 1.27;
    for (i = 0; i < cx; i++) {
      for (j = 0; j < cy; j++) {
        var x0 = -hw * 0.72 + gw * i / cx + 0.03, x1 = -hw * 0.72 + gw * (i + 1) / cx - 0.03;
        var y0 = h * 0.3 + h * 0.6 * j / cy + 0.03, y1 = h * 0.3 + h * 0.6 * (j + 1) / cy - 0.03;
        slab(c, x0, y0, hd + 0.01, x1, y1, hd + 0.03, cols[k++ % cols.length]);
      }
    }
    slab(c, -hw * 0.4, h * 0.08, hd, hw * 0.4, h * 0.16, hd + 0.05, p.gunmetal);
    slab(c, hw * 0.65, h * 0.4, hd, hw * 0.85, h * 0.7, hd + 0.02, p.steel);
    rivets(c, [[hw * 0.7, h * 0.5, hd + 0.02], [hw * 0.8, h * 0.5, hd + 0.02], [hw * 0.7, h * 0.6, hd + 0.02], [hw * 0.8, h * 0.6, hd + 0.02]], [0, 0, 1], p.acc);
    slab(c, -hw, h * 0.92, hd, hw, h, hd + 0.02, p.paper);
  });

  // ---------------------------------------------------------------- toytown and car park
  def('billboard', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, legH = h * 0.4, pt = Math.min(0.06, hd * 0.5), sx;
    for (sx = -1; sx <= 1; sx += 2) {
      c.B.beam([sx * hw * 0.7, 0, 0], [sx * hw * 0.7, legH + 0.1, 0], 0.07, 0.06, 8, p.gunmetal);
      c.B.beam([sx * hw * 0.7, legH * 0.3, 0], [sx * hw * 0.2, legH * 0.9, 0], 0.03, 0.03, 6, p.gunmetal);
    }
    bevelBox(c, -hw, legH, -pt, hw, h, pt, p.paper, 0.03);
    slab(c, -hw, h - 0.1, pt, hw, h, pt + 0.02, p.acc);
    slab(c, -hw, legH, pt, hw, legH + 0.1, pt + 0.02, p.acc);
    slab(c, -hw, legH, pt, -hw + 0.1, h, pt + 0.02, p.acc);
    slab(c, hw - 0.1, legH, pt, hw, h, pt + 0.02, p.acc);
    slab(c, -hw * 0.8, legH + 0.25, pt, -hw * 0.1, h - 0.25, pt + 0.012, p.main);
    slab(c, hw * 0.1, legH + 0.25, pt, hw * 0.8, h - 0.25, pt + 0.012, p.sec);
    c.B.ellipsoid(hw * 0.35, legH + (h - legH) * 0.5, pt + 0.01, hw * 0.2, (h - legH) * 0.2, 0.02, 8, 4, p.acc);
  });

  def('lamppost', function (c) {
    var p = c.p, hw = c.hw, h = c.h, top = h * 0.9, armX = hw * 0.85;
    c.B.cyl(0, 0, 0, 0.11, 0.1, 0.12, 8, p.gunmetal);
    c.B.beam([0, 0.1, 0], [0, top, 0], 0.05, 0.035, 8, p.acc);
    c.B.cyl(0, top * 0.5, 0, 0.045, 0.045, 0.05, 8, p.paper);
    c.B.beam([0, top, 0], [armX, top - 0.05, 0], 0.03, 0.03, 6, p.acc);
    c.B.ellipsoid(armX, top - 0.12, 0, 0.2, 0.12, 0.2, 8, 4, p.sec, { dome: true, base: true });
    c.B.ellipsoid(armX, top - 0.14, 0, 0.09, 0.05, 0.09, 6, 4, AMBER);
  });

  def('watertank', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, legH = h * 0.5, R = Math.min(hw, hd) * 0.95;
    var legX = hw * 0.75, legZ = hd * 0.75, i;
    var corners = [[-legX, -legZ], [legX, -legZ], [legX, legZ], [-legX, legZ]];
    corners.forEach(function (q) { c.B.beam([q[0], 0, q[1]], [q[0] * 0.92, legH, q[1] * 0.92], 0.06, 0.05, 6, p.acc); });
    [legH * 0.3, legH * 0.65].forEach(function (y) { ringBeams(c, legX * 0.96, legZ * 0.96, y, 0.03, p.acc); });
    for (i = 0; i < 4; i++) {
      var a = corners[i], b = corners[(i + 1) % 4];
      c.B.beam([a[0], 0, a[1]], [b[0], legH * 0.65, b[1]], 0.02, 0.02, 4, p.acc);
    }
    var tankH = Math.max(0.1, h - legH - R * 0.45);
    c.B.cyl(0, legH, 0, R, R, tankH, 12, p.main);
    c.B.ellipsoid(0, legH + tankH, 0, R, R * 0.45, R, 12, 6, p.main, { dome: true, base: true });
    c.B.cyl(0, legH + tankH * 0.2, 0, R + 0.015, R + 0.015, 0.05, 12, p.gunmetal);
    c.B.cyl(0, legH + tankH * 0.75, 0, R + 0.015, R + 0.015, 0.05, 12, p.gunmetal);
  });

  def('bench', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, seatH = h * 0.45, sx, z, y;
    for (sx = -1; sx <= 1; sx += 2) {
      bevelBox(c, sx * hw * 0.85 - 0.04, 0, -hd * 0.9, sx * hw * 0.85 + 0.04, seatH, hd * 0.9, p.gunmetal, 0.01);
      bevelBox(c, sx * hw * 0.85 - 0.04, seatH, -hd, sx * hw * 0.85 + 0.04, h * 0.85, -hd + 0.1, p.gunmetal, 0.01);
    }
    for (z = -hd * 0.7; z <= hd * 0.7 + 1e-6; z += hd * 0.7) bevelBox(c, -hw, seatH, z - 0.04, hw, seatH + 0.04, z + 0.04, p.acc, 0.01);
    for (y = seatH + 0.2; y <= seatH + 0.36 + 1e-6; y += 0.16) bevelBox(c, -hw, y, -hd - 0.02, hw, y + 0.06, -hd + 0.12, p.acc, 0.01);
  });

  def('sign', function (c) {
    var p = c.p, r = c.w / 2, h = c.h, cy = Math.max(r, h - r);
    c.B.beam([0, 0, 0], [0, cy, 0], 0.035, 0.035, 8, p.gunmetal);
    c.B.beam([0, cy, -0.02], [0, cy, 0.03], r, r, 8, p.acc);
    c.B.beam([0, cy, 0.03], [0, cy, 0.05], r * 0.8, r * 0.8, 8, p.paper);
  });

  def('cone', function (c) {
    var p = c.p, r = c.w / 2, h = c.h, top = 0.05, base = 0.04;
    c.B.box(-r * 1.05, 0, -r * 1.05, r * 1.05, base, r * 1.05, p.gunmetal, 0.01);
    c.B.cyl(0, base, 0, r, top, h - base, 10, p.acc);
    function rAt(y) { return r + (top - r) * ((y - base) / (h - base)); }
    [[h * 0.4, h * 0.5], [h * 0.68, h * 0.76]].forEach(function (b) {
      c.B.beam([0, b[0], 0], [0, b[1], 0], rAt(b[0]) + 0.004, rAt(b[1]) + 0.004, 10, p.paper, { cap0: false, cap1: false });
    });
  });

  // ---------------------------------------------------------------- military
  def('hangar', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, R = Math.min(hw, h * 0.6), wallH = Math.max(0.2, h - R), k, N = 12, arc = [], z;
    bevelBox(c, -hw, 0, -hd, hw, wallH, hd, p.gnd, 0.02);
    for (k = 0; k <= N; k++) {
      var th = Math.PI * k / N;
      arc.push([R * Math.cos(th), wallH + R * Math.sin(th)]);
    }
    c.B.extrude(arc, ID3, -hd, hd, p.sec);
    for (z = -hd * 0.6; z <= hd * 0.6 + 1e-6; z += hd * 0.6) c.B.torus(0, wallH, z, R, 0.04, 14, 4, p.mainD, 'z');
    bevelBox(c, -R * 0.75, 0, hd, R * 0.75, wallH * 0.95, hd + 0.03, p.acc, 0.01);
    slab(c, -0.01, 0, hd + 0.03, 0.01, wallH * 0.95, hd + 0.045, p.gndD);
  });

  def('watchtower', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, legX = hw * 0.8, legZ = hd * 0.8, deckY = h * 0.78, sx, sz;
    var corners = [[-legX, -legZ], [legX, -legZ], [legX, legZ], [-legX, legZ]];
    corners.forEach(function (q) { c.B.beam([q[0], 0, q[1]], [q[0], deckY, q[1]], 0.06, 0.05, 6, p.gunmetal); });
    [deckY * 0.35, deckY * 0.7].forEach(function (y) { ringBeams(c, legX, legZ, y, 0.03, p.gunmetal); });
    bevelBox(c, -hw, deckY, -hd, hw, deckY + 0.08, hd, p.main, 0.02);
    ringBeams(c, hw * 0.95, hd * 0.95, deckY + 0.38, 0.02, p.gunmetal);
    for (sx = -1; sx <= 1; sx += 2) for (sz = -1; sz <= 1; sz += 2) {
      c.B.beam([sx * hw * 0.95, deckY + 0.08, sz * hd * 0.95], [sx * hw * 0.95, deckY + 0.38, sz * hd * 0.95], 0.02, 0.02, 5, p.gunmetal);
    }
    bevelBox(c, -hw * 0.6, deckY + 0.08, -hd * 0.6, hw * 0.6, h, hd * 0.6, p.sec, 0.03);
    slab(c, -hw * 0.35, deckY + 0.3, hd * 0.6, hw * 0.35, deckY + 0.45, hd * 0.6 + 0.02, p.gunmetal);
    bevelBox(c, -hw * 0.68, h, -hd * 0.68, hw * 0.68, h + 0.1, hd * 0.68, p.acc, 0.03);
    var lx = legX + 0.12;
    c.B.beam([lx, 0, legZ + 0.1], [lx, deckY, legZ + 0.1], 0.02, 0.02, 5, p.acc);
    c.B.beam([lx + 0.1, 0, legZ + 0.1], [lx + 0.1, deckY, legZ + 0.1], 0.02, 0.02, 5, p.acc);
    for (var yk = 0.3; yk < deckY; yk += 0.3) slab(c, lx, yk, legZ + 0.1, lx + 0.1, yk + 0.03, legZ + 0.12, p.acc);
  });

  def('crate1', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.gnd, 0.02);
    band(c, hd, -hw, h * 0.2, hw, h * 0.26, p.gndD);
    band(c, hd, -hw, h * 0.74, hw, h * 0.8, p.gndD);
    c.B.beam([-hw * 0.9, h * 0.12, hd + 0.012], [hw * 0.9, h * 0.88, hd + 0.012], 0.02, 0.02, 4, p.gndD);
    slab(c, -hw * 0.4, h * 0.42, hd, hw * 0.4, h * 0.58, hd + 0.01, p.paper);
  });

  def('barrel', function (c) {
    var p = c.p, hw = c.hw, h = c.h, R = Math.min(hw, c.d / 2), hh = h / 2;
    function bandR(y) { return y < hh ? R * (0.85 + 0.15 * y / hh) : R * (1 - 0.15 * (y - hh) / hh); }
    c.B.cyl(0, 0, 0, R * 0.85, R, hh, 10, p.acc);
    c.B.cyl(0, hh, 0, R, R * 0.85, hh, 10, p.acc);
    [h * 0.2, h * 0.8].forEach(function (y) {
      var rb = bandR(y) + 0.01;
      c.B.cyl(0, y, 0, rb, rb, 0.05, 10, p.gunmetal);
    });
    var rt = R * 0.85;
    c.B.cyl(0, h - 0.04, 0, rt + 0.01, rt + 0.01, 0.04, 10, p.gunmetal);
  });

  // car body, drawn into builder B with the origin at the car's floor centre
  function carParts(B, p, w, h, d, col) {
    var hw = w / 2, hd = d / 2, wr = Math.min(0.3, h * 0.2), sx, sz;
    B.box(-hw, wr * 0.6, -hd, hw, h * 0.55, hd, col, 0.04);
    B.box(-hw * 0.86, h * 0.55, -hd * 0.5, hw * 0.86, h, hd * 0.45, col, 0.04);
    for (sx = -1; sx <= 1; sx += 2) {
      B.box(sx * hw * 0.86, h * 0.6, -hd * 0.42, sx * (hw * 0.86 + 0.02), h * 0.9, hd * 0.42, GLASS, 0);
      B.box(sx * hw, h * 0.3, -hd * 0.95, sx * (hw + 0.012), h * 0.36, hd * 0.95, p.acc, 0);
      B.box(sx * hw * 0.4, h * 0.3, hd, sx * hw * 0.7, h * 0.4, hd + 0.012, p.paper, 0);
      B.box(sx * hw * 0.4, h * 0.3, -hd - 0.012, sx * hw * 0.7, h * 0.4, -hd, RED, 0);
    }
    B.box(-hw * 0.7, h * 0.6, hd * 0.45, hw * 0.7, h * 0.9, hd * 0.45 + 0.02, GLASS, 0);
    B.box(-hw * 0.7, h * 0.6, -hd * 0.5 - 0.02, hw * 0.7, h * 0.9, -hd * 0.5, GLASS, 0);
    for (sx = -1; sx <= 1; sx += 2) for (sz = -1; sz <= 1; sz += 2) {
      var zc = sz * hd * 0.62;
      B.beam([sx * (hw - 0.04), wr, zc], [sx * (hw + 0.05), wr, zc], wr, wr, 8, p.gunmetal);
    }
  }

  def('car', function (c) { carParts(c.B, c.p, c.w, c.h, c.d, c.p.main); });

  def('carstack', function (c) {
    var p = c.p, hh = c.h / 3, i, cols = [p.main, p.sec, p.acc];
    for (i = 0; i < 3; i++) {
      var sub = new Builder();
      carParts(sub, p, c.w * (0.94 + c.rnd() * 0.06), hh * 0.95, c.d * 0.96, cols[i]);
      c.B.add(sub, { ry: (c.rnd() - 0.5) * 0.25, t: [(c.rnd() - 0.5) * 0.1, i * hh, (c.rnd() - 0.5) * 0.1] });
    }
  });

  def('tyre', function (c) {
    var p = c.p, w = c.w, h = c.h, d = c.d, r = d / 2, R = Math.max(0.05, Math.min(w, h) / 2 - r);
    c.B.torus(0, h / 2, 0, R, r, 12, 6, p.gunmetal, 'z');
    c.B.beam([0, h / 2, -d * 0.3], [0, h / 2, d * 0.3], R * 0.55, R * 0.55, 10, p.acc);
  });

  def('tyre_stack', function (c) {
    var p = c.p, w = c.w, h = c.h, n = 3, th = h / n, r = th / 2, R = Math.max(0.05, w / 2 - r), i;
    for (i = 0; i < n; i++) c.B.torus(0, r + i * th, 0, R, r, 12, 4, p.gunmetal, 'y');
    c.B.cyl(0, 0, 0, R * 0.5, R * 0.5, h, 10, p.acc);
  });

  // ---------------------------------------------------------------- stockpile and warehouse
  def('cratebox', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h * 0.9, hd, p.gnd, 0.03);
    bevelBox(c, -hw - 0.02, h * 0.9, -hd - 0.02, hw + 0.02, h, hd + 0.02, p.gndL, 0.02);
    band(c, hd, -hw, h * 0.1, hw, h * 0.14, p.gndD);
    band(c, hd, -hw, h * 0.6, hw, h * 0.64, p.gndD);
    slab(c, -hw * 0.5, h * 0.3, hd, hw * 0.5, h * 0.6, hd + 0.01, p.paper);
  });

  def('cart', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, bY = h * 0.42, sx, sz;
    c.B.loft(rectRing(hw * 0.82, hd * 0.9, bY), rectRing(hw, hd, h), p.main);
    ringBeams(c, hw, hd, h, 0.02, p.steel);
    ringBeams(c, hw * 0.92, hd * 0.92, bY + (h - bY) * 0.5, 0.02, p.acc);
    bevelBox(c, -hw * 0.85, bY - 0.04, -hd * 0.85, hw * 0.85, bY, hd * 0.85, p.gunmetal, 0.01);
    for (sx = -1; sx <= 1; sx += 2) for (sz = -1; sz <= 1; sz += 2) {
      c.B.cyl(sx * hw * 0.8, 0, sz * hd * 0.8, 0.05, 0.05, 0.1, 8, p.gunmetal);
      c.B.beam([sx * hw * 0.8, 0.1, sz * hd * 0.8], [sx * hw * 0.8, bY - 0.04, sz * hd * 0.8], 0.02, 0.02, 5, p.gunmetal);
    }
    c.B.beam([-hw * 0.5, h, -hd], [-hw * 0.5, h * 1.15, -hd - 0.1], 0.02, 0.02, 5, p.gunmetal);
    c.B.beam([hw * 0.5, h, -hd], [hw * 0.5, h * 1.15, -hd - 0.1], 0.02, 0.02, 5, p.gunmetal);
    c.B.beam([-hw * 0.5, h * 1.15, -hd - 0.1], [hw * 0.5, h * 1.15, -hd - 0.1], 0.025, 0.025, 5, p.gunmetal);
  });

  def('pallet', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i, z, x;
    for (i = 0; i < 5; i++) {
      z = -hd + (i + 0.5) * 2 * hd / 5;
      slab(c, -hw, h - 0.03, z - hd * 0.1, hw, h, z + hd * 0.1, p.gnd);
    }
    for (i = 0; i < 3; i++) {
      x = -hw + 0.1 + i * (2 * hw - 0.2) / 2;
      slab(c, x - 0.06, 0.03, -hd, x + 0.06, h - 0.03, hd, p.gndD);
    }
    for (i = 0; i < 3; i++) {
      z = -hd * 0.8 + i * hd * 0.8;
      slab(c, -hw, 0, z - hd * 0.1, hw, 0.03, z + hd * 0.1, p.gnd);
    }
  });

  def('shelf', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, lv = Math.max(2, Math.round(h / 0.9)), i, j, sx, sz;
    for (sx = -1; sx <= 1; sx += 2) for (sz = -1; sz <= 1; sz += 2) c.B.beam([sx * hw, 0, sz * hd], [sx * hw, h, sz * hd], 0.03, 0.03, 6, p.acc);
    var step = h / lv, cw = (2 * hw - 0.1) / 3, cols = [p.gnd, p.sec, p.acc];
    for (i = 0; i <= lv; i++) {
      if (i > 0) slab(c, -hw, i * step - 0.03, -hd, hw, i * step, hd, p.main);
    }
    for (i = 0; i < lv; i++) {
      for (j = 0; j < 3; j++) {
        var ch = (step - 0.1) * (0.6 + 0.4 * c.rnd()), x0 = -hw + 0.05 + j * cw + 0.02;
        bevelBox(c, x0, i * step, -hd * 0.7, x0 + cw - 0.04, i * step + ch, hd * 0.7, cols[(i + j) % cols.length], 0.02);
      }
    }
  });

  def('bale', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, t;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.gnd, 0.05);
    for (t = -hw * 0.6; t <= hw * 0.6 + 1e-6; t += hw * 0.6) {
      slab(c, t - 0.02, h, -hd, t + 0.02, h + 0.012, hd, p.gndD);
      slab(c, t - 0.02, 0, hd, t + 0.02, h, hd + 0.012, p.gndD);
    }
  });

  // ---------------------------------------------------------------- construction
  def('crane', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, lx = hw * 0.55, lz = hd * 0.55, k, i;
    var mastTop = h * 0.92, legs = [[-lx, -lz], [lx, -lz], [lx, lz], [-lx, lz]];
    legs.forEach(function (q) { c.B.beam([q[0], 0, q[1]], [q[0], mastTop, q[1]], 0.06, 0.04, 6, p.sec); });
    for (k = 1; k <= 4; k++) ringBeams(c, lx, lz, mastTop * k / 5, 0.03, p.sec);
    for (i = 0; i < 4; i++) {
      var a = legs[i], b = legs[(i + 1) % 4];
      for (k = 0; k < 4; k++) {
        c.B.beam([a[0], mastTop * k / 5, a[1]], [b[0], mastTop * (k + 1) / 5, b[1]], 0.02, 0.02, 4, p.sec);
      }
    }
    bevelBox(c, -lx * 0.9, mastTop - 0.1, -lz - 0.35, lx * 0.9, mastTop + 0.22, -lz + 0.35, p.acc, 0.04);
    var jibY = mastTop + 0.05, jibEnd = hw * 0.9;
    c.B.beam([-lx * 0.6, jibY, lz * 0.4], [jibEnd, jibY, lz * 0.4], 0.05, 0.05, 6, p.main);
    c.B.beam([-lx * 0.6, jibY, -lz * 0.4], [jibEnd, jibY, -lz * 0.4], 0.05, 0.05, 6, p.main);
    for (k = 0; k <= 6; k++) {
      var xr = -lx * 0.6 + (jibEnd + lx * 0.6) * k / 6;
      c.B.beam([xr, jibY, -lz * 0.4], [xr, jibY, lz * 0.4], 0.025, 0.025, 4, p.main);
    }
    c.B.beam([-lx * 0.6, jibY, 0], [-hw * 0.9, jibY, 0], 0.05, 0.05, 6, p.main);
    bevelBox(c, -hw * 0.95, jibY - 0.25, -lz * 0.5, -hw * 0.7, jibY - 0.02, lz * 0.5, p.gunmetal, 0.02);
    c.B.beam([jibEnd, jibY, 0], [jibEnd, h * 0.32, 0], 0.012, 0.012, 4, p.steel);
    c.B.torus(jibEnd, h * 0.3, 0, 0.1, 0.02, 8, 4, p.gunmetal, 'y');
  });

  def('girder', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, fl = Math.min(0.12, h * 0.12), wt = Math.min(0.03, hd * 0.5), i;
    bevelBox(c, -hw, 0, -hd, hw, fl, hd, p.main, 0.01);
    bevelBox(c, -hw, h - fl, -hd, hw, h, hd, p.main, 0.01);
    slab(c, -hw, fl, -wt, hw, h - fl, wt, p.main);
    for (i = 0; i < 4; i++) {
      var x = -hw + 2 * hw * (i + 0.5) / 4;
      slab(c, x - 0.05, h * 0.4, wt, x + 0.05, h * 0.6, wt + 0.01, p.gunmetal);
    }
    band(c, hd, -hw, h - fl, hw, h - fl + 0.02, p.acc);
  });

  def('mixer', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, R = Math.min(hw, h * 0.35), axleY = h * 0.55, chY = h * 0.25, sx, sz;
    var wr = Math.min(chY * 0.6, hd * 0.3);
    bevelBox(c, -hw * 0.9, chY - 0.08, -hd * 0.5, hw * 0.9, chY + 0.08, hd * 0.5, p.sec, 0.02);
    for (sx = -1; sx <= 1; sx += 2) for (sz = -1; sz <= 1; sz += 2) {
      c.B.beam([sx * hw * 0.75, wr, sz * hd * 0.45], [sx * hw * 0.95, wr, sz * hd * 0.45], wr, wr, 8, p.gunmetal);
    }
    c.B.beam([0, chY, -hd * 0.2], [0, axleY, -hd * 0.1], 0.05, 0.05, 6, p.gunmetal);
    var a = [0, axleY, -hd * 0.3], b = [0, axleY + R * 0.3, hd * 0.3];
    c.B.beam(a, b, R * 0.75, R, 12, p.main);
    var q0 = [0, a[1] + (b[1] - a[1]) * 0.44, a[2] + (b[2] - a[2]) * 0.44];
    var q1 = [0, a[1] + (b[1] - a[1]) * 0.52, a[2] + (b[2] - a[2]) * 0.52];
    var rb = R * (0.75 + 0.25 * 0.48) + 0.01;
    c.B.beam(q0, q1, rb, rb, 12, p.acc, { cap0: false, cap1: false });
  });

  // ---------------------------------------------------------------- bowling
  def('lane', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, gW = Math.min(0.12, hw * 0.12), k;
    slab(c, -hw, 0, -hd, -hw + gW, h * 0.7, hd, p.main);
    slab(c, hw - gW, 0, -hd, hw, h * 0.7, hd, p.main);
    slab(c, -hw + gW, 0, -hd, hw - gW, h, hd, p.gnd);
    slab(c, -hw + gW, h, hd - 0.2, hw - gW, h + 0.005, hd, p.ink);
    slab(c, -hw + gW, h, -hd + 0.2, hw - gW, h + 0.01, -hd + 0.22, p.paper);
    for (k = 0; k < 7; k++) {
      var x = -hw * 0.6 + hw * 1.2 * k / 6;
      slab(c, x - 0.02, h, -hd * 0.6 - 0.04, x + 0.02, h + 0.006, -hd * 0.6 + 0.04, p.sec);
    }
  });

  def('pinrack', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, base = Math.min(0.1, h * 0.1), r = 0.06, rr, i;
    slab(c, -hw, 0, -hd, hw, base, hd, p.gunmetal);
    var sx = Math.min(0.3, hw / 2.6), sz = Math.min(0.26, hd / 3.2);
    var pinH = Math.max(0.1, Math.min(0.38, (h - base) * 0.9));
    for (rr = 0; rr < 4; rr++) {
      for (i = 0; i <= rr; i++) {
        var x = (i - rr / 2) * sx, z = (rr - 1.5) * sz;
        c.B.beam([x, base, z], [x, base + pinH, z], r, r * 0.55, 6, p.paper, { cap0: false });
        c.B.beam([x, base + pinH * 0.7, z], [x, base + pinH * 0.78, z], r * 0.7 + 0.004, r * 0.66 + 0.004, 6, p.acc, { cap0: false, cap1: false });
      }
    }
  });

  def('ballreturn', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.sec, 0.03);
    for (i = 0; i < 3; i++) {
      var x = -hw * 0.5 + i * hw * 0.5;
      c.B.beam([x, h * 0.4, hd], [x, h * 0.4, hd + 0.01], 0.06, 0.06, 8, p.ink, { cap0: false });
    }
    bevelBox(c, -hw, h, -hd, hw, h + 0.05, hd, p.acc, 0.02);
  });

  // ---------------------------------------------------------------- rooftops, arcade
  def('acunit', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i;
    bevelBox(c, -hw, 0.1, -hd, hw, h, hd, p.main, 0.03);
    var fx = [-hw * 0.85, hw * 0.85], fz = [-hd * 0.85, hd * 0.85];
    fx.forEach(function (x) { fz.forEach(function (z) { slab(c, x - 0.05, 0, z - 0.05, x + 0.05, 0.1, z + 0.05, p.gunmetal); }); });
    for (i = 0; i < 5; i++) slab(c, -hw * 0.7, h * (0.25 + i * 0.12), hd, hw * 0.7, h * (0.25 + i * 0.12) + 0.04, hd + 0.012, p.mainD);
    c.B.torus(0, h + 0.01, 0, Math.max(0.05, Math.min(hw, hd) * 0.5), 0.025, 14, 4, p.gunmetal, 'y');
    c.B.cyl(0, h, 0, 0.05, 0.05, 0.03, 8, p.acc);
    bandX(c, hw, -hd * 0.8, h * 0.1, hd * 0.8, h * 0.14, p.acc);
  });

  def('plank', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd, hw, h, hd, p.gnd, 0.01);
    slab(c, -hw, h, -hd, -hw * 0.6, h + 0.008, hd, p.acc);
    slab(c, hw * 0.6, h, -hd, hw, h + 0.008, hd, p.acc);
    c.B.rivet([-hw * 0.3, h, 0], [0, 1, 0], 0.012, 0.01, p.steelD);
    c.B.rivet([hw * 0.3, h, 0], [0, 1, 0], 0.012, 0.01, p.steelD);
  });

  def('arcadecab', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    bevelBox(c, -hw, 0, -hd * 0.9, hw, h * 0.55, hd * 0.8, p.main, 0.03);
    bevelBox(c, -hw, h * 0.55, -hd, hw, h * 0.94, hd * 0.3, p.main, 0.03);
    bevelBox(c, -hw * 0.78, h * 0.6, hd * 0.3, hw * 0.78, h * 0.9, hd * 0.3 + 0.03, p.gunmetal, 0.01);
    slab(c, -hw * 0.7, h * 0.63, hd * 0.3 + 0.03, hw * 0.7, h * 0.87, hd * 0.3 + 0.045, p.sec);
    bevelBox(c, -hw * 0.95, h * 0.5, hd * 0.2, hw * 0.95, h * 0.56, hd * 0.8 + 0.12, p.acc, 0.02);
    bevelBox(c, -hw, h * 0.92, -hd, hw, h, hd * 0.3 + 0.02, p.acc, 0.03);
    slab(c, -hw * 0.8, h * 0.94, hd * 0.3 + 0.02, hw * 0.8, h * 0.97, hd * 0.3 + 0.03, p.paper);
    slab(c, -hw * 0.6, h * 0.2, hd * 0.8, hw * 0.6, h * 0.3, hd * 0.8 + 0.012, p.gunmetal);
    c.B.beam([0, h * 0.56, hd * 0.5], [0, h * 0.62, hd * 0.5 + 0.02], 0.015, 0.015, 5, p.gunmetal);
    c.B.ellipsoid(0, h * 0.63, hd * 0.5 + 0.02, 0.03, 0.03, 0.03, 4, 3, p.paper);
  });

  def('prize', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i, n = 6;
    bevelBox(c, -hw, 0, -hd, hw, h * 0.6, hd, p.sec, 0.02);
    bevelBox(c, -hw - 0.03, h * 0.6, -hd - 0.03, hw + 0.03, h * 0.66, hd + 0.03, p.paper, 0.02);
    bevelBox(c, -hw * 0.9, h * 0.78, hd, hw * 0.9, h * 0.95, hd + 0.03, p.acc, 0.02);
    var cols = [p.acc, p.main, p.mainL, p.teal, p.accL], r = Math.min(0.09, hw * 0.12);
    for (i = 0; i < n; i++) {
      var x = -hw * 0.8 + hw * 1.6 * i / (n - 1);
      c.B.ellipsoid(x, h * 0.66 + r, 0, r, r, r, 5, 3, cols[i % cols.length]);
    }
  });

  def('ballpit', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, wall = 0.12, n = 12, i;
    ringSlabs(c, hw, hd, 0, h, wall, p.main);
    slab(c, -hw + wall, 0, -hd + wall, hw - wall, 0.04, hd - wall, p.gndD);
    var cols = [p.acc, p.sec, p.mainL, p.paper, p.teal];
    for (i = 0; i < n; i++) {
      var r = 0.11 + c.rnd() * 0.04;
      var x = (c.rnd() * 2 - 1) * Math.max(0, hw - wall - r);
      var z = (c.rnd() * 2 - 1) * Math.max(0, hd - wall - r);
      var y = r + c.rnd() * h * 0.5;
      c.B.ellipsoid(x, y, z, r, r, r, 5, 3, cols[i % cols.length]);
    }
  });

  // ---------------------------------------------------------------- drain, junkyard, recycling
  def('pipe', function (c) {
    var p = c.p, hw = c.hw, h = c.h, r = Math.min(h, c.d) / 2, y = h / 2, x;
    c.B.beam([-hw, y, 0], [hw, y, 0], r, r, 12, p.main);
    for (x = -hw + 0.03; x <= hw - 0.03 + 1e-6; x += (2 * hw - 0.06) / 2) {
      c.B.beam([x - 0.03, y, 0], [x + 0.03, y, 0], r * 1.3, r * 1.3, 12, p.gunmetal);
    }
    c.B.beam([-0.05, y, 0], [0.05, y, 0], r * 1.02, r * 1.02, 12, p.acc, { cap0: false, cap1: false });
    [-hw * 0.6, hw * 0.6].forEach(function (bx) {
      c.B.beam([bx, y - r, 0], [bx, 0, 0], 0.03, 0.03, 6, p.gunmetal);
    });
  });

  def('grate', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, i, n, m;
    ringSlabs(c, hw, hd, 0, h, 0.05, p.gnd);
    n = Math.max(2, Math.round(c.w / 0.12));
    m = Math.max(2, Math.round(c.d / 0.12));
    for (i = 0; i < n; i++) {
      var x = -hw + 0.05 + (2 * hw - 0.1) * (i + 0.5) / n;
      slab(c, x - 0.012, 0, -hd + 0.05, x + 0.012, h, hd - 0.05, p.gunmetal);
    }
    for (i = 0; i < m; i++) {
      var z = -hd + 0.05 + (2 * hd - 0.1) * (i + 0.5) / m;
      slab(c, -hw + 0.05, 0, z - 0.012, hw - 0.05, h, z + 0.012, p.gunmetal);
    }
  });

  def('chutemouth', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, mouthY = h * 0.9;
    c.B.loft(rectRing(hw * 0.45, hd * 0.45, h * 0.3), rectRing(hw, hd, mouthY), p.acc);
    posts(c, [[-hw * 0.85, -hd * 0.85], [hw * 0.85, -hd * 0.85], [-hw * 0.85, hd * 0.85], [hw * 0.85, hd * 0.85]], h * 0.3, 0.05, p.gunmetal);
    ringSlabs(c, hw * 1.04, hd * 1.04, mouthY, mouthY + 0.08, 0.06, p.main);
    slab(c, -hw * 0.85, mouthY + 0.02, -hd * 0.85, hw * 0.85, mouthY + 0.03, hd * 0.85, p.ink);
  });

  def('dumpster', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, base = Math.min(0.14, h * 0.12), i;
    [[-hw * 0.8, -hd * 0.8], [hw * 0.8, -hd * 0.8], [-hw * 0.8, hd * 0.8], [hw * 0.8, hd * 0.8]].forEach(function (q) {
      c.B.cyl(q[0], 0, q[1], 0.07, 0.07, base, 8, p.gunmetal);
    });
    bevelBox(c, -hw, base, -hd, hw, h * 0.86, hd, p.main, 0.04);
    for (i = 0; i < 4; i++) {
      var x = -hw + (i + 0.5) * 2 * hw / 4;
      slab(c, x - 0.03, base, hd, x + 0.03, h * 0.86, hd + 0.03, p.mainD);
    }
    bevelBox(c, -hw - 0.02, h * 0.86, -hd - 0.02, hw + 0.02, h, hd + 0.02, p.sec, 0.03);
    band(c, hd + 0.03, -hw, h * 0.7, hw, h * 0.74, p.acc);
  });

  def('bin', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h;
    c.B.loft(rectRing(hw * 0.82, hd * 0.82, h * 0.08), rectRing(hw, hd, h * 0.88), p.main);
    bevelBox(c, -hw - 0.02, h * 0.86, -hd - 0.02, hw + 0.02, h * 0.94, hd + 0.02, p.sec, 0.02);
    c.B.cyl(-hw * 0.7, 0, -hd * 0.95, 0.05, 0.05, 0.1, 8, p.gunmetal);
    c.B.cyl(hw * 0.7, 0, -hd * 0.95, 0.05, 0.05, 0.1, 8, p.gunmetal);
    c.B.beam([-hw * 0.4, h * 0.96, -hd - 0.04], [hw * 0.4, h * 0.96, -hd - 0.04], 0.02, 0.02, 5, p.gunmetal);
    band(c, hd * 0.92, -hw * 0.8, h * 0.4, hw * 0.8, h * 0.45, p.acc);
  });

  def('conveyor', function (c) {
    var p = c.p, hw = c.hw, hd = c.hd, h = c.h, beltY = h * 0.75;
    [-hw * 0.9, hw * 0.9].forEach(function (x) {
      [-hd * 0.8, hd * 0.8].forEach(function (z) { c.B.beam([x, 0, z], [x, beltY - 0.05, z], 0.04, 0.04, 6, p.gnd); });
    });
    bevelBox(c, -hw, beltY - 0.16, -hd, hw, beltY - 0.02, -hd + 0.06, p.acc, 0.01);
    bevelBox(c, -hw, beltY - 0.16, hd - 0.06, hw, beltY - 0.02, hd, p.acc, 0.01);
    bevelBox(c, -hw, beltY - 0.1, -hd + 0.06, hw, beltY - 0.04, hd - 0.06, p.gunmetal, 0.005);
    c.B.beam([-hw - 0.01, beltY - 0.07, -hd + 0.06], [-hw - 0.01, beltY - 0.07, hd - 0.06], 0.05, 0.05, 8, p.steel);
    c.B.beam([hw + 0.01, beltY - 0.07, -hd + 0.06], [hw + 0.01, beltY - 0.07, hd - 0.06], 0.05, 0.05, 8, p.steel);
  });

  def('magnet', function (c) {
    var p = c.p, hw = c.hw, h = c.h, R = hw, plateH = Math.min(h * 0.12, 0.2);
    c.B.cyl(0, plateH, 0, R, R, h * 0.6, 12, p.acc);
    c.B.cyl(0, 0, 0, R * 0.96, R * 0.96, plateH, 12, p.gunmetal);
    c.B.cyl(0, plateH + h * 0.6, 0, R * 0.6, R * 0.6, h - plateH - h * 0.6, 12, p.gunmetal);
    c.B.cyl(0, plateH + h * 0.3, 0, R + 0.01, R + 0.01, 0.04, 12, p.sec);
    c.B.torus(0, h + 0.02, 0, 0.1, 0.02, 8, 4, p.steel, 'z');
  });

  // @@KINDS_END@@

  def('fallback', function (c) {
    c.B.box(-c.hw, 0, -c.hd, c.hw, c.h, c.hd, c.p.main, 0.03);
    c.B.box(-c.hw - 0.01, c.h * 0.5 - 0.05, c.hd, c.hw + 0.01, c.h * 0.5 + 0.05, c.hd + 0.012, c.p.acc, 0);
  });

  // ---------------------------------------------------------------- public API
  var cache = {};

  function num(v, dflt) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : dflt; }

  function piece(themeId, kind, size) {
    var s = size || {};
    var w = num(s.w, 1), h = num(s.h, 1), d = num(s.d, 1);
    w = Math.min(Math.max(w, 0.05), 40);
    h = Math.min(Math.max(h, 0.05), 40);
    d = Math.min(Math.max(d, 0.05), 40);
    var fn = (typeof kind === 'string' && KINDS[kind]) || KINDS.fallback;
    var kname = (typeof kind === 'string' && KINDS[kind]) ? kind : 'fallback';
    var key = [themeId, kname, w.toFixed(2), h.toFixed(2), d.toFixed(2)].join('|');
    if (cache[key]) return cache[key];
    var B = new Builder();
    var ctx = {
      B: B, theme: themeId, kind: kname, w: w, h: h, d: d, hw: w / 2, hd: d / 2,
      p: palette(themeId), outline: 0.015
    };
    ctx.rnd = rng(hashStr(key));
    fn(ctx);
    var geo = B.build({ outline: ctx.outline });
    geo.userData = { kind: kname, theme: themeId, size: { w: w, h: h, d: d }, tris: geo.userData.tris };
    cache[key] = geo;
    return geo;
  }

  function list() {
    return Object.keys(KINDS).filter(function (k) { return k !== 'fallback'; }).sort();
  }

  KITS.piece = piece;
  KITS.list = list;
  KITS.palette = palette;
  KITS.builder = {
    Builder: Builder,
    hexRGB: hexRGB,
    shade: shade,
    INK_RGB: INK_RGB,
    rng: rng,
    hashStr: hashStr,
    vec: { sub: sub, add3: add3, scl: scl, dot: dot, cross: cross, len: len, norm: norm }
  };

  if (typeof module === 'object' && module.exports) module.exports = KITS;
})(typeof window !== 'undefined' ? window : globalThis);
