// The lint configuration the package ships (@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint): it is current and it
// lints without the plugin being installed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { BpmnModdle } from 'bpmn-moddle';
import config from '../lint/lint-config.js';
import { outfile, packLintConfig } from '../../tools/pack-lint-config.mjs';

const require = createRequire(import.meta.url);
const { Linter } = require('bpmnlint');
const root = resolve(import.meta.dirname, '../..');
const descriptor = require('../model/synthea.json');

const lint = async (xml) => {
  const { rootElement } = await new BpmnModdle({ synthea: descriptor }).fromXML(xml);
  return new Linter(config).lint(rootElement);
};

test('extension/lint/lint-config.js is current (npm run lint:pack)', async () => {
  assert.ok(readFileSync(outfile, 'utf8') === (await packLintConfig()), 'stale: run npm run lint:pack');
});

test('the shipped configuration reports a problem of an invalid diagram', async () => {
  const xml = readFileSync(join(root, 'examples/lung-cancer/bpmn/anemia-submodule.bpmn'), 'utf8');
  assert.deepEqual(Object.keys(await lint(xml)).filter((rule) => /converter-errors/.test(rule)), []);

  const broken = xml.replace(/ code="271737000"/, '');
  assert.notEqual(broken, xml);
  const reports = Object.keys(await lint(broken));
  assert.ok(reports.some((rule) => /state-code-complete|converter-/.test(rule)), reports.join(', '));
});
