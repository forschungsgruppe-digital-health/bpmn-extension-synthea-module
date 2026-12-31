// The lint and converter messages in the properties panel (extension/src/SyntheaDiagnostics.js): how
// they are read, which field they go to, and that the service keeps the panel's own listeners working.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import SyntheaDiagnostics, {
  FIELD,
  PROBLEMS_ENTRY_ID,
  DIAGNOSTICS_CHANGED_EVENT,
  fromLintIssues,
  fromConverterItems,
  fieldOf,
  nameEntries,
  toPanelDiagnostics
} from '../src/SyntheaDiagnostics.js';
import { panelSource } from './helpers.mjs';

const root = resolve(import.meta.dirname, '../..');
const element = (type) => ({ id: 'X', businessObject: { $instanceOf: (t) => t === type } });
const flow = element('bpmn:SequenceFlow');
const task = element('bpmn:Task');

test('lint issues: the rule without its plugin prefix, warn is a warning, the converter code from the message', () => {
  const byElement = fromLintIssues({
    Task_1: [
      { rule: 'synthea/state-code-complete', category: 'error', message: 'stateTypeConfig is missing code' },
      { rule: 'synthea/converter-warnings', category: 'warn', message: '[INITIAL_WITHOUT_WAIT] runs at birth' }
    ]
  });
  assert.deepEqual(byElement.get('Task_1'), [
    { source: 'lint', severity: 'error', code: 'state-code-complete', message: 'stateTypeConfig is missing code' },
    { source: 'lint', severity: 'warning', code: 'INITIAL_WITHOUT_WAIT', message: 'runs at birth' }
  ]);
});

test('converter messages: an element named by id or by state name, notes are infos, the rest is left out', () => {
  const ids = { Task_1: 'Task_1', 'Diagnosis: Anemia': 'Task_2' };
  const byElement = fromConverterItems([
    { level: 'error', code: 'REQUIRED_FIELD_MISSING', message: 'missing codes', element: 'Diagnosis: Anemia' },
    { level: 'note', code: 'LINK_RESOLVED', message: 'joined', element: 'Task_1' },
    { level: 'warning', code: 'DISTRIBUTION_SUM', message: 'sum', element: 'Simple_made_by_converter' },
    { level: 'error', code: 'NO_PROCESS', message: 'no process' }
  ], (ref) => ids[ref]);
  assert.deepEqual([...byElement.keys()], ['Task_2', 'Task_1']);
  assert.equal(byElement.get('Task_1')[0].severity, 'info');
  assert.equal(byElement.get('Task_2')[0].source, 'converter');
});

test('a message goes under its field, the most severe first, and every message into the Problems entry', () => {
  const messages = [
    { source: 'lint', severity: 'warning', code: 'unique-element-names', message: 'name twice' },
    { source: 'converter', severity: 'error', code: 'REQUIRED_FIELD_MISSING', message: 'missing field(s) Synthea needs: codes.' },
    { source: 'lint', severity: 'error', code: 'probability-sum-valid', message: 'sum above 1' }
  ];
  const diagnostics = toPanelDiagnostics(messages, task);
  assert.deepEqual(diagnostics.name, [{ severity: 'warning', message: 'name twice' }]);
  assert.deepEqual(diagnostics['synthea-code-value'], [{ severity: 'error', message: 'missing field(s) Synthea needs: codes.' }]);
  assert.deepEqual(diagnostics[PROBLEMS_ENTRY_ID].map((d) => d.severity), ['error', 'error', 'warning']);
  assert.equal(Object.keys(diagnostics).length, 3, 'probability-sum-valid has no field on the gateway');
  assert.deepEqual(toPanelDiagnostics([], task), {});
});

test('the field depends on the element where the message can concern a flow or a gateway', () => {
  assert.equal(fieldOf({ code: 'CONDITION_INVALID', message: '' }, flow), 'synthea-condition-type');
  assert.equal(fieldOf({ code: 'CONDITION_INVALID', message: '' }, element('bpmn:ExclusiveGateway')), 'synthea-guard-condition-type');
  assert.equal(fieldOf({ code: 'TRANSITION_PROBABILITY_MISSING', message: '' }, task), undefined);
  assert.equal(fieldOf({ code: 'REQUIRED_FIELD_MISSING', message: 'needs: exact, range' }, task), 'synthea-state-type-value');
});

