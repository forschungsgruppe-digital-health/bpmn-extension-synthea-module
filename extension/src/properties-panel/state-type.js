/**
 * The state type of an element as the panel sees it: the one that is stored, or the one the
 * converter infers. What belongs to each state type is in core/state-types.mjs.
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { typeName } from '../core/enums.mjs';
import { inferredStateType, readBy, stateTypesOn } from '../core/state-types.mjs';
import { getExtension } from './extension-elements.js';

const STATE_TYPE = typeName('StateTypeConfig');

// The kind of an element as core/state-types.mjs names it (the `kind` of converter/ir.mjs).
function elementKind(element) {
  if (is(element, 'bpmn:StartEvent')) return 'start';
  if (is(element, 'bpmn:EndEvent')) return 'end';
  if (is(element, 'bpmn:ExclusiveGateway')) return 'gateway';
  if (is(element, 'bpmn:CallActivity')) return 'call';
  if (is(element, 'bpmn:SubProcess')) return 'subprocess';
  if (is(element, 'bpmn:Task')) return 'task';
  return 'event';
}

/**
 * The state types the converter accepts per kind of element (core/state-types.mjs, which
 * extension/src/converter/resolve.mjs asks as well). Initial, Terminal, CallSubmodule, Guard and
 * Delay each have an element of their own (start event, end event, call activity, gateway, timer
 * event); a task is none of them. Other events accept every state type the panel offers.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {string[]} the state types
 */
export const stateTypeValuesFor = (element) => stateTypesOn(elementKind(element));

/**
 * The state type the converter infers for an element that names none (extension/src/converter/resolve.mjs,
 * `infer`): a start event is `Initial`, an end event `Terminal`, a call activity and a sub-process
 * `CallSubmodule`, a timer event `Delay`. The panel shows it as the value, so nothing has to be chosen by hand.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram-js element
 * @returns {string|undefined} the state type, undefined when the element has no fixed default
 */
export function defaultStateTypeFor(element) {
  const kind = elementKind(element);
  if (kind === 'gateway' || kind === 'task') return undefined; // a gateway is a Guard or a Simple state, by its configuration
  if (kind !== 'event') return inferredStateType(kind);
  const timer = is(element, 'bpmn:IntermediateCatchEvent')
    && (getBusinessObject(element).get('eventDefinitions') || []).some((d) => is(d, 'bpmn:TimerEventDefinition'));
  return timer ? inferredStateType('timer') : undefined;
}

/**
 * The state type of an element: the stored one, otherwise the one the converter infers.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {string|undefined} the state type, undefined when none is stored and the element has no fixed default
 */
export const stateTypeOf = (element) => getExtension(element, STATE_TYPE)?.get('stateType') || defaultStateTypeFor(element);

/**
 * Does the state type read this configuration (core/state-types.mjs, `configs`)? The converter
 * ignores a configuration on any other state type, so the panel shows its section for these only.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @param {string} config the name of the configuration, e.g. `ValueConfig`
 * @returns {boolean} true when it is read
 */
export const readsConfig = (element, config) => readBy(config).includes(stateTypeOf(element));

/**
 * Is a configuration relevant for the chosen state type? With no state type chosen nothing is hidden
 * (the type is then inferred), and a configuration that is already stored is never hidden.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @param {string[]} stateTypes the state types that read the configuration
 * @param {string} configType the type of the configuration, e.g. `synthea:CounterConfig`
 * @returns {boolean} true when its section is shown
 */
export function isRelevant(element, stateTypes, configType) {
  const type = stateTypeOf(element);
  if (!type || stateTypes.includes(type)) {
    return true;
  }
  return !!getExtension(element, configType);
}
