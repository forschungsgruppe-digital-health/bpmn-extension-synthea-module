# 11. Risks and Technical Debt

_Lists what could cause trouble and what is knowingly left unfinished._

## Risks

| Risk | Effect | What helps today |
|---|---|---|
| Clinical content is only reviewed by hand | a pathway can convert cleanly and still be wrong | review by the author; no automated check |
| The simulated population is not compared with real data | rates in test data may be implausible | none; the data is for testing only |
| A new Synthea version changes states or behavior | modules fail or behave differently | the version is fixed in `tools/synthea-version.json`; [Updating Synthea](../updating-synthea.md) describes the comparison and the checks |
| The engine run is not part of CI | a module that passes all checks could fail in Synthea | run `synthea:smoke` by hand after converter changes |
| Handover to a new maintainer | knowledge gets lost | documentation, ADRs and tests; the newcomer test is open ([issue 17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/17)) |

## Technical Debt and Known Limits

What the tool cannot do for a user is in [Limitations](../limitations.md); this table is the technical debt behind it.

| Item | Detail |
|---|---|
| Missing transition types | `lookup_table_transition` and `type_of_care_transition` cannot be modeled ([Conversion Rules](../implicit-rules.md)). |
| Nested conditions in the panel | at most three sub-conditions, one level deep; the XML has no such limit. The lint does not check nested sub-conditions completely. |
| Order checks | they only warn, because the graph cannot tell that two branches exclude each other. Attribute and event order are covered in part. |
| Bundled lint configuration | the package ships the rules as one generated file for the browser; after a change to a rule or the converter it has to be rebuilt (`npm run lint:pack`, checked by a test). It is not a `bpmnlint` plugin for a consumer's own `.bpmnlintrc`. |
| Upstream comparison | the comparison with Synthea's own modules lives on the branch `upstream-comparison` and no longer runs on `dev`. |
| The site shows `main` | a change on `dev` reaches the site with the next pull request into `main` ([chapter 7](07_deployment_view.md)). |
| Release PR checks | they wait for a manual approval, unless a token of its own is set up ([Releasing](../releasing.md#checks-that-start-by-themselves)). |
| Palliative care | the palliative sub-pathway is not part of the lung cancer example yet. |

Open work is tracked in the
[issues](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues).

---

[← Architecture index](../ARCHITECTURE.md)
