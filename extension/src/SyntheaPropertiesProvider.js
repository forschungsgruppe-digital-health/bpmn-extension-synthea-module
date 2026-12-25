/**
 * The properties panel of the extension: one group "Synthea" with a collapsible section per
 * `synthea:` type, showing only the fields that fit the chosen state type and that the converter
 * accepts. The short explanations under the fields are in descriptions.js.
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { CollapsibleEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { jsx, jsxs } from '@bpmn-io/properties-panel/preact/jsx-runtime';
import { PROBLEMS_ENTRY_ID } from './SyntheaDiagnostics.js';
import { typeName } from './core/enums.mjs';
import { assigning, readBy, referencing } from './core/state-types.mjs';
import { getExtension } from './properties-panel/extension-elements.js';
import { appliesTo, stateTypeOf } from './properties-panel/state-type.js';
import { ensureFlowCondition, ensureGuardCondition, getFlowCondition, getGuardCondition } from './properties-panel/conditions/accessors.js';
import { createNestedConditionGroups } from './properties-panel/conditions/nested-groups.js';
import { createAllergyGroup, createAllergyReactionGroup } from './properties-panel/groups/allergy.js';
import { createAssignToAttributeGroup } from './properties-panel/groups/assign-to-attribute.js';
import { createCarePlanActivityGroup } from './properties-panel/groups/care-plan-activity.js';
import { createConditionGroup } from './properties-panel/groups/condition.js';
import { createCounterGroup } from './properties-panel/groups/counter.js';
import { createDecisionGroup } from './properties-panel/groups/decision.js';
import { createDelayGroup } from './properties-panel/groups/delay.js';
import { createDisplayGroup } from './properties-panel/groups/display.js';
import { canBeDocumentationOnly, createDocumentationOnlyGroup, isDocumentationOnly } from './properties-panel/groups/documentation-only.js';
import { createEncounterContextGroup } from './properties-panel/groups/encounter-context.js';
import { createEncounterReferenceGroup, isConditionOrAllergyOnset } from './properties-panel/groups/encounter-reference.js';
import { createGuardGroup } from './properties-panel/groups/guard.js';
import { createImagingSeriesGroup } from './properties-panel/groups/imaging-series.js';
import { createMedicationGroup, createPrescriptionGroup } from './properties-panel/groups/medication.js';
import { createObservationGroup } from './properties-panel/groups/observation.js';
import { createProbabilityGroup } from './properties-panel/groups/probability.js';
import { createReferencedByAttributeGroup } from './properties-panel/groups/referenced-by-attribute.js';
import { createReportObservationsGroup } from './properties-panel/groups/report-observations.js';
import { createSetAttributeGroup } from './properties-panel/groups/set-attribute.js';
import { createStateTypeGroups } from './properties-panel/groups/state-type.js';
import { createSubmoduleGroup } from './properties-panel/groups/submodule.js';
import { createSupplyGroup } from './properties-panel/groups/supply.js';
import { createSymptomGroup } from './properties-panel/groups/symptom.js';
import { createVaccineGroup } from './properties-panel/groups/vaccine.js';
import { createValueGroup } from './properties-panel/groups/value.js';
import { createVitalSignGroup } from './properties-panel/groups/vital-sign.js';

const LOW_PRIORITY = 500;

const DECISION_TYPE = typeName('DecisionConfig');
const COUNTER_TYPE = typeName('CounterConfig');
const SET_ATTRIBUTE_TYPE = typeName('SetAttributeConfig');
const ASSIGN_TO_ATTRIBUTE_TYPE = typeName('AssignToAttributeConfig');
const REFERENCED_BY_ATTRIBUTE_TYPE = typeName('ReferencedByAttributeConfig');

// Which state types a group applies to (core/state-types.mjs, `configs`): the converter reads a
// configuration for these state types only, and the lint rules
// assign-to-attribute-requires-valid-state and referenced-by-attribute-requires-valid-state ask the
// same lists.
const COUNTER_STATE_TYPES = readBy('CounterConfig');
const SET_ATTRIBUTE_STATE_TYPES = readBy('SetAttributeConfig');
const ASSIGN_STATE_TYPES = assigning();
const REFERENCED_STATE_TYPES = referencing();

// Which sections of the Synthea group are open, per element (kept while the diagram is open, not
// saved). The section id contains the element id, so every element has sections of its own and
// starts with the first one open until the user opens or closes one.
const openSections = new Map();

function rememberToggles(injector) {
  const eventBus = injector.get('eventBus');

  const onClick = (event) => {
    const header = event.target.closest && event.target.closest('.bio-properties-panel-collapsible-entry-header');
    const entry = header && header.closest('[data-entry-id^="synthea-section-"]');
    if (!entry) return;
    // the panel flips its state after this click handler ran
    setTimeout(() => openSections.set(entry.getAttribute('data-entry-id'), entry.classList.contains('open')), 0);
  };

  document.addEventListener('click', onClick);
  eventBus.on('diagram.destroy', () => document.removeEventListener('click', onClick));
  eventBus.on('import.done', () => openSections.clear());
}

/**
 * Registers the provider with the properties panel. Its `getGroups` adds the group "Synthea" for
 * the selected element; which sections it holds depends on the BPMN type of the element and on the
 * state type that is already set.
 *
 * @param {{ registerProvider: (priority: number, provider: { getGroups: (element: import('bpmn-js/lib/model/Types').Element) => (groups: object[]) => object[] }) => void }} propertiesPanel
 *   the properties panel service (injected)
 * @param {import('didi').Injector} injector the bpmn-js injector (injected); used to remember which sections are open
 */
