/**
 * What each condition type is, in one place: one entry per value of the enumeration `ConditionType`
 * of the descriptor. The properties panel (which fields a condition shows) and the lint rules (which
 * operators and values a condition takes) ask this module; the converter keeps its own table of the
 * same kind (converter/conditions.mjs). Both are tables of `byValue`, so a condition type that is
 * added to the descriptor only fails when the modules load.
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
 *   operators   the list of extension/model/synthea.values.json the `operator` comes from; without
 *               the key the lint does not check the operator
 *   oneOf       a field with a fixed list of values: the `field`, the `list` of synthea.values.json
 *               and what the messages call it (`label`)
 *   combinator  the type combines other conditions: it holds them in `conditions` instead of fields
 *               of its own (Synthea wiki, Generic Module Framework: Logic)
 *   bound       for a combinator that counts: the field with the number of sub-conditions that
 *               have to be true
 */
import { byValue } from './enums.mjs';

const ENTITY = ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay'];
const COMPARISON = 'comparisonOperators';
const WITH_NIL = 'allOperators';

/**
 * @typedef {object} ConditionTypeEntry
 * @property {string[]} fields the fields of `synthea:Condition` that belong to the type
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
  'Attribute': { fields: ['attribute', 'operator', 'value'], operators: WITH_NIL },
  'Gender': { fields: ['gender'], oneOf: { field: 'gender', list: 'gender', label: 'gender' } },
  'Race': { fields: ['race'], oneOf: { field: 'race', list: 'race', label: 'race' } },
  'Socioeconomic Status': { fields: ['category'], oneOf: { field: 'category', list: 'socioeconomicStatus', label: 'socioeconomic status' } },
  'Age': { fields: ['quantity', 'unit', 'operator'], operators: COMPARISON },
  'Date': { fields: ['year', 'month', 'operator'], operators: COMPARISON },
  'Symptom': { fields: ['symptom', 'operator', 'value'], operators: COMPARISON },
  'Observation': { fields: [...ENTITY, 'operator', 'value'], operators: WITH_NIL },
  'Vital Sign': { fields: ['vitalSign', 'operator', 'value'], operators: COMPARISON },
  'Active Condition': { fields: ENTITY },
  'Active Medication': { fields: ENTITY },
  'Active Allergy': { fields: ENTITY },
  'Active CarePlan': { fields: ENTITY },
  'PriorState': { fields: ['priorStateName', 'since', 'quantity', 'unit'] },
  'True': { fields: [] },
  'False': { fields: [] },
  'And': { fields: [], combinator: true },
  'Or': { fields: [], combinator: true },
  'At Least': { fields: ['minimum'], combinator: true, bound: 'minimum' },
  'At Most': { fields: ['maximum'], combinator: true, bound: 'maximum' }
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
