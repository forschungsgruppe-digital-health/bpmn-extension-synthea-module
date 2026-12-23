#!/usr/bin/env node
//
// Validate every example diagram, or the diagrams given as arguments, against
// BPMN core (BPMN20.xsd) AND the extension's own XSD, in a single pass.
//
// HOW: BPMN20.xsd admits foreign content through lax wildcards: <xsd:any
// processContents="lax"> in <extensionElements> (and in a few other places)
// and <xsd:anyAttribute processContents="lax"> on most elements. A validator
// checks such content only if it holds a declaration for it. So we build a
// tiny "driver" schema that imports BOTH BPMN20.xsd and the freshly generated
// extension XSD; xmllint then validates core + extension together. BPMN20.xsd
// is NOT modified.
//
// WHICH: every descriptor of this repository that .bpmnlintrc registers under
// "moddleExtensions" (tools/lib/config.mjs; the run fails if an
// extension/model/*.json is not registered), one pass per descriptor, over
// every diagram under examples/ (tools/lib/diagrams.mjs). Finding no diagram
// fails. With arguments, the diagrams are the files and the diagrams under the
// directories they name (resolveDiagrams); a path that does not exist or a
// directory without a diagram fails:
//
//   node tools/validate-xsd-ext.mjs                       # examples/, the gate
//   node tools/validate-xsd-ext.mjs diagrams/order.bpmn   # npm run xsd:ext -- <path>...
//
// Lax also means that an element or attribute in the extension namespace that
// the extension XSD does NOT declare (a typo such as <synthea:delayConfg>, the
// type name <synthea:DelayConfig> in place of the tag bpmn-moddle writes, or
// synthea:prio="3" on a task) is skipped, not rejected. xmllint cannot be told
// otherwise without changing BPMN20.xsd, so this script also scans each
// diagram for names in the descriptor's namespace and fails on every one the
// XSD has no global declaration for where a wildcard admits it: an element
// whose parent is not in that namespace, and an attribute on an element that
// is not in it. Everything inside a declared element is checked by xmllint,
// against that element's content model. An element spelled like its type is one
// bpmn-moddle reads, so only this check finds it. For the same reason it fails when a
// diagram binds the descriptor's prefix to another URI (e.g. another format
// version, xmlns:synthea=".../synthea/1.1"): that data is in a namespace the
// extension XSD does not cover, so xmllint would skip all of it.
//
// NEGATIVE FIXTURES: the diagrams in examples/invalid/ hold mistakes the lint
// has to find, one of them a unit of time that does not exist. The XSD knows
// the lists of allowed values too, so a run without arguments accepts such a
// value there, and says so. Every other violation in them fails, also a boolean
// written as "1": bpmn-moddle reads it as false, so the lint cannot find it. A
// run with arguments accepts nothing.
//
// SELF-CHECKS, run before any example; a failure prints xmllint's own output:
//   1. The driver schema compiles and loads both imports.
//   2. xmllint applies the extension XSD. A canary diagram with an error only
//      the extension XSD can find must be rejected for that error: an
//      undeclared attribute on a declared element or, if the XSD declares no
//      element, an invalid value of a declared non-string attribute. If it
//      declares neither, nothing can prove that the schema is applied: the
//      check is skipped with a loud warning, and only the names are checked.
//   3. The name scan is engaged: a canary with an undeclared element and an
//      undeclared attribute must fail for both.
//
// SCOPE: structure only. "Required category", cross-element rules, and other
// semantics live in the bpmnlint plugin — this does not replace it. The
// extension XSD is generated on the fly from the moddle descriptor, so it can
// never drift from the source of truth here.
//
// Requires: xmllint (libxml2-utils) and a prior `npm ci`.
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bindingProblems, ConfigError, loadDescriptors } from './lib/config.mjs';
import { DiagramsError, findDiagrams, resolveDiagrams } from './lib/diagrams.mjs';
import { generateXsd, loadValues } from './moddle-to-xsd.mjs';

const BPMN_NS = 'http://www.omg.org/spec/BPMN/20100524/MODEL';
const XSD_NS = 'http://www.w3.org/2001/XMLSchema';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

const XMLLINT_MISSING = 'xmllint not found. Install libxml2-utils (Debian/Ubuntu) or libxml2 (macOS).';

