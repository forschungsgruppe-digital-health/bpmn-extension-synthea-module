/**
 * The section "Assign to Attribute" (`synthea:AssignToAttributeConfig`): remembers the condition,
 * medication, care plan ... a state starts, so that a later state can end it (Referenced by
 * Attribute, referenced-by-attribute.js).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { assigning } from '../../core/state-types.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { isIntermediateEvent, isStateTask } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { isRelevant } from '../state-type.js';

const ASSIGN_TO_ATTRIBUTE_TYPE = typeName('AssignToAttributeConfig');
// The state types that can assign (core/state-types.mjs), as the lint rule
// assign-to-attribute-requires-valid-state asks them.
const ASSIGN_STATE_TYPES = assigning();

const AssignToAttributeEntry = makeTextEntry(ASSIGN_TO_ATTRIBUTE_TYPE, 'attribute', 'Assign result to attribute', { check: attributeNameError });

/**
 * The name of the attribute.
 *
 * @type {import('../panel-types.js').Group}
 */
export const assignToAttributeGroup = {
  id: 'synthea-assign-to-attribute',
  label: 'Assign to Attribute',
  appliesTo: (element) => (isStateTask(element) || isIntermediateEvent(element)) && isRelevant(element, ASSIGN_STATE_TYPES, ASSIGN_TO_ATTRIBUTE_TYPE),
  entries: (element) => [
    { id: 'synthea-assign-to-attribute-value', element, component: AssignToAttributeEntry, isEdited: isTextFieldEntryEdited }
  ]
};
