// Business rule tasks with a DMN decision table (extension/src/converter/dmn.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { convert, checkDefinitions } from '../src/converter/convert.mjs';
import { parseBpmn } from '../src/converter/parse.mjs';
import { wrap, start, end, flow } from './helpers.mjs';

const read = (path) => ({ path, xml: readFileSync(path, 'utf8') });
const DECISION = read('examples/lung-cancer/dmn/lung-cancer-probability.dmn');
const SUBMODULES = ['anemia-submodule', 'lung-cancer-treatment-submodule', 'symptom-check-submodule'];
const PATHWAY = [...['synthea-lung-cancer', ...SUBMODULES].map((f) => read(`examples/lung-cancer/bpmn/${f}.bpmn`)), DECISION, read('examples/lung-cancer/dmn/severe-anemia-probability.dmn'), read('examples/lung-cancer/dmn/transfusion-needed.dmn')];
const TASK = 'Lung Cancer Probabilities';

const holds = (c, p) => {
  if (!c) return true;
  if (c.condition_type === 'And') return c.conditions.every((s) => holds(s, p));
  if (c.condition_type === 'Gender') return p.gender === c.gender;
  if (c.operator === 'is not nil') return p[c.attribute] !== undefined;
  assert.equal(c.operator, '==');
  return p[c.attribute] === c.value;
};

// Takes the branch of the decision the way Synthea does and returns the probability it sets.
const probability = (states, patient, task = TASK) => {
  const rule = states[task].conditional_transition.find((b) => holds(b.condition, patient));
  return states[rule.transition].value;
};

const main = (modules) => modules.find((m) => m.fileBase === 'synthea_lung_cancer');

test('the decision table sets the same probabilities as the submodule it replaced', async () => {
  const { modules, diagnostics } = await convert(PATHWAY, { strict: true });
  assert.equal(diagnostics.errorCount, 0, diagnostics.format().join('\n'));
  const expected = { F: [0.185, 0.026, 0.004], M: [0.244, 0.055, 0.002] };
  for (const gender of ['F', 'M']) {
    for (const smoker of [true, false, undefined]) {
      for (const quit of [30, undefined]) {
        const want = expected[gender][smoker === true ? 0 : quit !== undefined ? 1 : 2];
        const patient = { gender, smoker, 'quit smoking age': quit };
        assert.equal(probability(main(modules).json.states, patient), want, JSON.stringify(patient));
      }
    }
  }
});

test('the severe anemia table keeps the shares of the gateways it replaced', async () => {
  const { modules } = await convert(PATHWAY, { strict: true });
  const { states } = modules.find((m) => m.fileBase === 'anemia_submodule').json;
  for (const [patient, want] of [[{ gender: 'F', pregnant: true }, 0.28], [{ gender: 'F', pregnant: false }, 0.07], [{ gender: 'F' }, 0.07], [{ gender: 'M' }, 0.07]]) {
    assert.equal(probability(states, patient, 'Severe Anemia Probability'), want, JSON.stringify(patient));
  }
});

test('the transfusion table keeps the hematocrit limits of the gateway it replaced', async () => {
  const { modules } = await convert(PATHWAY, { strict: true });
  const { states } = modules.find((m) => m.fileBase === 'anemia_submodule').json;
  const [female, male, otherwise] = states['Transfusion Decision'].conditional_transition;
  for (const [rule, gender, limit] of [[female, 'F', 28], [male, 'M', 27]]) {
    const [g, o] = rule.condition.conditions;
    assert.deepEqual([g.gender, o.condition_type, o.codes[0].system, o.codes[0].code, o.operator, o.value], [gender, 'Observation', 'LOINC', '20570-8', '<=', limit]);
    assert.equal(states[rule.transition].value, true);
  }
  assert.equal(otherwise.condition, undefined);
  assert.equal(states[otherwise.transition].value, false);
});

test('a missing .dmn file is an error for the conversion but not for the lint', async () => {
  const { diagnostics } = await convert(PATHWAY.filter((f) => f.path.endsWith('.bpmn')));
  assert.deepEqual(diagnostics.items.filter((i) => i.level === 'error').map((i) => i.code), ['DMN_DECISION_NOT_FOUND', 'DMN_DECISION_NOT_FOUND', 'DMN_DECISION_NOT_FOUND']);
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
