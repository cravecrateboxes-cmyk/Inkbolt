/* INKBOLT — throwables (brief 5.3). Q throws the selected can. */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var GRENADES = [
    {
      id: 'frag', name: 'Frag Can', slot: 7, unlockLevel: 4,
      damage: 150, radius: 5, fuse: 2.2, throwSpeed: 18, throwUp: 4,
      selfMul: 0.35, selfCap: 35, blind: false, bounce: 0.35, carry: 3,
      falloffKind: 'linear', color: '#C9CFD6', accent: '#D9663B',
      desc: 'Tin can packed with bolts. Five metre blast, hurts you too.'
    },
    {
      id: 'flash', unlockId: 'popflash', name: 'Pop Flash', slot: 8, unlockLevel: 6,
      damage: 10, radius: 10, fuse: 1.5, throwSpeed: 18, throwUp: 4,
      selfMul: 0, selfCap: 0, blind: 3.5, blindClose: 1.5, bounce: 0.4, carry: 2,
      bossStagger: 1.0, bossImmunity: 20, playerRadius: 12, playerAngle: 70,
      playerHold: 1.6, playerFade: 1.5, falloffKind: 'flash',
      color: '#FFF1D6', accent: '#12C7B6',
      desc: 'Paper-white pop. Blinds robots for three and a half seconds.'
    }
  ];

  var byId = {};
  for (var i = 0; i < GRENADES.length; i++) {
    byId[GRENADES[i].id] = GRENADES[i];
    if (GRENADES[i].unlockId) byId[GRENADES[i].unlockId] = GRENADES[i];
  }
  try {
    Object.defineProperty(GRENADES, 'byId', { value: byId, enumerable: false });
  } catch (e) { GRENADES.byId = byId; }

  NS.data.GRENADES = GRENADES;
  if (typeof module === 'object' && module.exports) module.exports = GRENADES;
})(typeof window !== 'undefined' ? window : globalThis);
