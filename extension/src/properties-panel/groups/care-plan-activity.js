/**
 * The section "Care Plan Activity" (`synthea:CarePlanActivity`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { readsConfig } from '../state-type.js';

const ACTIVITY_TYPE = typeName('CarePlanActivity');

const ActivityCodeEntry = makeTextEntry(ACTIVITY_TYPE, 'code', 'SNOMED code of the activity');
const ActivityDisplayEntry = makeTextEntry(ACTIVITY_TYPE, 'codeDisplay', 'Display text of the activity');

/**
 * One activity of a care plan; further activities can be added in the XML.
 *
 * @type {import('../panel-types.js').Group}
 */
export const carePlanActivityGroup = {
  id: 'synthea-careplan-activity',
  label: 'Care Plan Activity',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'CarePlanActivity'),
  entries: (element) => [
    { id: 'synthea-activity-code', element, component: ActivityCodeEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-activity-display', element, component: ActivityDisplayEntry, isEdited: isTextFieldEntryEdited }
  ]
};
