// One source for the enumerations and for the groups of state types: the descriptor
// (extension/model/synthea.json) holds the values, extension/src/core what each state type, condition type and choice is. The
// properties panel, the converter and the lint rules ask these and keep no list of their own. The
// first tests parse the sources, so a group of values typed a second time fails here.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as ts from 'typescript/ast';
import { API } from 'typescript/sync';

const root = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const descriptor = JSON.parse(read('extension/model/synthea.json'));
const enumerations = descriptor.types.filter((t) => t.isEnum).map((t) => ({ name: t.name, values: t.literalValues.map((l) => l.name) }));

const sources = ['extension/src', 'extension/lint/bpmnlint-plugin-synthea']
  .flatMap((dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.m?js$/.test(entry.name) && !entry.parentPath.includes('node_modules'))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split('\\').join('/')))
  .sort();

// The parser of TypeScript 7 runs in a process of its own; `parse` gives the syntax tree of a source text.
const compiler = new API();
after(() => compiler.close());
const parse = (text) => compiler.createSourceFile('/source.jsx', text).sourceFile;

const { SyntaxKind } = ts;
const LOGICAL = [SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken];
const EQUALITY = [SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.EqualsEqualsToken, SyntaxKind.ExclamationEqualsToken];
const isText = (node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
const isLogical = (node) => ts.isBinaryExpression(node) && LOGICAL.includes(node.operatorToken.kind);
// Brackets do not hide what is in them, nor does a JSDoc cast (`/** @type {T} */ (...)`), which the
// parser gives as brackets around an `as`: `unwrap` goes inwards, `wrapped` outwards.
const isWrapper = (node) => ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node);
const unwrap = (node) => (isWrapper(node) ? unwrap(node.expression) : node);
const wrapped = (node) => (isWrapper(node.parent) ? wrapped(node.parent) : node);

// The strings a chain of `||` and `&&` compares something with.
function compared(node, out = []) {
  const inner = unwrap(node);
  if (isLogical(inner)) {
    compared(inner.left, out);
    compared(inner.right, out);
  } else if (ts.isBinaryExpression(inner) && EQUALITY.includes(inner.operatorToken.kind)) {
    for (const side of [inner.left, inner.right]) if (isText(side)) out.push(side.text);
  }
  return out;
}

// The table of byValue(name, table) is compared with the enumeration when the module loads.
function isCheckedTable(node) {
  const argument = wrapped(node);
  const call = argument.parent;
  return ts.isCallExpression(call) && ts.isIdentifier(call.expression) && call.expression.text === 'byValue' && call.arguments[1] === argument;
}

/**
 * The places of a source text that name two or more values of one enumeration together: a list
 * (also of objects that hold the values), the keys of an object, the cases of a `switch`, a chain of
 * comparisons and a text that is split. The source is parsed, so comments, line breaks, quotes and
 * other entries in between do not hide a group. The keys of a table that `byValue()` checks against
 * the descriptor are left out.
 *
 * @param {string} text the source
 * @returns {{line: number, how: string, enumeration: string, values: string[]}[]} one entry per group
 */
