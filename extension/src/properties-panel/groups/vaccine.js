/**
 * The section "Vaccine" (`synthea:VaccineConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';

const VACCINE_TYPE = typeName('VaccineConfig');

const SeriesEntry = makeTextEntry(VACCINE_TYPE, 'series', 'Series (dose number, optional)', { parse: parseInt });

/**
 * The dose number; the vaccine itself is the code of the state.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createVaccineGroup(element) {
  return {
    id: 'synthea-vaccine',
    label: 'Vaccine',
    entries: [{ id: 'synthea-vaccine-series', element, component: SeriesEntry, isEdited: isTextFieldEntryEdited }]
  };
}
