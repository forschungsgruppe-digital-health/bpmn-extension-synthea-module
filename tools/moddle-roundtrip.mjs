#!/usr/bin/env node
//
// Round-trip every example diagram, or the diagrams given as arguments,
// through bpmn-moddle with the custom extension registered, and fail unless
// the data comes back unchanged.
//
// The descriptors are the ones .bpmnlintrc registers under "moddleExtensions"
// (tools/lib/config.mjs; the run fails if an extension/model/*.json is not
// registered there). The diagrams are every one under examples/
// (tools/lib/diagrams.mjs), or, with arguments, the files and the diagrams
// under the directories they name (resolveDiagrams; a path that does not
// exist or a directory without a diagram fails):
//
//   node tools/moddle-roundtrip.mjs                       # examples/, the gate
//   node tools/moddle-roundtrip.mjs diagrams/order.bpmn   # npm run roundtrip -- <path>...
//
// Each diagram goes through these stages:
//
//   0. namespace  A registered prefix bound to another URI than its
//                 descriptor's uri (xmlns:synthea=".../synthea/1.1") fails:
//                 bpmn-moddle would read that data untyped and cannot write the
//                 diagram back. A positive fixture (examples/valid/ and the
//                 pathway in examples/lung-cancer/) also fails
//                 on another format version of the namespace under any prefix
//                 (xmlns:synthea2=".../synthea/2.0"); in examples/invalid/
//                 that may be a negative test for the lint plugin.
//   1. import     fromXML. Any warning fails (unknown element or attribute,
//                 unresolved reference, ...).
//      fixture    A positive fixture must hold data that bpmn-moddle reads as
//                 a type of one of this repository's descriptors (an element
//                 such as <synthea:stateTypeConfig>, or an attribute of an "extends"
//                 type). Without any, every stage below passes without having
//                 checked extension data.
//   2. read       Values bpmn-moddle changes while reading, without a warning,
//                 fail. moddle converts primitive values from the XML string
//                 silently: a Boolean is true only for exactly "true", so "1",
//                 "TRUE" and " true" all become false; an Integer goes through
//                 parseInt ("high" -> NaN, "3.7" -> 3), a Real through
//                 parseFloat ("INF" -> NaN). A single-valued child element that
//                 occurs more than once keeps only its last occurrence. To see
//                 what the file says, the diagram is read a second time with a
//                 copy of the descriptor in which these properties are Strings
//                 and repeatable. This covers the extension's own properties;
//                 BPMN core attributes are converted the same way but are not
//                 checked here.
//   3. export     toXML of the model from step 1. Any warning fails.
//   4. re-import  fromXML of the exported XML. Any warning fails, and the model
//                 must equal the one from step 1, property by property, BPMN
//                 core included (an unset property equals its default,
//                 references compare by id, namespace declarations are ignored).
//
// So the diagram passes only if bpmn-moddle reads every extension value as
// written and writes back what it read: what a bpmn-js consumer would save is
// what the file says. This is the check that actually covers your
// <extensionElements>, which the XSD does not.
//
// Finally, a run without arguments fails unless every descriptor of this
// repository is exercised: at least one positive fixture must hold data of its
// types. With arguments it checks the diagrams named and skips this coverage
// check, which only a run over all of examples/ can decide. A file under
// examples/valid/ or examples/lung-cancer/ is a positive fixture however its path is spelled
// (./examples/valid/a.bpmn, an absolute path); any other file needs no
// extension data, and data in another format version of the namespace is not
// checked, as for the negative fixtures.
//
// Requires a prior `npm ci`.
import { readFileSync, realpathSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BpmnModdle } from 'bpmn-moddle';
import { bindingProblems, ConfigError, loadDescriptors } from './lib/config.mjs';
import { DiagramsError, findDiagrams, resolveDiagrams } from './lib/diagrams.mjs';
import { namespaceDeclarations } from './validate-xsd-ext.mjs';

