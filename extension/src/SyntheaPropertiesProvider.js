/**
 * The properties panel of the extension: one group "Synthea" with a collapsible section per
 * `synthea:` type, showing only the fields that fit the chosen state type and that the converter
 * accepts. The short explanations under the fields are in descriptions.js.
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import {
  CollapsibleEntry,
  TextFieldEntry,
  TextAreaEntry,
  isTextFieldEntryEdited,
  CheckboxEntry,
  SelectEntry,
  ToggleSwitchEntry
} from '@bpmn-io/properties-panel';
import * as panelApi from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { jsx, jsxs } from '@bpmn-io/properties-panel/preact/jsx-runtime';
import { PROBLEMS_ENTRY_ID } from './SyntheaDiagnostics.js';
import { describe } from './descriptions.js';
import { numberError, fieldCheck, codeError, patternError, attributeNameError } from './fieldValidation.js';
import { fieldDependencies } from './core/ranges.mjs';
import { enumValues, typeName } from './core/enums.mjs';
import { isCombinator } from './core/condition-types.mjs';
import {
  CODE_SYSTEMS_BY_STATE_TYPE,
  assigning,
  inferredStateType,
  readBy,
  referencing,
  requiring,
  stateTypesOn,
  targetingEncounter
} from './core/state-types.mjs';

const LOW_PRIORITY = 500;


const PROBABILITY_TYPE = typeName('ProbabilityConfig');
const CONDITION_CONFIG_TYPE = typeName('ConditionConfig');
const STATE_TYPE = typeName('StateTypeConfig');
const DELAY_TYPE = typeName('DelayConfig');
const GUARD_TYPE = typeName('GuardConfig');
const SUBMODULE_TYPE = typeName('SubmoduleConfig');
const DECISION_TYPE = typeName('DecisionConfig');
const DOCUMENTATION_ONLY_TYPE = typeName('DocumentationOnly');
const ENCOUNTER_CONTEXT_TYPE = typeName('EncounterContext');
const ENCOUNTER_REFERENCE_TYPE = typeName('EncounterReference');
const COUNTER_TYPE = typeName('CounterConfig');
const SYMPTOM_TYPE = typeName('SymptomConfig');
const OBSERVATION_TYPE = typeName('ObservationConfig');
const VALUE_TYPE = typeName('ValueConfig');
const SERIES_TYPE = typeName('ImagingStudySeries');
const MEDICATION_TYPE = typeName('MedicationConfig');
const VACCINE_TYPE = typeName('VaccineConfig');
const SUPPLY_TYPE = typeName('SupplyItem');
const VITAL_SIGN_TYPE = typeName('VitalSignConfig');
const ALLERGY_TYPE = typeName('AllergyConfig');
const ALLERGY_REACTION_TYPE = typeName('AllergyReaction');
const PRESCRIPTION_TYPE = typeName('PrescriptionConfig');
const PRESCRIPTION_INSTRUCTION_TYPE = typeName('PrescriptionInstruction');
const ACTIVITY_TYPE = typeName('CarePlanActivity');
const SET_ATTRIBUTE_TYPE = typeName('SetAttributeConfig');
const ASSIGN_TO_ATTRIBUTE_TYPE = typeName('AssignToAttributeConfig');
const REFERENCED_BY_ATTRIBUTE_TYPE = typeName('ReferencedByAttributeConfig');

// The values of the fields with a fixed choice are the enumerations of the descriptor
// (core/enums.mjs); none of them is typed here a second time.
const ALLERGY_TYPE_VALUES = enumValues('AllergyType');
const ALLERGY_CATEGORY_VALUES = enumValues('AllergyCategory');
const DELAY_SHAPE_VALUES = enumValues('DelayShape');
const VALUE_SHAPE_VALUES = enumValues('ValueShape');
const COUNTER_ACTION_VALUES = enumValues('CounterAction');
// HL7 observation categories (the list the Synthea wiki points to)
const OBSERVATION_CATEGORY_VALUES = enumValues('ObservationCategory');
const TELEMEDICINE_VALUES = enumValues('TelemedicinePossibility');
const ENCOUNTER_CLASS_VALUES = enumValues('EncounterClass');
const CONDITION_TYPE_VALUES = enumValues('ConditionType');

// Which state types a group applies to (core/state-types.mjs, `configs`): the converter reads a
// configuration for these state types only, and the lint rules
// assign-to-attribute-requires-valid-state and referenced-by-attribute-requires-valid-state ask the
// same lists.
const COUNTER_STATE_TYPES = readBy('CounterConfig');
const SET_ATTRIBUTE_STATE_TYPES = readBy('SetAttributeConfig');
const ASSIGN_STATE_TYPES = assigning();
const REFERENCED_STATE_TYPES = referencing();

// Distributions of a SetAttribute and the parameters each needs (States wiki, Delay "distribution")
const DISTRIBUTION_KINDS = enumValues('DistributionKind');
const DISTRIBUTION_PARAMETERS_BY_KIND = {
  EXACT: ['value'],
  UNIFORM: ['low', 'high'],
  GAUSSIAN: ['mean', 'standardDeviation', 'min', 'max'],
  EXPONENTIAL: ['mean']
};

// Alternatives that exclude each other ("Value as", "Probability as"): the fields that belong
// to each choice. The choice is read from the stored kind, or from the fields that are set.
const SET_ATTRIBUTE_KIND_FIELDS = {
  VALUE: ['value'],
  ATTRIBUTE: ['valueAttribute'],
  DISTRIBUTION: ['distribution', 'distributionRound', 'distributionValue', 'distributionMean',
    'distributionStandardDeviation', 'distributionMin', 'distributionMax', 'distributionLow', 'distributionHigh']
};
const PROBABILITY_KIND_FIELDS = {
  FIXED: ['probability'],
  ATTRIBUTE: ['probabilityAttribute', 'probabilityDefault']
};

// Combinator types (core/condition-types.mjs) hold their sub-conditions in `conditions` instead of
// flat fields — see MAX_NESTED_CONDITIONS below for the panel's (schema-unlimited, UI-limited)
// nesting support.

// Observation and the Active-* types match their entity either by the name of an
// attribute (`referencedAttribute`) or by a code (`codeSystem` + `code` +
// `codeDisplay`, all three required by Synthea whenever a code is used) — one
// of the two, not both. Code systems the converter knows are listed in
// CODE_SYSTEM_OPTIONS below.
//
// Which Condition fields are meaningful for each conditionType — drives which
// entries the Condition/Guard groups actually show. operator/value are the
// Attribute-only pair; other types reuse operator (Age/Date/Symptom/
// Observation/Vital Sign) or value (Symptom/Observation/Vital Sign) alongside
// their own field, per the Synthea wiki's per-type field list. And/Or take no
// flat field at all (just `conditions`); At Least/At Most add minimum/maximum
// alongside `conditions`.
const CONDITION_FIELDS_BY_TYPE = {
  'Attribute': ['attribute', 'operator', 'value'],
  'Gender': ['gender'],
  'Race': ['race'],
  'Socioeconomic Status': ['category'],
  'Age': ['quantity', 'unit', 'operator'],
  'Date': ['year', 'month', 'operator'],
  'Symptom': ['symptom', 'operator', 'value'],
  'Observation': ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay', 'operator', 'value'],
  'Vital Sign': ['vitalSign', 'operator', 'value'],
  'Active Condition': ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay'],
  'Active Medication': ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay'],
  'Active Allergy': ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay'],
  'Active CarePlan': ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay'],
  // Synthea's `within` is a {quantity, unit} object, not free text — reuses
  // the same quantity/unit fields Age uses (different meaning, same shape;
  // extension/src/converter nests them under "within" for PriorState, flat for Age).
  'PriorState': ['priorStateName', 'since', 'quantity', 'unit'],
  'True': [],
  'False': [],
  'And': [],
  'Or': [],
  'At Least': ['minimum'],
  'At Most': ['maximum']
};

// The moddle schema allows conditions to nest arbitrarily deep (`conditions`
// is self-referencing), but the properties panel only offers editing for one
// level of sub-conditions, up to this many — a documented simplification
// (see docs/implicit-rules.md). Deeper nesting still round-trips correctly
// if hand-authored in the XML; the panel just won't build it for you.
const MAX_NESTED_CONDITIONS = 3;

// The description of a field for the panel; undefined (no text) when there is none.
function translateDescription(translate, label) {
  const text = describe(label);
  return text ? translate(text) : undefined;
}

function getRelevantConditionFields(conditionType) {
  return CONDITION_FIELDS_BY_TYPE[conditionType] || CONDITION_FIELDS_BY_TYPE['Attribute'];
}

const isCombinatorConditionType = isCombinator;

// Systems the code of an Observation/Active-* condition can come from; the value
// is the system URI; extension/src/converter maps it to Synthea's name.
const CODE_SYSTEM_OPTIONS = [
  { value: 'http://loinc.org', label: 'LOINC' },
  { value: 'http://snomed.info/sct', label: 'SNOMED CT' },
  { value: 'http://www.nlm.nih.gov/research/umls/rxnorm', label: 'RxNorm' }
];

// The code of a state can also be a vaccine (CVX); conditions and encounters take none.
const STATE_CODE_SYSTEM_OPTIONS = [
  ...CODE_SYSTEM_OPTIONS,
  { value: 'http://hl7.org/fhir/sid/cvx', label: 'CVX (vaccines)' }
];

// The kind of an element as core/state-types.mjs names it (the `kind` of converter/ir.mjs).
function elementKind(element) {
  if (is(element, 'bpmn:StartEvent')) return 'start';
  if (is(element, 'bpmn:EndEvent')) return 'end';
  if (is(element, 'bpmn:ExclusiveGateway')) return 'gateway';
  if (is(element, 'bpmn:CallActivity')) return 'call';
  if (is(element, 'bpmn:SubProcess')) return 'subprocess';
  if (is(element, 'bpmn:Task')) return 'task';
  return 'event';
}

// The state types the converter accepts per kind of element (core/state-types.mjs, which
// extension/src/converter/resolve.mjs asks as well). Initial, Terminal, CallSubmodule, Guard and
// Delay each have an element of their own (start event, end event, call activity, gateway, timer
// event); a task is none of them. Other events accept every state type the panel offers.
const stateTypeValuesFor = (element) => stateTypesOn(elementKind(element));

/**
 * The state type the converter infers for an element that names none (extension/src/converter/resolve.mjs,
 * `infer`): a start event is `Initial`, an end event `Terminal`, a call activity and a sub-process
 * `CallSubmodule`, a timer event `Delay`. The panel shows it as the value, so nothing has to be chosen by hand.
 *
 * @param {object} element a diagram-js element
 * @returns {string|undefined} the state type, undefined when the element has no fixed default
 */
