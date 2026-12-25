# Limitations

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

What the extension, the converter and the checks cannot do, in one place. Read it before you rely on a result or start to change the code. The sections follow how you notice a limit: the tool refuses, the tool converts something other than you drew, or nothing notices at all.

## 1. The Converter Refuses It

These constructs have no counterpart in Synthea's Generic Module Framework (GMF). The converter reports an error with its own code and the message says what to draw instead; the modeler's menus do not offer them, but a diagram imported from elsewhere can still contain them.

| Construct | Error code | Draw instead |
|---|---|---|
| Boundary event | `BOUNDARY_EVENT_UNSUPPORTED` | a state in the normal flow, for example `Death` with a range before the activity |
| Complex gateway, event-based gateway | `COMPLEX_GATEWAY_UNSUPPORTED`, `EVENT_BASED_GATEWAY_UNSUPPORTED` | exclusive gateways with conditions or probabilities |
| Event sub-process, ad-hoc sub-process, transaction | `EVENT_SUBPROCESS_UNSUPPORTED`, `ADHOC_SUBPROCESS_UNSUPPORTED`, `TRANSACTION_UNSUPPORTED` | an ordinary sub-process or a sequence |
| Loop and multi-instance markers | `LOOP_MARKER_UNSUPPORTED` | draw the repetition as a flow back to an earlier state |
| Parallel or inclusive block that is not structured | `PARALLEL_NOT_STRUCTURED`, `INCLUSIVE_NOT_STRUCTURED` | one way in and one way out per branch, all branches ending in one join of the same kind |
| State type `Physiology` | `PHYSIOLOGY_UNSUPPORTED` | write that module by hand |
| An encounter that spans a sub-process and the diagram around it | `ENCOUNTER_ACROSS_SUBPROCESS` | a different `encounterId` inside, or the whole encounter on one side |
| DMN: more than one output, a hit policy other than `FIRST` or `UNIQUE`, FEEL beyond simple tests, chains of decisions | `DMN_UNSUPPORTED` | see [Decision Tables](implicit-rules.md#decision-tables-dmn) |
| A boolean or number the XML parser would read as another value, for example `probability="0,3"` (read as 0) or `negate="1"` (read as false) | `VALUE_MISREAD` | a number with a decimal point, `true` or `false` |

Which element gets which error and what the panel offers: [Extension Matrix](extension-matrix.md).

## 2. The Converter Changes It

The conversion succeeds, but the module does not run the way the diagram looks. The converter says so with a note or a warning, but nothing stops you.

| You draw | What the module does | Message |
|---|---|---|
| Parallel split and join | the branches run one after the other, in the order of the split's outgoing flows; Synthea has no parallelism | note `PARALLEL_LINEARIZED` |
| Inclusive split and join | each branch is decided on its own, one after the other; none, some or all can happen | note `INCLUSIVE_CHAINED` |
| Several pools | each pool becomes a module of its own; message flows are dropped | warning `MESSAGE_FLOWS_IGNORED` |
| Conditional flows without a default flow | Synthea goes to `Terminal` when no condition matches, which the diagram does not show; the lint rule `exclusive-gateway-requires-default-flow` rejects this | warning `TRANSITION_NO_FALLBACK` |
| A business rule task and no rule of its table matches | the flow goes on and the attribute stays unset | none |
| A `synthea:` type that does not belong to the state type | the type is not read | warning `CONFIG_IGNORED` |
| Link events | replaced by a direct flow | note `LINK_RESOLVED` |
| Data objects, data stores, text annotations | ignored | none |
| A sub-process | becomes a module of its own, called by a `CallSubmodule` state | note `SUBPROCESS_EXTRACTED` |

Because of the first two rows, the diagram shows less than the module does. Put parallel branches in the order that matters clinically.

## 3. Nothing Checks It

- **Misread values in the lint and the modeler.** The lint reads the diagram after the XML parser has converted it, so it cannot see a value that was misread. The command line converter, the round trip and the extension XSD report it. The modeler does not report it for the diagram you are editing.
- **Clinical content.** A pathway can convert cleanly and be clinically wrong. The transfusion limits of the lung cancer example (hematocrit 28% female, 27% male) have not been reviewed by a clinician, nor have its decision tables.
- **Realism of the population.** The simulated patients are not compared with real data. Treat the output as test data. Synthea itself reproduces demographics and service use better than outcomes after a diagnosis (see [Synthea in Depth](synthea.md)).
- **Behavior of a new Synthea version.** `npm run synthea:check` finds new or removed classes and fields. It does not find changed behavior with unchanged classes; only an engine run does ([Updating Synthea](updating-synthea.md)).
- **The engine run.** `npm run synthea:smoke` loads the converted modules into Synthea, but it is a sample with fixed seeds, forces the diagnosis to reach the pathway, and is not part of `validate` or CI. A module that passes every check can still fail in Synthea.
- **Overlapping DMN rules.** `UNIQUE` tables with overlapping rules are not detected; the lint does not read `.dmn` files (the conversion does).
- **Order of states.** The lint rules for the order of start and end states, attributes and events only warn, because the graph cannot tell that two branches exclude each other. Attribute and event order are covered in part.
- **What a condition names.** The converter and the lint report a condition that lacks a field Synthea needs or has an operator Synthea does not know, sub-conditions included ([By a Structured Condition](modeling-guide.md#4b-by-a-structured-condition--condition--conditionconfig)). Nothing checks that a symptom, a vital sign or a prior state of that name exists.
- **Fixed values of a condition in the converter.** Only the lint (`condition-values-valid`) checks the gender, the race, the socioeconomic status, the bounds of `At Least` and `At Most`, and that a Date does not have a year and a month. `bpmn2gmf` alone writes them as they are.
- **Comparison with Synthea's own modules.** Only the lung cancer module was compared with its original; that comparison lives on the branch `upstream-comparison`.

## 4. Cannot Be Modeled

- **Import.** The conversion runs from BPMN to Synthea only. Synthea modules cannot be imported.
- **Transition types** `lookup_table_transition` and `type_of_care_transition` have no BPMN pattern ([Conversion Rules](implicit-rules.md#e-gaps-and-edge-cases)).
- **Fields Synthea modules use but the converter does not write:** `Observation.sampled_data` and `Observation.attachment` (each in one shipped module).
- **Deep nesting in the panel.** The panel builds at most three sub-conditions per combinator, one level deep. The XML has no such limit.
- **Start and end states** are paired by their order on the path unless you link them with `AssignToAttributeConfig` and `ReferencedByAttributeConfig`.
- **DMN in the modeler.** Decision tables open read-only.

## 5. Working on the Code

- **Node.js for the site.** `npm run site` and `npm run check:pages` need Node.js 22.23.4 or newer; on an older 22 release npm stops with `EBADENGINE`. The other commands are not affected by this.
- **Versions up to 0.2.2 are on no registry.** Use them from git or as a file dependency ([Extension API](extension-api.md#install)).
- **Bundled lint rules.** The package ships the rules as one generated file for the browser. After a change to a rule, the converter or the descriptor, run `npm run lint:pack` and commit the result; a test fails when it is stale.
- **Generated files.** The XSD, the type reference, the module schema and part of [Updating Synthea](updating-synthea.md) are generated; `validate` fails when they are stale.
- **Docker.** A container made before a dependency change needs `docker compose up --build --renew-anon-volumes`.
- **Deployment.** The site shows `main`: a change on `dev` reaches it with the next pull request into `main` ([arc42 chapter 7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/blob/dev/docs/arc42/07_deployment_view.md)).
- **Release pull requests** wait for a manual approval of their checks ([Contributing](../CONTRIBUTING.md)).
- **Research prototype.** The descriptor, the panel and the converter can change. Use synthetic data only.

More risks and debt: [arc42 chapter 11](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/blob/dev/docs/arc42/11_risks_and_technical_debt.md). Open work: the [issues](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues).