// moddle primitives that bpmn-moddle converts from the XML string on read
const CONVERTED = new Set(['Boolean', 'Integer', 'Real']);
const PRIMITIVES = new Set(['String', ...CONVERTED]);

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isElement = (v) => v !== null && typeof v === 'object' && typeof v.$type === 'string';
const isXmlns = (name) => name === 'xmlns' || name.startsWith('xmlns:');
// SameValueZero: NaN equals NaN (the read check reports it), -0 equals 0.
const same = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b));
// A property written as a child element of its own (not an attribute or text).
const isChildProperty = (p) => !p.isAttr && !p.isBody && !p.isVirtual;

const fmt = (v) => {
  if (v === undefined) return '(unset)';
  if (isElement(v)) return `<${v.$type}>`;
  return typeof v === 'string' ? JSON.stringify(v) : String(v);
};

// Location of an element in messages: the nearest id, then the property path.
const label = (el) => (el.id ? `${el.$type}#${el.id}` : el.$type);
const childAt = (at, segment, child) => (child.id ? label(child) : `${at} > ${segment} (${child.$type})`);
const segmentOf = (p, index) => `${p.ns.localName}${p.isMany ? `[${index}]` : ''}`;

// The property's values as an array, in XML order. An unset property has none.
const valuesOf = (el, p) => {
  if (!has(el, p.name)) return [];
  const v = el[p.name];
  if (Array.isArray(v)) return v;
  return v === undefined || v === null ? [] : [v];
};

/**
 * A copy of the descriptor that makes bpmn-moddle keep what the file says:
 * Boolean, Integer and Real properties are read as String, and single-valued
 * child elements are read as repeatable, so none is overwritten by a later one.
 * The element structure is the same as with the real descriptor.
 */
export function rawDescriptor(descriptor) {
  return {
    ...descriptor,
    types: (descriptor.types || []).map((t) => ({
      ...t,
      properties: (t.properties || []).map((p) => {
        const q = { ...p };
        if (CONVERTED.has(p.type)) {
          q.type = 'String';
          delete q.default;
        }
        if (isChildProperty(p)) q.isMany = true;
        return q;
      })
    }))
  };
}

/**
 * Why bpmn-moddle's reading of `raw` as `type` loses information, or null if
 * it does not. `value` is what bpmn-moddle read.
 */
export function lossyRead(type, raw, value) {
  if (typeof raw !== 'string') return null;
  if (type === 'Boolean') {
    if (raw === 'true' || raw === 'false') return null;
    return `${fmt(raw)} is read as ${value}: bpmn-moddle reads only "true" as true and anything else as false. Write "true" or "false".`;
  }
  if (type !== 'Integer' && type !== 'Real') return null;
  // Integer is read with parseInt, Real with parseFloat; moddle writes String(value).
  const written = String(value);
  // comes back as written ("3", "NaN")
  if (raw.trim() === written) return null;
  if (Number.isNaN(value)) {
    return `${fmt(raw)} is not ${type === 'Integer' ? 'an integer' : 'a number'}: it is read as NaN and written back as "NaN".`;
  }
  // the same number, spelled differently ("007", "1.50", "1e3" for a Real)
  const sameNumber = Number.isFinite(value) && Number(raw) === value && (type === 'Real' || Number.isSafeInteger(value));
  return sameNumber ? null : `${fmt(raw)} is read as ${written} and written back as "${written}".`;
}

/**
 * Compare the model bpmn-moddle read (`typed`) with the same diagram read
 * through rawDescriptor() (`raw`), and report every extension value that the
 * real descriptor read differently from what the file says. `prefixes` names
 * the extensions whose values are checked: a prefix or a Set of them.
 * @returns {string[]}
 */
