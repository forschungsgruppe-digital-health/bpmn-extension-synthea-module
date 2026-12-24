const { nearestReportableId, valueProblems } = require('../lib/values');

/**
 * SYN-38 — time-unit-valid.
 *
 * A unit of time is one of years, months, weeks, days, hours, minutes or seconds, in lower case
 * (Synthea wiki, Generic Module Framework: Basics, "Time units"; "milliseconds" is not in the list).
 * Checked where a unit of time is meant: the unit of a Delay, of a prescription's dosage period and
 * duration, of the age in an Age condition, of "within" in a PriorState condition, and of the value
 * on a Death or Procedure state (the time until death, the duration of the procedure). The unit of an Observation, Symptom or
 * VitalSign value is a unit of measurement ("mg/dL", "mmHg"); any text is valid there.
 *
 * The fields are free text in the model, so a typo ("day", "Years", "mins") is valid XML and would
 * only fail when Synthea loads the module.
 *
 * The fields and the units are in extension/src/core/ranges.mjs (the states whose value is a time
 * are 'Death' and 'Procedure'), which the converter asks as well
 * (its error `TIME_UNIT_UNKNOWN` is this rule, so the lint reports it once, here).
 */
module.exports = function() {

  function check(node, reporter) {
    for (const problem of valueProblems(node)) {
      if (problem.kind === 'unit') {
        reporter.report(nearestReportableId(node), problem.message);
      }
    }
  }

  return { check };
};
