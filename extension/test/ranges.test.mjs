// One table for the limits of numbers and units of time (extension/src/core/ranges.mjs): each bad
// value gets the same verdict from the converter, from the lint and, where the field has a check of
// its own, from the properties panel. An error means the module is not written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrap, start, end, task, timer, flow, gateway, stateType, cond, convertOne } from './helpers.mjs';
import { BpmnModdle } from 'bpmn-moddle';
import { descriptor } from '../src/converter/parse.mjs';
import { lintReports, linter, rc } from './lint-helper.mjs';
import { fieldCheck, fieldError, numberError } from '../src/fieldValidation.js';
import { NUMBER_LIMITS, ORDERED_PAIRS, TIME_UNIT_FIELDS, TIME_UNITS, readNumber, valueProblems } from '../src/core/ranges.mjs';
import { FIELD, fieldOf } from '../src/SyntheaDiagnostics.js';
import { EXPLANATIONS } from '../src/converter/explanations.mjs';

const CODES = ['VALUE_OUT_OF_RANGE', 'VALUE_IMPLAUSIBLE', 'TIME_UNIT_UNKNOWN'];

const withTimer = (config) => wrap(start() + timer('T', 'Wait', stateType('Delay') + config) + end() + flow('f1', 'S', 'T') + flow('f2', 'T', 'E'));
const withState = (inner) => wrap(start() + task('A', 'A', inner) + end() + flow('f1', 'S', 'A') + flow('f2', 'A', 'E'));
const withFlows = (first, second) =>
  wrap(
    start() + task('A', 'A', stateType('Simple')) + task('B', 'B', stateType('Simple')) + end() +
    flow('f1', 'S', 'A') + flow('f2', 'A', 'B', first) + flow('f3', 'A', 'E', second) + flow('f4', 'B', 'E')
  );
const withCondition = (condition) =>
  wrap(
    start() + gateway('G', 'G', 'f3') + task('B', 'B', stateType('Simple')) + task('C', 'C', stateType('Simple')) + end() +
    flow('f1', 'S', 'G') + flow('f2', 'G', 'B', cond(condition)) + flow('f3', 'G', 'C') + flow('f4', 'B', 'E') + flow('f5', 'C', 'E')
  );
const delay = (attrs) => `<synthea:delayConfig ${attrs}/>`;
const probability = (attrs) => `<synthea:probabilityConfig ${attrs}/>`;
const prescription = (attrs) => withState(`${stateType('MedicationOrder')}<synthea:prescriptionConfig ${attrs}/>`);
const setAttribute = (attrs) => withState(`${stateType('SetAttribute')}<synthea:setAttributeConfig attribute="x" valueKind="DISTRIBUTION" ${attrs}/>`);

