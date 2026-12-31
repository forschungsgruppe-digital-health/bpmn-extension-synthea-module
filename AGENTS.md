# AGENTS.md

Canonical context for AI coding agents working in this repository. Tool-specific
files (e.g. `CLAUDE.md`) import this file; point other agents (Cursor, Codex, …)
at it too.

## Project
A custom BPMN 2.0 / bpmn.io extension (`synthea:`) with a converter from BPMN to
Synthea modules (`extension/src/converter`) and automated conformance checks. Node 24 (`.nvmrc`, from 24.15) or 22 (from 22.22.2) to work here, ES modules; the published package supports Node 22.12 and newer (`engines.node`).
The package is `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`; the lint plugin `bpmnlint-plugin-synthea` is private, and its rules ship in the package as `./lint`.

- `extension/` — the extension: `model/` (moddle descriptor, values, generated XSD), `lint/` (bpmnlint plugin), `src/` (bpmn-js modules; `src/converter/` is the BPMN → Synthea converter with its CLI `bpmn2gmf`), `test/` (converter and extension tests, golden files; `test/modeler/` runs the panel and the modeling modules in a real modeler).
- `examples/` — `valid/` and `invalid/`: abstract diagrams used as positive and negative validation fixtures; `lung-cancer/`: the real pathways (main pathway, three submodules and three DMN decision tables) that the converter is checked against (golden files); `drafts/`: the first draft diagrams (v0.1), kept to show where the models started, not checked; `consumer/`: a minimal app that installs the packed package (`npm run test:consumer`, CI).
- `tools/` — deterministic checkers, generators and build scripts; their exit code is the source of truth for pass/fail.
- `docs/ARCHITECTURE.md` + `docs/arc42/` — the architecture in arc42 chapters (same layout as the sister repositories); keep chapter 5 in step when building blocks change and chapter 7 when workflows or the deployment change.
- `skills/` — agent skills that orchestrate the checkers (see "Agent skills" below); `.claude/skills` and `.agents/skills` are symlinks to it.
- `docs-site/` — Astro + Starlight site (Pages root: overview and the guides from `docs/`, copied by `scripts/sync-docs.mjs`; not an npm workspace). `npm run site` builds the whole Pages site (docs, `demo/` at `/modeler/`, converter result at `/modules/`) into `site/`.
- `demo/` — private (non-published) bpmn-js modeler playground for trying the extension by hand; an npm workspace. NOT a pass/fail gate.
- `.devcontainer/` + `.github/workflows/pages.yml` — reproducible dev/Codespaces env, and the build and check of the whole Pages site (`tools/build-site.mjs`): every pull request builds it, a push to `main` also publishes it.
- `docs/releasing.md`, `docs/publishing.md`, `docs/continuous-integration.md` — how a release is made, how the registries are set up, what runs on GitHub. They follow the template this repository was created from.

## Agent skills
`skills/<name>/SKILL.md` is the single source; Claude Code finds the skills through `.claude/skills`,
Codex and Copilot through `.agents/skills` (both symlinks to `skills/`). See `skills/README.md`.

- `bpmn-conformance`: when checking or changing a `.bpmn` file or the extension. Gate: `npm run validate`, `npm run lint:invalid`.
- `moddle-extension-review`: when changing `extension/model/synthea.json`. Gate: `npm run validate:diagram`.
- `bpmn-naming-publishing`: when editing `package.json`, preparing a release or turning publishing on. Gate: `npm run conventions`, `npm run versions`, `npm run publish:check`.
- `synthea-update`: when moving to a new Synthea release. Gate: `npm run synthea:check -- <jar>`, `npm run validate`, `npm run synthea:smoke`.

