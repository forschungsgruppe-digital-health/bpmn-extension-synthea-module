// The static checks of `npm run validate` find what they are there for: ESLint (`npm run lint:js`)
// an unused import, an undefined name and an import that does not resolve; the type check
// (`npm run types:check`) a JSDoc type that does not fit the code. Each probe is checked with the
// configuration of the repository, as a file of extension/src/converter/ would be.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { ESLint } from 'eslint';
import { sourceFiles } from '../../tools/check-jsdoc.mjs';

const root = resolve(import.meta.dirname, '../..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

// The command `tsc`, as the package names it (its `exports` do not list the file).
const manifest = createRequire(import.meta.url).resolve('typescript/package.json');
const tsc = join(dirname(manifest), JSON.parse(readFileSync(manifest, 'utf8')).bin.tsc);

async function eslintRules(code, file = 'extension/src/converter/probe.mjs') {
  const [result] = await new ESLint({ cwd: root }).lintText(code, { filePath: join(root, file) });
  return result.messages.map((m) => m.ruleId);
}

test('validate runs both checks', () => {
  assert.match(pkg.scripts.validate, /npm run lint:js\b/);
  assert.match(pkg.scripts.validate, /npm run types:check\b/);
  assert.match(pkg.scripts['lint:js'], /^eslint \. --max-warnings 0$/);
  assert.match(pkg.scripts['types:check'], /^tsc -p tsconfig\.json$/);
});

test('ESLint: an unused import, an undefined name and an import that does not resolve are errors', async () => {
  assert.deepEqual(await eslintRules("import { first } from './ir.mjs';\n\nexport const one = 1;\n"), ['no-unused-vars']);
  assert.deepEqual(await eslintRules('export const one = () => notDefinedAnywhere;\n'), ['no-undef']);
  assert.deepEqual(await eslintRules("import { first } from './no-such-file.mjs';\n\nexport const one = first;\n"), ['import-x/no-unresolved']);
  assert.deepEqual(await eslintRules("import { first } from './ir.mjs';\n\nexport const one = first;\n"), []);
});

test('ESLint: the converter may use neither the globals of the browser nor those of Node', async () => {
  assert.deepEqual(await eslintRules('export const one = () => document.title;\n'), ['no-undef']);
  assert.deepEqual(await eslintRules('export const one = () => process.argv;\n'), ['no-undef']);
  assert.deepEqual(await eslintRules('export const one = () => process.argv;\n', 'extension/src/converter/cli.mjs'), []);
  assert.deepEqual(await eslintRules('export const one = () => document.title;\n', 'extension/src/Probe.js'), []);
});

test('ESLint: the files of the properties panel may use the globals of the browser, but no undefined name', async () => {
  for (const file of ['extension/src/properties-panel/probe.js', 'extension/src/properties-panel/entries/probe.js']) {
    assert.deepEqual(await eslintRules('export const one = () => document.title;\n', file), [], file);
    assert.deepEqual(await eslintRules('export const one = () => notDefinedAnywhere;\n', file), ['no-undef'], file);
  }
});

test('ESLint: generated files are not checked, the sources are', async () => {
  const eslint = new ESLint({ cwd: root });
  assert.equal(await eslint.isPathIgnored(join(root, 'extension/lint/lint-config.js')), true);
  assert.equal(await eslint.isPathIgnored(join(root, 'demo/dist/assets/modeler.js')), true);
  for (const file of ['extension/src/index.js', 'extension/src/converter/convert.mjs', 'extension/lint/bpmnlint-plugin-synthea/index.js', 'demo/src/main.js', 'tools/lint.mjs', 'extension/test/convert.test.mjs']) {
    assert.equal(await eslint.isPathIgnored(join(root, file)), false, file);
  }
});

// A probe next to the sources, checked with the options of tsconfig.json.
function typeErrors(code) {
  const dir = join(root, `.static-check-probe-${process.pid}`);
  mkdirSync(dir);
  try {
    writeFileSync(join(dir, 'probe.mjs'), code);
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ extends: '../tsconfig.json', include: ['probe.mjs'] }));
    try {
      execFileSync(process.execPath, [tsc, '-p', dir], { cwd: root, encoding: 'utf8' });
      return [];
    } catch (err) {
      return [...String(err.stdout).matchAll(/error (TS\d+)/g)].map((m) => m[1]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('type check: a JSDoc type that does not fit the code is an error', () => {
  const wrongReturn = '/**\n * @param {string} path a path\n * @returns {number} its length\n */\nexport function size(path) {\n  return path.trim();\n}\n';
  assert.deepEqual(typeErrors(wrongReturn), ['TS2322']);
  const wrongArgument = "import { fileBaseFor } from '../extension/src/converter/convert.mjs';\n\nexport const base = fileBaseFor(42);\n";
  assert.deepEqual(typeErrors(wrongArgument), ['TS2345']);
  const fits = "import { fileBaseFor } from '../extension/src/converter/convert.mjs';\n\n/** @type {string} */\nexport const base = fileBaseFor('a/b.bpmn');\n";
  assert.deepEqual(typeErrors(fits), []);
});

test('type check: a type or an attribute the extension does not have is an error', () => {
  const probe = (expression) =>
    `import { first } from '../extension/src/converter/ir.mjs';\n\n/** @param {import('../extension/src/converter/ir.mjs').IrNode} node a node */\nexport const probe = (node) => ${expression};\n`;
  assert.deepEqual(typeErrors(probe("first(node.ext, 'synthea:DelayConfig')?.delayUnit")), []);
  assert.deepEqual(typeErrors(probe("first(node.ext, 'synthea:DelayConfig')?.duration")), ['TS2339']);
  assert.deepEqual(typeErrors(probe("!first(node.ext, 'synthea:Delay')")), ['TS2345']);
});

test('type check: tsconfig.json checks all of extension/src and nothing is switched off in a file', () => {
  const config = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8'));
  assert.equal(config.compilerOptions.checkJs, true);
  assert.equal(config.compilerOptions.noEmit, true);
  assert.deepEqual(config.include, ['extension/src/**/*.mjs', 'extension/src/**/*.js']);
  const listed = execFileSync(process.execPath, [tsc, '-p', join(root, 'tsconfig.json'), '--listFilesOnly'], { cwd: root, encoding: 'utf8' });
  for (const file of ['extension/src/index.js', 'extension/src/properties-panel/SyntheaPropertiesProvider.js', 'extension/src/converter/convert.mjs', 'extension/src/core/ranges.mjs']) {
    assert.ok(listed.includes(join(root, file)), `${file} is not type-checked`);
    assert.doesNotMatch(readFileSync(join(root, file), 'utf8'), /@ts-nocheck|@ts-ignore/, file);
  }
});

// The panel was one file of almost 1,700 lines; this keeps its parts small enough to read at once.
test('no file of the properties panel is longer than 350 lines', () => {
  const files = sourceFiles().filter((file) => file.startsWith('extension/src/properties-panel/'));
  assert.ok(files.includes('extension/src/properties-panel/groups/index.js'), 'the files are not found');
  const lines = (file) => readFileSync(join(root, file), 'utf8').trimEnd().split('\n').length;
  assert.deepEqual(files.filter((file) => lines(file) > 350), []);
});
