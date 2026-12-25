// The element a message of the converter belongs to. The checks after the conversion work on states,
// and the states and flows of a module can have other names and ids than the diagram: an element
// without a name, a name that is there twice, the branches of an inclusive gateway, a flow around a
// documentation-only element, the Encounter of a group. Every message still says which element of the
// diagram it is about (`elementId`), and the lint, the canvas and the panel put it there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { convert } from '../src/converter/convert.mjs';
import { fromConverterItems } from '../src/SyntheaDiagnostics.js';
import { lintReports } from './lint-helper.mjs';
import { wrap, start, end, task, flow, gateway, stateType, prob, cond } from './helpers.mjs';

const root = resolve(import.meta.dirname, '../..');
const procedure = (id, name) => task(id, name, stateType('Procedure'));
const simple = (id, name = id) => task(id, name, stateType('Simple'));
// a condition without its operator, value and unit
const gap = cond('<synthea:condition conditionType="Age" quantity="3"/>');
const inclusive = (id, name = '') => `<bpmn2:inclusiveGateway id="${id}" name="${name}"/>`;
const link = (id, type) => `<bpmn2:${type} id="${id}" name="${id}"><bpmn2:linkEventDefinition name="on"/></bpmn2:${type}>`;
const member = (id) => task(id, id, `${stateType('SetAttribute')}<synthea:setAttributeConfig attribute="x" value="1"/><synthea:encounterContext requiresEncounterContext="true" encounterId="visit"/>`);

/** @type {Record<string, {body: string, code: string, on: string[]}>} */
const CASES = {
  'an element without a name': {
    body: start() + procedure('Task_1', '') + end() + flow('f1', 'S', 'Task_1') + flow('f2', 'Task_1', 'E'),
    code: 'REQUIRED_FIELD_MISSING', on: ['Task_1']
  },
  'two elements with the same name': {
    body: start() + procedure('Task_1', 'X-ray') + procedure('Task_2', 'X-ray') + end() +
      flow('f1', 'S', 'Task_1') + flow('f2', 'Task_1', 'Task_2') + flow('f3', 'Task_2', 'E'),
    code: 'REQUIRED_FIELD_MISSING', on: ['Task_1', 'Task_2']
  },
  'a name that is the id of another element': {
    body: start() + procedure('Task_1', 'Task_2') + simple('Task_2', 'Something else') + end() +
      flow('f1', 'S', 'Task_1') + flow('f2', 'Task_1', 'Task_2') + flow('f3', 'Task_2', 'E'),
    code: 'REQUIRED_FIELD_MISSING', on: ['Task_1']
  },
  'a name with spaces around it': {
    body: start() + procedure('Task_1', ' X-ray ') + end() + flow('f1', 'S', 'Task_1') + flow('f2', 'Task_1', 'E'),
    code: 'REQUIRED_FIELD_MISSING', on: ['Task_1']
  },
  'an element without a name in a sub-process': {
    body: start() + `<bpmn2:subProcess id="Sub_1" name="Check">${start('S2')}${procedure('Task_1', '')}${end('E2')}${flow('g1', 'S2', 'Task_1')}${flow('g2', 'Task_1', 'E2')}</bpmn2:subProcess>` + end() +
      flow('f1', 'S', 'Sub_1') + flow('f2', 'Sub_1', 'E'),
    code: 'REQUIRED_FIELD_MISSING', on: ['Task_1']
  },
  'a start event, whose state is always called Initial': {
    body: '<bpmn2:startEvent id="S" name="Birth"/>' + simple('A') + simple('B') + end() +
      flow('f1', 'S', 'A', prob(0.5)) + flow('f2', 'S', 'B', prob(0.4)) + flow('f3', 'A', 'E') + flow('f4', 'B', 'E'),
    code: 'DISTRIBUTION_SUM', on: ['S']
  },
  'the conditions on the branches of an inclusive gateway': {
    body: start() + inclusive('Split') + simple('A') + simple('B') + inclusive('Join') + end() +
      flow('f1', 'S', 'Split') + flow('fa', 'Split', 'A', gap) + flow('fb', 'Split', 'B', gap) +
      flow('f2', 'A', 'Join') + flow('f3', 'B', 'Join') + flow('f4', 'Join', 'E'),
    code: 'CONDITION_INVALID', on: ['fa', 'fb']
  },
  'the deciding states of an inclusive gateway': {
    body: start() + end() + flow('f0', 'S', 'E') + simple('Island') + inclusive('Split', 'Which ones') + simple('A') + simple('B') + inclusive('Join') +
      flow('f1', 'Island', 'Split') + flow('fa', 'Split', 'A', prob(0.5)) + flow('fb', 'Split', 'B', prob(0.5)) +
      flow('f2', 'A', 'Join') + flow('f3', 'B', 'Join') + flow('f4', 'Join', 'E'),
    code: 'STATE_UNREACHABLE', on: ['A', 'B', 'Island', 'Split', 'Split']
  },
  'a condition on the flow before a documentation-only element': {
    body: start() + gateway('G', 'Old enough', 'fd') + task('Doc', 'Read this', '<synthea:documentationOnly/>') + simple('A') + end() +
      flow('f1', 'S', 'G') + flow('before', 'G', 'Doc', gap) + flow('after', 'Doc', 'A') + flow('fd', 'G', 'E') + flow('f2', 'A', 'E'),
    code: 'CONDITION_INVALID', on: ['before']
  },
  'a condition on the flow after a documentation-only element': {
    body: start() + gateway('G', 'Old enough', 'fd') + task('Doc', 'Read this', '<synthea:documentationOnly/>') + simple('A') + end() +
      flow('f1', 'S', 'G') + flow('before', 'G', 'Doc') + flow('after', 'Doc', 'A', gap) + flow('fd', 'G', 'E') + flow('f2', 'A', 'E'),
    code: 'CONDITION_INVALID', on: ['after']
  },
  'a condition on the flow after a link event': {
    body: start() + gateway('G', 'Old enough', 'fd') + link('Throw', 'intermediateThrowEvent') + link('Catch', 'intermediateCatchEvent') + simple('A') + end() +
      flow('f1', 'S', 'G') + flow('before', 'G', 'Throw') + flow('after', 'Catch', 'A', gap) + flow('fd', 'G', 'E') + flow('f2', 'A', 'E'),
    code: 'CONDITION_INVALID', on: ['after']
  },
  'the Encounter made for a group of elements: the first of them': {
    body: start() + member('A') + member('B') + end() + flow('f1', 'S', 'A') + flow('f2', 'A', 'B') + flow('f3', 'B', 'E'),
    code: 'REQUIRED_FIELD_MISSING', on: ['A']
  }
};

