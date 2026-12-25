/**
 * The section "Condition" of a sequence flow (`synthea:ConditionConfig`, for a
 * conditional_transition). The sections of its sub-conditions are in conditions/nested-groups.js.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { conditionFields } from '../../core/condition-types.mjs';
import { enumValues } from '../../core/enums.mjs';
import { ensureFlowCondition, getFlowCondition } from '../conditions/accessors.js';
import { makeNestedConditionCheckboxEntry, makeNestedConditionSelectEntry } from '../conditions/entries.js';
import { buildConditionFieldEntries } from '../conditions/fields.js';

const CONDITION_TYPE_VALUES = enumValues('ConditionType');

const FlowConditionTypeEntry = makeNestedConditionSelectEntry(getFlowCondition, ensureFlowCondition, 'conditionType', 'Condition type', CONDITION_TYPE_VALUES);
const FlowConditionNegateEntry = makeNestedConditionCheckboxEntry(getFlowCondition, ensureFlowCondition, 'negate', 'Negate (Not)');
const FLOW_CONDITION_FIELD_ENTRIES = buildConditionFieldEntries(getFlowCondition, ensureFlowCondition);

/**
 * The condition type, the fields it needs and the negation.
 *
 * @type {import('../panel-types.js').Group}
 */
export const conditionGroup = {
  id: 'synthea-condition',
  label: 'Condition',
  appliesTo: (element) => is(element, 'bpmn:SequenceFlow'),
  entries(element) {
    const conditionType = getFlowCondition(element)?.get('conditionType');
    const fields = conditionFields(conditionType);

    /** @type {import('../panel-types.js').Entry[]} */
    const entries = [
      { id: 'synthea-condition-type', element, component: FlowConditionTypeEntry }
    ];

    fields.forEach((field) => {
      entries.push({
        id: `synthea-condition-${field}`,
        element,
        component: FLOW_CONDITION_FIELD_ENTRIES[field],
        isEdited: isTextFieldEntryEdited
      });
    });

    entries.push({ id: 'synthea-condition-negate', element, component: FlowConditionNegateEntry });

    return entries;
  }
};
