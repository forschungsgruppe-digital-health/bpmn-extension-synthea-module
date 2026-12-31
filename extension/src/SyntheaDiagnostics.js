/**
 * Shows in the properties panel what the lint and the converter found on the selected element: all
 * of it in a list "Problems" at the top of the Synthea group, and a message under the field to change
 * where the message clearly belongs to one field. It uses the panel's own mechanism for this
 * (`propertiesPanel.setDiagnostics`, error / warning / info), the same one the medical terminology
 * extension uses for its errors, so the panel also marks the group.
 *
 * Sources: the lint of `bpmn-js-bpmnlint` (event `linting.completed`, only when the host registers it)
 * and the converter, whose messages the host hands over with `setConverterMessages` after a
 * conversion. Converter messages are dropped at the next change of the diagram, so an old result is
 * never shown for the current one. Every update fires `synthea.diagnostics.changed`, for hosts that
 * want to show the problems elsewhere.
 *
 * For a display of all findings, such as the list of bpm-plus-diagnostics, each lint report also gets
 * the field to change (`propertiesPanel.entryIds`), so a click on a finding can open it. Where the
 * panel module of that library shows the lint itself, the lint messages are not sent to the panel a
 * second time.
 */
// No import of bpmn-js here, so the tests run in plain Node.
const is = (element, type) => !!element?.businessObject?.$instanceOf?.(type);

/** Fired after every update: `{ element, messages }` for the selected element (or `null`). */
export const DIAGNOSTICS_CHANGED_EVENT = 'synthea.diagnostics.changed';

/** The id of the "Problems" entry at the top of the Synthea group. */
export const PROBLEMS_ENTRY_ID = 'synthea-problems';

const LINT_SEVERITY = { error: 'error', warn: 'warning', warning: 'warning', info: 'info' };
const CONVERTER_SEVERITY = { error: 'error', warning: 'warning', note: 'info' };
const RANK = { info: 0, warning: 1, error: 2 };

// The two lint rules that run the converter's own checks put the converter's code in front of the
// message: "[REQUIRED_FIELD_MISSING] …".
const CODE_IN_MESSAGE = /^\[([A-Z][A-Z0-9_]*)\]\s*/;

// Before a list of findings reads the reports (bpm-plus-diagnostics listens with the default, 1000).
const BEFORE_OTHER_LISTENERS = 2000;

// The services of bpm-plus-diagnostics, which is optional and never imported here.
const PANEL_ADAPTER = 'bpmPlusDiagnosticsPanelAdapter';
const BPMNLINT_SOURCE = 'bpmPlusDiagnosticsBpmnlintSource';

const onFlow = (element) => is(element, 'bpmn:SequenceFlow');

// The messages of extension/src/core/ranges.mjs name the property in brackets: "The delay (delayValue)
// is -5, ..."; a range names both ends, "(delayValue, delayValueHigh)", and the field to change is the
// high one. The fields of a condition have no entry here: their ids depend on where the condition is.
const RANGE_FIELD = {
  delayValue: 'synthea-delay-value',
  delayValueHigh: 'synthea-delay-value-high',
  delayUnit: 'synthea-delay-unit',
  probability: 'synthea-probability-value',
  probabilityDefault: 'synthea-probability-default',
  severityNone: 'synthea-reaction-none',
  severityMild: 'synthea-reaction-mild',
  severityModerate: 'synthea-reaction-moderate',
  severitySevere: 'synthea-reaction-severe',
  value: 'synthea-value-value',
  valueHigh: 'synthea-value-high',
  refills: 'synthea-prescription-refills',
  dosageAmount: 'synthea-prescription-dosage-amount',
  dosageFrequency: 'synthea-prescription-dosage-frequency',
  dosagePeriod: 'synthea-prescription-dosage-period',
  dosageUnit: 'synthea-prescription-dosage-unit',
  durationQuantity: 'synthea-prescription-duration-quantity',
  durationUnit: 'synthea-prescription-duration-unit',
  distributionMean: 'synthea-distribution-mean',
  distributionStandardDeviation: 'synthea-distribution-standardDeviation',
  distributionMax: 'synthea-distribution-max',
  distributionHigh: 'synthea-distribution-high'
};
const rangeField = (element, message) => {
  const names = /\((\w+(?:, \w+)?)\)/.exec(message)?.[1].split(', ') ?? [];
  const field = names.at(-1);
  // "unit" is the unit of a value (Death, Procedure) or of a condition
  if (field === 'unit') return onFlow(element) || /\bage\b|"within"/.test(message) ? undefined : 'synthea-value-unit';
  return Object.hasOwn(RANGE_FIELD, field ?? '') ? RANGE_FIELD[field] : undefined;
};

