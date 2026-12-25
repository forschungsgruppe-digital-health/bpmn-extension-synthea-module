/**
 * The fields Synthea requires per state type, and the check of a GMF state against them. The list
 * itself is in extension/src/core/state-types.mjs (`required`), next to everything else that is
 * known about a state type; the notes on where it is more lenient than the wiki are there too.
 */
import * as stateTypes from '../core/state-types.mjs';

/**
 * The fields Synthea requires per state type. An array entry is a choice group: exactly one of its
 * fields must be present. Encounter is handled in `missingFields` (it depends on `wellness`).
 *
 * @type {Readonly<Record<string, (string|string[])[]>>}
 */
export const REQUIRED_FIELDS = stateTypes.REQUIRED_FIELDS;

const present = (state, field) => {
  const v = state[field];
  return v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);
};

/**
 * Checks a state against `REQUIRED_FIELDS` (and the rule for the encounter class and code).
 *
 * @param {import('./emit.mjs').GmfState} state a GMF state
 * @returns {string[]} what is missing, e.g. `["category", "one of exact | range"]`; empty when the state is complete
 */
export function missingFields(state) {
  const missing = [];
  // A wellness encounter is scheduled by Synthea itself and needs no class or code.
  const required = state.type === 'Encounter'
    ? (state.wellness ? [] : ['encounter_class', 'codes'])
    : REQUIRED_FIELDS[state.type] ?? [];
  for (const need of required) {
    if (Array.isArray(need)) {
      if (!need.some((f) => present(state, f))) missing.push(`one of ${need.join(' | ')}`);
    } else if (!present(state, need)) {
      missing.push(need);
    }
  }
  return missing;
}