const idsIn = (xml) => new Set([...xml.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));

for (const [name, { body, code, on }] of Object.entries(CASES)) {
  test(`a message is about the element it was made from: ${name}`, async () => {
    const { diagnostics } = await convert([{ path: 'case.bpmn', xml: wrap(body) }], { strict: true });
    const items = diagnostics.items.filter((i) => i.code === code);
    assert.deepEqual(items.map((i) => i.elementId ?? i.element).sort(), on, 'the converter');

    const lint = (await lintReports(wrap(body))).filter((r) => r.message.startsWith(`[${code}]`));
    assert.deepEqual(lint.map((r) => r.id).sort(), on, 'the lint');

    const ids = idsIn(body);
    const panel = fromConverterItems(items, (ref) => (ids.has(ref) ? ref : undefined));
    assert.deepEqual([...panel].flatMap(([id, messages]) => messages.map(() => id)).sort(), on, 'the properties panel');
  });
}

test('in the examples, every message that names an element names one of the diagram', async () => {
  const files = readdirSync(join(root, 'examples'), { recursive: true }).filter((f) => f.endsWith('.bpmn') && !f.includes('node_modules'));
  let named = 0;
  for (const file of files) {
    const xml = readFileSync(join(root, 'examples', file), 'utf8');
    const ids = idsIn(xml);
    const { diagnostics } = await convert([{ path: file, xml }]);
    for (const item of diagnostics.items.filter((i) => i.element)) {
      named += 1;
      assert.ok(ids.has(item.elementId ?? item.element), `${file}: ${item.code} on ${item.element} (${item.elementId})`);
    }
  }
  assert.ok(named, 'the examples must give messages, or this tests nothing');
});
