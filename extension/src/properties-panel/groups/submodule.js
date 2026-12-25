/**
 * The section "Submodule" of a call activity and of an empty sub-process (`synthea:SubmoduleConfig`).
 */
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';
import { stateTypeOf } from '../state-type.js';
import { requiredFor } from '../validation.js';

const SUBMODULE_TYPE = typeName('SubmoduleConfig');

const SubmoduleEntry = makeTextEntry(SUBMODULE_TYPE, 'submodule', 'Submodule reference', { required: requiredFor('CallSubmodule') });

// A sub-process with content becomes a module of its own, which it calls; only an empty one names a
// module of a file of its own.
function callsNamedModule(element) {
  if (is(element, 'bpmn:CallActivity')) return true;
  return is(element, 'bpmn:SubProcess') && stateTypeOf(element) === 'CallSubmodule'
    && !(getBusinessObject(element).get('flowElements') || []).length;
}

/**
 * The module the element calls.
 *
 * @type {import('../panel-types.js').Group}
 */
export const submoduleGroup = {
  id: 'synthea-submodule',
  label: 'Submodule',
  appliesTo: callsNamedModule,
  entries: (element) => [
    { id: 'synthea-submodule-ref', element, component: SubmoduleEntry, isEdited: isTextFieldEntryEdited }
  ]
};
