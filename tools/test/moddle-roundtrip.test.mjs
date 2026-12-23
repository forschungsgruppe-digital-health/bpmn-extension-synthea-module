// Tests for tools/moddle-roundtrip.mjs.
//
// The round-trip must fail when bpmn-moddle silently changes extension data:
// a primitive value it converts lossily on read (Boolean other than
// "true"/"false", Integer/Real that becomes NaN or another number), a
// single-valued child element that occurs more than once, or a model that is
// not the same after toXML and a second fromXML. It must not fail on what is
// merely spelled differently (a value equal to the default that moddle does
// not write back, "007" for an Integer, another prefix for the namespace).
//
// Requires a prior `npm ci`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BpmnModdle } from 'bpmn-moddle';
import { loadDescriptors } from '../lib/config.mjs';
import { findDiagrams } from '../lib/diagrams.mjs';
import { compareModels, createRoundtrip, lossyRead } from '../moddle-roundtrip.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(repoRoot, 'tools', 'moddle-roundtrip.mjs');
// This repository's descriptor, wherever .bpmnlintrc registers it.
const { descriptor, path: descriptorPath } = loadDescriptors().find((e) => e.own);

const BPMN_NS = 'http://www.omg.org/spec/BPMN/20100524/MODEL';

// A diagram with data of this repository's extension, a Boolean among it.
const validFixture = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="${BPMN_NS}" xmlns:synthea="${descriptor.uri}" id="Definitions_1" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:task id="Task_1" name="Visit">
      <bpmn:extensionElements>
        <synthea:encounterContext encounterId="Visit" wellness="true" />
      </bpmn:extensionElements>
    </bpmn:task>
  </bpmn:process>
</bpmn:definitions>
`;
// The same diagram with its wellness="true" replaced, and without any data of the extension.
const withWellness = (attr) => validFixture.replace(' wellness="true"', attr);
const noData = validFixture.replace(/<synthea:encounterContext [^>]*>/, '');

// An inline descriptor with every primitive type, as attribute, child and body.
const fx = {
  name: 'RoundtripFixture',
  uri: 'http://example.com/schema/moddle-roundtrip-fixture',
  prefix: 'fx',
  xml: { tagAlias: 'lowerCase' },
  types: [
    {
      name: 'TaskExt',
      extends: ['bpmn:Task'],
      properties: [
        { name: 'priority', type: 'Integer', isAttr: true },
        { name: 'weight', type: 'Real', isAttr: true },
        { name: 'urgent', type: 'Boolean', isAttr: true, default: false }
      ]
    },
    {
      name: 'Annotation',
      superClass: ['Element'],
      properties: [
        { name: 'label', type: 'String' },
        { name: 'done', type: 'Boolean' },
        { name: 'count', type: 'Integer', isMany: true },
        { name: 'flag', type: 'Flag' },
        { name: 'tag', type: 'Tag', isMany: true },
        { name: 'related', type: 'Tag', isReference: true }
      ]
    },
    { name: 'Flag', superClass: ['Element'], properties: [{ name: 'value', type: 'Boolean', isBody: true }] },
    {
      name: 'Tag',
      superClass: ['Element'],
      properties: [
        { name: 'id', type: 'String', isAttr: true, isId: true },
        { name: 'name', type: 'String', isAttr: true }
      ]
    }
  ]
};

// A one-task diagram: `task` goes into the <bpmn:task> start tag, `ext` into
// its <bpmn:extensionElements>.
const diagram = ({ task = '', ext = '', ns = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="${BPMN_NS}" xmlns:fx="${fx.uri}"${ns} id="Definitions_1" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:task id="Task_1"${task}>${ext ? `<bpmn:extensionElements>${ext}</bpmn:extensionElements>` : ''}</bpmn:task>
  </bpmn:process>
</bpmn:definitions>
`;

const roundtripSynthea = createRoundtrip(descriptor);
const roundtripFx = createRoundtrip(fx);

