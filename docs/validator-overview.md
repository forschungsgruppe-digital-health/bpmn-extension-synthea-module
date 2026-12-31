# What the Validator Does

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

`npm run validate` runs every automated check of this repository in one go. The exit code is the decision; do not judge conformance by reading a diagram. CI (`.github/workflows/validate.yml`) runs the same checks.

The checks follow the three levels of Kramer et al. 2025 ("Leveraging Generative AI to Enhance Synthea Module Development", arXiv:2507.21123): Level 1 is the structure and order of a module, Level 2 its clinical content against the source, Level 3 the simulated population. Everything described here is Level 1; the last section says what is not automated.

## Two Stages: The Diagram, Then the Conversion

`npm run validate` is two stages with a clear hand-over between them:

1. **`npm run validate:diagram`**: is the BPMN a valid input for the conversion? XML structure and the allowed values (BPMN core XSD and the extension XSD, which also fixes the choices of fields such as state type, time unit, operator), the semantic rules (lint, including the converter's own checks run before the conversion, see [lint-rules.md](lint-rules.md#converter-checks-as-lint)), and the round trip. The conversion has no say here, and nothing is written.
2. **`npm run validate:convert`**: does the conversion do the right thing with a valid diagram? The schema of the module JSON, the tests (`npm test`), the strict conversion of `examples/lung-cancer/` and its golden files.

The contract between the two is the first stage: a diagram that passes it converts without an error (`extension/test/lint-contract.test.mjs` tests this for the errors of the converter). The same first-stage checks run live in the modeler demo, so the author sees a problem while drawing; the conversion itself runs there only when the author presses **Convert to Synthea**.

## The Steps

`npm run validate` runs these in order. Steps 1 to 5 are stage one (the extension and the diagrams, and the generated type reference), steps 6 and 7 check the package and its source (conventions, JSDoc, ESLint and the type check of the JSDoc), steps 8 to 10 are stage two (the Synthea modules the converter generates).

### Extension and Diagrams

| # | Check | Command and files | What it covers |
|---|---|---|---|
| 1 | Lint | `lint:valid`: `tools/lint.mjs` with `extension/lint/bpmnlint-plugin-synthea/` (`index.js`, `lib/utils.js`, `rules/*.js`), configured by `.bpmnlintrc`, reads the descriptor `extension/model/synthea.json` | the 34 semantic rules for the `synthea:` data in `examples/valid/` and `examples/lung-cancer/`: the extension's own, the checks of the values in the fields (units of time, operators, ranges, code shapes), and the converter's checks run before the conversion (SYN-36, SYN-37, see [lint-rules.md](lint-rules.md#converter-checks-as-lint)). The same rules run live in the modeler demo |
| 2 | Round trip | `roundtrip`: `tools/moddle-roundtrip.mjs` | every example goes through `bpmn-moddle` and back; no warning may appear, and the diagram read again must equal the first one. Also fails when `bpmn-moddle` reads a value as another one (`negate="1"` as false, `probability="0,3"` as 0), and when a diagram in `examples/valid/` or `examples/lung-cancer/` has no `synthea:` data. This is the check that really covers `<extensionElements>` |
| 3 | XSD, core | `xsd`: `tools/validate-xsd.sh` | BPMN structure against the official BPMN 2.0 schema. Extension elements are not covered |
| 4 | XSD, extension | `xsd:gen:check`: `tools/moddle-to-xsd.mjs --check --strict` (generates `extension/model/synthea.xsd`); `xsd:ext`: `tools/validate-xsd-ext.mjs` | a schema generated from the moddle descriptor and the value lists in `extension/model/synthea.values.json` (the single sources); `--check` fails if the stored schema has drifted or does not compile, `--strict` if the generator cannot express a part of the descriptor. The structure (a nested condition under the tag the modeler writes, `synthea:condition`, or under the name of the field), every element under the tag of its type (`synthea:delayConfig`), the enumerations of the model (state type, condition type, encounter class, ...) and the fixed value lists (time units, operators, gender, race), booleans and numbers that are read as written. In `examples/invalid/` a value outside those lists is accepted, because the lint has to find it; the output names it. The lint covers meaning and everything that depends on another field |
| 5 | Type reference | `api:gen:check`: `tools/gen-extension-api.mjs --check` | `docs/extension-api-types.md` is generated from the moddle descriptor; fails if the page has drifted from it |
| 6 | Conventions and versions | `conventions`: `tools/check-package-conventions.mjs`; `versions`: `tools/check-versions.mjs` | the package name (in the scope of the repository's owner, or `bpmn-js-*`), the bpmn.io libraries only as peer dependencies, every import declared and every entry point in the tarball; every file that carries the release version agrees with the Release Please manifest, and Release Please bumps all of them; after a release candidate, somebody asked for the version ([Release candidates](releasing.md#release-candidates)) |
| 7 | JSDoc and static checks | `jsdoc:check`: `tools/check-jsdoc.mjs`; `lint:js`: `eslint`; `types:check`: `tsc` | every file in `extension/src/`, `extension/src/core/`, `extension/src/properties-panel/` and `extension/src/converter/` (no tests) starts with a JSDoc block that says what it is for, and every exported symbol has one with a description (a function also an `@param` per parameter). `lint:js`: ESLint (`eslint.config.mjs`, the rules of bpmn.io) over all JavaScript of the repository except generated files: an unused import or variable, an undefined name, an import that does not resolve, and the formatting. `types:check`: the TypeScript compiler reads `extension/src/` as JavaScript (`tsconfig.json`, `checkJs`) and fails where a JSDoc type does not fit the code |

Steps 1 to 4 also run on a diagram of your own, from the repository root. In a directory they check every `.bpmn` file, also in subdirectories, except names that start with a dot and linked directories. A path that does not exist, or a directory without a diagram, is an error:

```bash
node tools/lint.mjs my-diagrams/            # files or directories
npm run roundtrip -- my-diagrams/visit.bpmn
npm run xsd -- my-diagrams/visit.bpmn
npm run xsd:ext -- my-diagrams/visit.bpmn
```

"XSD passed" never means "extension valid": the XSD does not cover `<extensionElements>`. Checks 2 and 4 plus the lint do.

### Generated Synthea Modules

| # | Check | Command and files | What it covers |
|---|---|---|---|
| 8 | Module schema | `schema:gen:check`: `tools/gen-module-schema.mjs --check` (writes `extension/src/converter/module.schema.json` from `required-fields.mjs`) | the structure of every state; `--check` fails if the stored schema has drifted (see [Structure](#structure-of-a-module-the-json-schema)) |
| 9 | Tests | `test` (`npm test`): `extension/test/*.test.mjs` (with `helpers.mjs` and `lint-helper.mjs`), `extension/test/modeler/*.test.mjs`, `tools/test/*.test.mjs` | the converter in `extension/src/converter/`, the lint rules, the panel and the modeling modules in a real modeler, and the golden files of `examples/lung-cancer/` (see [Tests](#tests)); the setup of the repository and its tools |
| 10 | Converter check | `convert:check`: `extension/src/converter/cli.mjs examples/lung-cancer --check --strict` | `examples/lung-cancer/` converts strictly, nothing is written |

The converter checks its own output while it converts (`verify.mjs`, `verify-flow.mjs`, and `codes.mjs` for the code system of each state type). Steps 9 and 10 run those checks, and a module with an error is not written.

### Not Part of `validate`

- `lint:invalid` is the opposite of step 1: the files in `examples/invalid/` must keep failing. CI runs it as a separate step. It fails as long as one rule reports an error; that every rule still reports its case is part of step 9 (`lint-every-rule.test.mjs`).
- `npm audit --audit-level=high` runs in CI after the checks: known vulnerabilities in the dependencies of the root lockfile.
- `npm run synthea:smoke` (`tools/synthea-smoke.mjs`) starts the real Synthea engine (needs Java and `synthea-with-dependencies.jar`) and fails if Synthea cannot load a module or find a submodule.
- `npm run check:attributes` (`tools/check-attribute-usage.mjs`) lists which attribute names occur in which files. Synthea attributes have no namespace: the same name in two modules is the same attribute.

## Structure of a Module: The JSON Schema

`extension/src/converter/module.schema.json` is generated, never edited by hand (`npm run schema:gen` rewrites it). It is a second statement of the rules in `required-fields.mjs` (the required fields per state type are in `extension/src/core/state-types.mjs`), not an independent check; it exists so people who write or edit Synthea JSON without our converter can validate it (editors read a JSON Schema for completion and errors). `.vscode/settings.json` points VS Code at it for the modules in `extension/test/golden/`: opening one underlines a missing field and offers the state types while typing. This happens in the editor only; it changes no file and is no part of `validate`. For your own modules, add their path to `fileMatch`.

| In the schema | Left to the converter's checks (`verify.mjs`, `verify-flow.mjs`, `codes.mjs`) |
|---|---|
| module shape (`name`, `states`, a state named `Initial`) | transition targets exist, reachability from `Initial`, sub-modules exist |
| the state `type` is one the engine knows | probabilities sum to 1 |
| the required fields of each type; a list (`codes`) is not empty | the order of states (encounter scope, start before end) |
| exactly one transition per state, none on `Terminal` | attributes, and the code system per state type |

It was tried on the 536 modules shipped with Synthea 4.0.0: 535 are valid. The one that is not (`urinary_tract_infections`, state `Care Pathways`) is a `Simple` state without a transition, which is a defect in that module. The first run found 37 more, all caused by our own list being too strict, and `required-fields.mjs` was loosened for it: `distribution` (GMF v2) is a third choice next to `exact` and `range` on `Delay`, `Observation` and `Symptom`; `Observation` also allows `sampled_data` and `attachment`; an `Observation` with a `value_code` needs no `unit`. Nothing was made stricter. The schema does not demand that the `Initial` state has the type `Initial`, because `encounter/vitals` ships without it.

## Order of States: The Order Checks

`extension/src/converter/verify-flow.mjs` runs inside the converter (steps 9 and 10). The rules come from the States wiki and from the eight Level 1 checks of Kramer et al. Five of those checks existed before: path integrity (`STATE_UNREACHABLE`), transition completeness (`NO_TRANSITION`, `TERMINAL_HAS_TRANSITION`), existing sub-modules and targets (`SUBMODULE_NOT_FOUND`, `TRANSITION_TARGET_MISSING`), probabilities that sum to 1 (`DISTRIBUTION_SUM`, lint `probability-sum-valid`), and an EncounterEnd for every Encounter, which the converter derives from `encounterId`. A long Delay (a day or more after the last state of an encounter, a week or more inside it) ends the encounter there, so it does not keep one open for months, which Kramer et al. observed. The rules below are the rest. To see how many false alarms they give, they were run once over the 536 modules shipped in `synthea-with-dependencies.jar` (v4.0.0; 97 of them are not called by another module). This is a one-off measurement, not part of `validate`.

| Code | Level | Check in Kramer et al. | Shipped modules hit | What the hits are |
|---|---|---|---|---|
| `INITIAL_WITHOUT_WAIT` | warning | temporal logic: a Delay or Guard after `Initial` | 14 of 97 top-level | mostly diseases that start at birth on purpose (cystic fibrosis, renal dysplasia) and the generated `dental_idr` modules |
| `END_BEFORE_START` | warning | event timing: onset before end | 8 of 536 | an end state that no path from its start reaches (a modelling quirk, the engine ignores it) |
| `ENCOUNTER_REQUIRED` | warning | care delivery sequence: clinical states between Encounter and EncounterEnd | 3 of 536 | an Observation, Procedure or MedicationOrder on a path without an open encounter. The wiki says the engine raises an error; these modules do it anyway, so the engine may be more lenient than the wiki |
| `ENCOUNTER_NOT_ENDED` | note | clinical workflow: an EncounterEnd for every Encounter | 10 of 536 | an encounter still open at `Terminal` (wiki: only recommended, a wellness encounter needs none) |
| `GUARD_ATTRIBUTE_NEVER_SET` | note | attribute validity: assigned before read | 2 of 536 | attributes Synthea sets itself (`insurance_status`, `days_until_death`) |
| `END_START_MISSING`, `END_START_TYPE` | warning | state validity: referenced states exist | 1 of 536 | an end state that names a start state which does not exist |

Two checks are covered only in part. Attribute validity covers a Guard and the assign/referenced pairs (lint `referenced-by-attribute-matches-assign`), not attribute conditions in transitions, because Synthea sets some attributes itself and modules share them. Event timing covers Condition, Allergy, Medication, CarePlan and Device; a Symptom has no end state to pair.

`examples/lung-cancer/` produces none of these. All of them are warnings or notes, because a graph cannot see that two branches exclude each other.

## Tests

`npm test` runs every `extension/test/*.test.mjs`, `extension/test/modeler/*.test.mjs` and `tools/test/*.test.mjs`.

| File | Covers |
|---|---|
| `convert.test.mjs` | converter behavior and its error cases |
| `misread.test.mjs` | a boolean or number that `bpmn-moddle` reads as another value than the file says is an error |
| `matrix.test.mjs` | keeps [extension-matrix.md](extension-matrix.md) and the behavior of panel and converter together |
| `coverage.test.mjs` | which Synthea v4.0.0 state and transition classes the converter covers |
| `complete.test.mjs` | for every offered state type a fully filled example converts strictly and every state has all required fields |
| `schema.test.mjs` | the schema is not stale, accepts the converted `examples/lung-cancer/` modules, rejects eleven broken modules, and agrees with `missingFields()` for every state type |
| `verify-flow.test.mjs` | the order checks of `verify-flow.mjs` on plain module JSON: one module that passes and one that is reported per rule |
| `golden.test.mjs` | the `examples/lung-cancer/` files convert to exactly the modules in `golden/` |
| `lung-cancer.test.mjs` | two facts about the converted pathway: the treatment cycle never returns, every call of the anemia module follows an `EncounterEnd` |
| `lint-every-rule.test.mjs` | every lint rule reports its case in `examples/invalid/invalid.bpmn`, and no other element of that diagram |
| `demo-converter-panel.test.mjs` | the converter result in the modeler of the demo: the labels in the graph, names from a file never become markup, the line with the counts, and the result takes the focus and gives it back |
| `demo-toolbar.test.mjs` | in the toolbar of the modeler of the demo nothing with a changing text stands behind "Save .bpmn" |
| `demo-open-files.test.mjs` | the modeler of the demo asks before a file that is opened again replaces unsaved changes |
| `demo-session.test.mjs` | the modeler of the demo stores the open files per browser tab: reload, new and duplicated tab, "Close all", the number of stored sessions, a full storage and what the session says about it |
| `modeler/panel-groups.test.mjs` | in a real modeler: every BPMN element shows the sections that [extension-matrix.md](extension-matrix.md) marks with P, a section limited to state types shows for exactly those, and the sections follow the chosen state type, a decision and the switch "Documentation Only" |
| `modeler/panel-fields.test.mjs` | in a real modeler: typing writes the `synthea:` element and undo removes it, an emptied field (or a number field with only spaces) removes the attribute and creates nothing where there was none, text in a number field is not stored, a number outside its limits is stored with an error or a warning, a required field is marked |
| `modeler/demo-unsaved.test.mjs` | the modeler of the demo knows after undo, redo and another change whether the diagram is the saved one |
| `modeler/undo-steps.test.mjs` | in a real modeler: an edit is one undo step in every field of the panel, undo and redo give back exactly the diagram before and after it, the lint and the converter hear of it once, and the label of a flow stays where it is |
| `modeler/modeling.test.mjs` | in a real modeler, compared with bpmn-js alone: the palette and the replace menu (also of a boundary event) without the removed entries, every removed entry is one bpmn-js has, no intermediate event attached to a task or to the border of an expanded sub-process, `stateType="Initial"` on a new start event |
| `tools/test/action-pins.test.mjs` | every GitHub Action is pinned to the commit of a release |
| `tools/test/validate-workflow.test.mjs` | `validate.yml` keeps what the ruleset and a release rely on: the job `validate` cannot be skipped and passes only if every other job passed, and a job runs `npm audit` and the publish check |
| `tools/test/release-workflow.test.mjs` | the release workflow: no job that can publish checks out the repository, installs dependencies or runs its code; the steps that hand a release on are run against a simulated GitHub |
| `tools/test/check-publish.test.mjs`, `check-package-conventions.test.mjs` | the publish check and the conventions check report what would stop a release, and the pack step writes the tarball and the plan the publish jobs read |
| `tools/test/import-scanner.test.mjs` | the conventions check finds the imports in a source file, and none in a comment or a string |
| `tools/test/dev-and-main.test.mjs` | `release:changes` lists the changes of `dev` for the pull request into `main`, and `release:sync` brings `main` back without losing a change |
| `tools/test/doc-links.test.mjs` | every relative link between the Markdown files leads to a file and a heading that exist |
| `tools/test/moddle-to-xsd.test.mjs`, `moddle-to-xsd-cli.test.mjs`, `validate-xsd-ext.test.mjs` | the generated XSD accepts what bpmn-moddle writes and reads; the extension check rejects names the XSD does not declare |
| `tools/test/moddle-roundtrip.test.mjs` | the round trip reports lost and changed values, and nothing that is only spelled differently |
| `tools/test/target-paths.test.mjs`, `no-vacuous-pass.test.mjs` | the checks of the diagrams run on the files you name, and none passes without having read a diagram |
| `tools/test/check-versions.test.mjs`, `release-json-format.test.mjs` | the version check finds a file a release would leave behind, and a version after a release candidate that nobody asked for; the JSON files Release Please rewrites keep their layout |
| `tools/test/config.test.mjs`, `diagrams.test.mjs` | how the checks find the descriptor and the diagrams |
| `tools/test/template-changes.test.mjs` | the commands that compare this repository with its template and take changes over (skipped where git is missing) |
| `tools/test/node-versions.test.mjs` | `.nvmrc`, the workflows, the dev container and the `Dockerfile` name the same Node.js version |

### The Modeler Tests

The tests in `extension/test/modeler/` start a real bpmn-js modeler with the properties panel and the
extension, import a diagram, select elements and type into the fields. They run in Node.js like the
other tests, without a browser:

- `modeler.mjs` sets up the DOM with [jsdom](https://github.com/jsdom/jsdom) (a development
  dependency) and returns the modeler with what a test does in the panel (`select`, `sections`,
  `open`, `type`, `choose`). Import it before anything that imports bpmn-js.
- `resolve-hooks.mjs` resolves the imports of the bpmn.io libraries, which are written for bundlers
  (files without extension, directories, the `module` field), as a bundler would.
- `diagram.mjs` is the diagram of the tests: one element of every BPMN type the panel knows.

jsdom has no layout and no SVG geometry. The tests read the model, the rules and the entries of the
palette, the menus and the panel; where something is drawn and how it looks stays a matter for
`npm run demo`.

One test opens the built modeler page in a real browser (headless Chromium, driven by
`playwright-core`): `npm run test:page -w demo` builds the demo and runs `demo/test/`. It names an
element, converts and saves, reloads, and fills the browser storage. It is not part of `validate`; the
workflow `pages.yml` runs it for every pull request. It needs the browser once:
`npx playwright-core install --only-shell chromium` (a download).

`npm run test:coverage` runs the tests of `extension/test/` with the coverage report of Node.js for
`extension/src/`. It lists the panel and the modeling modules, because the modeler tests load them.
The report is for reading; it is not part of `validate` and has no threshold.

## What Is Not Automated

- **Level 2, clinical content against the source:** the author reviews the pathway by hand. Kramer et al. let an LLM score the module against a disease profile and put a requirement number on every state; we do neither.
- **Level 3, the simulated population:** comparing rates with real ones, as Chen et al. 2019 ("The validity of synthetic clinical data", BMC Med Inform Decis Mak 19:44) did, needs a reference value from the pathway author. Without one, a run through `synthea:smoke` that reports states and branches no patient reaches would be possible; it is not built. The paper is from 2018 and measures Synthea of that time, so its findings are a reason for Level 3, not a statement about Synthea v4.
- **Codes:** wrong SNOMED, LOINC and RxNorm codes belong to the FHIR mapping and the medical terminology extension; here only the code system per state type is checked.

## Sources

- Kramer, M. A., Mathur, A., Adams, C. E., & Walonoski, J. A. (2025). *Leveraging Generative AI to Enhance Synthea Module Development*. MITRE Corporation. arXiv:2507.21123. <https://arxiv.org/abs/2507.21123>. The three validation levels and the eight Level 1 checks.
- Chen, J., Chun, D., Patel, M., Chiang, E., & James, J. (2019). The validity of synthetic clinical data: a validation study of a leading synthetic data generator (Synthea) using clinical quality measures. *BMC Medical Informatics and Decision Making, 19*, 44. <https://doi.org/10.1186/s12911-019-0793-0>. An example of Level 3 with clinical quality measures.
- Walonoski, J., Kramer, M., Nichols, J., Quina, A., Moesel, C., Hall, D., et al. (2018). Synthea: an approach, method, and software mechanism for generating synthetic patients and the synthetic electronic health care record. *Journal of the American Medical Informatics Association, 25*(3), 230–238. <https://doi.org/10.1093/jamia/ocx079>.
- Synthea, v4.0.0: <https://github.com/synthetichealth/synthea>. The 536 shipped modules used for the measurements above come from its `synthea-with-dependencies.jar`.
- Synthea wiki, Generic Module Framework: States, the source of the required fields and of the encounter rules: <https://github.com/synthetichealth/synthea/wiki/Generic-Module-Framework%3A-States>.
- `synthea-llm`, the modules generated in Kramer et al. (the repository holds the modules, not the checks): <https://github.com/synthetichealth/synthea-llm>.
- Synthea module builder (checks input ranges only, see #8): <https://github.com/synthetichealth/module-builder>.
- OMG (2011). *Business Process Model and Notation (BPMN), Version 2.0*; the BPMN 2.0 XSD used in step 3 ships in `bpmn-moddle`.
- JSON Schema, draft-07: <https://json-schema.org/draft-07/schema>; validated in the tests with Ajv 8.
