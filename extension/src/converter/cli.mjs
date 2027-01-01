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
 * any error or no .bpmn file was found, 2 if the command line is wrong.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { writeModules } from './write.mjs';
import { convert } from './convert.mjs';

const USAGE = 'usage: bpmn2gmf <file.bpmn|dir> [...] [--out-dir <dir>] [--check] [--strict] [--fuse-gateways]';

/**
 * Ends the tool with a message.
 *
 * @param {number} code
 * @param {string} message
 * @returns {never}
 */
function stop(code, message) {
  console.error(message);
  process.exit(code);
}

function readCommandLine() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        'out-dir': { type: 'string', default: 'out/modules' },
        check: { type: 'boolean', default: false },
        strict: { type: 'boolean', default: false },
        'fuse-gateways': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h' }
      }
    });
  } catch (error) { // an unknown option, or --out-dir without a folder
    return stop(2, `${error.message}\n${USAGE}`);
  }
}

const { values: { 'out-dir': outDir, check, strict, 'fuse-gateways': fuse, help }, positionals: inputs } = readCommandLine();
if (help) {
  console.log(USAGE);
  process.exit(0);
}
if (!inputs.length) stop(2, USAGE);
const missing = inputs.filter((p) => !existsSync(p));
if (missing.length) stop(2, `${missing.map((p) => `${p} does not exist`).join('\n')}\n${USAGE}`);

const found = inputs.flatMap((p) =>
  statSync(p).isDirectory()
    ? readdirSync(p, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(bpmn|dmn)$/.test(f)).sort().map((f) => join(p, f))
    : [p]
);
// The same file named twice (or named and found in a directory that is named too) is one file, not
// two modules with one name. Two different files with one name stay two: MODULE_NAME_DUPLICATE.
const files = found.filter((p, i) => found.findIndex((q) => resolve(q) === resolve(p)) === i);

if (files.every((p) => /\.dmn$/i.test(p))) stop(1, `no .bpmn file found in ${inputs.join(', ')}`);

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
