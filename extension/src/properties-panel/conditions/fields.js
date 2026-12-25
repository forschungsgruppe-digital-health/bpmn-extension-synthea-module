/**
 * The fields of a condition, the same for the condition of a sequence flow, the one of a guard and a
 * sub-condition. Which of them a condition type shows is in core/condition-types.mjs (`fields`).
 *
 * Observation and the Active-* types match their entity either by the name of an attribute
 * (`referencedAttribute`) or by a code (`codeSystem` + `code` + `codeDisplay`, all three required by
 * Synthea whenever a code is used): one of the two, not both.
 */
import { typeName } from '../../core/enums.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { CODE_SYSTEM_OPTIONS } from '../code-systems.js';
import { codeOf, limited, systemOf } from '../validation.js';
import { makeNestedConditionSelectEntry, makeNestedConditionTextEntry } from './entries.js';

const CONDITION_TYPE = typeName('Condition');

/**
 * Makes the component of every field of a condition.
 *
 * @param {import('./accessors.js').GetCondition} getCondition reads the condition
 * @param {import('./accessors.js').EnsureCondition} ensureCondition creates the condition
 * @returns {Record<string, (props: { element: any, id: string }) => any>} the components, by the attribute of `synthea:Condition`
 */
export function buildConditionFieldEntries(getCondition, ensureCondition) {
  return {
    attribute: makeNestedConditionTextEntry(getCondition, ensureCondition, 'attribute', 'Attribute name', { check: attributeNameError }),
    operator: makeNestedConditionTextEntry(getCondition, ensureCondition, 'operator', 'Operator (e.g. <=, ==, >)'),
    value: makeNestedConditionTextEntry(getCondition, ensureCondition, 'value', 'Value'),
    gender: makeNestedConditionTextEntry(getCondition, ensureCondition, 'gender', 'Gender (M/F)'),
    race: makeNestedConditionTextEntry(getCondition, ensureCondition, 'race', 'Race'),
    category: makeNestedConditionTextEntry(getCondition, ensureCondition, 'category', 'Category (High/Middle/Low)'),
    quantity: makeNestedConditionTextEntry(getCondition, ensureCondition, 'quantity', 'Quantity (Age threshold, or PriorState "within" duration)', { parse: parseFloat, ...limited(CONDITION_TYPE, 'quantity') }),
    unit: makeNestedConditionTextEntry(getCondition, ensureCondition, 'unit', 'Unit (e.g. years — Age threshold, or PriorState "within" duration)', limited(CONDITION_TYPE, 'unit')),
    year: makeNestedConditionTextEntry(getCondition, ensureCondition, 'year', 'Year', { parse: parseInt }),
    month: makeNestedConditionTextEntry(getCondition, ensureCondition, 'month', 'Month', { parse: parseInt }),
    symptom: makeNestedConditionTextEntry(getCondition, ensureCondition, 'symptom', 'Symptom name'),
    vitalSign: makeNestedConditionTextEntry(getCondition, ensureCondition, 'vitalSign', 'Vital sign name'),
    referencedAttribute: makeNestedConditionTextEntry(getCondition, ensureCondition, 'referencedAttribute', 'Referenced attribute (entity to check)'),
    codeSystem: makeNestedConditionSelectEntry(getCondition, ensureCondition, 'codeSystem', 'Code system (alternative to attribute)', CODE_SYSTEM_OPTIONS, '<none>'),
    code: makeNestedConditionTextEntry(getCondition, ensureCondition, 'code', 'Code (e.g. 20570-8)', { check: codeOf('codeSystem'), dependsOn: systemOf('codeSystem') }),
    codeDisplay: makeNestedConditionTextEntry(getCondition, ensureCondition, 'codeDisplay', 'Code display text (required with a code)'),
    priorStateName: makeNestedConditionTextEntry(getCondition, ensureCondition, 'priorStateName', 'Prior state name'),
    since: makeNestedConditionTextEntry(getCondition, ensureCondition, 'since', 'Since (State_Name, optional)'),
    minimum: makeNestedConditionTextEntry(getCondition, ensureCondition, 'minimum', 'Minimum (how many sub-conditions must hold)', { parse: parseInt }),
    maximum: makeNestedConditionTextEntry(getCondition, ensureCondition, 'maximum', 'Maximum (how many sub-conditions may hold)', { parse: parseInt })
  };
}