const DEFAULT_BPMN_XSD = fileURLToPath(
  new URL('../node_modules/bpmn-moddle/resources/bpmn/xsd/BPMN20.xsd', import.meta.url)
);

// ---- namespace-aware XML scan ------------------------------------------
// Just enough XML to find element and attribute names and their namespaces.
// xmllint parses the same file and reports anything malformed. Where this
// scanner meets markup it cannot read, it throws rather than guess, so such a
// file fails instead of passing unscanned.
const TOKEN = new RegExp(
  [
    /<!--[\s\S]*?-->/, // comment
    /<!\[CDATA\[[\s\S]*?\]\]>/, // CDATA section
    /<\?[\s\S]*?\?>/, // processing instruction, XML declaration
    /<!DOCTYPE(?:[^[>]|\[[\s\S]*?\])*>/, // document type declaration
    /<\/([^\s>]+)\s*>/, // end tag: $1 name
    /<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/, // start tag: $2 name, $3 attributes, $4 "/"
    /[^<]+/ // character data
  ]
    .map((r) => r.source)
    .join('|'),
  'y'
);
const ATTRIBUTE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

const decode = (value) =>
  value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_, ref) => {
    if (ref[0] !== '#') return ENTITIES[ref];
    return String.fromCodePoint(ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10));
  });

const newlines = (s) => {
  let n = 0;
  for (let i = s.indexOf('\n'); i >= 0; i = s.indexOf('\n', i + 1)) n++;
  return n;
};

/**
 * Visit the elements of an XML document in document order.
 *
 * `visit(el)` receives `{ qname, ns, local, line, parent, attrs, namespaces, resolve }`:
 * `ns` is the namespace URI (null if none), `parent` the parent's `el` (null
 * for the root), `attrs` the attributes other than namespace declarations,
 * each `{ qname, ns, local, value }`, `namespaces` the namespace declarations
 * on the element, each `{ prefix, uri }` (prefix "" for `xmlns`, uri null for
 * an empty value), and `resolve(qname)` resolves a QName-valued attribute (such
 * as an XSD `type`) in the element's scope.
 * Throws on markup it cannot read and on an undeclared namespace prefix.
 */
export function scanXml(xml, visit) {
  const open = [];
  let scope = new Map([['xml', XML_NS]]);
  let line = 1;
  let pos = 0;
  while (pos < xml.length) {
    TOKEN.lastIndex = pos;
    const m = TOKEN.exec(xml);
    if (!m) throw new Error(`line ${line}: cannot read the markup here`);
    const [token, endTag, startTag, attrText, empty] = m;
    if (startTag) {
      const parentScope = scope;
      const raw = [...attrText.matchAll(ATTRIBUTE)].map(([, qname, dq, sq]) => ({ qname, value: decode(dq ?? sq) }));
      const namespaces = [];
      for (const { qname, value } of raw) {
        if (qname !== 'xmlns' && !qname.startsWith('xmlns:')) continue;
        if (scope === parentScope) scope = new Map(parentScope);
        const prefix = qname === 'xmlns' ? '' : qname.slice('xmlns:'.length);
        scope.set(prefix, value || null);
        namespaces.push({ prefix, uri: value || null });
      }
      const elScope = scope;
      const at = line;
      const split = (qname, isAttribute) => {
        const i = qname.indexOf(':');
        if (i < 0) return { ns: isAttribute ? null : elScope.get('') ?? null, local: qname };
        const prefix = qname.slice(0, i);
        if (!elScope.get(prefix)) throw new Error(`line ${at}: namespace prefix "${prefix}" is not declared`);
        return { ns: elScope.get(prefix), local: qname.slice(i + 1) };
      };
      const el = {
        qname: startTag,
        ...split(startTag, false),
        line: at,
        parent: open.length ? open[open.length - 1].el : null,
        attrs: raw
          .filter(({ qname }) => qname !== 'xmlns' && !qname.startsWith('xmlns:'))
          .map(({ qname, value }) => ({ qname, ...split(qname, true), value })),
        namespaces,
        resolve: (qname) => split(qname, false)
      };
      visit(el);
      if (empty) scope = parentScope;
      else open.push({ el, parentScope });
    } else if (endTag) {
      const top = open.pop();
      if (!top || top.el.qname !== endTag) {
        throw new Error(`line ${line}: </${endTag}> does not close ${top ? `<${top.el.qname}>` : 'any element'}`);
      }
      scope = top.parentScope;
    }
    line += newlines(token);
    pos = TOKEN.lastIndex;
  }
  if (open.length) throw new Error(`<${open[open.length - 1].el.qname}> is never closed`);
}

