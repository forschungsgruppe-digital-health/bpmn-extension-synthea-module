# Architecture

This document is the index to the arc42 architecture documentation of `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`:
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

Chapters 9 and 12 point to existing documents instead of having a file of their own.

| # | Chapter | File, or where the topic is covered today |
|---|---|---|
| 1 | Introduction and Goals | [arc42/01_introduction_and_goals.md](arc42/01_introduction_and_goals.md) |
| 2 | Architecture Constraints | [arc42/02_architecture_constraints.md](arc42/02_architecture_constraints.md) |
| 3 | Context and Scope | [arc42/03_context_and_scope.md](arc42/03_context_and_scope.md) |
| 4 | Solution Strategy | [arc42/04_solution_strategy.md](arc42/04_solution_strategy.md) |
| 5 | Building Block View | [arc42/05_building_block_view.md](arc42/05_building_block_view.md) |
| 6 | Runtime View | [arc42/06_runtime_view.md](arc42/06_runtime_view.md) |
| 7 | Deployment View | [arc42/07_deployment_view.md](arc42/07_deployment_view.md) |
| 8 | Crosscutting Concepts | [arc42/08_crosscutting_concepts.md](arc42/08_crosscutting_concepts.md) |
| 9 | Architecture Decisions | the ADRs in [`docs/adr/`](adr/) |
| 10 | Quality Requirements | [arc42/10_quality_requirements.md](arc42/10_quality_requirements.md) |
| 11 | Risks and Technical Debt | [arc42/11_risks_and_technical_debt.md](arc42/11_risks_and_technical_debt.md) |
| 12 | Glossary | [Glossary](glossary.md) |
