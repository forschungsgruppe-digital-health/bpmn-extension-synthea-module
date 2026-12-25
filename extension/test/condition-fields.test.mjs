// What Synthea needs in a condition: the fields each condition type cannot do without and the
// operators it knows. A condition that lacks one is an error of the converter, in the condition of a
// flow, in the one of a guard and in a sub-condition; the lint reports it on the same element.
//
// Required is what the Logic page of the Synthea wiki lists for the type, less what the engine
// (Logic.java, v4.0.0) does without: the value of "is nil" and "is not nil", and `since` and
// `within` of PriorState. A Date takes a year or a month.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enumValues } from '../src/core/enums.mjs';
import { CONDITION_TYPES, missingConditionFields, operatorsOf } from '../src/core/condition-types.mjs';
import { lintReports } from './lint-helper.mjs';
import { start, end, task, flow, gateway, setAttr, stateType, cond, convertOne, wrap } from './helpers.mjs';

const xmlAttrs = (attrs) => Object.entries(attrs)
  .map(([name, value]) => ` ${name}="${String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}"`).join('');
const condition = ({ conditions = [], ...attrs }, tag = 'condition') =>
  `<synthea:${tag}${xmlAttrs(attrs)}>${conditions.map((c) => condition(c, 'conditions')).join('')}</synthea:${tag}>`;

const onFlow = (c) => wrap(
  start() + gateway('G', 'g', 'fd') + task('A', 'a', setAttr('x', '1')) + end() +
  flow('f1', 'S', 'G') + flow('fc', 'G', 'A', cond(condition(c))) + flow('fd', 'G', 'E') + flow('f2', 'A', 'E')
);
const inGuard = (c) => wrap(
  start() +
  `<bpmn2:exclusiveGateway id="G" name="g"><bpmn2:extensionElements>${stateType('Guard')}<synthea:guardConfig>${condition(c)}</synthea:guardConfig></bpmn2:extensionElements></bpmn2:exclusiveGateway>` +
  end() + flow('f1', 'S', 'G') + flow('f2', 'G', 'E')
);
const errorsOf = async (xml) => (await convertOne(xml)).diagnostics.items
  .filter((i) => i.level === 'error').map(({ code, message, element }) => ({ code, message, element }));

const CODE = { codeSystem: 'http://snomed.info/sct', code: '73211009', codeDisplay: 'Diabetes mellitus' };
const GENDER = { conditionType: 'Gender', gender: 'M' };

// A complete condition per type, and what is missing when a field is taken out of it.
const COMPLETE = {
  'Attribute': [{ attribute: 'smoker', operator: '==', value: 'true' }, ['attribute', 'operator', 'value']],
  'Gender': [{ gender: 'F' }, ['gender']],
  'Race': [{ race: 'Asian' }, ['race']],
  'Socioeconomic Status': [{ category: 'High' }, ['category']],
  'Age': [{ operator: '>=', quantity: 65, unit: 'years' }, ['operator', 'quantity', 'unit']],
  'Date': [{ operator: '<', year: 1990 }, ['operator', 'year']],
  'Symptom': [{ symptom: 'Pain', operator: '>=', value: 0 }, ['symptom', 'operator', 'value']],
  'Observation': [{ referencedAttribute: 'hct', operator: '<=', value: 28 }, ['operator', 'value']],
  'Vital Sign': [{ vitalSign: 'Systolic Blood Pressure', operator: '>', value: 120 }, ['vitalSign', 'operator', 'value']],
  'Active Condition': [CODE, []],
  'Active Medication': [{ referencedAttribute: 'pain_medication' }, []],
  'Active Allergy': [CODE, []],
  'Active CarePlan': [CODE, []],
  'PriorState': [{ priorStateName: 'Visit' }, ['priorStateName']],
  'True': [{}, []],
  'False': [{}, []],
  'And': [{ conditions: [GENDER, GENDER] }, ['conditions']],
  'Or': [{ conditions: [GENDER] }, ['conditions']],
  'At Least': [{ minimum: 1, conditions: [GENDER, GENDER] }, ['minimum', 'conditions']],
  'At Most': [{ maximum: 1, conditions: [GENDER, GENDER] }, ['maximum', 'conditions']]
};
const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([k]) => k !== key));
// what the message calls a missing field: a choice names all its fields
const named = (field) => (field === 'year' ? 'one of year | month' : field);

test('there is a complete condition of every condition type, and the registry requires what the table takes out', () => {
  assert.deepEqual(Object.keys(COMPLETE), enumValues('ConditionType'));
  for (const [type, [, required]] of Object.entries(COMPLETE)) {
    assert.deepEqual(CONDITION_TYPES[type].required.flatMap((r) => (Array.isArray(r) ? r[0] : r)).sort(), [...required].sort(), type);
  }
});

