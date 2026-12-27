// The fields of the group "Synthea" in a real modeler (extension/src/properties-panel/):
// what typing stores in the diagram, what undo takes back, and what a number field does with text
// and with a number outside its limits (extension/src/fieldValidation.js).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';

let modeler;
beforeEach(async () => { modeler = await startModeler(DIAGRAM); });
afterEach(() => modeler.destroy());

const input = (entryId) => modeler.entry(entryId).querySelector('input');

/**
 * The message under a field and whether the panel shows it as an error or as a warning.
 *
 * @param {string} entryId
 * @returns {{ severity: string, text: string }|null}
 */
function message(entryId) {
  const entry = modeler.entry(entryId);
  for (const severity of ['error', 'warning']) {
    const found = entry.querySelector(`.bio-properties-panel-${severity}`);
    if (found) return { severity, text: found.textContent };
  }
  return null;
}

async function undoAll() {
  const commandStack = modeler.get('commandStack');
  while (commandStack.canUndo()) commandStack.undo();
}

test('typing into a field writes the synthea: element; undo removes it, redo brings it back', async () => {
  await modeler.select('Flow');
  assert.equal(modeler.element('Flow').businessObject.get('extensionElements'), undefined);

  await modeler.type('synthea-probability-value', '0.25');
  const config = modeler.extension('Flow', 'synthea:ProbabilityConfig');
  assert.equal(config.get('probability'), 0.25, 'stored as a number');
  assert.equal(config.$parent, modeler.element('Flow').businessObject.get('extensionElements'));
  assert.equal(message('synthea-probability-value'), null);
  assert.match((await modeler.modeler.saveXML()).xml, /<synthea:probabilityConfig probability="0.25" \/>/);

  const commandStack = modeler.get('commandStack');
  await undoAll();
  assert.equal(modeler.element('Flow').businessObject.get('extensionElements'), undefined);
  assert.doesNotMatch((await modeler.modeler.saveXML()).xml, /synthea:probabilityConfig/);
  await waitFor(() => input('synthea-probability-value').value === '', { message: 'the empty field' });

  while (commandStack.canRedo()) commandStack.redo();
  assert.equal(modeler.extension('Flow', 'synthea:ProbabilityConfig').get('probability'), 0.25);
  await waitFor(() => input('synthea-probability-value').value === '0.25', { message: 'the field with its value' });
});

