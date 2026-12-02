# Architecture

This document is the index to the arc42 architecture documentation of `bpmn-js-synthea-extension`:
the `synthea:` extension for bpmn.io, its converter from BPMN to Synthea modules, the lint plugin,
the modeler demo and the checks around them. It follows the same arc42 layout as the sister
repository [`bpmn-extension-medical-terminology`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/ARCHITECTURE.md).

For using the extension, see the [README](../README.md) and the guides in `docs/` (also on the
[documentation site](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/)).
For contributing, see [CONTRIBUTING.md](../CONTRIBUTING.md). Formal decisions are kept in
[`docs/adr/`](adr/).

The extension data uses the `synthea:` namespace
`https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0` and sits only in standard BPMN
`extensionElements`. The extension does not change BPMN core elements; the converter reads the
diagram and writes Synthea Generic Module Framework (GMF) JSON.

## Chapters

The chapters are written one at a time. Until a chapter has its own file, the existing documents
listed for it cover the topic.

| # | Chapter | File, or where the topic is covered today |
|---|---|---|
| 1 | Introduction and Goals | not written yet; see the [README](../README.md) and [Basics](basics.md) |
| 2 | Architecture Constraints | not written yet; see [AGENTS.md](../AGENTS.md) (always, ask first, never) and [CONTRIBUTING.md](../CONTRIBUTING.md) |
| 3 | Context and Scope | not written yet; see [Synthea in Depth](synthea.md), section 4 |
| 4 | Solution Strategy | not written yet; see the [converter concept](bpmn2gmf-concept.md) |
| 5 | Building Block View | [arc42/05_building_block_view.md](arc42/05_building_block_view.md) |
| 6 | Runtime View | not written yet; see the pipeline in [What the Converter Does](converter-overview.md) and the two stages in [What the Validator Does](validator-overview.md) |
| 7 | Deployment View | not written yet; see "How a Release Happens" in [CONTRIBUTING.md](../CONTRIBUTING.md) and the Pages workflows (`.github/workflows/pages.yml` on `dev` and on `main`) |
| 8 | Crosscutting Concepts | not written yet; see [Conversion Rules](implicit-rules.md) and [Concepts](concepts.md) |
| 9 | Architecture Decisions | the ADRs in [`docs/adr/`](adr/) |
| 10 | Quality Requirements | not written yet; see [What the Validator Does](validator-overview.md) |
| 11 | Risks and Technical Debt | not written yet; see the open [issues](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues) |
| 12 | Glossary | [Glossary](glossary.md) |
