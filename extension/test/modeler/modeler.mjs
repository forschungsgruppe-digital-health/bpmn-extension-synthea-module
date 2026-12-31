// A real bpmn-js modeler with the properties panel and the extension, for the tests in this folder.
//
// The modeler runs in Node.js: jsdom supplies the DOM, and resolve-hooks.mjs resolves the imports of
// the bpmn.io libraries, which are written for bundlers. jsdom has no layout and no SVG geometry;
// the few functions diagram-js calls are filled in below with fixed sizes, which is enough for what
// the tests read (the model, the rules, the entries of the menus and the panel), not for positions
// on the screen.
//
// Import this module before anything that imports bpmn-js. It loads bpmn-js itself, after the DOM
// and the hook are in place, so a test file takes the modeler from `startModeler()` and never
// imports bpmn-js on its own.
import module from 'node:module';
import { after } from 'node:test';
import { JSDOM } from 'jsdom';
import synthea from '../../model/synthea.json' with { type: 'json' };
import * as hooks from './resolve-hooks.mjs';

if (typeof module.registerHooks === 'function') {
  module.registerHooks({ resolve: hooks.resolve });
} else {
  module.register('./resolve-hooks.mjs', import.meta.url);
}

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
const { window } = dom;

// What bpmn-js, diagram-js and the properties panel read from the global scope.
const GLOBALS = [
  'window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'SVGSVGElement',
  'HTMLCanvasElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'Event',
  'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'InputEvent', 'MutationObserver',
  'DOMParser', 'XMLSerializer', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'
];
for (const name of GLOBALS) {
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
}

// jsdom implements neither CSS.escape nor SVG geometry nor a 2D canvas, all used by diagram-js.
const CHARACTER_WIDTH = 6.2;
const IDENTITY = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const textWidth = (text) => Array.from(text || '').length * CHARACTER_WIDTH;

globalThis.CSS ??= /** @type {any} */ ({ escape: (value) => String(value) });
window.SVGElement.prototype.getBBox ??= function() {
  return { x: 0, y: 0, width: textWidth(this.textContent), height: 14 };
};
window.SVGElement.prototype.getComputedTextLength ??= function() {
  return textWidth(this.textContent);
};
window.HTMLCanvasElement.prototype.getContext = () => ({
  font: '',
  measureText: (text) => ({ width: textWidth(text), fontBoundingBoxAscent: 11, fontBoundingBoxDescent: 3 })
});
window.SVGSVGElement.prototype.createSVGMatrix ??= () => ({ ...IDENTITY });
window.SVGSVGElement.prototype.createSVGTransform ??= () => ({
  setMatrix() {}, setTranslate() {}, setScale() {}, setRotate() {}, matrix: { ...IDENTITY }
});
globalThis.SVGMatrix ??= class SVGMatrix {};
if (!('transform' in window.SVGElement.prototype)) {
  Object.defineProperty(window.SVGElement.prototype, 'transform', {
    get() {
      return { baseVal: { consolidate: () => null, numberOfItems: 0, appendItem() {}, clear() {} } };
    }
  });
}

const { default: BpmnModeler } = await import('bpmn-js/lib/Modeler.js');
const { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } = await import('bpmn-js-properties-panel');
const { default: SyntheaModule } = await import('../../src/index.js');

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const started = new Set();

/**
 * Waits until a check passes: the panel draws and stores after the event that caused it.
 *
 * @template T
 * @param {() => T} check - Throws (an assertion) or returns a falsy value while the state is not reached.
 * @param {{ timeout?: number, message?: string }} [options]
 * @returns {Promise<T>} What `check` returned.
 */
export async function waitFor(check, { timeout = 10000, message = 'the expected state' } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    let failure;
    try {
      const result = check();
      if (result) return result;
    } catch (error) {
      failure = error;
    }
    if (Date.now() > end) throw failure || new Error(`Waited ${timeout} ms for ${message}.`);
    await pause(5);
  }
}

/**
 * Starts a modeler with the properties panel and the extension and imports a diagram.
 *
 * @param {string} xml - The BPMN diagram.
 * @param {{ extension?: boolean, modules?: object[] }} [options] - `extension: false` leaves the
 *   extension's module out (its descriptor stays), to see what bpmn-js does on its own. `modules`:
 *   further bpmn-js modules, e.g. the converter feedback, which is not part of the main module.
 * @returns {Promise<object>} The modeler and what the tests do with it (see the properties below).
 */
