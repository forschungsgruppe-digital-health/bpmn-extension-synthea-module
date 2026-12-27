// An emptied section in a real modeler (extension/src/properties-panel/extension-elements.js,
// `updateExtension`): the `synthea:` element goes with its last value, in the undo step of the field,
// and the file is what it was before. Also what has to stay although it is empty.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';

let modeler;
afterEach(() => modeler.destroy());

const xml = async () => (await modeler.modeler.saveXML({ format: true })).xml;
const values = (id) => modeler.element(id).businessObject.get('extensionElements')?.get('values').map((v) => v.$type);
const steps = () => modeler.get('commandStack')._stackIdx;

/**
 * Starts the modeler with the diagram of the tests.
 *
 * @param {Record<string, string>} [extensions] - `bpmn:extensionElements` content by the start of the tag of an element.
 */
async function start(extensions = {}) {
  let diagram = DIAGRAM;
  for (const [tag, content] of Object.entries(extensions)) {
    assert.ok(diagram.includes(`${tag} />`), tag);
    diagram = diagram.replace(`${tag} />`, `${tag}><bpmn:extensionElements>${content}</bpmn:extensionElements></${tag.match(/^<(\S+)/)[1]}>`);
  }
  modeler = await startModeler(diagram);
}

const TASK = '<bpmn:task id="Task" name="Task"';
const FLOW = '<bpmn:sequenceFlow id="Flow" sourceRef="Start" targetRef="Task"';

const tick = async (entryId) => {
  const box = await waitFor(() => modeler.entry(entryId)?.querySelector('input[type="checkbox"]'), { message: `the box ${entryId}` });
  box.click();
  await new Promise((done) => { setTimeout(done, 0); });
};

// What a user enters and takes back, field by field. Each leaves the file as it was.
const TAKEN_BACK = {
  'a probability': async () => {
    await modeler.select('Flow');
    await modeler.type('synthea-probability-value', '0.5');
    return () => modeler.type('synthea-probability-value', '');
  },
  'a probability after the kind was changed there and back': async () => {
    await modeler.select('Flow');
    await modeler.choose('synthea-probability-kind', 'ATTRIBUTE');
    await modeler.type('synthea-probability-attribute', 'risk');
    await modeler.choose('synthea-probability-kind', 'FIXED');
    assert.equal(values('Flow'), undefined, 'the kind that applies anyway is no value');
    await modeler.type('synthea-probability-value', '0.5');
    return () => modeler.type('synthea-probability-value', '');
  },
  'a state type': async () => {
    await modeler.select('Task');
    await modeler.choose('synthea-state-type-value', 'Procedure');
    return () => modeler.choose('synthea-state-type-value', '');
  },
  'the state type Death of an end event': async () => {
    await modeler.select('End');
    await modeler.choose('synthea-state-type-value', 'Death');
    return () => modeler.choose('synthea-state-type-value', 'Terminal');
  },
  'a ticked box': async () => {
    await modeler.select('Task');
    await modeler.open('synthea-encounter-context');
    await tick('synthea-encounter-context-wellness');
    assert.deepEqual(values('Task'), ['synthea:EncounterContext']);
    return () => tick('synthea-encounter-context-wellness');
  },
  'documentation only': async () => {
    await modeler.select('Task');
    await modeler.open('synthea-documentation-only');
    await tick('synthea-documentation-only-switch');
    assert.deepEqual(values('Task'), ['synthea:DocumentationOnly']);
    await modeler.open('synthea-documentation-only');
    return () => tick('synthea-documentation-only-switch');
  },
  'the condition of a flow': async () => {
    await modeler.select('Flow');
    await modeler.open('synthea-condition');
    await modeler.choose('synthea-condition-type', 'Age');
    return () => modeler.choose('synthea-condition-type', '');
  },
  'the condition of a guard': async () => {
    await modeler.select('Gateway');
    await modeler.open('synthea-guard');
    await modeler.choose('synthea-guard-condition-type', 'Age');
    return () => modeler.choose('synthea-guard-condition-type', '');
  }
};

for (const [what, enter] of Object.entries(TAKEN_BACK)) {
  test(`${what}, entered and taken back: the file is what it was, and one undo brings the value back`, async () => {
    await start();
    const before = await xml();
    const takeBack = await enter();
    const entered = await xml();
    assert.notEqual(entered, before);

    const step = steps();
    await takeBack();
    assert.equal(await xml(), before);
    modeler.get('commandStack').undo();
    assert.equal(await xml(), entered);
    assert.equal(steps(), step, 'one undo step');
    modeler.get('commandStack').redo();
    assert.equal(await xml(), before);
  });
}