export function defaultStateTypeFor(element) {
  const kind = elementKind(element);
  if (kind === 'gateway' || kind === 'task') return undefined; // a gateway is a Guard or a Simple state, by its configuration
  if (kind !== 'event') return inferredStateType(kind);
  const timer = is(element, 'bpmn:IntermediateCatchEvent')
    && (getBusinessObject(element).get('eventDefinitions') || []).some((d) => is(d, 'bpmn:TimerEventDefinition'));
  return timer ? inferredStateType('timer') : undefined;
}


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
 * @param {object} propertiesPanel the properties panel service (injected)
 * @param {object} injector the bpmn-js injector (injected); used to remember which sections are open
 */
export default function SyntheaMiniPropertiesProvider(propertiesPanel, injector) {
  rememberToggles(injector);

  this.getGroups = function(element) {
    return function(groups) {
      const firstOwn = groups.length;

      // A documentation-only element stays in the diagram but gets no state: it has no other Synthea
      // settings (the converter rejects both together), so only the switch is shown.
      const documentable = canBeDocumentationOnly(element);
      const documentationOnly = documentable && !!getExtension(element, DOCUMENTATION_ONLY_TYPE);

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

// The view of the whole diagram, shown when nothing is selected.
function createDisplayGroup(element) {
  return {
    id: 'synthea-display',
    label: 'Display',
    entries: [{ id: 'synthea-display-annotations', element, component: ShowAnnotationsEntry }]
  };
}

// Shows or hides the text annotations on the canvas (SyntheaAnnotationVisibility.js); the file keeps them.
// The switch reads the service when the panel draws it. Hiding changes no model data, so the panel
// is asked to draw again (propertiesPanel.providersChanged); otherwise the switch would keep its old look.
function ShowAnnotationsEntry(props) {
  const { element, id } = props;
  const translate = useService('translate');
  const eventBus = useService('eventBus');
  const visibility = useService('syntheaAnnotationVisibility');
  return ToggleSwitchEntry({
    element,
    id,
    label: translate('Show text annotations'),
    description: translate('Hides the text annotations and their dotted lines on the canvas. Only the view changes: the file keeps them, and the converter ignores them anyway.'),
    inline: true,
    getValue: () => visibility.isVisible(),
    setValue: (value) => {
      visibility.setVisible(value);
      eventBus.fire('propertiesPanel.providersChanged');
    }
  });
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

// The state types that carry a clinical code (core/state-types.mjs, `codeSystems`; the converter
// reads the same list in extension/src/converter/codes.mjs).
const CODED_STATE_TYPES = Object.keys(CODE_SYSTEMS_BY_STATE_TYPE);

// State Type, followed by Code for the state types that carry one. A code that is already
// set is shown whatever the state type.
function createStateTypeGroups(element) {
  const groups = [createStateTypeGroup(element)];
  const config = getExtension(element, STATE_TYPE);

  // An end state or Death names the ended entity by its code or by an attribute, not both:
  // with "Attribute" chosen the Code section is hidden (unless a code is still there).
  const namesByAttribute = REFERENCED_STATE_TYPES.includes(stateTypeOf(element)) && !!getExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE);
  const hasCode = !!(config && config.get('code'));
  if ((CODED_STATE_TYPES.includes(stateTypeOf(element)) && !namesByAttribute) || hasCode) {
    groups.push(createCodeGroup(element));
  }

  return groups;
}

function createCodeGroup(element) {
  return {
    id: 'synthea-code',
    label: 'Code',
    entries: [
      { id: 'synthea-code-system', element, component: CodeSystemEntry },
      { id: 'synthea-code-value', element, component: CodeValueEntry, isEdited: isTextFieldEntryEdited },
      { id: 'synthea-code-display', element, component: CodeDisplayEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}

function createStateTypeGroup(element) {
  return {
    id: 'synthea-state-type',
    label: 'State Type',
    entries: [
      { id: 'synthea-state-type-value', element, component: StateTypeEntry }
    ]
  };
}

// "Probability as" decides which fields follow; the fields of the other choice are cleared.
function createProbabilityGroup(element) {
  const kind = kindOf(getExtension(element, PROBABILITY_TYPE), 'probabilityKind', PROBABILITY_KIND_FIELDS, 'FIXED');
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
  return {
    id: 'synthea-probability',
    label: 'Probability',
    entries
  };
}

function createConditionGroup(element) {
  const conditionType = getFlowCondition(element)?.get('conditionType');
  const fields = getRelevantConditionFields(conditionType);

  const entries = [
    { id: 'synthea-condition-type', element, component: FlowConditionTypeEntry }
  ];

  fields.forEach((field) => {
    entries.push({
      id: `synthea-condition-${field}`,
      element,
      component: FLOW_CONDITION_FIELD_ENTRIES[field],
      isEdited: isTextFieldEntryEdited
    });
  });

  entries.push({ id: 'synthea-condition-negate', element, component: FlowConditionNegateEntry });

  return {
    id: 'synthea-condition',
    label: 'Condition',
    entries
  };
}

function createDelayGroup(element) {
  const config = getExtension(element, DELAY_TYPE);
  const delayShape = config ? config.get('delayShape') : undefined;

  const entries = [
    { id: 'synthea-delay-shape', element, component: DelayShapeEntry },
    { id: 'synthea-delay-value', element, component: DelayValueEntry, isEdited: isTextFieldEntryEdited }
  ];

  // delayValueHigh only means anything for RANGE (the low/high pair) —
  // for EXACT there's only ever one number, so hide it instead of showing
  // a field that would silently do nothing.
  if (delayShape === 'RANGE') {
    entries.push({ id: 'synthea-delay-value-high', element, component: DelayValueHighEntry, isEdited: isTextFieldEntryEdited });
  }

  entries.push({ id: 'synthea-delay-unit', element, component: DelayUnitEntry, isEdited: isTextFieldEntryEdited });

  return {
    id: 'synthea-delay',
    label: 'Delay',
    entries
  };
}

function createGuardGroup(element) {
  const conditionType = getGuardCondition(element)?.get('conditionType');
  const fields = getRelevantConditionFields(conditionType);

  const entries = [
    { id: 'synthea-guard-condition-type', element, component: GuardConditionTypeEntry }
  ];

  fields.forEach((field) => {
    entries.push({
      id: `synthea-guard-condition-${field}`,
      element,
      component: GUARD_CONDITION_FIELD_ENTRIES[field],
      isEdited: isTextFieldEntryEdited
    });
  });

  entries.push({ id: 'synthea-guard-condition-negate', element, component: GuardConditionNegateEntry });

  return {
    id: 'synthea-guard',
    label: 'Guard',
    entries
  };
}

// Tasks, exclusive gateways and intermediate events can be marked "documentation only"
// (extension/src/converter/documentation.mjs: DOCUMENTATION_ONLY_NOT_ALLOWED).
function canBeDocumentationOnly(element) {
  return is(element, 'bpmn:Task') || is(element, 'bpmn:ExclusiveGateway') ||
    is(element, 'bpmn:IntermediateCatchEvent') || is(element, 'bpmn:IntermediateThrowEvent');
}

function DocumentationOnlyEntry(props) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const bpmnFactory = useService('bpmnFactory');
  const translate = useService('translate');

  const getValue = () => !!getExtension(element, DOCUMENTATION_ONLY_TYPE);

  const setValue = (value) => {
    if (value) {
      ensureExtension(element, DOCUMENTATION_ONLY_TYPE, bpmnFactory, modeling);
      return;
    }
    const extensionElements = getBusinessObject(element).get('extensionElements');
    modeling.updateModdleProperties(element, extensionElements, {
      values: (extensionElements.get('values') || []).filter((v) => !is(v, DOCUMENTATION_ONLY_TYPE))
    });
  };

  return CheckboxEntry({ element, id, label: translate('No Synthea state (documentation only)'), getValue, setValue });
}

function createDocumentationOnlyGroup(element) {
  return {
    id: 'synthea-documentation-only',
    label: 'Documentation Only',
    entries: [
      { id: 'synthea-documentation-only-switch', element, component: DocumentationOnlyEntry }
    ]
  };
}

function createDecisionGroup(element) {
  return {
    id: 'synthea-decision',
    label: 'Decision (DMN)',
    entries: [
      { id: 'synthea-decision-ref', element, component: DecisionRefEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}

function createSubmoduleGroup(element) {
  return {
    id: 'synthea-submodule',
    label: 'Submodule',
    entries: [
      { id: 'synthea-submodule-ref', element, component: SubmoduleEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}

function createEncounterContextGroup(element) {
  const config = getExtension(element, ENCOUNTER_CONTEXT_TYPE);
  const wellness = config ? !!config.get('wellness') : false;

  const entries = [
    { id: 'synthea-encounter-context-value', element, component: EncounterContextEntry },
    { id: 'synthea-encounter-context-id', element, component: EncounterIdEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-encounter-context-wellness', element, component: EncounterWellnessEntry }
  ];

  // encounterClass is only meaningful (and, per Synthea, required) for
  // non-wellness encounters — hide it once wellness is checked instead of
  // showing a field with nothing to do.
  if (!wellness) {
    entries.push({ id: 'synthea-encounter-context-class', element, component: EncounterClassEntry });
    // Synthea requires a code for every non-wellness encounter; all three parts
    // go together and must be the same on every member of the group.
    entries.push({ id: 'synthea-encounter-context-code-system', element, component: EncounterCodeSystemEntry });
    entries.push({ id: 'synthea-encounter-context-code', element, component: EncounterCodeEntry, isEdited: isTextFieldEntryEdited });
    entries.push({ id: 'synthea-encounter-context-code-display', element, component: EncounterCodeDisplayEntry, isEdited: isTextFieldEntryEdited });
  }

  entries.push({ id: 'synthea-encounter-context-telemedicine', element, component: EncounterTelemedicineEntry });
  entries.push({ id: 'synthea-encounter-context-discharge-code', element, component: EncounterDischargeCodeEntry, isEdited: isTextFieldEntryEdited });
  entries.push({ id: 'synthea-encounter-context-discharge-display', element, component: EncounterDischargeDisplayEntry, isEdited: isTextFieldEntryEdited });
  entries.push({ id: 'synthea-encounter-context-reason', element, component: EncounterReasonEntry, isEdited: isTextFieldEntryEdited });

  return {
    id: 'synthea-encounter-context',
    label: 'Encounter Context',
    entries
  };
}

function createEncounterReferenceGroup(element) {
  return {
    id: 'synthea-encounter-reference',
    label: 'Encounter Reference',
    entries: [
      { id: 'synthea-encounter-reference-value', element, component: EncounterReferenceEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}

function createCounterGroup(element) {
  return {
    id: 'synthea-counter',
    label: 'Counter',
    entries: [
      { id: 'synthea-counter-attribute', element, component: CounterAttributeEntry, isEdited: isTextFieldEntryEdited },
      { id: 'synthea-counter-action', element, component: CounterActionEntry },
      { id: 'synthea-counter-amount', element, component: CounterAmountEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}

// "Value as" decides which fields follow (a fixed value, a copy of another attribute or a
// distribution); the fields of the other choices are cleared when the choice changes.
function createSetAttributeGroup(element) {
  const config = getExtension(element, SET_ATTRIBUTE_TYPE);
  const kind = kindOf(config, 'valueKind', SET_ATTRIBUTE_KIND_FIELDS, 'VALUE');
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
    for (const parameter of DISTRIBUTION_PARAMETERS_BY_KIND[config.get('distribution')] ?? []) {
      entries.push({ id: `synthea-distribution-${parameter}`, element, component: DISTRIBUTION_PARAMETER_ENTRIES[parameter], isEdited: isTextFieldEntryEdited });
    }
  }
  return { id: 'synthea-set-attribute', label: 'Set Attribute', entries };
}

function createAssignToAttributeGroup(element) {
  return {
    id: 'synthea-assign-to-attribute',
    label: 'Assign to Attribute',
    entries: [
      { id: 'synthea-assign-to-attribute-value', element, component: AssignToAttributeEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}

// "Names the ended entity by": its code (or, for an end state, the nearest earlier start state),
// or an attribute that an earlier state assigned. The choice is the presence of the config; picking
// the attribute clears the code, picking the code removes the reference.
function createReferencedByAttributeGroup(element) {
  const byAttribute = !!getExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE);
  const entries = [{ id: 'synthea-referenced-by-attribute-mode', element, component: ReferencedByModeEntry }];
  if (byAttribute) {
    entries.push({ id: 'synthea-referenced-by-attribute-value', element, component: ReferencedByAttributeEntry, isEdited: isTextFieldEntryEdited });
  }
  return { id: 'synthea-referenced-by-attribute', label: 'Referenced by Attribute', entries };
}

function ReferencedByModeEntry(props) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const bpmnFactory = useService('bpmnFactory');
  const translate = useService('translate');

  const death = stateTypeOf(element) === 'Death';
  const getValue = () => (getExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE) ? 'ATTRIBUTE' : 'CODE');

  const setValue = (value) => {
    if (value === 'ATTRIBUTE') {
      ensureExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE, bpmnFactory, modeling);
      const state = getExtension(element, STATE_TYPE);
      if (state) {
        modeling.updateModdleProperties(element, state, { codeSystem: undefined, code: undefined, codeDisplay: undefined });
      }
      return;
    }
    const extensionElements = getBusinessObject(element).get('extensionElements');
    const reference = (extensionElements?.get('values') || []).find((v) => is(v, REFERENCED_BY_ATTRIBUTE_TYPE));
    if (reference) {
      modeling.updateModdleProperties(element, extensionElements, {
        values: extensionElements.get('values').filter((v) => v !== reference)
      });
    }
  };

  const getOptions = () => [
    { value: 'CODE', label: translate(death ? 'Code of the cause (optional)' : 'Code, or the nearest earlier start state') },
    { value: 'ATTRIBUTE', label: translate('Attribute set by an earlier state') }
  ];

  return SelectEntry({ element, id, label: translate(death ? 'Cause of death by' : 'Names the ended entity by'), getValue, setValue, getOptions });
}

// --- field validation ---------------------------------------------------
// A text field with `options.parse` holds a number; text that is none is marked and not stored (it
// would become NaN). `options.check(value, config)` adds a message for an entry that is stored but
// looks wrong (a probability above 1, a code of the wrong shape); see fieldValidation.js.

const isIntegerParser = (options) => options.parse === parseInt;

function isNotStorable(options, value) {
  return !!options.parse && value !== '' && !!numberError(value, { integer: isIntegerParser(options) });
}

// An emptied field: the panel hands it over as `undefined`. A number field that holds only spaces is
// empty as well (fieldValidation.js reads it so and shows no message); parsed, it would be NaN.
function isEmptied(options, value) {
  return value === undefined || value === null || value === '' || (!!options.parse && String(value).trim() === '');
}

// What a field stores: the number of a number field, the text of a text field. An emptied field
// removes the attribute.
function storedValue(options, value) {
  if (isEmptied(options, value)) return undefined;
  return options.parse ? options.parse(value) : value;
}

// An emptied field whose attribute is not there has nothing to remove: no command runs, so no
// element is created for it and no undo step.
function nothingToRemove(options, value, config, prop) {
  if (!isEmptied(options, value)) return false;
  const current = config ? config.get(prop) : undefined;
  return current === undefined || current === null;
}

function fieldValidator(options, getConfig, element) {
  return (value) => {
    if (options.parse) {
      const notNumber = numberError(value, { integer: isIntegerParser(options) });
      if (notNumber) return notNumber;
    }
    if (options.required && options.required(element) && (value === undefined || value === null || String(value).trim() === '')) {
      return soft(`Required for the state type ${stateTypeOf(element)}.`);
    }
    const message = options.check && options.check(value, getConfig(), element);
    // a check of core/ranges.mjs says itself whether the converter rejects the value
    if (message && typeof message === 'object') return message.hard ? message.message : soft(message.message);
    return options.hard ? message || null : soft(message);
  };
}

// Newer versions of the panel (diagnostics) show a warning in orange and still keep the value; older ones
// only know a message, which is shown as an error. The value is stored either way.
const HAS_SEVERITY = typeof panelApi.useDiagnostics === 'function';
const soft = (message) => (message ? (HAS_SEVERITY ? { severity: 'warning', message } : message) : null);

// The panel runs the check again whenever `validate` is a new function, which would replace the message
// of what was just typed (and not stored) by the one of the stored value. So the same function is handed
// out for an element every time; it reads the current configuration when it is called.
function stableValidator(cache, element, options, getConfig) {
  // `dependsOn` names what else the check reads (the code system of a code); when that changes, the
  // check is a new function on purpose, so the field is checked again.
  const key = `${options.required ? stateTypeOf(element) : ''}|${options.dependsOn ? options.dependsOn(getConfig()) : ''}`;
  const cached = cache.get(element);
  if (cached && cached.key === key) return cached.validate;
  const validate = fieldValidator(options, getConfig, element);
  cache.set(element, { key, validate });
  return validate;
}

// A field the converter needs for these state types (extension/src/converter/required-fields.mjs); it is marked
// while it is empty. What is left to the converter and the lint: choices between fields, the lists
// (series, supplies, report observations) and the encounter, whose requirements depend on the other
// states of the same visit.
const requiredFor = (...types) => (element) => types.includes(stateTypeOf(element));
// The state types that need a field of the GMF state which a configuration fills
// (core/state-types.mjs, `required`): a field that is required on its own, or a choice that only
// the given fields satisfy.
const requiredWhere = (fields, config) => requiredFor(...requiring(fields, config));
// The code of a state is `codes`, `code` (Device) or `procedure_code` (ImagingStudy) in Synthea.
const codeRequired = requiredWhere(['codes', 'code', 'procedure_code']);
// The value of a state is an exact one or a range; no other field can take its place for these.
const valueRequired = requiredWhere(['exact', 'range', 'distribution'], 'ValueConfig');

// The code system of the owner of a code field (a state, an encounter, a condition).
const codeOf = (systemProp) => (value, config) => codeError(value, config && config.get(systemProp));
const systemOf = (systemProp) => (config) => (config && config.get(systemProp)) || '';

// The code of a state needs its system, the code and the display text together (lint SYN-31).
const STATE_CODE_FIELDS = ['codeSystem', 'code', 'codeDisplay'];
const codeCompleteness = (value, config) => (
  !value && config && STATE_CODE_FIELDS.some((field) => config.get(field))
    ? 'A code needs its system, the code and the display text together.'
    : null
);
const stateCodeKey = (config) => STATE_CODE_FIELDS.map((field) => (config && config.get(field)) || '').join('|');
const snomedCode = (value) => codeError(value, 'http://snomed.info/sct');
// A field with a check in core/ranges.mjs, which the lint and the converter use as well: the limits
// of a number, a range that runs backwards, a unit of time. A value the converter rejects is shown
// as an error, one that is only implausible as a warning. The check reads the stored element (the
// other end of a range, the kind of a condition), so it runs again when that changes.
const limited = (type, field) => ({
  check: (value, config) => fieldCheck(type, field, value, config),
  dependsOn: (config) => fieldDependencies(type, field, config)
});
const CONDITION_TYPE = typeName('Condition');

// --- generic flat-extension entry factories -----------------------------

function makeTextEntry(type, prop, label, options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');
    const debounce = useService('debounceInput');

    const getValue = () => {
      const config = getExtension(element, type);
      const value = config ? config.get(prop) : undefined;
      return value === undefined || value === null ? '' : String(value);
    };

    const validate = stableValidator(validators, element, options, () => getExtension(element, type));

    const setValue = (value) => {
      if (isNotStorable(options, value)) return; // not a number in a number field: the message shows, nothing is stored
      if (nothingToRemove(options, value, getExtension(element, type), prop)) return;
      const config = ensureExtension(element, type, bpmnFactory, modeling, options.defaults);
      modeling.updateModdleProperties(element, config, { [prop]: storedValue(options, value) });
    };

    return TextFieldEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, validate, debounce });
  };
}

// --- State type entry (kept bespoke: falls back to "no selection" instead
//     of removing the extension) ----------------------------------------

function StateTypeEntry(props) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const bpmnFactory = useService('bpmnFactory');
  const translate = useService('translate');

  const fallback = defaultStateTypeFor(element);

  const getValue = () => {
    const config = getExtension(element, STATE_TYPE);
    return (config ? config.get('stateType') : '') || fallback || '';
  };

  const setValue = (value) => {
    // The default needs no entry of its own, except on a start event, which carries it explicitly.
    if (!value || (value === fallback && !is(element, 'bpmn:StartEvent'))) {
      const config = getExtension(element, STATE_TYPE);
      if (config) {
        modeling.updateModdleProperties(element, config, { stateType: undefined });
      }
      return;
    }
    const config = ensureExtension(element, STATE_TYPE, bpmnFactory, modeling);
    modeling.updateModdleProperties(element, config, { stateType: value });
  };

  const getOptions = () => {
    const values = stateTypeValuesFor(element);
    const current = getValue();

    // a value that is already set stays selectable, even if the converter would reject it;
    // an element with a default has no empty choice: the default is what applies
    return [
      ...(fallback ? [] : [{ value: '', label: translate('<none — falls back to inferred signals>') }]),
      ...(current && !values.includes(current) ? [current] : []).concat(values).map((v) => ({ value: v, label: v }))
    ];
  };

  return SelectEntry({ element, id, label: translate('State Type'), description: translateDescription(translate, 'State Type'), getValue, setValue, getOptions });
}

// --- Probability entries --------------------------------------------------

const DecisionRefEntry = makeTextEntry(DECISION_TYPE, 'decisionRef', 'Decision id');

const ProbabilityKindEntry = makeKindSelectEntry(PROBABILITY_TYPE, 'probabilityKind', 'Probability as', [
  { value: 'FIXED', label: 'Fixed number' },
  { value: 'ATTRIBUTE', label: 'Value of a patient attribute' }
], PROBABILITY_KIND_FIELDS, 'FIXED');
const ProbabilityEntry = makeTextEntry(PROBABILITY_TYPE, 'probability', 'Probability (0.0 - 1.0)', { parse: parseFloat, ...limited(PROBABILITY_TYPE, 'probability') });
const ProbabilityAttributeEntry = makeTextEntry(PROBABILITY_TYPE, 'probabilityAttribute', 'Attribute that holds the probability', { check: attributeNameError });
const ProbabilityDefaultEntry = makeTextEntry(PROBABILITY_TYPE, 'probabilityDefault', 'Default probability (used when the attribute is not set; required)', { parse: parseFloat, ...limited(PROBABILITY_TYPE, 'probabilityDefault') });

// --- Flow condition entries (synthea:ConditionConfig on sequence flows,
//     for conditional_transition) -----------------------------------------

function getFlowCondition(element) {
  const cfg = getExtension(element, CONDITION_CONFIG_TYPE);
  return cfg ? cfg.get('condition') || null : null;
}

function ensureFlowCondition(element, bpmnFactory, modeling) {
  const cfg = ensureExtension(element, CONDITION_CONFIG_TYPE, bpmnFactory, modeling);

  let condition = cfg.get('condition');
  if (!condition) {
    condition = bpmnFactory.create('synthea:Condition', {});
    condition.$parent = cfg;
    modeling.updateModdleProperties(element, cfg, { condition });
  }

  return condition;
}

function makeNestedConditionTextEntry(getCondition, ensureCondition, prop, label, options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');
    const debounce = useService('debounceInput');

    const getValue = () => {
      const condition = getCondition(element);
      const value = condition ? condition.get(prop) : undefined;
      return value === undefined || value === null ? '' : String(value);
    };

    const validate = stableValidator(validators, element, options, () => getCondition(element));

    const setValue = (value) => {
      if (isNotStorable(options, value)) return;
      if (nothingToRemove(options, value, getCondition(element), prop)) return;
      const condition = ensureCondition(element, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, condition, { [prop]: storedValue(options, value) });
    };

    return TextFieldEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, validate, debounce });
  };
}

function makeNestedConditionSelectEntry(getCondition, ensureCondition, prop, label, values, noneLabel = '<none — falls back to inferred signals>', options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const condition = getCondition(element);
      return condition ? condition.get(prop) || '' : '';
    };

    const setValue = (value) => {
      const condition = ensureCondition(element, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, condition, { [prop]: value || undefined });
    };

    const getOptions = () => [
      { value: '', label: translate(noneLabel) },
      ...values.map((v) => (typeof v === 'string' ? { value: v, label: v } : v))
    ];

    const validate = options.required ? stableValidator(validators, element, options, () => getCondition(element)) : undefined;

    return SelectEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, getOptions, validate });
  };
}

function makeNestedConditionCheckboxEntry(getCondition, ensureCondition, prop, label) {
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const condition = getCondition(element);
      return condition ? !!condition.get(prop) : false;
    };

    const setValue = (value) => {
      const condition = ensureCondition(element, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, condition, { [prop]: !!value });
    };

    return CheckboxEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue });
  };
}

// Builds the full set of per-field entry components for a given condition
// accessor pair (top-level Flow/Guard condition, or a nested slot's
// accessor from makeNestedConditionAccessor below) — shared so the nested
// combinator slots don't need their own hand-written field list.
function buildConditionFieldEntries(getCondition, ensureCondition) {
  return {
    attribute: makeNestedConditionTextEntry(getCondition, ensureCondition, 'attribute', 'Attribute name', { check: attributeNameError }),
    operator: makeNestedConditionTextEntry(getCondition, ensureCondition, 'operator', 'Operator (e.g. <=, ==, >)'),
    value: makeNestedConditionTextEntry(getCondition, ensureCondition, 'value', 'Value'),
    gender: makeNestedConditionTextEntry(getCondition, ensureCondition, 'gender', 'Gender (M/F)'),
    race: makeNestedConditionTextEntry(getCondition, ensureCondition, 'race', 'Race'),
    category: makeNestedConditionTextEntry(getCondition, ensureCondition, 'category', 'Category (High/Middle/Low)'),
    quantity: makeNestedConditionTextEntry(getCondition, ensureCondition, 'quantity', 'Quantity (Age threshold, or PriorState "within" duration)', { parse: parseFloat, ...limited(CONDITION_TYPE, 'quantity') }),
    unit: makeNestedConditionTextEntry(getCondition, ensureCondition, 'unit', 'Unit (e.g. years — Age threshold, or PriorState "within" duration)', limited(CONDITION_TYPE, 'unit')),
    year: makeNestedConditionTextEntry(getCondition, ensureCondition, 'year', 'Year', { parse: parseInt }),
    month: makeNestedConditionTextEntry(getCondition, ensureCondition, 'month', 'Month', { parse: parseInt }),
    symptom: makeNestedConditionTextEntry(getCondition, ensureCondition, 'symptom', 'Symptom name'),
    vitalSign: makeNestedConditionTextEntry(getCondition, ensureCondition, 'vitalSign', 'Vital sign name'),
    referencedAttribute: makeNestedConditionTextEntry(getCondition, ensureCondition, 'referencedAttribute', 'Referenced attribute (entity to check)'),
    codeSystem: makeNestedConditionSelectEntry(getCondition, ensureCondition, 'codeSystem', 'Code system (alternative to attribute)', CODE_SYSTEM_OPTIONS, '<none>'),
    code: makeNestedConditionTextEntry(getCondition, ensureCondition, 'code', 'Code (e.g. 20570-8)', { check: codeOf('codeSystem'), dependsOn: systemOf('codeSystem') }),
    codeDisplay: makeNestedConditionTextEntry(getCondition, ensureCondition, 'codeDisplay', 'Code display text (required with a code)'),
    priorStateName: makeNestedConditionTextEntry(getCondition, ensureCondition, 'priorStateName', 'Prior state name'),
    since: makeNestedConditionTextEntry(getCondition, ensureCondition, 'since', 'Since (State_Name, optional)'),
    minimum: makeNestedConditionTextEntry(getCondition, ensureCondition, 'minimum', 'Minimum (how many sub-conditions must hold)', { parse: parseInt }),
    maximum: makeNestedConditionTextEntry(getCondition, ensureCondition, 'maximum', 'Maximum (how many sub-conditions may hold)', { parse: parseInt })
  };
}

// A nested sub-condition's accessor: the Nth entry of the parent condition's
// `conditions` list. Slots are filled in order — ensuring slot N pads the
// list up to N with empty placeholder Conditions if earlier slots were
// skipped, so fill slot 0 before slot 1, etc.
function makeNestedConditionAccessor(getParentCondition, ensureParentCondition, index) {
  function getCondition(element) {
    const parent = getParentCondition(element);
    const list = parent ? parent.get('conditions') || [] : [];
    return list[index] || null;
  }

  function ensureCondition(element, bpmnFactory, modeling) {
    const parent = ensureParentCondition(element, bpmnFactory, modeling);
    let list = parent.get('conditions') || [];

    if (list.length <= index) {
      list = list.slice();
      while (list.length <= index) {
        const child = bpmnFactory.create('synthea:Condition', {});
        child.$parent = parent;
        list.push(child);
      }
      modeling.updateModdleProperties(element, parent, { conditions: list });
    }

    return parent.get('conditions')[index];
  }

  return { getCondition, ensureCondition };
}

function createNestedConditionGroups(element, getRootCondition, ensureRootCondition, idPrefix) {
  const rootType = getRootCondition(element)?.get('conditionType');

  if (!isCombinatorConditionType(rootType)) {
    return [];
  }

  const groups = [];

  for (let index = 0; index < MAX_NESTED_CONDITIONS; index++) {
    const { getCondition, ensureCondition } = makeNestedConditionAccessor(getRootCondition, ensureRootCondition, index);
    const fieldEntries = buildConditionFieldEntries(getCondition, ensureCondition);
    const nestedType = getCondition(element)?.get('conditionType');
    const fields = getRelevantConditionFields(nestedType);

    const entries = [
      {
        id: `${idPrefix}-nested-${index}-type`,
        element,
        component: makeNestedConditionSelectEntry(getCondition, ensureCondition, 'conditionType', 'Condition type', CONDITION_TYPE_VALUES)
      }
    ];

    fields.forEach((field) => {
      entries.push({
        id: `${idPrefix}-nested-${index}-${field}`,
        element,
        component: fieldEntries[field],
        isEdited: isTextFieldEntryEdited
      });
    });

    entries.push({
      id: `${idPrefix}-nested-${index}-negate`,
      element,
      component: makeNestedConditionCheckboxEntry(getCondition, ensureCondition, 'negate', 'Negate (Not)')
    });

    groups.push({
      id: `${idPrefix}-nested-${index}`,
      label: `Sub-condition ${index + 1}`,
      entries
    });
  }

  return groups;
}

const FlowConditionTypeEntry = makeNestedConditionSelectEntry(getFlowCondition, ensureFlowCondition, 'conditionType', 'Condition type', CONDITION_TYPE_VALUES);
const FlowConditionNegateEntry = makeNestedConditionCheckboxEntry(getFlowCondition, ensureFlowCondition, 'negate', 'Negate (Not)');

const FLOW_CONDITION_FIELD_ENTRIES = buildConditionFieldEntries(getFlowCondition, ensureFlowCondition);

function kindOf(config, kindProp, fieldsByKind, fallback) {
  if (!config) return fallback;
  const stored = config.get(kindProp);
  if (stored) return stored;
  const set = (name) => { const v = config.get(name); return v !== undefined && v !== null && v !== '' && v !== false; };
  return Object.keys(fieldsByKind).find((kind) => fieldsByKind[kind].some(set)) ?? fallback;
}

function makeKindSelectEntry(type, kindProp, label, options, fieldsByKind, fallback) {
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => kindOf(getExtension(element, type), kindProp, fieldsByKind, fallback);

    const setValue = (value) => {
      const config = ensureExtension(element, type, bpmnFactory, modeling);
      const cleared = {};
      for (const [kind, fields] of Object.entries(fieldsByKind)) {
        if (kind !== value) for (const field of fields) cleared[field] = undefined;
      }
      modeling.updateModdleProperties(element, config, { ...cleared, [kindProp]: value });
    };

    const getOptions = () => options.map((o) => ({ value: o.value, label: translate(o.label) }));

    return SelectEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, getOptions });
  };
}

