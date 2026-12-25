/**
 * The section "Care Plan Activity" (`synthea:CarePlanActivity`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';

const ACTIVITY_TYPE = typeName('CarePlanActivity');

const ActivityCodeEntry = makeTextEntry(ACTIVITY_TYPE, 'code', 'SNOMED code of the activity');
const ActivityDisplayEntry = makeTextEntry(ACTIVITY_TYPE, 'codeDisplay', 'Display text of the activity');

/**
 * One activity of a care plan; further activities can be added in the XML.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createCarePlanActivityGroup(element) {
  return {
    id: 'synthea-careplan-activity',
    label: 'Care Plan Activity',
    entries: [
      { id: 'synthea-activity-code', element, component: ActivityCodeEntry, isEdited: isTextFieldEntryEdited },
      { id: 'synthea-activity-display', element, component: ActivityDisplayEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}
