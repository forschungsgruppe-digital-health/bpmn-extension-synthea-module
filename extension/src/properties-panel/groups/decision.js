/**
 * The section "Decision (DMN)" of a business rule task (`synthea:DecisionConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';

const DECISION_TYPE = typeName('DecisionConfig');

const DecisionRefEntry = makeTextEntry(DECISION_TYPE, 'decisionRef', 'Decision id');

/**
 * The id of the decision whose table the task applies.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a business rule task
 * @returns {import('../panel-types.js').Section} the section
 */
export function createDecisionGroup(element) {
  return {
    id: 'synthea-decision',
    label: 'Decision (DMN)',
    entries: [
      { id: 'synthea-decision-ref', element, component: DecisionRefEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}
