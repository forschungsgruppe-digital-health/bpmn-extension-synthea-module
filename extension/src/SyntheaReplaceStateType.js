/**
 * An element that the replace menu turns into another one keeps its `synthea:` data: bpmn-js copies
 * it. When the new element cannot have the state type that came along (an end event cannot be
 * `Initial`), the state type goes, and with it what only that state type reads: its configurations
 * (core/state-types.mjs, `configs`), its code and the encounter it names. The panel shows none of
 * that on the new element, so nobody could remove it there. What remains is what the converter infers
 * for the new element; a start event then gets its `Initial` (SyntheaStartEventDefaults.js).
 *
 * A state type the new element can have stays with everything that belongs to it, and so does the
 * rest, for example the encounter context; only a start event cannot be part of an encounter, so there
 * that goes too. An element that is made into a gateway that becomes no state
 * (parallel, inclusive) is left alone: nothing is read there, and turned back it is what it was. All
 * of it is one undo step with the replacement.
 */
import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';
import { is } from 'bpmn-js/lib/util/ModelUtil.js';
import { typeName } from './core/enums.mjs';
import { STATE_TYPES, inferredStateType, keepsStateType } from './core/state-types.mjs';
import { elementKind } from './element-kind.js';
import { getExtension, getExtensions, removeExtensions, updateExtension } from './properties-panel/extension-elements.js';

const STATE_TYPE = typeName('StateTypeConfig');
const ENCOUNTER_CONTEXT_TYPE = typeName('EncounterContext');

// Before the default of a start event, which leaves a state type that is there alone (default priority 1000).
const PRIORITY = 1500;

// The `synthea:` types that a state type reads and another one does not.
function onlyReadBy(stateType, other) {
  const read = (entry = {}) => [...(entry.configs ?? []), ...(entry.targetEncounter ? ['EncounterReference'] : [])];
  const kept = read(STATE_TYPES[other]);
  return read(STATE_TYPES[stateType]).filter((config) => !kept.includes(config)).map(typeName);
}

/**
 * Takes off an element that was made from another one what does not fit it: its state type with what
 * belongs to that, and the encounter context of a start event.
 *
 * @param {import('bpmn-js/lib/model/Types').Shape} oldShape the element that was replaced
 * @param {import('bpmn-js/lib/model/Types').Shape} newShape the element in its place
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service
 */
export function dropUnfittingStateType(oldShape, newShape, modeling) {
  if (is(newShape, 'bpmn:Gateway') && !is(newShape, 'bpmn:ExclusiveGateway')) return;
  // Each change runs at once, because the next one reads what is left. They are part of the replacement,
  // so they need not be collected to be one undo step (properties-panel/edit.js).
  const changes = { update: (moddleElement, properties) => modeling.updateModdleProperties(newShape, moddleElement, properties) };
  const remove = (types) => removeExtensions(newShape, getExtensions(newShape).filter((v) => types.includes(v.$type)), changes);

  const kind = elementKind(newShape);
  if (kind === 'start') remove([ENCOUNTER_CONTEXT_TYPE]);

  const config = getExtension(newShape, STATE_TYPE);
  const stateType = config?.get('stateType');
  if (!stateType || keepsStateType(stateType, elementKind(oldShape), kind)) return;
  remove(onlyReadBy(stateType, inferredStateType(kind)));
  // no kind of element infers a state type with a code, so the code goes as well
  updateExtension(newShape, config, { stateType: undefined, codeSystem: undefined, code: undefined, codeDisplay: undefined }, changes);
}

/**
 * Registers the correction on the command stack: after an element is replaced.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 * @param {import('bpmn-js/lib/features/modeling/Modeling').default} modeling the bpmn-js modeling service (injected)
 */
export default function SyntheaReplaceStateType(eventBus, modeling) {
  CommandInterceptor.call(this, eventBus);

  // For the type check, as in SyntheaStartEventDefaults.js.
  const interceptor = /** @type {CommandInterceptor} */ (/** @type {unknown} */ (this));
  // Returns nothing: a value would keep the listeners after it from running.
  interceptor.postExecuted('shape.replace', PRIORITY, (context) => { dropUnfittingStateType(context.oldShape, context.newShape, modeling); }, true);
}

SyntheaReplaceStateType.$inject = ['eventBus', 'modeling'];
SyntheaReplaceStateType.prototype = Object.create(CommandInterceptor.prototype);
SyntheaReplaceStateType.prototype.constructor = SyntheaReplaceStateType;
