// Guard for the GitHub Actions pins.
//
// A tag such as `actions/checkout@v7` can be moved to other code at any time,
// and the next run executes that code with the job's token. So every action
// and remote reusable workflow under .github/ must be referenced by a full
// 40-character commit SHA, followed by a comment with the release it is
// (`uses: actions/checkout@<sha> # v7.0.1`). Dependabot (.github/dependabot.yml)
// updates the SHA and the comment together. Local references
// (`uses: ./.github/workflows/validate.yml`) run the checked-out code and need
// no pin; a `docker://` image must be pinned by its sha256 digest.
//
// The test also fails when one action is pinned to two different SHAs or
// versions (an update that missed a file), and when a `uses:` line cannot be
// read (a quoted key, a flow mapping such as `- { uses: ... }`, the value on
// the next line), so an unusual spelling cannot slip through unchecked.
//
// Only the form is checked, offline. That the SHA really is the commit of the
// release in the comment is checked when the pin is written (see "Pinned
// actions" in CONTRIBUTING.md) and by Dependabot's updates.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const GITHUB_DIR = join(root, '.github');

// Workflows and any local composite actions: every YAML file under .github/.
function yamlFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true })
    .filter((entry) => /\.ya?ml$/.test(entry))
    .map((entry) => join(dir, entry))
    .sort();
}

