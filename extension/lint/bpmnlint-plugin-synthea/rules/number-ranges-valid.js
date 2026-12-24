const { nearestReportableId, valueProblems } = require('../lib/values');

/**
 * SYN-44 — number-ranges-valid.
 *
 * Numbers Synthea cannot use, so the converter does not write the module (its error
 * `VALUE_OUT_OF_RANGE` is this rule, so the lint reports it once, here):
 *  - a probability, a probability default and an allergy reaction severity are between 0 and 1;
 *  - a delay is not negative, and a delay range and a value range do not run backwards (the low
 *    value is not above the high value);
 *  - the age in an Age condition and the time of "within" in a PriorState condition are not negative.
 *
 * The limits are in extension/src/core/ranges.mjs (level `error`), which the properties panel and
 * the converter ask as well. The rule needs no converter, so a configuration that extends only
 * `plugin:synthea/all` reports these too. Numbers that are only implausible are SYN-40
 * (number-ranges-plausible); probabilities that sum to more than 1 are SYN-16.
 */
module.exports = function() {

  function check(node, reporter) {
    for (const problem of valueProblems(node)) {
      if (problem.kind === 'number' && problem.level === 'error') {
        reporter.report(nearestReportableId(node), problem.message);
      }
    }
  }

  return { check };
};
