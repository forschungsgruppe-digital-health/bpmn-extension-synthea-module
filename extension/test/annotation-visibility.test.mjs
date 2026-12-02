// The switch that hides the text annotations (extension/src/SyntheaAnnotationVisibility.js): which
// elements it marks, what it changes on the canvas, and that its listeners keep the event bus working.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import SyntheaAnnotationVisibility, {
  ANNOTATION_MARKER,
  HIDDEN_CLASS,
  ANNOTATIONS_CHANGED_EVENT,
  isAnnotationPart
} from '../src/SyntheaAnnotationVisibility.js';

const task = { id: 'Task_1', type: 'bpmn:Task' };
const note = { id: 'Note_1', type: 'bpmn:TextAnnotation' };
const assoc = { id: 'Assoc_1', type: 'bpmn:Association', source: task, target: note };
const flow = { id: 'Flow_1', type: 'bpmn:SequenceFlow', source: task, target: task };

test('a text annotation and its association belong to the annotations, nothing else', () => {
  assert.equal(isAnnotationPart(note), true);
  assert.equal(isAnnotationPart(assoc), true);
  assert.equal(isAnnotationPart(task), false);
  assert.equal(isAnnotationPart(flow), false);
  assert.equal(isAnnotationPart({ type: 'bpmn:Association', source: task, target: task }), false);
});

function fakeModeler() {
  const listeners = {};
  const fired = [];
  const markers = new Map();
  const classes = new Set();
  let selected = [note, task];
  const container = {
    ownerDocument: null,
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) }
  };
  return {
    fired, markers, classes, selected: () => selected,
    eventBus: {
      on(names, fn) { for (const n of [].concat(names)) (listeners[n] ||= []).push(fn); },
      fire(name, data) {
        fired.push([name, data]);
        for (const l of listeners[name] || []) assert.equal(l(data), undefined, `a listener of ${name} returned a value`);
      }
    },
    canvas: {
      getContainer: () => container,
      addMarker: (e, m) => markers.set(e.id, m),
      removeMarker: (e) => markers.delete(e.id),
      hasMarker: (e, m) => markers.get(e.id) === m
    },
    elementRegistry: { getAll: () => [task, note, assoc, flow] },
    selection: { get: () => selected, select: (list) => { selected = list; } }
  };
}

test('import marks the annotations; the switch hides them, deselects them and tells the panel', () => {
  const m = fakeModeler();
  const service = new SyntheaAnnotationVisibility(m.eventBus, m.canvas, m.elementRegistry, m.selection);
  m.eventBus.fire('import.done', {});
  assert.deepEqual([...m.markers.keys()].sort(), ['Assoc_1', 'Note_1']);
  assert.equal(m.markers.get('Note_1'), ANNOTATION_MARKER);

  assert.equal(service.isVisible(), true);
  service.setVisible(false);
  assert.equal(service.isVisible(), false);
  assert.ok(m.classes.has(HIDDEN_CLASS));
  assert.deepEqual(m.selected(), [task], 'the hidden annotation is no longer selected');
  assert.deepEqual(m.fired.at(-1), [ANNOTATIONS_CHANGED_EVENT, { visible: false }]);

  service.setVisible(true);
  assert.ok(!m.classes.has(HIDDEN_CLASS));
});

test('an annotation drawn later is marked too', () => {
  const m = fakeModeler();
  new SyntheaAnnotationVisibility(m.eventBus, m.canvas, m.elementRegistry, m.selection);
  m.eventBus.fire('shape.added', { element: { id: 'Note_2', type: 'bpmn:TextAnnotation' } });
  m.eventBus.fire('connection.added', { element: flow });
  assert.ok(m.markers.has('Note_2'));
  assert.ok(!m.markers.has('Flow_1'));
});
