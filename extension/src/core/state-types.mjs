/**
 * What each state type is, in one place: one entry per value of the enumeration `StateType` of the
 * descriptor. The properties panel (which sections and state types it offers, which fields it marks
 * as required), the converter (resolve.mjs, emit.mjs, codes.mjs, required-fields.mjs,
 * encounters.mjs, verify-flow.mjs) and the lint rules take their lists from here, so they cannot
 * disagree. A new state type is one entry here, an emitter in emit.mjs and its fields in the panel.
 *
 * No bpmn-js and no DOM: it runs in Node, in the browser and in the bundled lint configuration.
 *
 * The keys of an entry, all optional:
 *
 *   elements         the kinds of BPMN element with a closed list of state types that take this one
 *                    (`start`, `end`, `gateway`, `call`, `subprocess`); the converter rejects any
 *                    other state type on such an element. A task and an intermediate event have no
 *                    closed list.
 *   ownElement       the state type has a BPMN element of its own (start event, end event, call
 *                    activity, gateway, timer event), so the panel does not offer it on a task
 *   inferredOn       the kinds of element that get this state type when none is set (`timer` is an
 *                    intermediate event with a timer)
 *   offered          false: in the descriptor, but the panel does not offer it and the converter
 *                    rejects it
 *   configs          the `synthea:` types the state reads besides `StateTypeConfig`; on any other
 *                    state the converter ignores them and says so (`CONFIG_IGNORED`)
 *   codeSystems      the code systems the code of the state may come from, in Synthea's naming
 *                    (implicit-rules.md, code system table); without the key the state has no code
 *   required         the fields Synthea requires in the GMF state; an array inside is a choice, of
 *                    which one field must be present (see below)
 *   needsEncounter   the state must occur during an encounter (States wiki: "must occur during an
 *                    Encounter"); Vaccine is not on the wiki page and is treated the same way
 *   targetEncounter  the state can name the encounter it is recorded in (`target_encounter`);
 *                    without one Synthea records it in the current encounter
 *   closesEncounter  an open encounter ends before this state
 *   passThrough      the state takes no time and records nothing
 *   waits            the state holds the patient until a time has passed or a condition is true
 *   leavesModule     nothing of this module follows at once: the module ends, or another one goes on
 *   setsAttribute    the state writes the attribute its `attribute` field names
 *   timeValue        the value of the state (`synthea:ValueConfig`) is a span of time, with a unit of
 *                    time; the text is what the messages call it
 *   endOf            for an end state: the state type it ends (`start`) and the field of the GMF
 *                    state that names that state (`field`)
 *
 * `required` is everything the States wiki does not mark "(optional)", checked against the whole
 * page on 2026-11-04. It is what the converter checks its output against; a missing field is
 * reported, not guessed. Encounter is not drawn and is handled in required-fields.mjs (it depends on
 * `wellness`). Where the list is more lenient than the wiki, because the 536 shipped modules are too:
 *   - ConditionOnset / AllergyOnset: the wiki does not mark target_encounter optional, but 1360 of
 *     1624 ConditionOnset states have none (Synthea records the diagnosis in the current encounter).
 *   - Symptom: the wiki does not mark `cause` optional, but 208 of 309 states have none.
 *   - SetAttribute: the wiki lists a choice group (value, value_code, range, expression, series_data),
 *     but 48 of 791 states have none (a copy from another attribute, or just resetting it).
 * `distribution` (GMF v2) is a third choice next to exact and range on Delay (the wiki lists it); shipped modules
 * also use it on Observation (33 states) and Symptom (11), and Observation has sampled_data and attachment
 * (1 state each). Found by checking the generated JSON Schema against the 536 shipped modules, 2026-11-11.
 * An Observation with a coded value (value_code) has no unit (5 shipped states, e.g. the questionnaire in
 * homelessness), so `unit` is only required together with a numeric value: it is a choice with value_code.
 * Vaccine is not on the wiki page; the engine reads codes[0], so codes is required.
 * Physiology is not converted (PHYSIOLOGY_UNSUPPORTED).
 */
import { byValue, typeName, typeNames } from './enums.mjs';

const SNOMED = 'SNOMED-CT';
const LOINC = 'LOINC';
const RXNORM = 'RxNorm';
const CVX = 'CVX';

/**
 * The code systems a state can take its code from: Synthea's name of each, and the URI a diagram
 * names it by (`codeSystem`).
 *
 * @type {Readonly<Record<string, string>>}
 */
export const CODE_SYSTEM_URIS = Object.freeze({
  [SNOMED]: 'http://snomed.info/sct',
  [LOINC]: 'http://loinc.org',
  [RXNORM]: 'http://www.nlm.nih.gov/research/umls/rxnorm',
  [CVX]: 'http://hl7.org/fhir/sid/cvx'
});

