/**
 * How the fields of the panel are checked and what they store. A text field with `options.parse`
 * holds a number; text that is none is marked and not stored (it would become NaN).
 * `options.check(value, config)` adds a message for an entry that is stored but looks wrong (a
 * probability above 1, a code of the wrong shape). The checks themselves are in fieldValidation.js.
 */
import * as panelApi from '@bpmn-io/properties-panel';
import { numberError, fieldCheck, codeError } from '../fieldValidation.js';
import { fieldDependencies } from '../core/ranges.mjs';
import { requiring } from '../core/state-types.mjs';
import { stateTypeOf } from './state-type.js';

/**
 * What a field checks. `parse`: the field holds a number and stores what this returns. `check`: the
 * message for a stored value, with `hard` when the converter rejects it. `dependsOn`: what else the
 * check reads. `required`: must the field be filled on this element? `hard`: the text of `check` is an
 * error, not a warning. `defaults`: the attributes of a new `synthea:` element.
 *
 * @typedef {{
 *   parse?: (text: string) => number,
 *   check?: (value: string, config: any, element: import('bpmn-js/lib/model/Types').Element) => string|{ message: string, hard: boolean }|null,
 *   dependsOn?: (config: any) => string,
 *   required?: (element: import('bpmn-js/lib/model/Types').Element) => boolean,
 *   hard?: boolean,
 *   defaults?: Record<string, any>
 * }} FieldOptions
 */

const isIntegerParser = (options) => options.parse === parseInt;

/**
 * Is it text in a number field that is no number? Then nothing is stored.
 *
 * @param {FieldOptions} options the options of the field
 * @param {string|undefined} value the text in the field
 * @returns {boolean} true when the value cannot be stored
 */
export function isNotStorable(options, value) {
  return !!options.parse && value !== '' && !!numberError(value, { integer: isIntegerParser(options) });
}

// An emptied field: the panel hands it over as `undefined`. A number field that holds only spaces is
// empty as well (fieldValidation.js reads it so and shows no message); parsed, it would be NaN.
function isEmptied(options, value) {
  return value === undefined || value === null || value === '' || (!!options.parse && String(value).trim() === '');
}

/**
 * What a field stores: the number of a number field, the text of a text field. An emptied field
 * removes the attribute.
 *
 * @param {FieldOptions} options the options of the field
 * @param {string|undefined} value the text in the field
 * @returns {string|number|undefined} the value of the attribute, undefined to remove it
 */
export function storedValue(options, value) {
  if (isEmptied(options, value)) return undefined;
  return options.parse ? options.parse(value) : value;
}

/**
 * Is this stored already? Then nothing changes and no command runs: an emptied field whose attribute is
 * not there creates no element, and a number written in another way (0.50 for 0.5) is no undo step.
 *
 * @param {FieldOptions} options the options of the field
 * @param {string|undefined} value the text in the field
 * @param {import('bpmn-js/lib/model/Types').ModdleElement|null} config the element the field belongs to, null when it is not there
 * @param {string} prop the attribute
 * @returns {boolean} true when there is nothing to do
 */
export function isStoredAlready(options, value, config, prop) {
  const current = config ? config.get(prop) : undefined;
  return (current ?? undefined) === storedValue(options, value);
}

function fieldValidator(options, getConfig, element) {
  return (value) => {
    if (options.parse) {
      const notNumber = numberError(value, { integer: isIntegerParser(options) });
      if (notNumber) return notNumber;
    }
    if (options.required && options.required(element) && (value === undefined || value === null || String(value).trim() === '')) {
      return soft(`Required for the state type ${stateTypeOf(element)}.`);
    }
    const message = options.check && options.check(value, getConfig(), element);
    // a check of core/ranges.mjs says itself whether the converter rejects the value
    if (message && typeof message === 'object') return message.hard ? message.message : soft(message.message);
    return options.hard ? message || null : soft(message);
  };
}

// Newer versions of the panel (diagnostics) show a warning in orange and still keep the value; older ones
// only know a message, which is shown as an error. The value is stored either way.
const HAS_SEVERITY = typeof panelApi.useDiagnostics === 'function';
const soft = (message) => (message ? (HAS_SEVERITY ? { severity: 'warning', message } : message) : null);

