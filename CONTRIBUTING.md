# Contributing

Thanks for contributing. This project enforces conformance automatically, so
most rules are checked for you — keep the pipeline green and follow the commit
convention.

Found a vulnerability that is not public yet, or a leaked secret? Report it
privately as described in [`SECURITY.md`](SECURITY.md), not in an issue or pull request.

## Development Setup

```bash
npm ci             # Node 22 (from 22.12) or 24 (the site build needs 22.23.4+); sets up the workspaces (lint plugin + demo)
npm run validate   # every automated check, see docs/validator-overview.md
npm run demo       # optional: interactive modeler playground at http://localhost:5173/modeler/
```

`npm run validate` runs every automated check in ten steps and two stages; the
full list, with what each step covers, is in
[docs/validator-overview.md](docs/validator-overview.md). The negative lint and the
engine run (`synthea:smoke`) run on their own. The commands you will use most:

| Command | Purpose |
|---------|---------|
| `npm run lint:valid` | `examples/valid/` and the real pathways in `examples/lung-cancer/` must pass lint |
| `npm run lint:invalid` | `examples/invalid/` must fail lint (negative test) |
| `npm run roundtrip` | extension data of the examples and of `examples/lung-cancer/` round-trips through `bpmn-moddle`, nothing lost or read as another value |
| `npm run xsd` | BPMN core of the examples and of `examples/lung-cancer/` validates against `BPMN20.xsd` |
| `npm run validate:diagram` / `validate:convert` | the two stages of `validate`: is the diagram a valid input (lint, round trip, both XSDs, type reference), then does the conversion work (module schema, `npm test` with the golden files, strict conversion); `validate` runs the conventions, the version check and the JSDoc check between them |
| `npm run xsd:gen` / `xsd:ext` | regenerate the extension XSD after a change to the descriptor; validate the examples and `examples/lung-cancer/` against BPMN core + that XSD (both checked in `validate`) |
| `npm run api:gen` | regenerate `docs/extension-api-types.md` after a change to the descriptor (checked in `validate`) |
| `npm run jsdoc:check` | every source file and exported symbol in `extension/src/` has JSDoc |
| `npm run lint:js` | ESLint over the JavaScript of the repository (`eslint.config.mjs`, the rules of bpmn.io): no unused import or variable, no undefined name, every import resolves, one formatting. `npm run lint:js -- --fix` corrects the formatting |
| `npm run types:check` | the JSDoc types in `extension/src/` fit the code (`tsc` with `checkJs`, `tsconfig.json`); nothing is compiled |
| `npm run conventions` | `package.json` follows the bpmn.io conventions (name, `type: module`, `bpmn-js` only as a peer dependency) |
| `npm run versions` | every file that carries the release version agrees with `.release-please-manifest.json`; it only reads |
| `npm test` | all tests: `extension/test/` (converter, lint rules, panel, golden files) and `tools/test/` (repository setup and tools; `npm run test:tools` runs only these) |
| `npm run convert:check` | the real pathways in `examples/lung-cancer/` convert strictly (`--strict`) |
| `npm run synthea:smoke` | (optional, needs Java) run the converted modules in a Synthea jar; not part of `validate` |
| `npm run demo` | (optional) interactive modeler playground — not a pass/fail gate |

The lint, the round trip and both XSD checks also take files or directories, for a diagram outside
`examples/`: `node tools/lint.mjs <path>...`, `npm run roundtrip -- <path>...`, `npm run xsd -- <path>...`,
`npm run xsd:ext -- <path>...`.

For every lint rule you add, add a positive fixture in `examples/valid/` **and**
a deliberately broken one in `examples/invalid/`.

## Pull Requests

- Branch from `dev`; keep PRs focused.
- `npm run validate` must pass locally before opening the PR.
- CI (`.github/workflows/validate.yml`) re-runs every check on the PR. Its last job, `validate`,
  passes only if every other job passed; it is the check to require in a branch rule.
