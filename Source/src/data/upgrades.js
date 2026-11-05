/* INKBOLT — Upgrade Bench cards (brief 5.11). 19 cards, three categories. */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var UPGRADES = [
    {
      id: 'dmg', cat: 'Weapon', name: 'Heavy Slugs', max: 6, base: 40,
      effect: '+15% weapon damage', apply: 'damage', per: 0.15, format: 'pct',
      desc: 'Every bullet hits harder. The first card most runs buy.'
    },
    {
      id: 'reload', cat: 'Weapon', name: 'Quick Hands', max: 4, base: 30,
      effect: '+15% reload speed', apply: 'reload', per: 0.15, format: 'pct',
      desc: 'Magazines go in faster, so you spend less time looking at the floor.'
    },
    {
      id: 'recoil', cat: 'Weapon', name: 'Steady Grip', max: 4, base: 30,
      effect: '-15% recoil', apply: 'recoil', per: 0.15, format: 'pct',
      desc: 'The muzzle climbs less. Long bursts stay on the core.'
    },
    {
      id: 'spread', cat: 'Weapon', name: 'Tight Choke', max: 4, base: 30,
      effect: '-12% spread', apply: 'spread', per: 0.12, format: 'pct',
      desc: 'Tighter cones. Hip fire starts to behave like aimed fire.'
    },
    {
      id: 'mag', cat: 'Weapon', name: 'Deep Mags', max: 4, base: 35,
      effect: '+20% magazine size (rounded up)', apply: 'mag', per: 0.2, format: 'pct',
      desc: 'More rounds before the reload. Rounded up, always.'
    },
    {
      id: 'core', cat: 'Weapon', name: 'Core Finder', max: 4, base: 40,
      effect: '+15% core-hit damage', apply: 'core', per: 0.15, format: 'pct',
      desc: 'The weak point pays more. Aim for the glowing bar.'
    },
    {
      id: 'crit', cat: 'Weapon', name: 'Targeting Chip', max: 5, base: 45,
      effect: '+6% chance to deal double damage', apply: 'crit', per: 0.06, format: 'pct',
      desc: 'A lucky chip in the barrel. Double damage, no tell.'
    },
    {
      id: 'blast', cat: 'Weapon', name: 'Blast Wrap', max: 3, base: 45,
      effect: '+20% explosion radius', apply: 'blast', per: 0.2, format: 'pct',
      desc: 'Grenades and rockets reach further. Careful in small rooms.'
    },
    {
      id: 'edge', cat: 'Weapon', name: 'Edge Hone', max: 4, base: 35,
      effect: '+20% melee damage', apply: 'edge', per: 0.2, format: 'pct',
      desc: 'Sharper steel. The axe one-shots more of the small trash.'
    },
    {
      id: 'hp', cat: 'Chassis', name: 'Armor Plating', max: 6, base: 35,
      effect: '+20 max health', apply: 'hp', per: 20, format: 'flat',
      desc: 'Twenty more hit points per level, healed on pickup.'
    },
    {
      id: 'regen', cat: 'Chassis', name: 'Nanite Welders', max: 3, base: 50,
      effect: 'Repair 1.5 health per second after 3 s without damage', apply: 'regen', per: 1.5, format: 'flat',
      desc: 'Stay out of fire for three seconds and the welders go to work.'
    },
    {
      id: 'speed', cat: 'Chassis', name: 'Servo Legs', max: 4, base: 35,
      effect: '+8% move speed', apply: 'speed', per: 0.08, format: 'pct',
      desc: 'Faster feet. Strafe out of a hose sweep without sprinting.'
    },
    {
      id: 'jump', cat: 'Chassis', name: 'Spring Boots', max: 3, base: 40,
      effect: '+15% jump height; level 3 adds a double jump', apply: 'jump', per: 0.15, format: 'pct',
      desc: 'Higher hops. The third level buys a second jump in mid-air.',
      note: 'Double jump at level 3'
    },
    {
      id: 'leech', cat: 'Chassis', name: 'Salvage Protocol', max: 3, base: 45,
      effect: 'Each kill repairs 3 health', apply: 'leech', per: 3, format: 'flat',
      desc: 'Every dead robot patches you up. Small trash becomes a health pack.'
    },
    {
      id: 'magnet', cat: 'Module', name: 'Gem Magnet', max: 3, base: 25,
      effect: '+50% gem pickup range', apply: 'magnet', per: 0.5, format: 'pct',
      desc: 'Gems fly to you from further away. Great after a big wave.'
    },
    {
      id: 'press', cat: 'Module', name: 'Gem Press', max: 5, base: 50,
      effect: '+10% gems from robots', apply: 'press', per: 0.1, format: 'pct',
      desc: 'Every robot pays a little more, rounded down, never below one extra Shard-tier gem.'
    },
    {
      id: 'cans', cat: 'Module', name: 'Spare Cans', max: 3, base: 40,
      effect: '+1 grenade carried (both types)', apply: 'cans', per: 1, format: 'flat',
      desc: 'One more Frag and one more Flash per level start.'
    },
    {
      id: 'flash', cat: 'Module', name: 'Flash Shield', max: 2, base: 25,
      effect: '-30% flash-bang blind time on you', apply: 'flash', per: 0.3, format: 'pct',
      desc: 'Your own Pop Flash blinds you less. Use it close without the penalty.'
    },
    {
      id: 'stamina', cat: 'Module', name: 'Sprint Cells', max: 3, base: 25,
      effect: '+25% sprint stamina', apply: 'stamina', per: 0.25, format: 'pct',
      desc: 'Sprint longer before the bar empties.'
    }
  ];

  var byId = {};
  for (var i = 0; i < UPGRADES.length; i++) byId[UPGRADES[i].id] = UPGRADES[i];
  try {
    Object.defineProperty(UPGRADES, 'byId', { value: byId, enumerable: false });
  } catch (e) { UPGRADES.byId = byId; }

  NS.data.UPGRADES = UPGRADES;
  if (typeof module === 'object' && module.exports) module.exports = UPGRADES;
})(typeof window !== 'undefined' ? window : globalThis);