// Exactly one problem, from the given stage, matching `pattern`.
async function assertOneProblem(roundtrip, xml, stage, pattern) {
  const problems = await roundtrip(xml);
  assert.equal(problems.length, 1, `expected one problem, got:\n${problems.join('\n') || '(none)'}`);
  assert.ok(problems[0].startsWith(`${stage}: `), problems[0]);
  assert.match(problems[0], pattern);
}

async function assertNoProblem(roundtrip, xml) {
  assert.deepEqual(await roundtrip(xml), []);
}

describe('the repository\'s examples', () => {
  const files = findDiagrams('examples', { cwd: repoRoot });

  test('there are examples to check', () => {
    assert.ok(files.length > 0);
  });

  for (const file of files) {
    test(`${file} round-trips unchanged`, async () => {
      await assertNoProblem(roundtripSynthea, readFileSync(join(repoRoot, file), 'utf8'));
    });
  }
});

describe('Boolean: only "true" and "false" are read as written', () => {
  // "1" is a legal xsd:boolean meaning true, but
  // bpmn-moddle reads it as false, the default, and drops the attribute.
  for (const value of ['1', '0', 'TRUE', 'maybe', ' true', '']) {
    test(`wellness=${JSON.stringify(value)} fails`, async () => {
      await assertOneProblem(
        roundtripSynthea,
        withWellness(` wellness="${value}"`),
        'read',
        new RegExp(`synthea:EncounterContext\\): synthea:wellness ${JSON.stringify(value)} is read as false`)
      );
    });
  }

  test('wellness="false" passes, although moddle does not write the default back', async () => {
    await assertNoProblem(roundtripSynthea, withWellness(' wellness="false"'));
  });

  test('no wellness attribute passes', async () => {
    await assertNoProblem(roundtripSynthea, withWellness(''));
  });

  test('another prefix for the extension namespace passes', async () => {
    const xml = validFixture.replace(/synthea:/g, 'ext:').replace('xmlns:synthea=', 'xmlns:ext=');
    assert.match(xml, /<ext:encounterContext /);
    await assertNoProblem(roundtripSynthea, xml);
  });

  test('a Boolean attribute on an extended BPMN element fails on "1"', async () => {
    await assertOneProblem(roundtripFx, diagram({ task: ' fx:urgent="1"' }), 'read', /^read: bpmn:Task#Task_1: fx:urgent "1" is read as false/);
  });

  test('a Boolean child element fails on "yes"', async () => {
    await assertOneProblem(
      roundtripFx,
      diagram({ ext: '<fx:annotation><fx:done>yes</fx:done></fx:annotation>' }),
      'read',
      /fx:done "yes" is read as false/
    );
  });

  test('a Boolean body fails on "0"', async () => {
    await assertOneProblem(
      roundtripFx,
      diagram({ ext: '<fx:annotation><fx:flag>0</fx:flag></fx:annotation>' }),
      'read',
      /\(fx:Flag\): fx:value "0" is read as false/
    );
  });
});

describe('Integer and Real: values that change are flagged', () => {
  const lossy = [
    ['Integer "high" (NaN)', ' fx:priority="high"', /fx:priority "high" is not an integer: it is read as NaN/],
    ['Integer "" (NaN)', ' fx:priority=""', /fx:priority "" is not an integer/],
    ['Integer "3.7" (3)', ' fx:priority="3.7"', /fx:priority "3.7" is read as 3 and written back as "3"/],
    ['Integer "1e3" (1)', ' fx:priority="1e3"', /fx:priority "1e3" is read as 1 /],
    ['Integer beyond 2^53', ' fx:priority="9007199254740993"', /is read as 9007199254740992/],
    ['Real "INF" (NaN)', ' fx:weight="INF"', /fx:weight "INF" is not a number: it is read as NaN/],
    ['Real "1.5abc" (1.5)', ' fx:weight="1.5abc"', /fx:weight "1.5abc" is read as 1.5/],
    ['Real "1e400" (Infinity)', ' fx:weight="1e400"', /fx:weight "1e400" is read as Infinity/]
  ];
  for (const [name, task, pattern] of lossy) {
    test(`${name} fails`, async () => {
      await assertOneProblem(roundtripFx, diagram({ task }), 'read', pattern);
    });
  }

  test('an Integer child element that becomes NaN fails', async () => {
    await assertOneProblem(
      roundtripFx,
      diagram({ ext: '<fx:annotation><fx:count>1</fx:count><fx:count>x</fx:count></fx:annotation>' }),
      'read',
      /fx:count "x" is not an integer/
    );
  });

  for (const task of [' fx:priority="007"', ' fx:priority="+3"', ' fx:priority="-0"', ' fx:weight="1.50"', ' fx:weight="1e3"', ' fx:weight="NaN"']) {
    test(`${task.trim()} passes (the same number)`, async () => {
      await assertNoProblem(roundtripFx, diagram({ task }));
    });
  }
});

describe('child elements', () => {
  test('a single-valued child element that occurs twice fails (moddle keeps the last)', async () => {
    await assertOneProblem(
      roundtripFx,
      diagram({ ext: '<fx:annotation><fx:label>first</fx:label><fx:label>second</fx:label></fx:annotation>' }),
      'read',
      /fx:label holds one value, but the element has 2 of them; bpmn-moddle keeps only the last/
    );
  });

  test('a single-valued reference that occurs twice fails', async () => {
    await assertOneProblem(
      roundtripFx,
      diagram({
        ext: '<fx:annotation><fx:tag id="Tag_1"/><fx:tag id="Tag_2"/><fx:related>Tag_1</fx:related><fx:related>Tag_2</fx:related></fx:annotation>'
      }),
      'read',
      /fx:related holds one value/
    );
  });

  test('repeatable children, references and every value type pass', async () => {
    await assertNoProblem(
      roundtripFx,
      diagram({
        task: ' fx:priority="3" fx:weight="0.5" fx:urgent="true"',
        ext:
          '<fx:annotation><fx:label>a &amp; b</fx:label><fx:done>false</fx:done><fx:count>1</fx:count><fx:count>2</fx:count>' +
          '<fx:flag>true</fx:flag><fx:tag id="Tag_1" name="x"/><fx:tag id="Tag_2"/><fx:related>Tag_2</fx:related></fx:annotation>' +
          '<other:thing xmlns:other="http://example.com/other" a="1">text</other:thing>'
      })
    );
  });

  test('an unknown extension element fails on import', async () => {
    await assertOneProblem(roundtripFx, diagram({ ext: '<fx:bogus/>' }), 'import', /^import: unparsable content <fx:bogus\/> detected/);
  });
});

describe('export and re-import', () => {
  // bpmn-moddle 10 writes a namespaced attribute of a foreign element without
  // its prefix (<other:thing other:a="1"> comes back as <other:thing a="1">),
  // with no warning. Only comparing the re-imported model catches that.
  test('a foreign attribute that bpmn-moddle rewrites on export fails as "changed"', async (t) => {
    const xml = diagram({ ext: '<other:thing other:a="1"/>', ns: ' xmlns:other="http://example.com/other"' });
    const moddle = new BpmnModdle({ fx });
    const { xml: exported } = await moddle.toXML((await moddle.fromXML(xml)).rootElement);
    if (exported.includes(' other:a="1"')) {
      t.skip('this bpmn-moddle version writes the attribute back unchanged; pick another rewrite to test with');
      return;
    }
    const problems = await roundtripFx(xml);
    assert.ok(
      problems.some((p) => /^changed: .*\(other:thing\): attribute other:a "1" became \(unset\)$/.test(p)),
      problems.join('\n') || '(none)'
    );
  });
});

describe('compareModels: the model after toXML/fromXML must equal the first parse', () => {
  const moddle = new BpmnModdle({ fx });
  const parse = async (parts) => (await moddle.fromXML(diagram(parts))).rootElement;
  const base = {
    task: ' fx:priority="3" fx:urgent="true"',
    ext:
      '<fx:annotation><fx:label>a</fx:label><fx:count>1</fx:count><fx:flag>true</fx:flag>' +
      '<fx:tag id="Tag_1"/><fx:tag id="Tag_2"/><fx:related>Tag_1</fx:related></fx:annotation>' +
      '<other:thing xmlns:other="http://example.com/other" a="1"><other:child>t</other:child></other:thing>'
  };
  const change = (from, to) => ({ ...base, task: base.task.replace(from, to), ext: base.ext.replace(from, to) });

  test('the same diagram compares equal', async () => {
    assert.deepEqual(compareModels(await parse(base), await parse(base)), []);
  });

  test('a value equal to the default compares equal to an unset one', async () => {
    const a = await parse({ ...base, task: ' fx:urgent="false"' });
    const b = await parse({ ...base, task: '' });
    assert.deepEqual(compareModels(a, b), []);
  });

  const differences = [
    ['an extension attribute', change('fx:priority="3"', 'fx:priority="4"'), /^bpmn:Task#Task_1: fx:priority 3 became 4$/],
    ['a dropped attribute', change(' fx:urgent="true"', ''), /fx:urgent true became false/],
    ['a child value', change('<fx:label>a<', '<fx:label>b<'), /\(fx:Annotation\): fx:label "a" became "b"/],
    ['a body', change('<fx:flag>true<', '<fx:flag>false<'), /\(fx:Flag\): fx:value true became false/],
    ['a lost child element', change('<fx:tag id="Tag_2"/>', ''), /fx:tag had 2 value\(s\), after the round-trip 1/],
    ['a reference', change('<fx:related>Tag_1<', '<fx:related>Tag_2<'), /fx:related referenced "Tag_1", after the round-trip "Tag_2"/],
    ['a foreign attribute', change(' a="1"', ' a="2"'), /\(other:thing\): attribute a "1" became "2"/],
    ['a foreign child', change('<other:child>t</other:child>', ''), /\(other:thing\): 1 child element\(s\) became 0/]
  ];
  for (const [name, parts, pattern] of differences) {
    test(`detects ${name}`, async () => {
      const problems = compareModels(await parse(base), await parse(parts));
      assert.equal(problems.length, 1, problems.join('\n') || '(none)');
      assert.match(problems[0], pattern);
    });
  }
});

describe('namespaces and positive fixtures', () => {
  const SYNTHEA_NS = `xmlns:synthea="${descriptor.uri}"`;
  const positive = (roundtrip) => (xml) => roundtrip(xml, { positive: true });

  test('the valid fixture holds synthea data', async () => {
    const { problems, typed } = await roundtripSynthea.check(validFixture, { positive: true });
    assert.deepEqual(problems, []);
    assert.deepEqual([...typed], [descriptor.prefix]);
  });

  test('a positive fixture without extension data fails; a negative one may lack it', async () => {
    await assertOneProblem(positive(roundtripFx), diagram(), 'fixture', /^fixture: no fx data that bpmn-moddle reads/);
    await assertNoProblem(roundtripFx, diagram());
  });

  test('generic data of a namespace without a descriptor does not count as extension data', async () => {
    const xml = diagram({ ns: ' xmlns:foo="http://example.com/foo"', ext: '<foo:bar a="1" />' });
    await assertOneProblem(positive(roundtripFx), xml, 'fixture', /no fx data/);
  });

  test('an attribute of an "extends" type counts as extension data', async () => {
    const { problems, typed } = await roundtripFx.check(diagram({ task: ' fx:priority="3"' }), { positive: true });
    assert.deepEqual(problems, []);
    assert.deepEqual([...typed], ['fx']);
  });

  test('binding the registered prefix to another URI fails before bpmn-moddle reads the diagram', async () => {
    const xml = edit(validFixture, SYNTHEA_NS, 'xmlns:synthea="https://forschungsgruppe-digital-health.github.io/schema/synthea/1.1"');
    await assertOneProblem(
      roundtripSynthea,
      xml,
      'namespace',
      /^namespace: line 2: xmlns:synthea=".*\/1\.1" binds the registered prefix synthea to another namespace/
    );
  });

  test('another format version of the namespace fails only in a positive fixture', async () => {
    const xml = noData.replace(SYNTHEA_NS, 'xmlns:synthea2="https://forschungsgruppe-digital-health.github.io/schema/synthea/2.0"')
      .replace('<bpmn:extensionElements>', '<bpmn:extensionElements><synthea2:encounterContext wellness="true" />');
    await assertNoProblem(roundtripSynthea, xml);
    const problems = await positive(roundtripSynthea)(xml);
    assert.equal(problems.length, 2, problems.join('\n'));
    assert.match(problems[0], /^namespace: line 2: xmlns:synthea2=".*\/2\.0" is another format version of the synthea namespace/);
    assert.match(problems[1], /^fixture: no synthea data/);
  });

  test('every descriptor given is checked', async () => {
    const both = createRoundtrip([descriptor, fx]);
    const xml = edit(validFixture, SYNTHEA_NS, `${SYNTHEA_NS} xmlns:fx="${fx.uri}"`).replace(
      '<bpmn:task id="Task_1"',
      '<bpmn:task id="Task_1" fx:urgent="1"'
    );
    await assertOneProblem(both, xml, 'read', /fx:urgent "1" is read as false/);
    const { problems, typed } = await both.check(xml.replace('fx:urgent="1"', 'fx:urgent="true"'), { positive: true });
    assert.deepEqual(problems, []);
    assert.deepEqual([...typed].sort(), [descriptor.prefix, 'fx'].sort());
  });

  test('an extra descriptor is registered, but its data is not checked', async () => {
    const withExtra = createRoundtrip(descriptor, { extra: [fx] });
    const xml = edit(validFixture, SYNTHEA_NS, `${SYNTHEA_NS} xmlns:fx="${fx.uri}"`).replace(
      '<bpmn:task id="Task_1"',
      '<bpmn:task id="Task_1" fx:urgent="1"'
    );
    const { problems, typed } = await withExtra.check(xml, { positive: true });
    assert.deepEqual(problems, []);
    assert.deepEqual([...typed], ['synthea']);
  });
});

// The valid fixture with `from` replaced by `to` (every occurrence).
function edit(xml, from, to) {
  assert.ok(xml.includes(from), `the fixture no longer contains ${from}`);
  return xml.split(from).join(to);
}

describe('lossyRead', () => {
  test('ignores String and non-string raw values', () => {
    assert.equal(lossyRead('String', 'x', 'x'), null);
    assert.equal(lossyRead('Boolean', undefined, false), null);
  });
});

describe('CLI', () => {
  let scratch;
  before(() => {
    scratch = mkdtempSync(join(tmpdir(), 'moddle-roundtrip-cli-'));
  });
  after(() => {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  // Run the CLI, with `args`, in a directory whose examples/valid/ holds the
  // given diagrams, whose examples/lung-cancer/ holds the `pathway` and whose
  // diagrams/ holds the `others`.
  function run(name, diagrams, { args = [], others = {}, pathway = {} } = {}) {
    const dir = join(scratch, name);
    mkdirSync(join(dir, 'examples', 'valid'), { recursive: true });
    for (const [file, xml] of Object.entries(diagrams)) writeFileSync(join(dir, 'examples', 'valid', file), xml);
    mkdirSync(join(dir, 'examples', 'lung-cancer'));
    for (const [file, xml] of Object.entries(pathway)) writeFileSync(join(dir, 'examples', 'lung-cancer', file), xml);
    mkdirSync(join(dir, 'diagrams'));
    for (const [file, xml] of Object.entries(others)) writeFileSync(join(dir, 'diagrams', file), xml);
    const r = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
    if (r.error) throw r.error;
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  }

  test('exits 0 and prints OK when every diagram round-trips', () => {
    const r = run('ok', { 'a.bpmn': validFixture });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^OK {3}examples\/valid\/a\.bpmn$/m);
  });

  test('exits 1 and names the lossy value', () => {
    const r = run('lossy', { 'a.bpmn': validFixture, 'b.bpmn': withWellness(' wellness="1"') });
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stdout, /^OK {3}examples\/valid\/a\.bpmn$/m);
    assert.match(r.stderr, /^FAIL examples\/valid\/b\.bpmn$/m);
    assert.match(r.stderr, /^ {5}- read: .*synthea:wellness "1" is read as false/m);
  });

  test('exits 1 on a file that is not well-formed XML', () => {
    const r = run('broken', { 'a.bpmn': '<bpmn:definitions' });
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stderr, /^FAIL examples\/valid\/a\.bpmn$/m);
  });

  test('exits 1 when there is no diagram', () => {
    const r = run('empty', {});
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stderr, /No example diagrams found/);
  });

  test('finds diagrams in any letter case and in subdirectories', () => {
    const r = run('case', { 'A.BPMN': validFixture });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^OK {3}examples\/valid\/A\.BPMN$/m);
  });

  test('with paths, checks only the diagrams named and skips the descriptor coverage check', () => {
    const r = run('paths', { 'a.bpmn': withWellness(' wellness="1"') }, {
      args: ['diagrams/plain.bpmn'],
      others: { 'plain.bpmn': noData }
    });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^OK {3}diagrams\/plain\.bpmn$/m);
    assert.doesNotMatch(`${r.stdout}${r.stderr}`, /examples\/valid\/a\.bpmn|no positive fixture/);
    assert.match(r.stdout, /^note: 1 diagram\(s\) from the paths given/m);
  });

  test('with paths, a file under examples/valid/ is still a positive fixture, however it is spelled', () => {
    const r = run('paths-positive', { 'a.bpmn': noData }, { args: ['./examples/valid/a.bpmn'] });
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stderr, /^FAIL \.\/examples\/valid\/a\.bpmn\n {5}- fixture: no synthea data/m);
    assert.doesNotMatch(r.stderr, /FAIL .*: no positive fixture/);
  });

  test('the pathway in examples/lung-cancer/ is a positive fixture too', () => {
    const r = run('paths-pathway', {}, { args: ['examples/lung-cancer'], pathway: { 'a.bpmn': noData } });
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stderr, /^FAIL examples\/lung-cancer\/a\.bpmn\n {5}- fixture: no synthea data/m);
  });

  test('with paths, a lossy value fails as in the gate', () => {
    const r = run('paths-lossy', {}, { args: ['diagrams'], others: { 'b.bpmn': withWellness(' wellness="1"') } });
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stderr, /^FAIL diagrams\/b\.bpmn\n {5}- read: .*synthea:wellness "1" is read as false/m);
  });

  test('exits 1 when a path does not exist', () => {
    const r = run('paths-missing', { 'a.bpmn': validFixture }, { args: ['diagrams/typo.bpmn'] });
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stderr, /^diagrams\/typo\.bpmn does not exist\.$/m);
    assert.equal(r.stdout, '');
  });

  test('exits 1 when no positive fixture holds extension data', () => {
    const r = run('no-data', { 'a.bpmn': noData });
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stderr, /^FAIL examples\/valid\/a\.bpmn\n {5}- fixture: no synthea data/m);
    assert.match(r.stderr, new RegExp(`^FAIL ${descriptorPath.replace(/[.]/g, '\\.')}: no positive fixture`, 'm'));
  });
});