// expect: one entry per problem, [code, the element it is reported on, the property the message names]
// panel: the field of the properties panel that checks the value itself, [type, property, text, the
// rest of the stored element when the check reads it]
const BAD = [
  // the four rows of the issue
  { name: 'a negative delay', xml: withTimer(delay('delayShape="EXACT" delayValue="-5" delayUnit="days"')), expect: [['VALUE_OUT_OF_RANGE', 'T', 'delayValue']], panel: ['synthea:DelayConfig', 'delayValue', '-5'] },
  { name: 'a unit of time Synthea does not know', xml: withTimer(delay('delayShape="EXACT" delayValue="5" delayUnit="fortnights"')), expect: [['TIME_UNIT_UNKNOWN', 'T', 'delayUnit']], panel: ['synthea:DelayConfig', 'delayUnit', 'fortnights'] },
  { name: 'a delay range from 9 to 2', xml: withTimer(delay('delayShape="RANGE" delayValue="9" delayValueHigh="2" delayUnit="days"')), expect: [['VALUE_OUT_OF_RANGE', 'T', 'delayValueHigh']], panel: ['synthea:DelayConfig', 'delayValueHigh', '2', { delayShape: 'RANGE', delayValue: '9' }] },
  { name: 'the probabilities 7 and -1 on two flows', xml: withFlows(probability('probability="7"'), probability('probability="-1"')), expect: [['VALUE_OUT_OF_RANGE', 'f2', 'probability'], ['VALUE_OUT_OF_RANGE', 'f3', 'probability']], panel: ['synthea:ProbabilityConfig', 'probability', '7'] },
  // the other limits Synthea cannot go beyond
  { name: 'a negative high value of a delay', xml: withTimer(delay('delayShape="RANGE" delayValue="-9" delayValueHigh="-2" delayUnit="days"')), expect: [['VALUE_OUT_OF_RANGE', 'T', 'delayValue'], ['VALUE_OUT_OF_RANGE', 'T', 'delayValueHigh']], panel: ['synthea:DelayConfig', 'delayValueHigh', '-2'] },
  { name: 'a probability default above 1', xml: withFlows(probability('probabilityKind="ATTRIBUTE" probabilityAttribute="p" probabilityDefault="2"'), ''), expect: [['VALUE_OUT_OF_RANGE', 'f2', 'probabilityDefault']], panel: ['synthea:ProbabilityConfig', 'probabilityDefault', '2'] },
  { name: 'an allergy reaction severity above 1', xml: withState(`${stateType('AllergyOnset')}<synthea:allergyReaction code="1" codeDisplay="x" severityMild="1.5"/>`), expect: [['VALUE_OUT_OF_RANGE', 'A', 'severityMild']], panel: ['synthea:AllergyReaction', 'severityMild', '1.5'] },
  { name: 'a value range from 9 to 4', xml: withState(`${stateType('Symptom')}<synthea:symptomConfig symptom="Cough"/><synthea:valueConfig valueShape="RANGE" value="9" valueHigh="4"/>`), expect: [['VALUE_OUT_OF_RANGE', 'A', 'valueHigh']], panel: ['synthea:ValueConfig', 'valueHigh', '4', { valueShape: 'RANGE', value: 9 }] },
  { name: 'a unit of time in upper case', xml: withTimer(delay('delayShape="EXACT" delayValue="5" delayUnit="Days"')), expect: [['TIME_UNIT_UNKNOWN', 'T', 'delayUnit']] },
  { name: 'the unit of an Age condition', xml: withCondition('<synthea:condition conditionType="Age" operator="&gt;" quantity="5" unit="yrs"/>'), expect: [['TIME_UNIT_UNKNOWN', 'f2', 'unit']], panel: ['synthea:Condition', 'unit', 'yrs', { conditionType: 'Age' }] },
  { name: 'a negative age in an Age condition', xml: withCondition('<synthea:condition conditionType="Age" operator="&gt;" quantity="-5" unit="years"/>'), expect: [['VALUE_OUT_OF_RANGE', 'f2', 'quantity']], panel: ['synthea:Condition', 'quantity', '-5', { conditionType: 'Age' }] },
  { name: 'the unit of "within" in a PriorState condition', xml: withCondition('<synthea:condition conditionType="PriorState" priorStateName="B" quantity="3" unit="fortnights"/>'), expect: [['TIME_UNIT_UNKNOWN', 'f2', 'unit']], panel: ['synthea:Condition', 'unit', 'fortnights', { conditionType: 'PriorState' }] },
  { name: 'a negative time of "within" in a PriorState condition', xml: withCondition('<synthea:condition conditionType="PriorState" priorStateName="B" quantity="-3" unit="days"/>'), expect: [['VALUE_OUT_OF_RANGE', 'f2', 'quantity']], panel: ['synthea:Condition', 'quantity', '-3', { conditionType: 'PriorState' }] },
  { name: 'a PriorState condition inside an And condition', xml: withCondition('<synthea:condition conditionType="And"><synthea:conditions conditionType="PriorState" priorStateName="B" quantity="-3" unit="day"/><synthea:conditions conditionType="True"/></synthea:condition>'), expect: [['VALUE_OUT_OF_RANGE', 'f2', 'quantity'], ['TIME_UNIT_UNKNOWN', 'f2', 'unit']] },
  { name: 'the unit of the time until death', xml: withState(`${stateType('Death')}<synthea:valueConfig valueShape="EXACT" value="3" unit="year"/>`), expect: [['TIME_UNIT_UNKNOWN', 'A', 'unit']] },
  { name: 'the units of a prescription', xml: prescription('dosageUnit="day" durationUnit="wks"'), expect: [['TIME_UNIT_UNKNOWN', 'A', 'dosageUnit'], ['TIME_UNIT_UNKNOWN', 'A', 'durationUnit']], panel: ['synthea:PrescriptionConfig', 'durationUnit', 'wks'] },
  // implausible, but not rejected by Synthea: warnings
  { name: 'a negative number of refills', xml: prescription('refills="-1"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'refills']], panel: ['synthea:PrescriptionConfig', 'refills', '-1'] },
  { name: 'a dosage amount of 0', xml: prescription('dosageAmount="0"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'dosageAmount']], panel: ['synthea:PrescriptionConfig', 'dosageAmount', '0'] },
  { name: 'a dosage frequency and period below 0', xml: prescription('dosageFrequency="-2" dosagePeriod="-1"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'dosageFrequency'], ['VALUE_IMPLAUSIBLE', 'A', 'dosagePeriod']], panel: ['synthea:PrescriptionConfig', 'dosagePeriod', '-1'] },
  { name: 'a negative prescription duration', xml: prescription('durationQuantity="-3"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'durationQuantity']], panel: ['synthea:PrescriptionConfig', 'durationQuantity', '-3'] },
  { name: 'a negative time until death', xml: withState(`${stateType('Death')}<synthea:valueConfig valueShape="EXACT" value="-3" unit="years"/>`), expect: [['VALUE_IMPLAUSIBLE', 'A', 'value']] },
  { name: 'a uniform distribution from 5 to 2', xml: setAttribute('distribution="UNIFORM" distributionLow="5" distributionHigh="2"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'distributionHigh']], panel: ['synthea:SetAttributeConfig', 'distributionLow', '5', { distribution: 'UNIFORM', distributionHigh: 2 }] },
  { name: 'a Gaussian distribution with a negative standard deviation and min above max', xml: setAttribute('distribution="GAUSSIAN" distributionMean="1" distributionStandardDeviation="-1" distributionMin="4" distributionMax="3"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'distributionStandardDeviation'], ['VALUE_IMPLAUSIBLE', 'A', 'distributionMax']] },
  { name: 'an exponential distribution with a mean of 0', xml: setAttribute('distribution="EXPONENTIAL" distributionMean="0"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'distributionMean']] }
];

const GOOD = [
  { name: 'a delay of 0 and of 2.5', xml: withTimer(delay('delayShape="RANGE" delayValue="0" delayValueHigh="2.5" delayUnit="hours"')) },
  { name: 'the probabilities 0 and 1', xml: withFlows(probability('probability="0"'), probability('probability="1"')), panel: ['synthea:ProbabilityConfig', 'probability', '1'] },
  { name: 'a value range of one number', xml: withState(`${stateType('Symptom')}<synthea:symptomConfig symptom="Cough"/><synthea:valueConfig valueShape="RANGE" value="4" valueHigh="4"/>`) },
  { name: 'a Symptom value of 250 and a unit of measurement', xml: withState(`${stateType('Observation')}<synthea:valueConfig valueShape="EXACT" value="-250" unit="mg/dL"/>`) },
  { name: 'a prescription', xml: prescription('refills="0" dosageAmount="0.5" dosageFrequency="2" dosagePeriod="1" dosageUnit="days" durationQuantity="0" durationUnit="weeks"'), panel: ['synthea:PrescriptionConfig', 'refills', '0'] },
  { name: 'a delay that is not a range ignores an old high value below the low one', xml: withTimer(delay('delayShape="EXACT" delayValue="9" delayUnit="days"')), panel: ['synthea:DelayConfig', 'delayValue', '9', { delayShape: 'EXACT', delayValueHigh: '2' }] },
  { name: 'an age of 0 and a PriorState within 3 years', xml: withCondition('<synthea:condition conditionType="And"><synthea:conditions conditionType="Age" operator="&gt;=" quantity="0" unit="years"/><synthea:conditions conditionType="PriorState" priorStateName="B" quantity="3" unit="years"/></synthea:condition>'), panel: ['synthea:Condition', 'unit', 'years', { conditionType: 'PriorState' }] },
  { name: 'a PriorState condition without "within"', xml: withCondition('<synthea:condition conditionType="PriorState" priorStateName="B"/>') },
  { name: 'the unit of a condition that is no time (an old value on an Attribute condition)', xml: withCondition('<synthea:condition conditionType="Attribute" attribute="x" operator="is nil" unit="mg"/>'), panel: ['synthea:Condition', 'unit', 'mg', { conditionType: 'Attribute' }] }
];

const LEVEL = { VALUE_OUT_OF_RANGE: 'error', TIME_UNIT_UNKNOWN: 'error', VALUE_IMPLAUSIBLE: 'warning' };
// the lint rule that reports each code, and the category bpmnlint gives it
const LINT_RULE = { VALUE_OUT_OF_RANGE: ['synthea/number-ranges-valid', 'error'], TIME_UNIT_UNKNOWN: ['synthea/time-unit-valid', 'error'], VALUE_IMPLAUSIBLE: ['synthea/number-ranges-plausible', 'warn'] };
const VALUE_RULES = ['synthea/time-unit-valid', 'synthea/number-ranges-valid', 'synthea/number-ranges-plausible', 'synthea/condition-values-valid'];

// The lint reports of the table's kind: those of the value rules, and the converter's messages with one of the codes.
// The element a check of the panel reads: the stored configuration (plain properties, like a moddle element).
const stored = (type, rest = {}) => ({ $type: type, ...rest });

async function lintFindings(xml) {
  return (await lintReports(xml)).filter((r) => VALUE_RULES.includes(r.rule) || CODES.some((code) => r.message.startsWith(`[${code}]`)));
}

for (const { name, xml, expect, panel } of BAD) {
  test(`${name}: the converter reports ${expect.map(([code]) => code).join(' and ')}, with the element and the field`, async () => {
    const { module, diagnostics } = await convertOne(xml, { strict: true });
    const found = diagnostics.items.filter((i) => CODES.includes(i.code));
    assert.deepEqual(found.map((i) => [i.code, i.element, i.level]), expect.map(([code, element]) => [code, element, LEVEL[code]]), diagnostics.format().join('\n'));
    expect.forEach(([, , field], n) => assert.ok(found[n].message.includes(field), `${found[n].message} does not name ${field}`));
    if (expect.some(([code]) => LEVEL[code] === 'error')) assert.equal(module.ok, false, 'a module with a value Synthea cannot use is not written');
  });

  test(`${name}: the lint reports each problem once, at the level of the converter`, async () => {
    const found = await lintFindings(xml);
    assert.deepEqual(
      found.map((r) => [r.rule, r.category, r.id]).sort(),
      expect.map(([code, element]) => [...LINT_RULE[code], element]).sort(),
      found.map((r) => `${r.rule}: ${r.message}`).join('\n')
    );
    expect.forEach(([, , field]) => assert.ok(found.some((r) => r.message.includes(`${field}`)), `no lint message names ${field}`));
  });

  if (panel) {
    test(`${name}: the properties panel marks the field, as an ${LEVEL[expect[0][0]]}`, () => {
      const [type, field, value, rest] = panel;
      const found = fieldCheck(type, field, value, stored(type, rest));
      assert.equal(typeof found?.message, 'string');
      assert.equal(found.hard, LEVEL[expect[0][0]] === 'error');
    });
  }
}

for (const { name, xml, panel } of GOOD) {
  test(`${name}: accepted by the converter, the lint and the panel`, async () => {
    const { diagnostics } = await convertOne(xml, { strict: true });
    assert.deepEqual(diagnostics.items.filter((i) => CODES.includes(i.code)), []);
    assert.deepEqual(await lintFindings(xml), []);
    if (panel) assert.equal(fieldError(panel[0], panel[1], panel[2], stored(panel[0], panel[3])), null);
  });
}

test('the diagram of the issue: a negative delay fails a strict conversion', async () => {
  const { module, diagnostics } = await convertOne(BAD[0].xml, { strict: true });
  assert.equal(module.ok, false);
  assert.equal(diagnostics.errorCount, 1, diagnostics.format().join('\n'));
  assert.match(diagnostics.format()[0], /^ERROR +VALUE_OUT_OF_RANGE \[test \/ T "Wait"\]: The delay \(delayValue\) is -5, but it cannot be below 0\.$/);
});

test('every limit of the module is in the table of this test', () => {
  const covered = new Set(BAD.flatMap((row) => row.expect.map(([, , field]) => field)));
  const fields = [...NUMBER_LIMITS.map((l) => l.field), ...ORDERED_PAIRS.map((p) => p.high), ...TIME_UNIT_FIELDS.map((u) => u.field)];
  const missing = fields.filter((field) => !covered.has(field) && !/^severity/.test(field));
  assert.deepEqual(missing, [], 'add a row to BAD for each new limit');
});

test('the properties panel asks for every check of the module: the limits, the ranges and the units of time', async () => {
  const { readFileSync } = await import('node:fs');
  const provider = readFileSync(new URL('../src/SyntheaPropertiesProvider.js', import.meta.url), 'utf8');
  const TYPE_CONST = {
    'synthea:ProbabilityConfig': 'PROBABILITY_TYPE', 'synthea:AllergyReaction': 'ALLERGY_REACTION_TYPE', 'synthea:DelayConfig': 'DELAY_TYPE',
    'synthea:PrescriptionConfig': 'PRESCRIPTION_TYPE', 'synthea:ValueConfig': 'VALUE_TYPE', 'synthea:Condition': 'CONDITION_TYPE'
  };
  const checked = [
    ...NUMBER_LIMITS.map(({ type, field }) => ({ type, field })),
    ...TIME_UNIT_FIELDS.map(({ type, field }) => ({ type, field })),
    ...ORDERED_PAIRS.flatMap(({ type, low, high }) => [{ type, field: low }, { type, field: high }])
  ];
  assert.equal(checked.length, 19 + 6 + 8, 'a rule was added: check that the loop below still covers it');
  for (const { type, field } of checked) {
    // every parameter of a distribution gets its check from one line
    const call = type === 'synthea:SetAttributeConfig'
      ? /limited\(SET_ATTRIBUTE_TYPE, prop\)/
      : new RegExp(`limited\\(${TYPE_CONST[type]}, '${field}'\\)`);
    assert.match(provider, call, `${type}.${field} has a check, but its field in the panel does not ask for it`);
  }
  assert.doesNotMatch(provider, /rangeError\(/, 'a limit written into the panel; put it into extension/src/core/ranges.mjs');
});

test('valueProblems: the units come from synthea.values.json, other elements and empty fields give nothing', () => {
  assert.deepEqual(TIME_UNITS, ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds']);
  assert.deepEqual(valueProblems({ $type: 'bpmn:Task', probability: 7 }), []);
  assert.deepEqual(valueProblems(undefined), []);
  assert.deepEqual(valueProblems({ $type: 'synthea:DelayConfig', delayShape: 'RANGE', delayValue: '', delayValueHigh: undefined, delayUnit: '' }), []);
  assert.deepEqual(valueProblems({ $type: 'synthea:DelayConfig', delayValue: 'abc' }), []);
  assert.deepEqual(valueProblems({ $type: 'synthea:PrescriptionConfig', refills: 1.5 }).map((p) => [p.level, p.field]), [['warning', 'refills']]);
});

test('the warning has an explanation, the errors say what to change themselves', () => {
  assert.ok(EXPLANATIONS.VALUE_IMPLAUSIBLE);
  assert.equal(EXPLANATIONS.VALUE_OUT_OF_RANGE, undefined);
});

// Text that is no finite decimal number in a field the model stores as text (delayValue, delayValueHigh).
for (const text of ['Infinity', '-Infinity', '1e999', '0x10', 'NaN']) {
  test(`a delay of "${text}" is not a number: no module, the lint and the panel say so`, async () => {
    for (const config of [delay(`delayShape="EXACT" delayValue="${text}" delayUnit="days"`), delay(`delayShape="RANGE" delayValue="1" delayValueHigh="${text}" delayUnit="days"`)]) {
      const { module, diagnostics } = await convertOne(withTimer(config), { strict: true });
      assert.deepEqual(diagnostics.items.filter((i) => i.level === 'error').map((i) => [i.code, i.element]), [['DELAY_CONFIG_INVALID', 'T']], diagnostics.format().join('\n'));
      assert.equal(module.ok, false);
      assert.doesNotMatch(JSON.stringify(module.json), /"(quantity|low|high)":(null|16)/);
      const lint = await lintReports(withTimer(config));
      assert.deepEqual(lint.filter((r) => r.category === 'error').map((r) => [r.rule, r.id, /^\[DELAY_CONFIG_INVALID\]/.test(r.message)]), [['synthea/converter-errors', 'T', true]]);
    }
    assert.equal(typeof fieldError('synthea:DelayConfig', 'delayValue', text), 'string');
    assert.equal(fieldCheck('synthea:DelayConfig', 'delayValueHigh', text).hard, true);
    assert.equal(typeof numberError(text), 'string');
  });
}

test('readNumber: a finite decimal number, as text or as a number; everything else is NaN, an empty field undefined', () => {
  assert.deepEqual(['0', '2.5', '-3', '+4', '.5', '1e3', ' 7 '].map(readNumber), [0, 2.5, -3, 4, 0.5, 1000, 7]);
  assert.deepEqual([5, -0.5].map(readNumber), [5, -0.5]);
  for (const bad of ['Infinity', '1e999', '0x10', '0b1', '1,5', 'abc', '5 days', Infinity, -Infinity, NaN]) assert.ok(Number.isNaN(readNumber(bad)), String(bad));
  assert.deepEqual([undefined, null, '', '  '].map(readNumber), [undefined, undefined, undefined, undefined]);
});

test('a PriorState condition with half of "within" (a quantity without a unit, a unit without a quantity) is an error', async () => {
  for (const [attrs, what] of [['quantity="3"', 'quantity'], ['unit="days"', 'unit']]) {
    const xml = withCondition(`<synthea:condition conditionType="PriorState" priorStateName="B" ${attrs}/>`);
    const { module, diagnostics } = await convertOne(xml, { strict: true });
    const errors = diagnostics.items.filter((i) => i.level === 'error');
    assert.deepEqual(errors.map((i) => i.code), ['CONDITION_INVALID'], diagnostics.format().join('\n'));
    assert.match(errors[0].message, new RegExp(`"within" needs quantity and unit together, but only the ${what} is set`));
    assert.equal(module.ok, false);
    assert.ok((await lintReports(xml)).some((r) => r.category === 'error' && r.message.startsWith('[CONDITION_INVALID]')));
  }
});

// A configuration made by hand that extends only plugin:synthea/all has no converter rules.
test('with plugin:synthea/all alone the lint still reports the numbers Synthea cannot use, as errors', async () => {
  const only = async (xml) => {
    const { rootElement } = await new BpmnModdle({ synthea: descriptor }).fromXML(xml);
    const results = await linter.lint(rootElement, { ...rc, extends: ['plugin:synthea/all'] });
    assert.ok(!('synthea/converter-errors' in results));
    return Object.entries(results).flatMap(([rule, list]) => list.map((r) => [rule, r.category, r.id]));
  };
  assert.deepEqual(await only(BAD[2].xml), [['synthea/number-ranges-valid', 'error', 'T']]);
  assert.deepEqual((await only(BAD[3].xml)).filter(([rule]) => rule === 'synthea/number-ranges-valid'), [['synthea/number-ranges-valid', 'error', 'f2'], ['synthea/number-ranges-valid', 'error', 'f3']]);
  assert.deepEqual((await only(BAD.find((row) => row.name === 'a negative age in an Age condition').xml)).filter(([, category]) => category === 'error'), [['synthea/number-ranges-valid', 'error', 'f2']]);
});

test('every message of the module finds its field in the properties panel, a range its high value', async () => {
  const { readFileSync } = await import('node:fs');
  const provider = readFileSync(new URL('../src/SyntheaPropertiesProvider.js', import.meta.url), 'utf8');
  const task = { id: 'A', businessObject: { $instanceOf: (t) => t === 'bpmn:Task' } };
  const owner = (stateTypeName) => ({ extensionElements: { values: [{ $type: 'synthea:StateTypeConfig', stateType: stateTypeName }] } });
  const entryOf = (config, code = 'VALUE_OUT_OF_RANGE') => valueProblems(config).map((p) => fieldOf({ code, message: p.message }, task));

  assert.deepEqual(entryOf({ $type: 'synthea:AllergyReaction', severityNone: 2, severityMild: 2, severityModerate: 2, severitySevere: 2 }), ['synthea-reaction-none', 'synthea-reaction-mild', 'synthea-reaction-moderate', 'synthea-reaction-severe']);
  assert.deepEqual(entryOf({ $type: 'synthea:DelayConfig', delayShape: 'RANGE', delayValue: '9', delayValueHigh: '2', delayUnit: 'day' }, 'TIME_UNIT_UNKNOWN'), ['synthea-delay-value-high', 'synthea-delay-unit']);
  assert.deepEqual(entryOf({ $type: 'synthea:ValueConfig', valueShape: 'RANGE', value: 9, valueHigh: 4 }), ['synthea-value-high']);
  assert.deepEqual(entryOf({ $type: 'synthea:ValueConfig', $parent: owner('Death'), value: -1, unit: 'year' }, 'VALUE_IMPLAUSIBLE'), ['synthea-value-value', 'synthea-value-unit']);
  assert.deepEqual(entryOf({ $type: 'synthea:PrescriptionConfig', refills: -1, dosageUnit: 'day', durationUnit: 'wk' }, 'time-unit-valid'), ['synthea-prescription-refills', 'synthea-prescription-dosage-unit', 'synthea-prescription-duration-unit']);
  // the fields of a condition have ids that depend on where the condition is: the Problems list only
  assert.deepEqual(entryOf({ $type: 'synthea:Condition', conditionType: 'Age', quantity: -5, unit: 'yrs' }), [undefined, undefined]);

  const all = [
    ...NUMBER_LIMITS.map((l) => l.field), ...ORDERED_PAIRS.map((p) => p.high), ...TIME_UNIT_FIELDS.map((u) => u.field)
  ].filter((field) => !['quantity', 'unit'].includes(field));
  for (const field of new Set(all)) {
    const id = FIELD.VALUE_OUT_OF_RANGE(task, `The x (${field}) is wrong.`);
    assert.ok(id, `${field} has no entry in the panel`);
    assert.ok(provider.includes(`'${id}'`) || provider.includes('`synthea-distribution-${parameter}`'), `${field}: no panel entry ${id}`);
  }
});
