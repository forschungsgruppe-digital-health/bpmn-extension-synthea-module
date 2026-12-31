// What the extension shows on the canvas and above the sections of the panel, in a real modeler: the
// list "Problems" (SyntheaDiagnostics.js, properties-panel/problems.js), the badges of the converter
// (SyntheaConverterFeedback.js, a module of its own that this file loads), the switch "Show text
// annotations" (SyntheaAnnotationVisibility.js, groups/display.js) and the line breaks after
// underscores (SyntheaLabelBreaks.js). The tests of the single services beside this folder use
// stand-ins for the canvas, the overlays, the panel and the event bus.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import ConverterFeedback from '../../src/converter-feedback.js';

const LONG_NAME = 'probability_of_lung_cancer_in_a_long_name';
const HAIR_SPACE = '\u200a';

// The shared diagram with a long name, an end event whose name stands in a label beside the shape,
// and a line from the text annotation to a task.
const CANVAS_DIAGRAM = DIAGRAM
  .replace('<bpmn:task id="Task" name="Task" />', `<bpmn:task id="Task" name="${LONG_NAME}" />`)
  .replace('<bpmn:endEvent id="End" />', '<bpmn:endEvent id="End" name="Done" />')
  .replace('<bpmn:textAnnotation', '<bpmn:association id="Line" sourceRef="Note" targetRef="Task" />\n    <bpmn:textAnnotation')
  .replace('<bpmndi:BPMNEdge id="Flow_di"',
    '<bpmndi:BPMNEdge id="Line_di" bpmnElement="Line"><di:waypoint x="900" y="110" /><di:waypoint x="200" y="140" /></bpmndi:BPMNEdge>\n'
    + '      <bpmndi:BPMNEdge id="Flow_di"');

let m;
let feedback;
beforeEach(async () => {
  m = await startModeler(CANVAS_DIAGRAM, { modules: [ConverterFeedback] });
  feedback = m.get('syntheaConverterFeedback');
});
afterEach(() => m.destroy());

// The panel and the canvas draw after the event that caused it.
const soon = (check) => waitFor(() => { check(); return true; });

const texts = (root, selector) => [...(root?.querySelectorAll(selector) ?? [])].map((found) => found.textContent);
const problems = () => texts(m.panel, '.synthea-problems .bio-properties-panel-diagnostic-message');
const underField = (id) => texts(m.entry(id), '.bio-properties-panel-diagnostic-message');
const graphics = (id) => m.get('elementRegistry').getGraphics(id);

/**
 * The badges of the converter on the canvas.
 *
 * @returns {string[]} `<element id>: <text of the badge>` each.
 */
function badges() {
  return [...m.container.querySelectorAll('.synthea-issue-badge')]
    .map((badge) => `${badge.closest('[data-container-id]').getAttribute('data-container-id')}: ${badge.textContent}`);
}

const message = (level, code, text, where) => ({ level, code, message: text, ...where });

test('a lint message is listed under "Problems" of its element only', async () => {
  await m.select('Task');
  m.get('eventBus').fire('linting.completed', { issues: {
    Task: [{ rule: 'synthea/unique-element-names', category: 'warn', message: 'Two elements have this name.' }] } });
  await soon(() => assert.deepEqual(problems(), ['Lint: Two elements have this name.']));
  await m.select('Rule');
  await soon(() => assert.deepEqual(problems(), []));
});

test('a converter message stands under its field and in the list, until the next edit', async () => {
  await m.select('Rule');
  feedback.show([message('error', 'STATE_TYPE_REQUIRED', 'No state type.', { elementId: 'Rule' })]);
  await soon(() => assert.deepEqual(problems(), ['Converter: No state type.']));
  assert.deepEqual(underField('synthea-state-type-value'), ['No state type.']);
  assert.deepEqual(badges(), ['Rule: C 1']);

  await m.choose('synthea-state-type-value', 'Simple');
  await soon(() => assert.deepEqual(problems(), []));
  assert.deepEqual(underField('synthea-state-type-value'), []);
  assert.deepEqual(badges(), []);
  assert.ok(!graphics('Rule').classList.contains('synthea-converter-error'));
});

