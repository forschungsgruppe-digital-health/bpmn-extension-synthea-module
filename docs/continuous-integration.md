# Continuous integration

What runs on GitHub, the rules for changing it, and what to do when a dependency,
an action or Node.js needs an update. The comments in each workflow file explain
its details.

| Workflow | Runs on | Does |
|----------|---------|------|
| `validate.yml` | every pull request, every push to `main` or `dev` | Job `gate`, on Node 22 and 24: `npm run validate` ([what it checks](validator-overview.md)), the negative lint test (`examples/invalid/` must fail), `npm audit`, and the [publish check](publishing.md#2-run-the-publish-check) once publishing is on. Job `consumer`: packs the package, installs it into `examples/consumer/`, builds that and runs the converter, on Node 24 and on 22.12.0, the oldest version the package supports, and on Node 24 once more with the lowest version of every peer range. Job `docker`: `docker compose up`, waits for the modeler, runs the converter in the container. Its job `validate` passes only if all of them passed: this is the check the ruleset on `main` requires. |
| `pr-title.yml` | every pull request | Checks the [form of the title](../CONTRIBUTING.md#pull-requests). |
| `release-please.yml` | every push to `main` | Runs the same checks, then updates the release pull request or, after its merge, makes the [release](releasing.md). |
| `pages.yml` | every push to `main`, every pull request, or by hand | Opens the built modeler in headless Chromium and works with it (`npm run test:page -w demo`). Then builds the site with `tools/build-site.mjs` (guides, modeler, converter result) and checks its paths, pages and links. On `main` it then publishes the site to GitHub Pages; a pull request only builds it. |
| `template-status.yml` | every Monday, or by hand | Keeps one issue about [changes in the template](../CONTRIBUTING.md#changes-in-the-template). |

## The modeler page in a browser

`npm run test:page -w demo` builds the demo and runs `demo/test/modeler-page.test.mjs`: headless Chromium, driven by `playwright-core`, opens the built page. The tests name an element, convert, save, switch between files, close a changed file, reload, fill the browser storage, narrow the window and convert the lung cancer example. They are not part of `npm run validate`; `pages.yml` runs them. On your machine they need the browser once, which is a download: `npx playwright-core install --only-shell chromium`.

## How a release is published

`release-please.yml` keeps the code of the repository away from the right to
publish:

1. `verify` runs all checks on the commit.
2. `release-please` creates the tag and the GitHub Release. `release-pr` updates
   the next release pull request.
3. `pack` packs each package once. It cannot write anything, and it fails if the
   tag of the release does not fit the version it packs.
4. `attest` signs these files.
5. `publish-npm` and `publish-github-packages` check that they have the files of
   `pack`, and upload them. They run no code of the repository.

## Rules for workflows

- **Permissions:** `contents: read` at the top of each file. Give more only to the
  job that needs it, and say why in a comment.
- **Checkout:** always with `persist-credentials: false`.
- **Actions:** pinned to a full commit SHA, [see below](#pinned-actions).
- **Secrets:** `RELEASE_PLEASE_TOKEN` goes only to the jobs `release-please` and
  `release-pr`, `NPM_TOKEN` only to `publish-npm`, and none to `validate.yml`.
- **Names:** only `validate.yml` may have a job called `validate`. Keep its
  `if: always()`, because GitHub counts a skipped job as passed. Never start the
  name of a variable, secret or environment variable of your own with `GITHUB_`:
  GitHub reserves the prefix and refuses such a variable or secret.

## What a copy may change

This repository was created from
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template)
and shares its release process, not every file. `npm test` and
[`npm run template:status`](../CONTRIBUTING.md#changes-in-the-template) report when
`validate.yml` no longer does what a release relies on.

**Its own:**

- **The gate jobs** in `validate.yml`: `gate`, `consumer` and `docker`.
- **The tag:** `v1.2.3`, without the name of the package.
- `pages.yml` and `dependabot.yml`.

**The same as in the template:**

- `release-please.yml`, `pr-title.yml` and the tools they run. No other workflow
  publishes a package.
- Exactly one package in `release-please-config.json`, the root (`"."`). The
  other files that carry its version are its `extra-files`.
- `validate.yml` runs on every pull request, on a push to `main` or `dev` and
  when `release-please.yml` calls it. Its job `validate` needs every other job
  and fails unless all of them succeeded; none of them has `continue-on-error`.
  One of them runs `npm audit --audit-level=high`, and one the publish check, in the
  step of the template: its `if:`, `env:` and `run:`.
- The [rules for workflows](#rules-for-workflows), the two variables and the two
  environments of [Publishing](publishing.md).

## Updates

### Dependabot

Every week Dependabot opens pull requests against `dev`, for the lockfile of the
workspace, the one of `docs-site/` and the actions. Review them like any other.
Two kinds need more:

- **A new major version of a bpmn.io package:** the root and the demo should
  resolve one copy, so they come in one pull request. Check the modeler by hand
  (`npm run demo`).
- **A security update** opens against `main`. Change its base branch to `dev`. If
  `pr-title` rejects its title, write `build(deps): …`.

GitHub reads `.github/dependabot.yml` from `main` only, so a change to it takes
effect with the next pull request from `dev` into `main`.

### npm audit

CI fails on a known vulnerability rated high or critical. It can fail without any
change here, and it also stops a release. Run `npm audit` to see what it is, then
take the first of these that works:

1. Merge the open Dependabot pull request.
2. Run `npm update <package>`, or raise the range in `package.json`, in a pull
   request titled `build(deps): …`.
3. Add an `overrides` entry to the `package.json` next to the lockfile, if
   another package holds the old version. Remove it once that package takes the
   fixed one.

CI audits the workspace only; for the documentation site run `npm audit` in
`docs-site/`. Its `package.json` has one such entry: `svgo` 4.1.0 (through
`astro`) asks for versions of `css-select` and `css-what` with known
vulnerabilities. Remove it once `svgo` asks for `css-select` 7
([svgo#2349](https://github.com/svg/svgo/issues/2349)).

If there is no fixed version, open an issue before you lower `--audit-level` in
`validate.yml`.

### Pinned actions

A tag like `v7` can be moved to other code, a commit SHA cannot. Write the
release in a comment behind it, and change every use of an action together.
`npm test` (`tools/test/action-pins.test.mjs`) fails on a reference without a SHA
or without the comment, and when one action is pinned to two versions:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

To look up the SHA of a release:

```bash
gh api repos/actions/checkout/git/ref/tags/v7.0.1 --jq '.object.type + " " + .object.sha'
```

If the type is `tag`, look up its commit:

```bash
gh api repos/actions/checkout/git/tags/<sha from above> --jq '.object.sha'
```

### Node.js versions

`package.json` has two limits:

- **`devEngines`** lists the versions to work on this repository with,
  `^22.22.2 || ^24.15.0`. npm stops on any other. CI tests a current release of
  each of these majors. Each range starts where every package in
  `package-lock.json` can be installed: a development dependency may need a newer
  Node.js than the published package.
- **`engines.node`** is the oldest version the published package supports,
  `>=22.12`, the first one that loads an ES module with `require()`, as the lint
  rules do. It does not follow `devEngines`, because raising it is a breaking
  change. It stays open: an application on a newer Node.js gets no warning. The
  job `consumer` runs the packed package on its first version, 22.12.0. Nothing
  else would notice a function that this version lacks: `types:check` reads the
  types of a newer Node.js (`@types/node`), and the other jobs run on newer
  versions.

`.nvmrc` holds the version this repository runs on (24): the workflows read it,
and the dev container image and the `Dockerfile` name the same one. To work on a
new version, add it to `devEngines` and to the versions in `validate.yml`. To run
the repository on it, also change `.nvmrc`, the image in
`.devcontainer/devcontainer.json` and the one in the `Dockerfile`.
`npm test` (`tools/test/node-versions.test.mjs`) fails if these places differ, if a
package in `package-lock.json` does not accept the first version of a range, or if
one that is installed with the published package does not accept `engines.node`. If
an update of a development dependency needs a newer Node.js, raise the range in
`devEngines` first, here and on the pages that name it.

Support for Node 22 ends on 2027-04-30. Then remove it from `validate.yml` and
`devEngines`, set `engines.node` to `>=24`, run the job `consumer` on the first
version of that range and correct the documentation, in one pull request with
the title `feat!: require Node.js 24`. It is a breaking change for users.
