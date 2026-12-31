/**
 * Keeps the place of an element in the file when its deletion is undone. bpmn-js puts an element
 * that comes back at the end of its list. The converter reads the order: the branches of a gateway
 * are tried in the order of their flows, and Synthea gives the last branch whatever the others
 * leave (extension/src/converter/ir.mjs, transitions.mjs). Without this module, deleting a branch
 * and undoing it would change the module although the diagram looks the same.
 *
 * Remembered before the deletion and restored after the undo: the position among the
 * `flowElements` or `artifacts` of the parent, of a flow also the position in `outgoing` of its
 * source and in `incoming` of its target, and the position of the drawing in its plane.
 */
import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';
import { getBusinessObject, getDi } from 'bpmn-js/lib/util/ModelUtil.js';

// Before bpmn-js takes the element out of the model, and after it has put the element back.
const BEFORE_BPMN_JS = 2000;
const AFTER_BPMN_JS = 500;

const COMMANDS = ['connection.delete', 'shape.delete'];

// The lists of a parent whose order is the order in the file.
const CONTAINMENTS = ['flowElements', 'artifacts'];

/**
 * @typedef {import('bpmn-js/lib/model/Types').ModdleElement} ModdleElement
 * @typedef {{ owner: ModdleElement, list: string, index: number }} Place a position in a list of `owner`
 */

/**
 * The position of a model element in a list of another one.
 *
 * @param {ModdleElement|undefined} owner the element that holds the list
 * @param {string} list the name of the list
 * @param {ModdleElement} item the element to look for
 * @returns {Place[]} the place, nothing when the element is not in the list
 */
function placeIn(owner, list, item) {
  const index = owner?.[list]?.indexOf(item) ?? -1;
  return owner && index !== -1 ? [{ owner, list, index }] : [];
}

/**
 * Every place of an element that the file shows.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a shape or a connection
 * @returns {{ item: ModdleElement, places: Place[] }[]} the business object and the drawing with their places
 */
function placesOf(element) {
  const businessObject = getBusinessObject(element);
  const di = getDi(element);
  return [
    {
      item: businessObject,
      places: [
        ...CONTAINMENTS.flatMap((list) => placeIn(businessObject.$parent, list, businessObject)),
        ...placeIn(businessObject.sourceRef, 'outgoing', businessObject),
        ...placeIn(businessObject.targetRef, 'incoming', businessObject)
      ]
    },
    ...(di ? [{ item: di, places: placeIn(di.$parent, 'planeElement', di) }] : [])
  ];
}

/**
 * Moves an element back to a place, when it is in that list again.
 *
 * @param {ModdleElement} item the element
 * @param {Place} place where it was
 */
function moveBack(item, { owner, list, index }) {
  const elements = owner[list];
  const at = elements ? elements.indexOf(item) : -1;
  if (at === -1 || at === index) return;
  elements.splice(at, 1);
  elements.splice(Math.min(index, elements.length), 0, item);
}

/**
 * Registers the module on the command stack: before a shape or a connection is deleted, and after
 * the deletion was undone.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 */
export default function SyntheaElementOrder(eventBus) {
  CommandInterceptor.call(this, eventBus);

  // Per run of a command: redo runs it again, and then the places are read again.
  const remembered = new WeakMap();
  // A label has no place of its own: it shares the business object of its element.
  const elementOf = (context) => {
    const element = context.shape || context.connection;
    return element && !element.labelTarget && getBusinessObject(element)?.$type ? element : undefined;
  };

  // For the type check: `this` is a CommandInterceptor (the call above and the prototype below),
  // which a function used as a constructor cannot say.
  const interceptor = /** @type {CommandInterceptor} */ (/** @type {unknown} */ (this));
  interceptor.execute(COMMANDS, BEFORE_BPMN_JS, (context) => {
    const element = elementOf(context);
    if (element) remembered.set(context, placesOf(element));
  }, true);
  interceptor.reverted(COMMANDS, AFTER_BPMN_JS, (context) => {
    for (const { item, places } of remembered.get(context) || []) {
      for (const place of places) moveBack(item, place);
    }
  }, true);
}

SyntheaElementOrder.$inject = ['eventBus'];
SyntheaElementOrder.prototype = Object.create(CommandInterceptor.prototype);
SyntheaElementOrder.prototype.constructor = SyntheaElementOrder;
