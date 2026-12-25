/**
 * Code system URIs (as used by synthea:stateTypeConfig codeSystem, and synthea:Condition.codeSystem)
 * -> the names Synthea's GMF expects in `codes`.
 */
import { CODE_SYSTEMS_BY_STATE_TYPE, CODE_SYSTEM_URIS } from '../core/state-types.mjs';

// Code system URI -> Synthea's name (core/state-types.mjs).
/** @typedef {{uri: string, code: string, display: string}} Coding a code as the diagram has it */

const SYSTEMS = Object.fromEntries(Object.entries(CODE_SYSTEM_URIS).map(([name, uri]) => [uri, name]));

/**
 * The name Synthea uses for a code system.
 *
 * @param {string} uri a code system URI, e.g. `http://snomed.info/sct`
 * @returns {string|null} e.g. `SNOMED-CT`, or null when the URI is not one the converter knows
 */
export const systemName = (uri) => SYSTEMS[uri] ?? null;

/**
 * Which code systems each state type accepts, in Synthea's naming (implicit-rules.md, code system
 * table). A state type that is not listed carries no code. The list is in
 * extension/src/core/state-types.mjs (`codeSystems`).
 *
 * @type {Readonly<Record<string, string[]>>}
 */
export const SYSTEMS_BY_STATE_TYPE = CODE_SYSTEMS_BY_STATE_TYPE;

/**
 * The code of a node, read from `<synthea:stateTypeConfig codeSystem= code= codeDisplay= />`.
 * A state has one code (the extension keeps no other source of codes).
 *
 * @param {{ext: import('../core/element-types.mjs').ExtensionElements}} node an IR node (see ir.mjs)
 * @returns {Coding[]} the codings that have a code, at most one per config
 */
export function readCodings(node) {
  return (node.ext['synthea:StateTypeConfig'] ?? [])
    .filter((el) => el.code)
    .map((el) => ({ uri: el.codeSystem, code: el.code, display: el.codeDisplay }));
}

/**
 * The codes of a node as Synthea wants them for a state type: only the systems the state accepts,
 * in Synthea's naming.
 *
 * @param {{ext: import('../core/element-types.mjs').ExtensionElements}} node an IR node (see ir.mjs)
 * @param {string} stateType the GMF state type, e.g. `ConditionOnset`
 * @returns {{codes: {system: string, code: string, display: string}[], ignored: Coding[]}} `ignored` lists the
 *   codings that were left out (other vocabulary on the same element, e.g. IHE codes next to a SNOMED one)
 */
export function codesForState(node, stateType) {
  const allowed = SYSTEMS_BY_STATE_TYPE[stateType] ?? [];
  const codes = [];
  const ignored = [];
  for (const c of readCodings(node)) {
    const system = systemName(c.uri);
    if (system && allowed.includes(system) && c.code) {
      codes.push({ system, code: c.code, display: c.display ?? '' });
    } else {
      ignored.push(c);
    }
  }
  return { codes, ignored };
}
