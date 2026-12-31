// Smoke test for tools/check-versions.mjs.
//
// The check must fail whenever one of the files that carry the release version
// disagrees with .release-please-manifest.json, including the case the XSD
// drift guard cannot see (a missed descriptor updater leaves the descriptor and
// the XSD in step with each other, but behind the package) and the one npm does
// not report (a lockfile whose lint-plugin workspace entry kept the old
// version). It must not pass vacuously when a file, a version field or the
// XSD's version line is missing, and it must never write.
//
// It reads the files to compare from the extra-files in
// release-please-config.json, so it must also fail when an extra-files path
// does not exist (a file renamed or moved, the entry left behind: Release
// Please only logs that and carries on) and when a registered descriptor, its
// XSD or a published lint plugin is not in extra-files, even while every
// version still agrees. A complete rename must pass.
//
// It reads the last two entries of CHANGELOG.md too: after a release candidate,
// it must fail on a version that nobody asked for.
//
// Run: npm run test:tools
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDescriptors } from '../lib/config.mjs';
import { afterCandidate } from '../lib/versions.mjs';
import { generateXsd } from '../moddle-to-xsd.mjs';
import { noXmllint } from './xmllint.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(repoRoot, 'tools', 'check-versions.mjs');
const xsdCli = join(repoRoot, 'tools', 'moddle-to-xsd.mjs');
// This repository's descriptor, wherever .bpmnlintrc registers it.
const { descriptor } = loadDescriptors().find((e) => e.own);

// The scratch trees' own layout (the template's names).
const PLUGIN_DIR = 'extension/lint/bpmnlint-plugin-synthea';
const PLUGIN = `${PLUGIN_DIR}/package.json`;
const LOCKFILE = 'package-lock.json';
const DESCRIPTOR = 'extension/model/synthea.json';
const XSD = 'extension/model/synthea.xsd';

const jsonFile = (path) => ({ type: 'json', path, jsonpath: '$.version' });
const lockEntry = (pluginDir = PLUGIN_DIR) => ({ type: 'json', path: LOCKFILE, jsonpath: `$.packages['${pluginDir}'].version` });
// The extra-files of the template's release-please-config.json, in its order.
const extraFilesFor = ({ pluginDir = PLUGIN_DIR, descriptor: d = DESCRIPTOR } = {}) => [
  jsonFile(`${pluginDir}/package.json`),
  lockEntry(pluginDir),
  jsonFile(d),
  d.replace(/\.json$/, '.xsd')
];

let scratch;

// Writes a repository-shaped tree with one version per file. A version of
// undefined leaves the field out (for the XSD: the generator emits no version
// line); a file mapped to null is not written at all.
//
// `layout` renames the parts: `descriptor` (its path; the XSD sits next to it)
// with `prefix`, `pluginDir`, and `extraFiles` (default: the files the layout
// names) and `moddleExtensions` (default: the descriptor under its prefix).
// The lockfile (lock, lockRoot, lockPlugin) follows the layout as npm writes it.
function tree(name, v, layout = {}) {
  const {
    descriptor: descriptorPath = DESCRIPTOR,
    prefix = descriptor.prefix,
    pluginDir = PLUGIN_DIR,
    extraFiles = extraFilesFor({ pluginDir, descriptor: descriptorPath }),
    moddleExtensions = { [prefix]: `./${descriptorPath}` }
  } = layout;
  const ownDescriptor =
    prefix === descriptor.prefix ? descriptor : { ...descriptor, prefix, uri: `http://example.com/schema/${prefix}/1.0` };
  const dir = join(scratch, name);
  const write = (file, content) => {
    if (content === null) return;
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  };
  const json = (data) => `${JSON.stringify(data, null, 2)}\n`;
  write('.release-please-manifest.json', v.manifest === null ? null : json({ '.': v.manifest }));
  write('release-please-config.json', json({ 'release-type': 'node', packages: { '.': { 'extra-files': extraFiles } } }));
  write('.bpmnlintrc', json({ extends: ['bpmnlint:recommended'], moddleExtensions }));
  write('package.json', v.root === null ? null : json({ name: 'bpmn-js-synthea-extension', version: v.root, workspaces: [pluginDir] }));
  write(`${pluginDir}/package.json`, v.plugin === null ? null : json({ name: `bpmnlint-plugin-${prefix}`, version: v.plugin }));
  write(descriptorPath, v.descriptor === null ? null : json({ ...ownDescriptor, version: v.descriptor }));
  write(
    descriptorPath.replace(/\.json$/, '.xsd'),
    v.xsd === null ? null : generateXsd({ ...ownDescriptor, version: v.xsd }).xsd
  );
  // A lockfile v3 of the workspace, as npm writes it: the root version, the
  // root package and the lint plugin's workspace entry (lockRoot, lockPlugin),
  // and the link npm installs for the workspace.
  write(
    LOCKFILE,
    v.lock === null
      ? null
      : json({
          name: 'bpmn-js-synthea-extension',
          version: v.lock,
          lockfileVersion: 3,
          requires: true,
          packages: {
            '': { name: 'bpmn-js-synthea-extension', version: v.lockRoot, workspaces: [pluginDir] },
            [pluginDir]: { name: `bpmnlint-plugin-${prefix}`, version: v.lockPlugin },
            [`node_modules/bpmnlint-plugin-${prefix}`]: { resolved: pluginDir, link: true }
          }
        })
  );
  return dir;
}

