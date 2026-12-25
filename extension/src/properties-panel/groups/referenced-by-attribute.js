/**
 * The section "Referenced by Attribute" (`synthea:ReferencedByAttributeConfig`): how a state that
 * ends something names what it ends.
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { SelectEntry, isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { typeName } from '../../core/enums.mjs';
import { referencing } from '../../core/state-types.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { canHoldDetails } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { ensureExtension, getExtension } from '../extension-elements.js';
import { stateTypeOf, isRelevant } from '../state-type.js';

const STATE_TYPE = typeName('StateTypeConfig');
const REFERENCED_BY_ATTRIBUTE_TYPE = typeName('ReferencedByAttributeConfig');
// The state types that name an earlier one (core/state-types.mjs), as the lint rule
// referenced-by-attribute-requires-valid-state asks them.
const REFERENCED_STATE_TYPES = referencing();

function ReferencedByModeEntry(props) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const bpmnFactory = useService('bpmnFactory');
  const translate = useService('translate');

  const death = stateTypeOf(element) === 'Death';
  const getValue = () => (getExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE) ? 'ATTRIBUTE' : 'CODE');

  const setValue = (value) => {
    if (value === 'ATTRIBUTE') {
      ensureExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE, bpmnFactory, modeling);
      const state = getExtension(element, STATE_TYPE);
      if (state) {
        modeling.updateModdleProperties(element, state, { codeSystem: undefined, code: undefined, codeDisplay: undefined });
      }
      return;
    }
    const extensionElements = getBusinessObject(element).get('extensionElements');
    const reference = (extensionElements?.get('values') || []).find((v) => is(v, REFERENCED_BY_ATTRIBUTE_TYPE));
    if (reference) {
      modeling.updateModdleProperties(element, extensionElements, {
        values: extensionElements.get('values').filter((v) => v !== reference)
      });
    }
  };

  const getOptions = () => [
    { value: 'CODE', label: translate(death ? 'Code of the cause (optional)' : 'Code, or the nearest earlier start state') },
    { value: 'ATTRIBUTE', label: translate('Attribute set by an earlier state') }
  ];

  return SelectEntry({ element, id, label: translate(death ? 'Cause of death by' : 'Names the ended entity by'), getValue, setValue, getOptions });
}

const ReferencedByAttributeEntry = makeTextEntry(REFERENCED_BY_ATTRIBUTE_TYPE, 'attribute', 'Reference the attribute set by an earlier Assign to Attribute', { check: attributeNameError });

/**
 * "Names the ended entity by": its code (or, for an end state, the nearest earlier start state),
 * or an attribute that an earlier state assigned. The choice is the presence of the config; picking
 * the attribute clears the code, picking the code removes the reference.
 *
 * @type {import('../panel-types.js').Group}
 */
export const referencedByAttributeGroup = {
  id: 'synthea-referenced-by-attribute',
  label: 'Referenced by Attribute',
  appliesTo: (element) => canHoldDetails(element) && isRelevant(element, REFERENCED_STATE_TYPES, REFERENCED_BY_ATTRIBUTE_TYPE),
  entries(element) {
    const byAttribute = !!getExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE);
    /** @type {import('../panel-types.js').Entry[]} */
    const entries = [{ id: 'synthea-referenced-by-attribute-mode', element, component: ReferencedByModeEntry }];
    if (byAttribute) {
      entries.push({ id: 'synthea-referenced-by-attribute-value', element, component: ReferencedByAttributeEntry, isEdited: isTextFieldEntryEdited });
    }
    return entries;
  }
};
