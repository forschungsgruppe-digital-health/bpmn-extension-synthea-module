/**
 * Stage *Read*: BPMN XML text -> moddle tree. Reads a string, not a file, so the same code runs in Node and
 * in the browser (the demo converts the open diagram on the client).
 */
import { BpmnModdle } from 'bpmn-moddle';
// A JSON import instead of readFileSync, so this file also runs in the browser
// (the demo converts the open diagram client-side).
import descriptor from '../../model/synthea.json' with { type: 'json' };

/**
 * The moddle descriptor of the `synthea:` extension (extension/model/synthea.json), re-exported for
 * the stages that need to know the types.
 */
export { descriptor };

/**
 * A BPMN element as bpmn-moddle gives it, with the properties the converter reads. An element has
 * those of its own kind only.
 *
 * @typedef {object} BpmnElement
 * @property {string} $type the qualified name of its type, e.g. `bpmn:UserTask`
 * @property {(type: string) => boolean} $instanceOf whether it is of that type or of a type derived from it
 * @property {{ isGeneric?: boolean, properties?: { name: string, type: string, ns: { localName: string }, isReference?: boolean, isVirtual?: boolean }[] }} $descriptor
 *   what moddle knows about its type; `isGeneric` for an element of a namespace without a descriptor
 * @property {BpmnElement} [$parent] the element it is in
 * @property {string} [id] its id
 * @property {string} [name] its label
 * @property {{ values?: { $type: string }[] }} [extensionElements] the elements of the extensions
 * @property {BpmnElement[]} [rootElements] of `bpmn:Definitions`: the processes and the collaboration
 * @property {BpmnElement[]} [messageFlows] of a `bpmn:Collaboration`
 * @property {BpmnElement[]} [flowElements] of a process or sub-process: what is drawn in it
 * @property {boolean} [triggeredByEvent] of a sub-process: it is an event sub-process
 * @property {BpmnElement} [loopCharacteristics] of an activity: its loop marker
 * @property {BpmnElement[]} [eventDefinitions] of an event: timer, message, link, ...
 * @property {BpmnElement} [default] of a gateway or an activity: its default flow
 * @property {BpmnElement} [sourceRef] of a sequence flow: where it starts
 * @property {BpmnElement} [targetRef] of a sequence flow: where it ends
 */

// The attributes bpmn-moddle turns into a boolean or a number, and the same descriptor with these
// attributes as text: read with it, a diagram says what the file says.
const CONVERTED = new Set(['Boolean', 'Integer', 'Real']);
const asText = {
  ...descriptor,
  types: descriptor.types.map((type) => ({
    ...type,
    properties: (type.properties ?? []).map((p) => (CONVERTED.has(p.type) ? { ...p, type: 'String', default: undefined } : p))
  }))
};

// fhirmap:, term:, i18n: and cp: have no descriptor here on purpose: bpmn-moddle
// keeps unknown-namespace elements as generic elements whose attributes are
// plain properties, which is all the converter needs from them.
/**
 * Parses a BPMN XML string with the `synthea:` descriptor registered.
 *
 * bpmn-moddle turns the text of a boolean or number into a value without a word about text it does not
 * understand: `negate="1"` becomes false and `probability="0,3"` becomes 0. Such an attribute is returned
 * in `misread`, so that the converter does not write a value the diagram does not contain.
 *
 * @param {string} xml the text of a .bpmn file
 * @returns {Promise<{definitions: BpmnElement, warnings: string[], misread: {owner: BpmnElement, message: string}[]}>} the root
 *   `bpmn:Definitions` element, the messages of what the parser could not place, and the attributes read as another
 *   value than the file says, each with the BPMN element it belongs to
 * @throws {Error} when the text is not well-formed XML
 */
export async function parseBpmn(xml) {
  const { rootElement, warnings } = await new BpmnModdle({ synthea: descriptor }).fromXML(xml);
  const { rootElement: text } = await new BpmnModdle({ synthea: asText }).fromXML(xml);
  return { definitions: rootElement, warnings: warnings.map((w) => w.message), misread: misreadAttributes(rootElement, text) };
}

// Both trees come from the same file, so their elements correspond one to one.
function misreadAttributes(definitions, text) {
  const texts = syntheaElements(text);
  return syntheaElements(definitions).flatMap(({ element, owner }, i) =>
    element.$descriptor.properties
      .filter((p) => CONVERTED.has(p.type) && Object.hasOwn(element, p.name))
      .flatMap((p) => {
        const name = p.ns.localName;
        const problem = misreading(p.type, texts[i].element[p.name], element[p.name]);
        return problem ? [{ owner, message: `${name}="${texts[i].element[p.name]}" in ${element.$type} ${problem}` }] : [];
      })
  );
}

// Why `text` is not the value bpmn-moddle made of it, or null when it is.
function misreading(type, text, value) {
  if (type === 'Boolean') {
    return text === String(value) ? null : `is read as ${value}. Write "true" or "false".`;
  }
  if (text.trim() && Number.isFinite(value) && Number(text) === value) return null;
  const read = Number.isFinite(value) ? `is read as ${value}` : 'is not a number';
  return `${read}. Write ${type === 'Integer' ? 'a whole number' : 'a number, with a point before the decimals (0.3)'}.`;
}

/**
 * The elements of the extension in the order of the file, nested ones included (a condition inside
 * a condition), each with the BPMN element that holds it.
 *
 * @param {BpmnElement} root the moddle element to start from, e.g. the `bpmn:Definitions`
 * @returns {{element: BpmnElement, owner: BpmnElement}[]} each `synthea:` element and the nearest element with an id around it
 */
export function syntheaElements(root) {
  const found = [];
  const visit = (element, owner) => {
    if (element.$descriptor.isGeneric) return;
    const ours = element.$type.startsWith('synthea:');
    if (ours) found.push({ element, owner });
    for (const p of element.$descriptor.properties) {
      if (p.isReference || p.isVirtual || !Object.hasOwn(element, p.name)) continue;
      for (const child of [element[p.name]].flat()) {
        if (child?.$type) visit(child, ours || !element.id ? owner : element);
      }
    }
  };
  visit(root, root);
  return found;
}
