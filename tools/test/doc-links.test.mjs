// The links between the Markdown files of this repository, and the pages its
// code names.
//
// Every relative link must name a file or directory that exists and, with a
// "#fragment", a heading of that file. So does a link to this repository on
// GitHub (.../blob/main/<path>), the form a package's README needs, because
// npm shows it outside the repository.
//
// No file may link to a heading of the root README.md: a repository created
// from the template replaces that page (docs/using-the-template.md), and the
// links would break there.
//
// The files in docs/templates/ are written for the repository root, so their
// links are read from there.
//
// In this repository the guides are also pages of the published site
// (docs-site/scripts/sync-docs.mjs), and a link that starts with "/" is a path
// of that site, such as /modeler/. The site build checks those
// (tools/check-pages-build.mjs), not this test.
//
// Comments and messages in workflows and tools name a page by its path from the
// repository root, with the section as in a link: docs/releasing.md#some-heading.
// Such a page and heading must exist as well. This is checked in the template
// only: a repository created from it may have other pages.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_REPOSITORY, repositoryOf } from '../lib/versions.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** The lines of a Markdown text outside fenced code blocks and inline code. */
function prose(text) {
  let fence = null;
  return text.split(/\r?\n/).map((line) => {
    const mark = /^\s*(```+|~~~+)/.exec(line)?.[1];
    if (fence) {
      if (mark && mark.startsWith(fence)) fence = null;
      return '';
    }
    if (mark) {
      fence = mark;
      return '';
    }
    return line;
  });
}

/** The anchors GitHub gives the headings of a Markdown text, and those its HTML tags set. */
function anchors(text) {
  const seen = new Map();
  const result = new Set();
  for (const line of prose(text)) {
    for (const [, id] of line.matchAll(/<[a-z][^>]*\s(?:id|name)="([^"]+)"/gi)) result.add(id);
    const heading = /^#{1,6}\s+(.*?)\s*#*$/.exec(line)?.[1];
    if (heading === undefined) continue;
    const slug = heading
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
      .replace(/\s/g, '-');
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    result.add(n ? `${slug}-${n}` : slug);
  }
  return result;
}

/** The link targets of a Markdown text: [text](target), [name]: target and <target>. */
function targets(text) {
  // Joined, so a link whose text spans two lines is found; the text of inline
  // code is dropped, so `[a](b)` is no link.
  const body = prose(text).join('\n').replace(/(`+)(?:(?!\1)[\s\S])*?\1/g, '``');
  return [
    ...[...body.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
    ...[...body.matchAll(/^\s*\[[^\]]+\]:\s+<?([^\s>]+)>?/gm)].map((m) => m[1]),
    ...[...body.matchAll(/<(https?:[^\s>]+)>/g)].map((m) => m[1])
  ];
}

const TEMPLATES = 'docs/templates/';

/** What is wrong with the links of `files`, a map of paths to Markdown texts. */
function linkProblems({ files, exists, repository, sitePaths = false }) {
  const problems = [];
  const url = repository && `^https://github\\.com/${repository.replace(/[.]/g, '\\.')}`;
  const self = repository && new RegExp(`${url}/(?:blob|tree)/main/`, 'i');
  // The repository's front page shows README.md, so a fragment names one of its headings.
  const home = repository && new RegExp(`${url}/?#`, 'i');
  for (const [file, text] of files) {
    const template = file.startsWith(TEMPLATES);
    const from = template ? file.slice(TEMPLATES.length) : file;
    for (const target of targets(text)) {
      if (template && target.startsWith('{{')) continue;
      const local = repository ? target.replace(home, '/README.md#').replace(self, '/') : target;
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(local)) continue;
      if (sitePaths && target.startsWith('/')) continue;
      const [path, fragment] = decodeURI(local).split('#');
      const resolved = !path
        ? file
        : posix.normalize(path.startsWith('/') ? path.slice(1) : posix.join(posix.dirname(from), path)).replace(/\/$/, '');
      if (template && exists(TEMPLATES + resolved)) continue;
      // Read from /blob/main/, ../../issues is a page of the repository on GitHub.
      if (/^\.\.\/\.\.\/(?!\.\.)/.test(resolved)) continue;
      if (resolved.startsWith('../') || !exists(resolved)) {
        problems.push(`${file}: ${target} leads to ${resolved}, which does not exist`);
        continue;
      }
      if (!fragment) continue;
      if (resolved === 'README.md' && file !== 'README.md') {
        problems.push(`${file}: ${target} links to a heading of README.md, which a repository created from the template replaces; link to a page under docs/`);
      } else if (files.has(resolved) && !anchors(files.get(resolved)).has(fragment)) {
        problems.push(`${file}: ${target}: ${resolved} has no heading "#${fragment}"`);
      }
    }
  }
  return problems;
}

