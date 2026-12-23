// Tests for tools/validate-xsd-ext.mjs.
//
// BPMN20.xsd admits extension data through lax wildcards, so xmllint skips an
// element or attribute in the extension namespace that the extension XSD does
// not declare. xsd:ext must fail on those names, must prove with its
// self-checks that xmllint applies the extension XSD at all (for an
// extends-only descriptor too, and loudly say so when it cannot), must print
// xmllint's own message when a self-check fails, must work when a path
// contains a space, and must remove its temporary directory on every exit.
//
// Requires xmllint and a prior `npm ci`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDescriptors } from '../lib/config.mjs';
import { generateXsd, loadValues } from '../moddle-to-xsd.mjs';
import { declaredGlobals, namespaceDeclarations, onlyChoiceViolations, scanXml, undeclaredNames, validateXsdExt } from '../validate-xsd-ext.mjs';
import { noXmllint } from './xmllint.mjs';

const BPMN_NS = 'http://www.omg.org/spec/BPMN/20100524/MODEL';
const XSD_NS = 'http://www.w3.org/2001/XMLSchema';
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(repoRoot, 'tools', 'validate-xsd-ext.mjs');
const bpmnXsd = fileURLToPath(import.meta.resolve('bpmn-moddle/resources/bpmn/xsd/BPMN20.xsd'));
// This repository's descriptor, wherever .bpmnlintrc registers it.
const { descriptor, file: descriptorFile } = loadDescriptors().find((e) => e.own);
const values = loadValues(descriptorFile);
const { uri } = descriptor;
const declared = declaredGlobals(generateXsd(descriptor).xsd);
// A one-task diagram: `task` goes into the <bpmn:task> start tag, `ext` into
// its <bpmn:extensionElements>, `ns` into the root's namespace declarations.
const diagram = ({ task = '', ext = '', ns = ` xmlns:synthea="${uri}"` } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="${BPMN_NS}"${ns} id="Definitions_1" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:task id="Task_1"${task}>
      <bpmn:extensionElements>
        ${ext}
      </bpmn:extensionElements>
    </bpmn:task>
  </bpmn:process>
</bpmn:definitions>
`;

// A diagram with data of this repository's extension.
const validFixture = diagram({
  ext: `<synthea:encounterContext encounterId="Visit" wellness="true" />
        <synthea:delayConfig delayShape="EXACT" delayValue="1" delayUnit="days" />`
});
// It with `from` replaced by `to`.
const edit = (from, to) => {
  assert.ok(validFixture.includes(from), `the diagram does not contain ${from}`);
  return validFixture.split(from).join(to);
};

const scan = (xml) => undeclaredNames(xml, uri, declared).map(({ kind, qname, line }) => `${kind} ${qname} @${line}`);

describe('undeclaredNames', () => {
  test('the valid fixture uses only declared names', () => {
    assert.deepEqual(scan(validFixture), []);
  });

  test('reports a misspelled element directly under extensionElements, but not its children', () => {
    const xml = diagram({ ext: '<synthea:guardConfg><synthea:conditio/></synthea:guardConfg>' });
    assert.deepEqual(scan(xml), ['element synthea:guardConfg @6']);
  });

  test('reports an element spelled like its type, which bpmn-moddle reads but never writes', () => {
    assert.deepEqual(scan(edit('synthea:delayConfig', 'synthea:DelayConfig')), ['element synthea:DelayConfig @7']);
  });

  test('reports an undeclared attribute on a BPMN element', () => {
    assert.deepEqual(scan(diagram({ task: ' synthea:prio="3"' })), ['attribute synthea:prio @4']);
  });

  test('leaves the content of a declared element to xmllint', () => {
    // unprefixed attributes and children are checked against the content model
    assert.deepEqual(scan(diagram({ ext: '<synthea:guardConfig bogus="1"><synthea:bogus/></synthea:guardConfig>' })), []);
  });

  test('reports an undeclared element nested in a foreign element', () => {
    const ext = '<foo:bar xmlns:foo="urn:foo"><synthea:delayConfg/></foo:bar>';
    assert.deepEqual(scan(diagram({ ext })), ['element synthea:delayConfg @6']);
  });

  test('resolves namespaces, not prefixes', () => {
    // another prefix for the extension namespace
    assert.deepEqual(scan(diagram({ ns: ` xmlns:x="${uri}"`, ext: '<x:delayConfg/>' })), ['element x:delayConfg @6']);
    // the default namespace, declared on the element itself
    assert.deepEqual(scan(diagram({ ext: `<delayConfg xmlns="${uri}"/>` })), ['element delayConfg @6']);
    // the synthea prefix bound to another namespace
    assert.deepEqual(scan(diagram({ ns: ' xmlns:synthea="urn:other"', ext: '<synthea:delayConfg/>' })), []);
    // a nested redeclaration ends with its element
    const ext = `<foo:bar xmlns:foo="urn:foo" xmlns:synthea="urn:other"><synthea:x/></foo:bar><synthea:delayConfg/>`;
    assert.deepEqual(scan(diagram({ ext })), ['element synthea:delayConfg @6']);
  });

  test('ignores markup in comments, CDATA sections and processing instructions', () => {
    const ext = '<!-- <synthea:x/> --><![CDATA[ <synthea:x/> ]]><?pi <synthea:x/> ?>';
    assert.deepEqual(scan(diagram({ ext })), []);
  });

  test("reads attribute values that contain '>' or the other quote", () => {
    const ext = `<foo:bar xmlns:foo="urn:foo" a='x > "y"' b="it's"/><synthea:delayConfg/>`;
    assert.deepEqual(scan(diagram({ ext })), ['element synthea:delayConfg @6']);
  });

  test('throws on markup it cannot read', () => {
    assert.throws(() => scan('<a><b></a>'), /<\/a> does not close <b>/);
    assert.throws(() => scan('<a>'), /<a> is never closed/);
    assert.throws(() => scan('<a b="1"c="2"/>'), /line 1: cannot read/);
    assert.throws(() => scan('<p:a/>'), /namespace prefix "p" is not declared/);
  });
});

describe('declaredGlobals', () => {
  test('lists the top-level elements of the generated XSD', () => {
    const types = descriptor.types.filter((t) => !t.isEnum).map((t) => t.name.charAt(0).toLowerCase() + t.name.slice(1));
    assert.deepEqual([...declared.elements], types);
    assert.equal(declared.attributes.size, 0);
  });

  test('lists top-level attributes with their resolved types', () => {
    const fx = JSON.parse(readFileSync(new URL('./fixtures/moddle-to-xsd/extends.json', import.meta.url), 'utf8'));
    const { elements, attributes } = declaredGlobals(generateXsd(fx).xsd);
    assert.equal(elements.size, 0);
    assert.deepEqual(Object.fromEntries(attributes), {
      priority: { ns: XSD_NS, local: 'int' },
      urgent: { ns: fx.uri, local: 'moddleBoolean' }
    });
  });

  test('namespaceDeclarations lists every declaration with its line', () => {
    const xml = '<a xmlns="urn:a" xmlns:p="urn:p">\n  <b xmlns:q=""/>\n</a>';
    assert.deepEqual(namespaceDeclarations(xml), [
      { prefix: '', uri: 'urn:a', line: 1 },
      { prefix: 'p', uri: 'urn:p', line: 1 },
      { prefix: 'q', uri: null, line: 2 }
    ]);
  });

  test('scanXml reports elements with their parent and line', () => {
    const seen = [];
    scanXml('<a xmlns="urn:a">\n  <b x="1"/>\n</a>', (el) => seen.push([el.local, el.ns, el.parent?.local ?? null, el.line]));
    assert.deepEqual(seen, [['a', 'urn:a', null, 1], ['b', 'urn:a', 'a', 2]]);
  });
});

describe('validateXsdExt', { skip: noXmllint }, () => {
  let scratch;
  before(() => {
    scratch = mkdtempSync(join(tmpdir(), 'validate-xsd-ext-test-'));
  });
  after(() => {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  const [probe] = declared.elements;
  let runs = 0;
  // Validate `diagrams` (name -> XML) and collect the output. Each run gets a
  // tmpRoot of its own, which must be empty again afterwards.
  function run({ diagrams = { 'diagram.bpmn': validFixture }, tmpName = 'tmp', ...options } = {}) {
    const base = join(scratch, `run-${++runs}`);
    const tmpRoot = join(base, tmpName);
    mkdirSync(tmpRoot, { recursive: true });
    const files = Object.entries(diagrams).map(([name, xml]) => {
      const file = join(base, name);
      writeFileSync(file, xml);
      return file;
    });
    const out = [];
    const code = validateXsdExt({ descriptor, values, files, tmpRoot, log: (m) => out.push(m), error: (m) => out.push(m), ...options });
    return { code, out: out.join('\n'), leftovers: readdirSync(tmpRoot) };
  }

  test('passes the valid fixture after both self-checks', () => {
    const r = run();
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes(`self-check OK: xmllint applies the synthea extension XSD (it rejects an undeclared attribute on <synthea:${probe}>)`), r.out);
    assert.match(r.out, /self-check OK: synthea elements and attributes the extension XSD does not declare are rejected/);
    assert.match(r.out, /^OK {3}.*diagram\.bpmn/m);
    assert.deepEqual(r.leftovers, []);
  });

  test('fails on an undeclared element and attribute, with file and line', () => {
    const xml = edit('synthea:delayConfig', 'synthea:delayConfg').replace('<bpmn:task id="Task_1"', '<bpmn:task id="Task_1" synthea:prio="3"');
    const r = run({ diagrams: { 'typo.bpmn': xml } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL .*typo\.bpmn$/m);
    assert.match(r.out, /typo\.bpmn:7: element <synthea:delayConfg> is not declared by the synthea extension XSD/);
    assert.match(r.out, /typo\.bpmn:4: attribute synthea:prio on <bpmn:task> is not declared/);
    assert.deepEqual(r.leftovers, []);
  });

  test('names the tag bpmn-moddle writes for an element spelled like its type', () => {
    const r = run({ diagrams: { 'type.bpmn': edit('synthea:delayConfig', 'synthea:DelayConfig') } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /type\.bpmn:7: element <synthea:DelayConfig> is not declared .*\(bpmn-moddle writes it as <synthea:delayConfig>\)/);
  });

  test('fails when a diagram binds the synthea prefix to another URI, which the XSD does not cover', () => {
    // xmllint alone passes it: the data is in a namespace nothing declares
    const MISBOUND_NS = 'xmlns:synthea="https://forschungsgruppe-digital-health.github.io/schema/synthea/1.1"';
    const xml = edit(`xmlns:synthea="${uri}"`, MISBOUND_NS);
    const r = run({ diagrams: { 'other-version.bpmn': xml } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL .*other-version\.bpmn$/m);
    assert.ok(r.out.includes(`other-version.bpmn: line 2: ${MISBOUND_NS} binds the registered prefix synthea`), r.out);
    assert.deepEqual(r.leftovers, []);
  });

  test('accepts another prefix bound to another format version', () => {
    const xml = diagram({ ns: ' xmlns:synthea2="https://forschungsgruppe-digital-health.github.io/schema/synthea/2.0"', ext: '<synthea2:bogus/>' });
    const r = run({ diagrams: { 'v2.bpmn': xml } });
    assert.equal(r.code, 0, r.out);
  });

  test('still reports what xmllint rejects', () => {
    const r = run({ diagrams: { 'bad.bpmn': edit('wellness="true"', 'wellness="1"') } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /attribute 'wellness'.*The value '1' is not an element of the set/);
  });

  describe('a negative fixture', () => {
    const unit = edit('delayUnit="days"', 'delayUnit="fortnights"');
    const negative = (file) => file.endsWith('invalid.bpmn');

    test('may hold a value outside a list of allowed values, and the output says so', () => {
      const r = run({ negative, diagrams: { 'invalid.bpmn': unit } });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /^OK {3}.*invalid\.bpmn[^\n]*\n {5}negative fixture: .*\n {5}.*'fortnights'/m);
    });

    test('any other diagram may not', () => {
      const r = run({ negative, diagrams: { 'valid.bpmn': unit } });
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /attribute 'delayUnit'.*The value 'fortnights' is not an element of the set/);
    });

    test('fails on every other violation', () => {
      for (const [name, xml] of Object.entries({
        attribute: unit.replace('delayValue=', 'delayValu='),
        boolean: unit.replace('wellness="true"', 'wellness="1"'),
        element: unit.replace('synthea:encounterContext', 'synthea:EncounterContext'),
        order: unit.replace('</bpmn:task>', '<bpmn:documentation>after the extension elements</bpmn:documentation></bpmn:task>')
      })) {
        const r = run({ negative, diagrams: { 'invalid.bpmn': xml } });
        assert.equal(r.code, 1, `${name}:\n${r.out}`);
        assert.match(r.out, /^FAIL .*invalid\.bpmn$/m, name);
      }
    });

    test('is recognized in the messages of every version of libxml2', () => {
      // 2.9 puts "element delayConfig: " before the message, 2.15 does not. Some
      // versions print a second line for the same attribute.
      for (const element of ['element delayConfig: ', '']) {
        const line = (at, message) => `a.bpmn:${at}: ${element}Schemas validity error : Element '{urn:x}delayConfig', ${message}`;
        const choice = line(7, "attribute 'delayUnit': [facet 'enumeration'] The value 'x' is not an element of the set {'days'}.");
        const repeat = (at) => line(at, "attribute 'delayUnit': 'x' is not a valid value of the atomic type '{urn:x}sTimeUnits'.");
        const other = line(7, "attribute 'delayValu': The attribute 'delayValu' is not allowed.");
        const accepted = (...lines) => onlyChoiceViolations([...lines, 'a.bpmn fails to validate'].join('\n'));
        assert.equal(accepted(choice), true, element);
        assert.equal(accepted(choice, repeat(7)), true, element);
        assert.equal(accepted(choice, repeat(8)), false, element);
        assert.equal(accepted(choice, other), false, element);
        assert.equal(accepted(choice, 'a.bpmn:9: parser error : Premature end of data'), false, element);
      }
      assert.equal(onlyChoiceViolations('a.bpmn:9: parser error : Premature end of data'), false);
    });
  });

  describe('an extends-only descriptor', () => {
    const extendsOnly = (properties) => ({
      name: 'ExtendsOnly',
      uri: 'http://example.com/schema/validate-xsd-ext/extends-only',
      prefix: 'eo',
      xml: { tagAlias: 'lowerCase' },
      types: [{ name: 'TaskExt', extends: ['bpmn:Task'], properties }]
    });
    const ns = (d) => ` xmlns:eo="${d.uri}"`;
    const typed = extendsOnly([
      { name: 'label', type: 'String', isAttr: true },
      { name: 'priority', type: 'Integer', isAttr: true }
    ]);

    test('self-checks with an invalid value of a typed attribute', () => {
      const r = run({ descriptor: typed, diagrams: { 'ok.bpmn': diagram({ ns: ns(typed), task: ' eo:priority="3" eo:label="x"' }) } });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /self-check OK: xmllint applies the eo extension XSD \(it rejects eo:priority="xsdext-canary-invalid" on <bpmn:task>\)/);
    });

    test('fails on an invalid value and on an undeclared attribute', () => {
      const r = run({
        descriptor: typed,
        diagrams: {
          'value.bpmn': diagram({ ns: ns(typed), task: ' eo:priority="high"' }),
          'name.bpmn': diagram({ ns: ns(typed), task: ' eo:prio="3"' })
        }
      });
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /'high' is not a valid value of the atomic type 'xs:int'/);
      assert.match(r.out, /name\.bpmn:4: attribute eo:prio on <bpmn:task> is not declared .*\(declared attributes: label, priority\)/);
    });

    test('with only string attributes, warns loudly that the self-check is skipped', () => {
      const strings = extendsOnly([{ name: 'label', type: 'String', isAttr: true }]);
      const r = run({ descriptor: strings, diagrams: { 'ok.bpmn': diagram({ ns: ns(strings), task: ' eo:label="x"' }) } });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /^WARNING: self-check SKIPPED: the eo extension XSD declares no element and no attribute/m);
      assert.match(r.out, /self-check OK: eo elements and attributes the extension XSD does not declare are rejected/);
      assert.match(r.out, /\(self-check skipped, see the warning above\)\.$/m);
    });
  });

  test('fails the self-check, with the reason, when xmllint does not apply the extension XSD', () => {
    // The same XSD for another namespace: libxml2 imports it without a word,
    // and the lax wildcard then skips all synthea data.
    const xsd = generateXsd(descriptor).xsd.split(uri).join('urn:other');
    const r = run({ xsd });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Self-check FAILED: xmllint accepted an undeclared attribute on <synthea:\w+>, so it does not apply the synthea extension XSD/);
    assert.doesNotMatch(r.out, /^OK /m);
    assert.deepEqual(r.leftovers, []);
  });

  test('prints xmllint\'s own message when the schema does not compile', () => {
    // a wildcard that competes with an element particle: not deterministic
    const generated = generateXsd(descriptor).xsd;
    const xsd = generated.replace(
      '<xsd:element ref="synthea:condition"/>',
      '<xsd:element ref="synthea:condition"/>\n      <xsd:any namespace="##any" processContents="lax"/>'
    );
    assert.notEqual(xsd, generated, 'the generated XSD no longer contains <xsd:element ref="synthea:condition"/>');
    const r = run({ xsd });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Self-check FAILED: the driver schema \(BPMN20\.xsd \+ the synthea extension XSD\) does not compile\. xmllint says:/);
    assert.match(r.out, /The content model is not determinist/);
    assert.doesNotMatch(r.out, /lax wildcard skipped/);
    assert.deepEqual(r.leftovers, []);
  });

  test('fails the self-check, naming the cause, when an imported schema cannot be loaded', () => {
    // libxml2 only warns and skips the import; the driver still compiles
    const r = run({ bpmnXsd: join(scratch, 'no such dir', 'BPMN20.xsd') });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Self-check FAILED: xmllint could not load a schema the driver imports\. xmllint says:/);
    assert.match(r.out, /Failed to locate a schema at location '[^']*no%20such%20dir\/BPMN20\.xsd'/);
    assert.doesNotMatch(r.out, /self-check OK/);
    assert.deepEqual(r.leftovers, []);
  });

  test('fails the self-check when xmllint rejects the canary for another reason', () => {
    // An abstract probe element is rejected as abstract, not for the canary
    // attribute: that proves nothing about whether the XSD is applied.
    const generated = generateXsd(descriptor).xsd;
    const xsd = generated.replace(`<xsd:element name="${probe}" `, `<xsd:element name="${probe}" abstract="true" `);
    assert.notEqual(xsd, generated, `the generated XSD no longer contains <xsd:element name="${probe}" ...>`);
    const r = run({ xsd });
    assert.equal(r.code, 1, r.out);
    assert.match(
      r.out,
      new RegExp(`Self-check FAILED: xmllint rejected the canary diagram, but not for an undeclared attribute on <synthea:${probe}>`)
    );
    assert.match(r.out, /The element declaration is abstract/);
    assert.doesNotMatch(r.out, /self-check OK/);
    assert.deepEqual(r.leftovers, []);
  });

  test('works when the schema paths contain a space', () => {
    // libxml2 drops an import whose schemaLocation is a raw path with a space
    const xsdDir = join(scratch, 'bpmn xsd');
    cpSync(dirname(bpmnXsd), xsdDir, { recursive: true });
    const r = run({ bpmnXsd: join(xsdDir, 'BPMN20.xsd'), tmpName: 'tmp with space' });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.leftovers, []);
  });

  test('the CLI validates the examples and leaves nothing in the temp directory', () => {
    const tmp = join(scratch, 'cli tmp');
    mkdirSync(tmp);
    const r = spawnSync(process.execPath, [cli], { cwd: repoRoot, encoding: 'utf8', env: { ...process.env, TMPDIR: tmp } });
    if (r.error) throw r.error;
    const out = `${r.stdout}${r.stderr}`;
    assert.equal(r.status, 0, out);
    assert.match(out, /self-check OK: xmllint applies the synthea extension XSD/);
    assert.match(out, /self-check OK: synthea elements and attributes the extension XSD does not declare are rejected/);
    assert.match(out, /^OK {3}examples\/valid\/minimal-valid\.bpmn/m);
    assert.deepEqual(readdirSync(tmp).filter((f) => f.startsWith('bpmn-xsd-ext-')), []);
  });
});
