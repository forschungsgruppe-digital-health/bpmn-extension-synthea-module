/**
 * The result of a conversion on the canvas: a dashed outline and a "C" badge on every element the
 * converter has an error or a warning for (red = error, orange = warning, the messages on hover).
 * The host runs the conversion and hands over the result; the next change of the diagram, and the
 * next diagram, remove it, so an old result is never taken for the current diagram.
 *
 * The service touches nothing outside the canvas. What the host shows around it (a status in its
 * toolbar, a list of the messages) follows two events:
 *
 * - `synthea.converterFeedback.changed` with `{ reason, shown, errors, warnings }`, whenever the
 *   result on the canvas is set or removed;
 * - `synthea.converterFeedback.clicked` with `{ element, messages }`, when a badge is clicked.
 *
 * The styles are in `converter-feedback.css` next to this file. With the module of the package
 * (`syntheaDiagnostics`) registered, the same messages also appear in the properties panel.
 */

/** The event fired when the result on the canvas is set or removed. */
export const CONVERTER_FEEDBACK_CHANGED_EVENT = 'synthea.converterFeedback.changed';

/** The event fired when the badge of an element is clicked. */
export const CONVERTER_FEEDBACK_CLICKED_EVENT = 'synthea.converterFeedback.clicked';

const OVERLAY_TYPE = 'synthea-converter-issue';

/**
 * The bpmn-js service `syntheaConverterFeedback`.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the event bus of the modeler (injected)
 * @param {import('diagram-js/lib/core/Canvas').default} canvas the canvas (injected)
 * @param {import('diagram-js/lib/features/overlays/Overlays').default} overlays the overlays (injected)
 * @param {import('diagram-js/lib/core/ElementRegistry').default} elementRegistry the element registry (injected)
 * @param {import('didi').Injector} injector the injector (injected); used to find `syntheaDiagnostics`, which is optional
 */
export default function SyntheaConverterFeedback(eventBus, canvas, overlays, elementRegistry, injector) {
  // the same messages in the properties panel, under the field to change (SyntheaDiagnostics.js)
  const panelDiagnostics = injector.get('syntheaDiagnostics', false);

  let marked = []; // [elementId, marker] currently on the canvas
  let shown = false;

  function remove() {
    // An element can be gone by now: deleted, or part of the diagram that was open before. The canvas
    // throws for an unknown id, and an exception here would make the import of the new diagram fail.
    for (const [id, marker] of marked) if (elementRegistry.get(id)) canvas.removeMarker(id, marker);
    marked = [];
    overlays.remove({ type: OVERLAY_TYPE });
    shown = false;
  }

  function changed(reason, errors = 0, warnings = 0) {
    eventBus.fire(CONVERTER_FEEDBACK_CHANGED_EVENT, { reason, shown, errors, warnings });
  }

  /**
   * Shows the messages of a conversion on the canvas, in place of the last ones, until the next
   * change of the diagram.
   *
   * @param {{items: import('./converter/diagnostics.mjs').Message[]}|import('./converter/diagnostics.mjs').Message[]} diagnostics the `diagnostics` of `convert`, or its `items`:
   *   each `{ level, code, message, module?, element?, elementId? }`
   * @param {{module?: string, modules?: {fileBase: string, source: string}[]}} [options] `module`: the
   *   module name of the open diagram (`fileBaseFor` of its file). Then only its messages are shown;
   *   without it, all of them (a conversion of the open diagram alone). `modules`: the `modules` of the
   *   same `convert`. With them, the messages of the modules made from the open diagram's sub-processes
   *   and further pools are shown as well (their `source` is `module`). The name alone does not tell:
   *   `anemia_submodule` can be a sub-process of `anemia.bpmn` or the file `anemia_submodule.bpmn`
   * @returns {{errors: number, warnings: number}} how many errors and warnings the open diagram has
   */
  this.show = (diagnostics, { module, modules = [] } = {}) => {
    remove();
    const items = Array.isArray(diagnostics) ? diagnostics : diagnostics.items;
    const fromOpenDiagram = new Set([module, ...modules.filter((m) => m.source === module).map((m) => m.fileBase)]);
    const own = module === undefined ? items : items.filter((i) => fromOpenDiagram.has(i.module));
    panelDiagnostics?.setConverterMessages(own);

    // the id of the element, or for a message without one the name of its state
    const elementOf = (ref) => (panelDiagnostics ? panelDiagnostics.resolve(ref) : elementRegistry.get(ref) && ref);
    const problems = own.filter((i) => i.level === 'error' || i.level === 'warning');
    const byElement = new Map();
    for (const i of problems) {
      const ref = i.elementId ?? i.element;
      const id = ref && elementOf(ref);
      if (!id) continue; // about the whole module, or an element of another diagram
      byElement.set(id, [...(byElement.get(id) ?? []), i]);
    }
    for (const [id, list] of byElement) {
      const level = list.some((i) => i.level === 'error') ? 'error' : 'warning';
      const marker = `synthea-converter-${level}`;
      canvas.addMarker(id, marker);
      marked.push([id, marker]);
      const badge = document.createElement('div');
      badge.className = `synthea-issue-badge ${level}`;
      badge.textContent = `C ${list.length}`;
      badge.title = `Converter\n\n${list.map((i) => `${i.level.toUpperCase()} ${i.code}: ${i.message}`).join('\n\n')}`;
      badge.addEventListener('click', () => eventBus.fire(CONVERTER_FEEDBACK_CLICKED_EVENT, { element: id, messages: list }));
      overlays.add(id, OVERLAY_TYPE, { position: { bottom: 8, right: 10 }, html: badge });
    }

    const errors = problems.filter((i) => i.level === 'error').length;
    const warnings = problems.length - errors;
    shown = true;
    changed('shown', errors, warnings);
    return { errors, warnings };
  };

  /**
   * Removes the result of the last conversion from the canvas and from the properties panel, for
   * example when a conversion failed.
   */
  this.clear = () => {
    remove();
    panelDiagnostics?.clearConverterMessages();
    changed('cleared');
  };

  // Any change, and opening another diagram, makes the last result stale. (SyntheaDiagnostics drops
  // its copy of the messages on the same events.)
  eventBus.on('commandStack.changed', () => {
    remove();
    changed('diagram.changed');
  });
  eventBus.on('import.done', () => {
    remove();
    changed('diagram.imported');
  });
}

SyntheaConverterFeedback.$inject = ['eventBus', 'canvas', 'overlays', 'elementRegistry', 'injector'];
