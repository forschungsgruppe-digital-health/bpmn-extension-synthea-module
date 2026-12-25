/**
 * The section "Vital Sign" (`synthea:VitalSignConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { readsConfig } from '../state-type.js';
import { requiredFor } from '../validation.js';

const VITAL_SIGN_TYPE = typeName('VitalSignConfig');

const VitalSignNameEntry = makeTextEntry(VITAL_SIGN_TYPE, 'vitalSign', 'Vital sign (a Synthea vital sign, e.g. Systolic Blood Pressure)', { required: requiredFor('VitalSign') });

/**
 * The name of the vital sign; the number it is set to is in the section "Value" (value.js).
 *
 * @type {import('../panel-types.js').Group}
 */
export const vitalSignGroup = {
  id: 'synthea-vital-sign',
  label: 'Vital Sign',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'VitalSignConfig'),
  entries: (element) => [{ id: 'synthea-vital-sign-name', element, component: VitalSignNameEntry, isEdited: isTextFieldEntryEdited }]
};
