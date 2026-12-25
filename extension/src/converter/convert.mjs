/**
 * Pure pipeline: BPMN XML strings in, GMF module objects + diagnostics out.
 */
import { Diagnostics } from './diagnostics.mjs';
import { parseBpmn, syntheaElements } from './parse.mjs';
import { buildModules, first } from './ir.mjs';
import { resolveStates } from './resolve.mjs';
import { synthesizeEncounters } from './encounters.mjs';
import { buildTransition } from './transitions.mjs';
import { emitState } from './emit.mjs';
import { verifyModule, verifySubmodules } from './verify.mjs';
import { verifyFlow } from './verify-flow.mjs';
import { missingFields } from './required-fields.mjs';
import { fuseGateways, fuseComplexTransitions } from './fuse.mjs';
import { assignPaths } from './layout.mjs';
import { readDecisions, expandDecisions } from './dmn.mjs';
import { valueProblems } from '../core/ranges.mjs';
import target from './synthea-target.json' with { type: 'json' };

// Written into every module, so a file that is passed on says which Synthea it was built for.
const MODULE_REMARK = `Converted from BPMN by @forschungsgruppe-digital-health/bpmn-extension-synthea-module; built against Synthea ${target.version}.`;

/**
 * The module name of a file: its name without folders (split at `/` and at `\`, so a Windows path
 * works on every system), without extension (`.bpmn` or `.xml`) and with `-` written as `_`. It is
 * also what CallSubmodule refers to until layout.mjs turns it into a path. The result is not checked
 * here: `convert` reports a name that is none as `MODULE_NAME_INVALID`.
 *
 * @param {string} path the path of a .bpmn or .xml file
 * @returns {string} e.g. `anemia_submodule` for `examples/lung-cancer/bpmn/anemia-submodule.bpmn`
 */
export const fileBaseFor = (path) =>
  path.split(/[/\\]/).pop().replace(/\.(bpmn|xml)$/i, '').replace(/-/g, '_');

/**
 * What a module name has to look like: letters, digits, `_` and `.`, and not a `.` at the start.
 * The name becomes the file name of the module and the path a CallSubmodule state names, so it
 * must mean the same on every system.
 */
const MODULE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.]*$/;

// The options of `convert`. One that is not listed is a mistake of the caller (a typo would
// otherwise switch a check off without a word).
const OPTIONS = ['strict', 'fuse'];

// A wrong call is a programming error, not a problem of a diagram: it throws instead of being a message.
function checkArguments(inputs, options) {
  const shape = 'an array of { path: string, xml: string }';
  if (!Array.isArray(inputs)) {
    throw new TypeError(`convert: inputs must be ${shape}, got ${inputs === null ? 'null' : typeof inputs}.`);
  }
  inputs.forEach((input, i) => {
    if (typeof input?.path !== 'string' || typeof input?.xml !== 'string') {
      throw new TypeError(`convert: inputs must be ${shape}; inputs[${i}] is not.`);
    }
  });
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(`convert: options must be an object with ${OPTIONS.join(', ')}.`);
  }
  const unknown = Object.keys(options).filter((key) => !OPTIONS.includes(key));
  if (unknown.length) {
    throw new TypeError(`convert: unknown option(s) ${unknown.join(', ')}. Known options: ${OPTIONS.join(', ')}.`);
  }
}

/**
 * A module as Synthea reads it: the content of its JSON file.
 *
 * @typedef {{name: string, remarks: string[], states: Record<string, import('./emit.mjs').GmfState>, gmf_version: number}} GmfModule
 */

/**
 * The whole pipeline: BPMN XML in, Synthea modules and messages out. Pure: it reads and writes no
 * file (cli.mjs and write.mjs do), so it runs in the browser too.
 *
 * @param {{path: string, xml: string}[]} inputs the BPMN files of one pathway (a main module and its submodules)
 *   and the DMN files (`.dmn`) with the decisions their business rule tasks refer to
 * @param {{strict?: boolean, fuse?: boolean}} [options] `strict`: a required field the model lacks is an error;
 *   `fuse`: merge the helper states that exist only because of a gateway
 * @throws {TypeError} when `inputs` is not such an array, or `options` has a key that is not listed here
 * @returns {Promise<{modules: {fileBase: string, source: string, path: string, ok: boolean, json: GmfModule}[], diagnostics: import('./diagnostics.mjs').Diagnostics}>}
 *   the modules (`ok` is false when one of their messages is an error) and all messages. `source` is the
 *   module name of the file a module was made from (`fileBaseFor` of its path): the same as `fileBase`,
 *   except for a second pool and a sub-process, which become modules of their own. A file whose
 *   name is no module name (`MODULE_NAME_INVALID`) and files that give the same module name
 *   (`MODULE_NAME_DUPLICATE`) are errors, so no module is written under a wrong name or over another one.
 */