export function checkReads(typed, raw, prefixes, at = label(typed)) {
  const out = [];
  // Foreign (generic) elements keep their attributes and text as strings.
  if (typed.$descriptor.isGeneric) return out;
  const isOurs = typeof prefixes === 'string' ? (p) => p === prefixes : (p) => prefixes.has(p);
  for (const p of typed.$descriptor.properties) {
    if (p.isVirtual) continue;
    const ours = isOurs(p.ns.prefix);
    const typedValues = valuesOf(typed, p);
    let rawValues = valuesOf(raw, p);
    if (ours && isChildProperty(p) && !p.isMany) {
      if (rawValues.length > 1) {
        out.push(
          `${at}: ${p.ns.name} holds one value, but the element has ${rawValues.length} of them; ` +
            'bpmn-moddle keeps only the last.'
        );
      }
      // bpmn-moddle kept the last occurrence
      rawValues = rawValues.slice(-1);
    }
    if (ours && CONVERTED.has(p.type)) {
      typedValues.forEach((value, i) => {
        const why = lossyRead(p.type, rawValues[i], value);
        if (why) out.push(`${at}: ${p.ns.name} ${why}`);
      });
    } else if (!p.isReference && !PRIMITIVES.has(p.type)) {
      typedValues.forEach((child, i) => {
        if (isElement(child) && isElement(rawValues[i])) {
          out.push(...checkReads(child, rawValues[i], prefixes, childAt(at, segmentOf(p, i), child)));
        }
      });
    }
  }
  return out;
}

function diffAttrs(a = {}, b = {}, at, what, out) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => !isXmlns(k)));
  for (const k of keys) {
    if (!same(a[k], b[k])) out.push(`${at}: ${what} ${k} ${fmt(a[k])} became ${fmt(b[k])}`);
  }
}

function diffGeneric(a, b, at, out) {
  const own = (el) => Object.fromEntries(Object.entries(el).filter(([k]) => k !== '$type' && k !== '$children'));
  diffAttrs(own(a), own(b), at, 'attribute', out);
  const ca = a.$children || [];
  const cb = b.$children || [];
  if (ca.length !== cb.length) {
    out.push(`${at}: ${ca.length} child element(s) became ${cb.length}`);
    return;
  }
  ca.forEach((child, i) => diffElement(child, cb[i], childAt(at, `${child.$type}[${i}]`, child), out));
}

function diffElement(a, b, at, out) {
  if (a.$type !== b.$type) {
    out.push(`${at}: element ${a.$type} became ${b.$type}`);
    return;
  }
  if (a.$descriptor.isGeneric) {
    diffGeneric(a, b, at, out);
    return;
  }
  for (const p of a.$descriptor.properties) {
    if (p.isVirtual) continue;
    // An unset property reads as its default; moddle does not write a value
    // that equals the default.
    const effective = (el) => {
      const v = has(el, p.name) ? el[p.name] : undefined;
      if (p.isMany) return Array.isArray(v) ? v : [];
      return v === undefined || v === null ? p.default : v;
    };
    const va = effective(a);
    const vb = effective(b);
    const pairs = p.isMany ? va.map((x, i) => [x, vb[i], i]) : [[va, vb]];
    if (p.isMany && va.length !== vb.length) {
      out.push(`${at}: ${p.ns.name} had ${va.length} value(s), after the round-trip ${vb.length}`);
      continue;
    }
    for (const [x, y, i] of pairs) {
      const name = p.isMany ? `${p.ns.name}[${i}]` : p.ns.name;
      if (p.isReference) {
        if (x?.id !== y?.id) out.push(`${at}: ${name} referenced ${fmt(x?.id)}, after the round-trip ${fmt(y?.id)}`);
      } else if (isElement(x) && isElement(y)) {
        diffElement(x, y, childAt(at, segmentOf(p, i), x), out);
      } else if (!same(x, y)) {
        out.push(`${at}: ${name} ${fmt(x)} became ${fmt(y)}`);
      }
    }
  }
  diffAttrs(a.$attrs, b.$attrs, at, 'unknown attribute', out);
}

