/* INKBOLT — weapon table (brief 5.2). Values are the shipped starting numbers.
 * 15 weapons (12 guns + 2 melee + the Endless shotgun); the two throwables live
 * in data/grenades.js. Reserve Infinity means the weapon never runs dry.
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var WEAPONS = [
    {
      id: 'pip', name: 'Pip', cls: 'pistol', slot: 1, unlockLevel: 1,
      mode: 'semi', damage: 18, rpm: 300, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 0.8, spreadAim: 0.3, recoilV: 1.2, recoilH: 0.3,
      reload: 1.1, mag: 12, reserve: Infinity, falloff: 'pistol',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'pip', arc: null, range: null,
      desc: 'The reliable starter. Sharp first shot, endless reserve.'
    },
    {
      id: 'handcannon', name: 'Hand Cannon', cls: 'pistol', slot: 1, unlockLevel: 8,
      mode: 'semi', damage: 55, rpm: 110, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 0.5, spreadAim: 0.15, recoilV: 4.0, recoilH: 0.8,
      reload: 2.2, mag: 6, reserve: 36, falloff: 'pistol',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'handcannon', arc: null, range: null,
      desc: 'Six heavy rounds. Big thump, big ring, big hole.'
    },
    {
      id: 'twintap', name: 'Twin Tap', cls: 'pistol', slot: 1, unlockLevel: 16,
      mode: 'burst', damage: 16, rpm: 220, burst: 2, burstGap: 0.06, cycle: 0.2727, pellets: 1,
      spreadHip: 1.0, spreadAim: 0.4, recoilV: 0.9, recoilH: 0.25,
      reload: 1.3, mag: 16, reserve: 96, falloff: 'pistol',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'twintap', arc: null, range: null,
      desc: 'Two-round burst pistol. Double tick, tight group.'
    },
    {
      id: 'buzz', name: 'Buzz', cls: 'smg', slot: 2, unlockLevel: 3,
      mode: 'auto', damage: 11, rpm: 900, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 2.2, spreadAim: 1.2, recoilV: 0.5, recoilH: 0.4,
      reload: 1.6, mag: 30, reserve: 180, falloff: 'smg',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'buzz', arc: null, range: null,
      desc: 'Fast buzz, low rattle. Holds a lane on its own.'
    },
    {
      id: 'whisk', name: 'Whisk', cls: 'smg', slot: 2, unlockLevel: 10,
      mode: 'auto', damage: 8, rpm: 1100, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 3.2, spreadAim: 2.0, recoilV: 0.35, recoilH: 0.6,
      reload: 1.4, mag: 40, reserve: 240, falloff: 'smg',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'whisk', arc: null, range: null,
      desc: 'Compact auto. Thin high buzz, forty rounds, quick hands.'
    },
    {
      id: 'hornet', name: 'Hornet', cls: 'smg', slot: 2, unlockLevel: 17,
      mode: 'auto', damage: 14, rpm: 750, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 1.4, spreadAim: 0.6, recoilV: 0.6, recoilH: 0.25,
      reload: 1.8, mag: 32, reserve: 192, falloff: 'smg',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'hornet', arc: null, range: null,
      desc: 'Precision SMG. Sharp snap, mid thud, tight aimed group.'
    },
    {
      id: 'rivet', name: 'Rivet', cls: 'rifle', slot: 3, unlockLevel: 5,
      mode: 'auto', damage: 22, rpm: 600, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 1.4, spreadAim: 0.4, recoilV: 0.9, recoilH: 0.3,
      reload: 2.0, mag: 30, reserve: 180, falloff: 'rifle',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'rivet', arc: null, range: null,
      desc: 'The all-rounder. Punchy crack and a rivet-gun clank.'
    },
    {
      id: 'triplet', name: 'Triplet', cls: 'rifle', slot: 3, unlockLevel: 11,
      mode: 'burst', damage: 26, rpm: 1000, burst: 3, burstGap: 0.06, cycle: 0.32, pellets: 1,
      spreadHip: 1.0, spreadAim: 0.25, recoilV: 0.8, recoilH: 0.2,
      reload: 2.2, mag: 24, reserve: 144, falloff: 'rifle',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'triplet', arc: null, range: null,
      desc: 'Three-round burst. Rising pitch, one clack at the end.'
    },
    {
      id: 'longtom', name: 'Long Tom', cls: 'rifle', slot: 3, unlockLevel: 13,
      mode: 'semi', damage: 60, rpm: 240, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 0.6, spreadAim: 0.05, recoilV: 2.8, recoilH: 0.4,
      reload: 2.4, mag: 10, reserve: 60, falloff: 'rifle',
      coreMul: 2.0, zoom: 1.5, moveMul: 1.0, sound: 'longtom', arc: null, range: null,
      desc: 'Marksman rifle. Aim to zoom. Core hits bite twice as hard.'
    },
    {
      id: 'brick', name: 'Brick', cls: 'rifle', slot: 3, unlockLevel: 18,
      mode: 'auto', damage: 26, rpm: 500, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 2.0, spreadAim: 0.8, recoilV: 1.1, recoilH: 0.5,
      reload: 3.4, mag: 60, reserve: 240, falloff: 'rifle',
      coreMul: 1.75, zoom: null, moveMul: 0.9, sound: 'brick', arc: null, range: null,
      desc: 'Heavy belt auto. Deep chug, sixty rounds, ten percent slower.'
    },
    {
      id: 'needle', name: 'Needle', cls: 'sniper', slot: 4, unlockLevel: 9,
      mode: 'bolt', damage: 160, rpm: 45, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 4.0, spreadAim: 0.0, recoilV: 6.0, recoilH: 0.2,
      reload: 3.0, mag: 5, reserve: 25, falloff: 'sniper',
      coreMul: 2.5, zoom: 3.5, zoomSpeed: 0.22, pierce: 2, pierceMul: 0.7,
      sway: 0.15, steadyTime: 2.0, moveMul: 1.0, sound: 'needle', arc: null, range: null,
      desc: 'Bolt-action sniper. Scope in, hold your breath, punch a core.'
    },
    {
      id: 'cancannon', name: 'Can Cannon', cls: 'rocket', slot: 5, unlockLevel: 12,
      mode: 'rocket', damage: 140, directDamage: 140, rpm: 40, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 0.3, spreadAim: 0.3, recoilV: 5.0, recoilH: 0.5,
      reload: 2.6, mag: 1, reserve: 8, falloff: 'none',
      splash: 120, splashRadius: 4, splashExp: 0.7, projectileSpeed: 28,
      projectileRadius: 0.15, projectileLife: 2, selfMul: 0.35, selfCap: 35, knockback: 9,
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'cancannon', arc: null, range: null,
      desc: 'Launches a tin rocket. Direct hit plus a wide ink blast.'
    },
    {
      id: 'katana', name: 'Katana', cls: 'melee', slot: 6, unlockLevel: 7,
      mode: 'melee', damage: 45, rpm: 158, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 0, spreadAim: 0, recoilV: 0, recoilH: 0,
      reload: 0, mag: 0, reserve: 0, falloff: 'none',
      coreMul: 1.75, zoom: null, moveMul: 1.05, sound: 'katana',
      arc: 100, range: 2.6, combo: 3, comboWindow: 0.5, comboMul: 1.6,
      windup: 0.08, active: 0.10, recovery: 0.20, blockReduction: 0.6,
      parryWindow: 0.2, lungeRange: 3.2, lungeAngle: 25, lungeDist: 1.2, thirdLunge: 2.0,
      desc: 'Fast three-hit combo, and the only weapon that can parry.'
    },
    {
      id: 'fireaxe', name: 'Fire Axe', cls: 'melee', slot: 6, unlockLevel: 14,
      mode: 'melee', damage: 75, rpm: 80, burst: 1, burstGap: 0, pellets: 1,
      spreadHip: 0, spreadAim: 0, recoilV: 0, recoilH: 0,
      reload: 0, mag: 0, reserve: 0, falloff: 'none',
      coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'fireaxe',
      arc: 70, range: 2.3, windup: 0.18, active: 0.12, recovery: 0.45,
      chargeTime: 0.8, chargeMul: 2, chargeKnockback: 6, shieldBreak: true,
      desc: 'Slow, heavy, and it cracks any shield wide open. Hold to charge.'
    },
    {
      id: 'scrapper', name: 'Scrapper', cls: 'shotgun', slot: 9, unlockLevel: 25,
      mode: 'semi', damage: 9, rpm: 70, burst: 1, burstGap: 0, pellets: 9,
      spreadHip: 6.0, spreadAim: 4.5, recoilV: 3.5, recoilH: 1.0,
      reload: 0.5, mag: 6, reserve: 36, falloff: 'pistol',
      shellReload: true, coreMul: 1.75, zoom: null, moveMul: 1.0, sound: 'scrapper',
      arc: null, range: null,
      desc: 'Nine pellets of scrap. Endless mode only.'
    }
  ];

  // Convenience lookup, non-enumerable so the array stays a clean table.
  var byId = {};
  for (var i = 0; i < WEAPONS.length; i++) byId[WEAPONS[i].id] = WEAPONS[i];
  try {
    Object.defineProperty(WEAPONS, 'byId', { value: byId, enumerable: false });
  } catch (e) { WEAPONS.byId = byId; }

  NS.data.WEAPONS = WEAPONS;
  if (typeof module === 'object' && module.exports) module.exports = WEAPONS;
})(typeof window !== 'undefined' ? window : globalThis);
