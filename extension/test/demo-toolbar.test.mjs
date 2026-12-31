// The toolbar of the modeler page (demo/modeler/index.html): what changes its text while the user works
// stands in front of "Save .bpmn". A button that moved under the mouse would lose the click.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const { document } = new JSDOM(readFileSync(new URL('../../demo/modeler/index.html', import.meta.url), 'utf8')).window;

// The scripts write these texts: the name of the open file (demo/src/main.js) and the converter status
// (demo/src/converter-status.js).
const CHANGING = ['current-name', 'live-status'];

test('toolbar: nothing with a changing text stands between "Save .bpmn" and the end of the bar', () => {
  const ids = [...document.querySelectorAll('.toolbar [id]')].map((element) => element.id);
  for (const id of CHANGING) assert.ok(ids.includes(id), `#${id} is in the toolbar`);
  const after = ids.slice(ids.indexOf('download') + 1);
  assert.deepEqual(after, ['convert'], 'only "Convert to Synthea" follows, and its text is fixed');
  assert.equal(document.querySelector('.toolbar').lastElementChild.lastElementChild.id, 'convert', 'and nothing without an id');
  const order = [...document.querySelectorAll('.toolbar *')];
  assert.ok(order.indexOf(document.querySelector('.toolbar > .spacer')) < order.indexOf(document.querySelector('#live-status')), 'the free space that takes up the changes is in front of the status');
});

test('toolbar: the scripts write no text into the buttons from "Save .bpmn" on', () => {
  const sources = ['main.js', 'converter-status.js', 'converter-panel.js']
    .map((name) => readFileSync(new URL(`../../demo/src/${name}`, import.meta.url), 'utf8')).join('\n');
  for (const id of ['download', 'convert']) {
    assert.doesNotMatch(sources, new RegExp(`\\$\\('#${id}'\\)\\.(textContent|innerHTML|innerText)`), `#${id}`);
  }
});