/**
 * Deep-compare two bpmn-moddle models of the same diagram.
 * @returns {string[]} one message per difference, empty if they are equal
 */
export function compareModels(a, b) {
  const out = [];
  diffElement(a, b, label(a), out);
  return out;
}

/**
 * The prefixes in `prefixes` (a Set) whose descriptor types hold data in the
 * model under `root`: a typed element of the extension, or a value of one of
 * its properties on another element (an attribute of an "extends" type, e.g.
 * <bpmn:task synthea:priority="3">). Generic elements, which bpmn-moddle made of
 * data it has no type for, do not count.
 * @returns {Set<string>}
 */
export function typedPrefixes(root, prefixes) {
  const found = new Set();
  const seen = new Set();
  const visit = (el) => {
    if (seen.has(el) || el.$descriptor.isGeneric) return;
    seen.add(el);
    if (prefixes.has(el.$descriptor.ns.prefix)) found.add(el.$descriptor.ns.prefix);
    for (const p of el.$descriptor.properties) {
      if (p.isVirtual || !has(el, p.name)) continue;
      if (prefixes.has(p.ns.prefix) && valuesOf(el, p).length) found.add(p.ns.prefix);
      if (!p.isReference) valuesOf(el, p).filter(isElement).forEach(visit);
    }
  };
  visit(root);
  return found;
}

/**
 * Build the round-trip check.
 * @param {object|object[]} descriptors the descriptor(s) whose data is checked
 *   (this repository's own)
 * @param {{ extra?: object[] }} [options] `extra`: further descriptors to
 *   register only, so their data is typed but not checked (e.g. a third-party
 *   extension that .bpmnlintrc also lists)
 * @returns {((xml: string, options?: { positive?: boolean }) => Promise<string[]>) &
 *   { check: (xml: string, options?: { positive?: boolean }) => Promise<{ problems: string[], typed: Set<string> }> }}
 *   resolves to one message per problem, each prefixed with its stage; empty
 *   if the diagram round-trips. With `positive` (a positive fixture),
 *   it also fails on a diagram without data of the checked
 *   descriptors and on another format version of their namespaces. `check`
 *   also resolves to the prefixes whose data the diagram holds. Rejects if the
 *   XML cannot be parsed at all.
 */
export function createRoundtrip(descriptors, { extra = [] } = {}) {
  const own = [].concat(descriptors);
  const all = [...own, ...extra];
  const prefixes = new Set(own.map((d) => d.prefix));
  const moddle = new BpmnModdle(Object.fromEntries(all.map((d) => [d.prefix, d])));
  const rawModdle = new BpmnModdle(
    Object.fromEntries([...own.map(rawDescriptor), ...extra].map((d) => [d.prefix, d]))
  );
  const names = [...prefixes].join(', ');

  async function check(xml, { positive = false } = {}) {
    const problems = [];
    const typed = new Set();
    const report = (stage, messages) => messages.forEach((m) => problems.push(`${stage}: ${m}`));
    const messagesOf = (warnings = []) => warnings.map((w) => w.message);

    // XML the scan cannot read is left to fromXML, which reports it.
    let declarations = [];
    try {
      declarations = namespaceDeclarations(xml);
    } catch {
      declarations = [];
    }
    const misbound = bindingProblems(declarations, all);
    report('namespace', misbound);
    // bpmn-moddle cannot write such a diagram back (toXML throws).
    if (misbound.length) return { problems, typed };
    if (positive) report('namespace', bindingProblems(declarations, all, { variantsOf: own }));

    const first = await moddle.fromXML(xml);
    const warnings = messagesOf(first.warnings);
    report('import', warnings);
    typedPrefixes(first.rootElement, prefixes).forEach((p) => typed.add(p));
    if (positive && !typed.size) {
      report('fixture', [
        `no ${names} data that bpmn-moddle reads as a type of the descriptor (e.g. an element under ` +
          '<bpmn:extensionElements>). A positive fixture must exercise the extension, or this round-trip, ' +
          'the lint and the extension XSD pass without checking any of its data.'
      ]);
    }
    // Whatever was skipped on import is gone already; comparing what is left
    // would only repeat that.
    if (warnings.length) return { problems, typed };

    const raw = await rawModdle.fromXML(xml);
    report('read', checkReads(first.rootElement, raw.rootElement, prefixes));

    const exported = await moddle.toXML(first.rootElement);
    report('export', messagesOf(exported.warnings));

    const second = await moddle.fromXML(exported.xml);
    report('re-import', messagesOf(second.warnings));
    report('changed', compareModels(first.rootElement, second.rootElement));
    return { problems, typed };
  }

  const roundtrip = async (xml, options) => (await check(xml, options)).problems;
  roundtrip.check = check;
  return roundtrip;
}

