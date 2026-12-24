# Consumer example

A minimal project that uses the extension as a file-based dependency
(`"@forschungsgruppe-digital-health/bpmn-extension-synthea-module": "file:../.."` in `package.json`).

```bash
npm install
npm run build      # bundles the modeler with the extension
npm run dev        # starts it on http://localhost:5173
npm run convert    # runs the converter (bin: bpmn2gmf) on diagram.bpmn
```

`src/main.js` shows what a project has to do: add the module (next to the
properties panel modules, which the extension needs) to
`additionalModules` and register the moddle extension under the `synthea` prefix.
The lint (`bpmn-js-bpmnlint` with `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint`) is optional.
So is the result of a conversion on the canvas (`@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback`
with `convert` of `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter`).
