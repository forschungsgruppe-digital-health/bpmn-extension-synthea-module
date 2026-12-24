// The result of a conversion on the canvas of the modeler (@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback):
// one module and one call mark the elements, the markers go away with the next change and with the
// next diagram, also when the marked element no longer exists, and the host learns the counts from
// an event. The demo's toolbar status (demo/src/converter-status.js) only listens.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import converterFeedbackModule, { CONVERTER_FEEDBACK_CHANGED_EVENT, CONVERTER_FEEDBACK_CLICKED_EVENT } from '../src/converter-feedback.js';
import { initConverterStatus } from '../../demo/src/converter-status.js';

const root = new URL('../../', import.meta.url);
const domElement = () => {
  const listeners = {};
  return { className: '', textContent: '', title: '', addEventListener(name, fn) { listeners[name] = fn; }, click() { listeners.click?.(); } };
};
let status;

beforeEach(() => {
  status = domElement();
  globalThis.document = { querySelector: () => status, createElement: domElement };
});
afterEach(() => { delete globalThis.document; });

// Like diagram-js: the canvas throws for the id of an element that is not on it, the event bus passes
// the exception of a listener on to the caller (which makes importXML and commands fail), and a
// listener that returns a value stops the event. Services are created from the module, with $inject.
function fakeModeler(ids, { panelDiagnostics } = {}) {
  let elements = new Map(ids.map((id) => [id, { id, markers: new Set() }]));
  const listeners = {};
  const fired = [];
  let badges = new Map();
  const services = {
    eventBus: {
      on: (name, fn) => { (listeners[name] ||= []).push(fn); },
      fire(name, data) {
        fired.push([name, data]);
        for (const fn of listeners[name] ?? []) assert.equal(fn(data), undefined, `a listener of ${name} returned a value and would stop the event`);
      }
    },
    canvas: {
      addMarker: (id, marker) => { elements.get(id).markers.add(marker); },
      removeMarker: (id, marker) => { elements.get(id).markers.delete(marker); }
    },
    overlays: { add: (id, type, { html }) => badges.set(id, html), remove: () => { badges = new Map(); } },
    elementRegistry: { get: (id) => elements.get(id) },
    injector: { get: (name, strict) => services[name] ?? (strict === false ? null : assert.fail(`no service ${name}`)) },
    ...(panelDiagnostics ? { syntheaDiagnostics: panelDiagnostics } : {})
  };
  for (const name of converterFeedbackModule.__init__) {
    const [, Service] = converterFeedbackModule[name];
    services[name] = new Service(...Service.$inject.map((dependency) => services[dependency]));
  }
  return {
    get: (name) => services[name],
    feedback: services.syntheaConverterFeedback,
    badges: () => [...badges.keys()],
    badge: (id) => badges.get(id),
    markers: (id) => [...elements.get(id).markers],
    events: (name = CONVERTER_FEEDBACK_CHANGED_EVENT) => fired.filter(([n]) => n === name).map(([, data]) => data),
    change: () => services.eventBus.fire('commandStack.changed'),
    remove(id) { elements.delete(id); services.eventBus.fire('commandStack.changed'); },
    open(newIds) { elements = new Map(newIds.map((id) => [id, { id, markers: new Set() }])); services.eventBus.fire('import.done'); }
  };
}

const failedConversion = {
  items: [
    { level: 'error', code: 'SUBMODULE_NOT_FOUND', message: 'not among the converted files', module: 'main', element: 'Call_1' },
    { level: 'warning', code: 'DISTRIBUTION_SUM', message: 'sum', module: 'main', element: 'Gateway_1' },
    { level: 'note', code: 'SUBPROCESS_EXTRACTED', message: 'became a module', module: 'main', element: 'Gateway_1' },
    { level: 'error', code: 'REQUIRED_FIELD_MISSING', message: 'in another file', module: 'other', element: 'Call_1' }
  ]
};

function converted(options) {
  const modeler = fakeModeler(['Call_1', 'Gateway_1'], options);
  const counts = modeler.feedback.show(failedConversion, { module: 'main' });
  assert.deepEqual(counts, { errors: 1, warnings: 1 });
  assert.deepEqual(modeler.markers('Call_1'), ['synthea-converter-error']);
  assert.deepEqual(modeler.markers('Gateway_1'), ['synthea-converter-warning']);
  assert.deepEqual(modeler.badges(), ['Call_1', 'Gateway_1']);
  return modeler;
}

