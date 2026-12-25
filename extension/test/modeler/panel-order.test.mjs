// The sections of the group "Synthea" and their order, for every BPMN type and every state type it
// offers, as recorded in panel-order.json. One list decides the order for all elements
// (extension/src/properties-panel/groups/index.js), so a section moved there for one element moves
// for the others as well; this test shows for which. If a change is intended, rewrite the record with
// `UPDATE_GOLDEN=1 npm test` and review the diff.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';

const record = new URL('./panel-order.json', import.meta.url);

const ELEMENTS = ['Process', 'Start', 'Task', 'Rule', 'Decided', 'Timer', 'Throw', 'Call', 'Sub', 'Filled',
  'Gateway', 'Parallel', 'End', 'Flow', 'Note'];

// A section with a stored value is not hidden by a state type that does not read it, except where
// the state type alone decides. These types are stored on an element at once to see which is which.
const STORED = ['ProbabilityConfig', 'ConditionConfig', 'GuardConfig', 'DelayConfig', 'SubmoduleConfig', 'EncounterContext',
  'EncounterReference', 'CounterConfig', 'SetAttributeConfig', 'AssignToAttributeConfig', 'ReferencedByAttributeConfig',
  'SymptomConfig', 'ObservationConfig', 'ValueConfig', 'MedicationConfig', 'PrescriptionConfig', 'VaccineConfig',
  'SupplyItem', 'VitalSignConfig', 'AllergyConfig', 'AllergyReaction', 'CarePlanActivity', 'ImagingStudySeries',
  'ReportObservation'];

const shown = (modeler) => modeler.sections().map((section) => section.replace(/^synthea-/, '')).join(' ');

/**
 * The sections of an element for each state type it offers.
 *
 * @param {any} modeler - From `startModeler()`.
 * @param {string} id - Id of the element.
 * @returns {Promise<Record<string, string>>} State type → sections; an element without the field has the one key ''.
 */
async function sectionsOf(modeler, id) {
  await modeler.select(id);
  const select = () => modeler.entry('synthea-state-type-value')?.querySelector('select');
  if (!select()) return { '': shown(modeler) };
  const result = {};
  for (const { value } of [...select().options]) {
    await modeler.choose('synthea-state-type-value', value);
    await waitFor(() => select().value === value, { message: `the state type ${value} of ${id}` });
    result[value] = shown(modeler);
  }
  return result;
}

/**
 * Stores empty `synthea:` elements on an element, as one change.
 *
 * @param {any} modeler - From `startModeler()`.
 * @param {string} id - Id of the element.
 * @param {string[]} types - Names of the types, without the prefix.
 * @returns {void}
 */
function store(modeler, id, types) {
  const element = modeler.element(id);
  const factory = modeler.get('bpmnFactory');
  const values = [
    ...(element.businessObject.get('extensionElements')?.get('values') || []),
    ...types.map((type) => factory.create(`synthea:${type}`))
  ];
  modeler.get('modeling').updateProperties(element, { extensionElements: factory.create('bpmn:ExtensionElements', { values }) });
}

test('every element shows the recorded sections in the recorded order', async () => {
  const seen = {};

  const empty = await startModeler(DIAGRAM);
  for (const id of ELEMENTS) seen[id] = await sectionsOf(empty, id);
  await empty.destroy();

  const full = await startModeler(DIAGRAM);
  for (const id of ELEMENTS.filter((candidate) => !['Process', 'Parallel', 'Note'].includes(candidate))) {
    store(full, id, STORED);
    seen[`${id}, with every configuration stored`] = await sectionsOf(full, id);
  }
  await full.destroy();

  const special = await startModeler(DIAGRAM);
  for (const [id, field] of [['Flow', 'synthea-condition-type'], ['Gateway', 'synthea-guard-condition-type']]) {
    await special.select(id);
    await special.choose(field, 'And');
    seen[`${id}, with a condition that combines others`] = { '': shown(special) };
  }
  for (const id of ['Task', 'Rule', 'Timer', 'Throw', 'Gateway']) {
    store(special, id, ['DocumentationOnly']);
    await special.select(id);
    seen[`${id}, documentation only`] = { '': shown(special) };
  }
  await special.destroy();

  if (process.env.UPDATE_GOLDEN) writeFileSync(record, `${JSON.stringify(seen, null, 2)}\n`);
  assert.deepEqual(seen, JSON.parse(readFileSync(record, 'utf8')));
});