// ---- CLI ---------------------------------------------------------------
// Run only when this file is the entry point, not when a test imports it.
// Compare real paths, so a symlinked invocation path still counts.
const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
})();

if (isMain) {
  const args = process.argv.slice(2);
  if (args.some((a) => a.startsWith('-'))) {
    console.error('usage: node tools/moddle-roundtrip.mjs [<file or directory>...]  (write a path that starts with "-" as ./-name)');
    process.exit(2);
  }
  const explicit = args.length > 0;
  let registered;
  let files;
  try {
    registered = loadDescriptors();
    files = explicit ? resolveDiagrams(args) : findDiagrams('examples');
  } catch (err) {
    if (!(err instanceof ConfigError || err instanceof DiagramsError)) throw err;
    console.error(err.message);
    process.exit(1);
  }
  const own = registered.filter((d) => d.own);
  const roundtrip = createRoundtrip(
    own.map((d) => d.descriptor),
    { extra: registered.filter((d) => !d.own).map((d) => d.descriptor) }
  );

  if (!files.length) {
    console.error('No example diagrams found under examples/.');
    process.exit(1);
  }

  // A positive fixture: a file under one of these, however the path is spelled.
  const positiveDirs = ['examples/valid/', 'examples/lung-cancer/'];
  const isPositive = (file) => {
    const path = relative(process.cwd(), resolve(file)).split('\\').join('/');
    return positiveDirs.some((dir) => path.startsWith(dir));
  };

  let failed = 0;
  const exercised = new Set();
  for (const file of files) {
    const positive = isPositive(file);
    let problems;
    try {
      const result = await roundtrip.check(readFileSync(file, 'utf8'), { positive });
      problems = result.problems;
      if (positive) result.typed.forEach((p) => exercised.add(p));
    } catch (err) {
      problems = [`parse: ${err.message}`];
    }
    if (problems.length) {
      failed++;
      console.error(`FAIL ${file}`);
      problems.forEach((p) => console.error(`     - ${p}`));
    } else {
      console.log(`OK   ${file}`);
    }
  }

  // Every descriptor must be exercised by a positive fixture, or the checks
  // pass over its types without ever seeing them. Only a run over all of
  // examples/ can tell.
  if (explicit) {
    console.log(
      `note: ${files.length} diagram(s) from the paths given. The check that every descriptor is used by a ` +
        'positive fixture is skipped; it runs without arguments (npm run roundtrip).'
    );
  }
  for (const { path, descriptor } of explicit ? [] : own) {
    if (exercised.has(descriptor.prefix)) continue;
    failed++;
    console.error(
      `FAIL ${path}: no positive fixture (a diagram under ${positiveDirs.join(' or ')}) holds ${descriptor.prefix} data ` +
        'that bpmn-moddle reads as its types, so no check ever sees them. Add one.'
    );
  }

  process.exit(failed ? 1 : 0);
}
