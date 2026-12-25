/**
 * The limits of the numbers and the units of time in a diagram, in one place: the properties panel
 * (extension/src/fieldValidation.js), the lint rules `number-ranges-valid`, `number-ranges-plausible`
 * and `time-unit-valid` and the converter (extension/src/converter/convert.mjs) all ask this module,
 * so they cannot disagree. It also says what text is a number (`readNumber`).
 *
 * No bpmn-js and no DOM: it runs in Node, in the browser and in the bundled lint configuration.
 *
 * A limit has a level. `error`: Synthea cannot use the value (a probability outside 0 to 1, a
 * negative delay, a negative age or time in a condition, a range that runs backwards, a unit of time
 * it does not know); the converter does not write the module. `warning`: the value is almost
 * certainly a typo, but the Synthea wiki does not say that it is rejected (a negative number of
 * refills, a standard deviation below 0, a negative time until death or duration of a procedure).
 *
 * Not here, on purpose: that the probabilities of a gateway sum to 1 (a warning of the converter,
 * `DISTRIBUTION_SUM`, and the lint rule `probability-sum-valid`), and "a Symptom value is between 0
 * and 100" (the lung cancer module of Synthea itself uses 250 and 350).
 */
import values from '../../model/synthea.values.json' with { type: 'json' };
import { TIME_VALUES } from './state-types.mjs';

/**
 * The units of time Synthea knows (Synthea wiki, Generic Module Framework: Basics, "Time units"),
 * from extension/model/synthea.values.json.
 *
 * @type {string[]}
 */
export const TIME_UNITS = values.lists.timeUnits;

const isSet = (v) => v !== undefined && v !== null && String(v).trim() !== '';

// A decimal number as it is written in a field: digits, a point, an exponent. Not "0x10", not "Infinity".
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * Reads the number in a field. Only a decimal number that is finite counts: `Number()` would also
 * take "0x10" (16) and "Infinity", and "1e999" becomes Infinity, which JSON writes as `null`.
 *
 * @param {number|string|undefined|null} v the stored value (a number from a Real or Integer attribute, text from a String one)
 * @returns {number|undefined} the number; NaN when the value is not a finite decimal number; undefined when the field is empty
 */
export function readNumber(v) {
  if (!isSet(v)) return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const text = String(v).trim();
  const n = DECIMAL.test(text) ? Number(text) : NaN;
  return Number.isFinite(n) ? n : NaN;
}

const numberOf = readNumber;

// The state type set on the BPMN element a configuration element belongs to (explicit setting only).
function ownerStateType(config) {
  let current = config.$parent;
  while (current && !current.extensionElements) current = current.$parent;
  const stateType = (current?.extensionElements?.values ?? []).find((v) => v.$type === 'synthea:StateTypeConfig');
  return stateType?.stateType ?? null;
}

// The value of a Death state is the time until death, the one of a Procedure its duration
// (state-types.mjs, `timeValue`).
const TIME_VALUE = TIME_VALUES;
const isTimeValue = (config) => ownerStateType(config) in TIME_VALUE;
const timeValueName = (config) => TIME_VALUE[ownerStateType(config)];

const PROBABILITY = /** @type {const} */ ({ min: 0, max: 1, level: 'error' });
const NOT_NEGATIVE = /** @type {const} */ ({ min: 0, level: 'error' });
const isAge = (c) => c.conditionType === 'Age';
const isPriorState = (c) => c.conditionType === 'PriorState';
const DOSAGE = /** @type {const} */ ({ above: 0, level: 'warning' });

/**
 * A configuration element, with the properties that decide whether a rule below applies to it
 * (`SWITCHES`). Which others it has depends on its `$type`.
 *
 * @typedef {object} ConfigElement
 * @property {string} [$type] its type, e.g. `synthea:DelayConfig`
 * @property {string} [conditionType] of a `synthea:Condition`
 * @property {string} [delayShape] of a `synthea:DelayConfig`
 * @property {string} [valueShape] of a `synthea:ValueConfig`
 * @property {string} [distribution] of a `synthea:SetAttributeConfig`
 */