// A `uses:` key, also as the first key of a list item.
const USES_KEY = /^\s*(?:-\s+)?uses\s*:/;
// `uses` as a key in any other spelling YAML allows: quoted (`"uses": ...`) or
// inside a flow mapping (`- { uses: ... }`). Such a line is reported as
// unreadable instead of being skipped. Full-line comments are ignored.
const USES_ELSEWHERE = /(?:^|[\s{,])(['"]?)uses\1\s*:/;
const COMMENT_LINE = /^\s*#/;
// The whole line: key, optionally quoted value, optional comment.
const USES_LINE = /^\s*(?:-\s+)?uses\s*:\s*(['"]?)([^\s'"#]+)\1\s*(?:#\s*(.*?))?\s*$/;
const SHA = /^[0-9a-f]{40}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
// The release the SHA belongs to, as Dependabot writes it: v1.2.3 (or 1.2.3),
// optionally with a pre-release or build part.
const VERSION = /^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

// Every `uses:` line as { file, line, ref, comment }, or { file, line, raw } if
// the line does not have the expected shape.
function usesLines(files) {
  const found = [];
  for (const path of files) {
    const file = relative(root, path).replaceAll('\\', '/');
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .forEach((text, i) => {
        if (COMMENT_LINE.test(text)) return;
        if (!USES_KEY.test(text)) {
          if (USES_ELSEWHERE.test(text)) found.push({ file, line: i + 1, raw: text.trim() });
          return;
        }
        const m = USES_LINE.exec(text);
        found.push(m ? { file, line: i + 1, ref: m[2], comment: m[3] ?? '' } : { file, line: i + 1, raw: text.trim() });
      });
  }
  return found;
}

// Problem with one reference, or null if it is pinned correctly.
function pinProblem({ ref, comment }) {
  if (ref.startsWith('./')) return null;
  if (ref.startsWith('docker://')) {
    const at = ref.lastIndexOf('@');
    return at > 0 && DIGEST.test(ref.slice(at + 1)) ? null : 'pin the image by digest: docker://<image>@sha256:<digest>';
  }
  const at = ref.lastIndexOf('@');
  if (at <= 0) return 'no @<ref>; pin a full commit SHA: <owner>/<repo>@<sha> # vX.Y.Z';
  const pin = ref.slice(at + 1);
  if (!SHA.test(pin)) {
    return `"@${pin}" is not a full commit SHA; pin <owner>/<repo>@<40-character sha> # vX.Y.Z`;
  }
  const version = comment.split(/\s+/)[0];
  if (!VERSION.test(version)) {
    return 'the SHA needs its release in a comment right after it ("# v1.2.3"), which Dependabot keeps current';
  }
  return null;
}

const files = yamlFiles(GITHUB_DIR);
const uses = usesLines(files);
const where = (u) => `${u.file}:${u.line}`;

test('.github/ has workflows that use actions', () => {
  assert.ok(
    files.some((f) => relative(GITHUB_DIR, f).startsWith('workflows')),
    'no workflow files under .github/workflows/'
  );
  assert.ok(
    uses.some((u) => u.ref && !u.ref.startsWith('./')),
    'no action references found under .github/; is the `uses:` pattern in this test still right?'
  );
});

test('every uses: line can be read', () => {
  const unreadable = uses.filter((u) => u.raw).map((u) => `${where(u)}: ${u.raw}`);
  assert.deepEqual(
    unreadable,
    [],
    'write each as `uses: <owner>/<repo>@<sha> # vX.Y.Z`: one line, block style, unquoted key'
  );
});

test('every action and remote workflow is pinned to a full commit SHA with its version', () => {
  const unpinned = uses
    .filter((u) => u.ref)
    .map((u) => ({ u, problem: pinProblem(u) }))
    .filter((x) => x.problem)
    .map(({ u, problem }) => `${where(u)}: ${u.ref}: ${problem}`);
  assert.deepEqual(unpinned, [], 'see "Pinned actions" in CONTRIBUTING.md for how to look up the SHA of a release');
});

test('each action is pinned to the same SHA and version everywhere', () => {
  const byAction = new Map();
  for (const u of uses) {
    if (!u.ref || pinProblem(u) || u.ref.startsWith('./') || u.ref.startsWith('docker://')) continue;
    const at = u.ref.lastIndexOf('@');
    const action = u.ref.slice(0, at);
    const pin = `${u.ref.slice(at + 1)} # ${u.comment.split(/\s+/)[0]}`;
    if (!byAction.has(action)) byAction.set(action, new Map());
    const pins = byAction.get(action);
    if (!pins.has(pin)) pins.set(pin, []);
    pins.get(pin).push(where(u));
  }
  const split = [...byAction]
    .filter(([, pins]) => pins.size > 1)
    .map(([action, pins]) => `${action}: ${[...pins].map(([pin, at]) => `${pin} (${at.join(', ')})`).join(' vs ')}`);
  assert.deepEqual(split, [], 'update every reference of an action together');
});

test('pinProblem accepts pins and rejects tags, short SHAs and missing versions', () => {
  const sha = '3d3c42e5aac5ba805825da76410c181273ba90b1';
  assert.equal(pinProblem({ ref: `actions/checkout@${sha}`, comment: 'v7.0.1' }), null);
  assert.equal(pinProblem({ ref: `owner/repo/.github/workflows/x.yml@${sha}`, comment: '1.2.3-rc.1' }), null);
  assert.equal(pinProblem({ ref: './.github/workflows/validate.yml', comment: '' }), null);
  assert.equal(pinProblem({ ref: `docker://alpine@sha256:${'a'.repeat(64)}`, comment: '' }), null);

  assert.match(pinProblem({ ref: 'actions/checkout@v7', comment: '' }), /not a full commit SHA/);
  assert.match(pinProblem({ ref: 'actions/checkout@v7.0.1', comment: 'v7.0.1' }), /not a full commit SHA/);
  assert.match(pinProblem({ ref: `actions/checkout@${sha.slice(0, 7)}`, comment: 'v7.0.1' }), /not a full commit SHA/);
  assert.match(pinProblem({ ref: `actions/checkout@${sha.toUpperCase()}`, comment: 'v7.0.1' }), /not a full commit SHA/);
  assert.match(pinProblem({ ref: 'actions/checkout', comment: '' }), /no @<ref>/);
  assert.match(pinProblem({ ref: `actions/checkout@${sha}`, comment: '' }), /release in a comment/);
  assert.match(pinProblem({ ref: `actions/checkout@${sha}`, comment: 'v7' }), /release in a comment/);
  assert.match(pinProblem({ ref: 'docker://alpine:3.20', comment: '' }), /by digest/);
});

test('the uses: pattern reads list items, keys, quotes and comments', () => {
  const sha = '3d3c42e5aac5ba805825da76410c181273ba90b1';
  const read = (line) => {
    const m = USES_LINE.exec(line);
    return m && { ref: m[2], comment: m[3] ?? '' };
  };
  assert.deepEqual(read(`      - uses: actions/checkout@${sha} # v7.0.1`), { ref: `actions/checkout@${sha}`, comment: 'v7.0.1' });
  assert.deepEqual(read(`        uses: 'actions/checkout@${sha}'  #v7.0.1  `), { ref: `actions/checkout@${sha}`, comment: 'v7.0.1' });
  assert.deepEqual(read('    uses: ./.github/workflows/validate.yml'), { ref: './.github/workflows/validate.yml', comment: '' });
  assert.ok(USES_KEY.test('      - uses: actions/checkout@v7 extra'));
  assert.equal(read('      - uses: actions/checkout@v7 extra'), null);
  assert.ok(!USES_KEY.test('      # uses: actions/checkout@v7'));
});

test('uses: in a flow mapping or with a quoted key is reported, not skipped', () => {
  const lines = (text) => {
    const dir = mkdtempSync(join(tmpdir(), 'action-pins-'));
    try {
      const path = join(dir, 'workflow.yml');
      writeFileSync(path, text);
      return usesLines([path]).map(({ file, ...rest }) => rest);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  assert.deepEqual(lines('      - { uses: actions/checkout@v7 }\n'), [
    { line: 1, raw: '- { uses: actions/checkout@v7 }' },
  ]);
  assert.deepEqual(lines('      - { name: x, uses: actions/checkout@v7 }\n'), [
    { line: 1, raw: '- { name: x, uses: actions/checkout@v7 }' },
  ]);
  assert.deepEqual(lines('      - "uses": actions/checkout@v7\n'), [{ line: 1, raw: '- "uses": actions/checkout@v7' }]);
  assert.deepEqual(lines("        'uses': actions/checkout@v7\n"), [{ line: 1, raw: "'uses': actions/checkout@v7" }]);
  // Comments and words that merely contain "uses" are no references.
  assert.deepEqual(lines('# reuses the original event\n      # uses: actions/checkout@v7\n      run: echo reuses:x\n'), []);
});
