/**
 * The section "Decision (DMN)" of a business rule task (`synthea:DecisionConfig`).
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';

const DECISION_TYPE = typeName('DecisionConfig');

const DecisionRefEntry = makeTextEntry(DECISION_TYPE, 'decisionRef', 'Decision id');

/**
 * The id of the decision whose table the task applies.
 *
 * @type {import('../panel-types.js').Group}
 */
export const decisionGroup = {
  id: 'synthea-decision',
  label: 'Decision (DMN)',
  appliesTo: (element) => is(element, 'bpmn:BusinessRuleTask'),
  entries: (element) => [
    { id: 'synthea-decision-ref', element, component: DecisionRefEntry, isEdited: isTextFieldEntryEdited }
  ]
};
