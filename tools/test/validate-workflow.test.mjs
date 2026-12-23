// Guard for the job "validate" in .github/workflows/validate.yml, the one check a branch rule
// requires and the gate of the release workflow.
//
// GitHub counts a skipped job as passed, and a job nobody lists in "needs" is not waited for. So
// this fails when that job can be skipped or misses another job of the file, when another workflow
// has a job of the same name, and when its script lets a failed, cancelled or skipped job pass.
//
// The workflows are read line by line, without a YAML parser.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../../.github/workflows/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dir), 'utf8');

/** The jobs of a workflow: Map<id, the lines of the job>. */
function jobsOf(text) {
  const lines = text.split(/\r?\n/);
  const jobs = new Map();
  let current;
  for (const line of lines.slice(lines.indexOf('jobs:') + 1)) {
    const id = /^ {2}([\w-]+):\s*(?:#.*)?$/.exec(line)?.[1];
    if (id) jobs.set(id, (current = []));
    else current?.push(line);
  }
  return jobs;
}

const jobs = jobsOf(read('validate.yml'));
const validate = jobs.get('validate') ?? [];

test('the job "validate" always runs and needs every other job of the workflow', () => {
  assert.ok(jobs.size > 1, 'no jobs found; is the pattern in this test still right?');
  assert.ok(validate.includes('    if: ${{ always() }}'), 'the job needs "if: ${{ always() }}"');
  const needs = /^ {4}needs: \[(.*)\]$/m.exec(validate.join('\n'))?.[1].split(',').map((id) => id.trim()) ?? [];
  assert.deepEqual(needs.sort(), [...jobs.keys()].filter((id) => id !== 'validate').sort());
});

test('no other job is called "validate"', () => {
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    for (const [id, lines] of jobsOf(read(file))) {
      if (file === 'validate.yml' && id === 'validate') continue;
      const name = lines.map((line) => /^ {4}name:\s*(.+?)\s*$/.exec(line)?.[1]).find(Boolean) ?? id;
      assert.notEqual(name.replace(/^(['"])(.*)\1$/, '$2'), 'validate', `${file}: job "${id}"`);
    }
  }
});

const missing = ['bash', 'jq'].filter((cmd) => spawnSync(cmd, ['--version']).error);

test('its script passes only when every job succeeded', { skip: missing.length > 0 && `not installed: ${missing.join(', ')}` }, () => {
  const start = validate.findIndex((line) => /^ {8}run: \|$/.test(line)) + 1;
  assert.ok(start > 0, 'the script was not found');
  const script = validate.slice(start).map((line) => line.slice(10)).join('\n');
  const run = (needs) => spawnSync('bash', ['-e', '-c', script], { env: { ...process.env, NEEDS: needs }, encoding: 'utf8' });
  const results = (...list) => JSON.stringify(Object.fromEntries(list.map((result, i) => [`job${i}`, { result, outputs: {} }])));

  assert.equal(run(results('success', 'success')).status, 0);
  for (const result of ['failure', 'cancelled', 'skipped']) {
    const r = run(results('success', result));
    assert.equal(r.status, 1, result);
    assert.match(r.stdout, new RegExp(`^::error title=[^\\n]*::job0: success, job1: ${result}$`, 'm'));
  }
  for (const nothing of ['', '{}', 'null']) assert.notEqual(run(nothing).status, 0, `NEEDS="${nothing}"`);
});
