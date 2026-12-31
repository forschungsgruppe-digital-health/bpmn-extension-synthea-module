// Smoke tests for tools/check-package-conventions.mjs.
//
// The conventions check is the bpmn.io naming and packaging gate for the
// published packages (the main package and a published lint plugin), and with
// --publish the guard of `npm run publish:check` against the template's placeholders.
// Each case copies the package files of this repository into a scratch
// directory, changes them and runs the checker there. The lint plugin of this
// repository is private and so not checked; the copies get a small published
// plugin in its place (publishedPlugin()), so that the rules for one stay tested. Every change in a case
// breaks a different rule, so each expected violation can only come from its
// own change; the unchanged copy passes. A case groups several changes because
// every run packs the packages with npm, which takes a while.
//
// Run: npm run test:tools
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_REPOSITORY, repositoryOf } from '../lib/versions.mjs';

const cli = fileURLToPath(new URL('../check-package-conventions.mjs', import.meta.url));
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const rootPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

// The files of this repository the cases change.
const PLUGIN = rootPkg.workspaces.find((w) => w.startsWith('extension/lint/'));
const PLUGIN_RULE = `${PLUGIN}/rules/label-required.js`;
const DESCRIPTOR = rootPkg.exports['./model'].replace(/^\.\//, '');
const XSD = rootPkg.exports['./xsd'].replace(/^\.\//, '');
// The editor modules that import a package of the properties panel, in extension/src/ and below it.
const importersOf = (name) => readdirSync(join(ROOT, 'extension/src'), { recursive: true })
  .filter((f) => f.endsWith('.js'))
  .map((f) => `extension/src/${f.split(sep).join('/')}`)
  .filter((f) => readFileSync(join(ROOT, f), 'utf8').includes(`from '${name}'`));
const PANEL_IMPORTERS = importersOf('@bpmn-io/properties-panel');
const PANEL_SERVICE_IMPORTERS = importersOf('bpmn-js-properties-panel');

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// One reported violation: " - <file>: <message...>" (file may carry :<line>).
const violation = (file, message) => new RegExp(`^ - ${esc(file)}(?::\\d+)?: ${message}`, 'm');

let scratch;
let pristine;

// Runs the checker in `cwd` and resolves with its exit code and output.
function run(cwd, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], { cwd });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out }));
  });
}

// A fresh copy of the package files, changed by `edit(dir)`.
async function check(name, edit, args = []) {
  const dir = join(scratch, name.replace(/[^\w-]+/g, '-'));
  cpSync(pristine, dir, { recursive: true });
  if (edit) await edit(dir);
  return run(dir, args);
}

