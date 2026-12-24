import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import lintModule from 'bpmn-js-bpmnlint';

// Optional: the lint rules, live. Needs the package bpmn-js-bpmnlint.
import lintConfig from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint';

// Both entries resolve through the "exports" of @forschungsgruppe-digital-health/bpmn-extension-synthea-module.
import syntheaModule from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module';
import syntheaModdle from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/model';

// Optional: the result of a conversion on the canvas, with the converter itself.
import '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback.css';
import converterFeedbackModule from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter-feedback';
import { convert, fileBaseFor } from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/converter';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, syntheaModule, converterFeedbackModule, lintModule],
  linting: { bpmnlint: lintConfig, active: true },
  moddleExtensions: { synthea: syntheaModdle }
});

// Convert the open diagram and mark the elements the converter has a message for.
async function showConversion() {
  const { xml } = await modeler.saveXML();
  const { diagnostics, modules } = await convert([{ path: 'diagram.bpmn', xml }]);
  modeler.get('syntheaConverterFeedback').show(diagnostics, { module: fileBaseFor('diagram.bpmn'), modules });
}

modeler.createDiagram().then(showConversion);
