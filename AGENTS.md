# AGENTS.md

Canonical context for AI coding agents working in this repository. Tool-specific
files (e.g. `CLAUDE.md`) import this file; point other agents (Cursor, Codex, …)
at it too.

## Project
A custom BPMN 2.0 / bpmn.io extension (`synthea:`) with a converter from BPMN to
Synthea modules (`extension/src/converter`) and automated conformance checks. Node 22 (from 22.12) or 24, ES modules.

- `extension/` — the extension: `model/` (moddle descriptor, values, generated XSD), `lint/` (bpmnlint plugin), `src/` (bpmn-js modules; `src/converter/` is the BPMN → Synthea converter with its CLI `bpmn2gmf`), `test/` (converter and extension tests, golden files).
- `examples/` — `valid/` and `invalid/`: abstract diagrams used as positive and negative validation fixtures; `lung-cancer/`: the real pathways (main pathway, three submodules and three DMN decision tables) that the converter is checked against (golden files); `drafts/`: the first draft diagrams (v0.1), kept to show where the models started, not checked; `consumer/`: a minimal app that installs the packed package (`npm run test:consumer`, CI).
- `tools/` — deterministic checkers, generators and build scripts; their exit code is the source of truth for pass/fail.
- `docs/ARCHITECTURE.md` + `docs/arc42/` — the architecture in arc42 chapters (same layout as the sister repositories); keep chapter 5 in step when building blocks change and chapter 7 when workflows or the deployment change.
- `skills/` — agent skills that orchestrate the checkers (see "Agent skills" below); `.claude/skills` and `.agents/skills` are symlinks to it.
- `docs-site/` — Astro + Starlight site (Pages root: overview and the guides from `docs/`, copied by `scripts/sync-docs.mjs`; not an npm workspace). `npm run site` builds the whole Pages site (docs, `demo/` at `/modeler/`, converter result at `/modules/`) into `site/`.
- `demo/` — private (non-published) bpmn-js modeler playground for trying the extension by hand; an npm workspace. NOT a pass/fail gate.
- `.devcontainer/` + `.github/workflows/pages.yml` — reproducible dev/Codespaces env, and the build and check of the whole Pages site (`tools/build-site.mjs`). The deploy is `pages.yml` on `main`: it runs after every green `validate` on `dev`, because the `github-pages` environment only allows `main`.

## Agent skills
`skills/<name>/SKILL.md` is the single source; Claude Code finds the skills through `.claude/skills`,
Codex and Copilot through `.agents/skills` (both symlinks to `skills/`). See `skills/README.md`.

- `bpmn-conformance`: when checking or changing a `.bpmn` file or the extension. Gate: `npm run validate`, `npm run lint:invalid`.
- `moddle-extension-review`: when changing `extension/model/synthea.json`. Gate: `npm run validate:diagram`.
- `synthea-update`: when moving to a new Synthea release. Gate: `npm run synthea:check -- <jar>`, `npm run validate`, `npm run synthea:smoke`.

## Always do
- Run `npm run validate` before proposing a commit or PR.
- Keep custom data in its own namespace; never reuse the `bpmn:` prefix for extension data.
- Treat `tools/` output as the decision. Do not declare conformance from your own reading of a diagram.
- Keep `devEngines` in `package.json` and the `node:` matrix in `validate.yml` on the same Node.js majors; `.nvmrc`, the dev container image and the `Dockerfile` name the one the repository runs on (*Node.js Versions* in `CONTRIBUTING.md`).
- Write documentation as the current state: no struck-through text, no "was wrong, now fixed", no build phases. History belongs to Git, the changelog and the ADRs.
- Name the Synthea version (`tools/synthea-version.json`) on every page a newcomer starts from; `extension/test/synthea-version.test.mjs` checks it. Limits of the tool go to one page, not into each topic page.

## Ask first
- Adding a runtime dependency (extensions should rely on `peerDependencies`).
- Changing the extension's `uri` or `prefix` (this breaks diagrams already in the wild).
- In the descriptor `extension/model/synthea.json`, which is released: renaming or removing a type or property, changing a default, adding a type, or adding a child element to a type. Older installations lose data, or stored files change their meaning ([Changing the Data Format After a Release](docs/concepts.md#changing-the-data-format-after-a-release)). Adding an optional attribute without a default needs no question.
- Editing files under `examples/invalid/` (they must keep failing lint).

## Never do
- Never report "XSD passed" as "extension valid" — the XSD does not cover `<extensionElements>`.
- Never hand-edit the version in `package.json` or `.release-please-manifest.json`; Release Please owns it.
- Never publish the package anywhere (it is `private`) without an explicit request.
- Never put details of a vulnerability that is not public yet, or a leaked secret, into an issue, a PR or a commit message; `SECURITY.md` says where to report it.

## Commits & releases
Use [Conventional Commits](https://www.conventionalcommits.org/): `fix:` → patch,
`feat:` → minor, `feat!:`/`BREAKING CHANGE:` → major (one level lower while below 1.0.0, see `CONTRIBUTING.md`). Release Please turns these
into a release PR; merging it tags a release. Nothing is published to npm. See `CONTRIBUTING.md`.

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
- Release version: `npm run versions` (every file that carries it agrees with `.release-please-manifest.json`; it only reads: report a mismatch, never fix it by hand)
- Changes in the template this repository was created from (needs the network, not part of `validate`): `npm run template:status` lists them and changes nothing; ask before running `npm run template:update`, and never edit `.template.json` by hand (`CONTRIBUTING.md`, *Changes in the Template*)
- BPMN → Synthea converter (`docs/bpmn2gmf-concept.md`): tests `npm test`; convert the real pathways (must pass, strict) `npm run convert:check`; write the modules `npm run bpmn2gmf -- examples/lung-cancer --out-dir out/modules` (`--fuse-gateways` for fewer Simple states, `--strict` to refuse incomplete modules); the golden files `extension/test/golden/` pin the converted modules (rewrite with `UPDATE_GOLDEN=1 npm test`); run them in a real Synthea (needs Java + the release jar, not part of `validate`) `npm run synthea:smoke -- <synthea-with-dependencies.jar>`
