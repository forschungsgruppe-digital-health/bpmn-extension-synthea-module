# The Extension API

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

How to use the `synthea:` extension in your own project: register it in bpmn-js, read the data it writes into the BPMN XML, convert a diagram in your own code, and what the XSD does and does not check. The list of all types and attributes is generated and has its own page: [the `synthea:` types (reference)](extension-api-types.md).

## What the Package Provides

The package is `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`. Its entry points (the `exports` in `package.json`):

| Import | What it is |
|---|---|
| `@forschungsgruppe-digital-health/bpmn-extension-synthea-module` | The bpmn-js editor module (properties panel groups, replace menu and palette filter, `Initial` default for start events, removal of a state type that does not fit a replaced element, modeling rules, the lint and converter messages in the panel, line breaks after underscores in the drawn names, a switch that hides the text annotations). Goes into `additionalModules`. It also takes elements away from an editor: [What the Module Changes in Your Editor](#what-the-module-changes-in-your-editor). |
| `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/model` | The moddle descriptor (`extension/model/synthea.json`). Goes into `moddleExtensions` under the key `synthea`. |
| `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/xsd` | The XML schema for the structure of the extension data (`extension/model/synthea.xsd`). |
| `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint` | The lint rules as a ready configuration for `bpmn-js-bpmnlint`, including the converter's own checks. |
| `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter` | The converter as a function (`extension/src/converter/convert.mjs`, see [Convert in Your Own Code](#convert-in-your-own-code)). The command line is the binary `bpmn2gmf`. |
| `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback` | A second bpmn-js module, optional: shows the result of a conversion on the canvas (see [The Result of a Conversion on the Canvas](#the-result-of-a-conversion-on-the-canvas)). Its styles are `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback.css`. |

### Install

Under this name there are release candidates only, such as `0.3.0-rc.1`. npm installs them by their tag:

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-synthea-module@rc
```

- **Keep the `@rc`** until a stable version is out: without it, npm installs an empty placeholder version.
- **From GitHub Packages** instead of npmjs.com: add the line `@forschungsgruppe-digital-health:registry=https://npm.pkg.github.com` to your `.npmrc`, and log in to that registry with a token that may read packages. The package is private there, so your account also needs read access to it. npmjs.com needs neither a token nor access.
- **Versions up to 0.2.2** are on no registry, and their package is called `bpmn-js-synthea-extension`. Use them from git, or build a tarball with `npm pack`.
- **To work on both at once,** use a file dependency (`"@forschungsgruppe-digital-health/bpmn-extension-synthea-module": "file:../.."`, see [examples/consumer](../examples/consumer/)). CI checks that the packed package installs and builds (`npm run test:consumer`).

## Register It in bpmn-js

The module extends the properties panel, so register the panel modules next to it. The moddle extension has to be registered under the prefix `synthea`; the XML in your diagrams uses that prefix. The module has no options, and it changes the palette and the replace menu of every diagram ([What the Module Changes in Your Editor](#what-the-module-changes-in-your-editor)). The lint is optional: leave out the three lines for `bpmn-js-bpmnlint` and the lint configuration if you do not want it. So is the result of a conversion on the canvas, the lines with `converterFeedbackModule` and the function `showConversion` ([The Result of a Conversion on the Canvas](#the-result-of-a-conversion-on-the-canvas)).

This is the whole file `src/main.js` of the consumer example, which CI builds:

```js
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import lintModule from 'bpmn-js-bpmnlint';

// Optional: the lint rules, live. Needs the package bpmn-js-bpmnlint.
import lintConfig from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint';

// Both entries resolve through the "exports" of @forschungsgruppe-digital-health/bpmn-extension-synthea-module.
import syntheaModule from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module';
import syntheaModdle from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/model';

// Optional: the result of a conversion on the canvas, with the converter itself.
import '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback.css';
import converterFeedbackModule from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback';
import { convert, fileBaseFor } from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, syntheaModule, converterFeedbackModule, lintModule],
  linting: { bpmnlint: lintConfig, active: true },
  moddleExtensions: { synthea: syntheaModdle }
});

// Convert the open diagram and mark the elements the converter has a message for.
async function showConversion() {
  const { xml } = await modeler.saveXML();
  const { diagnostics, modules } = await convert([{ path: 'diagram.bpmn', xml }]);
  modeler.get('syntheaConverterFeedback').show(diagnostics, { module: fileBaseFor('diagram.bpmn'), modules });
}

modeler.createDiagram().then(showConversion);
```

**Peer dependencies** (`package.json`):

- **The main entry** needs `bpmn-js` (18.30 or newer), `diagram-js` (15.27 or newer), `@bpmn-io/properties-panel` (3.56 or newer) and `bpmn-js-properties-panel` (5.65.4 or newer). It imports the two panel packages itself, so a build without them fails (`Could not resolve "@bpmn-io/properties-panel"`), also for a modeler that shows no panel. `package.json` marks these two as optional, so npm neither installs them nor says that they are missing. Add them to your project: `npm install @bpmn-io/properties-panel bpmn-js-properties-panel`.
- **The other entries** (`/model`, `/xsd`, `/lint`, `/converter`, `/converter-feedback`) import none of these packages: the moddle extension alone is enough to read and write the data.
- `bpmn-js-bpmnlint` (0.25 or newer) is optional and only needed for the lint in the modeler.

## Read the Data Without the Editor

The moddle descriptor works with `bpmn-moddle` in Node, without bpmn-js:

```js
// tested in extension/test/extension-api-doc.test.mjs
import { readFileSync } from 'node:fs';
import { BpmnModdle } from 'bpmn-moddle';
import syntheaDescriptor from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/model' with { type: 'json' };

const moddle = new BpmnModdle({ synthea: syntheaDescriptor });
const { rootElement } = await moddle.fromXML(readFileSync('diagram.bpmn', 'utf8'));

for (const element of rootElement.rootElements[0].flowElements) {
  const config = element.extensionElements?.values?.find((v) => v.$type === 'synthea:StateTypeConfig');
  if (config) console.log(element.name, config.stateType, config.code);
}
```

## Convert in Your Own Code

`convert` of `/converter` turns the files of one pathway into Synthea modules. It reads and writes no file, so it also runs in the browser. This script writes the modules the way `bpmn2gmf` does:

```js
// tested in extension/test/extension-api-doc.test.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { convert } from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter';

const files = ['anemia-submodule.bpmn', 'severe-anemia-probability.dmn', 'transfusion-needed.dmn'];
const inputs = files.map((path) => ({ path, xml: readFileSync(path, 'utf8') }));
const { modules, diagnostics } = await convert(inputs, { strict: true });

for (const { ok, path, json } of modules) {
  if (!ok) continue; // one of its messages is an error
  const file = join('modules', `${path}.json`); // path can contain a folder
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
}
for (const { level, code, message } of diagnostics.items) console.error(level, code, message);
```

- **`inputs`** are all files of the pathway in one call, each as `{ path, xml }`: the BPMN files and the DMN files (`.dmn`) their business rule tasks refer to. The file name gives the module name ([File Names and Wrong Calls](converter-overview.md#file-names-and-wrong-calls)); `fileBaseFor(path)` returns it.
- **`strict`** (default `false`): a field Synthea requires that is missing is an error, and `ok` is `false`. Without it, it is only a warning and `ok` stays `true`, although Synthea will not run that state. `bpmn2gmf --strict` and the lint use it.
- **`fuse`** (default `false`): merges the `Simple` states that exist only because of a gateway (`bpmn2gmf --fuse-gateways`).
- **A module** in `modules` has `ok` (`false` if one of its messages is an error), `json` (the content of the module file), `path` (where the file goes in Synthea's modules directory, without `.json`: a module that another one calls lies in a folder, `main/sub`), `fileBase` (its name) and `source` (the module name of the file it was made from; it differs from `fileBase` for a second pool and a sub-process).
- **`diagnostics`** has all messages in `items` ([their fields](#problems-in-the-properties-panel)) and the number of errors in `errorCount`.
- **A wrong call** throws a `TypeError` instead of returning a message: `inputs` that are not an array of `{ path, xml }` with two strings, and an option other than `strict` and `fuse`. A typo such as `{ strikt: true }` would otherwise switch the check off without a word.

`/converter` also exports `convertDefinitions` and `checkDefinitions`, which the lint uses. They are not stable until [issue 55](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/55) decides on them.

## What the Module Changes in Your Editor

The module makes an editor for Synthea pathways. In an editor that is also used for other diagrams it changes every diagram, also one without `synthea:` data:

| What | Change | Service |
|---|---|---|
| Palette | no data object, data store, pool and group | `syntheaPaletteFilter` |
| Replace menu | only what the converter reads: for a task 4 of 15 entries: business rule task, call activity and the two sub-processes stay; user, service, send, receive, manual and script task, the ad-hoc sub-processes and the loop and multi-instance markers are gone; no complex and event-based gateway, no boundary events, no start and end events with a definition (the full list is in section 3 of the [extension matrix](extension-matrix.md)) | `syntheaReplaceMenuFilter` |
| Events | an intermediate event cannot be attached to a task or a sub-process | `syntheaNoBoundaryRules` |
| Start events | each new one gets the state type `Initial`, written into the XML | `syntheaStartEventDefaults` |
| Replaced elements | a state type the new element cannot have goes, with its code and the `synthea:` data only it reads; other data stays | `syntheaReplaceStateType` |
| Drawn names | can break after an underscore; the stored name stays | `syntheaLabelBreaks` |

Elements that are already in a diagram stay and keep working.

Two more services take nothing away. They keep data that bpmn-js alone would move or drop:

- `syntheaElementOrder`: when a deletion is undone, the element gets its old place in the file back. Without it, it goes to the end, and the branches of a gateway change their order.
- `syntheaForeignDataCopy`: extension elements of other tools survive a change of the element type and copy and paste, also without a descriptor for them.

**To keep your editor as it is,** put a module after `syntheaModule` that replaces the first four services of the table with nothing. The properties panel group "Synthea" works without them:

```js
const keepEditor = {
  syntheaPaletteFilter: ['value', null],
  syntheaReplaceMenuFilter: ['value', null],
  syntheaNoBoundaryRules: ['value', null],
  syntheaStartEventDefaults: ['value', null]
};

// new BpmnModeler({ additionalModules: [..., syntheaModule, keepEditor] })
```

These names are internal and can change; [issue 55](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/55) plans real options.

**An editor that only has to keep `synthea:` data** needs no module at all, only the descriptor from `/model` in `moddleExtensions`. The data then stays in the file and survives copying and a change of the element type.

## Problems in the Properties Panel

The module shows in the panel what the lint and the converter found on the selected element: all of it in a list **Problems** at the top of the group "Synthea" (red for an error, orange for a warning), and the message again under the field to change, where it clearly belongs to one field (a missing code under **Code**, a duplicate name under **Name**). It uses the panel's own mechanism for this (`propertiesPanel.setDiagnostics`), so the panel also marks the group. This needs a version of `@bpmn-io/properties-panel` that has that event (tested with 3.56 and 3.60).

- **Lint:** taken over by itself when the host registers `bpmn-js-bpmnlint` (its event `linting.completed`). The package ships the rules as `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint` (see above); without `bpmn-js-bpmnlint` the panel still checks the values in the fields.
- **Converter:** the host hands over the messages of a conversion. They are dropped at the next change of the diagram:

```js
import { convert } from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter';

const { xml } = await modeler.saveXML();
const { diagnostics } = await convert([{ path: 'diagram.bpmn', xml }]);
modeler.get('syntheaDiagnostics').setConverterMessages(diagnostics.items);
```

- **Elsewhere:** every update fires `synthea.diagnostics.changed` with the selected element and its messages (`{ element, messages }`, each message with `source`, `severity`, `code` and `message`), for a host that wants to show them in its own place.

A message in `diagnostics.items` is `{ level, code, message, module?, element?, elementId?, label? }`. The element of the diagram it is about is `elementId ?? element`: a message about a state has the name of the state in `element`, which is not the id, and often not the name either, of a BPMN element. A message about a whole module has neither.

Which message goes under which field is the table `FIELD` in `extension/src/SyntheaDiagnostics.js`; a test checks that every field in it exists in the panel.

**With a list of all findings** such as the one of [bpm-plus-diagnostics](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics), the module does two things:

- It names in each lint report the entries of the panel that show it (`propertiesPanel.entryIds`): the field from `FIELD`, then the list **Problems** (`synthea-problems`). A click on a finding then opens the field and puts the focus there, or on the list for a message without a field of its own. Entries that a rule names itself are kept.
- If the editor has the lint source of bpm-plus-diagnostics and its panel module, and that module is active (`isActive()`), the library shows the lint in the panel. This module then sends only the converter messages with `propertiesPanel.setDiagnostics`, so each finding is there once. The list **Problems** and `synthea.diagnostics.changed` still have all messages.

## The Result of a Conversion on the Canvas

The module `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback` marks the elements the converter has an error or a warning for: a dashed outline and a "C" badge with the number of messages (red for an error, orange for a warning, the messages on hover). It is not part of the main module, because the host decides when a conversion runs. Register it next to the main module, import its styles, and hand over the result of `convert`:

```js
import '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback.css';
import converterFeedbackModule from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback';
import { convert, fileBaseFor } from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter';

// new BpmnModeler({ additionalModules: [..., syntheaModule, converterFeedbackModule] })

const { xml } = await modeler.saveXML();
const { diagnostics, modules } = await convert([{ path: 'diagram.bpmn', xml }]);
modeler.get('syntheaConverterFeedback').show(diagnostics, { module: fileBaseFor('diagram.bpmn'), modules });
```

- `show(diagnostics, { module, modules })` replaces the last result and returns `{ errors, warnings }`. `diagnostics` is the `diagnostics` of `convert` or its `items`. With `module`, the module name of the open diagram, only its messages are shown; this is what a conversion of several files needs. Pass the `modules` of the same `convert` with it: a sub-process and a second pool become modules of their own (`anemia_check`), and `modules` says which of them come from the open diagram (their `source` is `module`). Their name does not: `anemia_submodule` can be a sub-process of `anemia.bpmn` or the file `anemia_submodule.bpmn`. Without `modules`, only the messages of the module named `module` itself are shown; without `module`, all messages. With the main module registered, `show` also hands the messages to the properties panel (`setConverterMessages`, see above), so one call does both.
- `clear()` removes the result, for example when a conversion failed.
- The next change of the diagram and the next diagram remove the result by themselves, so an old result is never taken for the current diagram.
- `synthea.converterFeedback.changed` is fired with `{ reason, shown, errors, warnings }` whenever the result is set or removed; `reason` is `shown`, `cleared`, `diagram.changed` or `diagram.imported`. A host shows the counts in its own place with it. `synthea.converterFeedback.clicked` is fired with `{ element, messages }` when a badge is clicked. Both names are exported as `CONVERTER_FEEDBACK_CHANGED_EVENT` and `CONVERTER_FEEDBACK_CLICKED_EVENT`.

The service does not touch the page outside the canvas. The styles use the classes `synthea-converter-error` and `synthea-converter-warning` (markers on the element) and `synthea-issue-badge`.

## Services and Events

What a host can call and listen to. The exports of each entry are in the last column.

| Service | Methods | Events and their payload | Exports |
|---|---|---|---|
| `syntheaDiagnostics` (main entry) | `setConverterMessages(items)`, `clearConverterMessages()`, `messagesFor(elementId)` (lint first, then converter, each `{ source, severity, code, message }`), `resolve(ref)` (the element id for an id or the name of a state) | `synthea.diagnostics.changed`: `{ element, messages }` | default: the module; `DIAGNOSTICS_CHANGED_EVENT`; `PROBLEMS_ENTRY_ID` (`synthea-problems`, the entry of the list **Problems**) |
| `syntheaAnnotationVisibility` (main entry) | `isVisible()`, `setVisible(value)`: shows or hides the text annotations, as the switch in the panel of the process does | `synthea.annotations.changed`: `{ visible }` | none; use the name of the event |
| `syntheaConverterFeedback` (`/converter-feedback`) | `show(diagnostics, { module, modules })`, `clear()` | `synthea.converterFeedback.changed`: `{ reason, shown, errors, warnings }`; `synthea.converterFeedback.clicked`: `{ element, messages }` | default: the module; `CONVERTER_FEEDBACK_CHANGED_EVENT`; `CONVERTER_FEEDBACK_CLICKED_EVENT` |

The other entries export: `/converter` the functions `convert` and `fileBaseFor` (and the two in [Convert in Your Own Code](#convert-in-your-own-code) that are not stable), `/lint` the lint configuration as default, `/model` and `/xsd` a file each.

Everything else under `extension/src/` is internal and can change in any release. This includes the other services of the main module: `syntheaPropertiesProvider`, `syntheaSectionState` and the seven in [What the Module Changes in Your Editor](#what-the-module-changes-in-your-editor).

## What the XML Looks Like

The extension data sits in `<bpmn:extensionElements>` of the element it belongs to, in the namespace `https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0` with the prefix `synthea`. The type `StateTypeConfig` is written as the element `<synthea:stateTypeConfig>`:

```xml
<bpmn:task id="Task_1" name="Diagnosis: Anemia">
  <bpmn:extensionElements>
    <synthea:stateTypeConfig stateType="ConditionOnset" codeSystem="http://snomed.info/sct"
                             code="271737000" codeDisplay="Anemia (disorder)" />
  </bpmn:extensionElements>
</bpmn:task>
```

A task with more data, from the lung cancer treatment submodule (in the example files the BPMN prefix is `bpmn2`):

```xml
<bpmn:task id="Activity_1j8wfnd" name="Medication Prescription: Chemotherapy I">
  <bpmn:extensionElements>
    <synthea:stateTypeConfig stateType="MedicationOrder"
        codeSystem="http://www.nlm.nih.gov/research/umls/rxnorm" code="1736854"
        codeDisplay="Cisplatin 50 MG Injection" />
    <synthea:medicationConfig administration="true" />
    <synthea:assignToAttributeConfig attribute="chemotherapy_i_order" />
    <synthea:encounterContext requiresEncounterContext="true" encounterId="SCLC_Treatment_Encounter"
        encounterClass="inpatient" encounterCodeSystem="http://snomed.info/sct"
        encounterCode="185347001" encounterCodeDisplay="Encounter for problem (procedure)" />
  </bpmn:extensionElements>
</bpmn:task>
```

- `stateTypeConfig` says which Synthea state the element is, and which clinical code it carries (one code per state).
- Probabilities and conditions sit on the **sequence flows** (`synthea:probabilityConfig`, `synthea:conditionConfig`), not on the gateway.
- Encounters are **not drawn**: all states of one visit carry the same `encounterId`, and the converter creates the `Encounter` and `EncounterEnd` states.
- `assignToAttributeConfig` and `referencedByAttributeConfig` link a start state to its end state through an attribute name (for example which medication is discontinued).

All attributes are optional in the model. Which ones a state needs depends on its state type, and that is what the lint rules and the converter check. Which type belongs on which BPMN element is in the [extension matrix](extension-matrix.md), and how to model a pathway with the types is in the [modeling guide](modeling-guide.md).

## The XSD

`extension/model/synthea.xsd` is **generated** from the moddle descriptor and the fixed value lists in `extension/model/synthea.values.json` by `npm run xsd:gen`. The descriptor is the only source: do not edit the XSD by hand. `npm run xsd:gen:check` fails when the XSD differs from what the descriptor would produce. A nested condition is declared under `synthea:condition`, the tag the modeler writes, and under the name of its field (`synthea:allow`, `synthea:conditions`), which is read as well.

| What | Who checks it |
|---|---|
| The structure of the extension elements and their attributes, and the fixed choices (enumerations, time units, comparison operators, gender, race) | the XSD (`npm run xsd:ext` validates a diagram against BPMN core and the extension together) |
| Required fields per state type, probability sums, unique names, default flows, encounter groups | the lint rules (`npm run lint:valid`, [lint rules](lint-rules.md)) |
| Whether the model can be turned into a Synthea module | the converter (`npm run convert:check`) |

The BPMN core XSD does not cover `<extensionElements>`. A diagram that passes the core XSD says nothing about the extension data, so "the XSD passed" never means "the extension is valid". The decision is `npm run validate`.

## Keeping This Page Honest

- The type reference is generated by `npm run api:gen` from the descriptor. `npm run api:gen:check` runs in `npm run validate` and fails when the page is stale.
- The first code block is compared with `examples/consumer/src/main.js`, and the second one and the one in [Convert in Your Own Code](#convert-in-your-own-code) are run, by `extension/test/extension-api-doc.test.mjs`.
