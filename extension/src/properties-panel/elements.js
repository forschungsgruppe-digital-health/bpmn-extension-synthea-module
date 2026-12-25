/**
 * The kinds of BPMN elements the sections of the panel belong to (groups/).
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { typeName } from '../core/enums.mjs';
import { getExtension } from './extension-elements.js';

const DECISION_TYPE = typeName('DecisionConfig');

/**
 * A task that becomes a state. A task with a DMN decision takes its logic from there; with one,
 * nothing else applies.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true for a task without a decision
 */
export const isStateTask = (element) => is(element, 'bpmn:Task') && !getExtension(element, DECISION_TYPE);

/**
 * An event between start and end.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true for an intermediate event
 */
export const isIntermediateEvent = (element) => is(element, 'bpmn:IntermediateCatchEvent') || is(element, 'bpmn:IntermediateThrowEvent');

/**
 * An element that calls a module.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true for a call activity and a sub-process
 */
export const isModuleCall = (element) => is(element, 'bpmn:CallActivity') || is(element, 'bpmn:SubProcess');

/**
 * The elements whose state can hold clinical details (a value, a medication, an allergy ...).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true for a task without a decision, an intermediate event and an end event
 */
export const canHoldDetails = (element) => isStateTask(element) || isIntermediateEvent(element) || is(element, 'bpmn:EndEvent');

/**
 * The elements that become a state.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a diagram element
 * @returns {boolean} true for an element that has a state type
 */
export const becomesState = (element) => canHoldDetails(element) || isModuleCall(element) || is(element, 'bpmn:StartEvent') || is(element, 'bpmn:ExclusiveGateway');
