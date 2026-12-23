---
name: moddle-extension-review
description: Review a moddle extension descriptor (the JSON model file) for correct structure and namespace hygiene. Use when creating or changing files under extension/model/.
---

# Moddle extension descriptor review

Check every `extension/model/*.json` descriptor against these rules:

- `name`, `uri`, and `prefix` are all present; the `uri` is a stable, owned URI.
- Types that attach under `bpmn:extensionElements` declare `"superClass": ["Element"]`.
- Attributes use `"isAttr": true`; repeatable children use `"isMany": true`; text content uses `"isBody": true`.
- The descriptor is registered in `.bpmnlintrc` under `moddleExtensions`, keyed by its `prefix`; the lint, the round trip and the XSD tools read it only from there.
- A diagram in `examples/valid/` or `examples/lung-cancer/` uses each new type, so that the round trip and the extension XSD check cover it.
- `"xml": { "tagAlias": "lowerCase" }` makes bpmn-moddle write type `DelayConfig` as `<synthea:delayConfig>`. It writes a nested element under the tag of its type, not under the name of the property (`<synthea:condition>` for `allow`), and reads both.
- `version` is owned by Release Please: report a mismatch (`npm run versions`), never fix the value. Do not confuse it with the data-format version at the end of the `uri`.
- The `prefix` is never `bpmn`, `bpmndi`, `dc`, or `di` — custom data must live in its own namespace.
- Flag any attempt to extend top-level `bpmn:Definitions`: the stock XSD does not cleanly allow it.

After a change, regenerate and commit the XSD (`npm run xsd:gen`) and the type reference (`npm run api:gen`).
Confirm with `npm run validate:diagram` that the descriptor still parses, that the data of the examples comes back unchanged and that the generated XSD accepts it.
Report findings; do not edit unless asked.
