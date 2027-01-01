import './style.css';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';
import '../../extension/src/converter-feedback.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';

import lintModule from 'bpmn-js-bpmnlint';

import { initConverterPanel } from './converter-panel.js';
import { initConverterStatus } from './converter-status.js';
import { historyPosition } from './history.js';
import { NEW_DIAGRAM_XML } from './new-diagram.js';
import { takeFiles } from './open-files.js';
import { isSaveKey, saveWhileNaming } from './save-keys.js';
import { createSession } from './session.js';
import { showDecision } from './dmn-viewer.js';
// The file the package ships as /lint: generated from .bpmnlintrc and the lint plugin by tools/pack-lint-config.mjs (npm run dev / build).
import bpmnlintConfig from '../../extension/lint/lint-config.js';
import syntheaModule from '../../extension/src/index.js';
// The result of a conversion on the canvas (the package's /converter-feedback).
import converterFeedbackModule from '../../extension/src/converter-feedback.js';
import syntheaModdle from '../../extension/model/synthea.json';
// src/diagnostics.js, or src/no-diagnostics.js without bpm-plus-diagnostics (vite.config.js).
import { diagnosticsConfig, diagnosticsModules, mountFindingsList } from 'virtual:diagnostics';

// The version of Synthea this build targets (injected by vite.config.js from tools/synthea-version.json).
for (const el of document.querySelectorAll('.synthea-version')) el.textContent = __SYNTHEA_VERSION__;

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  // The same lint rules as `npm run lint:valid`, live: problems show on the element while modeling.
  linting: { bpmnlint: bpmnlintConfig, active: true },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    syntheaModule,
    converterFeedbackModule,
    lintModule,
    ...diagnosticsModules
  ],
  bpmPlusDiagnostics: diagnosticsConfig,
  moddleExtensions: {
    synthea: syntheaModdle
  }
});

mountFindingsList(modeler, document.querySelector('#findings'));

// The canvas remembers its size. Tell it when the size changes, for example with the window or the
// list of open files. Otherwise a click on a finding scrolls to a place out of view.
const canvas = modeler.get('canvas');
new ResizeObserver(() => canvas.resized()).observe(canvas.getContainer());

// ---------------------------------------------------------------------------------------------
// Files. The modeler ships no diagrams: people open their own (files, a folder, drag and drop).
// Every open file is an entry { file, xml, dirty, savedAt }; `file` is its path inside the opened folder.
// `savedAt` is the position in the undo history (history.js) that equals the file on disk (-1 right after
// opening, the last change after saving; null when unknown, e.g. a new or restored unsaved diagram). An
// entry is dirty only while the history is somewhere else, so undoing every change takes the mark away.
// The converter gets all entries, so a main pathway finds the submodules it calls.
// ---------------------------------------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
// Examples: the real lung cancer pathway of this repository, loaded only when asked for (one chunk
// per file, so nothing is downloaded up front). Everything else in the modeler is the user's own.
const exampleLoaders = import.meta.glob('../../examples/lung-cancer/{bpmn,dmn}/*.{bpmn,dmn}', { query: '?raw', import: 'default' });
const files = []; // open entries, in the order they were opened
// DMN files with the decisions of business rule tasks: not shown on the canvas, only converted.
const decisionFiles = []; // { file, xml }
let current = null; // the entry shown on the canvas
let opening = Promise.resolve(); // switches and loads run one after another
// One failing step must not block every later one.
const enqueue = (step) => {
  opening = opening.then(step).catch((err) => {
    console.error(err);
    toast(`Something went wrong: ${err.message}`, 'error');
  });
  return opening;
};

function toast(message, kind = 'info') {
  const el = $('#toast');
  el.textContent = message;
  el.className = kind;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 8000 : 4000);
}

