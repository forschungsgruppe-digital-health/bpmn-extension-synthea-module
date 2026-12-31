# BPMN Extension Synthea Module

[![CI](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/actions/workflows/validate.yml)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

**Model a patient pathway in BPMN and turn it into a runnable [Synthea](https://github.com/synthetichealth/synthea) module.**

> **Status: under development — research prototype.**
> The moddle schema, the properties panel and the converter may change without notice.
> Use it with **synthetic data only**; it is not meant to process real patient data.

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](docs/updating-synthea.md).

> **Live preview:** <https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/>
> (the guides, the modeler with the extension and the converter result for the lung cancer pathway).

## Install

npm has release candidates only, and installs them by their tag:

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-synthea-module@rc
```

Keep the `@rc` until a stable version is out: without it, npm installs an empty placeholder version.
[Install](docs/extension-api.md#install) has more, and [docs/extension-api.md](docs/extension-api.md)
shows how to register the extension in your own bpmn-js modeler or read the data in Node.js.

## What It Does

BPMN has no probabilities, no Synthea state types and no encounter groups. This repository adds
them as a [bpmn.io](https://bpmn.io) extension in the namespace `synthea:`, without changing the BPMN
standard, and ships a converter that writes the result as Synthea Generic Module Framework (GMF)
JSON. A pathway stays readable for people; the extension carries what the machine needs.

Everything is stored as standard BPMN `extensionElements`; tools that do not know the extension keep
the model unchanged:

```xml
<bpmn:task id="Task_1" name="Diagnosis: Anemia">
  <bpmn:extensionElements>
    <synthea:stateTypeConfig stateType="ConditionOnset" codeSystem="http://snomed.info/sct"
                             code="271737000" codeDisplay="Anemia (disorder)" />
  </bpmn:extensionElements>
</bpmn:task>
```

The properties panel of the modeler offers the `synthea:` fields that fit the element, and lint rules
report mistakes while you model: probabilities that add up to more than 1, inconsistent encounter
groups, missing fields.

## From BPMN to Synthea

In the modeler, **Convert to Synthea** shows the Synthea module as a graph, as JSON and as messages that
explain what to fix. Everything stays in the browser. On the command line, with Node.js 22.12 or newer:

```bash
npx @forschungsgruppe-digital-health/bpmn-extension-synthea-module@rc my-pathway --strict --out-dir out/modules
```

`my-pathway` is a folder with the `.bpmn` and `.dmn` files of one pathway. With a checkout of the
repository you also get the modeler, the example pathway and a script that runs the modules in Synthea:

```bash
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module.git
cd bpmn-extension-synthea-module
npm ci

npm run demo                                                      # the modeler with the extension, in the browser
npm run bpmn2gmf -- examples/lung-cancer --out-dir out/modules   # write the Synthea modules
tools/generate-testdata.sh out                                    # convert, run Synthea v4.0.0, write FHIR patients to out/
```

`npm ci` needs Node.js 22 (from 22.22.2) or 24 (from 24.15). Without Node.js, `docker compose up` serves
the modeler on <http://localhost:5173/>, and `docker compose run --rm testdata` writes the test data.
[docs/converter-overview.md](docs/converter-overview.md) has the options, the stages of the converter
and how to convert your own pathway.

## What Is Supported and What Is Not

Exclusive gateways with probabilities or conditions on their flows, timers, call activities, sub-processes and DMN decision tables convert directly; structured parallel and inclusive blocks are rewritten into a sequence. Boundary events, complex and event-based gateways, event and ad-hoc sub-processes, transactions, loop markers and the `Physiology` state are rejected with their own error code.

**Read [docs/limitations.md](docs/limitations.md) before you rely on a result:** it lists what the converter refuses, what it changes, what no check covers and what you cannot model.

## Where to Start

The [published site](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/) has all guides in reading order, next to the modeler. The same pages are in `docs/`:

- [Quickstart](docs/quickstart.md): an example, a change, a conversion and a tiny pathway of your own, in about ten minutes.
- [Modeling guide](docs/modeling-guide.md): how to model a pathway so it converts.
- [Limitations](docs/limitations.md): what the tool cannot do, changes or does not check.
- [Extension API](docs/extension-api.md): use the package in your own modeler or in Node.js.
- [Several extensions in one editor](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/blob/dev/docs/several-extensions.md): a modeler with this extension, medical terminology, FHIR mapping and bpm-plus-diagnostics, and the versions they need together.
- [Developer guide](docs/developer-guide.md): setup, which file to change for which goal, and the checks.

Not on the site: the [architecture](docs/ARCHITECTURE.md) (arc42, with the parts of the repository in
chapter 5), the [design decisions](docs/adr/), the [example pathway](examples/lung-cancer/README.md),
how a [release](docs/releasing.md) is made and [published](docs/publishing.md), what runs
in [CI](docs/continuous-integration.md), and [SECURITY.md](SECURITY.md).

## Funding

This work is part of **MiHUB – Medical Informatics Hub**, a Digital Progress Hub
(Digitaler FortschrittsHub Gesundheit) of the German Medical Informatics
Initiative (MII).

MiHUB is funded by the German Federal Ministry of Research, Technology and Space
(Bundesministerium für Forschung, Technologie und Raumfahrt, BMFTR) under grant
number **01ZZ2506A** (01/2026 – 12/2029). The responsibility for the content of
this publication lies with the authors.

- Project: <https://mihubx.de/mihub/>
- Funding record: [Förderkatalog des Bundes, FKZ 01ZZ2506A](https://foerderportal.bund.de/foekat/jsp/SucheAction.do?actionMode=view&fkz=01ZZ2506A)
- Funder: BMFTR ([ROR 04pz7b180](https://ror.org/04pz7b180))

<details>
<summary>Förderhinweis (deutsch)</summary>

Das diesem Repository zugrunde liegende Vorhaben wurde mit Mitteln des
Bundesministeriums für Forschung, Technologie und Raumfahrt (BMFTR) unter dem
Förderkennzeichen 01ZZ2506A gefördert. Die Verantwortung für den Inhalt dieser
Veröffentlichung liegt bei den Autor:innen.

</details>

## Contributing

Run `npm run validate` before a commit or pull request. Pull requests go to `dev` and are
squash-merged, so their title is the [Conventional Commit](https://www.conventionalcommits.org/)
that counts. The namespace `uri` and `prefix` of the extension must not change, or diagrams already in
the wild break. See [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) for AI coding agents, and
the [developer guide](docs/developer-guide.md).

## Citation

If you use this software, please cite it using the metadata in [CITATION.cff](CITATION.cff).

## License

[MIT](LICENSE).

The pathway models in `examples/lung-cancer/` and the files in `extension/test/golden/` are modeled after
and generated from Synthea modules, which are Apache-2.0 licensed (Copyright The MITRE Corporation and the
Synthea contributors); the license text and Synthea's notices on RxNorm, LOINC and SNOMED CT are in
`LICENSE` and `NOTICE.md` in `examples/lung-cancer/`.

The demo uses [bpmn-js](https://github.com/bpmn-io/bpmn-js), which is MIT licensed with one additional
condition: the bpmn.io watermark must not be removed or hidden in any application that uses it. See
<https://bpmn.io/license/>.
