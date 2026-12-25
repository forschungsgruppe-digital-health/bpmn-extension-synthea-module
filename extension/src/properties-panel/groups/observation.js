/**
 * The section "Observation" (`synthea:ObservationConfig`).
 */
import { enumValues, typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { makeSelectEntry } from '../entries/select.js';
import { readsConfig } from '../state-type.js';
import { requiredWhere } from '../validation.js';

const OBSERVATION_TYPE = typeName('ObservationConfig');
// HL7 observation categories (the list the Synthea wiki points to)
const OBSERVATION_CATEGORY_VALUES = enumValues('ObservationCategory');

const ObservationCategoryEntry = makeSelectEntry(OBSERVATION_TYPE, 'category', 'Observation category', OBSERVATION_CATEGORY_VALUES, {}, { required: requiredWhere(['category'], 'ObservationConfig') });

/**
 * The category of the observation; what it records is in the section "Value" (value.js).
 *
 * @type {import('../panel-types.js').Group}
 */
export const observationGroup = {
  id: 'synthea-observation',
  label: 'Observation',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'ObservationConfig'),
  entries: (element) => [{ id: 'synthea-observation-category', element, component: ObservationCategoryEntry }]
};
