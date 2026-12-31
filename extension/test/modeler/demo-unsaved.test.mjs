// The position in the undo history by which the modeler of the demo knows whether a file has unsaved
// changes (demo/src/history.js).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { historyPosition } from '../../../demo/src/history.js';

let modeler;
let commandStack;
beforeEach(async () => {
  modeler = await startModeler(DIAGRAM);
  commandStack = modeler.get('commandStack');
});
afterEach(() => modeler.destroy());

const rename = (name) => modeler.get('modeling').updateProperties(modeler.get('elementRegistry').get('Task'), { name });

test('undoing every change leads back to the opened file, redoing to the saved one', () => {
  const opened = historyPosition(commandStack);
  assert.equal(opened, -1);
  rename('A');
  const saved = historyPosition(commandStack);
  assert.notEqual(saved, opened);
  commandStack.undo();
  assert.equal(historyPosition(commandStack), opened);
  commandStack.redo();
  assert.equal(historyPosition(commandStack), saved);
});

test('save, undo, another change: not the saved file, also after more undo and redo', () => {
  rename('A');
  const saved = historyPosition(commandStack);
  commandStack.undo();
  rename('B');
  assert.notEqual(historyPosition(commandStack), saved, 'the other change has the same index in the history');
  commandStack.undo();
  assert.notEqual(historyPosition(commandStack), saved);
  commandStack.redo();
  assert.notEqual(historyPosition(commandStack), saved);
});
