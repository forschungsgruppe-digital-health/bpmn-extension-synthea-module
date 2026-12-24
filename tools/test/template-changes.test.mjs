// Tests for template:status, template:update and the issue the weekly workflow
// keeps (tools/template-status.mjs, tools/template-update.mjs,
// tools/template-issue.mjs).
//
// Each case builds a small template with its own history and a repository made
// from an earlier commit of it, the way GitHub does it: one first commit with
// the same files. The names in them are the tests' own, so the cases do not
// depend on what this repository is called. The tests that check the template
// itself are left out here.
//
// Run: npm run test:tools
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, mergeManifest, namesOf, ownNames, renamer } from '../lib/template-changes.mjs';
import { fileGaps, settingGaps } from '../lib/repository-baseline.mjs';
import { TEMPLATE_REPOSITORY } from '../lib/versions.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TOOLS = join(ROOT, 'tools');
// The Docker image has no git; the commands need it.
const noGit = spawnSync('git', ['--version']).error !== undefined && 'git is not installed';
// Never the contributor's repository or configuration.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  GIT_CONFIG_NOSYSTEM: '1'
};

let scratch;
let temporary;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'template-changes-'));
  // Settings of a contributor that change what git prints, allows or stages.
  env.GIT_CONFIG_GLOBAL = join(scratch, 'gitconfig');
  writeFileSync(env.GIT_CONFIG_GLOBAL, [
    '[safe]', 'bareRepository = explicit', '[log]', 'showSignature = true', '[status]', 'showUntrackedFiles = no',
    '[rerere]', 'enabled = true', 'autoupdate = true', ''
  ].join('\n'));
  // The tools' own temporary directory: they must leave nothing behind in it.
  temporary = join(scratch, 'tmp');
  mkdirSync(temporary);
});
after(() => rmSync(scratch, { recursive: true, force: true }));

function git(dir, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trimEnd();
}
function write(dir, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(dir, path);
    if (content === null) rmSync(file, { recursive: true });
    else {
      mkdirSync(dirname(file), { recursive: true });
      if (typeof content === 'string') writeFileSync(file, content);
      else symlinkSync(content.link, file);
    }
  }
}
function commit(dir, message, files = {}) {
  write(dir, files);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', message);
  return git(dir, 'rev-parse', 'HEAD');
}
const init = (name) => {
  const dir = join(scratch, name);
  mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  return dir;
};
const read = (dir, path) => readFileSync(join(dir, path), 'utf8');
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const lines = (...items) => `${items.join('\n')}\n`;

const manifest = (name, extra = {}) => json({
  name, version: '0.1.0', scripts: { lint: `lint ${name}`, old: 'old', test: 'test' }, devDependencies: { moddle: '^1.0.0' }, ...extra
});
// The files of the sample extension that carry its names.
const extension = ({ name, prefix, file, title, Identifier, uri }) => ({
  '.bpmnlintrc': json({ moddleExtensions: { other: 'other-moddle/other.json', [prefix]: `./extension/model/${file}.json` } }),
  [`extension/model/${file}.json`]: json({ version: '0.1.0', name: title, prefix, uri }),
  [`extension/lint/bpmnlint-plugin-${prefix}/package.json`]: json({ name: `bpmnlint-plugin-${prefix}`, version: '0.1.0' }),
  [`extension/src/${Identifier}PropertiesProvider.js`]: `export function ${Identifier}PropertiesProvider() {}\n`,
  'package.json': manifest(name)
});
const SAMPLE = { name: 'bpmn-js-tpl-ext', prefix: 'tplx', file: 'tplExtension', title: 'TplExtension', Identifier: 'TplExt', uri: 'http://example.com/schema/tpl-ext/1.0' };
const ACME = { name: 'bpmn-js-acme', prefix: 'acme', file: 'acmeModel', title: 'AcmeModel', Identifier: 'AcmeFlow', uri: 'https://schemas.acme.org/acme-flow/1.0' };
const KEPT = FILES.notRenamed[0];

/** A template, and a repository made from it and renamed. */
function pair(name) {
  // Built once and copied: it takes many git processes.
  original ??= build();
  const [template, repository] = ['template', 'repository'].map((part) => join(scratch, `${name}-${part}`));
  cpSync(original.template, template, { recursive: true, verbatimSymlinks: true });
  cpSync(original.repository, repository, { recursive: true, verbatimSymlinks: true });
  return { template, repository, start: original.start };
}
let original;
function build() {
  const template = init('template');
  const start = commit(template, 'chore: scaffold', {
    ...extension(SAMPLE),
    'README.md': '# Template\n',
    'tools/check.mjs': lines('// checks tplx', 'const a = 1;', '', '', '', 'const z = 26;'),
    'tools/both.mjs': lines('one', 'two', 'three'),
    'tools/mine.mjs': 'template\n',
    'tools/gone.mjs': 'removed by the template\n',
    'tools/run.sh': 'echo 1\n',
    'demo/old.js': 'old\n',
    [KEPT]: 'the placeholder is tplx\n'
  });
  const repository = init('repository');
  const files = Object.fromEntries(git(template, 'ls-files').split('\n').map((path) => [path, read(template, path)]));
  commit(repository, 'Initial commit', files);
  const [from, to] = [extension(SAMPLE), extension(ACME)].map((f) => namesOf(tree(f)));
  const rename = renamer(new Map(Object.entries(from).map(([key, name]) => [name, to[key]])));
  commit(repository, 'chore: make the template our own', {
    ...Object.fromEntries(Object.keys(files).filter((path) => path.startsWith('extension/')).map((path) => [path, null])),
    ...extension(ACME),
    'tools/check.mjs': rename(files['tools/check.mjs']),
    'README.md': '# Acme\n'
  });
  return { template, repository, start };
}
/** The changes the template makes after the repository was created. */
function advance(template) {
  chmodSync(join(template, 'tools/run.sh'), 0o755);
  return commit(template, 'fix: better checks, thanks @someone (#7)', {
    'README.md': '# Template, new\n',
    'tools/check.mjs': lines('// checks tplx', 'const a = 2; // TplExt, tplExt, TPLX, bpmn-js-tpl-ext, tpl-ext/1.1', '', '', '', 'const z = 26;'),
    'tools/both.mjs': lines('one', 'two, by the template', 'three'),
    'tools/new.mjs': '// new for bpmnlint-plugin-tplx\n',
    'tools/gone.mjs': null,
    'demo/old.js': 'new\n',
    '.claude/skills/x': { link: '../../skills/x' },
    'skills/x/SKILL.md': 'tplx\n',
    [KEPT]: 'the placeholder is still tplx\n',
    'package.json': manifest(SAMPLE.name, {
      version: '0.2.0', scripts: { lint: `lint2 ${SAMPLE.name}`, test: 'test2', added: 'added' }, devDependencies: { moddle: '^2.0.0' }, overrides: { tar: '^7.0.0' }
    }),
    'extension/model/tplExtension.json': json({ version: '0.2.0', name: SAMPLE.title, prefix: SAMPLE.prefix, uri: SAMPLE.uri, types: [] }),
    'extension/src/more.js': '// TplExt\n',
    'extension/lint/bpmnlint-plugin-tplx/package.json': json({ name: 'bpmnlint-plugin-tplx', version: '0.2.0' })
  });
}
/** Files as snapshot() returns them. */
const tree = (files) => ({
  files: new Map(Object.keys(files).map((path) => [path, { mode: '100644', id: '' }])),
  text: (path) => files[path] ?? null,
  json: (path) => { try { return JSON.parse(files[path]); } catch { return null; } }
});

