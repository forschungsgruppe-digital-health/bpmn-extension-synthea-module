#!/usr/bin/env node
//
// Run bpmnlint, with the repo's .bpmnlintrc, over the diagrams the arguments
// name: `npm run lint:valid` (examples/valid/ and examples/lung-cancer/), or any
// diagram you want to check, e.g. `node tools/lint.mjs diagrams/order.bpmn`.
//
// `npm run lint:invalid` calls bpmnlint itself: that run has to fail, so a
// failure of this script for another reason would look like the expected one.
//
// Each argument is a file or a directory (tools/lib/diagrams.mjs,
// resolveDiagrams): a directory stands for every diagram under it, found with
// the discovery rule all checks share; a file for itself, whatever its name.
// They are given to bpmnlint as a list of files, not as a glob for bpmnlint to
// expand its own way: its glob matches ".bpmn" only in lowercase, so it would
// skip a diagram that the round-trip checks.
//
// Exit code: bpmnlint's (0 = no error). 1 without running bpmnlint if a path
// does not exist, a directory holds no diagram, or a path contains glob
// syntax. bpmnlint itself lints nothing and exits 0 on a path or glob that
// matches nothing (`npx bpmnlint typo.bpmn` passes), so an empty or moved
// examples/valid/ used to pass. 2 on a usage error.
//
// Usage: node tools/lint.mjs <file or directory>...
// Run from the repository root: bpmnlint reads .bpmnlintrc from the current
// directory, and relative paths are resolved from there. Requires a prior
// `npm ci`.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { DiagramsError, resolveDiagrams } from './lib/diagrams.mjs';

const args = process.argv.slice(2);
if (!args.length || args.some((a) => a.startsWith('-'))) {
  console.error('usage: node tools/lint.mjs <file or directory>...  (write a path that starts with "-" as ./-name)');
  process.exit(2);
}

let files;
try {
  files = resolveDiagrams(args);
} catch (err) {
  if (!(err instanceof DiagramsError)) throw err;
  err.message.split('\n').forEach((line) => console.error(`FAIL lint: ${line}`));
  process.exit(1);
}

let bin;
try {
  bin = createRequire(import.meta.url).resolve('bpmnlint/bin/bpmnlint.js');
} catch {
  console.error("FAIL lint: bpmnlint is not installed. Run 'npm ci' first.");
  process.exit(1);
}

console.log(`bpmnlint: ${files.length} diagram(s) from ${args.join(', ')}`);
files.forEach((f) => console.log(`  ${f}`));
const res = spawnSync(process.execPath, [bin, ...files], { stdio: 'inherit' });
if (res.error) {
  console.error(`FAIL lint: could not run bpmnlint: ${res.error.message}`);
  process.exit(1);
}
process.exit(res.status ?? 1);
