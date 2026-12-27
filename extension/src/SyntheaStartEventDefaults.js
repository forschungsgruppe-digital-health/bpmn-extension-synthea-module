/**
 * Default: every start event gets the state type `Initial`, so nobody has to choose it. The
 * converter infers it anyway (extension/src/converter/resolve.mjs); writing it into the diagram makes it
 * visible in the properties panel and in the file. It is set when a start event is created, dropped
 * from the palette, or made out of another element with the replace menu (for example a message
 * start event, whose `bpmn:` event definition then stays). A start event that already names a state
 * type is left alone; one that came along from the replaced element and does not fit is gone by then
 * (SyntheaReplaceStateType.js).
 */
import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil.js';

const STATE_TYPE = 'synthea:StateTypeConfig';

/**
 * Gives a start event the state type `Initial`, unless it already names one.
 *
 * @param {import('bpmn-js/lib/model/Types').Shape} shape a diagram-js shape
 * @param {import('bpmn-js/lib/features/modeling/BpmnFactory').default} bpmnFactory the bpmn-js factory that creates moddle elements
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service
 * @returns {boolean} true when the state type was set
 */
export function ensureInitial(shape, bpmnFactory, modeling) {
  if (!shape || !is(shape, 'bpmn:StartEvent')) return false;

  const businessObject = getBusinessObject(shape);
  let extensionElements = businessObject.get('extensionElements');
  if (!extensionElements) {
    extensionElements = bpmnFactory.create('bpmn:ExtensionElements', { values: [] });
    extensionElements.$parent = businessObject;
    modeling.updateProperties(shape, { extensionElements });
  }

  const values = extensionElements.get('values') || [];
  const existing = values.find((v) => is(v, STATE_TYPE));
  if (existing?.get('stateType')) return false;

  if (existing) {
    modeling.updateModdleProperties(shape, existing, { stateType: 'Initial' });
  } else {
    const config = bpmnFactory.create(STATE_TYPE, { stateType: 'Initial' });
    config.$parent = extensionElements;
    modeling.updateModdleProperties(shape, extensionElements, { values: [...values, config] });
  }
  return true;
}

/**
 * Registers the default on the command stack: after a start event is created or replaced.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 * @param {import('bpmn-js/lib/features/modeling/BpmnFactory').default} bpmnFactory the bpmn-js factory (injected)
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service (injected)
 */
export default function SyntheaStartEventDefaults(eventBus, bpmnFactory, modeling) {
  CommandInterceptor.call(this, eventBus);

  // For the type check: `this` is a CommandInterceptor (the call above and the prototype below),
  // which a function used as a constructor cannot say.
  const interceptor = /** @type {CommandInterceptor} */ (/** @type {unknown} */ (this));
  // The listeners return nothing: a value would keep the listeners after them from running.
  interceptor.postExecuted('shape.create', (context) => { ensureInitial(context.shape, bpmnFactory, modeling); }, true);
  interceptor.postExecuted('shape.replace', (context) => { ensureInitial(context.newShape, bpmnFactory, modeling); }, true);
}

SyntheaStartEventDefaults.$inject = ['eventBus', 'bpmnFactory', 'modeling'];
SyntheaStartEventDefaults.prototype = Object.create(CommandInterceptor.prototype);
SyntheaStartEventDefaults.prototype.constructor = SyntheaStartEventDefaults;
