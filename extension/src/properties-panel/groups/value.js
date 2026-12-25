/**
 * The section "Value" (`synthea:ValueConfig`): the value an Observation records or a VitalSign is set
 * to, the severity a Symptom gets, (Death) the time span until the patient dies, or (Procedure) how
 * long the procedure takes.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { enumValues, typeName } from '../../core/enums.mjs';
import { TIME_VALUES } from '../../core/state-types.mjs';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { getExtension } from '../extension-elements.js';
import { stateTypeOf } from '../state-type.js';
import { limited, requiredFor, requiredWhere } from '../validation.js';

const VALUE_TYPE = typeName('ValueConfig');
const VALUE_SHAPE_VALUES = enumValues('ValueShape');

// The value of a state is an exact one or a range; no other field can take its place for these.
const valueRequired = requiredWhere(['exact', 'range', 'distribution'], 'ValueConfig');

const ValueShapeEntry = makeSelectEntry(VALUE_TYPE, 'valueShape', 'Value: exact or range', VALUE_SHAPE_VALUES, { EXACT: ['valueHigh'], '': ['valueHigh'] }, { required: valueRequired });
const ValueEntry = makeTextEntry(VALUE_TYPE, 'value', 'Value (EXACT) / lowest value (RANGE)', { parse: parseFloat, ...limited(VALUE_TYPE, 'value'), required: valueRequired });
const ValueHighEntry = makeTextEntry(VALUE_TYPE, 'valueHigh', 'Highest value (RANGE only)', { parse: parseFloat, ...limited(VALUE_TYPE, 'valueHigh') });
const ValueDecimalsEntry = makeTextEntry(VALUE_TYPE, 'decimals', 'Decimals (optional)', { parse: parseInt });
const ValueUnitObservationEntry = makeTextEntry(VALUE_TYPE, 'unit', 'Unit (e.g. {score}, mg/dL)', { required: requiredFor('VitalSign') });
const ValueUnitTimeEntry = makeTextEntry(VALUE_TYPE, 'unit', 'Unit of time (years, months, weeks, days, …)', limited(VALUE_TYPE, 'unit'));

/**
 * The value and its unit. EXACT is one number, RANGE a low/high pair.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createValueGroup(element) {
  const type = stateTypeOf(element);
  const shape = getExtension(element, VALUE_TYPE)?.get('valueShape');
  /** @type {import('../panel-types.js').Entry[]} */
  const entries = [
    { id: 'synthea-value-shape', element, component: ValueShapeEntry },
    { id: 'synthea-value-value', element, component: ValueEntry, isEdited: isTextFieldEntryEdited }
  ];

  if (shape === 'RANGE') {
    entries.push({ id: 'synthea-value-high', element, component: ValueHighEntry, isEdited: isTextFieldEntryEdited });
  }
  if (type === 'VitalSign') {
    entries.push({ id: 'synthea-value-unit', element, component: ValueUnitObservationEntry, isEdited: isTextFieldEntryEdited });
  }
  if (type === 'Observation') {
    entries.push({ id: 'synthea-value-unit', element, component: ValueUnitObservationEntry, isEdited: isTextFieldEntryEdited });
    entries.push({ id: 'synthea-value-decimals', element, component: ValueDecimalsEntry, isEdited: isTextFieldEntryEdited });
  }
  // the value is a span of time (core/state-types.mjs, `timeValue`)
  if (Object.hasOwn(TIME_VALUES, type ?? '')) {
    entries.push({ id: 'synthea-value-unit', element, component: ValueUnitTimeEntry, isEdited: isTextFieldEntryEdited });
  }

  const label = type === 'Death' ? 'Time until death' : type === 'Procedure' ? 'Duration (optional)' : 'Value';
  return { id: 'synthea-value', label, entries };
}
