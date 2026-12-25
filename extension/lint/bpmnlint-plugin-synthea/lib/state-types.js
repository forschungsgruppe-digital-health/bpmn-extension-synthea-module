// What a state type, a condition type and a choice is, for the rules that ask for a group of them.
// The lists are in extension/src/core (state-types.mjs, condition-types.mjs, choices.mjs), which the
// properties panel and the converter ask as well. require() of an ES module: Node >= 22.12
// (bundlers resolve it statically).
const {
  assigning,
  referencing,
  targetingEncounter,
  waiting,
  withCodeSystem,
  CODE_SYSTEMS_BY_STATE_TYPE,
  CODE_SYSTEM_URIS
} = require('../../../src/core/state-types.mjs');
const { isCombinator, conditionType, operatorsOf } = require('../../../src/core/condition-types.mjs');
const { SET_ATTRIBUTE_VALUE_KINDS } = require('../../../src/core/choices.mjs');

module.exports = {
  assigning,
  referencing,
  targetingEncounter,
  waiting,
  withCodeSystem,
  CODE_SYSTEMS_BY_STATE_TYPE,
  CODE_SYSTEM_URIS,
  isCombinator,
  conditionType,
  operatorsOf,
  SET_ATTRIBUTE_VALUE_KINDS
};
