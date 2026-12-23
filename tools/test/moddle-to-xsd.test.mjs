// Tests for the schema tools/moddle-to-xsd.mjs generates.
//
// The generated XSD must compile and must accept what bpmn-moddle actually
// writes and reads. For the fixture descriptors in fixtures/moddle-to-xsd/,
// the XML is written or read by bpmn-moddle with the fixture registered, then
// validated by xmllint against BPMN20.xsd plus the generated XSD, through a
// driver schema that imports both (as tools/validate-xsd-ext.mjs does). The
// negative cases prove the generated declarations are applied at all:
// BPMN20.xsd's lax wildcards accept anything for a namespace without a schema.
//
// Descriptor features the generator cannot express must produce a warning.
// The CLI's --strict turns any warning into a failure, and --check also fails
// when the generated schema does not compile.
//
// Requires xmllint and a prior `npm ci`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BpmnModdle } from 'bpmn-moddle';
import { compileXsd, generateXsd } from '../moddle-to-xsd.mjs';
import { noXmllint } from './xmllint.mjs';

const BPMN_NS = 'http://www.omg.org/spec/BPMN/20100524/MODEL';
const bpmnXsd = fileURLToPath(import.meta.resolve('bpmn-moddle/resources/bpmn/xsd/BPMN20.xsd'));
const cli = fileURLToPath(new URL('../moddle-to-xsd.mjs', import.meta.url));
const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`./fixtures/moddle-to-xsd/${name}.json`, import.meta.url), 'utf8'));

// An inline descriptor for the edge cases below.
const inline = (types) => ({
  name: 'InlineFixture',
  uri: 'http://example.com/schema/moddle-to-xsd-fixture/inline',
  prefix: 'fx',
  xml: { tagAlias: 'lowerCase' },
  types
});

const COMPILES = { ok: true, output: '' };

let scratch;
let dirs = 0;
const freshDir = (name) => {
  const dir = join(scratch, `${++dirs}-${name.replace(/\W+/g, '-')}`);
  mkdirSync(dir);
  return dir;
};

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'moddle-to-xsd-test-'));
});

after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

