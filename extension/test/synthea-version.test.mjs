// The pinned Synthea version (tools/synthea-version.json) and the page about updating it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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

// Every page a newcomer starts from names the Synthea version, and no page names another one.
const { version } = JSON.parse(readFileSync('tools/synthea-version.json', 'utf8'));
const pinned = version.replace(/^v/, '');
const PAGES = [
  'README.md', 'examples/lung-cancer/README.md', 'docs-site/src/content/docs/index.mdx',
  ...['basics', 'quickstart', 'glossary', 'modeling-guide', 'implicit-rules', 'converter-overview', 'validator-overview',
    'extension-matrix', 'lint-rules', 'extension-api', 'extension-api-types', 'limitations', 'developer-guide', 'concepts', 'synthea', 'status', 'updating-synthea']
    .map((n) => `docs/${n}.md`)
];

test(`the entry pages name Synthea ${version}`, () => {
  const missing = PAGES.filter((p) => !readFileSync(p, 'utf8').includes(`Synthea ${version}`));
  assert.deepEqual(missing, [], `these pages do not say "Synthea ${version}"`);
});

test(`no page names a Synthea version other than ${version}`, () => {
  const files = ['README.md', ...readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];
  const wrong = [];
  for (const f of files) {
    for (const m of readFileSync(f, 'utf8').matchAll(/Synthea v?(\d+\.\d+\.\d+)/g)) {
      if (m[1] !== pinned) wrong.push(`${f}: ${m[0]}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('the converter writes the pinned Synthea version into every module', () => {
  const target = JSON.parse(readFileSync('extension/src/converter/synthea-target.json', 'utf8'));
  assert.equal(target.version, version, 'extension/src/converter/synthea-target.json must name the version of tools/synthea-version.json');
});
