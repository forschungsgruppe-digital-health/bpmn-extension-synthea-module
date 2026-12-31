// Every lint rule still reports its case in examples/invalid/invalid.bpmn, and no other element.
// `npm run lint:invalid` does not show that: it fails as long as one rule reports an error.
// Whether a rule reports an error or a warning is compared with the table of docs/lint-rules.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import plugin from '../lint/bpmnlint-plugin-synthea/index.js';
import { lintReports } from './lint-helper.mjs';

const DIAGRAM = 'examples/invalid/invalid.bpmn';

// The elements each rule reports, by id. A new rule needs a line here and a case in the diagram.
const REPORTED_BY = {
  'probability-sum-valid': ['Task_Branch'],
  'negate-requires-condition': ['Flow_Cond_Bad'],
  'guard-state-requires-guard-config': ['Gateway_Guard_NoConfig'],
  'guard-allow-requires-condition': ['Gateway_Guard_EmptyAllow', 'Gateway_Guard_EmptyAnd'],
  'callsubmodule-requires-submodule-config': ['CallActivity_NoSubmodule'],
  'delay-requires-shape': ['Delay_NoShape'],
  'encounter-reference-requires-condition-or-allergy-context': ['ConditionEnd_BadReference'],
  'wellness-consistent-within-encounter': ['EncounterB_Member1_Bad'],
  'counter-requires-action': ['Task_Counter_NoConfig'],
  'set-attribute-requires-attribute': ['Task_SetAttribute_NoConfig'],
  'assign-to-attribute-requires-valid-state': ['Procedure_AssignBad'],
  'delay-range-requires-high-value': ['Delay_Range_NoHigh'],
  'referenced-by-attribute-requires-valid-state': ['Procedure_ReferencedBad'],
  'referenced-by-attribute-matches-assign': ['ConditionEnd_ReferencedUnmatched', 'Task_ReferenceAndCode'],
  'encounter-class-consistent-within-encounter': ['EncounterB_Member1_Bad', 'EncounterD_Member1_Bad'],
  'attribute-name-lower-snake-case': ['Task_SetAttribute_BadName'],
  'gateway-branches-require-condition-or-probability': ['Gateway_BranchesNoConfig'],
  'encounter-code-complete-and-consistent': ['Task_EncounterCodePartial'],
  'value-range-requires-high-value': ['Task_ValueRangeNoHigh', 'Task_ValueHighOnExact'],
  'careplan-activity-requires-code-and-display': ['Task_CarePlanActivityPartial'],
  'state-code-complete': ['Task_CodeIncomplete', 'Task_CodeWrongSystem'],
  'alternatives-not-mixed': ['Task_SetTwoWays', 'Task_WellnessAndClass', 'Event_DelayHighOnExact', 'Task_ValueHighOnExact', 'Task_ReferenceAndCode'],
  'inclusive-branches-require-condition-or-probability': ['Gateway_InclusiveNoConfig'],
  'unique-element-names': ['Task_DuplicateName_2'],
  'exclusive-gateway-requires-default-flow': ['Gateway_NoDefaultFlow'],
  'time-unit-valid': ['Event_DelayBadUnit'],
  'condition-values-valid': ['Gateway_Guard_DateBoth'],
  'number-ranges-plausible': ['Task_DistributionReversed'],
  'number-ranges-valid': ['Event_DelayRangeReversed'],
  'code-format-plausible': ['Task_ReferenceAndCode'],
  'no-delay-after-death': ['Task_DeathThenDelay'],
  'observation-condition-needs-observation': ['Gateway_Guard_UnknownObservation'],

  // The converter's own checks: they find a problem in most of the cases above as well.
  'converter-errors': [
    'Task_Branch', 'Flow_Cond_Bad', 'Gateway_Guard_NoConfig', 'Gateway_Guard_EmptyAllow', 'Gateway_Guard_EmptyAnd',
    'CallActivity_NoSubmodule', 'Delay_NoShape', 'ConditionEnd_BadReference', 'EncounterB_Member2_Bad', 'EncounterD_Member2_Bad',
    'Task_Counter_NoConfig', 'Task_SetAttribute_NoConfig', 'Delay_Range_NoHigh', 'ConditionEnd_ReferencedUnmatched',
    'Task_EncounterCodePartial', 'Task_ValueRangeNoHigh', 'Task_CarePlanActivityPartial', 'Gateway_BranchesNoConfig',
    'Gateway_InclusiveNoConfig', 'Task_SetTwoWays', 'Task_WellnessAndClass', 'Event_DelayHighOnExact', 'Task_ValueHighOnExact',
    'Gateway_Guard_UnknownObservation', 'Task_DuplicateName_1', 'Task_DuplicateName_2'
  ],
  'converter-warnings': [
    'Procedure_AssignBad', 'Procedure_ReferencedBad', 'Task_ValueRangeNoHigh', 'Task_CarePlanActivityPartial',
    'Task_CodeIncomplete', 'Task_CodeWrongSystem', 'Task_ValueHighOnExact', 'Task_ReferenceAndCode'
  ]
};