// Zooming immediately after import can run before (a) the #canvas container
// has a laid-out, non-zero size (e.g. right after initial page load, CSS/font
// loading still settling) and/or (b) diagram-js has actually rendered the
// imported elements, so their combined bounding box is still 0x0 — either one
// makes diagram-js compute a non-finite scale factor. A single
// requestAnimationFrame is not always enough for either condition, so poll
// both the container's rendered size and the default layer's content bbox
// across frames (bounded, so a genuinely broken layout/render doesn't spin
// forever) before zooming, and don't let a still-failing zoom take down the
// whole import.
function waitForLayout(canvas, maxFrames = 30) {
  return new Promise((resolve) => {
    let frames = 0;
    const started = performance.now();
    const container = canvas.getContainer();

    function check() {
      const { width, height } = container.getBoundingClientRect();
      const bbox = canvas.getDefaultLayer().getBBox();
      const ready = width > 0 && height > 0 && bbox.width > 0 && bbox.height > 0;

      if (ready || frames >= maxFrames || performance.now() - started > 1500) {
        resolve();
        return;
      }

      frames += 1;
      requestAnimationFrame(check);
    }

    requestAnimationFrame(check);
  });
}

// The opening view of a diagram: the whole diagram if it fits at a readable size, otherwise its
// beginning (the start event is on the left) at the smallest readable zoom. A margin keeps the
// palette on the left from covering the first elements.
const MIN_OPENING_ZOOM = 0.6;
const OPENING_MARGIN = 30;

async function fitViewport() {
  await waitForLayout(canvas);
  try {
    canvas.zoom('fit-viewport');
    const { inner, outer } = canvas.viewbox();
    if (!(outer.width > 0 && outer.height > 0 && inner.width > 0 && inner.height > 0)) return;
    const container = canvas.getContainer().getBoundingClientRect();
    const palette = canvas.getContainer().querySelector('.djs-palette')?.getBoundingClientRect();
    const left = (palette && palette.width ? palette.right - container.left : 0) + OPENING_MARGIN;
    const fit = Math.min((outer.width - left - OPENING_MARGIN) / inner.width, (outer.height - 2 * OPENING_MARGIN) / inner.height, 1);
    const scale = Math.max(fit, MIN_OPENING_ZOOM);
    canvas.viewbox({
      x: inner.x - left / scale,
      y: inner.y - OPENING_MARGIN / scale,
      width: outer.width / scale,
      height: outer.height / scale
    });
  } catch (zoomErr) {
    console.error('failed to fit viewport (diagram is still imported and usable)', zoomErr);
  }
}

// Writes the diagram on the canvas back into its entry (before switching away or saving).
async function syncCurrent() {
  const entry = current;
  if (!entry) return;
  const { xml } = await modeler.saveXML();
  entry.xml = xml;
}

const baseName = (path) => path.split('/').pop();
const dirName = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');

function renderFileList() {
  const list = $('#file-list');
  list.innerHTML = '';
  const heading = (text) => {
    const li = document.createElement('li');
    li.className = 'group';
    li.textContent = text;
    list.appendChild(li);
  };
  if (files.length && decisionFiles.length) heading('BPMN');
  for (const entry of files) {
    const li = document.createElement('li');
    li.className = entry === current ? 'active' : '';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'file';
    open.title = entry.file;
    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = baseName(entry.file) + (entry.dirty ? ' •' : '');
    open.appendChild(name);
    if (dirName(entry.file)) {
      const dir = document.createElement('span');
      dir.className = 'file-dir';
      dir.textContent = dirName(entry.file);
      open.appendChild(dir);
    }
    open.addEventListener('click', () => switchTo(entry));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.title = 'Close this file';
    close.setAttribute('aria-label', `Close ${entry.file}`);
    close.textContent = '×';
    close.addEventListener('click', () => closeFile(entry));
    li.append(open, close);
    list.appendChild(li);
  }
  if (decisionFiles.length) heading('DMN');
  for (const entry of decisionFiles) {
    const li = document.createElement('li');
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'file';
    open.title = `${entry.file}: show the decision table (read-only)`;
    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = baseName(entry.file);
    const kind = document.createElement('span');
    kind.className = 'file-dir';
    kind.textContent = dirName(entry.file) || 'decision table';
    open.append(name, kind);
    open.addEventListener('click', () => showDecision(entry, (err) => toast(`${entry.file} could not be shown: ${err.message}`, 'error')));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.title = 'Close this file';
    close.setAttribute('aria-label', `Close ${entry.file}`);
    close.textContent = '×';
    close.addEventListener('click', () => {
      decisionFiles.splice(decisionFiles.indexOf(entry), 1);
      renderChrome();
      persistSoon();
    });
    li.append(open, close);
    list.appendChild(li);
  }
}

