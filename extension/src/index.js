/**
 * Entry point of the extension: the bpmn-js module that wires the parts together (the
 * properties panel provider and the service that remembers its open sections, the replace menu
 * filter, the palette and context pad filter, the correction of a state type that does not fit a
 * replaced element, the `Initial` default of start events, the modeling
 * rule that forbids boundary events, the lint and converter messages in the panel
 * (SyntheaDiagnostics) and line breaks after underscores in the drawn names (SyntheaLabelBreaks)
 * and the switch that hides the text annotations (SyntheaAnnotationVisibility), the place of an
 * element in the file after its deletion was undone (SyntheaElementOrder) and the extension data of
 * other tools on a change of type and on copy and paste (SyntheaForeignDataCopy)). The moddle descriptor is a separate entry point (`@forschungsgruppe-digital-health/bpmn-extension-synthea-module/model`).
 */
import SyntheaPropertiesProvider, { SyntheaSectionState } from './properties-panel/index.js';
import SyntheaReplaceMenuFilter from './SyntheaReplaceMenuFilter.js';
import SyntheaNoBoundaryRules from './SyntheaNoBoundaryRules.js';
import SyntheaPaletteFilter from './SyntheaPaletteFilter.js';
import SyntheaReplaceStateType from './SyntheaReplaceStateType.js';
import SyntheaStartEventDefaults from './SyntheaStartEventDefaults.js';
import SyntheaDiagnostics from './SyntheaDiagnostics.js';
import SyntheaLabelBreaks from './SyntheaLabelBreaks.js';
import SyntheaAnnotationVisibility from './SyntheaAnnotationVisibility.js';
import SyntheaElementOrder from './SyntheaElementOrder.js';
import SyntheaForeignDataCopy from './SyntheaForeignDataCopy.js';

/**
 * The bpmn-js editor module for the synthea extension, injected via
 * `additionalModules`. Adds properties-panel groups for the synthea:
 * extension types, and takes the gateways the converter rejects out of the
 * replace menu (SyntheaReplaceMenuFilter) and takes away the drop of an event onto a task that would attach it as a boundary event (SyntheaNoBoundaryRules). The groups cover: StateTypeConfig, ProbabilityConfig, ConditionConfig/
 * Condition (incl. `negate`), DelayConfig (incl. `delayValueHigh`),
 * GuardConfig, SubmoduleConfig, EncounterContext (incl. `encounterId`/
 * `wellness`/`reason`, see ADR-0003), EncounterReference, CounterConfig,
 * SetAttributeConfig, AssignToAttributeConfig, and ReferencedByAttributeConfig
 * (the assign/reference pair for linking a *End/Death state back to the
 * *Onset/Order/Start state it concerns), plus the clinical-state groups: Code,
 * Symptom, Observation, Value, Medication, Care Plan Activity, Imaging Series and
 * the read-only list of report observations.
 */
export default {
  __init__: [
    'syntheaPropertiesProvider', 'syntheaReplaceMenuFilter', 'syntheaNoBoundaryRules',
    'syntheaPaletteFilter', 'syntheaReplaceStateType', 'syntheaStartEventDefaults', 'syntheaDiagnostics', 'syntheaLabelBreaks',
    'syntheaAnnotationVisibility', 'syntheaElementOrder', 'syntheaForeignDataCopy'
  ],
  syntheaPropertiesProvider: ['type', SyntheaPropertiesProvider],
  syntheaSectionState: ['type', SyntheaSectionState],
  syntheaReplaceMenuFilter: ['type', SyntheaReplaceMenuFilter],
  syntheaNoBoundaryRules: ['type', SyntheaNoBoundaryRules],
  syntheaPaletteFilter: ['type', SyntheaPaletteFilter],
  syntheaReplaceStateType: ['type', SyntheaReplaceStateType],
  syntheaStartEventDefaults: ['type', SyntheaStartEventDefaults],
  syntheaDiagnostics: ['type', SyntheaDiagnostics],
  syntheaLabelBreaks: ['type', SyntheaLabelBreaks],
  syntheaAnnotationVisibility: ['type', SyntheaAnnotationVisibility],
  syntheaElementOrder: ['type', SyntheaElementOrder],
  syntheaForeignDataCopy: ['type', SyntheaForeignDataCopy]
};

/**
 * The event fired with the problems of the selected element (`synthea.diagnostics.changed`) and the id
 * of the Problems entry in the panel, for hosts that show the problems elsewhere (SyntheaDiagnostics.js).
 */
export { DIAGNOSTICS_CHANGED_EVENT, PROBLEMS_ENTRY_ID } from './SyntheaDiagnostics.js';
