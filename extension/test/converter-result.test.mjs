// The result of a conversion on the canvas of the modeler (demo/src/converter-result.js): its markers
// go away with the next change and with the next diagram, also when the marked element no longer exists.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { initConverterResult } from '../../demo/src/converter-result.js';

const element = () => ({ className: '', textContent: '', title: '', addEventListener() {} });
let status;

beforeEach(() => {
  status = element();
  globalThis.document = { querySelector: () => status, createElement: element };
});
afterEach(() => { delete globalThis.document; });

// Like diagram-js: the canvas throws for the id of an element that is not on it, and the event bus
// passes the exception of a listener on to the caller, which makes importXML and commands fail.
function fakeModeler(ids) {
  let elements = new Map(ids.map((id) => [id, { id, markers: new Set() }]));
  const listeners = {};
  let badges = [];
  const services = {
    eventBus: { on: (name, fn) => { (listeners[name] ||= []).push(fn); } },
    canvas: {
      addMarker: (id, marker) => { elements.get(id).markers.add(marker); },
      removeMarker: (id, marker) => { elements.get(id).markers.delete(marker); }
    },
    overlays: { add: (id) => badges.push(id), remove: () => { badges = []; } },
    elementRegistry: { get: (id) => elements.get(id) }
  };
  const fire = (name) => { for (const fn of listeners[name] ?? []) fn(); };
  return {
    get: (name) => services[name],
    badges: () => badges,
    markers: (id) => [...elements.get(id).markers],
    change: () => fire('commandStack.changed'),
    remove(id) { elements.delete(id); fire('commandStack.changed'); },
    open(newIds) { elements = new Map(newIds.map((id) => [id, { id, markers: new Set() }])); fire('import.done'); }
  };
}

const failedConversion = {
  items: [
    { level: 'error', code: 'SUBMODULE_NOT_FOUND', message: 'not among the converted files', module: 'main', element: 'Call_1' },
    { level: 'warning', code: 'DISTRIBUTION_SUM', message: 'sum', module: 'main', element: 'Gateway_1' }
  ]
};

function converted() {
  const modeler = fakeModeler(['Call_1', 'Gateway_1']);
  const result = initConverterResult({ modeler, getCurrent: () => ({ file: 'main.bpmn' }), showMessages() {} });
  result.report(failedConversion);
  assert.deepEqual(modeler.markers('Call_1'), ['synthea-converter-error']);
  assert.deepEqual(modeler.markers('Gateway_1'), ['synthea-converter-warning']);
  assert.deepEqual(modeler.badges(), ['Call_1', 'Gateway_1']);
  assert.equal(status.textContent, 'Converter: 1 error · 1 warning');
  return { modeler, result };
}

test('the next change removes the result of the conversion', () => {
  const { modeler } = converted();
  modeler.change();
  assert.deepEqual([modeler.markers('Call_1'), modeler.markers('Gateway_1'), modeler.badges()], [[], [], []]);
  assert.equal(status.textContent, 'Converter: not run since the last change');
});

test('another diagram can be opened after a conversion with errors', () => {
  const { modeler, result } = converted();
  assert.doesNotThrow(() => modeler.open(['StartEvent_1']));
  assert.deepEqual(modeler.badges(), []);
  assert.equal(status.textContent, 'Converter: not run');
  // the old ids are forgotten: neither the next change nor the next conversion touches them
  assert.doesNotThrow(() => modeler.change());
  assert.doesNotThrow(() => result.report({ items: [] }));
});

test('an element with a converter message can be deleted, the other markers still go away', () => {
  const { modeler } = converted();
  assert.doesNotThrow(() => modeler.remove('Call_1'));
  assert.deepEqual(modeler.markers('Gateway_1'), []);
  assert.deepEqual(modeler.badges(), []);
});
