// docs/extension-api.md keeps its promises: the bpmn-js snippet is the file CI builds, the Node
// snippet runs, and the generated type reference is current.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { generateApiReference } from '../../tools/gen-extension-api.mjs';
import { loadValues } from '../../tools/moddle-to-xsd.mjs';

const root = resolve(import.meta.dirname, '../..');
const doc = readFileSync(join(root, 'docs/extension-api.md'), 'utf8');
const blocks = [...doc.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);

test('the bpmn-js snippet is examples/consumer/src/main.js', () => {
  const main = readFileSync(join(root, 'examples/consumer/src/main.js'), 'utf8');
  assert.equal(blocks[0].trimEnd(), main.trimEnd());
});

test('the Node snippet runs and prints the state type of a state', () => {
  const dir = mkdtempSync(join(tmpdir(), 'api-doc-'));
  // the snippet imports the package by its name, which Node resolves from inside the repository
  const script = join(root, `.api-doc-snippet-${process.pid}.mjs`);
  try {
    copyFileSync(join(root, 'examples/lung-cancer/bpmn/anemia-submodule.bpmn'), join(dir, 'diagram.bpmn'));
    writeFileSync(script, blocks[1]);
    const stdout = execFileSync('node', [script], { cwd: dir, encoding: 'utf8' });
    assert.match(stdout, /Diagnosis: Anemia ConditionOnset 271737000/);
  } finally {
    rmSync(script, { force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the convert snippet writes the modules of a pathway to files', () => {
  const snippet = blocks.find((block) => block.includes('await convert(inputs'));
  assert.ok(snippet, 'the page has no snippet that calls convert(inputs, ...)');
  assert.ok(blocks.indexOf(snippet) > 1, 'the first two snippets are the ones the tests above read');
  const dir = mkdtempSync(join(tmpdir(), 'api-doc-'));
  const script = join(root, `.api-doc-convert-${process.pid}.mjs`);
  try {
    for (const file of ['bpmn/anemia-submodule.bpmn', 'dmn/severe-anemia-probability.dmn', 'dmn/transfusion-needed.dmn']) {
      copyFileSync(join(root, 'examples/lung-cancer', file), join(dir, file.split('/')[1]));
    }
    writeFileSync(script, snippet);
    execFileSync('node', [script], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
    const module = JSON.parse(readFileSync(join(dir, 'modules/anemia_submodule.json'), 'utf8'));
    assert.equal(typeof module.name, 'string');
    assert.ok(Object.keys(module.states).length > 5);
  } finally {
    rmSync(script, { force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the page names every service of the two modules, and the snippet that switches services off names real ones', async () => {
  // read as text: the main module imports bpmn-js, which plain Node.js does not resolve
  const sources = ['extension/src/index.js', 'extension/src/converter-feedback.js'].map((file) => readFileSync(join(root, file), 'utf8'));
  const services = sources.flatMap((source) => [...source.matchAll(/^ {2}(\w+): \['type', /gm)].map((m) => m[1]));
  assert.ok(services.length >= 10, 'the services of the modules were not found');
  const exported = sources.flatMap((source) => [...source.matchAll(/^export \{([^}]+)\}/gm)].flatMap((m) => m[1].split(',').map((name) => name.trim())));
  assert.ok(exported.length >= 4, 'the exports of the modules were not found');
  for (const name of [...services, ...exported, ...Object.keys(await import('../src/converter/convert.mjs'))]) {
    assert.ok(doc.includes(`\`${name}\``), `the page does not name ${name}`);
  }
  const keep = blocks.find((block) => block.includes('const keepEditor'));
  const switched = [...keep.matchAll(/^\s+(\w+): \['value', null\]/gm)].map((m) => m[1]);
  assert.ok(switched.length > 0);
  for (const service of switched) assert.ok(services.includes(service), `${service} is no service of the main module`);
});

test('the type reference is current', () => {
  const descriptorPath = join(root, 'extension/model/synthea.json');
  const expected = generateApiReference(JSON.parse(readFileSync(descriptorPath, 'utf8')), loadValues(descriptorPath));
  assert.equal(readFileSync(join(root, 'docs/extension-api-types.md'), 'utf8'), expected);
});

test('the page links the reference and names the commands that keep it honest', () => {
  assert.ok(doc.includes('(extension-api-types.md)'));
  for (const command of ['npm run api:gen', 'npm run xsd:gen', 'npm run validate']) assert.ok(doc.includes(command), command);
});

const { exports: entries, peerDependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

// The peer packages an entry imports, found by bundling it with every package left out.
async function peersOf(entry) {
  const { metafile } = await build({ entryPoints: [join(root, entries[entry])], bundle: true, write: false, metafile: true, format: 'esm', packages: 'external', logLevel: 'silent' });
  const imported = Object.values(metafile.outputs).flatMap((o) => o.imports.map((i) => i.path));
  return Object.keys(peerDependencies).filter((peer) => imported.some((path) => path === peer || path.startsWith(`${peer}/`))).sort();
}

test('the page names the packages the main entry cannot be built without, and the entries that need none', async () => {
  const line = (start) => doc.split('\n').find((l) => l.startsWith(start)) ?? '';
  const names = (text) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

  const [needs] = line('- **The main entry** needs').split('. ');
  assert.deepEqual(names(needs).sort(), await peersOf('.'));

  const others = names(line('- **The other entries**').split(' import')[0]);
  const code = Object.keys(entries).filter((entry) => entry !== '.' && /\.m?js$/.test(entries[entry]));
  for (const entry of code) {
    assert.deepEqual(await peersOf(entry), [], entry);
    assert.ok(others.includes(entry.slice(1)), `the page does not name ${entry}`);
  }
});