test('every field of the table is an entry of the panel, every key a lint rule or a converter code', () => {
  const provider = panelSource();
  const rules = new Set(readdirSync(join(root, 'extension/lint/bpmnlint-plugin-synthea/rules')).map((f) => f.replace(/\.js$/, '')));
  const converterDir = join(root, 'extension/src/converter');
  const converter = readdirSync(converterDir).filter((f) => f.endsWith('.mjs')).map((f) => readFileSync(join(converterDir, f), 'utf8')).join('\n');
  for (const [key, target] of Object.entries(FIELD)) {
    assert.ok(rules.has(key) || converter.includes(`'${key}'`), `${key} is neither a lint rule nor a converter code`);
    const ids = typeof target === 'function'
      ? [flow, task, element('bpmn:ExclusiveGateway')].map((e) => target(e, 'codes'))
      : [target];
    for (const id of ids.filter(Boolean)) {
      assert.ok(id === 'name' || provider.includes(`'${id}'`), `${key}: no panel entry ${id}`);
    }
  }
});

// An event bus that calls the listeners as diagram-js does: the highest priority first (default 1000).
function fakeModeler(selected) {
  const listeners = {};
  const fired = [];
  const eventBus = {
    on(name, priorityOrFn, fn) {
      const listener = typeof priorityOrFn === 'function' ? { priority: 1000, fn: priorityOrFn } : { priority: priorityOrFn, fn };
      listeners[name] = [...(listeners[name] || []), listener].sort((a, b) => b.priority - a.priority);
    },
    fire(name, data) {
      fired.push([name, data]);
      for (const l of listeners[name] || []) assert.equal(l.fn(data), undefined, `a listener of ${name} returned a value and would stop the event`);
    }
  };
  const elements = { [selected.id]: selected };
  const elementRegistry = {
    get: (id) => elements[id],
    filter: (fn) => Object.values(elements).filter(fn)
  };
  const selection = { get: () => [selected] };
  return { eventBus, elementRegistry, selection, fired };
}

test('the service puts the lint of the selected element into the panel and drops converter messages at a change', async () => {
  const selected = { id: 'Task_1', type: 'bpmn:Task', businessObject: { name: 'Diagnosis: Anemia', $instanceOf: (t) => t === 'bpmn:Task' } };
  const { eventBus, elementRegistry, selection, fired } = fakeModeler(selected);
  const service = new SyntheaDiagnostics(eventBus, selection, elementRegistry);

  eventBus.fire('linting.completed', { issues: { Task_1: [{ rule: 'synthea/state-code-complete', category: 'error', message: 'missing code' }] } });
  const panel = fired.filter(([name]) => name === 'propertiesPanel.setDiagnostics').at(-1)[1].diagnostics;
  assert.deepEqual(panel['synthea-code-value'], [{ severity: 'error', message: 'missing code' }]);

  service.setConverterMessages([{ level: 'warning', code: 'INITIAL_WITHOUT_WAIT', message: 'at birth', element: 'Diagnosis: Anemia' }]);
  assert.equal(service.messagesFor('Task_1').length, 2);
  const changed = fired.filter(([name]) => name === DIAGNOSTICS_CHANGED_EVENT).at(-1)[1];
  assert.equal(changed.messages.length, 2);

  eventBus.fire('commandStack.changed', {});
  assert.deepEqual(service.messagesFor('Task_1').map((m) => m.source), ['lint']);

  // the panel listens to the same events: none of ours may stop them
  eventBus.fire('selection.changed', {});
  eventBus.fire('propertiesPanel.updated', {});
  await new Promise((r) => setTimeout(r, 0));
});

const lintIssues = () => ({
  Task_1: [
    { rule: 'synthea/converter-errors', category: 'error', message: '[REQUIRED_FIELD_MISSING] Procedure state is missing required field(s) Synthea needs: codes.' },
    { rule: 'synthea/state-code-complete', category: 'error', message: 'missing code' },
    { rule: 'synthea/converter-warnings', category: 'warn', message: '[INITIAL_WITHOUT_WAIT] runs at birth' },
    { rule: 'other/rule', category: 'warn', message: 'knows its field', propertiesPanel: { entryIds: ['own-entry'] } }
  ]
});
const selectedTask = () => ({ id: 'Task_1', type: 'bpmn:Task', businessObject: { name: 'Biopsy', $instanceOf: (t) => t === 'bpmn:Task' } });
const entryIds = (issues) => issues.Task_1.map((issue) => issue.propertiesPanel.entryIds);

