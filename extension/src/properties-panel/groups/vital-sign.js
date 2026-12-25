/**
 * The section "Vital Sign" (`synthea:VitalSignConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';
import { requiredFor } from '../validation.js';

const VITAL_SIGN_TYPE = typeName('VitalSignConfig');

const VitalSignNameEntry = makeTextEntry(VITAL_SIGN_TYPE, 'vitalSign', 'Vital sign (a Synthea vital sign, e.g. Systolic Blood Pressure)', { required: requiredFor('VitalSign') });

/**
 * The name of the vital sign; the number it is set to is in the section "Value" (value.js).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createVitalSignGroup(element) {
  return {
    id: 'synthea-vital-sign',
    label: 'Vital Sign',
    entries: [{ id: 'synthea-vital-sign-name', element, component: VitalSignNameEntry, isEdited: isTextFieldEntryEdited }]
  };
}