function xmllint(args) {
  const r = spawnSync('xmllint', args, { encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

// Validate a diagram against BPMN20.xsd + the generated extension XSD.
// xmllint exits 0 when the diagram is valid and 3 when it is not.
function validate(descriptor, xsd, xml) {
  const dir = freshDir('validate');
  writeFileSync(join(dir, 'extension.xsd'), xsd);
  writeFileSync(
    join(dir, 'driver.xsd'),
    `<?xml version="1.0" encoding="UTF-8"?>
<xsd:schema xmlns:xsd="http://www.w3.org/2001/XMLSchema">
  <xsd:import namespace="${BPMN_NS}" schemaLocation="${pathToFileURL(bpmnXsd).href}"/>
  <xsd:import namespace="${descriptor.uri}" schemaLocation="extension.xsd"/>
</xsd:schema>
`
  );
  writeFileSync(join(dir, 'diagram.bpmn'), xml);
  return xmllint(['--noout', '--schema', join(dir, 'driver.xsd'), join(dir, 'diagram.bpmn')]);
}

// A one-task diagram: `task` is added to the <bpmn:task> start tag, `ext` goes
// into its <bpmn:extensionElements>.
function diagram(descriptor, { task = '', ext = '' } = {}) {
  const extensionElements = ext
    ? `\n      <bpmn:extensionElements>\n        ${ext}\n      </bpmn:extensionElements>\n    `
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="${BPMN_NS}" xmlns:${descriptor.prefix}="${descriptor.uri}" id="Definitions_1" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:task id="Task_1"${task}>${extensionElements}</bpmn:task>
  </bpmn:process>
</bpmn:definitions>
`;
}

const moddleFor = (descriptor) => new BpmnModdle({ [descriptor.prefix]: descriptor });

// bpmn-moddle must read the XML without warnings, so it is XML moddle accepts.
async function assertModdleReads(descriptor, xml) {
  const { warnings } = await moddleFor(descriptor).fromXML(xml);
  assert.deepEqual(warnings.map((w) => w.message), [], 'bpmn-moddle import warnings');
}

// Let bpmn-moddle write a one-task diagram; `taskProps(moddle)` returns the
// task's extra properties.
async function moddleWrites(descriptor, taskProps) {
  const moddle = moddleFor(descriptor);
  const task = moddle.create('bpmn:Task', { id: 'Task_1', ...taskProps(moddle) });
  const process = moddle.create('bpmn:Process', { id: 'Process_1', isExecutable: false, flowElements: [task] });
  const definitions = moddle.create('bpmn:Definitions', {
    id: 'Definitions_1',
    targetNamespace: 'http://example.com/bpmn',
    rootElements: [process]
  });
  const { xml } = await moddle.toXML(definitions, { format: true });
  return xml;
}

describe('"extends" types: attributes on BPMN elements', { skip: noXmllint }, () => {
  const d = fixture('extends');
  const { xsd, warnings } = generateXsd(d);

  test('generates without warnings', () => {
    assert.deepEqual(warnings, []);
  });

  test('declares global attributes and no element', () => {
    assert.match(xsd, /^ {2}<xsd:attribute name="priority" type="xsd:int"\/>$/m);
    assert.match(xsd, /^ {2}<xsd:attribute name="urgent" type="fx:moddleBoolean" default="false"\/>$/m);
    assert.doesNotMatch(xsd, /<xsd:element\b/);
  });

  test('schema compiles', () => {
    assert.deepEqual(compileXsd(xsd), COMPILES);
  });

  test('accepts the attributes as bpmn-moddle writes them', async () => {
    const xml = await moddleWrites(d, () => ({ priority: 3, urgent: true }));
    assert.match(xml, / fx:priority="3"/);
    assert.match(xml, / fx:urgent="true"/);
    await assertModdleReads(d, xml);
    const r = validate(d, xsd, xml);
    assert.equal(r.code, 0, r.out);
  });

  test('rejects an attribute value of the wrong type', () => {
    const r = validate(d, xsd, diagram(d, { task: ' fx:priority="high"' }));
    assert.equal(r.code, 3, `fx:priority="high" must be rejected by the global attribute declaration:\n${r.out}`);
    assert.match(r.out, /priority/);
  });

  // xsd:boolean admits these, but bpmn-moddle reads them as false.
  for (const value of ['1', '0', 'TRUE', ' true']) {
    test(`rejects the Boolean value ${JSON.stringify(value)}, which bpmn-moddle reads as false`, () => {
      const r = validate(d, xsd, diagram(d, { task: ` fx:urgent="${value}"` }));
      assert.equal(r.code, 3, `fx:urgent=${JSON.stringify(value)} must be rejected:\n${r.out}`);
      assert.match(r.out, /urgent/);
    });
  }

  test('accepts the Boolean values bpmn-moddle reads as written', async () => {
    for (const value of ['true', 'false']) {
      const xml = diagram(d, { task: ` fx:urgent="${value}"` });
      await assertModdleReads(d, xml);
      const r = validate(d, xsd, xml);
      assert.equal(r.code, 0, r.out);
    }
  });

  test('warns when the extended element admits no foreign attributes (bpmn:Documentation)', async () => {
    // tDocumentation has no xsd:anyAttribute wildcard: BPMN20.xsd rejects the
    // attribute bpmn-moddle writes, whatever the extension XSD declares.
    const docExt = { ...d, types: [{ name: 'DocExt', extends: ['bpmn:Documentation'], properties: [{ name: 'lang', type: 'String', isAttr: true }] }] };
    const r = generateXsd(docExt);
    assert.ok(
      r.warnings.some((w) => /^type DocExt: the XSD type of bpmn:Documentation has no xsd:anyAttribute wildcard/.test(w)),
      r.warnings.join('\n') || '(no warnings)'
    );
    const xml = await moddleWrites(docExt, (moddle) => ({
      documentation: [moddle.create('bpmn:Documentation', { text: 'abstract', lang: 'en' })]
    }));
    assert.match(xml, /<bpmn:documentation fx:lang="en">/);
    const v = validate(docExt, r.xsd, xml);
    assert.equal(v.code, 3, `BPMN20.xsd must reject fx:lang on <bpmn:documentation>:\n${v.out}`);
  });

  test('warns when the tagAlias does not match the extended BPMN package', async () => {
    // bpmn-moddle writes the extended element with the extension's tagAlias:
    // without "lowerCase" the task becomes <bpmn:Task>, invalid BPMN.
    const { xml: _alias, ...noAlias } = d;
    const xml = await moddleWrites(noAlias, () => ({ priority: 3 }));
    assert.match(xml, /<bpmn:Task id="Task_1"/);
    const r = generateXsd(noAlias);
    assert.ok(
      r.warnings.some((w) => /^type TaskExt: bpmn-moddle writes the extended bpmn:Task .* as <bpmn:Task> instead of <bpmn:task>/.test(w)),
      r.warnings.join('\n') || '(no warnings)'
    );
  });
});

describe('child elements: references and any order', { skip: noXmllint }, () => {
  const d = fixture('children');
  const { xsd, warnings } = generateXsd(d);

  test('generates without warnings', () => {
    assert.deepEqual(warnings, []);
  });

  test('wraps child elements in an unbounded choice, not a sequence', () => {
    assert.match(xsd, /<xsd:choice minOccurs="0" maxOccurs="unbounded">/);
    assert.doesNotMatch(xsd, /<xsd:sequence/);
  });

  test('maps a non-attribute reference to an element named after the property', () => {
    assert.match(xsd, /^ {6}<xsd:element name="related" type="xsd:string"\/>$/m);
    assert.match(xsd, /^ {6}<xsd:element name="seeAlso" type="xsd:string"\/>$/m);
    // The old generator emitted the reference as a second ref="fx:note" particle.
    assert.equal(xsd.match(/<xsd:element ref="fx:note"/g).length, 1);
  });

  test('schema compiles (a reference next to an isMany child of the same type)', () => {
    assert.deepEqual(compileXsd(xsd), COMPILES);
  });

  test('accepts every kind of child as bpmn-moddle writes it', async () => {
    const xml = await moddleWrites(d, (moddle) => {
      const first = moddle.create('fx:Note', { id: 'Note_1', text: 'first' });
      const second = moddle.create('fx:Note', { id: 'Note_2', text: 'second' });
      const annotation = moddle.create('fx:Annotation', {
        category: 'review',
        note: [first, second],
        tag: moddle.create('fx:Tag', { name: 'draft' }),
        related: first,
        seeAlso: [first, second],
        label: 'abstract'
      });
      return { extensionElements: moddle.create('bpmn:ExtensionElements', { values: [annotation] }) };
    });
    assert.match(xml, /<fx:related>Note_1<\/fx:related>/);
    await assertModdleReads(d, xml);
    const r = validate(d, xsd, xml);
    assert.equal(r.code, 0, r.out);
  });

  test('accepts children in an order other than the descriptor order, as bpmn-moddle does', async () => {
    const xml = diagram(d, {
      ext:
        '<fx:annotation><fx:label>abstract</fx:label><fx:seeAlso>Note_1</fx:seeAlso>' +
        '<fx:tag name="draft"/><fx:related>Note_1</fx:related><fx:note id="Note_1">first</fx:note></fx:annotation>'
    });
    await assertModdleReads(d, xml);
    const r = validate(d, xsd, xml);
    assert.equal(r.code, 0, r.out);
  });

  test('rejects an undeclared child element', () => {
    const r = validate(d, xsd, diagram(d, { ext: '<fx:annotation><fx:bogus/></fx:annotation>' }));
    assert.equal(r.code, 3, `<fx:bogus/> must be rejected:\n${r.out}`);
    assert.match(r.out, /bogus/);
  });
});

describe('primitive types admit only values bpmn-moddle reads as written', { skip: noXmllint }, () => {
  const d = inline([
    { name: 'TaskExt', extends: ['bpmn:Task'], properties: [{ name: 'weight', type: 'Real', isAttr: true }] },
    { name: 'Flag', superClass: ['Element'], properties: [{ name: 'value', type: 'Boolean', isBody: true }] },
    {
      name: 'Annotation',
      superClass: ['Element'],
      properties: [
        { name: 'done', type: 'Boolean' },
        { name: 'flag', type: 'Flag' }
      ]
    }
  ]);
  const { xsd, warnings } = generateXsd(d);

  test('generates without warnings and compiles', () => {
    assert.deepEqual(warnings, []);
    assert.deepEqual(compileXsd(xsd), COMPILES);
  });

  test('Boolean and Real map to restricted types, each declared once', () => {
    assert.match(xsd, /^ {2}<xsd:attribute name="weight" type="fx:moddleReal"\/>$/m);
    assert.match(xsd, /^ {6}<xsd:extension base="fx:moddleBoolean">$/m);
    assert.match(xsd, /^ {6}<xsd:element name="done" type="fx:moddleBoolean"\/>$/m);
    assert.equal(xsd.match(/<xsd:simpleType name="moddleBoolean">/g).length, 1);
    assert.equal(xsd.match(/<xsd:simpleType name="moddleReal">/g).length, 1);
    assert.doesNotMatch(xsd, /xsd:boolean"|type="xsd:double"/);
  });

  test('a restricted type is declared only if a property uses it', () => {
    const plain = generateXsd(
      inline([{ name: 'Annotation', superClass: ['Element'], properties: [{ name: 'size', type: 'Integer', isAttr: true }] }])
    );
    assert.deepEqual(plain.warnings, []);
    assert.doesNotMatch(plain.xsd, /simpleType/);
  });

  test('accepts the values as bpmn-moddle writes them', async () => {
    const xml = await moddleWrites(d, (moddle) => ({
      weight: 1.5,
      extensionElements: moddle.create('bpmn:ExtensionElements', {
        values: [moddle.create('fx:Annotation', { done: true, flag: moddle.create('fx:Flag', { value: false }) })]
      })
    }));
    assert.match(xml, / fx:weight="1.5"/);
    assert.match(xml, /<fx:done>true<\/fx:done>/);
    assert.match(xml, /<fx:flag>false<\/fx:flag>/);
    await assertModdleReads(d, xml);
    const r = validate(d, xsd, xml);
    assert.equal(r.code, 0, r.out);
  });

  test('accepts Real spellings that bpmn-moddle reads as the same number', () => {
    for (const value of ['1e3', '.5', '-0', '+2.50', 'NaN']) {
      const r = validate(d, xsd, diagram(d, { task: ` fx:weight="${value}"` }));
      assert.equal(r.code, 0, `fx:weight=${JSON.stringify(value)}:\n${r.out}`);
    }
  });

  const rejected = [
    ['a Real "INF" (bpmn-moddle: NaN)', { task: ' fx:weight="INF"' }, /weight/],
    ['a Real "-INF" (bpmn-moddle: NaN)', { task: ' fx:weight="-INF"' }, /weight/],
    ['a Boolean child element "1"', { ext: '<fx:annotation><fx:done>1</fx:done></fx:annotation>' }, /done/],
    ['a Boolean body "0"', { ext: '<fx:annotation><fx:flag>0</fx:flag></fx:annotation>' }, /flag/]
  ];
  for (const [name, parts, mentions] of rejected) {
    test(`rejects ${name}`, () => {
      const r = validate(d, xsd, diagram(d, parts));
      assert.equal(r.code, 3, r.out);
      assert.match(r.out, mentions);
    });
  }
});

describe('descriptor features outside the supported subset produce a warning', { skip: noXmllint }, () => {
  const note = { name: 'Note', superClass: ['Element'], properties: [{ name: 'text', type: 'String', isBody: true }] };
  const cases = [
    {
      name: 'a non-attribute property of an "extends" type',
      types: [{ name: 'TaskExt', extends: ['bpmn:Task'], properties: [{ name: 'detail', type: 'String' }] }],
      warning: /^type TaskExt: property detail is not an attribute/,
      check: (xsd) => assert.doesNotMatch(xsd, /"detail"/)
    },
    {
      name: '"extends" attributes of the same name with different types',
      types: [
        { name: 'TaskExt', extends: ['bpmn:Task'], properties: [{ name: 'priority', type: 'Integer', isAttr: true }] },
        { name: 'ProcessExt', extends: ['bpmn:Process'], properties: [{ name: 'priority', type: 'String', isAttr: true }] }
      ],
      warning: /^type ProcessExt: attribute priority conflicts/,
      check: (xsd) => assert.equal(xsd.match(/<xsd:attribute name="priority"/g).length, 1)
    },
    {
      name: '"extends" of a type from the same descriptor',
      types: [note, { name: 'NoteExt', extends: ['Note'], properties: [{ name: 'lang', type: 'String', isAttr: true }] }],
      warning: /^type NoteExt: extends \["Note"\] of this descriptor's own types is not modelled/
    },
    {
      name: 'a property name with a foreign prefix',
      types: [{ name: 'Annotation', superClass: ['Element'], properties: [{ name: 'bpmn:name', type: 'String', isAttr: true }] }],
      warning: /^Annotation\.bpmn:name: property name with a foreign prefix is not modelled/,
      check: (xsd) => assert.doesNotMatch(xsd, /bpmn:name/)
    },
    {
      name: 'a property key the generator does not model',
      types: [
        { name: 'Annotation', superClass: ['Element'], properties: [{ name: 'item', type: 'Note', xml: { serialize: 'xsi:type' } }] },
        note
      ],
      warning: /^Annotation\.item: "xml" is not modelled/
    },
    {
      name: 'a type key the generator does not model',
      types: [{ name: 'Annotation', superClass: ['Element'], properties: [], traits: ['bpmn:BaseElement'] }],
      warning: /^type Annotation: "traits" is not modelled/
    },
    {
      name: 'two properties written as the same element with different content',
      types: [
        {
          name: 'Annotation',
          superClass: ['Element'],
          properties: [
            { name: 'notes', type: 'Note', isMany: true },
            { name: 'note', type: 'String' }
          ]
        },
        note
      ],
      warning: /^type Annotation: property note is written as <fx:note> like an earlier property/,
      check: (xsd) => assert.doesNotMatch(xsd, /name="note" type="xsd:string"/)
    },
    {
      name: 'child types not declared in the descriptor (one wildcard for all)',
      types: [
        {
          name: 'Annotation',
          superClass: ['Element'],
          properties: [
            { name: 'doc', type: 'bpmn:Documentation' },
            { name: 'condition', type: 'bpmn:Expression' },
            { name: 'note', type: 'Note' }
          ]
        },
        note
      ],
      warning: /^Annotation\.doc: element type "bpmn:Documentation" is not declared in this descriptor/,
      check: (xsd) => assert.equal(xsd.match(/<xsd:any namespace="##other" processContents="lax"\/>/g).length, 1)
    }
  ];

  for (const c of cases) {
    test(c.name, () => {
      const { xsd, warnings } = generateXsd(inline(c.types));
      assert.ok(
        warnings.some((w) => c.warning.test(w)),
        `expected a warning matching ${c.warning}, got:\n${warnings.join('\n') || '(none)'}`
      );
      assert.deepEqual(compileXsd(xsd), COMPILES, 'the schema must still compile');
      c.check?.(xsd);
    });
  }
});

describe('enumerations and lists of allowed values', { skip: noXmllint }, () => {
  const d = inline([
    { name: 'Level', isEnum: true, literalValues: [{ name: 'low' }, { name: 'high' }] },
    {
      name: 'Note',
      superClass: ['Element'],
      properties: [
        { name: 'level', type: 'Level', isAttr: true },
        { name: 'unit', type: 'String', isAttr: true }
      ]
    }
  ]);
  const values = { lists: { timeUnits: ['days', 'years'] }, xsd: { 'Note.unit': 'timeUnits' } };
  const { xsd, warnings } = generateXsd(d, values);

  test('generates without warnings and compiles; an enumeration is no element', () => {
    assert.deepEqual(warnings, []);
    assert.deepEqual(compileXsd(xsd), COMPILES);
    assert.doesNotMatch(xsd, /<xsd:element name="level"/);
  });

  test('accepts only the values listed', () => {
    const run = (attributes) => validate(d, xsd, diagram(d, { ext: `<fx:note ${attributes}/>` })).code;
    assert.equal(run('level="high" unit="days"'), 0);
    assert.equal(run('level="medium"'), 3);
    assert.equal(run('unit="fortnights"'), 3);
  });

  test('a values file that names a missing list or attribute produces a warning', () => {
    assert.match(generateXsd(d, { xsd: { 'Note.unit': 'units' } }).warnings.join('\n'), /Note\.unit names the list "units", which does not exist/);
    assert.match(generateXsd(d, { ...values, xsd: { 'Note.units': 'timeUnits' } }).warnings.join('\n'), /Note\.units is no attribute of the descriptor/);
  });
});

describe('a child property named other than its type', { skip: noXmllint }, () => {
  const type = (name, isMany) => ({
    name,
    superClass: ['Element'],
    properties: [{ name: 'allow', type: 'Rule', ...(isMany && { isMany }) }]
  });
  const d = inline([type('Guard'), type('Guards', true), { name: 'Rule', superClass: ['Element'], properties: [{ name: 'text', type: 'String', isAttr: true }] }]);
  const { xsd, warnings } = generateXsd(d);
  const code = (ext) => validate(d, xsd, diagram(d, { ext })).code;

  test('is accepted under the tag of the type, which bpmn-moddle writes, and under its own name', async () => {
    assert.deepEqual(warnings, []);
    assert.deepEqual(compileXsd(xsd), COMPILES);
    const xml = await moddleWrites(d, (moddle) => ({
      extensionElements: moddle.create('bpmn:ExtensionElements', { values: [moddle.create('fx:Guard', { allow: moddle.create('fx:Rule', { text: 'x' }) })] })
    }));
    assert.match(xml, /<fx:guard>\s*<fx:rule text="x" \/>\s*<\/fx:guard>/);
    assert.equal(validate(d, xsd, xml).code, 0);
    const read = diagram(d, { ext: '<fx:guard><fx:allow text="x"/></fx:guard>' });
    await assertModdleReads(d, read);
    assert.equal(validate(d, xsd, read).code, 0);
  });

  test('holds one child, or any number if it is repeatable', () => {
    assert.equal(code('<fx:guard><fx:rule/><fx:rule/></fx:guard>'), 3);
    assert.equal(code('<fx:guards><fx:rule/><fx:allow/><fx:rule/></fx:guards>'), 0);
  });
});

describe('supported descriptor features generate without warnings', { skip: noXmllint }, () => {
  test('identical "extends" attributes on two types are declared once', () => {
    const priority = { name: 'priority', type: 'Integer', isAttr: true };
    const { xsd, warnings } = generateXsd(
      inline([
        { name: 'TaskExt', extends: ['bpmn:Task'], properties: [priority] },
        { name: 'ProcessExt', extends: ['bpmn:Process'], properties: [priority] }
      ])
    );
    assert.deepEqual(warnings, []);
    assert.equal(xsd.match(/<xsd:attribute name="priority"/g).length, 1);
    assert.deepEqual(compileXsd(xsd), COMPILES);
  });

  test('an isVirtual property is not emitted (moddle never writes it)', () => {
    const { xsd, warnings } = generateXsd(
      inline([
        {
          name: 'Annotation',
          superClass: ['Element'],
          properties: [
            { name: 'category', type: 'String', isAttr: true },
            { name: 'cache', type: 'String', isVirtual: true }
          ]
        }
      ])
    );
    assert.deepEqual(warnings, []);
    assert.doesNotMatch(xsd, /cache/);
  });

  test('a property name with the descriptor\'s prefix ("fx:priority") is the unprefixed property', async () => {
    // camunda-bpmn-moddle names properties like this ("camunda:errorMessage").
    // Emitted verbatim, name="fx:priority" is not an NCName and the schema
    // does not compile.
    const d = inline([
      { name: 'TaskExt', extends: ['bpmn:Task'], properties: [{ name: 'fx:priority', type: 'Integer', isAttr: true }] },
      {
        name: 'Annotation',
        superClass: ['Element'],
        properties: [
          { name: 'fx:category', type: 'String', isAttr: true },
          { name: 'fx:label', type: 'String' }
        ]
      }
    ]);
    const { xsd, warnings } = generateXsd(d);
    assert.deepEqual(warnings, []);
    assert.doesNotMatch(xsd, /name="fx:/);
    assert.deepEqual(compileXsd(xsd), COMPILES);
    const xml = await moddleWrites(d, (moddle) => ({
      'fx:priority': 2,
      extensionElements: moddle.create('bpmn:ExtensionElements', {
        values: [moddle.create('fx:Annotation', { 'fx:category': 'review', 'fx:label': 'abstract' })]
      })
    }));
    assert.match(xml, / fx:priority="2"/);
    assert.match(xml, /<fx:annotation category="review">/);
    await assertModdleReads(d, xml);
    const r = validate(d, xsd, xml);
    assert.equal(r.code, 0, r.out);
    const wrong = validate(d, xsd, diagram(d, { task: ' fx:priority="high"' }));
    assert.equal(wrong.code, 3, `fx:priority="high" must be rejected:\n${wrong.out}`);
  });

  test('a prefixed child type ("fx:Note") is the descriptor\'s own type', () => {
    const { xsd, warnings } = generateXsd(
      inline([
        { name: 'Annotation', superClass: ['Element'], properties: [{ name: 'note', type: 'fx:Note', isMany: true }] },
        { name: 'Note', superClass: ['Element'] }
      ])
    );
    assert.deepEqual(warnings, []);
    assert.match(xsd, /<xsd:element ref="fx:note"\/>/);
  });
});

describe('CLI: --strict, --check and arguments', { skip: noXmllint }, () => {
  // The generator warns about this descriptor.
  const warned = inline([{ name: 'TaskExt', extends: ['bpmn:Task'], properties: [{ name: 'detail', type: 'String' }] }]);
  // No warning, but two types are written as <fx:note>: only the compile check
  // catches the duplicate global element.
  const uncompilable = inline([
    { name: 'Note', superClass: ['Element'] },
    { name: 'note', superClass: ['Element'] }
  ]);

  // A descriptor in its own directory; the CLI writes/reads <name>.xsd beside it.
  function setup(name, descriptor, xsd) {
    const dir = freshDir(name);
    const json = join(dir, 'fixture.json');
    writeFileSync(json, JSON.stringify(descriptor, null, 2));
    const xsdPath = join(dir, 'fixture.xsd');
    if (xsd !== undefined) writeFileSync(xsdPath, xsd);
    return { json, xsdPath };
  }

  function run(args) {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd: scratch, encoding: 'utf8' });
    if (r.error) throw r.error;
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  }

  test('without --strict a warning is printed and the XSD is written (exit 0)', () => {
    const f = setup('lenient', warned);
    const r = run(['--descriptor', f.json]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^warning: type TaskExt: property detail/m);
    assert.match(r.out, /^wrote /m);
    assert.ok(existsSync(f.xsdPath));
  });

  test('--strict fails on a warning and writes nothing (exit 1)', () => {
    const f = setup('strict-generate', warned);
    const r = run(['--strict', '--descriptor', f.json]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^STRICT 1 generator warning\(s\)/m);
    assert.ok(!existsSync(f.xsdPath), 'no XSD may be written in strict mode when the generator warned');
  });

  test('--check --strict fails on a warning even when the XSD is up to date (exit 1)', () => {
    const f = setup('strict-check', warned, generateXsd(warned).xsd);
    const lenient = run(['--check', '--descriptor', f.json]);
    assert.equal(lenient.code, 0, lenient.out);
    const strict = run(['--check', '--strict', '--descriptor', f.json]);
    assert.equal(strict.code, 1, strict.out);
    assert.match(strict.out, /^STRICT /m);
    assert.doesNotMatch(strict.out, /^up to date: /m);
  });

  test('--check fails when the generated schema does not compile (exit 1)', () => {
    const { xsd, warnings } = generateXsd(uncompilable);
    assert.deepEqual(warnings, []);
    const f = setup('invalid', uncompilable, xsd);
    const r = run(['--check', '--strict', '--descriptor', f.json]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^INVALID .*does not compile/m);
    assert.match(r.out, /note/);
    assert.doesNotMatch(r.out, /^(up to date: |STALE )/m);
  });

  test('--check accepts an up-to-date XSD with CRLF line endings (exit 0)', () => {
    const d = fixture('children');
    const f = setup('crlf', d, generateXsd(d).xsd.replace(/\n/g, '\r\n'));
    const r = run(['--check', '--strict', '--descriptor', f.json]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^up to date: .*\(schema compiles\)$/m);
  });

  test('an unknown argument is a usage error (exit 2)', () => {
    const f = setup('typo', fixture('children'), generateXsd(fixture('children')).xsd);
    const r = run(['--check', '--stirct', '--descriptor', f.json]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /unexpected argument "--stirct"/);
  });

  test('--descriptor without a .json path is a usage error (exit 2)', () => {
    const missingValue = run(['--check', '--descriptor']);
    assert.equal(missingValue.code, 2, missingValue.out);
    const notJson = run(['--descriptor', join(scratch, 'descriptor.txt')]);
    assert.equal(notJson.code, 2, notJson.out);
    assert.match(notJson.out, /must be a \.json file/);
  });
});