// `clears` maps a chosen value to the fields of the same config that no longer apply and are
// cleared with it (a high value on an exact value, for example).
function makeSelectEntry(type, prop, label, values, clears = {}, options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const config = getExtension(element, type);
      return config ? config.get(prop) || '' : '';
    };

    const setValue = (value) => {
      const cleared = Object.fromEntries((clears[value || ''] ?? []).map((field) => [field, undefined]));
      if (!value) {
        const config = getExtension(element, type);
        if (config) {
          modeling.updateModdleProperties(element, config, { [prop]: undefined, ...cleared });
        }
        return;
      }
      const config = ensureExtension(element, type, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, config, { [prop]: value, ...cleared });
    };

    const getOptions = () => [
      { value: '', label: translate('<none>') },
      ...values.map((v) => (typeof v === 'string' ? { value: v, label: v } : v))
    ];

    const validate = options.check || options.required ? stableValidator(validators, element, options, () => getExtension(element, type)) : undefined;

    return SelectEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, getOptions, validate });
  };
}

const DelayShapeEntry = makeSelectEntry(DELAY_TYPE, 'delayShape', 'Delay shape', DELAY_SHAPE_VALUES, { EXACT: ['delayValueHigh'], '': ['delayValueHigh'] }, { required: requiredFor('Delay') });
const DelayValueEntry = makeTextEntry(DELAY_TYPE, 'delayValue', 'Delay value (exact value, or range low)', { ...limited(DELAY_TYPE, 'delayValue'), required: requiredFor('Delay') });
const DelayValueHighEntry = makeTextEntry(DELAY_TYPE, 'delayValueHigh', 'Delay value, high (range high, only for RANGE)', { ...limited(DELAY_TYPE, 'delayValueHigh'), check: (v, config) => (!v && config && config.get('delayShape') === 'RANGE' ? { message: 'A range needs its high value.', hard: true } : fieldCheck(DELAY_TYPE, 'delayValueHigh', v, config)) });
const DelayUnitEntry = makeTextEntry(DELAY_TYPE, 'delayUnit', 'Delay unit', limited(DELAY_TYPE, 'delayUnit'));

