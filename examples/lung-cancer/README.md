# Lung Cancer Pathway (Real Content)

> **Synthea version:** built against Synthea v4.0.0; see [Updating Synthea](../../docs/updating-synthea.md).

The `.bpmn` and `.dmn` files in this folder are the real Synthea lung-cancer patient
pathway — not test fixtures. They are modeled after the Synthea modules
(Apache-2.0, Copyright The MITRE Corporation and the Synthea contributors; license and notices in
[`LICENSE`](LICENSE) and [`NOTICE.md`](NOTICE.md) in this folder). `synthea-lung-cancer.bpmn` is the top-level
module; the other three `.bpmn` files are its submodules, called via `bpmn:callActivity` and its
`synthea:submoduleConfig`:

| File | Called as |
|---|---|
| `lung-cancer-treatment-submodule.bpmn` | `lung_cancer_treatment_submodule` |
| `symptom-check-submodule.bpmn` | `symptom_check_submodule` |
| `anemia-submodule.bpmn` | `anemia_submodule` |

The **Examples** menu of the modeler (`npm run demo`, or the published site) opens them from here, one at a time or all together.

The diagrams are in `bpmn/`, the decision tables in `dmn/`. Pass this folder to the converter; it reads both subfolders.

## Converting to Synthea and Running It

`extension/src/converter` turns these files into Synthea GMF JSON
([What the Converter Does](../../docs/converter-overview.md)):

    npm run convert:check                                   # all convert, strict, no warning (part of `npm run validate`)
    npm run bpmn2gmf -- examples/lung-cancer --out-dir out/modules   # write the modules (add --fuse-gateways for fewer Simple states)

Every `callActivity` carries a `synthea:submoduleConfig submodule="..."` with the
bare name of the called file, written with underscores (`anemia_submodule`,
`lung_cancer_treatment_submodule`,
`symptom_check_submodule`). The value has to match the file name
(`anemia-submodule.bpmn` → `anemia_submodule`); the converter checks this and
rejects a name that no file in the run has.

