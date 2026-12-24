/**
 * Stage 2: moddle tree -> intermediate representation (IR).
 *
 * The IR only contains what the emitters need. Everything BPMN-specific that
 * does not matter for GMF (diagram interchange, annotations, associations,
 * i18n, BPMN4CP, data objects) is dropped here.
 */

import { bypassDocumentationNodes } from './documentation.mjs';
import { resolveLinks } from './links.mjs';
import { linearizeGateways } from './gateways.mjs';

const IGNORED_FLOW_ELEMENTS = new Set([
  'bpmn:DataObject',
  'bpmn:DataObjectReference',
  'bpmn:DataStoreReference'
]);

// Constructs GMF cannot express, each with the reason and what to draw instead.
const REJECTED = {
  'event-subprocess': {
    code: 'EVENT_SUBPROCESS_UNSUPPORTED',
    message: 'An event sub-process interrupts a running flow when its event happens; GMF only runs one state after the other. Draw what it does as a normal part of the flow (e.g. a Delay or a Death state with a time range at the point where it can happen), or as a module that is called with a call activity.'
  },
  'bpmn:AdHocSubProcess': {
    code: 'ADHOC_SUBPROCESS_UNSUPPORTED',
    message: 'An ad-hoc sub-process leaves the order and the choice of its tasks open; GMF needs a fixed order or probabilities. Use a sequence, a parallel gateway (branches run in a fixed order) or an inclusive gateway (each branch has its own condition or probability).'
  },
  'bpmn:Transaction': {
    code: 'TRANSACTION_UNSUPPORTED',
    message: 'A transaction has rollback and compensation, which GMF does not have. If a plain group of steps is meant, draw an ordinary sub-process.'
  },
  'bpmn:EventBasedGateway': {
    code: 'EVENT_BASED_GATEWAY_UNSUPPORTED',
    message: 'An event-based gateway waits for the first of several events; GMF cannot race events. Decide on a condition or probability with an exclusive gateway, or on a Delay followed by a Guard.'
  },
  'bpmn:ComplexGateway': {
    code: 'COMPLEX_GATEWAY_UNSUPPORTED',
    message: 'A complex gateway has no GMF equivalent. Use exclusive, parallel or inclusive gateways.'
  }
};

/**
 * Groups the `synthea:` (and other) extension elements of a BPMN element by their type.
 *
 * @param {object} element a moddle element, e.g. a task
 * @returns {Record<string, object[]>} the extension elements, by `$type` (e.g. `synthea:StateTypeConfig`)
 */
export function extensionsOf(element) {
  /** @type {Record<string, object[]>} */
  const out = {};
  for (const value of element.extensionElements?.values ?? []) {
    (out[value.$type] ??= []).push(value);
  }
  return out;
}

/**
 * The first extension element of a type.
 *
 * @param {Record<string, object[]>} ext the extension elements of a node, by type (see `extensionsOf`)
 * @param {string} type e.g. `synthea:GuardConfig`
 * @returns {object|undefined} the element, undefined when there is none
 */
export const first = (ext, type) => ext[type]?.[0];

function kindOf(el) {
  switch (el.$type) {
    case 'bpmn:StartEvent': return 'start';
    case 'bpmn:EndEvent': return 'end';
    case 'bpmn:ExclusiveGateway': return 'gateway';
    case 'bpmn:ParallelGateway': return 'parallel';
    case 'bpmn:InclusiveGateway': return 'inclusive';
    case 'bpmn:CallActivity': return 'call';
    case 'bpmn:SubProcess': return 'subprocess';
    case 'bpmn:IntermediateCatchEvent':
    case 'bpmn:IntermediateThrowEvent': return 'event';
    default: return el.$instanceOf('bpmn:Task') ? 'task' : null;
  }
}

function linkOf(el) {
  const def = (el.eventDefinitions ?? []).find((d) => d.$type === 'bpmn:LinkEventDefinition');
  if (!def) return null;
  // BPMN pairs the events by the name of the link definition; modelers often only label the event
  return {
    name: def.name || el.name,
    byLabel: !def.name,
    role: el.$type === 'bpmn:IntermediateThrowEvent' ? 'throw' : 'catch'
  };
}

/**
 * Stage 2: turns one process into an intermediate representation (IR): nodes, edges and what the
 * stages after it need from the extension. Documentation-only elements, link events and gateways are
 * resolved here (documentation.mjs, links.mjs, gateways.mjs). Elements the converter cannot handle are
 * reported.
 *
 * @param {object} process a `bpmn:Process`, or a `bpmn:SubProcess` that becomes a module of its own
 * @param {string} fileBase the module name; also the `name` in the JSON when the process has none
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages
 * @returns {object} the IR module: `fileBase`, `name`, `processId`, `nodes` (a Map), `edges` and `children`
 */