function getGuardCondition(element) {
  const cfg = getExtension(element, GUARD_TYPE);
  return cfg ? cfg.get('allow') || null : null;
}

function ensureGuardCondition(element, bpmnFactory, modeling) {
  const cfg = ensureExtension(element, GUARD_TYPE, bpmnFactory, modeling);

  let allow = cfg.get('allow');
  if (!allow) {
    allow = bpmnFactory.create('synthea:Condition', {});
    allow.$parent = cfg;
    modeling.updateModdleProperties(element, cfg, { allow });
  }

  return allow;
}

const GuardConditionTypeEntry = makeNestedConditionSelectEntry(getGuardCondition, ensureGuardCondition, 'conditionType', 'Condition type', CONDITION_TYPE_VALUES, undefined, { required: requiredFor('Guard') });
const GuardConditionNegateEntry = makeNestedConditionCheckboxEntry(getGuardCondition, ensureGuardCondition, 'negate', 'Negate (Not)');

const GUARD_CONDITION_FIELD_ENTRIES = buildConditionFieldEntries(getGuardCondition, ensureGuardCondition);

// `clearedWhenOn`: fields of the same config that no longer apply once the box is ticked.
function makeCheckboxEntry(type, prop, label, clearedWhenOn = []) {
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const config = getExtension(element, type);
      return config ? !!config.get(prop) : false;
    };

    const setValue = (value) => {
      const config = ensureExtension(element, type, bpmnFactory, modeling);
      const cleared = value ? Object.fromEntries(clearedWhenOn.map((field) => [field, undefined])) : {};
      modeling.updateModdleProperties(element, config, { [prop]: !!value, ...cleared });
    };

    return CheckboxEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue });
  };
}

