/**
 * The section "Documentation Only" (`synthea:DocumentationOnly`): the element stays in the diagram
 * but becomes no state.
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { CheckboxEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { typeName } from '../../core/enums.mjs';
import { ensureExtension, getExtension } from '../extension-elements.js';

const DOCUMENTATION_ONLY_TYPE = typeName('DocumentationOnly');

/**
 * Tasks, exclusive gateways and intermediate events can be marked "documentation only"
 * (extension/src/converter/documentation.mjs: DOCUMENTATION_ONLY_NOT_ALLOWED).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true when the element can be marked
 */
export function canBeDocumentationOnly(element) {
  return is(element, 'bpmn:Task') || is(element, 'bpmn:ExclusiveGateway') ||
    is(element, 'bpmn:IntermediateCatchEvent') || is(element, 'bpmn:IntermediateThrowEvent');
}

/**
 * Is the element marked "documentation only"?
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true when it can be marked and is
 */
export const isDocumentationOnly = (element) => canBeDocumentationOnly(element) && !!getExtension(element, DOCUMENTATION_ONLY_TYPE);

function DocumentationOnlyEntry(props) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const bpmnFactory = useService('bpmnFactory');
  const translate = useService('translate');

  const getValue = () => !!getExtension(element, DOCUMENTATION_ONLY_TYPE);

  const setValue = (value) => {
    if (value) {
      ensureExtension(element, DOCUMENTATION_ONLY_TYPE, bpmnFactory, modeling);
      return;
    }
    const extensionElements = getBusinessObject(element).get('extensionElements');
    modeling.updateModdleProperties(element, extensionElements, {
      values: (extensionElements.get('values') || []).filter((v) => !is(v, DOCUMENTATION_ONLY_TYPE))
    });
  };

  return CheckboxEntry({ element, id, label: translate('No Synthea state (documentation only)'), getValue, setValue });
}

/**
 * The switch that marks the element.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a task, an exclusive gateway or an intermediate event
 * @returns {import('../panel-types.js').Section} the section
 */
export function createDocumentationOnlyGroup(element) {
  return {
    id: 'synthea-documentation-only',
    label: 'Documentation Only',
    entries: [
      { id: 'synthea-documentation-only-switch', element, component: DocumentationOnlyEntry }
    ]
  };
}
