# What the Converter Does

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

An overview of `extension/src/converter/`: the pipeline, the decisions behind it and how to run it. The mapping rules are in [implicit-rules.md](implicit-rules.md); what a modeler has to draw is in [modeling-guide.md](modeling-guide.md).

**What it does:** turns BPMN pathway models that use the `synthea:` extension into Synthea Generic Module Framework (GMF) `.json` modules. The diagram stays the readable source; the JSON is the format the Synthea engine runs.

```bash
npm run bpmn2gmf -- examples/lung-cancer          # write the JSON modules to out/modules
npm run bpmn2gmf -- examples/lung-cancer --check  # convert and report, write nothing
```

| Option | Effect |
|---|---|
| `--out-dir <dir>` | where the JSON modules are written (default `out/modules`) |
| `--check` | run the whole conversion and report errors, warnings and notes, but write nothing |
| `--strict` | a required field that is missing is an error and the module is not written |
| `--fuse-gateways` | merge `Simple` states that exist only because of a gateway (output closer to hand-written modules) |

The exit code is 0 if everything was converted, 1 if an error or no `.bpmn` file was found, and 2 if the command line is wrong: an unknown option, `--out-dir` without a folder, or a path that does not exist. `--help` shows the usage.

The input is one or more `.bpmn` files with the `.dmn` files they use, or a folder that holds them (subfolders are read as well). Every process in a file, and every sub-process inside it, becomes a module of its own.

## Pipeline

`cli.mjs` is the command-line entry point and calls `convert.mjs`, which runs the stages in this order (`convertDefinitions`). Each stage is one file. *Documentation-only*, *Link events* and *Parallel / inclusive gateways* run while `ir.mjs` builds the intermediate form, so they happen before the state types are resolved. The code comments name a stage by its name in this table.

