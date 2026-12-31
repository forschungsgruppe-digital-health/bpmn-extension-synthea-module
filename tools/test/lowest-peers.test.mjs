// The peer ranges of the package and the versions that are installed with them.
//
// `node tools/test-consumer.mjs --lowest` installs the lowest version of every
// range in `peerDependencies` (CI, job `consumer`). This test checks what it
// computes, that the gate runs it, and that the root's own development versions
// and the consumer example ask for nothing below a range.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import semver from 'semver';
import { ROOT } from '../lib/config.mjs';
import { lowestPeers } from '../lib/lowest-peers.mjs';
import { GATE } from '../lib/repository-baseline.mjs';

const json = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const { peerDependencies, devDependencies } = json('package.json');

test('lowestPeers gives the lowest version of each range and refuses a range without one', () => {
  assert.deepEqual(
    lowestPeers({ a: '>=17', b: '>=3.56', c: '^5.65.2', d: '>=0.25', e: '^11.5.0 || ^12.0.0', f: '>1.2.3' }),
    { a: '17.0.0', b: '3.56.0', c: '5.65.2', d: '0.25.0', e: '11.5.0', f: '1.2.4' }
  );
  assert.deepEqual(lowestPeers(undefined), {});
  assert.throws(() => lowestPeers({ a: 'latest' }), /"a": "latest" is not a range/);
  assert.throws(() => lowestPeers({ a: 'file:../a' }), /"a"/);
});

test('every peer range has a lowest version', () => {
  assert.deepEqual(Object.keys(lowestPeers(peerDependencies)).sort(), Object.keys(peerDependencies).sort());
});

test(`the job consumer of ${GATE} runs the consumer test with --lowest`, () => {
  const job = readFileSync(join(ROOT, GATE), 'utf8').split(/^(?= {2}[\w-]+\s*:)/m).find((part) => part.startsWith('  consumer:')) ?? '';
  assert.match(job, /^\s*(?:-\s+)?run\s*:\s*(?:npm run test:consumer --|node tools\/test-consumer\.mjs) --lowest\s*$/m);
});

test('the development versions and the consumer example stay inside the peer ranges', () => {
  const asked = { 'package.json': devDependencies, 'examples/consumer/package.json': json('examples/consumer/package.json').dependencies };
  for (const [file, ranges] of Object.entries(asked)) {
    for (const [name, peer] of Object.entries(peerDependencies)) {
      if (!ranges?.[name]) continue;
      assert.ok(semver.subset(ranges[name], peer), `${file}: "${name}": "${ranges[name]}" allows versions outside the peer range "${peer}"`);
    }
  }
});
