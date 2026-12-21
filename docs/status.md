# Status and Handover

**Date:** 2026-12-09 · **Version:** 0.2.2 · **Commit checked:** `302a7b8` on `dev` · **Built against:** Synthea v4.0.0

What works, where the limits are and what is open. The details are in the linked pages.

## What Works

All commands were run on the date above.

| Statement | Evidence |
|---|---|
| Lint, round-trip, XSD, tests and the strict conversion of the example pass | `npm run validate`: 313 of 313 tests |
| The lint reports the faulty fixtures | `npm run lint:invalid` fails as intended: 40 errors, 35 warnings |
| The extension can be installed in another project | `npm run test:consumer` |
| The documentation site with modeler and converter result builds and has no dead links | `npm run check:pages` |
| The pinned Synthea JAR matches the recorded states, transitions, conditions and fields | `npm run synthea:check -- <jar>`: no differences |
| The lung cancer example converts to four modules that run in Synthea | `npm run synthea:smoke -- <jar> --force-diagnosis --trace-submodules --population 100`: no abort, all three submodules entered |

The engine run forces the diagnosis to reach the pathway, so it says nothing about realistic rates. No
patient returns from the treatment submodule.

The scope: a properties panel for the `synthea:` types, 33 lint rules, the converter from BPMN (and DMN
tables) to Synthea JSON, test data by script or Docker, and the documentation including
[arc42](ARCHITECTURE.md).

## Limitations

**Modeling and conversion**

- One direction only: BPMN to Synthea. Synthea modules cannot be imported.
- Not every BPMN element and Synthea construct is supported; see [Conversion Rules](implicit-rules.md).
- DMN: one output per table, hit policy `FIRST` or `UNIQUE`, simple tests only, no chains of decisions.
  Overlapping `UNIQUE` rules are not detected, the lint does not read `.dmn` files, and the modeler shows
  tables read-only ([Decision Tables](implicit-rules.md#decision-tables-dmn),
  [ADR-0004](adr/0004-dmn-decision-tables.md)).

**What the checks do not tell**

- Clinical content is not checked automatically. The transfusion limits of the example (hematocrit 28%
  female, 27% male) have not been clinically reviewed.
- The simulated population is not compared with real data. It is test data only.
- A new Synthea version can change behavior without changing a class or field; only an engine run finds
  that ([Updating Synthea](updating-synthea.md)).

**Operation**

- The engine run is not part of CI.
- The package is not on npm; use it as a file dependency ([Extension API](extension-api.md)).
- A Docker container made before a dependency change needs
  `docker compose up --build --renew-anon-volumes`.

More risks and known limits: [arc42 chapter 11](arc42/11_risks_and_technical_debt.md).

## Open Points

- A newcomer models a pathway with the documentation alone
  ([issue 17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/17)).
- The palliative care sub-pathway is not part of the lung cancer example.
- Clinical review of the example, including the decision tables.

## Where to Start

[Quickstart](quickstart.md), then [Architecture](ARCHITECTURE.md). With Node 22: `npm install`,
`npm run demo`, `npm run validate`. Without it: `docker compose up`.
