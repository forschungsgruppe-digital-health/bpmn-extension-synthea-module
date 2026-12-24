// One source for the enumerations and for the groups of state types: the descriptor
// (extension/model/synthea.json) holds the values, extension/src/core/state-types.mjs what each
// state type is. The properties panel, the converter and the lint rules ask these two and keep no
// list of their own. The first test reads the sources, so a list typed a second time fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const descriptor = JSON.parse(read('extension/model/synthea.json'));
const enumerations = descriptor.types.filter((t) => t.isEnum).map((t) => ({ name: t.name, values: t.literalValues.map((l) => l.name) }));

// The files that are the one place: what a state type is, and which condition types combine others.
const REGISTRIES = ['extension/src/core/state-types.mjs', 'extension/src/core/condition-types.mjs'];

const sources = ['extension/src', 'extension/lint/bpmnlint-plugin-synthea']
  .flatMap((dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.m?js$/.test(entry.name) && !entry.parentPath.includes('node_modules'))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split('\\').join('/')))
  .sort();

const STRING = '(?:\'(?:[^\'\\\\\\n]|\\\\.)*\'|"(?:[^"\\\\\\n]|\\\\.)*")';
const LIST = new RegExp(`\\[\\s*(${STRING}(?:\\s*,\\s*${STRING})+)\\s*,?\\s*\\]`, 'g');

/**
 * The lists of two or more strings in a source text whose entries are all values of one enumeration.
 *
 * @param {string} text the source
 * @returns {{line: number, enumeration: string, values: string[]}[]} one entry per list
 */
function repeatedLists(text) {
  const found = [];
  for (const match of text.matchAll(LIST)) {
    const values = [...match[1].matchAll(new RegExp(STRING, 'g'))].map((m) => m[0].slice(1, -1));
    const enumeration = enumerations.find((e) => values.every((v) => e.values.includes(v)));
    if (enumeration) found.push({ line: text.slice(0, match.index).split('\n').length, enumeration: enumeration.name, values });
  }
  return found;
}

test('the check finds a list of enumeration values, and leaves other lists alone', () => {
  assert.deepEqual(repeatedLists('const A = [\'EXACT\', "RANGE"];\nconst B = new Set([\n  \'Simple\',\n  \'Guard\',\n]);'), [
    { line: 1, enumeration: 'DelayShape', values: ['EXACT', 'RANGE'] },
    { line: 2, enumeration: 'StateType', values: ['Simple', 'Guard'] }
  ]);
  assert.deepEqual(repeatedLists('const C = [\'low\', \'high\']; const D = [\'EXACT\']; const E = [\'EXACT\', \'other\'];'), []);
});

test('the sources are read', () => {
  assert.ok(sources.includes('extension/src/SyntheaPropertiesProvider.js'));
  assert.ok(sources.includes('extension/src/converter/emit.mjs'));
  assert.ok(sources.includes('extension/lint/bpmnlint-plugin-synthea/rules/assign-to-attribute-requires-valid-state.js'));
  for (const file of REGISTRIES) assert.ok(sources.includes(file), `${file} is missing`);
});

test('no enumeration value of the descriptor is typed a second time as a list', () => {
  const repeated = sources
    .filter((file) => !REGISTRIES.includes(file))
    .flatMap((file) => repeatedLists(read(file)).map((hit) => `${file}:${hit.line} repeats ${hit.enumeration}: ${hit.values.join(', ')}`));
  assert.deepEqual(repeated, [], 'take the list from extension/src/core/enums.mjs or extension/src/core/state-types.mjs');
});

test('enums.mjs gives the values of the descriptor, and refuses a name it does not have', async () => {
  const { enumValues, typeName } = await import('../src/core/enums.mjs');
  for (const e of enumerations) assert.deepEqual(enumValues(e.name), e.values);
  assert.throws(() => enumValues('NoSuchEnumeration'), /NoSuchEnumeration/);
  assert.throws(() => enumValues('DelayConfig'), /DelayConfig/);
  assert.equal(typeName('DelayConfig'), 'synthea:DelayConfig');
  assert.throws(() => typeName('NoSuchType'), /NoSuchType/);
  assert.throws(() => typeName('DelayShape'), /DelayShape/);
});

test('the registry has one entry per state type of the descriptor, in the same order', async () => {
  const { STATE_TYPES } = await import('../src/core/state-types.mjs');
  assert.deepEqual(Object.keys(STATE_TYPES), enumerations.find((e) => e.name === 'StateType').values);
});

