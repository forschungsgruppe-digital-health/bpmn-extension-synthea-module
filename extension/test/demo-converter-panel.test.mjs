// The converter result in the modeler of the demo: the labels of the graph and what it escapes
// (demo/src/gmf-graph.js), the line that counts states and messages, and the focus while the result
// is open (demo/src/converter-panel.js, in the page demo/modeler/index.html with jsdom as the DOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { initConverterPanel, summaryOf } from '../../demo/src/converter-panel.js';
import { renderGraph, transitionsOf } from '../../demo/src/gmf-graph.js';
import { NEW_DIAGRAM_XML } from '../../demo/src/new-diagram.js';

const labels = (...conditions) => transitionsOf({
  conditional_transition: conditions.map((condition) => ({ condition, transition: 'Next' }))
}).map(({ label }) => label);

test('graph: a branch by gender, race or socioeconomic status shows the value, also inside And, Or and Not', () => {
  const female = { condition_type: 'Gender', gender: 'F' };
  const old = { condition_type: 'Age', operator: '>=', quantity: 65, unit: 'years' };
  assert.deepEqual(labels(
    female,
    { condition_type: 'Gender', gender: 'M' },
    { condition_type: 'Race', race: 'White' },
    { condition_type: 'Socioeconomic Status', category: 'High' },
    { condition_type: 'And', conditions: [female, old] },
    { condition_type: 'Not', condition: female }
  ), ['Gender F', 'Gender M', 'Race White', 'Socioeconomic Status High', '(Gender F and Age >= 65)', 'not Gender F']);
});

test('graph: the other labels stay as they are', () => {
  assert.deepEqual(labels(
    { condition_type: 'Attribute', attribute: 'smoker', operator: '==', value: true },
    { condition_type: 'Attribute', attribute: 'stage', operator: 'is nil' },
    { condition_type: 'Observation', codes: [{ system: 'LOINC', code: '1', display: 'Hematocrit' }], operator: '<=', value: 28 },
    { condition_type: 'True' },
    undefined
  ), ['smoker == true', 'stage is nil', 'Hematocrit <= 28', 'True', 'else']);
});

test('summary: singular and plural', () => {
  const messages = (...levels) => levels.map((level) => ({ level }));
  assert.equal(summaryOf({ A: {}, B: {} }, messages('warning', 'note')), '2 states · 0 errors · 1 warning · 1 note');
  assert.equal(summaryOf({ A: {} }, messages('error', 'warning', 'warning', 'note', 'note')), '1 state · 1 error · 2 warnings · 2 notes');
});

test('graph: a state name, a state type and a label from an opened file are text, never markup', () => {
  const { svg } = renderGraph({ states: {
    'A <img src=x>': { type: 'Simple"><script>', conditional_transition: [
      { condition: { condition_type: 'Attribute', attribute: '<b>&"', operator: '==', value: 1 }, transition: 'End' }
    ] },
    End: { type: 'Terminal' }
  } });
  assert.doesNotMatch(svg, /<img|<script|<b>/);
  assert.match(svg, /A &lt;img src=x&gt;/);
  const { document } = new JSDOM(svg).window;
  assert.equal(document.querySelector('img, script, b'), null);
  assert.ok([...document.querySelectorAll('text')].some((text) => text.textContent === 'A <img src=x>'));
});

test('the result takes the focus and keeps it away from the page behind it; closing gives it back', async () => {
  const { window } = new JSDOM(readFileSync(new URL('../../demo/modeler/index.html', import.meta.url), 'utf8'));
  const { document } = window;
  globalThis.document = document;
  const $ = (selector) => document.querySelector(selector);
  const [panel, main, convert] = [$('#converter-panel'), $('main'), $('#convert')];
  const file = { file: 'new-diagram.bpmn', xml: NEW_DIAGRAM_XML };
  let converted;
  const done = () => new Promise((resolve) => { converted = resolve; });
  const { show } = initConverterPanel({ getXml: async () => file.xml, getCurrent: () => file, getFiles: () => [file], onResult: () => converted() });
  const press = (key) => document.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true }));

  assert.equal(panel.getAttribute('role'), 'dialog');
  for (const id of ['converter-panel', 'cp-module', 'cp-zoom-out', 'cp-zoom-in']) assert.ok($(`#${id}`).getAttribute('aria-label'), `#${id} has a name`);

  convert.disabled = false;
  convert.focus();
  let result = done();
  convert.click();
  await result;
  await new Promise((resolve) => { setTimeout(resolve); });
  assert.equal(panel.hidden, false);
  assert.ok(main.hasAttribute('inert'), 'the diagram, the lists and the properties panel take no focus');
  assert.equal(document.activeElement, panel);

  $('#cp-module').focus();
  await show('messages'); // the status in the toolbar converts again while the result is open
  $('#cp-close').click();
  assert.equal(panel.hidden, true);
  assert.equal(main.hasAttribute('inert'), false);
  assert.equal(document.activeElement, convert, 'not the control of the result that had the focus last');

  result = done();
  convert.click();
  await result;
  await new Promise((resolve) => { setTimeout(resolve); });
  assert.equal(document.activeElement, panel);
  press('Escape');
  assert.equal(panel.hidden, true);
  assert.equal(main.hasAttribute('inert'), false);
  assert.equal(document.activeElement, convert);
});
