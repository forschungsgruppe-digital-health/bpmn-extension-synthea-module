/**
 * The section "Supply" (`synthea:SupplyItem`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';
import { snomedCode } from '../validation.js';

const SUPPLY_TYPE = typeName('SupplyItem');

const SupplyQuantityEntry = makeTextEntry(SUPPLY_TYPE, 'quantity', 'Quantity', { parse: parseInt });
const SupplyCodeEntry = makeTextEntry(SUPPLY_TYPE, 'code', 'SNOMED code of the supply', { check: snomedCode });
const SupplyDisplayEntry = makeTextEntry(SUPPLY_TYPE, 'codeDisplay', 'Display text of the supply');

/**
 * One supply; further ones can be added in the XML (as for care plan activities).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createSupplyGroup(element) {
  const edited = isTextFieldEntryEdited;
  return {
    id: 'synthea-supply',
    label: 'Supply',
    entries: [
      { id: 'synthea-supply-quantity', element, component: SupplyQuantityEntry, isEdited: edited },
      { id: 'synthea-supply-code', element, component: SupplyCodeEntry, isEdited: edited },
      { id: 'synthea-supply-display', element, component: SupplyDisplayEntry, isEdited: edited }
    ]
  };
}
