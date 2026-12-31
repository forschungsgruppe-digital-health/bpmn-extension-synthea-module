/**
 * The sections "State Type" and "Code": which Synthea state the element becomes, and the clinical
 * code of the state types that carry one (`synthea:StateTypeConfig`).
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { SelectEntry, isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { typeName } from '../../core/enums.mjs';
import { CODE_SYSTEMS_BY_STATE_TYPE, referencing } from '../../core/state-types.mjs';
import { STATE_CODE_SYSTEM_OPTIONS } from '../code-systems.js';
import { useEdit } from '../edit.js';
import { becomesState } from '../elements.js';
import { translateDescription } from '../entries/description.js';
import { makeSelectEntry } from '../entries/select.js';
import { makeTextEntry } from '../entries/text.js';
import { ensureExtension, getExtension } from '../extension-elements.js';
import { defaultStateTypeFor, stateTypeOf, stateTypeValuesFor } from '../state-type.js';
import { codeCompleteness, codeOf, requiredWhere, stateCodeKey } from '../validation.js';

const STATE_TYPE = typeName('StateTypeConfig');
const REFERENCED_BY_ATTRIBUTE_TYPE = typeName('ReferencedByAttributeConfig');
const REFERENCED_STATE_TYPES = referencing();

// The state types that carry a clinical code (core/state-types.mjs, `codeSystems`; the converter
// reads the same list in extension/src/converter/codes.mjs).
const CODED_STATE_TYPES = Object.keys(CODE_SYSTEMS_BY_STATE_TYPE);

// The empty choice of the state type. The converter requires a state type on a task and on an event
// without a timer (`STATE_TYPE_REQUIRED`); a gateway without one is a Guard or a Simple state
// (extension/src/converter/resolve.mjs, `infer`).
const CHOOSE_STATE_TYPE = '<choose a state type>';
const NONE_ON_GATEWAY = '<none — Guard with a guard condition, otherwise Simple>';

// Not made by makeSelectEntry: the empty choice names what applies instead of a state type, and
// choosing it leaves the extension element where it is.
function StateTypeEntry(props) {
  const { element, id } = props;
  const edit = useEdit(element);
  const translate = useService('translate');

  const fallback = defaultStateTypeFor(element);

  const getValue = () => {
    const config = getExtension(element, STATE_TYPE);
    return (config ? config.get('stateType') : '') || fallback || '';
  };

  const setValue = (value) => edit((changes) => {
    // The default needs no entry of its own, except on a start event, which carries it explicitly.
    if (!value || (value === fallback && !is(element, 'bpmn:StartEvent'))) {
      const config = getExtension(element, STATE_TYPE);
      if (config) {
        changes.update(config, { stateType: undefined });
      }
      return;
    }
    const config = ensureExtension(element, STATE_TYPE, changes);
    changes.update(config, { stateType: value });
  });

  const getOptions = () => {
    const values = stateTypeValuesFor(element);
    const current = getValue();

    // a value that is already set stays selectable, even if the converter would reject it;
    // an element with a default has no empty choice: the default is what applies. Without a
    // default, only a gateway may stay empty; a task and an event without a timer need a choice
    return [
      ...(fallback ? [] : [{ value: '', label: translate(is(element, 'bpmn:ExclusiveGateway') ? NONE_ON_GATEWAY : CHOOSE_STATE_TYPE) }]),
      ...(current && !values.includes(current) ? [current] : []).concat(values).map((v) => ({ value: v, label: v }))
    ];
  };

  return SelectEntry({ element, id, label: translate('State Type'), description: translateDescription(translate, 'State Type'), getValue, setValue, getOptions });
}

// The code of a state is `codes`, `code` (Device) or `procedure_code` (ImagingStudy) in Synthea.
const codeRequired = requiredWhere(['codes', 'code', 'procedure_code']);
const CodeSystemEntry = makeSelectEntry(STATE_TYPE, 'codeSystem', 'Code system', STATE_CODE_SYSTEM_OPTIONS, {}, { check: codeCompleteness, dependsOn: stateCodeKey, required: codeRequired });
const CodeValueEntry = makeTextEntry(STATE_TYPE, 'code', 'Code', { check: (v, config) => codeOf('codeSystem')(v, config) || codeCompleteness(v, config), dependsOn: stateCodeKey, required: codeRequired });
const CodeDisplayEntry = makeTextEntry(STATE_TYPE, 'codeDisplay', 'Display text', { check: codeCompleteness, dependsOn: stateCodeKey, required: codeRequired });

/**
 * The state type, on every element that becomes a state.
 *
 * @type {import('../panel-types.js').Group}
 */
export const stateTypeGroup = {
  id: 'synthea-state-type',
  label: 'State Type',
  appliesTo: becomesState,
  entries: (element) => [
    { id: 'synthea-state-type-value', element, component: StateTypeEntry }
  ]
};

/**
 * The code, for the state types that carry one. A code that is already set is shown whatever the
 * state type.
 *
 * @type {import('../panel-types.js').Group}
 */
export const codeGroup = {
  id: 'synthea-code',
  label: 'Code',
  appliesTo(element) {
    if (!becomesState(element)) return false;
    if (getExtension(element, STATE_TYPE)?.get('code')) return true;
    // An end state or Death names the ended entity by its code or by an attribute, not both:
    // with "Attribute" chosen the Code section is hidden (unless a code is still there).
    const type = stateTypeOf(element);
    const namesByAttribute = REFERENCED_STATE_TYPES.includes(type) && !!getExtension(element, REFERENCED_BY_ATTRIBUTE_TYPE);
    return CODED_STATE_TYPES.includes(type) && !namesByAttribute;
  },
  entries: (element) => [
    { id: 'synthea-code-system', element, component: CodeSystemEntry },
    { id: 'synthea-code-value', element, component: CodeValueEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-code-display', element, component: CodeDisplayEntry, isEdited: isTextFieldEntryEdited }
  ]
};
