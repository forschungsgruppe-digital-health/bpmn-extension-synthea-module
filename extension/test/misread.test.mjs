// bpmn-moddle turns the text of a boolean or number into a value and says nothing when it does not
// understand the text: negate="1" becomes false, probability="0,3" becomes 0. The converter has to
// report such an attribute as an error instead of writing a value the diagram does not contain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseBpmn } from '../src/converter/parse.mjs';
import { convert } from '../src/converter/convert.mjs';
import { run, start, end, task, flow, gateway, stateType, cond, setAttr, wrap } from './helpers.mjs';

const misread = async (body, options) => (await run(body, options)).diagnostics.items.filter((i) => i.code === 'VALUE_MISREAD');

// A gateway whose first branch carries `inner`, and a task whose extension elements hold `extra`.
const branches = (inner, extra = '') =>
  start() + gateway('G', 'Split', 'f3') + task('A', 'A', stateType('Simple') + extra) + task('B', 'B', stateType('Simple')) + end() +
  flow('f1', 'S', 'G') + flow('f2', 'G', 'A', inner) + flow('f3', 'G', 'B') + flow('f4', 'A', 'E') + flow('f5', 'B', 'E');
const condition = (attributes) => branches(cond(`<synthea:condition conditionType="Age" operator="&gt;=" unit="years" ${attributes}/>`));

test('a boolean other than "true" and "false" is an error, and the module is not written', async () => {
  for (const text of ['1', '0', 'TRUE', 'yes', ' true', '']) {
    const { module, diagnostics } = await run(condition(`quantity="18" negate="${text}"`));
    assert.equal(module.ok, false, text);
    const [item, ...rest] = diagnostics.items.filter((i) => i.code === 'VALUE_MISREAD');
    assert.deepEqual(rest, []);
    assert.equal(item.level, 'error');
    assert.equal(item.element, 'f2');
    assert.equal(item.message, `negate="${text}" in synthea:Condition is read as false. Write "true" or "false".`);
  }
});

test('a number that is read as another one, or as none, is an error', async () => {
  const cases = {
    '0,3': /^quantity="0,3" in synthea:Condition is read as 0\. Write a number, with a point/,
    '18 years': /is read as 18\./,
    '0x10': /is read as 0\./,
    many: /is not a number\./,
    '': /is not a number\./,
    INF: /is not a number\./,
    '1e400': /is not a number\./
  };
  for (const [text, message] of Object.entries(cases)) {
    const items = await misread(condition(`quantity="${text}"`));
    assert.equal(items.length, 1, text);
    assert.match(items[0].message, message);
  }
  const whole = await misread(branches(cond('<synthea:condition conditionType="Date" operator="&gt;" year="2020.5"/>')));
  assert.match(whole[0].message, /^year="2020\.5" in synthea:Condition is read as 2020\. Write a whole number\.$/);
});

test('text that says the same value is no error', async () => {
  for (const attributes of ['quantity="18" negate="true"', 'quantity="18.0" negate="false"', 'quantity="018"', 'quantity=" 18 "', 'quantity="1.8e1"', 'quantity="+18"']) {
    const { module, diagnostics } = await run(condition(attributes));
    assert.deepEqual(diagnostics.format().filter((line) => line.startsWith('ERROR')), [], attributes);
    assert.equal(module.ok, true, attributes);
  }
});

test('a number the model holds as text is not affected', async () => {
  assert.deepEqual(await misread(start() + task('A', 'A', setAttr('group', '0,3')) + end() + flow('f1', 'S', 'A') + flow('f2', 'A', 'E')), []);
});

test('nested conditions and several elements are matched one to one', async () => {
  const nested = cond(
    '<synthea:condition conditionType="And"><synthea:condition conditionType="Age" operator="&gt;=" quantity="1" unit="years"/>' +
      '<synthea:conditions conditionType="Age" operator="&lt;" quantity="4,5" unit="years"/></synthea:condition>'
  );
  const items = await misread(branches(nested, '<synthea:encounterContext encounterId="V" encounterClass="ambulatory" wellness="no"/>'));
  assert.deepEqual(items.map(({ element, message }) => [element, message.split(' ')[0]]), [['A', 'wellness="no"'], ['f2', 'quantity="4,5"']]);
  assert.equal(items[0].label, 'A');
});

test('the error belongs to the module that holds the element', async () => {
  const inner = start('Si') + task('Ti', 'Visit', stateType('Encounter') + '<synthea:encounterContext wellness="1"/>') + end('Ei') + flow('i1', 'Si', 'Ti') + flow('i2', 'Ti', 'Ei');
  const body = start() + `<bpmn2:subProcess id="Sub" name="Work-up">${inner}</bpmn2:subProcess>` + end() + flow('f1', 'S', 'Sub') + flow('f2', 'Sub', 'E');
  const items = await misread(body);
  assert.deepEqual(items.map((i) => [i.module, i.element]), [['test_work_up', 'Ti']]);
});

test('one file with an error does not affect the others', async () => {
  const bad = wrap(condition('quantity="0,3"'));
  const good = wrap(condition('quantity="3"'), 'Other');
  const { modules } = await convert([{ path: 'bad.bpmn', xml: bad }, { path: 'good.bpmn', xml: good }]);
  assert.deepEqual(modules.map((m) => [m.fileBase, m.ok]), [['bad', false], ['good', true]]);
});

test('the example pathway holds no such value', async () => {
  const dir = new URL('../../examples/lung-cancer/bpmn/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.bpmn'))) {
    assert.deepEqual((await parseBpmn(readFileSync(new URL(file, dir), 'utf8'))).misread, [], file);
  }
});
