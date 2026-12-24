# ADR-0005: Releases Come from `main` and Go to the Registries, as in the Template

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** the owner of the repository

## Context

Until version 0.2.2, Release Please ran on `dev`, pull requests were merged with merge commits, a
feature raised the patch version, and a release was a tag and a GitHub Release: the package was
private and reached no registry. The template this repository was created from releases in another
way, and so do the other repositories created from it. A way of its own here is one more thing to
know and to keep working.

## Decision

We release as the template does:

- `main` is the release branch. Work goes to `dev` through squash-merged pull requests whose title
  is the Conventional Commit; `dev` reaches `main` through one squash-merged pull request that lists
  every change.
- Below `1.0.0` a feature raises the minor version, as a breaking change does.
- The release workflow, its helper scripts and its checks are the files of the template.
- The package is published as `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`, to
  GitHub Packages and to npmjs.com, where a maintainer approves each version. The scope is the one
  of the repository's owner, which GitHub Packages requires.
- The lint plugin `bpmnlint-plugin-synthea` stays private: its rules load the converter and the
  value lists of the package, so they ship inside it, as the entry `./lint`.

[Releasing](../releasing.md), [Publishing](../publishing.md) and
[Continuous integration](../continuous-integration.md) describe how it works.

## Consequences

- One procedure for the template and its copies, and later changes of the template's release
  workflow can be taken over as they are.
- The new name breaks projects that use the package from git or as a file under the name
  `bpmn-js-synthea-extension`. On npmjs.com a name is taken for good with the first staged version.
- The site and the release show `main`, so a change on `dev` is public only after the next pull
  request into `main`.
- The tags stay `v<version>`, and [ADR-0001](0001-versioning-and-release-please.md) still holds: one
  version in every file, checked by `npm run versions`.

## Alternatives Considered

- **Keep releasing from `dev`** — rejected: the release workflow of the template and its helpers
  would need a variant of their own here.
- **`@forschungsgruppe-digital-health/bpmn-js-synthea-extension`** — rejected: the package is named
  after the repository, so one name leads to both.
- **Publish the lint plugin as a package of its own** — rejected for now: it would have to carry the
  converter and the value lists, or depend on the main package.
