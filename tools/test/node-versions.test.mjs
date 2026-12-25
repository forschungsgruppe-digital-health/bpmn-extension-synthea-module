// Guard for the Node.js versions.
//
// .nvmrc names the Node.js major the repository runs on: every
// actions/setup-node step reads it (`node-version-file: .nvmrc`), except in
// the gate, validate.yml. Three places cannot read the file and name the major
// themselves: the gate, which tests every major of `devEngines`, the dev
// container image and the Dockerfile. This test fails when they drift apart,
// so a move to another Node version that misses one of them stops in
// `npm run validate`:
//
// - .nvmrc holds a bare major version (`24`);
// - every setup-node step reads .nvmrc, except in validate.yml, where a step
//   may take a value of a one-line matrix (`${{ matrix.node }}`), name a
//   major itself or name the first version of `engines.node`: the gate jobs
//   are the repository's own
//   (docs/continuous-integration.md#what-a-copy-may-change);
// - `devEngines.runtime` in package.json lists the majors to work with, one
//   caret range each (`^22.22.2 || ^24.15.0`), with `onFail: error`, and the
//   .nvmrc major is one of them;
// - each of these ranges starts at a version that every package in
//   package-lock.json accepts, so `npm ci` works on it. CI runs on a current
//   release of a major and would not notice;
// - `engines.node`, which is published, is an open floor (`>=22.12`), in the
//   lowest major of that list and not above its first version. It is a fixed
//   version with a reason (PUBLISHED_FLOOR), and what the package installs with
//   it accepts it;
// - the job `consumer` of validate.yml runs the packed package on exactly this
//   version. The other jobs run on newer ones, and `@types/node` describes a
//   newer one too, so nothing else finds a function that the floor lacks;
// - the setup-node steps of validate.yml together test exactly these majors;
// - the dev container image is javascript-node:<the .nvmrc major>, and the
//   Dockerfile builds on node:<the .nvmrc major>.
//
// The workflows are read line by line, offline, without a YAML parser.
// See docs/continuous-integration.md#nodejs-versions.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');

const WORKFLOWS = '.github/workflows';
const MATRIX_WORKFLOW = `${WORKFLOWS}/validate.yml`;
const MATRIX_VALUE = /^\$\{\{\s*matrix\.([\w-]+)\s*\}\}$/;

// The oldest Node.js the published package supports: the first one that loads an ES module with
// require() without a flag, as the lint plugin does (lib/state-types.js). A higher floor is a
// breaking change for users, independent of the versions to work on the repository with.
const PUBLISHED_FLOOR = '22.12';
const FLOOR_VERSION = semver.coerce(PUBLISHED_FLOOR).version;

// The major in .nvmrc ("24", also "v24"), or null for anything else.
function nvmrcMajor(text) {
  const m = /^v?(\d+)$/.exec(text.trim());
  return m ? Number(m[1]) : null;
}

// The majors of a `devEngines` list ("^22.22.2 || ^24.15.0" -> [22, 24]), or
// null for any other form: an open range such as ">=22" would allow a Node.js
// that no check runs on.
function enginesMajors(range) {
  const parts = String(range ?? '').split('||').map((p) => /^\s*\^(\d+)(?:\.\d+){0,2}\s*$/.exec(p)?.[1]);
  return parts.every(Boolean) ? parts.map(Number) : null;
}

// The first version of each range of a `devEngines` list
// ("^22.22.2 || ^24.15.0" -> ["22.22.2", "24.15.0"]).
const engineFloors = (range) => range.split('||').map((part) => semver.minVersion(part).version);

// The packages of a lockfile that do not accept a Node.js version, as "<path> (<its range>)".
// npm leaves out an optional package that does not fit, and stops on any other (engine-strict).
function refusing(packages, version) {
  return packages
    .filter(([ , { optional, engines } ]) => !optional && engines?.node && !semver.satisfies(version, engines.node))
    .map(([path, { engines }]) => `${path} (${engines.node})`);
}

