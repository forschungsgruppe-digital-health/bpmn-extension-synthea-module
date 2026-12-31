# 3. Context and Scope

_Shows the system as a black box: who uses it, which systems it talks to, and what it does not do._

## Context

```mermaid
flowchart TB
    MOD["<b>Modeler</b><br/>draws the pathway,<br/>sets the Synthea data"]
    DEVP["<b>Developer</b><br/>embeds the extension,<br/>runs the converter"]

    BPMNJS["<b>bpmn.io / bpmn-js</b><br/>modeler and properties panel"]

    SYS["<b>BPMN Extension for Synthea</b><br/>synthea: data · editor · lint · converter"]

    FILE["<b>BPMN 2.0 file</b><br/>.bpmn with extensionElements"]
    DMN["<b>DMN file</b><br/>.dmn decision tables"]
    GMF["<b>Synthea module</b><br/>GMF JSON"]

    SYN["<b>Synthea</b><br/>patient simulation"]
    FHIR["<b>Synthetic records</b><br/>FHIR bundles"]

    MOD -- models in --> BPMNJS
    BPMNJS -- loads --> SYS
    DEVP -- embeds and runs --> SYS
    SYS -- reads and writes --> FILE
    SYS -- reads --> DMN
    SYS -- converts to --> GMF
    GMF -- runs in --> SYN
    SYN -- writes --> FHIR

    classDef person fill:#f1f5f9,stroke:#64748b,color:#1e293b
    classDef sys fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px,color:#0b1f44
    classDef ext fill:#fef3c7,stroke:#b45309,color:#3b2506
    classDef data fill:#dcfce7,stroke:#15803d,color:#0f2f1a
    class MOD,DEVP person
    class SYS sys
    class BPMNJS,SYN ext
    class FILE,DMN,GMF,FHIR data
```

Grey: people. Blue: this system. Amber: systems it depends on or feeds. Green: the data that moves
between them.

A modeler draws a care pathway in a bpmn.io modeler that has the extension loaded and sets the
Synthea data in the properties panel. The extension stores that data in the BPMN file, checks it
while the modeler works, and converts the diagram into a Synthea module. Synthea runs the module and
writes synthetic patient records. The extension never runs Synthea at modeling time; the repository
does it only for tests and test data (see [chapter 7](07_deployment_view.md)).

## Scope

**In scope**

- the `synthea:` namespace: what a BPMN element carries for Synthea (state type, codes, delays,
  probabilities, conditions, encounters, attributes);
- the editor modules for bpmn-js: the "Synthea" group in the properties panel, the filters on
  palette and menus, the messages in the panel;
- the lint rules (bpmnlint) for the `synthea:` data;
- the converter from BPMN to GMF JSON, as a library, as a command line tool (`bpmn2gmf`) and in the
  modeler;
- the modeler demo and the documentation site.

**Out of scope**

- **Clinical terminology:** finding and checking SNOMED CT, LOINC or RxNorm codes. The extension
  stores a code and its system; searching and validating codes is the job of the sister extension
  [`bpmn-extension-medical-terminology`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology).
- **Synthea itself:** the simulation engine, its built-in modules and its exporters.
- **Executing BPMN:** the diagrams are not run by a process engine; Synthea runs the converted
  module.
- **Real patient data:** the project works with synthetic data only.

## External Interfaces

| Interface | Direction | Format or API | Where it is defined |
|---|---|---|---|
| BPMN file | in and out | BPMN 2.0 XML; the extension data sits in `bpmn:extensionElements` in the namespace `https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0` | `extension/model/synthea.json`, the generated `synthea.xsd` |
| DMN file | in | a decision table; a business rule task names the decision by its id (`decisionRef`) | [Conversion Rules](../implicit-rules.md#decision-tables-dmn), [ADR-0004](../adr/0004-dmn-decision-tables.md) |
| bpmn-js | in | the module goes into `additionalModules`, the descriptor into `moddleExtensions.synthea` | [Extension API](../extension-api.md) |
| bpmn-js-bpmnlint | in | the bundled configuration `/lint`; inside this repository the plugin `bpmnlint-plugin-synthea`, which is not published | [Lint Rules](../lint-rules.md) |
| Converter | out | `convert(inputs)` in JavaScript, or `npx bpmn2gmf <files or folder> --out-dir <dir>` | [What the Converter Does](../converter-overview.md) |
| Synthea module | out | GMF JSON, one file per module; called submodules go into a subfolder named after the caller | `extension/src/converter/module.schema.json`, [Synthea in Depth](../synthea.md) |
| Synthea | out | the module folder is passed to Synthea as a local module directory (`-d`); tested with Synthea v4.0.0 | `tools/synthea-smoke.mjs`, `tools/generate-testdata.sh` |

---

[← Architecture index](../ARCHITECTURE.md)
