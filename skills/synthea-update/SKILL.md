---
name: synthea-update
description: Update this repository to a new Synthea release. Use when asked to move to another Synthea version or to check what a new release changes.
---

# Synthea update

Follow `docs/updating-synthea.md`; it names the commands and files. In addition:

1. Ask before downloading a jar, and take it only from the official releases of `synthetichealth/synthea`.
2. Run the comparison first and change nothing. Report each difference with the files it affects, read the release notes, and wait for a go-ahead.
3. A change in the golden files is a finding to explain, not something to overwrite silently.
4. Follow `AGENTS.md`: ask before adding a dependency or changing the extension `uri` or `prefix`. Do not commit or push unless asked.
5. State what was not checked: changed behavior and the wiki values are not covered by the comparison.

## Stop and ask for human review if

- a `synthea:` type or property would have to be renamed or removed (diagrams already in use would break);
- a golden file in `extension/test/golden/` would change.
