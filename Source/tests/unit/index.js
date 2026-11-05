'use strict';
/* Compatibility runner: Node 22 resolves `node --test tests/unit` to this file
 * instead of discovering the directory. Requiring the suites here makes the
 * documented command work; `node --test tests/unit/*.test.js` also works. */
require('./damage.test.js');
require('./data.test.js');
require('./gems.test.js');
require('./glb.test.js');
require('./levelgen.test.js');
require('./saves.test.js');
require('./unlocks.test.js');
require('./upgrades.test.js');
require('./zones.test.js');
