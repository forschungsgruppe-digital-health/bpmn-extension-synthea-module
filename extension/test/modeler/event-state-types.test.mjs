// The state types the panel offers on an intermediate event (`stateTypesOn` in
// extension/src/core/state-types.mjs): each of them can be completed there, and a saved diagram keeps
// the value of one that is not offered.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';
import { REQUIRED_FIELDS } from '../../src/core/state-types.mjs';

// The entry of the panel that fills a field Synthea requires (`required` in core/state-types.mjs).
// `codes` of an end state has an alternative: the reference to an attribute. `exact` and `range` of a
// Delay have a section of their own, which an intermediate event always shows (see `entriesOf`).
const ENTRIES_OF = {
  action: ['synthea-counter-action'],
  allergy_type: ['synthea-allergy-type'],
  allow: ['synthea-guard-condition-type'],
  attribute: ['synthea-set-attribute-value', 'synthea-counter-attribute'],
  category: ['synthea-observation-category', 'synthea-allergy-category'],
  code: ['synthea-code-value'],
  codes: ['synthea-code-value'],
  exact: ['synthea-value-shape'],
  observations: ['synthea-report-observations-list'],
  procedure_code: ['synthea-code-value'],
  range: ['synthea-value-shape'],
  referenced_by_attribute: ['synthea-referenced-by-attribute-mode'],
  series: ['synthea-series-body-site-code'],
  submodule: ['synthea-submodule-ref'],
  supplies: ['synthea-supply-code'],
  symptom: ['synthea-symptom-name'],
  unit: ['synthea-value-unit'],
  vital_sign: ['synthea-vital-sign-name']
};

const entriesOf = (stateType, field) =>
  stateType === 'Delay' && ['exact', 'range'].includes(field) ? ['synthea-delay-shape'] : ENTRIES_OF[field] ?? [];

let modeler;
afterEach(() => modeler.destroy());

const select = () => modeler.entry('synthea-state-type-value').querySelector('select');
const offered = () => [...select().options].map((option) => option.value).filter(Boolean);

for (const id of ['Throw', 'Timer']) {
  test(`${id}: every field Synthea requires for an offered state type has an entry in the panel`, async () => {
    modeler = await startModeler(DIAGRAM);
    await modeler.select(id);
    const missing = [];
    for (const stateType of offered()) {
      await modeler.choose('synthea-state-type-value', stateType);
      if (stateType.startsWith('Observation') || stateType === 'VitalSign') await modeler.choose('synthea-value-shape', 'EXACT'); // shows the unit
      for (const need of REQUIRED_FIELDS[stateType] ?? []) {
        const entries = [need].flat().flatMap((field) => entriesOf(stateType, field));
        if (!entries.some((entry) => modeler.entry(entry))) missing.push(`${stateType}: ${[need].flat().join(' or ')}`);
      }
    }
    assert.deepEqual(missing, []);
  });
}

test('an intermediate event offers no state type that belongs to another element', async () => {
  modeler = await startModeler(DIAGRAM);
  await modeler.select('Throw');
  for (const stateType of ['Initial', 'Terminal', 'Guard', 'CallSubmodule']) assert.ok(!offered().includes(stateType), stateType);
  for (const stateType of ['Delay', 'Counter', 'SetAttribute', 'ConditionOnset']) assert.ok(offered().includes(stateType), stateType);
});

test('a saved state type that is not offered is still shown, and goes with the next choice', async () => {
  const saved = DIAGRAM.replace('<bpmn:intermediateThrowEvent id="Throw" />', `<bpmn:intermediateThrowEvent id="Throw">
      <bpmn:extensionElements><synthea:stateTypeConfig stateType="Guard" /></bpmn:extensionElements>
    </bpmn:intermediateThrowEvent>`);
  assert.notEqual(saved, DIAGRAM);
  modeler = await startModeler(saved);
  await modeler.select('Throw');
  assert.equal(select().value, 'Guard');
  assert.match((await modeler.modeler.saveXML()).xml, /stateType="Guard"/);
  await modeler.choose('synthea-state-type-value', 'Simple');
  assert.ok(!offered().includes('Guard'));
});
