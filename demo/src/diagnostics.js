// The findings list of bpm-plus-diagnostics below the diagram: what the live lint reports on all
// elements, and the warnings of the import. The marks on the elements stay those of
// bpmn-js-bpmnlint, the messages in the panel those of the extension (SyntheaDiagnostics.js), so the
// modules for the canvas and the properties panel are left out.
import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';

export const diagnosticsModules = [
  BpmnlintSourceModule,
  FindingsListModule,
  ImportModule
];

// The option `bpmPlusDiagnostics` of the modeler.
export const diagnosticsConfig = {
  bpmnlint: { mode: 'adopt' },
  findingsList: { collapsible: true, collapsed: true }
};

export function mountFindingsList(modeler, container) {
  // The list has a fixed height (style.css), or that of its header.
  const applyHeight = ({ collapsed }) => {
    container.classList.toggle('findings--collapsed', collapsed);
  };
  const list = modeler.get('bpmPlusDiagnosticsFindingsList').mount(container, { onToggle: applyHeight });
  applyHeight({ collapsed: list.isCollapsed() });
  container.hidden = false;
  modeler.get('canvas').resized();
}