const SubmoduleEntry = makeTextEntry(SUBMODULE_TYPE, 'submodule', 'Submodule reference', { required: requiredFor('CallSubmodule') });
const EncounterContextEntry = makeCheckboxEntry(ENCOUNTER_CONTEXT_TYPE, 'requiresEncounterContext', 'Encounter context');
const EncounterIdEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterId', 'Encounter ID (groups states into one encounter)');
const EncounterWellnessEntry = makeCheckboxEntry(ENCOUNTER_CONTEXT_TYPE, 'wellness', 'Wellness encounter',
  ['encounterClass', 'encounterCodeSystem', 'encounterCode', 'encounterCodeDisplay']);
const EncounterTelemedicineEntry = makeSelectEntry(ENCOUNTER_CONTEXT_TYPE, 'telemedicinePossibility', 'Telemedicine possibility (optional)', TELEMEDICINE_VALUES);
const EncounterDischargeCodeEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'dischargeCode', 'Discharge disposition: NUBC code (optional)');
const EncounterDischargeDisplayEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'dischargeDisplay', 'Discharge disposition: display text');
const EncounterClassEntry = makeSelectEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterClass', 'Encounter class (required for non-wellness encounters)', ENCOUNTER_CLASS_VALUES);
const EncounterReasonEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'reason', 'Reason (attribute name or State_Name)');
const EncounterReferenceEntry = makeTextEntry(ENCOUNTER_REFERENCE_TYPE, 'targetEncounter', 'Encounter reference');
const CounterAttributeEntry = makeTextEntry(COUNTER_TYPE, 'attribute', 'Attribute name', { check: attributeNameError, required: requiredFor('Counter') });
const CounterActionEntry = makeSelectEntry(COUNTER_TYPE, 'action', 'Action', COUNTER_ACTION_VALUES, {}, { required: requiredFor('Counter') });
const CodeSystemEntry = makeSelectEntry(STATE_TYPE, 'codeSystem', 'Code system', STATE_CODE_SYSTEM_OPTIONS, {}, { check: codeCompleteness, dependsOn: stateCodeKey, required: codeRequired });
const CodeValueEntry = makeTextEntry(STATE_TYPE, 'code', 'Code', { check: (v, config) => codeOf('codeSystem')(v, config) || codeCompleteness(v, config), dependsOn: stateCodeKey, required: codeRequired });
const CodeDisplayEntry = makeTextEntry(STATE_TYPE, 'codeDisplay', 'Display text', { check: codeCompleteness, dependsOn: stateCodeKey, required: codeRequired });
const EncounterCodeSystemEntry = makeSelectEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterCodeSystem', 'Encounter code system (e.g. SNOMED CT)', CODE_SYSTEM_OPTIONS);
const EncounterCodeEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterCode', 'Encounter code (e.g. 185347001)', { check: codeOf('encounterCodeSystem'), dependsOn: systemOf('encounterCodeSystem') });
const EncounterCodeDisplayEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterCodeDisplay', 'Encounter code display text');