/**
 * Every namespace declaration in an XML document, in document order:
 * `{ prefix, uri, line }` (prefix "" for `xmlns`, uri null for an empty value).
 * Throws where scanXml does.
 */
export function namespaceDeclarations(xml) {
  const found = [];
  scanXml(xml, (el) => el.namespaces.forEach((n) => found.push({ ...n, line: el.line })));
  return found;
}

/**
 * The global declarations of an XSD: the names of its top-level elements, and
 * its top-level attributes with their types (`{ ns, local }`, or null if the
 * declaration names none). Only these are reachable through BPMN20.xsd's lax
 * wildcards.
 * @returns {{ elements: Set<string>, attributes: Map<string, { ns: string|null, local: string } | null> }}
 */
export function declaredGlobals(xsd) {
  const elements = new Set();
  const attributes = new Map();
  scanXml(xsd, (el) => {
    const top = el.parent && !el.parent.parent && el.parent.ns === XSD_NS && el.parent.local === 'schema';
    if (!top || el.ns !== XSD_NS) return;
    const attr = (name) => el.attrs.find((a) => a.ns === null && a.local === name)?.value;
    const name = attr('name');
    if (!name) return;
    if (el.local === 'element') elements.add(name);
    if (el.local === 'attribute') attributes.set(name, attr('type') ? el.resolve(attr('type')) : null);
  });
  return { elements, attributes };
}

/**
 * Names in namespace `uri` that one of BPMN20.xsd's lax wildcards would admit
 * unchecked, because `declared` (see declaredGlobals) has no global
 * declaration for them: an element whose parent is not in `uri`, and an
 * attribute in `uri` on an element that is not in `uri`. The content of an
 * element in `uri` is left to xmllint, which checks it against that element's
 * content model.
 * @returns {{ kind: 'element' | 'attribute', qname: string, local: string, on?: string, line: number }[]}
 */
export function undeclaredNames(xml, uri, declared) {
  const found = [];
  scanXml(xml, (el) => {
    if (el.ns === uri) {
      if (el.parent?.ns !== uri && !declared.elements.has(el.local)) {
        found.push({ kind: 'element', qname: el.qname, local: el.local, line: el.line });
      }
      return;
    }
    for (const a of el.attrs) {
      if (a.ns === uri && !declared.attributes.has(a.local)) {
        found.push({ kind: 'attribute', qname: a.qname, local: a.local, on: el.qname, line: el.line });
      }
    }
  });
  return found;
}

// ---- validation ---------------------------------------------------------

const escapeAttr = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Simple types that reject CANARY_VALUE: the numeric and boolean XSD built-ins
// and the generator's own moddleBoolean / moddleReal (see tools/moddle-to-xsd.mjs).
const XSD_REJECTING = new Set(['int', 'integer', 'long', 'short', 'decimal', 'double', 'float', 'boolean']);
const GENERATED_REJECTING = new Set(['moddleBoolean', 'moddleReal']);
const CANARY_VALUE = 'xsdext-canary-invalid';
const CANARY_ATTR = 'xsdext_canary_unexpected';
const CANARY_UNDECLARED = 'xsdextCanaryUndeclared';

// A one-task diagram: `task` goes into the <bpmn:task> start tag, `ext` into
// its <bpmn:extensionElements>.
const canaryDiagram = ({ prefix, uri }, { task = '', ext = '' }) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="${BPMN_NS}" xmlns:${prefix}="${escapeAttr(uri)}" id="Definitions_canary" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_canary" isExecutable="false">
    <bpmn:task id="Task_canary"${task}>
      <bpmn:extensionElements>${ext}</bpmn:extensionElements>
    </bpmn:task>
  </bpmn:process>