const readJson = (dir, file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
function editJson(dir, file, change) {
  const value = readJson(dir, file);
  change(value);
  writeFileSync(join(dir, file), JSON.stringify(value, null, 2));
}
const write = (dir, file, text) => writeFileSync(join(dir, file), text);
const prepend = (dir, file, text) => write(dir, file, text + readFileSync(join(dir, file), 'utf8'));

// Replace everything of the template the --publish guard looks for.
function ownNames(dir) {
  editJson(dir, 'package.json', (pkg) => {
    pkg.name = 'bpmn-js-acme-flow';
    pkg.description = 'Acme flow annotations for bpmn-js.';
    pkg.author = 'Acme Inc.';
    pkg.homepage = 'https://github.com/acme/bpmn-js-acme-flow#readme';
    pkg.bugs = { url: 'https://github.com/acme/bpmn-js-acme-flow/issues' };
    pkg.repository = { type: 'git', url: 'git+https://github.com/acme/bpmn-js-acme-flow.git' };
  });
  editJson(dir, `${PLUGIN}/package.json`, (pkg) => {
    pkg.name = 'bpmnlint-plugin-acmeflow';
    pkg.repository = { ...pkg.repository, url: 'git+https://github.com/acme/bpmn-js-acme-flow.git' };
  });
  editJson(dir, DESCRIPTOR, (d) => {
    d.name = 'AcmeFlow';
    d.prefix = 'acme';
    d.uri = 'https://schemas.acme.org/flow/1.0';
  });
  for (const file of ['LICENSE', `${PLUGIN}/LICENSE`]) {
    const text = readFileSync(join(dir, file), 'utf8');
    write(dir, file, text.replace(/^Copyright .*$/m, 'Copyright (c) 2026 Acme Inc.'));
  }
  write(dir, 'README.md', '# Acme flow\n');
  write(dir, `${PLUGIN}/README.md`, '# bpmnlint-plugin-acmeflow\n');
}

// What still describes the template or names its holder after the rename. Set
// explicitly, as in placeholderNames().
const TEMPLATE_URL = `https://github.com/${TEMPLATE_REPOSITORY}`;
const TEMPLATE_HOLDER = 'Forschungsgruppe Digital Health';
function templateTexts(dir) {
  ownNames(dir);
  editJson(dir, 'package.json', (pkg) => {
    pkg.description = 'Template for a custom BPMN 2.0 / bpmn.io extension with automated conformance checks.';
    pkg.author = { name: TEMPLATE_HOLDER };
    pkg.homepage = `${TEMPLATE_URL}#readme`;
    pkg.bugs = { url: `${TEMPLATE_URL}/issues` };
  });
  editJson(dir, `${PLUGIN}/package.json`, (pkg) => { pkg.repository = { url: `git+${TEMPLATE_URL}.git`, directory: PLUGIN }; });
  write(dir, `${PLUGIN}/LICENSE`, `MIT License\n\nCopyright (c) 2026 ${TEMPLATE_HOLDER}\n`);
  write(dir, `${PLUGIN}/README.md`, `# Plugin\n\nMore in [usage](${TEMPLATE_URL}/blob/main/docs/usage.md).\n`);
  write(dir, 'README.md', '# BPMN Extension Template\n');
  write(dir, 'SECURITY.md', `# Security\n\n<${TEMPLATE_URL}/security/advisories/new>\n`);
}

// docs/templates/ copied to the root and not filled in.
function unfilled(dir) {
  ownNames(dir);
  write(dir, 'README.md', [
    '# {{TITLE}}', '<!-- template: one sentence -->', '{{SUMMARY}} {{TITLE}}', 'Runs on ${{ github.sha }} and {{lower}}.', ''
  ].join('\n'));
  write(dir, 'CITATION.cff', '# template: fill this in\ntitle: "{{TITLE}}"\n');
}

// The template's placeholders, set explicitly so the cases do not depend on
// whether this repository still carries them.
function placeholderNames(dir) {
  ownNames(dir);
  editJson(dir, 'package.json', (pkg) => { pkg.name = 'bpmn-js-my-extension'; });
  editJson(dir, `${PLUGIN}/package.json`, (pkg) => { pkg.name = 'bpmnlint-plugin-myext'; });
  editJson(dir, DESCRIPTOR, (d) => {
    d.name = 'MyExtension';
    d.prefix = 'myext';
    d.uri = 'http://example.com/schema/my-extension/1.0';
  });
  for (const file of ['LICENSE', `${PLUGIN}/LICENSE`]) {
    const text = readFileSync(join(dir, file), 'utf8');
    write(dir, file, text.replace(/^Copyright .*$/m, 'Copyright (c) <year> <your name>'));
  }
}

// A lint plugin as the conventions want one, in place of the private one: no
// dependencies, a rule that reads a helper under lib/, its own LICENSE.
function publishedPlugin(dir) {
  const plugin = join(dir, PLUGIN);
  rmSync(plugin, { recursive: true, force: true });
  for (const sub of ['lib', 'rules']) mkdirSync(join(plugin, sub), { recursive: true });
  write(dir, `${PLUGIN}/package.json`, JSON.stringify({
    name: rootPkg.workspaces.find((w) => w.startsWith('extension/lint/')).split('/').pop(),
    version: rootPkg.version,
    description: 'bpmnlint plugin of the scratch copy.',
    main: 'index.js',
    license: 'MIT',
    keywords: ['bpmnlint', 'bpmnlint-plugin'],
    repository: { ...rootPkg.repository, directory: PLUGIN },
    files: ['index.js', 'lib', 'rules'],
    peerDependencies: { bpmnlint: '^11.5.0 || ^12.0.0' }
  }, null, 2));
  write(dir, `${PLUGIN}/index.js`, "module.exports = { configs: { recommended: { rules: { 'label-required': 'error' } } } };\n");
  write(dir, `${PLUGIN}/lib/is.js`, 'module.exports = (node, type) => node.$instanceOf(type);\n');
  write(dir, `${PLUGIN}/rules/label-required.js`, [
    "const is = require('../lib/is');",
    'module.exports = () => ({',
    "  check(node, reporter) { if (is(node, 'bpmn:Task') && !node.name) reporter.report(node.id, 'Element is missing a label'); }",
    '});',
    ''
  ].join('\n'));
  cpSync(join(dir, 'LICENSE'), join(plugin, 'LICENSE'));
  write(dir, `${PLUGIN}/README.md`, '# Lint plugin\n');
}

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'check-package-conventions-'));
  pristine = join(scratch, 'pristine');
  mkdirSync(pristine);
  for (const file of ['package.json', 'LICENSE', 'README.md']) cpSync(join(ROOT, file), join(pristine, file));
  // The workspaces, without anything npm installed and without the tests,
  // which the published packages do not ship.
  const skip = (src) => relative(ROOT, src).split(sep).some((p) => p === 'node_modules' || p === 'test');
  cpSync(join(ROOT, 'extension'), join(pristine, 'extension'), { recursive: true, filter: (src) => !skip(src) });
  mkdirSync(join(pristine, 'demo'));
  cpSync(join(ROOT, 'demo', 'package.json'), join(pristine, 'demo', 'package.json'));
  publishedPlugin(pristine);
  // The rules for a bpmn-js module apply to a name with "bpmn-js-", which the name of this
  // repository's package lacks.
  editJson(pristine, 'package.json', (pkg) => { pkg.name = `@${repositoryOf(rootPkg).split('/')[0]}/bpmn-js-scratch`; });
});

