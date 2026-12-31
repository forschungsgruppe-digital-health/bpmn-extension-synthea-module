/**
 * Stage "State type and name" (docs/converter-overview.md): decide each node's GMF state type and
 * state name.
 */
import { first } from './ir.mjs';
import { whereOf } from './diagnostics.mjs';
import { enumValues } from '../core/enums.mjs';
import { CLOSED_KINDS, stateTypesOn, inferredStateType } from '../core/state-types.mjs';

const STATE_TYPES = new Set(enumValues('StateType'));

// Kinds that only allow a fixed set of state types (core/state-types.mjs, `elements`).
const ALLOWED_BY_KIND = Object.fromEntries(CLOSED_KINDS.map((kind) => [kind, new Set(stateTypesOn(kind))]));

// The state type of a node that names none (core/state-types.mjs, `inferredOn`). A gateway is a
// Guard when it carries a guard configuration, a Simple state otherwise.
function infer(node) {
  if (node.kind === 'gateway') return first(node.ext, 'synthea:GuardConfig') ? 'Guard' : 'Simple';
  return inferredStateType(node.kind === 'event' && node.hasTimer ? 'timer' : node.kind) ?? null;
}

/**
 * Stage "State type and name": decides the GMF state type and the state name of every node. The state type is the one set
 * in `synthea:stateTypeConfig`, or else inferred from the BPMN element (start event -> `Initial`, timer
 * event -> `Delay`, ...). Sets `stateType` and `stateName` on the nodes of `module`.
 *
 * @param {import('./ir.mjs').IrModule} module the IR module
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages (an unknown or missing state type, a duplicate name)
 */
export function resolveStates(module, diag) {
  const where = (n) => whereOf(module, n);

  for (const node of module.nodes.values()) {
    const explicit = first(node.ext, 'synthea:StateTypeConfig')?.stateType;
    if (explicit && !STATE_TYPES.has(explicit)) {
      diag.error('STATE_TYPE_UNKNOWN', `"${explicit}" is not a known state type.`, where(node));
      continue;
    }
    const stateType = explicit ?? infer(node);
    if (!stateType) {
      diag.error(
        'STATE_TYPE_REQUIRED',
        'This element has no state type. Choose one in the field State Type (synthea:stateTypeConfig).',
        where(node)
      );
      continue;
    }
    const allowed = ALLOWED_BY_KIND[node.kind];
    if (allowed && !allowed.has(stateType)) {
      diag.error(
        'STATE_TYPE_MISMATCH',
        `A ${node.bpmnType} cannot be a ${stateType} state (allowed: ${[...allowed].join(', ')}).`,
        where(node)
      );
      continue;
    }
    node.stateType = stateType;
  }

  // The Initial state must be called "Initial" (wiki + Module.java); reserve it first.
  const used = new Set();
  const starts = [...module.nodes.values()].filter((n) => n.stateType === 'Initial');
  if (starts.length !== 1) {
    const names = starts.map((s) => `"${s.label || s.id}"${s.hasMessage ? ' (message)' : ''}`).join(', ');
    const hint = starts.some((s) => s.hasMessage)
      ? ' A message start event is a separate entry point that GMF does not have: keep one start event and draw the hand-over as a normal flow, or call the other pathway with a call activity.'
      : '';
    diag.error(
      'INITIAL_COUNT',
      `A module needs exactly one start event, found ${starts.length}${starts.length ? `: ${names}` : ''}.${hint}`,
      { module: module.fileBase }
    );
  }
  for (const s of starts) {
    s.stateName = 'Initial';
    used.add('Initial');
  }

  // Everything else: the BPMN label verbatim (a modeler finds the state by the name in the diagram,
  // and Synthea only needs names that are unique in the module), id-based fallback and
  // de-duplication, in document order so the result is deterministic.
  for (const node of module.nodes.values()) {
    if (!node.stateType || node.stateName) continue;
    let name = node.label.trim() || `${node.stateType}_${node.id}`;
    if (used.has(name)) {
      const unique = `${name}_${node.id}`;
      diag.warn('STATE_NAME_DUPLICATE', `State name "${name}" is already used; renamed to "${unique}" (lint rule unique-element-names).`, where(node));
      name = unique;
    }
    used.add(name);
    node.stateName = name;
  }
}
