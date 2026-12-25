/**
 * The section "Vaccine" (`synthea:VaccineConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { readsConfig } from '../state-type.js';

const VACCINE_TYPE = typeName('VaccineConfig');

const SeriesEntry = makeTextEntry(VACCINE_TYPE, 'series', 'Series (dose number, optional)', { parse: parseInt });

/**
 * The dose number; the vaccine itself is the code of the state.
 *
 * @type {import('../panel-types.js').Group}
 */
export const vaccineGroup = {
  id: 'synthea-vaccine',
  label: 'Vaccine',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'VaccineConfig'),
  entries: (element) => [{ id: 'synthea-vaccine-series', element, component: SeriesEntry, isEdited: isTextFieldEntryEdited }]
};
