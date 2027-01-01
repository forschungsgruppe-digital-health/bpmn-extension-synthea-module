/**
 * The section "Set Attribute" (`synthea:SetAttributeConfig`): gives a patient attribute a fixed
 * value, the value of another attribute or a value drawn from a distribution.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { DEFAULT_KINDS, DISTRIBUTIONS, SET_ATTRIBUTE_VALUE_KINDS, fieldsByChoice } from '../../core/choices.mjs';
import { enumValues, typeName } from '../../core/enums.mjs';
import { readBy } from '../../core/state-types.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { isIntermediateEvent, isStateTask } from '../elements.js';
import { makeCheckboxEntry } from '../entries/checkbox.js';
import { choiceOptions, kindOf, makeKindSelectEntry } from '../entries/kind-select.js';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { getExtension } from '../extension-elements.js';
import { isRelevant } from '../state-type.js';
import { limited, requiredFor } from '../validation.js';

const SET_ATTRIBUTE_TYPE = typeName('SetAttributeConfig');
// The state types that read this configuration (core/state-types.mjs, `configs`)
const SET_ATTRIBUTE_STATE_TYPES = readBy('SetAttributeConfig');

// Alternatives that exclude each other: the fields that belong to each (core/choices.mjs). The
// choice is read from the stored kind, or from the fields that are set.
const SET_ATTRIBUTE_KIND_FIELDS = fieldsByChoice(SET_ATTRIBUTE_VALUE_KINDS);
const DEFAULT_KIND = DEFAULT_KINDS[SET_ATTRIBUTE_TYPE].kind;

// The distributions and the parameters each has (core/choices.mjs)
const DISTRIBUTION_KINDS = enumValues('DistributionKind');
const distributionParameters = (kind) => (kind && Object.hasOwn(DISTRIBUTIONS, kind) ? [...DISTRIBUTIONS[kind].need, ...DISTRIBUTIONS[kind].optional] : []);

const SetAttributeKindEntry = makeKindSelectEntry(SET_ATTRIBUTE_TYPE, 'valueKind', 'Value as', choiceOptions(SET_ATTRIBUTE_VALUE_KINDS), SET_ATTRIBUTE_KIND_FIELDS, DEFAULT_KIND);
const SetAttributeEntry = makeTextEntry(SET_ATTRIBUTE_TYPE, 'attribute', 'Attribute name', { check: attributeNameError, required: requiredFor('SetAttribute') });
const SetAttributeValueEntry = makeTextEntry(SET_ATTRIBUTE_TYPE, 'value', 'Value (number, true/false or text)');
const SetAttributeValueAttributeEntry = makeTextEntry(SET_ATTRIBUTE_TYPE, 'valueAttribute', 'Attribute to copy the value from');

const DistributionKindEntry = makeSelectEntry(SET_ATTRIBUTE_TYPE, 'distribution', 'Distribution', DISTRIBUTION_KINDS);
const DistributionRoundEntry = makeCheckboxEntry(SET_ATTRIBUTE_TYPE, 'distributionRound', 'Round to a whole number');
const distributionParameter = (prop, label) => makeTextEntry(SET_ATTRIBUTE_TYPE, prop, label, { parse: parseFloat, ...limited(SET_ATTRIBUTE_TYPE, prop) });
const DISTRIBUTION_PARAMETER_ENTRIES = {
  value: distributionParameter('distributionValue', 'Value'),
  mean: distributionParameter('distributionMean', 'Mean'),
  standardDeviation: distributionParameter('distributionStandardDeviation', 'Standard deviation'),
  min: distributionParameter('distributionMin', 'Minimum (optional)'),
  max: distributionParameter('distributionMax', 'Maximum (optional)'),
  low: distributionParameter('distributionLow', 'Lowest value'),
  high: distributionParameter('distributionHigh', 'Highest value')
};

/**
 * "Value as" decides which fields follow (a fixed value, a copy of another attribute or a
 * distribution); the fields of the other choices are cleared when the choice changes.
 *
 * @type {import('../panel-types.js').Group}
 */
export const setAttributeGroup = {
  id: 'synthea-set-attribute',
  label: 'Set Attribute',
  appliesTo: (element) => (isStateTask(element) || isIntermediateEvent(element)) && isRelevant(element, SET_ATTRIBUTE_STATE_TYPES, SET_ATTRIBUTE_TYPE),
  entries(element) {
    const config = getExtension(element, SET_ATTRIBUTE_TYPE);
    const kind = kindOf(config, 'valueKind', SET_ATTRIBUTE_KIND_FIELDS, DEFAULT_KIND);
    /** @type {import('../panel-types.js').Entry[]} */
    const entries = [
      { id: 'synthea-set-attribute-value', element, component: SetAttributeEntry, isEdited: isTextFieldEntryEdited },
      { id: 'synthea-set-attribute-kind', element, component: SetAttributeKindEntry }
    ];
    if (kind === 'VALUE') {
      entries.push({ id: 'synthea-set-attribute-assigned-value', element, component: SetAttributeValueEntry, isEdited: isTextFieldEntryEdited });
    }
    if (kind === 'ATTRIBUTE') {
      entries.push({ id: 'synthea-set-attribute-value-attribute', element, component: SetAttributeValueAttributeEntry, isEdited: isTextFieldEntryEdited });
    }
    if (kind === 'DISTRIBUTION') {
      entries.push(
        { id: 'synthea-distribution-kind', element, component: DistributionKindEntry },
        { id: 'synthea-distribution-round', element, component: DistributionRoundEntry }
      );
      for (const parameter of distributionParameters(config.get('distribution'))) {
        entries.push({ id: `synthea-distribution-${parameter}`, element, component: DISTRIBUTION_PARAMETER_ENTRIES[parameter], isEdited: isTextFieldEntryEdited });
      }
    }
    return entries;
  }
};
