// The empty choice of a list says what an empty field means. The converter requires a state type on
// a task and on an event without a timer, and a type on every condition, so the choice asks for one
// there; only a gateway may stay without a state type.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { convertOne } from '../helpers.mjs';
import { DESCRIPTIONS } from '../../src/descriptions.js';

let modeler;
afterEach(() => modeler.destroy());

/**
 * The labels of the empty choices in a section of an element.
 *
 * @param {string} id - Id of the element.
 * @param {string} section - Id of the section, e.g. `synthea-state-type`.
 * @returns {Promise<string[]>}
 */
async function emptyChoices(id, section) {
  await modeler.select(id);
  const opened = await modeler.open(section);
  return [...opened.querySelectorAll('select option')].filter((option) => option.value === '').map((option) => option.textContent);
}

test('a task and an event without a timer ask for a state type, as the converter does', async () => {
  modeler = await startModeler(DIAGRAM);
  for (const id of ['Task', 'Throw']) {
    assert.deepEqual(await emptyChoices(id, 'synthea-state-type'), ['<choose a state type>'], id);
  }
  const { diagnostics } = await convertOne((await modeler.modeler.saveXML()).xml);
  const required = diagnostics.items.filter((item) => item.code === 'STATE_TYPE_REQUIRED');
  assert.deepEqual(required.map((item) => item.elementId ?? item.element).sort(), ['Inner', 'Rule', 'Task', 'Throw']);
  for (const item of required) {
    assert.equal(item.message, 'This element has no state type. Choose one in the field State Type (synthea:stateTypeConfig).');
  }
  assert.match(DESCRIPTIONS['State Type'], /A task and an event without a timer need one/);
});

test('a gateway may stay without a state type, and the choice says what it becomes', async () => {
  modeler = await startModeler(DIAGRAM);
  assert.deepEqual(await emptyChoices('Gateway', 'synthea-state-type'), ['<none — Guard with a guard condition, otherwise Simple>']);
});

test('an element whose state type follows from the BPMN element has no empty choice', async () => {
  modeler = await startModeler(DIAGRAM);
  for (const id of ['Start', 'End', 'Timer', 'Call']) {
    assert.deepEqual(await emptyChoices(id, 'synthea-state-type'), [], id);
  }
});

test('the list of condition types asks for a type: nothing is inferred there', async () => {
  modeler = await startModeler(DIAGRAM);
  assert.deepEqual(await emptyChoices('Flow', 'synthea-condition'), ['<choose a condition type>']);
});
