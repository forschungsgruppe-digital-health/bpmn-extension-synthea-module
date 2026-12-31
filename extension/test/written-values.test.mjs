// Values of a diagram that the lung cancer pathway does not use, so the golden files do not hold
// them: each test converts a small diagram and compares what is written into the module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert } from '../src/converter/convert.mjs';
import {
  wrap, start, end, task, gateway, flow, stateType, setAttr, cond, attrCond, coding, SNOMED, LOINC,
  enc, procedure, order, delay, walk, run
} from './helpers.mjs';

// S -> A -> E
const one = (inner) => start() + task('A', 'a', inner) + end() + flow('f1', 'S', 'A') + flow('f2', 'A', 'E');

// ---- conditions ---------------------------------------------------------------------------

// S -> G -> A -> E, and G -> E by default
const choice = (condition) => start() + gateway('G', 'g', 'fd') + task('A', 'a', setAttr('x', '1')) + end() +
  flow('f1', 'S', 'G') + flow('fc', 'G', 'A', cond(condition)) + flow('fd', 'G', 'E') + flow('f2', 'A', 'E');

const CONDITIONS = [
  ['<synthea:condition conditionType="Date" operator="&gt;=" month="5"/>',
    { condition_type: 'Date', operator: '>=', month: 5 }],
  ['<synthea:condition conditionType="PriorState" priorStateName="Initial" since="g"/>',
    { condition_type: 'PriorState', name: 'Initial', since: 'g' }]
];
for (const [xml, expected] of CONDITIONS) {
  test(`condition: ${xml}`, async () => {
    const { module } = await run(choice(xml));
    assert.deepEqual(module.json.states.g.conditional_transition[0].condition, expected);
  });
}

// ---- states -------------------------------------------------------------------------------

test('Device: the code and the attribute that keeps the device', async () => {
  const { module, diagnostics } = await run(one(
    stateType('Device') + coding(SNOMED, '72506001', 'Implantable defibrillator') + '<synthea:assignToAttributeConfig attribute="defibrillator"/>'
  ));
  assert.equal(diagnostics.errorCount, 0, diagnostics.format().join('\n'));
  assert.deepEqual(module.json.states.a, {
    type: 'Device',
    code: { system: 'SNOMED-CT', code: '72506001', display: 'Implantable defibrillator' },
    assign_to_attribute: 'defibrillator',
    direct_transition: 'Terminal'
  });
});

test('DiagnosticReport: an observation with a range keeps its decimals', async () => {
  const { module, diagnostics } = await run(one(
    stateType('DiagnosticReport') + coding(LOINC, '58410-2', 'CBC panel') + enc('E1') +
    '<synthea:reportObservation code="718-7" codeDisplay="Hemoglobin [Mass/volume] in Blood" category="laboratory" unit="g/dL" valueShape="RANGE" value="10" valueHigh="11.9" decimals="1"/>'
  ));
  assert.equal(diagnostics.errorCount, 0, diagnostics.format().join('\n'));
  assert.deepEqual(module.json.states.a, {
    type: 'DiagnosticReport',
    codes: [{ system: 'LOINC', code: '58410-2', display: 'CBC panel' }],
    observations: [{
      category: 'laboratory',
      codes: [{ system: 'LOINC', code: '718-7', display: 'Hemoglobin [Mass/volume] in Blood' }],
      unit: 'g/dL',
      range: { low: 10, high: 11.9, decimals: 1 }
    }],
    direct_transition: 'E1_End'
  });
});

// ---- decision tables ----------------------------------------------------------------------