export default function SyntheaMiniPropertiesProvider(propertiesPanel, injector) {
  rememberToggles(injector);

  this.getGroups = function(element) {
    return function(groups) {
      const firstOwn = groups.length;

      // A documentation-only element stays in the diagram but gets no state: it has no other Synthea
      // settings (the converter rejects both together), so only the switch is shown.
      const documentable = canBeDocumentationOnly(element);
      const documentationOnly = isDocumentationOnly(element);

      // The process (nothing selected): settings of the view of the whole diagram.
      if ((is(element, 'bpmn:Process') || is(element, 'bpmn:Collaboration')) && injector.get('syntheaAnnotationVisibility', false)) {
        groups.push(createDisplayGroup(element));
      }

      if (documentationOnly) {
        groups.push(createDocumentationOnlyGroup(element));
      } else {
        if (is(element, 'bpmn:StartEvent')) {
          groups.push(...createStateTypeGroups(element));
        }

        if (is(element, 'bpmn:EndEvent')) {
          groups.push(...createStateTypeGroups(element));
          groups.push(createEncounterContextGroup(element));
          if (appliesTo(element, REFERENCED_STATE_TYPES, REFERENCED_BY_ATTRIBUTE_TYPE)) {
            groups.push(createReferencedByAttributeGroup(element));
          }
          groups.push(...createStateDetailGroups(element));
        }

        // A business rule task takes its logic from a DMN decision; with one, nothing else applies.
        if (is(element, 'bpmn:BusinessRuleTask')) {
          groups.push(createDecisionGroup(element));
        }

        if (is(element, 'bpmn:Task') && !getExtension(element, DECISION_TYPE)) {
          groups.push(...createStateTypeGroups(element));
          groups.push(createEncounterContextGroup(element));
          if (appliesTo(element, COUNTER_STATE_TYPES, COUNTER_TYPE)) {
            groups.push(createCounterGroup(element));
          }
          if (appliesTo(element, SET_ATTRIBUTE_STATE_TYPES, SET_ATTRIBUTE_TYPE)) {
            groups.push(createSetAttributeGroup(element));
          }
          if (appliesTo(element, ASSIGN_STATE_TYPES, ASSIGN_TO_ATTRIBUTE_TYPE)) {
            groups.push(createAssignToAttributeGroup(element));
          }
          if (appliesTo(element, REFERENCED_STATE_TYPES, REFERENCED_BY_ATTRIBUTE_TYPE)) {
            groups.push(createReferencedByAttributeGroup(element));
          }
          groups.push(...createStateDetailGroups(element));

          if (isConditionOrAllergyOnset(element)) {
            groups.push(createEncounterReferenceGroup(element));
          }
        }

        if (is(element, 'bpmn:SubProcess') || is(element, 'bpmn:CallActivity')) {
          groups.push(...createStateTypeGroups(element));
          groups.push(createEncounterContextGroup(element));
          // A sub-process with content becomes a module of its own, which it calls; only an empty one
          // names a module of a file of its own.
          const hasContent = is(element, 'bpmn:SubProcess') && (getBusinessObject(element).get('flowElements') || []).length > 0;
          if (is(element, 'bpmn:SubProcess') && stateTypeOf(element) === 'CallSubmodule' && !hasContent) {
            groups.push(createSubmoduleGroup(element));
          }
        }

        if (is(element, 'bpmn:IntermediateCatchEvent') || is(element, 'bpmn:IntermediateThrowEvent')) {
          groups.push(...createStateTypeGroups(element));
          groups.push(createDelayGroup(element));
          groups.push(createEncounterContextGroup(element));
          if (appliesTo(element, ASSIGN_STATE_TYPES, ASSIGN_TO_ATTRIBUTE_TYPE)) {
            groups.push(createAssignToAttributeGroup(element));
          }
          if (appliesTo(element, REFERENCED_STATE_TYPES, REFERENCED_BY_ATTRIBUTE_TYPE)) {
            groups.push(createReferencedByAttributeGroup(element));
          }
          groups.push(...createStateDetailGroups(element));

          if (isConditionOrAllergyOnset(element)) {
            groups.push(createEncounterReferenceGroup(element));
          }
        }

        if (is(element, 'bpmn:SequenceFlow')) {
          groups.push(createProbabilityGroup(element));
          groups.push(createConditionGroup(element));
          groups.push(...createNestedConditionGroups(element, getFlowCondition, ensureFlowCondition, 'synthea-condition'));
        }

        if (is(element, 'bpmn:ExclusiveGateway')) {
          groups.push(...createStateTypeGroups(element));
          groups.push(createGuardGroup(element));
          groups.push(...createNestedConditionGroups(element, getGuardCondition, ensureGuardCondition, 'synthea-guard-condition'));
        }

        if (is(element, 'bpmn:CallActivity')) {
          groups.push(createSubmoduleGroup(element));
        }

        if (documentable) {
          groups.push(createDocumentationOnlyGroup(element));
        }
      }

      // Everything above is ours: fold it into one "Synthea" group whose sections open and
      // close on their own, so the panel shows a single entry instead of a long list.
      const own = groups.splice(firstOwn);
      const diagnostics = injector.get('syntheaDiagnostics', false);
      const hasProblems = !!(diagnostics && diagnostics.messagesFor(element.id).length);
      if (own.length || hasProblems) {
        groups.push(createSyntheaGroup(own, element));
      }

      return groups;
    };
  };

  propertiesPanel.registerProvider(LOW_PRIORITY, this);
}