function renderChrome() {
  const has = files.length > 0;
  document.body.classList.toggle('has-files', has);
  $('#welcome').hidden = has;
  $('#convert').disabled = !current;
  $('#download').disabled = !current;
  $('#live-status').hidden = !current;
  const name = $('#current-name');
  name.hidden = !current;
  name.textContent = current ? `${current.file}${current.dirty ? ' • unsaved changes' : ''}` : '';
  renderFileList();
}

// Keeps the open files in this browser, so that a reload does not lose the work (session.js).
// If they do not fit into the storage, one message says so, and the browser asks before a page with
// unsaved changes is left.
let stored = true;
const session = createSession(window, {
  onStored(now) {
    if (stored && !now) toast('The open files are too large for this browser to keep. A reload loses your changes from now on: save them with Save .bpmn.', 'error');
    stored = now;
  }
});
window.addEventListener('beforeunload', (e) => {
  if (stored || !files.some((f) => f.dirty)) return;
  e.preventDefault();
  e.returnValue = ''; // older browsers ask only with this
});
let persistTimer = null;
async function persist() {
  clearTimeout(persistTimer);
  persistTimer = null;
  try {
    await syncCurrent();
    session.save({ current: current?.file, files: files.map(({ file, xml, dirty }) => ({ file, xml, dirty })), decisionFiles });
  } catch { /* not persisted */ }
}
function persistSoon() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persist, 800);
}
// A change that still waits for the timer is stored when the page is left or goes to the background
// (on a phone that can be the last thing a page is told). Everything persist() awaits is ready at once,
// so it is done before the page is gone.
function persistPending() {
  if (persistTimer) persist();
}
window.addEventListener('pagehide', () => {
  document.activeElement?.blur(); // a field of the panel gives its text to the diagram when it is left
  persistPending();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) persistPending(); });

async function showEntry(entry) {
  // From here on the canvas no longer shows the previous entry. If the import fails, syncCurrent() must
  // not write into that entry what is on the canvas then.
  current = null;
  try {
    await modeler.importXML(entry.xml);
  } catch (err) {
    console.error('failed to import diagram', err);
    toast(`${entry.file} could not be opened: ${err.message}`, 'error');
    files.splice(files.indexOf(entry), 1);
    return false;
  }
  current = entry;
  entry.savedAt = entry.dirty ? null : historyPosition(modeler.get('commandStack'));
  renderChrome();
  fitViewport(); // not awaited: a hidden tab paints late and must not hold up the next step
  return true;
}

// Shows an entry. If it cannot be opened, shows the previous one again (or another open file), so that
// what is drawn on the canvas always belongs to a file.
async function showEntryOrPrevious(entry) {
  const previous = current;
  if (await showEntry(entry)) return true;
  const other = files.includes(previous) ? previous : files[0];
  if (other) await showEntry(other);
  return false;
}

function switchTo(entry) {
  if (entry === current) return opening;
  enqueue(async () => {
    await syncCurrent();
    await showEntryOrPrevious(entry);
    renderChrome();
    persistSoon();
  });
  return opening;
}