## Always do
- Run `npm run validate` before proposing a commit or PR.
- Keep custom data in its own namespace; never reuse the `bpmn:` prefix for extension data.
- Treat `tools/` output as the decision. Do not declare conformance from your own reading of a diagram.
- Keep `devEngines` in `package.json` and the `node:` matrix in `validate.yml` on the same Node.js majors, and start each range of `devEngines` at a version every package in `package-lock.json` accepts; `engines.node` is published and does not follow it; `.nvmrc`, the dev container image and the `Dockerfile` name the one the repository runs on ([Node.js versions](docs/continuous-integration.md#nodejs-versions)).
- Change dependencies with `npm install` or `npm update` on the Node version in `.nvmrc` (npm 11), and commit `package-lock.json` with `package.json`. Never edit, delete or ignore the lockfile.
- In `.github/workflows/`: `permissions: contents: read` for the workflow, more only on the job that needs it; `persist-credentials: false` on every `actions/checkout`; every action pinned to the full commit SHA of a release, with the release in a comment ([Pinned actions](docs/continuous-integration.md#pinned-actions) shows how to look it up; never guess it).
- Only `validate.yml` may have a job named `validate`: the ruleset on `main` requires a check of that name. Keep its `if: always()`, because a skipped job counts as passed, and keep it failing unless every other job passed. `npm test` checks [what else a release relies on](docs/continuous-integration.md#what-a-copy-may-change).
- Never start the name of a repository variable, a secret or an environment variable you define with `GITHUB_`: GitHub reserves the prefix and refuses such a variable or secret. `npm test` fails on one.
- Keep the publish jobs of `release-please.yml` free of repository code: a job that can publish checks out nothing but `.nvmrc`, installs no dependencies and runs no script of the repository. It publishes only the tarball of the `pack` job. Take a change to that file from the template; `npm test` guards its layout.
- Open pull requests against `dev`, with a title of the form `<type>[(scope)][!]: <description>` whose type fits the change: the pull request is squash-merged, and the title is the commit Release Please reads ([Pull Requests](CONTRIBUTING.md#pull-requests)).
- Write documentation as the current state: no struck-through text, no "was wrong, now fixed", no build phases. History belongs to Git, the changelog and the ADRs.
- Name the Synthea version (`tools/synthea-version.json`) on every page a newcomer starts from; `extension/test/synthea-version.test.mjs` checks it. Limits of the tool go to one page, not into each topic page.

## Ask first
- Adding a runtime dependency (extensions should rely on `peerDependencies`).
- Changing the extension's `uri` or `prefix` (this breaks diagrams already in the wild).
- In the descriptor `extension/model/synthea.json`, which is released: renaming or removing a type or property, changing a default, adding a type, or adding a child element to a type. Older installations lose data, or stored files change their meaning ([Changing the Data Format After a Release](docs/concepts.md#changing-the-data-format-after-a-release)). Adding an optional attribute without a default needs no question.
- Editing files under `examples/invalid/` (they must keep failing lint).

## Never do
- Never report "XSD passed" as "extension valid" — the XSD does not cover `<extensionElements>`.
- Never hand-edit anything Release Please owns: `.release-please-manifest.json`, `CHANGELOG.md`, and the release version in `package.json`, `package-lock.json`, the lint plugin's `package.json`, `extension/model/synthea.json` and `extension/model/synthea.xsd` (the `extra-files` in `release-please-config.json`). When another file starts to carry the version, add it there. If `npm run versions` fails, report the file or the version it names; never edit a version to make it pass. The only exceptions are the repairs in [When a release run fails](docs/releasing.md#when-a-release-run-fails), if you are asked for one.
- Never publish by hand or outside the release workflow, and never merge a release pull request or a pull request into `main`, without an explicit request.
- Never set the repository variables `NPM_PUBLISH` or `GH_PACKAGES_PUBLISH`, add or change `NPM_TOKEN`, or create or change the environments `npm` and `github-packages` without an explicit request.
- Never use `git merge -s ours` by hand; `npm run release:sync` brings `main` back into `dev`.
- Never put details of a vulnerability that is not public yet, or a leaked secret, into an issue, a PR or a commit message; `SECURITY.md` says where to report it.

## Commits & releases
Pull requests are squash-merged, so the **title** of the pull request is the
[Conventional Commit](https://www.conventionalcommits.org/) Release Please reads. Below `1.0.0`:
`fix:`/`perf:` → patch, `feat:` → minor, breaking (`<type>!:`, or a `BREAKING CHANGE:` paragraph in
any commit of the branch) → minor. From `1.0.0` on: patch, minor, major. `docs:`, `chore:`,
`refactor:`, `test:`, `ci:`, `build:` and `style:` alone make no release.

Release Please runs on `main`. `dev` reaches `main` through one squash-merged pull request whose
description lists every change (`npm run -s release:changes`, with `--release-as <version>` for a
release candidate); right after it, and after a release pull request, `npm run release:sync` brings
`main` back into `dev`. Follow [docs/releasing.md](docs/releasing.md). A release goes to npmjs.com
and GitHub Packages only where a repository variable turns the registry on
([docs/publishing.md](docs/publishing.md)).

## Commands
- Full check: `npm run validate` (two stages: `npm run validate:diagram`, then `npm run validate:convert`; `conventions`, `versions`, `jsdoc:check`, `lint:js` and `types:check` run between them)
- Lint, valid (must pass; covers `examples/valid/` and `examples/lung-cancer/`): `npm run lint:valid`
- Lint, invalid (must fail): `npm run lint:invalid`
- Round-trip: `npm run roundtrip`
- XSD core: `npm run xsd`
- Extension XSD (structure only; drift guard and validation run in `validate`): generate `npm run xsd:gen`, drift-guard `npm run xsd:gen:check`, validate `npm run xsd:ext`
- Generated type reference: `npm run api:gen` (drift guard `npm run api:gen:check`, in `validate`); JSDoc: `npm run jsdoc:check` (in `validate`)
- Static checks of the JavaScript (both in `validate`): ESLint `npm run lint:js` (`eslint.config.mjs`; `-- --fix` corrects the formatting), JSDoc types against the code `npm run types:check` (`tsconfig.json`, `extension/src/`). Do not switch a rule off or add `@ts-ignore` to get green; fix the code or the JSDoc
- A diagram outside `examples/` (the commands above never read it): `node tools/lint.mjs <path>...`, `npm run roundtrip -- <path>...`, `npm run xsd -- <path>...`, `npm run xsd:ext -- <path>...`; a path is a file or a directory, and one that does not exist fails
- What each step of `validate` covers: `docs/validator-overview.md`
- Bundled lint rules for the package: after a change to a rule, the converter or the descriptor run `npm run lint:pack` and commit `extension/lint/lint-config.js` (a test in `npm test` fails when it is stale)
- Conventions: `npm run conventions`
- Publish check (not part of `validate`; CI runs it once `NPM_PUBLISH` or `GH_PACKAGES_PUBLISH` is set): `npm run publish:check -- --npm <true|stage> --github-packages <true|false> --repository forschungsgruppe-digital-health/bpmn-extension-synthea-module --private false`
- Release helpers (both need `gh` and the network, and push nothing): `npm run -s release:changes` prints the commit override for the pull request from `dev` into `main`; `npm run release:sync` merges `main` back into `dev`
- Release version: `npm run versions` (every file that carries it agrees with `.release-please-manifest.json`, and after a release candidate somebody asked for the version; it only reads: report what it finds, never fix it by hand)
- Changes in the template this repository was created from (needs the network, not part of `validate`): `npm run template:status` lists them and changes nothing; ask before running `npm run template:update`, and never edit `.template.json` by hand (`CONTRIBUTING.md`, *Changes in the Template*)
- Panel (`extension/src/properties-panel/`) and modeling modules (`extension/src/*.js`): `npm test` runs them in a real bpmn-js modeler (`extension/test/modeler/`, jsdom as the DOM; a test takes the modeler from `startModeler()` in `modeler.mjs` and never imports bpmn-js itself). A new section of the panel needs its row in `docs/extension-matrix.md`, its title in bold in `docs/modeling-guide.md` and its entry in `SECTION_OF` of `panel-groups.test.mjs`. Coverage of `extension/src/` (not part of `validate`): `npm run test:coverage`
- Modeler page of `demo/` in a real browser (not part of `validate`; `pages.yml` runs it): `npm run test:page -w demo` builds the demo and runs `demo/test/` in headless Chromium. Never download the browser without being asked (`docs/continuous-integration.md`, *The modeler page in a browser*)
- BPMN → Synthea converter (`docs/converter-overview.md`): tests `npm test`; convert the real pathways (must pass, strict) `npm run convert:check`; write the modules `npm run bpmn2gmf -- examples/lung-cancer --out-dir out/modules` (`--fuse-gateways` for fewer Simple states, `--strict` to refuse incomplete modules); the golden files `extension/test/golden/` pin the converted modules (rewrite with `UPDATE_GOLDEN=1 npm test`); run them in a real Synthea (needs Java + the release jar, not part of `validate`) `npm run synthea:smoke -- <synthea-with-dependencies.jar>`
