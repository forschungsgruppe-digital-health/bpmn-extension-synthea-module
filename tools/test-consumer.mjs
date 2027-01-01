#!/usr/bin/env node
//
// Installability check: pack the package, install the tarball into a temporary
// copy of examples/consumer, build it, load the entry points for Node.js, convert
// its diagram and run the converter binary from the installed package. Not part of `npm run validate`
// (needs the network and takes a while); CI runs it as its own job, also on the
// oldest Node.js the package supports (`node tools/test-consumer.mjs`).
//
// With `--lowest` the copy gets the lowest version of every range in
// `peerDependencies` instead of the versions the example asks for. npm stops if
// these versions contradict each other, and the build stops on an import one of
// them lacks. It does not show changed behaviour of an older version.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { lowestPeers } from './lib/lowest-peers.mjs';

const root = resolve(import.meta.dirname, '..');
const tmp = mkdtempSync(join(tmpdir(), 'synthea-consumer-'));
const NAME = '@forschungsgruppe-digital-health/bpmn-extension-synthea-module';
const lowest = process.argv.slice(2).includes('--lowest');
const unknown = process.argv.slice(2).filter((arg) => arg !== '--lowest');
if (unknown.length) {
  console.error(`unknown argument: ${unknown.join(' ')}\nusage: node tools/test-consumer.mjs [--lowest]`);
  process.exit(2);
}
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

try {
  // Not in the repository: there npm stops on a Node.js outside `devEngines`, which does not apply to the package.
  const packOut = execFileSync('npm', ['pack', root, '--pack-destination', tmp, '--silent'], { cwd: tmp, encoding: 'utf8' });
  const tarball = packOut.trim().split('\n').pop();

  const app = join(tmp, 'app');
  cpSync(join(root, 'examples/consumer'), app, { recursive: true, filter: (s) => !s.includes('node_modules') });

  const pkgPath = join(app, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.dependencies[NAME] = `file:../${tarball}`;
  if (lowest) {
    const { peerDependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const peers = lowestPeers(peerDependencies);
    Object.assign(pkg.dependencies, peers);
    console.log(`lowest peer versions: ${Object.entries(peers).map(([name, version]) => `${name}@${version}`).join(', ')}`);
  }
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));

  run('npm', ['install', '--no-audit', '--no-fund'], app);
  run('npm', ['run', 'build'], app);

  // The entry points an application loads in Node.js; the others need a bundler or a browser.
  const load = ['converter', 'converter-feedback', 'lint'].map((entry) => `await import('${NAME}/${entry}');`).join('\n');
  run(process.execPath, ['--input-type=module', '--eval', load], app);

  // The converter must be in the installed package and runnable through its bin, first with the
  // example's own script and diagram.
  run('npm', ['run', 'convert'], app);
  if (!existsSync(join(app, 'modules/diagram.json'))) throw new Error('npm run convert wrote no module');
  const sample = join(root, 'examples/lung-cancer/bpmn/anemia-submodule.bpmn');
  run('npx', ['bpmn2gmf', sample, join(root, 'examples/lung-cancer/dmn/severe-anemia-probability.dmn'), join(root, 'examples/lung-cancer/dmn/transfusion-needed.dmn'), '--out-dir', 'anemia'], app);
  if (!readdirSync(join(app, 'anemia')).some((f) => f.endsWith('.json'))) {
    throw new Error('converter wrote no module');
  }
  run('npx', ['bpmn2gmf', join(root, 'examples/lung-cancer'), '--strict', '--fuse-gateways', '--out-dir', 'pathway'], app);
  console.log(`consumer install OK (Node.js ${process.version}${lowest ? ', lowest peer versions' : ''})`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
