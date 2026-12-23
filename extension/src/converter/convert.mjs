/**
 * Pure pipeline: BPMN XML strings in, GMF module objects + diagnostics out.
 */
import { Diagnostics } from './diagnostics.mjs';
import { parseBpmn } from './parse.mjs';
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
import target from './synthea-target.json' with { type: 'json' };

// Written into every module, so a file that is passed on says which Synthea it was built for.
const MODULE_REMARK = `Converted from BPMN by bpmn-js-synthea-extension; built against Synthea ${target.version}.`;

/**
 * The module name of a file: its name without extension (`.bpmn` or `.xml`) and with `-` written
 * as `_`. It is also what CallSubmodule refers to until layout.mjs turns it into a path.
 *
 * @param {string} path the path of a .bpmn or .xml file
 * @returns {string} e.g. `anemia_submodule` for `examples/lung-cancer/bpmn/anemia-submodule.bpmn`
 */
export const fileBaseFor = (path) =>
  path.split('/').pop().replace(/\.(bpmn|xml)$/i, '').replace(/-/g, '_');

/**
 * The whole pipeline: BPMN XML in, Synthea modules and messages out. Pure: it reads and writes no
 * file (cli.mjs and write.mjs do), so it runs in the browser too.
 *
 * @param {{path: string, xml: string}[]} inputs the BPMN files of one pathway (a main module and its submodules)
 *   and the DMN files (`.dmn`) with the decisions their business rule tasks refer to
 * @param {{strict?: boolean, fuse?: boolean}} [options] `strict`: a required field the model lacks is an error;
 *   `fuse`: merge the helper states that exist only because of a gateway
 * @returns {Promise<{modules: {fileBase: string, path: string, ok: boolean, json: {name: string, remarks: string[], states: object, gmf_version: number}}[], diagnostics: import('./diagnostics.mjs').Diagnostics}>}
 *   the modules (`ok` is false when one of their messages is an error) and all messages
 */
export async function convert(inputs, { strict = false, fuse = false } = {}) {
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
      continue;
    }
    for (const w of parsed.warnings) diag.error('PARSE_WARNING', w, { module: fileBase });

    convertDefinitions(parsed.definitions, fileBase, diag, modules, { strict, fuse, decisions, misread: parsed.misread });
  }

  checkEncountersAcrossSubprocesses(modules, diag);
  verifySubmodules(modules, diag);
  verifyFlow(modules, diag);
  assignPaths(modules);

  const results = modules.map((m) => ({
    fileBase: m.fileBase,
    path: m.path,
    ok: diag.forModule(m.fileBase).every((i) => i.level !== 'error'),
    json: { name: m.name, remarks: [MODULE_REMARK], states: m.states, gmf_version: target.gmfVersion }
  }));
  return { modules: results, diagnostics: diag };
}

/**
 * Everything that happens to one parsed file, up to the finished (or incomplete) modules. Shared by
 * `convert` and by `checkDefinitions`, which the lint uses on the moddle tree it already has.
 *
 * @param {object} definitions the parsed `bpmn:Definitions`
 * @param {string} fileBase the module name of the file (see `fileBaseFor`)
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages
 * @param {object[]} modules receives the finished modules (one per process in the file)
 * @param {{strict?: boolean, fuse?: boolean, decisions?: Map<string, object>, misread?: {owner: object, message: string}[]}} [options]
 *   as for `convert`; without `decisions` (the lint sees one diagram only) business rule tasks are not expanded;
 *   `misread`: the attributes that were read as another value (see `parseBpmn`)
 */
export function convertDefinitions(definitions, fileBase, diag, modules, { strict = false, fuse = false, decisions, misread = [] } = {}) {
  const built = buildModules(definitions, fileBase, diag);
  for (const { owner, message } of misread) {
    diag.error('VALUE_MISREAD', message, { module: moduleOf(owner, built)?.fileBase ?? fileBase, element: owner.id, label: owner.name });
  }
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
 * @param {object} definitions the parsed `bpmn:Definitions`
 * @param {string} [fileBase] the module name used in the messages
 * @returns {object[]} the converter's messages for the diagram (see `Diagnostics#items`)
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
