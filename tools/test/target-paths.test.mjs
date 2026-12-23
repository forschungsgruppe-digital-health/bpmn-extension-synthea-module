// End-to-end tests: the diagram checks run on the files you name.
//
// The lint (tools/lint.mjs), the round-trip, the XSD core check and xsd:ext
// take files or directories as arguments (tools/lib/diagrams.mjs,
// resolveDiagrams). Each
//   - checks exactly those diagrams, and names each one in its output;
//   - fails on a diagram whose SetAttribute state names no attribute and that
//     has a <bpmn:bogus/> element;
//   - exits 1 without checking anything when a path does not exist, a
//     directory holds no diagram or a path has glob syntax, and 2 on an
//     argument that looks like an option.
// The round-trip's own rules for named files (a file under examples/valid/
// stays a positive fixture) are in moddle-roundtrip.test.mjs.
//
// The checks run from the repository root, as `npm run` runs them, on
// diagrams in a scratch directory (absolute paths); the XSD core check also
// from the scratch directory, with relative paths.
//
// Requires bash, xmllint and a prior `npm ci`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noXmllint } from './xmllint.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const validFixture = readFileSync(join(repoRoot, 'examples', 'valid', 'sub-process.bpmn'), 'utf8');

// The valid fixture with `from` replaced by `to`; fails if `from` is not in it.
const edit = (xml, from, to) => {
  assert.ok(xml.includes(from), `the fixture no longer contains ${from}`);
  return xml.split(from).join(to);
};
// A broken diagram: a SetAttribute state without an attribute, and an element
// that BPMN does not have.
const broken = edit(
  edit(validFixture, ' attribute="group"', ''),
  '<bpmn:incoming>Flow_Main_1</bpmn:incoming>',
  '<bpmn:bogus /><bpmn:incoming>Flow_Main_1</bpmn:incoming>'
);

let scratch;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'target-paths-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// Writes `content` to `path` under the scratch directory; returns the absolute
// path with "/" as the separator, as the checks print it.
const write = (path, content) => {
  const file = join(scratch, path);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, content);
  return file.split('\\').join('/');
};
const at = (path) => join(scratch, path).split('\\').join('/');

function exec(cmd, args, cwd = repoRoot) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
const node = (script, args, cwd) => exec(process.execPath, [join(repoRoot, 'tools', script), ...args], cwd);

// Each check on the paths given, as `npm run <script> -- <path>...` runs it.
const checks = {
  lint: (args, cwd) => node('lint.mjs', args, cwd),
  roundtrip: (args, cwd) => node('moddle-roundtrip.mjs', args, cwd),
  xsd: (args, cwd) => exec('bash', [join(repoRoot, 'tools', 'validate-xsd.sh'), ...args], cwd),
  xsdExt: (args, cwd) => node('validate-xsd-ext.mjs', args, cwd)
};
// How each check names a diagram it checked.
const checked = {
  lint: (file) => `  ${file}\n`,
  roundtrip: (file) => `${file}\n`,
  xsd: (file) => `XSD core: ${file}\n`,
  xsdExt: (file) => ` ${file}`
};

const lists = (name, r, file) => assert.ok(r.out.includes(checked[name](file)), `${name} does not name ${file}:\n${r.out}`);
const noExamples = (name, r) => assert.doesNotMatch(r.out, /examples\//, `${name} checked examples/:\n${r.out}`);

describe('a broken diagram outside examples/', { skip: noXmllint }, () => {
  test('fails every diagram check, which names the file and checks nothing else', () => {
    const file = write('diagrams/user-process.bpmn', broken);
    const expected = {
      lint: /unparsable content <bpmn:bogus[\s\S]*synthea\/set-attribute-requires-attribute/,
      roundtrip: /FAIL .*user-process\.bpmn\n {5}- import: unparsable content <bpmn:bogus/,
      xsd: /user-process\.bpmn fails to validate/,
      xsdExt: /FAIL .*user-process\.bpmn\n[\s\S]*bogus/
    };
    for (const [name, run] of Object.entries(checks)) {
      const r = run([file]);
      assert.equal(r.code, 1, `${name} should fail:\n${r.out}`);
      assert.match(r.out, expected[name], name);
      lists(name, r, file);
      noExamples(name, r);
    }
  });
});

describe('a clean diagram outside examples/', { skip: noXmllint }, () => {
  test('passes every diagram check, which names it and checks nothing else', () => {
    const file = write('clean/order.bpmn', validFixture);
    for (const [name, run] of Object.entries(checks)) {
      const r = run([file]);
      assert.equal(r.code, 0, `${name} should pass:\n${r.out}`);
      lists(name, r, file);
      noExamples(name, r);
    }
  });

  test('needs no extension data, and the descriptor coverage check is skipped', () => {
    const file = write('plain/no-extension.bpmn', validFixture.replace(/<bpmn:extensionElements>[\s\S]*?<\/bpmn:extensionElements>/g, ''));
    const r = checks.roundtrip([file]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /note: 1 diagram\(s\) from the paths given\. The check that every descriptor is used by a positive fixture is skipped/);
  });

  test('a directory stands for the diagrams under it, in any letter case; a named file may have any name', () => {
    const upper = write('tree/sub dir/UPPER.BPMN', validFixture);
    const lower = write('tree/lower.bpmn', validFixture);
    const xml = write('exported.xml', validFixture);
    for (const [name, run] of Object.entries(checks)) {
      const r = run([at('tree'), xml]);
      assert.equal(r.code, 0, `${name} should pass:\n${r.out}`);
      for (const file of [upper, lower, xml]) lists(name, r, file);
    }
  });

  test('relative paths are resolved from the current directory', () => {
    write('relative/order.bpmn', validFixture);
    const r = checks.xsd(['relative/order.bpmn'], scratch);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^XSD core: relative\/order\.bpmn$/m);
    assert.match(r.out, /All 1 diagram\(s\) are BPMN-core conformant\./);
  });
});