export async function convert(inputs, options = {}) {
  checkArguments(inputs, options);
  const { strict = false, fuse = false } = options;
  const diag = new Diagnostics();
  const modules = [];
  const isDmn = ({ path }) => /\.dmn$/i.test(path);
  const decisions = await readDecisions(inputs.filter(isDmn), diag);

  for (const { path, xml } of inputs.filter((i) => !isDmn(i))) {
    const fileBase = fileBaseFor(path);
    let parsed;
    try {
      parsed = await parseBpmn(xml);
    } catch (err) {
      diag.error('PARSE_FAILED', err.message, { module: fileBase });
      checkModuleName(path, fileBase, [], diag);
      continue;
    }
    for (const w of parsed.warnings) diag.error('PARSE_WARNING', w, { module: fileBase });

    const before = modules.length;
    convertDefinitions(parsed.definitions, fileBase, diag, modules, { strict, fuse, decisions, misread: parsed.misread });
    const own = modules.slice(before);
    for (const m of own) {
      m.file = path;
      m.source = fileBase;
    }
    checkModuleName(path, fileBase, own, diag);
  }

  checkDuplicateNames(modules, diag);
  checkEncountersAcrossSubprocesses(modules, diag);
  verifySubmodules(modules, diag);
  verifyFlow(modules, diag);
  assignPaths(modules);

  const results = modules.map((m) => ({
    fileBase: m.fileBase,
    source: m.source,
    path: m.path,
    ok: diag.forModule(m.fileBase).every((i) => i.level !== 'error'),
    json: { name: m.name, remarks: [MODULE_REMARK], states: m.states, gmf_version: target.gmfVersion }
  }));
  return { modules: results, diagnostics: diag };
}

// The file name is the module name, the file name of the module and what CallSubmodule refers to.
// A name that is none is reported on every module of the file (a second pool and a sub-process get
// their names from it), so none of them is written.
function checkModuleName(path, fileBase, own, diag) {
  if (MODULE_NAME.test(fileBase)) return;
  const message = `The file "${path}" gives the module name "${fileBase}", which ${fileBase ? 'cannot be used' : 'is empty'}: a module name consists of letters (a to z, A to Z), digits, "_" and ".", and does not start with ".". Rename the file ("-" in the file name is written as "_").`;
  const names = new Set([fileBase, ...own.map((m) => m.fileBase)]);
  for (const module of names) diag.error('MODULE_NAME_INVALID', message, { module });
}

// Two modules with one name would be written to one file, the second over the first, and a
// CallSubmodule could mean either. Upper and lower case are not told apart, as on the file systems
// of Windows and macOS. Reported on each of them, so none is written.
function checkDuplicateNames(modules, diag) {
  const byName = new Map();
  for (const m of modules) {
    const key = m.fileBase.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), m]);
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const files = [...new Set(group.map((m) => m.file))];
    const from = files.length > 1
      ? `more than one file gives it: ${files.map((f) => `"${f}"`).join(' and ')}`
      : `the file "${files[0]}" is given more than once, or gives it more than once`;
    const names = [...new Set(group.map((m) => m.fileBase))];
    const shown = names.map((n) => `"${n}"`).join(' and ');
    for (const module of names) {
      diag.error(
        'MODULE_NAME_DUPLICATE',
        `The module name ${shown} is not unique in this run: ${from}. The modules would be written to the same file, so none of them is written. Rename one of the files; a second pool and a sub-process take their module name from the file name.`,
        { module }
      );
    }
  }
}

/**
 * Everything that happens to one parsed file, up to the finished (or incomplete) modules. Shared by
 * `convert` and by `checkDefinitions`, which the lint uses on the moddle tree it already has.
 *
 * @param {import('./parse.mjs').BpmnElement} definitions the parsed `bpmn:Definitions`
 * @param {string} fileBase the module name of the file (see `fileBaseFor`)
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages
 * @param {import('./ir.mjs').IrModule[]} modules receives the finished modules (one per process in the file)
 * @param {{strict?: boolean, fuse?: boolean, decisions?: Map<string, import('./dmn.mjs').DmnDecision>, misread?: {owner: import('./parse.mjs').BpmnElement, message: string}[]}} [options]
 *   as for `convert`; without `decisions` (the lint sees one diagram only) business rule tasks are not expanded;
 *   `misread`: the attributes that were read as another value (see `parseBpmn`)
 */
export function convertDefinitions(definitions, fileBase, diag, modules, { strict = false, fuse = false, decisions, misread = [] } = {}) {
  const built = buildModules(definitions, fileBase, diag);
  for (const { owner, message } of misread) {
    diag.error('VALUE_MISREAD', message, { module: moduleOf(owner, built)?.fileBase ?? fileBase, element: owner.id, label: owner.name });
  }
  checkValues(definitions, built, fileBase, diag);
  for (const module of built) {
    expandDecisions(module, decisions, diag);
    resolveStates(module, diag);
    synthesizeEncounters(module, diag);
    const states = {};
    for (const node of module.nodes.values()) {
      if (!node.stateName) continue;
      const state = emitState(node, module, diag);
      if (!state) continue;
      const transition = buildTransition(node, module, diag);
      states[node.stateName] = { ...state, ...transition };
    }
    terminateDeaths(module, states, diag);
    if (fuse) {
      const gateways = [...module.nodes.values()].filter((n) => n.kind === 'gateway' && n.stateType === 'Simple').map((n) => n.stateName);
      const removed = fuseGateways(states, gateways);
      if (removed) diag.note('GATEWAYS_FUSED', `${removed} gateway state(s) merged into their neighbours.`, { module: module.fileBase });
      const folded = fuseComplexTransitions(states, gateways);
      if (folded) diag.note('COMPLEX_TRANSITION', `${folded} probability gateway(s) folded into a complex_transition of the conditional state before them.`, { module: module.fileBase });
    }
    // Structural checks are meaningless on a partial module (cascading noise).
    if (diag.forModule(module.fileBase).every((i) => i.level !== 'error')) {
      verifyModule(module, states, diag, { strict });
      markIncomplete(states);
    }
    module.states = states;
    modules.push(module);

  }
}

