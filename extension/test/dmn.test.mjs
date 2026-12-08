// Business rule tasks with a DMN decision table (extension/src/converter/dmn.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { convert, checkDefinitions } from '../src/converter/convert.mjs';
import { parseBpmn } from '../src/converter/parse.mjs';
import { wrap, start, end, flow } from './helpers.mjs';

const read = (path) => ({ path, xml: readFileSync(path, 'utf8') });
const PATHWAY = [
  read('examples/lung-cancer/lung-cancer-probabilities-submodule.bpmn'),
  read('examples/lung-cancer/lung-cancer-probability.dmn')
];

const holds = (c, p) => {
  if (!c) return true;
  if (c.condition_type === 'And') return c.conditions.every((s) => holds(s, p));
  if (c.condition_type === 'Gender') return p.gender === c.gender;
  if (c.operator === 'is not nil') return p[c.attribute] !== undefined;
  assert.equal(c.operator, '==');
  return p[c.attribute] === c.value;
};

// Follows the module the way Synthea does and returns the probability it sets.
const probability = (states, patient) => {
  let name = 'Initial';
  let value;
  while (states[name].type !== 'Terminal') {
    const state = states[name];
    if (state.type === 'SetAttribute') value = state.value;
    name = state.direct_transition ?? state.conditional_transition.find((b) => holds(b.condition, patient)).transition;
  }
  return value;
};

test('the decision table sets the same probabilities as the gateways it replaced', async () => {
  const { modules, diagnostics } = await convert(PATHWAY, { strict: true });
  assert.equal(diagnostics.errorCount, 0, diagnostics.format().join('\n'));
  const expected = { F: [0.185, 0.026, 0.004], M: [0.244, 0.055, 0.002] };
  for (const gender of ['F', 'M']) {
    for (const smoker of [true, false, undefined]) {
      for (const quit of [30, undefined]) {
        const want = expected[gender][smoker === true ? 0 : quit !== undefined ? 1 : 2];
        const patient = { gender, smoker, 'quit smoking age': quit };
        assert.equal(probability(modules[0].json.states, patient), want, JSON.stringify(patient));
      }
    }
  }
});

test('a missing .dmn file is an error for the conversion but not for the lint', async () => {
  const { diagnostics } = await convert([PATHWAY[0]]);
  assert.deepEqual(diagnostics.items.filter((i) => i.level === 'error').map((i) => i.code), ['DMN_DECISION_NOT_FOUND']);
  const { definitions } = await parseBpmn(PATHWAY[0].xml);
  assert.deepEqual(checkDefinitions(definitions).filter((i) => i.level === 'error'), []);
});

const bpmn = wrap(
  start() +
  '<bpmn2:businessRuleTask id="T" name="Decide"><bpmn2:extensionElements><synthea:decisionConfig decisionRef="D"/></bpmn2:extensionElements></bpmn2:businessRuleTask>' +
  end() + flow('f1', 'S', 'T') + flow('f2', 'T', 'E')
);
const dmn = ({ hitPolicy = 'FIRST', input = 'age', entry = '[40..50)', output = '1' } = {}) => ({
  path: 'd.dmn',
  xml: `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="d" namespace="x"><decision id="D"><decisionTable id="t" hitPolicy="${hitPolicy}">
<input id="i"><inputExpression id="ie"><text>${input}</text></inputExpression></input><output id="o" name="x"/>
<rule id="r"><inputEntry id="e"><text><![CDATA[${entry}]]></text></inputEntry><outputEntry id="oe"><text>${output}</text></outputEntry></rule>
</decisionTable></decision></definitions>`
});
const run = async (options) => convert([{ path: 'm.bpmn', xml: bpmn }, dmn(options)]);

test('a range becomes two Age conditions, and without a catch-all rule the flow goes on', async () => {
  const { modules, diagnostics } = await run();
  assert.equal(diagnostics.errorCount, 0, diagnostics.format().join('\n'));
  const [rule, otherwise] = modules[0].json.states.Decide.conditional_transition;
  assert.deepEqual(rule.condition.conditions.map((c) => [c.condition_type, c.operator, c.quantity]), [['Age', '>=', 40], ['Age', '<', 50]]);
  assert.deepEqual(otherwise, { transition: 'Terminal' });
});

test('what cannot be converted is reported, not guessed', async () => {
  for (const options of [{ hitPolicy: 'COLLECT' }, { entry: 'date("2026-01-01")' }, { output: 'a + b' }, { input: 'gender', entry: '"X"' }]) {
    const { diagnostics } = await run(options);
    assert.ok(diagnostics.items.some((i) => i.code === 'DMN_UNSUPPORTED'), JSON.stringify(options));
  }
});