/**
 * The limits of single numbers: `min` and `max` are allowed values, `above` is not; `integer`: a
 * whole number. `when` narrows the limit to some elements of the type; `name` is how the messages
 * call the field.
 *
 * @type {{type: string, field: string, name: string|((config: ConfigElement) => string), min?: number, max?: number, above?: number, integer?: boolean, level: 'error'|'warning', when?: (config: ConfigElement) => boolean}[]}
 */
export const NUMBER_LIMITS = [
  { type: 'synthea:ProbabilityConfig', field: 'probability', name: 'The probability', ...PROBABILITY },
  { type: 'synthea:ProbabilityConfig', field: 'probabilityDefault', name: 'The probability default', ...PROBABILITY },
  { type: 'synthea:AllergyReaction', field: 'severityNone', name: 'The none severity', ...PROBABILITY },
  { type: 'synthea:AllergyReaction', field: 'severityMild', name: 'The mild severity', ...PROBABILITY },
  { type: 'synthea:AllergyReaction', field: 'severityModerate', name: 'The moderate severity', ...PROBABILITY },
  { type: 'synthea:AllergyReaction', field: 'severitySevere', name: 'The severe severity', ...PROBABILITY },
  { type: 'synthea:DelayConfig', field: 'delayValue', name: 'The delay', ...NOT_NEGATIVE },
  { type: 'synthea:DelayConfig', field: 'delayValueHigh', name: 'The high value of the delay', ...NOT_NEGATIVE },
  { type: 'synthea:Condition', field: 'quantity', name: 'The age', when: isAge, ...NOT_NEGATIVE },
  { type: 'synthea:Condition', field: 'quantity', name: 'The time of "within"', when: isPriorState, ...NOT_NEGATIVE },
  { type: 'synthea:ValueConfig', field: 'value', name: (c) => `The ${timeValueName(c)}`, when: isTimeValue, min: 0, level: 'warning' },
  { type: 'synthea:ValueConfig', field: 'valueHigh', name: (c) => `The high value of the ${timeValueName(c)}`, when: isTimeValue, min: 0, level: 'warning' },
  { type: 'synthea:PrescriptionConfig', field: 'refills', name: 'The number of refills', min: 0, integer: true, level: 'warning' },
  { type: 'synthea:PrescriptionConfig', field: 'dosageAmount', name: 'The dosage amount', ...DOSAGE },
  { type: 'synthea:PrescriptionConfig', field: 'dosageFrequency', name: 'The dosage frequency', ...DOSAGE },
  { type: 'synthea:PrescriptionConfig', field: 'dosagePeriod', name: 'The dosage period', ...DOSAGE },
  { type: 'synthea:PrescriptionConfig', field: 'durationQuantity', name: 'The prescription duration', min: 0, level: 'warning' },
  { type: 'synthea:SetAttributeConfig', field: 'distributionStandardDeviation', name: 'The standard deviation', when: (c) => c.distribution === 'GAUSSIAN', min: 0, level: 'warning' },
  { type: 'synthea:SetAttributeConfig', field: 'distributionMean', name: 'The mean of the exponential distribution', when: (c) => c.distribution === 'EXPONENTIAL', above: 0, level: 'warning' }
];

/**
 * Pairs of a low and a high value: the low one must not be above the high one.
 *
 * @type {{type: string, low: string, high: string, name: string, level: 'error'|'warning', when: (config: ConfigElement) => boolean}[]}
 */
export const ORDERED_PAIRS = [
  { type: 'synthea:DelayConfig', low: 'delayValue', high: 'delayValueHigh', name: 'The delay range', when: (c) => c.delayShape === 'RANGE', level: 'error' },
  { type: 'synthea:ValueConfig', low: 'value', high: 'valueHigh', name: 'The value range', when: (c) => c.valueShape === 'RANGE', level: 'error' },
  { type: 'synthea:SetAttributeConfig', low: 'distributionLow', high: 'distributionHigh', name: 'The uniform distribution', when: (c) => c.distribution === 'UNIFORM', level: 'warning' },
  { type: 'synthea:SetAttributeConfig', low: 'distributionMin', high: 'distributionMax', name: 'The Gaussian distribution (min to max)', when: (c) => c.distribution === 'GAUSSIAN', level: 'warning' }
];

