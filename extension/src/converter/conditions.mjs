/**
 * synthea:Condition -> GMF condition object.
 */
import { systemName } from './codes.mjs';
import { readNumber } from '../core/ranges.mjs';

const NUMERIC = /^-?\d+(\.\d+)?$/;

/**
 * Turns a value of the extension into the type GMF expects. The schema stores every value as a
 * string; GMF distinguishes numbers, booleans and strings (decision 6: numeric -> number,
 * true/false -> boolean).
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

const NIL_OPERATORS = new Set(['is nil', 'is not nil']);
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

/**
 * Converts a `synthea:Condition` (nested ones included) to a GMF condition object.
 *
 * @param {object} c the condition element, with its `conditionType` and the fields of that type
 * @param {(message: string) => void} report records an error together with the caller's context
 * @returns {object|null} the GMF condition, or null when the condition has no `conditionType`
 */
export function conditionToGmf(c, report) {
  const type = c.conditionType;
  if (!type) {
    report('Condition has no conditionType.');
    return null;
  }
  const t = { condition_type: type };
  const operatorAndValue = (numericValue) => ({
    operator: c.operator,
    value: NIL_OPERATORS.has(c.operator)
      ? undefined
      : numericValue ? numeric(c.value, 'value', report) : typedValue(c.value)
  });
  const sub = () =>
    (c.conditions ?? []).map((s) => conditionToGmf(s, report)).filter(Boolean);

  let out;
  switch (type) {
    case 'Attribute':
      // "== nil" compares with the text "nil": it is false for a missing attribute and makes
      // Synthea throw for one that holds an entity (a diagnosis, a medication). The nil test
      // has its own operators.
      if (['==', '!='].includes(c.operator) && ['nil', 'null'].includes(String(c.value).trim())) {
        report(`Attribute "${c.attribute}" ${c.operator} ${c.value} compares with the text "${c.value}"; use the operator "${c.operator === '==' ? 'is nil' : 'is not nil'}" (no value).`);
      }
      out = compact({ ...t, attribute: c.attribute, ...operatorAndValue(false) });
      break;
    case 'Gender':
      out = { ...t, gender: c.gender };
      break;
    case 'Race':
      out = { ...t, race: c.race };
      break;
    case 'Socioeconomic Status':
      out = { ...t, category: c.category };
      break;
    case 'Age':
      if (Number.isNaN(num(c.quantity))) report(`Age: the quantity must be a number, got "${c.quantity}".`);
      out = { ...t, operator: c.operator, quantity: num(c.quantity), unit: c.unit };
      break;
    case 'Date':
      out = compact({ ...t, operator: c.operator, year: c.year, month: c.month });
      break;
    case 'Symptom':
      out = compact({ ...t, symptom: c.symptom, ...operatorAndValue(true) });
      break;
    case 'Observation':
      out = compact({ ...t, ...entityReference(c, report), ...operatorAndValue(true) });
      break;
    case 'Vital Sign':
      out = compact({ ...t, vital_sign: c.vitalSign, ...operatorAndValue(true) });
      break;
    case 'Active Condition':
    case 'Active Medication':
    case 'Active Allergy':
    case 'Active CarePlan':
      out = { ...t, ...entityReference(c, report) };
      break;
    case 'PriorState':
      // "within" is a quantity with its unit of time; half of it is nothing Synthea can read
      if (isSet(c.quantity) !== isSet(c.unit)) {
        report(`PriorState "${c.priorStateName}": "within" needs quantity and unit together, but only the ${isSet(c.quantity) ? 'quantity' : 'unit'} is set.`);
      } else if (Number.isNaN(num(c.quantity))) {
        report(`PriorState "${c.priorStateName}": the quantity of "within" must be a number, got "${c.quantity}".`);
      }
      out = compact({
        ...t,
        name: c.priorStateName,
        since: c.since,
        within: isSet(c.quantity) ? { quantity: num(c.quantity), unit: c.unit } : undefined
      });
      break;
    case 'True':
    case 'False':
      out = t;
      break;
    case 'And':
    case 'Or':
      out = { ...t, conditions: sub() };
      break;
    case 'At Least':
      out = { ...t, minimum: c.minimum, conditions: sub() };
      break;
    case 'At Most':
      out = { ...t, maximum: c.maximum, conditions: sub() };
      break;
    default:
      report(`Unknown conditionType "${type}".`);
      return null;
  }

  // negate is a bridging construct: GMF only knows a separate Not wrapper.
  return c.negate ? { condition_type: 'Not', condition: out } : out;
}