/**
 * The kinds of BPMN element the registry tells apart (the `kind` of a node in converter/ir.mjs, and
 * `timer` for an intermediate event with a timer).
 *
 * @type {readonly string[]}
 */
export const ELEMENT_KINDS = Object.freeze(['start', 'end', 'gateway', 'call', 'subprocess', 'task', 'event', 'timer']);

/**
 * The kinds of element that take only the state types that name them in `elements`.
 *
 * @type {readonly string[]}
 */
export const CLOSED_KINDS = Object.freeze(['start', 'end', 'gateway', 'call', 'subprocess']);

/**
 * @typedef {object} StateTypeEntry
 * @property {string[]} [elements] the kinds of element with a closed list that take the state type
 * @property {boolean} [ownElement] it has a BPMN element of its own and is not offered on a task
 * @property {string[]} [inferredOn] the kinds of element that get it when no state type is set
 * @property {boolean} [offered] false when the panel does not offer it
 * @property {string[]} [configs] the `synthea:` types it reads, without the prefix
 * @property {string[]} [codeSystems] the code systems of its code, in Synthea's naming
 * @property {(string|string[])[]} [required] the fields Synthea requires; an array is a choice
 * @property {boolean} [needsEncounter] it must occur during an encounter
 * @property {boolean} [targetEncounter] it can name the encounter it is recorded in
 * @property {boolean} [closesEncounter] an open encounter ends before it
 * @property {boolean} [passThrough] it takes no time and records nothing
 * @property {boolean} [waits] it holds the patient until a time has passed or a condition is true
 * @property {boolean} [leavesModule] the module ends there, or another module goes on
 * @property {boolean} [setsAttribute] it writes the attribute its `attribute` field names
 * @property {string} [timeValue] its value is a span of time; how the messages call it
 * @property {{start: string, field: string}} [endOf] the state type it ends, and the field that names that state
 */

/**
 * The registry: one entry per state type, in the order of the descriptor. `byValue` compares it
 * with the enumeration `StateType` when the module loads: a state type that is only in the
 * descriptor, or only here, fails there and not later as a state type nobody handles.
 *
 * @type {Readonly<Record<string, StateTypeEntry>>}
 */
