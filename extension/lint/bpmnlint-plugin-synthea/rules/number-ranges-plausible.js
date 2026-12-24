const { nearestReportableId, valueProblems } = require('../lib/values');

/**
 * SYN-40 — number-ranges-plausible.
 *
 * Numbers that are almost certainly a typo, although the Synthea wiki (Generic Module Framework)
 * does not say that Synthea rejects them:
 *  - refills are a whole number and not negative; a dosage amount, frequency and period are above 0;
 *    a prescription duration is not negative;
 *  - the time until death and the duration of a procedure are not negative (the value of a
 *    'Death' and of a 'Procedure' state);
 *  - a uniform distribution has low <= high; a Gaussian one a standard deviation of at least 0 and
 *    min <= max, an exponential one a mean above 0.
 *
 * The limits are in extension/src/core/ranges.mjs (level `warning`), which the properties panel and
 * the converter ask as well. The numbers Synthea cannot use at all are errors, of the converter
 * (`VALUE_OUT_OF_RANGE`) and of the rule number-ranges-valid (SYN-44): a probability, a
 * probability default and an allergy reaction severity outside 0 to 1, a negative delay, a negative
 * age or time in a condition, a delay or value range whose low value is above the high value.
 * Probabilities that sum to more than 1 are SYN-16.
 *
 * A negative time until death and a negative duration of a procedure are warnings on purpose: the
 * Synthea wiki does not say that Synthea rejects them, so the module is still written.
 *
 * Left out on purpose: "a Symptom value is between 0 and 100". The wiki says so (and contradicts
 * itself, "1-100" in one place), but the lung cancer module of Synthea itself uses 250 and 350, and
 * the pathway in examples/lung-cancer/ uses them as well.
 */
module.exports = function() {

  function check(node, reporter) {
    for (const problem of valueProblems(node)) {
      if (problem.kind === 'number' && problem.level === 'warning') {
        reporter.report(nearestReportableId(node), problem.message);
      }
    }
  }

  return { check };
};
