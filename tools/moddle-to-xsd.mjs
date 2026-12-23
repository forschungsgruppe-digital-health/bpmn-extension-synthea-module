#!/usr/bin/env node
//
// Generate an XML Schema (XSD) for a bpmn.io extension FROM its moddle
// descriptor, so the moddle descriptor stays the single source of truth.
//
// The generated XSD lets XSD-native / non-JS consumers validate the STRUCTURE
// of your extension data (alongside BPMN20.xsd) — it does NOT replace the
// bpmnlint plugin, which enforces the semantics (required attributes,
// cross-element rules) that XSD cannot express.
//
// Usage:
//   node tools/moddle-to-xsd.mjs                 # write <descriptor>.xsd next to the descriptor
//   node tools/moddle-to-xsd.mjs --check         # exit 1 if the on-disk XSD is stale or the
//                                                # schema does not compile (needs xmllint)
//   node tools/moddle-to-xsd.mjs --strict        # exit 1 on any generator warning
//   node tools/moddle-to-xsd.mjs --descriptor extension/model/other.json
//
// Without --descriptor it handles every descriptor of this repository that
// .bpmnlintrc registers under "moddleExtensions" (tools/lib/config.mjs), and
// fails if an extension/model/*.json is not registered there.
//
// CI runs `--check --strict` (npm run xsd:gen:check): the drift guard fails on
// a stale XSD, on a schema that does not compile, and on any warning.
//
// Supported descriptor subset. Anything outside it produces a warning, so with
// --strict an XSD that does not match what bpmn-moddle writes cannot pass:
//   - types with "superClass": ["Element"] (top-level extension elements), and
//     other types used as child types -> global element + complex type
//   - types with "extends": ["bpmn:Task", ...] -> global attributes, no element.
//     moddle writes their isAttr properties as prefixed attributes on the
//     extended BPMN element (<bpmn:task synthea:priority="3">), which BPMN20.xsd
//     admits through its lax xsd:anyAttribute wildcard. Their other properties
//     would become child elements outside <extensionElements>, which BPMN20.xsd
//     rejects: they are warned about and not emitted. So is an xml.tagAlias
//     that differs from the extended package's (bpmn: "lowerCase"): moddle
//     would then write the extended element as e.g. <bpmn:Task>. So is
//     extending an element whose BPMN/DI/DC XSD type has no such wildcard
//     (e.g. bpmn:Documentation, dc:Bounds): no attribute of ours is allowed there.
//   - property names with this descriptor's prefix ("synthea:priority") are the
//     unprefixed property; any other prefix is warned about and not emitted
//   - isAttr properties          -> XSD attributes (optional; "required" is a lint concern)
//   - isBody property            -> simpleContent text (or mixed content if combined with children)
//   - typed child properties     -> refs to the referenced type's global element, the tag bpmn-moddle
//                                   writes; if the property has another name, also an element of that name,
//                                   which bpmn-moddle reads too (GuardConfig.allow is written as
//                                   <synthea:condition>, <synthea:allow> is read as well)
//   - primitive child properties -> local element named after the property
//   - isReference properties     -> the referenced id: an xsd:string attribute, or
//                                   (non-attribute) a local element named after the property
//   - isVirtual properties       -> skipped (moddle never serializes them)
//   - isEnum types               -> xsd:simpleType with one enumeration per literal; attributes of that type use it
//   - <descriptor>.values.json   -> optional: lists of allowed values for fields that are free text in the model,
//                                   applied as restrictions (see extension/model/synthea.values.json)
//   - primitive types            -> String: xsd:string, Integer: xsd:int,
//                                   Boolean: <prefix>:moddleBoolean ("true" | "false"),
//                                   Real: <prefix>:moddleReal (xsd:double without INF/-INF);
//                                   see PRIMITIVES for why
// The one single-valued child property of a type goes into <xsd:choice minOccurs="0">:
// at most one child. Everything else goes into <xsd:choice minOccurs="0" maxOccurs="unbounded">:
// moddle reads children in any order, so the XSD must not enforce the descriptor
// order. XSD 1.0 cannot combine "any order" with per-child counts, so there the
// number of single-valued children is not checked.
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, loadDescriptors } from './lib/config.mjs';