after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

test('passes on the repository', async () => {
  const r = await run(ROOT);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`^package conventions OK: package\\.json \\(${esc(rootPkg.name)}\\)$`, 'm'));
  assert.match(r.out, /^note: extension\/lint\/[^/]+\/package\.json: \S+ is private, so it is not published and not checked$/m);
  assert.match(r.out, /^template placeholders not checked \(npm run publish:check runs this check with --publish\)$/m);
});

test('the copies hold the files the cases change', () => {
  assert.ok(PLUGIN, 'no workspace under extension/lint/');
  assert.ok(PANEL_IMPORTERS.length, 'no file under extension/src/ imports @bpmn-io/properties-panel');
  assert.ok(PANEL_SERVICE_IMPORTERS.length, 'no file under extension/src/ imports bpmn-js-properties-panel');
  for (const file of ['package.json', 'LICENSE', DESCRIPTOR, XSD, ...PANEL_IMPORTERS, ...PANEL_SERVICE_IMPORTERS, PLUGIN_RULE,
    `${PLUGIN}/package.json`, `${PLUGIN}/LICENSE`]) {
    assert.ok(existsSync(join(pristine, file)), `${file} is missing from the scratch copy`);
  }
});

test('rejects an unknown argument', async () => {
  const r = await run(ROOT, ['--publsh']);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^unknown argument: --publsh$/m);
});

