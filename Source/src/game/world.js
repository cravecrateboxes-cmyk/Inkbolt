/* INKBOLT — world collision + raycasting (integrator-owned) */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var CELL = 4;
  var EPS = 1e-4;

  function World() {
    this.boxes = [];
    this._grid = null;
    this._gridDirty = true;
    this._scratch = { dist: 0, normal: null, point: null, box: null };
  }

  World.prototype.clear = function () {
    this.boxes.length = 0;
    this._grid = null;
    this._gridDirty = true;
  };

  // addBox(minX, minZ, maxX, maxZ, topY, bottomY, tag)
  World.prototype.addBox = function (minX, minZ, maxX, maxZ, topY, bottomY, tag) {
    if (maxX < minX) { var t = minX; minX = maxX; maxX = t; }
    if (maxZ < minZ) { var u = minZ; minZ = maxZ; maxZ = u; }
    bottomY = bottomY || 0;
    topY = topY === undefined ? 3 : topY;
    if (topY < bottomY) { var v = bottomY; bottomY = topY; topY = v; }
    var b = {
      minX: minX, maxX: maxX, minY: bottomY, maxY: topY,
      minZ: minZ, maxZ: maxZ, tag: tag || 'wall'
    };
    this.boxes.push(b);
    this._gridDirty = true;
    return b;
  };

  World.prototype.addBoxObj = function (o) {
    return this.addBox(o.minX, o.minZ, o.maxX, o.maxZ, o.maxY, o.minY, o.tag);
  };

  World.prototype._buildGrid = function () {
    var g = {};
    for (var i = 0; i < this.boxes.length; i++) {
      var b = this.boxes[i];
      var x0 = Math.floor(b.minX / CELL), x1 = Math.floor(b.maxX / CELL);
      var z0 = Math.floor(b.minZ / CELL), z1 = Math.floor(b.maxZ / CELL);
      for (var x = x0; x <= x1; x++) {
        for (var z = z0; z <= z1; z++) {
          var k = x + ':' + z;
          (g[k] || (g[k] = [])).push(i);
        }
      }
    }
    this._grid = g;
    this._gridDirty = false;
  };

  World.prototype._query = function (minX, minZ, maxX, maxZ) {
    if (this._gridDirty || !this._grid) this._buildGrid();
    var out = [], seen = {};
    var x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    var z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (var x = x0; x <= x1; x++) {
      for (var z = z0; z <= z1; z++) {
        var arr = this._grid[x + ':' + z];
        if (!arr) continue;
        for (var i = 0; i < arr.length; i++) {
          var idx = arr[i];
          if (seen[idx]) continue;
          seen[idx] = 1;
          out.push(this.boxes[idx]);
        }
      }
    }
    return out;
  };

  World.prototype._overlapXZ = function (b, x, z, r) {
    var cx = x < b.minX ? b.minX : (x > b.maxX ? b.maxX : x);
    var cz = z < b.minZ ? b.minZ : (z > b.maxZ ? b.maxZ : z);
    var dx = x - cx, dz = z - cz;
    return (dx * dx + dz * dz) < r * r;
  };

  World.prototype._overlapY = function (b, feet, height) {
    return feet < b.maxY - EPS && feet + height > b.minY + EPS;
  };

  // Push a circle out of every overlapping box on the XZ plane.
  // Returns true if anything moved.
  World.prototype.solveCircle = function (pos, radius) {
    var moved = false;
    var list = this._query(pos.x - radius - 0.1, pos.z - radius - 0.1, pos.x + radius + 0.1, pos.z + radius + 0.1);
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (!this._overlapY(b, pos.y + 0.02, 1.69)) continue;
      var cx = pos.x < b.minX ? b.minX : (pos.x > b.maxX ? b.maxX : pos.x);
      var cz = pos.z < b.minZ ? b.minZ : (pos.z > b.maxZ ? b.maxZ : pos.z);
      var dx = pos.x - cx, dz = pos.z - cz;
      var d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-8) {
        var d = Math.sqrt(d2);
        var push = radius - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
        moved = true;
      } else {
        // centre inside the box: push out along the smallest axis
        var pxl = pos.x - b.minX, pxr = b.maxX - pos.x;
        var pzl = pos.z - b.minZ, pzr = b.maxZ - pos.z;
        var m = Math.min(pxl, pxr, pzl, pzr);
        if (m === pxl) pos.x = b.minX - radius;
        else if (m === pxr) pos.x = b.maxX + radius;
        else if (m === pzl) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
        moved = true;
      }
    }
    return moved;
  };

  // Highest walkable top under (x,z) that is not above fromY + eps.
  World.prototype.groundAt = function (x, z, fromY) {
    var best = 0;
    var list = this._query(x - 0.01, z - 0.01, x + 0.01, z + 0.01);
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.maxY > fromY + 0.02) continue;
      if (b.minY > fromY) continue;
      if (x > b.minX - EPS && x < b.maxX + EPS && z > b.minZ - EPS && z < b.maxZ + EPS) {
        if (b.maxY > best) best = b.maxY;
      }
    }
    return best;
  };

  // Resolve a vertical capsule after a movement step. Mutates pos, returns grounded.
  // delta is the desired movement for this frame.
  World.prototype.solveCapsule = function (pos, radius, height, stepUp, delta) {
    var dx = delta ? delta.x : 0, dz = delta ? delta.z : 0, dy = delta ? delta.y : 0;
    var grounded = false;
    var sx = pos.x, sy = pos.y, sz = pos.z;

    // --- horizontal, substepped so fast movement cannot tunnel ---
    var dist = Math.sqrt(dx * dx + dz * dz);
    var steps = Math.max(1, Math.ceil(dist / 0.25));
    var sdx = dx / steps, sdz = dz / steps;
    for (var s = 0; s < steps; s++) {
      pos.x += sdx; pos.z += sdz;
      var list = this._query(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius);
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (!this._overlapY(b, pos.y + 0.02, height - 0.02)) continue;
        var cx = pos.x < b.minX ? b.minX : (pos.x > b.maxX ? b.maxX : pos.x);
        var cz = pos.z < b.minZ ? b.minZ : (pos.z > b.maxZ ? b.maxZ : pos.z);
        var ddx = pos.x - cx, ddz = pos.z - cz;
        var d2 = ddx * ddx + ddz * ddz;
        if (d2 >= radius * radius) continue;
        // step up onto low obstacles (crates, kerbs, stairs)
        var stepTop = b.maxY;
        if (stepTop - pos.y <= stepUp + EPS && stepTop - pos.y > -EPS) {
          var headroom = this._headroom(pos.x, pos.z, radius, stepTop, stepTop + height);
          if (headroom) { pos.y = stepTop; continue; }
        }
        if (d2 > 1e-8) {
          var d = Math.sqrt(d2);
          pos.x += (ddx / d) * (radius - d);
          pos.z += (ddz / d) * (radius - d);
        } else {
          var pxl = pos.x - b.minX, pxr = b.maxX - pos.x;
          var pzl = pos.z - b.minZ, pzr = b.maxZ - pos.z;
          var m = Math.min(pxl, pxr, pzl, pzr);
          if (m === pxl) pos.x = b.minX - radius - EPS;
          else if (m === pxr) pos.x = b.maxX + radius + EPS;
          else if (m === pzl) pos.z = b.minZ - radius - EPS;
          else pos.z = b.maxZ + radius + EPS;
        }
      }
    }

    // --- vertical ---
    pos.y += dy;
    var floor = this.groundAt(pos.x, pos.z, pos.y + (dy > 0 ? 0 : 0.06));
    if (pos.y <= floor + EPS) {
      pos.y = floor;
      grounded = true;
    }
    // ceiling
    if (dy > 0) {
      var head = this._ceiling(pos.x, pos.z, radius, pos.y, pos.y + height);
      if (head !== null && pos.y + height > head) pos.y = head - height;
    }

    // safety: if we ended up embedded in something (spawn/teleport), push out
    this.solveCircle(pos, radius - 0.01);

    if (grounded) {
      // keep feet exactly on the surface even after the XZ resolve
      var f2 = this.groundAt(pos.x, pos.z, pos.y + 0.06);
      if (f2 > pos.y - 0.4 && f2 <= pos.y + 0.05) pos.y = f2;
    }
    return grounded;
  };

  World.prototype._headroom = function (x, z, radius, feet, headY) {
    var list = this._query(x - radius, z - radius, x + radius, z + radius);
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (!this._overlapXZ(b, x, z, radius - 0.02)) continue;
      if (b.minY < headY - EPS && b.maxY > feet + EPS) return false;
    }
    return true;
  };

  World.prototype._ceiling = function (x, z, radius, feet, headY) {
    var best = null;
    var list = this._query(x - radius, z - radius, x + radius, z + radius);
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (!this._overlapXZ(b, x, z, radius - 0.02)) continue;
      if (b.minY >= feet - EPS && b.minY <= headY + EPS) {
        if (best === null || b.minY < best) best = b.minY;
      }
    }
    return best;
  };

  // Ray vs every AABB; returns nearest hit within maxDist.
  World.prototype.raycast = function (origin, dir, maxDist) {
    var best = maxDist === undefined ? 1000 : maxDist;
    var hit = null;
    var ox = origin.x, oy = origin.y, oz = origin.z;
    var dx = dir.x, dy = dir.y, dz = dir.z;
    var list = this.boxes;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var t0 = 0, t1 = best;
      var nAxis = -1, nSign = 0;
      var inv, tA, tB, tmp, ax;
      // X
      if (Math.abs(dx) < 1e-9) { if (ox < b.minX || ox > b.maxX) continue; }
      else {
        inv = 1 / dx; tA = (b.minX - ox) * inv; tB = (b.maxX - ox) * inv;
        if (tA > tB) { tmp = tA; tA = tB; tB = tmp; }
        if (tA > t0) { t0 = tA; nAxis = 0; nSign = dx > 0 ? -1 : 1; }
        if (tB < t1) t1 = tB;
        if (t0 > t1) continue;
      }
      // Y
      if (Math.abs(dy) < 1e-9) { if (oy < b.minY || oy > b.maxY) continue; }
      else {
        inv = 1 / dy; tA = (b.minY - oy) * inv; tB = (b.maxY - oy) * inv;
        if (tA > tB) { tmp = tA; tA = tB; tB = tmp; }
        if (tA > t0) { t0 = tA; nAxis = 1; nSign = dy > 0 ? -1 : 1; }
        if (tB < t1) t1 = tB;
        if (t0 > t1) continue;
      }
      // Z
      if (Math.abs(dz) < 1e-9) { if (oz < b.minZ || oz > b.maxZ) continue; }
      else {
        inv = 1 / dz; tA = (b.minZ - oz) * inv; tB = (b.maxZ - oz) * inv;
        if (tA > tB) { tmp = tA; tA = tB; tB = tmp; }
        if (tA > t0) { t0 = tA; nAxis = 2; nSign = dz > 0 ? -1 : 1; }
        if (tB < t1) t1 = tB;
        if (t0 > t1) continue;
      }
      if (t0 < 0) t0 = 0;
      if (t0 < best && t0 <= t1) {
        best = t0;
        hit = hit || { dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), box: null };
        hit.dist = t0;
        hit.point.set(ox + dx * t0, oy + dy * t0, oz + dz * t0);
        hit.normal.set(0, 0, 0);
        if (nAxis === 0) hit.normal.x = nSign;
        else if (nAxis === 1) hit.normal.y = nSign;
        else hit.normal.z = nSign;
        if (nAxis < 0) hit.normal.y = 1;
        hit.box = b;
      }
    }
    return hit;
  };

  // Ray vs AABB inflated by a sphere radius (for projectiles).
  World.prototype.raycastSphere = function (origin, dir, radius, maxDist) {
    var best = maxDist === undefined ? 1000 : maxDist;
    var hit = null;
    var ox = origin.x, oy = origin.y, oz = origin.z;
    var dx = dir.x, dy = dir.y, dz = dir.z;
    var list = this.boxes;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var minX = b.minX - radius, maxX = b.maxX + radius;
      var minY = b.minY - radius, maxY = b.maxY + radius;
      var minZ = b.minZ - radius, maxZ = b.maxZ + radius;
      var t0 = 0, t1 = best, nAxis = -1, nSign = 0;
      var inv, tA, tB, tmp;
      if (Math.abs(dx) < 1e-9) { if (ox < minX || ox > maxX) continue; }
      else {
        inv = 1 / dx; tA = (minX - ox) * inv; tB = (maxX - ox) * inv;
        if (tA > tB) { tmp = tA; tA = tB; tB = tmp; }
        if (tA > t0) { t0 = tA; nAxis = 0; nSign = dx > 0 ? -1 : 1; }
        if (tB < t1) t1 = tB;
        if (t0 > t1) continue;
      }
      if (Math.abs(dy) < 1e-9) { if (oy < minY || oy > maxY) continue; }
      else {
        inv = 1 / dy; tA = (minY - oy) * inv; tB = (maxY - oy) * inv;
        if (tA > tB) { tmp = tA; tA = tB; tB = tmp; }
        if (tA > t0) { t0 = tA; nAxis = 1; nSign = dy > 0 ? -1 : 1; }
        if (tB < t1) t1 = tB;
        if (t0 > t1) continue;
      }
      if (Math.abs(dz) < 1e-9) { if (oz < minZ || oz > maxZ) continue; }
      else {
        inv = 1 / dz; tA = (minZ - oz) * inv; tB = (maxZ - oz) * inv;
        if (tA > tB) { tmp = tA; tA = tB; tB = tmp; }
        if (tA > t0) { t0 = tA; nAxis = 2; nSign = dz > 0 ? -1 : 1; }
        if (tB < t1) t1 = tB;
        if (t0 > t1) continue;
      }
      if (t0 < 0) t0 = 0;
      if (t0 < best) {
        best = t0;
        if (!hit) hit = { dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), box: null };
        hit.dist = t0;
        hit.point.set(ox + dx * t0, oy + dy * t0, oz + dz * t0);
        hit.normal.set(0, 0, 0);
        if (nAxis === 0) hit.normal.x = nSign;
        else if (nAxis === 1) hit.normal.y = nSign;
        else hit.normal.z = nSign;
        if (nAxis < 0) hit.normal.y = 1;
        hit.box = b;
      }
    }
    return hit;
  };

  World.prototype.boxesNear = function (x, z, r) {
    return this._query(x - r, z - r, x + r, z + r);
  };

  NS.game.World = World;
})(typeof window !== 'undefined' ? window : globalThis);