export const STATE_TYPES = byValue('StateType', /** @type {Record<string, StateTypeEntry>} */ ({
  Initial: { elements: ['start'], ownElement: true, inferredOn: ['start'] },
  Terminal: { elements: ['end'], ownElement: true, inferredOn: ['end'], closesEncounter: true, leavesModule: true },
  Simple: { elements: ['gateway'], passThrough: true },
  Guard: { elements: ['gateway'], ownElement: true, configs: ['GuardConfig'], required: ['allow'], waits: true },
  Delay: { ownElement: true, inferredOn: ['timer'], configs: ['DelayConfig'], required: [['exact', 'range', 'distribution']], waits: true },
  SetAttribute: { configs: ['SetAttributeConfig'], required: ['attribute'], passThrough: true, setsAttribute: true },
  Counter: { configs: ['CounterConfig'], required: ['attribute', 'action'], passThrough: true, setsAttribute: true },
  CallSubmodule: {
    elements: ['call', 'subprocess'],
    ownElement: true,
    inferredOn: ['call', 'subprocess'],
    configs: ['SubmoduleConfig'],
    required: ['submodule'],
    closesEncounter: true,
    leavesModule: true
  },
  ConditionOnset: { configs: ['AssignToAttributeConfig'], codeSystems: [SNOMED], required: ['codes'], targetEncounter: true },
  ConditionEnd: {
    configs: ['ReferencedByAttributeConfig'],
    codeSystems: [SNOMED],
    required: [['condition_onset', 'referenced_by_attribute', 'codes']],
    endOf: { start: 'ConditionOnset', field: 'condition_onset' }
  },
  AllergyOnset: {
    configs: ['AssignToAttributeConfig', 'AllergyConfig', 'AllergyReaction'],
    codeSystems: [SNOMED, RXNORM],
    required: ['allergy_type', 'category', 'codes'],
    targetEncounter: true
  },
  AllergyEnd: {
    configs: ['ReferencedByAttributeConfig'],
    codeSystems: [SNOMED, RXNORM],
    required: [['allergy_onset', 'referenced_by_attribute', 'codes']],
    endOf: { start: 'AllergyOnset', field: 'allergy_onset' }
  },
  MedicationOrder: {
    configs: ['AssignToAttributeConfig', 'MedicationConfig', 'PrescriptionConfig', 'PrescriptionInstruction'],
    codeSystems: [RXNORM],
    required: ['codes'],
    needsEncounter: true
  },
  MedicationEnd: {
    configs: ['ReferencedByAttributeConfig'],
    codeSystems: [RXNORM],
    required: [['medication_order', 'referenced_by_attribute', 'codes']],
    endOf: { start: 'MedicationOrder', field: 'medication_order' }
  },
  CarePlanStart: {
    configs: ['AssignToAttributeConfig', 'CarePlanActivity'],
    codeSystems: [SNOMED],
    required: ['codes'],
    needsEncounter: true
  },
  CarePlanEnd: {
    configs: ['ReferencedByAttributeConfig'],
    codeSystems: [SNOMED],
    required: [['careplan', 'referenced_by_attribute', 'codes']],
    endOf: { start: 'CarePlanStart', field: 'careplan' }
  },
  Procedure: { configs: ['ValueConfig'], codeSystems: [SNOMED], required: ['codes'], needsEncounter: true, timeValue: 'procedure duration' },
  ImagingStudy: { configs: ['ImagingStudySeries'], codeSystems: [SNOMED], required: ['procedure_code', 'series'], needsEncounter: true },
  Device: { configs: ['AssignToAttributeConfig'], codeSystems: [SNOMED], required: ['code'], needsEncounter: true },
  DeviceEnd: {
    configs: ['ReferencedByAttributeConfig'],
    codeSystems: [SNOMED],
    required: [['device', 'referenced_by_attribute', 'codes']],
    endOf: { start: 'Device', field: 'device' }
  },
  SupplyList: { configs: ['SupplyItem'], required: ['supplies'], needsEncounter: true },
  VitalSign: { configs: ['ValueConfig', 'VitalSignConfig'], required: ['vital_sign', 'unit', ['exact', 'range']] },
  Observation: {
    configs: ['ObservationConfig', 'ValueConfig'],
    codeSystems: [LOINC],
    required: ['category', ['unit', 'value_code'], 'codes', ['exact', 'range', 'distribution', 'attribute', 'vital_sign', 'value_code', 'sampled_data', 'attachment']],
    needsEncounter: true
  },
  MultiObservation: {
    configs: ['ObservationConfig', 'ReportObservation'],
    codeSystems: [LOINC],
    required: ['category', 'codes', 'observations'],
    needsEncounter: true
  },
  DiagnosticReport: { configs: ['ReportObservation'], codeSystems: [LOINC], required: ['codes', 'observations'], needsEncounter: true },
  Symptom: { configs: ['SymptomConfig', 'ValueConfig'], required: ['symptom', ['exact', 'range', 'distribution']] },
  Death: {
    elements: ['end'],
    configs: ['ReferencedByAttributeConfig', 'ValueConfig'],
    codeSystems: [SNOMED],
    closesEncounter: true,
    timeValue: 'time until death'
  },
  Physiology: { offered: false },
  Vaccine: { configs: ['VaccineConfig'], codeSystems: [CVX], required: ['codes'], needsEncounter: true }
}));

const where = (test) => Object.keys(STATE_TYPES).filter((name) => test(STATE_TYPES[name], name));

/**
 * The state types the properties panel offers: all of the descriptor but the ones the converter rejects.
 *
 * @returns {string[]} the state types, in the order of the descriptor
 */
export const offered = () => where((entry) => entry.offered !== false);

/**
 * The state types that read a configuration.
 *
 * @param {string} config a type of the descriptor without the prefix, e.g. `ValueConfig`
 * @returns {string[]} the state types
 * @throws {Error} when the descriptor has no such type
 */
export function readBy(config) {
  typeName(config);
  return where((entry) => (entry.configs ?? []).includes(config));
}

/**
 * The state types that can assign what they record to an attribute (`assign_to_attribute`).
 *
 * @returns {string[]} the state types
 */
export const assigning = () => readBy('AssignToAttributeConfig');

/**
 * The state types that can name what they end by an attribute (`referenced_by_attribute`).
 *
 * @returns {string[]} the state types
 */
export const referencing = () => readBy('ReferencedByAttributeConfig');

/**
 * The state types that must occur during an encounter.
 *
 * @returns {string[]} the state types
 */
export const needingEncounter = () => where((entry) => entry.needsEncounter);

/**
 * The state types that can name the encounter they are recorded in (`target_encounter`).
 *
 * @returns {string[]} the state types
 */
export const targetingEncounter = () => where((entry) => entry.targetEncounter);

/**
 * The state types before which an open encounter ends.
 *
 * @returns {string[]} the state types
 */
export const closingEncounter = () => where((entry) => entry.closesEncounter);

