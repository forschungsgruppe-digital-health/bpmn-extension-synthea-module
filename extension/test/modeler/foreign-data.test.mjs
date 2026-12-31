// The extension data of other tools stays at an element that changes its type or is copied and
// pasted (extension/src/SyntheaForeignDataCopy.js). bpmn-js copies only the elements it has a
// descriptor for, here the `synthea:` ones.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startModeler } from './modeler.mjs';
import synthea from '../../model/synthea.json' with { type: 'json' };

// A task with data of a namespace no descriptor knows, before and after the `synthea:` element:
// attributes, text and children, also nested.
const FOREIGN = [
  '<other:note level="2" author="somebody">',
  '<other:entry lang="en">Hello</other:entry>',
  '<other:part kind="greeting">Hallo</other:part>',
  '<other:remark>plain text</other:remark>'
];
const DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:synthea="${synthea.uri}"
  xmlns:other="https://example.invalid/other"
  id="Definitions" targetNamespace="https://example.invalid/bpmn">
  <bpmn:process id="Process" isExecutable="false">
    <bpmn:task id="Task" name="Task">
      <bpmn:extensionElements>
        ${FOREIGN[0]}${FOREIGN[1]}<other:entry lang="de">${FOREIGN[2]}</other:entry></other:note>
        <synthea:stateTypeConfig stateType="SetAttribute" />
        ${FOREIGN[3]}
      </bpmn:extensionElements>
    </bpmn:task>
    <bpmn:task id="Plain" name="Plain" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram">
    <bpmndi:BPMNPlane id="Plane" bpmnElement="Process">
      <bpmndi:BPMNShape id="Task_di" bpmnElement="Task"><dc:Bounds x="100" y="100" width="100" height="80" /></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Plain_di" bpmnElement="Plain"><dc:Bounds x="300" y="100" width="100" height="80" /></bpmndi:BPMNShape>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

const ANEMIA = readFileSync(new URL('../../../examples/lung-cancer/bpmn/anemia-submodule.bpmn', import.meta.url), 'utf8');

let modeler;
afterEach(() => modeler.destroy());

const xml = async () => (await modeler.modeler.saveXML({ format: true })).xml;
const count = (text, part) => text.split(part).length - 1;

/**
 * The extension elements of a business object as data: the type, the attributes with the text, and
 * the children of an element without a descriptor.
 *
 * @param {object} businessObject
 * @returns {object[]}
 */
const extensionData = (businessObject) => (businessObject.get('extensionElements')?.get('values') || []).map(function data(value) {
  const { $type, $children = [], ...attributes } = value;
  return { $type, attributes: { ...attributes, ...(value.$descriptor.isGeneric ? {} : value.$attrs) }, children: $children.map(data) };
});

/**
 * Pastes the clipboard next to the diagram.
 *
 * @returns {object} The business object of the pasted task.
 */
function paste() {
  const pasted = modeler.get('copyPaste').paste({ element: modeler.get('canvas').getRootElement(), point: { x: 600, y: 400 } });
  const task = pasted.find((element) => element.type === 'bpmn:Task');
  assert.ok(task, 'a task was pasted');
  return task.businessObject;
}

/**
 * Checks a copy of the task: all data of the original, each element once and in the same order.
 *
 * @param {object} copy - The business object of the copy.
 * @param {object[]} original - `extensionData()` of the task.
 * @param {string} what - For the message.
 * @returns {Promise<void>}
 */
async function assertCopied(copy, original, what) {
  assert.deepEqual(extensionData(copy), original, `${what}: the extension elements of the copy`);
  for (const value of copy.get('extensionElements').get('values')) {
    assert.equal(value.$parent, copy.get('extensionElements'), `${what}: the parent of ${value.$type}`);
  }
  const saved = await xml();
  for (const part of FOREIGN) assert.equal(count(saved, part), 2, `${what}: ${part} in the file`);
  assert.equal(count(saved, '<synthea:stateTypeConfig stateType="SetAttribute" />'), 2, `${what}: the synthea: data is copied once`);
}

test('a change of type keeps the data of other extensions', async () => {
  modeler = await startModeler(DIAGRAM);
  const before = extensionData(modeler.element('Task').businessObject);
  assert.equal(before.length, 3);

  const replaced = modeler.get('bpmnReplace').replaceElement(modeler.element('Task'), { type: 'bpmn:UserTask' });
  assert.equal(replaced.businessObject.$type, 'bpmn:UserTask');
  assert.deepEqual(extensionData(replaced.businessObject), before);
  const saved = await xml();
  for (const part of FOREIGN) assert.equal(count(saved, part), 1, `${part} in the file`);
  assert.equal(count(saved, '<synthea:stateTypeConfig'), 1, 'the synthea: data is copied once');

  modeler.get('commandStack').undo();
  assert.deepEqual(extensionData(modeler.element('Task').businessObject), before, 'after undo');
});

test('copy and paste keeps the data of other extensions', async () => {
  modeler = await startModeler(DIAGRAM);
  const before = extensionData(modeler.element('Task').businessObject);

  modeler.get('copyPaste').copy([modeler.element('Task'), modeler.element('Plain')]);
  await assertCopied(paste(), before, 'paste');
  assert.deepEqual(extensionData(modeler.element('Task').businessObject), before, 'the original is unchanged');

  // the clipboard can be pasted again
  assert.deepEqual(extensionData(paste()), before, 'second paste');
});

test('a clipboard that was passed on as JSON keeps the data of other extensions', async () => {
  modeler = await startModeler(DIAGRAM);
  const moddle = modeler.get('moddle');
  const before = extensionData(modeler.element('Task').businessObject);

  modeler.get('copyPaste').copy([modeler.element('Task'), modeler.element('Plain')]);
  // As an application passes the clipboard to another window: every object with a `$type` is
  // created by its type, which is not possible for a type without a descriptor.
  const text = JSON.stringify(modeler.get('clipboard').get());
  assert.doesNotMatch(text, /"\$type":"other:/, 'the clipboard holds no element without a descriptor');
  modeler.get('clipboard').set(JSON.parse(text, (key, value) => {
    if (!value || typeof value !== 'object' || typeof value.$type !== 'string') return value;
    const { $type, ...attributes } = value;
    return moddle.create($type, attributes);
  }));

  await assertCopied(paste(), before, 'paste from JSON');
});

test('a change of type keeps every translation of the anemia submodule', async () => {
  modeler = await startModeler(ANEMIA);
  const translations = count(await xml(), '<i18n:translation');
  assert.ok(translations > 50);

  const replaced = modeler.get('bpmnReplace').replaceElement(modeler.element('Activity_SevereProb'), { type: 'bpmn:Task' });
  assert.equal(replaced.businessObject.$type, 'bpmn:Task');
  assert.equal(count(await xml(), '<i18n:translation'), translations);
});