The converter writes the top-level module to `synthea_lung_cancer.json` and the three
called modules to `synthea_lung_cancer/<name>.json`, and turns the bare name into that path
(`"submodule": "synthea_lung_cancer/anemia_submodule"`).
[File Names and Wrong Calls](../../docs/converter-overview.md#file-names-and-wrong-calls) says why.

The converted modules run in Synthea v4.0.0:

    npm run synthea:smoke -- <synthea-with-dependencies.jar>   # needs Java and the release jar, not part of `validate`

`anemia-submodule.bpmn` is not a one-to-one copy of Synthea's `anemia/anemia_sub`:
the original starts with an `EncounterEnd` because other modules (colorectal cancer,
pregnancy, COPD, …) call it, ours leaves it out because the only caller,
`synthea-lung-cancer.bpmn`, ends the visit before the call. Do not call it from
another pathway without ending the encounter first. The tests in
`extension/test/lung-cancer.test.mjs` check this and that the treatment cycle
never returns.

## Comparison with Synthea's Own Module

The converted modules were compared with the hand-written lung cancer modules of Synthea v4.0.0
(`lung_cancer.json` and `anemia/anemia_sub.json`): by content, state by state, and in runs of the
engine. The scripts are on the branch `upstream-comparison`; every finding is in the
[full text at v0.3.0-rc.1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/blob/v0.3.0-rc.1/docs/bpmn2gmf-concept.md).

**What is equal**

- **Content.** Every state with a clinical meaning has the same type, codes, values and units, and
  every encounter the same class and code. The anemia module has the same 18 states, with six lab
  reports and their 48 observations. Nothing clinical exists only here.
- **Structure.** Walked from `Initial` side by side, both have the same conditions, the same
  probabilities in the same order and the same targets.
- **Links.** `target_encounter` is on 11 states in both. `assign_to_attribute` is on 14 of Synthea's
  15 states and `referenced_by_attribute` on 7 of 8; the missing one is in the second copy of the
  treatment (below).
- **Single patients.** With the same seed, fixed dates and every patient forced into the diagnosis
  (100 patients aged 45 to 65), the clinical time lines of the diagnosed patients are identical for
  180 of 180, 184 of 184 and 164 of 165 (seeds 11, 12 and 13).

**The run with 27,000 patients per variant** (nine seeds of 3,000 patients aged 45 to 65, 165 of
them with a diagnosis). Most counts are within 0.5 %:

| Count | Here | Synthea |
|---|---|---|
| Encounters | 13,806 | 13,816 |
| Inpatient encounters | 5,371 | 5,391 |
| Emergency encounters | 165 | 165 |
| Procedures | 71,813 | 71,698 |
| Prescriptions | 64,272 | 64,194 |
| Imaging studies | 6,384 | 6,352 |
| Lab reports | 30,166 | 30,233 |
| Deaths | 113 | 111 |

Single patients differ in such a run: the random draws drift apart as soon as two modules draw a
different number of values, so only the distributions can be compared. In runs with every patient
forced into the diagnosis (about 316 per variant), an inpatient stay takes 6.65 days on average here
and 6.64 in Synthea.

**Accepted differences**

- Synthea writes the treatment twice, for SCLC and for NSCLC. Here it is drawn once, with gateways,
  so one inpatient `Encounter` and the links of one medication order are missing.
- `reason` is left out on 20 states. It is optional and only names the diagnosis behind a procedure,
  a prescription, a care plan or an encounter in the output. Adding it to a copy changed no time line.
- The anemia module has no `EncounterEnd` at its start (above).
- Synthea has a `Terminal` state behind the treatment cycle that nothing reaches: in both, the cycle
  ends only with the death that the main pathway schedules.

Two values that look like mistakes are taken from Synthea's own module on purpose. Nine of the ten
symptom states set `Cough`: Synthea sends a patient to the emergency room when the sum of all symptom
values is above 500, and with ten different names the same patient had six emergency visits
instead of one. And
the default probabilities of lung cancer (0.0645 and 0.93355) do not add up to 1.

## Clinical Codes

- The 44 clinical codes (SNOMED CT, LOINC, RxNorm) sit on the element's `synthea:stateTypeConfig` as `codeSystem`, `code` and `codeDisplay`. The converter writes them into `codes`; the properties panel has a "Code" section for the state types that carry one.
- Every state-bearing element has an explicit `synthea:stateTypeConfig` (or an inferable element kind).
- The Encounter codes are part of `synthea:encounterContext`.
- `npm run convert:check` runs with `--strict` and passes; the golden files in `extension/test/golden/` include the codes.

## BPMN Conformance Class (SYN-1)

Checked against the modeling conventions in
[`mihub-lung-cancer-pathway`'s `CONVENTIONS.md`](https://github.com/forschungsgruppe-digital-health/mihub-lung-cancer-pathway/blob/main/CONVENTIONS.md)
and its formal
[acceptance checklist](https://github.com/forschungsgruppe-digital-health/mihub-lung-cancer-pathway/blob/main/docs/governance/abnahme-checkliste-bpmn-patientenpfad.md),
which requires the BPMN conformance sub-class to be declared (SYN-1, *Muss*).

**Declared class: Analytic.**

- Not **Descriptive** — that subclass excludes timer intermediate events,
  call activities and differentiated task types
  (`scriptTask` etc.), all of which these files use (the `Delay` states'
  `timerEventDefinition`, the three `callActivity` submodule invocations, the
  `scriptTask` markers).
- Not **Common Executable** — every process has `isExecutable="false"`, and
  the `scriptTask` elements (used only as a stylistic marker for
  `SetAttribute`/`Counter` states, mirroring Synthea's own state names) carry
  no actual `<script>` body. Nothing here is meant to run on a BPMN engine.
- **Analytic** fits: a broader element vocabulary for detailed, analyzable
  modeling, explicitly not intended for execution. These diagrams are
  authored for clinical/domain review and as the source that
  `extension/src/converter` translates into Synthea GMF JSON — not to
  be run by a BPMN engine directly.

## Decision Tables

The probability of lung cancer comes from `lung-cancer-probability.dmn` (hit policy `FIRST`, six rules) through the business rule task "Lung Cancer Probabilities" in the main pathway. Synthea's own module keeps this as a submodule (`lung_cancer/lung_cancer_probabilities`); here the converter writes the same decision into the main module. Convert the `.dmn` file together with the `.bpmn` files, which happens by itself when the folder is passed. The table can be edited in a DMN editor such as Camunda Modeler; the demo shows it read-only (click the file in the list) and converts it.

The share of severe anemia comes from `severe-anemia-probability.dmn` (28% for pregnant women, otherwise 7%) through the business rule task "Severe Anemia Probability" in `anemia-submodule.bpmn`. The gateway "Severe anemia?" reads the attribute `severe_anemia_probability`.

Whether a transfusion is needed comes from `transfusion-needed.dmn` (hematocrit at most 28% for women, 27% for men) through the business rule task "Transfusion Decision". The table reads the latest observation with LOINC code 20570-8. The limits are taken from the former gateway and have not been clinically reviewed here.
