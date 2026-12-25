/**
 * The sections "Sub-condition 1" to "Sub-condition 3" of a condition that combines others (`And`,
 * `Or`, `At Least`, `At Most`; core/condition-types.mjs). Such a condition holds its sub-conditions
 * in `conditions` instead of flat fields.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { conditionFields, isCombinator } from '../../core/condition-types.mjs';
import { enumValues } from '../../core/enums.mjs';
import { makeNestedConditionAccessor } from './accessors.js';
import { makeNestedConditionCheckboxEntry, makeNestedConditionSelectEntry } from './entries.js';
import { buildConditionFieldEntries } from './fields.js';

// The moddle schema allows conditions to nest arbitrarily deep (`conditions`
// is self-referencing), but the properties panel only offers editing for one
// level of sub-conditions, up to this many — a documented simplification
// (see docs/implicit-rules.md). Deeper nesting still round-trips correctly
// if hand-authored in the XML; the panel just won't build it for you.
const MAX_NESTED_CONDITIONS = 3;

const CONDITION_TYPE_VALUES = enumValues('ConditionType');

/**
 * The sections of the sub-conditions of a condition, one per slot. They show while the condition
 * combines others.
 *
 * @param {string} bpmnType the BPMN type of the elements that hold the condition, e.g. `bpmn:SequenceFlow`
 * @param {import('./accessors.js').GetCondition} getRootCondition reads the condition
 * @param {import('./accessors.js').EnsureCondition} ensureRootCondition creates the condition
 * @param {string} idPrefix the start of the ids of the sections and their entries, e.g. `synthea-condition`
 * @returns {import('../panel-types.js').Group[]} the sections
 */
export function makeNestedConditionGroups(bpmnType, getRootCondition, ensureRootCondition, idPrefix) {
  return Array.from({ length: MAX_NESTED_CONDITIONS }, (_, index) => {
    const { getCondition, ensureCondition } = makeNestedConditionAccessor(getRootCondition, ensureRootCondition, index);
    const id = `${idPrefix}-nested-${index}`;

    // Made once, not on each drawing: the panel replaces a field whose component is another one, and
    // the field then loses the focus and the message about the value just typed.
    const TypeEntry = makeNestedConditionSelectEntry(getCondition, ensureCondition, 'conditionType', 'Condition type', CONDITION_TYPE_VALUES);
    const NegateEntry = makeNestedConditionCheckboxEntry(getCondition, ensureCondition, 'negate', 'Negate (Not)');
    const fieldEntries = buildConditionFieldEntries(getCondition, ensureCondition);

    return {
      id,
      label: `Sub-condition ${index + 1}`,
      appliesTo: (element) => is(element, bpmnType) && isCombinator(getRootCondition(element)?.get('conditionType')),
      entries: (element) => [
        { id: `${id}-type`, element, component: TypeEntry },
        ...conditionFields(getCondition(element)?.get('conditionType')).map((field) => ({
          id: `${id}-${field}`,
          element,
          component: fieldEntries[field],
          isEdited: isTextFieldEntryEdited
        })),
        { id: `${id}-negate`, element, component: NegateEntry }
      ]
    };
  });
}