// [name, edit, expected violations, args]. Every case must exit 1 with at
// least these violations and never report "OK".
const failing = [
  // repository.url (issue #7), in the main package and the plugin.
  ['no repository', (d) => {
    editJson(d, 'package.json', (p) => { delete p.repository; });
    editJson(d, `${PLUGIN}/package.json`, (p) => { delete p.repository; });
  }, [
    violation('package.json', 'missing "repository\\.url" \\(npm provenance rejects the publish without it\\)'),
    violation(`${PLUGIN}/package.json`,
      'missing "repository\\.url" \\(npm provenance rejects the publish without it\\)')
  ]],
  ['repository without url', (d) => editJson(d, 'package.json', (p) => { p.repository = { type: 'git' }; }),
    [violation('package.json', 'missing "repository\\.url"')]],
  ['blank repository.url', (d) => editJson(d, 'package.json', (p) => { p.repository.url = '  '; }),
    [violation('package.json', 'missing "repository\\.url"')]],

  // The bpmn.io UI stack is a peer, never a dependency. The issue's repro:
  // diagram-js and both properties-panel packages moved into "dependencies",
  // the optional peers and peerDependenciesMeta removed.
  ['UI stack as dependencies', (d) => editJson(d, 'package.json', (p) => {
    p.dependencies = {};
    for (const name of ['diagram-js', '@bpmn-io/properties-panel', 'bpmn-js-properties-panel']) {
      p.dependencies[name] = p.peerDependencies[name];
      delete p.peerDependencies[name];
    }
    delete p.peerDependenciesMeta;
    p.optionalDependencies = { 'bpmn-js': p.peerDependencies['bpmn-js'] };
  }), [
    violation('package.json', '"diagram-js" must be a peerDependency, not in "dependencies"'),
    violation('package.json', '"@bpmn-io/properties-panel" must be a peerDependency, not in "dependencies"'),
    violation('package.json', '"bpmn-js-properties-panel" must be a peerDependency, not in "dependencies"'),
    violation('package.json', '"bpmn-js" must be a peerDependency, not in "optionalDependencies"'),
    violation('package.json', 'a bpmn-js extension must declare "diagram-js" as a peerDependency'),
    ...PANEL_IMPORTERS.map((file) => violation(file, 'imports "@bpmn-io/properties-panel", so package\\.json must declare ' +
      '"@bpmn-io/properties-panel" in "peerDependencies" \\(it may be optional')),
    ...PANEL_SERVICE_IMPORTERS.map((file) => violation(file, 'imports "bpmn-js-properties-panel", so package\\.json must declare ' +
      '"bpmn-js-properties-panel" in "peerDependencies"'))
  ]],
  ['optional bpmn-js peer', (d) => editJson(d, 'package.json', (p) => {
    p.peerDependenciesMeta['bpmn-js'] = { optional: true };
  }), [violation('package.json', '"bpmn-js" is a required peer of a bpmn-js extension; do not mark it optional')]],

  // The main package's own fields. A name without "bpmn-js-" turns off the
  // bpmn-js peer rules, so the missing bpmn-js peer is a case of its own.
  ['broken main manifest', (d) => editJson(d, 'package.json', (p) => {
    p.name = 'my-extension';
    p.type = 'commonjs';
    delete p.license;
    p.exports.import = p.exports['.'];
  }), [
    violation('package.json', 'name "my-extension" should start with "bpmn-js-" or "bpmnlint-plugin-"'),
    violation('package.json', '"type" should be "module"'),
    violation('package.json', 'missing "license" field'),
    violation('package.json', '"exports" mixes subpaths \\("\\./\\.\\.\\."\\) and conditions')
  ]],
  ['no LICENSE, no bpmn-js peer, no root export', (d) => {
    rmSync(join(d, 'LICENSE'));
    editJson(d, 'package.json', (p) => {
      delete p.peerDependencies['bpmn-js'];
      delete p.exports['.'];
    });
  }, [
    violation('package.json', 'the tarball of \\S+ has no LICENSE file'),
    violation('package.json', 'a bpmn-js extension must declare "bpmn-js" as a peerDependency'),
    // "main" is still set, but Node ignores it once "exports" is.
    violation('package.json', '"exports" has no "\\." entry, so `import \'[^\']+\'` fails with ' +
      'ERR_PACKAGE_PATH_NOT_EXPORTED')
  ]],

  // Imports of the shipped scripts.
  ['broken imports', (d) => {
    write(d, 'extension/src/util.js', "import { isArray } from 'min-dash';\nexport default isArray;\n");
    write(d, 'extension/src/helper.js', 'export default 1;\n');
    write(d, 'extension/src/uses-helper.js', [
      '/** Uses the helper. */',
      "import helper from './helper.js';",
      "export { default as renderer } from './MyExtRenderer.js';",
      'export default helper;',
      ''
    ].join('\n'));
    editJson(d, 'package.json', (p) => { p.files.push('!extension/src/helper.js'); });
  }, [
    violation('extension/src/util.js:1', 'imports "min-dash", but package\\.json declares no "min-dash" in ' +
      '"dependencies" or "peerDependencies"'),
    violation('extension/src/uses-helper.js:2', 'imports "\\./helper\\.js", which is not in the tarball'),
    violation('extension/src/uses-helper.js:3', 'imports "\\./MyExtRenderer\\.js", which is not in the tarball')
  ]],

  // Entry points. npm always packs the "main" file, so another export is
  // excluded by "files".
  ['no exports and no main', (d) => editJson(d, 'package.json', (p) => { delete p.exports; delete p.main; }),
    [violation('package.json', 'has neither "exports" nor "main"')]],
  ['broken entry points', (d) => editJson(d, 'package.json', (p) => {
    p.exports['./moddle'] = DESCRIPTOR;
    p.exports['./missing'] = './extension/model/missing.json';
    p.exports['./renderers/*'] = './extension/src/renderers/*.js';
    p.files.push(`!${XSD}`);
    p.main = './dist/index.js';
  }), [
    violation('package.json', `"exports" target "${esc(DESCRIPTOR)}" must start with "\\./"`),
    violation('package.json', '"exports" target "\\./extension/model/missing\\.json" is not in the tarball'),
    violation('package.json', '"exports" target "\\./extension/src/renderers/\\*\\.js" is not in the tarball'),
    violation('package.json', `"exports" target "\\./${esc(XSD)}" is not in the tarball`),
    violation('package.json', '"main" "\\./dist/index\\.js" is not in the tarball')
  ]],

  // The lint plugin, a package of its own.
  ['broken plugin manifest', (d) => editJson(d, `${PLUGIN}/package.json`, (p) => {
    p.name = 'myext-lint';
    delete p.license;
    p.exports = './index.js';
    delete p.peerDependencies;
    p.dependencies = { bpmnlint: '^12.2.0' };
    p.main = 'plugin.js';
  }), [
    violation(`${PLUGIN}/package.json`, 'name "myext-lint" must be "bpmnlint-plugin-<name>"'),
    violation(`${PLUGIN}/package.json`, 'missing "license" field'),
    violation(`${PLUGIN}/package.json`, 'has an "exports" map; remove it'),
    violation(`${PLUGIN}/package.json`, 'must declare "bpmnlint" as a peerDependency'),
    violation(`${PLUGIN}/package.json`, '"bpmnlint" must be a peerDependency, not a dependency'),
    violation(`${PLUGIN}/package.json`, '"main" plugin\\.js is not in the tarball')
  ]],
  // The issue's repro: a rule requires bpmnlint-utils, which nothing declares.
  ['broken plugin files', (d) => {
    rmSync(join(d, PLUGIN, 'LICENSE'));
    prepend(d, PLUGIN_RULE, "const { is } = require('bpmnlint-utils');\n");
    editJson(d, `${PLUGIN}/package.json`, (p) => { p.files = p.files.filter((f) => f !== 'lib'); });
  }, [
    violation(`${PLUGIN}/package.json`, 'the tarball of \\S+ has no LICENSE file'),
    violation(`${PLUGIN_RULE}:1`, `imports "bpmnlint-utils", but ${esc(PLUGIN)}/package\\.json declares no ` +
      '"bpmnlint-utils" in "dependencies" or "peerDependencies".*inline small helpers'),
    new RegExp(`^ - ${esc(PLUGIN)}/rules/\\S+:\\d+: imports "\\.\\./lib/[^"]+", which is not in the tarball`, 'm')
  ]],
  ['plugin workspace outside extension/lint', (d) => {
    mkdirSync(join(d, 'plugins', 'bpmnlint-plugin-extra'), { recursive: true });
    write(d, 'plugins/bpmnlint-plugin-extra/index.js', 'module.exports = { configs: {} };\n');
    write(d, 'plugins/bpmnlint-plugin-extra/package.json', JSON.stringify({
      name: 'bpmnlint-plugin-extra', version: '0.1.0', main: 'index.js', peerDependencies: { bpmnlint: '^12.0.0' }
    }));
    editJson(d, 'package.json', (p) => { p.workspaces.push('plugins/*'); });
  }, [
    violation('plugins/bpmnlint-plugin-extra/package.json', 'missing "license" field'),
    violation('plugins/bpmnlint-plugin-extra/package.json', 'missing "repository\\.url"')
  ]],

  // --publish: the template's placeholders.
  ['placeholders with --publish', (d) => {
    placeholderNames(d);
    editJson(d, 'package.json', (p) => { p.homepage = 'https://example.com/my-project'; });
  }, [
    violation('package.json', 'name "bpmn-js-my-extension" is the template\'s placeholder'),
    violation(`${PLUGIN}/package.json`, 'name "bpmnlint-plugin-myext" is the template\'s placeholder'),
    violation('package.json', '"homepage" https://example\\.com/my-project is a placeholder URL'),
    violation(DESCRIPTOR, '"uri" http://example\\.com/schema/my-extension/1\\.0 is the template\'s placeholder'),
    violation(DESCRIPTOR, '"prefix" "myext" is the template\'s placeholder'),
    violation(DESCRIPTOR, '"name" "MyExtension" is the template\'s placeholder'),
    violation('LICENSE', 'still has the placeholder "<year>"'),
    violation(`${PLUGIN}/LICENSE`, 'still has the placeholder "<year>"'),
    /^Replace what is left of the template before publishing/m
  ], ['--publish']],
  ['the template\'s texts with --publish', templateTexts, [
    violation('package.json', '"description" still describes the template'),
    violation('package.json', `"author" still names the template's author "${TEMPLATE_HOLDER}"`),
    violation('package.json', `"homepage" ${esc(TEMPLATE_URL)}#readme leads to the template`),
    violation('package.json', `"bugs" ${esc(TEMPLATE_URL)}/issues leads to the template`),
    violation(`${PLUGIN}/package.json`, '"repository" still names the template'),
    violation(`${PLUGIN}/LICENSE`, `still names the template's copyright holder \\("Copyright \\(c\\) 2026 ${TEMPLATE_HOLDER}"\\)`),
    violation(`${PLUGIN}/README.md:3`, 'links to a page of the template'),
    violation('README.md', "is still the template's; replace it with docs/templates/README\\.md"),
    violation('SECURITY.md:3', 'links to a page of the template'),
    /^Replace what is left of the template before publishing/m
  ], ['--publish']],
  ['an unfilled README and CITATION.cff with --publish', unfilled, [
    violation('README.md', 'fill in \\{\\{TITLE\\}\\}, \\{\\{SUMMARY\\}\\}$'),
    violation('README.md', 'delete the notes that start with "template:"'),
    violation('CITATION.cff', 'fill in \\{\\{TITLE\\}\\}$'),
    violation('CITATION.cff', 'delete the notes that start with "template:"')
  ], ['--publish']]
];