const decided = {
  path: 'm.bpmn',
  xml: wrap(
    start() +
    '<bpmn2:businessRuleTask id="T" name="Decide"><bpmn2:extensionElements><synthea:decisionConfig decisionRef="D"/></bpmn2:extensionElements></bpmn2:businessRuleTask>' +
    end() + flow('f1', 'S', 'T') + flow('f2', 'T', 'E')
  )
};
// A table with one rule on the age that sets x to 1.
const table = (entry, path = 'd.dmn') => ({
  path,
  xml: `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="d" namespace="x"><decision id="D"><decisionTable id="t" hitPolicy="FIRST">
<input id="i"><inputExpression id="ie"><text>age</text></inputExpression></input><output id="o" name="x"/>
<rule id="r"><inputEntry id="e"><text><![CDATA[${entry}]]></text></inputEntry><outputEntry id="oe"><text>1</text></outputEntry></rule>
</decisionTable></decision></definitions>`
});

for (const [entry, expected] of [
  ['(1..5]', [['>', 1], ['<=', 5]]],
  ['[1..5)', [['>=', 1], ['<', 5]]]
]) {
  test(`decision table: ${entry} leaves out the end with the round bracket`, async () => {
    const { modules, diagnostics } = await convert([decided, table(entry)]);
    assert.equal(diagnostics.errorCount, 0, diagnostics.format().join('\n'));
    const [rule] = modules[0].json.states.Decide.conditional_transition;
    assert.deepEqual(rule.condition.conditions.map((c) => [c.condition_type, c.operator, c.quantity]), expected.map((bound) => ['Age', ...bound]));
  });
}

test('decision table: the same decision id in two files is an error', async () => {
  const { diagnostics } = await convert([decided, table('[1..5)'), table('[6..9)', 'e.dmn')]);
  const errors = diagnostics.items.filter((i) => i.level === 'error');
  assert.deepEqual(errors.map((i) => i.code), ['DMN_DECISION_DUPLICATE']);
  assert.match(errors[0].message, /"D".*e\.dmn/);
});

// ---- encounters ---------------------------------------------------------------------------

test('encounter: a delay of three hours does not end it', async () => {
  const body = (value, unit) => start() + procedure('A', 'a', 'E1') + delay('D', 'wait', value, unit) + order('M', 'meds', null) + end() +
    flow('f1', 'S', 'A') + flow('f2', 'A', 'D') + flow('f3', 'D', 'M') + flow('f4', 'M', 'E');
  assert.deepEqual(walk((await run(body(3, 'hours'))).module.json.states), ['Initial', 'E1', 'a', 'wait', 'meds', 'E1_End', 'Terminal']);
  // three days do
  assert.deepEqual(walk((await run(body(3, 'days'))).module.json.states).slice(0, 5), ['Initial', 'E1', 'a', 'E1_End', 'wait']);
});

// ---- --fuse-gateways ----------------------------------------------------------------------

test('fuse: a gateway that a condition names in "since" stays a state', async () => {
  // S -> G -> A -> H -> B -> E; G and H go to E by default; the condition at H names a state in "since"
  const body = (since) => start() + gateway('G', 'g', 'fd') + task('A', 'a', setAttr('x', '1')) + gateway('H', 'h', 'hd') + task('B', 'b', setAttr('y', '1')) + end() +
    flow('f1', 'S', 'G') + flow('fc', 'G', 'A', cond(attrCond('x', '==', '1'))) + flow('fd', 'G', 'E') + flow('f2', 'A', 'H') +
    flow('hc', 'H', 'B', cond(`<synthea:condition conditionType="PriorState" priorStateName="a" since="${since}"/>`)) + flow('hd', 'H', 'E') + flow('f3', 'B', 'E');

  const named = await run(body('g'), { fuse: true });
  assert.equal(named.diagnostics.errorCount, 0, named.diagnostics.format().join('\n'));
  assert.deepEqual(Object.keys(named.module.json.states), ['Initial', 'g', 'a', 'b', 'Terminal']);
  assert.deepEqual(named.module.json.states.a.conditional_transition[0].condition, { condition_type: 'PriorState', name: 'a', since: 'g' });

  // a gateway that no condition names goes
  const free = await run(body('Initial'), { fuse: true });
  assert.deepEqual(Object.keys(free.module.json.states), ['Initial', 'a', 'b', 'Terminal']);
});
