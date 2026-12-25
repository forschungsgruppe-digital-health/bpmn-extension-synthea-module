/**
 * What each condition type is, in one place: one entry per value of the enumeration `ConditionType`
 * of the descriptor. The properties panel (which fields a condition shows), the lint rules (which
 * operators and values a condition takes) and the converter (which fields it needs, which operators
 * it knows) ask this module; how a condition is written is in a table of the converter of the same
 * kind (converter/conditions.mjs). Both are tables of `byValue`, so a condition type that is added to
 * the descriptor only fails when the modules load.
 *
 * No bpmn-js and no DOM: it runs in Node, in the browser and in the bundled lint configuration.
 *
 * The keys of an entry:
 *
 *   fields      the fields of `synthea:Condition` that belong to the type, in the order the panel
 *               shows them. `operator` and `value` are shared by several types; Observation and the
 *               Active types name their entity by an attribute (`referencedAttribute`) or by a code
 *               (`codeSystem`, `code`, `codeDisplay`), one of the two. PriorState uses `quantity` and
 *               `unit` for Synthea's `within`, the fields Age uses for the age.
 *   required    the fields Synthea cannot do without; an array entry is a choice of which one has to
 *               be set. The value is not needed with "is nil" and "is not nil". The entity of
 *               Observation and the Active types is checked where it is read (converter/conditions.mjs)
 *   operators   the list of extension/model/synthea.values.json the `operator` comes from; without
 *               the key the type has no operator
 *   oneOf       a field with a fixed list of values: the `field`, the `list` of synthea.values.json
 *               and what the messages call it (`label`)
 *   combinator  the type combines other conditions: it holds them in `conditions` instead of fields
 *               of its own (Synthea wiki, Generic Module Framework: Logic)
 *   bound       for a combinator that counts: the field with the number of sub-conditions that
 *               have to be true
 *
 * `required` is what the Logic page of the wiki lists for the type, which marks nothing as optional,
 * less what the engine (v4.0.0, Logic.java) does without: `since` and `within` of PriorState and the
 * value of a nil test. Without one of the others Synthea throws an exception (a missing operator,
 * gender, unit, minimum, list of conditions, ...) or decides by something nobody set: it compares a
 * symptom or a vital sign that has no value with 0, and never finds a prior state without a name.
 */
import values from '../../model/synthea.values.json' with { type: 'json' };
import { byValue } from './enums.mjs';

const ENTITY = ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay'];
const COMPARISON = 'comparisonOperators';
const WITH_NIL = 'allOperators';

/**
 * @typedef {object} ConditionTypeEntry
 * @property {string[]} fields the fields of `synthea:Condition` that belong to the type
 * @property {(string|string[])[]} required the fields Synthea needs; an array entry is a choice
 * @property {string} [operators] the list of synthea.values.json the operator comes from
 * @property {{field: string, list: string, label: string}} [oneOf] a field with a fixed list of values
 * @property {boolean} [combinator] it combines other conditions
 * @property {string} [bound] the field with the number of sub-conditions that have to be true
 */

/**
 * The registry: one entry per condition type, in the order of the descriptor.
 *
 * @type {Readonly<Record<string, ConditionTypeEntry>>}
 */
export const CONDITION_TYPES = byValue('ConditionType', /** @type {Record<string, ConditionTypeEntry>} */ ({
  'Attribute': { fields: ['attribute', 'operator', 'value'], required: ['attribute', 'operator', 'value'], operators: WITH_NIL },
  'Gender': { fields: ['gender'], required: ['gender'], oneOf: { field: 'gender', list: 'gender', label: 'gender' } },
  'Race': { fields: ['race'], required: ['race'], oneOf: { field: 'race', list: 'race', label: 'race' } },
  'Socioeconomic Status': { fields: ['category'], required: ['category'], oneOf: { field: 'category', list: 'socioeconomicStatus', label: 'socioeconomic status' } },
  'Age': { fields: ['quantity', 'unit', 'operator'], required: ['operator', 'quantity', 'unit'], operators: COMPARISON },
  'Date': { fields: ['year', 'month', 'operator'], required: ['operator', ['year', 'month']], operators: COMPARISON },
  'Symptom': { fields: ['symptom', 'operator', 'value'], required: ['symptom', 'operator', 'value'], operators: COMPARISON },
  'Observation': { fields: [...ENTITY, 'operator', 'value'], required: ['operator', 'value'], operators: WITH_NIL },
  'Vital Sign': { fields: ['vitalSign', 'operator', 'value'], required: ['vitalSign', 'operator', 'value'], operators: COMPARISON },
  'Active Condition': { fields: ENTITY, required: [] },
  'Active Medication': { fields: ENTITY, required: [] },
  'Active Allergy': { fields: ENTITY, required: [] },
  'Active CarePlan': { fields: ENTITY, required: [] },
  'PriorState': { fields: ['priorStateName', 'since', 'quantity', 'unit'], required: ['priorStateName'] },
  'True': { fields: [], required: [] },
  'False': { fields: [], required: [] },
  'And': { fields: [], required: ['conditions'], combinator: true },
  'Or': { fields: [], required: ['conditions'], combinator: true },
  'At Least': { fields: ['minimum'], required: ['minimum', 'conditions'], combinator: true, bound: 'minimum' },
  'At Most': { fields: ['maximum'], required: ['maximum', 'conditions'], combinator: true, bound: 'maximum' }
}));