function run(tool, { template, repository }, ...args) {
  const r = spawnSync(process.execPath, [join(TOOLS, tool), '--root', repository, '--template', template, ...args], {
    env: { ...env, TMPDIR: temporary, TEMP: temporary, TMP: temporary }, encoding: 'utf8'
  });
  if (r.error) throw r.error;
  assert.deepEqual(readdirSync(temporary), [], 'left in the temporary directory');
  return { code: r.status, out: r.stdout + r.stderr };
}
const status = (p, ...args) => run('template-status.mjs', p, ...args);
const update = (p, ...args) => run('template-update.mjs', p, ...args);

describe('template:status and template:update', { skip: noGit }, () => {
  test('finds the starting point and sorts the template\'s changes', () => {
    const p = pair('status');
    advance(p.template);
    commit(p.repository, 'feat: own changes', { 'tools/both.mjs': lines('one', 'two, by us', 'three'), 'demo/old.js': null });
    const r = status(p);
    assert.equal(r.code, 0, r.out);
    const section = (title) => new RegExp(`### ${title}[^\\n]*\\n(?:\\n[^-\\n][^\\n]*\\n)?\\n((?:- [^\\n]*\\n)+)`).exec(r.out)?.[1].match(/`[^`]+`(?: \(removed\))?/g);
    assert.deepEqual(section('Unchanged here'), [`\`${KEPT}\``, '`tools/check.mjs`', '`tools/gone.mjs` (removed)', '`tools/run.sh`']);
    assert.deepEqual(section('New files'), ['`.claude/skills/x`', '`skills/x/SKILL.md`', '`tools/new.mjs`']);
    assert.deepEqual(section('Changed on both sides'), ['`tools/both.mjs`']);
    assert.deepEqual(section('Left out'), ['`demo/old.js`']);
    assert.deepEqual(section('New in the template'), ['`extension/src/more.js`']);
    assert.deepEqual(section('Entries of `package.json`'), ['`scripts: lint`', '`scripts: old`', '`scripts: test`', '`scripts: added`', '`devDependencies: moddle`']);
    // The lint plugin's package.json differs only in the release version.
    assert.deepEqual(section('Yours'), ['`README.md`', '`extension/model/acmeModel.json`', '`package.json: overrides`']);
    // In a code span, the subject notifies nobody and links nothing.
    assert.match(r.out, /^- `[0-9a-f]+` `fix: better checks, thanks @someone \(#7\)`$/m);
    assert.equal(git(p.repository, 'status', '--porcelain'), '');

    const data = JSON.parse(status(p, '--json').out);
    assert.deepEqual([data.behind, data.start, data.head], [true, p.start, git(p.template, 'rev-parse', 'HEAD')]);
  });

  test('merges what git can merge, under the repository\'s names, and commits nothing', () => {
    const p = pair('clean');
    const head = advance(p.template);
    commit(p.repository, 'feat: own changes', {
      'tools/check.mjs': read(p.repository, 'tools/check.mjs').replace('const z = 26;', 'const z = 27;'),
      'tools/mine.mjs': 'ours\n',
      'package.json': manifest(ACME.name, { scripts: { lint: `lint ${ACME.name}`, old: 'old', test: 'our test', own: 'own' }, version: '0.4.0' })
    });
    const r = update(p);
    assert.equal(r.code, 0, r.out);
    const { repository } = p;
    assert.equal(git(repository, 'branch', '--show-current'), `template-update/${head.slice(0, 7)}`);
    assert.equal(git(repository, 'log', '-1', '--format=%s'), 'feat: own changes');
    assert.equal(git(repository, 'diff', '--name-only', '--diff-filter=U'), '');

    assert.equal(read(repository, 'tools/check.mjs'),
      lines('// checks acme', 'const a = 2; // AcmeFlow, acmeFlow, ACME, bpmn-js-acme, acme-flow/1.1', '', '', '', 'const z = 27;'));
    assert.equal(read(repository, 'tools/new.mjs'), '// new for bpmnlint-plugin-acme\n');
    assert.equal(read(repository, KEPT), 'the placeholder is still tplx\n');
    assert.equal(read(repository, 'tools/mine.mjs'), 'ours\n');
    assert.ok(!existsSync(join(repository, 'tools/gone.mjs')));
    if (process.platform !== 'win32') {
      assert.ok(statSync(join(repository, 'tools/run.sh')).mode & 0o100, 'tools/run.sh is not executable');
      assert.ok(lstatSync(join(repository, '.claude/skills/x')).isSymbolicLink());
    }
    assert.equal(read(repository, 'README.md'), '# Acme\n');
    assert.deepEqual(JSON.parse(read(repository, 'package.json')), {
      name: ACME.name, version: '0.4.0', scripts: { lint: 'lint2 bpmn-js-acme', test: 'our test', own: 'own', added: 'added' }, devDependencies: { moddle: '^2.0.0' }
    });
    assert.match(r.out, /scripts: test\n +yours: +our test\n +template: test2/);
    assert.equal(JSON.parse(read(repository, '.template.json')).commit, head);

    // Committed, the repository is up to date; the next change starts from here.
    git(repository, 'commit', '-q', '-m', 'chore: update from the template');
    assert.match(status(p).out, /^Up to date with the template/);
    assert.match(update(p).out, /^OK {3}template:update: nothing to take over; .* is in \.template\.json\.$/m);
    commit(p.template, 'fix: one more', { 'tools/new.mjs': 'newer\n' });
    const next = status(p).out;
    assert.match(next, /`tools\/new\.mjs`/);
    assert.doesNotMatch(next, /tools\/check\.mjs/);
  });

  test('leaves conflicts for git, which refuses to commit them', () => {
    const p = pair('conflict');
    const head = advance(p.template);
    commit(p.repository, 'feat: own changes', { 'tools/both.mjs': lines('one', 'two, by us', 'three'), 'tools/new.mjs': 'our own new file\n' });
    const r = update(p);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /2 of them with conflicts/);
    assert.deepEqual(git(p.repository, 'diff', '--name-only', '--diff-filter=U').split('\n'), ['tools/both.mjs', 'tools/new.mjs']);
    assert.match(read(p.repository, 'tools/both.mjs'), new RegExp(`^one\\n<<<<<<< HEAD\\ntwo, by us\\n=======\\ntwo, by the template\\n>>>>>>> \\w+ \\(template ${head.slice(0, 7)}\\)\\nthree\\n$`));
    assert.notEqual(spawnSync('git', ['commit', '-m', 'x'], { cwd: p.repository, env }).status, 0);
  });

  test('never replaces something of the repository\'s own', () => {
    const p = pair('own');
    advance(p.template);
    commit(p.repository, 'feat: own changes', { '.claude/skills': { link: '../skills' }, 'demo/old.js': null, 'demo/old.js/index.js': 'a directory now\n' });
    const r = update(p);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^Left out[^\n]*\n {2}- \.claude\/skills\/x\n {2}- demo\/old\.js$/m);
    assert.equal(git(p.repository, 'ls-files', '-s', '.claude').split(/\s/)[0], '120000');
    assert.equal(read(p.repository, 'demo/old.js/index.js'), 'a directory now\n');
  });

  test('takes over a link where the template had a directory, if it is unchanged here', () => {
    const p = pair('directory');
    const links = { '.agents/skills/x': { link: '../../skills/x' }, '.agents/skills/y': { link: '../../skills/y' } };
    commit(p.template, 'chore: links', links);
    commit(p.repository, 'chore: links', { ...links, '.template.json': json({ commit: git(p.template, 'rev-parse', 'HEAD') }) });
    commit(p.template, 'chore: link', { '.agents/skills': null });
    commit(p.template, 'chore: link', { '.agents/skills': { link: '../skills' } });
    const r = update(p);
    assert.equal(r.code, 0, r.out);
    assert.equal(git(p.repository, 'ls-files', '.agents'), '.agents/skills');
  });

  test('takes over a directory where the template had a link, if it is unchanged here', () => {
    const p = pair('link');
    commit(p.template, 'chore: link', { '.agents/skills': { link: '../skills' } });
    commit(p.repository, 'chore: link', { '.agents/skills': { link: '../skills' }, '.template.json': json({ commit: git(p.template, 'rev-parse', 'HEAD') }) });
    commit(p.template, 'chore: links', { '.agents/skills': null, '.agents/skills/x': { link: '../../skills/x' } });
    const r = update(p);
    assert.equal(r.code, 0, r.out);
    assert.equal(git(p.repository, 'ls-files', '.agents'), '.agents/skills/x');
  });

  test('works in a checkout with CRLF line endings', () => {
    const p = pair('crlf');
    advance(p.template);
    git(p.repository, 'config', 'core.autocrlf', 'true');
    git(p.repository, 'rm', '-q', '--cached', '-r', '.');
    git(p.repository, 'reset', '-q', '--hard');
    assert.match(read(p.repository, 'tools/check.mjs'), /\r\n/);
    const r = update(p);
    assert.match(r.out, /, 0 merged, 0 of them with conflicts/);
    assert.match(read(p.repository, 'tools/check.mjs'), /const a = 2;.*\r\n/);
  });

  test('changes nothing when something is in the way', () => {
    const p = pair('refuse');
    advance(p.template);
    const refused = (r, message) => {
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, message);
      assert.equal(git(p.repository, 'branch', '--format=%(refname:short)'), 'main');
    };
    write(p.repository, { 'note.txt': 'x' });
    refused(update(p), /uncommitted changes/);
    rmSync(join(p.repository, 'note.txt'));

    refused(update(p, '--start', 'abcdef0'), /--start: "abcdef0" is no commit/);
    write(p.repository, { docs: null, 'docs/x.txt': 'x' });
    git(p.repository, 'checkout', '-q', '--', 'docs');
    refused(update({ ...p, repository: join(p.repository, 'tools') }), /inside another repository/);
    rmSync(join(p.repository, 'docs/x.txt'));
    refused(update(p, '--ref', 'nowhere'), /cannot read the branch nowhere/);
    // git would overwrite an ignored file without a word.
    write(p.repository, { '.git/info/exclude': 'skills\nnew.mjs\n', 'skills': 'ignored\n', 'tools/new.mjs': 'token\n' });
    refused(update(p), /would overwrite them: skills, tools\/new\.mjs\./);
    assert.equal(read(p.repository, 'skills'), 'ignored\n');
    assert.equal(read(p.repository, 'tools/new.mjs'), 'token\n');
    rmSync(join(p.repository, 'skills'));
    rmSync(join(p.repository, 'tools/new.mjs'));

    assert.equal(update(p).code, 0);
    git(p.repository, 'reset', '-q', '--hard');
    git(p.repository, 'checkout', '-q', 'main');
    const again = update(p);
    assert.equal(again.code, 1);
    assert.match(again.out, /the branch template-update\/\w+ exists already/);
  });

  test('waits until git has finished what it is doing', () => {
    const p = pair('busy');
    advance(p.template);
    const { repository } = p;
    commit(repository, 'feat: one', { 'own.txt': 'one\n' });
    git(repository, 'checkout', '-q', '-b', 'side', 'HEAD~1');
    commit(repository, 'feat: two', { 'own.txt': 'two\n' });
    git(repository, 'checkout', '-q', 'main');
    // A merge that changes nothing is in progress, though the status is empty.
    git(repository, 'merge', '-q', '-s', 'ours', '--no-commit', 'side');
    assert.equal(git(repository, 'status', '--porcelain'), '');
    const r = update(p);
    assert.equal(r.code, 1);
    assert.match(r.out, /a merge is in progress/);
    assert.ok(existsSync(join(repository, '.git/MERGE_HEAD')));
  });

  test('keeps local edits git status does not show', () => {
    const p = pair('hidden');
    advance(p.template);
    git(p.repository, 'update-index', '--assume-unchanged', 'tools/check.mjs', 'tools/mine.mjs');
    write(p.repository, { 'tools/check.mjs': 'my edit\n', 'tools/mine.mjs': 'my other edit\n' });
    const r = update(p);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /git could not apply the changes[^]*tools\/check\.mjs/);
    assert.equal(read(p.repository, 'tools/check.mjs'), 'my edit\n');
    assert.equal(read(p.repository, 'tools/mine.mjs'), 'my other edit\n');
    assert.equal(git(p.repository, 'branch', '--format=%(refname:short)'), 'main');
    assert.ok(!existsSync(join(p.repository, '.template.json')));
  });

  test('undoes everything when git fails midway', { skip: (process.platform === 'win32' || process.getuid() === 0) && 'needs a directory without write access' }, () => {
    const p = pair('midway');
    // The new .gitignore no longer covers a file that is ignored until then.
    commit(p.template, 'build: commit the lockfile', { '.gitignore': '.env\n.claude/\n' });
    commit(p.repository, 'build: ignore', { '.gitignore': '.env\n.claude/\npackage-lock.json\n' });
    advance(p.template);
    commit(p.template, 'build: commit the lockfile', { '.gitignore': '.env\n' });
    write(p.repository, { 'package-lock.json': 'mine\n', '.env': 'mine\n' });
    chmodSync(join(p.repository, 'tools'), 0o555);
    const r = update(p);
    chmodSync(join(p.repository, 'tools'), 0o755);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /git could not apply the changes/);
    assert.equal(git(p.repository, 'status', '--porcelain', '--untracked-files=all'), '');
    assert.deepEqual(readdirSync(p.repository).filter((name) => name.startsWith('.')).sort(), ['.bpmnlintrc', '.env', '.git', '.gitignore']);
    assert.equal(read(p.repository, 'package-lock.json'), 'mine\n');
    assert.equal(git(p.repository, 'branch', '--show-current'), 'main');
    assert.equal(update(p).code, 0);
  });

  test('is not stopped by a failing hook or by recorded conflict resolutions', { skip: process.platform === 'win32' && 'the hook is a shell script' }, () => {
    const p = pair('hook');
    advance(p.template);
    const { repository } = p;
    commit(repository, 'feat: own changes', { 'tools/both.mjs': lines('one', 'two, by us', 'three') });
    write(repository, { '.git/hooks/post-checkout': '#!/bin/sh\nexit 2\n' });
    chmodSync(join(repository, '.git/hooks/post-checkout'), 0o755);
    assert.match(update(p).out, /1 of them with conflicts/);
    // rerere records the resolution, and git would stage it by itself next time.
    commit(repository, 'chore: update', { 'tools/both.mjs': lines('one', 'two, by both', 'three') });
    rmSync(join(repository, '.git/hooks/post-checkout'));
    const branch = git(repository, 'branch', '--show-current');
    git(repository, 'checkout', '-q', '-');
    assert.equal(git(repository, 'branch', '--show-current'), 'main');
    git(repository, 'branch', '-q', '-D', branch);
    const r = update(p);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /git add" each file:\n {2}- tools\/both\.mjs/);
  });

  test('says when the template removed a file that was changed here', () => {
    const p = pair('removed');
    advance(p.template);
    commit(p.repository, 'feat: own changes', { 'tools/gone.mjs': 'changed here\n' });
    const r = update(p);
    assert.match(r.out, /tools\/gone\.mjs \(the template removed it, you changed it/);
    assert.equal(read(p.repository, 'tools/gone.mjs'), 'changed here\n');
  });

  test('--include merges files of the repository as well, without the template\'s version', () => {
    const p = pair('include');
    advance(p.template);
    const model = 'extension/model/acmeModel.json';
    commit(p.repository, 'chore: release', { [model]: read(p.repository, model).replace('0.1.0', '0.7.0') });
    const r = update(p, '--include', './extension/', '--include', 'package.json');
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(JSON.parse(read(p.repository, 'package.json')).overrides, { tar: '^7.0.0' });
    assert.equal(JSON.parse(read(p.repository, 'package.json')).version, '0.1.0');
    assert.match(r.out, /, 0 of them with conflicts/);
    assert.deepEqual(JSON.parse(read(p.repository, model)), { name: ACME.title, prefix: ACME.prefix, uri: ACME.uri, version: '0.7.0', types: [] });
    assert.equal(read(p.repository, 'extension/src/more.js'), '// AcmeFlow\n');
    assert.equal(JSON.parse(read(p.repository, 'extension/lint/bpmnlint-plugin-acme/package.json')).version, '0.1.0');
    assert.equal(read(p.repository, 'README.md'), '# Acme\n');
  });

  test('--include gets what earlier updates left out, also after they are committed', () => {
    const p = pair('later');
    advance(p.template);
    const model = 'extension/model/tplExtension.json';
    assert.equal(update(p).code, 0);
    commit(p.repository, 'chore: update from the template');
    const branch = git(p.repository, 'branch', '--show-current');
    // On the branch of the update, it goes on there.
    let r = update(p, '--include', 'extension/src');
    assert.equal(r.code, 0, r.out);
    assert.equal(git(p.repository, 'branch', '--show-current'), branch);
    assert.equal(git(p.repository, 'diff', 'HEAD', '--name-only'), 'extension/src/more.js');
    commit(p.repository, 'chore: more');
    // The template goes on. Both of its changes to a file never taken over arrive.
    commit(p.template, 'feat: more', { [model]: json({ ...JSON.parse(read(p.template, model)), enumerations: [] }) });
    r = update(p, '--include', '.');
    assert.equal(r.code, 0, r.out);
    const { types, enumerations, version } = JSON.parse(read(p.repository, 'extension/model/acmeModel.json'));
    assert.deepEqual([types, enumerations, version], [[], [], '0.1.0']);
    assert.deepEqual(JSON.parse(read(p.repository, 'package.json')).overrides, { tar: '^7.0.0' });

    git(p.repository, 'reset', '-q', '--hard');
    for (const path of ['extension/lnt', '/extension', 'CHANGELOG.md', 'extension/lint/bpmnlint-plugin-tplx']) {
      const wrong = update(p, '--include', path);
      assert.equal(wrong.code, 1, wrong.out);
      assert.match(wrong.out, /--include: ".*" is no file or directory to merge/);
    }
  });

  test('a sample file the repository has deleted is of no interest', () => {
    const p = pair('sample');
    commit(p.repository, 'feat: own extension', { 'extension/src/AcmeFlowPropertiesProvider.js': null });
    commit(p.template, 'fix: the sample', { 'extension/src/TplExtPropertiesProvider.js': '// better\n' });
    assert.match(status(p).out, /^Up to date/);
  });

  test('takes the list of maintained files from the template, which knows paths added since', () => {
    const p = pair('lists');
    commit(p.template, 'build: lint the code', {
      'eslint.config.mjs': '// tplx\n', 'tools/lib/template-files.json': json({ ...FILES, maintained: [...FILES.maintained, 'eslint.config.mjs'] })
    });
    assert.equal(update(p).code, 0);
    assert.equal(read(p.repository, 'eslint.config.mjs'), '// acme\n');
  });

  test('a commit recorded from another branch of the template is found, and nothing goes backwards', () => {
    const p = pair('branches');
    git(p.template, 'checkout', '-q', '-b', 'dev');
    const ahead = advance(p.template);
    assert.equal(update(p, '--ref', 'dev').code, 0);
    commit(p.repository, 'chore: update');
    assert.equal(JSON.parse(read(p.repository, '.template.json')).commit, ahead);
    // main is behind dev: nothing to take over.
    assert.match(status(p, '--ref', 'main').out, /^Up to date/);
    // dev reaches main as a squash commit, with one more change.
    commit(p.template, 'fix: later', { 'tools/new.mjs': 'later\n' });
    git(p.template, 'checkout', '-q', 'main');
    git(p.template, 'merge', '-q', '--squash', 'dev');
    commit(p.template, 'feat: all of dev');
    const { out } = status(p, '--ref', 'main');
    assert.match(out, /`tools\/new\.mjs`/);
    assert.doesNotMatch(out, /`tools\/check\.mjs`/);
  });

  test('the state a report is about does not change with a release of the template', () => {
    const p = pair('state');
    const state = () => JSON.parse(status(p, '--json').out).state;
    advance(p.template);
    const before = state();
    commit(p.repository, 'chore: take one over', { 'tools/new.mjs': '// new for bpmnlint-plugin-acme\n' });
    const model = read(p.repository, 'extension/model/acmeModel.json');
    commit(p.repository, 'feat!: another namespace', { 'extension/model/acmeModel.json': model.replace('acme-flow', 'acme-flows') });
    commit(p.template, 'chore(main): release 0.3.0', {
      'CHANGELOG.md': '0.3.0\n',
      ...Object.fromEntries(['package.json', 'extension/model/tplExtension.json', 'extension/lint/bpmnlint-plugin-tplx/package.json']
        .map((path) => [path, read(p.template, path).replace('"0.2.0"', '"0.3.0"')]))
    });
    assert.equal(state(), before);
    commit(p.template, 'fix: more', { 'tools/new.mjs': 'more\n' });
    assert.notEqual(state(), before);
  });

  test('--settings reads the repository of the remote, not the one package.json was copied with', { skip: process.platform === 'win32' && 'the stand-in for gh is a script' }, () => {
    const p = pair('settings');
    const bin = join(scratch, 'bin');
    write(bin, { gh: `#!${process.execPath}\nconst [, path] = process.argv.slice(2);\nif (process.env.OFFLINE) { console.error('please run: gh auth login'); process.exit(4); }\nif (path !== 'repos/acme-org/acme') { console.error('HTTP 404 ' + path); process.exit(1); }\nconsole.log('{"default_branch":"main","private":true}');\n` });
    chmodSync(join(bin, 'gh'), 0o755);
    commit(p.repository, 'chore: x', { 'package.json': manifest(ACME.name, { repository: `github:${TEMPLATE_REPOSITORY}` }) });
    const settings = (more = {}) => {
      const r = spawnSync(process.execPath, [join(TOOLS, 'template-status.mjs'), '--root', p.repository, '--template', p.template, '--settings'], {
        env: { ...env, ...more, PATH: `${bin}${delimiter}${process.env.PATH}` }, encoding: 'utf8'
      });
      return r.stdout + r.stderr;
    };
    assert.match(settings(), /^FAIL template:status: --settings: it is unknown which repository/);
    git(p.repository, 'remote', 'add', 'origin', 'git@github.com:acme-org/acme.git');
    assert.match(settings(), /^## Settings of `acme-org\/acme`$/m);
    assert.match(settings({ OFFLINE: '1' }), /^FAIL template:status: --settings: gh cannot ask GitHub: please run: gh auth login/);
  });

  test('--record notes the template\'s commit and nothing else', () => {
    const p = pair('record');
    const head = advance(p.template);
    // What was taken over by hand need not be committed first.
    write(p.repository, { 'tools/mine.mjs': 'by hand\n' });
    const r = update(p, '--record');
    assert.equal(r.code, 0, r.out);
    assert.equal(git(p.repository, 'status', '--porcelain', '--untracked-files=all'), ' M tools/mine.mjs\n?? .template.json');
    assert.deepEqual(JSON.parse(read(p.repository, '.template.json')), { template: `https://github.com/${TEMPLATE_REPOSITORY}`, commit: head });
    commit(p.repository, 'chore: record');
    assert.match(status(p).out, /^Up to date/);
    assert.equal(update(p, '--record', '--start', p.start.slice(0, 10)).code, 0);
    assert.equal(JSON.parse(read(p.repository, '.template.json')).commit, p.start);
    // Back to what is committed: the file counts, not the last commit.
    assert.equal(update(p, '--record').code, 0);
    assert.equal(JSON.parse(read(p.repository, '.template.json')).commit, head);
  });

  test('says what to do when the starting point is unknown', () => {
    const p = pair('unknown');
    const head = advance(p.template);
    const fork = join(scratch, 'fork');
    git(scratch, 'clone', '-q', p.template, fork);
    assert.match(status({ ...p, repository: fork }).out, /^FAIL template:status: this is the template itself, or a fork/);

    const shallow = join(scratch, 'shallow');
    git(scratch, 'clone', '-q', '--depth', '1', `file://${p.repository}`, shallow);
    assert.match(status({ ...p, repository: shallow }).out, /git fetch --unshallow/);

    const other = init('other');
    commit(other, 'Initial commit', { 'README.md': 'something else\n', 'package.json': '{}\n' });
    const r = status({ ...p, repository: other });
    assert.equal(r.code, 1);
    assert.match(r.out, new RegExp(`Pass that commit: --start <sha>, .*--record.* The template's last commit before .* is ${head.slice(0, 7)}`));
    assert.equal(status({ ...p, repository: other }, '--start', p.start).code, 0);
    assert.equal(spawnSync(process.execPath, [join(TOOLS, 'template-status.mjs'), '--rot'], { env }).status, 2);
  });
});

