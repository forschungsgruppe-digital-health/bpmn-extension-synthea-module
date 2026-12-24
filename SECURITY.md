# Security Policy

This is a research prototype for **synthetic data only**. Never send real patient data to this
project or its maintainers, also not in a report.

## Supported Versions

Security fixes go only into the newest [release](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/releases).
Older ones get no backports.

| Version | Supported |
|---------|-----------|
| Latest `0.x` release | Yes |
| Older `0.x` releases | No |

A fix ships in the next release from `dev`, made by the normal Release Please workflow (see
[`CONTRIBUTING.md`](CONTRIBUTING.md)). To receive fixes, upgrade to the latest release. This policy
will be revised when `1.0.0` is released.

## Scope

In scope:

- The package `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`: the moddle descriptor and the generated XSD, the bpmn-js
  modules, the bundled lint configuration and the converter with its command line `bpmn2gmf`.
- The modeler in `demo/` and the documentation site on GitHub Pages.
- The workflows under `.github/workflows/`, the dev container, the Docker setup and the scripts in
  `tools/`.
- Secrets that were committed or leaked by this repository.

Out of scope:

- Vulnerabilities in upstream packages such as `bpmn-js`, `bpmn-moddle`, `dmn-js` or `bpmnlint`, and in
  Synthea itself. Report them to their maintainers. If such a vulnerability affects this project in a
  way that needs a change here, report that here too.
- Clinical correctness of a pathway or of simulated data: open a normal issue.

## Reporting a Vulnerability

Do **not** open a public issue, pull request or discussion for a suspected vulnerability that is not
public yet.

Report it privately through GitHub's private vulnerability reporting: open the repository's
**Security** tab and click **Report a vulnerability**, or go directly to
<https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/security/advisories/new>.

Please include:

- the affected version(s) and component (package, converter, workflow, modeler, …),
- steps or a minimal diagram that reproduces the issue, with synthetic data only,
- the impact you expect, and any fix you suggest.

If you cannot use private vulnerability reporting, open a public issue that asks for a private
contact. Do not put any details of the vulnerability in it.

A dependency with an already published advisory is public knowledge: a normal issue or pull request
is fine for it.

## What to Expect

We are a small research group and handle reports on a best-effort basis. We aim to:

- acknowledge your report within **5 working days**,
- send a first assessment (accepted or declined, with a severity estimate) within **10 working days**,
- release a fix for confirmed high or critical issues within **30 days** of the assessment, and for
  other confirmed issues in a later regular release.

We keep you updated in the private advisory while we work on it. Once a fix is released, we publish a
GitHub security advisory (with a CVE if one applies) and credit you, unless you prefer to stay
anonymous. Please keep the details private until that advisory is published.
