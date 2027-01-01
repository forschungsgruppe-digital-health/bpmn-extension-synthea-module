# 5. Building Block View

_Shows the static decomposition into packages, modules and their main parts._

## Level 1: Repository Building Blocks

```mermaid
flowchart TB
    EXT["<b>Extension</b><br/>extension/<br/>moddle · editor · converter"]
    EX["<b>Examples</b><br/>examples/<br/>valid · invalid · lung cancer"]

    LINT["<b>Lint Plugin</b><br/>extension/lint/<br/>34 rules"]
    TEST["<b>Tests</b><br/>extension/test/<br/>npm test · golden files"]
    TOOLS["<b>Tools</b><br/>tools/<br/>checks · generators · build"]

    DEMO["<b>Modeler Demo</b><br/>demo/<br/>served at /modeler/"]
    SITE["<b>Documentation Site</b><br/>docs-site/<br/>served at /"]

    EXT -- converter --> LINT
    EXT -- tested by --> TEST
    EX -- fixtures --> TEST
    EX -- checked by --> TOOLS
    EXT -- bpmn-js module --> DEMO
    LINT -- live lint --> DEMO
    TOOLS -- builds --> SITE
    DEMO -- part of --> SITE

    classDef pkg fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px,color:#0b1f44
    classDef repo fill:#f1f5f9,stroke:#64748b,color:#1e293b
    classDef pages fill:#dcfce7,stroke:#15803d,color:#0f2f1a
    class EXT pkg
    class EX,LINT,TEST,TOOLS repo
    class DEMO,SITE pages
```

Blue: the package that is published. Grey: parts that stay in the repository. Green: what
GitHub Pages serves. The rules of the lint plugin ship as a bundle in the package.

| Building block | Where | Responsibility |
|---|---|---|
| Extension package | `extension/` | The moddle descriptor of `synthea:`, the bpmn-js editor module and the converter. The root `package.json` describes the package, `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`. |
| Lint plugin | `extension/lint/bpmnlint-plugin-synthea/` | 34 bpmnlint rules for the `synthea:` data. Two of them run the converter's own checks on the diagram, through `lib/converter-check.js`. The package ships them bundled as `lint/lint-config.js`. |
| Modeler demo | `demo/` | A bpmn-js modeler with the extension, the live lint and the converter panel. Built into `/modeler/` of the site. Not a pass/fail gate. |
| Documentation site | `docs-site/` | Starlight site; `scripts/sync-docs.mjs` turns the guides in `docs/` into its pages. |
| Examples | `examples/` | `valid/` and `invalid/` fixtures for the lint, the real lung cancer pathway in `lung-cancer/` (checked against golden files), the first drafts in `drafts/`, and `consumer/`, a minimal project that installs the packed package. |
| Tests | `extension/test/` | `npm test`: converter, lint rules, panel, diagnostics, label breaks, annotation switch, golden files of the lung cancer modules. `extension/test/modeler/`: the panel, the palette and replace menu filters, the boundary rule and the start event default in a real bpmn-js modeler (jsdom as the DOM, no browser). `tools/test/` (also `npm test`): setup of the repository and its tools. |
| Tools | `tools/` | Deterministic checks and generators run by `npm run validate`, the site build, the test data script, the Synthea smoke run and the comparison with the template this repository was created from. |

## Level 2: The Extension Package

