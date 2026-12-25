/**
 * The sections "Sub-condition 1" to "Sub-condition 3" of a condition that combines others (`And`,
 * `Or`, `At Least`, `At Most`; core/condition-types.mjs). Such a condition holds its sub-conditions
 * in `conditions` instead of flat fields.
 */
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
 * The groups of the sub-conditions of a condition.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @param {import('./accessors.js').GetCondition} getRootCondition reads the condition
 * @param {import('./accessors.js').EnsureCondition} ensureRootCondition creates the condition
 * @param {string} idPrefix the start of the ids of the groups and their entries, e.g. `synthea-condition`
 * @returns {{ id: string, label: string, entries: object[] }[]} one group per slot; none when the condition is no combinator
 */
export function createNestedConditionGroups(element, getRootCondition, ensureRootCondition, idPrefix) {
  const rootType = getRootCondition(element)?.get('conditionType');

  if (!isCombinator(rootType)) {
    return [];
  }

  const groups = [];

  for (let index = 0; index < MAX_NESTED_CONDITIONS; index++) {
    const { getCondition, ensureCondition } = makeNestedConditionAccessor(getRootCondition, ensureRootCondition, index);
    const fieldEntries = buildConditionFieldEntries(getCondition, ensureCondition);
    const nestedType = getCondition(element)?.get('conditionType');
    const fields = conditionFields(nestedType);

    /** @type {{ id: string, element: any, component: (props: any) => any, isEdited?: (input: any) => boolean }[]} */
    const entries = [
      {
        id: `${idPrefix}-nested-${index}-type`,
        element,
        component: makeNestedConditionSelectEntry(getCondition, ensureCondition, 'conditionType', 'Condition type', CONDITION_TYPE_VALUES)
      }
    ];

    fields.forEach((field) => {
      entries.push({
        id: `${idPrefix}-nested-${index}-${field}`,
        element,
        component: fieldEntries[field],
        isEdited: isTextFieldEntryEdited
      });
    });

    entries.push({
      id: `${idPrefix}-nested-${index}-negate`,
      element,
      component: makeNestedConditionCheckboxEntry(getCondition, ensureCondition, 'negate', 'Negate (Not)')
    });

    groups.push({
      id: `${idPrefix}-nested-${index}`,
      label: `Sub-condition ${index + 1}`,
      entries
    });
  }

  return groups;
}
