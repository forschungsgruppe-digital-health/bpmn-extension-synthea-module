/**
 * Where a message belongs. `element` is the id of the BPMN element, or the name of the state it became,
 * or the id of a state or flow the converter made; in the last two cases `elementId` is the id of the
 * BPMN element. So `elementId ?? element` is the element in the diagram.
 *
 * @typedef {{module?: string, element?: string, elementId?: string, label?: string}} Where
 */

/** @typedef {{level: string, code: string, message: string} & Where} Message one message of the converter */

/**
 * The element of a message about a node or a flow of the IR, for a `Where`.
 *
 * @param {{id: string, elementId?: string}} part the node or flow
 * @returns {{element: string, elementId?: string}} its id, and the element it was made from if that has another id
 */
export const elementOf = ({ id, elementId }) => ({ element: id, ...(elementId && { elementId }) });

/**
 * Where a message about a node of the IR belongs.
 *
 * @param {import('./ir.mjs').IrModule} module the module of the node
 * @param {import('./ir.mjs').IrNode} node the node
 * @returns {Where} the module, the element and its label
 */
export const whereOf = (module, node) => ({ module: module.fileBase, ...elementOf(node), label: node.label });

/**
 * Where a message about a state of the finished module belongs.
 *
 * @param {{module: string, elementIds?: Map<string, string>}} where the module, and for a converted one the
 *   ids of the BPMN elements by state name (`elementIdsOf`); a hand-written module has none
 * @param {string} name the name of the state
 * @returns {Where} the module, the state name and the id of the BPMN element, if it is known
 */
export const atState = ({ module, elementIds }, name) => ({ module, ...elementOf({ id: name, elementId: elementIds?.get(name) }) });

/**
 * The id of the BPMN element each state of a module was made from.
 *
 * @param {{nodes?: Map<string, import('./ir.mjs').IrNode>}} module a converted module (or one without `nodes`)
 * @returns {Map<string, string>} element ids by state name
 */
export const elementIdsOf = ({ nodes }) => new Map([...(nodes?.values() ?? [])].filter((n) => n.stateName).map((n) => [n.stateName, n.elementId ?? n.id]));

/**
 * Collects problems found during a conversion. Errors prevent a module from
 * being written; warnings and notes are informational.
 */
export class Diagnostics {
  constructor() {
    /** @type {Message[]} */
    this.items = [];
  }

  /**
   * Records one message.
   *
   * @param {'error'|'warning'|'note'} level how serious it is
   * @param {string} code the stable code of the message, e.g. `REQUIRED_FIELD_MISSING`
   * @param {string} message what is wrong and what to change
   * @param {Where} [where] the file, element id and label it concerns
   */
  add(level, code, message, where = {}) {
    this.items.push({ level, code, message, ...where });
  }

  /** Records an error: the module it concerns is not written. @param {string} code @param {string} message @param {Where} [where] */
  error(code, message, where) {
    this.add('error', code, message, where);
  }

  /** Records a warning. @param {string} code @param {string} message @param {Where} [where] */
  warn(code, message, where) {
    this.add('warning', code, message, where);
  }

  /** Records a note. @param {string} code @param {string} message @param {Where} [where] */
  note(code, message, where) {
    this.add('note', code, message, where);
  }

  /** The number of errors recorded so far. @returns {number} */
  get errorCount() {
    return this.items.filter((i) => i.level === 'error').length;
  }

  /**
   * The messages of one module.
   *
   * @param {string} module the file base name of the module
   * @returns {Message[]} the items whose `module` is that name
   */
  forModule(module) {
    return this.items.filter((i) => i.module === module);
  }

  /** One readable line per message: level, code, where, text. @returns {string[]} */
  format() {
    return this.items.map((i) => {
      const where = [i.module, i.element].filter(Boolean).join(' / ');
      const label = i.label ? ` "${i.label}"` : '';
      return `${i.level.toUpperCase().padEnd(7)} ${i.code}${where ? ` [${where}${label}]` : ''}: ${i.message}`;
    });
  }
}
