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
import { limitPhrase, numberLimit } from './core/ranges.mjs';

const { patterns } = values;
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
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
  return NUMBER.test(text) ? null : 'Enter a number, e.g. 0.25 (with a dot, no unit).';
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
 * Is the number of a field inside the limits that extension/src/core/ranges.mjs has for it?
 *
 * @param {string} type the type of the configuration element, e.g. `synthea:DelayConfig`
 * @param {string} field the property, e.g. `delayValue`
 * @param {string} value the text in the field
 * @returns {string|null} the message, or null when the value is fine or empty; a field without limits is only checked for being a number
 */
export function fieldError(type, field, value) {
  return rangeError(value, numberLimit(type, field));
}

/**
 * Is a value outside the limits of a field one Synthea cannot use (and not only an implausible one)?
 *
 * @param {string} type the type of the configuration element
 * @param {string} field the property
 * @returns {boolean} true when the converter rejects such a value, so the panel shows the message as an error
 */
export const isHardLimit = (type, field) => numberLimit(type, field)?.level === 'error';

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