test('the field that was emptied keeps the focus, and typing goes on', async () => {
  await start();
  await modeler.select('Flow');
  await modeler.type('synthea-probability-value', '0.5');
  const field = modeler.entry('synthea-probability-value').querySelector('input');
  await modeler.type('synthea-probability-value', '');
  // the panel draws, and runs its effects, up to 35 ms later
  await new Promise((done) => { setTimeout(done, 50); });
  assert.ok(document.activeElement === field && modeler.entry('synthea-probability-value').contains(field));
  await modeler.type('synthea-probability-value', '0.7');
  assert.equal(modeler.extension('Flow', 'synthea:ProbabilityConfig').get('probability'), 0.7);
});

test('only the emptied element goes: other values and the elements of other extensions stay', async () => {
  await start({ [TASK]: '<synthea:stateTypeConfig stateType="Counter" /><synthea:counterConfig attribute="visits" /><other:note xmlns:other="https://example.invalid/other" text="keep" />' });
  await modeler.select('Task');
  await modeler.open('synthea-counter');
  await modeler.type('synthea-counter-attribute', '');
  assert.deepEqual(values('Task'), ['synthea:StateTypeConfig', 'other:note']);

  await modeler.choose('synthea-state-type-value', '');
  assert.deepEqual(values('Task'), ['other:note']);
  assert.match(await xml(), /<other:note [^>]*text="keep"/);
});

test('an element with an attribute the extension does not know is not empty', async () => {
  await start({ [FLOW]: '<synthea:probabilityConfig probability="0.5" xmlns:other="https://example.invalid/other" other:note="x" />' });
  await modeler.select('Flow');
  await modeler.type('synthea-probability-value', '');
  assert.match(await xml(), /<synthea:probabilityConfig [^>]*other:note="x"/);
});

test('one of several elements of the same type stays when it is emptied: the fields still show it, not the next one', async () => {
  await start({ [TASK]: '<synthea:stateTypeConfig stateType="CarePlanStart" /><synthea:carePlanActivity code="1" /><synthea:carePlanActivity code="2" codeDisplay="Second" />' });
  await modeler.select('Task');
  await modeler.open('synthea-careplan-activity');
  await modeler.type('synthea-activity-code', '');
  assert.deepEqual(values('Task'), ['synthea:StateTypeConfig', 'synthea:CarePlanActivity', 'synthea:CarePlanActivity']);
  assert.equal(modeler.entry('synthea-activity-display').querySelector('input').value, '');
});

test('a reference by attribute stays while its name is missing: the choice is that it is there', async () => {
  await start({ [TASK]: '<synthea:stateTypeConfig stateType="ConditionEnd" />' });
  await modeler.select('Task');
  await modeler.open('synthea-referenced-by-attribute');
  await modeler.choose('synthea-referenced-by-attribute-mode', 'ATTRIBUTE');
  await modeler.type('synthea-referenced-by-attribute-value', 'diagnosis');
  await modeler.type('synthea-referenced-by-attribute-value', '');
  assert.deepEqual(values('Task'), ['synthea:StateTypeConfig', 'synthea:ReferencedByAttributeConfig']);
  assert.ok(modeler.entry('synthea-referenced-by-attribute-value'), 'the field is still there to type in');

  await modeler.choose('synthea-referenced-by-attribute-mode', 'CODE');
  assert.deepEqual(values('Task'), ['synthea:StateTypeConfig']);
});

test('sub-conditions: an emptied one at the end goes, one before a filled one keeps its place', async () => {
  await start();
  const conditions = () => modeler.extension('Flow', 'synthea:ConditionConfig').get('condition').get('conditions').map((c) => c.get('conditionType'));
  const slot = (n) => `synthea-condition-nested-${n}`;
  await modeler.select('Flow');
  await modeler.open('synthea-condition');
  await modeler.choose('synthea-condition-type', 'And');
  for (const [n, type] of [[0, 'Age'], [1, 'Gender'], [2, 'Date']]) {
    await modeler.open(slot(n));
    await modeler.choose(`${slot(n)}-type`, type);
  }
  assert.deepEqual(conditions(), ['Age', 'Gender', 'Date']);

  await modeler.choose(`${slot(1)}-type`, '');
  assert.deepEqual(conditions(), ['Age', undefined, 'Date'], 'the third stays the third');
  await modeler.choose(`${slot(2)}-type`, '');
  assert.deepEqual(conditions(), ['Age'], 'no empty one is left at the end');
  await modeler.choose(`${slot(0)}-type`, '');
  assert.deepEqual(conditions(), []);
  assert.match(await xml(), /<synthea:condition conditionType="And" \/>/);
  await modeler.choose('synthea-condition-type', '');
  assert.equal(values('Flow'), undefined);
});

test('a condition without a type that still has a value stays', async () => {
  await start();
  await modeler.select('Flow');
  await modeler.open('synthea-condition');
  await modeler.choose('synthea-condition-type', 'Age');
  await modeler.type('synthea-condition-quantity', '65');
  await modeler.choose('synthea-condition-type', '');
  assert.match(await xml(), /<synthea:condition quantity="65" \/>/);
});
