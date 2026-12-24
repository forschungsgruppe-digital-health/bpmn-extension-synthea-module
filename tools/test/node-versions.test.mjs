// Guard for the Node.js versions.
//
// .nvmrc names the Node.js major the repository runs on: every
// actions/setup-node step reads it (`node-version-file: .nvmrc`), except the
// gate matrix in validate.yml. Three places cannot read the file and name the
// major themselves: that matrix, which tests every major of `devEngines`, the
// dev container image and the Dockerfile. This test fails when they drift
// apart, so a move to another Node version that misses one of them stops in
// `npm run validate`:
//
// - .nvmrc holds a bare major version (`22`);
// - every setup-node step reads .nvmrc, except in validate.yml, where a step
//   may take `${{ matrix.node }}` instead;
// - `devEngines.runtime` in package.json lists the majors to work with, one
//   caret range each (`^22.12.0 || ^24.0.0`), with `onFail: error`, and the
//   .nvmrc major is one of them;
// - `engines.node`, which is published, is the open floor of that list
//   (`>=22`);
// - the `node:` matrix in validate.yml holds exactly these majors;
// - the dev container image is javascript-node:<the .nvmrc major>, and the
//   Dockerfile builds on node:<the .nvmrc major>.
//
// The workflows are read line by line, offline, without a YAML parser.
// See "Node.js Versions" in CONTRIBUTING.md.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');

const WORKFLOWS = '.github/workflows';
const MATRIX_WORKFLOW = `${WORKFLOWS}/validate.yml`;
const MATRIX_VALUE = '${{ matrix.node }}';

// The major in .nvmrc ("24", also "v24"), or null for anything else.
function nvmrcMajor(text) {
  const m = /^v?(\d+)$/.exec(text.trim());
  return m ? Number(m[1]) : null;
}

