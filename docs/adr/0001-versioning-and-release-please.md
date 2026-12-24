# ADR-0001: One SemVer Across All Extension Artifacts, Namespace URI Excluded

- **Status:** accepted
- **Date:** 2026-06-27 (Consequences amended 2026-12-24: changes of the data format under the same `uri`; which check enforces the one version)
- **Deciders:** maintainers

## Context

Release Please owns the package version (root `package.json` + the manifest).
The extension's data, however, lives in several artifacts that should agree on a
single version so a consumer can tell which release a file came from:

- the published package (`package.json`),
- the lint plugin (`extension/lint/bpmnlint-plugin-synthea/package.json`),
- the moddle descriptor (`extension/model/synthea.json`),
- the generated XSD (`extension/model/synthea.xsd`).

There is a trap: the moddle descriptor's namespace `uri`
(`https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0`) embeds a version, but that is the
**data-format contract** version. Auto-bumping it on every release would change
the XML namespace and break every diagram already in the wild (AGENTS.md lists
changing the `uri` under "ask first"). So the release SemVer and the namespace
contract version are two different things and must not be conflated.

## Decision

We keep **one SemVer** across the package, the lint plugin, the descriptor, and
the XSD, applied automatically by Release Please — and we leave the namespace
`uri` alone.

- The descriptor gains a `version` field (package SemVer, not the namespace).
- `tools/moddle-to-xsd.mjs` stamps `descriptor.version` into the generated XSD on
  a line annotated with `x-release-please-version`, so the XSD version always
  derives from the descriptor (and the drift guard `xsd:gen:check` ties them
  together).
- `release-please-config.json` lists `extra-files` so one release bumps, in
  lockstep: the lint-plugin `package.json` (json updater) and its entry in
  `package-lock.json` (json updater), the descriptor's
  `version` (json updater), and the XSD line (generic updater) — alongside the
  root `package.json` it already owned.
- The namespace `uri` is changed **by hand only**, as a deliberate breaking
  change to the data format (a new ADR when that happens).

## Consequences

- A reader of any artifact sees the same version. A check enforces it, Release
  Please does not: if it cannot find a path in `extra-files`, it only logs this
  and leaves the file at the old version. So `npm run versions` compares all
  places, on every pull request and before a release is tagged or published, and
  the drift guard fails if the XSD and the descriptor disagree.
- A new kind of file that carries the version must be added to `extra-files` by
  hand.
- The namespace stays stable across ordinary releases — diagrams keep parsing.
- The format can still change under the same `uri`, and no check sees it.
  [Changing the Data Format After a Release](../concepts.md#changing-the-data-format-after-a-release)
  lists which changes are safe and which lose data or need a new `uri`.
- Cost: the descriptor carries a `version` field that moddle ignores, and the XSD
  carries a version comment. Both verified harmless (round-trip is clean).

## Alternatives Considered

- **An `xml` updater on a schema `version` attribute** — rejected: release-please
  attribute/namespace handling is less certain than the generic text updater, and
  a silent miss would leave the XSD stale. The annotated comment + drift guard is
  more robust.
- **Separate Release Please components with the `linked-versions` plugin** —
  rejected as heavier (multiple changelogs/tags) than this repository needs; one
  component with `extra-files` keeps a single version, changelog, and tag.
