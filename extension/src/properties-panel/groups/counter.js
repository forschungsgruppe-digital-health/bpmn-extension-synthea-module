/**
 * The section "Counter" (`synthea:CounterConfig`): counts a patient attribute up or down.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { enumValues, typeName } from '../../core/enums.mjs';
import { readBy } from '../../core/state-types.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { isIntermediateEvent, isStateTask } from '../elements.js';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { isRelevant } from '../state-type.js';
import { requiredFor } from '../validation.js';

const COUNTER_TYPE = typeName('CounterConfig');
// The state types that read this configuration (core/state-types.mjs, `configs`)
const COUNTER_STATE_TYPES = readBy('CounterConfig');
const COUNTER_ACTION_VALUES = enumValues('CounterAction');

const CounterAttributeEntry = makeTextEntry(COUNTER_TYPE, 'attribute', 'Attribute name', { check: attributeNameError, required: requiredFor('Counter') });
const CounterActionEntry = makeSelectEntry(COUNTER_TYPE, 'action', 'Action', COUNTER_ACTION_VALUES, {}, { required: requiredFor('Counter') });
const CounterAmountEntry = makeTextEntry(COUNTER_TYPE, 'amount', 'Amount (default 1)', { parse: parseFloat });

/**
 * The attribute, the direction and the amount.
 *
 * @type {import('../panel-types.js').Group}
 */
export const counterGroup = {
  id: 'synthea-counter',
  label: 'Counter',
  appliesTo: (element) => (isStateTask(element) || isIntermediateEvent(element)) && isRelevant(element, COUNTER_STATE_TYPES, COUNTER_TYPE),
  entries: (element) => [
    { id: 'synthea-counter-attribute', element, component: CounterAttributeEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-counter-action', element, component: CounterActionEntry },
    { id: 'synthea-counter-amount', element, component: CounterAmountEntry, isEdited: isTextFieldEntryEdited }
  ]
};
