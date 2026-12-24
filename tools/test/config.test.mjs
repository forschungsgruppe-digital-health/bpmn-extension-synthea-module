// Tests for tools/lib/config.mjs: the descriptors come from
// .bpmnlintrc "moddleExtensions" and nowhere else, and loading them fails
// instead of letting the checks pass over data nothing types: a descriptor in
// extension/model/ that is not registered, an entry that does not resolve or
// is not a descriptor, a key that is not the prefix, two entries with one
// prefix or uri, or no descriptor of the repository at all. Also the shared
// namespace rules: a registered prefix bound to another URI, and another
// format version of a registered namespace.
//
// Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bindingProblems, ConfigError, isVersionVariant, loadDescriptors, namespaceBase } from '../lib/config.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
// This repository's descriptor, read from the path .bpmnlintrc gives for it
// (not through loadDescriptors(), which the first test checks against this).
const registered = JSON.parse(readFileSync(join(repoRoot, '.bpmnlintrc'), 'utf8')).moddleExtensions;
const [[PREFIX, REF]] = Object.entries(registered);
const descriptor = JSON.parse(readFileSync(join(repoRoot, REF), 'utf8'));
const other = { name: 'Other', uri: 'http://example.com/schema/other/1.0', prefix: 'oth', types: [] };

let scratch;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'config-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// A repository root with the given files (objects are written as JSON).
let count = 0;
function root(files) {
  const dir = join(scratch, `root-${++count}`);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof content === 'string' ? content : JSON.stringify(content));
  }
  mkdirSync(dir, { recursive: true });
  return dir;
}

const rc = (moddleExtensions) => ({ extends: ['bpmnlint:recommended'], moddleExtensions });

// The problems loadDescriptors() reports for `dir`, one string each.
function problemsOf(dir) {
  try {
    loadDescriptors({ root: dir });
  } catch (err) {
    assert.ok(err instanceof ConfigError, err.stack);
    return err.problems;
  }
  assert.fail('expected a ConfigError');
}

describe('loadDescriptors', () => {
  test("reads this repository's descriptor from .bpmnlintrc", () => {
    const entries = loadDescriptors();
    assert.deepEqual(entries.map(({ key, ref }) => [key, ref]), Object.entries(registered));
    const { key, path, own } = entries[0];
    assert.deepEqual({ key, path, own }, { key: PREFIX, path: posix.normalize(REF), own: true });
    assert.deepEqual(entries[0].descriptor, descriptor);
  });

  test('returns every registered descriptor in .bpmnlintrc order, resolved like require()', () => {
    const dir = root({
      '.bpmnlintrc': rc({ oth: './extension/model/other', synthea: './extension/model/synthea.json' }),
      'extension/model/synthea.json': descriptor,
      'extension/model/other.json': other
    });
    const entries = loadDescriptors({ root: dir });
    assert.deepEqual(entries.map((e) => [e.key, e.path, e.own]), [
      ['oth', 'extension/model/other.json', true],
      ['synthea', 'extension/model/synthea.json', true]
    ]);
  });

  test('fails on a descriptor in extension/model/ that is not registered, and names the entry to add', () => {
    const dir = root({
      '.bpmnlintrc': rc({ synthea: './extension/model/synthea.json' }),
      'extension/model/synthea.json': descriptor,
      'extension/model/other.json': other
    });
    const [problem, ...rest] = problemsOf(dir);
    assert.deepEqual(rest, []);
    assert.match(problem, /^extension\/model\/other\.json is not registered in \.bpmnlintrc/);
    assert.ok(problem.includes('"oth": "./extension/model/other.json"'), problem);
  });

  test('fails on an entry that does not resolve, is not a descriptor, or is listed under another key', () => {
    const dir = root({
      '.bpmnlintrc': rc({
        synthea: './extension/model/synthea.json',
        gone: './extension/model/gone.json',
        broken: './broken.json',
        nouri: './nouri.json',
        wrong: './extension/model/other.json'
      }),
      'extension/model/synthea.json': descriptor,
      'extension/model/other.json': other,
      'broken.json': '{ not json',
      'nouri.json': { name: 'NoUri', prefix: 'nouri' }
    });
    const problems = problemsOf(dir);
    assert.equal(problems.length, 4, problems.join('\n'));
    assert.match(problems[0], /moddleExtensions\["gone"\] -> "\.\/extension\/model\/gone\.json" cannot be resolved/);
    assert.match(problems[1], /moddleExtensions\["broken"\] -> broken\.json is not a JSON moddle descriptor/);
    assert.match(problems[2], /moddleExtensions\["nouri"\] -> nouri\.json has no "prefix" or no "uri"/);
    assert.match(problems[3], /moddleExtensions\["wrong"\] -> extension\/model\/other\.json: the key must be the descriptor's prefix "oth"/);
  });

  test('fails when two entries share a prefix or a uri', () => {
    const dir = root({
      '.bpmnlintrc': rc({ synthea: './extension/model/synthea.json', oth: './extension/model/other.json' }),
      'extension/model/synthea.json': descriptor,
      'extension/model/other.json': { ...other, uri: descriptor.uri }
    });
    const problems = problemsOf(dir);
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0], /extension\/model\/synthea\.json and extension\/model\/other\.json declare the same uri/);
  });

  test('fails without .bpmnlintrc, on one that does not parse, and on a non-object moddleExtensions', () => {
    assert.match(problemsOf(root({}))[0], /\.bpmnlintrc not found/);
    assert.match(problemsOf(root({ '.bpmnlintrc': '{' }))[0], /\.bpmnlintrc cannot be read/);
    assert.match(problemsOf(root({ '.bpmnlintrc': 'null' }))[0], /\.bpmnlintrc must hold a JSON object/);
    assert.match(problemsOf(root({ '.bpmnlintrc': rc(['./x.json']) }))[0], /"moddleExtensions" must map/);
  });

  test('fails when no descriptor of the repository is registered', () => {
    assert.match(problemsOf(root({ '.bpmnlintrc': rc({}) }))[0], /registers no descriptor of this repository/);
    assert.match(
      problemsOf(root({ '.bpmnlintrc': { extends: ['bpmnlint:recommended'] } }))[0],
      /registers no descriptor of this repository/
    );
    // a third-party descriptor alone does not count
    const thirdParty = root({
      '.bpmnlintrc': rc({ oth: 'other-moddle/resources/other.json' }),
      'node_modules/other-moddle/package.json': { name: 'other-moddle', version: '1.0.0' },
      'node_modules/other-moddle/resources/other.json': other
    });
    assert.match(problemsOf(thirdParty)[0], /registers no descriptor of this repository/);
  });

  test('loads a third-party descriptor from node_modules as not own', () => {
    const dir = root({
      '.bpmnlintrc': rc({ synthea: './extension/model/synthea.json', oth: 'other-moddle/resources/other.json' }),
      'extension/model/synthea.json': descriptor,
      'node_modules/other-moddle/package.json': { name: 'other-moddle', version: '1.0.0' },
      'node_modules/other-moddle/resources/other.json': other
    });
    assert.deepEqual(loadDescriptors({ root: dir }).map((e) => [e.key, e.path, e.own]), [
      ['synthea', 'extension/model/synthea.json', true],
      ['oth', 'node_modules/other-moddle/resources/other.json', false]
    ]);
  });
});