</bpmn:definitions>
`;

function xmllint(args) {
  const r = spawnSync('xmllint', args, { encoding: 'utf8' });
  if (r.error) {
    throw new Error(r.error.code === 'ENOENT' ? XMLLINT_MISSING : `xmllint could not be run: ${r.error.message}`);
  }
  return { status: r.status, output: `${r.stdout}${r.stderr}`.trim() };
}

// How xmllint ends its message about moddleBoolean, which is an enumeration in
// the XSD but no list of values the lint could check.
const BOOLEAN_SET = "the set {'true', 'false'}.";

/**
 * Whether everything xmllint reports is a value outside a list of allowed
 * values (an enumeration of the XSD other than moddleBoolean). Some versions
 * of libxml2 add a second line for the same attribute, without the facet.
 * @param {string} output what xmllint printed for one diagram
 */
export function onlyChoiceViolations(output) {
  const violations = output.split('\n').filter((line) => line && !line.endsWith(' fails to validate')).map((line) => {
    // libxml2 2.9 names the element before the message as well, 2.15 does not.
    const [, at, message = ''] = /^.*:(\d+): (?:element [^:]+: )?Schemas validity error : (.*)$/.exec(line) ?? [];
    return {
      at: `${at} ${/attribute '([^']+)'/.exec(message)?.[1]}`,
      choice: message.includes("[facet 'enumeration']") && !message.endsWith(BOOLEAN_SET),
      repeat: message.includes('is not a valid value of the atomic type')
    };
  });
  const choices = new Set(violations.filter((v) => v.choice).map((v) => v.at));
  return choices.size > 0 && violations.every((v) => v.choice || (v.repeat && choices.has(v.at)));
}

const indent = (text) => text.split('\n').map((l) => `     ${l}`).join('\n');
const names = (list, fmt) => (list.length ? list.map(fmt).join(', ') : 'none');

/**
 * Validate diagrams against BPMN20.xsd plus the extension XSD, after the
 * self-checks described at the top of this file. The temporary directory it
 * works in is removed before it returns or throws.
 * @param {object} options
 * @param {object} options.descriptor the moddle descriptor
 * @param {string[]} options.files diagrams to validate
 * @param {(file: string) => boolean} [options.negative] whether a diagram is a
 *   negative fixture, which may hold a value outside a list of allowed values
 * @param {string} [options.bpmnXsd] path of BPMN20.xsd
 * @param {string} [options.xsd] the extension XSD; generated from the descriptor and the values if omitted
 * @param {object} [options.values] the lists of allowed values (loadValues in tools/moddle-to-xsd.mjs)
 * @param {string} [options.tmpRoot] where to create the temporary directory
 * @param {(msg: string) => void} [options.log]
 * @param {(msg: string) => void} [options.error]
 * @returns {number} the exit code: 0 if every self-check and every diagram passed
 */