// The packages of a lockfile an application gets with the published package: its dependencies and
// required peers, and theirs. Each is looked up from the package that asks for it, upwards.
function installedWith(lock) {
  const found = new Map();
  const visit = (path) => {
    const { dependencies, peerDependencies, peerDependenciesMeta } = lock.packages[path];
    const peers = Object.keys(peerDependencies ?? {}).filter((name) => !peerDependenciesMeta?.[name]?.optional);
    for (const name of [...Object.keys(dependencies ?? {}), ...peers]) {
      let from = path;
      while (from && !lock.packages[`${from}/node_modules/${name}`]) from = from.slice(0, Math.max(0, from.lastIndexOf('/node_modules/')));
      const target = `${from ? `${from}/` : ''}node_modules/${name}`;
      assert.ok(lock.packages[target], `package-lock.json: no entry for ${name}, a dependency of ${path || 'the package'}`);
      if (found.has(target)) continue;
      found.set(target, lock.packages[target]);
      visit(target);
    }
  };
  visit('');
  return [...found];
}

const indentOf = (line) => line.length - line.trimStart().length;
const isBlankOrComment = (line) => /^\s*(#.*)?$/.test(line);
const unquote = (value) => value.replace(/^(['"])(.*)\1$/, '$2');

// Every actions/setup-node step in a workflow's text, as
// { line, nodeVersion, nodeVersionFile } (undefined when the key is absent).
function setupNodeSteps(text) {
  const lines = text.split(/\r?\n/);
  const steps = [];
  lines.forEach((line, i) => {
    const m = /^(\s*)(-\s+)?uses\s*:\s*['"]?actions\/setup-node@/.exec(line);
    if (!m) return;
    // Column of the step's keys (`uses`, `with`, `name`, ...).
    const keyCol = m[1].length + (m[2]?.length ?? 0);
    const inStep = (l) => isBlankOrComment(l) || indentOf(l) >= keyCol;
    // The step starts at its list item (`- ...` two columns left of its
    // keys) and ends before the next line that is less indented than them.
    let start = i;
    if (!m[2]) {
      while (start > 0 && inStep(lines[start - 1]) && !/^\s*-\s/.test(lines[start])) start--;
    }
    let end = i + 1;
    while (end < lines.length && inStep(lines[end])) end++;
    const step = { line: i + 1, nodeVersion: undefined, nodeVersionFile: undefined };
    for (const l of lines.slice(start, end)) {
      if (isBlankOrComment(l)) continue;
      const kv = /^\s*(?:-\s+)?(node-version|node-version-file)\s*:\s*(.*?)\s*(?:#.*)?$/.exec(l);
      if (!kv) continue;
      step[kv[1] === 'node-version' ? 'nodeVersion' : 'nodeVersionFile'] = unquote(kv[2]);
    }
    steps.push(step);
  });
  return steps;
}

// The majors of the one-line matrices `<key>: ['22', '24']`, or null if there
// is no such line or a value is not a bare major.
function matrixMajors(text, key = 'node') {
  const found = [...text.matchAll(new RegExp(`^\\s*${key}\\s*:\\s*\\[([^\\]]*)\\]\\s*(?:#.*)?$`, 'gm'))];
  const values = found.flatMap((m) => m[1].split(',').map((v) => unquote(v.trim())).filter(Boolean));
  return values.length > 0 && values.every((v) => /^\d+$/.test(v)) ? [...new Set(values.map(Number))] : null;
}

// The majors the setup-node steps of the gate test: { majors, problems }. A
// step reads .nvmrc, takes a value of a matrix, or names a major. A step on
// the published floor adds no major: the repository's own checks cannot run
// there (see runsPackageOnFloor).
function gateMajors(text, nvmrcMajor) {
  const majors = new Set();
  const problems = [];
  for (const step of setupNodeSteps(text)) {
    const key = MATRIX_VALUE.exec(step.nodeVersion ?? '')?.[1];
    if (step.nodeVersion === undefined && step.nodeVersionFile === '.nvmrc') majors.add(nvmrcMajor);
    else if (step.nodeVersionFile !== undefined) problems.push(`line ${step.line}: node-version-file: ${step.nodeVersionFile} next to node-version, or another file than .nvmrc`);
    else if (step.nodeVersion === FLOOR_VERSION) continue;
    else if (key) {
      const values = matrixMajors(text, key);
      if (values) values.forEach((major) => majors.add(major));
      else problems.push(`line ${step.line}: write the matrix on one line with bare majors, \`${key}: ['22', '24']\``);
    } else if (/^\d+$/.test(step.nodeVersion ?? '')) majors.add(Number(step.nodeVersion));
    else problems.push(`line ${step.line}: node-version: ${step.nodeVersion ?? '(none)'} is neither a bare major nor a value of a matrix`);
  }
  return { majors: [...majors].sort((a, b) => a - b), problems };
}

// Whether a job sets up the published floor and then runs the packed package.
function runsPackageOnFloor(text) {
  const jobs = text.split(/^(?= {2}[\w-]+\s*:)/m);
  const setup = new RegExp(`^\\s*node-version\\s*:\\s*'${FLOOR_VERSION.replaceAll('.', '\\.')}'\\s*$`, 'm');
  return jobs.some((job) => {
    const after = job.split(setup)[1];
    return after !== undefined && !/\bactions\/setup-node@/.test(after) && /^\s*(?:-\s+)?run\s*:\s*node tools\/test-consumer\.mjs\s*$/m.test(after);
  });
}

// The Node major of a devcontainers javascript-node (or typescript-node)
// image ("mcr.microsoft.com/devcontainers/javascript-node:24-bookworm" -> 24).
function imageMajor(image) {
  const m = /^mcr\.microsoft\.com\/devcontainers\/(?:java|type)script-node:(\d+)(?:-[\w.-]+)?$/.exec(image ?? '');
  return m ? Number(m[1]) : null;
}

// The Node majors of the official images a Dockerfile builds on ("FROM node:24-bookworm-slim" -> 24).
function dockerMajors(text) {
  return [...text.matchAll(/^FROM\s+node:(\d+)\b/gim)].map((m) => Number(m[1]));
}

// Without the file, the first test says so and the others compare with null.
const nvmrcText = existsSync(join(root, '.nvmrc')) ? read('.nvmrc') : null;
const nvmrc = nvmrcMajor(nvmrcText ?? '');
const manifest = JSON.parse(read('package.json'));
const runtime = manifest.devEngines?.runtime;
const supported = enginesMajors(runtime?.version);
const lock = JSON.parse(read('package-lock.json'));
const workflows = readdirSync(join(root, WORKFLOWS))
  .filter((f) => /\.ya?ml$/.test(f))
  .sort()
  .map((f) => `${WORKFLOWS}/${f}`);

test('.nvmrc holds a bare Node.js major version', () => {
  assert.notEqual(nvmrcText, null, 'there is no .nvmrc: the dev container, pages.yml and the pack and publish jobs of the release read the Node.js major from it');
  assert.ok(nvmrc, `.nvmrc must hold a major version such as 24, found "${nvmrcText.trim()}"`);
});

test('package.json devEngines lists the majors to work with, .nvmrc among them', () => {
  assert.ok(supported, 'devEngines.runtime.version in package.json must list one caret range per major, e.g. "^22.22.2 || ^24.15.0"');
  assert.deepEqual([runtime.name, runtime.onFail], ['node', 'error'], 'devEngines.runtime must be { name: "node", onFail: "error" }: npm then stops on another Node.js');
  assert.ok(!nvmrc || supported.includes(nvmrc), `.nvmrc (${nvmrc}) is not in devEngines (${supported.join(', ')})`);
});

test('every package in package-lock.json accepts the first version of each devEngines range', () => {
  for (const version of engineFloors(runtime.version)) {
    assert.deepEqual(refusing(Object.entries(lock.packages), version), [],
      `npm ci stops on Node.js ${version}, which devEngines allows: raise the range in package.json and in the documentation, or keep the older package`);
  }
});

test('package.json engines.node is the open floor of the published package', () => {
  const floor = /^>=(\d+(?:\.\d+){0,2})$/.exec(manifest.engines?.node ?? '')?.[1];
  assert.ok(floor, 'engines.node must read ">=<version>", e.g. ">=22": it is published, and a list would warn applications on a newer Node.js');
  assert.equal(floor, PUBLISHED_FLOOR, 'engines.node is published: raising it is a breaking change, and an older Node.js does not run the package');
  const version = semver.coerce(floor).version;
  const [lowest] = engineFloors(runtime.version);
  assert.equal(semver.major(version), semver.major(lowest), `engines.node (>=${floor}) and the first range of devEngines (^${lowest}) must name the same major: no check runs on another`);
  assert.ok(semver.lte(version, lowest), `engines.node (>=${floor}) must not be above the first range of devEngines (^${lowest})`);
  assert.deepEqual(refusing(installedWith(lock), version), [], `a package that comes with the published one does not accept Node.js ${version}, which engines.node promises`);
});

test('.npmrc makes engines.node binding', () => {
  assert.match(read('.npmrc'), /^engine-strict\s*=\s*true\s*$/m, '.npmrc must set engine-strict=true');
});

test('every setup-node step reads .nvmrc, except in the gate, validate.yml', () => {
  const problems = [];
  let count = 0;
  for (const file of workflows) {
    for (const step of setupNodeSteps(read(file))) {
      count++;
      if (file === MATRIX_WORKFLOW || (step.nodeVersion === undefined && step.nodeVersionFile === '.nvmrc')) continue;
      problems.push(
        `${file}:${step.line}: node-version: ${step.nodeVersion ?? '(none)'}, node-version-file: ${step.nodeVersionFile ?? '(none)'}`
      );
    }
  }
  assert.ok(count > 0, `no actions/setup-node step found under ${WORKFLOWS}/; is the pattern in this test still right?`);
  assert.deepEqual(problems, [], 'use `node-version-file: .nvmrc`');
});

test('the gate in validate.yml tests exactly the majors of devEngines', () => {
  const { majors, problems } = gateMajors(read(MATRIX_WORKFLOW), nvmrc);
  assert.deepEqual(problems, [], MATRIX_WORKFLOW);
  assert.ok(majors.includes(nvmrc), `${MATRIX_WORKFLOW}: its jobs (Node ${majors.join(', ')}) do not test the .nvmrc major ${nvmrc}`);
  assert.deepEqual(majors, [...supported].sort((a, b) => a - b), `${MATRIX_WORKFLOW}: its jobs and devEngines in package.json must name the same majors`);
});

test('validate.yml runs the packed package on the first version of engines.node', () => {
  assert.ok(runsPackageOnFloor(read(MATRIX_WORKFLOW)),
    `${MATRIX_WORKFLOW}: no job sets up \`node-version: '${FLOOR_VERSION}'\` and then runs \`node tools/test-consumer.mjs\`: the gate runs on newer versions and does not notice what engines.node (>=${PUBLISHED_FLOOR}) lacks`);
});

test('the dev container image uses the .nvmrc major', () => {
  const image = /^\s*"image"\s*:\s*"([^"]*)"/m.exec(read('.devcontainer/devcontainer.json'))?.[1];
  const major = imageMajor(image);
  assert.ok(major, `.devcontainer/devcontainer.json: expected "image": "mcr.microsoft.com/devcontainers/javascript-node:<major>", found ${image ?? 'no image'}`);
  assert.equal(major, nvmrc, `.devcontainer/devcontainer.json: the image's Node major (${major}) differs from .nvmrc (${nvmrc})`);
});

test('the Dockerfile uses the .nvmrc major', () => {
  const majors = dockerMajors(read('Dockerfile'));
  assert.ok(majors.length > 0, 'Dockerfile: no "FROM node:<major>" found');
  assert.deepEqual(majors.filter((m) => m !== nvmrc), [], `Dockerfile: the image's Node major differs from .nvmrc (${nvmrc})`);
});

test('the readers accept the documented forms and reject others', () => {
  assert.equal(nvmrcMajor('24\n'), 24);
  assert.equal(nvmrcMajor('v24'), 24);
  assert.equal(nvmrcMajor('24.11.0'), null);
  assert.equal(nvmrcMajor('lts/*'), null);

  assert.deepEqual(enginesMajors('^22.22.2 || ^24.15.0'), [22, 24]);
  assert.deepEqual(enginesMajors('^24'), [24]);
  assert.equal(enginesMajors('>=22.12'), null);
  assert.equal(enginesMajors('^22.12 || >=24'), null);
  assert.equal(enginesMajors(undefined), null);
  assert.deepEqual(engineFloors('^22.22.2 || ^24.15.0'), ['22.22.2', '24.15.0']);
  assert.deepEqual(engineFloors('^22.12 || ^24'), ['22.12.0', '24.0.0']);

  assert.deepEqual(matrixMajors("        node: ['22', '24']\n"), [22, 24]);
  assert.deepEqual(matrixMajors('        node: [22, "24"]  # comment\n'), [22, 24]);
  assert.equal(matrixMajors('        node:\n          - 22\n'), null);
  assert.equal(matrixMajors("        node: ['22.x']\n"), null);
  assert.deepEqual(matrixMajors("        node: ['22']\n        node: ['24', '22']\n"), [22, 24]);
  assert.deepEqual(matrixMajors('        node-version: [22, 24]\n', 'node-version'), [22, 24]);
  assert.equal(matrixMajors('        node-version: [22, 24]\n'), null);

  // A gate of several jobs: a matrix under another name, a major by itself, .nvmrc.
  const sha = '8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';
  const setup = (...keys) => [`      - uses: actions/setup-node@${sha} # v7.2.0`, '        with:', ...keys.map((key) => `          ${key}`)];
  const jobs = (...steps) => ['jobs:', '  a:', '    strategy:', '      matrix:', '        node-version: [22]', '    steps:', ...steps.flat()].join('\n');
  assert.deepEqual(gateMajors(jobs(setup('node-version: ${{ matrix.node-version }}'), setup("node-version: '24'"), setup('node-version-file: .nvmrc')), 26),
    { majors: [22, 24, 26], problems: [] });
  for (const [keys, message] of [
    [['node-version: ${{ matrix.node }}'], /line 7: write the matrix on one line with bare majors, `node: /],
    [['node-version: lts/*'], /line 7: node-version: lts\/\* is neither a bare major nor a value of a matrix/],
    [['node-version: 24.1.0'], /neither a bare major/],
    [[], /node-version: \(none\)/],
    [["node-version: '24'", 'node-version-file: .nvmrc'], /node-version-file: \.nvmrc next to node-version/],
    [['node-version-file: package.json'], /another file than \.nvmrc/]
  ]) {
    const { problems } = gateMajors(jobs(setup(...keys)), 24);
    assert.equal(problems.length, 1, JSON.stringify(keys));
    assert.match(problems[0], message);
  }

  // The published floor is no major, and only the job that runs the packed package on it counts.
  const floor = setup(`node-version: '${FLOOR_VERSION}'`);
  const consumer = '      - run: node tools/test-consumer.mjs';
  assert.deepEqual(gateMajors(jobs(setup('node-version-file: .nvmrc'), floor, consumer), 24), { majors: [24], problems: [] });
  assert.equal(runsPackageOnFloor(jobs(floor, consumer)), true);
  assert.equal(runsPackageOnFloor(jobs(consumer, floor)), false);
  assert.equal(runsPackageOnFloor(jobs(floor, setup('node-version-file: .nvmrc'), consumer)), false);
  assert.equal(runsPackageOnFloor(`${jobs(floor)}\n  b:\n    steps:\n${consumer}`), false);
  assert.equal(runsPackageOnFloor(jobs(setup("node-version: '22'"), consumer)), false);

  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/javascript-node:24'), 24);
  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/typescript-node:26-trixie'), 26);
  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/javascript-node:latest'), null);
  assert.equal(imageMajor(undefined), null);

  assert.deepEqual(dockerMajors('FROM node:22-bookworm-slim\nRUN echo node:20\nFROM node:24 AS build\n'), [22, 24]);
  assert.deepEqual(dockerMajors('FROM debian:12\n'), []);
});

test('the lockfile readers find what does not accept a Node.js version', () => {
  const packages = {
    '': { dependencies: { a: '1' }, devDependencies: { tool: '1' }, peerDependencies: { host: '1', extra: '1' }, peerDependenciesMeta: { extra: { optional: true } } },
    'node_modules/a': { dependencies: { b: '2' }, engines: { node: '>=18' } },
    'node_modules/a/node_modules/b': { dependencies: { c: '1' }, engines: { node: '^22.22.2 || ^24.15.0 || >=26.0.0' } },
    'node_modules/b': { engines: { node: '>=99' } },
    'node_modules/c': { dependencies: { a: '1' } },
    'node_modules/extra': { engines: { node: '>=99' } },
    'node_modules/host': { engines: { node: '*' } },
    'node_modules/native': { optional: true, engines: { node: '>=99' } },
    'node_modules/tool': { dev: true, engines: { node: '>= 24' } }
  };
  const own = installedWith({ packages });
  assert.deepEqual(own.map(([path]) => path).sort(), ['node_modules/a', 'node_modules/a/node_modules/b', 'node_modules/c', 'node_modules/host']);
  assert.deepEqual(refusing(own, '22.22.2'), []);
  assert.deepEqual(refusing(own, '22.12.0'), ['node_modules/a/node_modules/b (^22.22.2 || ^24.15.0 || >=26.0.0)']);
  assert.deepEqual(refusing(Object.entries(packages), '24.15.0'), ['node_modules/b (>=99)', 'node_modules/extra (>=99)']);
  assert.throws(() => installedWith({ packages: { '': { dependencies: { gone: '1' } } } }), /no entry for gone, a dependency of the package/);
});

test('setupNodeSteps reads the keys of each step, wherever `uses` sits', () => {
  const sha = '8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';
  const text = [
    'jobs:',
    '  a:',
    '    steps:',
    `      - uses: actions/setup-node@${sha} # v7.2.0`,
    '        with:',
    '          # a comment',
    '          node-version-file: .nvmrc',
    '      - name: second',
    '        with:',
    "          node-version: '22'",
    `        uses: actions/setup-node@${sha} # v7.2.0`,
    '      - run: echo node-version: 99',
    '  b:',
    '    steps:',
    `      - uses: "actions/setup-node@${sha}"`,
    '        with:',
    '          node-version: ${{ matrix.node }}  # from the matrix',
    '          node-version-file: ".nvmrc"',
  ].join('\n');
  assert.deepEqual(setupNodeSteps(text), [
    { line: 4, nodeVersion: undefined, nodeVersionFile: '.nvmrc' },
    { line: 11, nodeVersion: '22', nodeVersionFile: undefined },
    { line: 15, nodeVersion: '${{ matrix.node }}', nodeVersionFile: '.nvmrc' },
  ]);
});
