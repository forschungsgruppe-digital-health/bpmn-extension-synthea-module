/**
 * Reads, creates, changes and removes the `synthea:` elements in the `bpmn:extensionElements` of a
 * BPMN element. The changes are added to those of the edit (edit.js), which is one undo step.
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { DEFAULT_KINDS } from '../core/choices.mjs';
import { typeName } from '../core/enums.mjs';

// The element says something by being there, also without an attribute: a state that ends something
// names it by an attribute, whose name may still be missing (groups/referenced-by-attribute.js).
// Such an element is removed with `removeExtensions` only. The other one, `synthea:DocumentationOnly`,
// has no attribute that could be emptied.
const MARKER_TYPES = [typeName('ReferencedByAttributeConfig')];

/**
 * Everything in the extension elements of a BPMN element, also what belongs to other extensions.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement[]} the elements, none when there are no extension elements
 */
export const getExtensions = (element) => getBusinessObject(element).get('extensionElements')?.get('values') || [];

/**
 * The `synthea:` element of a type on a BPMN element.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @param {string} type e.g. `synthea:DelayConfig`
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement|null} the first one, null when there is none
 */
export function getExtension(element, type) {
  return getExtensions(element).find((v) => is(v, type)) || null;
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

// Does a `synthea:` element hold nothing that says something, once `properties` are set on `target`
// (the element itself or one inside it)? A value that is the default of the descriptor says nothing
// (it is not written to the file), nor does the kind that applies when none is named.
function holdsNothing(moddleElement, target, properties) {
  if (Object.keys(moddleElement.$attrs || {}).length) return false; // an attribute this version does not know
  const defaultKind = DEFAULT_KINDS[moddleElement.$type];
  return moddleElement.$descriptor.properties.every((property) => {
    const name = property.ns.localName;
    const value = moddleElement === target && name in properties ? properties[name] : moddleElement.get(property.name);
    if (value === undefined || value === null || value === '' || value === property.default) return true;
    if (defaultKind && name === defaultKind.field && value === defaultKind.kind) return true;
    if (Array.isArray(value)) return value.every((item) => item.$descriptor?.properties && holdsNothing(item, target, properties));
    return !!value.$descriptor?.properties && holdsNothing(value, target, properties);
  });
}

/**
 * Removes `synthea:` elements from a BPMN element, and with the last one the `bpmn:extensionElements`.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @param {import('bpmn-js/lib/model/Types').ModdleElement[]} removed the elements to remove
 * @param {Pick<import('./edit.js').Changes, 'update'>} changes the changes of the edit; the removal is added to them
 */
export function removeExtensions(element, removed, changes) {
  const values = getExtensions(element);
  const kept = values.filter((v) => !removed.includes(v));
  if (kept.length === values.length) return;
  if (kept.length) {
    changes.update(getBusinessObject(element).get('extensionElements'), { values: kept });
  } else {
    changes.update(getBusinessObject(element), { extensionElements: undefined });
  }
}

/**
 * Changes attributes of a `synthea:` element, or of a condition inside one. When nothing is left in it,
 * it is removed instead, so that an emptied section leaves the diagram as it was before something was
 * entered: the converter reads an empty element as one whose values are missing. The same goes for the
 * element around it.
 *
 * What stays although it is empty: an element that says something by being there (`MARKER_TYPES`); one
 * of several of the same type, because the panel edits the first and would show the next one in the
 * same fields; and a sub-condition before a filled one, because the panel numbers them.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @param {import('bpmn-js/lib/model/Types').ModdleElement} moddleElement the `synthea:` element, or a `synthea:Condition` inside it
 * @param {Record<string, any>} properties the new values by attribute, undefined to remove one
 * @param {Pick<import('./edit.js').Changes, 'update'>} changes the changes of the edit; the removal is added to them
 */
export function updateExtension(element, moddleElement, properties, changes) {
  const change = () => changes.update(moddleElement, properties);
  const parent = moddleElement.$parent;
  if (!parent || !holdsNothing(moddleElement, moddleElement, properties)) return change();

  if (is(parent, 'bpmn:ExtensionElements')) {
    const alone = parent.get('values').filter((v) => is(v, moddleElement.$type)).length === 1;
    if (!alone || MARKER_TYPES.includes(moddleElement.$type)) return change();
    return removeExtensions(element, [moddleElement], changes);
  }

  // A condition: in the list of another one, or the only one of its parent (`condition`, `allow`).
  const conditions = parent.$descriptor.propertiesByName.conditions ? parent.get('conditions') : [];
  if (conditions.includes(moddleElement)) {
    const nothing = (item) => holdsNothing(item, moddleElement, properties);
    const last = conditions.findLastIndex((item) => !nothing(item));
    if (last > conditions.indexOf(moddleElement)) return change();
    return updateExtension(element, parent, { conditions: last < 0 ? undefined : conditions.slice(0, last + 1) }, changes);
  }
  const holder = parent.$descriptor.properties.find((property) => parent.get(property.name) === moddleElement);
  return holder ? updateExtension(element, parent, { [holder.ns.localName]: undefined }, changes) : change();
}
