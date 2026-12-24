#!/usr/bin/env node
/**
 * Compares a Synthea jar with what this repository was built against (tools/synthea-version.json):
 * the state, transition and condition classes of the engine and their fields.
 *
 *   node tools/check-synthea-version.mjs <synthea-with-dependencies.jar>          exit 1 on differences
 *   node tools/check-synthea-version.mjs <synthea-with-dependencies.jar> --write  take over the jar's lists
 *
 * Needs a JDK (`javap`) and `unzip`. It finds added and removed classes and fields, not changed
 * behaviour: for that run `npm run synthea:smoke`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const VERSION_FILE = fileURLToPath(new URL('./synthea-version.json', import.meta.url));
const ENGINE = 'org.mitre.synthea.engine.';
const GROUPS = { states: 'State', transitions: 'Transition', conditions: 'Logic' };

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/**
 * Reads the engine classes of a jar. Only classes that can occur in a module are listed (not
 * abstract, derived from the group's base class), each with its own and inherited fields.
 *
 * @param {string} jar path of the jar
 * @returns {{states: object, transitions: object, conditions: object}} class name -> sorted field names
 */
export function readEngine(jar) {
  const names = run('unzip', ['-Z1', jar])
    .split('\n')
    .filter((n) => /^org\/mitre\/synthea\/engine\/(State|Transition|Logic)(\$\w+)?\.class$/.test(n))
    .map((n) => n.slice(0, -'.class'.length).replaceAll('/', '.'));
  const classes = new Map();
  let current = null;
  for (const line of run('javap', ['-p', '-cp', jar, ...names]).split('\n')) {
    const head = line.match(/^(?!\s)(.*?)\b(class|interface) ([\w.$]+)(?:<.*?>)?(?: extends ([\w.$]+))?/);
    if (head) {
      current = { abstract: /\babstract\b/.test(head[1]) || head[2] === 'interface', parent: head[4], fields: [] };
      classes.set(head[3], current);
    } else if (current && line.endsWith(';') && !line.includes('(') && !/\bstatic\b/.test(line)) {
      current.fields.push(line.slice(0, -1).trim().split(' ').pop());
    }
  }
  const result = {};
  for (const [group, base] of Object.entries(GROUPS)) {
    const found = {};
    for (const [name, cls] of classes) {
      if (cls.abstract || !name.startsWith(`${ENGINE}${base}$`)) continue;
      const fields = new Set();
      let c = cls;
      let derived = false;
      while (c) {
        c.fields.filter((f) => !f.includes('$')).forEach((f) => fields.add(f));
        derived ||= c.parent === `${ENGINE}${base}`;
        c = classes.get(c.parent);
      }
      if (derived) found[name.split('$')[1]] = [...fields].sort();
    }
    result[group] = Object.fromEntries(Object.entries(found).sort(([a], [b]) => a.localeCompare(b)));
  }
  return result;
}

/**
 * The differences between two engine descriptions, one line each.
 *
 * @param {object} known from tools/synthea-version.json
 * @param {object} found from `readEngine`
 * @returns {string[]} empty when they agree
 */
export function differences(known, found) {
  const out = [];
  for (const group of Object.keys(GROUPS)) {
    const [a, b] = [known[group] ?? {}, found[group] ?? {}];
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!a[name]) out.push(`${group}: new class ${name} (fields: ${b[name].join(', ') || 'none'})`);
      else if (!b[name]) out.push(`${group}: class ${name} is gone`);
      else {
        for (const f of b[name].filter((x) => !a[name].includes(x))) out.push(`${group}: ${name} has a new field ${f}`);
        for (const f of a[name].filter((x) => !b[name].includes(x))) out.push(`${group}: ${name} no longer has the field ${f}`);
      }
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const jar = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!jar) {
    console.error('usage: node tools/check-synthea-version.mjs <synthea-with-dependencies.jar> [--write]');
    process.exit(2);
  }
  const known = JSON.parse(readFileSync(VERSION_FILE, 'utf8'));
  const found = readEngine(jar);
  const sha256 = createHash('sha256').update(readFileSync(jar)).digest('hex');
  const diff = differences(known.engine, found);
  console.log(sha256 === known.sha256 ? `The jar is the pinned ${known.version}.` : `The jar is not the pinned ${known.version} (SHA-256 ${sha256}).`);
  console.log(diff.length ? diff.join('\n') : 'No differences in states, transitions, conditions and their fields.');
  if (process.argv.includes('--write')) {
    writeFileSync(VERSION_FILE, `${JSON.stringify({ ...known, sha256, engine: found }, null, 2)}\n`);
    console.log(`Wrote the lists and the SHA-256 to tools/synthea-version.json; set "version" there yourself.`);
  } else {
    process.exit(diff.length ? 1 : 0);
  }
}
