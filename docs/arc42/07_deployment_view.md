# 7. Deployment View

_Shows where the parts run, how a change gets from a commit to the live site, and how a release
is made._

## From a Commit to the Live Site

```mermaid
flowchart TB
    DEV["<b>Developer</b><br/>local · dev container · Docker"]

    BR["<b>Branch dev</b><br/>pull requests,<br/>squash-merged"]
    MAIN["<b>Branch main</b><br/>one pull request from dev<br/>per release round"]

    VAL["<b>validate</b><br/>tests · lint · XSD<br/>consumer · Docker"]
    RP["<b>release-please</b><br/>runs the checks, keeps<br/>the release PR up to date"]
    DP["<b>deploy-pages</b><br/>builds and checks<br/>the whole site"]

    REL["<b>Tag and Release</b><br/>v‹version› on GitHub"]
    REG["<b>Registries</b><br/>npmjs.com · GitHub Packages"]
    PAGES["<b>GitHub Pages</b><br/>/ · /modeler/ · /modules/"]

    DEV -- pull request --> BR
    BR --> VAL
    BR -- pull request --> MAIN
    MAIN --> VAL
    MAIN --> RP
    MAIN --> DP
    RP -- release PR merged --> REL
    REL -- pack · attest · publish --> REG
    DP -- deploys --> PAGES

    classDef dev fill:#f1f5f9,stroke:#64748b,color:#1e293b
    classDef ci fill:#dbeafe,stroke:#1d4ed8,color:#0b1f44
    classDef out fill:#dcfce7,stroke:#15803d,color:#0f2f1a
    class DEV,BR,MAIN dev
    class VAL,RP,DP ci
    class PAGES,REL,REG out
```

Grey: where the work happens. Blue: GitHub Actions workflows. Green: what is published.

Work goes to `dev` through pull requests. `main` is the release branch: it gets `dev` through one
squash-merged pull request per release round, and both the releases and the site come from it.
[Continuous integration](../continuous-integration.md) lists the workflows, what starts them and
the rules for changing them.

## What Is Delivered

| Artifact | Where | How it is made |
|---|---|---|
| Documentation site | GitHub Pages, root `/` | `docs-site/` (Starlight) with the guides copied from `docs/` |
| Modeler | GitHub Pages, `/modeler/` | `demo/` built by Vite, with the extension, the bundled lint configuration and the converter |
| Converter result | GitHub Pages, `/modules/` | `tools/build-converter-site.mjs` converts `examples/lung-cancer/` and lists each module as JSON, with the report |
| Package | npmjs.com and GitHub Packages, once the registry is turned on | `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`: the job `pack` of the release workflow packs it once, and the publish jobs upload that file ([Publishing](../publishing.md)). `npm run test:consumer` proves that the packed package installs and builds. |
| Release | GitHub Releases | Tag `v‹version›` and the generated `CHANGELOG.md` |

The lint plugin `bpmnlint-plugin-synthea` is private and not published; its rules are part of the
package (`./lint`).

## Release

[Releasing](../releasing.md) has the steps: bring `dev` into `main`, check the release pull request
that Release Please opens, merge it. The release raises the version in `package.json`,
`package-lock.json`, `.release-please-manifest.json`, the lint plugin, `synthea.json` and
`synthea.xsd`, and writes `CHANGELOG.md`. The namespace URI (`…/synthea/1.0`) does not change. The
decision is in [ADR-0001](../adr/0001-versioning-and-release-please.md).

## Execution Environments

| Environment | Runs | Needs |
|---|---|---|
| Local | `npm run validate`, `npm run demo` (modeler on port 5173), `npm run site`, the converter CLI | Node 24 or 22; `xmllint` for the XSD checks |
| Dev container / Codespaces | the same; the modeler starts by itself on port 5173 | `.devcontainer/devcontainer.json` (Node 24 image, installs `xmllint`) |
| Docker | `docker compose up`: the modeler with hot reload; `docker compose run --rm testdata`: a FHIR test data set into `./out` | `Dockerfile` (Node 24, `xmllint`, Java 17), `compose.yaml` |
| GitHub Actions | the workflows | `ubuntu-latest`, Node 24 (the checks also on 22) |
| GitHub Pages | the static site | nothing at run time: the modeler and the converter run in the browser |
| Synthea | `npm run synthea:smoke`, `tools/generate-testdata.sh`: runs the converted modules in the real engine | Java 17 and the Synthea jar (v4.0.0, downloaded once and cached) |

---

[← Architecture index](../ARCHITECTURE.md)
