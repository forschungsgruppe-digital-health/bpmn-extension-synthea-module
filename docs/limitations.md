# Limitations

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

What the extension, the converter and the checks cannot do, in one place. Read it before you rely on a result or start to change the code. The sections follow how you notice a limit: the tool refuses, the tool converts something other than you drew, or nothing notices at all.

## 1. The Converter Refuses It

These constructs have no counterpart in Synthea's Generic Module Framework (GMF). The converter reports an error with its own code and the message says what to draw instead. The modeler's menus leave out most of these elements; parallel and inclusive gateways and link events are offered, and the rows below say how they must be drawn. A diagram imported from elsewhere can contain all of them.

| Construct | Error code | Draw instead |
|---|---|---|
| Boundary event | `BOUNDARY_EVENT_UNSUPPORTED` | a state in the normal flow, for example `Death` with a range before the activity |
| Complex gateway, event-based gateway | `COMPLEX_GATEWAY_UNSUPPORTED`, `EVENT_BASED_GATEWAY_UNSUPPORTED` | exclusive gateways with conditions or probabilities |
| Event sub-process, ad-hoc sub-process, transaction | `EVENT_SUBPROCESS_UNSUPPORTED`, `ADHOC_SUBPROCESS_UNSUPPORTED`, `TRANSACTION_UNSUPPORTED` | an ordinary sub-process or a sequence |
| Loop and multi-instance markers | `LOOP_MARKER_UNSUPPORTED` | draw the repetition as a flow back to an earlier state |
| Parallel or inclusive block that is not structured | `PARALLEL_NOT_STRUCTURED`, `INCLUSIVE_NOT_STRUCTURED` | one way in and one way out per branch, all branches ending in one join of the same kind (details below) |
| A condition or probability on a flow out of a parallel split | `PARALLEL_BRANCH_CONFIG` | remove it, because parallel branches are all taken; an inclusive gateway for optional branches |
| A non-empty branch of an inclusive split without a condition or probability | `INCLUSIVE_BRANCH_CONFIG_MISSING` | a condition or a probability on the first flow of every branch |
| A condition or probability on the flow after a parallel or inclusive join | `PARALLEL_JOIN_FLOW_CONFIG`, `INCLUSIVE_JOIN_FLOW_CONFIG` | remove it: the join is not a choice |
| A link event without a name, or without a partner of the same name | `LINK_NAME_MISSING`, `LINK_UNMATCHED` | one throw and one catch event with the same name in the same process |
| Two link catch events with the same name | `LINK_DUPLICATE_CATCH` | one catch event per name; several throw events may lead to it |
| A link throw event with an outgoing flow or without an incoming one; a link catch event with an incoming flow or without exactly one outgoing flow | `LINK_FLOW` | the throw event ends a path, the catch event starts one |
| A `synthea:` type on a link event | `LINK_HAS_CONFIG` | put it on the element before or after: a link event produces no state |
| A condition or probability both on a flow into the throw event and on the flow after the catch event | `LINK_EDGE_CONFLICT` | keep it on one of the two |
| Message, signal or conditional intermediate event | `STATE_TYPE_REQUIRED` | mark it **Documentation Only** if it only describes a hand-over; otherwise give it a state type |
| A pool with a plain and a message start event | `INITIAL_COUNT` | one start event per pool: a message start event counts as a start event |
| State type `Physiology` | `PHYSIOLOGY_UNSUPPORTED` | write that module by hand |
| An encounter that spans a sub-process and the diagram around it | `ENCOUNTER_ACROSS_SUBPROCESS` | a different `encounterId` inside, or the whole encounter on one side |
| DMN: more than one output, a hit policy other than `FIRST` or `UNIQUE`, FEEL beyond simple tests, chains of decisions | `DMN_UNSUPPORTED` | see [Decision Tables](implicit-rules.md#decision-tables-dmn) |
| A boolean or number the XML parser would read as another value, for example `probability="0,3"` (read as 0) or `negate="1"` (read as false) | `VALUE_MISREAD` | a number with a decimal point, `true` or `false` |

A parallel or inclusive block is structured when every branch is a region with one way in and one way out and all branches meet in one join of the same kind. A branch may contain decisions (an exclusive gateway, a sub-process) and nested blocks; every way out of it then leads to the start of the next branch. A branch must not contain an end event, loop back to the split, or have flows in from or out to the rest of the diagram. A split without a join, as when the branches end separately or jump out through a link event, must be remodeled.

What the panel, the palette and the menus offer or leave out for these elements: [Extension Matrix](extension-matrix.md#3-what-the-modeler-leaves-out).

## 2. The Converter Changes It

The conversion succeeds, but the module does not run the way the diagram looks. The converter says so with a note or a warning, but nothing stops you.

| You draw | What the module does | Message |
|---|---|---|
| Parallel split and join | the branches run one after the other, in the order of the split's outgoing flows; Synthea has no parallelism | note `PARALLEL_LINEARIZED` |
| Inclusive split and join | each branch is decided on its own, one after the other, by a `Simple` state that uses the condition or probability on the branch's flow; none, some or all can happen | note `INCLUSIVE_CHAINED` |
| Several pools | each pool becomes a module of its own; message flows are dropped | warning `MESSAGE_FLOWS_IGNORED` |
| Conditional flows without a default flow | Synthea goes to `Terminal` when no condition matches, which the diagram does not show; the lint rule `exclusive-gateway-requires-default-flow` rejects this | warning `TRANSITION_NO_FALLBACK` |
| A business rule task and no rule of its table matches | the flow goes on and the attribute stays unset | none |
| A `synthea:` type that does not belong to the state type | the type is not read | warning `CONFIG_IGNORED` |
| Link events | the throw and the catch event with the same name (the name of the link definition, or the event label if it has none; case is ignored) are replaced by a direct flow to the element after the catch event | note `LINK_RESOLVED` |
| Data objects, data stores, groups, text annotations | ignored | none |
| A sub-process with content | the content becomes a module of its own, called by a `CallSubmodule` state | note `SUBPROCESS_EXTRACTED` |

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
- **A probability attribute of 1.0.** When the attribute a probability is read from holds 1.0, Synthea stops with a `ClassCastException` (Integer cannot be cast to Double). This is a quirk of the engine, not of the module; use a value such as 0.9999.
- **Comparison with Synthea's own modules.** Only the lung cancer module was compared with its original; that comparison lives on the branch `upstream-comparison`.

## 4. Cannot Be Modeled

- **Import.** The conversion runs from BPMN to Synthea only. Synthea modules cannot be imported.
- **Transition types** `lookup_table_transition` and `type_of_care_transition` have no BPMN pattern ([Conversion Rules](implicit-rules.md#e-gaps-and-edge-cases)).
- **Fields Synthea modules use but the converter does not write:** `Observation.sampled_data` and `Observation.attachment` (each in one shipped module).
- **Fields left out on purpose:** a `distribution` on a `Delay` (a range already samples uniformly); a re-check interval on a `Guard` (Synthea has none: a guard checks again at every time step); day, hour, minute, second and millisecond of a `Date` condition (only the year or the month); `value_code`, `range` and `expression` of a `SetAttribute`; `number_of_observations` of a report (inconsistent in Synthea's own modules).
- **Deep nesting in the panel.** The panel builds at most three sub-conditions per combinator, one level deep. The XML has no such limit.
- **Lists in the panel.** The panel lists the values of a lab report or a panel of observations (`ReportObservation`) but cannot edit them, and it shows one imaging series, care plan activity, supply item, allergy reaction and prescription instruction. The values and every further entry are written in the XML; the [modeling guide](modeling-guide.md), section 6, has the steps ("Adding the Values in the XML").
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
