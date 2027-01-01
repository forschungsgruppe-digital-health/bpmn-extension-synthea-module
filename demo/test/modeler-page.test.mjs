// The modeler page in a real browser: the built page (dist/, `npm run build`) is served by Vite and
// opened in headless Chromium. This runs src/main.js, which no other test loads: it connects the canvas
// with the open files, the browser storage and the converter.
//
// Run it with `npm run test:page -w demo`, which builds first. For the browser it needs, see
// "The modeler page in a browser" in docs/continuous-integration.md.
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
// Where "Save .bpmn" and "Convert to Synthea" are: left and top of each.
const buttons = () => page.evaluate(() => ['#download', '#convert'].flatMap((selector) => {
  const { left, top } = document.querySelector(selector).getBoundingClientRect();
  return [left, top];
}));
const fileButton = (name) => page.locator('#file-list button.file', { hasText: name });
// The typed name has reached the diagram: the file is marked as changed.
const changed = () => page.locator('#current-name', { hasText: 'unsaved changes' }).waitFor();
// A label on the canvas. A long name is drawn in several lines, so look for one word.
const label = (text) => page.locator('#canvas .djs-element', { hasText: text }).first();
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

test('Ctrl+S saves the name that is being typed, on the canvas and in the panel', async () => {
  const save = async () => {
    const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
    return readFileSync(await file.path(), 'utf8');
  };
  await page.click('#welcome-new');
  await page.locator('g[data-element-id="EndEvent_1"] .djs-hit').first().dblclick();
  await page.keyboard.type('On_canvas');
  assert.match(await save(), /name="On_canvas"/);
  assert.equal(await page.locator('.djs-direct-editing-content').count(), 0, 'the text field is closed');

  await nameTheEndEvent('Before');
  await page.fill('[data-entry-id="name"] textarea', 'In_panel');
  assert.match(await save(), /name="In_panel"/);
  assert.deepEqual(errors, []);
});

// The toolbar wraps in a narrow window; the status must not move the two buttons there either.
for (const width of [900, 560]) {
  test(`a window ${width} px wide: the buttons stay where they are`, async () => {
    await page.setViewportSize({ width, height: 800 });
    await page.click('#welcome-new');
    await page.locator('#live-status', { hasText: 'not run' }).waitFor();
    const before = await buttons();

    await page.click('#convert');
    await page.click('#cp-close');
    await page.locator('#live-status', { hasText: /^Converter: (?!not run)/ }).waitFor();
    assert.deepEqual(await buttons(), before, 'after a conversion');

    await nameTheEndEvent('The_End');
    await page.locator('#live-status', { hasText: 'since the last change' }).waitFor();
    assert.deepEqual(await buttons(), before, 'after a change');
    assert.deepEqual(errors, []);
  });
}

test('a reload gives the files back, without a question', async () => {
  const dialogs = [];
  page.on('dialog', (dialog) => { dialogs.push(dialog.type()); dialog.accept(); });
  await page.click('#welcome-new');
  await nameTheEndEvent('Kept');
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => localStorage[key].includes('Kept')));
  await page.reload();
  await page.locator('#toast', { hasText: 'Restored 1 file' }).waitFor();
  await label('Kept').waitFor();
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

test('a change is still there after another file was shown, and after a reload', async () => {
  await page.click('#welcome-new');
  await page.click('#new-diagram');
  await page.locator('#file-list button.file').nth(1).waitFor();
  const [first, second] = await page.locator('#file-list button.file .file-name').allTextContents();
  await nameTheEndEvent('Second');
  await changed();

  await fileButton(first).click();
  await page.locator('#file-list li.active', { hasText: first }).waitFor();
  await fileButton(second).click();
  await page.locator('#file-list li.active', { hasText: second }).waitFor();
  await label('Second').waitFor();

  await fileButton(first).click();
  await page.locator('#file-list li.active', { hasText: first }).waitFor();
  await page.reload();
  await page.locator('#toast', { hasText: 'Restored 2 files' }).waitFor();
  await fileButton(second).click();
  await label('Second').waitFor();
  assert.deepEqual(errors, []);
});

test('a reload right after a change keeps the change', async () => {
  await page.click('#welcome-new');
  await nameTheEndEvent('Typed');
  await changed();
  await page.reload(); // sooner than the timer that stores the files
  await page.locator('#toast', { hasText: 'Restored 1 file' }).waitFor();
  await label('Typed').waitFor();
  assert.deepEqual(errors, []);
});

test('a changed file closes only after a question', async () => {
  const questions = [];
  page.on('dialog', (dialog) => { questions.push(dialog.message()); dialog.dismiss(); });
  await page.click('#welcome-new');
  await nameTheEndEvent('Changed');
  await changed();
  await page.click('#file-list button.close');
  assert.equal(questions.length, 1);
  assert.match(questions[0], /unsaved changes/);
  assert.equal(await page.locator('#file-list button.file').count(), 1, 'the answer was no: the file stays open');
  assert.deepEqual(errors, []);
});

test('the lung cancer example converts without an error', async () => {
  await page.click('#welcome-example');
  await page.locator('#file-list button.file').first().waitFor();
  await page.click('#convert');
  await page.locator('#live-status', { hasText: /^Converter: (?!not run)/ }).waitFor();
  assert.match(await page.textContent('#cp-summary'), /\b0 errors\b/);
  assert.equal(await page.textContent('#live-status'), 'Converter: no problems');
  assert.deepEqual(errors, []);
});
