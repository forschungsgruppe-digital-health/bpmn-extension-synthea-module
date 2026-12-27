// The modeling modules of the extension in a real modeler: the palette filter
// (SyntheaPaletteFilter.js), the replace menu filter (SyntheaReplaceMenuFilter.js), the rule against
// boundary events (SyntheaNoBoundaryRules.js), the state type of a replaced element
// (SyntheaReplaceStateType.js) and the `Initial` default of a start event (SyntheaStartEventDefaults.js). Each is compared with a modeler without the extension, so the
// tests also notice when bpmn-js renames what the modules remove.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { UNSUPPORTED_PALETTE_ENTRIES } from '../../src/SyntheaPaletteFilter.js';
import { UNSUPPORTED_ENTRIES } from '../../src/SyntheaReplaceMenuFilter.js';

// bpmn-js is loaded by modeler.mjs (see there); this is the list its replace menu is built from.
const replaceOptions = await import('bpmn-js/lib/features/replace/ReplaceOptions.js');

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

test('the replace menu of a boundary event holds none of the boundary variants', () => {
  // The converter rejects boundary events, and the rule above keeps the modeler from making one; a
  // diagram that was imported can still hold some. `modeling` attaches them here, past the rules.
  const attach = (instance, id, host, attrs) => {
    const target = instance.element(host);
    const shape = instance.get('elementFactory').createShape({ type: 'bpmn:BoundaryEvent', id, ...attrs });
    instance.get('modeling').createShape(shape, { x: target.x + target.width / 2, y: target.y + target.height }, target, { attach: true });
    assert.equal(instance.element(id).host, target, `${id} is attached`);
  };
  const boundary = UNSUPPORTED_ENTRIES.filter((entry) => entry.endsWith('-boundary'));
  const seen = new Set();

  for (const instance of [modeler, plain]) {
    attach(instance, 'OnTimer', 'Task', { eventDefinitionType: 'bpmn:TimerEventDefinition' });
    attach(instance, 'OnMessage', 'Task', { eventDefinitionType: 'bpmn:MessageEventDefinition' });
    // the cancel boundary event is offered on a transaction only
    instance.get('bpmnReplace').replaceElement(instance.element('Filled'), { type: 'bpmn:Transaction', isExpanded: true });
    attach(instance, 'OnTransaction', 'Filled', { eventDefinitionType: 'bpmn:TimerEventDefinition' });
  }
  for (const id of ['OnTimer', 'OnMessage', 'OnTransaction']) {
    const withExtension = replaceMenu(modeler, id);
    const withoutExtension = replaceMenu(plain, id);
    assert.deepEqual(withExtension, withoutExtension.filter((entry) => !UNSUPPORTED_ENTRIES.includes(entry)), id);
    assert.deepEqual(withExtension.filter((entry) => entry.startsWith('replace-with-')), [], `${id}: nothing to replace it with`);
    withoutExtension.forEach((entry) => seen.add(entry));
  }

  assert.deepEqual(boundary.filter((entry) => !seen.has(entry)), [], 'bpmn-js offers every boundary entry the filter names');
});

