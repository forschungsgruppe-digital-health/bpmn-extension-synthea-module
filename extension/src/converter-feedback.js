/**
 * Entry point `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback`: the bpmn-js module that shows the
 * result of a conversion on the canvas (SyntheaConverterFeedback.js). It is a module of its own and
 * not part of the main one, because the host decides when a conversion runs:
 *
 *   const { diagnostics } = await convert(files);
 *   modeler.get('syntheaConverterFeedback').show(diagnostics, { module: fileBaseFor(openFile) });
 *
 * Import the styles with it: `@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback.css`.
 */
import SyntheaConverterFeedback from './SyntheaConverterFeedback.js';

/**
 * The bpmn-js module, for `additionalModules`. It adds the service `syntheaConverterFeedback` with
 * `show(diagnostics, { module })` and `clear()`.
 */
export default {
  __init__: ['syntheaConverterFeedback'],
  syntheaConverterFeedback: ['type', SyntheaConverterFeedback]
};

/**
 * The events of the service: `synthea.converterFeedback.changed` with `{ reason, shown, errors, warnings }`
 * (`reason` is `shown`, `cleared`, `diagram.changed` or `diagram.imported`) and
 * `synthea.converterFeedback.clicked` with `{ element, messages }`.
 */
export { CONVERTER_FEEDBACK_CHANGED_EVENT, CONVERTER_FEEDBACK_CLICKED_EVENT } from './SyntheaConverterFeedback.js';
