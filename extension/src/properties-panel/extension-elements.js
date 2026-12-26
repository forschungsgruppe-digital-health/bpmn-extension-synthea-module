/**
 * Reads and creates the `synthea:` elements in the `bpmn:extensionElements` of a BPMN element. What is
 * created gets into the diagram with the edit that needs it (edit.js).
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
 * @param {import('./edit.js').Changes} changes the changes of the edit; what is created is added to them
 * @param {Record<string, any>} [defaults] the attributes of a new one
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement} the element that was there, or the new one
 */
export function ensureExtension(element, type, changes, defaults) {
  const businessObject = getBusinessObject(element);

  let extensionElements = businessObject.get('extensionElements');
  if (!extensionElements) {
    extensionElements = changes.create('bpmn:ExtensionElements', businessObject, { values: [] });
    changes.update(businessObject, { extensionElements });
  }

  let config = (extensionElements.get('values') || []).find((v) => is(v, type));
  if (!config) {
    config = changes.create(type, extensionElements, defaults);
    changes.update(extensionElements, {
      values: [...(extensionElements.get('values') || []), config]
    });
  }

  return config;
}