```text
extension/
├── model/
│   ├── synthea.json                     moddle descriptor (29 types, prefix synthea)
│   ├── synthea.values.json              fixed value lists from the Synthea wiki (units, operators, …)
│   └── synthea.xsd                      generated from both by npm run xsd:gen
├── src/
│   ├── index.js                         the bpmn-js module (additionalModules)
│   ├── properties-panel/                group "Synthea" in the properties panel: the provider, its sections
│   │                                    (groups/, one file each, their order in groups/index.js), the editor
│   │                                    of a condition with its sub-conditions (conditions/), and what they
│   │                                    share: the synthea: elements, the state type, the checks of the
│   │                                    fields, the kinds of fields (entries/), an edit as one undo step (edit.js)
│   ├── descriptions.js                  short explanations under the fields
│   ├── fieldValidation.js               checks of the values while typing
│   ├── core/ranges.mjs                  limits of numbers, units of time and what text is a number, for panel, lint and converter
│   ├── core/enums.mjs                   the enumerations and type names, read from the descriptor
│   ├── core/state-types.mjs             one entry per state type: elements, synthea: types, code systems, required fields, encounter
│   ├── core/condition-types.mjs         one entry per condition type: fields, required fields, operators, fixed values, combinators
│   ├── core/choices.mjs                 one entry per kind of probability, value and distribution: label, fields, parameters
│   ├── core/element-types.mjs           the types of the descriptor as JSDoc types, no code
│   ├── SyntheaReplaceMenuFilter.js      offers only element kinds the converter accepts
│   ├── SyntheaPaletteFilter.js          the same for the palette and the context pad
│   ├── SyntheaNoBoundaryRules.js        no events attached to tasks (no boundary events)
│   ├── SyntheaReplaceStateType.js       a replaced element loses a state type it cannot have
│   ├── element-kind.js                  the kind of an element, as core/state-types.mjs names it
│   ├── SyntheaStartEventDefaults.js     a new start event is the state Initial
│   ├── SyntheaDiagnostics.js            lint and converter messages in the panel
│   ├── SyntheaLabelBreaks.js            line breaks after underscores in drawn names
│   ├── SyntheaAnnotationVisibility.js   switch that hides the text annotations
│   ├── SyntheaElementOrder.js           an element keeps its place in the file when its deletion is undone
│   ├── SyntheaForeignDataCopy.js        data of other extensions survives a change of type and copy and paste
│   ├── converter-feedback.js            a module of its own: the result of a conversion on the canvas
│   │                                    (SyntheaConverterFeedback.js, converter-feedback.css)
│   └── converter/                       BPMN -> Synthea GMF JSON (see below)
└── lint/bpmnlint-plugin-synthea/        the lint plugin
└── lint/lint-config.js                  the rules bundled for the browser (generated, in the package)
```

