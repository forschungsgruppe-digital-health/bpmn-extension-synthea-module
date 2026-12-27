/**
 * The kind of a diagram element as core/state-types.mjs names it (the `kind` of converter/ir.mjs),
 * for the parts of the editor module that ask which state types an element can have.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil.js';

/**
 * The kind of an element that becomes a state.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {string} one of `ELEMENT_KINDS` (core/state-types.mjs) without `timer`; `event` for
 *   everything that is none of the others
 */
export function elementKind(element) {
  if (is(element, 'bpmn:StartEvent')) return 'start';
  if (is(element, 'bpmn:EndEvent')) return 'end';
  if (is(element, 'bpmn:ExclusiveGateway')) return 'gateway';
  if (is(element, 'bpmn:CallActivity')) return 'call';
  if (is(element, 'bpmn:SubProcess')) return 'subprocess';
  if (is(element, 'bpmn:Task')) return 'task';
  return 'event';
}
