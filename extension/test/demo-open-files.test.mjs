// Opening files in the modeler (demo/src/open-files.js): a file whose name is already open is loaded
// again, and unsaved changes are only dropped after a question.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { takeFiles } from '../../demo/src/open-files.js';

const open = (file, dirty = false) => ({ file, xml: `${file} as it is open`, dirty, savedAt: null });
const fromDisk = (...names) => names.map((file) => ({ file, xml: `${file} from the disk` }));
const names = (entries) => entries.map((entry) => entry.file);
const answering = (answer) => {
  const asked = [];
  return { asked, ask: (question) => { asked.push(question); return answer; } };
};

test('files that are not open yet are added, in their order; the first one is to be shown', () => {
  const files = [open('a.bpmn', true)];
  const { asked, ask } = answering(false);
  const result = takeFiles(files, fromDisk('b.bpmn', 'c.bpmn'), ask);
  assert.deepEqual(names(files), ['a.bpmn', 'b.bpmn', 'c.bpmn']);
  assert.deepEqual([names(result.added), names(result.reloaded), names(result.kept)], [['b.bpmn', 'c.bpmn'], [], []]);
  assert.equal(result.first, files[1]);
  assert.equal(files[1].dirty, false);
  assert.deepEqual(asked, [], 'a changed file that is not opened again needs no question');
});

test('an open file without unsaved changes is loaded again without a question', () => {
  const files = [open('a.bpmn')];
  const [entry] = files;
  const { asked, ask } = answering(false);
  const result = takeFiles(files, fromDisk('a.bpmn'), ask);
  assert.deepEqual(asked, []);
  assert.deepEqual(names(result.reloaded), ['a.bpmn']);
  assert.equal(files[0], entry, 'the same entry, so that the list and the canvas keep their place');
  assert.equal(entry.xml, 'a.bpmn from the disk');
});

test('unsaved changes: one question names every changed file of the action, and only those', () => {
  const files = [open('a.bpmn', true), open('b.bpmn'), open('sub/c.bpmn', true), open('d.bpmn', true)];
  const { asked, ask } = answering(true);
  const result = takeFiles(files, fromDisk('a.bpmn', 'b.bpmn', 'sub/c.bpmn'), ask);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /\ba\.bpmn\b/);
  assert.match(asked[0], /\bsub\/c\.bpmn\b/);
  assert.doesNotMatch(asked[0], /\b[bd]\.bpmn\b/);
  assert.deepEqual(names(result.reloaded), ['a.bpmn', 'b.bpmn', 'sub/c.bpmn']);
  assert.deepEqual(files.map((entry) => entry.dirty), [false, false, false, true]);
});

test('"no" keeps the changed files as they are and opens the others', () => {
  const files = [open('a.bpmn', true), open('b.bpmn')];
  const before = { ...files[0] };
  const result = takeFiles(files, fromDisk('a.bpmn', 'b.bpmn', 'c.bpmn'), answering(false).ask);
  assert.deepEqual(files[0], before);
  assert.equal(files[1].xml, 'b.bpmn from the disk');
  assert.deepEqual(names(files), ['a.bpmn', 'b.bpmn', 'c.bpmn']);
  assert.deepEqual([names(result.added), names(result.reloaded), names(result.kept)], [['c.bpmn'], ['b.bpmn'], ['a.bpmn']]);
  assert.equal(result.first, files[1], 'the first one that was opened, not the kept one');
});

test('"no" with nothing else to open: there is nothing to show, so the canvas stays untouched', () => {
  const files = [open('a.bpmn', true)];
  const result = takeFiles(files, fromDisk('a.bpmn'), answering(false).ask);
  assert.equal(result.first, undefined);
  assert.deepEqual(names(result.kept), ['a.bpmn']);
});