| # | Stage | File | What it does |
|---|---|---|---|
| 1 | Read | `parse.mjs` | loads the file with `bpmn-moddle` and the `synthea:` descriptor. `i18n:` and `cp:` (BPMN4CP) have no descriptor on purpose, moddle keeps them as generic elements. A file that cannot be parsed is `PARSE_FAILED`; parser warnings are reported as errors so nothing is lost silently. So is a boolean or number that `bpmn-moddle` reads as another value than the file says, such as `negate="1"` (read as false) or `probability="0,3"` (read as 0): `VALUE_MISREAD` |
| 2 | Intermediate form | `ir.mjs` | builds an intermediate representation (IR) of nodes, sequence flows and `synthea:` configuration, and drops what GMF does not need: layout, annotations, associations, i18n, BPMN4CP, data objects. Constructs GMF cannot express are errors with their own code that say what to draw instead (a boundary event is `BOUNDARY_EVENT_UNSUPPORTED`; the others are listed in [Limitations](limitations.md#1-the-converter-refuses-it)), any other unknown element is `UNSUPPORTED_ELEMENT`; a file without a process is `NO_PROCESS`. A sub-process becomes a module of its own, called through `CallSubmodule` |
| 3 | Documentation-only | `documentation.mjs` | an element with `synthea:DocumentationOnly` stays in the diagram but gets no state; its incoming flows are joined to its outgoing flow. Only tasks, gateways and intermediate events qualify, with at least one incoming and exactly one outgoing flow |
| 4 | Link events | `links.mjs` | a link throw event and the catch event with the same name are one jump drawn in two pieces. The pair is removed and the flows go straight to what follows the catch event. Paired by name, ignoring case and blanks; a missing name or two catches with one name are errors |
| 5 | Parallel / inclusive gateways | `gateways.mjs` | GMF has neither parallelism nor "any of these", so a split and its join are rewritten into a sequence. Parallel: the branches run one after the other in the order of the flows. Inclusive: a `Simple` state per branch decides with the condition or probability of its flow. Structured blocks only (one way in and out per branch, one join of the same kind), nested blocks are rewritten from the inside out |
| 6 | State type and name | `resolve.mjs` | the state type is explicit on `synthea:stateTypeConfig` or derived: start → `Initial`, end → `Terminal`, timer → `Delay`, gateway → `Simple` (with a `GuardConfig` → `Guard`), call activity and sub-process → `CallSubmodule`. Each kind of element allows a fixed set only (a start event only `Initial`, an end event `Terminal` or `Death`). A task without a type (`STATE_TYPE_REQUIRED`) or with an unknown one (`STATE_TYPE_UNKNOWN`) is an error, there is no guessing. A duplicate state name is renamed with a warning (`STATE_NAME_DUPLICATE`); the lint rule `unique-element-names` prevents it before |
| 7 | Encounters | `encounters.mjs` | the diagram has no `Encounter` states, only `encounterId` tags on clinical states ([ADR-0003](adr/0003-encounter-context-implicit-scoping.md)). The stage derives `Encounter` and `EncounterEnd`: the tagged states and all nodes between them are the span, untagged states then keep the encounter open until a boundary (long `Delay`, `Terminal`, `Death`, `CallSubmodule`, another encounter), and it ends right after the last state that uses it. A delay of a week or more between two tagged states, or of a day or more after the last one, ends it. Errors: incomplete code, missing `encounterId`, wellness together with a class, contradicting values in a group, an encounter that spans a sub-process boundary |
| 8 | Conditions and codes | `conditions.mjs`, `codes.mjs` | `synthea:Condition` becomes the GMF condition object: numbers become numbers, `true` and `false` booleans, the rest stays text. Entities are named by an attribute or by a code, never both, and a code is always system, code and display. A condition without a field Synthea needs is an error (see below). `codes.mjs` maps code-system URIs (SNOMED, LOINC, RxNorm, CVX, …) to the names Synthea expects and defines which systems each state type accepts |
| 9 | Emit states | `emit.mjs` | builds the JSON of each state without its transition, with the conditions and codes of the stage before. An end state (`ConditionEnd`, `MedicationEnd`, …) is matched with its start: an explicit attribute link wins, otherwise the nearest matching start upstream |
| 10 | Transitions | `transitions.mjs` | the outgoing flows of each state become `direct_transition`, `distributed_transition` (probabilities, the last flow without a value takes the remainder) or `conditional_transition` (conditions; the flow without one is the fallback and should be the gateway's default flow, otherwise a warning `TRANSITION_FALLBACK_NOT_DEFAULT`), see table C in [implicit-rules.md](implicit-rules.md). Errors: more than one flow without probability or condition, probability and attribute together, an attribute without default, an invalid condition |
| 11 | Fuse gateways | `fuse.mjs` | only with `--fuse-gateways`. Removes `Simple` states that exist only for a gateway: pass-through gateways (joins) and gateways entered from one state, whose branching moves onto that state. A conditional state whose branches lead into probability gateways becomes one `complex_transition`. Kept as drawn: `Simple` tasks, gateways with several predecessors, gateways a `PriorState` condition refers to |
| 12 | Verify and write | `verify.mjs`, `required-fields.mjs`, `layout.mjs`, `write.mjs` | `verify.mjs` checks the JSON: `Terminal` has no transition, every other state has one, targets exist, distributions sum to 1 and states are reachable from `Initial` (warnings), called sub-modules exist, no cycles between them. `verify-flow.mjs` adds the order checks on the JSON (a wait after `Initial`, encounter scope, start before end, Guard attributes); [validator-overview.md](validator-overview.md) lists them with the check of Kramer et al. 2025 each one comes from and how often they fire on Synthea's own modules. `required-fields.mjs` holds the required fields per state type from the Synthea wiki (a JSON Schema is generated from it, see [validator-overview.md](validator-overview.md)); a missing one is reported, never guessed (without `--strict` the state gets a remark `bpmn2gmf: not complete, …`). `layout.mjs` decides where each module is written and gives every `CallSubmodule` that path ([File Names and Wrong Calls](#file-names-and-wrong-calls)). `write.mjs` writes; a module with an error is not written |

Problems are collected by `diagnostics.mjs` on three levels: **errors** stop a module from being written, **warnings** and **notes** are only reported. Every message has a code, the module and the `element`: its id, or the name of the state it became (the checks of *Verify and write* work on the JSON). Where `element` is not the id of an element in the diagram, `elementId` is: the element a state was made from, the flow whose condition it is, or the first element of the encounter an `Encounter` was made for. The lint, the canvas and the panel use it, so a message is on its element also when that has no name or shares it with another one.

When the intermediate form is complete, before *State type and name*, `convert.mjs` checks the numbers and the units of time of the diagram against `extension/src/core/ranges.mjs`, the limits the properties panel and the lint use as well. A value Synthea cannot use is an error with the element and the field in the message: `VALUE_OUT_OF_RANGE` (a probability, a probability default or a reaction severity outside 0 to 1, a negative delay, a negative age in an Age condition or time of "within" in a PriorState condition, a delay or value range whose low value is above the high value) and `TIME_UNIT_UNKNOWN` (a unit that is not one of years, months, weeks, days, hours, minutes, seconds; checked for a Delay, a prescription, an Age condition, "within" of a PriorState condition and the value of a Death or Procedure state). A number that is only implausible is the warning `VALUE_IMPLAUSIBLE` (a negative number of refills, a dosage of 0, a standard deviation below 0). A negative time until death and a negative duration of a procedure are among these warnings on purpose: the Synthea wiki does not say that Synthea rejects them, so the module is written, also with `--strict`.

A number is a finite decimal number (`3`, `0.25`, `1e3`). Other text in a number field is an error and never becomes a number in the module: `Infinity`, `1e999` and `0x10` as the value of a delay are `DELAY_CONFIG_INVALID`, and a number attribute the parser reads as another value is `VALUE_MISREAD`. "within" of a PriorState condition needs its quantity and its unit together (`CONDITION_INVALID` otherwise).

A condition needs every field its type has in Synthea; without one, Synthea stops with an exception or decides by something nobody set (a symptom without a value is compared with 0). A missing field is the error `CONDITION_INVALID`, which names the type and all its missing fields: the operator, the value or the unit, the name of what is tested, the number of `At Least` and `At Most`, the sub-conditions of a combinator. Not needed are the value with the operators `is nil` and `is not nil`, and `since` and "within" of a PriorState condition; a Date condition needs a year or a month. An operator Synthea does not know (`=>`) is `CONDITION_OPERATOR_UNKNOWN`. Both hold for the condition of a flow, the one of a guard and every sub-condition, whose message starts with its position (`Sub-condition 2 of "And": …`). The fields and operators per type are in `extension/src/core/condition-types.mjs`.

The properties panel checks the same limits while typing, field by field: the limits of a number, a range that runs backwards and a unit of time. The values in the cells of a DMN decision table are not checked against these limits. That the probabilities of a gateway sum to 1 stays a warning (`DISTRIBUTION_SUM`): Synthea's own lung cancer module has a sum of 0.99805.

Business rule tasks with a DMN decision are expanded after the check of the values and before *State type and name* (`dmn.mjs`, [Conversion Rules](implicit-rules.md#decision-tables-dmn)).

When the states of a module are built, `convert.mjs` gives a `Death` state drawn as an end event a transition to the module's `Terminal` state; if there is none, one is added (note `TERMINAL_SYNTHESIZED`).

## Design Decisions

| Topic | Decision | Why |
|---|---|---|
| Fields Synthea requires | never guessed: a state without one is reported (`REQUIRED_FIELD_MISSING`) | a guessed value would look like a modeled one |
| State names | the BPMN name as written, and `Initial` for the start event. An element without a name becomes `<stateType>_<id>`, a second one with the same name gets `_<id>` (warning `STATE_NAME_DUPLICATE`) | no heuristics, the same result on every run; Synthea needs the name `Initial` and unique names in a module |
| `targetEncounter` | holds the `encounterId` of the group, and the converter writes the name of that group's `Encounter` state. A group with no or with several `Encounter` states is an error | the `Encounter` states are not in the diagram, so nobody can type their names |
| Boundary events | refused (`BOUNDARY_EVENT_UNSUPPORTED`); a death after some time is a `Death` state with a time | GMF has nothing that interrupts a state |
| Encounter codes | attributes of `EncounterContext`, the same in the whole `encounterId` group; a code with a part missing is an error (`ENCOUNTER_CODE_INCOMPLETE`) | Synthea requires `codes` for an encounter that is no wellness visit |
| Types of values | a numeric text becomes a number, `true` and `false` a boolean, the rest stays text; `is nil` and `is not nil` write no value | the descriptor stores every value as text, and the modeler sets no type |
| Strictness | a plain conversion reports a missing required field and writes the module with a remark; `--strict` makes it an error. `npm run validate`, CI and the lint are strict | a draft can be converted and looked at, a pathway that is merged is complete |
| Codes in conditions | `Observation` and the `Active …` conditions name what they test by an attribute or by `codeSystem`, `code` and `codeDisplay` (all three), never both | Synthea finds an entry by its code where no attribute holds it |

## File Names and Wrong Calls

The name of a file is the name of its module: without folders and extension, `-` written as `_` (`anemia-submodule.bpmn` gives `anemia_submodule`). It is the file name of the JSON and what a `CallSubmodule` refers to, so it has to mean the same on every system. This holds for `bpmn2gmf` and for `convert` of `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter` alike:

- **A name that is no module name** is the error `MODULE_NAME_INVALID`, and no module of that file is written. A module name has the letters a to z and A to Z, digits, `_` and `.`, and does not start with `.`. A file name with a space, an umlaut or a colon (`My pathway.bpmn`, `Übersicht.bpmn`) has to be renamed; this also applies to a diagram opened in the demo.
- **Two files that give the same module name** are the error `MODULE_NAME_DUPLICATE`, which names both files; none of the modules is written. `a/m.bpmn` and `b/m.bpmn` are such a pair, also `Asthma.bpmn` and `asthma.bpmn` (upper and lower case are not told apart, as on Windows and macOS), and a file named like the module of a sub-process of another file (`main-check.bpmn` next to a sub-process "Check" in `main.bpmn`).
- **The same file given twice** to `bpmn2gmf` (`bpmn2gmf a/m.bpmn a/m.bpmn`, or a directory and a file inside it) is read once. `convert` itself does not compare paths: two inputs with the same `path` are two files with one module name, so a caller passes each file once.
- **A wrong call of `convert`** throws a `TypeError` instead of returning a message, because it is a mistake of the calling program and not of a diagram ([Extension API](extension-api.md), section "Convert in Your Own Code").

**Where a module is written.** Synthea runs every file directly in its modules directory as a module of its own, for every patient, and treats only files in a subfolder as submodules. So a module that nobody calls is written to `<name>.json`, and each module it calls to `<name>/<called module>.json`, below the first module that reaches it. Every `CallSubmodule` gets that path; nothing has to be changed in the diagram. The `name` inside the JSON is the name of the process, or the file name when the process has none.

The options and the result of `convert`, with the fields of a module, are described in the [Extension API](extension-api.md), section "Convert in Your Own Code".

## Golden Files

The files in `examples/lung-cancer/` are converted together and strictly, and each module must equal its file in `extension/test/golden/` (`golden.test.mjs`, part of `validate`). A change that alters a module fails there; if it is intended, `UPDATE_GOLDEN=1 npm test` rewrites the files and the diff shows what changed.

The comparison with Synthea's own lung cancer modules (by content and state by state) is kept on the branch `upstream-comparison`; it is not part of `dev`. What it found is in the [lung cancer example](../examples/lung-cancer/README.md#comparison-with-syntheas-own-module).

## Your Own Pathway

No checkout of this repository is needed: Node.js 22.12 or newer converts the pathway, Java 17 or newer runs Synthea. Put the `.bpmn` and `.dmn` files of one pathway into a folder of their own; the files in it may call each other. `synthea-with-dependencies.jar` is a file of the [Synthea release v4.0.0](https://github.com/synthetichealth/synthea/releases/tag/v4.0.0).

```bash
# my-pathway holds all .bpmn and .dmn files; the main pathway is hypertension.bpmn
npx @forschungsgruppe-digital-health/bpmn-extension-synthea-module@rc my-pathway --strict --out-dir out/my-pathway
java -jar synthea-with-dependencies.jar -d out/my-pathway -m hypertension -p 100
```

- **Convert.** An error names the element and says what to do, and a module with an error is not written. A warning is a hint: for a `ConditionOnset` right after `Initial` it says that every patient gets the condition at birth, which is fine for a submodule that another module calls. Which element needs which fields is in the [modeling guide](modeling-guide.md). In a checkout, `npm run bpmn2gmf -- my-pathway --strict --out-dir out/my-pathway` is the same call.
- **Run.** `-d` is the folder with the modules, `-p` the number of patients. `-m` names the main module; without it, Synthea adds its own diseases. The patients are in `output/fhir`.
- **One output folder per pathway.** The converter does not delete the modules of an earlier run.
- **From the browser.** **Download JSON** in the modeler saves one module. Put the main module into a folder, and the modules it calls into a subfolder with the name of the main module ([File Names and Wrong Calls](#file-names-and-wrong-calls)).

## Run the Modules in Synthea

In a checkout, a script does both steps for a pathway folder. It needs Java and Node; it downloads the pinned Synthea v4.0.0 jar (about 200 MB) once into `~/.cache/bpmn-extension-synthea` (or `SYNTHEA_CACHE_DIR`) and checks its SHA-256:

```bash
tools/generate-testdata.sh out                                   # examples/lung-cancer/, 1000 patients, seed 7, ages 45-65
tools/generate-testdata.sh out --dir my-pathway --population 1000 --seed 3 --age 45-65
tools/generate-testdata.sh out --force-diagnosis                 # only for the lung cancer module: every patient is diagnosed
docker compose run --rm testdata                                 # the same in Docker, writes to ./out
```

The FHIR bundles are in `out/out/fhir`, the converted modules in `out/modules`. `SYNTHEA_JAR=<path>` uses a jar you already have (no download and no hash check). With the same options it produces the same patients on every machine and in Docker (the script fixes the time zone to UTC; without that, the host time zone shifts the simulated dates); the file contents differ only in time stamps.

The script is a thin wrapper around `tools/synthea-smoke.mjs`, which it calls with `--keep`. That lower-level command checks that Synthea loads the modules and finds the submodules, and can show which submodules were entered:

```bash
npm run synthea:smoke -- <path to synthea-with-dependencies.jar>
npm run synthea:smoke -- <path to the jar> --force-diagnosis                      # every patient takes the disease and treatment path
npm run synthea:smoke -- <path to the jar> --force-diagnosis --trace-submodules   # shows which submodules were entered
```

Neither is part of `validate`.

## Try It Without a Checkout

- **Convert to Synthea** in the modeler (`npm run demo`, `docker compose up`, or the published site)
  runs this converter in the browser on the open diagram: graph of the states and transitions, JSON, and
  the messages grouped by kind with an explanation (`extension/src/converter/explanations.mjs`). The
  messages also appear on the element (a **C** badge) and in the properties panel, in the list
  **Problems** and under the field to change. It is the same code as the command line;
  `extension/test/browser-parity.test.mjs` bundles the converter for the browser and checks that it
  gives the same modules and messages, which also fails on any Node-only import in the core.
- **Converter Result** (`modules/` on the published site, `npm run convert:site` locally) lists the
  JSON modules and the report that `tools/build-converter-site.mjs` made from `examples/lung-cancer/`,
  with `build.json` (the commit it was built from). `tools/build-site.mjs` runs it while it builds the
  site and checks the site with `tools/check-pages-build.mjs`; the site is published on every push
  to `main`.

## The Version in the Output

Every module the converter writes carries a `remarks` entry that names the Synthea version it was built against ("... built against Synthea v4.0.0."). A file that is passed on therefore says which Synthea it was made for. The version comes from `extension/src/converter/synthea-target.json`; [Updating Synthea](updating-synthea.md) lists where to change it.

Every module also carries `gmf_version: 2`, the highest version of the Generic Module Framework that Synthea v4.0.0 accepts. The engine only uses it to refuse newer modules.

## Opening the Modules in the Synthea Module Builder

The [Synthea Module Builder](https://synthetichealth.github.io/module-builder/) opens the converted modules: **Open Module**, then drop the `.json` file or use **Paste JSON**. Checked by hand on 2026-12-23 with the four modules of the lung cancer example: no warning, and what **Download** would save is the text the converter wrote. This is not part of `validate` or CI.

- **One file at a time.** A `CallSubmodule` state shows the path of its submodule, but the builder does not open the submodule from there, and the column "Module" of its list "Related Modules" stays empty for it (for Synthea's own modules too). Open each file of the pathway separately.
- **Rename a downloaded submodule.** The builder names the file after the module's `name`, not after the file you opened: `symptom_check_submodule.json` ("Symptom Check") is saved as `symptom_check.json`. Give it its old name and folder back, or the `CallSubmodule` path no longer finds it.
- **Changes do not come back.** There is no import from Synthea to BPMN ([Limitations](limitations.md#4-cannot-be-modeled)). Use the builder to look at a module; change the diagram and convert again.

## Related

- [validator-overview.md](validator-overview.md): the checks that `npm run validate` runs, including `npm test` with the golden files and `convert:check`.
- [lint-rules.md](lint-rules.md): the lint rules that check the `synthea:` data before it reaches the converter.

## Limits

What the converter refuses, changes or does not check is in [Limitations](limitations.md).