test('every entry the replace menu filter names is one bpmn-js has', () => {
  // The lists bpmn-js builds the menu from, and the two entries it builds on its own for a flow.
  const known = new Set(['replace-with-default-flow', 'replace-with-conditional-flow']);
  for (const list of Object.values(replaceOptions)) {
    if (Array.isArray(list)) list.forEach((option) => known.add(option.actionName));
  }
  assert.ok(known.has('replace-with-user-task') && known.has('replace-with-timer-boundary'), 'the lists are read');
  assert.deepEqual(UNSUPPORTED_ENTRIES.filter((entry) => !known.has(entry)), [],
    'the filter names an entry bpmn-js does not have');
  assert.equal(new Set(UNSUPPORTED_ENTRIES).size, UNSUPPORTED_ENTRIES.length, 'no entry twice');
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

test('an intermediate event cannot be attached to the border of an expanded sub-process either', () => {
  // on the lower border, where bpmn-js attaches; inside, the event is content (the next test)
  const onBorder = (instance) => {
    const target = instance.element('Filled');
    return { target, position: { x: target.x + target.width / 2, y: target.y + target.height } };
  };
  for (const event of ['Throw', 'Timer']) {
    const context = (instance) => ({ shapes: [instance.element(event)], shape: instance.element(event), ...onBorder(instance) });
    assert.equal(plain.get('rules').allowed('elements.move', context(plain)), 'attach', `bpmn-js: ${event}`);
    assert.equal(modeler.get('rules').allowed('elements.move', context(modeler)), false, `move ${event}`);
    assert.equal(modeler.get('rules').allowed('shape.attach', context(modeler)), false, `attach ${event}`);
  }

  const created = (instance) => {
    const shape = instance.get('elementFactory').createShape({ type: 'bpmn:IntermediateCatchEvent', eventDefinitionType: 'bpmn:TimerEventDefinition' });
    return { shape, elements: [shape], ...onBorder(instance) };
  };
  assert.equal(plain.get('rules').allowed('shape.attach', created(plain)), 'attach', 'bpmn-js');
  // refused for all three: when attaching is not allowed, the modeler asks whether it may create instead
  for (const action of ['shape.attach', 'shape.create', 'elements.create']) {
    assert.equal(modeler.get('rules').allowed(action, created(modeler)), false, action);
  }
});

test('the rule leaves the rest alone: an event goes into an expanded sub-process and onto the process, a task moves', () => {
  const rules = modeler.get('rules');
  const filled = modeler.element('Filled');
  const inside = { x: filled.x + 200, y: filled.y + 100 };
  assert.equal(rules.allowed('elements.move', { shapes: [modeler.element('Throw')], target: filled, position: inside }), true);
  assert.equal(rules.allowed('elements.move', { shapes: [modeler.element('Throw')], target: modeler.get('canvas').getRootElement(), position: { x: 50, y: 400 } }), true);
  assert.equal(rules.allowed('elements.move', { shapes: [modeler.element('Task')], target: filled, position: inside }), true);
  const timer = modeler.get('elementFactory').createShape({ type: 'bpmn:IntermediateCatchEvent', eventDefinitionType: 'bpmn:TimerEventDefinition' });
  assert.equal(rules.allowed('shape.create', { shape: timer, target: filled, position: inside }), true);
  // only an event is kept off the border
  const border = { x: filled.x + filled.width / 2, y: filled.y + filled.height };
  assert.equal(rules.allowed('elements.move', { shapes: [modeler.element('Task')], target: filled, position: border }), true);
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

/**
 * A modeler with `synthea:` data on some elements of the diagram.
 *
 * @param {Record<string, string>} extensions - Content of `bpmn:extensionElements` by the tag of the element.
 * @returns {Promise<object>} What `startModeler` returned.
 */
function startWith(extensions) {
  let diagram = DIAGRAM;
  for (const [tag, content] of Object.entries(extensions)) {
    assert.ok(diagram.includes(`<${tag} />`), tag);
    diagram = diagram.replace(`<${tag} />`, `<${tag}><bpmn:extensionElements>${content}</bpmn:extensionElements></${tag.split(' ')[0]}>`);
  }
  return startModeler(diagram);
}

const THROW = 'bpmn:intermediateThrowEvent id="Throw"';
const TASK = 'bpmn:task id="Task" name="Task"';
const GATEWAY = 'bpmn:exclusiveGateway id="Gateway"';
const stored = (shape) => (shape.businessObject.get('extensionElements')?.get('values') || []).map((value) => value.$type.replace('synthea:', ''));

test('a state type the new element cannot have goes when an element is replaced, with what only it reads', async () => {
  const cases = [
    // [diagram, element, new element, what is left, the state type that is left]
    [{ [THROW]: '<synthea:stateTypeConfig stateType="Delay" /><synthea:delayConfig delayShape="EXACT" delayValue="5" delayUnit="days" />' },
      'Throw', { type: 'bpmn:StartEvent' }, ['StateTypeConfig'], 'Initial'],
    // a start event cannot be part of an encounter, also when no state type came along
    [{ [THROW]: '<synthea:encounterContext encounterId="visit" />' }, 'Throw', { type: 'bpmn:StartEvent' }, ['StateTypeConfig'], 'Initial'],
    [{}, 'Start', { type: 'bpmn:EndEvent' }, [], undefined],
    // an intermediate event takes any state type, but Initial belongs to the start event it was
    [{}, 'Start', { type: 'bpmn:IntermediateThrowEvent' }, [], undefined],
    [{ [TASK]: '<synthea:stateTypeConfig stateType="ConditionOnset" codeSystem="http://snomed.info/sct" code="254637007" codeDisplay="NSCLC" />'
      + '<synthea:assignToAttributeConfig attribute="diagnosis" /><synthea:encounterReference targetEncounter="Visit" /><synthea:encounterContext encounterId="visit" />' },
    'Task', { type: 'bpmn:CallActivity' }, ['EncounterContext'], undefined],
    [{ [THROW]: '<synthea:stateTypeConfig stateType="Symptom" /><synthea:symptomConfig symptom="Cough" /><synthea:valueConfig valueShape="EXACT" value="5" /><synthea:encounterContext encounterId="visit" />' },
      'Throw', { type: 'bpmn:EndEvent' }, ['EncounterContext'], undefined]
  ];
  for (const [extensions, id, target, left, stateType] of cases) {
    const instance = await startWith(extensions);
    const what = `${id} -> ${target.type}`;
    // the extension elements only: bpmn-js itself moves an element that undo brings back, and writes its flows
    const data = async () => (await instance.modeler.saveXML()).xml.match(new RegExp(`<bpmn:\\w+ id="${id}"[^>]*>(<bpmn:extensionElements>.*?</bpmn:extensionElements>)`, 's'))[1];
    const before = await data();
    const replaced = instance.get('bpmnReplace').replaceElement(instance.element(id), target);
    assert.deepEqual(stored(replaced), left, what);
    assert.equal(stateTypeOf(replaced), stateType, what);
    if (!left.length) assert.equal(replaced.businessObject.get('extensionElements'), undefined, `${what}: no empty element is left`);

    instance.get('commandStack').undo();
    assert.equal(instance.get('commandStack').canUndo(), false, `${what}: one step`);
    assert.equal(await data(), before, what);
    await instance.destroy();
  }
});

test('the listeners of the extension keep no other listener from running', () => {
  const heard = [];
  for (const command of ['shape.create', 'shape.replace']) {
    modeler.get('eventBus').on(`commandStack.${command}.postExecuted`, 1, () => { heard.push(command); });
  }
  modeler.get('modeling').createShape({ type: 'bpmn:Task' }, { x: 300, y: 400 }, modeler.get('canvas').getRootElement());
  assert.deepEqual(heard, ['shape.create']);
  modeler.get('bpmnReplace').replaceElement(modeler.element('Start'), { type: 'bpmn:EndEvent' });
  assert.deepEqual(heard, ['shape.create', 'shape.create', 'shape.replace']);
});

test('the panel offers a replaced element only the state types it can have', async () => {
  const options = () => [...modeler.entry('synthea-state-type-value').querySelector('select').options].map((option) => option.value);
  const end = modeler.get('bpmnReplace').replaceElement(modeler.element('Start'), { type: 'bpmn:EndEvent' });
  await modeler.select(end.id);
  assert.deepEqual(options(), ['Terminal', 'Death']);
});

test('a state type the new element can have stays when an element is replaced, with all its data', async () => {
  const onset = '<synthea:stateTypeConfig stateType="ConditionOnset" codeSystem="http://snomed.info/sct" code="254637007" codeDisplay="NSCLC" /><synthea:assignToAttributeConfig attribute="diagnosis" />';
  const guard = '<synthea:stateTypeConfig stateType="Guard" /><synthea:guardConfig><synthea:allow conditionType="Age" quantity="65" /></synthea:guardConfig>';
  const instance = await startWith({
    [TASK]: onset,
    [THROW]: '<synthea:stateTypeConfig stateType="Delay" /><synthea:delayConfig delayShape="EXACT" delayValue="5" delayUnit="days" />',
    [GATEWAY]: guard,
    'bpmn:endEvent id="End"': '<synthea:stateTypeConfig stateType="Death" /><synthea:valueConfig valueShape="EXACT" value="2" unit="years" />'
  });
  const replace = (id, target) => instance.get('bpmnReplace').replaceElement(instance.element(id), target);

  const task = replace('Task', { type: 'bpmn:BusinessRuleTask' });
  assert.deepEqual([stateTypeOf(task), stored(task)], ['ConditionOnset', ['StateTypeConfig', 'AssignToAttributeConfig']]);
  const timer = replace('Throw', { type: 'bpmn:IntermediateCatchEvent', eventDefinitionType: 'bpmn:TimerEventDefinition' });
  assert.deepEqual([stateTypeOf(timer), stored(timer)], ['Delay', ['StateTypeConfig', 'DelayConfig']]);
  const death = replace('End', { type: 'bpmn:IntermediateThrowEvent' });
  assert.deepEqual([stateTypeOf(death), stored(death)], ['Death', ['StateTypeConfig', 'ValueConfig']]);

  // nothing is read on a parallel gateway; made exclusive again it is the guard it was
  const parallel = replace('Gateway', { type: 'bpmn:ParallelGateway' });
  assert.deepEqual(stored(parallel), ['StateTypeConfig', 'GuardConfig']);
  const exclusive = instance.get('bpmnReplace').replaceElement(parallel, { type: 'bpmn:ExclusiveGateway' });
  assert.deepEqual([stateTypeOf(exclusive), stored(exclusive)], ['Guard', ['StateTypeConfig', 'GuardConfig']]);
  await instance.destroy();
});

test('the panel shows the state type of a start event the modeler made', async () => {
  const start = modeler.get('modeling').createShape({ type: 'bpmn:StartEvent' }, { x: 50, y: 400 }, modeler.get('canvas').getRootElement());
  await modeler.select(start.id);
  assert.deepEqual(modeler.sections(), ['synthea-state-type']);
  const select = modeler.entry('synthea-state-type-value').querySelector('select');
  assert.equal(select.value, 'Initial');
  assert.deepEqual([...select.options].map((option) => option.value), ['Initial']);
});
