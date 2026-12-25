/**
 * The section "Symptom" (`synthea:SymptomConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { readsConfig } from '../state-type.js';
import { requiredFor } from '../validation.js';

const SYMPTOM_TYPE = typeName('SymptomConfig');

const SymptomNameEntry = makeTextEntry(SYMPTOM_TYPE, 'symptom', 'Symptom name (e.g. Cough)', { required: requiredFor('Symptom') });

/**
 * The name of the symptom; its severity is in the section "Value" (value.js).
 *
 * @type {import('../panel-types.js').Group}
 */
export const symptomGroup = {
  id: 'synthea-symptom',
  label: 'Symptom',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'SymptomConfig'),
  entries: (element) => [{ id: 'synthea-symptom-name', element, component: SymptomNameEntry, isEdited: isTextFieldEntryEdited }]
};