function repeatedGroups(text) {
  const source = parse(text);
  const found = [];
  const add = (node, how, strings) => {
    const distinct = [...new Set(strings)];
    const [most] = enumerations
      .map((e) => ({ enumeration: e.name, values: distinct.filter((v) => e.values.includes(v)) }))
      .sort((a, b) => b.values.length - a.values.length);
    if (most.values.length >= 2) found.push({ line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, how, ...most });
  };
  const visit = (node) => {
    if (ts.isArrayLiteralExpression(node)) {
      add(node, 'list', node.elements.flatMap((element) => {
        if (isText(element)) return [element.text];
        if (!ts.isObjectLiteralExpression(element)) return [];
        return element.properties.filter((p) => ts.isPropertyAssignment(p) && isText(p.initializer)).map((p) => p.initializer.text);
      }));
    } else if (ts.isObjectLiteralExpression(node) && !isCheckedTable(node)) {
      add(node, 'keys', node.properties.flatMap((p) => (p.name && (ts.isIdentifier(p.name) || isText(p.name)) ? [p.name.text] : [])));
    } else if (ts.isSwitchStatement(node)) {
      add(node, 'cases', node.caseBlock.clauses.flatMap((c) => (ts.isCaseClause(c) && isText(c.expression) ? [c.expression.text] : [])));
    } else if (isLogical(node) && !isLogical(wrapped(node).parent)) {
      add(node, 'comparisons', compared(node));
    } else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'split' &&
      isText(node.expression.expression) && node.arguments.length && isText(node.arguments[0])) {
      add(node, 'split', node.expression.expression.text.split(node.arguments[0].text).map((part) => part.trim()));
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found;
}

test('the check finds a group of enumeration values however it is written, and leaves other code alone', () => {
  const hits = (text) => repeatedGroups(text).map((hit) => `${hit.line} ${hit.how} ${hit.enumeration}: ${hit.values.join(', ')}`);
  assert.deepEqual(hits('const A = [\'EXACT\', "RANGE"];\nconst B = new Set([\n  \'Simple\', // a comment\n  `Guard`,\n]);'), [
    '1 list DelayShape: EXACT, RANGE',
    '2 list StateType: Simple, Guard'
  ]);
  // one entry that is no value, or values of another enumeration, do not hide the group
  assert.deepEqual(hits('const A = [\'Encounter\', \'Procedure\', \'Device\'];'), ['1 list StateType: Procedure, Device']);
  assert.deepEqual(hits('const A = [\'wellness\', \'home\', \'snf\', \'other\'];'), ['1 list EncounterClass: wellness, home, snf']);
  assert.deepEqual(hits('const A = [{ value: \'FIXED\', label: \'a\' }, { value: \'ATTRIBUTE\', label: \'b\' }];'), ['1 list ProbabilityKind: FIXED, ATTRIBUTE']);
  assert.deepEqual(hits('const A = {\n  Procedure: 1,\n  \'At Least\': 2,\n  Device: 3\n};'), ['1 keys StateType: Procedure, Device']);
  assert.deepEqual(hits('if (s.type === \'Delay\' || (t !== "Guard" && \'Terminal\' === s.type)) x();'), ['1 comparisons StateType: Delay, Guard, Terminal']);
  assert.deepEqual(hits('if (/** @type {boolean} */ (t === \'Delay\' || t === \'Guard\') || t === \'Terminal\') x();'), ['1 comparisons StateType: Delay, Guard, Terminal']);
  assert.deepEqual(hits('switch (t) {\n  case \'And\':\n  case \'Or\':\n    break;\n  default:\n}'), ['1 cases ConditionType: And, Or']);
  assert.deepEqual(hits('const A = \'Delay, Guard\'.split(\',\');'), ['1 split StateType: Delay, Guard']);
  // a table that is compared with the descriptor at load is the place where the values may be keys
  assert.deepEqual(hits('const A = byValue(\'DelayShape\', { EXACT: 1, RANGE: 2 });'), []);
  assert.deepEqual(hits('const A = byValue(\'DelayShape\', /** @type {Record<string, number>} */ ({ EXACT: 1, RANGE: 2 }));'), []);
  assert.deepEqual(hits('const A = other(\'DelayShape\', { EXACT: 1, RANGE: 2 });'), ['1 keys DelayShape: EXACT, RANGE']);
  // single names, other lists and comments
  assert.deepEqual(hits('const C = [\'low\', \'high\']; const D = [\'EXACT\']; const E = [\'EXACT\', \'other\'];\nif (t === \'Death\' || u === 1) x();\n// [\'Simple\', \'Guard\']'), []);
});

test('the sources are read', () => {
  assert.ok(sources.includes('extension/src/properties-panel/SyntheaPropertiesProvider.js'));
  assert.ok(sources.includes('extension/src/converter/emit.mjs'));
  assert.ok(sources.includes('extension/src/core/state-types.mjs'));
  assert.ok(sources.includes('extension/lint/bpmnlint-plugin-synthea/rules/assign-to-attribute-requires-valid-state.js'));
});

test('no group of enumeration values of the descriptor is typed outside a table that is checked against it', () => {
  const repeated = sources
    .flatMap((file) => repeatedGroups(read(file)).map((hit) => `${file}:${hit.line} ${hit.how} of ${hit.enumeration}: ${hit.values.join(', ')}`));
  assert.deepEqual(repeated, [], 'ask extension/src/core (enums.mjs, state-types.mjs, condition-types.mjs, choices.mjs), or keep one entry per value in a table of byValue()');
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
  const KEYS = ['elements', 'ownElement', 'inferredOn', 'offered', 'configs', 'codeSystems', 'required', 'needsEncounter', 'targetEncounter', 'closesEncounter', 'passThrough', 'waits', 'leavesModule', 'setsAttribute', 'timeValue', 'endOf'];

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
  assert.deepEqual(s.waiting(), ['Guard', 'Delay']);
  assert.deepEqual(s.leavingModule(), ['Terminal', 'CallSubmodule']);
  assert.deepEqual(s.settingAttribute(), ['SetAttribute', 'Counter']);
  assert.deepEqual(s.TIME_VALUES, { Procedure: 'procedure duration', Death: 'time until death' });
  assert.deepEqual(s.CLOSED_KINDS.filter((kind) => !s.ELEMENT_KINDS.includes(kind)), []);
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
  // a task is none of the elements a state type has for itself; an event can be a timer as well
  for (const type of ['Initial', 'Terminal', 'CallSubmodule', 'Guard', 'Delay']) assert.ok(!s.stateTypesOn('task').includes(type), type);
  assert.equal(s.stateTypesOn('task').length, s.offered().length - 5);
  assert.deepEqual(s.stateTypesOn('event').filter((type) => !s.stateTypesOn('task').includes(type)), ['Delay']);
  assert.equal(s.stateTypesOn('event').length, s.stateTypesOn('task').length + 1);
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

test('a table of byValue has one entry per value of the enumeration, in the order of the descriptor', async () => {
  const { byValue } = await import('../src/core/enums.mjs');
  assert.deepEqual(Object.entries(byValue('DelayShape', { RANGE: 2, EXACT: 1 })), [['EXACT', 1], ['RANGE', 2]]);
  assert.ok(Object.isFrozen(byValue('DelayShape', { EXACT: 1, RANGE: 2 })));
  assert.throws(() => byValue('DelayShape', { EXACT: 1 }), /DelayShape.*"RANGE" has no entry/);
  assert.throws(() => byValue('DelayShape', { EXACT: 1, RANGE: 2, OTHER: 3 }), /DelayShape.*"OTHER" is not one of its values/);
  // a key that every object inherits is no entry
  assert.throws(() => byValue('DelayShape', { EXACT: 1, RANGE: 2, toString: 3 }), /"toString" is not one of its values/);
  assert.throws(() => byValue('NoSuchEnumeration', {}), /NoSuchEnumeration/);
});

test('the registry of condition types says what the panel shows and what the lint checks', async () => {
  const c = await import('../src/core/condition-types.mjs');
  const { enumValues } = await import('../src/core/enums.mjs');
  const values = JSON.parse(read('extension/model/synthea.values.json'));
  const fields = descriptor.types.find((t) => t.name === 'Condition').properties.map((p) => p.name);
  const KEYS = ['fields', 'required', 'operators', 'oneOf', 'combinator', 'bound'];

  assert.deepEqual(Object.keys(c.CONDITION_TYPES), enumValues('ConditionType'));
  for (const [name, entry] of Object.entries(c.CONDITION_TYPES)) {
    for (const key of Object.keys(entry)) assert.ok(KEYS.includes(key), `${name}.${key} is not a key of the registry`);
    for (const field of entry.fields) assert.ok(fields.includes(field), `${name}: synthea:Condition has no property ${field}`);
    // what Synthea needs is a field the panel shows; the sub-conditions of a combinator have sections of their own
    const shown = [...entry.fields, ...(entry.combinator ? ['conditions'] : [])];
    for (const field of entry.required.flat()) assert.ok(shown.includes(field), `${name}: ${field} is required, but not one of its fields`);
    // the operator is checked exactly where the condition has one
    assert.equal(!!entry.operators, entry.fields.includes('operator'), `${name}: operators`);
    if (entry.operators) assert.ok(Array.isArray(values.lists[entry.operators]), `${name}: synthea.values.json has no list ${entry.operators}`);
    if (entry.oneOf) {
      assert.ok(entry.fields.includes(entry.oneOf.field), `${name}: ${entry.oneOf.field} is not one of its fields`);
      assert.ok(Array.isArray(values.lists[entry.oneOf.list]), `${name}: synthea.values.json has no list ${entry.oneOf.list}`);
    }
    if (entry.bound) assert.ok(entry.combinator && entry.fields.includes(entry.bound), `${name}: bound`);
  }

  assert.deepEqual(c.COMBINATOR_CONDITION_TYPES, ['And', 'Or', 'At Least', 'At Most']);
  assert.ok(c.isCombinator('And') && !c.isCombinator('Age') && !c.isCombinator(undefined));
  assert.deepEqual(c.conditionFields('Age'), ['quantity', 'unit', 'operator']);
  assert.deepEqual(c.conditionFields('Active Allergy'), ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay']);
  assert.deepEqual(c.conditionFields('Observation'), ['referencedAttribute', 'codeSystem', 'code', 'codeDisplay', 'operator', 'value']);
  // a condition without a type, or with one the descriptor does not have, shows the fields of the first type
  assert.deepEqual(c.conditionFields(undefined), ['attribute', 'operator', 'value']);
  assert.deepEqual(c.conditionFields('No Such Type'), c.conditionFields('Attribute'));
  assert.deepEqual(c.conditionFields('toString'), c.conditionFields('Attribute'));
  assert.equal(c.conditionType('toString'), undefined);
  assert.equal(c.conditionType('At Most').bound, 'maximum');
});

test('the converter writes a condition of every condition type of the descriptor', async () => {
  const { conditionToGmf } = await import('../src/converter/conditions.mjs');
  const { enumValues } = await import('../src/core/enums.mjs');
  for (const conditionType of enumValues('ConditionType')) {
    const messages = [];
    const out = conditionToGmf({ conditionType }, (message) => messages.push(message));
    assert.equal(out?.condition_type, conditionType);
    assert.deepEqual(messages.filter((message) => /Unknown conditionType/.test(message)), []);
  }
  const messages = [];
  assert.equal(conditionToGmf({ conditionType: 'Active Device' }, (message) => messages.push(message)), null);
  assert.equal(conditionToGmf({ conditionType: 'toString' }, (message) => messages.push(message)), null);
  assert.deepEqual(messages, ['Unknown conditionType "Active Device".', 'Unknown conditionType "toString".']);
});

test('the choices name fields of the descriptor, and the lint, the panel and the converter read them', async () => {
  const choices = await import('../src/core/choices.mjs');
  const { enumValues } = await import('../src/core/enums.mjs');
  const properties = (type) => descriptor.types.find((t) => t.name === type).properties.map((p) => p.name);
  const distributionField = (name) => `distribution${name[0].toUpperCase()}${name.slice(1)}`;

  assert.deepEqual(Object.keys(choices.PROBABILITY_KINDS), enumValues('ProbabilityKind'));
  assert.deepEqual(Object.keys(choices.SET_ATTRIBUTE_VALUE_KINDS), enumValues('SetAttributeValueKind'));
  assert.deepEqual(Object.keys(choices.DISTRIBUTIONS), enumValues('DistributionKind'));
  for (const [table, type, kind] of [[choices.PROBABILITY_KINDS, 'ProbabilityConfig', 'probabilityKind'], [choices.SET_ATTRIBUTE_VALUE_KINDS, 'SetAttributeConfig', 'valueKind']]) {
    const all = Object.values(table).flatMap((choice) => choice.fields);
    assert.equal(new Set(all).size, all.length, `${type}: a field belongs to one choice`);
    for (const field of all) assert.ok(properties(type).includes(field) && field !== kind, `${type} has no property ${field}`);
    for (const choice of Object.values(table)) assert.ok(choice.label && choice.fields.length, type);
  }
  assert.deepEqual(choices.fieldsByChoice(choices.PROBABILITY_KINDS), { FIXED: ['probability'], ATTRIBUTE: ['probabilityAttribute', 'probabilityDefault'] });
  // every parameter of a distribution is a field of the choice DISTRIBUTION, and every such field but the kind and the rounding is a parameter
  const parameters = Object.values(choices.DISTRIBUTIONS).flatMap((d) => [...d.need, ...d.optional]).map(distributionField);
  const distributionFields = choices.SET_ATTRIBUTE_VALUE_KINDS.DISTRIBUTION.fields;
  assert.deepEqual([...new Set(parameters)].sort(), distributionFields.filter((f) => !['distribution', 'distributionRound'].includes(f)).sort());
  assert.deepEqual(choices.DISTRIBUTIONS.GAUSSIAN, { need: ['mean', 'standardDeviation'], optional: ['min', 'max'] });

  const require = createRequire(import.meta.url);
  const lint = require('../lint/bpmnlint-plugin-synthea/lib/state-types.js');
  assert.equal(lint.SET_ATTRIBUTE_VALUE_KINDS, choices.SET_ATTRIBUTE_VALUE_KINDS);
});

test('the converter reports a distribution of a kind the descriptor does not have', async () => {
  const { emitState } = await import('../src/converter/emit.mjs');
  // `toString` is what every object inherits: it is no kind either
  for (const distribution of ['TRIANGULAR', 'toString']) {
    const errors = [];
    const node = { id: 'Task_1', stateType: 'SetAttribute', ext: { 'synthea:SetAttributeConfig': [{ attribute: 'a', valueKind: 'DISTRIBUTION', distribution }] } };
    assert.equal(emitState(node, { fileBase: 'm' }, { error: (code, message) => errors.push([code, message]) }), null);
    assert.deepEqual(errors, [['DISTRIBUTION_INVALID', 'A distribution needs a kind: EXACT, UNIFORM, GAUSSIAN or EXPONENTIAL.']]);
  }
});

test('the lint rule for the code of a state accepts the code systems of the registry, by their URI', async () => {
  const s = await import('../src/core/state-types.mjs');
  const { systemName } = await import('../src/converter/codes.mjs');
  const values = JSON.parse(read('extension/model/synthea.values.json'));
  assert.deepEqual(Object.values(s.CODE_SYSTEM_URIS).sort(), Object.keys(values.patterns.codeSystems).sort());
  for (const [name, uri] of Object.entries(s.CODE_SYSTEM_URIS)) assert.equal(systemName(uri), name);
  assert.equal(systemName('http://example.org/other'), null);
  for (const systems of Object.values(s.CODE_SYSTEMS_BY_STATE_TYPE)) for (const system of systems) assert.ok(system in s.CODE_SYSTEM_URIS, system);
});

/**
 * The strings a source text compares something with (`===`, `!==`, `==`, `!=`) or has as a `case`.
 *
 * @param {string} text the source
 * @returns {string[]} the strings
 */
function decidedBy(text) {
  const source = parse(text);
  const found = new Set();
  const visit = (node) => {
    if (ts.isBinaryExpression(node) && EQUALITY.includes(node.operatorToken.kind)) {
      for (const side of [node.left, node.right]) if (isText(side)) found.add(side.text);
    } else if (ts.isCaseClause(node) && isText(node.expression)) {
      found.add(node.expression.text);
    }
    node.forEachChild(visit);
  };
  visit(source);
  return [...found];
}

// What a new value of an enumeration needs. The values of the first group go to the module as they
// are, so the descriptor is the only place. For the others the code decides by the value: a table
// of byValue() fails at load when the descriptor has a value the table does not have, and the two
// shapes are pinned here, because the code only asks whether a shape is RANGE.
const PASSED_ON = ['EncounterClass', 'TelemedicinePossibility', 'CounterAction', 'ObservationCategory', 'AllergyType', 'AllergyCategory'];
const WITH_TABLE = {
  StateType: ['core/state-types.mjs', 'converter/emit.mjs'],
  ConditionType: ['core/condition-types.mjs', 'converter/conditions.mjs'],
  ProbabilityKind: ['core/choices.mjs'],
  SetAttributeValueKind: ['core/choices.mjs'],
  DistributionKind: ['core/choices.mjs']
};
const PINNED = { DelayShape: ['EXACT', 'RANGE'], ValueShape: ['EXACT', 'RANGE'] };

test('every enumeration of the descriptor is either passed on, has a table, or is pinned', () => {
  assert.deepEqual([...PASSED_ON, ...Object.keys(WITH_TABLE), ...Object.keys(PINNED)].sort(), enumerations.map((e) => e.name).sort(),
    'say in single-source.test.mjs and in docs/updating-synthea.md what a new value of the enumeration needs');
  for (const [name, values] of Object.entries(PINNED)) {
    assert.deepEqual(enumerations.find((e) => e.name === name).values, values,
      `${name}: the converter (emit.mjs), the lint rules and the panel only ask whether the shape is RANGE; a new shape needs code there`);
  }
  // no branch of the code depends on a value that is passed on
  assert.deepEqual(decidedBy('if (a === \'home\' || "snf" != b) x();\nswitch (c) { case `virtual`: break; }\nconst d = [\'hospice\']; // e === \'wellness\''), ['home', 'snf', 'virtual']);
  const decided = new Map(sources.map((file) => [file, decidedBy(read(file))]));
  for (const name of PASSED_ON) {
    for (const value of enumerations.find((e) => e.name === name).values) {
      const files = sources.filter((file) => decided.get(file).includes(value));
      assert.deepEqual(files, [], `${name}: the code decides by "${value}", so the enumeration needs a table of byValue()`);
    }
  }
});

test('a value that is only added to the descriptor stops the modules that decide by it', async (t) => {
  // a copy of the model and the code with one more value in the enumeration
  const copy = mkdtempSync(join(tmpdir(), 'single-source-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  const load = async (enumeration, value, file) => {
    const dir = join(copy, `${enumeration}-${file.replace(/\W/g, '-')}`);
    cpSync(join(root, 'extension/model'), join(dir, 'extension/model'), { recursive: true });
    for (const part of ['core', 'converter']) cpSync(join(root, 'extension/src', part), join(dir, 'extension/src', part), { recursive: true });
    const changed = structuredClone(descriptor);
    changed.types.find((type) => type.name === enumeration).literalValues.push({ name: value });
    writeFileSync(join(dir, 'extension/model/synthea.json'), JSON.stringify(changed));
    return import(pathToFileURL(join(dir, 'extension/src', file)).href);
  };

  for (const [enumeration, files] of Object.entries(WITH_TABLE)) {
    for (const file of files) {
      await assert.rejects(load(enumeration, 'New Value', file), new RegExp(`enumeration ${enumeration} differs from the descriptor.*"New Value" has no entry`), `${enumeration}, ${file}`);
    }
  }
  // a value that is passed on needs nothing else: the same copies load
  const enums = await load('EncounterClass', 'New Value', 'core/enums.mjs');
  assert.equal(enums.enumValues('EncounterClass').at(-1), 'New Value');
  await load('EncounterClass', 'Second Value', 'converter/emit.mjs');
  await load('EncounterClass', 'Third Value', 'core/condition-types.mjs');
  await load('EncounterClass', 'Fourth Value', 'core/choices.mjs');
});