/**
 * The state types that take no time and record nothing.
 *
 * @returns {string[]} the state types
 */
export const passingThrough = () => where((entry) => entry.passThrough);

/**
 * The state types that hold the patient until a time has passed or a condition is true.
 *
 * @returns {string[]} the state types
 */
export const waiting = () => where((entry) => entry.waits);

/**
 * The state types after which nothing of the module follows at once: the module ends, or another
 * module goes on.
 *
 * @returns {string[]} the state types
 */
export const leavingModule = () => where((entry) => entry.leavesModule);

/**
 * The state types that write the attribute their `attribute` field names.
 *
 * @returns {string[]} the state types
 */
export const settingAttribute = () => where((entry) => entry.setsAttribute);

/**
 * The state types whose code may come from a code system.
 *
 * @param {string} system the code system in Synthea's naming, e.g. `LOINC`
 * @returns {string[]} the state types
 */
export const withCodeSystem = (system) => where((entry) => (entry.codeSystems ?? []).includes(system));

/**
 * The state types for which one of the given fields is required: a required field that is one of
 * them, or a choice that only they can satisfy.
 *
 * @param {string[]} fields fields of a GMF state, e.g. `['exact', 'range', 'distribution']`
 * @param {string} [config] only the state types that read this configuration, e.g. `ValueConfig`
 * @returns {string[]} the state types
 */
export function requiring(fields, config) {
  const readers = config ? readBy(config) : null;
  return where((entry, name) => (!readers || readers.includes(name)) &&
    (entry.required ?? []).some((need) => [need].flat().every((field) => fields.includes(field))));
}

/**
 * The state types an element can have.
 *
 * @param {string} kind the kind of element (see `ELEMENT_KINDS`)
 * @returns {string[]} for a kind with a closed list (start and end event, exclusive gateway, call
 *   activity, sub-process) the state types that name it; for a task every offered state type that
 *   has no element of its own; for any other element every offered state type
 */
export function stateTypesOn(kind) {
  if (CLOSED_KINDS.includes(kind)) return where((entry) => (entry.elements ?? []).includes(kind));
  if (kind === 'task') return where((entry) => entry.offered !== false && !entry.ownElement);
  return offered();
}

/**
 * Can an element keep its state type when it is made into an element of another kind? Not when the
 * new kind does not take it (`stateTypesOn`), and not when the state type belongs to the kind the
 * element had: the `Initial` of a start event says nothing about the intermediate event made from it.
 *
 * @param {string|undefined} stateType the state type the element has
 * @param {string} from the kind it was (see `ELEMENT_KINDS`)
 * @param {string} to the kind it becomes
 * @returns {boolean} true when the state type stays
 */
export function keepsStateType(stateType, from, to) {
  if (from === to) return true;
  if (!stateTypesOn(to).includes(stateType)) return false;
  const { ownElement, elements = [] } = STATE_TYPES[stateType];
  return !(ownElement && elements.includes(from) && !elements.includes(to));
}

/**
 * The state type an element gets when none is set.
 *
 * @param {string} kind the kind of element (see `ELEMENT_KINDS`)
 * @returns {string|undefined} the state type, undefined when the kind has no fixed one
 */
export const inferredStateType = (kind) => where((entry) => (entry.inferredOn ?? []).includes(kind))[0];

const pick = (key) => Object.freeze(Object.fromEntries(
  Object.entries(STATE_TYPES).filter(([, entry]) => entry[key]).map(([name, entry]) => [name, entry[key]])
));

/**
 * For each end state: the state type it ends, and the field that names that state.
 *
 * @type {Readonly<Record<string, {start: string, field: string}>>}
 */
export const END_STATES = pick('endOf');

/**
 * For each state type whose value is a span of time: how the messages call that value.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const TIME_VALUES = pick('timeValue');

/**
 * Which code systems each state type accepts, in Synthea's naming. A state type that is not listed
 * carries no code.
 *
 * @type {Readonly<Record<string, string[]>>}
 */
export const CODE_SYSTEMS_BY_STATE_TYPE = pick('codeSystems');

/**
 * The fields Synthea requires per state type; an array entry is a choice, of which one field must
 * be present.
 *
 * @type {Readonly<Record<string, (string|string[])[]>>}
 */
export const REQUIRED_FIELDS = pick('required');

/**
 * The state types that read each configuration, by its qualified name (`synthea:ValueConfig`), in
 * the order of the descriptor.
 *
 * @type {Readonly<Record<string, string[]>>}
 */
export const CONFIG_READ_BY = Object.freeze(Object.fromEntries(
  typeNames().map((config) => [typeName(config), readBy(config)]).filter(([, states]) => states.length)
));
