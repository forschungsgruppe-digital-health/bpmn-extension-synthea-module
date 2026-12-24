// Tests for the publish check (tools/check-publish.mjs, tools/lib/publish.mjs).
//
// The check decides, before Release Please tags a release, whether the
// release can reach the registries that the repository variables turn on, and
// the release workflow's pack job publishes exactly the tarballs it writes.
// So it must
//   - read the two variables strictly (a typo is an error, not "off");
//   - give a stable version the dist-tag "latest" and a prerelease its own
//     tag, never "latest", and refuse a version npm cannot tag;
//   - send the main package to GitHub Packages only in the owner's scope,
//     and a lint plugin without the scope to npmjs.com only, or fail when it
//     would reach no registry;
//   - fail on a repository.url of another repository, on npmjs.com in a
//     private repository, on the template's placeholders and on a script
//     npm would run at pack time (the release packs with --ignore-scripts);
//   - with --pack, write one tarball per package and a plan that names them;
//   - with --release-tag, fail unless the tag is the one of the version it packs.
//
// The command-line cases run in copies of the package files, with names of
// their own set explicitly (as tools/test/check-package-conventions.test.mjs
// does). As in this repository, the lint plugin of a copy is private: a
// release is the main package alone.
//
// Run: npm run test:tools
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { distTag, normalizeRepositoryUrl, publishPlan, readSettings, tagFitsVersion } from '../lib/publish.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(ROOT, 'tools', 'check-publish.mjs');
const rootPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const PLUGIN = rootPkg.workspaces.find((w) => w.startsWith('extension/lint/'));
const DESCRIPTOR = rootPkg.exports['./model'].replace(/^\.\//, '');

// The template's placeholders. This file is renamed with the rest of the
// repository (docs/using-the-template.md), so they are spelled in
// parts the rename does not match: the case below must keep testing the names
// the template ships, also in a repository created from it.
const PLACEHOLDER = {
  main: ['bpmn-js-my', 'extension'].join('-'),
  plugin: ['bpmnlint-plugin-my', 'ext'].join(''),
  name: ['My', 'Extension'].join(''),
  prefix: ['my', 'ext'].join(''),
  uri: ['http://example.com/schema/my', 'extension/1.0'].join('-')
};

describe('readSettings', () => {
  test('unset and "false" are off, "true" and "stage" are on', () => {
    assert.deepEqual(readSettings({}), { npm: 'off', githubPackages: false, errors: [] });
    assert.deepEqual(readSettings({ npm: 'false', githubPackages: 'false' }),
      { npm: 'off', githubPackages: false, errors: [] });
    assert.deepEqual(readSettings({ npm: 'true', githubPackages: 'true' }),
      { npm: 'publish', githubPackages: true, errors: [] });
  });

  test('any other value is an error, not "off"', () => {
    // Compared as they are, like the release workflow's `if:`: " true" would
    // pass here as "true" and be "off" there. Object keys are no values.
    for (const value of ['yes', 'TRUE', '1', 'Stage', 'publish', ' true', 'stage ', 'constructor', '__proto__',
      'toString', 'hasOwnProperty']) {
      const s = readSettings({ npm: value, githubPackages: value });
      assert.equal(s.errors.length, 2, value);
      assert.match(s.errors[0], /^NPM_PUBLISH is ".*", but it must be "true" .* "stage"/);
      assert.match(s.errors[1], /^GH_PACKAGES_PUBLISH is ".*", but it must be "true"/);
    }
  });
});

describe('distTag', () => {
  test('a stable version gets "latest", a prerelease its first word', () => {
    assert.deepEqual(distTag('1.2.3'), { tag: 'latest' });
    assert.deepEqual(distTag('0.1.0'), { tag: 'latest' });
    assert.deepEqual(distTag('1.0.0-rc.1'), { tag: 'rc' });
    assert.deepEqual(distTag('2.0.0-beta.10'), { tag: 'beta' });
    assert.deepEqual(distTag('2.0.0-release-candidate.1'), { tag: 'release-candidate' });
  });

  test('a version npm cannot tag fails', () => {
    for (const version of ['1.0', 'v1.0.0', '01.0.0', '1.0.0-', '', undefined]) {
      assert.match(distTag(version).error, /is not a SemVer 2\.0\.0 version/, String(version));
    }
    assert.match(distTag('1.0.0+build.1').error, /build metadata \("\+build\.1"\); npm drops it/);
    assert.match(distTag('1.0.0-rc.1+sha.abc').error, /build metadata/);
    // A tag npm would read as a version or range, or one that means "latest".
    for (const version of ['1.0.0-0', '1.0.0-1.rc', '1.0.0-rc1', '1.0.0-x.1', '1.0.0-latest.1']) {
      assert.match(distTag(version).error, /cannot be its dist-tag/, version);
    }
  });
});

test('tagFitsVersion takes v<version> and <component>-v<version>, nothing else', () => {
  for (const tag of ['v1.2.3', 'bpmn-js-acme-v1.2.3', '@acme-org/bpmn-js-acme-flow-v1.2.3']) {
    assert.equal(tagFitsVersion(tag, '1.2.3'), true, tag);
  }
  assert.equal(tagFitsVersion('v1.0.0-rc.1', '1.0.0-rc.1'), true);
  for (const tag of ['', '1.2.3', 'v1.2.4', 'v1.2.30', 'v11.2.3', 'bpmn-js-acme-v11.2.3', 'xv1.2.3', 'v1.2.3-rc.1',
    'bpmn-js-acme-v1.3.0', 'V1.2.3', ' v1.2.3', undefined]) {
    assert.equal(tagFitsVersion(tag, '1.2.3'), false, String(tag));
  }
  assert.equal(tagFitsVersion('v', ''), false);
  assert.equal(tagFitsVersion('vundefined', undefined), false);
});

test('normalizeRepositoryUrl drops git+ and .git, keeps the case', () => {
  assert.equal(normalizeRepositoryUrl('git+https://github.com/Acme/Repo.git'), 'https://github.com/Acme/Repo');
  assert.equal(normalizeRepositoryUrl('https://github.com/acme/repo/'), 'https://github.com/acme/repo');
  assert.equal(normalizeRepositoryUrl('git+https://github.com/acme/repo.git/'), 'https://github.com/acme/repo');
});

describe('publishPlan', () => {
  const url = (repo) => ({ type: 'git', url: `git+https://github.com/${repo}.git` });
  const packages = ({ main = '@acme-org/bpmn-js-acme', plugin = 'bpmnlint-plugin-acme', version = '1.2.3',
    pluginVersion = version, repo = 'acme-org/bpmn-js-acme' } = {}) => [
    { label: 'package.json', dir: '.', manifest: { name: main, version, repository: url(repo) } },
    { label: `${PLUGIN}/package.json`, dir: PLUGIN,
      manifest: { name: plugin, version: pluginVersion, repository: { ...url(repo), directory: PLUGIN } } }
  ];
  const plan = (settings, options = {}) => publishPlan({
    packages: packages(options),
    settings: readSettings(settings),
    repository: options.repository ?? 'acme-org/bpmn-js-acme',
    isPrivate: options.isPrivate
  });
  const where = (p) => Object.fromEntries(p.packages.map((x) => [x.name, x.registries]));

  test('publishing off decides nothing', () => {
    assert.deepEqual(plan({}), { errors: [], notices: [], packages: [] });
  });

  test('both registries: the scoped main package goes to both, an unscoped plugin to npmjs.com only', () => {
    const p = plan({ npm: 'stage', githubPackages: 'true' });
    assert.deepEqual(p.errors, []);
    assert.equal(p.tag, 'latest');
    assert.equal(p.scope, '@acme-org/');
    assert.deepEqual(where(p), {
      '@acme-org/bpmn-js-acme': ['npm', 'github-packages'],
      'bpmnlint-plugin-acme': ['npm']
    });
    assert.match(p.notices.join('\n'), /"bpmnlint-plugin-acme" is not in the scope @acme-org\/, so it goes to npmjs\.com only/);
    assert.match(p.notices.join('\n'), /GitHub Packages does not wait for the approval on npmjs\.com/);
    assert.doesNotMatch(plan({ npm: 'true', githubPackages: 'true' }).notices.join('\n'), /does not wait/);
  });

  test('a plugin in the owner scope goes to GitHub Packages too; the scope is the owner in lowercase', () => {
    const p = plan({ npm: 'true', githubPackages: 'true' },
      { repository: 'Acme-Org/bpmn-js-acme', repo: 'Acme-Org/bpmn-js-acme', plugin: '@acme-org/bpmnlint-plugin-acme' });
    assert.deepEqual(p.errors, []);
    assert.deepEqual(where(p), {
      '@acme-org/bpmn-js-acme': ['npm', 'github-packages'],
      '@acme-org/bpmnlint-plugin-acme': ['npm', 'github-packages']
    });
  });

  test('GitHub Packages refuses a main package outside the owner scope', () => {
    for (const main of ['bpmn-js-acme', '@other/bpmn-js-acme']) {
      const p = plan({ githubPackages: 'true' }, { main, plugin: '@acme-org/bpmnlint-plugin-acme' });
      assert.equal(p.errors.length, 1, p.errors.join('\n'));
      assert.match(p.errors[0], /^package\.json: GitHub Packages accepts only packages in the scope of the repository owner, .*name it @acme-org\/bpmn-js-acme /);
    }
  });

  test('an unscoped plugin with only GitHub Packages on would reach no registry', () => {
    const p = plan({ githubPackages: 'true' });
    assert.equal(p.errors.length, 1);
    assert.match(p.errors[0], /"bpmnlint-plugin-acme" is not in the scope @acme-org\/, so GitHub Packages refuses it, and npmjs\.com is off: it would reach no registry/);
  });

  test('npmjs.com alone takes unscoped names', () => {
    const p = plan({ npm: 'true' }, { main: 'bpmn-js-acme' });
    assert.deepEqual(p.errors, []);
    assert.deepEqual(where(p), { 'bpmn-js-acme': ['npm'], 'bpmnlint-plugin-acme': ['npm'] });
  });

  test('a prerelease gets its own tag', () => {
    assert.equal(plan({ npm: 'stage' }, { version: '1.0.0-rc.2' }).tag, 'rc');
  });

  test('another repository, a private one, mixed versions and capital letters fail', () => {
    const p = plan({ npm: 'true', githubPackages: 'true' },
      { repository: 'acme-org/other', isPrivate: true, pluginVersion: '1.2.2', plugin: 'bpmnlint-plugin-Acme' });
    const all = p.errors.join('\n');
    assert.match(all, /acme-org\/other is private, and npm provenance accepts only a public source repository/);
    assert.match(all, /package\.json: repository\.url is "git\+https:\/\/github\.com\/acme-org\/bpmn-js-acme\.git", but .* git\+https:\/\/github\.com\/acme-org\/other\.git/);
    assert.match(all, /version 1\.2\.2 differs from 1\.2\.3 of package\.json/);
    assert.match(all, /name "bpmnlint-plugin-Acme" has capital letters/);
  });

  test('a private repository may publish to GitHub Packages alone', () => {
    const p = plan({ githubPackages: 'true' }, { isPrivate: true, plugin: '@acme-org/bpmnlint-plugin-acme' });
    assert.deepEqual(p.errors, []);
    // Without a repository name the message still reads.
    const q = publishPlan({ packages: packages(), settings: readSettings({ npm: 'true' }), isPrivate: true });
    assert.match(q.errors.join('\n'), /^the repository is private, and npm provenance accepts only a public source/m);
  });

  test('a package marked "private" fails: no registry accepts it', () => {
    const pkgs = packages();
    pkgs[0].manifest.private = true;
    const p = publishPlan({ packages: pkgs, settings: readSettings({ npm: 'true' }), repository: 'acme-org/bpmn-js-acme' });
    assert.equal(p.errors.length, 1, p.errors.join('\n'));
    assert.match(p.errors[0], /^package\.json: "private": true, so neither registry accepts it/);
  });

  test('without a repository, its checks are skipped and named', () => {
    const p = publishPlan({ packages: packages(), settings: readSettings({ githubPackages: 'true', npm: 'true' }) });
    assert.deepEqual(p.errors, []);
    assert.match(p.notices.join('\n'), /no repository given .* not checked/);
  });

  test('a script npm would run at pack or publish time fails, prepare included', () => {
    const pkgs = packages();
    pkgs[0].manifest.scripts = { prepack: 'vite build', prepublishOnly: 'vite build', test: 'node --test' };
    pkgs[1].manifest.scripts = { prepare: 'husky' };
    const p = publishPlan({ packages: pkgs, settings: readSettings({ npm: 'true' }), repository: 'acme-org/bpmn-js-acme' });
    assert.equal(p.errors.length, 2, p.errors.join('\n'));
    assert.match(p.errors[0], /^package\.json: script "prepack", "prepublishOnly" would not run: the release packs with --ignore-scripts/);
    assert.ok(p.errors[1].startsWith(`${PLUGIN}/package.json: script "prepare" would not run`), p.errors[1]);
  });

  test('publishConfig fails, except "access": "public": it would override the publish jobs', () => {
    const pkgs = packages();
    pkgs[0].manifest.publishConfig = { registry: 'https://npm.pkg.github.com', access: 'public', tag: 'next' };
    pkgs[1].manifest.publishConfig = { '@acme-org:registry': 'https://npm.pkg.github.com', provenance: true };
    const p = publishPlan({ packages: pkgs, settings: readSettings({ npm: 'true' }), repository: 'acme-org/bpmn-js-acme' });
    assert.equal(p.errors.length, 2, p.errors.join('\n'));
    assert.match(p.errors[0], /^package\.json: publishConfig sets "registry", "tag", which would override/);
    assert.match(p.errors[1], /publishConfig sets "@acme-org:registry", "provenance"/);
    pkgs[0].manifest.publishConfig = { access: 'public' };
    pkgs[1].manifest.publishConfig = { access: 'restricted' };
    const q = publishPlan({ packages: pkgs, settings: readSettings({ npm: 'true' }), repository: 'acme-org/bpmn-js-acme' });
    assert.equal(q.errors.length, 1, q.errors.join('\n'));
    assert.match(q.errors[0], /publishConfig sets "access"/);
  });

  test('a repository on another host than github.com fails', () => {
    for (const serverUrl of ['https://ghes.example.org', 'https://acme.ghe.com']) {
      const p = publishPlan({ packages: packages(), settings: readSettings({ githubPackages: 'true' }),
        repository: 'acme-org/bpmn-js-acme', serverUrl });
      assert.match(p.errors.join('\n'), /publishes from https:\/\/github\.com only/, serverUrl);
    }
    const ok = publishPlan({ packages: packages(), settings: readSettings({ npm: 'true' }),
      repository: 'acme-org/bpmn-js-acme', serverUrl: 'https://github.com/' });
    assert.deepEqual(ok.errors, []);
  });

  test('a bad version stops the plan', () => {
    const p = plan({ npm: 'true' }, { version: '1.0.0+build.7' });
    assert.match(p.errors.join('\n'), /^package\.json: version "1\.0\.0\+build\.7" has build metadata/m);
  });
});

describe('check-publish.mjs', () => {
  let scratch;
  let count = 0;
  // The variables the CI runners set must not leak into the cases.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    !['NPM_PUBLISH', 'GH_PACKAGES_PUBLISH', 'GITHUB_REPOSITORY', 'REPO_PRIVATE', 'GITHUB_ACTIONS',
      'GITHUB_SERVER_URL'].includes(k)));
  const run = (args, cwd = ROOT) => {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd, env, encoding: 'utf8' });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const readJson = (dir, file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const editJson = (dir, file, change) => {
    const value = readJson(dir, file);
    change(value);
    writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
  };
  const REPO = 'acme-org/bpmn-js-acme-flow';

  // The package files with names of their own: a scoped main package and a
  // private, unscoped plugin, version 1.2.3 in both.
  function copy({ placeholders = false } = {}) {
    const dir = join(scratch, `repo-${++count}`);
    mkdirSync(dir);
    for (const file of ['package.json', 'LICENSE']) cpSync(join(ROOT, file), join(dir, file));
    const skip = (src) => relative(ROOT, src).split(sep).some((p) => p === 'node_modules' || p === 'test');
    cpSync(join(ROOT, 'extension'), join(dir, 'extension'), { recursive: true, filter: (src) => !skip(src) });
    mkdirSync(join(dir, 'demo'));
    cpSync(join(ROOT, 'demo', 'package.json'), join(dir, 'demo', 'package.json'));
    const repository = { type: 'git', url: `git+https://github.com/${REPO}.git` };
    editJson(dir, 'package.json', (pkg) => {
      pkg.name = placeholders ? PLACEHOLDER.main : '@acme-org/bpmn-js-acme-flow';
      pkg.version = '1.2.3';
      pkg.description = 'Acme flow annotations for bpmn-js.';
      pkg.author = 'Acme Inc.';
      pkg.homepage = `https://github.com/${REPO}#readme`;
      pkg.bugs = { url: `https://github.com/${REPO}/issues` };
      pkg.repository = repository;
    });
    editJson(dir, `${PLUGIN}/package.json`, (pkg) => {
      pkg.name = placeholders ? PLACEHOLDER.plugin : 'bpmnlint-plugin-acmeflow';
      pkg.version = '1.2.3';
    });
    editJson(dir, DESCRIPTOR, (d) => {
      d.name = placeholders ? PLACEHOLDER.name : 'AcmeFlow';
      d.prefix = placeholders ? PLACEHOLDER.prefix : 'acme';
      d.uri = placeholders ? PLACEHOLDER.uri : 'https://schemas.acme.org/flow/1.0';
    });
    const license = readFileSync(join(dir, 'LICENSE'), 'utf8');
    writeFileSync(join(dir, 'LICENSE'), license.replace(/^Copyright .*$/m, 'Copyright (c) 2026 Acme Inc.'));
    writeFileSync(join(dir, 'README.md'), '# Acme flow\n');
    return dir;
  }

  before(() => {
    scratch = mkdtempSync(join(tmpdir(), 'check-publish-'));
  });
  after(() => {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  test('passes and checks nothing while publishing is off', () => {
    const r = run([]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}publish: publishing is off/m);
    const off = run(['--npm', 'false', '--github-packages', 'false']);
    assert.equal(off.code, 0, off.out);
  });

  test('fails on an unknown value before it checks anything else', () => {
    const r = run(['--npm', 'yes']);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL publish: NPM_PUBLISH is "yes"/m);
    assert.doesNotMatch(r.out, /package conventions/);
  });

  test('fails on the template placeholders', () => {
    const r = run(['--npm', 'true', '--repository', REPO], copy({ placeholders: true }));
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes(`name "${PLACEHOLDER.main}" is the template's placeholder`), r.out);
    assert.ok(r.out.includes(`"prefix" "${PLACEHOLDER.prefix}" is the template's placeholder`), r.out);
    assert.match(r.out, /^FAIL publish: `check-package-conventions\.mjs --publish` failed/m);
  });

  test('--pack writes the tarball of the package and the plan the publish jobs read', () => {
    const dir = copy();
    const out = join(scratch, 'packages');
    const output = join(scratch, 'github-output');
    writeFileSync(output, 'earlier=1\n');
    const r = spawnSync(process.execPath,
      [cli, '--npm', 'stage', '--github-packages', 'true', '--repository', REPO, '--pack', out],
      { cwd: dir, env: { ...env, GITHUB_OUTPUT: output }, encoding: 'utf8' });
    r.code = r.status;
    r.out = `${r.stdout}${r.stderr}`;
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}publish: release 1\.2\.3 with the dist-tag "latest"; npmjs\.com: stage .*; GitHub Packages: publish \(scope @acme-org\)$/m);
    assert.match(r.out, /^ {5}@acme-org\/bpmn-js-acme-flow@1\.2\.3 -> npmjs\.com and GitHub Packages$/m);
    assert.match(r.out, new RegExp(`^note publish: ${PLUGIN}/package\\.json: bpmnlint-plugin-acmeflow is private, so it is not published$`, 'm'));

    const plan = JSON.parse(readFileSync(join(out, 'publish-plan.json'), 'utf8'));
    assert.equal(plan.tag, 'latest');
    assert.equal(plan.npm, 'stage');
    assert.equal(plan.githubPackages, true);
    assert.deepEqual(plan.packages.map((p) => [p.name, p.version, p.registries]), [
      ['@acme-org/bpmn-js-acme-flow', '1.2.3', ['npm', 'github-packages']]
    ]);
    for (const p of plan.packages) {
      const file = join(out, p.file);
      assert.ok(existsSync(file), `${p.file} is missing`);
      const digest = `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`;
      assert.equal(p.integrity, digest, `${p.file}: the plan's integrity is not the file's`);
    }
    // The step output the jobs after pack check the plan against.
    const planSha = createHash('sha256').update(readFileSync(join(out, 'publish-plan.json'))).digest('hex');
    assert.equal(readFileSync(output, 'utf8'), `earlier=1\nplan-sha256=${planSha}\n`);

    // Never on top of an earlier pack: the publish jobs take every file there.
    const again = run(['--npm', 'true', '--repository', REPO, '--pack', out], dir);
    assert.equal(again.code, 1, again.out);
    assert.match(again.out, /is not empty \(.*\.tgz.*\); pack into an empty directory/);
  });

  // A private root whose released package is the workspace extension/, with a
  // lint plugin that stays private.
  function workspaceCopy() {
    const dir = copy();
    const { workspaces, scripts, devDependencies, ...main } = readJson(dir, 'package.json');
    const inPackage = (target) => target.replace(/^\.\/extension\//, './');
    writeFileSync(join(dir, 'extension/package.json'), `${JSON.stringify({
      ...main,
      name: '@acme-org/flow-annotations',
      main: inPackage(main.main),
      exports: Object.fromEntries(Object.entries(main.exports).map(([key, target]) => [key, inPackage(target)])),
      bin: Object.fromEntries(Object.entries(main.bin ?? {}).map(([key, target]) => [key, inPackage(target)])),
      files: ['src', 'model', 'lint/lint-config.js'],
      repository: { ...main.repository, directory: 'extension' }
    }, null, 2)}\n`);
    writeFileSync(join(dir, 'package.json'), `${JSON.stringify({ name: 'acme-workspace', private: true, workspaces: ['extension', ...workspaces] }, null, 2)}\n`);
    cpSync(join(dir, 'LICENSE'), join(dir, 'extension/LICENSE'));
    writeFileSync(join(dir, 'extension/README.md'), '# Acme flow\n');
    writeFileSync(join(dir, 'release-please-config.json'), `${JSON.stringify({ packages: { extension: { 'release-type': 'node' } } })}\n`);
    editJson(dir, `${PLUGIN}/package.json`, (pkg) => { pkg.version = '0.0.0'; });
    return dir;
  }

  test('releases the workspace release-please-config.json names, and leaves a private lint plugin out', () => {
    const dir = workspaceCopy();
    const out = join(scratch, 'workspace-packages');
    const r = run(['--npm', 'stage', '--github-packages', 'true', '--repository', REPO, '--private', 'false', '--pack', out], dir);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}publish: release 1\.2\.3 with the dist-tag "latest"/m);
    assert.match(r.out, /^ {5}@acme-org\/flow-annotations@1\.2\.3 -> npmjs\.com and GitHub Packages$/m);
    assert.match(r.out, new RegExp(`^note publish: ${PLUGIN}/package\\.json: bpmnlint-plugin-acmeflow is private, so it is not published$`, 'm'));
    assert.match(r.out, /^package conventions OK: extension\/package\.json \(@acme-org\/flow-annotations\)$/m);
    const plan = readJson(out, 'publish-plan.json');
    assert.equal(plan.version, '1.2.3');
    assert.deepEqual(plan.packages.map((p) => [p.name, p.version, p.file, p.registries]), [
      ['@acme-org/flow-annotations', '1.2.3', 'acme-org-flow-annotations-1.2.3.tgz', ['npm', 'github-packages']]
    ]);
    assert.ok(existsSync(join(out, 'acme-org-flow-annotations-1.2.3.tgz')));

    // The checks read the workspace's manifest, not the private root's.
    editJson(dir, 'extension/package.json', (pkg) => {
      pkg.repository.url = 'git+https://github.com/someone/else.git';
      pkg.scripts = { prepack: 'node build.js' };
    });
    const bad = run(['--npm', 'true', '--repository', REPO], dir);
    assert.equal(bad.code, 1, bad.out);
    assert.match(bad.out, /^FAIL publish: extension\/package\.json: repository\.url is "git\+https:\/\/github\.com\/someone\/else\.git"/m);
    assert.match(bad.out, /^FAIL publish: extension\/package\.json: script "prepack" would not run/m);

    writeFileSync(join(dir, 'release-please-config.json'), JSON.stringify({ packages: { '.': {}, extension: {} } }));
    const two = run(['--npm', 'true', '--repository', REPO], dir);
    assert.equal(two.code, 1, two.out);
    assert.match(two.out, /^FAIL publish: release-please-config\.json must have exactly one entry under "packages"/m);
  });

  test('a visibility other than true or false fails; an unknown one is named', () => {
    const dir = copy();
    const bad = run(['--npm', 'true', '--repository', REPO, '--private', 'yes'], dir);
    assert.equal(bad.code, 1, bad.out);
    assert.match(bad.out, /^FAIL publish: --private \(REPO_PRIVATE\) is "yes"/m);
    const unknown = run(['--npm', 'true', '--repository', REPO], dir);
    assert.equal(unknown.code, 0, unknown.out);
    assert.match(unknown.out, /^note publish: the visibility of the repository is not known/m);
    const known = run(['--npm', 'true', '--repository', REPO, '--private', 'false'], dir);
    assert.equal(known.code, 0, known.out);
    assert.doesNotMatch(known.out, /visibility/);
  });

  test('an empty --pack, --root or --repository is a usage error', () => {
    for (const args of [['--pack='], ['--root='], ['--repository='], ['--repository', ' '], ['--pack', '  ']]) {
      const r = run(['--npm', 'true', ...args]);
      assert.equal(r.code, 2, `${args.join(' ')}: ${r.out}`);
    }
  });

  test('--pack into a path that is a file fails with a message', () => {
    const dir = copy();
    const file = join(scratch, 'a-file');
    writeFileSync(file, '');
    const r = run(['--npm', 'true', '--repository', REPO, '--private', 'false', '--pack', file], dir);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL publish: cannot pack into .*a-file: /m);
    assert.doesNotMatch(r.out, /at .*node:fs/, 'a stack trace');
  });

  test('workflow commands carry the message with %, CR and LF escaped', () => {
    const r = spawnSync(process.execPath, [cli, '--npm', '100%\r\nx'], {
      cwd: ROOT, env: { ...env, GITHUB_ACTIONS: 'true' }, encoding: 'utf8'
    });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^::error title=Publish check::NPM_PUBLISH is "100%25%0D%0Ax", but/m);
  });

  test('--release-tag fails unless the tag is the one of the version, and then packs nothing', () => {
    const dir = copy();
    const base = ['--npm', 'true', '--repository', REPO, '--private', 'false'];
    // A re-run of an older run that tagged a newer release, and a release
    // without a tag.
    for (const [tag, message] of [
      ['bpmn-js-acme-flow-v1.3.0', /^FAIL publish: the release has the tag bpmn-js-acme-flow-v1\.3\.0, but package\.json has the version 1\.2\.3: the tag must be v1\.2\.3 or end with -v1\.2\.3\. Nothing was packed or published\. See docs\/releasing\.md#when-a-release-run-fails\.$/m],
      ['v1.2.30', /^FAIL publish: the release has the tag v1\.2\.30, but/m],
      ['1.2.3', /^FAIL publish: the release has the tag 1\.2\.3, but/m],
      ['', /^FAIL publish: no release tag was given \(--release-tag is empty\)/m]
    ]) {
      const out = join(scratch, `tag-${++count}`);
      const r = run([...base, '--pack', out, '--release-tag', tag], dir);
      assert.equal(r.code, 1, `${tag}: ${r.out}`);
      assert.match(r.out, message);
      assert.equal(existsSync(out), false, `${tag}: something was packed`);
    }
    // Without --pack it is checked as well.
    assert.equal(run([...base, '--release-tag', 'v9.9.9'], dir).code, 1);
    assert.equal(run([...base, '--release-tag=v1.2.3'], dir).code, 0);
    assert.equal(run([...base, '--release-tag'], dir).code, 2);

    for (const tag of ['v1.2.3', 'bpmn-js-acme-flow-v1.2.3']) {
      const out = join(scratch, `tag-${++count}`);
      const r = run([...base, '--pack', out, '--release-tag', tag], dir);
      assert.equal(r.code, 0, `${tag}: ${r.out}`);
      assert.doesNotMatch(r.out, /release has the tag/);
      assert.ok(existsSync(join(out, 'publish-plan.json')), `${tag}: no plan`);
    }
  });

  test('--pack with publishing off fails', () => {
    const r = run(['--pack', join(scratch, 'nothing')]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL publish: --pack, but publishing is off/m);
  });
});
