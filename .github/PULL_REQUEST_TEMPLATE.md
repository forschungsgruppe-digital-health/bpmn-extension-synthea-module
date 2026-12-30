<!--
Base branch: dev. The title becomes the commit Release Please reads:
<type>[(scope)][!]: <description>, for example "fix: keep empty notes".
See CONTRIBUTING.md#pull-requests.
-->

## What and why



## Checks

- [ ] `npm run validate` passes
- [ ] The title's type fits the change (`!` for a breaking one)
- [ ] After a descriptor change: `npm run xsd:gen` ran and the XSD is committed
- [ ] No release version and no `CHANGELOG.md` entry is edited by hand, except for a repair that `docs/releasing.md` describes