function closeFile(entry) {
  if (entry.dirty && !confirm(`${entry.file} has unsaved changes. Close it anyway?`)) return;
  enqueue(async () => {
    const wasCurrent = entry === current;
    files.splice(files.indexOf(entry), 1);
    if (wasCurrent) {
      current = null;
      if (files.length) await showEntry(files[0]);
      else await modeler.clear?.();
    }
    renderChrome();
    persistSoon();
  });
}

function closeAll() {
  if (files.some((f) => f.dirty) && !confirm('Some files have unsaved changes. Close all files anyway?')) return;
  enqueue(async () => {
    files.length = 0;
    decisionFiles.length = 0;
    current = null;
    await modeler.clear?.();
    renderChrome();
    persist();
  });
}

const isXmlWellFormed = (xml) => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return !doc.querySelector('parsererror') && /definitions/.test(doc.documentElement.localName);
};

// items: [{ path, read: () => Promise<string> }]
function addFiles(items) {
  enqueue(async () => {
    const bpmn = items.filter((i) => /\.(bpmn|xml)$/i.test(i.path));
    const dmn = items.filter((i) => /\.dmn$/i.test(i.path));
    const skipped = items.length - bpmn.length - dmn.length;
    for (const item of dmn) {
      const entry = { file: item.path, xml: await item.read() };
      const at = decisionFiles.findIndex((f) => f.file === item.path);
      if (at < 0) decisionFiles.push(entry);
      else decisionFiles[at] = entry;
    }
    if (dmn.length && !bpmn.length) {
      renderChrome();
      persistSoon();
      toast(`Added ${dmn.length} DMN file${dmn.length === 1 ? '' : 's'}.`);
      return;
    }
    if (!bpmn.length) {
      toast(items.length ? 'No .bpmn or .xml files found there.' : 'Nothing to open.', 'error');
      return;
    }
    const read = [];
    const bad = [];
    for (const { path, read: content } of bpmn) {
      const xml = await content().catch(() => null);
      if (xml !== null && isXmlWellFormed(xml)) read.push({ file: path, xml });
      else bad.push(path);
    }
    // Nothing is awaited between the question and showing the first file: until then the canvas still
    // holds the old content of a replaced file, and syncCurrent() would write it back.
    await syncCurrent();
    const { added, reloaded, kept, first } = takeFiles(files, read, (question) => confirm(question));
    const failed = first && !(await showEntryOrPrevious(first));
    renderChrome();
    persistSoon();
    if (failed) return; // showEntry has said why
    const parts = [];
    if (added.length) parts.push(`opened ${added.length} file${added.length === 1 ? '' : 's'}`);
    if (reloaded.length) parts.push(`reloaded ${reloaded.length}`);
    if (kept.length) parts.push(`kept ${kept.length} with unsaved changes`);
    if (skipped) parts.push(`skipped ${skipped} that ${skipped === 1 ? 'is' : 'are'} not BPMN`);
    if (bad.length) toast(`Could not read ${bad.join(', ')}: not a valid BPMN file.${parts.length ? ` Otherwise: ${parts.join(', ')}.` : ''}`, 'error');
    else if (parts.length) toast(parts.join(', ').replace(/^./, (c) => c.toUpperCase()) + '.');
  });
}

const fromFileList = (list) => [...list].map((file) => ({ path: file.webkitRelativePath || file.name, read: () => file.text() }));

