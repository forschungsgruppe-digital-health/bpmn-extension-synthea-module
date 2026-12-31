// The modeler page in a real browser: the built page (dist/, `npm run build`) is served by Vite and
// opened in headless Chromium. This runs src/main.js, which no other test loads: it connects the canvas
// with the open files, the browser storage and the converter.
//
// Run it with `npm run test:page -w demo`, which builds first. The browser is the one of the installed
// playwright-core: `npx playwright-core install --only-shell chromium` (a download).
import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const root = resolve(import.meta.dirname, '..');
assert.ok(existsSync(resolve(root, 'dist/modeler/index.html')), 'demo/dist is missing: run `npm run build` in demo/ first');

let server;
let browser;
let context;
let page;
let errors;

before(async () => {
  server = await preview({ root, logLevel: 'silent', preview: { host: '127.0.0.1', port: 4183 } });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

// Every test starts in a browser without stored files.
beforeEach(async () => {
  context = await browser.newContext({ acceptDownloads: true });
  page = await context.newPage();
  page.setDefaultTimeout(10000);
  errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await open();
});
afterEach(async () => {
  await context.close();
});

const open = () => page.goto(`${server.resolvedUrls.local[0]}modeler/`);
const left = (selector) => page.locator(selector).evaluate((element) => element.getBoundingClientRect().left);
const focused = () => page.evaluate(() => document.activeElement?.id);
const storedSessions = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('synthea-modeler-session')).length);

async function nameTheEndEvent(name) {
  await page.locator('g[data-element-id="EndEvent_1"] .djs-hit').first().click();
  await page.locator('[data-group-id="group-general"] .bio-properties-panel-group-header').click();
  await page.fill('[data-entry-id="name"] textarea', name);
  await page.locator('[data-entry-id="name"] textarea').blur();
}

test('a new diagram: name an element, convert it, save it', async () => {
  await page.click('#welcome-new');
  assert.deepEqual(errors, []);
  const [save, convert] = [await left('#download'), await left('#convert')];

  await nameTheEndEvent('The_End');
  await page.locator('#live-status', { hasText: 'since the last change' }).waitFor();
  assert.deepEqual([await left('#download'), await left('#convert')], [save, convert], 'the buttons stay where they are when the status changes');

  await page.click('#convert');
  assert.equal(await focused(), 'converter-panel', 'the result takes the focus');
  await page.click('[data-tab="json"]');
  assert.match(await page.textContent('#cp-body'), /"The_End"/);
  await page.click('#cp-close');
  assert.equal(await focused(), 'convert', 'and gives it back');
  assert.deepEqual([await left('#download'), await left('#convert')], [save, convert], 'also after a conversion');

  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  assert.match(readFileSync(await file.path(), 'utf8'), /name="The_End"/);
  assert.deepEqual(errors, []);
});

test('a reload gives the files back, without a question', async () => {
  const dialogs = [];
  page.on('dialog', (dialog) => { dialogs.push(dialog.type()); dialog.accept(); });
  await page.click('#welcome-new');
  await nameTheEndEvent('Kept');
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => localStorage[key].includes('Kept')));
  await page.reload();
  await page.locator('#toast', { hasText: 'Restored 1 file' }).waitFor();
  await page.locator('#canvas .djs-element', { hasText: 'Kept' }).first().waitFor();
  assert.deepEqual(dialogs, []);
  assert.deepEqual(errors, []);
});

test('files that do not fit into the storage: a message says so, and the browser asks before a reload', async () => {
  // A full storage, for the files only.
  await page.addInitScript(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function(key, value) {
      if (this === localStorage && key.startsWith('synthea-modeler-session')) throw new DOMException('full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  });
  await open();
  const dialogs = [];
  page.on('dialog', (dialog) => { dialogs.push(dialog.type()); dialog.accept(); });

  await page.click('#welcome-new');
  await page.locator('#toast', { hasText: 'too large for this browser to keep' }).waitFor();
  assert.equal(await storedSessions(), 0);
  await page.reload();
  assert.deepEqual(dialogs, ['beforeunload']);
  assert.deepEqual(errors, []);
});
