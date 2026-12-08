# ADR-0004: DMN Decision Tables Are Translated by the Converter

- **Status:** accepted
- **Date:** 2026-12-08
- **Deciders:** maintainers
- **Issue:** [#29](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/29)

## Context

The probabilities module of the lung cancer pathway was one decision drawn as three gateways and six
tasks. Such logic is easier to read and review as a table. Synthea does not execute DMN.

## Decision

A business rule task refers to a decision by id (`synthea:decisionConfig decisionRef`). The converter
reads the `.dmn` file with `dmn-moddle` and translates each rule into a branch of a
`conditional_transition` to a `SetAttribute` state. The table is the only place the logic is kept. The
former submodule `lung-cancer-probabilities-submodule.bpmn` is removed; the main pathway holds the
business rule task itself.

The anemia submodule uses two further tables: the share of severe anemia and whether a transfusion is
needed. For the latter an input can also be an observation, named by its LOINC code.

Supported are one output, hit policy `FIRST` or `UNIQUE`, and simple tests
([Conversion Rules](../implicit-rules.md#decision-tables-dmn)). Everything else is an error.

## Consequences

- The diagram is smaller, and the values are edited in one table.
- New dependencies: `dmn-moddle` in the package, `dmn-js` in the demo (read-only view).
- A pathway now consists of `.bpmn` and `.dmn` files, which have to be converted together.
- The lint sees one diagram only and does not check the table; the conversion does.
- Overlapping rules of a `UNIQUE` table are not detected.

## Alternatives Considered

- **A `.dmn` file only as documentation next to the gateways:** the same logic would be kept twice.
- **`lookup_table_transition` with a CSV:** it sets branch probabilities, not an attribute value.
- **Probabilities as rule outputs (`complex_transition`):** not needed for this decision; not built.