// Walks dropped files and folders (webkitGetAsEntry is the only way to read a dropped folder).
async function fromDataTransfer(dt) {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return fromFileList(dt.files);
  const out = [];
  async function walk(entry) {
    if (entry.isFile) {
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      out.push({ path: entry.fullPath.replace(/^\//, ''), read: () => file.text() });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (!batch.length) break;
        for (const child of batch) await walk(child);
      }
    }
  }
  for (const entry of entries) await walk(entry);
  return out;
}

function newDiagram() {
  enqueue(async () => {
    await syncCurrent();
    let n = 1;
    const used = new Set(files.map((f) => f.file));
    while (used.has(n === 1 ? 'new-diagram.bpmn' : `new-diagram-${n}.bpmn`)) n += 1;
    const file = n === 1 ? 'new-diagram.bpmn' : `new-diagram-${n}.bpmn`;
    try {
      const entry = { file, xml: NEW_DIAGRAM_XML, dirty: true };
      current = null; // as in showEntry
      await modeler.importXML(entry.xml);
      files.push(entry);
      current = entry;
      renderChrome();
      fitViewport();
      persistSoon();
    } catch (err) {
      console.error('failed to create new diagram', err);
      toast(`Could not create a new diagram: ${err.message}`, 'error');
      renderChrome();
    }
  });
}

async function saveCurrent() {
  if (!current) return;
  try {
    const { xml } = await modeler.saveXML({ format: true });
    const blob = new Blob([xml], { type: 'application/xml' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = baseName(current.file);
    link.click();
    URL.revokeObjectURL(link.href);
    current.xml = xml;
    current.dirty = false;
    current.savedAt = historyPosition(modeler.get('commandStack'));
    renderChrome();
    persistSoon();
  } catch (err) {
    console.error('failed to export diagram', err);
    toast(`Could not save: ${err.message}`, 'error');
  }
}

// Marks the open file as changed.
modeler.get('eventBus').on('commandStack.changed', () => {
  if (current) {
    const dirty = current.savedAt == null || historyPosition(modeler.get('commandStack')) !== current.savedAt;
    if (dirty !== current.dirty) {
      current.dirty = dirty;
      renderChrome();
    }
  }
  persistSoon();
});

// Buttons.
const pick = (input) => () => { input.value = ''; input.click(); };
$('#open-files').addEventListener('click', pick($('#file-input')));
$('#welcome-files').addEventListener('click', pick($('#file-input')));
$('#open-folder').addEventListener('click', pick($('#folder-input')));
$('#welcome-folder').addEventListener('click', pick($('#folder-input')));
$('#file-input').addEventListener('change', (e) => addFiles(fromFileList(e.target.files)));
$('#folder-input').addEventListener('change', (e) => addFiles(fromFileList(e.target.files)));
// Examples menu.
const EXAMPLE_LABELS = {
  'synthea-lung-cancer.bpmn': 'Main pathway (calls the three submodules)',
  'lung-cancer-treatment-submodule.bpmn': 'Treatment cycle (submodule)',
  'symptom-check-submodule.bpmn': 'Symptom check (submodule)',
  'anemia-submodule.bpmn': 'Anemia (submodule)'
};
const exampleItems = Object.entries(exampleLoaders)
  .map(([path, read]) => ({ path: `lung-cancer/${path.split('/').slice(-2).join('/')}`, read }))
  .sort((a, b) => (a.path.includes('synthea-lung-cancer') ? -1 : b.path.includes('synthea-lung-cancer') ? 1 : a.path.localeCompare(b.path)));
const examplesMenu = $('#examples-menu');
function closeExamples() {
  examplesMenu.hidden = true;
  $('#examples').setAttribute('aria-expanded', 'false');
}
function addMenuItem(label, hint, onClick) {
  const item = document.createElement('button');
  item.type = 'button';
  item.setAttribute('role', 'menuitem');
  item.innerHTML = '<span></span><small></small>';
  item.firstChild.textContent = label;
  item.lastChild.textContent = hint;
  item.addEventListener('click', () => { closeExamples(); onClick(); });
  examplesMenu.appendChild(item);
}
if (exampleItems.length) {
  addMenuItem('Lung cancer pathway: all files', 'The main pathway with its submodules; opens like a folder.', () => addFiles(exampleItems));
  const sep = document.createElement('hr');
  examplesMenu.appendChild(sep);
  const decisionExamples = exampleItems.filter((i) => i.path.endsWith('.dmn'));
  for (const item of exampleItems.filter((i) => !i.path.endsWith('.dmn'))) {
    // the diagrams with business rule tasks need the decision tables
    const items = /synthea-lung-cancer|anemia-submodule/.test(item.path) ? [item, ...decisionExamples] : [item];
    addMenuItem(EXAMPLE_LABELS[baseName(item.path)] ?? baseName(item.path), baseName(item.path), () => addFiles(items));
  }
} else {
  $('#examples').hidden = true;
  $('#welcome-example').hidden = true;
}
$('#examples').addEventListener('click', (e) => {
  e.stopPropagation();
  const open = examplesMenu.hidden;
  examplesMenu.hidden = !open;
  $('#examples').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => { if (!examplesMenu.contains(e.target)) closeExamples(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeExamples(); });
$('#welcome-example').addEventListener('click', () => addFiles(exampleItems));
$('#new-diagram').addEventListener('click', newDiagram);
$('#welcome-new').addEventListener('click', newDiagram);
$('#download').addEventListener('click', saveCurrent);
$('#close-all').addEventListener('click', closeAll);
$('#files-toggle').addEventListener('click', () => document.body.classList.toggle('files-open'));
document.addEventListener('keydown', (e) => {
  if (isSaveKey(e)) {
    e.preventDefault();
    saveCurrent();
  }
});
document.addEventListener('keydown', (e) => saveWhileNaming(e, modeler.get('directEditing'), saveCurrent), true);

// Drag and drop anywhere on the page.
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  dragDepth += 1;
  $('#drop-overlay').hidden = false;
});
window.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) $('#drop-overlay').hidden = true;
});
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  $('#drop-overlay').hidden = true;
  addFiles(await fromDataTransfer(e.dataTransfer));
});

