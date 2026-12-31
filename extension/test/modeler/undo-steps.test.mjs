// One edit in the group "Synthea" is one undo step, also when the elements that hold the value have to
// be created first (extension/src/properties-panel/edit.js). The first test edits every field the
// panel offers and compares what each text field writes with panel-writes.json; the others are about
// what an edit changes besides the value. If a field is meant to write another attribute, or a field
// is new, rewrite the record with `UPDATE_GOLDEN=1 npm test` and review the diff.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import recordedSections from './panel-order.json' with { type: 'json' };

const writesRecord = new URL('./panel-writes.json', import.meta.url);

// The elements of the diagram that have a field in the group.
const ELEMENTS = ['Start', 'Task', 'Rule', 'Decided', 'Timer', 'Throw', 'Call', 'Sub', 'Filled', 'Gateway', 'End', 'Flow'];

// The sections in which nobody edits the diagram: a switch of the view, and a list to read.
const WITHOUT_EDIT = ['display', 'report-observations'];

let modeler;
let commandStack;
beforeEach(async () => {
  modeler = await startModeler(DIAGRAM);
  commandStack = modeler.get('commandStack');
});
afterEach(() => modeler.destroy());

const xml = async () => (await modeler.modeler.saveXML({ format: true })).xml;
// The panel draws after the change that caused it.
const drawn = () => new Promise((done) => { setTimeout(done, 0); });

/**
 * Undoes until the command stack is back at a position.
 *
 * @param {number} position - `commandStack._stackIdx` before an edit.
 * @returns {number} How often undo was needed.
 */
function undoTo(position) {
  let steps = 0;
  for (; commandStack._stackIdx > position; steps++) commandStack.undo();
  return steps;
}

/**
 * Makes an edit, takes it back and repeats it: undo has to give back exactly the diagram before the
 * edit, and redo exactly the one after it.
 *
 * @param {string} name - What is edited, for the message when this fails.
 * @param {() => Promise<void>} edit
 * @returns {Promise<number>} How many undo steps the edit is.
 */
async function undoSteps(name, edit) {
  const position = commandStack._stackIdx;
  const before = await xml();
  await edit();
  const after = await xml();
  assert.notEqual(after, before, `${name}: the edit changes nothing`);

  const steps = undoTo(position);
  assert.equal(await xml(), before, `${name}: the diagram after undo`);
  for (let step = 0; step < steps; step++) commandStack.redo();
  assert.equal(await xml(), after, `${name}: the diagram after redo`);
  return steps;
}

/**
 * The attributes of the `synthea:` elements of a diagram.
 *
 * @param {string} text - The diagram as XML.
 * @returns {string[]} `type@attribute=value` each.
 */
