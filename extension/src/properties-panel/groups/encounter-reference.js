/**
 * The section "Encounter Reference" (`synthea:EncounterReference`): the encounter in which a
 * condition or an allergy is diagnosed.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { targetingEncounter } from '../../core/state-types.mjs';
import { makeTextEntry } from '../entries/text.js';
import { getExtension } from '../extension-elements.js';

const STATE_TYPE = typeName('StateTypeConfig');
const ENCOUNTER_REFERENCE_TYPE = typeName('EncounterReference');

// The state types that can name their encounter (core/state-types.mjs, `targetEncounter`), as the
// lint rule encounter-reference-requires-condition-or-allergy-context asks them.
const TARGET_ENCOUNTER_STATE_TYPES = targetingEncounter();

const EncounterReferenceEntry = makeTextEntry(ENCOUNTER_REFERENCE_TYPE, 'targetEncounter', 'Encounter reference');

/**
 * Can the element name its encounter? Only with a stored state type that has this field.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true for `ConditionOnset` and `AllergyOnset`
 */
export function isConditionOrAllergyOnset(element) {
  const config = getExtension(element, STATE_TYPE);
  const stateType = config ? config.get('stateType') : undefined;

  return TARGET_ENCOUNTER_STATE_TYPES.includes(stateType);
}

/**
 * The name of the encounter.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createEncounterReferenceGroup(element) {
  return {
    id: 'synthea-encounter-reference',
    label: 'Encounter Reference',
    entries: [
      { id: 'synthea-encounter-reference-value', element, component: EncounterReferenceEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}