test('a lint report names the field to change and then the Problems entry, and keeps what a rule named itself', () => {
  const issues = lintIssues();
  nameEntries(issues, () => task);
  assert.deepEqual(entryIds(issues), [
    ['synthea-code-value', PROBLEMS_ENTRY_ID],
    ['synthea-code-value', PROBLEMS_ENTRY_ID],
    [PROBLEMS_ENTRY_ID],
    ['own-entry']
  ]);
  // a report on an element the diagram does not show, and an entry of the list that is no report
  const unknown = { Process_1: [{ rule: 'synthea/negate-requires-condition', category: 'error', message: 'negate' }, null] };
  nameEntries(unknown);
  assert.deepEqual(unknown.Process_1[0].propertiesPanel.entryIds, ['synthea-guard-condition-type', PROBLEMS_ENTRY_ID]);
});

test('the service names the entries before a list of findings reads the reports of linting.completed', () => {
  const { eventBus, elementRegistry, selection } = fakeModeler(selectedTask());
  let seen;
  // registered first and with the default priority, as the lint source of a findings list is
  eventBus.on('linting.completed', ({ issues }) => {
    seen = entryIds(issues);
  });
  new SyntheaDiagnostics(eventBus, selection, elementRegistry);

  eventBus.fire('linting.completed', { issues: lintIssues() });
  assert.deepEqual(seen[0], ['synthea-code-value', PROBLEMS_ENTRY_ID]);
  assert.deepEqual(seen[2], [PROBLEMS_ENTRY_ID]);
});

test('the lint is left out of the panel only where the panel module and the lint source of bpm-plus-diagnostics show it', () => {
  const adapter = {};
  const hosts = [
    { name: 'no injector', injector: undefined, lintInPanel: true },
    { name: 'no bpm-plus-diagnostics', services: {}, lintInPanel: true },
    { name: 'the lint source without the panel module', services: { bpmPlusDiagnosticsBpmnlintSource: { getMode: () => 'adopt' } }, lintInPanel: true },
    { name: 'the panel module without the lint source', services: { bpmPlusDiagnosticsPanelAdapter: adapter }, lintInPanel: true },
    { name: 'a lint source that is switched off', services: { bpmPlusDiagnosticsPanelAdapter: adapter, bpmPlusDiagnosticsBpmnlintSource: { getMode: () => null } }, lintInPanel: true },
    { name: 'a panel module that sends nothing', services: { bpmPlusDiagnosticsPanelAdapter: { isActive: () => false }, bpmPlusDiagnosticsBpmnlintSource: { getMode: () => 'adopt' } }, lintInPanel: true },
    { name: 'both', services: { bpmPlusDiagnosticsPanelAdapter: { isActive: () => true }, bpmPlusDiagnosticsBpmnlintSource: { getMode: () => 'adopt' } }, lintInPanel: false }
  ];
  for (const host of hosts) {
    const { eventBus, elementRegistry, selection, fired } = fakeModeler(selectedTask());
    const injector = host.services && {
      get(name, strict) {
        assert.equal(strict, false, `${name} is optional and must not be required`);
        return host.services[name];
      }
    };
    const service = new SyntheaDiagnostics(eventBus, selection, elementRegistry, injector);
    const panel = () => fired.filter(([name]) => name === 'propertiesPanel.setDiagnostics').at(-1)[1].diagnostics;

    eventBus.fire('linting.completed', { issues: lintIssues() });
    assert.equal(Object.keys(panel()).length > 0, host.lintInPanel, `${host.name}: the lint alone`);

    service.setConverterMessages([{ level: 'error', code: 'SUBMODULE_NOT_FOUND', message: 'no submodule', element: 'Task_1' }]);
    const expected = host.lintInPanel ? 5 : 1;
    assert.equal(panel()[PROBLEMS_ENTRY_ID].length, expected, `${host.name}: the lint and the converter`);
    assert.deepEqual(panel()['synthea-submodule-ref'], [{ severity: 'error', message: 'no submodule' }], host.name);
    assert.equal('synthea-code-value' in panel(), host.lintInPanel, host.name);
    // the list "Problems" and the event stay complete
    assert.equal(service.messagesFor('Task_1').length, 5, host.name);
    assert.equal(fired.filter(([name]) => name === DIAGNOSTICS_CHANGED_EVENT).at(-1)[1].messages.length, 5, host.name);
  }
});