test('a second value changes the same element, and an emptied field removes the attribute', async () => {
  // the kind keeps the element: what happens to one that holds nothing else is in panel-emptied.test.mjs
  await modeler.select('Flow');
  await modeler.choose('synthea-probability-kind', 'ATTRIBUTE');
  await modeler.type('synthea-probability-default', '0.25');
  await modeler.type('synthea-probability-default', '0.75');
  const values = modeler.element('Flow').businessObject.get('extensionElements').get('values');
  assert.equal(values.length, 1);
  assert.equal(values[0].get('probabilityDefault'), 0.75);

  // The panel hands an emptied field over as `undefined`: the attribute goes, and no `NaN` is written.
  await modeler.type('synthea-probability-default', '');
  assert.equal(values[0].get('probabilityDefault'), undefined);
  assert.doesNotMatch((await modeler.modeler.saveXML()).xml, /probabilityDefault="|NaN/);
});

test('a condition: the type shows its fields, a number is stored as one, and an emptied number field removes it', async () => {
  await modeler.select('Flow');
  await modeler.open('synthea-condition');
  assert.equal(modeler.entry('synthea-condition-quantity'), null);
  await modeler.choose('synthea-condition-type', 'Age');
  await waitFor(() => modeler.entry('synthea-condition-quantity'), { message: 'the fields of an Age condition' });

  await modeler.type('synthea-condition-quantity', '65');
  const condition = modeler.extension('Flow', 'synthea:ConditionConfig').get('condition');
  assert.equal(condition.get('conditionType'), 'Age');
  assert.equal(condition.get('quantity'), 65);

  await modeler.type('synthea-condition-quantity', '');
  assert.equal(condition.get('quantity'), undefined);
  assert.doesNotMatch((await modeler.modeler.saveXML()).xml, /NaN/);
});

test('a number field that holds only spaces counts as emptied: no NaN is written', async () => {
  await modeler.select('Flow');
  await modeler.type('synthea-probability-value', '  ');
  assert.equal(modeler.element('Flow').businessObject.get('extensionElements'), undefined, 'nothing was created');
  assert.equal(message('synthea-probability-value'), null);

  await modeler.type('synthea-probability-value', '0.5');
  await modeler.type('synthea-probability-value', '   ');
  assert.equal(modeler.extension('Flow', 'synthea:ProbabilityConfig'), undefined);
  assert.doesNotMatch((await modeler.modeler.saveXML()).xml, /probability="|NaN/);

  // a number with spaces around it is the number
  await modeler.type('synthea-probability-value', ' 0.75 ');
  assert.equal(modeler.extension('Flow', 'synthea:ProbabilityConfig').get('probability'), 0.75);

  // a field for a whole number
  await modeler.select('Task');
  await modeler.choose('synthea-state-type-value', 'MedicationOrder');
  await modeler.open('synthea-prescription');
  await modeler.type('synthea-prescription-refills', '  ');
  assert.equal(modeler.extension('Task', 'synthea:PrescriptionConfig')?.get('refills'), undefined);
  await modeler.type('synthea-prescription-refills', '3');
  await modeler.type('synthea-prescription-refills', ' ');
  assert.equal(modeler.extension('Task', 'synthea:PrescriptionConfig'), undefined);
  assert.doesNotMatch((await modeler.modeler.saveXML()).xml, /NaN/);
});

test('a number field of a condition that holds only spaces removes the attribute', async () => {
  await modeler.select('Flow');
  await modeler.open('synthea-condition');
  await modeler.choose('synthea-condition-type', 'Age');
  await waitFor(() => modeler.entry('synthea-condition-quantity'), { message: 'the fields of an Age condition' });
  const steps = () => modeler.get('commandStack')._stackIdx;

  const before = steps();
  await modeler.type('synthea-condition-quantity', '  ');
  const condition = modeler.extension('Flow', 'synthea:ConditionConfig').get('condition');
  assert.equal(condition.get('quantity'), undefined);
  assert.equal(steps(), before, 'no command ran: there was nothing to remove');

  await modeler.type('synthea-condition-quantity', '65');
  await modeler.type('synthea-condition-quantity', '  ');
  assert.equal(condition.get('quantity'), undefined);
  assert.doesNotMatch((await modeler.modeler.saveXML()).xml, /quantity="|NaN/);
});

// Every stored value draws the panel again. A field of a sub-condition must stay the one the user types in.
for (const [id, section, prefix] of [['Flow', 'synthea-condition', 'synthea-condition'], ['Gateway', 'synthea-guard', 'synthea-guard-condition']]) {
  const slot = `${prefix}-nested-0`;

  /**
   * Opens the first sub-condition of the element, with a type of its own.
   *
   * @param {string} type - The condition type.
   * @param {string} field - An attribute the type shows.
   * @returns {Promise<string>} The id of the field.
   */
  async function openSubCondition(type, field) {
    await modeler.select(id);
    await modeler.open(section);
    await modeler.choose(`${prefix}-type`, 'And');
    await modeler.open(slot);
    await modeler.choose(`${slot}-type`, type);
    await waitFor(() => modeler.entry(`${slot}-${field}`), { message: `the field ${slot}-${field}` });
    return `${slot}-${field}`;
  }

  test(`${id}: a field of a sub-condition keeps the focus while the user types`, async () => {
    const field = await openSubCondition('Attribute', 'attribute');
    const typedIn = input(field);
    await modeler.type(field, 'smoker');
    assert.ok(input(field) === typedIn, 'the field was replaced');
    assert.ok(document.activeElement === typedIn, 'the field lost the focus');
  });

  test(`${id}: text that is not stored stays in a field of a sub-condition, with its message, when another field changes`, async () => {
    const field = await openSubCondition('Age', 'quantity');
    await modeler.type(field, '65');
    await modeler.type(field, 'abc');
    await waitFor(() => message(field), { message: `the message under ${field}` });
    await modeler.type(`${slot}-operator`, '>=');
    // the panel draws, and runs its effects, up to 35 ms later
    await new Promise((done) => { setTimeout(done, 50); });
    assert.equal(input(field).value, 'abc');
    assert.equal(message(field)?.severity, 'error');
  });
}

test('emptying a field that stores nothing creates no synthea: element and no undo step', async () => {
  await modeler.select('Flow');
  await modeler.type('synthea-probability-value', 'x');
  await modeler.type('synthea-probability-value', '');
  assert.equal(modeler.element('Flow').businessObject.get('extensionElements'), undefined, 'nothing was created');
  assert.equal(modeler.get('commandStack').canUndo(), false, 'no command ran');
  assert.doesNotMatch((await modeler.modeler.saveXML()).xml, /extensionElements>\s*<synthea:probabilityConfig/);

  // a text field does the same
  await modeler.select('Call');
  await modeler.open('synthea-submodule');
  const entryId = modeler.panel.querySelector('[data-entry-id^="synthea-submodule"] input[type="text"]')
    .closest('[data-entry-id]').getAttribute('data-entry-id');
  await modeler.type(entryId, '');
  assert.equal(modeler.extension('Call', 'synthea:SubmoduleConfig'), undefined);
  assert.equal(modeler.get('commandStack').canUndo(), false, 'no command ran');
});

test('a text field stores the text as it is typed', async () => {
  await modeler.select('Call');
  await modeler.open('synthea-submodule');
  const entryId = modeler.panel.querySelector('[data-entry-id^="synthea-submodule"] input[type="text"]')
    .closest('[data-entry-id]').getAttribute('data-entry-id');
  await modeler.type(entryId, 'lung_cancer/treatment');
  assert.match((await modeler.modeler.saveXML()).xml, /<synthea:submoduleConfig [a-zA-Z]+="lung_cancer\/treatment" \/>/);
});

test('text in a number field is not stored, and the field says why', async () => {
  await modeler.select('Flow');
  await modeler.type('synthea-probability-value', 'often');
  assert.equal(modeler.element('Flow').businessObject.get('extensionElements'), undefined, 'nothing was created');
  assert.deepEqual(message('synthea-probability-value'), { severity: 'error', text: 'Enter a number, e.g. 0.25 (with a dot, no unit).' });
  assert.equal(modeler.get('commandStack').canUndo(), false, 'no command ran');

  // a value that is there stays as it was
  await modeler.type('synthea-probability-value', '0.5');
  await modeler.type('synthea-probability-value', '0,7');
  assert.equal(modeler.extension('Flow', 'synthea:ProbabilityConfig').get('probability'), 0.5);
  assert.equal(message('synthea-probability-value').severity, 'error');
});

test('a number the converter rejects is stored and shown as an error', async () => {
  await modeler.select('Flow');
  await modeler.type('synthea-probability-value', '1.5');
  assert.equal(modeler.extension('Flow', 'synthea:ProbabilityConfig').get('probability'), 1.5);
  await waitFor(() => message('synthea-probability-value'), { message: 'the message under the field' });
  assert.deepEqual(message('synthea-probability-value'), { severity: 'error', text: 'Has to be between 0 and 1.' });
});

test('a number that is only implausible is stored and shown as a warning', async () => {
  await modeler.select('Task');
  await modeler.choose('synthea-state-type-value', 'MedicationOrder');
  await modeler.open('synthea-prescription');

  await modeler.type('synthea-prescription-refills', '1.5');
  assert.equal(modeler.extension('Task', 'synthea:PrescriptionConfig'), undefined, 'a whole number is needed');
  assert.deepEqual(message('synthea-prescription-refills'), { severity: 'error', text: 'Enter a whole number, e.g. 3.' });

  await modeler.type('synthea-prescription-refills', '-1');
  assert.equal(modeler.extension('Task', 'synthea:PrescriptionConfig').get('refills'), -1);
  await waitFor(() => message('synthea-prescription-refills')?.severity === 'warning', { message: 'the warning under the field' });
  assert.match(message('synthea-prescription-refills').text, /0/);

  await modeler.type('synthea-prescription-refills', '2');
  assert.equal(modeler.extension('Task', 'synthea:PrescriptionConfig').get('refills'), 2);
  await waitFor(() => message('synthea-prescription-refills') === null, { message: 'the field without a message' });
});

test('a field the state type needs is marked while it is empty', async () => {
  await modeler.select('Task');
  await modeler.choose('synthea-state-type-value', 'ConditionOnset');
  await modeler.open('synthea-code');
  await waitFor(() => message('synthea-code-value'), { message: 'the message under the empty code' });
  assert.deepEqual(message('synthea-code-value'), { severity: 'warning', text: 'Required for the state type ConditionOnset.' });

  await modeler.choose('synthea-code-system', 'http://snomed.info/sct');
  await modeler.type('synthea-code-value', 'not a code');
  assert.equal(modeler.extension('Task', 'synthea:StateTypeConfig').get('code'), 'not a code', 'stored all the same');
  await waitFor(() => /SNOMED CT code/.test(message('synthea-code-value')?.text), { message: 'the message about the shape of the code' });

  await modeler.type('synthea-code-value', '254637007');
  await waitFor(() => message('synthea-code-value') === null, { message: 'the code without a message' });
});

test('"Probability as" swaps the fields and clears those of the other choice', async () => {
  await modeler.select('Flow');
  await modeler.type('synthea-probability-value', '0.25');
  await modeler.choose('synthea-probability-kind', 'ATTRIBUTE');
  await waitFor(() => modeler.entry('synthea-probability-attribute'), { message: 'the attribute field' });
  assert.equal(modeler.entry('synthea-probability-value'), null);
  const config = modeler.extension('Flow', 'synthea:ProbabilityConfig');
  assert.equal(config.get('probabilityKind'), 'ATTRIBUTE');
  assert.equal(config.get('probability'), undefined);
});
