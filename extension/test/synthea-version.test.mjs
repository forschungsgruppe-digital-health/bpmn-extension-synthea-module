// The pinned Synthea version (tools/synthea-version.json) and the page about updating it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { differences } from '../../tools/check-synthea-version.mjs';
import { render } from '../../tools/gen-synthea-doc.mjs';

test('the comparison names new and removed classes and fields', () => {
  const known = { states: { A: ['x'], Gone: [] }, transitions: {}, conditions: {} };
  const found = { states: { A: ['y'] }, transitions: { T: [] }, conditions: {} };
  assert.deepEqual(differences(known, found), [
    'states: A has a new field y',
    'states: A no longer has the field x',
    'states: class Gone is gone',
    'transitions: new class T (fields: none)'
  ]);
  assert.deepEqual(differences(known, known), []);
});

test('docs/updating-synthea.md is current (npm run synthea:doc)', () => {
  assert.equal(readFileSync('docs/updating-synthea.md', 'utf8'), render());
});
