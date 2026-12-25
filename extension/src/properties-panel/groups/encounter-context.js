/**
 * The section "Encounter Context" (`synthea:EncounterContext`): the visit a state belongs to.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { enumValues, typeName } from '../../core/enums.mjs';
import { CODE_SYSTEM_OPTIONS } from '../code-systems.js';
import { canHoldDetails, isModuleCall } from '../elements.js';
import { makeCheckboxEntry } from '../entries/checkbox.js';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { getExtension } from '../extension-elements.js';
import { codeOf, systemOf } from '../validation.js';

const ENCOUNTER_CONTEXT_TYPE = typeName('EncounterContext');
const TELEMEDICINE_VALUES = enumValues('TelemedicinePossibility');
const ENCOUNTER_CLASS_VALUES = enumValues('EncounterClass');

const EncounterContextEntry = makeCheckboxEntry(ENCOUNTER_CONTEXT_TYPE, 'requiresEncounterContext', 'Encounter context');
const EncounterIdEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterId', 'Encounter ID (groups states into one encounter)');
const EncounterWellnessEntry = makeCheckboxEntry(ENCOUNTER_CONTEXT_TYPE, 'wellness', 'Wellness encounter',
  ['encounterClass', 'encounterCodeSystem', 'encounterCode', 'encounterCodeDisplay']);
const EncounterTelemedicineEntry = makeSelectEntry(ENCOUNTER_CONTEXT_TYPE, 'telemedicinePossibility', 'Telemedicine possibility (optional)', TELEMEDICINE_VALUES);
const EncounterDischargeCodeEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'dischargeCode', 'Discharge disposition: NUBC code (optional)');
const EncounterDischargeDisplayEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'dischargeDisplay', 'Discharge disposition: display text');
const EncounterClassEntry = makeSelectEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterClass', 'Encounter class (required for non-wellness encounters)', ENCOUNTER_CLASS_VALUES);
const EncounterReasonEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'reason', 'Reason (attribute name or State_Name)');
const EncounterCodeSystemEntry = makeSelectEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterCodeSystem', 'Encounter code system (e.g. SNOMED CT)', CODE_SYSTEM_OPTIONS);
const EncounterCodeEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterCode', 'Encounter code (e.g. 185347001)', { check: codeOf('encounterCodeSystem'), dependsOn: systemOf('encounterCodeSystem') });
const EncounterCodeDisplayEntry = makeTextEntry(ENCOUNTER_CONTEXT_TYPE, 'encounterCodeDisplay', 'Encounter code display text');

/**
 * Whether the state happens during a visit, which one, and what kind of visit it is.
 *
 * @type {import('../panel-types.js').Group}
 */
export const encounterContextGroup = {
  id: 'synthea-encounter-context',
  label: 'Encounter Context',
  appliesTo: (element) => canHoldDetails(element) || isModuleCall(element),
  entries(element) {
    const config = getExtension(element, ENCOUNTER_CONTEXT_TYPE);
    const wellness = config ? !!config.get('wellness') : false;

    /** @type {import('../panel-types.js').Entry[]} */
    const entries = [
      { id: 'synthea-encounter-context-value', element, component: EncounterContextEntry },
      { id: 'synthea-encounter-context-id', element, component: EncounterIdEntry, isEdited: isTextFieldEntryEdited },
      { id: 'synthea-encounter-context-wellness', element, component: EncounterWellnessEntry }
    ];

    // encounterClass is only meaningful (and, per Synthea, required) for
    // non-wellness encounters — hide it once wellness is checked instead of
    // showing a field with nothing to do.
    if (!wellness) {
      entries.push({ id: 'synthea-encounter-context-class', element, component: EncounterClassEntry });
      // Synthea requires a code for every non-wellness encounter; all three parts
      // go together and must be the same on every member of the group.
      entries.push({ id: 'synthea-encounter-context-code-system', element, component: EncounterCodeSystemEntry });
      entries.push({ id: 'synthea-encounter-context-code', element, component: EncounterCodeEntry, isEdited: isTextFieldEntryEdited });
      entries.push({ id: 'synthea-encounter-context-code-display', element, component: EncounterCodeDisplayEntry, isEdited: isTextFieldEntryEdited });
    }

    entries.push({ id: 'synthea-encounter-context-telemedicine', element, component: EncounterTelemedicineEntry });
    entries.push({ id: 'synthea-encounter-context-discharge-code', element, component: EncounterDischargeCodeEntry, isEdited: isTextFieldEntryEdited });
    entries.push({ id: 'synthea-encounter-context-discharge-display', element, component: EncounterDischargeDisplayEntry, isEdited: isTextFieldEntryEdited });
    entries.push({ id: 'synthea-encounter-context-reason', element, component: EncounterReasonEntry, isEdited: isTextFieldEntryEdited });

    return entries;
  }
};
