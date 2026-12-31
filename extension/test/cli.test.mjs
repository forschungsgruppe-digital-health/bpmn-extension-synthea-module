// The options of the command line tool bpmn2gmf (extension/src/converter/cli.mjs): what --strict,
// --check and --fuse-gateways do to the exit code and to the files it writes, and that a module with
// an error is not written. Each test starts the tool as a process of its own in a temporary folder.
// The other tests call the converter as a function; what the tool does with a file it is given twice
// is in convert.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { wrap, start, end, task, flow, stateType, setAttr } from './helpers.mjs';

const root = resolve(import.meta.dirname, '../..');
const cli = join(root, 'extension/src/converter/cli.mjs');

// S -> A -> E
const diagram = (inner) => wrap(start() + task('A', 'a', inner) + end() + flow('f1', 'S', 'A') + flow('f2', 'A', 'E'), 'M');

/**
 * Makes a new folder, which is removed after the test, and writes a diagram into it as `m.bpmn`.
 *
 * @param {import('node:test').TestContext} t - The test.
 * @param {string} [xml] - The diagram; without it the folder stays empty.
 * @returns {(...args: string[]) => { status: number|null, stdout: string, written: (file: string) => boolean, json: (file: string) => any }}
 *   Starts the tool in that folder with these arguments; `written` and `json` read a file of the folder.
 */
function inTemp(t, xml) {
  const dir = mkdtempSync(join(tmpdir(), 'bpmn2gmf-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  if (xml) writeFileSync(join(dir, 'm.bpmn'), xml);
  return (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
    return {
      status,
      stdout: stdout + stderr,
      written: (file) => existsSync(join(dir, file)),
      json: (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'))
    };
  };
}

test('--strict: a state that is incomplete is an error, and its module is not written', (t) => {
  const run = inTemp(t, diagram(stateType('Device')));
  const plain = run('m.bpmn', '--out-dir', 'plain');
  assert.equal(plain.status, 0, plain.stdout);
  assert.ok(plain.written('plain/m.json'));
  assert.match(plain.stdout, /^WROTE m$/m);

  const strict = run('m.bpmn', '--strict', '--out-dir', 'strict');
  assert.equal(strict.status, 1, strict.stdout);
  assert.ok(!strict.written('strict/m.json'));
  assert.match(strict.stdout, /^SKIP {2}m \(errors\)$/m);
});

test('--check: a correct diagram gives exit code 0 and writes nothing', (t) => {
  const run = inTemp(t, diagram(setAttr('x', '1')));
  const named = run('m.bpmn', '--check', '--out-dir', 'checked');
  assert.equal(named.status, 0, named.stdout);
  assert.ok(!named.written('checked'));
  assert.match(named.stdout, /^OK {4}m$/m);

  const byDefault = run('m.bpmn', '--check');
  assert.equal(byDefault.status, 0, byDefault.stdout);
  assert.ok(!byDefault.written('out'));

  const written = run('m.bpmn', '--out-dir', 'written');
  assert.equal(written.status, 0, written.stdout);
  assert.deepEqual(Object.keys(written.json('written/m.json').states), ['Initial', 'a', 'Terminal']);
});

test('--fuse-gateways: the lung cancer module has fewer states', (t) => {
  const run = inTemp(t);
  const pathways = join(root, 'examples/lung-cancer');
  const states = (result, dir) => {
    assert.equal(result.status, 0, result.stdout);
    return Object.keys(result.json(`${dir}/synthea_lung_cancer.json`).states);
  };
  const plain = states(run(pathways, '--out-dir', 'plain'), 'plain');
  const fused = states(run(pathways, '--fuse-gateways', '--out-dir', 'fused'), 'fused');
  assert.ok(fused.length < plain.length, `${fused.length} states with the option, ${plain.length} without`);
  assert.deepEqual(fused.filter((name) => !plain.includes(name)), [], 'the option adds no state');
});