describe('namespaceBase and isVersionVariant', () => {
  test('namespaceBase strips the trailing format version', () => {
    assert.equal(namespaceBase('https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0'), 'https://forschungsgruppe-digital-health.github.io/schema/synthea/');
    assert.equal(namespaceBase('http://example.com/ext/v2/'), 'http://example.com/ext/');
    assert.equal(namespaceBase('urn:example:ext:3'), 'urn:example:ext:');
    assert.equal(namespaceBase('http://example.com/schema/synthea'), null);
  });

  test('another version, or the namespace without a version, is a variant; the uri itself and others are not', () => {
    const { uri } = descriptor;
    // The uri without its format version and the separator before it.
    const unversioned = namespaceBase(uri).slice(0, -1);
    for (const variant of ['/1.1', '/2.0', '/2', '/v2', '/1.0/', '', '/']) {
      const candidate = `${unversioned}${variant}`;
      assert.equal(isVersionVariant(candidate, uri), true, candidate);
    }
    for (const notVariant of [uri, `${uri}/sub`, 'http://example.com/schema/other/1.0', null]) {
      assert.equal(isVersionVariant(notVariant, uri), false, String(notVariant));
    }
    assert.equal(isVersionVariant('http://example.com/x/2', 'http://example.com/x'), false);
  });
});

describe('bindingProblems', () => {
  const decl = (prefix, uri, line = 2) => ({ prefix, uri, line });

  test("accepts the descriptors' own bindings and unrelated namespaces", () => {
    const declarations = [decl('synthea', descriptor.uri), decl('oth', other.uri), decl('foo', 'http://example.com/foo/1.0')];
    assert.deepEqual(bindingProblems(declarations, [descriptor, other], { variantsOf: [descriptor, other] }), []);
  });

  test('reports a registered prefix bound to another URI, with or without variantsOf', () => {
    for (const options of [{}, { variantsOf: [descriptor] }]) {
      const misbound = `${namespaceBase(descriptor.uri)}1.1`;
      const problems = bindingProblems([decl('synthea', misbound, 7)], [descriptor], options);
      assert.equal(problems.length, 1);
      assert.ok(problems[0].startsWith(`line 7: xmlns:synthea="${misbound}" binds the registered prefix synthea `), problems[0]);
    }
  });

  test('reports another format version under any prefix only with variantsOf', () => {
    const declarations = [decl('synthea2', 'https://forschungsgruppe-digital-health.github.io/schema/synthea/2.0'), decl('', 'https://forschungsgruppe-digital-health.github.io/schema/synthea/0.9', 5)];
    assert.deepEqual(bindingProblems(declarations, [descriptor]), []);
    const problems = bindingProblems(declarations, [descriptor], { variantsOf: [descriptor] });
    assert.equal(problems.length, 2);
    assert.match(problems[0], /xmlns:synthea2=".*\/2\.0" is another format version of the synthea namespace/);
    assert.match(problems[1], /^line 5: xmlns=".*\/0\.9" is another format version/);
  });

  test('a registered namespace is never another version of a second one', () => {
    const v2 = { ...descriptor, prefix: 'synthea2', uri: 'https://forschungsgruppe-digital-health.github.io/schema/synthea/2.0' };
    assert.deepEqual(bindingProblems([decl('synthea2', v2.uri)], [descriptor, v2], { variantsOf: [descriptor, v2] }), []);
  });
});
