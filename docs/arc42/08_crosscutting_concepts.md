# 8. Crosscutting Concepts

_Describes rules that apply across several building blocks._

## Data Model

The moddle descriptor `extension/model/synthea.json` is shared by the editor, the lint, the
converter, the XSD and the type reference. A new field touches the descriptor, the panel, the
converter, a lint rule where it can be wrong, the guide and a fixture in `examples/`. Which type
belongs on which element is in the [extension matrix](../extension-matrix.md), which a test keeps in
step with panel and converter.

## Messages and Errors

The converter collects errors, warnings and notes, each with a code and the element it concerns
(`diagnostics.mjs`); `explanations.mjs` explains every warning and note code. It does not stop at the
first problem. A module with an error is not written; `--strict` also refuses incomplete modules.

The lint runs the converter's own checks (`lib/converter-check.js`), so a diagram that passes the
lint converts without an error (`extension/test/lint-contract.test.mjs`), apart from a boolean or
number the XML parser reads as another value (`VALUE_MISREAD`), which the lint cannot see and the
round trip and the extension XSD report. In the modeler, lint and
conversion messages appear in the properties panel ([chapter 6](06_runtime_view.md)).

## Validation

| Layer | Answers | Does not answer |
|---|---|---|
| BPMN XSD | Is the BPMN core well formed? | anything inside `extensionElements` |
| Extension XSD and round trip | Is the `synthea:` data well shaped and kept on save? | whether it makes sense |
| Lint rules | Do the values and their combinations make sense? | clinical correctness |
| Converter checks and module schema | Is the module complete and consistent? | whether the simulated population is realistic |

"XSD passed" never means that the extension data is valid. Details are in
[What the Validator Does](../validator-overview.md).

## Names and Attributes

State names are the BPMN names, so they should be unique within a diagram (lint rule SYN-34).
Synthea attributes have no namespace: the same name in two modules is the same attribute.
`npm run check:attributes` lists where each name is used.

## Clinical Codes

One code per state on `StateTypeConfig`, given as system URI, code and display. The converter maps
the URI to Synthea's system name and accepts only the systems that fit the state type. Whether a
code is the right one is not checked.

## Determinism

`validate` compares generated files and the golden modules with their stored versions. Engine results are only comparable between runs with the same seed and the same dates,
because Synthea uses the current time as the end date.

## Privacy

Synthea data is invented. The modeler and the converter run in the browser; the project has no
server that receives diagrams. The modeler keeps the open files in the browser's local storage.

---

[← Architecture index](../ARCHITECTURE.md)
