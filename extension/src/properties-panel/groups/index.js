/**
 * The sections of the group "Synthea", one file each. This list decides their order for every
 * element; the test extension/test/modeler/panel-order.test.mjs records what each element shows.
 */
import { ensureFlowCondition, ensureGuardCondition, getFlowCondition, getGuardCondition } from '../conditions/accessors.js';
import { makeNestedConditionGroups } from '../conditions/nested-groups.js';
import { allergyGroup, allergyReactionGroup } from './allergy.js';
import { assignToAttributeGroup } from './assign-to-attribute.js';
import { carePlanActivityGroup } from './care-plan-activity.js';
import { conditionGroup } from './condition.js';
import { counterGroup } from './counter.js';
import { decisionGroup } from './decision.js';
import { delayGroup } from './delay.js';
import { displayGroup } from './display.js';
import { documentationOnlyGroup, isDocumentationOnly } from './documentation-only.js';
import { encounterContextGroup } from './encounter-context.js';
import { encounterReferenceGroup } from './encounter-reference.js';
import { guardGroup } from './guard.js';
import { imagingSeriesGroup } from './imaging-series.js';
import { medicationGroup, prescriptionGroup } from './medication.js';
import { observationGroup } from './observation.js';
import { probabilityGroup } from './probability.js';
import { referencedByAttributeGroup } from './referenced-by-attribute.js';
import { reportObservationsGroup } from './report-observations.js';
import { setAttributeGroup } from './set-attribute.js';
import { codeGroup, stateTypeGroup } from './state-type.js';
import { submoduleGroup } from './submodule.js';
import { supplyGroup } from './supply.js';
import { symptomGroup } from './symptom.js';
import { vaccineGroup } from './vaccine.js';
import { valueGroup } from './value.js';
import { vitalSignGroup } from './vital-sign.js';

/**
 * All sections in the order shown.
 *
 * @type {import('../panel-types.js').Group[]}
 */
export const GROUPS = [
  displayGroup,
  decisionGroup,
  stateTypeGroup,
  codeGroup,
  delayGroup,
  probabilityGroup,
  conditionGroup,
  ...makeNestedConditionGroups('bpmn:SequenceFlow', getFlowCondition, ensureFlowCondition, 'synthea-condition'),
  guardGroup,
  ...makeNestedConditionGroups('bpmn:ExclusiveGateway', getGuardCondition, ensureGuardCondition, 'synthea-guard-condition'),
  encounterContextGroup,
  counterGroup,
  setAttributeGroup,
  assignToAttributeGroup,
  referencedByAttributeGroup,
  symptomGroup,
  observationGroup,
  vitalSignGroup,
  valueGroup,
  medicationGroup,
  prescriptionGroup,
  supplyGroup,
  allergyGroup,
  allergyReactionGroup,
  vaccineGroup,
  carePlanActivityGroup,
  imagingSeriesGroup,
  reportObservationsGroup,
  encounterReferenceGroup,
  submoduleGroup,
  documentationOnlyGroup
];

/**
 * The sections an element shows. A documentation-only element stays in the diagram but gets no
 * state: it has no other Synthea settings (the converter rejects both together), so only the switch
 * is shown.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @param {import('didi').Injector} injector the bpmn-js injector
 * @returns {import('../panel-types.js').Group[]} the sections in the order shown
 */
export const groupsFor = (element, injector) => (isDocumentationOnly(element)
  ? [documentationOnlyGroup]
  : GROUPS.filter((group) => group.appliesTo(element, injector)));
