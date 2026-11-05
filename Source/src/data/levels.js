/* INKBOLT — levels 1 to 20 (brief 6). Index 0 is level 1.
 * zones[] are ZONE_TEMPLATES ids in play order; on boss levels the last id is
 * the arena. mix is the total robot count for the whole level; Zones distributes
 * it across the level's zones.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var LEVELS = [
    {
      n: 1, theme: 'bedroom', tiny: true, boss: null,
      zones: ['bd_spill', 'bd_doorway', 'bd_hall'],
      mix: { crawler: 18 },
      unlocks: ['pip'], time: 210
    },
    {
      n: 2, theme: 'backyard', tiny: true, boss: null,
      zones: ['by_fence', 'by_shed', 'by_hose'],
      mix: { crawler: 16, gunner: 4 },
      unlocks: [], time: 240
    },
    {
      n: 3, theme: 'kitchen', tiny: true, boss: null,
      zones: ['kt_counters', 'kt_island', 'kt_pantry'],
      mix: { crawler: 14, gunner: 6, bomber: 3 },
      unlocks: ['buzz'], time: 270
    },
    {
      n: 4, theme: 'classroom', tiny: true, boss: null,
      zones: ['cr_desks', 'cr_globe', 'open_symmetry', 'courtyard'],
      mix: { crawler: 14, gunner: 6, bomber: 4, tosser: 2 },
      unlocks: ['frag'], time: 300
    },
    {
      n: 5, theme: 'pool', tiny: false, boss: 'skimmer',
      zones: ['pl_deck', 'pl_shallow', 'courtyard', 'boss_pool'],
      mix: { crawler: 12, gunner: 6, bomber: 4, tosser: 2 },
      unlocks: ['rivet'], time: 480
    },
    {
      n: 6, theme: 'mountains', tiny: false, boss: null,
      zones: ['mt_slope', 'mt_cabin', 'open_symmetry', 'courtyard'],
      mix: { crawler: 12, gunner: 6, bomber: 4, tosser: 3, drone: 4 },
      unlocks: ['popflash'], time: 330
    },
    {
      n: 7, theme: 'hospital', tiny: false, boss: null,
      zones: ['hp_ward', 'hp_corridor', 'tight_corridors', 'open_symmetry'],
      mix: { crawler: 12, gunner: 6, bomber: 4, tosser: 2, drone: 4, shieldbot: 2 },
      unlocks: ['katana'], time: 360
    },
    {
      n: 8, theme: 'toytown', tiny: false, boss: null,
      zones: ['tt_crossing', 'tt_lot', 'courtyard', 'open_symmetry'],
      mix: { crawler: 12, gunner: 8, bomber: 4, tosser: 3, drone: 4, shieldbot: 2, bruiser: 1 },
      unlocks: ['handcannon'], time: 390
    },
    {
      n: 9, theme: 'arctic', tiny: false, boss: null,
      zones: ['ar_floe', 'ar_igloo', 'mt_slope', 'spiral_vault'],
      mix: { crawler: 12, gunner: 8, bomber: 5, tosser: 3, drone: 5, shieldbot: 3, bruiser: 2 },
      unlocks: ['needle'], time: 420
    },
    {
      n: 10, theme: 'military', tiny: false, boss: 'tank',
      zones: ['ml_parade', 'ml_hangar', 'tight_corridors', 'boss_base'],
      mix: { crawler: 12, gunner: 8, bomber: 5, tosser: 4, drone: 4, shieldbot: 3, bruiser: 2 },
      unlocks: ['whisk'], time: 540
    },
    {
      n: 11, theme: 'carpark', tiny: false, boss: null,
      zones: ['cp_lot', 'cp_ramp', 'tt_lot', 'courtyard', 'tight_corridors'],
      mix: { crawler: 14, gunner: 8, bomber: 6, tosser: 4, drone: 5, shieldbot: 3, bruiser: 2, hive: 1 },
      unlocks: ['triplet'], time: 450
    },
    {
      n: 12, theme: 'stockpile', tiny: false, boss: null,
      zones: ['sp_aisles', 'sp_produce', 'wh_docks', 'open_symmetry', 'courtyard'],
      mix: { crawler: 16, gunner: 8, bomber: 6, tosser: 4, drone: 6, shieldbot: 4, bruiser: 2, hive: 1 },
      unlocks: ['cancannon'], time: 480
    },
    {
      n: 13, theme: 'construction', tiny: false, boss: null,
      zones: ['cn_frame', 'cn_yard', 'spiral_vault', 'open_symmetry', 'tight_corridors'],
      mix: { crawler: 14, gunner: 10, bomber: 6, tosser: 5, drone: 6, shieldbot: 4, bruiser: 3, hive: 1 },
      unlocks: ['longtom'], time: 480
    },
    {
      n: 14, theme: 'bowling', tiny: false, boss: null,
      zones: ['bw_lanes', 'bw_back', 'tight_corridors', 'open_symmetry', 'courtyard'],
      mix: { crawler: 14, gunner: 10, bomber: 6, tosser: 4, drone: 6, shieldbot: 5, bruiser: 3, hive: 2 },
      unlocks: ['fireaxe'], time: 480
    },
    {
      n: 15, theme: 'warehouse', tiny: false, boss: 'colossus',
      zones: ['wh_docks', 'wh_freezer', 'sp_aisles', 'open_symmetry', 'boss_warehouse'],
      mix: { crawler: 14, gunner: 8, bomber: 6, tosser: 4, drone: 6, shieldbot: 4, bruiser: 2, hive: 1 },
      unlocks: [], time: 540
    },
    {
      n: 16, theme: 'rooftops', tiny: false, boss: null,
      zones: ['rf_tanks', 'rf_bridge', 'spiral_vault', 'courtyard', 'open_symmetry'],
      mix: { crawler: 16, gunner: 10, bomber: 6, tosser: 5, drone: 8, shieldbot: 5, bruiser: 3, hive: 2 },
      unlocks: ['twintap'], time: 480
    },
    {
      n: 17, theme: 'arcade', tiny: false, boss: null,
      zones: ['ac_cabs', 'ac_pit', 'tight_corridors', 'open_symmetry', 'courtyard'],
      mix: { crawler: 16, gunner: 10, bomber: 7, tosser: 5, drone: 8, shieldbot: 5, bruiser: 4, hive: 2 },
      unlocks: ['hornet'], time: 480
    },
    {
      n: 18, theme: 'drain', tiny: false, boss: null,
      zones: ['dr_pipes', 'dr_channel', 'spiral_vault', 'tight_corridors', 'open_symmetry', 'courtyard'],
      mix: { crawler: 18, gunner: 10, bomber: 8, tosser: 5, drone: 8, shieldbot: 6, bruiser: 4, hive: 2 },
      unlocks: ['brick'], time: 510
    },
    {
      n: 19, theme: 'junkyard', tiny: false, boss: null,
      zones: ['jy_stacks', 'jy_crane', 'spiral_vault', 'open_symmetry', 'tight_corridors', 'courtyard'],
      mix: { crawler: 18, gunner: 12, bomber: 8, tosser: 6, drone: 8, shieldbot: 6, bruiser: 5, hive: 3 },
      unlocks: [], time: 510
    },
    {
      n: 20, theme: 'recycling', tiny: false, boss: 'compactor',
      zones: ['rc_conveyors', 'rc_bales', 'spiral_vault', 'open_symmetry', 'boss_pit'],
      mix: { crawler: 16, gunner: 10, bomber: 8, tosser: 6, drone: 8, shieldbot: 6, bruiser: 4, hive: 2 },
      unlocks: [], time: 540
    }
  ];

  function levelAt(n) {
    n = Math.floor(Number(n) || 1);
    if (n >= 1 && n <= LEVELS.length) return LEVELS[n - 1];
    return null;
  }

  NS.data.LEVELS = LEVELS;
  NS.data.levelAt = levelAt;
  if (typeof module === 'object' && module.exports) module.exports = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
