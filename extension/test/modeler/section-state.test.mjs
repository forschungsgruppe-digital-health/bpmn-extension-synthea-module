// Which sections of the group "Synthea" are open (extension/src/properties-panel/section-state.js):
// the panel remembers it per element until the next import, and every modeler for itself.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';

const FIRST = 'synthea-state-type'; // open from the start
const SECOND = 'synthea-encounter-context';

let running = [];
async function start() {
  const modeler = await startModeler(DIAGRAM);
  running.push(modeler);
  return modeler;
}
afterEach(async () => {
  for (const modeler of running) await modeler.destroy();
  running = [];
});

const section = (modeler, id, element) => modeler.entry(`synthea-section-${id}@${element}`);
const isOpen = (modeler, id, element) => section(modeler, id, element).classList.contains('open');

/**
 * Clicks the header of a section and waits until the panel has remembered the change.
 *
 * @param {any} modeler - From `startModeler()`.
 * @param {string} id - Id of the section.
 * @param {string} element - Id of the selected element.
 * @returns {Promise<void>}
 */
async function toggle(modeler, id, element) {
  const before = isOpen(modeler, id, element);
  section(modeler, id, element).querySelector('.bio-properties-panel-collapsible-entry-header').click();
  await waitFor(() => isOpen(modeler, id, element) !== before, { message: `the section ${id} to change` });
  await new Promise((done) => { setTimeout(done, 5); });
}

/**
 * Selects another element and then the element again, so that the panel draws its sections anew.
 *
 * @param {any} modeler - From `startModeler()`.
 * @param {string} element - Id of the element.
 * @returns {Promise<void>}
 */
async function reselect(modeler, element) {
  await modeler.select('End');
  await modeler.select(element);
}

test('a section stays as it was left when the element is selected again', async () => {
  const modeler = await start();
  await modeler.select('Task');
  assert.deepEqual([FIRST, SECOND].map((id) => isOpen(modeler, id, 'Task')), [true, false]);
  await toggle(modeler, FIRST, 'Task');
  await toggle(modeler, SECOND, 'Task');
  await reselect(modeler, 'Task');
  assert.deepEqual([FIRST, SECOND].map((id) => isOpen(modeler, id, 'Task')), [false, true]);
  await modeler.select('Timer');
  assert.deepEqual([FIRST, SECOND].map((id) => isOpen(modeler, id, 'Timer')), [true, false], 'another element has its own sections');
});

test('two modelers on one page: a section closed in the first stays open in the second', async () => {
  const [first, second] = [await start(), await start()];
  await first.select('Task');
  await toggle(first, FIRST, 'Task');
  await second.select('Task');
  assert.equal(isOpen(second, FIRST, 'Task'), true);
  await toggle(second, SECOND, 'Task');
  await reselect(first, 'Task');
  assert.deepEqual([FIRST, SECOND].map((id) => isOpen(first, id, 'Task')), [false, false]);
});

test('two modelers on one page: an import in one leaves the sections of the other alone', async () => {
  const [first, second] = [await start(), await start()];
  for (const modeler of [first, second]) {
    await modeler.select('Task');
    await toggle(modeler, FIRST, 'Task');
  }
  await second.modeler.importXML(DIAGRAM);
  await second.select('Task');
  assert.equal(isOpen(second, FIRST, 'Task'), true, 'a new diagram starts with the first section open');
  await reselect(first, 'Task');
  assert.equal(isOpen(first, FIRST, 'Task'), false);
});

test('a panel attached to another place still remembers its sections', async () => {
  const modeler = await start();
  const other = document.createElement('div');
  document.body.append(other);
  try {
    modeler.get('propertiesPanel').attachTo(other);
    modeler.get('propertiesPanel').attachTo(modeler.panel);
    await modeler.select('Task');
    await toggle(modeler, FIRST, 'Task');
    await reselect(modeler, 'Task');
    assert.equal(isOpen(modeler, FIRST, 'Task'), false);
  } finally {
    other.remove();
  }
});

test('the clicks are read in the panel, not in the whole page, and no longer after diagram.destroy', async (t) => {
  const listeners = [];
  const { addEventListener, removeEventListener } = window.EventTarget.prototype;
  t.mock.method(window.EventTarget.prototype, 'addEventListener', function(type, listener, ...rest) {
    if (type === 'click') listeners.push({ target: this, listener });
    return addEventListener.call(this, type, listener, ...rest);
  });
  t.mock.method(window.EventTarget.prototype, 'removeEventListener', function(type, listener, ...rest) {
    const at = listeners.findIndex((entry) => type === 'click' && entry.target === this && entry.listener === listener);
    if (at >= 0) listeners.splice(at, 1);
    return removeEventListener.call(this, type, listener, ...rest);
  });

  const modeler = await start();
  await modeler.select('Task');
  await reselect(modeler, 'Task');
  const container = modeler.panel.querySelector('.bio-properties-panel-container');
  const on = (target) => listeners.filter((entry) => entry.target === target).length;
  assert.equal(on(document), 0, 'a click listener on the document');
  assert.equal(on(container), 1, 'the click listener of the panel');

  modeler.modeler.destroy();
  assert.equal(on(container), 0, 'the click listener is still there');
});