test('the registry names only what the descriptor, the value lists and Synthea have', async () => {
  const { STATE_TYPES, ELEMENT_KINDS } = await import('../src/core/state-types.mjs');
  const { engine } = JSON.parse(read('tools/synthea-version.json'));
  const values = JSON.parse(read('extension/model/synthea.values.json'));
  const { systemName } = await import('../src/converter/codes.mjs');
  const systems = Object.keys(values.patterns.codeSystems).map(systemName);
  const types = descriptor.types.filter((t) => !t.isEnum).map((t) => t.name);
  const snake = (name) => name.replace(/(?<=[a-z])(?=[A-Z])/g, '_').toLowerCase();
  // The engine's state has `assignToAttribute`, but the States wiki does not document it for the
  // state, and the converter does not write it.
  const ASSIGN_NOT_READ = { Procedure: 'not on the wiki page of the state' };
  const KEYS = ['elements', 'ownElement', 'inferredOn', 'offered', 'configs', 'codeSystems', 'required', 'needsEncounter', 'targetEncounter', 'closesEncounter', 'passThrough', 'endOf'];

  for (const [name, entry] of Object.entries(STATE_TYPES)) {
    assert.ok(name in engine.states, `${name} is not a state of Synthea ${engine.version ?? ''}`);
    for (const key of Object.keys(entry)) assert.ok(KEYS.includes(key), `${name}.${key} is not a key of the registry`);
    for (const kind of [...(entry.elements ?? []), ...(entry.inferredOn ?? [])]) assert.ok(ELEMENT_KINDS.includes(kind), `${name}: ${kind} is not a kind of element`);
    for (const config of entry.configs ?? []) assert.ok(types.includes(config), `${name}: ${config} is not a type of the descriptor`);
    for (const system of entry.codeSystems ?? []) assert.ok(systems.includes(system), `${name}: ${system} is not a code system of synthea.values.json`);
    // a required field is a field of the Synthea state (the engine's Java name in camelCase)
    const fields = engine.states[name].map(snake);
    for (const field of (entry.required ?? []).flat()) assert.ok(fields.includes(field), `${name}: Synthea ${name} has no field ${field}`);
    if (entry.endOf) {
      assert.ok(entry.endOf.start in STATE_TYPES, `${name}: ${entry.endOf.start} is not a state type`);
      assert.ok(fields.includes(entry.endOf.field), `${name}: Synthea ${name} has no field ${entry.endOf.field}`);
      assert.ok(fields.includes('referenced_by_attribute'), name);
      assert.ok((STATE_TYPES[entry.endOf.start].configs ?? []).includes('AssignToAttributeConfig'), `${entry.endOf.start} assigns no attribute`);
    }
    // what the registry says about attributes and the encounter is what the engine's state has
    assert.equal((entry.configs ?? []).includes('AssignToAttributeConfig'), fields.includes('assign_to_attribute') && !(name in ASSIGN_NOT_READ), `${name}: assign_to_attribute`);
    assert.equal((entry.configs ?? []).includes('ReferencedByAttributeConfig'), fields.includes('referenced_by_attribute'), `${name}: referenced_by_attribute`);
    assert.equal(!!entry.targetEncounter, fields.includes('target_encounter'), `${name}: target_encounter`);
  }
  for (const name of Object.keys(ASSIGN_NOT_READ)) assert.ok(engine.states[name].includes('assignToAttribute'), `${name}: remove it from ASSIGN_NOT_READ`);
});

test('the groups are derived from the registry', async () => {
  const s = await import('../src/core/state-types.mjs');
  assert.deepEqual(s.assigning(), ['ConditionOnset', 'AllergyOnset', 'MedicationOrder', 'CarePlanStart', 'Device']);
  assert.deepEqual(s.referencing(), ['ConditionEnd', 'AllergyEnd', 'MedicationEnd', 'CarePlanEnd', 'DeviceEnd', 'Death']);
  assert.deepEqual(s.targetingEncounter(), ['ConditionOnset', 'AllergyOnset']);
  assert.deepEqual(s.needingEncounter(), ['MedicationOrder', 'CarePlanStart', 'Procedure', 'ImagingStudy', 'Device', 'SupplyList', 'Observation', 'MultiObservation', 'DiagnosticReport', 'Vaccine']);
  assert.deepEqual(s.passingThrough(), ['Simple', 'SetAttribute', 'Counter']);
  assert.deepEqual(s.closingEncounter(), ['Terminal', 'CallSubmodule', 'Death']);
  assert.deepEqual(s.withCodeSystem('LOINC'), ['Observation', 'MultiObservation', 'DiagnosticReport']);
  assert.deepEqual(s.readBy('ValueConfig'), ['Procedure', 'VitalSign', 'Observation', 'Symptom', 'Death']);
  assert.deepEqual(s.END_STATES.MedicationEnd, { start: 'MedicationOrder', field: 'medication_order' });
  assert.deepEqual(Object.keys(s.END_STATES), ['ConditionEnd', 'AllergyEnd', 'MedicationEnd', 'CarePlanEnd', 'DeviceEnd']);
  assert.ok(!s.offered().includes('Physiology'));
  assert.equal(s.offered().length, Object.keys(s.STATE_TYPES).length - 1);
  assert.throws(() => s.readBy('NoSuchConfig'), /NoSuchConfig/);
});

