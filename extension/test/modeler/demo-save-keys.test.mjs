// Ctrl+S and Cmd+S in the modeler of the demo while a name is typed on the canvas (demo/src/save-keys.js).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { saveWhileNaming } from '../../../demo/src/save-keys.js';

let modeler;
let directEditing;
let task;
let saved; // the name of the task at each save
let passed; // the events that reached the page
const capture = (event) => saveWhileNaming(event, directEditing, () => saved.push(task.businessObject.name));
const bubble = (event) => passed.push(event.key);

beforeEach(async () => {
  modeler = await startModeler(DIAGRAM);
  directEditing = modeler.get('directEditing');
  task = modeler.get('elementRegistry').get('Task');
  saved = [];
  passed = [];
  document.addEventListener('keydown', capture, true);
  document.addEventListener('keydown', bubble);
});
afterEach(() => {
  document.removeEventListener('keydown', capture, true);
  document.removeEventListener('keydown', bubble);
  modeler.destroy();
});

const field = () => modeler.get('canvas').getContainer().querySelector('.djs-direct-editing-content');
function type(name) {
  directEditing.activate(task);
  field().innerText = name;
}
function press(target, init) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

for (const [keys, init] of [['Ctrl+S', { key: 's', ctrlKey: true }], ['Cmd+S', { key: 's', metaKey: true }], ['Ctrl+S with Caps Lock', { key: 'S', ctrlKey: true }]]) {
  test(`${keys} while a name is typed: the diagram takes the name, then it is saved`, () => {
    type('New name');
    const event = press(field(), init);
    assert.deepEqual(saved, ['New name']);
    assert.equal(directEditing.isActive(), false, 'the text field is closed');
    assert.equal(event.defaultPrevented, true, 'the browser does not save the page');
  });
}

test('nothing is typed: the event passes on', () => {
  const event = press(document.body, { key: 's', ctrlKey: true });
  assert.deepEqual(saved, []);
  assert.deepEqual(passed, ['s']);
  assert.equal(event.defaultPrevented, false);
});

test('another key while a name is typed: nothing happens', () => {
  type('New name');
  press(field(), { key: 's' });
  press(field(), { key: 'a', ctrlKey: true });
  assert.deepEqual(saved, []);
  assert.equal(directEditing.isActive(), true);
});