const SymptomNameEntry = makeTextEntry(SYMPTOM_TYPE, 'symptom', 'Symptom name (e.g. Cough)', { required: requiredFor('Symptom') });
const ObservationCategoryEntry = makeSelectEntry(OBSERVATION_TYPE, 'category', 'Observation category', OBSERVATION_CATEGORY_VALUES, {}, { required: requiredWhere(['category'], 'ObservationConfig') });
const ValueShapeEntry = makeSelectEntry(VALUE_TYPE, 'valueShape', 'Value: exact or range', VALUE_SHAPE_VALUES, { EXACT: ['valueHigh'], '': ['valueHigh'] }, { required: valueRequired });
const ValueEntry = makeTextEntry(VALUE_TYPE, 'value', 'Value (EXACT) / lowest value (RANGE)', { parse: parseFloat, ...limited(VALUE_TYPE, 'value'), required: valueRequired });
const ValueHighEntry = makeTextEntry(VALUE_TYPE, 'valueHigh', 'Highest value (RANGE only)', { parse: parseFloat, ...limited(VALUE_TYPE, 'valueHigh') });
const ValueDecimalsEntry = makeTextEntry(VALUE_TYPE, 'decimals', 'Decimals (optional)', { parse: parseInt });
const ValueUnitObservationEntry = makeTextEntry(VALUE_TYPE, 'unit', 'Unit (e.g. {score}, mg/dL)', { required: requiredFor('VitalSign') });
const ValueUnitTimeEntry = makeTextEntry(VALUE_TYPE, 'unit', 'Unit of time (years, months, weeks, days, …)', limited(VALUE_TYPE, 'unit'));

