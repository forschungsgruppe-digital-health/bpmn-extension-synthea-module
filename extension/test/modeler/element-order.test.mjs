// Undoing a deletion gives back the file as it was, with every element at its old place
// (extension/src/SyntheaElementOrder.js). The converter reads the order: the last branch of a
// gateway gets what the others leave, so a branch that came back as the last one would change the
// module although the diagram looks the same.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { convertOne } from '../helpers.mjs';

const PATHWAY = readFileSync(new URL('../../../examples/lung-cancer/bpmn/synthea-lung-cancer.bpmn', import.meta.url), 'utf8');

// A branch of the gateway "has lung cancer?": the flow with `probability_of_lung_cancer`, which is
// not the last one that leaves the gateway.
const BRANCH = 'Flow_00o4kfe';

let modeler;
afterEach(() => modeler.destroy());

// The file without the sizes of the name labels: bpmn-js measures a label again when its element
// comes back, and the modeler of the tests has no text layout (modeler.mjs), so the height differs.
const LABEL_BOUNDS = /(<bpmndi:BPMNLabel>\s*<dc:Bounds [^>]*?) width="[^"]*" height="[^"]*"/g;
const xml = async () => (await modeler.modeler.saveXML({ format: true })).xml.replace(LABEL_BOUNDS, '$1');
const flowElements = (id) => modeler.element(id).businessObject.$parent.get('flowElements').map((element) => element.id);

/**
 * Deletes elements and undoes it, then redoes and undoes it again: the file is the one before.
 *
 * @param {string[]} ids - The elements to delete together.
 * @returns {Promise<void>}
 */
async function deleteAndUndo(ids) {
  const commandStack = modeler.get('commandStack');
  const before = await xml();
  modeler.get('modeling').removeElements(ids.map((id) => modeler.element(id)));
  const deleted = await xml();
  assert.notEqual(deleted, before, `${ids}: nothing was deleted`);

  commandStack.undo();
  assert.equal(await xml(), before, `${ids}: the file after undo`);
  commandStack.redo();
  assert.equal(await xml(), deleted, `${ids}: the file after redo`);
  commandStack.undo();
  assert.equal(await xml(), before, `${ids}: the file after redo and undo`);
}

test('a deleted branch of a gateway comes back at its place, not as the last branch', async () => {
  modeler = await startModeler(PATHWAY);
  const flow = modeler.element(BRANCH).businessObject;
  const gateway = flow.sourceRef;
  const order = flowElements(BRANCH);
  const outgoing = gateway.get('outgoing').map((branch) => branch.id);
  assert.notEqual(order.at(-1), BRANCH, 'the branch is not the last element of the process');
  const converted = async () => (await convertOne((await modeler.modeler.saveXML()).xml)).module.json;
  const module = await converted();

  await deleteAndUndo([BRANCH]);
  assert.deepEqual(await converted(), module, 'the module after undo');
  assert.deepEqual(flowElements(BRANCH), order);
  assert.deepEqual(gateway.get('outgoing').map((branch) => branch.id), outgoing);
});

test('a deleted gateway, a deleted task and several elements together come back at their places', async () => {
  modeler = await startModeler(PATHWAY);
  const flow = modeler.element(BRANCH).businessObject;
  const gateway = flow.sourceRef.id;
  const task = flow.targetRef.id;

  await deleteAndUndo([gateway]);
  await deleteAndUndo([task]);
  await deleteAndUndo([BRANCH, gateway]);
  await deleteAndUndo([gateway, task, flow.targetRef.get('outgoing')[0].targetRef.id]);
});

test('a deleted text annotation and a deleted element of a sub-process come back at their places', async () => {
  modeler = await startModeler(DIAGRAM);
  await deleteAndUndo(['Note']);
  await deleteAndUndo(['Inner']);
  await deleteAndUndo(['Rule', 'Timer', 'Gateway']);
});

test('without the module, bpmn-js puts the branch at the end', async () => {
  modeler = await startModeler(PATHWAY, { extension: false });
  modeler.get('modeling').removeElements([modeler.element(BRANCH)]);
  modeler.get('commandStack').undo();
  assert.equal(flowElements(BRANCH).at(-1), BRANCH, 'bpmn-js keeps the order now: the module may not be needed any more');
});