/**
 * Message (lint rule or converter code) -> the panel entry of the field to change: an entry id, or a
 * function of the element (and the message text) that returns one. Only where the message clearly
 * concerns one field of the element it is reported on; everything else is shown in the Problems list
 * only. A test checks that every entry exists in the panel and every key is a rule or a code.
 */
export const FIELD = {
  // lint rules
  'state-code-complete': 'synthea-code-value',
  'delay-requires-shape': 'synthea-delay-shape',
  'delay-range-requires-high-value': 'synthea-delay-value-high',
  'value-range-requires-high-value': 'synthea-value-high',
  'time-unit-valid': rangeField,
  'number-ranges-valid': rangeField,
  'number-ranges-plausible': rangeField,
  'counter-requires-action': 'synthea-counter-action',
  'set-attribute-requires-attribute': 'synthea-set-attribute-value',
  'callsubmodule-requires-submodule-config': 'synthea-submodule-ref',
  'guard-allow-requires-condition': 'synthea-guard-condition-type',
  'negate-requires-condition': (element) => (onFlow(element) ? 'synthea-condition-type' : 'synthea-guard-condition-type'),
  'encounter-code-complete-and-consistent': 'synthea-encounter-context-code',
  'encounter-class-consistent-within-encounter': 'synthea-encounter-context-class',
  'wellness-consistent-within-encounter': 'synthea-encounter-context-wellness',
  'encounter-reference-requires-condition-or-allergy-context': 'synthea-encounter-reference-value',
  'careplan-activity-requires-code-and-display': 'synthea-activity-code',
  'referenced-by-attribute-matches-assign': 'synthea-referenced-by-attribute-value',
  'gateway-branches-require-condition-or-probability': (element) => (onFlow(element) ? 'synthea-probability-kind' : undefined),
  'inclusive-branches-require-condition-or-probability': (element) => (onFlow(element) ? 'synthea-probability-kind' : undefined),
  'unique-element-names': 'name',
  // converter codes
  STATE_TYPE_UNKNOWN: 'synthea-state-type-value',
  STATE_TYPE_REQUIRED: 'synthea-state-type-value',
  STATE_TYPE_NOT_IMPLEMENTED: 'synthea-state-type-value',
  REQUIRED_FIELD_MISSING: (element, message) => (/\bcodes\b/.test(message) ? 'synthea-code-value' : 'synthea-state-type-value'),
  ENCOUNTER_ID_MISSING: 'synthea-encounter-context-id',
  ENCOUNTER_CODE_INCOMPLETE: 'synthea-encounter-context-code',
  ENCOUNTER_CODE_SYSTEM_UNKNOWN: 'synthea-encounter-context-code-system',
  ENCOUNTER_WELLNESS_CLASS: 'synthea-encounter-context-wellness',
  ENCOUNTER_DISCHARGE_INCOMPLETE: 'synthea-encounter-context-discharge-code',
  SUBMODULE_NOT_FOUND: 'synthea-submodule-ref',
  CONDITION_INVALID: (element) => (onFlow(element) ? 'synthea-condition-type' : 'synthea-guard-condition-type'),
  CONDITION_OPERATOR_UNKNOWN: (element) => (onFlow(element) ? 'synthea-condition-type' : 'synthea-guard-condition-type'),
  VALUE_OUT_OF_RANGE: rangeField,
  VALUE_IMPLAUSIBLE: rangeField,
  TIME_UNIT_UNKNOWN: rangeField,
  TRANSITION_PROBABILITY_MISSING: (element) => (onFlow(element) ? 'synthea-probability-value' : undefined),
  TRANSITION_PROBABILITY_EMPTY: (element) => (onFlow(element) ? 'synthea-probability-value' : undefined),
  TRANSITION_PROBABILITY_DEFAULT: (element) => (onFlow(element) ? 'synthea-probability-default' : undefined),
  TRANSITION_PROBABILITY_CONFLICT: (element) => (onFlow(element) ? 'synthea-probability-kind' : undefined),
  DOCUMENTATION_ONLY_NOT_ALLOWED: 'synthea-documentation-only-switch',
  DOCUMENTATION_ONLY_NEEDS_ONE_EXIT: 'synthea-documentation-only-switch',
  DOCUMENTATION_ONLY_HAS_CONFIG: 'synthea-documentation-only-switch',
  DOCUMENTATION_ONLY_LOOP: 'synthea-documentation-only-switch'
};

