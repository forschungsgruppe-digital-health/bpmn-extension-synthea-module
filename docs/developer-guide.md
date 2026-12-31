# Developer Guide: Start Here

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

For anyone who wants to change the extension, the lint rules or the converter. If you only want to model a pathway, start with the [Quickstart](quickstart.md) instead.

## 1. Know the Limits First

Read [Limitations](limitations.md) before you start. It tells you what the converter refuses, what it changes without asking and what no check covers, so you do not mistake a limit for a bug. The repository is a research prototype: the descriptor, the panel and the converter can change.

## 2. Set Up

You need Node.js 22 (from 22.22.2) or 24 (from 24.15); `npm ci` stops on any other version. The package itself runs on Node.js 22.12 or newer ([Node.js versions](continuous-integration.md#nodejs-versions)). Building the site (`npm run site`, `npm run check:pages`) needs 22.23.4 or newer, and on an older release npm stops with `EBADENGINE`. Java is only needed to run the converted modules in Synthea.

```bash
git clone -b dev https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module.git
cd bpmn-extension-synthea-module
npm ci
npm run demo        # the modeler with the extension, at http://localhost:5173/modeler/
npm run validate    # all checks; run it before every commit
```

Without Node: `docker compose up` serves the modeler. The test data script and Docker are described in the [Converter Overview](converter-overview.md).

## 3. Where Do I Change What?

| I want to … | Change | Then run |
|---|---|---|
| add a field or a type | `extension/model/synthea.json`, and its JSDoc type in `extension/src/core/element-types.mjs` (a test compares the two) | `npm run xsd:gen`, `npm run api:gen`, `npm run roundtrip`, `npm test` |
| add a value to a fixed choice | the enumeration in `extension/model/synthea.json`; the panel reads it from there (`extension/src/core/enums.mjs`). A condition type, a state type and the kinds of a probability, a value and a distribution also need their entry in a table of the code; the modules fail to load without it ([Updating Synthea](updating-synthea.md#one-place-per-value)) | `npm run xsd:gen`, `npm run api:gen`, `npm run lint:pack`, `npm test` |
| add a state type, or change what one needs | its entry in `extension/src/core/state-types.mjs` (elements, `synthea:` types, code systems, required fields, encounter); panel, converter and lint read it ([Updating Synthea](updating-synthea.md#one-entry-per-state-type)) | `npm test`, `npm run schema:gen`, `npm run lint:pack` |
| show it in the panel | the file of the section in `extension/src/properties-panel/groups/` (an entry from `makeTextEntry` / `makeSelectEntry` / `makeCheckboxEntry`), its row in [extension-matrix.md](extension-matrix.md). A new section is a file of its own there, a place in the list of `groups/index.js` (its order in the panel), an entry in `SECTION_OF` of `extension/test/modeler/panel-groups.test.mjs`, and its explanation, with the title in bold, in [modeling-guide.md](modeling-guide.md) | `npm test` (`UPDATE_GOLDEN=1 npm test` after an intended change of the sections or their order, then review `extension/test/modeler/panel-order.json`, and `panel-writes.json` next to it for the attribute each field writes), `npm run demo` |
| add a lint rule | a file in `extension/lint/bpmnlint-plugin-synthea/rules/`, an entry in its `index.js` (in `rules` **and** `configs.all.rules`), a fixture in `examples/valid/`, a case in `examples/invalid/invalid.bpmn` (an element that breaks the rule) and a line with the id of that element in the table of `extension/test/lint-every-rule.test.mjs` | `npm run lint:valid`, `npm run lint:invalid`, `npm run lint:pack`, `npm test` |
| write the field into the JSON | `extension/src/converter/emit.mjs` (per state type), `required` in `extension/src/core/state-types.mjs` if Synthea requires it, the row of its type in section A of [Conversion Rules](implicit-rules.md) (a new row for a new type), a test in `extension/test/convert.test.mjs` | `npm test`, `npm run convert:check` |
| change how a BPMN element maps to a state | [Conversion Rules](implicit-rules.md), `extension/src/converter/resolve.mjs`, `transitions.mjs` | `npm test` |
| support another DMN construct | `extension/src/converter/dmn.mjs`, [Conversion Rules](implicit-rules.md#decision-tables-dmn) | `npm test` |
| offer another example in the demo | the `.bpmn` file in `examples/lung-cancer/bpmn/` (the **Examples** menu lists every file there), its menu name in `EXAMPLE_LABELS` in `demo/src/main.js` | `npm run demo` |
| move to a new Synthea version | `tools/synthea-version.json` and the files in [Updating Synthea](updating-synthea.md) | `npm run synthea:check -- <jar>`, `npm run validate` |

## 4. The Checks

`npm run validate` is the gate and its exit code decides. It runs in two stages: `validate:diagram` (is the BPMN a valid input: lint, round trip, both XSDs, generated files up to date) and `validate:convert` (module schema, `npm test` with the golden files of the lung cancer pathway, strict conversion), with the package conventions and the JSDoc check in between. [Validator Overview](validator-overview.md) lists every step.

`npm run lint:invalid` is **expected to fail**: the diagrams in `examples/invalid/` prove that the rules fire. `npm test` checks this rule by rule (`extension/test/lint-every-rule.test.mjs`). The engine run `npm run synthea:smoke -- <jar>` is not part of `validate`; run it by hand after a change to the converter.

The XSD does not cover `<extensionElements>`, so "XSD passed" never means "extension valid".

## 5. Understand the Design

| Page | What you learn |
|---|---|
| [Concepts](concepts.md) | what a BPMN extension is and how moddle, XSD, lint and panel fit together |
| [Architecture](ARCHITECTURE.md) | goals, context, building blocks, runtime and deployment (arc42) |
| [What the Converter Does](converter-overview.md) | the stages of the converter and the [decisions behind them](converter-overview.md#design-decisions) |
| [Conversion Rules](implicit-rules.md) | which BPMN element becomes which Synthea state |
| [Extension API](extension-api.md) | register the extension in your own bpmn-js modeler, read the data in Node |
| [Type Reference](extension-api-types.md) | every `synthea:` type, generated from the descriptor |
| [Design Decisions](adr/) | why encounters are synthesized, why versions work as they do |

## 6. Contribute

Pull requests go to `dev` and are squash-merged; their title follows [Conventional Commits](https://www.conventionalcommits.org/), and Release Please builds the release pull request from it, so never change the version by hand. The namespace `uri` and `prefix` of the extension must not change, or diagrams already in use break. Details: [Contributing](../CONTRIBUTING.md). AI coding agents read [AGENTS.md](../AGENTS.md).