const shortName = (rule) => rule.replace('synthea/', '');

// The rules index.js names. One that is only in `configs` counts too, because bpmnlint runs it.
const rules = new Set([plugin, ...Object.values(plugin.configs)].flatMap((part) => Object.keys(part.rules ?? {}).map(shortName)));
const reports = await lintReports(readFileSync(resolve(import.meta.dirname, '../..', DIAGRAM), 'utf8'));

for (const rule of rules) {
  test(`${rule} reports its case in invalid.bpmn`, () => {
    const expected = REPORTED_BY[rule] ?? [];
    const reported = [...new Set(reports.filter((r) => shortName(r.rule) === rule).map((r) => r.id))];
    const missing = expected.filter((id) => !reported.includes(id));
    const more = reported.filter((id) => !expected.includes(id));

    assert.ok(expected.length, `${rule} has no element in REPORTED_BY. If the rule is new, add an element that breaks it to ${DIAGRAM}, and a line with the id of that element. If it has a new name, rename its line.`);
    assert.ok(reported.length, `${rule} reports nothing in ${DIAGRAM}. Repair the rule, turn it on ("configs" in the index.js of the plugin), or add an element that breaks it.`);
    assert.ok(!missing.length, `${rule} does not report ${missing.join(', ')}. Repair the rule, or put the mistake back into the element. Change its line in REPORTED_BY only if the element has a new id, or if the rule is not meant to report it any more.`);
    assert.ok(!more.length, `${rule} also reports ${more.join(', ')}. If it should, add the id to its line in REPORTED_BY. If not, repair the rule, or change the element so that only its own rule reports it.`);
  });
}

test('every line of the table belongs to a rule of the plugin', () => {
  const unknown = Object.keys(REPORTED_BY).filter((rule) => !rules.has(rule));
  assert.deepEqual(unknown, [], `The index.js of the plugin has no rule ${unknown.join(', ')}. If the rule has a new name, rename its line in REPORTED_BY; if it is gone on purpose, delete the line.`);
});

// An error fails `npm run lint:valid` and so the gate; a warning does not. A rule that changes
// sides changes what the gate accepts, so the page and the plugin have to say the same.
test('each rule has the severity docs/lint-rules.md names', () => {
  const page = readFileSync(resolve(import.meta.dirname, '../../docs/lint-rules.md'), 'utf8');
  const named = [...page.matchAll(/^\| [^|]+ \| `([\w-]+)` \| (error|warning) \|/gm)]
    .map(([, rule, severity]) => [`synthea/${rule}`, severity === 'error' ? 'error' : 'warn']);
  const set = Object.assign({}, ...Object.values(plugin.configs).map((config) => config.rules));
  assert.ok(named.length, 'the table of docs/lint-rules.md has rows with a rule and a severity');
  assert.deepEqual(Object.fromEntries(named), set);
});