const SeriesBodySiteCodeEntry = makeTextEntry(SERIES_TYPE, 'bodySiteCode', 'Body site code (SNOMED CT)', { check: snomedCode });
const SeriesBodySiteDisplayEntry = makeTextEntry(SERIES_TYPE, 'bodySiteDisplay', 'Body site display text');
const SeriesModalityCodeEntry = makeTextEntry(SERIES_TYPE, 'modalityCode', 'Modality code (DICOM, e.g. CT)', { check: (v) => patternError(v, 'dicomModality') });
const SeriesModalityDisplayEntry = makeTextEntry(SERIES_TYPE, 'modalityDisplay', 'Modality display text');
const SeriesInstanceTitleEntry = makeTextEntry(SERIES_TYPE, 'instanceTitle', 'Image title');
const SeriesSopClassCodeEntry = makeTextEntry(SERIES_TYPE, 'sopClassCode', 'SOP class code (DICOM)', { check: (v) => patternError(v, 'sopClass') });
const SeriesSopClassDisplayEntry = makeTextEntry(SERIES_TYPE, 'sopClassDisplay', 'SOP class display text');
const SeriesMinInstancesEntry = makeTextEntry(SERIES_TYPE, 'minInstances', 'Min. number of instances (optional)', { parse: parseInt });
const MedicationAdministrationEntry = makeCheckboxEntry(MEDICATION_TYPE, 'administration', 'Administered during the encounter (inpatient), not only prescribed');
const MedicationChronicEntry = makeCheckboxEntry(MEDICATION_TYPE, 'chronic', 'Chronic medication (Synthea plans wellness visits more often)');
const PrescriptionRefillsEntry = makeTextEntry(PRESCRIPTION_TYPE, 'refills', 'Refills (default 0)', { parse: parseInt, ...limited(PRESCRIPTION_TYPE, 'refills') });
const PrescriptionAsNeededEntry = makeCheckboxEntry(PRESCRIPTION_TYPE, 'asNeeded', 'As needed (not on a schedule)');
const PrescriptionDosageAmountEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosageAmount', 'Dosage: doses at a time', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'dosageAmount') });
const PrescriptionDosageFrequencyEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosageFrequency', 'Dosage: times per period', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'dosageFrequency') });
const PrescriptionDosagePeriodEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosagePeriod', 'Dosage: length of a period', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'dosagePeriod') });
const PrescriptionDosageUnitEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosageUnit', 'Dosage: unit of the period (e.g. days)', limited(PRESCRIPTION_TYPE, 'dosageUnit'));
const PrescriptionDurationQuantityEntry = makeTextEntry(PRESCRIPTION_TYPE, 'durationQuantity', 'Duration: how long', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'durationQuantity') });
const PrescriptionDurationUnitEntry = makeTextEntry(PRESCRIPTION_TYPE, 'durationUnit', 'Duration: unit (e.g. weeks)', limited(PRESCRIPTION_TYPE, 'durationUnit'));
const PrescriptionInstructionCodeEntry = makeTextEntry(PRESCRIPTION_INSTRUCTION_TYPE, 'code', 'SNOMED code of the instruction', { check: snomedCode });
const PrescriptionInstructionDisplayEntry = makeTextEntry(PRESCRIPTION_INSTRUCTION_TYPE, 'codeDisplay', 'Display text of the instruction');
const ActivityCodeEntry = makeTextEntry(ACTIVITY_TYPE, 'code', 'SNOMED code of the activity');
const ActivityDisplayEntry = makeTextEntry(ACTIVITY_TYPE, 'codeDisplay', 'Display text of the activity');
const SeriesMaxInstancesEntry = makeTextEntry(SERIES_TYPE, 'maxInstances', 'Max. number of instances (optional)', { parse: parseInt });

const VitalSignNameEntry = makeTextEntry(VITAL_SIGN_TYPE, 'vitalSign', 'Vital sign (a Synthea vital sign, e.g. Systolic Blood Pressure)', { required: requiredFor('VitalSign') });
const SupplyQuantityEntry = makeTextEntry(SUPPLY_TYPE, 'quantity', 'Quantity', { parse: parseInt });
const SupplyCodeEntry = makeTextEntry(SUPPLY_TYPE, 'code', 'SNOMED code of the supply', { check: snomedCode });
const SupplyDisplayEntry = makeTextEntry(SUPPLY_TYPE, 'codeDisplay', 'Display text of the supply');
const AllergyTypeEntry = makeSelectEntry(ALLERGY_TYPE, 'allergyType', 'Allergy type (required)', ALLERGY_TYPE_VALUES, {}, { required: requiredFor('AllergyOnset') });
const AllergyCategoryEntry = makeSelectEntry(ALLERGY_TYPE, 'category', 'Category (required)', ALLERGY_CATEGORY_VALUES, {}, { required: requiredFor('AllergyOnset') });
const ReactionCodeEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'code', 'SNOMED code of the reaction', { check: snomedCode });
const ReactionDisplayEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'codeDisplay', 'Display text of the reaction');
const ReactionNoneEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severityNone', 'Probability: no reaction', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severityNone') });
const ReactionMildEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severityMild', 'Probability: mild', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severityMild') });
const ReactionModerateEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severityModerate', 'Probability: moderate', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severityModerate') });
const ReactionSevereEntry = makeTextEntry(ALLERGY_REACTION_TYPE, 'severitySevere', 'Probability: severe', { parse: parseFloat, ...limited(ALLERGY_REACTION_TYPE, 'severitySevere') });
const SeriesEntry = makeTextEntry(VACCINE_TYPE, 'series', 'Series (dose number, optional)', { parse: parseInt });
const CounterAmountEntry = makeTextEntry(COUNTER_TYPE, 'amount', 'Amount (default 1)', { parse: parseFloat });
const SetAttributeKindEntry = makeKindSelectEntry(SET_ATTRIBUTE_TYPE, 'valueKind', 'Value as', [
  { value: 'VALUE', label: 'Fixed value' },
  { value: 'ATTRIBUTE', label: 'Copy of another attribute' },
  { value: 'DISTRIBUTION', label: 'Drawn from a distribution' }
], SET_ATTRIBUTE_KIND_FIELDS, 'VALUE');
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
const AssignToAttributeEntry = makeTextEntry(ASSIGN_TO_ATTRIBUTE_TYPE, 'attribute', 'Assign result to attribute', { check: attributeNameError });
const ReferencedByAttributeEntry = makeTextEntry(REFERENCED_BY_ATTRIBUTE_TYPE, 'attribute', 'Reference the attribute set by an earlier Assign to Attribute', { check: attributeNameError });

// --- moddle helpers --------------------------------------------------------

const stateTypeOf = (element) => getExtension(element, STATE_TYPE)?.get('stateType') || defaultStateTypeFor(element);

// Does the state type read this configuration (core/state-types.mjs, `configs`)? The converter
// ignores a configuration on any other state type, so the panel shows its section for these only.
const reads = (type, config) => readBy(config).includes(type);

