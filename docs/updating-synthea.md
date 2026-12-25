# Updating Synthea

This repository is built against Synthea v4.0.0. The version is set in [`tools/synthea-version.json`](../tools/synthea-version.json), together with the SHA-256 of the jar and the engine's states, transitions and conditions with their fields. The test data script and the coverage test read that file.

## Steps

1. Download the jar of the new release from the [Synthea releases](https://github.com/synthetichealth/synthea/releases).
2. Compare: `npm run synthea:check -- <jar>`. It lists new and removed classes and fields (needs a JDK).
3. Change what the differences affect (see the tables below).
4. Take over the new lists: add `--write` to the command, then set `version` in that file and in [`extension/src/converter/synthea-target.json`](../extension/src/converter/synthea-target.json) (the converter writes it into every module; a test checks both agree). `gmfVersion` in the second file must not be higher than `GMF_VERSION` in the engine's `Module.java`, or Synthea refuses to load the modules. Also change the version in the pages that name it (`npm test` lists them).
5. Regenerate: `npm run xsd:gen`, `npm run api:gen`, `npm run schema:gen`, `npm run lint:pack`, `npm run synthea:doc`.
6. Verify: `npm run validate`, then `npm run synthea:smoke -- <jar> --force-diagnosis --trace-submodules`.

The comparison does **not** find changed behavior with unchanged classes and fields. Read the release notes and run step 6.

AI agents can follow the skill [`synthea-update`](../skills/synthea-update/SKILL.md).

## Where to Change What

| Change in Synthea | Files |
|---|---|
| state type | the value in the enumeration `StateType` of `extension/model/synthea.json`, one entry in `extension/src/core/state-types.mjs`, an emitter in `extension/src/converter/emit.mjs`, and its fields in `extension/src/properties-panel/groups/` |
| field of a state | `extension/model/synthea.json`, `extension/src/core/element-types.mjs`, `extension/src/converter/emit.mjs`, the section in `extension/src/properties-panel/groups/`; if Synthea requires it, `required` of the state type in `extension/src/core/state-types.mjs` |
| value of a fixed choice | the enumeration in `extension/model/synthea.json`; for some enumerations also a table in the code ([One Place per Value](#one-place-per-value)) |
| transition | `extension/src/converter/transitions.mjs` |
| condition type | the value in the enumeration `ConditionType` of `extension/model/synthea.json`, one entry in `extension/src/core/condition-types.mjs` (its fields in the panel, the ones Synthea needs, its operators, what the lint rule `condition-values-valid` checks) and one in the table of `extension/src/converter/conditions.mjs`; a new field also in `extension/src/properties-panel/conditions/fields.js` (`buildConditionFieldEntries`) |
| allowed values (time units, gender, race, …) | `extension/model/synthea.values.json` |
| coverage notes (what is not converted, and why) | `extension/test/coverage.test.mjs` |

### One Entry per State Type

`extension/src/core/state-types.mjs` says what each state type is: which BPMN elements take it, which `synthea:` types it reads, which code systems its code may come from, which fields Synthea requires, whether it needs an encounter, whether it waits or sets an attribute, and which state an end state ends. The properties panel, the converter (`resolve.mjs`, `emit.mjs`, `codes.mjs`, `required-fields.mjs`, `encounters.mjs`, `verify-flow.mjs`) and the lint rules take their lists from this entry, so a new or changed state type is not repeated in each of them. The module fails to load when its entries and the enumeration `StateType` differ, and so does `emit.mjs` when a state type has no emitter.

### One Place per Value

The values of an enumeration are in the descriptor: the panel reads its choices through `extension/src/core/enums.mjs`, and the XSD and the type reference are generated from it. What a new value needs besides depends on the enumeration:

| Enumeration | A new value needs |
|---|---|
| `EncounterClass`, `TelemedicinePossibility`, `CounterAction`, `ObservationCategory`, `AllergyType`, `AllergyCategory` | nothing else: the value is offered in the panel and written to the module as it is |
| `StateType` | its entry in `extension/src/core/state-types.mjs` and an emitter in `extension/src/converter/emit.mjs` |
| `ConditionType` | its entry in `extension/src/core/condition-types.mjs` and in the table of `extension/src/converter/conditions.mjs` |
| `ProbabilityKind`, `SetAttributeValueKind`, `DistributionKind` | its entry in `extension/src/core/choices.mjs` (label, fields, parameters), and the code that reads the fields: `transitions.mjs` and `emit.mjs` in the converter, the group in the panel |
| `DelayShape`, `ValueShape` | code in `emit.mjs`, the lint rules about ranges and the panel: they only ask whether the shape is `RANGE` |

Where the code keeps something per value, it is a table of `byValue()` (`enums.mjs`) with one entry per value. The table is compared with the descriptor when the module loads, so a value that is only added to the descriptor stops the tests, the converter and the panel with a message that names the enumeration and the value, instead of being offered and then handled like another value.

`extension/test/single-source.test.mjs` parses `extension/src/` and the lint plugin and fails when two or more values of one enumeration are named together outside such a table: as a list, as the keys of an object, as the cases of a `switch` or in a chain of comparisons. A single value in a condition (`shape === 'RANGE'`, `stateType === 'Death'`) is allowed; it is how the code says what is special about that value. The test also checks the registries against the descriptor, `synthea.values.json` and the fields of the states in `tools/synthea-version.json`, says for every enumeration which row of the table above it belongs to, and loads the modules with a changed descriptor to see them fail.

The values in `synthea.values.json` come from the Synthea wiki (Generic Module Framework: Basics, Logic), not from the jar, so the comparison does not check them. The date they were taken from the wiki was not recorded; compare them with the wiki at the next update.

## Per State

Generated by `npm run synthea:doc`. Rules that apply to every element are not listed. The fields of each state are in `tools/synthea-version.json`.

<!-- states:begin -->
| Synthea state | `synthea:` types (besides `StateTypeConfig`) | Converter | Lint rules that name the state |
|---|---|---|---|
| `AllergyEnd` | `ReferencedByAttributeConfig` | `emit.mjs` | `referenced-by-attribute-requires-valid-state` |
| `AllergyOnset` | `AssignToAttributeConfig`, `AllergyConfig`, `AllergyReaction` | `emit.mjs` | `assign-to-attribute-requires-valid-state`, `encounter-reference-requires-condition-or-allergy-context` |
| `CallSubmodule` | `SubmoduleConfig` | `emit.mjs` | `callsubmodule-requires-submodule-config` |
| `CarePlanEnd` | `ReferencedByAttributeConfig` | `emit.mjs` | `referenced-by-attribute-requires-valid-state` |
| `CarePlanStart` | `AssignToAttributeConfig`, `CarePlanActivity` | `emit.mjs` | `assign-to-attribute-requires-valid-state` |
| `ConditionEnd` | `ReferencedByAttributeConfig` | `emit.mjs` | `referenced-by-attribute-requires-valid-state` |
| `ConditionOnset` | `AssignToAttributeConfig` | `emit.mjs` | `assign-to-attribute-requires-valid-state`, `encounter-reference-requires-condition-or-allergy-context` |
| `Counter` | `CounterConfig` | `emit.mjs` | `counter-requires-action` |
| `Death` | `ReferencedByAttributeConfig`, `ValueConfig` | `emit.mjs` | `no-delay-after-death`, `number-ranges-plausible`, `referenced-by-attribute-requires-valid-state`, `time-unit-valid` |
| `Delay` | `DelayConfig` | `emit.mjs` | `delay-requires-shape`, `no-delay-after-death` |
| `Device` | `AssignToAttributeConfig` | `emit.mjs` | `assign-to-attribute-requires-valid-state` |
| `DeviceEnd` | `ReferencedByAttributeConfig` | `emit.mjs` | `referenced-by-attribute-requires-valid-state` |
| `DiagnosticReport` | `ReportObservation` | `emit.mjs` | `observation-condition-needs-observation` |
| `Encounter` | — | `encounters.mjs` | — |
| `EncounterEnd` | — | `encounters.mjs` | — |
| `Guard` | `GuardConfig` | `emit.mjs` | `guard-state-requires-guard-config`, `no-delay-after-death` |
| `ImagingStudy` | `ImagingStudySeries` | `emit.mjs` | — |
| `Initial` | — | `emit.mjs` | `unique-element-names` |
| `MedicationEnd` | `ReferencedByAttributeConfig` | `emit.mjs` | `referenced-by-attribute-requires-valid-state` |
| `MedicationOrder` | `AssignToAttributeConfig`, `MedicationConfig`, `PrescriptionConfig`, `PrescriptionInstruction` | `emit.mjs` | `assign-to-attribute-requires-valid-state` |
| `MultiObservation` | `ObservationConfig`, `ReportObservation` | `emit.mjs` | `observation-condition-needs-observation` |
| `Observation` | `ObservationConfig`, `ValueConfig` | `emit.mjs` | `observation-condition-needs-observation` |
| `Physiology` | — | `emit.mjs` | — |
| `Procedure` | `ValueConfig` | `emit.mjs` | `number-ranges-plausible`, `time-unit-valid` |
| `SetAttribute` | `SetAttributeConfig` | `emit.mjs` | `set-attribute-requires-attribute` |
| `Simple` | — | `emit.mjs` | — |
| `SupplyList` | `SupplyItem` | `emit.mjs` | — |
| `Symptom` | `SymptomConfig`, `ValueConfig` | `emit.mjs` | — |
| `Terminal` | — | `emit.mjs` | — |
| `Vaccine` | `VaccineConfig` | `emit.mjs` | — |
| `VitalSign` | `ValueConfig`, `VitalSignConfig` | `emit.mjs` | — |
<!-- states:end -->
