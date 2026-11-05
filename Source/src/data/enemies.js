/* INKBOLT — robot table (brief 5.7). Keyed by id, costs used by the generator. */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var ENEMIES = {
    crawler: {
      id: 'crawler', name: 'Crawler', firstLevel: 1, cost: 1,
      hp: 30, speed: 5.0, radius: 0.45, height: 0.85, coreHeight: 0.55, flying: false,
      attack: 'lunge', damage: 8, windup: 0.35, cooldown: 0.9, range: 1.6,
      keepDist: null, gems: 'chip', gemCount: 1, extraChips: 0, danger: 1,
      packMin: 3, packMax: 6, zigzag: true, color: '#C9CFD6', accent: '#D9663B',
      desc: 'Dented tin can on four spring legs. Comes in packs and zigzags.'
    },
    gunner: {
      id: 'gunner', name: 'Gunner', firstLevel: 2, cost: 2,
      hp: 55, speed: 3.0, radius: 0.55, height: 1.4, coreHeight: 1.0, flying: false,
      attack: 'volley', damage: 6, bolts: 3, boltSpeed: 22, boltDamage: 6,
      windup: 0.55, cooldown: 1.6, range: 16, keepDist: [8, 16],
      gems: 'chip', gemCount: 2, extraChips: 0, danger: 2,
      usesCover: true, color: '#4FA36A', accent: '#15121C',
      desc: 'Wheelie bin with a pipe gun. Three dodgeable bolts, keeps its distance.'
    },
    bomber: {
      id: 'bomber', name: 'Bomber', firstLevel: 3, cost: 1.5,
      hp: 25, speed: 4.2, radius: 0.45, height: 0.9, coreHeight: 0.5, flying: false,
      attack: 'explode', damage: 35, blastRadius: 3, fuse: 0.6,
      windup: 0.6, cooldown: 0, range: 1.8, keepDist: null,
      gems: 'chip', gemCount: 2, extraChips: 0, danger: 2,
      hurtsRobots: true, color: '#3E86D8', accent: '#F0443A',
      desc: 'Fizzing bottle on a roller. Rushes, flashes, and pops. Its blast hurts robots too.'
    },
    tosser: {
      id: 'tosser', name: 'Tosser', firstLevel: 4, cost: 2.5,
      hp: 60, speed: 2.6, radius: 0.6, height: 1.2, coreHeight: 0.7, flying: false,
      attack: 'lob', damage: 20, puddleDps: 5, puddleRadius: 2.5, puddleTime: 2.0,
      lobAhead: 0.8, windup: 0.8, cooldown: 2.2, range: 18, keepDist: [8, 16],
      gems: 'chip', gemCount: 3, extraChips: 0, danger: 3,
      color: '#F08A2E', accent: '#15121C',
      desc: 'Jar-head catapult on treads. Red rings mark where the ink lands.'
    },
    drone: {
      id: 'drone', name: 'Drone', firstLevel: 6, cost: 2,
      hp: 35, speed: 4.5, radius: 0.5, height: 0.6, coreHeight: 0.3, flying: true, hover: 3.0,
      attack: 'droneVolley', damage: 5, bolts: 4, boltSpeed: 18, boltDamage: 5,
      windup: 0.4, cooldown: 1.4, range: 14, keepDist: [8, 14],
      gems: 'chip', gemCount: 3, extraChips: 0, danger: 2,
      rotors: true, color: '#E2483D', accent: '#15121C',
      desc: 'Soda can with a four-rotor lid. Strafes and bursts from three metres up.'
    },
    shieldbot: {
      id: 'shieldbot', name: 'Shieldbot', firstLevel: 7, cost: 4,
      hp: 90, shield: 150, speed: 2.4, radius: 0.7, height: 1.5, coreHeight: 0.9, flying: false,
      attack: 'bash', damage: 18, windup: 0.6, cooldown: 1.2, range: 2.0, keepDist: null,
      gems: 'shard', gemCount: 1, extraChips: 0, danger: 3,
      shieldArc: 120, shieldBreakByAxe: true, color: '#7D8796', accent: '#FF8A3D',
      desc: 'Steel bucket behind a stop-sign shield. Flank it, grenade it, or axe it.'
    },
    bruiser: {
      id: 'bruiser', name: 'Bruiser', firstLevel: 8, cost: 6,
      hp: 260, speed: 2.2, chargeSpeed: 9.0, radius: 1.0, height: 2.2, coreHeight: 1.3, flying: false,
      attack: 'slam', damage: 25, chargeDamage: 30, slamRadius: 3.0,
      windup: 0.9, cooldown: 1.8, range: 3.0, keepDist: null,
      gems: 'shard', gemCount: 1, extraChips: 3, danger: 5,
      staggerOnlyCharged: true, chargeTell: 0.9, color: '#2F7F5E', accent: '#15121C',
      desc: 'Dumpster on piston legs. Slams or charges down a scrape line.'
    },
    hive: {
      id: 'hive', name: 'Bin Hive', firstLevel: 11, cost: 7,
      hp: 200, speed: 0, radius: 0.8, height: 1.6, coreHeight: 1.0, flying: false,
      attack: 'hiveSpawn', damage: 0, windup: 0.8, cooldown: 6.0, range: 0, keepDist: null,
      spawnEvery: 6.0, maxChildren: 3, childType: 'crawler',
      gems: 'shard', gemCount: 2, extraChips: 0, danger: 4,
      stationary: true, openLidDuringSpawn: true, color: '#6E7480', accent: '#12C7B6',
      desc: 'Overflowing trash can, bolted down. Its lid flips open to spit Crawlers.'
    }
  };

  // Brief 5.7 scaling. HP rises to 3.34x at level 40, then +0.03 per level.
  function hpAtLevel(level) {
    var L = Math.max(1, Number(level) || 1);
    if (L <= 40) return 1 + 0.06 * (L - 1);
    return 3.34 + 0.03 * (L - 40);
  }

  function damageAtLevel(level) {
    var L = Math.max(1, Number(level) || 1);
    return Math.min(3, 1 + 0.04 * (L - 1));
  }

  var ENEMY_SCALE = { hpAt: hpAtLevel, damageAt: damageAtLevel };

  NS.data.ENEMIES = ENEMIES;
  NS.data.ENEMY_SCALE = ENEMY_SCALE;
  if (typeof module === 'object' && module.exports) module.exports = ENEMIES;
})(typeof window !== 'undefined' ? window : globalThis);
