// The list "Problems" of the panel (extension/src/properties-panel/problems.js) as the place a
// finding leads to: `propertiesPanel.showEntry` opens its group and puts the focus on it.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { PROBLEMS_ENTRY_ID } from '../../src/SyntheaDiagnostics.js';

let running = [];
afterEach(async () => {
  for (const modeler of running) await modeler.destroy();
  running = [];
});

test('showEntry opens the group "Synthea" and puts the focus on the list "Problems"', async () => {
  const modeler = await startModeler(DIAGRAM);
  running.push(modeler);
  const issues = { Task: [{ rule: 'synthea/probability-sum-valid', category: 'error', message: 'a message without a field' }] };
  modeler.get('eventBus').fire('linting.completed', { issues });
  assert.deepEqual(issues.Task[0].propertiesPanel.entryIds, [PROBLEMS_ENTRY_ID]);

  await modeler.select('Task');
  const list = await waitFor(() => modeler.entry(PROBLEMS_ENTRY_ID), { message: 'the list "Problems"' });
  assert.match(list.textContent, /a message without a field/);

  // close the group, as a user who works in another group has
  const isOpen = () => modeler.group().querySelector('.bio-properties-panel-group-entries').classList.contains('open');
  modeler.group().querySelector('.bio-properties-panel-group-header').click();
  await waitFor(() => !isOpen(), { message: 'the closed group' });
  assert.notEqual(document.activeElement, modeler.entry(PROBLEMS_ENTRY_ID));

  modeler.get('eventBus').fire('propertiesPanel.showEntry', { id: PROBLEMS_ENTRY_ID });
  await waitFor(() => isOpen(), { message: 'the open group' });
  await waitFor(() => document.activeElement === modeler.entry(PROBLEMS_ENTRY_ID), { message: 'the focus on the list' });
});
