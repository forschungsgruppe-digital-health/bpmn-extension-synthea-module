// The sections of the group "Synthea" in a real modeler (extension/src/SyntheaPropertiesProvider.js):
// which ones each BPMN element gets, and how they follow the chosen state type. The expected sections
// are read from the matrix in docs/extension-matrix.md, so the page and the panel cannot drift apart.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startModeler } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';

const root = resolve(import.meta.dirname, '../../..');

// The section that shows a `synthea:` type of the matrix.
const SECTION_OF = {
  StateTypeConfig: 'synthea-state-type',
  ProbabilityConfig: 'synthea-probability',
  ConditionConfig: 'synthea-condition',
  GuardConfig: 'synthea-guard',
  DelayConfig: 'synthea-delay',
  SubmoduleConfig: 'synthea-submodule',
  DecisionConfig: 'synthea-decision',
  EncounterContext: 'synthea-encounter-context',
  EncounterReference: 'synthea-encounter-reference',
  CounterConfig: 'synthea-counter',
  SetAttributeConfig: 'synthea-set-attribute',
  AssignToAttributeConfig: 'synthea-assign-to-attribute',
  ReferencedByAttributeConfig: 'synthea-referenced-by-attribute',
  SymptomConfig: 'synthea-symptom',
  ObservationConfig: 'synthea-observation',
  ValueConfig: 'synthea-value',
  MedicationConfig: 'synthea-medication',
  PrescriptionConfig: 'synthea-prescription',
  PrescriptionInstruction: 'synthea-prescription',
  VaccineConfig: 'synthea-vaccine',
  SupplyItem: 'synthea-supply',
  VitalSignConfig: 'synthea-vital-sign',
  AllergyConfig: 'synthea-allergy',
  AllergyReaction: 'synthea-allergy-reaction',
  CarePlanActivity: 'synthea-careplan-activity',
  ImagingStudySeries: 'synthea-imaging-series',
  ReportObservation: 'synthea-report-observations'
};

// Sections without a row of their own: the code is part of `StateTypeConfig`, and
// `DocumentationOnly` is described below the matrix.
const NO_ROW = ['synthea-code', 'synthea-documentation-only'];

// The elements of the test diagram that stand for a column of the matrix.
const ELEMENTS_OF = {
  'Start event': ['Start'],
  'End event': ['End'],
  'Task': ['Task', 'Rule'],
  'Interm. event': ['Timer', 'Throw'],
  'Call activity': ['Call'],
  'Sub-process': ['Sub', 'Filled'],
  'Gateway': ['Gateway'],
  'Sequence flow': ['Flow'],
  'Text annot.': ['Note']
};
const STATE_TYPE_COLUMN = 'Panel shows it only for state type';

/**
 * The matrix of docs/extension-matrix.md.
 *
 * @returns {{ type: string, cells: Record<string, string> }[]} One entry per row, its cells by column title.
 */
function readMatrix() {
  const lines = readFileSync(resolve(root, 'docs/extension-matrix.md'), 'utf8').split('\n');
  const start = lines.findIndex((line) => line.startsWith('| `synthea:` type |'));
  assert.notEqual(start, -1, 'docs/extension-matrix.md has no matrix');
  const cellsOf = (line) => line.split('|').slice(1, -1).map((cell) => cell.trim());
  const titles = cellsOf(lines[start]);
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break;
    const cells = cellsOf(line);
    rows.push({ type: /`(\w+)`/.exec(cells[0])[1], cells: Object.fromEntries(titles.map((title, i) => [title, cells[i]])) });
  }
  return rows;
}

const matrix = readMatrix();
const offered = (row, column) => /\bP\b/.test(row.cells[column]);
const stateTypesOf = (row) => [...row.cells[STATE_TYPE_COLUMN].matchAll(/`(\w+)`/g)].map((match) => match[1]);

// A modeler of its own for every test: a choice in the panel changes the diagram.
let modeler;
beforeEach(async () => { modeler = await startModeler(DIAGRAM); });
afterEach(() => modeler.destroy());

/**
 * The state types the State Type field of the selected element offers ('' is "none").
 *
 * @returns {string[]}
 */
function offeredStateTypes() {
  const select = modeler.entry('synthea-state-type-value')?.querySelector('select');
  return select ? [...select.options].map((option) => option.value) : [];
}

