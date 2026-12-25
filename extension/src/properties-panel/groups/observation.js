/**
 * The section "Observation" (`synthea:ObservationConfig`).
 */
import { enumValues, typeName } from '../../core/enums.mjs';
import { makeSelectEntry } from '../entries/select.js';
import { requiredWhere } from '../validation.js';

const OBSERVATION_TYPE = typeName('ObservationConfig');
// HL7 observation categories (the list the Synthea wiki points to)
const OBSERVATION_CATEGORY_VALUES = enumValues('ObservationCategory');

const ObservationCategoryEntry = makeSelectEntry(OBSERVATION_TYPE, 'category', 'Observation category', OBSERVATION_CATEGORY_VALUES, {}, { required: requiredWhere(['category'], 'ObservationConfig') });

/**
 * The category of the observation; what it records is in the section "Value" (value.js).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createObservationGroup(element) {
  return {
    id: 'synthea-observation',
    label: 'Observation',
    entries: [{ id: 'synthea-observation-category', element, component: ObservationCategoryEntry }]
  };
}
