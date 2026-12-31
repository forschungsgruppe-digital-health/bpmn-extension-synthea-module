/**
 * Keeps the extension data of other tools when an element changes its type or is copied and
 * pasted. bpmn-js copies the extension elements it has a descriptor for, so the `synthea:` data,
 * and leaves the others behind: a translation, a terminology annotation or a FHIR mapping at the
 * same element would be lost without a message. This module copies every such element as it is,
 * with attributes, text and children.
 *
 * It listens with a low priority: an extension that copies its own data comes first, and its copy
 * is the one that is used.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil.js';

// After the default listeners (1000), so the module only copies what nobody else copied.
const AFTER_OTHERS = 100;
// On copy after bpmn-js (750) and after extensions that take out their own data; on paste after
// bpmn-js (1000) and before those extensions, so every element gets back the position it had.
const COPY_LAST = 100;
const PASTE_FIRST = 900;

// Where a copied element keeps its business objects; `processRef` is the process of a participant.
const BUSINESS_OBJECTS = ['businessObject', 'processRef'];

// The property of an element in the clipboard that holds the data taken out of its business objects.
const FOREIGN_DATA = 'syntheaForeignData';

/**
 * @typedef {import('bpmn-js/lib/model/Types').ModdleElement} ModdleElement
 * @typedef {import('bpmn-js/lib/model/Types').Moddle} Moddle
 * @typedef {{ name: string, uri?: string, attributes: Record<string, unknown>, children: PlainNode[] }} PlainNode
 *   an element without a descriptor as plain data: the tag with its prefix, the namespace, the
 *   attributes (the text is `$body`) and the child elements
 * @typedef {{ path: (string|number)[], index: number, node: PlainNode }} Taken an element taken out of the
 *   clipboard: the keys that lead from the copied element to its owner, the position among the
 *   extension elements and the data
 */

/**
 * Is this an element of a namespace without a descriptor?
 *
 * @param {unknown} value any value of a model
 * @returns {boolean} true for an element that moddle keeps as it found it
 */
const isForeign = (value) => Boolean(/** @type {ModdleElement} */ (value)?.$descriptor?.isGeneric);

/**
 * Everything such an element holds, as data that survives `JSON.stringify()`.
 *
 * @param {ModdleElement} node the element
 * @returns {PlainNode} the data, which shares nothing with the model
 */
function toPlainNode(node) {
  const { $type: name, $children: children = [], ...attributes } = node;
  return { name, uri: node.$descriptor?.ns?.uri, attributes, children: children.map(toPlainNode) };
}

/**
 * Creates the element that `toPlainNode` described.
 *
 * @param {Moddle} moddle the model
 * @param {PlainNode} plain the data
 * @returns {ModdleElement} the element, without a parent
 */
function fromPlainNode(moddle, { name, uri, attributes, children }) {
  const node = moddle.createAny(name, uri, attributes);
  if (children.length) {
    node.$children = children.map((child) => Object.assign(fromPlainNode(moddle, child), { $parent: node }));
  }
  return node;
}

/**
 * Takes the foreign elements out of a copied business object and out of what it contains, for
 * example the data inputs of a task.
 *
 * @param {ModdleElement|undefined} businessObject the copy in the clipboard, not an element of the diagram
 * @param {(string|number)[]} path the keys that lead from the copied element to it
 * @returns {Taken[]} what was taken out
 */
function takeForeign(businessObject, path) {
  if (!businessObject || typeof businessObject !== 'object') return [];
  const { extensionElements, ...properties } = businessObject;
  const values = extensionElements?.values || [];
  const own = values.flatMap((value, index) => (isForeign(value) ? [{ path, index, node: toPlainNode(value) }] : []));
  if (own.length) extensionElements.values = values.filter((value) => !isForeign(value));

  // A property can also refer to an element of the diagram, which must stay as it is.
  const contained = Object.entries(properties)
    .flatMap(([key, value]) => (Array.isArray(value)
      ? value.map((item, index) => ({ item, itemPath: [...path, key, index] }))
      : [{ item: value, itemPath: [...path, key] }]))
    .filter(({ item }) => item?.$parent === businessObject);
  return [...own, ...contained.flatMap(({ item, itemPath }) => takeForeign(item, itemPath))];
}

/**
 * Puts a foreign element back among the extension elements of a business object.
 *
 * @param {Moddle} moddle the model
 * @param {ModdleElement} businessObject the pasted business object
 * @param {number} index the position the element had
 * @param {PlainNode} plain the data
 */
function insertForeign(moddle, businessObject, index, plain) {
  if (!businessObject.extensionElements) {
    businessObject.extensionElements = moddle.create('bpmn:ExtensionElements', { values: [] });
    businessObject.extensionElements.$parent = businessObject;
  }
  const { extensionElements } = businessObject;
  const values = extensionElements.get('values');
  const node = Object.assign(fromPlainNode(moddle, plain), { $parent: extensionElements });
  extensionElements.values = [...values.slice(0, index), node, ...values.slice(index)];
}

/**
 * Registers the listeners that copy the foreign data.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 * @param {Moddle} moddle the model (injected)
 */
export default function SyntheaForeignDataCopy(eventBus, moddle) {
  // A change of type and the copy into the clipboard: bpmn-js asks for every property who copies it.
  eventBus.on('moddleCopy.canCopyProperty', AFTER_OTHERS, ({ parent, property }) => {
    if (!isForeign(property) || !is(parent, 'bpmn:ExtensionElements')) return undefined;
    return Object.assign(fromPlainNode(moddle, toPlainNode(property)), { $parent: parent });
  });

  // An application can pass the clipboard on as JSON, for example to another browser window. What
  // reads it creates every model element by its type, which fails for a type without a
  // descriptor. So the clipboard holds the foreign elements as plain data beside the business objects.
  eventBus.on('copyPaste.copyElement', COPY_LAST, ({ descriptor }) => {
    const taken = BUSINESS_OBJECTS.flatMap((owner) => takeForeign(descriptor[owner], [owner]));
    if (taken.length) descriptor[FOREIGN_DATA] = taken;
  });

  eventBus.on('copyPaste.pasteElement', PASTE_FIRST, ({ descriptor }) => {
    for (const { path, index, node } of /** @type {Taken[]} */ (descriptor[FOREIGN_DATA] || [])) {
      const businessObject = path.reduce((owner, key) => owner?.[key], descriptor);
      if (businessObject) insertForeign(moddle, businessObject, index, node);
    }
    delete descriptor[FOREIGN_DATA];
  });
}

SyntheaForeignDataCopy.$inject = ['eventBus', 'moddle'];
