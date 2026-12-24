#!/usr/bin/env node
/**
 * Usage: node extension/src/converter/cli.mjs <file.bpmn|dir> [...] [--out-dir <dir>] [--check] [--strict] [--fuse-gateways]
 *   --fuse-gateways  merge the Simple states that only exist for gateways (closer to hand-written modules)
 *   --strict  required fields the extension cannot express yet are errors (module is not written)
 *
 * Converts every given .bpmn file (directories are scanned with their subdirectories; .dmn files hold the
 * decisions of business rule tasks; a file that is given twice, or given and also found in a given
 * directory, is read once) to
 * a Synthea GMF module. Modules that no other module calls are written to the
 * output directory, the ones they call into a subdirectory named after the caller
 * (Synthea only treats files in a subdirectory as submodules). Modules with errors are not written. Exit code 1 if
 * any error was found.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { writeModules } from './write.mjs';
import { convert } from './convert.mjs';

const args = process.argv.slice(2);
const inputs = [];
let outDir = 'out/modules';
let check = false;
let strict = false;
let fuse = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out-dir') outDir = args[++i];
  else if (args[i] === '--check') check = true;
  else if (args[i] === '--strict') strict = true;
  else if (args[i] === '--fuse-gateways') fuse = true;
  else inputs.push(args[i]);
}
if (!inputs.length) {
  console.error('usage: bpmn2gmf <file.bpmn|dir> [...] [--out-dir <dir>] [--check] [--strict] [--fuse-gateways]');
  process.exit(2);
}

const found = inputs.flatMap((p) =>
  statSync(p).isDirectory()
    ? readdirSync(p, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(bpmn|dmn)$/.test(f)).sort().map((f) => join(p, f))
    : [p]
);
// The same file named twice (or named and found in a directory that is named too) is one file, not
// two modules with one name. Two different files with one name stay two: MODULE_NAME_DUPLICATE.
const files = found.filter((p, i) => found.findIndex((q) => resolve(q) === resolve(p)) === i);

const { modules, diagnostics } = await convert(
  files.map((path) => ({ path, xml: readFileSync(path, 'utf8') })),
  { strict, fuse }
);

if (!check) writeModules(modules, outDir);
for (const m of modules) {
  console.log(m.ok ? `${check ? 'OK   ' : 'WROTE'} ${m.path}` : `SKIP  ${m.path} (errors)`);
}
for (const line of diagnostics.format()) console.log(line);
process.exit(diagnostics.errorCount ? 1 : 0);
