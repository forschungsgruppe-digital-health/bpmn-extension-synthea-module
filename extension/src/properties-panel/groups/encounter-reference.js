/**
 * The section "Encounter Reference" (`synthea:EncounterReference`): the encounter in which a
 * condition or an allergy is diagnosed.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { targetingEncounter } from '../../core/state-types.mjs';
import { isIntermediateEvent, isStateTask } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { getExtension } from '../extension-elements.js';

const STATE_TYPE = typeName('StateTypeConfig');
const ENCOUNTER_REFERENCE_TYPE = typeName('EncounterReference');

// The state types that can name their encounter (core/state-types.mjs, `targetEncounter`), as the
// lint rule encounter-reference-requires-condition-or-allergy-context asks them.
const TARGET_ENCOUNTER_STATE_TYPES = targetingEncounter();

const EncounterReferenceEntry = makeTextEntry(ENCOUNTER_REFERENCE_TYPE, 'targetEncounter', 'Encounter reference');

// Only a stored state type that has this field counts.
function isConditionOrAllergyOnset(element) {
  return TARGET_ENCOUNTER_STATE_TYPES.includes(getExtension(element, STATE_TYPE)?.get('stateType'));
}

/**
 * The name of the encounter.
 *
 * @type {import('../panel-types.js').Group}
 */
export const encounterReferenceGroup = {
  id: 'synthea-encounter-reference',
  label: 'Encounter Reference',
  appliesTo: (element) => (isStateTask(element) || isIntermediateEvent(element)) && isConditionOrAllergyOnset(element),
  entries: (element) => [
    { id: 'synthea-encounter-reference-value', element, component: EncounterReferenceEntry, isEdited: isTextFieldEntryEdited }
  ]
};
