/**
 * synthea:Condition -> GMF condition object.
 */
import { systemName } from './codes.mjs';
import { readNumber } from '../core/ranges.mjs';
import { byValue } from '../core/enums.mjs';
import { isNilOperator, missingConditionFields, operatorsOf } from '../core/condition-types.mjs';

/**
 * A GMF condition. The fields that depend on its type are listed as far as the converter reads them
 * again after it wrote them.
 *
 * @typedef {object} GmfCondition
 * @property {string} condition_type the type, e.g. `Attribute`; `Not` for a negated one
 * @property {GmfCondition} [condition] of a `Not`: what it negates
 * @property {GmfCondition[]} [conditions] of a combinator (`And`, `At Least`, ...): what it combines
 * @property {string} [attribute] of an `Attribute`: its name
 * @property {string} [name] of a `PriorState`: the state
 * @property {string} [since] of a `PriorState`: the state since which it counts
 */

const NUMERIC = /^-?\d+(\.\d+)?$/;

/**
 * Turns a value of the extension into the type GMF expects. The schema stores every value as a
 * string; GMF distinguishes numbers, booleans and strings. The form of the text decides, so that the
 * modeler sets no type: a numeric string becomes a number, `true` and `false` a boolean, the rest
 * stays text.
 *
 * @param {string|undefined|null} raw the stored value
 * @returns {number|boolean|string|undefined} the typed value, undefined when there is none
 */
export function typedValue(raw) {
  if (raw === undefined || raw === null) return undefined;
  if (NUMERIC.test(raw)) return Number(raw);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return raw;
}

/**
 * Reads a numeric attribute. Attributes of type `Real` come as numbers from moddle; this stays
 * tolerant of strings so hand-built or older models still convert. Only a finite decimal number
 * counts (`readNumber` of core/ranges.mjs): "Infinity", "1e999" and "0x10" are NaN, so the caller
 * reports them instead of writing `null` or another number into the module.
 *
 * @param {number|string|undefined|null} v the stored value
 * @returns {number|undefined} the number, NaN for a value that is none, undefined for a missing or empty value
 */
export const num = readNumber;

const isSet = (v) => v !== undefined && v !== null && String(v).trim() !== '';

const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

function numeric(raw, field, report) {
  if (raw === undefined) return undefined;
  const n = typedValue(raw);
  if (typeof n !== 'number') report(`"${field}" must be a number, got "${raw}".`);
  return n;
}

// Observation and the Active-* types identify their entity either by the name of
// an attribute or by a code; Synthea wants exactly one of the two, and a code
// always as system + code + display (Basics wiki, "Codes").
function entityReference(c, report) {
  const hasAttribute = !!c.referencedAttribute;
  const hasCode = !!(c.codeSystem || c.code || c.codeDisplay);

  if (hasAttribute && hasCode) {
    report(`${c.conditionType} has both referencedAttribute and a code; use only one.`);
    return {};
  }
  if (hasCode) {
    if (!c.codeSystem || !c.code || !c.codeDisplay) {
      report(`${c.conditionType} needs codeSystem, code and codeDisplay together (Synthea requires system, code and display).`);
      return {};
    }
    const system = systemName(c.codeSystem);
    if (!system) {
      report(`Unknown code system "${c.codeSystem}" (known: SNOMED CT, LOINC, RxNorm).`);
      return {};
    }
    return { codes: [{ system, code: c.code, display: c.codeDisplay }] };
  }
  if (hasAttribute) return { referenced_by_attribute: c.referencedAttribute };

  report(`${c.conditionType} needs either referencedAttribute or a code (codeSystem, code, codeDisplay).`);
  return {};
}

// The fields of each condition type besides `condition_type`: one function per value of the
// enumeration `ConditionType`. `byValue` compares the table with the descriptor when the module
// loads, so a condition type that is only in the descriptor fails there.
//   c       the synthea:Condition
//   report  records an error
//   sub     converts the sub-conditions of a combinator
const operatorAndValue = (c, report, numericValue) => ({
  operator: c.operator,
  value: isNilOperator(c.operator)
    ? undefined
    : numericValue ? numeric(c.value, 'value', report) : typedValue(c.value)
});
const nothing = () => ({});
const combined = (c, report, sub) => ({ conditions: sub() });

