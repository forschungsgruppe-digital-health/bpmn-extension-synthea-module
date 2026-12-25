/**
 * The section "Delay" of an intermediate event (`synthea:DelayConfig`): how long the state waits.
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { enumValues, typeName } from '../../core/enums.mjs';
import { fieldCheck } from '../../fieldValidation.js';
import { isIntermediateEvent } from '../elements.js';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { getExtension } from '../extension-elements.js';
import { limited, requiredFor } from '../validation.js';

const DELAY_TYPE = typeName('DelayConfig');
const DELAY_SHAPE_VALUES = enumValues('DelayShape');

const DelayShapeEntry = makeSelectEntry(DELAY_TYPE, 'delayShape', 'Delay shape', DELAY_SHAPE_VALUES, { EXACT: ['delayValueHigh'], '': ['delayValueHigh'] }, { required: requiredFor('Delay') });
const DelayValueEntry = makeTextEntry(DELAY_TYPE, 'delayValue', 'Delay value (exact value, or range low)', { ...limited(DELAY_TYPE, 'delayValue'), required: requiredFor('Delay') });
const DelayValueHighEntry = makeTextEntry(DELAY_TYPE, 'delayValueHigh', 'Delay value, high (range high, only for RANGE)', { ...limited(DELAY_TYPE, 'delayValueHigh'), check: (v, config) => (!v && config && config.get('delayShape') === 'RANGE' ? { message: 'A range needs its high value.', hard: true } : fieldCheck(DELAY_TYPE, 'delayValueHigh', v, config)) });
const DelayUnitEntry = makeTextEntry(DELAY_TYPE, 'delayUnit', 'Delay unit', limited(DELAY_TYPE, 'delayUnit'));

/**
 * The shape of the delay, its value or values and the unit.
 *
 * @type {import('../panel-types.js').Group}
 */
export const delayGroup = {
  id: 'synthea-delay',
  label: 'Delay',
  appliesTo: isIntermediateEvent,
  entries(element) {
    const config = getExtension(element, DELAY_TYPE);
    const delayShape = config ? config.get('delayShape') : undefined;

    /** @type {import('../panel-types.js').Entry[]} */
    const entries = [
      { id: 'synthea-delay-shape', element, component: DelayShapeEntry },
      { id: 'synthea-delay-value', element, component: DelayValueEntry, isEdited: isTextFieldEntryEdited }
    ];

    // delayValueHigh only means anything for RANGE (the low/high pair) —
    // for EXACT there's only ever one number, so hide it instead of showing
    // a field that would silently do nothing.
    if (delayShape === 'RANGE') {
      entries.push({ id: 'synthea-delay-value-high', element, component: DelayValueHighEntry, isEdited: isTextFieldEntryEdited });
    }

    entries.push({ id: 'synthea-delay-unit', element, component: DelayUnitEntry, isEdited: isTextFieldEntryEdited });

    return entries;
  }
};