- With a merge commit, Release Please reads every commit of the pull request and also its title, which
  GitHub writes into the merge commit. Give the title a type that the changelog shows
  (`changelog-sections` in `release-please-config.json`) only if it should be an entry of its own.
  With a squash merge only the title counts.
- Record non-obvious architectural decisions as an ADR under `docs/adr/`.

## Dependencies and Actions

### Lockfile

`npm ci` installs exactly the versions in the committed `package-lock.json`; CI, the `Dockerfile` and
the dev container install the same way. Add or change a dependency with `npm install` and commit
`package.json` and `package-lock.json` together. `docs-site/` has a lockfile of its own.

Dependabot (`.github/dependabot.yml`) opens weekly pull requests against `dev` for both lockfiles and
for the actions. GitHub reads that file from the default branch, so a change to it also goes to
`main`. `validate.yml` runs `npm audit --audit-level=high` on the root lockfile after the checks. A new
advisory can turn a pull request red that changed no dependency: run `npm audit` locally and update
the package in a `build(deps): …` commit.

### Pinned Actions

Every action in `.github/workflows/` is referenced by the full commit SHA of a release, with that
release in a comment (`uses: actions/checkout@<40-character sha> # v7.0.1`), because a tag can be
moved to other code. `npm test` (`tools/test/action-pins.test.mjs`) fails on a reference without a
SHA or without the comment, and when one action is pinned to two versions. To change an action by
hand, look up the commit of the full release tag and update every reference together:

```bash
gh api repos/actions/checkout/commits/v7.0.1 --jq .sha
```

Workflows get read-only rights (`permissions: contents: read`); a job that needs more declares it
itself. A checkout sets `persist-credentials: false` unless a later step pushes with git.

### Node.js Versions

`.nvmrc` holds the Node.js major the repository runs on (22): the workflows read it, and the dev
container image and the `Dockerfile` name the same one. `validate.yml` runs the checks on that
version and on 24. `npm test` (`tools/test/node-versions.test.mjs`) fails when these places differ,
so change them together.

`package.json` has two limits:

- **`devEngines`** lists the versions to work on this repository with, `^22.12.0 || ^24.0.0`. npm
  stops on any other. `validate.yml` tests exactly these majors, and the same test fails if the two
  lists differ. To work on a new version, add it to both.
- **`engines.node`** is the oldest version, `>=22`. It is published with the package, so it stays
  open: an application on a newer Node.js gets no warning.

### Changes in the Template

This repository was created from
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
Later changes there do not arrive by themselves:

- `npm run template:status` lists what the template has changed since the commit in `.template.json`,
  which of these files were changed here too, and which protections the files here lack. It changes
  nothing.
- The workflow `template-status` runs the same comparison on every push to `dev` and keeps one issue
  about it. Close the issue if the changes are not wanted: it stays closed until the template changes
  again. GitHub offers its weekly schedule and the manual start only for a copy of the workflow on
  the default branch.
