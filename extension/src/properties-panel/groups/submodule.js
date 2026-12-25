/**
 * The section "Submodule" of a call activity and of an empty sub-process (`synthea:SubmoduleConfig`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { makeTextEntry } from '../entries/text.js';
import { requiredFor } from '../validation.js';

const SUBMODULE_TYPE = typeName('SubmoduleConfig');

const SubmoduleEntry = makeTextEntry(SUBMODULE_TYPE, 'submodule', 'Submodule reference', { required: requiredFor('CallSubmodule') });

/**
 * The module the element calls.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element a call activity or a sub-process
 * @returns {import('../panel-types.js').Section} the section
 */
export function createSubmoduleGroup(element) {
  return {
    id: 'synthea-submodule',
    label: 'Submodule',
    entries: [
      { id: 'synthea-submodule-ref', element, component: SubmoduleEntry, isEdited: isTextFieldEntryEdited }
    ]
  };
}
