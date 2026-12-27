/**
 * The choices that decide which other fields apply, in one place: one entry per value of the
 * enumerations `ProbabilityKind`, `SetAttributeValueKind` and `DistributionKind` of the descriptor.
 * The properties panel (which fields a choice shows and clears), the converter (which parameters a
 * distribution needs) and the lint rule `alternatives-not-mixed` ask this module. The tables are
 * tables of `byValue`, so a value that is added to the descriptor only fails when the module loads.
 *
 * No bpmn-js and no DOM: it runs in Node, in the browser and in the bundled lint configuration.
 */
import { byValue, typeName } from './enums.mjs';

/**
 * @typedef {object} Choice
 * @property {string} label how the properties panel calls the choice
 * @property {string[]} fields the fields of the configuration that belong to it; the fields of the
 *   other choices are alternatives to them
 */

/**
 * "Probability as" on a sequence flow (`synthea:ProbabilityConfig`, `probabilityKind`).
 *
 * @type {Readonly<Record<string, Choice>>}
 */
export const PROBABILITY_KINDS = byValue('ProbabilityKind', {
  FIXED: { label: 'Fixed number', fields: ['probability'] },
  ATTRIBUTE: { label: 'Value of a patient attribute', fields: ['probabilityAttribute', 'probabilityDefault'] }
});

/**
 * "Value as" of a SetAttribute state (`synthea:SetAttributeConfig`, `valueKind`).
 *
 * @type {Readonly<Record<string, Choice>>}
 */
export const SET_ATTRIBUTE_VALUE_KINDS = byValue('SetAttributeValueKind', {
  VALUE: { label: 'Fixed value', fields: ['value'] },
  ATTRIBUTE: { label: 'Copy of another attribute', fields: ['valueAttribute'] },
  DISTRIBUTION: {
    label: 'Drawn from a distribution',
    fields: ['distribution', 'distributionRound', 'distributionValue', 'distributionMean',
      'distributionStandardDeviation', 'distributionMin', 'distributionMax', 'distributionLow', 'distributionHigh']
  }
});

/**
 * The choice that applies when an element names none, and the field that holds it: "Fixed number" for
 * a probability, "Fixed value" for a SetAttribute state. An element that says only this says nothing.
 *
 * @type {Readonly<Record<string, {field: string, kind: string}>>}
 */
export const DEFAULT_KINDS = Object.freeze({
  [typeName('ProbabilityConfig')]: { field: 'probabilityKind', kind: 'FIXED' },
  [typeName('SetAttributeConfig')]: { field: 'valueKind', kind: 'VALUE' }
});

/**
 * The parameters of each distribution of a SetAttribute state (States wiki, Delay "distribution"):
 * the ones it needs and the ones it can have. A parameter `mean` is the field `distributionMean` of
 * `synthea:SetAttributeConfig`.
 *
 * @type {Readonly<Record<string, {need: string[], optional: string[]}>>}
 */
export const DISTRIBUTIONS = byValue('DistributionKind', {
  EXACT: { need: ['value'], optional: [] },
  UNIFORM: { need: ['low', 'high'], optional: [] },
  GAUSSIAN: { need: ['mean', 'standardDeviation'], optional: ['min', 'max'] },
  EXPONENTIAL: { need: ['mean'], optional: [] }
});

/**
 * The fields of each choice, by its value.
 *
 * @param {Readonly<Record<string, Choice>>} choices `PROBABILITY_KINDS` or `SET_ATTRIBUTE_VALUE_KINDS`
 * @returns {Record<string, string[]>} e.g. `{ FIXED: ['probability'], ATTRIBUTE: [...] }`
 */
export const fieldsByChoice = (choices) => Object.fromEntries(Object.entries(choices).map(([value, choice]) => [value, choice.fields]));
