// Smoke test for the tools/moddle-to-xsd.mjs CLI entry point.
//
// The CLI only runs when the file is the main module. That check must hold no
// matter how the script is reached: relative path (the npm scripts), absolute
// path, a path through a symlinked directory (a symlinked checkout, macOS
// /tmp -> /private/tmp) or a symlink to the file itself. A broken check makes
// the generator and the --check drift guard exit 0 without doing anything, so
// every case below asserts on the CLI's own output and exit code. Importing the
// module (as tools/validate-xsd-ext.mjs does) must NOT run the CLI.
//
// Run: npm run test:tools
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadDescriptors } from '../lib/config.mjs';
import { generateXsd } from '../moddle-to-xsd.mjs';
import { noXmllint } from './xmllint.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const CLI_REL = join('tools', 'moddle-to-xsd.mjs');
const cliAbs = join(repoRoot, CLI_REL);
// This repository's descriptor, wherever .bpmnlintrc registers it.
const descriptorJson = readFileSync(loadDescriptors().find((e) => e.own).file, 'utf8');
const expectedXsd = generateXsd(JSON.parse(descriptorJson)).xsd;

let scratch;
// name -> { path, cwd } | { skip: reason }
const invocations = {};

// Symlinks can need extra privileges (e.g. Windows without developer mode).
// Only skip on those permission errors; anything else is a real failure.
function trySymlink(target, path, type) {
  try {
    symlinkSync(target, path, type);
    return null;
  } catch (err) {
    if (err.code === 'EPERM' || err.code === 'EACCES') return `cannot create symlink here (${err.code})`;
    throw err;
  }
}

// A descriptor copy in its own directory; the CLI writes/reads <name>.xsd beside it.
function descriptorFixture(name, xsd) {
  const dir = join(scratch, name);
  mkdirSync(dir);
  const json = join(dir, 'synthea.json');
  writeFileSync(json, descriptorJson);
  if (xsd !== undefined) writeFileSync(join(dir, 'synthea.xsd'), xsd);
  return { json, xsd: join(dir, 'synthea.xsd') };
}

function runNode(args, cwd = scratch) {
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'moddle-to-xsd-cli-'));

  invocations.relative = { path: CLI_REL, cwd: repoRoot };
  invocations.absolute = { path: cliAbs, cwd: scratch };

  const dirLink = join(scratch, 'repo-link');
  const dirSkip = trySymlink(repoRoot, dirLink, process.platform === 'win32' ? 'junction' : 'dir');
  invocations['symlinked directory'] = dirSkip ? { skip: dirSkip } : { path: join(dirLink, CLI_REL), cwd: scratch };

  const fileLink = join(scratch, 'cli-link.mjs');
  const fileSkip = trySymlink(cliAbs, fileLink, 'file');
  invocations['symlinked file'] = fileSkip ? { skip: fileSkip } : { path: fileLink, cwd: scratch };
});

after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

for (const name of ['relative', 'absolute', 'symlinked directory', 'symlinked file']) {
  test(`CLI runs when invoked by ${name} path`, { skip: noXmllint }, async (t) => {
    const inv = invocations[name];
    if (inv.skip) {
      t.skip(inv.skip);
      return;
    }

    await t.test('--check reports "up to date" for a fresh XSD (exit 0)', () => {
      const f = descriptorFixture(`${name}-fresh`.replace(/\W+/g, '-'), expectedXsd);
      const r = runNode([inv.path, '--check', '--descriptor', f.json], inv.cwd);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /^up to date: /m);
    });

    await t.test('--check reports "STALE" for a drifted XSD (exit 1)', () => {
      const f = descriptorFixture(`${name}-stale`.replace(/\W+/g, '-'), `${expectedXsd}<!-- drift -->\n`);
      const r = runNode([inv.path, '--check', '--descriptor', f.json], inv.cwd);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /^STALE /m);
    });

    await t.test('--check reports "MISSING" when no XSD exists (exit 1)', () => {
      const f = descriptorFixture(`${name}-missing`.replace(/\W+/g, '-'));
      const r = runNode([inv.path, '--check', '--descriptor', f.json], inv.cwd);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /^MISSING /m);
    });

    await t.test('generate mode writes the XSD (exit 0)', () => {
      const f = descriptorFixture(`${name}-write`.replace(/\W+/g, '-'));
      const r = runNode([inv.path, '--descriptor', f.json], inv.cwd);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /^wrote /m);
      assert.ok(existsSync(f.xsd), `expected ${f.xsd} to be written`);
      assert.equal(readFileSync(f.xsd, 'utf8'), expectedXsd);
    });

    await t.test('--check with the default descriptor actually runs', () => {
      // Pass/fail of the committed XSD is the drift guard's job (xsd:gen:check);
      // here we only require that the check ran and its exit code matches.
      const r = runNode([inv.path, '--check'], inv.cwd);
      assert.match(r.out, /^(up to date: |STALE |MISSING |STRICT |INVALID |ERROR )/m, `CLI produced no verdict:\n${r.out}`);
      assert.equal(r.code, /^up to date: /m.test(r.out) ? 0 : 1, r.out);
    });
  });
}

test('importing the module does not run the CLI', () => {
  const targets = [cliAbs];
  if (!invocations['symlinked directory'].skip) targets.push(invocations['symlinked directory'].path);
  if (!invocations['symlinked file'].skip) targets.push(invocations['symlinked file'].path);

  for (const target of targets) {
    const importer = join(scratch, 'importer.mjs');
    writeFileSync(
      importer,
      `const m = await import(${JSON.stringify(pathToFileURL(target).href)});\n` +
        `if (typeof m.generateXsd !== 'function') throw new Error('generateXsd not exported');\n`
    );
    // argv mimics a CLI call: if the module wrongly thought it was main, it
    // would act on --check and print a verdict.
    const r = runNode([importer, '--check']);
    assert.equal(r.code, 0, r.out);
    assert.equal(r.out, '', `importing ${target} produced CLI output:\n${r.out}`);
  }
});
