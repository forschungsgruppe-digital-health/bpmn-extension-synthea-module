/**
 * Modeling rule: an intermediate event cannot be dropped onto a task, because that would attach it
 * there as a boundary event, which the converter rejects.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { isExpanded } from 'bpmn-js/lib/util/DiUtil';

// An expanded sub-process still takes the event as content; only on its border would bpmn-js attach
// the event, and that is refused. A boundary event that is already in an imported diagram can still
// be moved (the converter reports it).
const ACTIONS = ['shape.attach', 'shape.create', 'elements.create', 'elements.move'];
const HIGH_PRIORITY = 2000;

const isEvent = (shape) => is(shape, 'bpmn:IntermediateCatchEvent') || is(shape, 'bpmn:IntermediateThrowEvent');
const isExpandedSubProcess = (target) => is(target, 'bpmn:SubProcess') && isExpanded(target);
const isHost = (target) => !!target && is(target, 'bpmn:Activity') && !isExpandedSubProcess(target);

function shapesOf(context) {
  return context.shapes || context.elements || (context.shape ? [context.shape] : []);
}

/**
 * Registers the rule on the command stack: dropping, creating or moving an intermediate event onto
 * a task or a collapsed sub-process, or onto the border of an expanded sub-process, cannot be
 * executed (the converter would report BOUNDARY_EVENT_UNSUPPORTED).
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 * @param {import('bpmn-js/lib/features/rules/BpmnRules').default} bpmnRules the rules of bpmn-js (injected), asked whether a drop would attach
 */
export default function SyntheaNoBoundaryRules(eventBus, bpmnRules) {
  ACTIONS.forEach((action) => {
    eventBus.on(`commandStack.${action}.canExecute`, HIGH_PRIORITY, function(event) {
      const { target, position } = event.context;
      const shapes = shapesOf(event.context);
      if (!target || !shapes.some(isEvent)) return;
      if (isHost(target)) return false;
      // Inside, the event becomes content of the sub-process, which the other rules decide.
      if (isExpandedSubProcess(target) && bpmnRules.canAttach(shapes, target, null, position) === 'attach') return false;
    });
  });
}

SyntheaNoBoundaryRules.$inject = ['eventBus', 'bpmnRules'];