const all = (version) => ({
  manifest: version,
  root: version,
  plugin: version,
  descriptor: version,
  xsd: version,
  lock: version,
  lockRoot: version,
  lockPlugin: version
});

function run(args) {
  // Node 22.12 warns about fs.globSync, with a process id that differs each time.
  const env = { ...process.env, NODE_NO_WARNINGS: '1' };
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: scratch, env, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

// A CHANGELOG.md as Release Please writes it, from [version, ...lines] with the
// newest entry first. The first release has no link: there is nothing to compare.
const changelog = (...entries) => ['# Changelog', ...entries.map(([version, ...lines], i) => {
  const before = entries[i + 1]?.[0];
  const title = before ? `[${version}](https://github.com/acme-org/bpmn-js-acme/compare/v${before}...v${version})` : version;
  return `## ${title} (2026-12-22)\n\n\n### Bug Fixes\n\n* a fix (abc1234)\n\n\n### Miscellaneous\n\n${lines.join('\n')}`;
})].join('\n\n') + '\n';

const differs = (file) => new RegExp(`^ +\\S+ +${file.replace(/[.]/g, '\\.')}\\S* .*<- differs$`, 'm');

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'check-versions-'));
});

after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

test('passes when all eight places carry the same version', () => {
  const r = run(['--root', tree('same', all('0.2.0'))]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK {3}versions: 0\.2\.0 in all 8 places /m);
  assert.match(r.out, /synthea\.xsd:\d+ \(x-release-please-version\)/);
  assert.match(r.out, /^ +package-lock\.json "version"$/m);
  assert.match(r.out, /^ +package-lock\.json packages\[""\]\.version$/m);
  assert.match(r.out, /^ +package-lock\.json packages\["extension\/lint\/bpmnlint-plugin-synthea"\]\.version$/m);
});

test('reads pre-release and build versions on the XSD line in full', () => {
  const r = run(['--root', tree('prerelease', all('1.0.0-rc.1+build.5'))]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK {3}versions: 1\.0\.0-rc\.1\+build\.5 in all 8 places /m);
});

test('reads a pre-release with a hyphen inside it on the XSD line in full', () => {
  // Valid SemVer; Release Please's own line pattern would stop at "1.0.0-alpha".
  const r = run(['--root', tree('hyphen-prerelease', all('1.0.0-alpha-1'))]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK {3}versions: 1\.0\.0-alpha-1 in all 8 places /m);
});

test('fails on a missed descriptor updater, which the drift guard passes', { skip: noXmllint }, () => {
  // Package and plugin bumped, descriptor and XSD left at
  // the old version. The two still agree, so xsd:gen:check sees no drift.
  const dir = tree('missed-descriptor', { ...all('0.2.0'), descriptor: '0.1.0', xsd: '0.1.0' });

  const guard = spawnSync(process.execPath, [xsdCli, '--check', '--strict', '--descriptor', join(dir, DESCRIPTOR)], {
    cwd: scratch,
    encoding: 'utf8'
  });
  assert.equal(guard.status, 0, `drift guard should pass here:\n${guard.stdout}${guard.stderr}`);

  const r = run(['--root', dir]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 2 place\(s\) differ from \.release-please-manifest\.json/m);
  assert.match(r.out, differs(DESCRIPTOR));
  assert.match(r.out, differs(XSD));
  assert.doesNotMatch(r.out, differs(PLUGIN));
});

