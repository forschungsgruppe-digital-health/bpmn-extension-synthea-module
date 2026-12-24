// The modeling modules of the extension in a real modeler: the palette filter
// (SyntheaPaletteFilter.js), the replace menu filter (SyntheaReplaceMenuFilter.js), the rule against
// boundary events (SyntheaNoBoundaryRules.js) and the `Initial` default of a start event
// (SyntheaStartEventDefaults.js). Each is compared with a modeler without the extension, so the
// tests also notice when bpmn-js renames what the modules remove.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { UNSUPPORTED_PALETTE_ENTRIES } from '../../src/SyntheaPaletteFilter.js';
import { UNSUPPORTED_ENTRIES } from '../../src/SyntheaReplaceMenuFilter.js';

const HEADER_ENTRIES = ['toggle-parallel-mi', 'toggle-sequential-mi', 'toggle-loop'];

let modeler;
let plain;
beforeEach(async () => {
  modeler = await startModeler(DIAGRAM);
  plain = await startModeler(DIAGRAM, { extension: false });
});
afterEach(async () => {
  await modeler.destroy();
  await plain.destroy();
});

/**
 * The entries of the replace menu of an element, header and list, as the menu draws them.
 *
 * @param {object} instance - What `startModeler` returned.
 * @param {string} id - Id of the element.
 * @returns {string[]}
 */
function replaceMenu(instance, id) {
  const popupMenu = instance.get('popupMenu');
  popupMenu.open(instance.element(id), 'bpmn-replace', { x: 10, y: 10 });
  const entries = [...instance.container.querySelectorAll('.djs-popup [data-id]')].map((entry) => entry.getAttribute('data-id'));
  popupMenu.close();
  return entries;
}

const stateTypeOf = (shape) => (shape.businessObject.get('extensionElements')?.get('values') || [])
  .find((value) => value.$instanceOf('synthea:StateTypeConfig'))?.get('stateType');

test('the palette holds what bpmn-js offers, without the entries the converter has nothing for', () => {
  const withExtension = Object.keys(modeler.get('palette').getEntries());
  const withoutExtension = Object.keys(plain.get('palette').getEntries());

  assert.deepEqual(UNSUPPORTED_PALETTE_ENTRIES.filter((id) => !withoutExtension.includes(id)), [],
    'the filter names an entry bpmn-js does not have');
  assert.deepEqual(withExtension, withoutExtension.filter((id) => !UNSUPPORTED_PALETTE_ENTRIES.includes(id)));
  for (const id of ['create.start-event', 'create.task', 'create.exclusive-gateway', 'create.end-event']) {
    assert.ok(withExtension.includes(id), id);
  }
});

test('the replace menu of every element holds what bpmn-js offers, without the removed entries', () => {
  const removed = [...UNSUPPORTED_ENTRIES, ...HEADER_ENTRIES];
  const seen = new Set();

  for (const id of ['Start', 'Task', 'Rule', 'Timer', 'Throw', 'Call', 'Sub', 'Filled', 'Gateway', 'Parallel', 'End', 'Flow']) {
    const withExtension = replaceMenu(modeler, id);
    const withoutExtension = replaceMenu(plain, id);
    assert.deepEqual(withExtension, withoutExtension.filter((entry) => !removed.includes(entry)), id);
    withoutExtension.filter((entry) => removed.includes(entry)).forEach((entry) => seen.add(entry));
  }

  // The comparison means something: bpmn-js does offer these on the elements of the diagram.
  for (const entry of [...HEADER_ENTRIES, 'replace-with-complex-gateway', 'replace-with-event-based-gateway', 'replace-with-user-task',
    'replace-with-message-start', 'replace-with-terminate-end', 'replace-with-signal-intermediate-catch', 'replace-with-transaction']) {
    assert.ok(seen.has(entry), `bpmn-js offers ${entry}`);
  }
});

test('the replace menu keeps what the converter reads', () => {
  assert.deepEqual(replaceMenu(modeler, 'Gateway'), ['replace-with-parallel-gateway', 'replace-with-inclusive-gateway']);
  assert.deepEqual(replaceMenu(modeler, 'Task'), ['replace-with-rule-task', 'replace-with-call-activity',
    'replace-with-collapsed-subprocess', 'replace-with-expanded-subprocess']);
  assert.ok(replaceMenu(modeler, 'Throw').includes('replace-with-timer-intermediate-catch'));
});

