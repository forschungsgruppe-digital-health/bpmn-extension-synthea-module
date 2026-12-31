// A choice in the panel that is taken back: what it had added is gone again, and what it had left
// alone is still there. The other tests of this folder make each choice once.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';

let m;
beforeEach(async () => { m = await startModeler(DIAGRAM); });
afterEach(() => m.destroy());

// The panel stores and draws after the event that caused it.
const soon = (check) => waitFor(() => { check(); return true; });
const box = (id) => waitFor(() => m.entry(id)?.querySelector('input[type="checkbox"]'));

test('"documentation only" ticked and unticked leaves the other settings of the element', async () => {
  await m.select('Decided');
  await m.open('synthea-documentation-only');
  (await box('synthea-documentation-only-switch')).click();
  await soon(() => assert.ok(m.extension('Decided', 'synthea:DocumentationOnly')));
  (await box('synthea-documentation-only-switch')).click();
  await soon(() => assert.equal(m.extension('Decided', 'synthea:DocumentationOnly'), undefined));
  assert.equal(m.extension('Decided', 'synthea:DecisionConfig')?.decisionRef, 'Decision_1');
});

test('"Names the ended entity by": the attribute and then the code again leaves no reference', async () => {
  await m.select('Task');
  await m.choose('synthea-state-type-value', 'ConditionEnd');
  await soon(() => assert.ok(m.sections().includes('synthea-code')));

  await m.open('synthea-referenced-by-attribute');
  await m.choose('synthea-referenced-by-attribute-mode', 'ATTRIBUTE');
  await soon(() => assert.ok(m.extension('Task', 'synthea:ReferencedByAttributeConfig')));
  await m.type('synthea-referenced-by-attribute-value', 'the_condition');
  await soon(() => assert.ok(!m.sections().includes('synthea-code'), 'no section "Code" beside the attribute'));

  await m.choose('synthea-referenced-by-attribute-mode', 'CODE');
  await soon(() => assert.equal(m.extension('Task', 'synthea:ReferencedByAttributeConfig'), undefined));
  await soon(() => assert.ok(m.sections().includes('synthea-code'), 'the section "Code" again'));
  assert.equal(m.extension('Task', 'synthea:StateTypeConfig').get('stateType'), 'ConditionEnd');
  assert.ok(!(await m.modeler.saveXML()).xml.includes('referencedByAttributeConfig'));
});

test('"Wellness encounter" ticked takes the class and the code of the encounter out of the file', async () => {
  await m.select('Task');
  await m.open('synthea-encounter-context');
  await m.type('synthea-encounter-context-id', 'visit');
  await m.choose('synthea-encounter-context-class', 'ambulatory');
  await m.choose('synthea-encounter-context-code-system', 'http://snomed.info/sct');
  await m.type('synthea-encounter-context-code', '185347001');
  await m.type('synthea-encounter-context-code-display', 'Encounter for problem');
  const context = () => m.extension('Task', 'synthea:EncounterContext');
  await soon(() => assert.deepEqual(
    ['encounterClass', 'encounterCodeSystem', 'encounterCode', 'encounterCodeDisplay'].map((name) => context().get(name)),
    ['ambulatory', 'http://snomed.info/sct', '185347001', 'Encounter for problem']
  ));

  (await box('synthea-encounter-context-wellness')).click();
  await soon(() => assert.equal(context().get('wellness'), true));
  assert.deepEqual(
    ['encounterClass', 'encounterCodeSystem', 'encounterCode', 'encounterCodeDisplay'].map((name) => context().get(name)),
    [undefined, undefined, undefined, undefined]
  );
  assert.equal(context().get('encounterId'), 'visit');
  assert.equal(m.entry('synthea-encounter-context-code'), null, 'the panel shows no field for the code');
  const { xml } = await m.modeler.saveXML();
  assert.match(xml, /<synthea:encounterContext encounterId="visit" wellness="true" \/>/);
});
