// The modeling guide (docs/modeling-guide.md) explains every section of the group "Synthea". The
// titles are read from the panel itself (extension/src/properties-panel/groups/index.js), so a new
// section fails here until the guide names it, in bold, as the panel shows it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startModeler, waitFor } from './modeler.mjs';
import { DIAGRAM } from './diagram.mjs';

const root = resolve(import.meta.dirname, '../../..');
const guide = readFileSync(resolve(root, 'docs/modeling-guide.md'), 'utf8').replace(/\s+/g, ' ');

/**
 * The titles of all sections. A title that depends on the state type is read once for every state
 * type a task offers.
 *
 * @returns {Promise<string[]>} The titles, each once.
 */
async function sectionTitles() {
  // the panel is written for a bundler; modeler.mjs has registered the resolution it needs
  const { GROUPS } = await import('../../src/properties-panel/groups/index.js');
  const titles = new Set(GROUPS.filter((group) => typeof group.label === 'string').map((group) => group.label));
  const byStateType = GROUPS.filter((group) => typeof group.label === 'function');

  const modeler = await startModeler(DIAGRAM);
  try {
    await modeler.select('Task');
    const select = () => modeler.entry('synthea-state-type-value')?.querySelector('select');
    for (const { value } of [...select().options]) {
      await modeler.choose('synthea-state-type-value', value);
      await waitFor(() => select().value === value, { message: `the state type ${value}` });
      for (const group of byStateType) titles.add(group.label(modeler.element('Task')));
    }
  } finally {
    await modeler.destroy();
  }
  return [...titles];
}

test('the modeling guide names every section of the panel', async () => {
  const titles = await sectionTitles();
  assert.ok(titles.length > 25 && titles.includes('Time until death'), `the sections were not read: ${titles.join(', ')}`);
  const missing = titles.filter((title) => !guide.includes(`**${title}**`) && !guide.includes(`**Section ${title}:**`));
  assert.deepEqual(missing, [], 'docs/modeling-guide.md does not name these sections of the panel in bold');
});