const passing = [
  ['an unchanged copy', null],
  // What the rules allow: required (not optional) properties-panel peers, a
  // declared dependency, imports that only appear in comments, strings and
  // regular expressions, built-ins, an exports pattern that matches a file.
  ['allowed variants', (d) => {
    editJson(d, 'package.json', (p) => {
      delete p.peerDependenciesMeta;
      p.dependencies = { ...p.dependencies, 'min-dash': '^4.0.0' };
      p.exports['./model/*'] = './extension/model/*';
    });
    write(d, 'extension/src/util.js', [
      "// import { isArray } from 'lodash';",
      "/* const x = require('lodash'); */",
      'const code = "import BpmnModeler from \'bpmn-js-undeclared/lib/Modeler\';";',
      "const re = /['\"]import y from 'regex-only'/;",
      "const tpl = `import z from 'template-only' ${'{'}`;",
      "import { isArray } from 'min-dash';",
      "import { join } from 'node:path';",
      "import fs from 'fs';",
      "import { is } from 'bpmn-js/lib/util/ModelUtil';",
      'export default { code, re, tpl, isArray, join, fs, is };',
      ''
    ].join('\n'));
    prepend(d, PLUGIN_RULE, [
      "const path = require('node:path');",
      "const util = require('util');",
      "const { is } = require('bpmnlint-utils');",
      ''
    ].join('\n'));
    editJson(d, `${PLUGIN}/package.json`, (p) => { p.dependencies = { 'bpmnlint-utils': '^1.1.1' }; });
  }],
  // Root conditions without subpaths ("exports" sugar for ".").
  ['conditions-only exports', (d) => editJson(d, 'package.json', (p) => {
    p.exports = { import: p.exports['.'], default: p.exports['.'] };
  })],
  ['placeholders without --publish', placeholderNames],
  ['own names with --publish', ownNames, ['--publish']],
  ['a credit to the template with --publish', (d) => {
    ownNames(d);
    write(d, 'README.md', [
      '# Acme flow', '', `Created from the [template](${TEMPLATE_URL}). \${{ github.sha }}`,
      `Its [README](${TEMPLATE_URL}#readme), [release](${TEMPLATE_URL}/releases/tag/v1.0.0), [commit](${TEMPLATE_URL}/tree/0123abc).`, ''
    ].join('\n'));
    // The template's MIT notice, kept above the own one.
    write(d, `${PLUGIN}/LICENSE`, `MIT License\n\nCopyright (c) 2026 ${TEMPLATE_HOLDER}\nCopyright (c) 2026 Acme\n`);
  }, ['--publish']],
  // The template's own organization stays the holder of what it creates.
  ['the same holder in the template\'s organization with --publish', (d) => {
    ownNames(d);
    editJson(d, 'package.json', (p) => {
      p.author = TEMPLATE_HOLDER;
      p.repository.url = `git+https://github.com/${TEMPLATE_REPOSITORY.split('/')[0]}/bpmn-js-acme-flow.git`;
    });
    for (const file of ['LICENSE', `${PLUGIN}/LICENSE`]) write(d, file, `MIT License\n\nCopyright (c) 2026 ${TEMPLATE_HOLDER}\n`);
  }, ['--publish']]
];