- `npm run template:update` merges the changes on a new branch, without committing. This repository
  has moved far from the template, so most files conflict. Usually it is less work to take over by
  hand what fits and then to record that everything up to now has been looked at:

  ```bash
  npm run template:update -- --record
  ```

  Commit `.template.json` together with the changes; never edit it by hand. The guide of the template
  describes the
  [whole procedure](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#getting-later-template-changes).

## Commit Messages — Conventional Commits

Releases and version bumps are automated by
[Release Please](https://github.com/googleapis/release-please), which reads
[Conventional Commits](https://www.conventionalcommits.org/). Your commit
**type** determines the next [SemVer](https://semver.org/) version.

```
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

| Commit | Example | Release effect |
|--------|---------|----------------|
| `fix:` | `fix: serialise empty notes` | PATCH (`0.1.0` → `0.1.1`) |
| `feat:` | `feat: add severity attribute` | MINOR from 1.0; PATCH while pre-1.0 (`0.1.0` → `0.1.1`) |
| `feat!:` or `BREAKING CHANGE:` footer | `feat!: rename prefix` | MAJOR after 1.0; MINOR while pre-1.0 |
| `docs:` `chore:` `refactor:` `test:` `ci:` `build:` `style:` | `docs: clarify scope boundary` | no release |

While the package is below `1.0.0`, breaking changes bump the **minor** and
features bump the **patch** (configured via `bump-minor-pre-major` and
`bump-patch-for-minor-pre-major` in `release-please-config.json`). Remove those
flags once you cut `1.0.0`.

Force a specific version when needed with a `Release-As:` footer:

```
chore: release 1.0.0

Release-As: 1.0.0
```

## How a Release Happens

1. You merge Conventional Commits into `dev`.
2. Release Please opens (and keeps updating) a **release PR** that bumps the
   version in `package.json` and `.release-please-manifest.json` and writes the
   `CHANGELOG.md`.
3. When you merge that release PR, Release Please tags the commit and creates a
   GitHub Release.

Release Please runs only after all checks of `validate.yml` have passed on the pushed commit (job
`verify` in `release-please.yml`). If a check fails, that run tags nothing. After a transient failure,
such as a network error, re-run the failed jobs. Otherwise fix the cause on `dev`, but note that a
release that is still pending always gets its tag on the merge commit of its release PR: the next run
that passes sets it there, without the fix, which then comes with the following release. So merge a
release PR only after its own checks have passed.

After merging a release PR, run the checks again and update `docs/status.md` (date, version,
checked commit, open points) in a `docs:` commit. It belongs to the open issue "Project Status and Handover".

The package `@forschungsgruppe-digital-health/bpmn-extension-synthea-module` is **not on a registry
yet**: the release workflow has no publish step. A release is a tag and a GitHub Release with the
generated `CHANGELOG.md`. Until a version is published, consumers install the package from git or
as a file dependency (`npm run test:consumer` packs and installs it).

Never hand-edit the version in `package.json` or the manifest — let Release
Please own it.

### Before Release 1.0.0

From `1.0.0` on, a change to any of this breaks the projects that use the package and needs a major
version. So check it first:

- [ ] **Every import path in [The Extension API](docs/extension-api.md#what-the-package-provides)
      works in an application.** `npm run test:consumer` packs the package, installs it into a copy
      of `examples/consumer`, builds that app and runs `bpmn2gmf`. The example does not import every
      entry, so compare `exports` in `package.json` with that table by hand.
- [ ] **The lowest version of every peer range works.** No check does this. Install the packed
      package in an empty project with the lowest versions of `peerDependencies`, and try it there.
      Raise a range that does not hold.
- [ ] **Every export, option, event and service name is documented or removed.** By hand: what is
      not documented is still public once somebody uses it.
- [ ] **One user action is one undo step, and what a user adds can be removed.** By hand, in
      `npm run demo`: no test runs the properties panel in a modeler.
- [ ] **The data format is final:** prefix, namespace URI, types, attributes and defaults. Diagrams
      keep them for good. See
      [Changing the Data Format After a Release](docs/concepts.md#changing-the-data-format-after-a-release).

### Release Setup and Known Limits

- **Branch:** Release Please runs on a push to `dev` (`.github/workflows/release-please.yml`)
  and opens the release PR against `dev`. `main` carries no release workflow.
- **Tags:** `v<version>` (`include-component-in-tag: false`). `0.1.0` was never tagged, so the
  first release (`0.2.0`) lists every commit since the start and its compare link has no base.
- **Checks on the release PR:** the PR is opened by `github-actions[bot]` with `GITHUB_TOKEN`, so
  GitHub holds its `validate` run as *action required*. Approve the run in the PR before merging,
  or let an admin add a token secret (a fine-grained PAT or a GitHub App token with contents and
  pull-request write access) and pass it as `token:` to the action; runs then start by themselves.
- **Versions kept in sync:** `package.json`, `package-lock.json`, the manifest and the
  `extra-files` in `release-please-config.json` (lint plugin and its entry in the lockfile,
  descriptor, XSD). `npm run versions` compares them. A file that starts to carry the version goes
  into `extra-files`. Generated files must not repeat the version, or their drift check fails on the
  release PR.