export function validateXsdExt({
  descriptor,
  files,
  negative = () => false,
  bpmnXsd = DEFAULT_BPMN_XSD,
  xsd,
  values,
  tmpRoot = tmpdir(),
  log = console.log,
  error = console.error
}) {
  if (xsd === undefined) {
    const generated = generateXsd(descriptor, values);
    generated.warnings.forEach((w) => error(`warning: ${w}`));
    xsd = generated.xsd;
  }
  const dir = mkdtempSync(join(tmpRoot, 'bpmn-xsd-ext-'));
  try {
    return run({ descriptor, files, negative, bpmnXsd, xsd, dir, log, error });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function run({ descriptor, files, negative, bpmnXsd, xsd, dir, log, error }) {
  const { prefix, uri } = descriptor;
  const declared = declaredGlobals(xsd);

  // The generated extension XSD + a driver schema importing both schemas.
  // schemaLocation is a URI: a raw path with a space or another character
  // that URIs escape makes libxml2 drop the import.
  const extPath = join(dir, 'extension.xsd');
  const driverPath = join(dir, 'driver.xsd');
  writeFileSync(extPath, xsd);
  writeFileSync(
    driverPath,
    `<?xml version="1.0" encoding="UTF-8"?>
<xsd:schema xmlns:xsd="${XSD_NS}">
  <xsd:import namespace="${BPMN_NS}" schemaLocation="${escapeAttr(pathToFileURL(bpmnXsd).href)}"/>
  <xsd:import namespace="${escapeAttr(uri)}" schemaLocation="${escapeAttr(pathToFileURL(extPath).href)}"/>
</xsd:schema>
`
  );

  const write = (name, xml) => {
    const path = join(dir, name);
    writeFileSync(path, xml);
    return path;
  };
  const validate = (file) => xmllint(['--noout', '--schema', driverPath, file]);

  // Self-check 1: the driver compiles and loads both imports. xmllint compiles
  // the schema before it validates; a placeholder root the schema does not
  // declare fails validation (exit code 3), a schema that does not compile
  // exits with 5. An import it cannot load is only a warning.
  const compiled = validate(write('compile-check.xml', '<compile-check xmlns="urn:x-validate-xsd-ext:compile-check"/>\n'));
  if (![0, 3].includes(compiled.status) || /failed to compile|Schemas parser error/.test(compiled.output)) {
    error(`Self-check FAILED: the driver schema (BPMN20.xsd + the ${prefix} extension XSD) does not compile. xmllint says:`);
    error(indent(compiled.output || `(no output, exit code ${compiled.status})`));
    return 1;
  }
  if (/Skipping the import|failed to load/.test(compiled.output)) {
    error(`Self-check FAILED: xmllint could not load a schema the driver imports. xmllint says:`);
    error(indent(compiled.output));
    return 1;
  }

  // Self-check 2: xmllint applies the extension XSD. The lax wildcard SKIPS
  // foreign content it has no declaration for, so if the import silently does
  // not take effect, everything "passes" unchecked. Feed xmllint an error only
  // the extension XSD can find and require it to be rejected for that reason.
  const probeElement = [...declared.elements][0];
  const probeAttribute = [...declared.attributes].find(
    ([, type]) =>
      type && ((type.ns === XSD_NS && XSD_REJECTING.has(type.local)) || (type.ns === uri && GENERATED_REJECTING.has(type.local)))
  )?.[0];
  let probe = null;
  if (probeElement !== undefined) {
    probe = {
      what: `an undeclared attribute on <${prefix}:${probeElement}>`,
      marker: CANARY_ATTR,
      xml: canaryDiagram(descriptor, { ext: `<${prefix}:${probeElement} ${CANARY_ATTR}="1"/>` })
    };
  } else if (probeAttribute !== undefined) {
    probe = {
      what: `${prefix}:${probeAttribute}="${CANARY_VALUE}" on <bpmn:task>`,
      marker: CANARY_VALUE,
      xml: canaryDiagram(descriptor, { task: ` ${prefix}:${probeAttribute}="${CANARY_VALUE}"` })
    };
  }
  let skipped = false;
  if (probe) {
    const r = validate(write('canary-applied.bpmn', probe.xml));
    if (r.status === 0) {
      error(
        `Self-check FAILED: xmllint accepted ${probe.what}, so it does not apply the ${prefix} extension XSD: ` +
          `BPMN20.xsd's lax wildcard skipped the ${prefix} data, and "valid" results here would be meaningless. ` +
          'Check the driver schema\'s imports (e.g. the extension XSD\'s targetNamespace must be the descriptor\'s "uri").' +
          (r.output ? ' xmllint says:' : '')
      );
      if (r.output) error(indent(r.output));
      return 1;
    }
    if (!r.output.includes(probe.marker)) {
      error(
        `Self-check FAILED: xmllint rejected the canary diagram, but not for ${probe.what}, ` +
          `so it does not prove that the ${prefix} extension XSD is applied. xmllint says:`
      );
      error(indent(r.output || `(no output, exit code ${r.status})`));
      return 1;
    }
    log(`self-check OK: xmllint applies the ${prefix} extension XSD (it rejects ${probe.what})`);
  } else {
    skipped = true;
    error(
      `WARNING: self-check SKIPPED: the ${prefix} extension XSD declares no element and no attribute of a type that ` +
        'can reject a value, so no canary can prove that xmllint applies it. Only the names of ' +
        `${prefix} elements and attributes are checked below, against the XSD's declarations.`
    );
  }

  // A name bpmn-moddle reads although it writes another one: the type's own.
  const written = (name) => [...declared.elements].find((n) => n.toLowerCase() === name.toLowerCase());

  const check = (file, xml) => {
    const problems = [];
    let accepted = '';
    const r = validate(file);
    if (r.status !== 0 && negative(file) && onlyChoiceViolations(r.output)) accepted = r.output;
    else if (r.status !== 0) problems.push(r.output || `xmllint failed with exit code ${r.status}`);
    let undeclared = [];
    try {
      undeclared = undeclaredNames(xml, uri, declared);
      for (const p of bindingProblems(namespaceDeclarations(xml), [descriptor])) problems.push(`${file}: ${p}`);
    } catch (err) {
      problems.push(`${file}: cannot scan for undeclared ${prefix} names: ${err.message}`);
    }
    for (const u of undeclared) {
      problems.push(
        u.kind === 'element'
          ? `${file}:${u.line}: element <${u.qname}> is not declared by the ${prefix} extension XSD (` +
              (written(u.local)
                ? `bpmn-moddle writes it as <${prefix}:${written(u.local)}>`
                : `declared elements: ${names([...declared.elements], (n) => `<${n}>`)}`) +
              '); ' +
              "BPMN20.xsd's lax wildcard would accept it unchecked."
          : `${file}:${u.line}: attribute ${u.qname} on <${u.on}> is not declared by the ${prefix} extension XSD ` +
              `(declared attributes: ${names([...declared.attributes.keys()], (n) => n)}); ` +
              "BPMN20.xsd's lax wildcard would accept it unchecked."
      );
    }
    return { problems, undeclared, accepted };
  };

  // Self-check 3: names the XSD does not declare are rejected. Without the
  // scan, xmllint would accept both through the lax wildcards.
  const canaryXml = canaryDiagram(descriptor, {
    task: ` ${prefix}:${CANARY_UNDECLARED}="1"`,
    ext: `<${prefix}:${CANARY_UNDECLARED}/>`
  });
  const canary = check(write('canary-undeclared.bpmn', canaryXml), canaryXml);
  const reported = (kind) => canary.undeclared.some((u) => u.kind === kind && u.local === CANARY_UNDECLARED);
  if (!reported('element') || !reported('attribute')) {
    error(
      `Self-check FAILED: the undeclared element <${prefix}:${CANARY_UNDECLARED}> and attribute ` +
        `${prefix}:${CANARY_UNDECLARED} were not both reported. BPMN20.xsd's lax wildcards accept them ` +
        'unchecked, so a typo in an extension name would pass here. The check reported:'
    );
    error(indent(canary.problems.join('\n') || '(nothing)'));
    return 1;
  }
  log(`self-check OK: ${prefix} elements and attributes the extension XSD does not declare are rejected`);

  let failed = 0;
  for (const file of files) {
    const { problems, accepted } = check(file, readFileSync(file, 'utf8'));
    if (problems.length) {
      failed++;
      error(`FAIL ${file}`);
      problems.forEach((p) => error(indent(p)));
    } else {
      log(`OK   ${file} (BPMN core + ${prefix} extension)`);
      if (accepted) {
        log('     negative fixture: a value outside a list of allowed values is accepted here; the lint has to report it');
        log(indent(accepted));
      }
    }
  }

  if (!failed) {
    log(
      `All ${files.length} diagram(s) are valid against BPMN core + the ${prefix} extension XSD` +
        (skipped ? ' (self-check skipped, see the warning above).' : '.')
    );
  }
  return failed ? 1 : 0;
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
    console.error('usage: node tools/validate-xsd-ext.mjs [<file or directory>...]  (write a path that starts with "-" as ./-name)');
    process.exit(2);
  }
  if (!existsSync(DEFAULT_BPMN_XSD)) {
    console.error(`BPMN20.xsd not found at ${DEFAULT_BPMN_XSD}. Run 'npm ci' first.`);
    process.exit(1);
  }
  if (spawnSync('xmllint', ['--version'], { stdio: 'ignore' }).error) {
    console.error(XMLLINT_MISSING);
    process.exit(1);
  }

  let descriptors;
  let files;
  try {
    descriptors = loadDescriptors().filter((d) => d.own);
    files = args.length ? resolveDiagrams(args) : findDiagrams('examples');
  } catch (err) {
    if (!(err instanceof ConfigError || err instanceof DiagramsError)) throw err;
    console.error(err.message);
    process.exit(1);
  }
  if (!files.length) {
    console.error('No example diagrams found under examples/.');
    process.exit(1);
  }

  const negative = (file) => !args.length && file.startsWith('examples/invalid/');

  // exitCode, not exit(): validateXsdExt has already removed its temporary
  // directory, and pending output is flushed. Every descriptor gets its pass,
  // even after one failed.
  let failed = false;
  for (const { file, path, descriptor } of descriptors) {
    if (descriptors.length > 1) console.log(`--- ${path} (${descriptor.prefix})`);
    if (validateXsdExt({ descriptor, values: loadValues(file), files, negative }) !== 0) failed = true;
  }
  process.exitCode = failed ? 1 : 0;
}
