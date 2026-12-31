// What docs/quickstart.md tells a newcomer about the example "Anemia" in examples/lung-cancer/: which
// files convert together (step 1), which change makes the live check report an error (step 3) and
// which messages the conversion shows. A change of the example that the page no longer fits fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { convert } from '../src/converter/convert.mjs';
import { lintReports } from './lint-helper.mjs';

const file = (path) => ({ path, xml: readFileSync(path, 'utf8') });
const ANEMIA = 'examples/lung-cancer/bpmn/anemia-submodule.bpmn';
const TABLES = ['severe-anemia-probability', 'transfusion-needed'].map((name) => `examples/lung-cancer/dmn/${name}.dmn`);
const codes = (result, level) => result.diagnostics.items.filter((m) => m.level === level).map((m) => m.code).sort();

test('step 1: the anemia diagram converts with its two decision tables, and not without them', async () => {
  const alone = await convert([file(ANEMIA)]);
  assert.deepEqual(codes(alone, 'error'), ['DMN_DECISION_NOT_FOUND', 'DMN_DECISION_NOT_FOUND']);

  const together = await convert([file(ANEMIA), ...TABLES.map(file)]);
  assert.deepEqual(codes(together, 'error'), []);
  // Step 3 explains these two.
  assert.deepEqual(codes(together, 'warning'), ['INITIAL_WITHOUT_WAIT']);
  assert.deepEqual(codes(together, 'note'), ['DISTRIBUTION_REMAINDER']);
});

test('step 3: with all files of the pathway open, the anemia module has its note and no warning', async () => {
  const all = ['bpmn', 'dmn'].flatMap((dir) => readdirSync(`examples/lung-cancer/${dir}`).map((name) => `examples/lung-cancer/${dir}/${name}`));
  assert.equal(all.length, 7, 'four diagrams and three decision tables');
  const result = await convert(all.map(file));
  const anemia = result.diagnostics.items.filter((m) => m.module === 'anemia_submodule');
  assert.deepEqual(anemia.map((m) => [m.level, m.code]), [['note', 'DISTRIBUTION_REMAINDER']]);
});

test('step 3: 0.5 on the 10 % flow of "Additional B12 needed?" is an error of the live check', async () => {
  const xml = readFileSync(ANEMIA, 'utf8');
  assert.deepEqual(await lintReports(xml), [], 'the example as it is has no issue');

  // The flow the page names, changed in memory only.
  const gateway = /<bpmn2:exclusiveGateway id="(\w+)" name="Additional B12 needed\?"/.exec(xml)?.[1];
  assert.ok(gateway, 'the example has a gateway "Additional B12 needed?"');
  const flows = [...xml.matchAll(new RegExp(`<bpmn2:sequenceFlow id="\\w+" name="([^"]*)" sourceRef="${gateway}"[^>]*>[\\s\\S]*?</bpmn2:sequenceFlow>`, 'g'))];
  assert.deepEqual(flows.map((f) => f[1]), ['10%', '90%']);
  const flow = flows[0][0];
  assert.ok(flow.includes('probability="0.1"'), 'the 10 % flow has the probability 0.1');
  const changed = xml.replace(flow, flow.replace('probability="0.1"', 'probability="0.5"'));

  const reports = await lintReports(changed);
  const errors = reports.filter((r) => r.category === 'error');
  assert.deepEqual(errors.map((r) => [r.rule, r.id]), [['synthea/probability-sum-valid', gateway]]);
  assert.match(errors[0].message, /1\.4/);
  assert.equal(reports.filter((r) => r.category === 'warn').length, 1, 'the page says "1 Errors, 1 Warnings"');
});