// Theme: same switch and storage key as the docs site.
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('starlight-theme', next); } catch { /* ignore */ }
});

// The site (overview, guides, converter result) only exists in the built Pages site, not under
// `vite dev` or in the Docker container. There, the links lead to the same pages on GitHub, and the
// ones without a counterpart are hidden: no link should end on a 404.
if (import.meta.env.DEV) {
  const repo = 'https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module';
  const onGithub = {
    '../': repo,
    '../start/quickstart/': `${repo}/blob/dev/docs/quickstart.md`,
    '../start/basics/': `${repo}/blob/dev/docs/basics.md`,
    '../modeling/modeling-guide/': `${repo}/blob/dev/docs/modeling-guide.md`
  };
  for (const a of document.querySelectorAll('a[href^="../"]')) {
    const target = onGithub[a.getAttribute('href')];
    if (!target) { a.hidden = true; continue; }
    a.href = target;
    a.target = '_blank';
    a.rel = 'noopener';
  }
}

// The conversion runs only when asked for; its result stays on the canvas until the next change.
const converterResult = initConverterStatus({
  modeler,
  getCurrent: () => current,
  showMessages: () => converterPanel.show('messages')
});
const converterPanel = initConverterPanel({
  getXml: async () => (await modeler.saveXML({ format: true })).xml,
  getCurrent: () => current,
  getFiles: () => [...files, ...decisionFiles],
  onResult: converterResult.report,
  onError: converterResult.failed
});

// Restore the session of this tab, or the last one of this browser.
enqueue(async () => {
  const saved = await session.open();
  if (!saved?.files?.length) return;
  for (const f of saved.files) files.push({ file: f.file, xml: f.xml, dirty: !!f.dirty });
  decisionFiles.push(...(saved.decisionFiles ?? []));
  const start = files.find((f) => f.file === saved.current) || files[0];
  const restored = await showEntryOrPrevious(start);
  renderChrome();
  if (restored) toast(`Restored ${files.length} file${files.length === 1 ? '' : 's'} from your last visit.`);
});
renderChrome();