describe('the names', () => {
  test('a longer name is not taken for a shorter one inside it, and a missing name stays', () => {
    const rename = renamer(new Map([['ab', 'xy'], ['js-ab', 'js-ab-cd']]));
    assert.equal(rename('js-ab ab Ab'), 'js-ab-cd xy Ab');
  });

  test('package.json is merged entry by entry, and other fields only on request', () => {
    const sides = {
      base: { name: 'tplx', version: '1.0.0', main: 'a.js', files: ['a'], peers: { x: '1', y: '1' }, scripts: { a: 'a', b: 'b', c: 'c' } },
      theirs: { name: 'tplx', version: '2.0.0', main: 'tplx.js', files: ['a', 'b'], peers: { x: '2', y: '2' }, scripts: { a: 'a2', b: 'b2', c: 'c2' }, overrides: { z: '1' } },
      ours: { name: 'acme', version: '0.3.0', main: 'a.js', files: ['a', 'c'], peers: { x: '1', y: '3' }, scripts: { a: 'a', b: 'own' } },
      rename: (text) => text.replaceAll('tplx', 'acme')
    };
    const some = mergeManifest(sides);
    assert.deepEqual(some.merged, { ...sides.ours, scripts: { a: 'a2', b: 'own' } });
    assert.deepEqual([some.taken, some.left, some.yours], [['scripts: a'], ['scripts: c'], ['main', 'files', 'peers', 'overrides']]);
    const all = mergeManifest({ ...sides, all: true });
    assert.deepEqual(all.merged, { ...sides.ours, main: 'acme.js', peers: { x: '2', y: '3' }, scripts: { a: 'a2', b: 'own' }, overrides: { z: '1' } });
    assert.deepEqual(all.conflicts.map(({ label }) => label), ['files', 'peers: y', 'scripts: b']);
    assert.deepEqual(all.yours, []);
  });

  test('the lines decide what a name has become, where the files that set it no longer do', () => {
    const base = tree({
      ...extension(SAMPLE),
      'docs/a.md': lines('see tpl-ext/1.1 in comments', 'import TplExtModule from "bpmn-js-tpl-ext";', 'the service tplExtPanel', 'the plugin bpmnlint-plugin-tplx here', 'bpmnlint-plugin-tplx and more'),
      'docs/b.md': lines('again tpl-ext/1.1 in comments', 'new TplExtModule()', 'again tplExtPanel')
    });
    const ours = tree({
      ...extension(ACME),
      // A second descriptor, listed first, a second provider and a scoped plugin in the same directory.
      '.bpmnlintrc': json({ moddleExtensions: { audit: './extension/model/audit.json', acme: './extension/model/acmeModel.json' } }),
      'extension/model/audit.json': json({ name: 'Audit', prefix: 'audit', uri: 'https://schemas.acme.org/audit/1.0' }),
      'extension/src/AuditPropertiesProvider.js': '',
      'extension/lint/bpmnlint-plugin-acme/package.json': json({ name: '@acme-org/bpmnlint-plugin-acme' }),
      'docs/a.md': lines('see notes/1.1 in comments', 'import AcmeFlowModule from "bpmn-js-acme";', 'the service acmeFlowPanel', 'the plugin @acme-org/bpmnlint-plugin-acme here', '@acme-org/bpmnlint-plugin-acme and more'),
      'docs/b.md': lines('again notes/1.1 in comments', 'new AcmeFlowModule()', 'again acmeFlowPanel', 'an own line')
    });
    const rename = renamer(ownNames({ base, theirs: base, ours }));
    assert.equal(
      rename('tplx Tplx tpl-ext tplExtension TplExt tplExt bpmnlint-plugin-tplx extension/lint/bpmnlint-plugin-tplx/index.js'),
      'acme Acme notes acmeModel AcmeFlow acmeFlow @acme-org/bpmnlint-plugin-acme extension/lint/bpmnlint-plugin-acme/index.js'
    );
    assert.equal(rename('http://example.com/schema/tpl-ext/1.0'), 'https://schemas.acme.org/acme-flow/1.0');
  });
});

