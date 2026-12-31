# 4. Solution Strategy

_Summarizes the basic decisions that shape the architecture._

| Goal ([chapter 1](01_introduction_and_goals.md#quality-goals)) | Approach |
|---|---|
| Correct Synthea modules | The converter never guesses a value: a missing field or an ambiguous construct is a message with the element id. Golden files pin the converted lung cancer modules, and a smoke run starts them in the real engine. |
| Standard BPMN | All data Synthea needs is added as typed `synthea:` elements. Layout, annotations and foreign extensions are ignored by the converter. |
| Usable without knowing GMF | A form in the properties panel, menus that offer only what the converter accepts, and the same problems shown while modeling as at conversion. |
| Checks decide | One command, `npm run validate`, runs the same checks locally and in CI. |

## Main Decisions

- **The state type is explicit.** Several Synthea states look the same in BPMN (a task can be a
  procedure or a medication order), so `StateTypeConfig` names the state. It is inferred only where
  the BPMN element leaves no choice.
- **Encounters are derived, not drawn.** States share an `encounterId`; the converter inserts
  `Encounter` and `EncounterEnd` ([ADR-0003](../adr/0003-encounter-context-implicit-scoping.md)).
- **Conditions and probabilities are structured data.** The text on a sequence flow stays a label
  for people; it is not parsed.
- **One source for the data model.** The XSD and the type reference are generated from the moddle
  descriptor and the value lists.
- **The converter is a pipeline of pure stages** with file access only at the edges, so the command
  line, the modeler and the lint share it ([chapter 5](05_building_block_view.md#converter-building-block)).
- **Two validation stages:** first whether the diagram is a valid input, then whether the conversion
  does the right thing ([What the Validator Does](../validator-overview.md)).
- **Static hosting.** Modeler and converter run in the browser; no server is needed
  ([chapter 7](07_deployment_view.md)).

The stages of the converter and the reasons for its decisions are in
[What the Converter Does](../converter-overview.md#design-decisions), the mapping rules in
[Conversion Rules](../implicit-rules.md).

---

[← Architecture index](../ARCHITECTURE.md)
