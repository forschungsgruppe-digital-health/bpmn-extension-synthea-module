const { is } = require('../lib/utils');
const { lists, nearestReportableId, isSet } = require('../lib/values');
const { conditionType, operatorsOf } = require('../lib/state-types');

/**
 * SYN-39 — condition-values-valid.
 *
 * The values in a condition (Synthea wiki, Generic Module Framework: Logic):
 *  - operator: Age, Date, Symptom and Vital Sign take ==, !=, <, >, <= or >=; Attribute and
 *    Observation also take "is nil" and "is not nil".
 *  - Gender is M or F; Race is White, Native, Hispanic, Black, Asian or Other; the socioeconomic
 *    status (category) is High, Middle or Low.
 *  - At Least and At Most: the number is between 1 and the number of sub-conditions.
 *  - Date: exactly one of year and month (the full date object is not modelled).
 *
 * That the age of an Age condition and the time of "within" in a PriorState condition are not
 * negative is SYN-44 (number-ranges-valid), their unit of time SYN-38 (time-unit-valid); both take
 * their limits from extension/src/core/ranges.mjs, as the converter does.
 *
 * That a field Synthea needs is missing is reported by the converter (converter-errors, SYN-36).
 *
 * Operator and the names are free text in the model, so "=" or "male" are valid XML and would only
 * fail when Synthea loads the module.
 */
// Which list the operator of a condition type comes from, which field has a fixed list of values
// and which one counts sub-conditions: extension/src/core/condition-types.mjs.
module.exports = function() {

  function check(node, reporter) {

    if (!is(node, 'synthea:Condition') || !node.conditionType) {
      return;
    }

    const type = node.conditionType;
    const id = nearestReportableId(node);
    const report = (message) => reporter.report(id, `${type} condition: ${message}`);

    const entry = conditionType(type) || {};
    const operators = operatorsOf(type);

    if (operators && isSet(node.operator) && !operators.includes(node.operator)) {
      report(`operator "${node.operator}" is not valid. Use one of: ${operators.join(', ')}.`);
    }

    const en = entry.oneOf;

    if (en && isSet(node[en.field]) && !lists[en.list].includes(node[en.field])) {
      report(`${en.label} "${node[en.field]}" is not valid. Use one of: ${lists[en.list].join(', ')}.`);
    }

    if (entry.bound) {
      const bound = node[entry.bound];
      const count = (node.conditions || []).length;

      if (isSet(bound) && (bound < 1 || bound > count)) {
        report(`${entry.bound} is ${bound}, but it has to be between 1 and the number of sub-conditions (${count}).`);
      }
    }

    if (type === 'Date' && isSet(node.year) && isSet(node.month)) {
      report('set either year or month, not both.');
    }
  }

  return { check };
};