test('which state types an element takes, and which one it gets when none is set', async () => {
  const s = await import('../src/core/state-types.mjs');
  assert.deepEqual(s.stateTypesOn('start'), ['Initial']);
  assert.deepEqual(s.stateTypesOn('end'), ['Terminal', 'Death']);
  assert.deepEqual(s.stateTypesOn('gateway'), ['Simple', 'Guard']);
  assert.deepEqual(s.stateTypesOn('call'), ['CallSubmodule']);
  assert.deepEqual(s.stateTypesOn('subprocess'), ['CallSubmodule']);
  // a task is none of the elements a state type has for itself; an event takes every offered type
  for (const type of ['Initial', 'Terminal', 'CallSubmodule', 'Guard', 'Delay']) assert.ok(!s.stateTypesOn('task').includes(type), type);
  assert.equal(s.stateTypesOn('task').length, s.offered().length - 5);
  assert.deepEqual(s.stateTypesOn('event'), s.offered());
  assert.equal(s.inferredStateType('start'), 'Initial');
  assert.equal(s.inferredStateType('end'), 'Terminal');
  assert.equal(s.inferredStateType('call'), 'CallSubmodule');
  assert.equal(s.inferredStateType('subprocess'), 'CallSubmodule');
  assert.equal(s.inferredStateType('timer'), 'Delay');
  assert.equal(s.inferredStateType('task'), undefined);
});

test('the fields the panel marks as required are the ones the converter requires', async () => {
  const s = await import('../src/core/state-types.mjs');
  assert.deepEqual(s.requiring(['codes', 'code', 'procedure_code']), [
    'ConditionOnset', 'AllergyOnset', 'MedicationOrder', 'CarePlanStart', 'Procedure', 'ImagingStudy', 'Device',
    'Observation', 'MultiObservation', 'DiagnosticReport', 'Vaccine'
  ]);
  assert.deepEqual(s.requiring(['category'], 'ObservationConfig'), ['Observation', 'MultiObservation']);
  assert.deepEqual(s.requiring(['exact', 'range', 'distribution'], 'ValueConfig'), ['VitalSign', 'Symptom']);
  assert.deepEqual(s.requiring(['unit'], 'ValueConfig'), ['VitalSign']);
});

test('the converter, the panel and the lint read the same lists', async () => {
  const s = await import('../src/core/state-types.mjs');
  const { CONFIG_READ_BY } = await import('../src/converter/emit.mjs');
  const { SYSTEMS_BY_STATE_TYPE } = await import('../src/converter/codes.mjs');
  const { REQUIRED_FIELDS } = await import('../src/converter/required-fields.mjs');
  const flow = await import('../src/converter/verify-flow.mjs');
  assert.deepEqual(CONFIG_READ_BY['synthea:AssignToAttributeConfig'], s.assigning());
  assert.deepEqual(CONFIG_READ_BY['synthea:ReferencedByAttributeConfig'], s.referencing());
  assert.equal(Object.keys(CONFIG_READ_BY).length, 21);
  assert.deepEqual(Object.keys(SYSTEMS_BY_STATE_TYPE).length, 17);
  assert.deepEqual(SYSTEMS_BY_STATE_TYPE.AllergyOnset, ['SNOMED-CT', 'RxNorm']);
  assert.deepEqual(REQUIRED_FIELDS.VitalSign, ['vital_sign', 'unit', ['exact', 'range']]);
  assert.equal(Object.keys(REQUIRED_FIELDS).length, 24);
  assert.deepEqual([...flow.NEEDS_ENCOUNTER], s.needingEncounter());
  assert.equal(flow.END_STATES, s.END_STATES);

  // the lint plugin is CommonJS and loads the same module
  const require = createRequire(import.meta.url);
  const lint = require('../lint/bpmnlint-plugin-synthea/lib/state-types.js');
  assert.deepEqual(lint.assigning(), s.assigning());
  assert.deepEqual(lint.referencing(), s.referencing());
});

test('the condition types that combine others are condition types of the descriptor', async () => {
  const { COMBINATOR_CONDITION_TYPES, isCombinator } = await import('../src/core/condition-types.mjs');
  const { enumValues } = await import('../src/core/enums.mjs');
  assert.deepEqual(COMBINATOR_CONDITION_TYPES, ['And', 'Or', 'At Least', 'At Most']);
  for (const type of COMBINATOR_CONDITION_TYPES) assert.ok(enumValues('ConditionType').includes(type), type);
  assert.ok(isCombinator('And') && !isCombinator('Age') && !isCombinator(undefined));
});