SyntheaMiniPropertiesProvider.$inject = ['propertiesPanel', 'injector'];

// --- groups ------------------------------------------------------------

// The panel marks the group as edited when a section has a value: a text, a ticked box or a
// chosen option. It hands over the first input of the section, from which the whole section is read.
function isSectionEdited(input) {
  const section = input && input.closest('.bio-properties-panel-collapsible-entry');

  if (!section) {
    return false;
  }

  return [...section.querySelectorAll('input, select, textarea')].some(
    (field) => (field.type === 'checkbox' ? field.checked : !!field.value)
  );
}

// One group "Synthea" holding every synthea: group as a collapsible section of its own.
// The first section starts open. Above them the list "Problems" of what the lint and the converter
// found on the element (SyntheaDiagnostics.js); it shows nothing while there is nothing. An element
// without sections gets the group only when it has problems already when the panel draws it.
function createSyntheaGroup(sections, element) {
  const problems = [{ id: PROBLEMS_ENTRY_ID, element, component: ProblemsEntry }];
  return {
    id: 'synthea',
    label: 'Synthea',
    shouldOpen: true,
    entries: [...problems, ...sections.map((section, index) => ({
      id: `synthea-section-${section.id}@${element.id}`,
      component: CollapsibleEntry,
      label: section.label,
      open: openSections.get(`synthea-section-${section.id}@${element.id}`) ?? index === 0,
      entries: section.entries,
      isEdited: isSectionEdited
    }))]
  };
}