// The numbers and units of time in the diagram, against the limits the properties panel and the
// lint use as well (extension/src/core/ranges.mjs). A value Synthea cannot use is an error, so the
// module is not written; one that is only implausible is a warning.
function checkValues(definitions, built, fileBase, diag) {
  for (const { element, owner } of syntheaElements(definitions)) {
    const where = { module: moduleOf(owner, built)?.fileBase ?? fileBase, element: owner.id, label: owner.name };
    for (const problem of valueProblems(element)) {
      if (problem.level === 'warning') diag.warn('VALUE_IMPLAUSIBLE', problem.message, where);
      else if (problem.kind === 'unit') diag.error('TIME_UNIT_UNKNOWN', problem.message, where);
      else diag.error('VALUE_OUT_OF_RANGE', problem.message, where);
    }
  }
}

// The module an element ends up in: that of the innermost process or sub-process that became one.
function moduleOf(element, modules) {
  for (let el = element; el; el = el.$parent) {
    const module = modules.find((m) => m.processId === el.id);
    if (module) return module;
  }
  return undefined;
}

/**
 * Synchronous check of one parsed diagram, for the lint (extension/src/converter is the single source of what
 * the converter can and cannot convert). Strict, like `npm run convert:check` and the validation: a
 * field Synthea requires that is missing is an error, where a plain conversion only marks the state
 * as incomplete. Not run here: the check that sub-modules exist (they are other files) and the
 * writing of paths.
 *
 * @param {import('./parse.mjs').BpmnElement} definitions the parsed `bpmn:Definitions`
 * @param {string} [fileBase] the module name used in the messages
 * @returns {import('./diagnostics.mjs').Message[]} the converter's messages for the diagram (see `Diagnostics#items`)
 */
export function checkDefinitions(definitions, fileBase = 'diagram') {
  const diag = new Diagnostics();
  const modules = [];
  convertDefinitions(definitions, fileBase, diag, modules, { strict: true });
  checkEncountersAcrossSubprocesses(modules, diag);
  verifyFlow(modules, diag);
  return diag.items;
}

// An encounter is synthesized per module, so an encounterId must not be used both in a module and
// in a module that was made from a sub-process inside it.
function checkEncountersAcrossSubprocesses(modules, diag) {
  const idsOf = (m) => new Set([...m.nodes.values()].map((n) => first(n.ext, 'synthea:EncounterContext')?.encounterId).filter(Boolean));
  const byName = new Map(modules.map((m) => [m.fileBase, m]));
  for (const m of modules.filter((x) => x.parent)) {
    const parentIds = idsOf(byName.get(m.parent));
    for (const id of idsOf(m)) {
      if (parentIds.has(id)) {
        diag.error('ENCOUNTER_ACROSS_SUBPROCESS', `Encounter "${id}" is used inside the sub-process and outside it; an encounter cannot span two modules. Use a different encounterId inside, or keep the whole encounter on one side.`, { module: m.fileBase });
      }
    }
  }
}

// A Death state drawn as an end event has no outgoing flow, but Synthea wants it
// to continue to a Terminal state ("typically", States wiki): reuse the module's
// Terminal state, or add one.
function terminateDeaths(module, states, diag) {
  const deaths = [...module.nodes.values()].filter(
    (n) => n.stateType === 'Death' && !n.outgoing.length && states[n.stateName]
  );
  if (!deaths.length) return;

  let terminal = Object.keys(states).find((name) => states[name].type === 'Terminal');
  if (!terminal) {
    terminal = 'Terminal';
    while (terminal in states) terminal += '_';
    states[terminal] = { type: 'Terminal' };
    diag.note('TERMINAL_SYNTHESIZED', `Added a Terminal state "${terminal}" for the Death state(s) to end in.`, { module: module.fileBase });
  }
  for (const n of deaths) states[n.stateName].direct_transition = terminal;
}

// Makes the gaps visible in the output itself: a state that lacks fields Synthea
// requires carries a remark saying so (Synthea ignores unknown remarks).
function markIncomplete(states) {
  for (const state of Object.values(states)) {
    const missing = missingFields(state);
    if (missing.length) {
      state.remarks = [`bpmn2gmf: not complete, required field(s) missing: ${missing.join(', ')}`, ...(state.remarks ?? [])];
    }
  }
}