/** What is wrong with the pages that code names; `code` and `pages` map paths to texts. */
function referenceProblems({ code, pages }) {
  const problems = [];
  for (const [file, text] of code) {
    for (const [, page, fragment] of text.matchAll(/(?<![\w./:<>-])((?:docs\/[\w./-]+|AGENTS|CONTRIBUTING)\.md)(?:#([\w-]*))?/g)) {
      // One of the places GitHub looks for a security policy, not a page of this repository.
      if (page === 'docs/SECURITY.md') continue;
      if (!pages.has(page)) problems.push(`${file}: ${page} does not exist`);
      else if (fragment !== undefined && !anchors(pages.get(page)).has(fragment)) problems.push(`${file}: ${page} has no heading "#${fragment}"`);
    }
    for (const [words] of text.matchAll(/\b(?:docs\/[\w./-]+|AGENTS|CONTRIBUTING)\.md`?,\s+(?:(?:#|\/\/|\*)\s*)?["*]?[A-Z][a-z]+(?!\w*\.\w)/g)) {
      problems.push(`${file}: "${words.replace(/\s+/g, ' ')} …": write the section as <file>.md#<heading>`);
    }
  }
  return problems;
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const texts = (patterns) => new Map(
  globSync(patterns, { cwd: ROOT, exclude: (name) => /(?:^|[\\/])(?:node_modules|dist)$/.test(name) })
    .map((file) => file.split('\\').join('/'))
    .sort()
    .map((file) => [file, readFileSync(join(ROOT, file), 'utf8')])
);

test('every link between the Markdown files leads to a file and a heading that exist', () => {
  const files = texts(['*.md', '.github/**/*.md', '{demo,docs,examples,extension,skills,tools}/**/*.md']);
  // Release Please writes it, with links to GitHub only.
  files.delete('CHANGELOG.md');
  assert.ok(files.has('README.md') && files.has('docs/concepts.md') && files.has('extension/README.md'), [...files.keys()].join('\n'));
  const repository = repositoryOf(manifest);
  assert.deepEqual(linkProblems({ files, exists: (path) => existsSync(join(ROOT, path)), repository, sitePaths: true }), []);
});

test('every page and section that a workflow, a tool or the demo names exists', {
  skip: repositoryOf(manifest) !== TEMPLATE_REPOSITORY && 'a repository created from the template may have other pages'
}, () => {
  const code = texts(['.github/**/*.{yml,md}', '.devcontainer/*.json', 'tools/**/*.{mjs,sh}', '{demo,extension}/**/*.js']);
  assert.ok(code.has('.github/workflows/release-please.yml') && code.has('tools/check-versions.mjs') && code.has('demo/src/main.js'), [...code.keys()].join('\n'));
  // These hold pages and headings of their own, to test with.
  for (const file of ['doc-links', 'template-changes', 'check-package-conventions']) code.delete(`tools/test/${file}.test.mjs`);
  assert.deepEqual(referenceProblems({ code, pages: texts(['*.md', 'docs/**/*.md']) }), []);
});

test('reports a missing file, a missing heading and a link to a heading of README.md', () => {
  const files = new Map([
    ['README.md', '# Title\n\n[self](#title) [docs](docs/a.md#one--two) [dir](docs/)\n'],
    ['docs/a.md', [
      '# One & two', '## Dup', '## Dup', '```sh', '# not a heading', '[no link](nowhere.md)', '```',
      'Inline `[x](nowhere.md)` is no link, https://example.com/x.md#y is not ours.',
      '[home](../README.md) [dup](#dup-1) [two', 'lines](../README.md#title)',
      '[gone](b.md) [bad](#not-a-heading) [up](../../outside.md)',
      '[npm](https://github.com/Acme/x/blob/main/docs/a.md#dup) [npm2](https://github.com/acme/x/blob/main/docs/a.md#nope)',
      '[front](https://github.com/acme/x#title)'
    ].join('\n')]
  ]);
  files.set('docs/templates/README.md', '[a](docs/a.md#dup) [c](CITATION.cff) [self](#home)\n\n# Home\n\n[bad](a.md) [{{X}}]({{URL}})\n');
  const exists = (path) => files.has(path) || path === 'docs' || path === 'docs/templates/CITATION.cff';
  assert.deepEqual(linkProblems({ files, exists, repository: 'acme/x' }).map((p) => p.replace(/^docs\/a\.md: /, '')), [
    '../README.md#title links to a heading of README.md, which a repository created from the template replaces; link to a page under docs/',
    'b.md leads to docs/b.md, which does not exist',
    '#not-a-heading: docs/a.md has no heading "#not-a-heading"',
    '../../outside.md leads to ../outside.md, which does not exist',
    'https://github.com/acme/x/blob/main/docs/a.md#nope: docs/a.md has no heading "#nope"',
    'https://github.com/acme/x#title links to a heading of README.md, which a repository created from the template replaces; link to a page under docs/',
    'docs/templates/README.md: a.md leads to a.md, which does not exist'
  ]);
});

test('reports a page or a section that code names and that does not exist', () => {
  const pages = new Map([['docs/a.md', '# One & two\n'], ['CONTRIBUTING.md', '# Contributing\n']]);
  const code = new Map([['x.yml', [
    '# see docs/a.md#one--two, CONTRIBUTING.md and https://example.com/docs/b.md#x',
    '# docs/a.md#three', 'echo "(docs/b.md)"', '# (CONTRIBUTING.md, Pull', '# requests)', '# (docs/a.md,', '# One & two)',
    '# AGENTS.md, CLAUDE.md'
  ].join('\n')]]);
  assert.deepEqual(referenceProblems({ code, pages }), [
    'x.yml: docs/a.md has no heading "#three"',
    'x.yml: docs/b.md does not exist',
    'x.yml: AGENTS.md does not exist',
    'x.yml: "CONTRIBUTING.md, Pull …": write the section as <file>.md#<heading>',
    'x.yml: "docs/a.md, # One …": write the section as <file>.md#<heading>'
  ]);
});
