---
name: moddle-extension-review
description: Review a moddle extension descriptor (the JSON model file) for correct structure and namespace hygiene. Use when creating or changing files under extension/model/.
---

# Moddle extension descriptor review

Check every `extension/model/*.json` descriptor against these rules:

- `name`, `uri`, and `prefix` are all present; the `uri` is a stable, owned URI and ends in the version of the data format (`/1.0`).
- Types that attach under `bpmn:extensionElements` declare `"superClass": ["Element"]`.
- Attributes use `"isAttr": true`; repeatable children use `"isMany": true`; text content uses `"isBody": true`.
- The descriptor is registered in `.bpmnlintrc` under `moddleExtensions`, keyed by its `prefix`; the lint, the round trip and the XSD tools read it only from there.
- A diagram in `examples/valid/` or `examples/lung-cancer/` uses each new type, so that the round trip and the extension XSD check cover it.
- `"xml": { "tagAlias": "lowerCase" }` makes bpmn-moddle write type `DelayConfig` as `<synthea:delayConfig>`. It writes a nested element under the tag of its type, not under the name of the property (`<synthea:condition>` for `allow`), and reads both.
- `version` is owned by Release Please: report a mismatch (`npm run versions`), never fix the value. Do not confuse it with the data-format version at the end of the `uri`.
- Every `synthea:` element and attribute that `examples/`, the docs and `extension/src/` use is a type or property in the descriptor. The round trip checks only the examples.
- Changes after a release: compare the descriptor with the one of the last release tag (`git diff <tag> -- extension/model/`). Report each of these as unsafe: a type or property that is renamed or removed, a changed default, a new type, and a new child element (a property without `isAttr` and `isBody`) in an existing type. Older installations drop such data on save, or stored files change their meaning. Only a new optional attribute without a default passes. More structure belongs in a new element with its own namespace and descriptor. See [Changing the Data Format After a Release](../../docs/concepts.md#changing-the-data-format-after-a-release).
- The `prefix` is never `bpmn`, `bpmndi`, `dc`, or `di` — custom data must live in its own namespace.
- Flag any attempt to extend top-level `bpmn:Definitions`: the stock XSD does not cleanly allow it.

After a change, regenerate and commit the XSD (`npm run xsd:gen`) and the type reference (`npm run api:gen`), and make the same change to the JSDoc types in `extension/src/core/element-types.mjs`.
Confirm with `npm run validate:diagram` that the descriptor still parses, that the data of the examples comes back unchanged and that the generated XSD accepts it.
Report findings; do not edit unless asked.
