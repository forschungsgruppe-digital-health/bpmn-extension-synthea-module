// Bundles the bpmnlint configuration (.bpmnlintrc + the synthea plugin and its rules) into one
// ES module the browser can load. Same job as `bpmnlint-pack-config`, with the tools already in
// this repo.
//
//   node tools/pack-lint-config.mjs            writes extension/lint/lint-config.js
//
// The file is committed and shipped as `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint`; the modeler demo imports
// the same file. A test (extension/test/lint-config.test.mjs) fails when it is stale. The version
// fields are left out, so that a release does not change the file.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const compileConfig = require('bpmnlint/lib/support/compile-config');
const NodeResolver = require('bpmnlint/lib/resolver/node-resolver');

export const outfile = resolve(root, 'extension/lint/lint-config.js');

const withoutVersion = {
  name: 'without-version',
  setup(b) {
    b.onLoad({ filter: /synthea\.json$/ }, (args) => {
      const { version, ...descriptor } = JSON.parse(readFileSync(args.path, 'utf8'));
      return { contents: JSON.stringify(descriptor), loader: 'json' };
    });
  }
};

/** The bundled configuration as source text. */
export async function packLintConfig() {
  const rc = JSON.parse(readFileSync(resolve(root, '.bpmnlintrc'), 'utf8'));

  // The resolver must look for plugins from the repo root, whatever directory this is run from.
  const resolver = new NodeResolver({ require: createRequire(resolve(root, 'package.json')) });
  const source = await compileConfig(rc, resolver);

  const result = await build({
    stdin: { contents: source, resolveDir: root, sourcefile: 'lint-config-entry.js', loader: 'js' },
    absWorkingDir: root,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    minify: true,
    plugins: [withoutVersion],
    write: false,
    logLevel: 'warning'
  });
  return result.outputFiles[0].text;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  writeFileSync(outfile, await packLintConfig());
  console.log(`lint config packed: ${outfile.replace(`${root}/`, '')}`);
}