/**
 * One lint issue of `bpmn-js-bpmnlint` as a message.
 *
 * @param {{message?: string, category?: string, rule?: string}} issue the report of a rule
 * @returns {{source: string, severity: string, code: string, message: string}} the message
 */
function fromLintIssue(issue) {
  const rule = String(issue.rule || '').replace(/^.*\//, '');
  const match = CODE_IN_MESSAGE.exec(issue.message || '');
  return {
    source: 'lint',
    severity: LINT_SEVERITY[issue.category ?? ''] || 'error',
    code: match ? match[1] : rule,
    message: match ? (issue.message ?? '').slice(match[0].length) : issue.message || ''
  };
}

/**
 * The lint issues of `bpmn-js-bpmnlint` (`linting.completed`), per element id, as messages.
 *
 * @param {Object<string, {message: string, category: string, rule?: string}[]>} issues keyed by element id
 * @returns {Map<string, {source: string, severity: string, code: string, message: string}[]>} the messages per element id
 */
export function fromLintIssues(issues = {}) {
  const byElement = new Map();
  for (const [id, list] of Object.entries(issues)) {
    for (const issue of list || []) {
      byElement.set(id, [...(byElement.get(id) || []), fromLintIssue(issue)]);
    }
  }
  return byElement;
}

/**
 * Names in each lint report the panel entries that show it (`propertiesPanel.entryIds`): the field to
 * change, where the report clearly belongs to one, then the list "Problems". A display of all findings
 * opens the first one that the panel has. A report that already names entries keeps them: the rule
 * knows better.
 *
 * @param {Object<string, any[]>} issues the `issues` of `linting.completed`, keyed by element id; changed in place
 * @param {(id: string) => any} elementOf the diagram element with an id
 */
export function nameEntries(issues = {}, elementOf = () => undefined) {
  for (const [id, list] of Object.entries(issues)) {
    for (const issue of list || []) {
      if (!issue || typeof issue !== 'object') continue;
      const own = issue.propertiesPanel?.entryIds;
      if (Array.isArray(own) && own.length) continue;
      const field = fieldOf(fromLintIssue(issue), elementOf(id));
      issue.propertiesPanel = { ...issue.propertiesPanel, entryIds: field ? [field, PROBLEMS_ENTRY_ID] : [PROBLEMS_ENTRY_ID] };
    }
  }
}

/**
 * The messages of a conversion (`diagnostics.items` of `convert`), per element id. A message has the id
 * of its element as `elementId` or `element`. For one that has only the name of a state in `element`,
 * `resolve` finds the element with that name.
 * Messages that name no element of the diagram (a whole module, a state the converter made) are left
 * out: they have no place in the panel.
 *
 * @param {{level: string, code: string, message: string, element?: string, elementId?: string}[]} items the converter's messages
 * @param {(ref: string) => string|undefined} [resolve] element id for an id or state name; by default the reference itself
 * @returns {Map<string, {source: string, severity: string, code: string, message: string}[]>} the messages per element id
 */
export function fromConverterItems(items = [], resolve = (ref) => ref) {
  const byElement = new Map();
  for (const item of items) {
    const ref = item.elementId ?? item.element;
    const id = ref && resolve(ref);
    if (!id) continue;
    const message = { source: 'converter', severity: CONVERTER_SEVERITY[item.level] || 'error', code: item.code, message: item.message };
    byElement.set(id, [...(byElement.get(id) || []), message]);
  }
  return byElement;
}

/**
 * The panel entry of the field a message is about, if it clearly concerns one.
 *
 * @param {{code: string, message: string}} message a lint or converter message
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element it is reported on
 * @returns {string|undefined} the entry id, or undefined (then it is shown in the Problems list only)
 */
export function fieldOf(message, element) {
  const target = FIELD[message.code];
  return typeof target === 'function' ? target(element, message.message) : target;
}

/**
 * The diagnostics for `propertiesPanel.setDiagnostics`: each message under its field, the most
 * severe first, and every message in the Problems entry, so the panel marks the Synthea group too.
 *
 * @param {{source: string, severity: string, code: string, message: string}[]} messages the messages of one element
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {Object<string, {severity: string, message: string}[]>} diagnostics keyed by entry id
 */
export function toPanelDiagnostics(messages, element) {
  /** @type {Object<string, {severity: string, message: string}[]>} */
  const diagnostics = {};
  const sorted = [...messages].sort((a, b) => RANK[b.severity] - RANK[a.severity]);
  for (const m of sorted) {
    const id = fieldOf(m, element);
    if (id) (diagnostics[id] ||= []).push({ severity: m.severity, message: m.message });
  }
  if (sorted.length) diagnostics[PROBLEMS_ENTRY_ID] = sorted.map((m) => ({ severity: m.severity, message: m.message }));
  return diagnostics;
}

/**
 * The service `syntheaDiagnostics`: collects the lint and converter messages and puts those of the
 * selected element into the properties panel.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 * @param {import('diagram-js/lib/features/selection/Selection').default} selection the bpmn-js selection (injected)
 * @param {import('diagram-js/lib/core/ElementRegistry').default} elementRegistry the bpmn-js element registry (injected)
 * @param {{ get: (name: string, strict?: boolean) => any }} [injector] the injector (injected); used to find the services of bpm-plus-diagnostics, which are optional
 */
export default function SyntheaDiagnostics(eventBus, selection, elementRegistry, injector) {
  let lint = new Map();
  let converter = new Map();

  // The panel module of bpm-plus-diagnostics shows every finding of its lint source in the panel and
  // takes what another sender puts there for a finding of its own. The lint would be there twice.
  // While its display is off, or the host shows the findings itself, it does neither.
  const lintShownByOthers = () => {
    const adapter = injector?.get(PANEL_ADAPTER, false);
    const source = adapter && injector.get(BPMNLINT_SOURCE, false);
    if (!source || (typeof adapter.isActive === 'function' && !adapter.isActive())) return false;
    return typeof source.getMode !== 'function' || source.getMode() !== null;
  };

  const selected = () => {
    const list = selection.get();
    return list.length === 1 ? list[0] : null;
  };

  /**
   * The lint and converter messages of one element.
   *
   * @param {string} id the element id
   * @returns {{source: string, severity: string, code: string, message: string}[]} lint first, then converter
   */
  this.messagesFor = (id) => [...(lint.get(id) || []), ...(converter.get(id) || [])];

  const update = () => {
    const element = selected();
    const messages = element ? this.messagesFor(element.id) : [];
    const forPanel = lintShownByOthers() ? messages.filter((m) => m.source !== 'lint') : messages;
    // a new map re-renders the panel, and with it the Problems entry, which reads messagesFor
    eventBus.fire('propertiesPanel.setDiagnostics', { diagnostics: element ? toPanelDiagnostics(forPanel, element) : {} });
    eventBus.fire(DIAGNOSTICS_CHANGED_EVENT, { element, messages });
  };

  /**
   * The diagram element a converter message names: by its id, or by the name of the state it became
   * (the element's name; the lint keeps names unique, SYN-34).
   *
   * @param {string} ref an element id or a state name
   * @returns {string|undefined} the element id, or undefined when no element of the diagram fits
   */
  this.resolve = (ref) => {
    if (elementRegistry.get(ref)) return ref;
    const named = elementRegistry.filter((e) => e.type !== 'label' && (e.businessObject?.name || '').trim() === ref.trim());
    return named.length === 1 ? named[0].id : undefined;
  };

  /**
   * Shows the messages of a conversion until the next change of the diagram.
   *
   * @param {{level: string, code: string, message: string, element?: string, elementId?: string}[]} items `diagnostics.items` of `convert`
   */
  this.setConverterMessages = (items) => {
    converter = fromConverterItems(items, this.resolve);
    update();
  };

  /** Removes the messages of the last conversion. */
  this.clearConverterMessages = () => {
    if (!converter.size) return;
    converter = new Map();
    update();
  };

  eventBus.on('linting.completed', BEFORE_OTHER_LISTENERS, ({ issues }) => {
    nameEntries(issues, (id) => elementRegistry.get(id));
    lint = fromLintIssues(issues);
    update();
  });
  eventBus.on('commandStack.changed', () => {
    this.clearConverterMessages();
  });
  eventBus.on('import.done', () => {
    lint = new Map();
    converter = new Map();
    update();
  });
  // after the panel has switched to another element, or redrawn the same one after a change. A
  // listener must not return a value: the event bus would stop the event there, before the panel.
  const later = () => {
    setTimeout(update, 0);
  };
  eventBus.on('selection.changed', later);
  eventBus.on('propertiesPanel.updated', later);
}

SyntheaDiagnostics.$inject = ['eventBus', 'selection', 'elementRegistry', 'injector'];