// Groups for the fields only some state types have (Synthea requires them for
// Symptom, Observation, ImagingStudy; Death may carry a time span).
function createStateDetailGroups(element) {
  const type = stateTypeOf(element);
  const groups = [];

  if (reads(type, 'SymptomConfig')) {
    groups.push({
      id: 'synthea-symptom',
      label: 'Symptom',
      entries: [{ id: 'synthea-symptom-name', element, component: SymptomNameEntry, isEdited: isTextFieldEntryEdited }]
    });
  }

  if (reads(type, 'ObservationConfig')) {
    groups.push({
      id: 'synthea-observation',
      label: 'Observation',
      entries: [{ id: 'synthea-observation-category', element, component: ObservationCategoryEntry }]
    });
  }

  if (reads(type, 'VitalSignConfig')) {
    groups.push({
      id: 'synthea-vital-sign',
      label: 'Vital Sign',
      entries: [{ id: 'synthea-vital-sign-name', element, component: VitalSignNameEntry, isEdited: isTextFieldEntryEdited }]
    });
  }

  if (reads(type, 'ValueConfig')) {
    groups.push(createValueGroup(element, type));
  }

  if (reads(type, 'MedicationConfig')) {
    groups.push({
      id: 'synthea-medication',
      label: 'Medication',
      entries: [
        { id: 'synthea-medication-administration', element, component: MedicationAdministrationEntry },
        { id: 'synthea-medication-chronic', element, component: MedicationChronicEntry }
      ]
    });
    groups.push(createPrescriptionGroup(element));
  }

  if (reads(type, 'SupplyItem')) {
    const edited = isTextFieldEntryEdited;
    // One supply; further ones can be added in the XML (as for care plan activities).
    groups.push({
      id: 'synthea-supply',
      label: 'Supply',
      entries: [
        { id: 'synthea-supply-quantity', element, component: SupplyQuantityEntry, isEdited: edited },
        { id: 'synthea-supply-code', element, component: SupplyCodeEntry, isEdited: edited },
        { id: 'synthea-supply-display', element, component: SupplyDisplayEntry, isEdited: edited }
      ]
    });
  }

  if (reads(type, 'AllergyConfig')) {
    const edited = isTextFieldEntryEdited;
    groups.push({
      id: 'synthea-allergy',
      label: 'Allergy',
      entries: [
        { id: 'synthea-allergy-type', element, component: AllergyTypeEntry },
        { id: 'synthea-allergy-category', element, component: AllergyCategoryEntry }
      ]
    });
    // One reaction; further ones can be added in the XML (as for care plan activities).
    groups.push({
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
    });
  }

  if (reads(type, 'VaccineConfig')) {
    groups.push({
      id: 'synthea-vaccine',
      label: 'Vaccine',
      entries: [{ id: 'synthea-vaccine-series', element, component: SeriesEntry, isEdited: isTextFieldEntryEdited }]
    });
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

// The value an Observation records, the severity a Symptom gets, (Death) the
// time span until the patient dies, or (Procedure) how long the procedure takes. EXACT is one number, RANGE a low/high pair.
function createValueGroup(element, type) {
  const shape = getExtension(element, VALUE_TYPE)?.get('valueShape');
  const entries = [
    { id: 'synthea-value-shape', element, component: ValueShapeEntry },
    { id: 'synthea-value-value', element, component: ValueEntry, isEdited: isTextFieldEntryEdited }
  ];

  if (shape === 'RANGE') {
    entries.push({ id: 'synthea-value-high', element, component: ValueHighEntry, isEdited: isTextFieldEntryEdited });
  }
  if (type === 'VitalSign') {
    entries.push({ id: 'synthea-value-unit', element, component: ValueUnitObservationEntry, isEdited: isTextFieldEntryEdited });
  }
  if (type === 'Observation') {
    entries.push({ id: 'synthea-value-unit', element, component: ValueUnitObservationEntry, isEdited: isTextFieldEntryEdited });
    entries.push({ id: 'synthea-value-decimals', element, component: ValueDecimalsEntry, isEdited: isTextFieldEntryEdited });
  }
  if (type === 'Death' || type === 'Procedure') {
    entries.push({ id: 'synthea-value-unit', element, component: ValueUnitTimeEntry, isEdited: isTextFieldEntryEdited });
  }

  const label = type === 'Death' ? 'Time until death' : type === 'Procedure' ? 'Duration (optional)' : 'Value';
  return { id: 'synthea-value', label, entries };
}

// The single values a lab report (DiagnosticReport) contains. There can be a dozen
// or more, each with code, category, unit and a value, so the panel only lists
// them; they are maintained as repeated synthea:reportObservation elements in the
// XML (modeling guide, section 6). The values are a modeling decision and cannot
// be derived from the LOINC code of the panel.
function reportObservationSummary(element) {
  const values = getBusinessObject(element).extensionElements?.values ?? [];
  return values
    .filter((v) => v.$type === 'synthea:ReportObservation')
    .map((o) => {
      const value = o.valueCode
        ? o.valueCodeDisplay
        : o.vitalSign
          ? `vital sign "${o.vitalSign}"`
          : o.valueShape === 'RANGE' ? `${o.value}–${o.valueHigh}` : o.value;
      return `${o.code} ${o.codeDisplay ?? ''} | ${o.unit ?? ''} | ${value ?? ''}`;
    });
}

function ReportObservationsEntry(props) {
  const { element, id } = props;
  const translate = useService('translate');
  const debounce = useService('debounceInput');

  const lines = reportObservationSummary(element);

  return TextAreaEntry({
    element,
    id,
    label: translate(`Contained observations (${lines.length}) — read-only, edit synthea:reportObservation in the XML`),
    getValue: () => lines.join('\n'),
    setValue: () => {},
    debounce,
    rows: Math.min(Math.max(lines.length, 3), 12),
    disabled: true
  });
}

function createReportObservationsGroup(element) {
  return {
    id: 'synthea-report-observations',
    label: 'Report Observations',
    entries: [{ id: 'synthea-report-observations-list', element, component: ReportObservationsEntry }]
  };
}

// One activity of a care plan; further activities can be added in the XML.
// One instruction; further ones can be added in the XML (as for care plan activities).
function createPrescriptionGroup(element) {
  const edited = isTextFieldEntryEdited;
  return {
    id: 'synthea-prescription',
    label: 'Prescription',
    entries: [
      { id: 'synthea-prescription-refills', element, component: PrescriptionRefillsEntry, isEdited: edited },
      { id: 'synthea-prescription-as-needed', element, component: PrescriptionAsNeededEntry },
      { id: 'synthea-prescription-dosage-amount', element, component: PrescriptionDosageAmountEntry, isEdited: edited },
      { id: 'synthea-prescription-dosage-frequency', element, component: PrescriptionDosageFrequencyEntry, isEdited: edited },
      { id: 'synthea-prescription-dosage-period', element, component: PrescriptionDosagePeriodEntry, isEdited: edited },
      { id: 'synthea-prescription-dosage-unit', element, component: PrescriptionDosageUnitEntry, isEdited: edited },
      { id: 'synthea-prescription-duration-quantity', element, component: PrescriptionDurationQuantityEntry, isEdited: edited },
      { id: 'synthea-prescription-duration-unit', element, component: PrescriptionDurationUnitEntry, isEdited: edited },
      { id: 'synthea-prescription-instruction-code', element, component: PrescriptionInstructionCodeEntry, isEdited: edited },
      { id: 'synthea-prescription-instruction-display', element, component: PrescriptionInstructionDisplayEntry, isEdited: edited }
    ]
  };
}

function createCarePlanActivityGroup(element) {
  return {
    id: 'synthea-careplan-activity',
    label: 'Care Plan Activity',
    entries: [
      { id: 'synthea-activity-code', element, component: ActivityCodeEntry, isEdited: isTextFieldEntryEdited },
      { id: 'synthea-activity-display', element, component: ActivityDisplayEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}

// One series with one kind of image; further series can be added in the XML.
function createImagingSeriesGroup(element) {
  const edited = isTextFieldEntryEdited;
  return {
    id: 'synthea-imaging-series',
    label: 'Imaging Series',
    entries: [
      { id: 'synthea-series-body-site-code', element, component: SeriesBodySiteCodeEntry, isEdited: edited },
      { id: 'synthea-series-body-site-display', element, component: SeriesBodySiteDisplayEntry, isEdited: edited },
      { id: 'synthea-series-modality-code', element, component: SeriesModalityCodeEntry, isEdited: edited },
      { id: 'synthea-series-modality-display', element, component: SeriesModalityDisplayEntry, isEdited: edited },
      { id: 'synthea-series-instance-title', element, component: SeriesInstanceTitleEntry, isEdited: edited },
      { id: 'synthea-series-sop-class-code', element, component: SeriesSopClassCodeEntry, isEdited: edited },
      { id: 'synthea-series-sop-class-display', element, component: SeriesSopClassDisplayEntry, isEdited: edited },
      { id: 'synthea-series-min', element, component: SeriesMinInstancesEntry, isEdited: edited },
      { id: 'synthea-series-max', element, component: SeriesMaxInstancesEntry, isEdited: edited }
    ]
  };
}

// The state types that can name their encounter (core/state-types.mjs, `targetEncounter`), as the
// lint rule encounter-reference-requires-condition-or-allergy-context asks them.
const TARGET_ENCOUNTER_STATE_TYPES = targetingEncounter();

function isConditionOrAllergyOnset(element) {
  const config = getExtension(element, STATE_TYPE);
  const stateType = config ? config.get('stateType') : undefined;

  return TARGET_ENCOUNTER_STATE_TYPES.includes(stateType);
}

// Is a group relevant for the chosen state type? With no state type chosen nothing is hidden
// (the type is then inferred), and a group that already holds a value is never hidden.
function appliesTo(element, stateTypes, configType) {
  const type = stateTypeOf(element);
  if (!type || stateTypes.includes(type)) {
    return true;
  }
  return !!getExtension(element, configType);
}

function getExtension(element, type) {
  const extensionElements = getBusinessObject(element).get('extensionElements');
  if (!extensionElements) {
    return null;
  }
  return (extensionElements.get('values') || []).find((v) => is(v, type)) || null;
}

function ensureExtension(element, type, bpmnFactory, modeling, defaults) {
  const businessObject = getBusinessObject(element);

  let extensionElements = businessObject.get('extensionElements');
  if (!extensionElements) {
    extensionElements = bpmnFactory.create('bpmn:ExtensionElements', { values: [] });
    extensionElements.$parent = businessObject;
    modeling.updateProperties(element, { extensionElements });
  }

  let config = (extensionElements.get('values') || []).find((v) => is(v, type));
  if (!config) {
    config = bpmnFactory.create(type, defaults || {});
    config.$parent = extensionElements;
    modeling.updateModdleProperties(element, extensionElements, {
      values: [...(extensionElements.get('values') || []), config]
    });
  }

  return config;
}
