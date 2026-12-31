# BPMN → Synthea: Conversion Rules

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

Starting point: an arbitrary BPMN diagram (modeled with the `synthea:` extension) exists and needs to be converted into a Synthea GMF `.json` module.

Core problem: several Synthea states share the same BPMN element (e.g. a `Task` can be a `Procedure`, an `Observation` or a `MedicationOrder`). The mapping tables below therefore list, per BPMN element, the candidate Synthea states plus the **signal** the converter uses to decide between them — for a task that is the explicit `synthea:StateTypeConfig`.

---

## A. The `synthea:` Extension

`synthea:` is the only extension this repository ships (`extension/model/synthea.json`). It says which Synthea state an element is and carries what that state needs: delays, guard conditions, probabilities, encounters, attribute links and clinical codes.

This section says what each type becomes in the JSON. Where a type may sit is in the [extension matrix](extension-matrix.md), its attributes are in the [type reference](extension-api-types.md), and what the extension leaves out on purpose is in [Limitations](limitations.md#4-cannot-be-modeled).

| Type | Becomes in the JSON |
|---|---|
| `StateTypeConfig` | `type`, and the code of the state as `codes` (`code` on a `Device`, `procedure_code` on an `ImagingStudy`) |
| `DelayConfig` | `exact` {quantity, unit} or `range` {low, high, unit} |
| `GuardConfig` | `allow`, a condition |
| `SubmoduleConfig` | `submodule`, with the folder of the calling module in front (section E) |
| `DecisionConfig` | no field: a `Simple` state with a `conditional_transition` and one `SetAttribute` state per rule ([Decision Tables](#decision-tables-dmn)) |
| `DocumentationOnly` | nothing: the element gets no state, and its flows are joined |
| `ProbabilityConfig` | one entry of `distributed_transition`; `distribution` is a number or {attribute, default}. A probability and an attribute together are `TRANSITION_PROBABILITY_CONFLICT`, an attribute without a default `TRANSITION_PROBABILITY_DEFAULT` |
| `ConditionConfig` | `condition` of one entry of `conditional_transition` |
| `Condition` | a condition object: `condition_type` and the fields of that type; `referencedAttribute` becomes `referenced_by_attribute`, the code `codes`, `priorStateName` `name`, and `quantity` with `unit` of a `PriorState` `within` {quantity, unit} |
| `EncounterContext` | no field of the state: each `encounterId` group gets an `Encounter` state (`wellness` or `encounter_class`, `codes`, `reason`, `telemedicine_possibility`) and an `EncounterEnd` state (`discharge_disposition`) |
| `EncounterReference` | `target_encounter`, the name of the `Encounter` state of that group |
| `CounterConfig` | `attribute`, `action`, `amount` |
| `SetAttributeConfig` | `attribute` and one of `value`, `value_attribute`, `distribution` {kind, round, parameters}. Fields of another kind are an error (`SET_ATTRIBUTE_VALUE`, `DISTRIBUTION_INVALID`); without `valueKind` the kind is read from the fields that are set |
| `AssignToAttributeConfig` | `assign_to_attribute` |
| `ReferencedByAttributeConfig` | `referenced_by_attribute`; the code of the state is then not written (`CODE_NOT_USED`) |
| `SymptomConfig` | `symptom` |
| `ObservationConfig` | `category` |
| `ValueConfig` | `exact` {quantity} or `range` {low, high}. `Observation` and `VitalSign`: `unit` on the state, `decimals` in the range. `Death`: the unit inside `exact` or `range`. `Procedure`: `duration` {low, high, unit}. `Symptom`: no unit |
| `VitalSignConfig` | `vital_sign` |
| `MedicationConfig` | `administration`, `chronic` |
| `PrescriptionConfig` | `prescription`: `refills`, `as_needed`, `dosage` {amount, frequency, period, unit}, `duration` {quantity, unit} |
| `PrescriptionInstruction` | one entry of `prescription.instructions` |
| `SupplyItem` | one entry of `supplies`: {quantity, code} |
| `AllergyConfig` | `allergy_type`, `category` |
| `AllergyReaction` | one entry of `reactions`: `reaction`, `possible_severities` [{level, value}] |
| `VaccineConfig` | `series` |
| `CarePlanActivity` | one entry of `activities` |
| `ImagingStudySeries` | one entry of `series`: `body_site`, `modality`, `instances` [{title, sop_class}], `min_number_instances`, `max_number_instances` |
| `ReportObservation` | one entry of `observations`: `category`, `codes`, `unit` and one of `exact`, `range`, `value_code`, `vital_sign` |

### How the State Type Is Found

`StateTypeConfig.stateType` names the GMF state. Without it the converter infers the type where the element allows only one: a start event is `Initial`, an end event `Terminal`, a timer event `Delay`, a call activity and a sub-process `CallSubmodule`, and an exclusive gateway `Guard` with a `GuardConfig` and `Simple` without one. A task and every other event need it (`STATE_TYPE_REQUIRED`).

The properties panel offers, per element, only the types the converter accepts there: start event `Initial`; end event `Terminal` or `Death`; exclusive gateway `Simple` or `Guard`; call activity and sub-process `CallSubmodule`; a task: every type except `Initial`, `Terminal`, `Guard`, `Delay` and `CallSubmodule`; other events: every type.

### Clinical Codes

The clinical code of a state (`codes` in the GMF JSON: SNOMED CT, LOINC, RxNorm, CVX) sits on the element's `synthea:StateTypeConfig` as `codeSystem` (the system URI, e.g. `http://snomed.info/sct`), `code` and `codeDisplay`. One code per state; the converter turns the URI into Synthea's name (`SNOMED-CT`, `LOINC`, `RxNorm`, `CVX`) and keeps only the systems the state type accepts. The Encounter code is separate: it lives in `synthea:EncounterContext` and belongs to the generated Encounter state.

Which code system a state accepts (what the converter keeps; `codeSystems` in `extension/src/core/state-types.mjs`, read by `codes.mjs`):

| Vocabulary | States | Note |
|---|---|---|
| SNOMED CT | ConditionOnset/End, Procedure, ImagingStudy, CarePlanStart/End, Device/DeviceEnd, SupplyList, Encounter, Observation `value_code` | largest share of coverage |
| SNOMED CT or RxNorm | AllergyOnset/End | substance codes may be either; reactions always SNOMED CT |
| LOINC | Observation/MultiObservation/DiagnosticReport | the observation *type*, distinct from its coded value |
| RxNorm | MedicationOrder/MedicationEnd | |
| CVX | Vaccine | vaccine codes (`http://hl7.org/fhir/sid/cvx`); Synthea records the vaccine as an immunization in the open encounter |
| NUBC | `EncounterEnd.discharge_disposition` | written from the encounter group's `dischargeCode` and `dischargeDisplay` on `synthea:EncounterContext`; the system is fixed, so it is not one of the systems `codes.mjs` maps |

A code in a `Condition` (Observation and the four Active types) is the alternative to `referencedAttribute`, never both, and needs system, code and display text.

**Units of time.** A unit of time is one of `years`, `months`, `weeks`, `days`, `hours`, `minutes`, `seconds`: the unit of a delay, of a dosage period and a prescription duration, of an `Age` condition, of "within" in a `PriorState` condition, and of the value of a `Death` or a `Procedure`. Any other text is the error `TIME_UNIT_UNKNOWN` (lint rule `time-unit-valid`). The unit of a measured value (`Observation`, `VitalSign`) is free text.

### `negate` Becomes `Not`

Synthea has no negate flag. It negates by wrapping a condition in a `Not` condition (`{"condition_type": "Not", "condition": {...}}`). `negate="true"` on a `synthea:Condition` means exactly that wrapper around the same condition, and the converter writes it (`conditions.mjs`).

---

## B. Nodes (Flow Nodes)

| BPMN element | Candidate Synthea state(s) | Disambiguation signal | What gets carried into the JSON |
|---|---|---|---|
| Start event | `Initial` | unambiguous, no disambiguation needed | nothing further, plain entry point |
| End event | `Terminal` **or** `Death` | `synthea:StateTypeConfig.stateType="Death"` selects `Death`; without it the end event is `Terminal` | for `Death`: an optional time span (`ValueConfig`), the cause as a reference to a preceding `ConditionOnset` (`ReferencedByAttributeConfig`) or a code |
| Exclusive gateway **with** `synthea:GuardConfig` | `Guard` | extension attribute `allow` present | `allow` (nested `synthea:Condition` element: `conditionType`/`attribute`/`operator`/`value`); Guard always re-checks on the module's global tick, no per-instance poll interval (no such field in Synthea); like any other state, can also carry a `distributed_transition`/`conditional_transition` (officially documented, see the Age_Guard example) |
| Exclusive gateway **without** `synthea:GuardConfig` | `Simple` | gateway without `GuardConfig`: a stateless node that only carries a transition | the transition logic of the outgoing flows (`direct`/`conditional`/`distributed`, see table C) is attached directly to this Simple state. A plain sequence flow makes no state, see table C |
| Timer intermediate event | `Delay` | unambiguous (only Delay uses timer events) | `synthea:DelayConfig`: `delayShape` (`EXACT`/`RANGE`) determines the JSON shape; `delayValue`/`delayValueHigh`/`delayUnit` (the second value only for `RANGE`) |
| Call activity | `CallSubmodule` | unambiguous (only CallSubmodule uses call activities) | `synthea:SubmoduleConfig.submodule` → `submodule`; continuation after the submodule follows the calling state's own `transition` (no return-mapping field in Synthea) |
| Task | `MedicationOrder`, `Procedure`, `ImagingStudy`, `Observation`, `ConditionOnset`, `AllergyOnset`, `CarePlanStart`, `Device`, `SetAttribute`, `Counter`, `Symptom`, `VitalSign`, `MedicationEnd`, … (every state type except the structural ones) | the explicit `synthea:StateTypeConfig.stateType` — **required**, there is no inference for a task | the fields of that state type (see the table in Section A); the `requiresEncounterContext` flag; for ConditionOnset/AllergyOnset also `synthea:EncounterReference.targetEncounter`. The real lung-cancer pathway models every ConditionOnset as a Task |
| Sub-process | `CallSubmodule` | `CallSubmodule`, inferred (the only type the panel offers and the converter accepts); any other type is `STATE_TYPE_MISMATCH` | what is drawn inside becomes a module of its own, named `<file>_<sub-process name>` (nested sub-processes likewise), which the state calls (note `SUBPROCESS_EXTRACTED`); an empty sub-process names a module with `synthea:SubmoduleConfig`, as for a call activity, and `SubmoduleConfig` on a sub-process with content is `SUBPROCESS_SUBMODULE_CONFLICT`; an `encounterId` used both inside and outside is `ENCOUNTER_ACROSS_SUBPROCESS`; a lab report with contained observations is a **task** of type `DiagnosticReport` with its values as `synthea:ReportObservation`, because Synthea embeds the observations inside that state |
| Intermediate event (non-timer, e.g. a generic intermediate event) | `ConditionOnset`, `ConditionEnd`, `AllergyOnset`, `AllergyEnd`, and any other state type | the explicit `stateType` — required; a timer event is `Delay` without one | the fields of that state type; `synthea:EncounterReference.targetEncounter` if present — **only** valid on ConditionOnset/AllergyOnset (see Section E). `ConditionOnset`/`AllergyOnset` may equally be modeled as a `Task`; the JSON output is identical either way |
| Text annotation | *(none)* | not converted — the converter ignores annotations; the properties panel offers no `synthea:` groups on them | nothing. Put the state on the task or event itself |
| *(not a BPMN element — synthesized)* | `Encounter`, `EncounterEnd` | *n/a — these are not drawn at all.* Every clinical state belonging to the encounter carries `synthea:EncounterContext` with a shared `encounterId` (see [ADR-0003](adr/0003-encounter-context-implicit-scoping.md)) | `extension/src/converter` takes the first-to-last span of each `encounterId` group (in sequence-flow order) and synthesizes the `Encounter`/`EncounterEnd` JSON states around it; `wellness` comes from the group's (consistent) `EncounterContext.wellness` value |

---

## C. Edges (Sequence Flows / Transition Type)

| Sequence flow configuration | Synthea transition type | What gets carried into the JSON |
|---|---|---|
| Exactly one outgoing flow, no condition, no probability | `direct_transition` | target state name |
| Multiple outgoing flows, all carrying `synthea:ProbabilityConfig probability="..."` | `distributed_transition` | list of `{transition, distribution}`; check the sum (see lint rule `probability-sum-valid`) |
| Multiple outgoing flows with `synthea:probabilityAttribute` instead of a fixed value | `distributed_transition` with a "named distribution" | `{transition, distribution: {attribute, default}}` |
| Multiple outgoing flows with a `synthea:ConditionConfig` | `conditional_transition` | list of `{condition, transition}` in flow order; `condition` comes from the structured `synthea:Condition`. A native `conditionExpression` on the same flow is only a label and is not needed |
| One flow with no condition, modeled as the BPMN default flow within a conditional group | last `conditional_transition` element with no `condition` (implicit fallback) | target state with no condition field |
| Conditional flows **without** a default flow | `conditional_transition` with no fallback → Synthea implicitly transitions to `Terminal` when nothing matches | not allowed: lint rule `exclusive-gateway-requires-default-flow` (SYN-35) rejects a conditional gateway without a default flow, and a default flow that carries a condition. If a diagram gets through anyway, the converter adds nothing and reports the warning `TRANSITION_NO_FALLBACK`, since the implicit Terminal isn't visible in the BPMN |
| Last flow of a `distributed_transition` group without its own `probability` value | implicitly receives the remainder up to 1.0 | `distribution` = 1.0 − sum of the others |
| Conditional flows whose targets are probability gateways (with `--fuse-gateways`) | `complex_transition` | list of `{condition?, transition}` / `{condition?, distributions: [{transition, distribution}]}`; the entry without `condition` is the default flow and comes last. Only an output form: the diagram stays a condition gateway followed by probability gateways. |
| *(no BPMN pattern defined)* | `lookup_table_transition` | Like `distributed_transition`, but each branch's probability comes from an external CSV (`lookup_table_name`) keyed by patient attributes (race/ethnicity/gender/age/smoker/…) instead of a fixed number — needs `transition`, `default_probability`, `lookup_table_name` per branch. No `synthea:` extension attribute or flow convention models this yet |
| *(no BPMN pattern defined)* | `type_of_care_transition` | A fixed 3-way branch to `ambulatory`/`telemedicine`/`emergency` target states, weighted by insurance status and simulation year (via `telemedicine_config.json`) rather than any patient attribute a BPMN condition could reference — no `synthea:` extension attribute or flow convention models this yet |

---

## D. Gateway Chains and Complex Logic

Several consecutive `Simple` states (from chained gateways without `GuardConfig`) are the regular way to represent nested condition/probability logic — this is the officially documented purpose of `Simple` ("chain conditional or distributed transitions to represent complex logic"). `complex_transition` (combining conditional and distributed in a single state) is only an optional compaction of this, not a prerequisite — a converter may optionally use it to collapse two chained Simple states into one, but it isn't required for correctness.

---

## E. Gaps and Edge Cases

**Not modeled**

- **Start/end pairing:** `MedicationOrder`/`MedicationEnd`, `CarePlanStart`/`CarePlanEnd`, `Device`/`DeviceEnd`, `ConditionOnset`/`ConditionEnd` and `AllergyOnset`/`AllergyEnd` are paired by their order on the path unless you link them with `AssignToAttributeConfig` and `ReferencedByAttributeConfig`. Several similar elements in one module are ambiguous without the link. Nothing forces you to set it; if you set `ReferencedByAttributeConfig.attribute`, the lint rule `referenced-by-attribute-matches-assign` checks that a matching `AssignToAttributeConfig.attribute` exists in the same process (by name, not by flow order).
- **Transition types:** `lookup_table_transition` and `type_of_care_transition` (Table C) have no BPMN pattern. `lookup_table_transition` needs an external CSV that this project has no slot for; `type_of_care_transition` chooses by insurance and year, which no BPMN condition can reference.

**Limits of the panel and the lint**

- The panel offers at most three sub-conditions per combinator (`And`, `Or`, `At Least`, `At Most`), one level deep. The schema has no such limit, so deeper nesting written in the XML converts correctly.
- `guard-allow-requires-condition` and `negate-requires-condition` look at `conditionType` and at whether a combinator has `conditions`, not at the sub-conditions. The fields Synthea needs are checked by the converter, in sub-conditions as well, and by the lint rule that runs it (`converter-errors`, in `plugin:synthea/converter`).

**Rules for edge cases**

- **`targetEncounter`** applies only to `ConditionOnset` and `AllergyOnset` (lint rule `encounter-reference-requires-condition-or-allergy-context`, SYN-18). All other clinical states attach to the encounter that was processed last. It holds the `encounterId` of the target group, not a state name: the converter synthesizes the `Encounter` states ([ADR-0003](adr/0003-encounter-context-implicit-scoping.md)) and writes the state name it gave that group. `TARGET_ENCOUNTER_UNKNOWN` means no group has that `encounterId`, `TARGET_ENCOUNTER_AMBIGUOUS` that the group is entered at several places.
- **Submodule paths:** the converter writes the modules a module calls into a folder named after it and puts that folder in front of every `submodule` (`synthea_lung_cancer/anemia_submodule`); the names in `SubmoduleConfig.submodule` stay as they are in the diagram. Why: [File Names and Wrong Calls](converter-overview.md#file-names-and-wrong-calls).
- **A state reached from several encounter groups:** Synthea attaches a state to whichever encounter is open when the state is processed. Leave such a state without `EncounterContext` and it follows the encounter of each path, as long as every path has one open. Only if the state must carry different `wellness` or `encounterClass` values per path, draw it once per path, each copy with its own `EncounterContext`.

## Decision Tables (DMN)

In the modeler: add a task, change its type to **Business rule task** (wrench icon), and enter the id of the decision under **Synthea → Decision (DMN)**. Open the `.dmn` file along with the diagram (**Open files…** or **Open folder…**), then convert.

A business rule task with `<synthea:decisionConfig decisionRef="…"/>` takes its logic from the decision with that id in a `.dmn` file, which is converted together with the `.bpmn` files. Synthea does not run DMN, so the table is translated: the task becomes a `Simple` state with a `conditional_transition`, and every rule becomes a `SetAttribute` state that sets the attribute named by the output.

| In the table | In the module |
|---|---|
| input expression `gender`, entry `"F"` or `"M"` | `Gender` condition |
| input expression `age`, entry `< 40`, `>= 65`, `[40..50)` | `Age` condition in years |
| input expression `LOINC 20570-8`, entry `<= 28`; the input label is the display text of the code | `Observation` condition on the latest value |
| any other input expression (an attribute name) | `Attribute` condition |
| entry `true`, `5`, `"text"` | `==` |
| entry `null`, `not(null)` | `is nil`, `is not nil` |
| entry `-` or empty | no condition |
| several entries of one rule | `And` |

Limits: one output; hit policy `FIRST` or `UNIQUE` (overlapping `UNIQUE` rules are not detected); no other FEEL expressions and no chains of decisions. Anything else is the error `DMN_UNSUPPORTED`. If no rule matches, the flow goes on without setting the attribute. The lint sees one diagram only, so it does not check the `.dmn` file; the conversion does.