const [FIRST] = Object.keys(CONDITION_TYPES);

/**
 * The condition types that combine other conditions.
 *
 * @type {readonly string[]}
 */
export const COMBINATOR_CONDITION_TYPES = Object.freeze(Object.keys(CONDITION_TYPES).filter((type) => CONDITION_TYPES[type].combinator));

/**
 * Does a condition of this type combine other conditions?
 *
 * @param {string|undefined} conditionType the `conditionType` of a `synthea:Condition`
 * @returns {boolean} true for `And`, `Or`, `At Least` and `At Most`
 */
export const isCombinator = (conditionType) => COMBINATOR_CONDITION_TYPES.includes(conditionType);

/**
 * What the registry says about a condition type.
 *
 * @param {string|undefined} conditionType the `conditionType` of a `synthea:Condition`
 * @returns {ConditionTypeEntry|undefined} its entry, undefined for a type the descriptor does not have
 */
export const conditionType = (conditionType) => (conditionType !== undefined && Object.hasOwn(CONDITION_TYPES, conditionType) ? CONDITION_TYPES[conditionType] : undefined);

/**
 * The fields of `synthea:Condition` the properties panel shows for a condition type.
 *
 * @param {string|undefined} type the `conditionType` of a `synthea:Condition`
 * @returns {string[]} the fields; for a condition without a type, or with one the descriptor does
 *   not have (a diagram edited by hand), the fields of the first type, `Attribute`
 */
export const conditionFields = (type) => (conditionType(type) ?? CONDITION_TYPES[FIRST]).fields;

/**
 * The operators a condition type takes.
 *
 * @param {string|undefined} type the `conditionType` of a `synthea:Condition`
 * @returns {string[]|undefined} the operators, undefined for a type that has none
 */
export const operatorsOf = (type) => values.lists[conditionType(type)?.operators];

const NIL_OPERATORS = ['is nil', 'is not nil'];

/**
 * Does the operator ask whether there is a value at all? Then the condition needs no `value`.
 *
 * @param {string|undefined} operator the `operator` of a `synthea:Condition`
 * @returns {boolean} true for `is nil` and `is not nil`
 */
export const isNilOperator = (operator) => NIL_OPERATORS.includes(operator);

// An empty text names nothing (an attribute, a unit), but it is a value an attribute can be compared with.
function isMissing(condition, field) {
  const value = condition[field];
  if (value === undefined || value === null) return true;
  if (field === 'conditions') return value.length === 0;
  return field !== 'value' && String(value).trim() === '';
}

/**
 * The fields Synthea needs that a condition does not have. Its sub-conditions are not looked at.
 *
 * @param {import('./element-types.mjs').Condition} condition the condition element
 * @returns {string[]} what is missing, e.g. `["operator", "one of year | month"]`; empty when the condition is complete
 */
export function missingConditionFields(condition) {
  return (conditionType(condition.conditionType)?.required ?? []).flatMap((need) => {
    if (Array.isArray(need)) return need.every((field) => isMissing(condition, field)) ? [`one of ${need.join(' | ')}`] : [];
    if (need === 'value' && isNilOperator(condition.operator)) return [];
    return isMissing(condition, need) ? [need] : [];
  });
}