/**
 * The fields that hold a unit of time. The unit of an Observation, Symptom or VitalSign value is a
 * unit of measurement ("mg/dL"), where any text is valid, so a value is listed for Death and
 * Procedure only.
 *
 * @type {{type: string, field: string, name: string|((config: ConfigElement) => string), when?: (config: ConfigElement) => boolean}[]}
 */
export const TIME_UNIT_FIELDS = [
  { type: 'synthea:DelayConfig', field: 'delayUnit', name: 'The unit of the delay' },
  { type: 'synthea:PrescriptionConfig', field: 'dosageUnit', name: 'The unit of the dosage period' },
  { type: 'synthea:PrescriptionConfig', field: 'durationUnit', name: 'The unit of the prescription duration' },
  { type: 'synthea:Condition', field: 'unit', name: 'The unit of the age', when: isAge },
  { type: 'synthea:Condition', field: 'unit', name: 'The unit of "within"', when: isPriorState },
  { type: 'synthea:ValueConfig', field: 'unit', name: (c) => `The unit of the ${timeValueName(c)}`, when: isTimeValue }
];

/**
 * What is wrong with a number, as the end of a sentence.
 *
 * @param {number} n the number
 * @param {{min?: number, max?: number, above?: number, integer?: boolean}} [limits] `min` and `max` are allowed, `above` is the exclusive lower bound
 * @returns {string|null} e.g. `has to be between 0 and 1`, null when the number is inside the limits
 */
export function limitPhrase(n, { min, max, above, integer = false } = {}) {
  if (integer && !Number.isInteger(n)) return 'has to be a whole number';
  if (min !== undefined && max !== undefined && (n < min || n > max)) return `has to be between ${min} and ${max}`;
  if (min !== undefined && n < min) return `cannot be below ${min}`;
  if (max !== undefined && n > max) return `cannot be above ${max}`;
  if (above !== undefined && n <= above) return `has to be above ${above}`;
  return null;
}

/**
 * The limits of one number field, for a place that checks a single field (the properties panel).
 *
 * @param {string} type the type of the configuration element, e.g. `synthea:DelayConfig`
 * @param {string} field the property, e.g. `delayValue`
 * @param {ConfigElement} [config] the configuration element, for the limits that depend on it (the age of an
 *   Age condition, the value of a Death state); without it only the limits that hold for every element
 * @returns {{min?: number, max?: number, above?: number, integer?: boolean, level: 'error'|'warning'}|undefined}
 *   the limits, undefined for a field without any
 */
export const numberLimit = (type, field, config) =>
  NUMBER_LIMITS.find((l) => l.type === type && l.field === field && (!l.when || (!!config && l.when(config))));

/**
 * What is wrong with one field as it is being typed, before the value is stored: the same limits as
 * `valueProblems`, for the properties panel.
 *
 * @param {string} type the type of the configuration element, e.g. `synthea:DelayConfig`
 * @param {string} field the property that is edited
 * @param {string|number|undefined|null} value the text in the field
 * @param {ConfigElement} [config] the configuration element as it is stored; without it only the limits that hold for every element
 * @returns {{level: 'error'|'warning', message: string}|null} the first problem, null when there is none
 *   (an empty field and text that is no number are not checked here)
 */
