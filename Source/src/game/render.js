/* INKBOLT — renderer, scenes, sky, quality tiers (integrator-owned) */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.game = NS.game || {};
  var THREE = root.THREE;

  var TIERS = {
    high:    { dpr: 2.0, shadows: true,  decals: 256, particles: 1.00, fogEnd: 120, botCap: 40 },
    medium:  { dpr: 1.5, shadows: false, decals: 160, particles: 0.70, fogEnd: 100, botCap: 32 },
    low:     { dpr: 1.0, shadows: false, decals: 96,  particles: 0.50, fogEnd: 80,  botCap: 24 },
    potato:  { dpr: 0.85, shadows: false, decals: 64, particles: 0.35, fogEnd: 60,  botCap: 20 }
  };

  function Render(canvas) {
    this.canvas = canvas;
    var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.innerWidth < 900);
    this.defaultTier = isMobile ? 'medium' : 'high';
    this.tierName = this.defaultTier;
    this.tier = TIERS[this.tierName];
    this.guardOk = false;
    this._frameTimes = [];
    this._lowFor = 0;
    this._highFor = 0;
    this._lastStep = 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.setClearColor(0x8ed2ff, 1);
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;

    this.camera = new THREE.PerspectiveCamera(85, 1, 0.08, 500);
    this.camera.rotation.order = 'YXZ';

    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(58, 1, 0.01, 12);

    var sun = new THREE.DirectionalLight(0xfff6e8, 0.62);
    sun.position.set(-28, 46, -18);
    sun.castShadow = false;
    this.sun = sun;
    this.scene.add(sun);

    var hemi = new THREE.HemisphereLight(0xcfeeff, 0xffd9a8, 0.46);
    this.hemi = hemi;
    this.scene.add(hemi);

    var amb = new THREE.AmbientLight(0xffffff, 0.06);
    this.amb = amb;
    this.scene.add(amb);

    var vmSun = new THREE.DirectionalLight(0xfff6e8, 0.55);
    vmSun.position.set(-4, 6, 4);
    this.vmScene.add(vmSun);
    this.vmScene.add(new THREE.HemisphereLight(0xdff2ff, 0xffd9a8, 0.42));
    this.vmScene.add(new THREE.AmbientLight(0xffffff, 0.05));

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.skyGroup = new THREE.Group();
    this.scene.add(this.skyGroup);
    this._buildSky();
    this._buildClouds();

    this.fogColor = new THREE.Color(0xffe9c9);
    this.scene.fog = new THREE.Fog(this.fogColor.getHex(), 45, this.tier.fogEnd);

    this.applyTier(this.tierName);
    this.resize();
    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', this._onResize);
  }

  Render.prototype._buildSky = function () {
    var geo = new THREE.SphereGeometry(320, 32, 16);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var horizon = new THREE.Color(0xfff1d6);
    var zenith = new THREE.Color(0x8ed2ff);
    var c = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / 320;
      var t = Math.max(0, Math.min(1, (y + 0.08) * 1.15));
      t = t * t * (3 - 2 * t);
      c.copy(horizon).lerp(zenith, t);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    var sky = new THREE.Mesh(geo, mat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.sky = sky;
    this.skyGroup.add(sky);
  };

  Render.prototype._buildClouds = function () {
    // Flat comic clouds: a cluster of soft blobs, pure paper white with an ink silhouette.
    // Built here (not from the kit) so the baked outline hull never shows through.
    var parts = [];
    var base = new THREE.SphereGeometry(1, 12, 8);
    [[0, 0, 0, 1.6], [1.35, 0.06, 0.15, 1.15], [-1.25, 0.02, 0.1, 1.05],
     [0.55, 0.45, 0.25, 1.0], [-0.6, 0.38, -0.15, 0.9]].forEach(function (p) {
      var g = base.clone();
      g.scale(p[3], p[3] * 0.62, p[3] * 0.9);
      g.translate(p[0], p[1], p[2]);
      parts.push(g);
    });
    var cloudGeom = (THREE.BufferGeometryUtils && THREE.BufferGeometryUtils.mergeBufferGeometries(parts, false)) || parts[0];
    var mat = new THREE.MeshBasicMaterial({ color: 0xfffdf7, fog: false });
    var inkMat = new THREE.MeshBasicMaterial({ color: 0x15121c, fog: false, side: THREE.BackSide });
    this.clouds = [];
    this.cloudMesh = new THREE.InstancedMesh(cloudGeom, mat, 12);
    this.cloudInk = new THREE.InstancedMesh(cloudGeom, inkMat, 12);
    this.cloudMesh.frustumCulled = false;
    this.cloudInk.frustumCulled = false;
    this.cloudInk.renderOrder = -6;
    this.cloudMesh.renderOrder = -5;
    this.cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cloudInk.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.skyGroup.add(this.cloudInk);
    this.skyGroup.add(this.cloudMesh);
    this.cloudGroup = new THREE.Group();
    this._cloudM = new THREE.Matrix4();
    this._cloudP = new THREE.Vector3();
    this._cloudQ = new THREE.Quaternion();
    this._cloudS = new THREE.Vector3();
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2 + 0.3;
      var r = 110 + (i % 3) * 24;
      this.clouds.push({ a: a, r: r, y: 28 + (i % 5) * 7, s: 5 + (i % 4) * 2.2, speed: 0.5 + (i % 4) * 0.22 });
    }
    this._placeClouds();
  };

  Render.prototype._placeClouds = function () {
    if (!this.cloudMesh) return;
    var m = this._cloudM, p = this._cloudP, q = this._cloudQ, s = this._cloudS;
    for (var i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i];
      p.set(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -c.a + Math.PI / 2);
      s.setScalar(c.s);
      m.compose(p, q, s);
      this.cloudMesh.setMatrixAt(i, m);
      s.setScalar(c.s * 1.055);
      m.compose(p, q, s);
      this.cloudInk.setMatrixAt(i, m);
    }
    this.cloudMesh.count = this.clouds.length;
    this.cloudInk.count = this.clouds.length;
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.cloudInk.instanceMatrix.needsUpdate = true;
  };

  Render.prototype.applyTier = function (name) {
    if (!TIERS[name]) name = 'medium';
    this.tierName = name;
    this.tier = TIERS[name];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.tier.dpr));
    if (this.scene.fog) this.scene.fog.far = this.tier.fogEnd;
    if (NS.game.FX && NS.game.instance) NS.game.instance.fx && NS.game.instance.fx.setTier && NS.game.instance.fx.setTier(this.tier);
    this.resize();
  };

  Render.prototype.setFog = function (hexColor) {
    this.fogColor.setHex(hexColor);
    this.scene.fog.color.setHex(hexColor);
    this.renderer.setClearColor(hexColor, 1);
  };

  Render.prototype.setSky = function (horizonHex, zenithHex) {
    var pos = this.sky.geometry.attributes.position;
    var colors = this.sky.geometry.attributes.color;
    var horizon = new THREE.Color(horizonHex);
    var zenith = new THREE.Color(zenithHex);
    var c = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / 320;
      var t = Math.max(0, Math.min(1, (y + 0.08) * 1.15));
      t = t * t * (3 - 2 * t);
      c.copy(horizon).lerp(zenith, t);
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
  };

  Render.prototype.resize = function () {
    var w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h;
    this.vmCamera.updateProjectionMatrix();
  };

  Render.prototype.setFov = function (fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  };

  // Frame-time guard per brief 4.7 (at most one step per level)
  Render.prototype.guard = function (dt) {
    if (!this.guardOk) return;
    var ms = dt * 1000;
    if (ms > 200) return;
    this._frameTimes.push(ms);
    if (this._frameTimes.length > 120) this._frameTimes.shift();
    if (this._frameTimes.length < 60) return;
    var avg = 0;
    for (var i = 0; i < this._frameTimes.length; i++) avg += this._frameTimes[i];
    avg /= this._frameTimes.length;
    var order = ['high', 'medium', 'low', 'potato'];
    var idx = order.indexOf(this.tierName);
    if (avg > 18.5) {
      this._lowFor += dt;
      this._highFor = 0;
      if (this._lowFor > 3 && idx < 3 && this._lastStep < 1) {
        this.applyTier(order[idx + 1]);
        this._lowFor = 0;
        this._lastStep++;
      }
    } else if (avg < 12) {
      this._highFor += dt;
      this._lowFor = 0;
      if (this._highFor > 10 && idx > 0 && this._lastStep < 1) {
        this.applyTier(order[idx - 1]);
        this._highFor = 0;
        this._lastStep++;
      }
    } else {
      this._lowFor = 0;
      this._highFor = 0;
    }
  };

  Render.prototype.update = function (dt) {
    if (this.clouds) {
      for (var i = 0; i < this.clouds.length; i++) {
        var c = this.clouds[i];
        c.a += (c.speed * dt) / c.r;
      }
      this._placeClouds();
    }
    if (this.sky) this.sky.position.set(this.camera.position.x, 0, this.camera.position.z);
    if (this.cloudInk) this.cloudInk.position.set(this.camera.position.x * 0.25, 0, this.camera.position.z * 0.25);
    if (this.cloudMesh) this.cloudMesh.position.set(this.camera.position.x * 0.25, 0, this.camera.position.z * 0.25);
    this.guard(dt);
  };

  Render.prototype.render = function () {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.vmScene.children.length) {
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCamera);
    }
  };

  Render.prototype.dispose = function () {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
  };

  Render.TIERS = TIERS;
  NS.game.Render = Render;
})(typeof window !== 'undefined' ? window : globalThis);
