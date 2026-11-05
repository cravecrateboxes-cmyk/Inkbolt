/*
 * INKBOLT GLB families (brief 4.2): fps-bots, fps-weapons, fps-bosses.
 * The single-file build embeds each GLB as base64 in window.INK_GLB[family];
 * the dev shell fetches Source/assets/fps-<family>.glb. Both paths end in
 * THREE.GLTFLoader.parse on an ArrayBuffer.
 *
 * INK.assets.glb
 *   load(names?) -> Promise          loads families (default: bots, weapons, bosses)
 *   family(name) -> Fam | null       once loaded
 *   Fam.node(name)                   Object3D from the GLB scene (by exact node name)
 *   Fam.geometry(node)               dequantised Float32 BufferGeometry in the node's pivot space
 *   Fam.clip(name)                   THREE.AnimationClip by action name (e.g. 'CRAWLER_Walk')
 *   Fam.material                     the family palette toon material (one per family)
 *   Fam.clone(rootName)              deep clone of a subtree, meshes re-materialled, for direct use
 *   sampleClip(clip, nodeNames, fps) -> { dur, fps, frames, data: { nodeName: Float32Array(frames*7) } }
 * Classic script. Needs THREE and THREE.GLTFLoader at call time.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.assets = NS.assets || {};

  var FILES = { bots: 'fps-bots.glb', weapons: 'fps-weapons.glb', bosses: 'fps-bosses.glb' };
  var fams = Object.create(null);
  var pending = Object.create(null);
  var BASE = root.INK_GLB_BASE || 'assets/';

  function b64ToBuffer(s) {
    var bin = root.atob(s);
    var n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }

  function divisor(attr) {
    if (!attr.normalized) return 1;
    var arr = attr.isInterleavedBufferAttribute ? attr.data.array : attr.array;
    if (arr instanceof Int8Array) return 127;
    if (arr instanceof Uint8Array) return 255;
    if (arr instanceof Int16Array) return 32767;
    if (arr instanceof Uint16Array) return 65535;
    return 1;
  }

  function floatAttr(attr, signed) {
    var n = attr.count, k = attr.itemSize, d = divisor(attr);
    var out = new Float32Array(n * k);
    var get = [attr.getX, attr.getY, attr.getZ, attr.getW];
    for (var i = 0; i < n; i++) {
      for (var c = 0; c < k; c++) {
        var v = get[c].call(attr, i) / d;
        if (signed && v < -1) v = -1;
        out[i * k + c] = v;
      }
    }
    return out;
  }

  function Fam(name, gltf) {
    var T = root.THREE;
    this.name = name;
    this.gltf = gltf;
    this.scene = gltf.scene;
    this.nodes = Object.create(null);
    this.clips = Object.create(null);
    this._geo = Object.create(null);
    var self = this, tex = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(function (o) {
      if (o.name && !self.nodes[o.name]) self.nodes[o.name] = o;
      if (o.isMesh && !tex && o.material && o.material.map) tex = o.material.map;
    });
    (gltf.animations || []).forEach(function (c) { self.clips[c.name] = c; });
    if (tex) {
      tex.encoding = T.LinearEncoding;   // palette hexes are used as-is, like the vertex-colour kit
      tex.magFilter = T.NearestFilter;
      tex.minFilter = T.NearestFilter;  // no mips: far mips would blend neighbouring cells
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
    }
    this.texture = tex;
    this.material = NS.assets.toon.paletteMaterial(tex, name);
  }

  Fam.prototype.node = function (name) { return this.nodes[name] || null; };
  Fam.prototype.clip = function (name) { return this.clips[name] || null; };

  // The mesh carrier of a part node: the quantiser puts each mesh on a "<node>_q" child
  // whose transform is the dequantisation box.
  Fam.prototype.meshOf = function (node) {
    if (!node) return null;
    if (node.isMesh) return node;
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.isMesh) return c;
      if (c.name === node.name + '_q') {
        for (var j = 0; j < c.children.length; j++) if (c.children[j].isMesh) return c.children[j];
      }
    }
    return null;
  };

  Fam.prototype.geometry = function (node) {
    var T = root.THREE;
    if (typeof node === 'string') node = this.node(node);
    var mesh = this.meshOf(node);
    if (!mesh) return null;
    var src = mesh.geometry;
    var key = src.uuid;
    if (this._geo[key]) return this._geo[key];
    // transform from the mesh up to the part node (the dequantisation box)
    var m = new T.Matrix4();
    var o = mesh;
    while (o && o !== node) {
      o.updateMatrix();
      m.premultiply(o.matrix);
      o = o.parent;
    }
    var g = new T.BufferGeometry();
    var pos = floatAttr(src.attributes.position, true);
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    if (src.attributes.normal) g.setAttribute('normal', new T.BufferAttribute(floatAttr(src.attributes.normal, true), 3));
    if (src.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(floatAttr(src.attributes.uv), 2));
    if (src.attributes.color) {
      g.setAttribute('color', new T.BufferAttribute(floatAttr(src.attributes.color), src.attributes.color.itemSize));
    }
    if (src.index) g.setIndex(new T.BufferAttribute(new Uint32Array(src.index.array), 1));
    g.applyMatrix4(m);
    var na = g.attributes.normal;
    if (na) {
      for (var i = 0; i < na.count; i++) {
        var x = na.getX(i), y = na.getY(i), z = na.getZ(i);
        var l = Math.sqrt(x * x + y * y + z * z) || 1;
        na.setXYZ(i, x / l, y / l, z / l);
      }
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
    g.name = node.name;
    this._geo[key] = g;
    return g;
  };

  // Palette RGB lookup (for baking a GLB part into plain vertex colours).
  Fam.prototype._palette = function () {
    if (this._pal !== undefined) return this._pal;
    this._pal = null;
    var img = this.texture && this.texture.image;
    if (!img || !root.document) return null;
    try {
      var c = root.document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      this._pal = { w: img.width, h: img.height, data: ctx.getImageData(0, 0, img.width, img.height).data };
    } catch (e) { this._pal = null; }
    return this._pal;
  };

  // Geometry with the palette cell and AO baked into RGB vertex colours (hull -> Ink),
  // for code paths that draw with the shared vertex-colour toon material.
  Fam.prototype.vcGeometry = function (node) {
    var T = root.THREE;
    var g = this.geometry(node);
    var pal = this._palette();
    if (!g || !pal || !g.attributes.uv) return null;
    var out = g.clone();
    var uv = g.attributes.uv, col = g.attributes.color, n = uv.count;
    var rgb = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      // glTF UVs: v = 0 at the top row of the image (flipY false)
      var x = Math.min(pal.w - 1, Math.max(0, Math.floor(uv.getX(i) * pal.w)));
      var y = Math.min(pal.h - 1, Math.max(0, Math.floor(uv.getY(i) * pal.h)));
      var o = (y * pal.w + x) * 4;
      var a = col ? col.getX(i) : 1, lit = col && col.itemSize === 4 ? col.getW(i) : 1;
      var k = lit > 0.5 ? a : 1;
      rgb[i * 3] = pal.data[o] / 255 * k;
      rgb[i * 3 + 1] = pal.data[o + 1] / 255 * k;
      rgb[i * 3 + 2] = pal.data[o + 2] / 255 * k;
    }
    out.setAttribute('color', new T.BufferAttribute(rgb, 3));
    out.deleteAttribute('uv');
    return out;
  };

  // A fresh Object3D subtree using float geometry and the palette material.
  Fam.prototype.clone = function (rootName) {
    var T = root.THREE, self = this;
    var src = this.node(rootName);
    if (!src) return null;
    function copy(n) {
      if (/_q$/.test(n.name)) return null;
      var o;
      var g = self.meshOf(n) && n.children.some(function (c) { return c.name === n.name + '_q'; }) ? self.geometry(n) : null;
      if (g) o = new T.Mesh(g, self.material);
      else o = new T.Object3D();
      o.name = n.name;
      o.position.copy(n.position);
      o.quaternion.copy(n.quaternion);
      o.scale.copy(n.scale);
      o.userData = Object.assign({}, n.userData);
      for (var i = 0; i < n.children.length; i++) {
        var c = copy(n.children[i]);
        if (c) o.add(c);
      }
      return o;
    }
    return copy(src);
  };

  // Clips -> per-node pos+quat frames at a fixed rate, for rigid-part instancing.
  function sampleClip(clip, nodes, fps) {
    var T = root.THREE;
    fps = fps || 30;
    var dur = Math.max(clip.duration, 1 / fps);
    var frames = Math.max(2, Math.round(dur * fps) + 1);
    var data = Object.create(null);
    var tracks = Object.create(null);
    clip.tracks.forEach(function (tr) {
      var dot = tr.name.lastIndexOf('.');
      var nn = tr.name.slice(0, dot), prop = tr.name.slice(dot + 1);
      (tracks[nn] = tracks[nn] || {})[prop] = tr;
    });
    Object.keys(nodes).forEach(function (name) {
      var rest = nodes[name];
      var tr = tracks[T.PropertyBinding.sanitizeNodeName(name)] || tracks[name];
      if (!tr) return;
      var arr = new Float32Array(frames * 7);
      var pi = tr.position ? tr.position.createInterpolant(new Float32Array(3)) : null;
      var qi = tr.quaternion ? tr.quaternion.createInterpolant(new Float32Array(4)) : null;
      for (var f = 0; f < frames; f++) {
        var t = Math.min(dur, f / fps);
        var p = pi ? pi.evaluate(t) : [rest.position.x, rest.position.y, rest.position.z];
        var q = qi ? qi.evaluate(t) : [rest.quaternion.x, rest.quaternion.y, rest.quaternion.z, rest.quaternion.w];
        arr[f * 7] = p[0]; arr[f * 7 + 1] = p[1]; arr[f * 7 + 2] = p[2];
        var l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1;
        arr[f * 7 + 3] = q[0] / l; arr[f * 7 + 4] = q[1] / l; arr[f * 7 + 5] = q[2] / l; arr[f * 7 + 6] = q[3] / l;
      }
      data[name] = arr;
    });
    return { dur: dur, fps: fps, frames: frames, data: data };
  }

  function parse(name, buf) {
    return new Promise(function (resolve, reject) {
      var L = new root.THREE.GLTFLoader();
      if (root.MeshoptDecoder && L.setMeshoptDecoder) L.setMeshoptDecoder(root.MeshoptDecoder);
      L.parse(buf, '', function (g) { resolve(g); }, function (e) { reject(e); });
    });
  }

  function loadOne(name) {
    if (fams[name] !== undefined) return Promise.resolve(fams[name]);
    if (pending[name]) return pending[name];
    var T = root.THREE;
    if (!T || !T.GLTFLoader) { fams[name] = null; return Promise.resolve(null); }
    var emb = root.INK_GLB && root.INK_GLB[name];
    var src;
    if (emb) src = Promise.resolve(b64ToBuffer(emb));
    else if (root.fetch && root.location && /^https?:/.test(root.location.protocol)) {
      src = root.fetch(BASE + FILES[name]).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      });
    } else src = Promise.reject(new Error('no embedded data'));
    pending[name] = src.then(function (buf) { return parse(name, buf); }).then(function (g) {
      fams[name] = new Fam(name, g);
      return fams[name];
    }).catch(function (e) {
      if (root.console) console.warn('glb: ' + name + ' not loaded (' + (e && e.message ? e.message : e) + '), using procedural models');
      fams[name] = null;
      return null;
    });
    return pending[name];
  }

  function load(names) {
    names = names || ['bots', 'weapons', 'bosses'];
    return Promise.all(names.map(loadOne));
  }

  NS.assets.glb = {
    FILES: FILES,
    load: load,
    family: function (name) { return fams[name] || null; },
    sampleClip: sampleClip
  };

  if (typeof module === 'object' && module.exports) module.exports = NS.assets.glb;
})(typeof window !== 'undefined' ? window : globalThis);
