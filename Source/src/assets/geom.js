/*
 * INKBOLT art (art-a): procedural chunky geometry.
 * Every generator returns a non-indexed BufferGeometry with position, normal and
 * color attributes. The ink outline is an inverted hull baked into the SAME
 * geometry, so one material and one draw call cover each piece.
 * Classic script. Attaches to window.INK.assets.geom. Uses global THREE when building.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};

  var INK_HEX = '#15121C';
  var DEFAULT_HULL = 0.02;   // world props: 1.5 to 3 cm
  var TAU = Math.PI * 2;

  function TH() { return root.THREE; }

  function rgb(c) {
    if (c == null) return [1, 1, 1];
    if (Array.isArray(c)) return c;
    var n = typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16);
    if (isNaN(n)) return [1, 1, 1];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  var INK = rgb(INK_HEX);

  function nrm(x, y, z) { var l = Math.sqrt(x * x + y * y + z * z) || 1; return [x / l, y / l, z / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function perp(t) {
    var ax = Math.abs(t[0]), ay = Math.abs(t[1]), az = Math.abs(t[2]);
    var o = ax < ay ? (ax < az ? [1, 0, 0] : [0, 0, 1]) : (ay < az ? [0, 1, 0] : [0, 0, 1]);
    return nrm(...cross(t, o));
  }

  var AXIS_ROT = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] };

  function xf(p, r, s) {
    var t = TH();
    var q = new t.Quaternion().setFromEuler(new t.Euler((r && r[0]) || 0, (r && r[1]) || 0, (r && r[2]) || 0));
    return new t.Matrix4().compose(new t.Vector3(p[0], p[1], p[2]), q,
      new t.Vector3(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1));
  }

  // Matrix that maps +Y onto dir and moves the origin to p.
  function alignMat(p, dir) {
    var t = TH();
    var q = new t.Quaternion().setFromUnitVectors(new t.Vector3(0, 1, 0), new t.Vector3(dir[0], dir[1], dir[2]).normalize());
    return new t.Matrix4().compose(new t.Vector3(p[0], p[1], p[2]), q, new t.Vector3(1, 1, 1));
  }

  // ---------------------------------------------------------------- Builder
  function Builder() { this.P = []; this.N = []; this.C = []; }

  Builder.prototype.triCount = function () { return this.P.length / 9; };

  // Raw push, no orientation fix. na/nb/nc are optional per-vertex normals.
  Builder.prototype.push = function (a, b, c, col, na, nb, nc) {
    var P = this.P, N = this.N, C = this.C;
    P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    if (na) {
      N.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    } else {
      var n = nrm.apply(null, cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
      N.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
    }
    C.push(col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2]);
    return this;
  };

  // Triangle with degenerate skip and outward orientation.
  // Orientation reference: smooth normals if given, else the point 'inside'.
  Builder.prototype.tri = function (a, b, c, col, inside, na, nb, nc) {
    var fn = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    if (dot(fn, fn) < 1e-24) return this;
    var ref = null;
    if (na) ref = [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]];
    else if (inside) ref = [(a[0] + b[0] + c[0]) / 3 - inside[0], (a[1] + b[1] + c[1]) / 3 - inside[1], (a[2] + b[2] + c[2]) / 3 - inside[2]];
    if (ref && dot(fn, ref) < 0) {
      var t = b; b = c; c = t;
      if (na) { t = nb; nb = nc; nc = t; }
    }
    return this.push(a, b, c, col, na, nb, nc);
  };

  Builder.prototype.quad = function (a, b, c, d, col, inside, na, nb, nc, nd) {
    this.tri(a, b, c, col, inside, na, nb, nc);
    return this.tri(a, c, d, col, inside, na, nc, nd);
  };

  // Rounded box centred at (cx,cy,cz). bevel is a chamfer radius; seg 1 or 2 segments per bevel arc.
  Builder.prototype.addBox = function (cx, cy, cz, w, h, d, color, bevel, seg) {
    var col = rgb(color), H = [w / 2, h / 2, d / 2];
    var b = Math.max(0, Math.min(bevel || 0, Math.min(H[0], H[1], H[2]) * 0.9));
    var A = [H[0] - b, H[1] - b, H[2] - b], r = b * Math.SQRT1_2, O = [cx, cy, cz];
    var E = [[b, 0, 0], [0, b, 0], [0, 0, b]];
    var two = (seg || 1) >= 2;
    function pt(s, v) { return [cx + s[0] * (A[0] + v[0]), cy + s[1] * (A[1] + v[1]), cz + s[2] * (A[2] + v[2])]; }
    function mid(p, q) { var v = [0, 0, 0]; v[p] = r; v[q] = r; return v; }
    var octs = two
      ? [[E[0], mid(0, 1), mid(0, 2)], [E[1], mid(0, 1), mid(1, 2)], [E[2], mid(0, 2), mid(1, 2)], [mid(0, 1), mid(1, 2), mid(0, 2)]]
      : [[E[0], E[1], E[2]]];
    var ORD = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    var i, j, k, p, q, o, si, sp, sq, a, sA, sB, s;
    // six big faces
    for (i = 0; i < 3; i++) {
      j = (i + 1) % 3; k = (i + 2) % 3;
      for (si = -1; si <= 1; si += 2) {
        var Q = [];
        for (o = 0; o < 4; o++) {
          s = [0, 0, 0]; s[i] = si; s[j] = ORD[o][0]; s[k] = ORD[o][1];
          Q.push(pt(s, E[i]));
        }
        this.quad(Q[0], Q[1], Q[2], Q[3], col, O);
      }
    }
    // twelve bevel strips
    for (p = 0; p < 3; p++) for (q = p + 1; q < 3; q++) {
      k = 3 - p - q;
      var arc = two ? [E[p], mid(p, q), E[q]] : [E[p], E[q]];
      for (sp = -1; sp <= 1; sp += 2) for (sq = -1; sq <= 1; sq += 2) {
        for (a = 0; a + 1 < arc.length; a++) {
          sA = [0, 0, 0]; sA[p] = sp; sA[q] = sq; sA[k] = -1;
          sB = [0, 0, 0]; sB[p] = sp; sB[q] = sq; sB[k] = 1;
          this.quad(pt(sA, arc[a]), pt(sB, arc[a]), pt(sB, arc[a + 1]), pt(sA, arc[a + 1]), col, O);
        }
      }
    }
    // eight corners
    for (var sx = -1; sx <= 1; sx += 2) for (var sy = -1; sy <= 1; sy += 2) for (var sz = -1; sz <= 1; sz += 2) {
      s = [sx, sy, sz];
      for (o = 0; o < octs.length; o++) {
        this.tri(pt(s, octs[o][0]), pt(s, octs[o][1]), pt(s, octs[o][2]), col, O);
      }
    }
    return this;
  };

  Builder.prototype.addBoxR = function (cx, cy, cz, w, h, d, color, bevel, seg, rot) {
    var tmp = new Builder().addBox(0, 0, 0, w, h, d, color, bevel, seg);
    return this.addBuilder(tmp, xf([cx, cy, cz], rot));
  };

  // Cylinder or cone along Y, centred at (cx,cy,cz). rTop at +Y end, rBot at -Y end.
  // opts: smooth (default true), phase (radians), caps (default true).
  Builder.prototype.addCyl = function (cx, cy, cz, rTop, rBot, h, seg, color, opts) {
    opts = opts || {};
    var col = rgb(color), n = Math.max(3, seg | 0), smooth = opts.smooth !== false;
    var ph = opts.phase || 0, hy = h / 2, slope = (rTop - rBot) / (h || 1);
    var O = [cx, cy, cz], caps = opts.caps !== false;
    for (var j = 0; j < n; j++) {
      var a0 = ph + TAU * j / n, a1 = ph + TAU * (j + 1) / n;
      var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      var B0 = [cx + rBot * c0, cy - hy, cz + rBot * s0], B1 = [cx + rBot * c1, cy - hy, cz + rBot * s1];
      var T0 = [cx + rTop * c0, cy + hy, cz + rTop * s0], T1 = [cx + rTop * c1, cy + hy, cz + rTop * s1];
      if (smooth) {
        var n0 = nrm(c0, -slope, s0), n1 = nrm(c1, -slope, s1);
        this.quad(B0, B1, T1, T0, col, null, n0, n1, n1, n0);
      } else {
        this.quad(B0, B1, T1, T0, col, O);
      }
      if (caps && rTop > 0) this.tri([cx, cy + hy, cz], T0, T1, col, O);
      if (caps && rBot > 0) this.tri([cx, cy - hy, cz], B1, B0, col, O);
    }
    return this;
  };

  // Cylinder whose axis is 'x', 'y' or 'z'. rTop is the + end of that axis.
  Builder.prototype.addAxCyl = function (axis, cx, cy, cz, rTop, rBot, h, seg, color, opts) {
    var tmp = new Builder().addCyl(0, 0, 0, rTop, rBot, h, seg, color, opts);
    return this.addBuilder(tmp, xf([cx, cy, cz], AXIS_ROT[axis]));
  };

  // Surface of revolution about Y. profile: [[r,y],...] from the bottom, outer wall going up.
  // colors: optional per-segment hex list (profile.length - 1 items).
  Builder.prototype.addLathe = function (cx, cy, cz, profile, seg, color, opts) {
    opts = opts || {};
    var n = Math.max(3, seg | 0), smooth = opts.smooth !== false, ph = opts.phase || 0;
    var segCols = opts.colors || null, minY = Infinity, maxY = -Infinity, i, j;
    for (i = 0; i < profile.length; i++) { minY = Math.min(minY, profile[i][1]); maxY = Math.max(maxY, profile[i][1]); }
    var O = [cx, cy + (minY + maxY) / 2, cz];
    for (i = 0; i < profile.length - 1; i++) {
      var p0 = profile[i], p1 = profile[i + 1];
      var dr = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.sqrt(dr * dr + dy * dy);
      if (L < 1e-9) continue;
      var nr = dy / L, ny = -dr / L;
      var col = rgb(segCols ? segCols[i] : color);
      for (j = 0; j < n; j++) {
        var a0 = ph + TAU * j / n, a1 = ph + TAU * (j + 1) / n;
        var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        var v00 = [cx + p0[0] * c0, cy + p0[1], cz + p0[0] * s0];
        var v01 = [cx + p0[0] * c1, cy + p0[1], cz + p0[0] * s1];
        var v10 = [cx + p1[0] * c0, cy + p1[1], cz + p1[0] * s0];
        var v11 = [cx + p1[0] * c1, cy + p1[1], cz + p1[0] * s1];
        if (smooth) {
          var na = [nr * c0, ny, nr * s0], nb = [nr * c1, ny, nr * s1];
          this.quad(v00, v10, v11, v01, col, null, na, na, nb, nb);
        } else {
          this.quad(v00, v10, v11, v01, col, O);
        }
      }
    }
    return this;
  };

  // Tube swept along a polyline with a parallel-transport frame.
  Builder.prototype.addTube = function (pts, radius, sides, color, opts) {
    opts = opts || {};
    var col = rgb(color), n = pts.length, m = Math.max(3, sides | 0);
    if (n < 2) return this;
    var i, j, T = [], Nn = [], Bb = [], dirs = [];
    for (i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      T.push(nrm(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    var prev = perp(T[0]);
    for (i = 0; i < n; i++) {
      var ni = prev;
      var d = dot(prev, T[i]);
      ni = nrm(prev[0] - T[i][0] * d, prev[1] - T[i][1] * d, prev[2] - T[i][2] * d);
      Nn.push(ni); prev = ni;
      Bb.push(cross(T[i], ni));
    }
    for (i = 0; i < n; i++) {
      var rad = Array.isArray(radius) ? radius[i] : radius, row = [];
      for (j = 0; j < m; j++) {
        var ph = TAU * j / m, cs = Math.cos(ph), sn = Math.sin(ph);
        var dv = [cs * Nn[i][0] + sn * Bb[i][0], cs * Nn[i][1] + sn * Bb[i][1], cs * Nn[i][2] + sn * Bb[i][2]];
        row.push({ p: [pts[i][0] + rad * dv[0], pts[i][1] + rad * dv[1], pts[i][2] + rad * dv[2]], n: dv });
      }
      dirs.push(row);
    }
    for (i = 0; i < n - 1; i++) for (j = 0; j < m; j++) {
      var j1 = (j + 1) % m;
      var A = dirs[i][j], Bq = dirs[i + 1][j], Cq = dirs[i + 1][j1], Dq = dirs[i][j1];
      this.quad(A.p, Bq.p, Cq.p, Dq.p, col, null, A.n, Bq.n, Cq.n, Dq.n);
    }
    if (opts.caps !== false) {
      for (j = 0; j < m; j++) {
        var j2 = (j + 1) % m;
        var s0 = [pts[0][0] + T[0][0], pts[0][1] + T[0][1], pts[0][2] + T[0][2]];
        this.tri(pts[0], dirs[0][j2].p, dirs[0][j].p, col, s0);
        var e = n - 1;
        var s1 = [pts[e][0] - T[e][0], pts[e][1] - T[e][1], pts[e][2] - T[e][2]];
        this.tri(pts[e], dirs[e][j].p, dirs[e][j2].p, col, s1);
      }
    }
    return this;
  };

  // Cylinder between two points.
  Builder.prototype.addStick = function (p0, p1, r, seg, color, opts) {
    var d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], L = Math.sqrt(dot(d, d));
    if (L < 1e-9) return this;
    var dir = [d[0] / L, d[1] / L, d[2] / L], mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
    var tmp = new Builder().addCyl(0, 0, 0, r, r, L, seg, color, opts);
    return this.addBuilder(tmp, alignMat(mid, dir));
  };

  // Places another builder, optionally transformed by a Matrix4.
  Builder.prototype.addBuilder = function (o, m4) {
    var i, P = o.P, N = o.N, C = o.C;
    var k;
    if (!m4) {
      for (k = 0; k < P.length; k++) this.P.push(P[k]);
      for (k = 0; k < N.length; k++) this.N.push(N[k]);
      for (k = 0; k < C.length; k++) this.C.push(C[k]);
      return this;
    }
    var e = m4.elements, M3 = new (TH().Matrix3)();
    var nm = M3.getNormalMatrix(m4).elements;
    for (i = 0; i < P.length; i += 3) {
      var x = P[i], y = P[i + 1], z = P[i + 2];
      this.P.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
    for (i = 0; i < N.length; i += 3) {
      var nx = N[i], ny = N[i + 1], nz = N[i + 2];
      var r = nrm(nm[0] * nx + nm[3] * ny + nm[6] * nz, nm[1] * nx + nm[4] * ny + nm[7] * nz, nm[2] * nx + nm[5] * ny + nm[8] * nz);
      this.N.push(r[0], r[1], r[2]);
    }
    for (k = 0; k < C.length; k++) this.C.push(C[k]);
    return this;
  };

  // Appends any BufferGeometry (indexed or not), optionally transformed or recoloured.
  Builder.prototype.addGeometry = function (g, m4, colour) {
    var pa = g.attributes.position, na = g.attributes.normal, ca = g.attributes.color, ix = g.index;
    var nv = ix ? ix.count : pa.count, tmp = new Builder(), i, c = colour ? rgb(colour) : null;
    for (i = 0; i < nv; i++) {
      var vi = ix ? ix.getX(i) : i;
      tmp.P.push(pa.getX(vi), pa.getY(vi), pa.getZ(vi));
      if (na) tmp.N.push(na.getX(vi), na.getY(vi), na.getZ(vi)); else tmp.N.push(0, 1, 0);
      if (c) tmp.C.push(c[0], c[1], c[2]);
      else if (ca) tmp.C.push(ca.getX(vi), ca.getY(vi), ca.getZ(vi));
      else tmp.C.push(1, 1, 1);
    }
    return this.addBuilder(tmp, m4 || null);
  };

  // Recolours triangles: fn(cx,cy,cz,nx,ny,nz) returns a colour or null.
  Builder.prototype.paint = function (fn) {
    var P = this.P, C = this.C, t;
    for (t = 0; t < P.length; t += 9) {
      var cx = (P[t] + P[t + 3] + P[t + 6]) / 3, cy = (P[t + 1] + P[t + 4] + P[t + 7]) / 3, cz = (P[t + 2] + P[t + 5] + P[t + 8]) / 3;
      var n = nrm(...cross([P[t + 3] - P[t], P[t + 4] - P[t + 1], P[t + 5] - P[t + 2]], [P[t + 6] - P[t], P[t + 7] - P[t + 1], P[t + 8] - P[t + 2]]));
      var c = fn(cx, cy, cz, n[0], n[1], n[2]);
      if (c) {
        var cc = rgb(c);
        for (var v = 0; v < 3; v++) { C[t + v * 3] = cc[0]; C[t + v * 3 + 1] = cc[1]; C[t + v * 3 + 2] = cc[2]; }
      }
    }
    return this;
  };

  // Ink inverted hull. Each unique position gets a smooth normal (position hash),
  // is pushed out by thickness along it (mitred against adjacent faces), and the
  // shell gets reversed winding and ink colour. The original triangles stay as they are.
  Builder.prototype.hulled = function (t, ink) {
    var P = this.P, nV = P.length / 3, nT = nV / 3, IK = ink ? rgb(ink) : INK;
    var map = Object.create(null), U = [], idx = new Uint32Array(nV), v, u;
    for (v = 0; v < nV; v++) {
      var x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2];
      var key = Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4);
      u = map[key];
      if (u === undefined) { u = U.length; map[key] = u; U.push({ x: x, y: y, z: z, sx: 0, sy: 0, sz: 0, fn: [] }); }
      idx[v] = u;
    }
    var k;
    for (k = 0; k < nT; k++) {
      var A = U[idx[3 * k]], Bv = U[idx[3 * k + 1]], Cv = U[idx[3 * k + 2]];
      var fn = cross([Bv.x - A.x, Bv.y - A.y, Bv.z - A.z], [Cv.x - A.x, Cv.y - A.y, Cv.z - A.z]);
      var len = Math.sqrt(dot(fn, fn));
      if (len < 1e-12) continue;
      var nn = [fn[0] / len, fn[1] / len, fn[2] / len];
      [A, Bv, Cv].forEach(function (q) {
        q.sx += nn[0] * len; q.sy += nn[1] * len; q.sz += nn[2] * len;
        var seen = false;
        for (var f = 0; f < q.fn.length; f++) if (dot(q.fn[f], nn) > 0.9995) { seen = true; break; }
        if (!seen) q.fn.push(nn);
      });
    }
    var out = new Builder();
    out.P = P.slice(); out.N = this.N.slice(); out.C = this.C.slice();
    for (u = 0; u < U.length; u++) {
      var q = U[u], L = Math.sqrt(q.sx * q.sx + q.sy * q.sy + q.sz * q.sz), s;
      if (L > 1e-9) s = [q.sx / L, q.sy / L, q.sz / L];
      else s = q.fn.length ? q.fn[0] : [0, 1, 0];
      var md = 1;
      for (var f2 = 0; f2 < q.fn.length; f2++) md = Math.min(md, dot(s, q.fn[f2]));
      md = Math.max(md, 0.45);
      var off = t / md;
      q.ox = q.x + s[0] * off; q.oy = q.y + s[1] * off; q.oz = q.z + s[2] * off;
      q.nx = s[0]; q.ny = s[1]; q.nz = s[2];
    }
    for (k = 0; k < nT; k++) {
      var a = U[idx[3 * k]], b = U[idx[3 * k + 1]], c = U[idx[3 * k + 2]];
      // reversed winding: a, c, b
      out.push([a.ox, a.oy, a.oz], [c.ox, c.oy, c.oz], [b.ox, b.oy, b.oz], IK,
        [a.nx, a.ny, a.nz], [c.nx, c.ny, c.nz], [b.nx, b.ny, b.nz]);
    }
    return out;
  };

  Builder.prototype.toGeometry = function () {
    var T = TH(), g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.C, 3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  };

  function fromGeometry(g) { return new Builder().addGeometry(g); }

  function finish(B, opts) {
    var h = (opts && opts.hull !== undefined) ? opts.hull : DEFAULT_HULL;
    return (h ? B.hulled(h) : B).toGeometry();
  }

  // ------------------------------------------------------------ public API
  function boxGeom(w, h, d, color, bevel, opts) {
    var B = new Builder().addBox(0, 0, 0, w, h, d, color, bevel || 0, (opts && opts.seg) || 1);
    return finish(B, opts);
  }

  function cylGeom(rTop, rBottom, h, segments, color, opts) {
    var B = new Builder().addCyl(0, 0, 0, rTop, rBottom, h, segments, color, opts);
    return finish(B, opts);
  }

  function latheGeom(profile, segments, color, opts) {
    var B = new Builder().addLathe(0, 0, 0, profile, segments, color, opts);
    return finish(B, opts);
  }

  function tubeGeom(points, radius, sides, color, opts) {
    var B = new Builder().addTube(points, radius, sides, color, opts);
    return finish(B, opts);
  }

  function merge(geoms) {
    var B = new Builder();
    geoms.forEach(function (g) { B.addGeometry(g); });
    return B.toGeometry();
  }

  function hull(geom, thickness, ink) {
    return fromGeometry(geom).hulled(thickness == null ? DEFAULT_HULL : thickness, ink).toGeometry();
  }

  function colorize(geom, color) {
    var c = rgb(color), ca = geom.attributes.color, i;
    if (!ca) return geom;
    for (i = 0; i < ca.count; i++) ca.setXYZ(i, c[0], c[1], c[2]);
    ca.needsUpdate = true;
    return geom;
  }

  // Flat per-face colour. colors may be one colour or an array cycled per triangle.
  function paintFaces(geom, colors) {
    var B = fromGeometry(geom), list = Array.isArray(colors) ? colors : [colors];
    var i = 0;
    B.paint(function () { return list[(i++) % list.length]; });
    return B.toGeometry();
  }

  function paintWhere(geom, fn) {
    return fromGeometry(geom).paint(fn).toGeometry();
  }

  function place(geom, m4) { geom.applyMatrix4(m4); return geom; }

  function helixPoints(a, b, radius, turns, perTurn) {
    var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.sqrt(dot(d, d));
    var ax = [d[0] / L, d[1] / L, d[2] / L], u = perp(ax), v = cross(ax, u), out = [];
    var steps = Math.max(2, Math.round(turns * perTurn));
    for (var k = 0; k <= steps; k++) {
      var t = k / steps, ang = TAU * turns * t;
      var cs = Math.cos(ang) * radius, sn = Math.sin(ang) * radius;
      out.push([a[0] + d[0] * t + u[0] * cs + v[0] * sn, a[1] + d[1] * t + u[1] * cs + v[1] * sn, a[2] + d[2] * t + u[2] * cs + v[2] * sn]);
    }
    return out;
  }

  NS.assets.geom = {
    Builder: Builder,
    rgb: rgb,
    xf: xf,
    alignMat: alignMat,
    fromGeometry: fromGeometry,
    boxGeom: boxGeom,
    cylGeom: cylGeom,
    latheGeom: latheGeom,
    tubeGeom: tubeGeom,
    helixPoints: helixPoints,
    merge: merge,
    hull: hull,
    colorize: colorize,
    paintFaces: paintFaces,
    paintWhere: paintWhere,
    place: place,
    DEFAULT_HULL: DEFAULT_HULL,
    INK: INK_HEX
  };

  if (typeof module === 'object' && module.exports) module.exports = NS.assets.geom;
})(typeof window !== 'undefined' ? window : globalThis);
