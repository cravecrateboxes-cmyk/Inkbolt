/* INKBOLT — menus (contract 6.12). Load order: hud.js, then menus.js.
 * Screens: title, continue, trail, garage, levelintro, pause, results, bench, fail,
 * settings, reset, rotate, controls, clickresume. Also the ink wipe and the mobile
 * control layer (Fire, Aim, Reload, Swap with a six-slot radial, Grenade, Jump, Pause).
 * No gameplay logic here: every action calls a game method listed in NOTES-ui.md.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.ui = NS.ui || {};
  var DOC = root.document;

  var SLOT_IDS = [1, 2, 3];
  var CLASSES = ['pistol', 'smg', 'rifle', 'sniper', 'rocket', 'melee'];
  var GARAGE_CLASSES = ['pistol', 'smg', 'rifle', 'sniper', 'rocket', 'melee', 'grenade'];
  var CLASS_LABEL = { pistol: 'Pistol', smg: 'SMG', rifle: 'Rifle', sniper: 'Sniper', rocket: 'Rocket', melee: 'Melee', grenade: 'Grenade' };
  var UNLOCK_ALIAS = { popflash: 'flash' };
  var DEFAULTS = { sfx: true, mouseSens: 1, touchSens: 1, fov: 85, invertY: false, graphics: 'auto', shake: true, headBob: true, reduceFlash: false };
  // [label, formula, base] for the current-to-next value line on upgrade cards
  var UP_FMT = {
    dmg: ['Damage', 'mul', 100], reload: ['Reload speed', 'mul', 100], recoil: ['Recoil', 'down', 100],
    spread: ['Spread', 'down', 100], mag: ['Magazine', 'mul', 100], core: ['Core-hit damage', 'mul', 100],
    crit: ['Double-damage chance', 'add%', 0], blast: ['Blast radius', 'mul', 100], edge: ['Melee damage', 'mul', 100],
    hp: ['Max health', 'add', 100], regen: ['Repair per second', 'add', 0], speed: ['Move speed', 'mul', 100],
    jump: ['Jump height', 'mul', 100], leech: ['Repair per kill', 'add', 0], magnet: ['Gem pickup range', 'mul', 100],
    press: ['Gems from robots', 'mul', 100], cans: ['Grenades carried', 'add', 0], flash: ['Blind time', 'down', 100],
    stamina: ['Sprint stamina', 'mul', 100]
  };
  var UP_UNIT = { regen: ' /s', leech: ' HP', cans: '', hp: '' };
  var CAT_CLASS = { Weapon: 'cat-weapon', Chassis: 'cat-chassis', Module: 'cat-module' };
  var CONTROLS_DESK = [
    ['Move', 'W A S D'], ['Look', 'Mouse'], ['Fire', 'Left mouse'], ['Aim, scope, block', 'Right mouse'],
    ['Jump', 'Space'], ['Sprint', 'Shift'], ['Reload', 'R'], ['Weapons', '1 to 9, mouse wheel'],
    ['Grenade, hold to cook', 'Q'], ['Quick melee', 'F'], ['Pause', 'Esc']
  ];
  var CONTROLS_TOUCH = [
    ['Move', 'Left thumb stick'], ['Look', 'Drag on the right'], ['Fire', 'Fire button'],
    ['Aim, scope, block', 'Aim button'], ['Jump', 'Jump button'], ['Reload', 'Reload button'],
    ['Swap weapon', 'Tap Swap; hold for the picker'], ['Grenade', 'Tap to throw, hold to cook; toggle Frag or Flash']
  ];
  var ICON_PHONE = '<svg class="ik-ico ik-phone" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
    '<rect x="22" y="8" width="20" height="36" fill="none" stroke="currentColor" stroke-width="4"/>' +
    '<path d="M10 50A30 30 0 0 0 54 14" fill="none" stroke="currentColor" stroke-width="4"/>' +
    '<path d="M50 8L56 16L46 18Z" fill="currentColor"/></svg>';
  // Same markup as logo.svg (kept in sync by hand; logo.svg is the source).
  var LOGO_SVG = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 158" role="img" aria-label="INKBOLT">',
    '<defs><clipPath id="ik-logo-tab"><polygon points="16,124 46,124 40,141 24,141"/></clipPath></defs>',
    '<polygon points="24,14 376,14 394,32 394,134 376,152 24,152 6,134 6,32" fill="#050409"/>',
    '<polygon points="24,6 376,6 394,24 394,126 376,144 24,144 6,126 6,24" fill="#15121C" stroke="#15121C" stroke-width="12" stroke-linejoin="miter"/>',
    '<circle cx="20" cy="20" r="3" fill="#2B2A33"/><circle cx="380" cy="20" r="3" fill="#2B2A33"/><circle cx="372" cy="128" r="3" fill="#2B2A33"/>',
    '<g clip-path="url(#ik-logo-tab)"><rect x="10" y="122" width="40" height="22" fill="#12C7B6"/><path d="M0 141L17 124M12 141L29 124M24 141L41 124M36 141L53 124" stroke="#15121C" stroke-width="6"/></g>',
    '<path d="M282 75L270.5 87.6L268.3 103.3L251.9 103.7L240 118L227.7 104.6L211 104L212.3 86.5L198 75L208.6 62L212.4 47.4L228.1 46.4L240 34L252.6 44.5L270.4 44.6L269.6 62.7Z" fill="#15121C" stroke="#FFFDF7" stroke-width="2.5" stroke-linejoin="round"/>',
    '<g fill="#FFFDF7"><rect x="11" y="33" width="18" height="84"/><polygon points="35,33 57,33 71,71 71,33 87,33 87,117 65,117 51,79 51,117 35,117"/><polygon points="93,33 109,33 109,67 131,33 143,33 120,73 143,117 131,117 109,83 109,117 93,117"/><path fill-rule="evenodd" d="M149 33H185L199 45V69L193 75L199 81V105L187 117H149Z M165 49H183V65H165Z M165 85H185V101H165Z"/></g>',
    '<polygon points="240,35 274.6,55 274.6,95 240,115 205.4,95 205.4,55" fill="#FFFDF7" stroke="#15121C" stroke-width="3" stroke-linejoin="miter"/>',
    '<circle cx="240" cy="75" r="23" fill="#D9D0BA"/><circle cx="240" cy="75" r="9" fill="#15121C"/><circle cx="240" cy="75" r="11" fill="none" stroke="#FFFDF7" stroke-width="2"/>',
    '<g fill="#FFFDF7"><polygon points="281,33 297,33 297,101 325,101 325,117 281,117"/><polygon points="331,33 383,33 383,49 367,49 367,117 347,117 347,49 331,49"/></g>',
    '</svg>'
  ].join('');

  // ---------- helpers ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function Icons() { return NS.ui.Icons; }
  function data(name) { return (NS.data && NS.data[name]) || []; }
  function dataObj(name) { return (NS.data && NS.data[name]) || {}; }
  function core(name) { return (NS.core && NS.core[name]) || null; }

  function append(n, kids) {
    if (kids === undefined || kids === null || kids === false) return n;
    if (!Array.isArray(kids)) kids = [kids];
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k === undefined || k === null || k === false) continue;
      if (Array.isArray(k)) append(n, k);
      else if (typeof k === 'object' && k.nodeType) n.appendChild(k);
      else n.appendChild(DOC.createTextNode(String(k)));
    }
    return n;
  }
  function h(tag, cls, kids) {
    var n = DOC.createElement(tag);
    if (cls) n.className = cls;
    return append(n, kids);
  }
  function iconWrap(markup, cls) {
    var s = h('span', cls || 'ik-ico-w');
    s.innerHTML = markup;
    return s;
  }
  function fmtInt(n) { return String(Math.max(0, Math.floor(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtNum(v) { return String(Math.round(v * 10) / 10); }
  function clock(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h2 = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return h2 > 0 ? h2 + ':' + p(m) + ':' + p(s) : p(m) + ':' + p(s);
  }
  function ago(ts) {
    if (!ts) return 'Saved earlier';
    var ms = Math.max(0, Date.now() - ts), S = core('saves');
    if (S && typeof S.ago === 'function') return 'Saved ' + S.ago(ms);
    var m = Math.round(ms / 60000);
    if (m < 1) return 'Saved just now';
    if (m < 60) return 'Saved ' + m + ' min ago';
    var hr = Math.round(m / 60);
    if (hr < 24) return 'Saved ' + hr + ' h ago';
    return 'Saved ' + Math.round(hr / 24) + ' d ago';
  }
  function storedFlag(key, set) {
    try {
      var ls = root.localStorage;
      if (!ls) return false;
      if (set) { ls.setItem(key, '1'); return true; }
      return ls.getItem(key) === '1';
    } catch (e) { return false; }
  }
  function focusables(scope) {
    return Array.prototype.filter.call(
      scope.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]'),
      function (n) { return n.getClientRects().length > 0; });
  }

  function btn(label, o) {
    o = o || {};
    var b = h('button', 'ik-plate ik-btn ik-v-' + (o.v || 'paper') + (o.cls ? ' ' + o.cls : ''));
    b.type = 'button';
    var pf = h('span', 'pf ik-btn-in');
    pf.appendChild(h('span', 'ik-btn-t ik-disp', label));
    if (o.sub) pf.appendChild(h('span', 'ik-btn-s ik-txt', o.sub));
    b.appendChild(pf);
    if (o.splat) b.appendChild(h('span', 'ik-splat'));
    if (o.back) b.setAttribute('data-back', '');
    if (o.focus) b.setAttribute('data-focus', '');
    if (o.label) b.setAttribute('aria-label', o.label);
    if (o.disabled) b.disabled = true;
    if (o.onClick) b.addEventListener('click', o.onClick);
    return b;
  }
  // The title's one primary button: CONTINUE large on the left, the save's level and theme and its gems and age under it.
  function continueBtn(o) {
    var b = h('button', 'ik-plate ik-btn ik-v-teal ik-cont');
    b.type = 'button';
    var pf = h('span', 'pf ik-btn-in ik-cont-in');
    pf.appendChild(h('span', 'ik-disp ik-cont-t', 'Continue'));
    var meta = h('span', 'ik-cont-m');
    meta.appendChild(h('span', 'ik-txt ik-cont-m1', o.title));
    meta.appendChild(h('span', 'ik-txt ik-cont-m2', o.meta));
    pf.appendChild(meta);
    b.appendChild(pf);
    b.appendChild(h('span', 'ik-splat'));
    b.setAttribute('data-focus', '');
    b.setAttribute('aria-label', 'Continue, ' + o.title + ', ' + o.meta);
    if (o.onClick) b.addEventListener('click', o.onClick);
    return b;
  }
  function head(title, sub) {
    var n = h('div', 'ik-head');
    n.appendChild(h('h2', 'ik-disp ik-h', title));
    if (sub) n.appendChild(h('p', 'ik-txt ik-sub', sub));
    return n;
  }
  function panel(kids, cls) {
    var p = h('div', 'ik-plate ik-panel' + (cls ? ' ' + cls : ''));
    p.appendChild(h('div', 'pf ik-panel-in', kids));
    return p;
  }
  function screenEl(name, kids, cls) {
    var s = h('div', 'ik-screen ik-s-' + name + (cls ? ' ' + cls : ''));
    s.appendChild(h('div', 'ik-wrap', kids));
    return s;
  }
  function pipsRow(n, on) {
    var row = h('span', 'ik-lvl');
    for (var i = 0; i < n; i++) row.appendChild(h('i', 'ik-lv' + (i < on ? ' on' : '')));
    return row;
  }
  function statBar(k, frac, txt) {
    var r = h('div', 'ik-stat');
    r.appendChild(h('span', 'ik-disp ik-stat-k', k));
    var b = h('span', 'ik-bar');
    var f = h('span', 'ik-bar-f');
    f.style.width = (clamp(frac, 0, 1) * 100).toFixed(1) + '%';
    b.appendChild(f);
    r.appendChild(b);
    r.appendChild(h('span', 'ik-num ik-stat-v', txt));
    return r;
  }
  function kvRow(k, v) {
    return h('div', 'ik-kv', [h('span', 'ik-txt ik-kv-k', k), h('span', 'ik-disp ik-num ik-kv-v', v)]);
  }
  function legend() {
    var l = h('div', 'ik-legend');
    [['ik-sw-cleared', 'Cleared'], ['ik-sw-next', 'Next'], ['ik-sw-locked', 'Locked'], ['ik-sw-boss', 'Boss']].forEach(function (x) {
      l.appendChild(h('span', 'ik-lg', [h('i', 'ik-sw ' + x[0]), x[1]]));
    });
    return l;
  }
  function controlsList() {
    var touch = !!(NS.ui.isTouch && NS.ui.isTouch());
    var rows = touch ? CONTROLS_TOUCH : CONTROLS_DESK;
    var dl = h('dl', 'ik-keys');
    rows.forEach(function (r) {
      dl.appendChild(h('dt', 'ik-txt', r[0]));
      dl.appendChild(h('dd', 'ik-num ik-key', r[1]));
    });
    return dl;
  }

  // ---------- data lookups ----------
  function weaponById(id) {
    var W = data('WEAPONS');
    for (var i = 0; i < W.length; i++) if (W[i].id === id) return W[i];
    return null;
  }
  function themeOf(def) {
    var T = dataObj('THEMES');
    return def && def.theme && T[def.theme] ? T[def.theme] : null;
  }
  function ownedLimit(save) {
    var lvl = (save && save.level) | 0, hi = (save && save.highest) | 0;
    return Math.max(1, lvl, hi + 1);
  }
  function unlockLevelOf(id) {
    var U = dataObj('UNLOCKS'), best = null;
    Object.keys(U).forEach(function (k) {
      (U[k] || []).forEach(function (x) {
        if (x === id || UNLOCK_ALIAS[x] === id) {
          var lv = +k;
          if (best === null || lv < best) best = lv;
        }
      });
    });
    return best;
  }
  function garageItems(cls) {
    var out = [];
    if (cls === 'grenade') {
      data('GRENADES').forEach(function (G) { out.push({ id: G.id, name: G.name, cls: 'grenade', grenade: true, data: G }); });
    } else {
      data('WEAPONS').forEach(function (w) { if (w.cls === cls) out.push({ id: w.id, name: w.name, cls: cls, grenade: false, data: w }); });
    }
    out.forEach(function (it) { it.unlock = unlockLevelOf(it.id); });
    return out;
  }
  function findGarageItem(id) {
    for (var i = 0; i < GARAGE_CLASSES.length; i++) {
      var list = garageItems(GARAGE_CLASSES[i]);
      for (var j = 0; j < list.length; j++) if (list[j].id === id) return list[j];
    }
    return null;
  }
  function rangeOf(w) {
    if (w.cls === 'melee') return w.range || 2.5;
    if (w.falloff === 'sniper') return 200;
    if (w.falloff === 'rifle') return 60;
    if (w.falloff === 'pistol') return 35;
    if (w.falloff === 'smg') return 25;
    return w.range || 40;
  }
  function dmgOf(w) { return (w.directDamage || w.damage || 0) * (w.burst || 1) * (w.pellets || 1); }
  function maxima() {
    var M = { dmg: 1, rpm: 1, handle: 1, range: 200 };
    data('WEAPONS').forEach(function (w) {
      M.dmg = Math.max(M.dmg, dmgOf(w));
      if (w.cls === 'melee') return;
      M.rpm = Math.max(M.rpm, w.rpm || 0);
      M.handle = Math.max(M.handle, 1 / ((typeof w.spreadHip === 'number' ? w.spreadHip : 0) + (w.recoilV || 0) + 0.2));
    });
    return M;
  }
  function weaponRows(w) {
    var M = maxima();
    var spread = typeof w.spreadHip === 'number' ? w.spreadHip : 0;
    var handle = 1 / (spread + (w.recoilV || 0) + 0.2);
    var range = rangeOf(w);
    var melee = w.cls === 'melee';
    var rate = melee ? 0 : (w.rpm || 0);
    return [
      { k: 'Damage', frac: dmgOf(w) / M.dmg, txt: String(Math.round(dmgOf(w))) },
      { k: 'Fire rate', frac: melee ? 0.5 : rate / M.rpm, txt: melee ? 'Melee' : fmtInt(rate) + ' rpm' },
      { k: 'Handling', frac: handle / M.handle, txt: spread.toFixed(1) + ' deg spread' },
      { k: 'Range', frac: range / (melee ? 4 : M.range), txt: fmtNum(range) + ' m' }
    ];
  }
  function grenadeRows(G) {
    return [
      { k: 'Damage', frac: (G.damage || 0) / 150, txt: String(G.damage || 0) },
      { k: 'Radius', frac: (G.radius || 0) / 10, txt: (G.radius || 0) + ' m' },
      { k: 'Fuse', frac: (G.fuse || 0) / 2.5, txt: (G.fuse || 0) + ' s' }
    ];
  }
  function upValue(u, f, lv) {
    var per = u.per || 0, base = f[2];
    if (f[1] === 'mul') return base * (1 + per * lv);
    if (f[1] === 'down') return base * (1 - per * lv);
    if (f[1] === 'add%') return base + per * lv * 100;
    return base + per * lv;
  }
  function priceOf(u, lv) {
    var U = core('upgrades');
    if (U && typeof U.cost === 'function') return U.cost(u.base, lv);
    return Math.round(u.base * Math.pow(1.5, lv) / 5) * 5;
  }
  function rerollPrice(k) {
    var U = core('upgrades');
    if (U && typeof U.rerollCost === 'function') return U.rerollCost(k);
    return 10 + 10 * k;
  }
  // Card value line, current to next ("Damage 130% → 145%"). Given current and next strings win; otherwise the
  // card's own formula (UP_FMT) gives both. A card at max level shows only its current value.
  function unitOf(u, f) {
    if (f && (f[1] === 'mul' || f[1] === 'down' || f[1] === 'add%')) return '%';
    return UP_UNIT[u.id] !== undefined ? UP_UNIT[u.id] : '';
  }
  function cardValue(u, l) {
    var f = UP_FMT[u.id] || null, max = u.max | 0, cur = null, nxt = null;
    var label = f ? f[0] : (u.name || '');
    if (typeof u.current === 'string' && typeof u.next === 'string') { cur = u.current; nxt = u.next; }
    else if (f && typeof u.per === 'number') {
      var unit = unitOf(u, f);
      cur = fmtNum(upValue(u, f, l)) + unit;
      if (l < max) nxt = fmtNum(upValue(u, f, l + 1)) + unit;
    } else if (typeof u.next === 'string') nxt = u.next;
    if (cur && nxt) return label + ' ' + cur + ' → ' + nxt;
    if (cur) return label + ' ' + cur;
    return nxt ? 'Next ' + nxt : '';
  }
  function pipCount(u) {
    if (typeof u.pips === 'number') return u.pips;
    if (Array.isArray(u.pips)) return u.pips.length;
    return u.max | 0;
  }
  function upgradeRow(u, l) {
    var row = h('div', 'ik-plate ik-urow' + (l > 0 ? '' : ' dim'));
    var pf = h('div', 'pf ik-urow-in');
    pf.appendChild(h('span', 'ik-band ' + (CAT_CLASS[u.cat] || 'cat-module'), u.cat || ''));
    var b = h('div', 'ik-urow-b');
    b.appendChild(h('div', 'ik-disp ik-urow-n', u.name));
    b.appendChild(h('div', 'ik-txt ik-urow-e', u.effect || ''));
    pf.appendChild(b);
    pf.appendChild(pipsRow(u.max | 0, l));
    pf.appendChild(h('span', 'ik-num ik-urow-l', 'Level ' + l + ' of ' + (u.max | 0)));
    row.appendChild(pf);
    return row;
  }
  function newCard(kicker, name, line, icon) {
    var c = h('div', 'ik-plate ik-plate--paper ik-newcard');
    var pf = h('div', 'pf ik-newcard-in');
    pf.appendChild(iconWrap(icon, 'ik-newcard-ico'));
    var t = h('div', 'ik-newcard-t');
    t.appendChild(h('span', 'ik-cap', kicker));
    t.appendChild(h('div', 'ik-disp ik-newcard-n', name));
    t.appendChild(h('p', 'ik-txt ik-newcard-l', line));
    pf.appendChild(t);
    c.appendChild(pf);
    return c;
  }
  function newCards(def) {
    var out = [], W = data('WEAPONS'), G = data('GRENADES'), E = dataObj('ENEMIES'), I = Icons();
    (def.unlocks || []).forEach(function (raw) {
      var id = UNLOCK_ALIAS[raw] || raw;
      var w = W.filter(function (x) { return x.id === id; })[0];
      var gr = w ? null : G.filter(function (x) { return x.id === id; })[0];
      if (!w && !gr) return;
      if (w) out.push(newCard('New weapon', w.name, 'New: ' + w.name + '. Press ' + (w.slot || '') + '.', I.weapon(w.cls)));
      else out.push(newCard('New grenade', gr.name, 'New: ' + gr.name + '. Press Q.', I.grenade(id)));
    });
    Object.keys(def.mix || {}).forEach(function (rid) {
      var e = E[rid];
      if (!e || e.firstLevel !== def.n) return;
      out.push(newCard('New robot', e.name, 'New robot: ' + e.name + '. ' + (e.desc || ''), I.robot(rid)));
    });
    return out;
  }
  function switchRow(label, key, val, put) {
    var on = !!val(key);
    var row = h('div', 'ik-row');
    row.appendChild(h('span', 'ik-txt ik-row-l', label));
    var sw = h('button', 'ik-switch' + (on ? ' on' : ''));
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
    sw.setAttribute('aria-label', label);
    sw.appendChild(h('span', 'ik-knob'));
    sw.addEventListener('click', function () {
      var v = !sw.classList.contains('on');
      sw.classList.toggle('on', v);
      sw.setAttribute('aria-checked', v ? 'true' : 'false');
      put(key, v);
    });
    row.appendChild(sw);
    return row;
  }
  function sliderRow(label, key, min, max, step, val, fmt, put) {
    var row = h('div', 'ik-row ik-row-s');
    var num = h('span', 'ik-disp ik-num ik-row-v', fmt(+val(key)));
    row.appendChild(h('div', 'ik-row-h', [h('span', 'ik-txt ik-row-l', label), num]));
    var inp = h('input', 'ik-range');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(val(key));
    inp.setAttribute('aria-label', label);
    inp.addEventListener('input', function () {
      var v = +inp.value;
      num.textContent = fmt(v);
      put(key, v);
    });
    row.appendChild(inp);
    return row;
  }
  function segRow(label, key, options, val, put) {
    var row = h('div', 'ik-row ik-row-s');
    row.appendChild(h('span', 'ik-txt ik-row-l', label));
    var seg = h('div', 'ik-seg ik-seg-3');
    seg.setAttribute('role', 'radiogroup');
    options.forEach(function (o) {
      var on = val(key) === o[0];
      var b = h('button', 'ik-seg-b' + (on ? ' on' : ''), o[1]);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(seg.children, function (c) {
          c.classList.remove('on');
          c.setAttribute('aria-checked', 'false');
        });
        b.classList.add('on');
        b.setAttribute('aria-checked', 'true');
        put(key, o[0]);
      });
      seg.appendChild(b);
    });
    row.appendChild(seg);
    return row;
  }

  // ---------- Menus ----------
  function Menus(game) {
    var self = this;
    this.game = game;
    this.stack = [];
    this.root = null;
    this.layer = null;
    this.wipeEl = null;
    this.touchEl = null;
    this.radialEl = null;
    this.gid = 'frag';
    this._defs = {};
    this._warned = {};
    this._introTimer = null;
    this._wipeT1 = null;
    this._wipeT2 = null;
    this._swapT = null;
    this._swapDown = false;
    this._radItems = [];
    this._radOpen = false;
    this._radSel = -1;
    this._garTab = 'loadout';
    this._garSel = null;
    this._trailSel = null;
    this._lastName = null;
    this._aimTxt = null;
    this._gtogTxt = null;
    this._rotSeen = storedFlag('inkbolt.rotateHint');
    this._results = null;
    this._settings = null;
    this._onKey = function (e) { self._key(e); };
    this._onResize = function () {
      if (NS.ui.env) NS.ui.env();
      if (self.isOpen && self.current === 'trail') self._render();
    };
    this._tick = function () { self._frame(); root.requestAnimationFrame(self._tick); };
    this.screens = {
      title: Menus.prototype._sTitle,
      continue: Menus.prototype._sContinue,
      trail: Menus.prototype._sTrail,
      garage: Menus.prototype._sGarage,
      levelintro: Menus.prototype._sIntro,
      pause: Menus.prototype._sPause,
      results: Menus.prototype._sResults,
      bench: Menus.prototype._sBench,
      fail: Menus.prototype._sFail,
      settings: Menus.prototype._sSettings,
      reset: Menus.prototype._sReset,
      rotate: Menus.prototype._sRotate,
      controls: Menus.prototype._sControls,
      clickresume: Menus.prototype._sClick
    };
  }

  Object.defineProperty(Menus.prototype, 'isOpen', { get: function () { return this.stack.length > 0; } });
  Object.defineProperty(Menus.prototype, 'current', {
    get: function () { var t = this.stack[this.stack.length - 1]; return t ? t.name : null; }
  });

  Menus.prototype.mount = function () {
    if (this.root) return this;
    if (NS.ui.env) NS.ui.env();
    var r = h('div', 'ik-menus');
    r.hidden = true;
    r.appendChild(h('div', 'ik-scrim'));
    this.layer = h('div', 'ik-layer');
    r.appendChild(this.layer);
    DOC.body.appendChild(r);
    this.root = r;

    var w = h('div', 'ik-wipe');
    w.hidden = true;
    this.wipeText = h('div', 'ik-disp ik-wipe-t', 'Loading');
    this.wipeFill = h('div', 'ik-wipe-fill');
    w.appendChild(h('div', 'ik-wipe-p', [this.wipeText, h('div', 'ik-wipe-bar', this.wipeFill)]));
    DOC.body.appendChild(w);
    this.wipeEl = w;

    this._buildTouch();
    DOC.addEventListener('keydown', this._onKey);
    root.addEventListener('resize', this._onResize);
    root.addEventListener('orientationchange', this._onResize);
    root.requestAnimationFrame(this._tick);
    return this;
  };

  Menus.prototype.open = function (name, data2, opts) {
    if (opts && opts.reset) this.stack = [];
    var top = this.stack[this.stack.length - 1];
    if (top && top.name === name && !(opts && opts.reset)) top.data = data2 || top.data;
    else this.stack.push({ name: name, data: data2 || {} });
    this._closeRadial();
    this._render();
  };
  Menus.prototype.close = function () { this.stack.pop(); this._render(); };
  Menus.prototype.clear = function () { this.stack = []; this._render(); };
  Menus.prototype.refresh = function () { this._render(); };
  // The game pushes fresh settings or results; an open screen of that kind re-renders.
  Menus.prototype.refreshSettings = function (settings) {
    if (settings) this._settings = settings;
    if (this.current === 'settings') this._render();
  };
  Menus.prototype.updateResults = function (data) {
    this._results = data || null;
    if (this.current === 'results') this._render();
  };

  Menus.prototype.wipe = function (ms, onMid, text) {
    var self = this, dur = ms || 700, w = this.wipeEl;
    if (!w) { if (onMid) onMid(); return; }
    this.wipeText.textContent = text || 'Loading';
    this.setProgress(0);
    w.hidden = false;
    w.style.setProperty('--wipe-dur', dur + 'ms');
    w.classList.remove('go');
    void w.offsetWidth;
    w.classList.add('go');
    clearTimeout(this._wipeT1);
    clearTimeout(this._wipeT2);
    this._wipeT1 = root.setTimeout(function () { if (onMid) onMid(); }, dur * 0.5);
    this._wipeT2 = root.setTimeout(function () { w.hidden = true; w.classList.remove('go'); self.setProgress(0); }, dur);
  };
  Menus.prototype.setProgress = function (p) {
    if (this.wipeFill) this.wipeFill.style.transform = 'scaleX(' + clamp(p || 0, 0, 1).toFixed(3) + ')';
  };

  // The game is the only place that changes game state. Missing methods are reported once.
  Menus.prototype._g = function (name, args) {
    var g = this.game;
    if (g && typeof g[name] === 'function') return g[name].apply(g, args || []);
    if (!this._warned[name] && root.console) {
      this._warned[name] = true;
      root.console.warn('INKBOLT ui: game.' + name + ' is not wired (see NOTES-ui.md)');
    }
    return undefined;
  };
  Menus.prototype._w = function (name, args) {
    var W = this.game && this.game.weapons;
    if (W && typeof W[name] === 'function') return W[name].apply(W, args || []);
    return undefined;
  };

  Menus.prototype._def = function (n, save) {
    var L = data('LEVELS');
    if (n >= 1 && n <= L.length) return L[n - 1];
    var seed = (save && save.seed) || 1, key = n + ':' + seed;
    if (this._defs[key] !== undefined) return this._defs[key];
    var lg = core('levelgen'), out = null;
    if (lg && typeof lg.generate === 'function') {
      try { out = lg.generate(n, seed); } catch (e) { out = null; }
    }
    this._defs[key] = out;
    return out;
  };
  Menus.prototype._levelTitle = function (n, save) {
    var th = themeOf(this._def(n, save));
    return 'Level ' + n + (th ? ' · ' + th.name : '');
  };
  Menus.prototype._slots = function (given) {
    var out = { 1: null, 2: null, 3: null };
    if (given && !Array.isArray(given)) {
      Object.keys(given).forEach(function (k) { if (given[k] && out[k] !== undefined) out[k] = given[k]; });
      return out;
    }
    if (given) {
      given.forEach(function (s, i) {
        if (!s) return;
        var id = s.id || (i + 1);
        if (out[id] !== undefined) out[id] = s;
      });
      return out;
    }
    var S = core('saves');
    var arr = (S && typeof S.list === 'function' && S.list()) || [];
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i];
      if (!s) continue;
      var id = s.id || (i + 1);
      if (out[id] !== undefined) out[id] = s;
    }
    return out;
  };

  // ---------- rendering ----------
  Menus.prototype._render = function () {
    clearTimeout(this._introTimer);
    this._introTimer = null;
    var top = this.stack[this.stack.length - 1];
    if (!top) {
      this._lastName = null;
      if (this.layer) this.layer.innerHTML = '';
      if (this.root) this.root.hidden = true;
      return;
    }
    var act = DOC.activeElement, keep = -1;
    if (this._lastName === top.name && act && this.layer.contains(act)) keep = focusables(this.layer).indexOf(act);
    var fn = this.screens[top.name];
    var node = fn ? fn.call(this, top.data || {}) : this._unknown(top.name);
    this.root.hidden = false;
    this.root.setAttribute('data-screen', top.name);
    this.layer.innerHTML = '';
    this.layer.appendChild(node);
    this._lastName = top.name;
    var list = keep >= 0 ? focusables(this.layer) : [];
    if (keep >= 0 && list[keep]) list[keep].focus({ preventScroll: true });
    else this._focusFirst(node);
  };
  Menus.prototype._focusFirst = function (node) {
    var f = node.querySelector('[data-focus]:not([disabled])') || node.querySelector('button:not([disabled]), input:not([disabled])');
    if (f && f.focus) f.focus({ preventScroll: true });
  };
  Menus.prototype._unknown = function (name) {
    var self = this;
    return screenEl('unknown', [panel([head(name, 'This screen is not built yet.'),
      btn('Back', { v: 'ink', back: true, onClick: function () { self.close(); } })], 'ik-narrow')]);
  };

  Menus.prototype._key = function (e) {
    var g = this.game || {}, k = e.key;
    if (k === 'Escape' || k === 'Esc') {
      if (this.isOpen) {
        var back = this.layer.querySelector('[data-back]:not([disabled])');
        if (back) back.click();
        else if (this.stack.length > 1) this.close();
        e.preventDefault();
        return;
      }
      if (g.state === 'play') { e.preventDefault(); this._g('pause'); }
      return;
    }
    if (!this.isOpen) return;
    if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
      var ae = DOC.activeElement;
      if (ae && ae.tagName === 'INPUT' && ae.type === 'range' && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
      e.preventDefault();
      this._move(k);
    }
  };
  Menus.prototype._move = function (k) {
    var list = focusables(this.layer);
    if (!list.length) return;
    var cur = DOC.activeElement;
    if (list.indexOf(cur) < 0) { list[0].focus({ preventScroll: true }); return; }
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bestS = Infinity;
    list.forEach(function (n) {
      if (n === cur) return;
      var b = n.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      var dx = bx - ax, dy = by - ay, main, side;
      if (k === 'ArrowDown') { main = dy; side = Math.abs(dx); }
      else if (k === 'ArrowUp') { main = -dy; side = Math.abs(dx); }
      else if (k === 'ArrowRight') { main = dx; side = Math.abs(dy); }
      else { main = -dx; side = Math.abs(dy); }
      if (main <= 2) return;
      var s = main + side * 2;
      if (s < bestS) { bestS = s; best = n; }
    });
    if (best) best.focus({ preventScroll: true });
  };

  // ---------- title ----------
  Menus.prototype._sTitle = function (d) {
    var self = this;
    var slots = d && d.slots ? this._slots(d.slots) : this._slots();
    var list = SLOT_IDS.map(function (id) { return slots[id]; }).filter(Boolean)
      .sort(function (a, b) { return (b.saved || 0) - (a.saved || 0); });
    var newest = list[0] || null;
    var free = 0;
    for (var i = 0; i < SLOT_IDS.length; i++) if (!slots[SLOT_IDS[i]]) { free = SLOT_IDS[i]; break; }

    var s = h('div', 'ik-screen ik-s-title');
    var col = h('div', 'ik-tcol');
    var logo = h('div', 'ik-logo');
    logo.innerHTML = LOGO_SVG;
    col.appendChild(logo);

    var menu = h('div', 'ik-tmenu');
    if (newest) {
      var lvl = newest.level | 0 || 1;
      menu.appendChild(continueBtn({ title: this._levelTitle(lvl, newest),
        meta: fmtInt(newest.gems) + ' gems · ' + ago(newest.saved),
        onClick: function () { self._g('continueSlot', [newest.id]); } }));
      var cards = h('div', 'ik-cards');
      list.forEach(function (sl) { cards.appendChild(self._slotCard(sl, {})); });
      menu.appendChild(cards);
    }
    menu.appendChild(btn('New game', { v: newest ? 'paper' : 'teal', splat: !newest,
      onClick: function () { if (free) self._g('newGame', [free]); else self.open('continue', { mode: 'replace' }); } }));
    menu.appendChild(btn('Trail map', { v: 'paper', onClick: function () { self.open('trail'); } }));
    menu.appendChild(btn('Garage', { v: 'paper', onClick: function () { self.open('garage'); } }));
    menu.appendChild(btn('Settings', { v: 'ink', onClick: function () { self.open('settings'); } }));
    col.appendChild(menu);
    s.appendChild(col);
    return s;
  };

  // A save card: main button continues (or replaces) the slot, Delete asks first.
  Menus.prototype._slotCard = function (slot, o) {
    var self = this;
    var lvl = slot.level | 0 || 1;
    var th = themeOf(this._def(lvl, slot));
    var card = h('div', 'ik-plate ik-card');
    var pf = h('div', 'pf ik-card-in');
    card.appendChild(pf);
    var strip = h('span', 'ik-card-strip');
    strip.style.background = th && th.palette ? th.palette.main : '#8ED2FF';
    pf.appendChild(strip);
    var go = h('button', 'ik-card-go');
    go.type = 'button';
    go.appendChild(h('span', 'ik-disp ik-card-t', 'Level ' + lvl + (th ? ' · ' + th.name : '')));
    go.appendChild(h('span', 'ik-txt ik-card-s', fmtInt(slot.gems) + ' gems · ' + ago(slot.saved)));
    go.setAttribute('aria-label', 'Save slot ' + slot.id + ', level ' + lvl);
    var del = h('button', 'ik-card-del ik-txt', 'Delete');
    del.type = 'button';
    del.setAttribute('aria-label', 'Delete save slot ' + slot.id);
    pf.appendChild(go);
    pf.appendChild(del);

    function ask(text, label, v, action) {
      pf.innerHTML = '';
      pf.classList.add('ik-card-asking');
      pf.appendChild(strip);
      pf.appendChild(h('div', 'ik-card-q ik-txt', text));
      pf.appendChild(h('div', 'ik-card-acts', [
        btn('Cancel', { v: 'paper', cls: 'ik-btn-sm', focus: true, back: true, onClick: function () { self._render(); } }),
        btn(label, { v: v, cls: 'ik-btn-sm', onClick: action })
      ]));
    }
    var lost = 'Level ' + lvl + ' and its ' + fmtInt(slot.gems) + ' gems are lost. This cannot be undone.';
    go.addEventListener('click', function () {
      if (o.replace) ask('Replace save slot ' + slot.id + '? ' + lost, 'Replace', 'red',
        function () { self._g('newGame', [slot.id]); });
      else if (o.onOpen) o.onOpen(slot);
      else self._g('continueSlot', [slot.id]);
    });
    del.addEventListener('click', function () {
      ask('Delete save slot ' + slot.id + '? ' + lost, 'Delete', 'red',
        function () { self._g('deleteSlot', [slot.id]); self._render(); });
    });
    return card;
  };

  Menus.prototype._sContinue = function (d) {
    var self = this, slots = this._slots(), replace = d.mode === 'replace';
    var list = h('div', 'ik-cards ik-cards--wide');
    SLOT_IDS.forEach(function (id) {
      var sl = slots[id];
      if (sl) list.appendChild(self._slotCard(sl, { replace: replace }));
      else list.appendChild(h('div', 'ik-plate ik-card ik-card--empty', h('div', 'pf ik-card-in', h('span', 'ik-txt ik-card-empty', 'Save slot ' + id + ' is empty'))));
    });
    return screenEl('continue', [panel([
      head(replace ? 'Replace a save' : 'Continue',
        replace ? 'All three save slots are full. Pick one to replace; its progress is lost.' : 'Pick a save to continue.'),
      list,
      h('div', 'ik-actions', [btn('Back', { v: 'ink', back: true, onClick: function () { self.close(); } })])
    ], 'ik-wide')]);
  };

  // ---------- trail ----------
  Menus.prototype._sTrail = function () {
    var self = this, save = this.game.save || null;
    var highest = save ? (save.highest | 0) : 0;
    var best = (save && save.best) || {};
    var cols = (root.innerWidth || 1024) < 600 ? 2 : 5;
    var maxN = Math.max(20, highest + 5);
    var map = h('div', 'ik-map ik-cols-' + cols);
    var svgWrap = h('div', 'ik-trail-svg');
    svgWrap.innerHTML = '<svg class="ik-trail" aria-hidden="true"><path d=""/></svg>';
    map.appendChild(svgWrap);
    var sheet = h('div', 'ik-sheet');
    var prev = null;
    for (var n = 1; n <= maxN; n++) {
      var def = this._def(n, save), th = themeOf(def);
      var row = Math.floor((n - 1) / cols), col = (n - 1) % cols;
      if (row % 2 === 1) col = cols - 1 - col;
      var cell = h('div', 'ik-cell');
      cell.style.gridRow = String(row + 1);
      cell.style.gridColumn = String(col + 1);
      cell.style.background = th && th.palette ? th.palette.main : '#D9D2C0';
      var tname = th ? th.name : 'Generated';
      if (tname !== prev) { cell.appendChild(h('span', 'ik-cell-l ik-disp' + (tname.length > 12 ? ' ik-cell-l--long' : ''), tname)); prev = tname; }
      var cleared = n <= highest, next = n === highest + 1, boss = !!(def && typeof def.boss === 'string');
      var state = cleared ? 'cleared' : next ? 'next' : 'locked';
      var node = h('button', 'ik-plate ik-node ik-node--' + state + (boss ? ' ik-node--boss' : ''));
      node.type = 'button';
      node.setAttribute('aria-label', 'Level ' + n + (th ? ', ' + th.name : '') + (cleared ? ', cleared' : next ? ', next' : ', locked'));
      var inner = h('span', 'pf ik-node-in');
      if (boss) inner.appendChild(iconWrap(Icons().boss(def.boss), 'ik-node-sil'));
      else inner.appendChild(h('span', 'ik-disp ik-num ik-node-n', String(n)));
      node.appendChild(inner);
      node.addEventListener('click', (function (num) {
        return function () { self._trailSel = num; self._fillSheet(sheet, num, save, highest, best); };
      })(n));
      cell.appendChild(node);
      if (cleared) cell.appendChild(h('span', 'ik-num ik-node-b', best[n] ? clock(best[n]) : 'Cleared'));
      map.appendChild(cell);
    }
    var sel = this._trailSel && this._trailSel <= maxN ? this._trailSel : Math.min(highest + 1, maxN);
    this._fillSheet(sheet, sel, save, highest, best);
    var scr = screenEl('trail', [
      h('div', 'ik-bar-top', [h('h2', 'ik-disp ik-h', 'Trail map'),
        btn('Back', { v: 'ink', back: true, cls: 'ik-btn-sm', onClick: function () { self.close(); } })]),
      legend(), h('div', 'ik-map-wrap', [h('div', 'ik-map-scroll', [map]), h('div', 'ik-cap ik-scroll-note', 'Scroll map ↓ · Select a level for details')]), sheet
    ]);
    root.requestAnimationFrame(function () { self._drawTrail(map); });
    return scr;
  };
  Menus.prototype._fillSheet = function (box, n, save, highest, best) {
    var self = this;
    box.innerHTML = '';
    var def = this._def(n, save), th = themeOf(def);
    var cleared = n <= highest, next = n === highest + 1;
    var sub;
    if (cleared) sub = best[n] ? 'Best time ' + clock(best[n]) : 'Cleared';
    else if (next) sub = 'Next on the trail';
    else sub = 'Clear level ' + (n - 1) + ' to unlock it';
    if (def && typeof def.boss === 'string') {
      var B = dataObj('BOSSES')[def.boss];
      if (B) sub += '. Boss: ' + B.name;
    }
    var acts = h('div', 'ik-actions');
    if (cleared) acts.appendChild(btn('Replay', { v: 'teal', sub: '50% gems',
      onClick: function () { self.clear(); self._g('replayLevel', [n]); } }));
    else if (next) acts.appendChild(btn('Play level ' + n, { v: 'teal', splat: true,
      onClick: function () { self.clear(); self._g('startLevel', [n]); } }));
    acts.appendChild(btn('Close', { v: 'ink', onClick: function () { box.innerHTML = ''; } }));
    box.appendChild(panel([h('div', 'ik-sheet-t ik-disp', 'Level ' + n + (th ? ' · ' + th.name : '')),
      h('p', 'ik-txt ik-sub', sub), acts], 'ik-sheet-p'));
  };
  Menus.prototype._drawTrail = function (map) {
    if (!map || !map.isConnected) return;
    var nodes = map.querySelectorAll('.ik-node');
    var svg = map.querySelector('.ik-trail');
    if (!svg || !nodes.length) return;
    var mr = map.getBoundingClientRect(), d = '';
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      d += (i ? 'L' : 'M') + (r.left - mr.left + r.width / 2).toFixed(1) + ' ' + (r.top - mr.top + r.height / 2).toFixed(1) + ' ';
    }
    svg.setAttribute('width', String(mr.width));
    svg.setAttribute('height', String(mr.height));
    svg.querySelector('path').setAttribute('d', d);
  };

  // ---------- garage ----------
  Menus.prototype._sGarage = function () {
    var self = this, save = this.game.save || null, tab = this._garTab || 'loadout';
    var seg = h('div', 'ik-seg');
    seg.setAttribute('role', 'tablist');
    [['loadout', 'Loadout'], ['upgrades', 'Upgrades']].forEach(function (t) {
      var on = tab === t[0];
      var b = h('button', 'ik-seg-b' + (on ? ' on' : ''), t[1]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.addEventListener('click', function () { self._garTab = t[0]; self._render(); });
      seg.appendChild(b);
    });
    var top = h('div', 'ik-bar-top', [h('h2', 'ik-disp ik-h', 'Garage'), seg,
      btn('Back', { v: 'ink', back: true, cls: 'ik-btn-sm', onClick: function () { self.close(); } })]);
    var body;
    if (tab === 'loadout') {
      var left = h('div', 'ik-gcol');
      GARAGE_CLASSES.forEach(function (cls) {
        var plates = h('div', 'ik-gplates');
        garageItems(cls).forEach(function (it) { plates.appendChild(self._wplate(it, save)); });
        left.appendChild(h('div', 'ik-grow', [h('div', 'ik-grow-l ik-disp', CLASS_LABEL[cls]), plates]));
      });
      body = h('div', 'ik-two ik-garage', [panel([left], 'ik-gpanel'), this._garDetail(save)]);
    } else {
      body = this._upgradeList();
    }
    return screenEl('garage', [top, body]);
  };
  Menus.prototype._wplate = function (it, save) {
    var self = this, g = this.game;
    var owned = it.unlock !== null && it.unlock <= ownedLimit(save);
    var equipped = !!g.loadout && g.loadout[it.cls] === it.id;
    var sel = this._garSel === it.id;
    var b = h('button', 'ik-plate ik-wplate' + (owned ? '' : ' locked') + (equipped ? ' on' : '') + (sel ? ' sel' : ''));
    b.type = 'button';
    var status = owned ? (equipped ? 'Equipped' : 'Tap to equip') : 'Unlocks at level ' + it.unlock;
    var pf = h('span', 'pf ik-wplate-in');
    pf.appendChild(iconWrap(it.grenade ? Icons().grenade(it.id) : Icons().weapon(it.cls), 'ik-wplate-ico'));
    pf.appendChild(h('span', 'ik-disp ik-wplate-n', owned ? it.name : 'Locked'));
    pf.appendChild(h('span', 'ik-txt ik-wplate-s', status));
    b.appendChild(pf);
    b.setAttribute('aria-label', (owned ? it.name : 'Locked') + ', ' + status);
    b.addEventListener('click', function () {
      self._garSel = it.id;
      if (owned && !equipped) self._g('equipWeapon', [it.cls, it.id]);
      self._render();
    });
    return b;
  };
  Menus.prototype._garDetail = function (save) {
    var self = this, g = this.game;
    var id = this._garSel || (g.loadout && (g.loadout.pistol || g.loadout.smg)) || 'pip';
    var it = findGarageItem(id);
    if (!it) return panel([head('Garage', 'Pick a weapon to see its stats.')], 'ik-gdetail');
    var owned = it.unlock !== null && it.unlock <= ownedLimit(save);
    var equipped = !!g.loadout && g.loadout[it.cls] === it.id;
    var kids = [
      h('div', 'ik-gd-meta ik-txt', CLASS_LABEL[it.cls] + (it.grenade ? ' · hold to cook' : ' · slot ' + (it.data.slot || ''))),
      h('h2', 'ik-disp ik-gd-name', owned ? it.name : 'Locked'),
      h('p', 'ik-txt ik-sub', owned ? (it.data.desc || '') : 'Unlocks at level ' + it.unlock + '.')
    ];
    if (owned) {
      var rows = it.grenade ? grenadeRows(it.data) : weaponRows(it.data);
      kids.push(h('div', 'ik-stats', rows.map(function (r) { return statBar(r.k, r.frac, r.txt); })));
    }
    if (owned && !equipped) kids.push(h('div', 'ik-actions', [btn('Equip', { v: 'teal', splat: true,
      onClick: function () { self._g('equipWeapon', [it.cls, it.id]); self._render(); } })]));
    else kids.push(h('div', 'ik-actions', [h('span', 'ik-tag ik-disp', equipped ? 'Equipped' : 'Locked')]));
    return panel(kids, 'ik-gdetail');
  };
  Menus.prototype._upgradeList = function () {
    var g = this.game, lv = g.upgrades || {};
    var ups = data('UPGRADES').slice().sort(function (a, b) { return ((lv[b.id] | 0) > 0) - ((lv[a.id] | 0) > 0); });
    var owned = ups.filter(function (u) { return (lv[u.id] | 0) > 0; }).length;
    var list = h('div', 'ik-ulist');
    ups.forEach(function (u) { list.appendChild(upgradeRow(u, lv[u.id] | 0)); });
    return panel([head('Upgrades', owned + ' of ' + ups.length + ' owned. Upgrades stay with this save.'), list], 'ik-wide');
  };

  // ---------- level intro ----------
  Menus.prototype._beginLevel = function () {
    this._introTimer = null;
    this.clear();
    this._g('beginPlay');
  };
  Menus.prototype._sIntro = function (d) {
    var self = this, g = this.game;
    var n = (d.level && d.level.n) || g.levelIndex || 1;
    var def = d.level || this._def(n, g.save) || {};
    var th = themeOf(def);
    var zones = (def.zones && def.zones.length) || 0;
    var kids = [
      h('div', 'ik-intro-k ik-disp', 'Level ' + n),
      h('div', 'ik-intro-t ik-disp', th ? th.name : 'The trail'),
      h('p', 'ik-txt ik-sub', zones + (zones === 1 ? ' zone' : ' zones') + (def.boss ? ' and a boss arena' : ''))
    ];
    newCards(def).forEach(function (c) { kids.push(c); });
    kids.push(h('div', 'ik-intro-bar', h('div', 'ik-intro-fill')));
    kids.push(btn('Go', { v: 'teal', splat: true, focus: true, onClick: function () { self._beginLevel(); } }));
    this._introTimer = root.setTimeout(function () {
      if (self.current === 'levelintro') self._beginLevel();
    }, 4200);
    return screenEl('levelintro', [panel(kids, 'ik-intro')]);
  };

  // ---------- pause ----------
  Menus.prototype._sPause = function (d) {
    var self = this, g = this.game;
    var zone = d.zone || 1, zones = d.zones || 1;
    if (!d.zone) {
      var z = g.zones || {};
      zones = Math.max(1, z.zoneCount | 0);
      zone = clamp((z.current | 0) + 1, 1, zones);
    }
    var level = d.level || g.levelIndex || 1, gems = d.gems != null ? d.gems : g.gems;
    var info = 'Level ' + level + ' · Zone ' + zone + ' of ' + zones + ' · ' + fmtInt(gems) + ' gems';
    var left = panel([
      head('Paused', info),
      h('div', 'ik-actions ik-stack', [
        btn('Resume', { v: 'teal', splat: true, focus: true, back: true, onClick: function () { self.clear(); self._g('resume'); } }),
        btn('Restart level', { v: 'paper', onClick: function () { self.clear(); self._g('restartLevel'); } }),
        btn('Settings', { v: 'paper', onClick: function () { self.open('settings'); } }),
        btn('Trail map', { v: 'paper', onClick: function () { self.open('trail'); } }),
        btn('Quit to title', { v: 'ink', onClick: function () { self.clear(); self._g('returnToTitle'); } })
      ])
    ], 'ik-narrow');
    var right = panel([h('div', 'ik-disp ik-h2', 'Controls'), controlsList()], 'ik-controls');
    return screenEl('pause', [h('div', 'ik-two ik-pause', [left, right])]);
  };

  // ---------- results ----------
  // Data from resultsData() (via open or updateResults): level, theme, boss, time, kills,
  // corePct, deaths, gems, robotsGems, clearBonus, noDeathBonus, totalGems, canDouble.
  Menus.prototype._sResults = function (d) {
    var self = this, g = this.game;
    var R = d && d.level !== undefined ? d : (this._results || {});
    var T = dataObj('THEMES'), th = R.theme ? T[R.theme] : null;
    var total0 = R.totalGems != null ? R.totalGems : R.gems;
    var stamp = R.boss ? h('span', 'ik-stamp ik-disp', 'Boss down') : null;
    var stats = h('div', 'ik-table', [kvRow('Time', clock(R.time)), kvRow('Kills', fmtInt(R.kills)),
      kvRow('Core hits', (R.corePct | 0) + '%'), kvRow('Deaths', fmtInt(R.deaths))]);
    var breakdown = h('div', 'ik-gbreak', [kvRow('Robots', '+' + fmtInt(R.robotsGems)),
      kvRow('Clear bonus', '+' + fmtInt(R.clearBonus)), kvRow('No-death bonus', '+' + fmtInt(R.noDeathBonus))]);
    var total = h('div', 'ik-total', [h('div', 'ik-cap', 'Gems earned'),
      h('div', 'ik-disp ik-num ik-total-n', [iconWrap(Icons().gem('chip')), fmtInt(total0)])]);
    var acts = h('div', 'ik-actions', [btn('Upgrade bench', { v: 'teal', focus: true,
      onClick: function () { self._g('openBench'); } })]);
    if (R.canDouble) {
      acts.appendChild(btn('Double gems', { v: 'paper', sub: '+' + fmtInt(total0) + ' with an ad',
        onClick: function () { self._g('doubleGems'); } }));
    }
    var grid = h('div', 'ik-two ik-res-grid', [panel([stats], 'ik-narrow'), panel([breakdown, total], 'ik-narrow')]);
    var title = 'Level ' + (R.level || g.levelIndex || 1) + ' cleared';
    return screenEl('results', [panel([head(title, th ? th.name : (R.theme || '')), stamp, grid, acts], 'ik-wide')]);
  };

  // ---------- upgrade bench ----------
  Menus.prototype._sBench = function (d) {
    var self = this, g = this.game;
    var B = d && d.cards ? d : (g.bench || {});
    var cards = B.cards || [], gems = (B.gems != null ? B.gems : g.gems) | 0, lv = g.upgrades || {};
    var rp = B.rerollCost != null ? B.rerollCost : rerollPrice(B.buys | 0), I = Icons();
    var grid = h('div', 'ik-bgrid');
    cards.forEach(function (u) {
      var l = (u.level != null ? u.level : lv[u.id]) | 0;
      var cost = u.price != null ? u.price : priceOf(u, l);
      var can = l < (u.max | 0) && gems >= cost;
      var card = h('div', 'ik-plate ik-plate--paper ik-ucard');
      var pf = h('div', 'pf ik-ucard-in');
      pf.appendChild(h('span', 'ik-band ' + (CAT_CLASS[u.cat] || 'cat-module'), u.cat || ''));
      pf.appendChild(h('div', 'ik-disp ik-ucard-n', u.name));
      pf.appendChild(h('div', 'ik-txt ik-ucard-e', u.effect || ''));
      // Bench payloads omit formula fields; resolve the authoritative card definition for the value preview.
      var valueData = u;
      if (typeof u.per !== 'number' && !(typeof u.current === 'string' && typeof u.next === 'string')) {
        data('UPGRADES').some(function (def) { if (def.id !== u.id) return false; valueData = def; return true; });
      }
      pf.appendChild(h('div', 'ik-txt ik-ucard-v', cardValue(valueData, l)));
      pf.appendChild(h('div', 'ik-ucard-foot', [pipsRow(pipCount(u), l), h('span', 'ik-cap ik-num', l + '/' + (u.max | 0))]));
      pf.appendChild(btn('Buy for ' + fmtInt(cost), { v: 'ink', cls: 'ik-buy', disabled: !can,
        onClick: function () { self._g('buyUpgrade', [u.id]); } }));
      card.appendChild(pf);
      grid.appendChild(card);
    });
    if (!cards.length) grid.appendChild(h('p', 'ik-txt ik-sub', 'Nothing left to buy in this run. Go on to the next level.'));
    var top = h('div', 'ik-bar-top', [h('h2', 'ik-disp ik-h', 'Upgrade bench'),
      h('div', 'ik-disp ik-num ik-gemtot', [iconWrap(I.gem('chip')), fmtInt(gems)])]);
    // Reroll and Save gems are secondary; Next level is the one primary plate. Save gems leaves the bench too (brief 5.11).
    var acts = h('div', 'ik-bbar', [
      btn('Reroll ' + fmtInt(rp), { v: 'paper', cls: 'ik-bsec', disabled: gems < rp, onClick: function () { self._g('rerollBench'); } }),
      btn('Save gems', { v: 'ink', cls: 'ik-bsec', onClick: function () { self._g('saveAndNext'); } }),
      btn('Next level', { v: 'teal', cls: 'ik-bpri', splat: true, focus: true, onClick: function () { self._g('saveAndNext'); } })
    ]);
    return screenEl('bench', [panel([top, grid, acts], 'ik-wide')]);
  };

  // ---------- fail ----------
  Menus.prototype._sFail = function (d) {
    var self = this, g = this.game, F = g.fail || d || {};
    var ads = !!(g.platform && g.platform.ads);
    var acts = h('div', 'ik-actions');
    acts.appendChild(btn('Retry level', { v: 'teal', splat: true, focus: true,
      onClick: function () { self.clear(); self._g('restartLevel'); } }));
    if (ads) acts.appendChild(btn('Revive', { v: 'paper', sub: 'Watch an ad, once',
      disabled: !!(F.reviveUsed || g.reviveUsed), onClick: function () { self._g('revive'); } }));
    acts.appendChild(btn('Trail map', { v: 'ink', onClick: function () { self.open('trail'); } }));
    var sub = 'Level ' + (F.level || g.levelIndex || 1) + ' is out of retries. Retry the level from its start, or go back to the trail.' +
      (ads ? ' Revive once with an ad.' : '');
    return screenEl('fail', [panel([head('Out of retries', sub), acts], 'ik-narrow ik-fail')]);
  };

  // ---------- settings ----------
  Menus.prototype._sSettings = function () {
    var self = this, S = this.game.settings || this._settings || {};
    function val(k) { return S[k] !== undefined ? S[k] : DEFAULTS[k]; }
    function put(k, v) { self._g('setSetting', [k, v]); }
    var pct = function (v) { return v.toFixed(1); };
    var rows = [
      switchRow('Sound effects', 'sfx', val, put),
      sliderRow('Mouse sensitivity', 'mouseSens', 0.1, 3, 0.1, val, pct, put),
      sliderRow('Touch look sensitivity', 'touchSens', 0.1, 3, 0.1, val, pct, put),
      sliderRow('Field of view', 'fov', 70, 100, 1, val, function (v) { return Math.round(v) + '°'; }, put),
      switchRow('Invert Y', 'invertY', val, put),
      segRow('Graphics', 'graphics', [['auto', 'Auto'], ['high', 'High'], ['low', 'Low']], val, put),
      switchRow('Screen shake', 'shake', val, put),
      switchRow('Head bob', 'headBob', val, put),
      switchRow('Reduce flash', 'reduceFlash', val, put)
    ];
    var acts = h('div', 'ik-actions', [
      btn('Reset progress', { v: 'red', onClick: function () { self.open('reset'); } }),
      btn('Back', { v: 'ink', back: true, onClick: function () { self.close(); } })
    ]);
    return screenEl('settings', [panel([head('Settings'), h('div', 'ik-rows', rows), acts], 'ik-wide')]);
  };

  // ---------- reset, rotate, controls, click to resume ----------
  Menus.prototype._sReset = function () {
    var self = this;
    var acts = h('div', 'ik-actions', [
      btn('Cancel', { v: 'paper', back: true, focus: true, onClick: function () { self.close(); } }),
      btn('Delete everything', { v: 'red', onClick: function () {
        self.clear();
        self._g('resetProgress');
        self.open('title', {}, { reset: true });
      } })
    ]);
    return screenEl('reset', [panel([head('Reset all progress?',
      'Delete all 3 save slots and your settings? This cannot be undone.'), acts], 'ik-narrow ik-danger')]);
  };
  Menus.prototype._sRotate = function () {
    var self = this;
    return screenEl('rotate', [panel([
      h('div', 'ik-rot-ico', ICON_PHONE),
      head('Turn for a wider view', 'Turn your phone sideways for a wider view. Gameplay still works upright.'),
      h('div', 'ik-actions', [btn('Keep playing', { v: 'teal', splat: true, focus: true, back: true,
        onClick: function () { self.close(); } })])
    ], 'ik-narrow')]);
  };
  Menus.prototype._sControls = function () {
    var self = this;
    return screenEl('controls', [panel([head('Controls'), controlsList(),
      h('div', 'ik-actions', [btn('Back', { v: 'ink', back: true, onClick: function () { self.close(); } })])], 'ik-narrow')]);
  };
  Menus.prototype._sClick = function () {
    var self = this;
    return screenEl('clickresume', [panel([
      head('Click to resume', 'Ads release the mouse. Click to keep playing.'),
      h('div', 'ik-actions', [btn('Click to resume', { v: 'teal', splat: true, focus: true,
        onClick: function () { self.clear(); self._g('resume'); } })])
    ], 'ik-narrow')]);
  };

  // ---------- touch layer ----------
  Menus.prototype._tbtn = function (label, cls) {
    var b = h('div', 'ik-tbtn ik-plate ' + cls);
    var pf = h('div', 'pf', label);
    b.appendChild(pf);
    b._lbl = pf;
    return b;
  };
  Menus.prototype._press = function (action, down) {
    var I = this.game && this.game.input;
    if (I && typeof I.setButton === 'function') I.setButton(action, down);
  };
  Menus.prototype._pressBtn = function (b, action) {
    var self = this;
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* no capture: pointerup still fires on the element */ }
      b.classList.add('down');
      self._press(action, true);
    });
    var up = function () {
      if (!b.classList.contains('down')) return;
      b.classList.remove('down');
      self._press(action, false);
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  };
  Menus.prototype._buildTouch = function () {
    var self = this;
    var ui = h('div', 'ik-touch-ui');
    ui.hidden = true;
    var fire = this._tbtn('Fire', 'ik-tb-fire ik-plate--red');
    var aim = this._tbtn('Aim', 'ik-tb-aim');
    var reload = this._tbtn('Reload', 'ik-tb-reload');
    var jump = this._tbtn('Jump', 'ik-tb-jump');
    var gren = this._tbtn('Grenade', 'ik-tb-gren');
    var swap = this._tbtn('Swap', 'ik-tb-swap');
    var tog = h('span', 'ik-gtog', 'Frag');
    tog.addEventListener('pointerdown', function (e) { e.stopPropagation(); e.preventDefault(); self._toggleGrenade(); });
    gren.appendChild(tog);
    this._gtog = tog;
    this._aimLbl = aim._lbl;
    var pause = h('button', 'ik-tb-pause ik-plate ik-v-ink');
    pause.type = 'button';
    pause.appendChild(h('span', 'pf ik-disp', 'Pause'));
    pause.addEventListener('click', function () { self._g('pause'); });

    this._pressBtn(fire, 'fire');
    this._pressBtn(aim, 'aim');
    this._pressBtn(reload, 'reload');
    this._pressBtn(jump, 'jump');
    this._pressBtn(gren, 'grenade');

    swap.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { swap.setPointerCapture(e.pointerId); } catch (err) { /* see _pressBtn */ }
      swap.classList.add('down');
      self._swapDown = true;
      self._radSel = -1;
      clearTimeout(self._swapT);
      self._swapT = root.setTimeout(function () { self._openRadial(swap); }, 220);
    });
    swap.addEventListener('pointermove', function (e) { if (self._radOpen) self._radHover(e.clientX, e.clientY); });
    var endSwap = function () {
      if (!self._swapDown) return;
      self._swapDown = false;
      swap.classList.remove('down');
      clearTimeout(self._swapT);
      if (self._radOpen) {
        var idx = self._radSel;
        self._closeRadial();
        if (idx >= 0) self._w('equip', [idx]);
      } else {
        self._w('cycle', [1]);
      }
    };
    swap.addEventListener('pointerup', endSwap);
    swap.addEventListener('pointercancel', endSwap);

    [fire, aim, reload, jump, gren, swap, pause].forEach(function (b) { ui.appendChild(b); });
    DOC.body.appendChild(ui);
    this.touchEl = ui;

    var radial = h('div', 'ik-radial');
    radial.hidden = true;
    DOC.body.appendChild(radial);
    this.radialEl = radial;
  };
  Menus.prototype._openRadial = function (anchor) {
    var self = this, loadout = (this.game && this.game.loadout) || {};
    var r = anchor.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var box = this.radialEl;
    box.innerHTML = '';
    this._radItems = [];
    CLASSES.forEach(function (cls, i) {
      var id = loadout[cls];
      var w = id ? weaponById(id) : null;
      var it = h('div', 'ik-ri' + (id ? '' : ' off'));
      it.appendChild(iconWrap(Icons().weapon(cls)));
      it.appendChild(h('span', 'ik-ri-l', w ? w.name : CLASS_LABEL[cls]));
      var a = (-160 + i * 28) * Math.PI / 180, rad = 120;
      var x = cx + rad * Math.cos(a), y = cy + rad * Math.sin(a);
      it.style.left = (x - 32) + 'px';
      it.style.top = (y - 32) + 'px';
      box.appendChild(it);
      self._radItems.push({ el: it, ok: !!id, x: x, y: y });
    });
    box.hidden = false;
    this._radOpen = true;
    this._radSel = -1;
  };
  Menus.prototype._radHover = function (x, y) {
    var best = -1, bd = Infinity;
    this._radItems.forEach(function (it, i) {
      var d = Math.hypot(x - it.x, y - it.y);
      if (d < bd) { bd = d; best = i; }
    });
    var item = this._radItems[best];
    var sel = item && item.ok && bd < 58 ? best : -1;
    if (sel === this._radSel) return;
    if (this._radSel >= 0) this._radItems[this._radSel].el.classList.remove('hot');
    if (sel >= 0) this._radItems[sel].el.classList.add('hot');
    this._radSel = sel;
  };
  Menus.prototype._closeRadial = function () {
    if (this.radialEl) this.radialEl.hidden = true;
    this._radOpen = false;
    this._radSel = -1;
  };
  Menus.prototype._toggleGrenade = function () {
    var W = this.game && this.game.weapons;
    var cur = (W && W.grenade) || this.gid;
    this.gid = cur === 'frag' ? 'flash' : 'frag';
    this._w('setGrenade', [this.gid]);
    this._gtog.textContent = this.gid === 'flash' ? 'Flash' : 'Frag';
  };
  // Runs every frame: shows the touch layer during play, relabels Aim, offers the rotate hint once.
  Menus.prototype._frame = function () {
    if (!this.touchEl) return;
    var g = this.game || {};
    var touch = !!(g.input && g.input.isMobile) || !!(NS.ui.isTouch && NS.ui.isTouch());
    var show = touch && g.state === 'play' && !this.isOpen;
    if (this.touchEl.hidden === show) this.touchEl.hidden = !show;
    if (!show) {
      if (this._radOpen) this._closeRadial();
      if (this._swapDown) { this._swapDown = false; clearTimeout(this._swapT); }
      return;
    }
    var W = g.weapons || {};
    var cls = (W.current && W.current.cls) || '';
    var al = cls === 'melee' ? 'Block' : cls === 'sniper' ? 'Scope' : 'Aim';
    if (this._aimTxt !== al) { this._aimTxt = al; this._aimLbl.textContent = al; }
    var gl = (W.grenade || this.gid) === 'flash' ? 'Flash' : 'Frag';
    if (this._gtogTxt !== gl) { this._gtogTxt = gl; this._gtog.textContent = gl; }
    if (!this._rotSeen && DOC.documentElement.classList.contains('ik-portrait')) {
      this._rotSeen = true;
      storedFlag('inkbolt.rotateHint', true);
      this.open('rotate', {});
    }
  };

  NS.ui.Menus = Menus;
})(typeof window !== 'undefined' ? window : globalThis);