test('fails on a missed XSD updater', () => {
  const r = run(['--root', tree('missed-xsd', { ...all('0.2.0'), xsd: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 1 place\(s\) differ/m);
  assert.match(r.out, differs(XSD));
});

test('fails on a missed lint-plugin updater', () => {
  const r = run(['--root', tree('missed-plugin', { ...all('0.2.0'), plugin: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, differs(PLUGIN));
});

test('fails on a missed lockfile updater for the lint plugin workspace', () => {
  // The node release type updates the lockfile's root version; the plugin's
  // workspace entry needs its own extra-files entry. npm ci accepts the stale
  // entry, so only this check reports it.
  const r = run(['--root', tree('missed-lock-plugin', { ...all('0.2.0'), lockPlugin: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 1 place\(s\) differ/m);
  assert.match(
    r.out,
    /^ +0\.1\.0 +package-lock\.json packages\["extension\/lint\/bpmnlint-plugin-synthea"\]\.version +<- differs$/m
  );
});

test('fails on a lockfile root that differs from package.json', () => {
  const r = run(['--root', tree('stale-lock-root', { ...all('0.2.0'), lock: '0.1.0', lockRoot: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 2 place\(s\) differ/m);
  assert.match(r.out, /^ +0\.1\.0 +package-lock\.json "version" +<- differs$/m);
  assert.match(r.out, /^ +0\.1\.0 +package-lock\.json packages\[""\]\.version +<- differs$/m);
});

test('fails when package.json was edited by hand', () => {
  const r = run(['--root', tree('hand-edit', { ...all('0.2.0'), root: '0.3.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^ +0\.2\.0 +\.release-please-manifest\.json "\." +\(reference\)$/m);
  assert.match(r.out, /^ +0\.3\.0 +package\.json "version" +<- differs$/m);
});

test('fails when the descriptor has no version, so the XSD has no version line', () => {
  const r = run(['--root', tree('no-version', { ...all('0.2.0'), descriptor: undefined, xsd: undefined })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: extension\/model\/synthea\.json: no "version" string/m);
  assert.match(r.out, /^FAIL versions: extension\/model\/synthea\.xsd has no line marked x-release-please-version/m);
});

test('fails when a file is missing', () => {
  const r = run(['--root', tree('missing-plugin', { ...all('0.2.0'), plugin: null })]);
  assert.equal(r.code, 1, r.out);
  assert.match(
    r.out,
    /^FAIL versions: release-please-config\.json: the extra-files path extension\/lint\/bpmnlint-plugin-synthea\/package\.json does not exist\. Release Please only logs/m
  );
});

test('fails once, with advice, when package-lock.json is missing', () => {
  const r = run(['--root', tree('missing-lock', { ...all('0.2.0'), lock: null })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: cannot read package-lock\.json \(ENOENT\)\. Run "npm install" /m);
  assert.equal(r.out.split('\n').filter((line) => line.includes('package-lock.json')).length, 1, r.out);
});

test('fails when the lockfile has no entry for the lint plugin workspace', () => {
  // E.g. the plugin's folder was renamed without running npm install.
  const r = run(['--root', tree('lock-no-plugin', { ...all('0.2.0'), lockPlugin: undefined })]);
  assert.equal(r.code, 1, r.out);
  assert.match(
    r.out,
    /^FAIL versions: package-lock\.json: no packages\["extension\/lint\/bpmnlint-plugin-synthea"\]\.version string \(found nothing\)\. Run "npm install" /m
  );
});

test('fails when the manifest is missing, instead of comparing nothing', () => {
  const r = run(['--root', tree('missing-manifest', { ...all('0.2.0'), manifest: null })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: cannot read \.release-please-manifest\.json/m);
});

test('fails when the manifest does not hold a SemVer version', () => {
  const r = run(['--root', tree('not-semver', { ...all('0.2.0'), manifest: 'v0.2.0', root: 'v0.2.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: \.release-please-manifest\.json "\." is "v0\.2\.0", which is not a SemVer version\./m);
});

describe('extra-files in release-please-config.json', () => {
  // A complete rename: descriptor, XSD and plugin renamed, .bpmnlintrc,
  // workspaces and extra-files updated with them. (Names no template
  // placeholder is renamed to, so the case still holds after a rename.)
  const RENAMED = {
    descriptor: 'extension/model/zzRenamed.json',
    prefix: 'zzrenamed',
    pluginDir: 'extension/lint/bpmnlint-plugin-zzrenamed'
  };
  const RENAMED_XSD = RENAMED.descriptor.replace(/\.json$/, '.xsd');
  const RENAMED_PLUGIN = `${RENAMED.pluginDir}/package.json`;
  const re = (s) => s.replace(/[.]/g, '\\.');

  test('passes after a complete rename, reading the files extra-files names', () => {
    const r = run(['--root', tree('renamed', all('0.2.0'), RENAMED)]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}versions: 0\.2\.0 in all 8 places /m);
    assert.match(r.out, new RegExp(`^ +${re(RENAMED_PLUGIN)} "version"$`, 'm'));
    assert.match(r.out, new RegExp(`^ +package-lock\\.json packages\\["${re(RENAMED.pluginDir)}"\\]\\.version$`, 'm'));
    assert.match(r.out, new RegExp(`^ +${re(RENAMED.descriptor)} "version"$`, 'm'));
    assert.match(r.out, new RegExp(`^ +${re(RENAMED_XSD)}:\\d+ \\(x-release-please-version\\)$`, 'm'));
    for (const old of [PLUGIN_DIR, DESCRIPTOR, XSD]) assert.ok(!r.out.includes(old), r.out);
  });

  test('fails on paths that no longer exist after a rename, though every version agrees', () => {
    // The descriptor, its XSD and the plugin were renamed and .bpmnlintrc and
    // workspaces follow them, but extra-files still names the old files.
    const r = run(['--root', tree('stale-entries', all('0.2.0'), { ...RENAMED, extraFiles: extraFilesFor() })]);
    assert.equal(r.code, 1, r.out);
    for (const old of [PLUGIN, DESCRIPTOR, XSD]) {
      assert.match(
        r.out,
        new RegExp(`^FAIL versions: release-please-config\\.json: the extra-files path ${re(old)} does not exist\\. `, 'm')
      );
    }
    for (const now of [RENAMED_PLUGIN, RENAMED.descriptor, RENAMED_XSD]) {
      assert.match(
        r.out,
        new RegExp(`^FAIL versions: ${re(now)} \\(.*\\) carries the release version, but it is not in the "extra-files"`, 'm')
      );
    }
    // The lockfile is still there, but the entry's jsonpath names the old workspace.
    assert.match(r.out, new RegExp(`^FAIL versions: package-lock\\.json: no packages\\["${re(PLUGIN_DIR)}"\\]\\.version string`, 'm'));
    assert.match(
      r.out,
      new RegExp(
        `^FAIL versions: release-please-config\\.json: list package-lock\\.json packages\\["${re(RENAMED.pluginDir)}"\\]\\.version ` +
          `\\(.*\\) in "extra-files" as \\{ "type": "json", "path": "package-lock\\.json", "jsonpath": "\\$\\.packages\\['${re(RENAMED.pluginDir)}'\\]\\.version" \\}`,
        'm'
      )
    );
    assert.doesNotMatch(r.out, /differ from/);
  });

  test('fails when the registered descriptor is not in extra-files', () => {
    const r = run(['--root', tree('descriptor-not-listed', all('0.2.0'), { extraFiles: [jsonFile(PLUGIN), lockEntry(), XSD] })]);
    assert.equal(r.code, 1, r.out);
    assert.match(
      r.out,
      /^FAIL versions: extension\/model\/synthea\.json \(the moddle descriptor \.bpmnlintrc registers\) carries the release version, but it is not in the "extra-files" of release-please-config\.json, so Release Please would never bump it\. Add \{ "type": "json", "path": "extension\/model\/synthea\.json", "jsonpath": "\$\.version" \}\./m
    );
  });

  test('fails when a json file is listed with the wrong updater', () => {
    const r = run(['--root', tree('generic-plugin', all('0.2.0'), {
      extraFiles: [{ type: 'generic', path: PLUGIN }, lockEntry(), jsonFile(DESCRIPTOR), XSD]
    })]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL versions: release-please-config\.json: list extension\/lint\/bpmnlint-plugin-synthea\/package\.json \(the published lint plugin bpmnlint-plugin-synthea\) in "extra-files" as \{ "type": "json"/m);
  });

  test('reads a plain .json path as Release Please does: a json updater on "$.version"', () => {
    const r = run(['--root', tree('plain-json', all('0.2.0'), { extraFiles: [PLUGIN, lockEntry(), DESCRIPTOR, XSD] })]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}versions: 0\.2\.0 in all 8 places /m);
    assert.match(r.out, new RegExp(`^ +${re(DESCRIPTOR)} "version"$`, 'm'));
  });

  test('fails on an entry Release Please would reject or never find, though the file exists', () => {
    const cases = [
      [{ path: XSD }, /extra-files\[3\] \(extension\/model\/synthea\.xsd\) has no "type", and Release Please stops/],
      [`./${XSD}`, /extra-files\[3\]: Release Please cannot use the path "\.\/extension\/model\/synthea\.xsd"/],
      [XSD.replace('model/', 'model//'), /extra-files\[3\]: Release Please cannot use the path "extension\/model\/\/synthea\.xsd"/],
      [XSD.split('/').join('\\'), /extra-files\[3\]: Release Please cannot use the path "extension\\model\\synthea\.xsd"/],
      [{ type: 'generic', path: 'extension/model/*.xsd', glob: true }, /extra-files\[3\] \(extension\/model\/\*\.xsd\): this check cannot expand a "glob" entry/]
    ];
    cases.forEach(([xsdEntry, message], i) => {
      const r = run(['--root', tree(`unusable-${i}`, all('0.2.0'), { extraFiles: [...extraFilesFor().slice(0, 3), xsdEntry] })]);
      assert.equal(r.code, 1, `${JSON.stringify(xsdEntry)}\n${r.out}`);
      assert.match(r.out, new RegExp(`^FAIL versions: release-please-config\\.json: ${message.source}`, 'm'));
      // ... and the XSD still counts as not listed.
      assert.match(r.out, /^FAIL versions: extension\/model\/synthea\.xsd \(the XSD generated from .*\) carries the release version, but it is not in/m);
    });
  });

  test('a private lint plugin need not be listed', () => {
    const dir = tree('private-plugin', all('0.2.0'), { extraFiles: [jsonFile(DESCRIPTOR), XSD] });
    writeFileSync(join(dir, PLUGIN), `${JSON.stringify({ name: 'bpmnlint-plugin-synthea', private: true })}\n`);
    const r = run(['--root', dir]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}versions: 0\.2\.0 in all 6 places /m);
  });

  test('fails on an updater it cannot read, instead of skipping the file', () => {
    const r = run(['--root', tree('toml-updater', all('0.2.0'), {
      extraFiles: [...extraFilesFor(), { type: 'toml', path: 'chart.toml', jsonpath: '$.version' }, 'pom.xml']
    })]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL versions: release-please-config\.json: extra-files\[4\] \(chart\.toml\): this check cannot read a "toml" updater/m);
    assert.match(r.out, /^FAIL versions: release-please-config\.json: extra-files\[5\] \(pom\.xml\): Release Please updates this file type with an updater this check cannot read/m);
  });

  test('reads a top-level key of a YAML file, such as the version of CITATION.cff', () => {
    const cff = { type: 'yaml', path: 'CITATION.cff', jsonpath: '$.version' };
    const withCff = (name, text, extra = cff) => {
      const dir = tree(name, all('0.2.0'), { extraFiles: [...extraFilesFor(), extra] });
      if (text !== null) writeFileSync(join(dir, extra.path ?? extra), text);
      return run(['--root', dir]);
    };
    for (const [i, line] of ['version: 0.2.0', 'version: "0.2.0"', "version: '0.2.0'   # the release"].entries()) {
      const r = withCff(`yaml-${i}`, `cff-version: 1.2.0\ntitle: X\n${line}\n`);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /^ {5}CITATION\.cff:3 \(version\)$/m);
    }
    let r = withCff('yaml-string', 'version: 0.2.0\n', 'chart.yaml');
    assert.equal(r.code, 0, r.out);
    r = withCff('yaml-behind', 'cff-version: 1.2.0\nversion: 0.1.0\n');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, differs('CITATION.cff'));
    r = withCff('yaml-no-key', 'cff-version: 1.2.0\nreferences:\n  - version: 0.2.0\n');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL versions: CITATION\.cff: no top-level "version" with a plain value\.$/m);
    r = withCff('yaml-missing', null);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /the extra-files path CITATION\.cff does not exist/);
    r = withCff('yaml-nested', 'version: 0.2.0\n', { ...cff, jsonpath: '$.a.version' });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /extra-files\[4\] \(CITATION\.cff\): this check reads a yaml updater's "jsonpath" only as one top-level key/);
  });

  test('reads bracket steps in a jsonpath, and fails on a form it cannot read', () => {
    const quoted = { ...lockEntry(), jsonpath: `$["packages"]["${PLUGIN_DIR}"]["version"]` };
    const ok = run(['--root', tree('jsonpath-brackets', all('0.2.0'), { extraFiles: [jsonFile(PLUGIN), quoted, jsonFile(DESCRIPTOR), XSD] })]);
    assert.equal(ok.code, 0, ok.out);
    const filter = { ...lockEntry(), jsonpath: '$.packages[*].version' };
    const r = run(['--root', tree('jsonpath-filter', all('0.2.0'), { extraFiles: [jsonFile(PLUGIN), filter, jsonFile(DESCRIPTOR), XSD] })]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL versions: release-please-config\.json: extra-files\[1\] \(package-lock\.json\): this check reads a json updater's "jsonpath" only as/m);
  });

  test('fails when .bpmnlintrc does not register the descriptor, instead of requiring nothing', () => {
    const r = run(['--root', tree('nothing-registered', all('0.2.0'), { moddleExtensions: {} })]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL versions: extension\/model\/synthea\.json is not registered in \.bpmnlintrc/m);
  });
});

// Release Please keeps the suffix of a candidate and counts the other numbers, so
// the next version is right only if somebody asked for it. Its entry then lists
// the commit "chore: release <version>".
describe('the version after a release candidate', () => {
  let count = 0;
  const check = (version, text) => {
    const dir = tree(`candidate-${++count}`, all(version));
    if (text !== undefined) writeFileSync(join(dir, 'CHANGELOG.md'), text);
    return run(['--root', dir]);
  };
  const passes = (version, text) => {
    const r = check(version, text);
    assert.equal(r.code, 0, `${text}\n${r.out}`);
  };
  const fails = (version, text) => {
    const r = check(version, text);
    assert.equal(r.code, 1, `${text}\n${r.out}`);
    assert.ok(r.out.startsWith(`FAIL versions: nobody asked for ${version}: its entry in CHANGELOG.md has no line "release ${version}".\n`), r.out);
    return r.out;
  };
  const candidate = ['1.0.0-rc.1', '* release 1.0.0-rc.1 (#5) (abc1234)'];

  test('fails on a number that Release Please counted by itself, and says what to do', () => {
    for (const version of ['1.0.1-rc.1', '1.1.0-rc.1', '2.0.0-rc.1', '1.1.0', '0.9.1']) {
      const out = fails(version, changelog([version], candidate, ['0.9.0']));
      assert.match(out, /^ +The release before it is the candidate 1\.0\.0-rc\.1, and 1\.0\.0 is not out\./m);
      assert.match(out, /^ +Do not merge the release pull request/m);
      assert.match(out, /docs\/releasing\.md#the-release-pull-request, step 1/);
      // To copy as it stands: Release Please does not read an indented footer.
      assert.ok(out.includes('\nBEGIN_NESTED_COMMIT\nchore: release 1.0.0-rc.2\n\nRelease-As: 1.0.0-rc.2\nEND_NESTED_COMMIT\n'), out);
    }
  });

  test('a version that is merged already passes with the line the message names', () => {
    const line = /Add the line "(.*)" to its entry in\n +CHANGELOG\.md/.exec(fails('1.0.1-rc.1', changelog(['1.0.1-rc.1'], candidate)))?.[1];
    passes('1.0.1-rc.1', changelog(['1.0.1-rc.1', line], candidate));
  });

  test('passes for the next candidate and the final version', () => {
    for (const version of ['1.0.0-rc.2', '1.0.0']) passes(version, changelog([version], candidate));
  });

  test('passes for any version somebody asked for', () => {
    const link = 'https://github.com/acme-org/bpmn-js-acme';
    for (const [version, line] of [
      ['1.1.0-rc.1', `* release 1.1.0-rc.1 ([abc1234](${link}/commit/abc1234))`],
      ['1.1.0', `* release 1.1.0 ([#12](${link}/issues/12)) ([abc1234](${link}/commit/abc1234))`],
      ['1.1.0', '* release 1.1.0 (#12) (abc1234)'],
      ['1.0.1-rc.1', '* release 1.0.1-rc.1']
    ]) {
      passes(version, changelog([version, '* tidy up (abc1234)', line], candidate));
      passes(version, changelog([version, line], candidate).replaceAll('\n', '\r\n'));
    }
  });

  test('fails if only a similar line is there, or the line of another entry', () => {
    for (const line of ['* release 1.0.1-rc.10 (abc1234)', '* release 1.0.1 (abc1234)', '* say what release 1.0.1-rc.1 brings (abc1234)']) {
      fails('1.0.1-rc.1', changelog(['1.0.1-rc.1', line], candidate));
    }
    fails('1.0.1-rc.1', changelog(['1.0.1-rc.1'], [...candidate, '* release 1.0.1-rc.1 (abc1234)']));
  });

  test('passes after a stable version, for a first release, and without an entry of this version', () => {
    passes('1.0.1', changelog(['1.0.1'], ['1.0.0'], candidate));
    passes('1.1.0-rc.1', changelog(['1.1.0-rc.1'], ['1.0.0']));
    passes('1.0.1-rc.1', changelog(['1.0.1-rc.1']));
    passes('1.0.1-rc.1', changelog(['1.0.0-rc.2'], candidate));
    passes('1.0.1-rc.1', '# Changelog\n');
    passes('1.0.1-rc.1');
  });

  test('judges the last release only, not an older one', () => {
    passes('1.0.1-rc.2', changelog(['1.0.1-rc.2'], ['1.0.1-rc.1'], candidate));
  });

  test('afterCandidate names the next candidate and the final version', () => {
    for (const [version, next, final] of [
      ['1.0.0-rc.1', '1.0.0-rc.2', '1.0.0'], ['0.2.0-rc.9', '0.2.0-rc.10', '0.2.0'], ['1.0.0-rc.1+build.5', '1.0.0-rc.2', '1.0.0'],
      ['1.2.3-beta', '1.2.3-beta.1', '1.2.3']
    ]) {
      assert.deepEqual(afterCandidate(version), { next, final }, version);
    }
    for (const version of ['1.0.0', '1.0.0+build-5', undefined]) assert.equal(afterCandidate(version), null, version);
  });
});

// A repository whose root is private and whose released package is the workspace
// extension/: the manifest and the config name it by its directory, and
// extra-files paths start there unless they begin with "/".
describe('a released package in a workspace', () => {
  const W_PLUGIN = 'extension/lint/bpmnlint-plugin-acme';
  const W_DESCRIPTOR = 'extension/src/moddle/acme.json';
  const workspaceFiles = () => [
    jsonFile('src/moddle/acme.json'),
    '/schema/acme.xsd',
    { type: 'yaml', path: '/CITATION.cff', jsonpath: '$.version' },
    { type: 'json', path: '/package-lock.json', jsonpath: "$.packages['extension'].version" }
  ];
  // `v`: the version of a place, where it is not 1.0.0-rc.3.
  function workspace(name, v = {}, { extraFiles = workspaceFiles(), packages, rc = true, privatePlugin = true } = {}) {
    const at = (key) => (key in v ? v[key] : '1.0.0-rc.3');
    const dir = join(scratch, name);
    const json = (data) => `${JSON.stringify(data, null, 2)}\n`;
    const write = (file, content) => {
      if (content === null) return;
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), content);
    };
    const own = { ...descriptor, prefix: 'acme', uri: 'http://example.com/schema/acme/1.0' };
    write('.release-please-manifest.json', json({ extension: at('manifest') }));
    write('release-please-config.json', json({ packages: packages ?? { extension: { 'release-type': 'node', component: 'acme', 'extra-files': extraFiles } } }));
    write('package.json', json({ name: 'acme-workspace', private: true, workspaces: ['extension', W_PLUGIN] }));
    write('extension/package.json', json({ name: '@acme-org/bpmn-extension-acme', version: at('package') }));
    write(`${W_PLUGIN}/package.json`, json({ name: 'bpmnlint-plugin-acme', version: at('plugin'), ...(privatePlugin ? { private: true } : {}) }));
    if (rc) write('.bpmnlintrc', json({ extends: ['bpmnlint:recommended'], moddleExtensions: { acme: `./${W_DESCRIPTOR}` } }));
    write(W_DESCRIPTOR, json({ ...own, version: at('descriptor') }));
    write('schema/acme.xsd', generateXsd({ ...own, version: at('xsd') }).xsd);
    write('CITATION.cff', `cff-version: 1.2.0\ntitle: Acme\nversion: ${at('cff')}\n`);
    write(LOCKFILE, json({
      name: 'acme-workspace',
      lockfileVersion: 3,
      requires: true,
      packages: {
        '': { name: 'acme-workspace', workspaces: ['extension', W_PLUGIN] },
        extension: { name: '@acme-org/bpmn-extension-acme', version: at('lock') },
        [W_PLUGIN]: { name: 'bpmnlint-plugin-acme', version: at('lockPlugin') }
      }
    }));
    return dir;
  }

  test('passes when every place agrees, and names each from the repository root', () => {
    const r = run(['--root', workspace('w-ok')]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}versions: 1\.0\.0-rc\.3 in all 6 places /m);
    for (const where of ['.release-please-manifest.json "extension"', 'extension/package.json "version"',
      `${W_DESCRIPTOR} "version"`, 'schema/acme.xsd:5 (x-release-please-version)', 'CITATION.cff:3 (version)',
      'package-lock.json packages["extension"].version']) {
      assert.ok(r.out.includes(`     ${where}\n`), `${where}\n${r.out}`);
    }
    assert.match(r.out, /the released package is extension\/$/m);
  });

  for (const [key, file] of [['manifest', '.release-please-manifest.json'], ['package', 'extension/package.json'],
    ['descriptor', W_DESCRIPTOR], ['xsd', 'schema/acme.xsd'], ['cff', 'CITATION.cff'], ['lock', LOCKFILE]]) {
    test(`fails when ${file} differs`, () => {
      const r = run(['--root', workspace(`w-${key}`, { [key]: '1.0.0-rc.2' })]);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, key === 'manifest' ? /5 place\(s\) differ/ : differs(file));
    });
  }

  test('requires the descriptor and the workspace entry of the lockfile, as the config has to name them', () => {
    const r = run(['--root', workspace('w-not-listed', {}, { extraFiles: ['/schema/acme.xsd'] })]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL versions: extension\/src\/moddle\/acme\.json \(the moddle descriptor .*Add \{ "type": "json", "path": "src\/moddle\/acme\.json", "jsonpath": "\$\.version" \}\.$/m);
    assert.match(r.out, /^FAIL versions: package-lock\.json packages\["extension"\]\.version \(the workspace entry of the released package\) .*Add \{ "type": "json", "path": "\/package-lock\.json", "jsonpath": "\$\.packages\.extension\.version" \}\.$/m);
  });

  test('a published lint plugin must be listed, a private one not', () => {
    const r = run(['--root', workspace('w-plugin', {}, { privatePlugin: false })]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Add \{ "type": "json", "path": "lint\/bpmnlint-plugin-acme\/package\.json", "jsonpath": "\$\.version" \}\./);
    assert.match(r.out, /in "extra-files" as \{ "type": "json", "path": "\/package-lock\.json", "jsonpath": "\$\.packages\['extension\/lint\/bpmnlint-plugin-acme'\]\.version" \}\./);
  });

  test('reads a path without "/" from the package, not from the root', () => {
    const r = run(['--root', workspace('w-relative', {}, { extraFiles: [...workspaceFiles().slice(0, 3), { type: 'json', path: 'package-lock.json', jsonpath: "$.packages['extension'].version" }] })]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /the extra-files path extension\/package-lock\.json does not exist/);
  });

  test('passes without .bpmnlintrc: a repository need not have a descriptor', () => {
    const r = run(['--root', workspace('w-no-rc', {}, { rc: false, extraFiles: workspaceFiles().slice(2) })]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^OK {3}versions: 1\.0\.0-rc\.3 in all 4 places /m);
  });

  test('after a release candidate, reads the changelog in the directory of the package', () => {
    const dir = workspace('w-candidate');
    const asked = '* release 1.0.0-rc.3 (abc1234)';
    writeFileSync(join(dir, 'CHANGELOG.md'), changelog(['1.0.0-rc.3', asked], ['0.9.0-rc.3']));
    writeFileSync(join(dir, 'extension', 'CHANGELOG.md'), changelog(['1.0.0-rc.3'], ['0.9.0-rc.3']));
    const r = run(['--root', dir]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL versions: nobody asked for 1\.0\.0-rc\.3: its entry in extension\/CHANGELOG\.md has no line/m);
    writeFileSync(join(dir, 'extension', 'CHANGELOG.md'), changelog(['1.0.0-rc.3', asked], ['0.9.0-rc.3']));
    assert.equal(run(['--root', dir]).code, 0);
  });

  test('fails on any number of packages but one, and on a path that is no directory', () => {
    for (const [packages, message] of [
      [{}, /must have exactly one entry under "packages".*\(found none\)/],
      [{ '.': {}, extension: {} }, /must have exactly one entry under "packages".*\(found "\.", "extension"\)/],
      [{ './extension': {} }, /the package "\.\/extension" must be "\." or a directory/],
      [{ 'extension/': {} }, /the package "extension\/" must be "\." or a directory/],
      [{ '../x': {} }, /the package "\.\.\/x" must be "\." or a directory/]
    ]) {
      const r = run(['--root', workspace(`w-packages-${Object.keys(packages).length}-${Object.keys(packages)[0]?.length ?? 0}`, {}, { packages })]);
      assert.equal(r.code, 1, `${JSON.stringify(packages)}\n${r.out}`);
      assert.match(r.out, message);
    }
  });
});

test('never writes', () => {
  const dir = tree('read-only', { ...all('0.2.0'), descriptor: '0.1.0', xsd: '0.1.0' });
  const files = ['.release-please-manifest.json', 'package.json', PLUGIN, DESCRIPTOR, XSD, LOCKFILE];
  const before = files.map((f) => readFileSync(join(dir, f), 'utf8'));
  assert.equal(run(['--root', dir]).code, 1);
  assert.deepEqual(files.map((f) => readFileSync(join(dir, f), 'utf8')), before);
});

test('rejects unknown arguments', () => {
  const r = run(['--rot', '.']);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^error: unexpected argument "--rot"/m);
});

test('checks the repository by default, from any working directory', () => {
  // Pass/fail of the real files is the gate's job (npm run versions); here we
  // only require that, run from another directory (the scratch dir), the
  // default reads the repository's files: the same verdict and output as an
  // explicit --root, and no file it could not find.
  const r = run([]);
  const explicit = run(['--root', repoRoot]);
  assert.match(r.out, /^(OK {3}|FAIL )versions: /m, `no verdict:\n${r.out}`);
  assert.doesNotMatch(r.out, /cannot read/, r.out);
  assert.equal(r.code, explicit.code, r.out);
  assert.equal(r.out, explicit.out);
  if (r.code === 0) assert.match(r.out, / in all \d+ places /);
});
