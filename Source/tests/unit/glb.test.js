'use strict';
/* Blender GLB families: every node, socket and action name the game asks for exists
 * (brief 3.4: "the unit tests check every name the game asks for exists"). Reads the
 * GLB JSON chunk only, so it runs in Node without WebGL or the meshopt decoder. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ASSETS = path.join(__dirname, '../../assets');
const W = require('../../src/data/weapons.js');
require('../../src/data/enemies.js');
require('../../src/data/bosses.js');
const BM = require('../../src/assets/bosmodels.js');
const DATA = globalThis.INK.data;

function readGlb(file) {
  const buf = fs.readFileSync(path.join(ASSETS, file));
  assert.equal(buf.readUInt32LE(0), 0x46546C67, file + ' is a GLB');
  const len = buf.readUInt32LE(12);
  assert.equal(buf.readUInt32LE(16), 0x4E4F534A, file + ' starts with a JSON chunk');
  const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
  return { json, size: buf.length };
}

function index(json) {
  const nodes = new Map();
  json.nodes.forEach((n, i) => nodes.set(n.name, Object.assign({ index: i }, n)));
  const anims = new Set((json.animations || []).map((a) => a.name));
  const children = (name) => (nodes.get(name).children || []).map((i) => json.nodes[i]);
  return { nodes, anims, children };
}

function commonChecks(json, size, maxKB) {
  for (const ext of ['KHR_mesh_quantization']) {
    assert.ok((json.extensionsRequired || []).includes(ext), ext + ' required');
  }
  assert.equal(json.materials.length, 1, 'one palette material per family');
  assert.equal(json.images.length, 1, 'one palette texture per family');
  const s = json.samplers[json.textures[0].sampler];
  assert.equal(s.magFilter, 9728, 'palette uses nearest filtering');
  assert.ok(size / 1024 <= maxKB, 'GLB within the brief size target (' + (size / 1024).toFixed(0) + ' KB)');
  assert.ok(!json.cameras && !json.extensions?.KHR_lights_punctual, 'no cameras or lights');
}

const ROBOTS = { crawler: 'CRAWLER', gunner: 'GUNNER', bomber: 'BOMBER', tosser: 'TOSSER', shieldbot: 'SHIELDBOT',
  drone: 'DRONE', bruiser: 'BRUISER', hive: 'HIVE' };

test('fps-bots.glb: every robot, part, socket and action', () => {
  const { json, size } = readGlb('fps-bots.glb');
  commonChecks(json, size, 600);
  const ix = index(json);
  const enemyIds = Object.keys(DATA.ENEMIES || {});
  for (const id of enemyIds) assert.ok(ROBOTS[id], 'enemy ' + id + ' has a GLB robot');
  for (const [id, up] of Object.entries(ROBOTS)) {
    const root = 'BOT_' + up;
    assert.ok(ix.nodes.has(root), root);
    const kids = ix.children(root);
    const parts = kids.filter((n) => n.extras && n.extras.part);
    assert.ok(parts.some((n) => n.name === root + '_Body'), root + '_Body');
    for (const n of parts) {
      assert.ok(/^BOT_[A-Z]+_[A-Z][a-z]+(_\d+)?$/.test(n.name), 'part name ' + n.name);
      assert.ok(n.extras.role, n.name + ' has a role');
      assert.ok((n.children || []).some((c) => json.nodes[c].mesh !== undefined), n.name + ' carries a mesh');
    }
    for (const s of ['CORE', 'GUN', 'LAMP']) assert.ok(ix.nodes.has(root + '_' + s), root + '_' + s + ' socket');
    for (const a of ['Idle', 'Walk', 'Windup', 'Attack', 'Hit', 'Death']) assert.ok(ix.anims.has(up + '_' + a), up + '_' + a);
  }
  assert.ok(ix.nodes.has('BOT_CRAWLER_Leg_3'), 'crawler has four leg instances');
});

test('fps-weapons.glb: all 15 weapons with parts, sockets and actions; gloves and throwables', () => {
  const { json, size } = readGlb('fps-weapons.glb');
  commonChecks(json, size, 1200);
  const ix = index(json);
  const list = W.WEAPONS || DATA.WEAPONS;
  assert.equal(list.length, 15);
  for (const w of list) {
    const up = w.id.toUpperCase();
    const root = 'WPN_' + up;
    assert.ok(ix.nodes.has(root), root);
    assert.ok(ix.nodes.has(root + '_Body'), root + '_Body');
    for (const s of ['MUZZLE', 'HAND_R', 'HAND_L']) assert.ok(ix.nodes.has(root + '_' + s), root + '_' + s);
    assert.ok(ix.anims.has(up + '_Idle'), up + '_Idle');
    if (w.cls !== 'melee') {
      assert.ok(ix.nodes.has(root + '_Mag'), root + '_Mag (detachable magazine or shell)');
      for (const s of ['EJECT', 'MAG']) assert.ok(ix.nodes.has(root + '_' + s), root + '_' + s);
      for (const a of ['Fire', 'Reload', 'Draw']) assert.ok(ix.anims.has(up + '_' + a), up + '_' + a);
      const reload = json.animations.find((a) => a.name === up + '_Reload');
      const times = reload.samplers.map((sm) => json.accessors[sm.input].max[0]);
      const len = Math.max(...times);
      const want = w.shellReload ? w.reload : w.reload;
      assert.ok(Math.abs(len - want) < 0.05, up + '_Reload length ' + len.toFixed(2) + ' = reload ' + want);
    }
    if (w.cls === 'sniper' || w.id === 'longtom') assert.ok(ix.nodes.has(root + '_SCOPE'), root + '_SCOPE');
  }
  for (const n of ['ARMS_GloveR', 'ARMS_GloveL', 'ARMS_FistR', 'THR_FRAG_Body', 'THR_FLASH_Body',
    'PRJ_ROCKET_Body', 'PRJ_JAR_Body', 'PRJ_BOLT_Body', 'PKP_GEM_CHIP_Body', 'PKP_GEM_SHARD_Body', 'PKP_GEM_CORE_Body',
    'PKP_AMMO_Body', 'PKP_HEALTH_Body', 'PKP_CRATE_Body', 'PKP_PEDESTAL_Body']) assert.ok(ix.nodes.has(n), n);
});

test('fps-bosses.glb: every boss and every part the boss AI looks up', () => {
  const { json, size } = readGlb('fps-bosses.glb');
  commonChecks(json, size, 800);
  const ix = index(json);
  const GLB = { skimmer: 'SKIMMER', tank: 'TANK', colossus: 'COLOSSUS', compactor: 'COMPACTOR' };
  for (const id of BM.ids) {
    const root = 'BOSS_' + GLB[id];
    assert.ok(ix.nodes.has(root), root);
    for (const part of BM.parts[id]) assert.ok(ix.nodes.has(root + '_' + part), root + '_' + part);
    assert.ok(ix.nodes.has(root + '_CORE'), root + '_CORE');
  }
  const bossIds = Object.keys(DATA.BOSSES || {});
  for (const id of bossIds) assert.ok(GLB[id], 'boss ' + id + ' has a GLB model');
});
