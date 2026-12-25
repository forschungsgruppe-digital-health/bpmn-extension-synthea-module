/**
 * The section "Symptom" (`synthea:SymptomConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';
import { requiredFor } from '../validation.js';

const SYMPTOM_TYPE = typeName('SymptomConfig');

const SymptomNameEntry = makeTextEntry(SYMPTOM_TYPE, 'symptom', 'Symptom name (e.g. Cough)', { required: requiredFor('Symptom') });

/**
 * The name of the symptom; its severity is in the section "Value" (value.js).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createSymptomGroup(element) {
  return {
    id: 'synthea-symptom',
    label: 'Symptom',
    entries: [{ id: 'synthea-symptom-name', element, component: SymptomNameEntry, isEdited: isTextFieldEntryEdited }]
  };
}