const XSD_NS = 'http://www.w3.org/2001/XMLSchema';

// moddle primitive -> XSD type. bpmn-moddle reads a Boolean as `value ===
// "true"`, an Integer with parseInt and a Real with parseFloat. Where the XSD
// built-in admits values that bpmn-moddle silently changes, the primitive maps
// to a simple type of its own (SIMPLE_TYPES below, emitted into the target
// namespace only if used), so `npm run xsd:ext` rejects those values:
//   - Boolean: xsd:boolean also admits "1", "0" and surrounding whitespace,
//     which bpmn-moddle reads as false. An enumeration facet is not allowed on
//     xsd:boolean, and its pattern facet sees the value only after whitespace
//     collapsing, so the restriction is of xsd:string (whitespace preserved).
//   - Real: xsd:double also admits "INF" and "-INF", which parseFloat reads as
//     NaN. An out-of-range value such as "1e400" still passes (parseFloat
//     reads it as Infinity); only tools/moddle-roundtrip.mjs rejects it.
//   - Integer: every xsd:int reads as itself, so the built-in stays.
const PRIMITIVES = {
  String: 'xsd:string',
  Boolean: 'moddleBoolean',
  Integer: 'xsd:int',
  Real: 'moddleReal'
};

// No name starts with "t" or "s", so none can clash with a generated complex type
// (t<TypeName>) or enumeration (s<Name>): XSD types share one symbol space.
const SIMPLE_TYPES = {
  moddleBoolean: [
    '  <!-- moddle Boolean: exactly "true" or "false". bpmn-moddle reads any other value, including',
    '       the xsd:boolean values "1" and "0", as false. -->',
    '  <xsd:simpleType name="moddleBoolean">',
    '    <xsd:restriction base="xsd:string">',
    '      <xsd:enumeration value="true"/>',
    '      <xsd:enumeration value="false"/>',
    '    </xsd:restriction>',
    '  </xsd:simpleType>'
  ],
  moddleReal: [
    '  <!-- moddle Real: an xsd:double other than INF and -INF, which bpmn-moddle reads as NaN. -->',
    '  <xsd:simpleType name="moddleReal">',
    '    <xsd:restriction base="xsd:double">',
    '      <xsd:pattern value="[+\\-]?([0-9]+(\\.[0-9]*)?|\\.[0-9]+)([Ee][+\\-]?[0-9]+)?|NaN"/>',
    '    </xsd:restriction>',
    '  </xsd:simpleType>'
  ]
};

// Descriptor keys this generator understands. "meta" and "isAbstract" do not
// change what moddle serializes. Any other key (e.g. a property's
// "xml": { "serialize": "xsi:type" }, "redefines", "replaces") is warned about.
const TYPE_KEYS = new Set(['name', 'superClass', 'extends', 'properties', 'isAbstract', 'meta', 'isEnum', 'literalValues']);
const PROPERTY_KEYS = new Set([
  'name', 'type', 'isAttr', 'isBody', 'isMany', 'isReference', 'isId', 'isVirtual', 'default', 'meta'
]);

// xml.tagAlias of bpmn-moddle's own packages. bpmn-moddle writes an element
// that a descriptor "extends" with THAT descriptor's tagAlias, not the
// element's own, so the two must agree or the element gets a wrong tag.
const BUILTIN_TAG_ALIAS = { bpmn: 'lowerCase', bpmndi: undefined, dc: undefined, di: 'lowerCase' };

// bpmn-moddle types whose XSD type (BPMN20.xsd and the DI/DC schemas it
// imports) has no xsd:anyAttribute wildcard: a foreign attribute on them is
// invalid BPMN, whatever the extension XSD declares. All other concrete BPMN
// and DI elements inherit the wildcard from tBaseElement or di:DiagramElement.
const NO_ANY_ATTRIBUTE = new Set([
  'bpmn:Documentation', 'bpmn:Extension', 'bpmn:ExtensionElements', 'bpmn:Import',
  'bpmndi:BPMNDiagram', 'bpmndi:BPMNLabelStyle', 'di:Diagram', 'di:Style',
  'dc:Bounds', 'dc:Font', 'dc:Point'
]);

