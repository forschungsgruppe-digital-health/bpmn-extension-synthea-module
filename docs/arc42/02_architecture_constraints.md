# 2. Architecture Constraints

_Lists what was given before any design decision and limits the choices._

## Technical Constraints

| Constraint | Consequence |
|---|---|
| **BPMN 2.0 stays BPMN 2.0** | Extension data sits only in `extensionElements` under the `synthea:` namespace, never under `bpmn:`. A tool that does not know the extension can still open the diagram. |
| **The bpmn.io stack** | The extension is a moddle descriptor, a bpmn-js module and a bpmnlint plugin. `bpmn-js`, `diagram-js` and the properties panel are peer dependencies; the host application brings them. |
| **Synthea GMF is the target** | The output has to load in the Synthea engine (tested with v4.0.0). What GMF cannot express, such as boundary events, is rejected. |
| **Node 22, ES modules** | The package and its command line need Node 22.12 or later. Work on the repository itself needs Node 22 (from 22.22.2) or 24 (from 24.15), the versions the checks run on ([Node.js versions](../continuous-integration.md#nodejs-versions)). |
| **The converter also runs in the browser** | `convert.mjs` takes strings and returns objects and messages, without file access. |
| **Namespace URI is fixed** | `…/schema/synthea/1.0` changes only as a deliberate breaking change, because diagrams in use depend on it ([ADR-0001](../adr/0001-versioning-and-release-please.md)). |

## Organizational Constraints

| Constraint | Consequence |
|---|---|
| Conventional Commits and Release Please | Versions and the changelog are never edited by hand. |
| One package, published by the release workflow only | `@forschungsgruppe-digital-health/bpmn-extension-synthea-module` goes to npmjs.com and GitHub Packages ([Publishing](../publishing.md)); nothing is published by hand. |
| MIT license | See [LICENSE](../../LICENSE). |
| A new runtime dependency needs agreement | The same holds for a change of `uri` or `prefix` and for edits under `examples/invalid/` ([AGENTS.md](../../AGENTS.md)). |
| Repository rights | The `github-pages` environment allows deployments from `main` only, which shapes the deployment ([chapter 7](07_deployment_view.md)). |

## Conventions

| Convention | Where it is checked or described |
|---|---|
| Package names `bpmn-js-*` and `bpmnlint-plugin-*`, or a name in the scope of the repository's owner | `npm run conventions` |
| JSDoc on every file and exported symbol in `extension/src/` | `npm run jsdoc:check` |
| The JSDoc types fit the code; no unused import, no undefined name, one formatting | `npm run types:check`, `npm run lint:js` |
| Generated files (XSD, type reference, module schema) are not edited by hand | the drift checks in `npm run validate` |
| The exit code of the tools decides pass or fail | [AGENTS.md](../../AGENTS.md) |
| Non-obvious decisions are recorded as ADRs | [`docs/adr/`](../adr/) |

---

[← Architecture index](../ARCHITECTURE.md)
