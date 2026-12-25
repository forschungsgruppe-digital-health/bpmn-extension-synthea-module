/**
 * The sections "Allergy" (`synthea:AllergyConfig`) and "Reaction" (`synthea:AllergyReaction`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { enumValues, typeName } from '../../core/enums.mjs';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { limited, requiredFor, snomedCode } from '../validation.js';

const ALLERGY_TYPE = typeName('AllergyConfig');
const ALLERGY_REACTION_TYPE = typeName('AllergyReaction');
const ALLERGY_TYPE_VALUES = enumValues('AllergyType');
const ALLERGY_CATEGORY_VALUES = enumValues('AllergyCategory');

const AllergyTypeEntry = makeSelectEntry(ALLERGY_TYPE, 'allergyType', 'Allergy type (required)', ALLERGY_TYPE_VALUES, {}, { required: requiredFor('AllergyOnset') });
const AllergyCategoryEntry = makeSelectEntry(ALLERGY_TYPE, 'category', 'Category (required)', ALLERGY_CATEGORY_VALUES, {}, { required: requiredFor('AllergyOnset') });
const ReactionCodeEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'code', 'SNOMED code of the reaction', { check: snomedCode });
const ReactionDisplayEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'codeDisplay', 'Display text of the reaction');
const ReactionNoneEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severityNone', 'Probability: no reaction', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severityNone') });
const ReactionMildEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severityMild', 'Probability: mild', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severityMild') });
const ReactionModerateEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severityModerate', 'Probability: moderate', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severityModerate') });
const ReactionSevereEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severitySevere', 'Probability: severe', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severitySevere') });

/**
 * The kind of allergy.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createAllergyGroup(element) {
  return {
    id: 'synthea-allergy',
    label: 'Allergy',
    entries: [
      { id: 'synthea-allergy-type', element, component: AllergyTypeEntry },
      { id: 'synthea-allergy-category', element, component: AllergyCategoryEntry }
    ]
  };
}

/**
 * One reaction and how likely each severity is; further ones can be added in the XML (as for care
 * plan activities).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createAllergyReactionGroup(element) {
  const edited = isTextFieldEntryEdited;
  return {
    id: 'synthea-allergy-reaction',
    label: 'Reaction',
    entries: [
      { id: 'synthea-reaction-code', element, component: ReactionCodeEntry, isEdited: edited },
      { id: 'synthea-reaction-display', element, component: ReactionDisplayEntry, isEdited: edited },
      { id: 'synthea-reaction-mild', element, component: ReactionMildEntry, isEdited: edited },
      { id: 'synthea-reaction-moderate', element, component: ReactionModerateEntry, isEdited: edited },
      { id: 'synthea-reaction-severe', element, component: ReactionSevereEntry, isEdited: edited },
      { id: 'synthea-reaction-none', element, component: ReactionNoneEntry, isEdited: edited }
    ]
  };
}