describe('check-package-conventions', { concurrency: true }, () => {
  test('without --publish, a repository created from the template gets its leftovers as a note', async () => {
    const r = await check('leftovers-note', templateTexts, []);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^note: this still describes the template; /m);
    assert.match(r.out, violation('README.md', "is still the template's"));
    const own = await check('no-note', ownNames, []);
    assert.doesNotMatch(own.out, /^note:/m);
    // In the template itself, all of this is on purpose.
    const template = await check('template', (d) => {
      templateTexts(d);
      editJson(d, 'package.json', (p) => { p.repository.url = `git+${TEMPLATE_URL}.git`; });
    }, []);
    assert.equal(template.code, 0, template.out);
    assert.doesNotMatch(template.out, /^note:/m);
  });

  // A repository created from the template may fill in or delete docs/templates/.
  const own = repositoryOf(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))) !== TEMPLATE_REPOSITORY;
  test('docs/templates/, filled in and without its notes, passes with --publish',
    { skip: own && 'not the template' }, async () => {
      const r = await check('filled-in', (d) => {
        ownNames(d);
        for (const file of ['README.md', 'CITATION.cff']) {
          const text = readFileSync(join(ROOT, 'docs/templates', file), 'utf8');
          assert.match(text, /template:/);
          write(d, file, text
            .replace(/<!--\s*template:[\s\S]*?-->/g, '')
            .replace(/^\s*# template:.*\r?\n/gm, '')
            .replace(/\{\{[A-Z_]+\}\}/g, 'acme'));
        }
      }, ['--publish']);
      assert.equal(r.code, 0, r.out);
    });

  test('a name in the scope of the repository owner needs no bpmn-js- prefix; another scope does', async () => {
    const scoped = (name) => (d) => {
      ownNames(d);
      editJson(d, 'package.json', (p) => { p.name = name; });
    };
    const own = await check('owner-scope', scoped('@acme/flow-annotations'), ['--publish']);
    assert.equal(own.code, 0, own.out);
    const other = await check('other-scope', scoped('@someone/flow-annotations'));
    assert.equal(other.code, 1, other.out);
    assert.match(other.out, violation('package.json',
      'name "@someone/flow-annotations" should start with "bpmn-js-" or "bpmnlint-plugin-", or be in the scope of the repository owner \\(@acme/\\.\\.\\.\\)'));
  });

  test('a private lint plugin is named and not checked', async () => {
    const r = await check('private-plugin', (d) => {
      ownNames(d);
      editJson(d, `${PLUGIN}/package.json`, (p) => {
        p.private = true;
        delete p.peerDependencies;
        delete p.repository;
        p.dependencies = { 'bpmnlint-utils': '^1.1.1' };
      });
      rmSync(join(d, PLUGIN, 'LICENSE'));
    }, ['--publish']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^package conventions OK: package\.json \(bpmn-js-acme-flow\)$/m);
    assert.match(r.out, new RegExp(`^note: ${esc(PLUGIN)}/package\\.json: bpmnlint-plugin-acmeflow is private, so it is not published and not checked$`, 'm'));
  });

  test('a package that is neither the main package nor a lint plugin is not checked', async () => {
    const r = await check('other-packages', (d) => {
      // Not directly under extension/lint/ and no workspace, and a workspace of another name.
      for (const [dir, name] of [['plugins/extra', 'bpmnlint-plugin-extra'], ['packages/other', 'acme-other']]) {
        mkdirSync(join(d, dir), { recursive: true });
        write(d, `${dir}/package.json`, JSON.stringify({ name, version: '0.1.0' }));
      }
      editJson(d, 'package.json', (p) => { p.workspaces.push('packages/*'); });
    });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, new RegExp(`^package conventions OK: package\\.json \\([^)]+\\), ${esc(PLUGIN)}/package\\.json \\([^)]+\\)$`, 'm'));
    assert.doesNotMatch(r.out, /bpmnlint-plugin-extra|acme-other/);
  });

  // A private root whose released package is the workspace extension/, as
  // release-please-config.json names it.
  function workspaceLayout(dir) {
    ownNames(dir);
    const root = readJson(dir, 'package.json');
    const inPackage = (target) => target.replace(/^\.\/extension\//, './');
    const { workspaces, scripts, devDependencies, ...main } = root;
    write(dir, 'extension/package.json', JSON.stringify({
      ...main,
      name: '@acme/flow-annotations',
      main: inPackage(main.main),
      exports: Object.fromEntries(Object.entries(main.exports).map(([key, target]) => [key, inPackage(target)])),
      bin: Object.fromEntries(Object.entries(main.bin ?? {}).map(([key, target]) => [key, inPackage(target)])),
      files: ['src', 'model', 'lint/lint-config.js']
    }, null, 2));
    write(dir, 'package.json', JSON.stringify({ name: 'acme-workspace', private: true, workspaces: ['extension', ...workspaces] }, null, 2));
    cpSync(join(dir, 'LICENSE'), join(dir, 'extension/LICENSE'));
    write(dir, 'extension/README.md', '# Acme flow\n');
    write(dir, 'release-please-config.json', JSON.stringify({ packages: { extension: {} } }));
  }

  test('checks the released package in a workspace, by the path of release-please-config.json', async () => {
    const ok = await check('workspace', workspaceLayout, ['--publish']);
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, new RegExp('^package conventions OK: extension/package\\.json \\(@acme/flow-annotations\\), ' +
      `${esc(PLUGIN)}/package\\.json \\(bpmnlint-plugin-acmeflow\\)$`, 'm'));

    const broken = await check('workspace-broken', (d) => {
      workspaceLayout(d);
      editJson(d, 'extension/package.json', (p) => {
        p.description = 'Template for a custom BPMN extension.';
        p.exports['./gone'] = './src/gone.js';
      });
      editJson(d, DESCRIPTOR, (x) => { x.uri = 'http://example.com/schema/acme/1.0'; });
      prepend(d, rootPkg.main.replace(/^\.\//, ''), "import 'left-pad';\n");
      rmSync(join(d, 'extension/LICENSE'));
    }, ['--publish']);
    assert.equal(broken.code, 1, broken.out);
    for (const pattern of [
      violation('extension/package.json', 'the tarball of @acme/flow-annotations has no LICENSE file'),
      violation('extension/package.json', '"exports" target "\\./src/gone\\.js" is not in the tarball'),
      violation('extension/package.json', '"description" still describes the template'),
      violation(rootPkg.main.replace(/^\.\//, ''), 'imports "left-pad", but extension/package\\.json declares no "left-pad"'),
      violation(DESCRIPTOR, '"uri" http://example\\.com/schema/acme/1\\.0 is the template\'s placeholder')
    ]) assert.match(broken.out, pattern);

    const two = await check('workspace-two-packages', (d) => {
      workspaceLayout(d);
      write(d, 'release-please-config.json', JSON.stringify({ packages: { '.': {}, extension: {} } }));
    });
    assert.equal(two.code, 1, two.out);
    assert.match(two.out, /must have exactly one entry under "packages"/);
  });

  for (const [name, edit, expected, args = []] of failing) {
    test(`fails on ${name}`, async () => {
      const r = await check(name, edit, args);
      assert.equal(r.code, 1, r.out);
      for (const pattern of expected) assert.match(r.out, pattern);
      assert.doesNotMatch(r.out, /conventions OK/);
    });
  }

  for (const [name, edit, args = []] of passing) {
    test(`passes on ${name}`, async () => {
      const r = await check(name, edit, args);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /^package conventions OK: /m);
      if (args.includes('--publish')) assert.match(r.out, /^publish mode: no template placeholder left$/m);
    });
  }
});
