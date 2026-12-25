# 10. Quality Requirements

_Makes the quality goals of [chapter 1](01_introduction_and_goals.md#quality-goals) concrete as scenarios that can be checked._

## Quality Tree

| Quality | Goal |
|---|---|
| Functional correctness | Correct Synthea modules |
| Compatibility | Standard BPMN |
| Usability | Usable without knowing GMF |
| Testability and maintainability | Checks decide, not opinions |
| Installability | The package works in a project outside this repository |

## Quality Scenarios

| # | When | Then | Checked by |
|---|---|---|---|
| Q1 | a change alters a converted lung cancer module | the tests fail until the golden file is deliberately rewritten | `npm test` |
| Q2 | the lung cancer pathway is converted strictly | there is no error and nothing is incomplete | `npm run convert:check` |
| Q3 | the converted modules are started in Synthea v4.0.0 | the engine loads them and all submodules without an exception | `npm run synthea:smoke` (by hand, needs Java) |
| Q4 | a diagram passes the lint, the round trip and the extension XSD | it converts without an error | `lint-contract.test.mjs`, `misread.test.mjs` |
| Q5 | a diagram with `synthea:` data is loaded and saved | nothing is lost and no warning appears | `npm run roundtrip` |
| Q6 | an invalid example is linted | the lint fails | `npm run lint:invalid` (CI) |
| Q7 | the descriptor changes without regenerating XSD or type reference | the build fails | the drift checks in `npm run validate` |
| Q8 | the same input is converted in the browser and on the command line | the result is the same | `browser-parity.test.mjs` |
| Q9 | the packed package is installed into a minimal project | it builds and the converter runs, also on the oldest supported Node.js | `npm run test:consumer` (CI) |
| Q10 | a person new to the project draws a small pathway using only the documentation | it converts | not automated; open in [issue 17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/17) |

Not covered: whether a pathway is clinically right, and whether the simulated population matches
real rates ([What Is Not Automated](../validator-overview.md#what-is-not-automated)).

---

[← Architecture index](../ARCHITECTURE.md)
