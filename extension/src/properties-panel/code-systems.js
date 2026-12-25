/**
 * The code systems a field "Code system" offers. The value is the system URI;
 * extension/src/converter maps it to Synthea's name.
 */

/**
 * The systems for the code of an Observation/Active-* condition and of an encounter.
 */
export const CODE_SYSTEM_OPTIONS = [
  { value: 'http://loinc.org', label: 'LOINC' },
  { value: 'http://snomed.info/sct', label: 'SNOMED CT' },
  { value: 'http://www.nlm.nih.gov/research/umls/rxnorm', label: 'RxNorm' }
];

/**
 * The systems for the code of a state, which can also be a vaccine (CVX); conditions and encounters
 * take none.
 */
export const STATE_CODE_SYSTEM_OPTIONS = [
  ...CODE_SYSTEM_OPTIONS,
  { value: 'http://hl7.org/fhir/sid/cvx', label: 'CVX (vaccines)' }
];
