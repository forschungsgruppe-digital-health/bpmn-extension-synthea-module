#!/usr/bin/env node
//
// Version-consistency check (ADR-0001): every file that carries the package
// release version must carry the SAME version, and Release Please must be set
// up to bump every one of them.
//
// Release Please writes the version into these places in one release PR:
//   - .release-please-manifest.json ["."], package.json "version", and
//     "version" and packages[""].version in package-lock.json (the node
//     release type),
//   - every "extra-files" entry of the "." package in
//     release-please-config.json: json updaters (the lint plugin's
//     package.json, its workspace entry in package-lock.json, the moddle
//     descriptor's "version") and generic updaters (the line marked
//     x-release-please-version in the generated XSD, which `npm run xsd:gen`
//     copies from the descriptor's version).
// This check reads the files to compare from that same extra-files list, so it
// sees exactly what Release Please updates, and nothing in this file names a
// descriptor, an XSD or a plugin directory.
//
// Release Please only logs an extra-files path it cannot find and carries on,
// so a stale entry (a file renamed or moved, the entry left behind) leaves that
// file at the old version without any error. This check therefore fails
//   - on an extra-files path that does not exist, and
//   - on a file that carries the release version but is not in extra-files:
//     every descriptor of this repository that .bpmnlintrc registers under
//     "moddleExtensions" (tools/lib/config.mjs) as a json updater with
//     "jsonpath": "$.version", the XSD generated next to it (<name>.xsd) as a
//     generic updater, and for every published (not private) lint-plugin
//     workspace (tools/lib/lint-plugins.mjs) its package.json ("$.version")
//     and its entry in package-lock.json ("$.packages['<dir>'].version") as
//     json updaters.
// Both catch a rename or a move on the PR that makes it, not only when the
// next release PR leaves a file behind. An entry is read the way Release
// Please reads it (a plain .json path is a json updater on "$.version", an
// object needs a "type"), and an entry this check cannot read the same way
// (a glob, another updater type, a path Release Please rejects or cannot
// find) fails instead of being skipped.
//
// Then it compares every version it read with the manifest, the release
// Release Please tracks, and fails on any difference. The drift guard
// (`npm run xsd:gen:check`) catches only an XSD that no longer matches the
// descriptor; it reads no other version. Nor does npm: `npm ci` installs a
// lockfile whose workspace entry holds an old version without a word, and the
// next `npm install` rewrites it in some unrelated PR. This check runs in
// `npm run validate`, so on every PR, and in release-please.yml's `verify`
// job, before anything is tagged.
//
// It only reads. It never repairs a value: Release Please owns all of them
// (see docs/releasing.md#when-a-release-run-fails). The places are read by
// tools/lib/versions.mjs.
//
// After a release candidate it fails on a version that nobody asked for, such as
// 1.0.1-rc.1 after 1.0.0-rc.1: Release Please counted on by itself, although 1.0.0
// is not out (docs/releasing.md#release-candidates). CHANGELOG.md tells: a version
// that --release-as names has the line "release <version>" in its entry.
//
// Not covered, on purpose: the namespace `uri` (the data-format version,
// changed by hand only) and demo/package.json (private, never published).
//
// Usage: node tools/check-versions.mjs [--root <dir>]   (default: the repository root)
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHANGELOG, LINE_VERSION, MANIFEST, RELEASE_CONFIG, afterCandidate, releaseVersions } from './lib/versions.mjs';

const USAGE = 'usage: node tools/check-versions.mjs [--root <dir>]';
const args = process.argv.slice(2);
let root = fileURLToPath(new URL('..', import.meta.url));
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--root' && i + 1 < args.length) root = resolve(args[++i]);
  else {
    console.error(`error: unexpected argument "${args[i]}"\n${USAGE}`);
    process.exit(2);
  }
}

const { problems, found, reference, path } = releaseVersions({ root });

// The changelog of the released package.
const CHANGELOG_FILE = path === '.' ? CHANGELOG : `${path}/${CHANGELOG}`;
if (reference && existsSync(join(root, CHANGELOG_FILE))) {
  const { version } = reference;
  // The newest entry and the one before it, as Release Please starts them:
  // "## [1.0.1-rc.1](https://...) (2026-12-22)" or "## 1.0.0 (2026-12-22)".
  const [newest = '', before = ''] = readFileSync(join(root, CHANGELOG_FILE), 'utf8')
    .split(/^(?=###? v?\[?\d+\.\d+\.\d+)/m).slice(1);
  const [current, previous] = [newest, before].map((entry) => LINE_VERSION.exec(entry)?.[0]);
  const usual = afterCandidate(previous);
  // Release Please lists the commit "chore: release <version>" because of its
  // Release-As footer, even if the config hides the section of "chore".
  const asked = newest.split(/\r?\n/).some((line) => `${line} `.startsWith(`* release ${version} `));
  if (current === version && usual && version.split(/[-+]/)[0] !== usual.final && !asked) {
    problems.push([
      `nobody asked for ${version}: its entry in ${CHANGELOG_FILE} has no line "release ${version}".`,
      `     The release before it is the candidate ${previous}, and ${usual.final} is not out. Without --release-as,`,
      '     Release Please keeps the suffix and counts on by itself.',
      '     Do not merge the release pull request: a version on npm cannot be taken back. Name the version you want,',
      `     usually ${usual.next} or ${usual.final}: put an entry like this before END_COMMIT_OVERRIDE in the description of`,
      '     the last pull request merged into main, then re-run the job release-pr',
      '     (docs/releasing.md#the-release-pull-request, step 1). If the description has no such line, see',
      '     docs/releasing.md#release-candidates.',
      '',
      // Not indented: Release Please does not read a footer that is.
      'BEGIN_NESTED_COMMIT',
      `chore: release ${usual.next}`,
      '',
      `Release-As: ${usual.next}`,
      'END_NESTED_COMMIT',
      '',
      `     If the release pull request is merged already, ${version} stays, released or not.`,
      `     Add the line "* release ${version}" to its entry in`,
      `     ${CHANGELOG_FILE} by hand, the only time you edit that file, and this check passes again.`
    ].join('\n'));
  }
}

const mismatched = reference ? found.filter((f) => f.version !== reference.version) : [];

if (problems.length || mismatched.length) {
  for (const p of problems) console.error(`FAIL versions: ${p}`);
  if (mismatched.length) {
    console.error(
      `FAIL versions: ${mismatched.length} place(s) differ from ${MANIFEST}, ` +
        'the release Release Please tracks (ADR-0001: one version across all artifacts):'
    );
    const width = Math.max(...found.map((f) => f.version.length));
    for (const f of found) {
      const note = f === reference ? '   (reference)' : f.version !== reference.version ? '   <- differs' : '';
      console.error(`     ${f.version.padEnd(width)}  ${f.where}${note}`);
    }
    console.error(
      '     Release Please sets all of these in one release PR. A place that differs was missed by an\n' +
        '     updater (check its extra-files entry in release-please-config.json) or edited by hand.\n' +
        '     Do not edit a version just to make this check pass; see docs/releasing.md#when-a-release-run-fails.'
    );
  }
  process.exit(1);
}

console.log(`OK   versions: ${reference.version} in all ${found.length} places that carry the release version:`);
for (const f of found) console.log(`     ${f.where}`);
console.log(
  `     ${RELEASE_CONFIG}: every extra-files path exists, and the list covers each registered descriptor, ` +
    `its XSD and each published lint plugin${path === '.' ? '' : `; the released package is ${path}/`}`
);
