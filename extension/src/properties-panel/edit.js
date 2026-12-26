/**
 * How a field of the panel changes the diagram. One edit can need several changes: before the value is
 * stored, the `synthea:` element that holds it may have to be created, and the element around that as
 * well. The changes are collected and then run as one entry of the command stack, so one undo takes
 * back the whole edit.
 */
import { useService } from 'bpmn-js-properties-panel';

// Registered by bpmn-js-properties-panel: runs a list of commands as one.
const MULTI_COMMAND = 'properties-panel.multi-command-executor';

/**
 * The changes of one edit. `create` makes a new element, `update` sets properties of an element
 * (`undefined` removes one); an `update` of its parent is what puts a new element into the diagram.
 * Nothing changes in the diagram before the edit runs. So a new element cannot be read from it yet
 * (whoever creates one has to pass it on), and a second `update` of a property replaces the first.
 *
 * @typedef {{
 *   create: (type: string, parent: import('bpmn-js/lib/model/Types').ModdleElement, properties?: Record<string, any>) => import('bpmn-js/lib/model/Types').ModdleElement,
 *   update: (moddleElement: import('bpmn-js/lib/model/Types').ModdleElement, properties: Record<string, any>) => void
 * }} Changes
 */

/**
 * The function with which a field changes its element. It takes a callback that collects the changes,
 * and runs them; without a change no command runs, so there is no undo step.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element the panel shows
 * @returns {(collect: (changes: Changes) => void) => void} runs an edit
 */
export function useEdit(element) {
  const commandStack = useService('commandStack');
  const bpmnFactory = useService('bpmnFactory');

  return (collect) => {
    const commands = [];

    collect({
      create(type, parent, properties) {
        const created = bpmnFactory.create(type, properties);
        created.$parent = parent;
        return created;
      },
      update(moddleElement, properties) {
        commands.push({ cmd: 'element.updateModdleProperties', context: { element, moddleElement, properties } });
      }
    });

    if (commands.length) {
      commandStack.execute(MULTI_COMMAND, commands);
    }
  };
}