const CONDITION_FIELDS = byValue('ConditionType', {
  'Attribute'(c, report) {
    // "== nil" compares with the text "nil": it is false for a missing attribute and makes
    // Synthea throw for one that holds an entity (a diagnosis, a medication). The nil test
    // has its own operators.
    if (['==', '!='].includes(c.operator) && ['nil', 'null'].includes(String(c.value).trim())) {
      report(`Attribute "${c.attribute}" ${c.operator} ${c.value} compares with the text "${c.value}"; use the operator "${c.operator === '==' ? 'is nil' : 'is not nil'}" (no value).`);
    }
    return compact({ attribute: c.attribute, ...operatorAndValue(c, report, false) });
  },
  'Gender': (c) => ({ gender: c.gender }),
  'Race': (c) => ({ race: c.race }),
  'Socioeconomic Status': (c) => ({ category: c.category }),
  'Age'(c, report) {
    if (Number.isNaN(num(c.quantity))) report(`Age: the quantity must be a number, got "${c.quantity}".`);
    return { operator: c.operator, quantity: num(c.quantity), unit: c.unit };
  },
  'Date': (c) => compact({ operator: c.operator, year: c.year, month: c.month }),
  'Symptom': (c, report) => compact({ symptom: c.symptom, ...operatorAndValue(c, report, true) }),
  'Observation': (c, report) => compact({ ...entityReference(c, report), ...operatorAndValue(c, report, true) }),
  'Vital Sign': (c, report) => compact({ vital_sign: c.vitalSign, ...operatorAndValue(c, report, true) }),
  'Active Condition': entityReference,
  'Active Medication': entityReference,
  'Active Allergy': entityReference,
  'Active CarePlan': entityReference,
  'PriorState'(c, report) {
    // "within" is a quantity with its unit of time; half of it is nothing Synthea can read
    if (isSet(c.quantity) !== isSet(c.unit)) {
      report(`PriorState "${c.priorStateName}": "within" needs quantity and unit together, but only the ${isSet(c.quantity) ? 'quantity' : 'unit'} is set.`);
    } else if (Number.isNaN(num(c.quantity))) {
      report(`PriorState "${c.priorStateName}": the quantity of "within" must be a number, got "${c.quantity}".`);
    }
    return compact({
      name: c.priorStateName,
      since: c.since,
      within: isSet(c.quantity) ? { quantity: num(c.quantity), unit: c.unit } : undefined
    });
  },
  'True': nothing,
  'False': nothing,
  'And': combined,
  'Or': combined,
  'At Least': (c, report, sub) => ({ minimum: c.minimum, conditions: sub() }),
  'At Most': (c, report, sub) => ({ maximum: c.maximum, conditions: sub() })
});

// What Synthea cannot do without, for every type (core/condition-types.mjs). An operator it does not
// know has a code of its own, because a lint rule reports it already (condition-values-valid).
function checkFields(c, report) {
  const missing = missingConditionFields(c);
  if (missing.length) {
    report(`${c.conditionType} condition is missing required field(s) Synthea needs: ${missing.join(', ')}.`);
  }
  const operators = operatorsOf(c.conditionType);
  if (operators && isSet(c.operator) && !operators.includes(c.operator)) {
    report(`${c.conditionType} condition: operator "${c.operator}" is not valid. Use one of: ${operators.join(', ')}.`, 'CONDITION_OPERATOR_UNKNOWN');
  }
}

/**
 * Converts a `synthea:Condition` (nested ones included) to a GMF condition object.
 *
 * @param {import('../core/element-types.mjs').Condition} c the condition element, with its `conditionType` and the fields of that type
 * @param {(message: string, code?: string) => void} report records an error together with the caller's
 *   context; without a `code` it is `CONDITION_INVALID`. The message about a sub-condition starts with its position
 * @returns {GmfCondition|null} the GMF condition, or null when the condition has no `conditionType` or one the descriptor does not have
 */
export function conditionToGmf(c, report) {
  const type = c.conditionType;
  if (!type) {
    report('Condition has no conditionType.');
    return null;
  }
  if (!Object.hasOwn(CONDITION_FIELDS, type)) {
    report(`Unknown conditionType "${type}".`);
    return null;
  }
  checkFields(c, report);
  const sub = () => (c.conditions ?? [])
    .map((s, i) => conditionToGmf(s, (message, code) => report(`Sub-condition ${i + 1} of "${type}": ${message}`, code)))
    .filter(Boolean);
  const out = { condition_type: type, ...CONDITION_FIELDS[type](c, report, sub) };

  // negate is a bridging construct: GMF only knows a separate Not wrapper.
  return c.negate ? { condition_type: 'Not', condition: out } : out;
}
