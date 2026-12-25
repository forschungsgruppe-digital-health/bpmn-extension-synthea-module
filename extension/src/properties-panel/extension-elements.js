/**
 * Reads and creates the `synthea:` elements in the `bpmn:extensionElements` of a BPMN element. Every
 * change goes through the modeling service, so it can be undone.
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';

/**
 * The `synthea:` element of a type on a BPMN element.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @param {string} type e.g. `synthea:DelayConfig`
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement|null} the first one, null when there is none
 */
export function getExtension(element, type) {
  const extensionElements = getBusinessObject(element).get('extensionElements');
  if (!extensionElements) {
    return null;
  }
  return (extensionElements.get('values') || []).find((v) => is(v, type)) || null;
}

/**
 * The `synthea:` element of a type on a BPMN element; one that is not there is created.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @param {string} type e.g. `synthea:DelayConfig`
 * @param {import('bpmn-js/lib/features/modeling/BpmnFactory').default} bpmnFactory the bpmn-js factory
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service
 * @param {Record<string, any>} [defaults] the attributes of a new one
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement} the element that was there, or the new one
 */
export function ensureExtension(element, type, bpmnFactory, modeling, defaults) {
  const businessObject = getBusinessObject(element);

  let extensionElements = businessObject.get('extensionElements');
  if (!extensionElements) {
    extensionElements = bpmnFactory.create('bpmn:ExtensionElements', { values: [] });
    extensionElements.$parent = businessObject;
    modeling.updateProperties(element, { extensionElements });
  }

  let config = (extensionElements.get('values') || []).find((v) => is(v, type));
  if (!config) {
    config = bpmnFactory.create(type, defaults || {});
    config.$parent = extensionElements;
    modeling.updateModdleProperties(element, extensionElements, {
      values: [...(extensionElements.get('values') || []), config]
    });
  }

  return config;
}
