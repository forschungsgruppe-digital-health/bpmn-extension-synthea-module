/**
 * The section "Assign to Attribute" (`synthea:AssignToAttributeConfig`): remembers the condition,
 * medication, care plan ... a state starts, so that a later state can end it (Referenced by
 * Attribute, referenced-by-attribute.js).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { makeTextEntry } from '../entries/text.js';

const ASSIGN_TO_ATTRIBUTE_TYPE = typeName('AssignToAttributeConfig');

const AssignToAttributeEntry = makeTextEntry(ASSIGN_TO_ATTRIBUTE_TYPE, 'attribute', 'Assign result to attribute', { check: attributeNameError });

/**
 * The name of the attribute.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createAssignToAttributeGroup(element) {
  return {
    id: 'synthea-assign-to-attribute',
    label: 'Assign to Attribute',
    entries: [
      { id: 'synthea-assign-to-attribute-value', element, component: AssignToAttributeEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}