// The majors of a `devEngines` list ("^22.12.0 || ^24.0.0" -> [22, 24]), or
// null for any other form: an open range such as ">=22" would allow a Node.js
// that no check runs on.
function enginesMajors(range) {
  const parts = String(range ?? '').split('||').map((p) => /^\s*\^(\d+)(?:\.\d+){0,2}\s*$/.exec(p)?.[1]);
  return parts.every(Boolean) ? parts.map(Number) : null;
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

// The majors in a one-line `node: ['22', '24']` matrix, or null if there is
// not exactly one such line or a value is not a bare major.
function matrixMajors(text) {
  const found = [...text.matchAll(/^\s*node\s*:\s*\[([^\]]*)\]\s*(?:#.*)?$/gm)];
  if (found.length !== 1) return null;
  const values = found[0][1].split(',').map((v) => unquote(v.trim())).filter(Boolean);
  return values.length > 0 && values.every((v) => /^\d+$/.test(v)) ? values.map(Number) : null;
}

// The Node major of a devcontainers javascript-node (or typescript-node)
// image ("mcr.microsoft.com/devcontainers/javascript-node:24-bookworm" -> 24).
function imageMajor(image) {
  const m = /^mcr\.microsoft\.com\/devcontainers\/(?:java|type)script-node:(\d+)(?:-[\w.-]+)?$/.exec(image ?? '');
  return m ? Number(m[1]) : null;
}

// The Node majors of the official images a Dockerfile builds on ("FROM node:22-bookworm-slim" -> 22).
function dockerMajors(text) {
  return [...text.matchAll(/^FROM\s+node:(\d+)\b/gim)].map((m) => Number(m[1]));
}

const nvmrc = nvmrcMajor(read('.nvmrc'));
const manifest = JSON.parse(read('package.json'));
const runtime = manifest.devEngines?.runtime;
const supported = enginesMajors(runtime?.version);
const workflows = readdirSync(join(root, WORKFLOWS))
  .filter((f) => /\.ya?ml$/.test(f))
  .sort()
  .map((f) => `${WORKFLOWS}/${f}`);

test('.nvmrc holds a bare Node.js major version', () => {
  assert.ok(nvmrc, `.nvmrc must hold a major version such as 22, found "${read('.nvmrc').trim()}"`);
});

test('package.json devEngines lists the majors to work with, .nvmrc among them', () => {
  assert.ok(supported, 'devEngines.runtime.version in package.json must list one caret range per major, e.g. "^22.12.0 || ^24.0.0"');
  assert.deepEqual([runtime.name, runtime.onFail], ['node', 'error'], 'devEngines.runtime must be { name: "node", onFail: "error" }: npm then stops on another Node.js');
  assert.ok(!nvmrc || supported.includes(nvmrc), `.nvmrc (${nvmrc}) is not in devEngines (${supported.join(', ')})`);
});

test('package.json engines.node is the open floor of devEngines', () => {
  const floor = /^>=(\d+(?:\.\d+){0,2})$/.exec(manifest.engines?.node ?? '')?.[1];
  assert.ok(floor, 'engines.node must read ">=<version>", e.g. ">=22": it is published, and a list would warn applications on a newer Node.js');
  const lowest = runtime.version.split('||')[0].trim().slice(1);
  assert.ok(`${lowest}.`.startsWith(`${floor}.`), `engines.node (>=${floor}) and the first range of devEngines (^${lowest}) must start at the same version`);
});

test('.npmrc makes engines.node binding', () => {
  assert.match(read('.npmrc'), /^engine-strict\s*=\s*true\s*$/m, '.npmrc must set engine-strict=true');
});

test('every setup-node step reads .nvmrc, except the gate matrix in validate.yml', () => {
  const problems = [];
  let count = 0;
  let matrixSteps = 0;
  for (const file of workflows) {
    for (const step of setupNodeSteps(read(file))) {
      count++;
      const at = `${file}:${step.line}`;
      if (step.nodeVersion === undefined && step.nodeVersionFile === '.nvmrc') continue;
      if (file === MATRIX_WORKFLOW && step.nodeVersion === MATRIX_VALUE && step.nodeVersionFile === undefined) {
        matrixSteps++;
        continue;
      }
      problems.push(
        `${at}: node-version: ${step.nodeVersion ?? '(none)'}, node-version-file: ${step.nodeVersionFile ?? '(none)'}`
      );
    }
  }
  assert.ok(count > 0, `no actions/setup-node step found under ${WORKFLOWS}/; is the pattern in this test still right?`);
  assert.deepEqual(problems, [], `use \`node-version-file: .nvmrc\` (in ${MATRIX_WORKFLOW}: \`node-version: ${MATRIX_VALUE}\`)`);
  assert.ok(matrixSteps > 0, `${MATRIX_WORKFLOW} has no setup-node step with \`node-version: ${MATRIX_VALUE}\``);
});

test('the gate matrix in validate.yml tests exactly the majors of devEngines', () => {
  const majors = matrixMajors(read(MATRIX_WORKFLOW));
  assert.ok(majors, `${MATRIX_WORKFLOW}: write the matrix on one line, \`node: ['22', '24']\` (bare majors)`);
  assert.ok(majors.includes(nvmrc), `${MATRIX_WORKFLOW}: the matrix (${majors.join(', ')}) lacks the .nvmrc major ${nvmrc}`);
  assert.deepEqual([...majors].sort(), [...supported].sort(), `${MATRIX_WORKFLOW}: the matrix and devEngines in package.json must name the same majors`);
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

  assert.deepEqual(enginesMajors('^22.12.0 || ^24.0.0'), [22, 24]);
  assert.deepEqual(enginesMajors('^24'), [24]);
  assert.equal(enginesMajors('>=22.12'), null);
  assert.equal(enginesMajors('^22.12 || >=24'), null);
  assert.equal(enginesMajors(undefined), null);

  assert.deepEqual(matrixMajors("        node: ['22', '24']\n"), [22, 24]);
  assert.deepEqual(matrixMajors('        node: [22, "24"]  # comment\n'), [22, 24]);
  assert.equal(matrixMajors('        node:\n          - 22\n'), null);
  assert.equal(matrixMajors("        node: ['22.x']\n"), null);
  assert.equal(matrixMajors("        node: ['22']\n        node: ['24']\n"), null);

  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/javascript-node:24'), 24);
  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/typescript-node:26-trixie'), 26);
  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/javascript-node:latest'), null);
  assert.equal(imageMajor(undefined), null);

  assert.deepEqual(dockerMajors('FROM node:22-bookworm-slim\nRUN echo node:20\nFROM node:24 AS build\n'), [22, 24]);
  assert.deepEqual(dockerMajors('FROM debian:12\n'), []);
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