describe('the protection of a repository', () => {
  const sha = 'a'.repeat(40);

  test('names what the files lack', () => {
    const gaps = fileGaps(tree({
      '.github/dependabot.yml': 'updates:\n  - package-ecosystem: npm\n',
      '.github/workflows/a.yml': lines(
        'jobs:', '  a:', '    steps:', '      - uses: actions/checkout@v7', '        with:', '          fetch-depth: 0',
        `      - uses: actions/checkout@${sha} # v7.0.1`, '        with:', '          persist-credentials: false',
        '      - uses: ./.github/actions/own'
      )
    }));
    assert.equal(gaps.length, 6, gaps.join('\n'));
    assert.match(gaps[0], /no `SECURITY\.md`/);
    assert.match(gaps[1], /no `package-lock\.json`/);
    assert.match(gaps[2], /no version updates for github-actions/);
    assert.match(gaps[3], /1 action not pinned to a commit \(`actions\/checkout@v7`\)/);
    assert.match(gaps[4], /1 checkout without `persist-credentials: false`/);
    assert.match(gaps[5], /no top-level `permissions:`/);
  });

  test('reads composite actions, other spellings and permissions per job', () => {
    const gaps = fileGaps(tree({
      'SECURITY.md': '', 'package-lock.json': '',
      '.github/dependabot.yml': lines('updates:', '#  - package-ecosystem: npm', '  - package-ecosystem: "github-actions"'),
      '.github/actions/setup/action.yml': lines('runs:', '  steps:', '    - uses: actions/setup-node@v6'),
      '.github/workflows/a.yml': lines(
        'jobs:', '  a:', '    permissions:', '      contents: read', '    steps:', '      - { uses: actions/cache@v5 }',
        '      # - uses: actions/checkout@v1', '  b:', '    permissions: {}', '    uses: ./.github/workflows/b.yml'
      ),
      '.github/workflows/b.yml': lines('jobs:', '  a:', '    permissions: {}', '  b:', '    runs-on: x')
    }));
    assert.equal(gaps.length, 4, gaps.join('\n'));
    assert.match(gaps[0], /no version updates for npm: .* does not list them/);
    assert.match(gaps[1], /setup\/action\.yml`: 1 action not pinned/);
    assert.match(gaps[2], /a\.yml`: 1 action not pinned to a commit \(`actions\/cache@v5`\)/);
    assert.match(gaps[3], /b\.yml`: no top-level/);
  });

  test('names a second workflow that publishes, and what the release workflow would miss after the tag', () => {
    const release = lines(
      'permissions:', '  contents: read', 'jobs:', '  pack:', '    steps:', `      - uses: actions/setup-node@${sha} # v7`, '        with:',
      '          node-version-file: .nvmrc', '      - run: node tools/check-publish.mjs --pack out', '      # - run: node tools/old.mjs',
      '  publish-npm:', '    steps:', '      - run: npm publish out.tgz'
    );
    const own = lines('on:', '  release:', '    types: [published]', 'permissions:', '  contents: read', 'jobs:', '  publish:', '    steps:', '      - run: npm publish --registry=https://npm.pkg.github.com');
    const complete = {
      'SECURITY.md': '', 'package-lock.json': '', '.github/dependabot.yml': lines('updates:', '  - package-ecosystem: npm', '  - package-ecosystem: github-actions'),
      '.github/workflows/release-please.yml': release, '.nvmrc': '24', 'tools/check-publish.mjs': '',
      'package.json': json({ scripts: { 'publish:check': 'node tools/check-publish.mjs' } })
    };
    assert.deepEqual(fileGaps(tree(complete)), []);
    // Nothing asks for these files where the release workflow is another one.
    assert.deepEqual(fileGaps(tree({ ...complete, '.github/workflows/release-please.yml': lines('permissions: {}', 'jobs:', '  release:', '    steps: []'), '.nvmrc': undefined, 'tools/check-publish.mjs': undefined })).length, 0);
    const { '.nvmrc': _, 'tools/check-publish.mjs': __, ...bare } = complete;
    const gaps = fileGaps(tree({
      ...bare, 'package.json': json({ scripts: {} }), '.github/workflows/publish.yml': own,
      '.github/workflows/docs.yml': lines('permissions: {}', 'jobs:', '  a:', '    steps:', '      # npm publish is not run here', '      - run: npm run docs')
    }));
    assert.equal(gaps.length, 4, gaps.join('\n'));
    assert.match(gaps[0], /^`\.github\/workflows\/publish\.yml`: it publishes a package too; only the publish jobs of `\.github\/workflows\/release-please\.yml` may/);
    assert.match(gaps[1], /^no `\.nvmrc`, which .* reads for its Node\.js version: a release would be tagged and then fail/);
    assert.match(gaps[2], /^no `tools\/check-publish\.mjs`, which .* runs/);
    assert.match(gaps[3], /^no script `publish:check` in `package\.json`/);
  });

  test('finds nothing missing in the files of this repository', () => {
    const files = readdirSync(join(ROOT, '.github'), { recursive: true }).map((path) => `.github/${path.replaceAll('\\', '/')}`)
      .filter((path) => /\.ya?ml$/.test(path));
    const present = [...files, 'SECURITY.md', 'package-lock.json', 'package.json', '.nvmrc', 'tools/check-publish.mjs'].filter((path) => existsSync(join(ROOT, path)));
    assert.deepEqual(fileGaps(tree(Object.fromEntries(present.map((path) => [path, read(ROOT, path)])))), []);
  });

  const good = {
    'repos/o/r': {
      default_branch: 'main', private: false, permissions: { admin: true }, allow_squash_merge: true, allow_merge_commit: false, allow_rebase_merge: false,
      squash_merge_commit_title: 'PR_TITLE', security_and_analysis: { secret_scanning: { status: 'enabled' }, secret_scanning_push_protection: { status: 'enabled' } }
    },
    'repos/o/r/vulnerability-alerts': undefined,
    'repos/o/r/automated-security-fixes': { enabled: true },
    'repos/o/r/private-vulnerability-reporting': { enabled: true },
    'repos/o/r/actions/permissions/workflow': { default_workflow_permissions: 'read', can_approve_pull_request_reviews: true },
    'repos/o/r/rules/branches/main': [
      { type: 'pull_request' }, { type: 'non_fast_forward' },
      { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'validate' }] } }
    ]
  };
  const api = (answers) => (path) => (path in answers ? { ok: true, data: answers[path] } : { ok: false, status: 404 });

  test('names the settings that are off, and those it cannot read', () => {
    assert.deepEqual({ ...settingGaps('o/r', api(good)), publishing: [] }, { gaps: [], unknown: [], publishing: [] });

    const { 'repos/o/r/vulnerability-alerts': _, ...off } = good;
    const bare = settingGaps('o/r', api({
      ...off,
      'repos/o/r': { ...good['repos/o/r'], allow_merge_commit: true, squash_merge_commit_title: 'COMMIT_OR_PR_TITLE', security_and_analysis: {} },
      'repos/o/r/private-vulnerability-reporting': { enabled: false },
      'repos/o/r/rules/branches/main': []
    }));
    assert.equal(bare.gaps.length, 9, bare.gaps.join('\n'));
    assert.deepEqual(bare.unknown, []);

    // Without admin rights, a 404 does not mean "off".
    const reader = settingGaps('o/r', api({ 'repos/o/r': { default_branch: 'main', private: false }, 'repos/o/r/rules/branches/main': good['repos/o/r/rules/branches/main'] }));
    assert.deepEqual(reader.gaps, []);
    assert.equal(reader.unknown.length, 9, reader.unknown.join('\n'));
    // Classic protection is there, but only admins can read what it says.
    const classic = settingGaps('o/r', api({
      'repos/o/r': { default_branch: 'main', private: false }, 'repos/o/r/rules/branches/main': [], 'repos/o/r/branches/main': { protected: true }
    }));
    assert.deepEqual(classic.gaps, []);
    assert.ok(classic.unknown.includes('the rules for `main`'));
    assert.equal(settingGaps('o/r', api({})).unknown.length, 1);
  });

  test('reports the publish variables, their environments and the required check', () => {
    const env = (branches, rules = []) => ({
      deployment_branch_policy: branches ? { protected_branches: false, custom_branch_policies: true } : null, protection_rules: rules
    });
    const policies = (...names) => ({ total_count: names.length, branch_policies: names.map((name) => ({ name, type: 'branch' })) });
    const reviewer = [{ type: 'required_reviewers', reviewers: [{ type: 'User', reviewer: { login: 'a' } }] }];
    const staged = {
      ...good,
      'repos/o/r/actions/variables/NPM_PUBLISH': { name: 'NPM_PUBLISH', value: 'stage' },
      'repos/o/r/actions/variables/GITHUB_PACKAGES_PUBLISH': { name: 'GITHUB_PACKAGES_PUBLISH', value: 'true' },
      'repos/o/r/environments/npm': env(true),
      'repos/o/r/environments/npm/deployment-branch-policies': policies('main'),
      'repos/o/r/environments/github-packages': env(true, reviewer),
      'repos/o/r/environments/github-packages/deployment-branch-policies': policies('main')
    };
    assert.deepEqual(settingGaps('o/r', api(staged)), {
      gaps: [], unknown: [],
      publishing: [
        '`NPM_PUBLISH` is `stage`: `.github/workflows/release-please.yml` stages a release on npmjs.com, where it waits until a person approves it',
        '`GITHUB_PACKAGES_PUBLISH` is `true`: `.github/workflows/release-please.yml` publishes a release to GitHub Packages'
      ]
    });
    // Nothing is published: no environment is needed, and none is asked for.
    assert.deepEqual(settingGaps('o/r', api(good)).publishing, [
      '`NPM_PUBLISH` is not set: `.github/workflows/release-please.yml` does not publish to npmjs.com',
      '`GITHUB_PACKAGES_PUBLISH` is not set: `.github/workflows/release-please.yml` does not publish to GitHub Packages'
    ]);

    const gaps = (change) => settingGaps('o/r', api({ ...staged, ...change })).gaps;
    const { 'repos/o/r/environments/npm': _, ...noEnvironment } = staged;
    assert.deepEqual(settingGaps('o/r', api(noEnvironment)).gaps, ['the environment `npm` does not exist: create it and allow only the branch `main` to deploy']);
    assert.deepEqual(gaps({ 'repos/o/r/environments/npm': env(false) }), ['the environment `npm` can be used from every branch: allow only `main`']);
    assert.deepEqual(gaps({ 'repos/o/r/environments/npm': { deployment_branch_policy: { protected_branches: true, custom_branch_policies: false } } }),
      ['the environment `npm` can be used from every protected branch: allow only `main`']);
    assert.deepEqual(gaps({ 'repos/o/r/environments/npm/deployment-branch-policies': policies('main', 'dev') }),
      ['the environment `npm` can be used from `main`, `dev`: allow only `main`']);
    assert.deepEqual(gaps({ 'repos/o/r/environments/npm/deployment-branch-policies': { branch_policies: [{ name: 'main', type: 'tag' }] } }),
      ['the environment `npm` can be used from `tag main`: allow only `main`']);
    assert.deepEqual(gaps({ 'repos/o/r/environments/github-packages': env(true) }),
      ['the environment `github-packages` has no required reviewer: a release goes to GitHub Packages before anybody approved the staged version on npmjs.com']);
    assert.deepEqual(gaps({ 'repos/o/r/environments/github-packages': env(true), 'repos/o/r/actions/variables/NPM_PUBLISH': { value: 'true' } }),
      ['the environment `github-packages` has no required reviewer: a release goes to GitHub Packages without the approval of a person']);
    assert.deepEqual(gaps({ 'repos/o/r/actions/variables/NPM_PUBLISH': { value: 'yes' } }),
      ['the variable `NPM_PUBLISH` is `yes`, which fails the checks: set it to `false` or `true` or `stage`, or delete it']);
    assert.deepEqual(gaps({ 'repos/o/r/actions/variables/GITHUB_PACKAGES_PUBLISH': { value: 'stage' } }).length, 1);
    // An environment that is there is checked, also before its variable is set.
    assert.deepEqual(settingGaps('o/r', api({ ...good, 'repos/o/r/environments/npm': env(false) })).gaps, ['the environment `npm` can be used from every branch: allow only `main`']);

    const rules = (...contexts) => ({
      'repos/o/r/rules/branches/main': [
        { type: 'pull_request' }, { type: 'non_fast_forward' },
        { type: 'required_status_checks', parameters: { required_status_checks: contexts.map((context) => ({ context })) } }
      ]
    });
    assert.deepEqual(gaps(rules('gate (Node 24)', 'lint')),
      ['`main` does not require the check `validate`, the result of the whole gate, but `gate (Node 24)`, `lint`']);
    assert.deepEqual(gaps(rules('validate', 'lint')), []);

    // Without admin rights a variable that cannot be read is unknown, not unset.
    const { permissions, ...repo } = good['repos/o/r'];
    const { 'repos/o/r/actions/variables/NPM_PUBLISH': hidden, ...rest } = staged;
    const reader = settingGaps('o/r', api({ ...rest, 'repos/o/r': repo }));
    assert.ok(reader.unknown.includes('the variable `NPM_PUBLISH`'), reader.unknown.join('\n'));
    assert.deepEqual(reader.publishing, ['`GITHUB_PACKAGES_PUBLISH` is `true`: `.github/workflows/release-please.yml` publishes a release to GitHub Packages']);
    assert.deepEqual(reader.gaps, []);
  });
});

