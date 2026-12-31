# Concepts — What a BPMN Extension Is and How the Pieces Fit Together

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

A primer for anyone new to the [bpmn.io](https://bpmn.io) stack. If you already
know bpmn-js and bpmn-moddle, the root [`README.md`](../README.md) is enough —
start there. This page fills in the background the README assumes.

---

## 1. Why Extensions Exist

[BPMN 2.0](https://www.omg.org/spec/BPMN/2.0.2/) is an OMG standard with a fixed
vocabulary: tasks, events, gateways, sequence flows, lanes, and so on. That
vocabulary is deliberately closed — a `bpmn:task` means the same thing
everywhere, which is what makes diagrams portable between tools.

But real projects need to attach data the standard never anticipated: a review
status, a clinical code, a cost estimate, an SLA. BPMN 2.0 plans for exactly
this with an **extension mechanism**. Every BPMN element can carry a
`<bpmn:extensionElements>` container, and inside it you may place **any
well-formed XML in your own namespace**:

```xml
<bpmn:intermediateCatchEvent id="Event_1" name="Wait 3 to 4 weeks">
  <bpmn:extensionElements>
    <synthea:delayConfig delayShape="RANGE" delayValue="21" delayValueHigh="28" delayUnit="days" />
  </bpmn:extensionElements>
  <bpmn:timerEventDefinition />
</bpmn:intermediateCatchEvent>
```

Two rules make this safe:

- **Your data lives in your own namespace** (`synthea:`, bound to a URI you own) —
  never under `bpmn:`. A tool that doesn't know your extension simply ignores
  the foreign-namespace content and the rest of the diagram still works.
- **The standard XSD does not police your data.** The schema declares
  `extensionElements` with `processContents="lax"`, which tells an XML validator
  "validate this child only if you happen to have its schema; otherwise accept
  it." So a stock BPMN validator will *never* reject — or check — your custom
  content. Establishing that your data is correct is *your* job, and that is
  what the checks in this repository automate.

A "BPMN extension" in the bpmn.io sense is therefore the bundle of artifacts
that **define, validate, and (optionally) edit** that namespaced data.

### What the OMG Spec Says About This

The OMG BPMN 2.0 specification builds this escape hatch in deliberately (its
*Extensibility* section, 8.2.3). Two consequences matter here.

**A formal extension model, but no required XSD.** The spec defines four
meta-model classes for describing extension data — `Extension`,
`ExtensionDefinition`, `ExtensionAttributeDefinition`, and
`ExtensionAttributeValue` — but that description is *not* an XML Schema, and the
spec does not require you to publish one. In the interchange schema the
container is declared to accept anything from a foreign namespace, **unchecked**:

```xml
<!-- BPMN 2.0 Semantic.xsd -->
<xsd:complexType name="tExtensionElements">
  <xsd:sequence>
    <xsd:any namespace="##other" processContents="lax"
             minOccurs="0" maxOccurs="unbounded"/>
  </xsd:sequence>
</xsd:complexType>
```

`tBaseElement` likewise permits `<xsd:anyAttribute namespace="##other"
processContents="lax"/>`. `##other` means "any namespace except BPMN's own";
`processContents="lax"` means "validate against a schema **only if** the
processor already has one, otherwise accept without error." So a standard BPMN
validator neither needs nor checks a schema for your extension — which is
precisely **why no XSD is required** for a custom extension.

**Conformance treats extensions as optional and non-binding.** A conformant
tool *may ignore* any extension — the `Extension` class's `mustUnderstand` flag
defaults to `false` — and an extension *must not contradict the semantics of any
BPMN element*; it may add data, never redefine the standard. The OMG publishes
the XSDs but **no normative conformance test suite or CLI** that validates
extension content: establishing that correctness is the extension author's job.
In this repository that job is done by the **moddle round-trip** and the
**bpmnlint plugin**, exactly as Section 3 describes.

---

## 2. The bpmn.io Toolchain — Who Does What

The bpmn.io project is a family of small, composable libraries. You rarely touch
all of them, but it helps to know the layers:

| Library | Layer | Role | Where it appears in this repo |
|---------|-------|------|-------------------------------|
| **[diagram-js](https://github.com/bpmn-io/diagram-js)** | foundation | Generic diagram rendering & interaction engine (shapes, canvas, events). BPMN-agnostic. | A `peerDependency`; used by the editor modules in `extension/src/`. |
| **[bpmn-js](https://github.com/bpmn-io/bpmn-js)** | editor/viewer | The BPMN modeler/viewer built on diagram-js. Renders a `.bpmn` file as an editable diagram. | A `peerDependency`; the `extension/src/` modules plug into it via `additionalModules`. |
| **[moddle](https://github.com/bpmn-io/moddle)** | meta-model | A library for describing a data model in JSON and mapping it to/from objects. The generic engine. | Indirect — the engine underneath bpmn-moddle. |
| **[bpmn-moddle](https://github.com/bpmn-io/bpmn-moddle)** | meta-model (BPMN) | moddle pre-loaded with the BPMN 2.0 model. Reads BPMN XML into JS objects (`fromXML`) and writes them back (`toXML`). Accepts **extra descriptors** so it understands *your* namespace too. | `tools/moddle-roundtrip.mjs` registers your descriptor and round-trips every example. |
| **[bpmnlint](https://github.com/bpmn-io/bpmnlint)** | linter | Rule engine that walks the parsed model and reports violations. Ships `recommended` rules; accepts custom **plugins** and **moddleExtensions**. | `extension/lint/bpmnlint-plugin-synthea/` + `.bpmnlintrc`. |
| **[properties-panel](https://github.com/bpmn-io/properties-panel)** + **[bpmn-js-properties-panel](https://github.com/bpmn-io/bpmn-js-properties-panel)** | editor UI | The properties-panel framework (form entries) and its bpmn-js integration — where custom form controls for your data live. | Peer deps; `extension/src/properties-panel/` uses them, so the main entry of the package needs them ([The Extension API](extension-api.md#register-it-in-bpmn-js)). Exercised in `demo/`. |

The key idea: **bpmn-moddle is the read/write layer, bpmn-js is the UI layer, and
bpmnlint is the rules layer.** Your extension teaches each of them about your
data — but only the read/write layer (the moddle descriptor) is mandatory.

---

## 3. Two Schemas, Two Scopes — XSD vs. the moddle Descriptor

The single most common point of confusion is the relationship between the
**BPMN20.xsd** and your **moddle descriptor**. They are both "schemas," but they
cover *different parts of the file*:

- **`BPMN20.xsd`** is the official XML Schema for the BPMN **core** — `bpmn:`
  elements only. This repository runs it via `xmllint` (`npm run xsd`) to prove
  your example diagrams are structurally valid BPMN. Because of
  `processContents="lax"`, it stops at the boundary of `extensionElements`.
- **The moddle descriptor** (`extension/model/synthea.json`) is effectively
  *the schema for your extension data*. It declares your namespace, prefix, and
  the typed shape of each custom element (which attributes, which child
  elements, which are repeatable). bpmn-moddle uses it to parse and serialise
  your data; bpmnlint uses it to recognise your types.

So the two schemas are complementary, not competing:

> **XSD ⇒ "is the BPMN core well-formed?" · moddle descriptor ⇒ "is my custom
> data well-shaped?"** Neither one validates the other's territory. "XSD passed"
> never means "the extension is valid."

What about *semantic* constraints the moddle descriptor can't express — e.g.
"a delay with the shape `RANGE` **must** have a high value"? Shape is structural;
"must" is a rule. Those go in the **bpmnlint plugin**. That is the whole reason the plugin
exists.

### Optional: An Extension XSD for XSD-native Consumers

You don't *need* an XSD for your extension (Section 1 explains why — `lax`). But
you can generate one, and sometimes it's worth it:

- **Worth it when** consumers validate BPMN with XML-Schema tooling (Java/.NET/
  `lxml`/`xmllint`, an ESB, a document-validation gate) and aren't running the
  bpmn.io/JS stack, or when you want a stricter structural gate than moddle's
  permissive parse (moddle tolerates typo'd attributes and wrong cardinality; an
  XSD rejects them), or simply a formal, language-agnostic contract to publish.
- **Skip it when** the consumers are all bpmn.io-based — the moddle descriptor
  plus round-trip already cover them, and a second hand-maintained schema would
  just drift.

This repository takes the safe path: `npm run xsd:gen` **derives** the XSD from
the moddle descriptor (`tools/moddle-to-xsd.mjs`), so the descriptor stays the
single source of truth and the two cannot diverge (CI fails on drift). Then
`npm run xsd:ext` validates the examples against `BPMN20.xsd` **and** the
generated XSD together, using a small *driver schema* that imports both — the
stock `BPMN20.xsd` is never modified. Because `extensionElements` is `lax`, the
extension schema is consulted only when the validator actually holds it, so the
runner includes a self-check that deliberately feeds a malformed element and
fails if it sneaks through. A name in the extension's namespace that the schema does
not declare is skipped for the same reason, so the runner looks for such names
itself. Even then the XSD covers **structure only** — the
semantic rules stay in the lint plugin.

### Changing the Data Format After a Release

The extension is released, so two versions of it meet each other's files. An
older installation opens a diagram from a newer one, and the other way round.
Some changes then lose data or change what a stored file means. That cannot be
repaired later, because the older versions are in use.

Measured with the descriptor of this repository and bpmn-moddle 10. First, an
**older installation** loads and saves a diagram from a newer version:

| The newer version added | Warning on load | After saving |
|-------------------------|-----------------|--------------|
| an attribute on `synthea:delayConfig` | `unknown attribute` | kept |
| a child element in `synthea:delayConfig` or `synthea:conditionConfig` | `unparsable content` | gone |
| another `synthea:` element directly in `extensionElements` | `unparsable content` | gone |
| an element in a new namespace of its own, directly in `extensionElements` | none | kept, with its children |
| the same element inside `synthea:delayConfig` | `unparsable content` | gone |
| a value in a fixed list, such as a new state type or time unit | none | kept |

The lint (`node tools/lint.mjs`), `npm run roundtrip` and `npm run xsd:ext` of the
older version pass only the fourth row. On the last row the round trip passes,
but the older lint and the older XSD reject the value. On the others all three
fail.

Then a **newer installation** loads a diagram from an older version:

| The newer version | Effect |
|-------------------|--------|
| renamed the attribute `delayUnit` to `unit`, or removed it | Warning `unknown attribute`. `unit` is empty. The old `delayUnit` stays in the file, but nothing reads it. |
| renamed or removed a type | Warning `unparsable content`. The element is gone after saving. |
| changed the default of `negate` to `true` | No warning. Every condition without the attribute now counts as negated. |

The last row also hits values that someone set on purpose. moddle does not write
a value that equals the default, so `negate="false"` is missing after saving and
a new default of `true` takes its place. Every default in the descriptor is
`false` today.

The rules that follow from this:

- **Safe for bpmn.io consumers:** add an optional attribute without a default.
  Older installations warn and keep it. Consumers that validate with an older
  `synthea.xsd` must update it first.
- **Not safe:** add a child element to a type, add a type, rename or remove a
  type or property, or change a default. Older installations drop the element,
  or stored files change their meaning.
- **A new value in a fixed list** is kept, but the lint and the XSD of older
  versions reject it.
- **Need more structure later?** Put it in a new element with its own namespace,
  next to the existing ones in `extensionElements`. Do not nest it. It needs a
  descriptor of its own, or bpmn-moddle reads it as data without a type.

If none of this fits, break the format on purpose: a new namespace `uri`
([ADR-0001](adr/0001-versioning-and-release-please.md)). Ask before a change
that is not safe, and before a change of the `uri` (`AGENTS.md`, *Ask first*).

---

## 4. How It All Fits Together at Runtime

When a `.bpmn` file is loaded, edited, and saved, the data flows like this — and
each validation tool inspects a different stage:

![How a .bpmn file is loaded, edited and saved, and which tool checks which stage: the file becomes in-memory objects via fromXML and back via toXML, bpmn-js edits the objects, xmllint with the XSD checks the file's core structure, the round-trip tool and bpmnlint check the objects](images/runtime-flow.svg)

- **bpmn-moddle** turns XML into objects and back. With your descriptor
  registered, your `synthea:` data becomes typed objects; without it, the data is
  kept on save, but the panel, the lint and the converter do not see it. The
  **round-trip tool** asserts that the data is read as its types and written back unchanged.
- **bpmn-js** (optional) lets a human render and edit those objects. Your
  `extension/src/` modules decide how your data is shown and changed.
- **bpmnlint** runs your rules over the parsed objects to enforce semantics.
- **xmllint + BPMN20.xsd** independently confirm the surrounding BPMN core is
  standard-conformant.

The deterministic tools — not any reading of the diagram — make the pass/fail
call. See the [developer guide](developer-guide.md#4-the-checks) for the commands and
[Continuous integration](continuous-integration.md) for the CI wiring.

### Wiring It into a Modeler — `moddleExtensions` vs `additionalModules`

A consumer plugs your extension into a bpmn-js `Modeler` (or `Viewer`) through
two separate slots, and the distinction *is* the mental model:

- **`moddleExtensions: { synthea: <descriptor> }`** — the **data layer**. Registers
  your moddle descriptor so bpmn-moddle can read and write your `synthea:` data.
  **Required**: without it, the data is kept when the diagram is saved, but the
  panel, the lint and the converter do not see it.
- **`additionalModules: [ syntheaModule ]`** — the **UI layer**. Injects your
  optional `extension/src/` bpmn-js module (the properties-panel group, a custom
  renderer, palette entries, …). **Optional**: it only changes the editing
  experience; the data is valid and round-trips with or without it.

So the descriptor goes in one slot (so the data is *understood*) and
`extension/src/index.js` in the other (so the data is *editable*). The
[`demo/`](../demo/) playground is a runnable instance of the diagram above: it
constructs a `Modeler` with **both** slots wired to the real `extension/`
artifacts, so you can watch your data flow from XML → objects → editor and back.
See [`demo/README.md`](../demo/README.md).

---

## 5. Glossary

The terms of the extension machinery. The words of the pathway side (state, transition, encounter, module) are in the [glossary](glossary.md).

| Term | Meaning |
|------|---------|
| **BPMN 2.0** | The OMG Business Process Model and Notation standard; the closed core vocabulary and the XML serialisation your diagrams use. |
| **bpmn.io** | The open-source project (by Camunda) providing bpmn-js, bpmn-moddle, bpmnlint, diagram-js, and friends. |
| **diagram-js** | The generic, BPMN-agnostic diagramming engine bpmn-js is built on. |
| **bpmn-js** | The BPMN modeler/viewer — the thing that draws and edits the diagram. |
| **moddle** | A library for defining a data model in JSON and binding it to objects. |
| **bpmn-moddle** | moddle loaded with the BPMN model; reads/writes BPMN XML (`fromXML` / `toXML`) and accepts your extension descriptor. |
| **moddle descriptor** | The JSON file (`extension/model/*.json`) that declares your namespace, prefix, and typed element shapes. The required core of an extension. |
| **descriptor type** | One entry in the descriptor's `types` array — a custom element (e.g. `DelayConfig`) with its `properties`. |
| **`superClass: ["Element"]`** | Marks a descriptor type as something that can live under `extensionElements`. |
| **`isAttr` / `isMany` / `isBody`** | Property flags: XML attribute / repeatable child element / element text content. |
| **bpmnlint** | The BPMN linter; here it runs the two rule sets of the plugin (`plugin:synthea/all` and `plugin:synthea/converter`) over the parsed model. |
| **lint plugin** | A package (`bpmnlint-plugin-*`) of custom rules enforcing semantics the descriptor and XSD cannot express. |
| **`extensionElements`** | The standard BPMN container under any element that holds foreign-namespace custom data. |
| **namespace / prefix / URI** | Your data lives in its own XML namespace, identified by a stable URI you own and referenced via a short prefix (here `synthea`). |
| **`processContents="lax"`** | The XSD setting on `extensionElements` that makes a validator skip (rather than reject) content it has no schema for — why the XSD never checks your data. |
| **round-trip** | Parsing XML to objects and serialising back; proves your data is understood and lossless. |
| **XSD (BPMN20.xsd)** | The official XML Schema for the BPMN core; validates `bpmn:` structure only. |
| **DI / `bpmndi` / `dc` / `di`** | Diagram Interchange — the standard namespaces that store shape positions and waypoints (the visual layout), separate from the semantic model. |

---

## 6. Further Reading

**Building a bpmn.io extension — the canonical examples:**

- [bpmn-js-examples](https://github.com/bpmn-io/bpmn-js-examples) — the official
  example collection. The ones that map directly onto this repository:
  - [custom-meta-model](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-meta-model) — defining a moddle model extension (the descriptor side).
  - [properties-panel-extension](https://github.com/bpmn-io/bpmn-js-examples/tree/main/properties-panel-extension) — adding a custom properties-panel group (the pattern `extension/src/properties-panel/` follows).
  - [custom-elements](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-elements) and [custom-modeling-rules](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-modeling-rules) — custom rendering and modeling rules for `extension/src/`.
- [bpmnlint-plugin-example](https://github.com/bpmn-io/bpmnlint-plugin-example) — how to define, test, and consume custom lint rules (scaffold one with `npm init bpmnlint-plugin`).

**The libraries (APIs & sources):**

- [bpmn-js](https://github.com/bpmn-io/bpmn-js) · [diagram-js](https://github.com/bpmn-io/diagram-js) · [bpmn-moddle](https://github.com/bpmn-io/bpmn-moddle) · [moddle](https://github.com/bpmn-io/moddle)
- [@bpmn-io/properties-panel](https://github.com/bpmn-io/properties-panel) · [bpmn-js-properties-panel](https://github.com/bpmn-io/bpmn-js-properties-panel) · [bpmnlint](https://github.com/bpmn-io/bpmnlint)

**The standard:**

- [BPMN 2.0.2 specification (OMG)](https://www.omg.org/spec/BPMN/2.0.2/) — the extensibility mechanism is §8.2.3 (see [Section 1](#1-why-extensions-exist)).

---

Next: the [quickstart](quickstart.md) and the [developer guide](developer-guide.md).
