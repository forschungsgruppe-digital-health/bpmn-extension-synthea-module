// End-to-end tests: no check of the diagrams passes having checked nothing.
//
// Each case copies the parts of the repository the checks read (tools/,
// extension/model/, examples/, .bpmnlintrc) into a scratch
// directory, with node_modules linked, breaks it, and runs the real commands there:
//   - examples/ missing or without diagrams: the lint, the round-trip, the XSD
//     core check and xsd:ext fail instead of passing;
//   - one discovery rule: examples/valid/sub dir/UPPER.BPMN is read by every check;
//   - a positive fixture without extension data fails the round-trip;
//   - a second descriptor (extension/model/other.json) fails the round-trip,
//     the drift guard and xsd:ext until .bpmnlintrc registers it;
//   - a negative fixture may hold a value outside a list of allowed values, and
//     nothing else the extension XSD rejects.
//
// Requires bash, xmllint and a prior `npm ci`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noXmllint } from './xmllint.mjs';

// A diagram without extension data.
const PLAIN = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Definitions_1" targetNamespace="http://example.com/plain">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:startEvent id="Start_1" />
  </bpmn:process>
</bpmn:definitions>
`;

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

let scratch;
let count = 0;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'no-vacuous-pass-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// A fresh copy of what the checks read; node_modules is a link to the repository's.
function copy() {
  const dir = join(scratch, `repo-${++count}`);
  mkdirSync(dir);
  for (const path of ['tools', join('extension', 'model'), 'examples', '.bpmnlintrc', 'package.json']) {
    cpSync(join(repoRoot, path), join(dir, path), { recursive: true });
  }
  symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  return dir;
}

// Replaces `from` in a file of the copy; fails if it is not there.
function edit(dir, path, from, to) {
  const text = readFileSync(join(dir, path), 'utf8');
  assert.ok(text.includes(from), `${path} no longer contains ${from}`);
  writeFileSync(join(dir, path), text.replace(from, to));
}

function exec(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

// The checks, as package.json runs them, in the copy `dir`.
const node = (dir, script, ...args) => exec(process.execPath, [join(dir, 'tools', script), ...args], dir);
const checks = {
  'lint:valid': (dir) => node(dir, 'lint.mjs', 'examples/valid', 'examples/lung-cancer'),
  roundtrip: (dir) => node(dir, 'moddle-roundtrip.mjs'),
  // run from another directory: the script resolves its paths itself
  xsd: (dir) => exec('bash', [join(dir, 'tools', 'validate-xsd.sh')], scratch),
  'xsd:ext': (dir) => node(dir, 'validate-xsd-ext.mjs')
};
const xsdGenCheck = (dir) => node(dir, 'moddle-to-xsd.mjs', '--check', '--strict');

function fails(r, what, pattern) {
  assert.equal(r.code, 1, `${what} should fail:\n${r.out}`);
  assert.match(r.out, pattern, what);
}

describe('no check passes having checked nothing', { skip: noXmllint }, () => {
  test('the unchanged copy passes, so the failures below are caused by the change', () => {
    const dir = copy();
    for (const [name, run] of Object.entries({ ...checks, 'xsd:gen:check': xsdGenCheck })) {
      const r = run(dir);
      assert.equal(r.code, 0, `${name} should pass:\n${r.out}`);
    }
  });

  test('an examples/ tree without any diagram fails every check', () => {
    const dir = copy();
    rmSync(join(dir, 'examples'), { recursive: true });
    for (const path of ['valid', 'invalid', 'lung-cancer']) mkdirSync(join(dir, 'examples', path), { recursive: true });
    for (const [name, run] of Object.entries(checks)) fails(run(dir), name, /no diagram \(\*\.bpmn\) under|No example diagrams found/);
  });

  test('a missing examples/ fails every check', () => {
    const dir = copy();
    rmSync(join(dir, 'examples'), { recursive: true });
    for (const [name, run] of Object.entries(checks)) fails(run(dir), name, /examples(\/valid|\/) does not exist/);
  });

  test('examples/valid/sub dir/UPPER.BPMN is read by every check', () => {
    const dir = copy();
    const upper = 'examples/valid/sub dir/UPPER.BPMN';
    mkdirSync(join(dir, 'examples', 'valid', 'sub dir'));
    copyFileSync(join(dir, 'examples', 'valid', 'sub-process.bpmn'), join(dir, upper));
    for (const [name, run] of Object.entries(checks)) {
      const r = run(dir);
      assert.equal(r.code, 0, `${name} should pass:\n${r.out}`);
      assert.ok(r.out.includes(upper), `${name} does not name ${upper}:\n${r.out}`);
    }
  });

  test('a positive fixture without extension data fails the round-trip', () => {
    const dir = copy();
    writeFileSync(join(dir, 'examples', 'valid', 'plain.bpmn'), PLAIN);
    fails(checks.roundtrip(dir), 'roundtrip', /FAIL examples\/valid\/plain\.bpmn\n {5}- fixture: no synthea data/);
  });

  test('a second descriptor fails the round-trip, the drift guard and xsd:ext until .bpmnlintrc registers it', () => {
    const dir = copy();
    const other = { name: 'Other', uri: 'http://example.com/schema/other/1.0', prefix: 'oth', types: [] };
    writeFileSync(join(dir, 'extension', 'model', 'other.json'), JSON.stringify(other));
    const unregistered = /extension\/model\/other\.json is not registered in \.bpmnlintrc: add "oth"/;
    for (const run of [checks.roundtrip, xsdGenCheck, checks['xsd:ext']]) fails(run(dir), 'the check', unregistered);
  });

  test('a mistake in the structure of a negative fixture fails xsd:ext', () => {
    const dir = copy();
    edit(dir, 'examples/invalid/invalid.bpmn', '<synthea:stateTypeConfig ', '<synthea:StateTypeConfig ');
    const r = checks['xsd:ext'](dir);
    fails(r, 'xsd:ext', /FAIL examples\/invalid\/invalid\.bpmn\n[\s\S]*<synthea:StateTypeConfig> is not declared/);
  });
});
