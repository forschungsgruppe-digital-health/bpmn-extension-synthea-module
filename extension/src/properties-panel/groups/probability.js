/**
 * The section "Probability" of a sequence flow (`synthea:ProbabilityConfig`): a fixed number, or the
 * value of a patient attribute.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { DEFAULT_KINDS, PROBABILITY_KINDS, fieldsByChoice } from '../../core/choices.mjs';
import { typeName } from '../../core/enums.mjs';
import { attributeNameError } from '../../fieldValidation.js';
import { choiceOptions, kindOf, makeKindSelectEntry } from '../entries/kind-select.js';
import { makeTextEntry } from '../entries/text.js';
import { getExtension } from '../extension-elements.js';
import { limited } from '../validation.js';

const PROBABILITY_TYPE = typeName('ProbabilityConfig');

// Two alternatives that exclude each other: the fields that belong to each (core/choices.mjs). The
// choice is read from the stored kind, or from the fields that are set.
const PROBABILITY_KIND_FIELDS = fieldsByChoice(PROBABILITY_KINDS);
const DEFAULT_KIND = DEFAULT_KINDS[PROBABILITY_TYPE].kind;

const ProbabilityKindEntry = makeKindSelectEntry(PROBABILITY_TYPE, 'probabilityKind', 'Probability as', choiceOptions(PROBABILITY_KINDS), PROBABILITY_KIND_FIELDS, DEFAULT_KIND);
const ProbabilityEntry = makeTextEntry(PROBABILITY_TYPE, 'probability', 'Probability (0.0 - 1.0)', { parse: parseFloat, ...limited(PROBABILITY_TYPE, 'probability') });
const ProbabilityAttributeEntry = makeTextEntry(PROBABILITY_TYPE, 'probabilityAttribute', 'Attribute that holds the probability', { check: attributeNameError });
const ProbabilityDefaultEntry = makeTextEntry(PROBABILITY_TYPE, 'probabilityDefault', 'Default probability (used when the attribute is not set; required)', { parse: parseFloat, ...limited(PROBABILITY_TYPE, 'probabilityDefault') });

/**
 * "Probability as" decides which fields follow; the fields of the other choice are cleared.
 *
 * @type {import('../panel-types.js').Group}
 */
export const probabilityGroup = {
  id: 'synthea-probability',
  label: 'Probability',
  appliesTo: (element) => is(element, 'bpmn:SequenceFlow'),
  entries(element) {
    const kind = kindOf(getExtension(element, PROBABILITY_TYPE), 'probabilityKind', PROBABILITY_KIND_FIELDS, DEFAULT_KIND);
    /** @type {import('../panel-types.js').Entry[]} */
    const entries = [{ id: 'synthea-probability-kind', element, component: ProbabilityKindEntry }];
    if (kind === 'FIXED') {
      entries.push({ id: 'synthea-probability-value', element, component: ProbabilityEntry, isEdited: isTextFieldEntryEdited });
    }
    if (kind === 'ATTRIBUTE') {
      entries.push(
        { id: 'synthea-probability-attribute', element, component: ProbabilityAttributeEntry, isEdited: isTextFieldEntryEdited },
        { id: 'synthea-probability-default', element, component: ProbabilityDefaultEntry, isEdited: isTextFieldEntryEdited }
      );
    }
    return entries;
  }
};