test('one module and one call: show() marks the elements of the open diagram and fires the counts', () => {
  const modeler = converted();
  assert.deepEqual(modeler.events(), [{ reason: 'shown', shown: true, errors: 1, warnings: 1 }]);
  const badge = modeler.badge('Call_1');
  assert.equal(badge.className, 'synthea-issue-badge error');
  assert.equal(badge.textContent, 'C 1');
  assert.match(badge.title, /ERROR SUBMODULE_NOT_FOUND: not among the converted files/);
  assert.doesNotMatch(badge.title, /in another file/);
});

test('show() without a module name takes every message, and takes the items as well as the diagnostics', () => {
  const modeler = fakeModeler(['Call_1', 'Gateway_1']);
  assert.deepEqual(modeler.feedback.show(failedConversion.items), { errors: 2, warnings: 1 });
  assert.equal(modeler.badge('Call_1').textContent, 'C 2');
});

test('the messages of the modules made from the sub-processes of the open diagram belong to it', () => {
  const modeler = fakeModeler(['Task_1']);
  const items = [{ level: 'error', code: 'X', message: 'inside', module: 'main_check', element: 'Task_1' }, { level: 'error', code: 'X', message: 'other', module: 'mainly', element: 'Task_1' }];
  const modules = [{ fileBase: 'main', source: 'main' }, { fileBase: 'main_check', source: 'main' }, { fileBase: 'mainly', source: 'mainly' }];
  assert.deepEqual(modeler.feedback.show(items, { module: 'main', modules }), { errors: 1, warnings: 0 });
});

test('the messages of another file whose name starts like the open one do not belong to it', async () => {
  const { convert } = await import('../src/converter/convert.mjs');
  const { wrap, start, end, task, flow, stateType } = await import('./helpers.mjs');
  const diagram = (inner) => wrap(start() + inner + end() + flow('f1', 'S', 'A') + flow('f2', 'A', 'E'));
  const sub = `<bpmn2:subProcess id="A" name="check"><bpmn2:startEvent id="S2" name="Initial"/>${task('Task_1', 'In', stateType('Bogus'))}<bpmn2:endEvent id="E2" name="Terminal"/>${flow('g1', 'S2', 'Task_1')}${flow('g2', 'Task_1', 'E2')}</bpmn2:subProcess>`;
  const { modules, diagnostics } = await convert([
    { path: 'anemia.bpmn', xml: diagram(sub) },
    { path: 'anemia_submodule.bpmn', xml: diagram(task('A', 'A', stateType('Bogus'))) }
  ]);
  assert.deepEqual(modules.map((m) => [m.fileBase, m.source]), [['anemia', 'anemia'], ['anemia_check', 'anemia'], ['anemia_submodule', 'anemia_submodule']]);
  const errorsOf = (module) => diagnostics.items.filter((i) => i.level === 'error' && i.module === module).length;
  assert.deepEqual([errorsOf('anemia'), errorsOf('anemia_check'), errorsOf('anemia_submodule')], [0, 1, 1], diagnostics.format().join('\n'));

  // the open diagram is anemia.bpmn: the error inside its sub-process counts, the one of the other file (on an element with the same id) does not
  const modeler = fakeModeler(['A', 'Task_1']);
  assert.deepEqual(modeler.feedback.show(diagnostics, { module: 'anemia', modules }), { errors: 1, warnings: 0 });
  assert.deepEqual(modeler.badges(), ['Task_1']);
  // without the modules of the conversion only the module of the open diagram itself is known
  assert.deepEqual(modeler.feedback.show(diagnostics, { module: 'anemia' }), { errors: 0, warnings: 0 });
});

test('a second show() replaces the first result', () => {
  const modeler = converted();
  modeler.feedback.show({ items: [] }, { module: 'main' });
  assert.deepEqual([modeler.markers('Call_1'), modeler.markers('Gateway_1'), modeler.badges()], [[], [], []]);
  assert.deepEqual(modeler.events().at(-1), { reason: 'shown', shown: true, errors: 0, warnings: 0 });
});

test('the next change removes the result of the conversion', () => {
  const modeler = converted();
  modeler.change();
  assert.deepEqual([modeler.markers('Call_1'), modeler.markers('Gateway_1'), modeler.badges()], [[], [], []]);
  assert.deepEqual(modeler.events().at(-1), { reason: 'diagram.changed', shown: false, errors: 0, warnings: 0 });
});

test('another diagram can be opened after a conversion with errors', () => {
  const modeler = converted();
  assert.doesNotThrow(() => modeler.open(['StartEvent_1']));
  assert.deepEqual(modeler.badges(), []);
  assert.deepEqual(modeler.events().at(-1), { reason: 'diagram.imported', shown: false, errors: 0, warnings: 0 });
  // the old ids are forgotten: neither the next change nor the next conversion touches them
  assert.doesNotThrow(() => modeler.change());
  assert.doesNotThrow(() => modeler.feedback.show({ items: [] }));
});

