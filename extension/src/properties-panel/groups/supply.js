/**
 * The section "Supply" (`synthea:SupplyItem`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { readsConfig } from '../state-type.js';
import { snomedCode } from '../validation.js';

const SUPPLY_TYPE = typeName('SupplyItem');

const SupplyQuantityEntry = makeTextEntry(SUPPLY_TYPE, 'quantity', 'Quantity', { parse: parseInt });
const SupplyCodeEntry = makeTextEntry(SUPPLY_TYPE, 'code', 'SNOMED code of the supply', { check: snomedCode });
const SupplyDisplayEntry = makeTextEntry(SUPPLY_TYPE, 'codeDisplay', 'Display text of the supply');

/**
 * One supply; further ones can be added in the XML (as for care plan activities).
 *
 * @type {import('../panel-types.js').Group}
 */
export const supplyGroup = {
  id: 'synthea-supply',
  label: 'Supply',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'SupplyItem'),
  entries: (element) => [
    { id: 'synthea-supply-quantity', element, component: SupplyQuantityEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-supply-code', element, component: SupplyCodeEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-supply-display', element, component: SupplyDisplayEntry, isEdited: isTextFieldEntryEdited }
  ]
};
