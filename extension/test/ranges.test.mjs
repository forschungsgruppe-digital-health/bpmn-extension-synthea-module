// One table for the limits of numbers and units of time (extension/src/core/ranges.mjs): each bad
// value gets the same verdict from the converter, from the lint and, where the field has a check of
// its own, from the properties panel. An error means the module is not written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrap, start, end, task, timer, flow, gateway, stateType, cond, convertOne } from './helpers.mjs';
import { lintReports } from './lint-helper.mjs';
import { fieldError, isHardLimit } from '../src/fieldValidation.js';
import { NUMBER_LIMITS, ORDERED_PAIRS, TIME_UNIT_FIELDS, TIME_UNITS, valueProblems } from '../src/core/ranges.mjs';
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
// panel: the field of the properties panel that checks the value itself, [type, property, text]
const BAD = [
  // the four rows of the issue
  { name: 'a negative delay', xml: withTimer(delay('delayShape="EXACT" delayValue="-5" delayUnit="days"')), expect: [['VALUE_OUT_OF_RANGE', 'T', 'delayValue']], panel: ['synthea:DelayConfig', 'delayValue', '-5'] },
  { name: 'a unit of time Synthea does not know', xml: withTimer(delay('delayShape="EXACT" delayValue="5" delayUnit="fortnights"')), expect: [['TIME_UNIT_UNKNOWN', 'T', 'delayUnit']] },
  { name: 'a delay range from 9 to 2', xml: withTimer(delay('delayShape="RANGE" delayValue="9" delayValueHigh="2" delayUnit="days"')), expect: [['VALUE_OUT_OF_RANGE', 'T', 'delayValueHigh']] },
  { name: 'the probabilities 7 and -1 on two flows', xml: withFlows(probability('probability="7"'), probability('probability="-1"')), expect: [['VALUE_OUT_OF_RANGE', 'f2', 'probability'], ['VALUE_OUT_OF_RANGE', 'f3', 'probability']], panel: ['synthea:ProbabilityConfig', 'probability', '7'] },
  // the other limits Synthea cannot go beyond
  { name: 'a negative high value of a delay', xml: withTimer(delay('delayShape="RANGE" delayValue="-9" delayValueHigh="-2" delayUnit="days"')), expect: [['VALUE_OUT_OF_RANGE', 'T', 'delayValue'], ['VALUE_OUT_OF_RANGE', 'T', 'delayValueHigh']], panel: ['synthea:DelayConfig', 'delayValueHigh', '-2'] },
  { name: 'a probability default above 1', xml: withFlows(probability('probabilityKind="ATTRIBUTE" probabilityAttribute="p" probabilityDefault="2"'), ''), expect: [['VALUE_OUT_OF_RANGE', 'f2', 'probabilityDefault']], panel: ['synthea:ProbabilityConfig', 'probabilityDefault', '2'] },
  { name: 'an allergy reaction severity above 1', xml: withState(`${stateType('AllergyOnset')}<synthea:allergyReaction code="1" codeDisplay="x" severityMild="1.5"/>`), expect: [['VALUE_OUT_OF_RANGE', 'A', 'severityMild']], panel: ['synthea:AllergyReaction', 'severityMild', '1.5'] },
  { name: 'a value range from 9 to 4', xml: withState(`${stateType('Symptom')}<synthea:symptomConfig symptom="Cough"/><synthea:valueConfig valueShape="RANGE" value="9" valueHigh="4"/>`), expect: [['VALUE_OUT_OF_RANGE', 'A', 'valueHigh']] },
  { name: 'a unit of time in upper case', xml: withTimer(delay('delayShape="EXACT" delayValue="5" delayUnit="Days"')), expect: [['TIME_UNIT_UNKNOWN', 'T', 'delayUnit']] },
  { name: 'the unit of an Age condition', xml: withCondition('<synthea:condition conditionType="Age" operator="&gt;" quantity="5" unit="yrs"/>'), expect: [['TIME_UNIT_UNKNOWN', 'f2', 'unit']] },
  { name: 'the unit of the time until death', xml: withState(`${stateType('Death')}<synthea:valueConfig valueShape="EXACT" value="3" unit="year"/>`), expect: [['TIME_UNIT_UNKNOWN', 'A', 'unit']] },
  { name: 'the units of a prescription', xml: prescription('dosageUnit="day" durationUnit="wks"'), expect: [['TIME_UNIT_UNKNOWN', 'A', 'dosageUnit'], ['TIME_UNIT_UNKNOWN', 'A', 'durationUnit']] },
  // implausible, but not rejected by Synthea: warnings
  { name: 'a negative number of refills', xml: prescription('refills="-1"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'refills']], panel: ['synthea:PrescriptionConfig', 'refills', '-1'] },
  { name: 'a dosage amount of 0', xml: prescription('dosageAmount="0"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'dosageAmount']], panel: ['synthea:PrescriptionConfig', 'dosageAmount', '0'] },
  { name: 'a dosage frequency and period below 0', xml: prescription('dosageFrequency="-2" dosagePeriod="-1"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'dosageFrequency'], ['VALUE_IMPLAUSIBLE', 'A', 'dosagePeriod']], panel: ['synthea:PrescriptionConfig', 'dosagePeriod', '-1'] },
  { name: 'a negative prescription duration', xml: prescription('durationQuantity="-3"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'durationQuantity']], panel: ['synthea:PrescriptionConfig', 'durationQuantity', '-3'] },
  { name: 'a negative time until death', xml: withState(`${stateType('Death')}<synthea:valueConfig valueShape="EXACT" value="-3" unit="years"/>`), expect: [['VALUE_IMPLAUSIBLE', 'A', 'value']] },
  { name: 'a uniform distribution from 5 to 2', xml: setAttribute('distribution="UNIFORM" distributionLow="5" distributionHigh="2"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'distributionHigh']] },
  { name: 'a Gaussian distribution with a negative standard deviation and min above max', xml: setAttribute('distribution="GAUSSIAN" distributionMean="1" distributionStandardDeviation="-1" distributionMin="4" distributionMax="3"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'distributionStandardDeviation'], ['VALUE_IMPLAUSIBLE', 'A', 'distributionMax']] },
  { name: 'an exponential distribution with a mean of 0', xml: setAttribute('distribution="EXPONENTIAL" distributionMean="0"'), expect: [['VALUE_IMPLAUSIBLE', 'A', 'distributionMean']] }
];

const GOOD = [
  { name: 'a delay of 0 and of 2.5', xml: withTimer(delay('delayShape="RANGE" delayValue="0" delayValueHigh="2.5" delayUnit="hours"')) },
  { name: 'the probabilities 0 and 1', xml: withFlows(probability('probability="0"'), probability('probability="1"')), panel: ['synthea:ProbabilityConfig', 'probability', '1'] },
  { name: 'a value range of one number', xml: withState(`${stateType('Symptom')}<synthea:symptomConfig symptom="Cough"/><synthea:valueConfig valueShape="RANGE" value="4" valueHigh="4"/>`) },
  { name: 'a Symptom value of 250 and a unit of measurement', xml: withState(`${stateType('Observation')}<synthea:valueConfig valueShape="EXACT" value="-250" unit="mg/dL"/>`) },
  { name: 'a prescription', xml: prescription('refills="0" dosageAmount="0.5" dosageFrequency="2" dosagePeriod="1" dosageUnit="days" durationQuantity="0" durationUnit="weeks"'), panel: ['synthea:PrescriptionConfig', 'refills', '0'] },
  { name: 'a delay that is not a range ignores an old high value below the low one', xml: withTimer(delay('delayShape="EXACT" delayValue="9" delayUnit="days"')) }
];

const LEVEL = { VALUE_OUT_OF_RANGE: 'error', TIME_UNIT_UNKNOWN: 'error', VALUE_IMPLAUSIBLE: 'warning' };
// the lint rule that reports each code, and the category bpmnlint gives it
const LINT_RULE = { VALUE_OUT_OF_RANGE: ['synthea/converter-errors', 'error'], TIME_UNIT_UNKNOWN: ['synthea/time-unit-valid', 'error'], VALUE_IMPLAUSIBLE: ['synthea/number-ranges-plausible', 'warn'] };
const VALUE_RULES = ['synthea/time-unit-valid', 'synthea/number-ranges-plausible'];

// The lint reports of the table's kind: those of the two value rules, and the converter's messages with one of the codes.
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
      const [type, field, value] = panel;
      assert.equal(typeof fieldError(type, field, value), 'string');
      assert.equal(isHardLimit(type, field), LEVEL[expect[0][0]] === 'error');
    });
  }
}

for (const { name, xml, panel } of GOOD) {
  test(`${name}: accepted by the converter, the lint and the panel`, async () => {
    const { diagnostics } = await convertOne(xml, { strict: true });
    assert.deepEqual(diagnostics.items.filter((i) => CODES.includes(i.code)), []);
    assert.deepEqual(await lintFindings(xml), []);
    if (panel) assert.equal(fieldError(...panel), null);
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
  const missing = fields.filter((field) => !covered.has(field) && !/^severity|^valueHigh$/.test(field));
  assert.deepEqual(missing, [], 'add a row to BAD for each new limit');
});

test('the properties panel has every limit that does not depend on the element', async () => {
  const { readFileSync } = await import('node:fs');
  const provider = readFileSync(new URL('../src/SyntheaPropertiesProvider.js', import.meta.url), 'utf8');
  const TYPE_CONST = { 'synthea:ProbabilityConfig': 'PROBABILITY_TYPE', 'synthea:AllergyReaction': 'ALLERGY_REACTION_TYPE', 'synthea:DelayConfig': 'DELAY_TYPE', 'synthea:PrescriptionConfig': 'PRESCRIPTION_TYPE' };
  for (const { type, field } of NUMBER_LIMITS.filter((l) => !l.when)) {
    const call = new RegExp(`(limited|fieldError)\\(${TYPE_CONST[type]}, '${field}'`);
    assert.match(provider, call, `${type}.${field} has a limit, but its field in the panel does not ask for it`);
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