test('a second conversion replaces the badges and leaves the overlays of others', async () => {
  const other = document.createElement('div');
  m.get('overlays').add('Task', 'of-another-module', { position: { top: 0, left: 0 }, html: other });

  feedback.show([
    message('error', 'STATE_TYPE_REQUIRED', 'No state type.', { elementId: 'Task' }),
    message('warning', 'VALUE_IMPLAUSIBLE', 'A long delay.', { elementId: 'Task' })
  ]);
  assert.deepEqual(badges(), ['Task: C 2']);
  assert.ok(graphics('Task').classList.contains('synthea-converter-error'));

  assert.deepEqual(feedback.show([message('warning', 'VALUE_IMPLAUSIBLE', 'A long delay.', { elementId: 'Rule' })]), { errors: 0, warnings: 1 });
  assert.deepEqual(badges(), ['Rule: C 1']);
  assert.ok(!graphics('Task').classList.contains('synthea-converter-error'));
  assert.ok(graphics('Rule').classList.contains('synthea-converter-warning'));
  assert.equal(m.get('overlays').get({ type: 'of-another-module' }).length, 1);
  assert.ok(m.container.contains(other));
  // bpmn-js puts its own overlay on a collapsed sub-process
  assert.equal(m.container.querySelectorAll('.djs-overlay-drilldown').length, 1);
});

test('a message that names a state finds the event whose name stands in a label beside it', async () => {
  assert.equal(m.element('End_label').type, 'label');
  feedback.show([message('warning', 'VALUE_IMPLAUSIBLE', 'A long delay.', { element: 'Done' })]);
  assert.deepEqual(badges(), ['End: C 1']);
  // The list is not read here: bpmn-js draws a line from a selected element to its label, and jsdom
  // has no geometry for that.
  assert.deepEqual(m.get('syntheaDiagnostics').messagesFor('End').map((found) => found.message), ['A long delay.']);
});

test('the switch "Show text annotations" hides an annotation and its line, and shows them again', async () => {
  // nothing is selected: the panel shows the process
  const box = () => waitFor(() => m.entry('synthea-display-annotations')?.querySelector('input[type="checkbox"]'));
  const shown = () => ['Note', 'Line', 'Task'].map((id) => getComputedStyle(graphics(id)).display);
  assert.equal((await box()).checked, true);
  assert.deepEqual(shown(), ['block', 'block', 'block']);

  (await box()).click();
  await soon(() => assert.deepEqual(shown(), ['none', 'none', 'block']));
  await soon(() => assert.equal(m.entry('synthea-display-annotations').querySelector('input').checked, false));

  (await box()).click();
  await soon(() => assert.deepEqual(shown(), ['block', 'block', 'block']));
  await soon(() => assert.equal(m.entry('synthea-display-annotations').querySelector('input').checked, true));
  assert.ok((await m.modeler.saveXML()).xml.includes('<bpmn:textAnnotation id="Note">'));
});

test('a long name is drawn with a break after each underscore, and the model keeps the name', async () => {
  const lines = texts(graphics('Task'), 'tspan');
  assert.ok(lines.length > 1, 'the name is drawn in several lines');
  assert.ok(lines.every((line) => line.trimEnd().endsWith('_') || line === lines.at(-1)), `each line ends after an underscore: ${JSON.stringify(lines)}`);
  assert.equal(lines.join(''), LONG_NAME.replaceAll('_', `_${HAIR_SPACE}`));

  assert.equal(m.element('Task').businessObject.name, LONG_NAME);
  assert.ok((await m.modeler.saveXML()).xml.includes(`name="${LONG_NAME}"`));
});

test('an element without sections of its own shows its problems', async () => {
  await m.select('Parallel');
  assert.equal(m.group(), null, 'no group "Synthea" without a problem');

  await m.select('Task');
  m.get('eventBus').fire('linting.completed', { issues: {
    Parallel: [{ rule: 'synthea/no-parallel-gateway', category: 'error', message: 'A parallel gateway cannot be converted.' }] } });
  await m.select('Parallel');
  await soon(() => assert.deepEqual(problems(), ['Lint: A parallel gateway cannot be converted.']));
  assert.deepEqual(m.sections(), []);
});
