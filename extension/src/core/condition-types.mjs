/**
 * What the properties panel and the lint rules need to know about a condition type beyond its name
 * (the names are the enumeration `ConditionType` of the descriptor, see enums.mjs).
 *
 * No bpmn-js and no DOM: it runs in Node, in the browser and in the bundled lint configuration.
 */

/**
 * The condition types that combine other conditions: they hold their sub-conditions in `conditions`
 * instead of fields of their own (Synthea wiki, Generic Module Framework: Logic).
 *
 * @type {readonly string[]}
 */
export const COMBINATOR_CONDITION_TYPES = Object.freeze(['And', 'Or', 'At Least', 'At Most']);

/**
 * Does a condition of this type combine other conditions?
 *
 * @param {string|undefined} conditionType the `conditionType` of a `synthea:Condition`
 * @returns {boolean} true for `And`, `Or`, `At Least` and `At Most`
 */
export const isCombinator = (conditionType) => COMBINATOR_CONDITION_TYPES.includes(conditionType);