/** The values file next to a descriptor (synthea.json -> synthea.values.json), or {} when there is none. */
export function loadValues(descriptorPath) {
  const path = descriptorPath.replace(/\.json$/, '.values.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const tagName = (name, tagAlias) => (tagAlias === 'lowerCase' ? lowerFirst(name) : name);

// A type that only "extends" BPMN types adds attributes to them; it is never
// written as an element of its own.
const isExtendsOnly = (t) => (t.extends || []).length > 0 && (t.superClass || []).length === 0;

const xmlEscapeAttr = (v) =>
  String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * Build an XSD string for the given moddle descriptor.
 * @param {object} descriptor
 * @param {object} [values] the values file (see loadValues): "lists" of allowed values, and under "xsd"
 *   which list a field takes ("Type.attribute": list name)
 * @returns {{ xsd: string, warnings: string[] }}
 */
export function generateXsd(descriptor, values = {}) {
  const { uri, prefix, xml = {}, version } = descriptor;
  if (!uri || !prefix) {
    throw new Error('descriptor must define "uri" and "prefix"');
  }
  const tagAlias = xml.tagAlias;
  const warnings = [];

  // enumerations are types of their own in the descriptor; they are not elements
  const enums = (descriptor.types || []).filter((t) => t.isEnum);
  const types = (descriptor.types || []).filter((t) => !t.isEnum);
  const enumNames = new Set(enums.map((t) => t.name));

  // lists of allowed values for free-text fields: "Type.attribute" -> list name -> simple type "s<ListName>"
  const lists = values.lists || {};
  const restricted = values.xsd || {};
  const usedLists = [...new Set(Object.values(restricted))];
  const attributes = new Set(types.flatMap((t) => (t.properties || []).filter((p) => p.isAttr).map((p) => `${t.name}.${p.name}`)));
  for (const [field, list] of Object.entries(restricted)) {
    if (!lists[list]) warnings.push(`values: ${field} names the list "${list}", which does not exist`);
    if (!attributes.has(field)) warnings.push(`values: ${field} is no attribute of the descriptor`);
  }

  // "synthea:Note" and "Note" both name this descriptor's own type Note.
  const local = (name) => (name.startsWith(`${prefix}:`) ? name.slice(prefix.length + 1) : name);

  // element-declared extension types: moddle type name -> serialized XML tag
  const declared = new Map(
    types.filter((t) => !isExtendsOnly(t)).map((t) => [t.name, tagName(t.name, tagAlias)])
  );

  // moddle primitive -> qualified XSD type name; records the simple types used
  const usedSimpleTypes = new Set();
  const xsdType = (type) => {
    const name = PRIMITIVES[type];
    if (!name || !Object.hasOwn(SIMPLE_TYPES, name)) return name;
    usedSimpleTypes.add(name);
    return `${prefix}:${name}`;
  };

  const unknownKeys = (owner, obj, known) => {
    for (const key of Object.keys(obj)) {
      if (!known.has(key)) warnings.push(`${owner}: "${key}" is not modelled by this generator (ignored)`);
    }
  };

  const attrLine = (owner, p, indent) => {
    let type = xsdType(p.type) || 'xsd:string';
    const list = restricted[`${owner}.${p.name}`];
    if (enumNames.has(local(p.type))) {
      type = `${prefix}:s${local(p.type)}`;
    } else if (list && lists[list]) {
      type = `${prefix}:s${upperFirst(list)}`;
    } else if (!PRIMITIVES[p.type] && !p.isReference) {
      warnings.push(`${owner}.${p.name}: non-primitive attribute type "${p.type}" mapped to xsd:string`);
    }
    let s = `${indent}<xsd:attribute name="${p.name}" type="${type}"`;
    if (p.default !== undefined && p.default !== null) {
      s += ` default="${xmlEscapeAttr(p.default)}"`;
    }
    return s + '/>';
  };

  // The particles of one child property, keyed by the element name each matches.
  // Mirrors the order of checks in moddle-xml's serializer.
  const childParticles = (owner, p) => {
    if (PRIMITIVES[p.type]) {
      // primitive-valued child element: <prefix:propertyName>text</prefix:propertyName>
      return [{ key: `${prefix}:${p.name}`, line: `<xsd:element name="${p.name}" type="${xsdType(p.type)}"/>` }];
    }
    if (p.isReference) {
      // moddle writes the referenced element's id as text: <prefix:propertyName>Id_1</prefix:propertyName>.
      // xsd:string, not xsd:IDREF: the target may be an extension element whose
      // id this schema does not type as xsd:ID, and BPMN20.xsd itself does not
      // use IDREF for references either.
      return [{ key: `${prefix}:${p.name}`, line: `<xsd:element name="${p.name}" type="xsd:string"/>` }];
    }
    const type = local(p.type);
    if (declared.has(type)) {
      // contained element, written under its type's own tag; moddle also reads it under the property's name
      const tag = declared.get(type);
      const particles = [{ key: `${prefix}:${tag}`, line: `<xsd:element ref="${prefix}:${tag}"/>` }];
      if (p.name !== tag) {
        particles.push({ key: `${prefix}:${p.name}`, line: `<xsd:element name="${p.name}" type="${prefix}:t${type}"/>` });
      }
      return particles;
    }
    // ##other: foreign elements only, so the wildcard can never compete with
    // this namespace's element particles (that would not compile).
    warnings.push(`${owner}.${p.name}: element type "${p.type}" is not declared in this descriptor -> xsd:any namespace="##other" (lax)`);
    return [{ key: '##other', line: '<xsd:any namespace="##other" processContents="lax"/>' }];
  };

  // Two particles for the same element name with different declarations make
  // the content model non-deterministic or inconsistent; keep the first.
  const contentModel = (t, children) => {
    const particles = new Map();
    for (const c of children) {
      for (const { key, line } of childParticles(t.name, c)) {
        const seen = particles.get(key);
        if (seen === undefined) {
          particles.set(key, line);
        } else if (seen !== line) {
          warnings.push(`type ${t.name}: property ${c.name} is written as <${key}> like an earlier property, but with a different content type -> only the first declaration is emitted`);
        }
      }
    }
    const single = children.length === 1 && !children[0].isMany;
    return [
      `    <xsd:choice minOccurs="0"${single ? '' : ' maxOccurs="unbounded"'}>`,
      ...[...particles.values()].map((line) => `      ${line}`),
      '    </xsd:choice>'
    ];
  };

  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push('<!-- GENERATED from the moddle descriptor by tools/moddle-to-xsd.mjs. Do not edit by hand. -->');
  out.push('<!-- Scope: structure, plus the allowed values of fixed-choice fields (enumerations of the model and');
  out.push('     extension/model/synthea.values.json). Semantic rules (required attributes, rules across elements) live in the bpmnlint plugin. -->');
  if (version) {
    // Package SemVer (NOT the namespace `uri`, which is the contract version and
    // must not auto-bump). Release Please keeps this line in sync via the
    // x-release-please-version annotation; the generator stamps descriptor.version.
    out.push(`<!-- extension version ${version} (kept in sync by Release Please) x-release-please-version -->`);
  }
  out.push(`<xsd:schema xmlns:xsd="${XSD_NS}"`);
  out.push(`            xmlns:${prefix}="${uri}"`);
  out.push(`            targetNamespace="${uri}"`);
  out.push('            elementFormDefault="qualified"');
  out.push('            attributeFormDefault="unqualified">');
  out.push('');

  const choices = [
    ...enums.map((e) => [e.name, (e.literalValues || []).map((lit) => lit.name)]),
    ...usedLists.filter((l) => lists[l]).map((l) => [upperFirst(l), lists[l]])
  ];
  for (const [name, allowed] of choices) {
    out.push(`  <xsd:simpleType name="s${name}">`);
    out.push('    <xsd:restriction base="xsd:string">');
    for (const v of allowed) out.push(`      <xsd:enumeration value="${xmlEscapeAttr(v)}"/>`);
    out.push('    </xsd:restriction>');
    out.push('  </xsd:simpleType>');
  }
  if (choices.length) out.push('');

  // global attribute name -> declaration, across all "extends" types
  const globalAttrs = new Map();

  for (const t of types) {
    unknownKeys(`type ${t.name}`, t, TYPE_KEYS);
    for (const p of t.properties || []) unknownKeys(`${t.name}.${p.name}`, p, PROPERTY_KEYS);
    // moddle reads a property name "synthea:priority" as "priority" in this
    // descriptor's namespace and writes it like that. A name with any other
    // prefix is not modelled; emitted as is, it would not compile (not an NCName).
    const props = [];
    for (const p of t.properties || []) {
      if (p.isVirtual) continue;
      const name = local(p.name);
      if (name.includes(':')) {
        warnings.push(`${t.name}.${p.name}: property name with a foreign prefix is not modelled -> not emitted`);
        continue;
      }
      props.push(name === p.name ? p : { ...p, name });
    }

    const extended = t.extends || [];
    if (extended.length) {
      // Attributes on another package's elements are namespace-qualified, so
      // they are declared globally. Extending this descriptor's own types is
      // not modelled.
      const foreign = extended.filter((e) => e.includes(':') && !e.startsWith(`${prefix}:`));
      const own = extended.filter((e) => !foreign.includes(e));
      if (own.length) {
        warnings.push(`type ${t.name}: extends ${JSON.stringify(own)} of this descriptor's own types is not modelled`);
      }
      for (const target of foreign) {
        const [pkg, name] = target.split(':');
        if (Object.hasOwn(BUILTIN_TAG_ALIAS, pkg) && BUILTIN_TAG_ALIAS[pkg] !== tagAlias) {
          warnings.push(`type ${t.name}: bpmn-moddle writes the extended ${target} with this descriptor's xml.tagAlias, as <${pkg}:${tagName(name, tagAlias)}> instead of <${pkg}:${tagName(name, BUILTIN_TAG_ALIAS[pkg])}>, which BPMN20.xsd rejects`);
        }
        if (NO_ANY_ATTRIBUTE.has(target) && props.some((p) => p.isAttr)) {
          warnings.push(`type ${t.name}: the XSD type of ${target} has no xsd:anyAttribute wildcard, so BPMN20.xsd rejects any attribute of this extension on it`);
        }
      }
      if (foreign.length) {
        const lines = [];
        for (const p of props) {
          if (!p.isAttr) {
            warnings.push(`type ${t.name}: property ${p.name} is not an attribute; moddle writes it as a child of the extended element ${JSON.stringify(foreign)}, outside <extensionElements>, which BPMN20.xsd does not allow -> not modelled`);
            continue;
          }
          const line = attrLine(t.name, p, '  ');
          const seen = globalAttrs.get(p.name);
          if (seen === undefined) {
            globalAttrs.set(p.name, line);
            lines.push(line);
          } else if (seen !== line) {
            warnings.push(`type ${t.name}: attribute ${p.name} conflicts with an earlier "extends" attribute of the same name -> only the first declaration is emitted`);
          }
        }
        out.push(`  <!-- ${prefix}:${t.name} extends ${foreign.join(', ')}: its attributes appear prefixed on those elements -->`);
        out.push(...lines);
        out.push('');
      }
      if (isExtendsOnly(t)) continue;
    }

    const supers = t.superClass || [];
    const ownSupers = supers.filter((s) => s !== 'Element' && declared.has(local(s)));
    if (ownSupers.length) {
      warnings.push(`type ${t.name}: superClass ${JSON.stringify(ownSupers)} not modelled as XSD inheritance (treated as standalone)`);
    }
    if (supers.some((s) => s !== 'Element' && !declared.has(local(s)))) {
      warnings.push(`type ${t.name}: non-Element superClass ignored`);
    }

    const attrs = props.filter((p) => p.isAttr);
    const body = props.find((p) => p.isBody && !p.isAttr);
    const children = props.filter((p) => !p.isAttr && !p.isBody);
    const tag = declared.get(t.name);
    const typeName = `${prefix}:t${t.name}`;

    out.push(`  <xsd:element name="${tag}" type="${typeName}"/>`);

    if (body && children.length) {
      // text + child elements -> mixed content
      warnings.push(`type ${t.name}: has both body and child elements -> emitted as mixed content`);
      out.push(`  <xsd:complexType name="t${t.name}" mixed="true">`);
      out.push(...contentModel(t, children));
      for (const a of attrs) out.push(attrLine(t.name, a, '    '));
      out.push('  </xsd:complexType>');
    } else if (body) {
      // text content + attributes -> simpleContent
      const base = xsdType(body.type) || 'xsd:string';
      out.push(`  <xsd:complexType name="t${t.name}">`);
      out.push('    <xsd:simpleContent>');
      out.push(`      <xsd:extension base="${base}">`);
      for (const a of attrs) out.push(attrLine(t.name, a, '        '));
      out.push('      </xsd:extension>');
      out.push('    </xsd:simpleContent>');
      out.push('  </xsd:complexType>');
    } else if (children.length) {
      // child elements + attributes
      out.push(`  <xsd:complexType name="t${t.name}">`);
      out.push(...contentModel(t, children));
      for (const a of attrs) out.push(attrLine(t.name, a, '    '));
      out.push('  </xsd:complexType>');
    } else {
      // attributes only (or empty)
      if (attrs.length) {
        out.push(`  <xsd:complexType name="t${t.name}">`);
        for (const a of attrs) out.push(attrLine(t.name, a, '    '));
        out.push('  </xsd:complexType>');
      } else {
        out.push(`  <xsd:complexType name="t${t.name}"/>`);
      }
    }
    out.push('');
  }

  // the restricted primitive types, in a fixed order
  for (const [name, lines] of Object.entries(SIMPLE_TYPES)) {
    if (usedSimpleTypes.has(name)) out.push(...lines, '');
  }

  out.push('</xsd:schema>');
  return { xsd: out.join('\n') + '\n', warnings };
}

/**
 * Compile-check an XSD with xmllint. xmllint compiles the schema before it
 * validates anything; a placeholder instance (which the schema does not
 * declare, so validation itself fails with exit code 3) is enough to trigger
 * that. A schema that does not compile makes xmllint exit with code 5.
 * Throws if xmllint cannot be run.
 * @param {string} xsd schema text
 * @param {string} [label] name for the schema in xmllint's messages
 * @returns {{ ok: boolean, output: string }}
 */
export function compileXsd(xsd, label = 'generated.xsd') {
  const dir = mkdtempSync(join(tmpdir(), 'moddle-to-xsd-'));
  try {
    const schemaPath = join(dir, 'schema.xsd');
    const instancePath = join(dir, 'instance.xml');
    writeFileSync(schemaPath, xsd);
    writeFileSync(instancePath, '<compile-check xmlns="urn:x-moddle-to-xsd:compile-check"/>\n');
    const r = spawnSync('xmllint', ['--noout', '--schema', schemaPath, instancePath], { encoding: 'utf8' });
    if (r.error) {
      throw new Error(
        r.error.code === 'ENOENT'
          ? 'xmllint not found. Install libxml2-utils (Debian/Ubuntu) or libxml2 (macOS).'
          : `xmllint could not be run: ${r.error.message}`
      );
    }
    const output = `${r.stdout}${r.stderr}`.split(schemaPath).join(label).trim();
    const ok = (r.status === 0 || r.status === 3) && !/failed to compile|Schemas parser error/.test(output);
    return { ok, output: ok ? '' : output };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---- CLI ---------------------------------------------------------------
// Run the CLI only when this file is the entry point, not when it is imported
// (tools/validate-xsd-ext.mjs imports generateXsd). Compare REAL paths: Node
// realpaths the main module for import.meta.url, but process.argv[1] is only
// path.resolve()d, so a symlinked invocation path (a symlinked checkout, or
// macOS /tmp -> /private/tmp) would otherwise never match and the CLI would
// silently exit 0 without checking or writing anything.
const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
})();
if (isMain) {
  const USAGE = 'usage: node tools/moddle-to-xsd.mjs [--check] [--strict] [--descriptor <descriptor.json>]';
  const usageError = (msg) => {
    console.error(`error: ${msg}\n${USAGE}`);
    process.exit(2);
  };

  // Reject unknown arguments: a mistyped flag (say "--stirct") must not
  // quietly turn the drift guard into a plain generator run.
  const args = process.argv.slice(2);
  let check = false;
  let strict = false;
  let descriptorPaths = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') check = true;
    else if (args[i] === '--strict') strict = true;
    else if (args[i] === '--descriptor' && i + 1 < args.length) descriptorPaths = [args[++i]];
    else usageError(`unexpected argument "${args[i]}"`);
  }
  if (!descriptorPaths) {
    try {
      descriptorPaths = loadDescriptors()
        .filter((d) => d.own)
        .map((d) => d.file);
    } catch (err) {
      if (!(err instanceof ConfigError)) throw err;
      console.error(err.message);
      process.exit(1);
    }
  }
  // The XSD is written next to the descriptor as <name>.xsd; anything but a
  // .json path would make that the descriptor itself.
  for (const descriptorPath of descriptorPaths) {
    if (!/\.json$/.test(descriptorPath)) usageError(`descriptor must be a .json file: ${descriptorPath}`);
  }

  // Every descriptor is handled, even after one failed; the exit code is 1 if any did.
  let failed = false;
  for (const descriptorPath of descriptorPaths) {
    if (!runOne(descriptorPath, { check, strict })) failed = true;
  }
  process.exitCode = failed ? 1 : 0;
}

// Generate (or with `check`, verify) the XSD of one descriptor. Prints its
// verdict and returns whether it passed.
function runOne(descriptorPath, { check, strict }) {
  const outPath = descriptorPath.replace(/\.json$/, '.xsd');

  const descriptor = JSON.parse(readFileSync(descriptorPath, 'utf8'));
  const { xsd, warnings } = generateXsd(descriptor, loadValues(descriptorPath));
  warnings.forEach((w) => console.error(`warning: ${w}`));

  const strictFailure =
    strict && warnings.length
      ? `STRICT ${warnings.length} generator warning(s) for ${descriptorPath}: the XSD would not match ` +
        'what bpmn-moddle writes. Change the descriptor, or teach tools/moddle-to-xsd.mjs the feature.'
      : null;

  if (check) {
    const problems = [];
    if (strictFailure) problems.push(strictFailure);

    let current = null;
    try {
      current = readFileSync(outPath, 'utf8');
    } catch {
      problems.push(`MISSING ${outPath} — run "npm run xsd:gen" and commit it.`);
    }
    // Compare with normalized line endings: a CRLF checkout is not drift.
    if (current !== null && current.replace(/\r\n/g, '\n') !== xsd) {
      problems.push(`STALE ${outPath} — regenerate with "npm run xsd:gen" and commit it.`);
    }

    try {
      const { ok, output } = compileXsd(xsd, outPath);
      if (!ok) {
        const detail = output.split('\n').map((l) => `     ${l}`).join('\n');
        problems.push(`INVALID ${outPath} — the generated schema does not compile:\n${detail}`);
      }
    } catch (err) {
      problems.push(`ERROR compile check not run: ${err.message}`);
    }

    if (problems.length) {
      problems.forEach((p) => console.error(p));
      return false;
    }
    console.log(`up to date: ${outPath} (schema compiles)`);
    return true;
  }
  if (strictFailure) {
    console.error(`${strictFailure} Nothing written.`);
    return false;
  }
  writeFileSync(outPath, xsd);
  console.log(`wrote ${outPath}`);
  return true;
}
