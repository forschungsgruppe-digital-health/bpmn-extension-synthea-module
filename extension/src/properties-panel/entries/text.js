/**
 * A text field for one attribute of a `synthea:` element, also for the attributes that hold a number.
 */
import { TextFieldEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { useEdit } from '../edit.js';
import { ensureExtension, getExtension, updateExtension } from '../extension-elements.js';
import { isNotStorable, isStoredAlready, stableValidator, storedValue } from '../validation.js';
import { translateDescription } from './description.js';

/**
 * Makes the component of a text field. Call it once per field, when the module loads: a component
 * that is made anew each time the panel draws loses the message of what was just typed.
 *
 * @param {string} type the type of the element, e.g. `synthea:DelayConfig`
 * @param {string} prop the attribute
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @param {import('../validation.js').FieldOptions} [options] what the field checks and stores
 * @returns {import('../panel-types.js').EntryComponent} the component, for `component` of an entry
 */
export function makeTextEntry(type, prop, label, options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const edit = useEdit(element);
    const translate = useService('translate');
    const debounce = useService('debounceInput');

    const getValue = () => {
      const config = getExtension(element, type);
      const value = config ? config.get(prop) : undefined;
      return value === undefined || value === null ? '' : String(value);
    };

    const validate = stableValidator(validators, element, options, () => getExtension(element, type));

    const setValue = (value) => edit((changes) => {
      if (isNotStorable(options, value)) return; // not a number in a number field: the message shows, nothing is stored
      if (isStoredAlready(options, value, getExtension(element, type), prop)) return;
      const config = ensureExtension(element, type, changes, options.defaults);
      updateExtension(element, config, { [prop]: storedValue(options, value) }, changes);
    });

    return TextFieldEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, validate, debounce });
  };
}