for (const [conditionType, [fields, required]] of Object.entries(COMPLETE)) {
  test(`${conditionType}: complete it converts without a message, without a required field it is an error`, async () => {
    const complete = { conditionType, ...fields };
    for (const xml of [onFlow(complete), inGuard(complete), onFlow({ conditionType: 'And', conditions: [complete] })]) {
      assert.deepEqual(await errorsOf(xml), []);
      assert.deepEqual((await lintReports(xml)).filter((r) => r.message.startsWith('[CONDITION_')), []);
    }

    for (const field of required) {
      const incomplete = without(complete, field);
      const message = `${conditionType} condition is missing required field(s) Synthea needs: ${named(field)}.`;
      for (const [xml, element, text] of [
        [onFlow(incomplete), 'fc', message],
        [inGuard(incomplete), 'G', message],
        [onFlow({ conditionType: 'Or', conditions: [GENDER, incomplete] }), 'fc', `Sub-condition 2 of "Or": ${message}`]
      ]) {
        assert.deepEqual(await errorsOf(xml), [{ code: 'CONDITION_INVALID', message: text, element }]);
        const reports = (await lintReports(xml)).filter((r) => r.message.startsWith('[CONDITION_INVALID]'));
        assert.equal(reports.length, 1);
        assert.equal(reports[0].category, 'error');
        assert.equal(reports[0].id, element);
        assert.ok(reports[0].message.endsWith(text), reports[0].message);
      }
    }
  });
}

test('one message names every field that is missing, and the module is not written', async () => {
  const { module, diagnostics } = await convertOne(inGuard({ conditionType: 'Age' }));
  assert.deepEqual(diagnostics.items.filter((i) => i.level === 'error').map((i) => i.message), [
    'Age condition is missing required field(s) Synthea needs: operator, quantity, unit.'
  ]);
  assert.equal(module.ok, false);
});

test('a nested sub-condition is named by its way through the condition', async () => {
  const deep = { conditionType: 'And', conditions: [GENDER, { conditionType: 'At Least', minimum: 1, conditions: [{ conditionType: 'Symptom', operator: '>', value: 1 }] }] };
  assert.deepEqual((await errorsOf(onFlow(deep))).map((e) => e.message), [
    'Sub-condition 2 of "And": Sub-condition 1 of "At Least": Symptom condition is missing required field(s) Synthea needs: symptom.'
  ]);
});

test('"is nil" and "is not nil" need no value; the optional fields of PriorState are optional; a Date takes a month as well', async () => {
  for (const c of [
    { conditionType: 'Attribute', attribute: 'x', operator: 'is nil' },
    { conditionType: 'Attribute', attribute: 'x', operator: 'is not nil' },
    { conditionType: 'Observation', referencedAttribute: 'x', operator: 'is nil' },
    { conditionType: 'PriorState', priorStateName: 'Visit', since: 'Discharge' },
    { conditionType: 'PriorState', priorStateName: 'Visit', quantity: 3, unit: 'years' },
    { conditionType: 'Date', operator: '==', month: 4 }
  ]) {
    assert.deepEqual(await errorsOf(onFlow(c)), [], JSON.stringify(c));
  }
});

test('an empty text names nothing, but it is a value an attribute can be compared with; 0 is a number', () => {
  assert.deepEqual(missingConditionFields({ conditionType: 'Attribute', attribute: ' ', operator: '==', value: '' }), ['attribute']);
  assert.deepEqual(missingConditionFields({ conditionType: 'Age', operator: '>', quantity: 0, unit: 'years' }), []);
  assert.deepEqual(missingConditionFields({ conditionType: 'No Such Type' }), []);
});

test('an operator Synthea does not know is an error of the converter; the lint reports it once, as condition-values-valid', async () => {
  for (const [c, operator] of [
    [{ conditionType: 'Symptom', symptom: 'Pain', operator: '=>', value: 1 }, '=>'],
    [{ conditionType: 'Attribute', attribute: 'x', operator: '=', value: '1' }, '='],
    // only Attribute and Observation can be nil
    [{ conditionType: 'Symptom', symptom: 'Pain', operator: 'is nil' }, 'is nil']
  ]) {
    const allowed = operatorsOf(c.conditionType).join(', ');
    const text = `${c.conditionType} condition: operator "${operator}" is not valid. Use one of: ${allowed}.`;
    assert.deepEqual(await errorsOf(onFlow(c)), [{ code: 'CONDITION_OPERATOR_UNKNOWN', message: text, element: 'fc' }]);
    assert.deepEqual(await errorsOf(onFlow({ conditionType: 'And', conditions: [c] })), [{ code: 'CONDITION_OPERATOR_UNKNOWN', message: `Sub-condition 1 of "And": ${text}`, element: 'fc' }]);

    const reports = (await lintReports(onFlow(c))).filter((r) => r.message.includes('operator "'));
    assert.deepEqual(reports, [{ rule: 'synthea/condition-values-valid', category: 'error', message: text, id: 'fc' }]);
  }
});