const SEVERITY_CLASS = { error: 'bio-properties-panel-error', warning: 'bio-properties-panel-warning', info: 'bio-properties-panel-info' };
const SOURCE_LABEL = { lint: 'Lint', converter: 'Converter' };

// The list of what the lint and the converter found on the element, most severe first. Messages that
// belong to one field are also shown under that field (SyntheaDiagnostics.js).
function ProblemsEntry(props) {
  const { element, id } = props;
  const diagnostics = useService('syntheaDiagnostics');
  const translate = useService('translate');
  const rank = { error: 2, warning: 1, info: 0 };
  const messages = [...(diagnostics ? diagnostics.messagesFor(element.id) : [])].sort((a, b) => rank[b.severity] - rank[a.severity]);
  if (!messages.length) return null;
  return jsxs('div', {
    class: 'bio-properties-panel-entry synthea-problems',
    'data-entry-id': id,
    children: [
      jsx('div', { class: 'bio-properties-panel-label', children: `${translate('Problems')} (${messages.length})` }),
      ...messages.map((m) => jsx('div', {
        class: SEVERITY_CLASS[m.severity] || SEVERITY_CLASS.error,
        children: jsx('span', {
          class: 'bio-properties-panel-error-message bio-properties-panel-diagnostic-message',
          title: m.code,
          children: `${translate(SOURCE_LABEL[m.source] || m.source)}: ${m.message}`
        })
      }))
    ]
  });
}

// Does the state type read this configuration (core/state-types.mjs, `configs`)? The converter
// ignores a configuration on any other state type, so the panel shows its section for these only.
const reads = (type, config) => readBy(config).includes(type);

// The sections for the fields only some state types have (Synthea requires them for
// Symptom, Observation, ImagingStudy; Death may carry a time span).
function createStateDetailGroups(element) {
  const type = stateTypeOf(element);
  const groups = [];

  if (reads(type, 'SymptomConfig')) {
    groups.push(createSymptomGroup(element));
  }
  if (reads(type, 'ObservationConfig')) {
    groups.push(createObservationGroup(element));
  }
  if (reads(type, 'VitalSignConfig')) {
    groups.push(createVitalSignGroup(element));
  }
  if (reads(type, 'ValueConfig')) {
    groups.push(createValueGroup(element));
  }
  if (reads(type, 'MedicationConfig')) {
    groups.push(createMedicationGroup(element), createPrescriptionGroup(element));
  }
  if (reads(type, 'SupplyItem')) {
    groups.push(createSupplyGroup(element));
  }
  if (reads(type, 'AllergyConfig')) {
    groups.push(createAllergyGroup(element), createAllergyReactionGroup(element));
  }
  if (reads(type, 'VaccineConfig')) {
    groups.push(createVaccineGroup(element));
  }
  if (reads(type, 'CarePlanActivity')) {
    groups.push(createCarePlanActivityGroup(element));
  }
  if (reads(type, 'ImagingStudySeries')) {
    groups.push(createImagingSeriesGroup(element));
  }
  if (reads(type, 'ReportObservation')) {
    groups.push(createReportObservationsGroup(element));
  }

  return groups;
}