/**
 * The check of a field on an element, as the panel wants it (`validate`). The panel runs the check
 * again whenever `validate` is a new function, which would replace the message of what was just typed
 * (and not stored) by the one of the stored value. So the same function is handed out for an element
 * every time; it reads the current configuration when it is called.
 *
 * @param {WeakMap<object, { key: string, validate: Function }>} cache the checks of this field, one per element
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element the panel shows
 * @param {FieldOptions} options the options of the field
 * @param {() => import('bpmn-js/lib/model/Types').ModdleElement|null} getConfig reads the element the field belongs to
 * @returns {Function} the check: text in the field → message, or null when it is fine
 */
export function stableValidator(cache, element, options, getConfig) {
  // `dependsOn` names what else the check reads (the code system of a code); when that changes, the
  // check is a new function on purpose, so the field is checked again.
  const key = `${options.required ? stateTypeOf(element) : ''}|${options.dependsOn ? options.dependsOn(getConfig()) : ''}`;
  const cached = cache.get(element);
  if (cached && cached.key === key) return cached.validate;
  const validate = fieldValidator(options, getConfig, element);
  cache.set(element, { key, validate });
  return validate;
}

/**
 * `required` for a field the converter needs for these state types
 * (extension/src/converter/required-fields.mjs); it is marked while it is empty. What is left to the
 * converter and the lint: choices between fields, the lists (series, supplies, report observations)
 * and the encounter, whose requirements depend on the other states of the same visit.
 *
 * @param {...string} types the state types
 * @returns {(element: import('bpmn-js/lib/model/Types').Element) => boolean} does the element have one of them?
 */
export const requiredFor = (...types) => (element) => types.includes(stateTypeOf(element));

/**
 * `required` for the state types that need a field of the GMF state which a configuration fills
 * (core/state-types.mjs, `required`): a field that is required on its own, or a choice that only
 * the given fields satisfy.
 *
 * @param {string[]} fields fields of a GMF state, e.g. `['category']`
 * @param {string} [config] only the state types that read this configuration, e.g. `ObservationConfig`
 * @returns {(element: import('bpmn-js/lib/model/Types').Element) => boolean} does the element have one of them?
 */
export const requiredWhere = (fields, config) => requiredFor(...requiring(fields, config));

/**
 * `check` of a code: does it have the shape of the code system of its owner (a state, an encounter,
 * a condition)?
 *
 * @param {string} systemProp the attribute that holds the code system
 * @returns {(value: string, config: any) => string|null} the check
 */
export const codeOf = (systemProp) => (value, config) => codeError(value, config && config.get(systemProp));

/**
 * `dependsOn` of a code: its code system.
 *
 * @param {string} systemProp the attribute that holds the code system
 * @returns {(config: any) => string} reads the code system, '' when there is none
 */
export const systemOf = (systemProp) => (config) => (config && config.get(systemProp)) || '';

// The code of a state needs its system, the code and the display text together (lint SYN-31).
const STATE_CODE_FIELDS = ['codeSystem', 'code', 'codeDisplay'];

/**
 * `check` of the three parts of the code of a state: a missing one is marked as soon as another is set.
 *
 * @param {string} value the text in the field
 * @param {any} config the `synthea:StateTypeConfig`, null when it is not there
 * @returns {string|null} the message, or null when nothing is missing
 */
export const codeCompleteness = (value, config) => (
  !value && config && STATE_CODE_FIELDS.some((field) => config.get(field))
    ? 'A code needs its system, the code and the display text together.'
    : null
);

/**
 * `dependsOn` of the three parts of the code of a state: all of them.
 *
 * @param {any} config the `synthea:StateTypeConfig`, null when it is not there
 * @returns {string} changes with each part
 */
export const stateCodeKey = (config) => STATE_CODE_FIELDS.map((field) => (config && config.get(field)) || '').join('|');

/**
 * `check` of a code that is always SNOMED CT.
 *
 * @param {string} value the code
 * @returns {string|null} the message, or null when the value is fine or empty
 */
export const snomedCode = (value) => codeError(value, 'http://snomed.info/sct');

/**
 * The options of a field with a check in core/ranges.mjs, which the lint and the converter use as
 * well: the limits of a number, a range that runs backwards, a unit of time. A value the converter
 * rejects is shown as an error, one that is only implausible as a warning. The check reads the stored
 * element (the other end of a range, the kind of a condition), so it runs again when that changes.
 *
 * @param {string} type the type of the configuration element, e.g. `synthea:DelayConfig`
 * @param {string} field the attribute, e.g. `delayValue`
 * @returns {FieldOptions} `check` and `dependsOn`
 */
export const limited = (type, field) => ({
  check: (value, config) => fieldCheck(type, field, value, config),
  dependsOn: (config) => fieldDependencies(type, field, config)
});
