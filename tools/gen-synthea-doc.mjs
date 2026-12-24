#!/usr/bin/env node
/**
 * Writes the table "per state" of docs/updating-synthea.md from the code, so it cannot go stale:
 * the states from tools/synthea-version.json, the `synthea:` types from the registry of the state
 * types (extension/src/core/state-types.mjs), and the lint rules whose source names the state or
 * asks the registry for a group the state belongs to.
 *
 *   node tools/gen-synthea-doc.mjs          write
 *   node tools/gen-synthea-doc.mjs --check  exit 1 if the page is stale
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CONFIG_READ_BY,
  assigning,
  needingEncounter,
  readBy,
  referencing,
  targetingEncounter,
  waiting,
  withCodeSystem
} from '../extension/src/core/state-types.mjs';

// The functions of the registry a lint rule can ask for a group of state types.
const GROUPS = { assigning, needingEncounter, readBy, referencing, targetingEncounter, waiting, withCodeSystem };

const here = (p) => new URL(p, import.meta.url);
const PAGE = fileURLToPath(here('../docs/updating-synthea.md'));
const [BEGIN, END] = ['<!-- states:begin -->', '<!-- states:end -->'];

/**
 * The state types a lint rule asks the registry for: every call of one of its group functions in
 * the source of the rule, e.g. `assigning()` or `withCodeSystem('LOINC')`.
 *
 * @param {string} source the source of the rule
 * @returns {string[]} the state types of those groups
 */
function groupsAsked(source) {
  const calls = [...source.matchAll(new RegExp(`\\b(${Object.keys(GROUPS).join('|')})\\((?:'([^']*)')?\\)`, 'g'))];
  return calls.flatMap(([, name, argument]) => GROUPS[name](argument));
}

/** @returns {string} the page as it should be */
export function render() {
  const { engine } = JSON.parse(readFileSync(here('./synthea-version.json'), 'utf8'));
  const dir = here('../extension/lint/bpmnlint-plugin-synthea/rules/');
  const rules = readdirSync(dir).sort().map((f) => [f.replace('.js', ''), readFileSync(new URL(f, dir), 'utf8')]);
  const code = (list) => list.map((x) => `\`${x}\``).join(', ') || '—';
  const rows = Object.keys(engine.states).map((state) => {
    const types = Object.entries(CONFIG_READ_BY).filter(([, s]) => s.includes(state)).map(([t]) => t.replace('synthea:', ''));
    const file = ['Encounter', 'EncounterEnd'].includes(state) ? 'encounters.mjs' : 'emit.mjs';
    const named = rules.filter(([, source]) => source.includes(`'${state}'`) || groupsAsked(source).includes(state)).map(([name]) => name);
    return `| \`${state}\` | ${code(types)} | \`${file}\` | ${code(named)} |`;
  });
  const table = ['| Synthea state | `synthea:` types (besides `StateTypeConfig`) | Converter | Lint rules that name the state |', '|---|---|---|---|', ...rows].join('\n');
  const page = readFileSync(PAGE, 'utf8');
  return `${page.slice(0, page.indexOf(BEGIN) + BEGIN.length)}\n${table}\n${page.slice(page.indexOf(END))}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = render();
  if (!process.argv.includes('--check')) writeFileSync(PAGE, page);
  else if (page !== readFileSync(PAGE, 'utf8')) {
    console.error('docs/updating-synthea.md is stale: run npm run synthea:doc');
    process.exit(1);
  }
}
