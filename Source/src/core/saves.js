/* INKBOLT — save slots & settings (pure-ish; every DOM/localStorage use is guarded)
 * 3 slots under inkbolt.slot1..3, a .bak copy of the previous value written
 * before every write, corrupt JSON falling back to the backup, and a v1 schema
 * migration. Falls back to an in-memory store when localStorage is unavailable
 * or throws (private mode, file:// quirks, Node tests).
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.core = NS.core || {};

  var PREFIX = 'inkbolt.';
  var SLOT_COUNT = 3;
  var VERSION = 1;

  var DEFAULT_SETTINGS = {
    sfx: true,
    mouseSens: 1.0,
    touchSens: 1.0,
    fov: 85,
    invertY: false,
    graphics: 'auto',
    shake: true,
    headBob: true,
    reduceFlash: false
  };

  var DEFAULT_LOADOUT = {
    pistol: 'pip',
    smg: null,
    rifle: null,
    sniper: null,
    rocket: null,
    melee: null,
    grenade: 'frag'
  };

  // ---------------------------------------------------------------- storage
  function memoryStore() {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      key: function (i) { return Object.keys(data)[i] || null; },
      get length() { return Object.keys(data).length; },
      _data: data
    };
  }

  var _store = null;

  function tryLocalStorage() {
    try {
      if (typeof root === 'undefined' || !root) return null;
      var ls = root.localStorage;
      if (!ls) return null;
      var probe = PREFIX + '__probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch (e) {
      return null;
    }
  }

  function store() {
    if (_store) return _store;
    var ls = tryLocalStorage();
    if (ls) {
      _store = {
        getItem: function (k) { try { return ls.getItem(k); } catch (e) { return null; } },
        setItem: function (k, v) { try { ls.setItem(k, v); } catch (e) { /* quota/denied */ } },
        removeItem: function (k) { try { ls.removeItem(k); } catch (e) { /* denied */ } },
        key: function (i) { try { return ls.key(i); } catch (e) { return null; } },
        get length() { try { return ls.length; } catch (e) { return 0; } }
      };
    } else {
      _store = memoryStore();
    }
    return _store;
  }

  // Test / platform hook. Pass null to re-resolve (e.g. after CrazyGames data init).
  function setStorage(backend) {
    _store = backend || null;
  }

  function useMemory() {
    _store = memoryStore();
    return _store;
  }

  // ---------------------------------------------------------------- helpers
  function slotKey(i) { return PREFIX + 'slot' + i; }
  function settingsKey() { return PREFIX + 'settings'; }

  function readRaw(key) {
    try { return store().getItem(key); } catch (e) { return null; }
  }

  function writeRaw(key, text) {
    try {
      store().setItem(key, text);
      return true;
    } catch (e) {
      return false;
    }
  }

  function parseJSON(text) {
    if (!text) return null;
    try {
      var v = JSON.parse(text);
      return v && typeof v === 'object' ? v : null;
    } catch (e) {
      return null;
    }
  }

  // Read key, falling back to key.bak if the value is missing or corrupt.
  function readObject(key) {
    var raw = readRaw(key);
    var obj = parseJSON(raw);
    if (obj) return obj;
    var bak = readRaw(key + '.bak');
    var obj2 = parseJSON(bak);
    if (obj2) {
      // Repair the live key so the next load is fast and consistent.
      writeRaw(key, JSON.stringify(obj2));
      return obj2;
    }
    return null;
  }

  // Back up the previous value, then write the new one.
  function writeObject(key, obj) {
    var prev = readRaw(key);
    if (prev != null) writeRaw(key + '.bak', prev);
    return writeRaw(key, JSON.stringify(obj));
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function intOr(v, fallback) {
    var n = Math.floor(Number(v));
    return isFinite(n) ? n : fallback;
  }

  function randomSeed() {
    try {
      if (root.crypto && root.crypto.getRandomValues) {
        var a = new Uint32Array(1);
        root.crypto.getRandomValues(a);
        return a[0] >>> 0;
      }
    } catch (e) { /* ignore */ }
    return ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  // ---------------------------------------------------------------- schema
  function defaultSlot(id) {
    return {
      v: VERSION,
      id: id,
      level: 1,
      highest: 0,
      gems: 0,
      upgrades: {},
      loadout: clone(DEFAULT_LOADOUT),
      stats: { kills: 0, deaths: 0, time: 0, coreHits: 0 },
      seed: randomSeed(),
      saved: Date.now()
    };
  }

  // Fill in anything an older or partial slot is missing. Keeps unknown fields.
  function migrate(raw, id) {
    if (!raw || typeof raw !== 'object') return null;
    var s = clone(raw);
    s.v = VERSION;
    s.id = intOr(s.id, id);
    if (s.id < 1 || s.id > SLOT_COUNT) s.id = id;
    s.level = Math.max(1, intOr(s.level, 1));
    s.highest = Math.max(0, intOr(s.highest, Math.max(0, s.level - 1)));
    s.gems = Math.max(0, intOr(s.gems, 0));
    if (!s.upgrades || typeof s.upgrades !== 'object') s.upgrades = {};
    var cleanUp = {};
    for (var k in s.upgrades) {
      if (!Object.prototype.hasOwnProperty.call(s.upgrades, k)) continue;
      var lvl = Math.max(0, intOr(s.upgrades[k], 0));
      if (lvl > 0) cleanUp[k] = lvl;
    }
    s.upgrades = cleanUp;
    if (!s.loadout || typeof s.loadout !== 'object') s.loadout = clone(DEFAULT_LOADOUT);
    else {
      var lo = clone(DEFAULT_LOADOUT);
      for (var c in s.loadout) {
        if (Object.prototype.hasOwnProperty.call(s.loadout, c)) lo[c] = s.loadout[c];
      }
      s.loadout = lo;
    }
    if (!s.stats || typeof s.stats !== 'object') s.stats = { kills: 0, deaths: 0, time: 0, coreHits: 0 };
    s.stats.kills = Math.max(0, intOr(s.stats.kills, 0));
    s.stats.deaths = Math.max(0, intOr(s.stats.deaths, 0));
    s.stats.time = Math.max(0, intOr(s.stats.time, 0));
    s.stats.coreHits = Math.max(0, intOr(s.stats.coreHits, 0));
    // Failed attempts per level (brief 6: robot damage eases after 3 fails).
    var fails = {};
    if (s.fails && typeof s.fails === 'object') {
      for (var fk in s.fails) {
        if (!Object.prototype.hasOwnProperty.call(s.fails, fk)) continue;
        var fv = Math.max(0, intOr(s.fails[fk], 0));
        if (fv > 0) fails[fk] = fv;
      }
    }
    s.fails = fails;
    s.seed = (intOr(s.seed, 0) || randomSeed()) >>> 0;
    s.saved = intOr(s.saved, Date.now());
    return s;
  }

  // ---------------------------------------------------------------- slots
  function newSlot(id) {
    return defaultSlot(id || 1);
  }

  function loadSlot(i) {
    i = intOr(i, 0);
    if (i < 1 || i > SLOT_COUNT) return null;
    var raw = readObject(slotKey(i));
    if (!raw) return null;
    return migrate(raw, i);
  }

  function writeSlot(slot) {
    if (!slot || typeof slot !== 'object') return false;
    var id = intOr(slot.id, 0);
    if (id < 1 || id > SLOT_COUNT) return false;
    var clean = migrate(slot, id);
    if (!clean) return false;
    clean.id = id;
    clean.v = VERSION;
    clean.saved = Date.now();
    // Mutate the caller's object too, so game.save stays in sync.
    for (var k in clean) {
      if (Object.prototype.hasOwnProperty.call(clean, k)) slot[k] = clean[k];
    }
    return writeObject(slotKey(id), clean);
  }

  function deleteSlot(i) {
    i = intOr(i, 0);
    if (i < 1 || i > SLOT_COUNT) return false;
    try {
      store().removeItem(slotKey(i));
      store().removeItem(slotKey(i) + '.bak');
      return true;
    } catch (e) {
      return false;
    }
  }

  function list() {
    var out = [];
    for (var i = 1; i <= SLOT_COUNT; i++) {
      var s = loadSlot(i);
      if (s) out.push(s);
    }
    out.sort(function (a, b) { return (b.saved || 0) - (a.saved || 0); });
    return out;
  }

  // Newest slot, used by the title Continue button.
  function newest() {
    var all = list();
    return all.length ? all[0] : null;
  }

  function firstFreeSlot() {
    for (var i = 1; i <= SLOT_COUNT; i++) if (!loadSlot(i)) return i;
    return 0;
  }

  function hasAny() {
    for (var i = 1; i <= SLOT_COUNT; i++) if (loadSlot(i)) return true;
    return false;
  }

  // Mark a slot as saved now without changing any data.
  function touch(slot) {
    if (!slot) return false;
    slot.saved = Date.now();
    return writeSlot(slot);
  }

  // ---------------------------------------------------------------- settings
  function settings() {
    var raw = readObject(settingsKey());
    var s = clone(DEFAULT_SETTINGS);
    if (raw) {
      for (var k in DEFAULT_SETTINGS) {
        if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, k)) continue;
        if (raw[k] !== undefined && raw[k] !== null) s[k] = raw[k];
      }
    }
    return s;
  }

  function saveSettings(s) {
    var merged = settings();
    if (s) {
      for (var k in s) {
        if (Object.prototype.hasOwnProperty.call(s, k)) merged[k] = s[k];
      }
    }
    writeObject(settingsKey(), merged);
    return merged;
  }

  // ---------------------------------------------------------------- reset
  function resetAll() {
    var keys = [];
    try {
      var st = store();
      var n = st.length || 0;
      for (var i = 0; i < n; i++) {
        var k = st.key(i);
        if (k && k.indexOf(PREFIX) === 0) keys.push(k);
      }
    } catch (e) { /* fall back to the known keys */ }
    // Always remove the known keys, even if enumeration is unavailable.
    for (var s = 1; s <= SLOT_COUNT; s++) {
      keys.push(slotKey(s));
      keys.push(slotKey(s) + '.bak');
    }
    keys.push(settingsKey());
    keys.push(settingsKey() + '.bak');
    keys.push(PREFIX + '__probe__');
    var seen = {};
    for (var j = 0; j < keys.length; j++) {
      if (seen[keys[j]]) continue;
      seen[keys[j]] = true;
      try { store().removeItem(keys[j]); } catch (e) { /* ignore */ }
    }
    return true;
  }

  // ---------------------------------------------------------------- time
  // ago(ms): accepts an elapsed duration, or an absolute timestamp (ms since epoch).
  function ago(ms) {
    var n = Number(ms);
    if (!isFinite(n) || n < 0) return 'just now';
    if (n > 1e12) n = Date.now() - n; // timestamp
    var sec = Math.floor(n / 1000);
    if (sec < 45) return 'just now';
    var min = Math.floor(sec / 60);
    if (min < 1) return 'less than a minute ago';
    if (min === 1) return '1 min ago';
    if (min < 60) return min + ' min ago';
    var hr = Math.floor(min / 60);
    if (hr === 1) return '1 hour ago';
    if (hr < 24) return hr + ' hours ago';
    var days = Math.floor(hr / 24);
    if (days === 1) return '1 day ago';
    if (days < 30) return days + ' days ago';
    var months = Math.floor(days / 30);
    if (months === 1) return '1 month ago';
    return months + ' months ago';
  }

  var api = {
    PREFIX: PREFIX,
    SLOT_COUNT: SLOT_COUNT,
    VERSION: VERSION,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    DEFAULT_LOADOUT: DEFAULT_LOADOUT,
    newSlot: newSlot,
    list: list,
    loadSlot: loadSlot,
    writeSlot: writeSlot,
    deleteSlot: deleteSlot,
    newest: newest,
    firstFreeSlot: firstFreeSlot,
    hasAny: hasAny,
    touch: touch,
    settings: settings,
    saveSettings: saveSettings,
    resetAll: resetAll,
    ago: ago,
    migrate: migrate,
    setStorage: setStorage,
    useMemory: useMemory,
    memoryStore: memoryStore
  };

  NS.core.saves = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
