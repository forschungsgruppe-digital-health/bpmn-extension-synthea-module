# 6. Runtime View

_Shows how the building blocks of [chapter 5](05_building_block_view.md) work together in the
main scenarios._

## Scenario 1: Modeling with Live Checks

The modeler changes an element; the lint runs again and its messages appear in the properties
panel, under the field they belong to.

```mermaid
sequenceDiagram
    autonumber
    actor M as Modeler
    participant P as Properties panel<br/>(SyntheaPropertiesProvider)
    participant B as bpmn-js
    participant L as bpmn-js-bpmnlint<br/>(synthea rules)
    participant D as SyntheaDiagnostics

    M->>P: sets a value, e.g. a probability
    P->>B: updates the synthea: data of the element
    B->>L: elements.changed
    L->>L: runs all rules on the diagram
    L->>D: linting.completed (issues)
    D->>P: propertiesPanel.setDiagnostics
    P-->>M: message under the field and in "Problems"
```

The fields also check their own value while the modeler types (`fieldValidation.js`), before the
lint runs. The limits of the numbers, the ranges and the units of time are in one module (`core/ranges.mjs`)
that the fields, the lint and the converter all ask; it also says what text is a number. The values of the fixed choices and the groups of state types have one source in the same way (`core/enums.mjs`, `core/state-types.mjs`, `core/condition-types.mjs`, `core/choices.mjs`). Two lint rules (`converter-errors`, `converter-warnings`) run the converter's checks on
the diagram, so a problem the converter would report shows up while modeling.

## Scenario 2: Converting in the Modeler

The modeler clicks "Convert to Synthea". The converter runs in the browser on the open diagram and
on the other opened files, because a main pathway calls its submodules.

```mermaid
sequenceDiagram
    autonumber
    actor M as Modeler
    participant CP as Converter panel<br/>(demo)
    participant B as bpmn-js
    participant C as convert()
    participant F as SyntheaConverterFeedback<br/>(/converter-feedback)
    participant D as SyntheaDiagnostics

    M->>CP: Convert to Synthea
    CP->>B: saveXML (current diagram)
    CP->>C: convert(all opened files)
    C-->>CP: modules and messages
    CP-->>M: graph, JSON and messages per module
    CP->>F: show(diagnostics, { module, modules })
    F->>D: setConverterMessages (messages of the open diagram)
    D-->>M: messages in the panel
    F->>D: resolve: elementId or element → element of the diagram
    F-->>M: outline and "C" badge on the elements with an error or a warning
```

The next change of the diagram, or opening another one, removes the result. `SyntheaConverterFeedback`
then fires `synthea.converterFeedback.changed`, and the status in the toolbar of the demo follows
this event.

A message of the converter names an element by id. If it is about a state, `element` is the name of
the state and `elementId` the id of the element it was made from. For a message without an id,
`resolve` looks for the one element with that name. A module with errors is shown with its messages
but has no JSON to download.

## Scenario 3: Converting on the Command Line and in CI

```text
npx bpmn2gmf examples/lung-cancer --out-dir out/modules
```

1. `cli.mjs` reads every `.bpmn` and `.dmn` file of the folder and its subfolders.
2. `convert()` runs the stages of [chapter 5](05_building_block_view.md#converter-building-block)
   for each file and links the modules: a module that another one calls is a submodule.
3. `write.mjs` writes the top modules into the output folder and the submodules into a subfolder
   named after the caller (Synthea treats only files in a subfolder as submodules).
4. A module with errors is not written; the exit code is 1 if there was any error. `--strict` also
   turns required fields that the extension cannot express yet into errors.

`npm run validate` runs the same converter with `--check --strict` on the lung cancer pathway and
compares the result with the golden files in `extension/test/golden/` (`npm test`).

## Scenario 4: Generating Test Data with Synthea

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant G as generate-testdata.sh
    participant S as synthea-smoke.mjs
    participant C as Converter
    participant J as Synthea (Java)

    U->>G: docker compose run --rm testdata
    G->>G: checks Java, downloads the Synthea jar once (cache)
    G->>S: runs it with the pathway folder
    S->>C: converts the BPMN and DMN files
    C-->>S: modules
    S->>J: java -jar … -d modules -m main module
    J-->>S: FHIR bundles in out/out/fhir
    S-->>U: summary: patients, diagnoses, errors
```

The run fails if Synthea throws, cannot load a module or cannot resolve a submodule. Optional
switches make every patient take the disease path (`--force-diagnosis`) or mark each submodule in
the records (`--trace-submodules`), so that it is visible that Synthea really ran it.

## Errors and Edge Cases

| Situation | Behavior |
|---|---|
| A field holds a value Synthea does not accept | The field shows a message while typing; the lint reports it as well. A number Synthea cannot use (a probability outside 0 to 1, a negative delay, a negative age or time of "within" in a condition, a range that runs backwards) is the converter's error `VALUE_OUT_OF_RANGE`, an unknown unit of time is `TIME_UNIT_UNKNOWN`; the module is then not written. A number that is only implausible (a negative number of refills, a negative time until death or duration of a procedure) is the warning `VALUE_IMPLAUSIBLE`, and the module is written. Text in a number field that is no finite decimal number (`Infinity`, `1e999`, `0x10`) is an error as well. |
| A condition lacks a field Synthea needs (an operator, a value, a unit), or its operator is one Synthea does not know | The converter reports the error `CONDITION_INVALID` or `CONDITION_OPERATOR_UNKNOWN` on the flow or the guard, for sub-conditions as well, and does not write the module; the lint reports the same while modeling. |
| The diagram has an element the converter cannot map | The lint reports it while modeling; the converter reports an error and writes no module for that file. |
| A submodule is called but not opened or not in the folder | The converter reports the error `SUBMODULE_NOT_FOUND` and does not write the calling module; in the modeler, open the submodule too and convert again. Circular calls are reported as `SUBMODULE_CYCLE`. |
| Two files give the same module name (`a/m.bpmn` and `b/m.bpmn`), or a file name is no module name (a space, an umlaut, empty) | The converter reports the error `MODULE_NAME_DUPLICATE` with both files, or `MODULE_NAME_INVALID`, and writes none of these modules, so no module replaces another one. Rename the file: a module name has letters from a to z, digits, `_` and `.`; `-` in the file name is written as `_`. `bpmn2gmf` reads a file once that is named twice or named and found in a named directory; [What the Converter Does](../converter-overview.md#file-names-and-wrong-calls) has the details. |
| The diagram was edited outside the modeler | The lint and the converter check the file the same way; `npm run roundtrip` proves that reading and writing keep the `synthea:` data. |

---

[← Architecture index](../ARCHITECTURE.md)
