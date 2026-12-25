// Module resolution for the tests that load bpmn-js (see modeler.mjs).
//
// The bpmn.io libraries are written for bundlers: their ES modules import a file without its
// extension (`./Viewer`), a directory (`./features/modeling`) and a directory that names its entry in
// a package.json of its own (`@bpmn-io/properties-panel/preact/jsx-runtime`), and their packages
// name the ES module build in the field `module`, which Node.js does not read. This hook resolves an
// `import` of such a specifier to the file a bundler would take and changes nothing else. So the
// whole modeler is loaded as ES modules, each of them once: no CommonJS build ends up beside the
// ES module build of the same library. It only reads the file system, so the same function serves
// `module.registerHooks()` and, on a Node.js without it, `module.register()`.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const isFile = (path) => existsSync(path) && statSync(path).isFile();
const isDirectory = (path) => existsSync(path) && statSync(path).isDirectory();

/**
 * The entry a directory names in a package.json of its own: the ES module build (`module`) before
 * the CommonJS one (`main`), as a bundler chooses.
 *
 * @param {string} directory
 * @returns {string|undefined}
 */
function entryOf(directory) {
  const manifest = join(directory, 'package.json');
  if (!isFile(manifest)) return undefined;
  const { module, main } = JSON.parse(readFileSync(manifest, 'utf8'));
  return [module, main].filter(Boolean).map((file) => join(directory, file)).find(isFile);
}

/**
 * The file a bundler takes for a path without extension, or undefined when there is none.
 *
 * @param {string} path - Absolute path as the import names it.
 * @returns {string|undefined}
 */
export function completePath(path) {
  if (isFile(path)) return path;
  if (isFile(`${path}.js`)) return `${path}.js`;
  if (!isDirectory(path)) return undefined;
  const entry = entryOf(path);
  if (entry) return entry;
  return isFile(join(path, 'index.js')) ? join(path, 'index.js') : undefined;
}

/**
 * The directory of an installed package, searched upwards from the importing file as Node.js does.
 *
 * @param {string} name - Package name.
 * @param {string} from - Directory of the importing file.
 * @returns {string|undefined}
 */
function packageDirectory(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (isFile(join(candidate, 'package.json'))) return candidate;
    if (dir === dirname(dir)) return undefined;
  }
}

/**
 * The path a specifier means when it is a relative path, or a package without an `exports` map or
 * a path into one; undefined for everything Node.js resolves by its own rules.
 *
 * @param {string} specifier
 * @param {string} parent - Directory of the importing file.
 * @returns {string|undefined}
 */
function pathOf(specifier, parent) {
  if (specifier.startsWith('./') || specifier.startsWith('../')) return resolvePath(parent, specifier);
  const match = /^((?:@[^/]+\/)?[^/@:.][^/:]*)(?:\/(.+))?$/.exec(specifier);
  if (!match) return undefined;
  const directory = packageDirectory(match[1], parent);
  if (!directory) return undefined;
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  // A package with an `exports` map says itself what an import gets.
  if (manifest.exports) return undefined;
  return match[2] ? join(directory, match[2]) : entryOf(directory);
}

/**
 * The `resolve` hook.
 *
 * @param {string} specifier
 * @param {{ parentURL?: string, conditions?: string[] }} context
 * @param {Function} nextResolve
 * @returns {object} What `nextResolve` returns.
 */
export function resolve(specifier, context, nextResolve) {
  // `require()` resolves all three by its own rules.
  if (context.parentURL?.startsWith('file:') && !context.conditions?.includes('require')) {
    const path = pathOf(specifier, dirname(fileURLToPath(context.parentURL)));
    const file = path && completePath(path);
    if (file) return nextResolve(pathToFileURL(file).href, context);
  }
  return nextResolve(specifier, context);
}