describe('the issue of the weekly workflow', { skip: process.platform === 'win32' && 'the stand-in for gh is a script' }, () => {
  /** Runs template-issue.mjs against a stand-in gh; returns its output and the requests that write. */
  function issue(name, { status: data, issues = [], hasIssues = true }) {
    const dir = join(scratch, `issue-${name}`);
    mkdirSync(dir);
    writeFileSync(join(dir, 'status.json'), JSON.stringify(data));
    writeFileSync(join(dir, 'gh'), `#!${process.execPath}
const { appendFileSync, readFileSync } = require('node:fs');
const args = process.argv.slice(2);
const [method, path] = [args[args.indexOf('--method') + 1], args.find((a) => a.startsWith('repos/'))];
if (method !== 'GET') {
  appendFileSync(${JSON.stringify(join(dir, 'log'))}, JSON.stringify({ method, path, ...JSON.parse(readFileSync(0, 'utf8')) }) + '\\n');
  console.log(JSON.stringify({ number: 12 }));
} else if (path === 'repos/o/r') console.log(JSON.stringify({ has_issues: ${hasIssues} }));
else if (path.startsWith('repos/o/r/issues?') && path.includes('creator=github-actions%5Bbot%5D') && path.includes('state=all')) console.log(${JSON.stringify(issues.map((i) => JSON.stringify(i)).join('\n'))});
else { console.error('unexpected ' + args.join(' ')); process.exit(1); }
`);
    chmodSync(join(dir, 'gh'), 0o755);
    const r = spawnSync(process.execPath, [join(TOOLS, 'template-issue.mjs'), join(dir, 'status.json')], {
      env: { ...env, GITHUB_REPOSITORY: 'o/r', PATH: `${dir}${delimiter}${process.env.PATH}` }, encoding: 'utf8'
    });
    assert.equal(r.status, 0, r.stderr);
    const log = join(dir, 'log');
    return { out: r.stdout, writes: existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [] };
  }
  const behind = { behind: true, state: 'abc123', report: 'The template has changed.' };
  const text = (head) => `<!-- template-status: ${head} -->\nold`;

  test('opens one, and leaves it alone while nothing changes', () => {
    const { writes } = issue('open', { status: behind, issues: [{ number: 3, state: 'open', body: 'another issue of a workflow' }] });
    assert.equal(writes.length, 1);
    assert.deepEqual([writes[0].method, writes[0].path], ['POST', 'repos/o/r/issues']);
    assert.match(writes[0].body, /^<!-- template-status: abc123 -->\nThe template has changed\.\n/);
    // GitHub returns the text with CRLF line endings.
    const same = [{ number: 12, state: 'open', body: writes[0].body.replaceAll('\n', '\r\n') }];
    assert.deepEqual(issue('same', { status: behind, issues: same }).writes, []);
  });
  test('updates the open one', () => {
    const { writes } = issue('update', { status: behind, issues: [{ number: 5, state: 'open', body: text('def456') }] });
    assert.deepEqual(writes.map((w) => [w.method, w.path]), [['PATCH', 'repos/o/r/issues/5']]);
    assert.match(writes[0].body, /template-status: abc123/);
  });
  test('closes it when the repository is up to date', () => {
    const { writes } = issue('close', { status: { ...behind, behind: false }, issues: [{ number: 5, state: 'open', body: text('def456') }] });
    assert.deepEqual(writes.map((w) => [w.path, w.state]), [['repos/o/r/issues/5', 'closed']]);
  });
  test('respects a closed one until the template changes again', () => {
    assert.deepEqual(issue('closed', { status: behind, issues: [{ number: 5, state: 'closed', body: text('abc123') }] }).writes, []);
    assert.equal(issue('changed', { status: behind, issues: [{ number: 5, state: 'closed', body: text('def456') }] }).writes[0].method, 'POST');
  });
  test('cuts a text GitHub would reject, and does nothing without issues', () => {
    assert.ok(issue('long', { status: { ...behind, report: 'x'.repeat(70000) } }).writes[0].body.length < 65536);
    assert.deepEqual(issue('none', { status: behind, hasIssues: false }).writes, []);
  });
});