const attributesOf = (text) => [...text.matchAll(/<synthea:(\w+)([^>]*)>/g)]
  .flatMap(([, type, rest]) => [...rest.matchAll(/(\w+)="([^"]*)"/g)].map(([, name, value]) => `${type}@${name}=${value}`));

const control = (id) => modeler.entry(id).querySelector('input, select, textarea');

const sectionOf = (id) => control(id).closest('[data-entry-id^="synthea-section-"]').getAttribute('data-entry-id')
  .replace(/^synthea-section-synthea-|@.*$/g, '');

/**
 * The fields the group "Synthea" shows for the selected element, also those in a closed section.
 *
 * @returns {string[]} The `data-entry-id` of each.
 */
function fieldsShown() {
  const controls = modeler.group().querySelectorAll('input:enabled, select:enabled, textarea:enabled');
  return [...controls].map((field) => field.closest('[data-entry-id]').getAttribute('data-entry-id'));
}

/**
 * What a user can enter into a field: the other options of a select, the other state of a checkbox, or
 * a text. The text is a number, because a number field stores nothing else.
 *
 * @param {string} id - `data-entry-id` of the field.
 * @returns {(string|boolean)[]}
 */
function valuesFor(id) {
  const field = control(id);
  if (field.type === 'checkbox') return [!field.checked];
  if (field.tagName === 'SELECT') return [...field.options].map((option) => option.value).filter((value) => value !== field.value);
  return ['1'];
}

/**
 * Enters a value and leaves the field, which hands over the text of a text field once more.
 *
 * @param {string} id - `data-entry-id` of the field.
 * @param {any} value - One of `valuesFor(id)`.
 * @returns {Promise<void>}
 */
async function enter(id, value) {
  const field = control(id);
  if (field.type === 'checkbox') field.click();
  else if (field.tagName === 'SELECT') await modeler.choose(id, value);
  else await modeler.type(id, value);
  field.blur();
  await drawn();
}

test('every field: an edit is one undo step, and a text field writes the attribute of panel-writes.json', async () => {
  const steps = new Map(); // by field; the highest number for a field with several values
  const writes = {}; // by text field: what the text "1" adds to the diagram
  const sections = new Set();

  // Each value goes into the diagram as it was before the others. A value can show further fields (a
  // state type, "... as", a condition that combines others); they are edited while it is set.
  async function editFields() {
    await drawn();
    const fields = fieldsShown().filter((id) => !steps.has(id) && valuesFor(id).length);
    for (const id of fields) steps.set(id, 0);

    for (const id of fields) {
      sections.add(sectionOf(id));
      for (const value of valuesFor(id)) {
        const position = commandStack._stackIdx;
        const before = attributesOf(await xml());
        steps.set(id, Math.max(steps.get(id), await undoSteps(`${id} = ${value}`, () => enter(id, value))));
        if (value === '1') {
          const written = attributesOf(await xml()).filter((attribute) => !before.includes(attribute));
          // the fields of a sub-condition are the same at every position
          writes[id.replace(/nested-\d/, 'nested')] = written.join(' ');
        }
        await editFields();
        undoTo(position);
        await drawn();
      }
    }
  }

  for (const element of ELEMENTS) {
    await modeler.select(element);
    await editFields();
  }

  const others = [...steps].filter(([, count]) => count !== 1).map(([id, count]) => `${id}: ${count}`);
  assert.deepEqual(others, [], 'the fields with another number of undo steps');

  const expected = Object.values(recordedSections).flatMap((byStateType) => Object.values(byStateType).join(' ').split(' '));
  assert.deepEqual(
    [...sections].sort(),
    [...new Set(expected)].filter((section) => section && !WITHOUT_EDIT.includes(section)).sort(),
    'the sections of panel-order.json, each with a field that was edited'
  );

  if (process.env.UPDATE_GOLDEN) writeFileSync(writesRecord, `${JSON.stringify(writes, null, 2)}\n`);
  assert.deepEqual(writes, JSON.parse(readFileSync(writesRecord, 'utf8')), 'what each text field writes (panel-writes.json)');
});

test('the lint and the converter hear of an edit once, when the value is there', async () => {
  await modeler.select('Flow');
  const heard = [];
  modeler.get('eventBus').on('commandStack.changed', () => {
    heard.push(modeler.extension('Flow', 'synthea:ProbabilityConfig')?.get('probability'));
  });
  await modeler.type('synthea-probability-value', '0.25');
  assert.deepEqual(heard, [0.25]);
});

test('a number written in another way changes nothing and is no undo step', async () => {
  await modeler.select('Flow');
  await modeler.choose('synthea-condition-type', 'Age');
  for (const [id, number, sameNumber] of [
    ['synthea-probability-value', '0.5', '0.50'],
    ['synthea-condition-quantity', '65', '065']
  ]) {
    const position = commandStack._stackIdx;
    await enter(id, number);
    await enter(id, sameNumber);
    assert.equal(undoTo(position), 1, id);
    await drawn();
  }
});

test('after an undo, the next edit creates the elements again', async () => {
  const flow = await modeler.select('Flow');
  await modeler.type('synthea-probability-value', '0.25');
  commandStack.undo();
  assert.equal(flow.businessObject.get('extensionElements'), undefined, 'no empty element is left');
  await drawn();

  assert.equal(await undoSteps('the next edit', () => modeler.type('synthea-probability-value', '0.5')), 1);
  assert.deepEqual(flow.businessObject.get('extensionElements').get('values').map((value) => value.get('probability')), [0.5]);
});

test('a value in the second sub-condition creates the empty first one in the same step', async () => {
  await modeler.select('Flow');
  await modeler.choose('synthea-condition-type', 'And');
  assert.equal(await undoSteps('the type', () => modeler.choose('synthea-condition-nested-1-type', 'Age')), 1);

  const condition = modeler.extension('Flow', 'synthea:ConditionConfig').get('condition');
  assert.deepEqual(condition.get('conditions').map((child) => child.get('conditionType')), [undefined, 'Age']);
  assert.ok(condition.get('conditions').every((child) => child.$parent === condition));
});

test('a choice that clears the code of the state is one step, and undo brings the code back', async () => {
  await modeler.select('Task');
  await modeler.choose('synthea-state-type-value', 'ConditionEnd');
  await modeler.type('synthea-code-value', '254637007');
  assert.equal(await undoSteps('the choice', () => modeler.choose('synthea-referenced-by-attribute-mode', 'ATTRIBUTE')), 1);

  assert.ok(modeler.extension('Task', 'synthea:ReferencedByAttributeConfig'));
  assert.equal(modeler.extension('Task', 'synthea:StateTypeConfig').get('code'), undefined);
});

test('a new element gets its defaults in the same step', async () => {
  const { makeTextEntry } = await import('../../src/properties-panel/entries/text.js');
  const component = makeTextEntry('synthea:PrescriptionConfig', 'refills', 'Refills', { parse: parseInt, defaults: { asNeeded: true } });
  modeler.get('propertiesPanel').registerProvider({
    getGroups: (element) => (groups) => [...groups, { id: 'test', label: 'Test', entries: [{ id: 'test-refills', element, component }] }]
  });
  await modeler.select('Task');
  assert.equal(await undoSteps('the first value', () => modeler.type('test-refills', '3')), 1);

  const config = modeler.extension('Task', 'synthea:PrescriptionConfig');
  assert.deepEqual([config.get('refills'), config.get('asNeeded')], [3, true]);
});

test('an edit leaves the label of a flow where it is', async () => {
  const bounds = '<dc:Bounds x="10" y="20" width="77" height="33" />';
  await modeler.modeler.importXML(DIAGRAM
    .replace('<bpmn:sequenceFlow id="Flow"', '<bpmn:sequenceFlow id="Flow" name="high risk"')
    .replace('</bpmndi:BPMNEdge>', `<bpmndi:BPMNLabel>${bounds}</bpmndi:BPMNLabel></bpmndi:BPMNEdge>`));
  await modeler.select('Flow');
  assert.equal(await undoSteps('the first value', () => modeler.type('synthea-probability-value', '0.25')), 1);
  assert.ok((await xml()).includes(bounds));
});
