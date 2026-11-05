/* INKBOLT — boss table (brief 5.8). One boss every fifth level. */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var BOSSES = {
    skimmer: {
      id: 'skimmer', name: 'Skimmer', level: 5, hp: 2500,
      gems: { core: 2, shard: 2 }, arena: 'boss_pool', phases: 3,
      mechanic: 'hose', tell: 'Hose nozzles flash Amber, hiss rises for 1.0 s',
      vulnerable: 'Pump lid lifts for 3 s after each sweep',
      phaseThresholds: [0.66, 0.33], shellMul: 0.25, coreMul: 1.5, sniperCoreMul: 2.5,
      sweepTime: 4.0, sweepTell: 1.0, vulnerabilityTime: 3.0,
      hoseHeight: 0.5, waterSlow: 0.4, adds: ['crawler', 'crawler', 'crawler'],
      color: '#5BD3F0', accent: '#FF8A3D',
      desc: 'Pool-cleaner robot built from a pump, hoses and folded lounge chairs.'
    },
    tank: {
      id: 'tank', name: 'Dumpster Tank', level: 10, hp: 4500,
      gems: { core: 3, shard: 3 }, arena: 'boss_base', phases: 3,
      mechanic: 'mortar', tell: 'Mortar tube tilts up with three clanks',
      vulnerable: 'Lid open 5 s after the stacks are gone',
      phaseThresholds: [0.66, 0.33], shellMul: 0.25, coreMul: 1.5, sniperCoreMul: 2.5,
      stacks: 3, stackHp: 400, stackRegrowPhase: 3, lidOpenTime: 5.0,
      shellsMin: 3, shellsMax: 5, shellWarning: 1.2, shellRadius: 3.0, shellDamage: 30,
      adds: ['crawler', 'crawler', 'crawler', 'crawler'],
      color: '#9FB06A', accent: '#F0443A',
      desc: 'Tracked dumpster with three exhaust stacks and a mortar tube.'
    },
    colossus: {
      id: 'colossus', name: 'Cart Colossus', level: 15, hp: 7000,
      gems: { core: 4, shard: 4 }, arena: 'boss_warehouse', phases: 3,
      mechanic: 'charge', tell: 'Wheels spin up with a screech for 1.1 s; the target aisle lights Alert Red',
      vulnerable: 'Conveyor core exposed while stunned',
      phaseThresholds: [0.66, 0.33], shellMul: 0.25, coreMul: 1.5, sniperCoreMul: 2.5,
      chargeTell: 1.1, chargeSpeed: 18, stunTime: 4.0, doubleChargePhase: 3,
      bombDropsPhase: 2, bombEvery: 2.4, bombsPerDrop: 2,
      color: '#FF8A3D', accent: '#8A6CD8',
      desc: 'Giant welded from shopping carts around a checkout conveyor core.'
    },
    compactor: {
      id: 'compactor', name: 'Compactor Prime', level: 20, hp: 11000,
      gems: { core: 6, shard: 6 }, arena: 'boss_pit', phases: 3,
      mechanic: 'magnet', tell: 'Magnet coil glows Pop Teal and hums for 1.0 s; slam ring follows a 1 m body rise',
      vulnerable: 'Crusher plate opens for 3 s after each slam',
      phaseThresholds: [0.66, 0.33], shellMul: 0.25, coreMul: 1.5, sniperCoreMul: 2.5,
      pullSpeed: 4.0, pullTime: 2.5, pullTell: 1.0, slamTell: 1.0,
      slamRingRadius: 8.0, wallsInward: 4.0, vulnerabilityTime: 3.0,
      color: '#4FA36A', accent: '#12C7B6',
      desc: 'Walking trash compactor with a magnet crane arm and a scrap antenna.'
    }
  };

  var BOSS_ROTATION = ['skimmer', 'tank', 'colossus', 'compactor'];

  // After level 20 every fifth level rotates the four bosses with +35% HP per loop.
  function hpMulForLoop(loop) {
    return Math.pow(1.35, Math.max(0, Number(loop) || 0));
  }

  // Loop = one full four-boss rotation (20 levels). Level 25-44 is loop 1,
  // 45-64 is loop 2. bosses.js can call this directly with game.levelIndex.
  function hpMulForLevel(level) {
    var L = Math.max(1, Number(level) || 1);
    if (L < 25) return 1;
    return hpMulForLoop(Math.floor((L - 25) / 20) + 1);
  }

  try {
    Object.defineProperty(BOSSES, 'bossHpMulForLoop', { value: hpMulForLoop, enumerable: false });
    Object.defineProperty(BOSSES, 'bossHpMulForLevel', { value: hpMulForLevel, enumerable: false });
  } catch (e) { BOSSES.bossHpMulForLevel = hpMulForLevel; }
  NS.data.BOSSES = BOSSES;
  NS.data.BOSS_ROTATION = BOSS_ROTATION;
  NS.data.bossHpMulForLoop = hpMulForLoop;
  NS.data.bossHpMulForLevel = hpMulForLevel;
  if (typeof module === 'object' && module.exports) module.exports = BOSSES;
})(typeof window !== 'undefined' ? window : globalThis);
