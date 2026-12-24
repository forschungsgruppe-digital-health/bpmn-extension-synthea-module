# Status and Handover

**Date:** 2026-12-23 · **Version:** 0.2.2 · **Commit checked:** `d1258d2` on `dev` · **Built against:** Synthea v4.0.0

What works, where the limits are and what is open. The details are in the linked pages.

## What Works

All commands were run on the date above.

| Statement | Evidence |
|---|---|
| Lint, round-trip, XSD, tests and the strict conversion of the example pass | `npm run validate`: 653 of 653 tests |
| The lint reports the faulty fixtures | `npm run lint:invalid` fails as intended: 40 errors, 35 warnings |
| The extension can be installed in another project | `npm run test:consumer` |
| The documentation site with modeler and converter result builds and has no dead links | `npm run check:pages` |
| The modeler and the test data script run in Docker | `docker compose up` (modeler answers, `/` redirects to `/modeler/`), `docker compose run --rm testdata /out --population 30 --seed 3`: 30 FHIR bundles, the same resource counts as without Docker |
| The pinned Synthea JAR matches the recorded states, transitions, conditions and fields | `npm run synthea:check -- <jar>`: no differences |
| The lung cancer example converts to four modules that run in Synthea, and each module names the Synthea version in its `remarks` | `npm run synthea:smoke -- <jar> --force-diagnosis --trace-submodules --population 100`: no abort, all three submodules entered |

The engine run forces the diagnosis to reach the pathway, so it says nothing about realistic rates. No
patient returns from the treatment submodule.

The scope: a properties panel for the `synthea:` types, 34 lint rules, the converter from BPMN (and DMN
tables) to Synthea JSON, test data by script or Docker, and the documentation including
[arc42](ARCHITECTURE.md).

## Limitations

What cannot be modeled, what the converter changes and what no check covers: [Limitations](limitations.md). Risks and technical debt: [arc42 chapter 11](arc42/11_risks_and_technical_debt.md).

## Open Points

- A newcomer models a pathway with the documentation alone
  ([issue 17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/17)).
- The palliative care sub-pathway is not part of the lung cancer example.
- Clinical review of the example, including the decision tables.

## Where to Start

[Quickstart](quickstart.md), then [Architecture](ARCHITECTURE.md). With Node 24 or 22: `npm ci`,
`npm run demo`, `npm run validate`. Without it: `docker compose up`.