export function fieldProblem(type, field, value, config) {
  if (!isSet(value)) return null;
  const applies = (rule) => rule.type === type && (!rule.when || (!!config && rule.when(config)));
  const sentence = (phrase) => `${phrase[0].toUpperCase()}${phrase.slice(1)}.`;

  if (TIME_UNIT_FIELDS.some((rule) => rule.field === field && applies(rule))) {
    return TIME_UNITS.includes(String(value)) ? null : { level: 'error', message: `Not a unit of time. Use one of: ${TIME_UNITS.join(', ')}.` };
  }

  const n = readNumber(value);
  if (Number.isNaN(n)) return null;
  const limit = NUMBER_LIMITS.find((rule) => rule.field === field && applies(rule));
  const phrase = limit && limitPhrase(n, limit);
  if (phrase) return { level: limit.level, message: sentence(phrase) };

  for (const pair of ORDERED_PAIRS.filter((rule) => (rule.low === field || rule.high === field) && applies(rule))) {
    const low = pair.low === field ? n : readNumber(config[pair.low]);
    const high = pair.high === field ? n : readNumber(config[pair.high]);
    if (low > high) return { level: pair.level, message: `The low value (${low}) is above the high value (${high}).` };
  }
  return null;
}

/**
 * What the check of a field reads besides the field itself, as one text: the properties panel
 * checks the field again when it changes (the other end of a range, the kind of a condition).
 *
 * @param {string} type the type of the configuration element
 * @param {string} field the property
 * @param {ConfigElement} [config] the configuration element as it is stored
 * @returns {string} empty when the check reads nothing else
 */
export function fieldDependencies(type, field, config) {
  if (!config) return '';
  const others = ORDERED_PAIRS.filter((p) => p.type === type && (p.low === field || p.high === field)).map((p) => (p.low === field ? p.high : p.low));
  return [...new Set(others), ...SWITCHES].map((name) => config[name] ?? '').join('|');
}

// The properties the `when` of a rule reads on the element itself.
const SWITCHES = ['conditionType', 'delayShape', 'valueShape', 'distribution'];

const nameOf = (rule, config) => (typeof rule.name === 'function' ? rule.name(config) : rule.name);

/**
 * Everything this module finds wrong with one configuration element of the extension. An empty
 * field and a field that holds no number are not its business (required fields and the reading of
 * numbers are checked elsewhere).
 *
 * @param {ConfigElement} config a moddle element of the extension, e.g. a `synthea:DelayConfig`; any other element gives no problem
 * @returns {{kind: 'number'|'unit', level: 'error'|'warning', field: string, message: string}[]} the problems;
 *   `kind` is `unit` for an unknown unit of time, `field` is the property to change
 */
export function valueProblems(config) {
  /** @type {{kind: 'number'|'unit', level: 'error'|'warning', field: string, message: string}[]} */
  const problems = [];
  const applies = (rule) => rule.type === config?.$type && (!rule.when || rule.when(config));

  for (const rule of NUMBER_LIMITS.filter(applies)) {
    const n = numberOf(config[rule.field]);
    if (n === undefined || Number.isNaN(n)) continue;
    const phrase = limitPhrase(n, rule);
    if (phrase) {
      problems.push({ kind: 'number', level: rule.level, field: rule.field, message: `${nameOf(rule, config)} (${rule.field}) is ${config[rule.field]}, but it ${phrase}.` });
    }
  }

  for (const rule of ORDERED_PAIRS.filter(applies)) {
    const low = numberOf(config[rule.low]);
    const high = numberOf(config[rule.high]);
    if (low > high) {
      problems.push({ kind: 'number', level: rule.level, field: rule.high, message: `${rule.name} goes from ${low} to ${high} (${rule.low}, ${rule.high}): the low value is above the high value.` });
    }
  }

  for (const rule of TIME_UNIT_FIELDS.filter(applies)) {
    const unit = config[rule.field];
    if (!isSet(unit) || TIME_UNITS.includes(unit)) continue;
    const lower = String(unit).toLowerCase();
    const hint = lower === unit ? '' : ` (lower case: "${lower}")`;
    problems.push({ kind: 'unit', level: 'error', field: rule.field, message: `${nameOf(rule, config)} (${rule.field}) is "${unit}", which is not a unit of time${hint}. Use one of: ${TIME_UNITS.join(', ')}.` });
  }

  return problems;
}
