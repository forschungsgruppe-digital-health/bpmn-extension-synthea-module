/**
 * Checks for the fields of the properties panel: a wrong entry is marked in red under the field as
 * it is typed, not only later in the converter and lint messages. Each check returns the message
 * to show, or null when the value is fine (an empty field is fine: what is required is the
 * converter's job, `extension/src/converter/required-fields.mjs`).
 *
 * The shapes of codes and attribute names are the ones of the lint rules (`patterns` in
 * extension/model/synthea.values.json), and the limits of the numbers are the ones of the lint and
 * the converter (extension/src/core/ranges.mjs), so the three never disagree. Only an entry that is
 * not a number in a number field is not stored; with every other message the value stays.
 */
import values from '../model/synthea.values.json' with { type: 'json' };
import { TIME_UNIT_FIELDS, fieldProblem, limitPhrase, numberLimit, readNumber } from './core/ranges.mjs';

const { patterns } = values;
const INTEGER = /^[+-]?\d+$/;

const isEmpty = (value) => value === undefined || value === null || String(value).trim() === '';

/**
 * Is the text a number (for a field that is stored as a number)?
 *
 * @param {string} value the text in the field
 * @param {{ integer?: boolean }} [options] `integer`: a whole number is needed
 * @returns {string|null} the message, or null when the value is fine or empty
 */
export function numberError(value, { integer = false } = {}) {
  if (isEmpty(value)) return null;
  const text = String(value).trim();
  if (integer) return INTEGER.test(text) ? null : 'Enter a whole number, e.g. 3.';
  // what the converter reads as a number (a finite decimal number: not "0x10", not "1e999")
  return Number.isNaN(readNumber(text)) ? 'Enter a number, e.g. 0.25 (with a dot, no unit).' : null;
}

/**
 * Is the number inside a range?
 *
 * @param {string} value the text in the field
 * @param {{ min?: number, max?: number, above?: number, integer?: boolean }} [bounds] `min`/`max` are allowed, `above` is the exclusive lower bound
 * @returns {string|null} the message, or null when the value is fine or empty
 */
export function rangeError(value, { min, max, above, integer = false } = {}) {
  const notNumber = numberError(value, { integer });
  if (notNumber || isEmpty(value)) return notNumber;
  const phrase = limitPhrase(Number(value), { min, max, above });
  return phrase ? `${phrase[0].toUpperCase()}${phrase.slice(1)}.` : null;
}

/**
 * The check of a field that extension/src/core/ranges.mjs knows: a number inside its limits, a range
 * that does not run backwards, a unit of time Synthea knows.
 *
 * @param {string} type the type of the configuration element, e.g. `synthea:DelayConfig`
 * @param {string} field the property, e.g. `delayValue`
 * @param {string} value the text in the field
 * @param {import('./core/ranges.mjs').ConfigElement} [config] the configuration element as it is stored, for the checks that read it (the other
 *   end of a range, the kind of a condition); without it only the limits that hold for every element
 * @returns {{message: string, hard: boolean}|null} the message, with `hard` when the converter rejects the
 *   value (the panel shows an error, otherwise a warning); null when the value is fine or empty
 */
export function fieldCheck(type, field, value, config) {
  const isUnit = TIME_UNIT_FIELDS.some((rule) => rule.type === type && rule.field === field);
  const notNumber = isUnit ? null : numberError(value);
  if (notNumber) return { message: notNumber, hard: true };
  const problem = fieldProblem(type, field, value, config);
  return problem ? { message: problem.message, hard: problem.level === 'error' } : null;
}

/**
 * The message of `fieldCheck` alone.
 *
 * @param {string} type the type of the configuration element
 * @param {string} field the property
 * @param {string} value the text in the field
 * @param {import('./core/ranges.mjs').ConfigElement} [config] the configuration element as it is stored
 * @returns {string|null} the message, or null when the value is fine or empty; a field without limits is only checked for being a number
 */
export function fieldError(type, field, value, config) {
  return fieldCheck(type, field, value, config)?.message ?? null;
}

/**
 * Is a value outside the limits of a number field one Synthea cannot use (and not only an implausible one)?
 *
 * @param {string} type the type of the configuration element
 * @param {string} field the property
 * @param {import('./core/ranges.mjs').ConfigElement} [config] the configuration element, for the limits that depend on it
 * @returns {boolean} true when the converter rejects such a value, so the panel shows the message as an error
 */
export const isHardLimit = (type, field, config) => numberLimit(type, field, config)?.level === 'error';

/**
 * Does the code have the shape of its code system (not a lookup, only a typo check)?
 *
 * @param {string} value the code
 * @param {string} [system] the URI of the code system; without one nothing is checked
 * @returns {string|null} the message, or null when the value is fine, empty, or the system has no known shape
 */
export function codeError(value, system) {
  const known = patterns.codeSystems[system];
  if (isEmpty(value) || !known) return null;
  const text = String(value);
  if (!new RegExp(known.pattern).test(text.trim()) || /\s/.test(text)) {
    return `Does not look like a ${known.name} code (${known.shape}).`;
  }
  return null;
}

/**
 * Does the text have the shape the Synthea wiki gives for a pattern (a DICOM modality, a SOP class)?
 *
 * @param {string} value the text in the field
 * @param {'dicomModality'|'sopClass'} name the pattern in `patterns` of synthea.values.json
 * @returns {string|null} the message, or null when the value is fine or empty
 */
export function patternError(value, name) {
  if (isEmpty(value)) return null;
  const { pattern, shape } = patterns[name];
  return new RegExp(pattern).test(String(value)) ? null : `Does not look right (${shape}).`;
}

/**
 * Is the attribute name lower_snake_case (the names are shared by the whole simulation)?
 *
 * @param {string} value the attribute name
 * @returns {string|null} the message, or null when the value is fine or empty
 */
export function attributeNameError(value) {
  const { pattern, shape, builtIn } = patterns.attributeName;
  if (isEmpty(value) || builtIn.includes(value) || new RegExp(pattern).test(value)) return null;
  return `Attribute names are ${shape}.`;
}
