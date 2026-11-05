/* INKBOLT — 20 theme palettes and kit specs (brief 6).
 * Kinds come from the art-b kit vocabulary (CONTRACT 6.4); anything else falls
 * back to a coloured box there. carpark/warehouse reuse the toytown/stockpile
 * kit family with their own palette, as the brief specifies (18 kits, 20 rows).
 */
(function (root) {
  'use strict';
  var NS = root.INK = root.INK || {};
  NS.data = NS.data || {};

  var THEMES = {
    bedroom: {
      id: 'bedroom', name: "Kid's Bedroom", tiny: true, kitBase: null,
      sky: '#A9DFFF', fog: '#FFE9C9',
      palette: { main: '#8ED2FF', secondary: '#FFB4CF', accent: '#FFD45E', ground: '#C79A6B' },
      kit: {
        wall: 'bookshelf', low: 'books', crate: 'toyblock', container: 'chest',
        landmark: 'bed', decor: ['ball', 'pencil', 'sock']
      },
      blurb: 'Toy box spilled across the rug. Everything here is six times your size.'
    },
    backyard: {
      id: 'backyard', name: 'Backyard', tiny: true, kitBase: null,
      sky: '#9BDCFF', fog: '#DFF4C8',
      palette: { main: '#7FD36B', secondary: '#FFFFFF', accent: '#FF8A3D', ground: '#B98A5A' },
      kit: {
        wall: 'fence', low: 'planter', crate: 'crate1', container: 'shed',
        landmark: 'tree', decor: ['gardenhose', 'ball', 'planter']
      },
      blurb: 'Grass, a fence line and a garden hose coiled like a snake.'
    },
    kitchen: {
      id: 'kitchen', name: 'Kitchen', tiny: true, kitBase: null,
      sky: '#A9E4F7', fog: '#FFF3D6',
      palette: { main: '#FFF0A8', secondary: '#5FC6E8', accent: '#F0443A', ground: '#E9D3B0' },
      kit: {
        wall: 'cabinet', low: 'counter', crate: 'cereal', container: 'fridge',
        landmark: 'sink', decor: ['microwave', 'cereal', 'chair']
      },
      blurb: 'Counters are cliffs, the fridge is a tower, cereal boxes make cover.'
    },
    classroom: {
      id: 'classroom', name: 'Classroom', tiny: true, kitBase: null,
      sky: '#9CD8F2', fog: '#F4E6C6',
      palette: { main: '#2F6B4F', secondary: '#F6D57A', accent: '#FF7FB0', ground: '#D7B98E' },
      kit: {
        wall: 'chalkboard', low: 'desk', crate: 'books', container: 'locker',
        landmark: 'globe', decor: ['chair', 'pencil', 'blackboard']
      },
      blurb: 'Desk rows, a chalkboard and a globe the size of a beach ball to you.'
    },
    pool: {
      id: 'pool', name: 'Pool', tiny: false, kitBase: null,
      sky: '#7FD9FF', fog: '#E4F8FF',
      palette: { main: '#5BD3F0', secondary: '#FFFFFF', accent: '#FF8A3D', ground: '#F6D57A' },
      kit: {
        wall: 'fence', low: 'lounger', crate: 'crate1', container: 'poolslide',
        landmark: 'poolwater', decor: ['umbrella', 'lounger', 'poolslide']
      },
      blurb: 'Deck, slide and lounge chairs around an empty deep end. Watch the hose.'
    },
    mountains: {
      id: 'mountains', name: 'Mountains', tiny: false, kitBase: null,
      sky: '#8FB9EE', fog: '#E7EEF9',
      palette: { main: '#7AA7E0', secondary: '#3F8F6A', accent: '#FF8A3D', ground: '#E8E2D2' },
      kit: {
        wall: 'rock', low: 'snowwall', crate: 'crate1', container: 'cabin',
        landmark: 'pine', decor: ['rock', 'bridge', 'cabin']
      },
      blurb: 'Pine slopes, cabin walls and a rope bridge over a drop.'
    },
    hospital: {
      id: 'hospital', name: 'Hospital', tiny: false, kitBase: null,
      sky: '#C9F3EC', fog: '#F2FBFA',
      palette: { main: '#BFEFE6', secondary: '#FFFFFF', accent: '#F0443A', ground: '#DDE6EA' },
      kit: {
        wall: 'curtain', low: 'hospitalbed', crate: 'crate1', container: 'locker',
        landmark: 'vending', decor: ['curtain', 'chair', 'hospitalbed']
      },
      blurb: 'Wards behind curtains, beds pushed against the walls, a bright vending machine.'
    },
    toytown: {
      id: 'toytown', name: 'Toy Town', tiny: false, kitBase: null,
      sky: '#8ED2FF', fog: '#FFE9C9',
      palette: { main: '#FF8A3D', secondary: '#FF7FB0', accent: '#8A6CD8', ground: '#F6D57A' },
      kit: {
        wall: 'cratebox', low: 'bench', crate: 'crate1', container: 'dumpster',
        landmark: 'watertank', decor: ['billboard', 'lamppost', 'car']
      },
      blurb: 'Shops, billboards and the water tower on purple lattice legs.'
    },
    arctic: {
      id: 'arctic', name: 'Arctic Land', tiny: false, kitBase: null,
      sky: '#CFEFFF', fog: '#F2FCFF',
      palette: { main: '#DFF4FF', secondary: '#7FB8F0', accent: '#FF8A3D', ground: '#FFFFFF' },
      kit: {
        wall: 'snowwall', low: 'iceblock', crate: 'crate1', container: 'igloo',
        landmark: 'rock', decor: ['pine', 'snowwall', 'iceblock']
      },
      blurb: 'Ice floes, igloo huts and snow walls that read white against a pale sky.'
    },
    military: {
      id: 'military', name: 'Military Base', tiny: false, kitBase: null,
      sky: '#A8D7F0', fog: '#EDE6CC',
      palette: { main: '#9FB06A', secondary: '#E8D9A8', accent: '#F0443A', ground: '#C9B68A' },
      kit: {
        wall: 'sandbag', low: 'sandbag', crate: 'cratebox', container: 'hangar',
        landmark: 'watchtower', decor: ['barrel', 'cone', 'sandbag']
      },
      blurb: 'Parade ground, sandbag walls and two hangars with watch towers.'
    },
    carpark: {
      id: 'carpark', name: 'Car Park', tiny: false, kitBase: 'toytown',
      sky: '#8ED2FF', fog: '#FFE9DF',
      palette: { main: '#8ED2FF', secondary: '#FF7FB0', accent: '#FFD45E', ground: '#9AA0AA' },
      kit: {
        wall: 'cratebox', low: 'bench', crate: 'crate1', container: 'car',
        landmark: 'billboard', decor: ['car', 'lamppost', 'sign']
      },
      blurb: 'Painted parking bays, billboards and the long walk between cars.'
    },
    stockpile: {
      id: 'stockpile', name: 'Stockpile Club', tiny: false, kitBase: null,
      sky: '#A8DAFF', fog: '#FFF0D9',
      palette: { main: '#FF6B4A', secondary: '#FFF0A8', accent: '#2F7BEA', ground: '#D9D4C7' },
      kit: {
        wall: 'shelf', low: 'pallet', crate: 'cratebox', container: 'bale',
        landmark: 'conveyor', decor: ['pallet', 'bale', 'sign']
      },
      blurb: 'Warehouse grocery floor: giant aisles, pallet stacks and blue price signs.'
    },
    construction: {
      id: 'construction', name: 'Construction Site', tiny: false, kitBase: null,
      sky: '#9FD4F2', fog: '#F7E7C4',
      palette: { main: '#FFC23A', secondary: '#8A6CD8', accent: '#F0443A', ground: '#C8B9A0' },
      kit: {
        wall: 'girder', low: 'barrel', crate: 'crate1', container: 'mixer',
        landmark: 'crane', decor: ['cone', 'barrel', 'girder']
      },
      blurb: 'Girders, cement mixers and a crane arm across a churned-up yard.'
    },
    bowling: {
      id: 'bowling', name: 'Bowling Alley', tiny: false, kitBase: null,
      sky: '#7C78D8', fog: '#BDB8F2',
      palette: { main: '#2C2A6E', secondary: '#FF7FB0', accent: '#12C7B6', ground: '#E8C68E' },
      kit: {
        wall: 'locker', low: 'ballreturn', crate: 'crate1', container: 'pinrack',
        landmark: 'lane', decor: ['arcadecab', 'ballreturn', 'bench']
      },
      blurb: 'Lanes, pin racks and ball returns under a deep violet ceiling.'
    },
    warehouse: {
      id: 'warehouse', name: 'Stockpile Warehouse', tiny: false, kitBase: 'stockpile',
      sky: '#BFE6FF', fog: '#E8F4FF',
      palette: { main: '#BFE6FF', secondary: '#FF6B4A', accent: '#FFD45E', ground: '#CFCFCF' },
      kit: {
        wall: 'shelf', low: 'pallet', crate: 'cratebox', container: 'bale',
        landmark: 'chutemouth', decor: ['pallet', 'conveyor', 'sign']
      },
      blurb: 'Loading docks and the freezer aisle. Tall shelves make long sightlines.'
    },
    rooftops: {
      id: 'rooftops', name: 'Rooftops', tiny: false, kitBase: null,
      sky: '#8ED2FF', fog: '#FFE3D1',
      palette: { main: '#8ED2FF', secondary: '#FF8A3D', accent: '#8A6CD8', ground: '#BDB3A6' },
      kit: {
        wall: 'acunit', low: 'plank', crate: 'crate1', container: 'dumpster',
        landmark: 'watertank', decor: ['acunit', 'plank', 'pipe']
      },
      blurb: 'Water tanks, AC units and plank bridges between roofs.'
    },
    arcade: {
      id: 'arcade', name: 'Arcade', tiny: false, kitBase: null,
      sky: '#5A4FA8', fog: '#8C7FD0',
      palette: { main: '#3A2F7A', secondary: '#12C7B6', accent: '#FF7FB0', ground: '#5B4F9E' },
      kit: {
        wall: 'arcadecab', low: 'bench', crate: 'crate1', container: 'ballpit',
        landmark: 'ballpit', decor: ['prize', 'arcadecab', 'ballpit']
      },
      blurb: 'Cabinets, a prize counter and a ball pit under pink and teal lights.'
    },
    drain: {
      id: 'drain', name: 'Storm Drain', tiny: false, kitBase: null,
      sky: '#9ED7D0', fog: '#CFE8E4',
      palette: { main: '#6FB7A8', secondary: '#A9C9D6', accent: '#FFC23A', ground: '#7D8C8A' },
      kit: {
        wall: 'pipe', low: 'grate', crate: 'crate1', container: 'pipe',
        landmark: 'chutemouth', decor: ['grate', 'pipe', 'cone']
      },
      blurb: 'Pipes, grates and shallow water in a long concrete channel.'
    },
    junkyard: {
      id: 'junkyard', name: 'Junkyard', tiny: false, kitBase: null,
      sky: '#A8D2F0', fog: '#F7E0C8',
      palette: { main: '#D9663B', secondary: '#8A6CD8', accent: '#F6D57A', ground: '#A6927A' },
      kit: {
        wall: 'carstack', low: 'tyre', crate: 'tyre_stack', container: 'carstack',
        landmark: 'magnet', decor: ['car', 'tyre', 'cone']
      },
      blurb: 'Car stacks, tyre walls and the crane magnet hanging over it all.'
    },
    recycling: {
      id: 'recycling', name: 'Recycling Plant', tiny: false, kitBase: null,
      sky: '#A8E0D8', fog: '#E6F4EC',
      palette: { main: '#4FA36A', secondary: '#12C7B6', accent: '#FFB21E', ground: '#B4BCB8' },
      kit: {
        wall: 'bale', low: 'conveyor', crate: 'cratebox', container: 'chutemouth',
        landmark: 'conveyor', decor: ['bale', 'chutemouth', 'pipe']
      },
      blurb: 'Conveyors, sorting chutes and bale stacks in a square pit.'
    }
  };

  NS.data.THEMES = THEMES;
  if (typeof module === 'object' && module.exports) module.exports = THEMES;
})(typeof window !== 'undefined' ? window : globalThis);