/**
 * The sections an element shows for each state type it offers.
 *
 * @param {string} id - Id of the element.
 * @returns {Promise<Map<string, string[]>>} State type → sections; an element without the field has the one key ''.
 */
async function sectionsByStateType(id) {
  await modeler.select(id);
  const start = offeredStateTypes().length ? modeler.entry('synthea-state-type-value').querySelector('select').value : '';
  const result = new Map([[start, modeler.sections()]]);
  for (const stateType of offeredStateTypes()) {
    if (stateType === start) continue;
    await modeler.choose('synthea-state-type-value', stateType);
    result.set(stateType, modeler.sections());
  }
  if (offeredStateTypes().length) await modeler.choose('synthea-state-type-value', start);
  return result;
}

test('the matrix names every type once, and the test knows the section of each', () => {
  const types = matrix.map((row) => row.type);
  assert.deepEqual(types.filter((type, i) => types.indexOf(type) !== i), [], 'a type has two rows');
  assert.deepEqual(types.filter((type) => !SECTION_OF[type]), [], 'a row of the matrix has no section in SECTION_OF');
  assert.deepEqual(Object.keys(SECTION_OF).filter((type) => !types.includes(type)), [], 'SECTION_OF names a type the matrix does not');
  assert.deepEqual(Object.keys(matrix[0].cells).slice(1, -1), Object.keys(ELEMENTS_OF));
});

for (const [column, ids] of Object.entries(ELEMENTS_OF)) {
  test(`${column}: the panel offers the sections the matrix marks with P, whatever the state type`, async () => {
    const shown = new Set();
    for (const id of ids) {
      for (const sections of (await sectionsByStateType(id)).values()) sections.forEach((section) => shown.add(section));
    }
    const expected = new Set(matrix.filter((row) => offered(row, column)).map((row) => SECTION_OF[row.type]));
    const known = [...Object.values(SECTION_OF), ...NO_ROW];
    assert.deepEqual([...shown].filter((section) => !known.includes(section)), [], 'a section the matrix does not describe');
    assert.deepEqual([...shown].filter((section) => !NO_ROW.includes(section)).sort(), [...expected].sort());
  });
}

test('a section the matrix limits to state types shows for exactly those state types', async () => {
  const limited = matrix.filter((row) => stateTypesOf(row).length);
  for (const [column, ids] of Object.entries(ELEMENTS_OF)) {
    // A sub-process with content never names a module (footnote 4 of the matrix; tested below).
    for (const id of ids.filter((candidate) => candidate !== 'Filled')) {
      const byStateType = await sectionsByStateType(id);
      for (const row of limited.filter((candidate) => offered(candidate, column))) {
        for (const [stateType, sections] of byStateType) {
          if (!stateType) continue;
          assert.equal(sections.includes(SECTION_OF[row.type]), stateTypesOf(row).includes(stateType),
            `${row.type} on ${id} with state type ${stateType}`);
        }
      }
    }
  }
});

test('a task: choosing a state type shows its sections and hides those of the others', async () => {
  await modeler.select('Task');
  const general = ['synthea-state-type', 'synthea-encounter-context'];

  // Without a state type the converter infers one, so nothing that could apply is hidden.
  assert.deepEqual(modeler.sections(), [...general, 'synthea-counter', 'synthea-set-attribute',
    'synthea-assign-to-attribute', 'synthea-referenced-by-attribute', 'synthea-documentation-only']);

  await modeler.choose('synthea-state-type-value', 'Counter');
  assert.deepEqual(modeler.sections(), [...general, 'synthea-counter', 'synthea-documentation-only']);
  assert.equal(modeler.extension('Task', 'synthea:StateTypeConfig').get('stateType'), 'Counter');

  await modeler.choose('synthea-state-type-value', 'ConditionOnset');
  assert.deepEqual(modeler.sections(), ['synthea-state-type', 'synthea-code', 'synthea-encounter-context',
    'synthea-assign-to-attribute', 'synthea-encounter-reference', 'synthea-documentation-only']);

  await modeler.choose('synthea-state-type-value', 'MedicationOrder');
  assert.deepEqual(modeler.sections(), ['synthea-state-type', 'synthea-code', 'synthea-encounter-context',
    'synthea-assign-to-attribute', 'synthea-medication', 'synthea-prescription', 'synthea-documentation-only']);

  await modeler.choose('synthea-state-type-value', '');
  assert.equal(modeler.extension('Task', 'synthea:StateTypeConfig').get('stateType'), undefined);
  assert.equal(modeler.sections().includes('synthea-medication'), false);
});

