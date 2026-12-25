/**
 * The sections "Medication" (`synthea:MedicationConfig`) and "Prescription"
 * (`synthea:PrescriptionConfig`, `synthea:PrescriptionInstruction`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeCheckboxEntry } from '../entries/checkbox.js';
import { makeTextEntry } from '../entries/text.js';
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
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createMedicationGroup(element) {
  return {
    id: 'synthea-medication',
    label: 'Medication',
    entries: [
      { id: 'synthea-medication-administration', element, component: MedicationAdministrationEntry },
      { id: 'synthea-medication-chronic', element, component: MedicationChronicEntry }
    ]
  };
}

/**
 * Dosage, duration, refills and one instruction; further instructions can be added in the XML (as for
 * care plan activities).
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createPrescriptionGroup(element) {
  const edited = isTextFieldEntryEdited;
  return {
    id: 'synthea-prescription',
    label: 'Prescription',
    entries: [
      { id: 'synthea-prescription-refills', element, component: PrescriptionRefillsEntry, isEdited: edited },
      { id: 'synthea-prescription-as-needed', element, component: PrescriptionAsNeededEntry },
      { id: 'synthea-prescription-dosage-amount', element, component: PrescriptionDosageAmountEntry, isEdited: edited },
      { id: 'synthea-prescription-dosage-frequency', element, component: PrescriptionDosageFrequencyEntry, isEdited: edited },
      { id: 'synthea-prescription-dosage-period', element, component: PrescriptionDosagePeriodEntry, isEdited: edited },
      { id: 'synthea-prescription-dosage-unit', element, component: PrescriptionDosageUnitEntry, isEdited: edited },
      { id: 'synthea-prescription-duration-quantity', element, component: PrescriptionDurationQuantityEntry, isEdited: edited },
      { id: 'synthea-prescription-duration-unit', element, component: PrescriptionDurationUnitEntry, isEdited: edited },
      { id: 'synthea-prescription-instruction-code', element, component: PrescriptionInstructionCodeEntry, isEdited: edited },
      { id: 'synthea-prescription-instruction-display', element, component: PrescriptionInstructionDisplayEntry, isEdited: edited }
    ]
  };
}
