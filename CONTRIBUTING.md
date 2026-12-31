# Contributing

Thanks for contributing. This project enforces conformance automatically, so
most rules are checked for you — keep the pipeline green and follow the commit
convention.

Found a vulnerability that is not public yet, or a leaked secret? Report it
privately as described in [`SECURITY.md`](SECURITY.md), not in an issue or pull request.

For maintainers: [Releasing](docs/releasing.md) has the steps of a release,
[Publishing](docs/publishing.md) the setup of npmjs.com and GitHub Packages, and
[Continuous integration](docs/continuous-integration.md) what runs on GitHub.

## Development Setup

```bash
npm ci             # Node 24 (from 24.15; `nvm install`) or 22 (from 22.22.2; the site build needs 22.23.4+); sets up the workspaces (lint plugin + demo)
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
| `npm run conventions` | the package follows the bpmn.io conventions (name, `type: module`, the bpmn.io libraries only as peer dependencies, every import declared, every entry point in the tarball) |
| `npm run versions` | every file that carries the release version agrees with `.release-please-manifest.json`, and after a release candidate somebody asked for the version; it only reads |
| `npm test` | all tests: `extension/test/` (converter, lint rules, panel, golden files), `extension/test/modeler/` (the panel and the modeling modules in a real bpmn-js modeler, with jsdom as the DOM) and `tools/test/` (repository setup and tools; `npm run test:tools` runs only these) |
| `npm run test:coverage` | (optional) the tests of `extension/test/` with a coverage report for `extension/src/`; not part of `validate` |
| `npm run convert:check` | the real pathways in `examples/lung-cancer/` convert strictly (`--strict`) |
| `npm run synthea:smoke` | (optional, needs Java) run the converted modules in a Synthea jar; not part of `validate` |
| `npm run demo` | (optional) interactive modeler playground — not a pass/fail gate |

The lint, the round trip and both XSD checks also take files or directories, for a diagram outside
`examples/`: `node tools/lint.mjs <path>...`, `npm run roundtrip -- <path>...`, `npm run xsd -- <path>...`,
`npm run xsd:ext -- <path>...`.

For every lint rule you add, add a positive fixture in `examples/valid/` **and**
a deliberately broken element in `examples/invalid/invalid.bpmn`, with a line for it
in the table of `extension/test/lint-every-rule.test.mjs`.

## Pull Requests

1. Branch from `dev`, and open the pull request against `dev`. Keep it focused.
2. Run `npm run validate` before you push. CI (`.github/workflows/validate.yml`)
   runs every check again.
3. Give the pull request a title of the form
   `<type>[(scope)][!]: <description>`, for example
   `fix(lint): reject blank categories`.

Pull requests are squash-merged: each becomes one commit with this title, and
[Release Please](https://github.com/googleapis/release-please) reads the title to
decide which version is released:

| Type | Below `1.0.0` | From `1.0.0` on |
|------|---------------|-----------------|
| `fix`, `perf` | patch | patch |
| `feat` | minor | minor |
| any type with `!`, for a breaking change | minor | major |
| `docs`, `chore`, `refactor`, `test`, `ci`, `build`, `style`, `revert` | no release | no release |

The check `pr-title` tests the form, not whether the type is right. If it fails,
edit the title, and the check runs again. It rejects the title `Revert "…"` that
GitHub suggests: write `revert: …`.

Write the commits on your branch as you like, with one exception: a paragraph
that starts with `BREAKING CHANGE:` makes the whole pull request breaking.

If you merge: keep the title GitHub fills in, and never merge while `pr-title`
has failed or has not run.

Record non-obvious architectural decisions as an ADR under `docs/adr/`. Never
edit a release version or `CHANGELOG.md`: Release Please writes them. Only
[When a release run fails](docs/releasing.md#when-a-release-run-fails) names
repairs by hand.

## Dependencies and Actions

### Lockfile

`npm ci` installs exactly the versions in the committed `package-lock.json`; CI, the `Dockerfile` and
the dev container install the same way. Add or change a dependency with `npm install` and commit
`package.json` and `package-lock.json` together. `docs-site/` has a lockfile of its own.

Never edit `package-lock.json` by hand. If CI fails on `npm audit`, your change
may not be the cause: [npm audit](docs/continuous-integration.md#npm-audit) says
what to do.

### Workflows

[Continuous integration](docs/continuous-integration.md) has the rules for
workflows, and what to do when Dependabot, an action or Node.js needs an update.

### Changes in the Template

This repository was created from
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
Later changes there do not arrive by themselves:

- `npm run template:status` lists what the template has changed since the commit in `.template.json`,
  which of these files were changed here too, and which protections the files here lack. It changes
  nothing.
- The workflow `template-status` runs the same comparison every week and keeps one issue about it.
  Close the issue if the changes are not wanted: it stays closed until the template changes again.
- `npm run template:update` merges the changes on a new branch, without committing. This repository
  has moved far from the template, so most files conflict. Usually it is less work to take over by
  hand what fits and then to record that everything up to now has been looked at:

  ```bash
  npm run template:update -- --record
  ```

  Commit `.template.json` together with the changes; never edit it by hand. The guide of the template
  describes the
  [whole procedure](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#getting-later-template-changes).

## Releases

Release Please turns the merged pull requests into a release pull request on
`main`; merging it tags the release and sends the package to the registries
that are turned on.
[Releasing](docs/releasing.md) has the steps, also for a release candidate and
for [what to check before `1.0.0`](docs/releasing.md#before-you-release-100).
