/**
 * Where a `synthea:Condition` is stored: on a sequence flow in `synthea:ConditionConfig` (for a
 * conditional_transition), on a gateway in `synthea:GuardConfig`, or in the list of sub-conditions
 * of another condition. Each place has a function that reads the condition and one that creates it;
 * the fields of a condition (fields.js) work with any such pair.
 */
import { typeName } from '../../core/enums.mjs';
import { ensureExtension, getExtension } from '../extension-elements.js';

const CONDITION_CONFIG_TYPE = typeName('ConditionConfig');
const GUARD_TYPE = typeName('GuardConfig');
const CONDITION_TYPE = typeName('Condition');

/**
 * Reads a condition of an element.
 *
 * @callback GetCondition
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement|null} the condition, null when there is none
 */

/**
 * Reads a condition of an element and creates it when it is not there.
 *
 * @callback EnsureCondition
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @param {import('bpmn-js/lib/features/modeling/BpmnFactory').default} bpmnFactory the bpmn-js factory
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement} the condition
 */

/**
 * The condition of a sequence flow.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a sequence flow
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement|null} the condition, null when there is none
 */
export function getFlowCondition(element) {
  const cfg = getExtension(element, CONDITION_CONFIG_TYPE);
  return cfg ? cfg.get('condition') || null : null;
}

/**
 * The condition of a sequence flow; one that is not there is created.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a sequence flow
 * @param {import('bpmn-js/lib/features/modeling/BpmnFactory').default} bpmnFactory the bpmn-js factory
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement} the condition
 */
export function ensureFlowCondition(element, bpmnFactory, modeling) {
  const cfg = ensureExtension(element, CONDITION_CONFIG_TYPE, bpmnFactory, modeling);

  let condition = cfg.get('condition');
  if (!condition) {
    condition = bpmnFactory.create(CONDITION_TYPE, {});
    condition.$parent = cfg;
    modeling.updateModdleProperties(element, cfg, { condition });
  }

  return condition;
}

/**
 * The condition a guard waits for (`allow`).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element an exclusive gateway
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement|null} the condition, null when there is none
 */
export function getGuardCondition(element) {
  const cfg = getExtension(element, GUARD_TYPE);
  return cfg ? cfg.get('allow') || null : null;
}

/**
 * The condition a guard waits for (`allow`); one that is not there is created.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element an exclusive gateway
 * @param {import('bpmn-js/lib/features/modeling/BpmnFactory').default} bpmnFactory the bpmn-js factory
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service
 * @returns {import('bpmn-js/lib/model/Types').ModdleElement} the condition
 */
export function ensureGuardCondition(element, bpmnFactory, modeling) {
  const cfg = ensureExtension(element, GUARD_TYPE, bpmnFactory, modeling);

  let allow = cfg.get('allow');
  if (!allow) {
    allow = bpmnFactory.create(CONDITION_TYPE, {});
    allow.$parent = cfg;
    modeling.updateModdleProperties(element, cfg, { allow });
  }

  return allow;
}

/**
 * The place of a sub-condition: the Nth entry of the `conditions` of another condition. Slots are
 * filled in order: creating slot N pads the list up to N with empty conditions if earlier slots were
 * skipped, so fill slot 0 before slot 1, etc.
 *
 * @param {GetCondition} getParentCondition reads the condition that holds the list
 * @param {EnsureCondition} ensureParentCondition creates the condition that holds the list
 * @param {number} index the slot, from 0
 * @returns {{ getCondition: GetCondition, ensureCondition: EnsureCondition }} reads and creates the sub-condition
 */
export function makeNestedConditionAccessor(getParentCondition, ensureParentCondition, index) {
  function getCondition(element) {
    const parent = getParentCondition(element);
    const list = parent ? parent.get('conditions') || [] : [];
    return list[index] || null;
  }

  function ensureCondition(element, bpmnFactory, modeling) {
    const parent = ensureParentCondition(element, bpmnFactory, modeling);
    let list = parent.get('conditions') || [];

    if (list.length <= index) {
      list = list.slice();
      while (list.length <= index) {
        const child = bpmnFactory.create(CONDITION_TYPE, {});
        child.$parent = parent;
        list.push(child);
      }
      modeling.updateModdleProperties(element, parent, { conditions: list });
    }

    return parent.get('conditions')[index];
  }

  return { getCondition, ensureCondition };
}