The package entry points (`exports` in `package.json`) are listed in
[What the Package Provides](../extension-api.md#what-the-package-provides); `npx bpmn2gmf` starts
`extension/src/converter/cli.mjs`.

### `synthea:` Moddle Building Block

`extension/model/synthea.json` declares 29 types in the namespace
`https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0`. All of them are `Element`
types that sit in `bpmn:extensionElements`; the XML uses lower-case tag names
(`StateTypeConfig` is written `<synthea:stateTypeConfig>`). The main groups:

- the state of an element: `StateTypeConfig` (state type and clinical code), plus the details per
  state type (`DelayConfig`, `GuardConfig`, `SubmoduleConfig`, `SetAttributeConfig`, `CounterConfig`,
  medication, observation, care plan, imaging and others);
- the branching on sequence flows: `ProbabilityConfig`, `ConditionConfig` with nested `Condition`;
- visits: `EncounterContext` (an `encounterId` groups states into one encounter, ADR-0003) and
  `EncounterReference`;
- links between states: `AssignToAttributeConfig` and `ReferencedByAttributeConfig`;
- `DocumentationOnly`, for elements that stay in the diagram but become no state.

The descriptor and `synthea.values.json` are the only source: the XSD and the type reference
(`docs/extension-api-types.md`) are generated from them and checked for drift in `validate`. Which
type belongs on which BPMN element is in the [extension matrix](../extension-matrix.md).

The code reads the same source. `extension/src/core/` has no bpmn-js and no DOM import, so the
properties panel, the converter and the lint plugin (through its bundle) all use it:
`enums.mjs` gives the values of the enumerations of the descriptor, and `state-types.mjs` holds one
entry per state type, from which the groups are derived (the state types that need an encounter,
that assign or reference an attribute, that carry a code, the fields Synthea requires).
`condition-types.mjs` and `choices.mjs` do the same for the condition types and for the choices that
decide which fields apply. Each of these is a table of `byValue()` with one entry per value, which
is compared with the descriptor when the module loads; the converter keeps its emitters per state
type and per condition type in tables of the same kind. No reader keeps a list of its own:
`extension/test/single-source.test.mjs` parses the sources and fails when two or more values of one
enumeration are named together outside such a table. Single values in a condition remain
([One Place per Value](../updating-synthea.md#one-place-per-value)).

`element-types.mjs` holds no code: it describes the types of the descriptor as JSDoc types, so that
`npm run types:check` reports a property the extension does not have. A test compares it with the
descriptor. The converter's own structures are described next to the code that builds them (the IR in
`converter/ir.mjs`, the GMF state in `emit.mjs`, a condition in `conditions.mjs`, a message in
`diagnostics.mjs`).

### Editor Building Block

`index.js` wires the editor modules into bpmn-js. `SyntheaPropertiesProvider` registers at low
priority and adds one group "Synthea" with a collapsible section per `synthea:` type that fits the
element and the chosen state type; it offers only what the converter accepts. Each section is an
object of its own with an id, a label, the elements it applies to and its fields; one list
(`properties-panel/groups/index.js`) holds them in the order shown. Every field changes the diagram
through `useEdit` (`properties-panel/edit.js`), which runs all changes of an edit as one entry of the
command stack, so one undo takes it back. The service
`syntheaSectionState` (`properties-panel/section-state.js`) remembers which sections are open, for
each modeler on a page and until the next import. When nothing is selected, the group shows the
section "Display" with the switch of `SyntheaAnnotationVisibility`.
The filters and rules keep the palette and the menus to the element kinds the converter accepts.
`SyntheaDiagnostics` collects the lint issues (`linting.completed`) and the messages of a conversion
and puts them into the panel through `propertiesPanel.setDiagnostics`: a list "Problems" and, where
a message belongs to one field, a message under that field. `SyntheaLabelBreaks` changes only how
names are drawn.

`SyntheaConverterFeedback` is a second bpmn-js module (`/converter-feedback`). It marks the elements
of a conversion result on the canvas and passes the messages on to `SyntheaDiagnostics`.

### Converter Building Block

`extension/src/converter/` turns BPMN files with `synthea:` data into GMF modules. `convert.mjs` is
pure (strings in, module objects and messages out), so the same code runs on the command line
(`cli.mjs`, `write.mjs`), in the browser (demo) and inside the lint (`checkDefinitions`).

```mermaid
graph TB
    subgraph READ["Read and Prepare"]
        direction LR
        P["parse.mjs<br/>XML to moddle tree"] --> IR["ir.mjs<br/>intermediate form"]
        IR --> DOC["documentation.mjs<br/>links.mjs<br/>gateways.mjs"]
        DOC --> VAL["convert.mjs<br/>check of the values"]
        VAL --> DMN["dmn.mjs<br/>decision tables"]
        DMN --> R["resolve.mjs<br/>state type and name"]
        R --> EN["encounters.mjs<br/>Encounter / EncounterEnd"]
    end
    subgraph WRITE["Build and Check"]
        direction LR
        E["emit.mjs<br/>conditions.mjs, codes.mjs<br/>state JSON"] --> T["transitions.mjs<br/>transition of each state"]
        T --> F["fuse.mjs<br/>optional"]
        F --> V["verify.mjs, verify-flow.mjs<br/>required-fields.mjs"]
        V --> L["layout.mjs<br/>module paths"]
    end
    READ --> WRITE
```

`diagnostics.mjs` collects errors, warnings and notes along the way; `explanations.mjs` holds the
explanation of each warning and note code; `module.schema.json` is the JSON Schema of a module,
generated from the required fields of the state types (`core/state-types.mjs`, checked in
`required-fields.mjs`). Each stage is described in
[What the Converter Does](../converter-overview.md), with the
[decisions behind the design](../converter-overview.md#design-decisions).

### Lint Plugin

`extension/lint/bpmnlint-plugin-synthea/` holds 34 rules in `rules/`, shared helpers in `lib/utils.js`,
`lib/values.js` (the fixed value lists of `synthea.values.json` and the limits of `core/ranges.mjs`, for the value
checks SYN-38 to SYN-41 and SYN-44) and `lib/state-types.js` (the groups of state types, the condition types and the choices of `extension/src/core/`,
for the rules that are about a group of them), and `lib/converter-check.js`, the bridge to
the converter that the rules `converter-errors` and `converter-warnings` use. `.bpmnlintrc` in the
repository root enables all rules; `tools/pack-lint-config.mjs` bundles the same configuration for
the browser (`lint/lint-config.js`, exported as `/lint`), so the demo lints live with the same rules as `npm run lint:valid`. The
[lint rules](../lint-rules.md) page lists them.

### Demo and Site

`demo/src/main.js` creates the modeler with the extension source, the moddle descriptor and the
bundled lint configuration, and holds the open files; `open-files.js` decides what opening a file does
to them, `session.js` keeps them in the browser, one session per tab, and `save-keys.js` saves while a name is typed on the canvas; `converter-panel.js` and `gmf-graph.js` run the converter in the
browser and show its result as a graph, as JSON and as messages, and `converter-status.js` counts
its problems in the toolbar. The markers on the canvas are part of the library (`/converter-feedback`).
`tools/build-site.mjs` builds the documentation site, the demo (under `/modeler/`) and the converter
result for the lung cancer pathway (under `/modules/`, `tools/build-converter-site.mjs`) into one
directory and checks it with `tools/check-pages-build.mjs`; the Pages workflow publishes it on every
push to `main`.

---

[← Architecture index](../ARCHITECTURE.md)