test('an intermediate event cannot be attached to a task, which bpmn-js alone allows', () => {
  for (const event of ['Throw', 'Timer']) {
    for (const host of ['Task', 'Call', 'Sub']) {
      const context = (instance) => {
        const target = instance.element(host);
        // on the lower border of the task, where bpmn-js attaches
        return { shapes: [instance.element(event)], shape: instance.element(event), target, position: { x: target.x + target.width / 2, y: target.y + target.height } };
      };
      assert.equal(plain.get('rules').allowed('elements.move', context(plain)), 'attach', `bpmn-js: ${event} on ${host}`);
      assert.equal(modeler.get('rules').allowed('elements.move', context(modeler)), false, `move ${event} onto ${host}`);
      assert.equal(modeler.get('rules').allowed('shape.attach', context(modeler)), false, `attach ${event} to ${host}`);
    }
  }
});

test('a new intermediate event cannot be dropped onto a task either', () => {
  const context = (instance) => {
    const target = instance.element('Task');
    const shape = instance.get('elementFactory').createShape({ type: 'bpmn:IntermediateCatchEvent', eventDefinitionType: 'bpmn:TimerEventDefinition' });
    return { shape, elements: [shape], target, position: { x: target.x + target.width / 2, y: target.y + target.height } };
  };
  assert.equal(plain.get('rules').allowed('shape.attach', context(plain)), 'attach', 'bpmn-js');
  for (const action of ['shape.attach', 'shape.create', 'elements.create']) {
    assert.equal(modeler.get('rules').allowed(action, context(modeler)), false, action);
  }
});

test('the rule leaves the rest alone: an event goes into an expanded sub-process and onto the process, a task moves', () => {
  const rules = modeler.get('rules');
  const filled = modeler.element('Filled');
  const inside = { x: filled.x + 200, y: filled.y + 100 };
  assert.equal(rules.allowed('elements.move', { shapes: [modeler.element('Throw')], target: filled, position: inside }), true);
  assert.equal(rules.allowed('elements.move', { shapes: [modeler.element('Throw')], target: modeler.get('canvas').getRootElement(), position: { x: 50, y: 400 } }), true);
  assert.equal(rules.allowed('elements.move', { shapes: [modeler.element('Task')], target: filled, position: inside }), true);
});

test('a new start event gets stateType="Initial", in the same undo step as the event', async () => {
  const modeling = modeler.get('modeling');
  const commandStack = modeler.get('commandStack');
  const process = modeler.get('canvas').getRootElement();

  const start = modeling.createShape({ type: 'bpmn:StartEvent' }, { x: 50, y: 400 }, process);
  assert.equal(stateTypeOf(start), 'Initial');
  assert.match((await modeler.modeler.saveXML()).xml, new RegExp(`<bpmn:startEvent id="${start.id}">\\s*<bpmn:extensionElements>\\s*<synthea:stateTypeConfig stateType="Initial" />`));

  commandStack.undo();
  assert.equal(modeler.get('elementRegistry').get(start.id), undefined);
  assert.equal(commandStack.canUndo(), false, 'one step');

  // bpmn-js alone stores nothing, and other elements get nothing
  assert.equal(stateTypeOf(plain.get('modeling').createShape({ type: 'bpmn:StartEvent' }, { x: 50, y: 400 }, plain.get('canvas').getRootElement())), undefined);
  assert.equal(modeling.createShape({ type: 'bpmn:EndEvent' }, { x: 150, y: 400 }, process).businessObject.get('extensionElements'), undefined);
  assert.equal(modeling.createShape({ type: 'bpmn:Task' }, { x: 300, y: 400 }, process).businessObject.get('extensionElements'), undefined);
});

test('an element replaced by a start event gets stateType="Initial"; a state type that is there stays', () => {
  const bpmnReplace = modeler.get('bpmnReplace');
  const replaced = bpmnReplace.replaceElement(modeler.element('Throw'), { type: 'bpmn:StartEvent' });
  assert.equal(stateTypeOf(replaced), 'Initial');
  modeler.get('commandStack').undo();
  assert.equal(modeler.element('Throw').type, 'bpmn:IntermediateThrowEvent');
  assert.equal(modeler.element('Throw').businessObject.get('extensionElements'), undefined);

  // the start event of the diagram already says Initial: one entry, not two
  const again = bpmnReplace.replaceElement(modeler.element('Start'), { type: 'bpmn:StartEvent' });
  assert.equal(again.businessObject.get('extensionElements').get('values').length, 1);
  assert.equal(stateTypeOf(again), 'Initial');
});

test('the panel shows the state type of a start event the modeler made', async () => {
  const start = modeler.get('modeling').createShape({ type: 'bpmn:StartEvent' }, { x: 50, y: 400 }, modeler.get('canvas').getRootElement());
  await modeler.select(start.id);
  assert.deepEqual(modeler.sections(), ['synthea-state-type']);
  const select = modeler.entry('synthea-state-type-value').querySelector('select');
  assert.equal(select.value, 'Initial');
  assert.deepEqual([...select.options].map((option) => option.value), ['Initial']);
});
