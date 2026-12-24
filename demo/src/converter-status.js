// The converter status in the toolbar. The conversion does not run on its own: it runs when the user
// presses "Convert to Synthea" (or this status). Its problems are then shown on the canvas by the
// library (@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback: outline, "C" badge, messages on hover) and
// counted here. The next change to the diagram removes them, and the status says the converter has
// not run since, so an old result is never taken for the current diagram.
//
// The bpmnlint rules run live and on their own (bpmn-js-bpmnlint, see main.js: icon on the element,
// count at the bottom); they include the converter's own checks (SYN-36, SYN-37). The conversion adds
// what the lint cannot see: the other opened files (a missing sub-module) and the generated modules.
import { CONVERTER_FEEDBACK_CHANGED_EVENT, CONVERTER_FEEDBACK_CLICKED_EVENT } from '../../extension/src/converter-feedback.js';
import { fileBaseFor } from '../../extension/src/converter/convert.mjs';

/**
 * Connects the converter panel, the markers on the canvas and the status in the toolbar.
 *
 * @param {object} opts
 * @param {object} opts.modeler the bpmn-js modeler, with the converter-feedback module registered
 * @param {() => {file: string}|null} opts.getCurrent the entry shown on the canvas
 * @param {() => void} opts.showMessages converts and opens the converter panel on its Messages tab
 * @returns {{report: (diagnostics: {items: object[]}) => void, failed: (err: unknown) => void}} what the
 *   converter panel calls after each conversion
 */
export function initConverterStatus({ modeler, getCurrent, showMessages }) {
  const eventBus = modeler.get('eventBus');
  const feedback = modeler.get('syntheaConverterFeedback');
  const status = document.querySelector('#live-status');

  function set(state, text, title) {
    status.className = state ? `live-status ${state}` : 'live-status';
    status.textContent = text;
    status.title = title;
  }
  const notRun = (text) => set('', text, 'Press to convert this diagram and see the messages (the lint is shown at the bottom of the canvas).');

  // A listener of the event bus must not return a value: it would stop the event there.
  eventBus.on(CONVERTER_FEEDBACK_CHANGED_EVENT, ({ reason, errors, warnings }) => {
    if (reason !== 'shown') {
      notRun(reason === 'diagram.changed' ? 'Converter: not run since the last change' : 'Converter: not run');
      return;
    }
    set(
      errors ? 'has-errors' : warnings ? 'has-warnings' : 'ok',
      errors || warnings
        ? `Converter: ${errors} error${errors === 1 ? '' : 's'} · ${warnings} warning${warnings === 1 ? '' : 's'}`
        : 'Converter: no problems',
      'Result of the last conversion; it is removed at the next change. Click for the messages.'
    );
  });
  eventBus.on(CONVERTER_FEEDBACK_CLICKED_EVENT, () => {
    showMessages();
  });
  status.addEventListener('click', showMessages);
  notRun('Converter: not run');

  return {
    // the messages of the open diagram: its own module, and the modules made from its sub-processes
    // (`modules` of the same conversion says which modules those are)
    report(diagnostics, modules) {
      feedback.show(diagnostics, { module: fileBaseFor(getCurrent()?.file ?? ''), modules });
    },
    failed(err) {
      feedback.clear();
      set('has-errors', 'Converter: failed', String(err?.message ?? err));
    }
  };
}
