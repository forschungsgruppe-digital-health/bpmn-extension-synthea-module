/**
 * The section "Guard" of an exclusive gateway (`synthea:GuardConfig`): the condition the state waits
 * for. The sections of its sub-conditions are in conditions/nested-groups.js.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { conditionFields } from '../../core/condition-types.mjs';
import { enumValues } from '../../core/enums.mjs';
import { ensureGuardCondition, getGuardCondition } from '../conditions/accessors.js';
import { makeNestedConditionCheckboxEntry, makeNestedConditionSelectEntry } from '../conditions/entries.js';
import { buildConditionFieldEntries } from '../conditions/fields.js';
import { requiredFor } from '../validation.js';

const CONDITION_TYPE_VALUES = enumValues('ConditionType');

const GuardConditionTypeEntry = makeNestedConditionSelectEntry(getGuardCondition, ensureGuardCondition, 'conditionType', 'Condition type', CONDITION_TYPE_VALUES, undefined, { required: requiredFor('Guard') });
const GuardConditionNegateEntry = makeNestedConditionCheckboxEntry(getGuardCondition, ensureGuardCondition, 'negate', 'Negate (Not)');
const GUARD_CONDITION_FIELD_ENTRIES = buildConditionFieldEntries(getGuardCondition, ensureGuardCondition);

/**
 * The condition type, the fields it needs and the negation.
 *
 * @type {import('../panel-types.js').Group}
 */
export const guardGroup = {
  id: 'synthea-guard',
  label: 'Guard',
  appliesTo: (element) => is(element, 'bpmn:ExclusiveGateway'),
  entries(element) {
    const conditionType = getGuardCondition(element)?.get('conditionType');
    const fields = conditionFields(conditionType);

    /** @type {import('../panel-types.js').Entry[]} */
    const entries = [
      { id: 'synthea-guard-condition-type', element, component: GuardConditionTypeEntry }
    ];

    fields.forEach((field) => {
      entries.push({
        id: `synthea-guard-condition-${field}`,
        element,
        component: GUARD_CONDITION_FIELD_ENTRIES[field],
        isEdited: isTextFieldEntryEdited
      });
    });

    entries.push({ id: 'synthea-guard-condition-negate', element, component: GuardConditionNegateEntry });

    return entries;
  }
};
