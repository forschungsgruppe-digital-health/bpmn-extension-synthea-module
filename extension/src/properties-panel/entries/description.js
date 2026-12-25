/**
 * The explanation under a field (descriptions.js), in the language of the modeler.
 */
import { describe } from '../../descriptions.js';

/**
 * The description of a field for the panel.
 *
 * @param {(text: string) => string} translate the bpmn-js service `translate`
 * @param {string} label the label of the field, not translated
 * @returns {string|undefined} the description, undefined (no text) when there is none
 */
export function translateDescription(translate, label) {
  const text = describe(label);
  return text ? translate(text) : undefined;
}