test('an element with a fixed state type shows it without storing it, and offers no empty choice', async () => {
  for (const [id, stateType, choices] of [
    ['End', 'Terminal', ['Terminal', 'Death']],
    ['Call', 'CallSubmodule', ['CallSubmodule']],
    ['Timer', 'Delay', null]
  ]) {
    await modeler.select(id);
    assert.equal(modeler.entry('synthea-state-type-value').querySelector('select').value, stateType, id);
    assert.equal(offeredStateTypes().includes(''), false, id);
    if (choices) assert.deepEqual(offeredStateTypes(), choices, id);
    assert.equal(modeler.extension(id, 'synthea:StateTypeConfig'), undefined, id);
  }
});

test('a business rule task with a decision shows the decision and nothing else of a task', async () => {
  await modeler.select('Decided');
  assert.deepEqual(modeler.sections(), ['synthea-decision', 'synthea-documentation-only']);
  await modeler.select('Rule');
  assert.equal(modeler.sections()[0], 'synthea-decision');
  assert.ok(modeler.sections().includes('synthea-state-type'));
});

test('a sub-process names a module only while it is empty; a call activity always does', async () => {
  await modeler.select('Sub');
  assert.ok(modeler.sections().includes('synthea-submodule'));
  await modeler.select('Filled');
  assert.equal(modeler.sections().includes('synthea-submodule'), false);
  await modeler.select('Call');
  assert.ok(modeler.sections().includes('synthea-submodule'));
});

test('an element the extension has nothing for gets no group "Synthea"', async () => {
  for (const id of ['Parallel', 'Note']) {
    await modeler.select(id);
    assert.equal(modeler.group(), null, id);
  }
});

test('the switch "Documentation Only" hides every other section and brings them back', async () => {
  await modeler.select('Gateway');
  const before = modeler.sections();
  assert.deepEqual(before, ['synthea-state-type', 'synthea-guard', 'synthea-documentation-only']);
  await modeler.open('synthea-documentation-only');
  const toggle = () => modeler.panel.querySelector('[data-entry-id^="synthea-documentation-only"] input[type="checkbox"]');
  toggle().click();
  await new Promise((done) => { setTimeout(done, 0); });
  assert.deepEqual(modeler.sections(), ['synthea-documentation-only']);
  assert.ok(modeler.extension('Gateway', 'synthea:DocumentationOnly'));
  modeler.get('commandStack').undo();
  await modeler.select('Gateway');
  assert.deepEqual(modeler.sections(), before);
});

test('a condition that combines others shows three sub-conditions, each with the fields of its type', async () => {
  for (const [id, prefix, type, read] of [
    ['Flow', 'synthea-condition', 'synthea:ConditionConfig', 'condition'],
    ['Gateway', 'synthea-guard-condition', 'synthea:GuardConfig', 'allow']
  ]) {
    await modeler.select(id);
    const nested = () => modeler.sections().filter((section) => section.includes('-nested-'));
    const slots = [0, 1, 2].map((index) => `${prefix}-nested-${index}`);
    await modeler.choose(`${prefix}-type`, 'Age');
    assert.deepEqual(nested(), [], `${id}: a condition of its own has no sub-conditions`);
    await modeler.choose(`${prefix}-type`, 'And');
    assert.deepEqual(nested(), slots, id);
    assert.deepEqual(slots.map((slot) => modeler.entry(`synthea-section-${slot}@${id}`).querySelector('.bio-properties-panel-collapsible-entry-header').textContent),
      ['Sub-condition 1', 'Sub-condition 2', 'Sub-condition 3']);

    // a slot is filled after the ones before it, which are created empty
    await modeler.choose(`${slots[1]}-type`, 'Gender');
    assert.equal(modeler.entry(`${slots[1]}-attribute`), null);
    await modeler.type(`${slots[1]}-gender`, 'F');
    const conditions = modeler.extension(id, type).get(read).get('conditions');
    assert.deepEqual(conditions.map((condition) => [condition.get('conditionType'), condition.get('gender')]), [[undefined, undefined], ['Gender', 'F']]);

    await modeler.choose(`${prefix}-type`, 'Age');
    assert.deepEqual(nested(), [], `${id}: the sections go with the type`);
  }
});