export function buildModule(process, fileBase, diag) {
  const module = {
    fileBase,
    // Not the process id as the fallback: modelers call it `Process_1` in every new diagram, and Synthea
    // keeps a patient's history by module name, so two modules with one name would share it.
    name: process.name || fileBase,
    processId: process.id,
    nodes: new Map(),
    edges: [],
    children: [] // sub-processes with content: { element, node }
  };
  const where = (el) => ({ module: fileBase, element: el.id, label: el.name });
  const flows = [];
  const skipped = new Set(); // ids of elements already reported as unsupported

  for (const el of process.flowElements ?? []) {
    if (el.$type === 'bpmn:SequenceFlow') {
      flows.push(el);
      continue;
    }
    if (IGNORED_FLOW_ELEMENTS.has(el.$type)) continue;

    if (el.$type === 'bpmn:BoundaryEvent') {
      diag.error(
        'BOUNDARY_EVENT_UNSUPPORTED',
        'GMF has no boundary events. Remodel this as a state in the normal flow (e.g. Death with a range before the attached activity).',
        where(el)
      );
      skipped.add(el.id);
      continue;
    }

    const kind = el.triggeredByEvent ? null : kindOf(el); // an event sub-process has no GMF equivalent
    if (!kind) {
      const known = REJECTED[el.triggeredByEvent ? 'event-subprocess' : el.$type];
      if (known) diag.error(known.code, known.message, where(el));
      else diag.error('UNSUPPORTED_ELEMENT', `BPMN element ${el.$type} cannot be converted.`, where(el));
      skipped.add(el.id);
      continue;
    }

    if (el.loopCharacteristics) {
      diag.error(
        'LOOP_MARKER_UNSUPPORTED',
        `A ${el.loopCharacteristics.$type.replace('bpmn:', '')} marker is ignored by GMF and would silently drop the repetition. Draw the loop: a gateway after the element whose flow leads back to it, with a condition or probability.`,
        where(el)
      );
    }

    module.nodes.set(el.id, {
      id: el.id,
      kind,
      bpmnType: el.$type,
      label: el.name ?? '',
      ext: extensionsOf(el),
      hasTimer: (el.eventDefinitions ?? []).some((d) => d.$type === 'bpmn:TimerEventDefinition'),
      link: linkOf(el),
      hasMessage: (el.eventDefinitions ?? []).some((d) => d.$type === 'bpmn:MessageEventDefinition'),
      defaultFlow: el.default?.id ?? null,
      incoming: [],
      outgoing: []
    });

    // A sub-process with content becomes a module of its own; the sub-process itself becomes the
    // CallSubmodule state that calls it (see buildModules).
    if (kind === 'subprocess' && (el.flowElements ?? []).length) {
      module.children.push({ element: el, node: module.nodes.get(el.id) });
    }
  }

  for (const flow of flows) {
    const ext = extensionsOf(flow);
    const from = flow.sourceRef?.id;
    const to = flow.targetRef?.id;
    if (skipped.has(from) || skipped.has(to)) continue; // already reported with the element
    if (!module.nodes.has(from) || !module.nodes.has(to)) {
      diag.error(
        'FLOW_ENDPOINT_UNKNOWN',
        'Sequence flow connects an element that is not part of the converted flow.',
        where(flow)
      );
      continue;
    }
    const edge = {
      id: flow.id,
      label: flow.name ?? '',
      from,
      to,
      isDefault: module.nodes.get(from).defaultFlow === flow.id,
      condition: first(ext, 'synthea:ConditionConfig')?.condition ?? null,
      probability: first(ext, 'synthea:ProbabilityConfig') ?? null
    };
    module.edges.push(edge);
    module.nodes.get(from).outgoing.push(edge);
    module.nodes.get(to).incoming.push(edge);
  }

  bypassDocumentationNodes(module, diag);
  resolveLinks(module, diag);
  linearizeGateways(module, diag);
  return module;
}

const GERMAN = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
const slug = (text) =>
  text.toLowerCase().replace(/[äöüß]/g, (c) => GERMAN[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

// A process becomes a module. A sub-process with content inside becomes a module of its own
// (named <parent>_<sub-process name>, nested ones likewise) and the sub-process becomes the
// CallSubmodule state that calls it. Synthea has no embedded flows: a module is a flat list of
// states and a submodule is a separate file.
function expand(module, diag, used) {
  const result = [module];
  for (const { element, node } of module.children) {
    let base = `${module.fileBase}_${slug(element.name ?? '') || slug(element.id)}`;
    while (used.has(base)) base += '_';
    used.add(base);
    const child = buildModule(element, base, diag);
    child.parent = module.fileBase;
    node.generatedSubmodule = base;
    diag.note(
      'SUBPROCESS_EXTRACTED',
      `The ${element.flowElements.length} element(s) inside this sub-process became the module "${base}", which this state calls (CallSubmodule).`,
      { module: module.fileBase, element: element.id, label: element.name }
    );
    result.push(...expand(child, diag, used));
  }
  return result;
}

/**
 * Builds the IR of every process in a file, and of every sub-process with content, which becomes a
 * module of its own that the sub-process calls.
 *
 * @param {object} definitions the parsed `bpmn:Definitions`
 * @param {string} fileBase the module name of the file
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages
 * @returns {object[]} the IR modules; a file with several pools gives several
 */
export function buildModules(definitions, fileBase, diag) {
  const processes = (definitions.rootElements ?? []).filter((e) => e.$type === 'bpmn:Process');
  if (processes.length === 0) {
    diag.error('NO_PROCESS', 'The file contains no process.', { module: fileBase });
  }
  // Message flows run between pools. Each pool becomes a module of its own, and nothing calls
  // another module through a message, so the flows are not converted. Say so instead of dropping them.
  const messageFlows = (definitions.rootElements ?? []).flatMap((e) => (e.$type === 'bpmn:Collaboration' ? e.messageFlows ?? [] : []));
  if (messageFlows.length) {
    diag.warn(
      'MESSAGE_FLOWS_IGNORED',
      `${messageFlows.length} message flow(s) between pools are not converted. Each pool becomes a module of its own; to let one pathway hand over to another, call it with a call activity.`,
      { module: fileBase }
    );
  }
  const used = new Set();
  return processes.flatMap((p, i) => {
    const base = processes.length > 1 ? `${fileBase}_${i + 1}` : fileBase;
    used.add(base);
    return expand(buildModule(p, base, diag), diag, used);
  });
}
