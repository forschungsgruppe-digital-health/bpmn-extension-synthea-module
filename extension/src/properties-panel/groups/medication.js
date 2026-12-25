/**
 * The sections "Medication" (`synthea:MedicationConfig`) and "Prescription"
 * (`synthea:PrescriptionConfig`, `synthea:PrescriptionInstruction`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { makeCheckboxEntry } from '../entries/checkbox.js';
import { makeTextEntry } from '../entries/text.js';
import { readsConfig } from '../state-type.js';
import { limited, snomedCode } from '../validation.js';

const MEDICATION_TYPE = typeName('MedicationConfig');
const PRESCRIPTION_TYPE = typeName('PrescriptionConfig');
const PRESCRIPTION_INSTRUCTION_TYPE = typeName('PrescriptionInstruction');

const MedicationAdministrationEntry = makeCheckboxEntry(MEDICATION_TYPE, 'administration', 'Administered during the encounter (inpatient), not only prescribed');
const MedicationChronicEntry = makeCheckboxEntry(MEDICATION_TYPE, 'chronic', 'Chronic medication (Synthea plans wellness visits more often)');
const PrescriptionRefillsEntry = makeTextEntry(PRESCRIPTION_TYPE, 'refills', 'Refills (default 0)', { parse: parseInt, ...limited(PRESCRIPTION_TYPE, 'refills') });
const PrescriptionAsNeededEntry = makeCheckboxEntry(PRESCRIPTION_TYPE, 'asNeeded', 'As needed (not on a schedule)');
const PrescriptionDosageAmountEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosageAmount', 'Dosage: doses at a time', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'dosageAmount') });
const PrescriptionDosageFrequencyEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosageFrequency', 'Dosage: times per period', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'dosageFrequency') });
const PrescriptionDosagePeriodEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosagePeriod', 'Dosage: length of a period', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'dosagePeriod') });
const PrescriptionDosageUnitEntry = makeTextEntry(PRESCRIPTION_TYPE, 'dosageUnit', 'Dosage: unit of the period (e.g. days)', limited(PRESCRIPTION_TYPE, 'dosageUnit'));
const PrescriptionDurationQuantityEntry = makeTextEntry(PRESCRIPTION_TYPE, 'durationQuantity', 'Duration: how long', { parse: parseFloat, ...limited(PRESCRIPTION_TYPE, 'durationQuantity') });
const PrescriptionDurationUnitEntry = makeTextEntry(PRESCRIPTION_TYPE, 'durationUnit', 'Duration: unit (e.g. weeks)', limited(PRESCRIPTION_TYPE, 'durationUnit'));
const PrescriptionInstructionCodeEntry = makeTextEntry(PRESCRIPTION_INSTRUCTION_TYPE, 'code', 'SNOMED code of the instruction', { check: snomedCode });
const PrescriptionInstructionDisplayEntry = makeTextEntry(PRESCRIPTION_INSTRUCTION_TYPE, 'codeDisplay', 'Display text of the instruction');

/**
 * How the medication is given.
 *
 * @type {import('../panel-types.js').Group}
 */
export const medicationGroup = {
  id: 'synthea-medication',
  label: 'Medication',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'MedicationConfig'),
  entries: (element) => [
    { id: 'synthea-medication-administration', element, component: MedicationAdministrationEntry },
    { id: 'synthea-medication-chronic', element, component: MedicationChronicEntry }
  ]
};

/**
 * Dosage, duration, refills and one instruction; further instructions can be added in the XML (as for
 * care plan activities).
 *
 * @type {import('../panel-types.js').Group}
 */
export const prescriptionGroup = {
  id: 'synthea-prescription',
  label: 'Prescription',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'MedicationConfig'),
  entries: (element) => [
    { id: 'synthea-prescription-refills', element, component: PrescriptionRefillsEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-as-needed', element, component: PrescriptionAsNeededEntry },
    { id: 'synthea-prescription-dosage-amount', element, component: PrescriptionDosageAmountEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-dosage-frequency', element, component: PrescriptionDosageFrequencyEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-dosage-period', element, component: PrescriptionDosagePeriodEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-dosage-unit', element, component: PrescriptionDosageUnitEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-duration-quantity', element, component: PrescriptionDurationQuantityEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-duration-unit', element, component: PrescriptionDurationUnitEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-instruction-code', element, component: PrescriptionInstructionCodeEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-prescription-instruction-display', element, component: PrescriptionInstructionDisplayEntry, isEdited: isTextFieldEntryEdited }
  ]
};