test('an element with a converter message can be deleted, the other markers still go away', () => {
  const modeler = converted();
  assert.doesNotThrow(() => modeler.remove('Call_1'));
  assert.deepEqual(modeler.markers('Gateway_1'), []);
  assert.deepEqual(modeler.badges(), []);
});

test('clear() removes the result and says so', () => {
  const modeler = converted();
  modeler.feedback.clear();
  assert.deepEqual([modeler.markers('Call_1'), modeler.badges()], [[], []]);
  assert.deepEqual(modeler.events().at(-1), { reason: 'cleared', shown: false, errors: 0, warnings: 0 });
});

test('a click on a badge fires the element and its messages', () => {
  const modeler = converted();
  modeler.badge('Gateway_1').click();
  assert.deepEqual(modeler.events(CONVERTER_FEEDBACK_CLICKED_EVENT), [{ element: 'Gateway_1', messages: [failedConversion.items[1]] }]);
});

test('with the main module registered, the messages also go to the properties panel, and elements are found by state name', () => {
  const calls = [];
  const panelDiagnostics = {
    setConverterMessages: (items) => calls.push(['set', items.length]),
    clearConverterMessages: () => calls.push(['clear']),
    resolve: (ref) => ({ 'Check anemia': 'Call_1' })[ref]
  };
  const modeler = fakeModeler(['Call_1'], { panelDiagnostics });
  modeler.feedback.show([{ level: 'error', code: 'X', message: 'm', module: 'main', element: 'Check anemia' }], { module: 'main' });
  assert.deepEqual(modeler.badges(), ['Call_1']);
  modeler.feedback.clear();
  assert.deepEqual(calls, [['set', 1], ['clear']]);
});

test('the service does not reach into the page: no element of the host is looked up', () => {
  const source = readFileSync(new URL('extension/src/SyntheaConverterFeedback.js', root), 'utf8');
  assert.doesNotMatch(source, /querySelector|getElementById/);
});

test('the package exports the module and its styles, and the demo holds no modeler logic for the markers', () => {
  const { exports, files } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  assert.equal(exports['./converter-feedback'], './extension/src/converter-feedback.js');
  assert.equal(exports['./converter-feedback.css'], './extension/src/converter-feedback.css');
  assert.ok(files.includes('extension/src'));
  const css = readFileSync(new URL('extension/src/converter-feedback.css', root), 'utf8');
  for (const name of ['synthea-converter-error', 'synthea-converter-warning', 'synthea-issue-badge']) assert.ok(css.includes(`.${name}`), name);
  const status = readFileSync(new URL('demo/src/converter-status.js', root), 'utf8');
  assert.doesNotMatch(status, /overlays|addMarker|removeMarker|elementRegistry/);
  assert.doesNotMatch(readFileSync(new URL('demo/src/style.css', root), 'utf8'), /\.synthea-issue-badge|\.synthea-converter-/);
});

// ---- the demo's toolbar: it follows the events of the service ----

function demo() {
  const modeler = fakeModeler(['Call_1', 'Gateway_1']);
  let opened = 0;
  const result = initConverterStatus({ modeler, getCurrent: () => ({ file: 'pathways/main.bpmn' }), showMessages: () => { opened += 1; } });
  assert.equal(status.textContent, 'Converter: not run');
  return { modeler, result, opened: () => opened };
}

test('demo: the toolbar shows the counts of the open diagram, then that the result is stale', () => {
  const { modeler, result } = demo();
  result.report(failedConversion);
  assert.deepEqual(modeler.badges(), ['Call_1', 'Gateway_1']);
  assert.equal(status.textContent, 'Converter: 1 error · 1 warning');
  assert.equal(status.className, 'live-status has-errors');
  modeler.change();
  assert.equal(status.textContent, 'Converter: not run since the last change');
  assert.equal(status.className, 'live-status');
  result.report({ items: [] });
  assert.equal(status.textContent, 'Converter: no problems');
  modeler.open(['StartEvent_1']);
  assert.equal(status.textContent, 'Converter: not run');
});

test('demo: a failed conversion removes the markers and says so; a badge and the status open the messages', () => {
  const { modeler, result, opened } = demo();
  result.report(failedConversion);
  modeler.badge('Call_1').click();
  status.click();
  assert.equal(opened(), 2);
  result.failed(new Error('boom'));
  assert.deepEqual(modeler.badges(), []);
  assert.equal(status.textContent, 'Converter: failed');
  assert.equal(status.title, 'boom');
});
