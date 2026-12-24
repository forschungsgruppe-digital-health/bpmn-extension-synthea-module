# 7. Deployment View

_Shows where the parts run, how a change gets from a commit to the live site, and how a release
is made._

## From a Commit to the Live Site

```mermaid
flowchart TB
    DEV["<b>Developer</b><br/>local · dev container · Docker"]

    BR["<b>Branch dev</b><br/>the working branch"]

    VAL["<b>validate</b><br/>tests · lint · XSD<br/>consumer · Docker"]
    PB["<b>pages-build</b><br/>builds and checks<br/>the whole site"]
    RP["<b>release-please</b><br/>runs the checks, keeps<br/>the release PR up to date"]

    DP["<b>deploy-pages</b><br/>workflow on main<br/>builds the dev commit"]
    REL["<b>Tag and Release</b><br/>v‹version› on GitHub"]

    PAGES["<b>GitHub Pages</b><br/>/ · /modeler/ · /modules/"]

    DEV -- push --> BR
    BR --> VAL
    BR --> PB
    BR --> RP
    VAL -- green push run --> DP
    RP -- release PR merged --> REL
    DP -- deploys --> PAGES

    classDef dev fill:#f1f5f9,stroke:#64748b,color:#1e293b
    classDef ci fill:#dbeafe,stroke:#1d4ed8,color:#0b1f44
    classDef out fill:#dcfce7,stroke:#15803d,color:#0f2f1a
    class DEV,BR dev
    class VAL,PB,RP,DP ci
    class PAGES,REL out
```

Grey: where the work happens. Blue: GitHub Actions workflows. Green: what is published.

All work goes to `dev`; `main` holds only the deploy workflow. Every push to `dev` starts these
workflows; the last row follows the first:

| Workflow | File (branch) | What it does |
|---|---|---|
| `validate` | `.github/workflows/validate.yml` (dev) | Job `gate`: `npm run validate`, the negative lint test (`examples/invalid/` must fail) and `npm audit`, on Node 22 and 24. Job `consumer`: packs the package and installs it into `examples/consumer/`. Job `docker`: `docker compose up`, waits for the modeler on port 5173, runs the converter in the container. Job `validate`: passes only if all of them passed. Also runs on every pull request. |
| `pages-build` | `.github/workflows/pages.yml` (dev) | Builds the site with `tools/build-site.mjs` and checks it (paths, pages, links, conversion). Does not deploy. Also runs on every pull request. |
| `release-please` | `.github/workflows/release-please.yml` (dev) | Job `verify`: all checks of `validate.yml` on the pushed commit. Then opens or updates the release PR, or tags a merged one (see below). |
| `template-status` | `.github/workflows/template-status.yml` (dev) | Compares the repository with the template it was created from and keeps one issue about changes there ([Changes in the Template](../../CONTRIBUTING.md#changes-in-the-template)). It is no check and changes no files. |
| `deploy-pages` | `.github/workflows/pages.yml` (main) | Starts after every **green** `validate` run of a **push** to `dev`, checks out exactly that `dev` commit, builds the site and deploys it. Can also be started by hand ("Run workflow"); it then takes the tip of `dev`. |

**Why the deploy lives on `main`:** the `github-pages` environment allows deployments only from
`main`. A workflow that is started by `workflow_run` always runs from the default branch, so it may
deploy, while it builds the `dev` commit. The live site therefore always shows `dev`.

**Known limit:** GitHub starts `deploy-pages` by itself, and that start can come several minutes
after the green `validate` run (once about ten minutes, after a merge into `dev`). Until then the
site shows the previous build. If no deploy shows up at all, "Run workflow" on `deploy-pages`
starts it by hand. Allowing `dev` in the environment (*Settings → Environments → github-pages →
Deployment branches*, admin only) would let `pages-build` deploy directly and remove the chain.

## What Is Delivered

| Artifact | Where | How it is made |
|---|---|---|
| Documentation site | GitHub Pages, root `/` | `docs-site/` (Starlight) with the guides copied from `docs/` |
| Modeler | GitHub Pages, `/modeler/` | `demo/` built by Vite, with the extension, the bundled lint configuration and the converter |
| Converter result | GitHub Pages, `/modules/` | `tools/build-converter-site.mjs` converts `examples/lung-cancer/` and lists each module as JSON, with the report |
| Package | git tag / tarball | No version is on a registry yet. Until then consumers install it from git or as a file dependency; `npm run test:consumer` proves that this works. |
| Release | GitHub Releases | Tag `v‹version›` and the generated `CHANGELOG.md` |

## Release

1. Commits on `dev` follow Conventional Commits (`feat:`, `fix:`, `docs:` …).
2. `release-please` keeps one release PR open against `dev`. It raises the version in
   `package.json`, `.release-please-manifest.json`, the lint plugin, `synthea.json` and
   `synthea.xsd`, and writes `CHANGELOG.md`. The namespace URI (`…/synthea/1.0`) does not change.
3. The PR is opened by `github-actions[bot]`, so its checks wait for "Approve and run workflows".
4. Merging the PR into `dev` makes `release-please` tag the merge commit and create the GitHub
   Release, once a run of the checks on `dev` has passed. Nothing is published to npm.

Details and the rules for commit messages are in [CONTRIBUTING.md](../../CONTRIBUTING.md), the
decision in [ADR-0001](../adr/0001-versioning-and-release-please.md).

## Execution Environments

| Environment | Runs | Needs |
|---|---|---|
| Local | `npm run validate`, `npm run demo` (modeler on port 5173), `npm run site`, the converter CLI | Node 22; `xmllint` for the XSD checks |
| Dev container / Codespaces | the same; the modeler starts by itself on port 5173 | `.devcontainer/devcontainer.json` (Node 22 image, installs `xmllint`) |
| Docker | `docker compose up`: the modeler with hot reload; `docker compose run --rm testdata`: a FHIR test data set into `./out` | `Dockerfile` (Node 22, `xmllint`, Java 17), `compose.yaml` |
| GitHub Actions | the workflows above | `ubuntu-latest`, Node 22 (the checks also on 24) |
| GitHub Pages | the static site | nothing at run time: the modeler and the converter run in the browser |
| Synthea | `npm run synthea:smoke`, `tools/generate-testdata.sh`: runs the converted modules in the real engine | Java 17 and the Synthea jar (v4.0.0, downloaded once and cached) |

---

[← Architecture index](../ARCHITECTURE.md)