describe('paths that name no diagram', { skip: noXmllint }, () => {
  test('a path that does not exist fails every check, even next to a good one, before it checks anything', () => {
    const good = write('mixed/good.bpmn', validFixture);
    const missing = at('mixed/typo.bpmn');
    for (const [name, run] of Object.entries(checks)) {
      const r = run([good, missing]);
      assert.equal(r.code, 1, `${name} should fail:\n${r.out}`);
      assert.ok(r.out.includes(`${missing} does not exist.`), `${name}:\n${r.out}`);
      assert.ok(!r.out.includes(good), `${name} checked ${good} anyway:\n${r.out}`);
      assert.doesNotMatch(r.out, /self-check/, name);
    }
  });

  test('a directory without a diagram fails every check', () => {
    write('empty/notes.txt', 'not a diagram');
    for (const [name, run] of Object.entries(checks)) {
      const r = run([at('empty')]);
      assert.equal(r.code, 1, `${name} should fail:\n${r.out}`);
      assert.ok(r.out.includes(`no diagram (*.bpmn) under ${at('empty')}/.`), `${name}:\n${r.out}`);
    }
  });

  test('a file whose path has glob syntax fails every check: bpmnlint would read it as a pattern', () => {
    const file = write('glob/order[1].bpmn', validFixture);
    for (const [name, run] of Object.entries(checks)) {
      const r = run([file]);
      assert.equal(r.code, 1, `${name} should fail:\n${r.out}`);
      assert.ok(r.out.includes(`${file} contains glob syntax`), `${name}:\n${r.out}`);
    }
  });

  test('an empty path fails every check instead of checking the current directory', () => {
    for (const [name, run] of Object.entries(checks)) {
      const r = run(['']);
      assert.equal(r.code, 1, `${name} should fail:\n${r.out}`);
      assert.ok(r.out.includes('an empty path ("") names no file.'), `${name}:\n${r.out}`);
      noExamples(name, r);
    }
  });

  test('outside Windows, a file whose name has a "\\" fails every check instead of another file being checked', { skip: process.platform === 'win32' }, () => {
    // Read as "back/slash.bpmn", the path would name the clean diagram next
    // to it, and every check would pass without reading the broken one.
    write('backslash/back/slash.bpmn', validFixture);
    write('backslash/back\\slash.bpmn', broken);
    // not write()'s return value, which turns "\" into "/"
    const file = join(scratch, 'backslash', 'back\\slash.bpmn');
    for (const [name, run] of Object.entries(checks)) {
      const r = run([file]);
      assert.equal(r.code, 1, `${name} should fail:\n${r.out}`);
      assert.ok(r.out.includes(`${file} contains glob syntax`), `${name}:\n${r.out}`);
    }
  });

  test('an argument that looks like an option is a usage error', () => {
    for (const [name, run] of Object.entries(checks)) {
      const r = run(['--help']);
      assert.equal(r.code, 2, `${name}:\n${r.out}`);
      assert.match(r.out, /usage: /, name);
    }
  });

  test('the lint without a path is a usage error, not a lint of nothing', () => {
    const r = checks.lint([]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /usage: node tools\/lint\.mjs <file or directory>\.\.\./);
  });
});
