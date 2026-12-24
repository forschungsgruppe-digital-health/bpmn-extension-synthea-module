// What a state type is and which condition types combine others, for the rules that ask for a group
// of them. The lists are in extension/src/core/state-types.mjs and condition-types.mjs, which the
// properties panel and the converter ask as well. require() of an ES module: Node >= 22.12
// (bundlers resolve it statically).
const {
  assigning,
  referencing,
  targetingEncounter,
  withCodeSystem
} = require('../../../src/core/state-types.mjs');
const { isCombinator } = require('../../../src/core/condition-types.mjs');

module.exports = { assigning, referencing, targetingEncounter, withCodeSystem, isCombinator };
