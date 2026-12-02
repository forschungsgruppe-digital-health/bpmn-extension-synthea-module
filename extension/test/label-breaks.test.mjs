// Line breaks after underscores in the drawn names (extension/src/SyntheaLabelBreaks.js): only the
// text that is drawn changes, and the text renderer gets it for every kind of label.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import SyntheaLabelBreaks, { breakAfterUnderscores } from '../src/SyntheaLabelBreaks.js';

const HAIR = ' ';

test('a hair space follows each underscore inside a word, nothing else changes', () => {
  assert.equal(breakAfterUnderscores('Procedure: Brief_Examination'), `Procedure: Brief_${HAIR}Examination`);
  assert.equal(breakAfterUnderscores('probability_of_lung_cancer'), `probability_${HAIR}of_${HAIR}lung_${HAIR}cancer`);
  assert.equal(breakAfterUnderscores('end_ _x__'), `end_ _${HAIR}x__`);
  assert.equal(breakAfterUnderscores('Diagnosis: Anemia'), 'Diagnosis: Anemia');
  assert.equal(breakAfterUnderscores(undefined), undefined);
});

test('the hair space is a place where the text layout of bpmn-js may break a line', () => {
  // diagram-js splits a line at /(\s|-|­)/ (lib/util/Text.js, semanticShorten)
  assert.ok(/\s/.test(HAIR));
});

test('the text renderer gets the broken text for names, external labels and annotations', () => {
  const seen = [];
  const renderer = {
    createText: (text) => seen.push(['createText', text]),
    getExternalLabelBounds: (bounds, text) => seen.push(['getExternalLabelBounds', text]),
    getTextAnnotationBounds: (bounds, text) => seen.push(['getTextAnnotationBounds', text])
  };
  new SyntheaLabelBreaks(renderer);
  renderer.createText('a_b', {});
  renderer.getExternalLabelBounds({}, 'c_d');
  renderer.getTextAnnotationBounds({}, 'e_f');
  assert.deepEqual(seen, [['createText', `a_${HAIR}b`], ['getExternalLabelBounds', `c_${HAIR}d`], ['getTextAnnotationBounds', `e_${HAIR}f`]]);
});
