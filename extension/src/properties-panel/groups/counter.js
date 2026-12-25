/**
 * The section "Counter" (`synthea:CounterConfig`): counts a patient attribute up or down.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { enumValues, typeName } from '../../core/enums.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { requiredFor } from '../validation.js';

const COUNTER_TYPE = typeName('CounterConfig');
const COUNTER_ACTION_VALUES = enumValues('CounterAction');

const CounterAttributeEntry = makeTextEntry(COUNTER_TYPE, 'attribute', 'Attribute name', { check: attributeNameError, required: requiredFor('Counter') });
const CounterActionEntry = makeSelectEntry(COUNTER_TYPE, 'action', 'Action', COUNTER_ACTION_VALUES, {}, { required: requiredFor('Counter') });
const CounterAmountEntry = makeTextEntry(COUNTER_TYPE, 'amount', 'Amount (default 1)', { parse: parseFloat });

/**
 * The attribute, the direction and the amount.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createCounterGroup(element) {
  return {
    id: 'synthea-counter',
    label: 'Counter',
    entries: [
      { id: 'synthea-counter-attribute', element, component: CounterAttributeEntry, isEdited: isTextFieldEntryEdited },
      { id: 'synthea-counter-action', element, component: CounterActionEntry },
      { id: 'synthea-counter-amount', element, component: CounterAmountEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}
