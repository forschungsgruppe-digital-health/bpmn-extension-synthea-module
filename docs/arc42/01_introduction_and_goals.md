# 1. Introduction and Goals

_Says what the system is for, which qualities matter most, and who it is for._

## Purpose

Synthea simulates fictional patients and writes realistic but invented health records. What
happens to a patient is described in modules: state machines in JSON (the Generic Module
Framework, GMF). Writing them by hand is hard to review for people who know the care process but
not the format.

This project lets them **draw the pathway in BPMN** instead and turns the diagram into a runnable
Synthea module:

```text
Draw the pathway  →  check it  →  convert it  →  run it in Synthea  →  synthetic patient records
   (BPMN)           (lint rules)   (converter)
```

BPMN has no probabilities, no Synthea state types and no encounters. The `synthea:` extension adds
them to the elements without changing the BPMN standard, so the diagram stays readable for people
and other tools, while the extension carries what the machine needs. The first real use is the
lung cancer pathway of the MiHUB project (`examples/lung-cancer/`).

The project is a research prototype and works with synthetic data only.

## Quality Goals

| # | Goal | What it means here | How it is checked |
|---|---|---|---|
| 1 | **Correct Synthea modules** | A converted pathway loads and runs in Synthea and behaves as drawn. This has priority over how the diagram looks (see [Synthea in Depth](../synthea.md), section 4.2). | `npm test` with the golden files, `convert:check --strict`, `npm run synthea:smoke` against the real engine |
| 2 | **Standard BPMN** | Every diagram stays valid BPMN 2.0; the extension data sits only in `extensionElements` under its own namespace, never under `bpmn:`. | `npm run xsd`, `npm run roundtrip`, `npm run xsd:ext` |
| 3 | **Usable without knowing GMF** | A modeler fills in a form, never XML or JSON, and sees problems where they are, while modeling. | the properties panel and its messages, the lint in the modeler, the [Quickstart](../quickstart.md) |
| 4 | **Checks decide, not opinions** | Whether a diagram or a change is fine is decided by deterministic tools, the same locally, in CI and for an AI agent. | `npm run validate`; [AGENTS.md](../../AGENTS.md) ("treat `tools/` output as the decision") |

## Stakeholders

| Who | Expects |
|---|---|
| Modelers of clinical pathways | to draw a pathway and get a working module without learning GMF |
| Developers of the extension | a clear structure, generated references and checks that catch mistakes; easy takeover by a new maintainer |
| Users of synthetic data | test data sets (FHIR) from a pathway, reproducible with a seed |
| The research group (MiHUB) | a reusable approach for further pathways, in line with the other bpmn.io extensions of the group (same namespace rules, same arc42 layout) |

---

[← Architecture index](../ARCHITECTURE.md)
