// The converter result in the modeler of the demo: the labels of the graph (demo/src/gmf-graph.js) and
// the line that counts states and messages (demo/src/converter-panel.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summaryOf } from '../../demo/src/converter-panel.js';
import { transitionsOf } from '../../demo/src/gmf-graph.js';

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
