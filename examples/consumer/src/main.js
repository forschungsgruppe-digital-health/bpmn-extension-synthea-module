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
import lintConfig from 'bpmn-js-synthea-extension/lint';

// Both entries resolve through the "exports" of bpmn-js-synthea-extension.
import syntheaModule from 'bpmn-js-synthea-extension';
import syntheaModdle from 'bpmn-js-synthea-extension/model';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, syntheaModule, lintModule],
  linting: { bpmnlint: lintConfig, active: true },
  moddleExtensions: { synthea: syntheaModdle }
});

modeler.createDiagram();
