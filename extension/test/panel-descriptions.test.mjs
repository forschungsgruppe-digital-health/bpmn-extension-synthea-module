// Every field description of the properties panel belongs to a label that exists, so a renamed
// label cannot leave a description behind that never shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DESCRIPTIONS } from '../src/descriptions.js';
import { end, flow, panelSource, run, start, stateType, task } from './helpers.mjs';

const provider = panelSource();

test('every description key is the label of a field in the panel', () => {
  for (const label of Object.keys(DESCRIPTIONS)) {
    assert.ok(provider.includes(`'${label}'`), `no field has the label '${label}'`);
  }
});

test('descriptions are short plain sentences', () => {
  for (const [label, text] of Object.entries(DESCRIPTIONS)) {
    assert.ok(text.length > 20 && text.length <= 320, `description of '${label}' has ${text.length} characters`);
    assert.ok(/[.)]$/.test(text), `description of '${label}' does not end with a full stop`);
  }
});

test('"Encounter context" is described as the converter reads it: the encounter ID decides, the tick asks for one', async () => {
  const visit = async (tick, id) => {
    const inner = `${stateType('SetAttribute')}<synthea:setAttributeConfig attribute="x" value="1"/>` +
      `<synthea:encounterContext${tick ? ' requiresEncounterContext="true"' : ''}${id ? ` encounterId="${id}"` : ''} encounterClass="ambulatory"/>`;
    const { module, codes } = await run(start() + task('A', 'A', inner) + end() + flow('f1', 'S', 'A') + flow('f2', 'A', 'E'));
    return { encounters: Object.values(module.json.states).filter((s) => s.type === 'Encounter').length, idMissing: codes.includes('ENCOUNTER_ID_MISSING') };
  };
  assert.deepEqual(await visit(true, 'v'), { encounters: 1, idMissing: false });
  assert.deepEqual(await visit(false, 'v'), { encounters: 1, idMissing: false }, 'the other fields count without the tick');
  assert.deepEqual(await visit(true, ''), { encounters: 0, idMissing: true });
  assert.deepEqual(await visit(false, ''), { encounters: 0, idMissing: false });

  const text = DESCRIPTIONS['Encounter context'];
  assert.match(text, /without an encounter ID is an error/);
  assert.match(text, /count with or without the tick/);
});

// What the panel shows for an empty list is checked in the modeler (modeler/empty-choice.test.mjs).
test('no text calls the state type or a condition type optional where the converter requires it', () => {
  assert.doesNotMatch(provider, /'[^'\n]*inferred[^'\n]*'/i, 'a choice of the panel');
  assert.doesNotMatch(DESCRIPTIONS['State Type'], /leave it empty|inferred/i);
  assert.match(DESCRIPTIONS['State Type'], /need one/);
});