export async function startModeler(xml, { extension = true, modules = [] } = {}) {
  const container = document.createElement('div');
  const panel = document.createElement('div');
  document.body.append(container, panel);

  const modeler = new BpmnModeler({
    container,
    propertiesPanel: { parent: panel },
    // A field stores what was typed at once instead of 300 ms later.
    debounceInput: false,
    additionalModules: [BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, ...(extension ? [SyntheaModule] : []), ...modules],
    moddleExtensions: { synthea }
  });
  started.add(modeler);
  const { warnings } = await modeler.importXML(xml);
  if (warnings.length) throw new Error(`The diagram was imported with warnings: ${warnings.map((w) => w.message).join('; ')}`);

  const get = (name) => modeler.get(name);
  const element = (id) => {
    const found = get('elementRegistry').get(id);
    if (!found) throw new Error(`The diagram has no element ${id}.`);
    return found;
  };
  const group = () => panel.querySelector('[data-group-id="group-synthea"]');
  const entry = (id) => panel.querySelector(`[data-entry-id="${id}"]`);
  const sectionElements = () => [...panel.querySelectorAll('[data-entry-id^="synthea-section-"]')];
  const sectionId = (section) => section.getAttribute('data-entry-id').replace(/^synthea-section-/, '').replace(/@.*$/, '');

  return {
    modeler, container, panel, get, element, group, entry,

    /**
     * Ends the modeler and takes its elements out of the document.
     *
     * @returns {Promise<void>}
     */
    async destroy() {
      // the panel runs its effects up to 35 ms after it was drawn; they must still find it
      await pause(40);
      started.delete(modeler);
      modeler.destroy();
      container.remove();
      panel.remove();
    },

    /**
     * Selects an element and waits until the panel shows it.
     *
     * @param {string} id
     * @returns {Promise<object>} The element.
     */
    async select(id) {
      const selected = element(id);
      get('selection').select(selected);
      // The General group of bpmn-js names the element the panel shows.
      await waitFor(() => entry('id')?.querySelector('input')?.value === id, { message: `the panel of ${id}` });
      await pause(0);
      return selected;
    },

    /**
     * The `synthea:` element of a type on an element, as it is stored.
     *
     * @param {string} id - Id of the BPMN element.
     * @param {string} type - E.g. `synthea:StateTypeConfig`.
     * @returns {object|undefined}
     */
    extension(id, type) {
      const values = element(id).businessObject.get('extensionElements')?.get('values') || [];
      return values.find((value) => value.$instanceOf(type));
    },

    /**
     * The sections of the group "Synthea" in the order shown, by the id of their group in the
     * provider (`synthea-state-type`, `synthea-code`, ...).
     *
     * @returns {string[]}
     */
    sections() {
      return sectionElements().map(sectionId);
    },

    /**
     * Opens a section of the group "Synthea" (the first one is open from the start).
     *
     * @param {string} id - Id of the group in the provider, e.g. `synthea-probability`.
     * @returns {Promise<Element>} The section.
     */
    async open(id) {
      const find = () => sectionElements().find((section) => sectionId(section) === id);
      const section = await waitFor(find, { message: `the section ${id}` });
      if (!section.classList.contains('open')) {
        section.querySelector('.bio-properties-panel-collapsible-entry-header').click();
        await waitFor(() => find().classList.contains('open'), { message: `the open section ${id}` });
      }
      return find();
    },

    /**
     * Types into a text field as a user does: the text replaces what the field holds.
     *
     * @param {string} entryId - `data-entry-id` of the field.
     * @param {string} text
     * @returns {Promise<void>}
     */
    async type(entryId, text) {
      const input = await waitFor(() => entry(entryId)?.querySelector('input, textarea'), { message: `the field ${entryId}` });
      input.focus();
      input.value = text;
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
      await pause(0);
    },

    /**
     * Chooses an option of a select field.
     *
     * @param {string} entryId - `data-entry-id` of the field.
     * @param {string} value
     * @returns {Promise<void>}
     */
    async choose(entryId, value) {
      const select = await waitFor(() => entry(entryId)?.querySelector('select'), { message: `the field ${entryId}` });
      select.value = value;
      // a browser fires both; the panel listens to the first
      select.dispatchEvent(new window.Event('input', { bubbles: true }));
      select.dispatchEvent(new window.Event('change', { bubbles: true }));
      await pause(0);
    }
  };
}

// The properties panel runs its effects up to 35 ms after it was drawn, also when the tests are
// over; they must still find the DOM. Then the modelers go, and with them their listeners.
after(async () => {
  await pause(60);
  for (const modeler of started) modeler.destroy();
  started.clear();
  window.close();
});
