/* INKBOLT — HUD (DOM only). Contract 6.11. Load order: hud.js, then menus.js.
 *
 * Reads game state once per frame through update(dt):
 *   player.health / maxHealth / yaw / pos
 *   weapons.mag / reserve / reloading / spread / current / slotInfo() / grenades / grenade / cook
 *   zones.current (0-based) / zoneCount / alive
 *   game.gems, game.stats (elapsed seconds, or startedAt on game.time), game.flash, game.camera.fov
 *   game.menus.isOpen (any overlay hides the whole HUD)
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.ui = NS.ui || {};
  var DOC = root.document;

  // ---------- shared icons: inline SVG, 64 x 64, fill / stroke currentColor ----------
  function svg(body, cls) {
    return '<svg class="ik-ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  var WEAPON_SVG = {
    pistol: '<path d="M6 20h40v10H28v6h-8v-6H6z"/><path d="M32 36h8l-1 14h-9z"/>',
    smg: '<path d="M4 20h40v10H34v4h-6v-4H4z"/><path d="M28 34h6l3 14h-6z"/><path d="M44 22h16v8H44z"/>',
    rifle: '<rect x="2" y="26" width="46" height="7"/><path d="M48 23h14v13H48z"/><path d="M22 33h5l2 10h-5z"/><rect x="8" y="20" width="12" height="4"/>',
    sniper: '<rect x="2" y="30" width="58" height="4"/><rect x="14" y="20" width="18" height="8" rx="4"/><path d="M48 26h14v12H48z"/><path d="M28 34h4l1 8h-4z"/>',
    rocket: '<rect x="4" y="25" width="44" height="14" rx="7"/><path d="M48 20l12 8-12 8z"/><path d="M14 39l-6 10h6l4-6z"/>',
    melee: '<path d="M52 4l8 8-30 30-6 2-2-2 2-6z"/><rect x="14" y="40" width="20" height="5" transform="rotate(-45 24 42)"/>',
    frag: '<circle cx="32" cy="38" r="18"/><path d="M26 16h12v6H26z"/><path d="M40 10l10-6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
    flash: '<path d="M32 2l5 16 14-8-7 15 17 4-15 7 8 14-16-6-5 15-5-15-16 6 8-14-15-7 17-4-7-15 14 8z"/>'
  };

  var ROBOT_SVG = {
    crawler: '<rect x="20" y="8" width="24" height="32" rx="5"/><path d="M24 40l-9 16M30 40l-3 18M34 40l3 18M40 40l9 16" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
    gunner: '<path d="M16 14h32l-4 42H20z"/><rect x="44" y="20" width="18" height="6"/>',
    bomber: '<path d="M26 4h12v10l8 9v29a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6V23l8-9z"/><circle cx="24" cy="58" r="4"/><circle cx="40" cy="58" r="4"/>',
    tosser: '<rect x="18" y="14" width="28" height="26" rx="4"/><rect x="22" y="6" width="20" height="8"/><rect x="8" y="42" width="48" height="14" rx="7"/>',
    shieldbot: '<path d="M20 22h24l-4 30H24z"/><path d="M2 12h18v22L11 44 2 34z"/>',
    drone: '<rect x="22" y="22" width="20" height="26" rx="3"/><rect x="4" y="16" width="56" height="5"/><rect x="10" y="10" width="8" height="6"/><rect x="46" y="10" width="8" height="6"/>',
    bruiser: '<rect x="8" y="16" width="48" height="28"/><rect x="6" y="11" width="52" height="6"/><rect x="14" y="44" width="9" height="12"/><rect x="41" y="44" width="9" height="12"/>',
    hive: '<rect x="16" y="20" width="32" height="32" rx="3"/><rect x="12" y="14" width="40" height="7"/><circle cx="22" cy="10" r="5"/><circle cx="40" cy="8" r="4"/>'
  };

  var BOSS_SVG = {
    skimmer: '<circle cx="32" cy="28" r="14"/><path d="M32 42c-8 6-12 9-18 12M46 38c6 4 8 8 12 12" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><rect x="4" y="52" width="16" height="7"/><rect x="44" y="52" width="16" height="7"/>',
    tank: '<rect x="6" y="28" width="52" height="20" rx="3"/><rect x="12" y="10" width="6" height="18"/><rect x="29" y="6" width="6" height="22"/><rect x="46" y="10" width="6" height="18"/><rect x="4" y="48" width="56" height="9" rx="4"/>',
    colossus: '<rect x="12" y="14" width="40" height="26"/><path d="M4 16h8v20H4zM52 16h8v20h-8z"/><circle cx="18" cy="52" r="7"/><circle cx="46" cy="52" r="7"/>',
    compactor: '<rect x="12" y="26" width="40" height="26"/><path d="M48 26L60 6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><rect x="54" y="2" width="9" height="9"/><rect x="16" y="52" width="8" height="8"/><rect x="40" y="52" width="8" height="8"/>'
  };

  var GEM_SVG = '<path d="M32 6l22 24-22 28L10 30z"/><path d="M10 30h44" fill="none" stroke="#15121C" stroke-width="3"/>';
  var LOCK_SVG = '<rect x="14" y="28" width="36" height="28"/><path d="M22 28V18a10 10 0 0 1 20 0v10" fill="none" stroke="currentColor" stroke-width="6"/>';
  var CHECK_SVG = '<path d="M10 33l14 14 30-32" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="square"/>';

  var Icons = {
    weapon: function (cls) { return svg(WEAPON_SVG[cls] || WEAPON_SVG.pistol); },
    grenade: function (id) { return svg(id === 'flash' ? WEAPON_SVG.flash : WEAPON_SVG.frag); },
    gem: function (type) { return svg(GEM_SVG, 'ik-gem ik-gem-' + (type || 'chip')); },
    robot: function (id) { return svg(ROBOT_SVG[id] || ROBOT_SVG.crawler, 'ik-sil'); },
    boss: function (id) { return svg(BOSS_SVG[id] || BOSS_SVG.skimmer, 'ik-sil'); },
    lock: function () { return svg(LOCK_SVG, 'ik-lock'); },
    check: function () { return svg(CHECK_SVG, 'ik-check'); }
  };
  NS.ui.Icons = Icons;

  // ---------- small helpers ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function el(tag, cls, html) {
    var n = DOC.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function fmtInt(n) {
    return String(Math.max(0, Math.floor(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return h > 0 ? h + ':' + p(m) + ':' + p(s) : p(m) + ':' + p(s);
  }
  function wrapAngle(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }
  function weaponById(id) {
    var list = (NS.data && NS.data.WEAPONS) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function weaponCls(id) {
    if (id === 'frag' || id === 'flash' || id === 'grenade') return 'grenade';
    var w = weaponById(id);
    return w ? w.cls : 'pistol';
  }

  // Viewport classes on <html>: ik-portrait / ik-landscape / ik-touch. Shared by HUD and menus.
  function env() {
    var html = DOC.documentElement;
    var W = root.innerWidth || 0, H = root.innerHeight || 0;
    html.classList.toggle('ik-portrait', H >= W);
    html.classList.toggle('ik-landscape', H < W);
    var coarse = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
    var touch = coarse || (root.navigator && root.navigator.maxTouchPoints > 1 && W < 900);
    html.classList.toggle('ik-touch', !!touch);
    html.style.setProperty('--ik-vh', (H * 0.01) + 'px');
  }
  NS.ui.env = env;
  NS.ui.isTouch = function () { return DOC.documentElement.classList.contains('ik-touch'); };
  NS.ui.util = { clamp: clamp, fmtInt: fmtInt, fmtClock: fmtClock, weaponCls: weaponCls, weaponById: weaponById };

  var ARC_SVG = '<svg class="ik-arc" viewBox="0 0 260 260" aria-hidden="true">' +
    '<circle class="ik-arc-o" cx="130" cy="130" r="120"/><circle class="ik-arc-r" cx="130" cy="130" r="120"/></svg>';

  var HUD_HTML = [
    '<div class="ik-score ik-plate"><div class="pf ik-score-in">',
      '<div class="ik-zone"><span class="ik-cap"><span class="ik-zl">Zone</span><span class="ik-zs">Z</span></span><span class="ik-disp ik-num ik-zone-v">1/1</span></div>',
      '<div class="ik-timer ik-disp ik-num">00:00</div>',
      '<div class="ik-left"><span class="ik-disp ik-num ik-left-n">0</span> <span class="ik-cap">left</span></div>',
    '</div></div>',
    '<div class="ik-pips"></div>',
    '<div class="ik-feed" aria-hidden="true"></div>',
    '<div class="ik-gems ik-plate"><div class="pf">', Icons.gem('chip'), '<span class="ik-disp ik-num ik-gem-n">0</span></div></div>',
    '<div class="ik-health ik-plate"><div class="pf">',
      '<span class="ik-disp ik-num ik-hnum">100</span>',
      '<div class="ik-hbar"><div class="ik-hfill"></div></div>',
    '</div></div>',
    '<div class="ik-ammo-wrap">',
      '<div class="ik-gren ik-plate"><div class="pf">',
        '<span class="ik-g on" data-g="frag"><span class="ik-gi">', Icons.grenade('frag'),
          '<svg class="ik-cook" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/></svg></span>',
          '<span class="ik-disp ik-num ik-g-n">0</span></span>',
        '<span class="ik-g" data-g="flash"><span class="ik-gi">', Icons.grenade('flash'),
          '<svg class="ik-cook" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/></svg></span>',
          '<span class="ik-disp ik-num ik-g-n">0</span></span>',
      '</div></div>',
      '<div class="ik-ammo ik-plate ik-plate--blue"><div class="pf">',
        '<div class="ik-wname"></div>',
        '<div class="ik-mrow"><span class="ik-disp ik-num ik-mag">0</span><span class="ik-res ik-num">/ 0</span></div>',
      '</div></div>',
    '</div>',
    '<div class="ik-slots"></div>',
    '<div class="ik-xhair">',
      '<i class="ik-tick t-u"></i><i class="ik-tick t-d"></i><i class="ik-tick t-l"></i><i class="ik-tick t-r"></i>',
      '<div class="ik-hit"><i class="ik-x xa"></i><i class="ik-x xb"></i></div>',
    '</div>',
    '<div class="ik-arcs"></div>',
    '<div class="ik-elim ik-plate ik-plate--red" hidden><div class="pf">',
      '<div class="ik-elim-k ik-txt">Eliminated by</div>',
      '<div class="ik-elim-name ik-disp">Robot</div>',
      '<div class="ik-elim-sil"></div>',
      '<div class="ik-elim-t ik-disp ik-num">Back in 3</div>',
      '<div class="ik-elim-r ik-txt">Retries left 0</div>',
    '</div></div>',
    '<div class="ik-flash"></div>',
    '<div class="ik-toast ik-plate" hidden><div class="pf ik-txt"></div></div>'
  ].join('');

  // ---------- HUD ----------
  function HUD(game) {
    this.game = game;
    this.root = null;
    this.forced = false;
    this.feed = [];
    this.arcs = [];
    this.slotEls = [];
    this.pipEls = [];
    this.pipN = -1;
    this.slotSig = null;
    this.hitLeft = 0;
    this.elimLeft = 0;
    this.elimOn = false;
    this.elimRobot = null;
    this.toastLeft = 0;
    this.gid = 'frag';
    this.gap = 4;
    this._gapSet = -1;
    this.lastGems = null;
    this._c = {};
  }

  HUD.prototype._ch = function (k, v) {
    if (this._c[k] === v) return false;
    this._c[k] = v;
    return true;
  };

  HUD.prototype.mount = function () {
    if (this.root) return this;
    env();
    if (!NS.ui._envBound) {
      NS.ui._envBound = true;
      root.addEventListener('resize', env);
      root.addEventListener('orientationchange', env);
    }
    var r = el('div', 'ik-hud', HUD_HTML);
    r.hidden = true;
    DOC.body.appendChild(r);
    this.root = r;
    var q = function (s) { return r.querySelector(s); };
    this.timerEl = q('.ik-timer');
    this.zoneV = q('.ik-zone-v');
    this.leftN = q('.ik-left-n');
    this.leftCap = q('.ik-left .ik-cap');
    this.pipsEl = q('.ik-pips');
    this.feedEl = q('.ik-feed');
    this.gemsEl = q('.ik-gems');
    this.gemN = q('.ik-gem-n');
    this.healthEl = q('.ik-health');
    this.hfill = q('.ik-hfill');
    this.hnum = q('.ik-hnum');
    this.ammoEl = q('.ik-ammo');
    this.wname = q('.ik-wname');
    this.magN = q('.ik-mag');
    this.resN = q('.ik-res');
    this.gEls = {};
    var self = this;
    ['frag', 'flash'].forEach(function (k) {
      var g = r.querySelector('.ik-g[data-g="' + k + '"]');
      self.gEls[k] = { el: g, n: g.querySelector('.ik-g-n'), ring: g.querySelector('.ik-cook') };
    });
    this.slotsEl = q('.ik-slots');
    this.xh = q('.ik-xhair');
    this.hitEl = q('.ik-hit');
    this.arcsEl = q('.ik-arcs');
    this.elimEl = q('.ik-elim');
    this.elimName = q('.ik-elim-name');
    this.elimSil = q('.ik-elim-sil');
    this.elimTime = q('.ik-elim-t');
    this.elimRetry = q('.ik-elim-r');
    this.flashEl = q('.ik-flash');
    this.toastEl = q('.ik-toast');
    this.toastBody = q('.ik-toast .pf');

    for (var i = 0; i < 4; i++) {
      var row = el('div', 'ik-kf ik-plate', '<div class="pf"><span class="ik-kf-ico"></span><span class="ik-kf-name ik-txt"></span><span class="ik-kf-gem ik-disp ik-num"></span></div>');
      row.hidden = true;
      this.feedEl.appendChild(row);
      this.feed.push({ el: row, age: 0, live: false, out: false,
        ico: row.querySelector('.ik-kf-ico'), name: row.querySelector('.ik-kf-name'), gem: row.querySelector('.ik-kf-gem') });
    }
    for (var a = 0; a < 6; a++) {
      var t = el('div', '', ARC_SVG);
      var s = t.firstChild;
      this.arcsEl.appendChild(s);
      this.arcs.push({ el: s, life: 0 });
    }
    return this;
  };

  HUD.prototype._buildPips = function (n) {
    this.pipsEl.innerHTML = '';
    this.pipEls = [];
    for (var i = 0; i < n; i++) {
      var p = el('i', 'ik-pip');
      p._on = null;
      this.pipsEl.appendChild(p);
      this.pipEls.push(p);
    }
    this.pipN = n;
  };

  HUD.prototype._buildSlots = function (info) {
    this.slotsEl.innerHTML = '';
    this.slotEls = [];
    for (var i = 0; i < info.length; i++) {
      var s = info[i] || {};
      var n = el('div', 'ik-slot ik-plate', '<div class="pf"><span class="ik-skey ik-disp ik-num">' + (s.key || i + 1) + '</span>' +
        Icons.weapon(weaponCls(s.id)) + '</div>');
      n._on = null;
      this.slotsEl.appendChild(n);
      this.slotEls.push(n);
    }
  };

  HUD.prototype._grenadeRow = function (gr, gid, cook) {
    var keys = ['frag', 'flash'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], g = this.gEls[k];
      var count = Math.max(0, Math.floor(gr[k] || 0));
      if (this._ch('g' + k, count)) g.n.textContent = String(count);
      var on = k === gid;
      if (this._ch('gon' + k, on)) g.el.classList.toggle('on', on);
      var frac = on ? clamp(cook || 0, 0, 1) : 0;
      if (this._ch('gc' + k, frac.toFixed(2))) {
        g.ring.style.strokeDashoffset = String((163.36 * (1 - frac)).toFixed(2));
        g.el.classList.toggle('cooking', frac > 0);
      }
    }
  };

  HUD.prototype.update = function (dt) {
    if (!this.root) return;
    var g = this.game || {};
    dt = clamp(dt || 0, 0, 0.1);
    this._age(dt);
    var open = !!(g.menus && g.menus.isOpen);
    var hide = this.forced || open || g.state === 'title' || g.state === 'menu';
    if (this.root.hidden !== hide) this.root.hidden = hide;
    if (hide) return;

    var p = g.player || {}, w = g.weapons || {}, z = g.zones || {}, st = g.stats || {};

    // health
    var hpRaw = this._hpSet ? this._hp : p.health;
    var mxRaw = this._hpSet ? this._max : p.maxHealth;
    var hp = Math.max(0, Math.ceil(hpRaw || 0));
    var frac = clamp(hp / Math.max(1, mxRaw || 100), 0, 1);
    var fs = frac.toFixed(3);
    if (this._ch('hf', fs)) this.hfill.style.transform = 'scaleX(' + fs + ')';
    if (this._ch('hn', hp)) this.hnum.textContent = String(hp);
    var low = hp > 0 && hp < 30;
    if (this._ch('low', low)) this.healthEl.classList.toggle('low', low);

    // gems
    var gems = Math.max(0, Math.floor(g.gems || 0));
    if (this._ch('gems', gems)) {
      this.gemN.textContent = fmtInt(gems);
      if (this.lastGems != null && gems > this.lastGems) this.pulseGems();
      this.lastGems = gems;
    }

    // ammo
    var cur = w.current || {};
    if (this._ch('wn', cur.name || '')) this.wname.textContent = cur.name || '';
    var mag = Math.max(0, Math.floor(w.mag || 0));
    if (this._ch('mag', mag)) this.magN.textContent = String(mag);
    var rl = !!w.reloading;
    if (this._ch('rl', rl)) this.ammoEl.classList.toggle('reloading', rl);
    var res = w.reserve;
    var rtxt = rl ? 'RELOADING' : (typeof res === 'number' && !isFinite(res)) ? '/ INF' : '/ ' + Math.max(0, Math.floor(res || 0));
    if (this._ch('res', rtxt)) this.resN.textContent = rtxt;

    // grenades
    this._grenadeRow(w.grenades || {}, w.grenade || this.gid, w.cook || 0);

    // weapon slots
    var info = (typeof w.slotInfo === 'function' && w.slotInfo()) || [];
    var sig = info.map(function (s) { return s.id + ':' + (s.key || ''); }).join('|');
    if (sig !== this.slotSig) { this.slotSig = sig; this._buildSlots(info); }
    for (var i = 0; i < this.slotEls.length; i++) {
      var on = !!(info[i] && info[i].active);
      if (this.slotEls[i]._on !== on) { this.slotEls[i]._on = on; this.slotEls[i].classList.toggle('on', on); }
    }

    // crosshair: spread in degrees -> pixels at the screen centre, eased
    var sp = typeof w.spread === 'number' ? w.spread : 0;
    var fovV = (g.camera && g.camera.fov) || 70;
    var H = root.innerHeight || 720;
    var px = (H / 2) * Math.tan(sp * Math.PI / 180) / Math.tan(fovV * Math.PI / 360);
    var target = 4 + clamp(px, 0, 220);
    this.gap += (target - this.gap) * Math.min(1, dt * 16);
    if (Math.abs(this.gap - this._gapSet) > 0.05) {
      this._gapSet = this.gap;
      this.xh.style.setProperty('--gap', this.gap.toFixed(2) + 'px');
    }

    // scoreboard
    var zc = Math.max(1, Math.floor(z.zoneCount || 1));
    var zi = clamp(Math.floor(z.current || 0), 0, zc - 1);
    var zt = (zi + 1) + '/' + zc;
    if (this._ch('zone', zt)) this.zoneV.textContent = zt;
    // On a boss zone "0 LEFT" reads as cleared while the boss is still up, so the
    // right slot reports the boss health instead, with the phase in the caption.
    var bb = (z.state === 'boss' && g.bosses && g.bosses.boss) ? g.bosses.boss : null;
    if (bb && !bb.dying && bb.hp > 0) {
      var bpct = clamp(Math.round(100 * (bb.hp / Math.max(1, bb.maxHp || bb.hp || 1))), 0, 100);
      if (this._ch('left', 'b' + bpct)) this.leftN.textContent = bpct + '%';
      if (this._ch('leftcap', 'boss')) this.leftCap.textContent = 'boss';
    } else {
      var left = Math.max(0, Math.floor(z.alive || 0));
      if (this._ch('left', left)) this.leftN.textContent = String(left);
      if (this._ch('leftcap', 'left')) this.leftCap.textContent = 'left';
    }
    if (this.pipN !== zc) this._buildPips(zc);
    for (var k = 0; k < this.pipEls.length; k++) {
      var pon = k < zi;
      if (this.pipEls[k]._on !== pon) { this.pipEls[k]._on = pon; this.pipEls[k].classList.toggle('on', pon); }
    }
    var elapsed = typeof st.elapsed === 'number' ? st.elapsed :
      (typeof st.startedAt === 'number' && typeof g.time === 'number' ? g.time - st.startedAt : 0);
    var clock = fmtClock(elapsed);
    if (this._ch('clock', clock)) this.timerEl.textContent = clock;

    // eliminated countdown text
    if (this.elimOn) {
      var et = this.elimLeft > 0 ? 'Back in ' + Math.ceil(this.elimLeft) : 'Respawning';
      if (this._ch('elim', et)) this.elimTime.textContent = et;
    }

    // flash overlay (game.flash 0..1); Reduce flash caps it and switches to ink hatch
    var fl = clamp(g.flash || 0, 0, 1);
    var reduce = !!(g.settings && g.settings.reduceFlash);
    if (reduce) fl = Math.min(fl, 0.6);
    var fls = fl.toFixed(3);
    if (this._ch('flash', fls)) this.flashEl.style.opacity = fls;
    if (this._ch('hatch', reduce)) this.flashEl.classList.toggle('hatch', reduce);
  };

  HUD.prototype._age = function (dt) {
    for (var i = 0; i < this.feed.length; i++) {
      var row = this.feed[i];
      if (!row.live) continue;
      row.age += dt;
      if (row.age >= 4.42) {
        row.live = false;
        row.el.hidden = true;
        row.el.classList.remove('in', 'out');
      } else if (row.age >= 4.12 && !row.out) {
        row.out = true;
        row.el.classList.add('out');
      }
    }
    if (this.hitLeft > 0) {
      this.hitLeft -= dt;
      if (this.hitLeft <= 0) this.hitEl.classList.remove('on', 'hit', 'core', 'kill');
    }
    for (var a = 0; a < this.arcs.length; a++) {
      var arc = this.arcs[a];
      if (arc.life > 0) {
        arc.life -= dt;
        if (arc.life <= 0) arc.el.classList.remove('on');
      }
    }
    if (this.toastLeft > 0) {
      this.toastLeft -= dt;
      if (this.toastLeft <= 0) this.toastEl.hidden = true;
    }
    if (this.elimOn && this.elimLeft > 0) this.elimLeft -= dt;
  };

  // Explicit health from the game; until the first call the HUD reads player.health.
  HUD.prototype.setHealth = function (hp, max) {
    this._hp = hp;
    this._max = max;
    this._hpSet = true;
  };
  HUD.prototype.show = function () { this.forced = false; };
  HUD.prototype.hide = function () { this.forced = true; };

  HUD.prototype.pulseGems = function () {
    if (!this.gemsEl) return;
    this.gemsEl.classList.remove('pulse');
    void this.gemsEl.offsetWidth;
    this.gemsEl.classList.add('pulse');
  };

  HUD.prototype.pushKill = function (name, gems, weaponId) {
    if (!this.feed.length) return;
    var pool = this.feed, row = null, i;
    for (i = 0; i < pool.length; i++) if (!pool[i].live) { row = pool[i]; break; }
    if (!row) {
      row = pool[0];
      for (i = 1; i < pool.length; i++) if (pool[i].age > row.age) row = pool[i];
    }
    row.live = true;
    row.age = 0;
    row.out = false;
    row.name.textContent = String(name || '');
    row.ico.innerHTML = (weaponId === 'frag' || weaponId === 'flash') ? Icons.grenade(weaponId) : Icons.weapon(weaponCls(weaponId));
    row.gem.innerHTML = Icons.gem('chip') + '<span>+' + Math.max(0, Math.floor(gems || 0)) + '</span>';
    row.el.hidden = false;
    row.el.className = 'ik-kf ik-plate';
    void row.el.offsetWidth;
    row.el.classList.add('in');
    row.el.parentNode.insertBefore(row.el, row.el.parentNode.firstChild);
  };

  // kind: 'hit' (white X) | 'core' (amber X) | 'kill' (thick X with one-frame ink flash)
  HUD.prototype.hitMarker = function (kind) {
    if (!this.hitEl) return;
    var k = kind === 'core' ? 'core' : kind === 'kill' ? 'kill' : 'hit';
    this.hitEl.className = 'ik-hit';
    void this.hitEl.offsetWidth;
    this.hitEl.classList.add('on', k);
    this.hitLeft = k === 'kill' ? 0.32 : 0.18;
  };

  // worldYaw: the yaw (radians, player.yaw convention) that faces the attacker from the player.
  HUD.prototype.damageArc = function (worldYaw) {
    var p = this.game.player || {};
    var rel = wrapAngle((worldYaw || 0) - (p.yaw || 0));   // + = attacker on the left
    this._arcAt(-rel * 180 / Math.PI);                       // screen degrees, clockwise from top
  };

  HUD.prototype.damageArcFrom = function (x, z) {
    var p = this.game.player || {};
    var pos = p.pos || { x: 0, z: 0 };
    this.damageArc(Math.atan2(-(x - pos.x), -(z - pos.z)));
  };

  HUD.prototype._arcAt = function (theta) {
    var pool = this.arcs, pick = pool[0], i;
    for (i = 0; i < pool.length; i++) if (pool[i].life <= 0) { pick = pool[i]; break; }
    if (pick.life > 0) for (i = 1; i < pool.length; i++) if (pool[i].life < pick.life) pick = pool[i];
    pick.life = 0.8;
    pick.el.style.transform = 'rotate(' + (theta - 120).toFixed(1) + 'deg)';
    pick.el.classList.remove('on');
    void pick.el.getBoundingClientRect();
    pick.el.classList.add('on');
  };

  // Called on death with the killer's name and retries left. The silhouette is found by name.
  HUD.prototype.eliminated = function (killerName, retriesLeft) {
    var E = (NS.data && NS.data.ENEMIES) || {}, rid = null;
    Object.keys(E).forEach(function (k) { if (!rid && E[k] && E[k].name === killerName) rid = k; });
    this.elimLeft = 3;
    this.elimOn = true;
    this.elimName.textContent = String(killerName || 'Robot');
    if (rid !== this.elimRobot) {
      this.elimRobot = rid;
      this.elimSil.innerHTML = Icons.robot(rid || 'crawler');
    }
    var retries = retriesLeft != null ? retriesLeft : (this.game.retriesLeft != null ? this.game.retriesLeft : 0);
    this.elimRetry.textContent = 'Retries left ' + Math.max(0, Math.floor(retries));
    this.elimEl.hidden = false;
  };

  HUD.prototype.clearEliminated = function () {
    this.elimOn = false;
    if (this.elimEl) this.elimEl.hidden = true;
  };

  HUD.prototype.toast = function (text) {
    if (!this.toastEl) return;
    this.toastBody.textContent = String(text || '');
    this.toastEl.hidden = false;
    this.toastEl.classList.remove('pop');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('pop');
    this.toastLeft = 2.4;
  };

  // The level intro is a menu screen; the HUD forwards to it.
  HUD.prototype.intro = function (levelDef) {
    if (this.game.menus) this.game.menus.open('levelintro', { level: levelDef });
  };

  NS.ui.HUD = HUD;
})(typeof window !== 'undefined' ? window : globalThis);
