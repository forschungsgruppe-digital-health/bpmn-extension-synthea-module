/**
 * A checkbox for one attribute of a `synthea:` element.
 */
import { CheckboxEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { useEdit } from '../edit.js';
import { ensureExtension, getExtension, updateExtension } from '../extension-elements.js';
import { translateDescription } from './description.js';

/**
 * Makes the component of a checkbox. Call it once per field, when the module loads.
 *
 * @param {string} type the type of the element, e.g. `synthea:EncounterContext`
 * @param {string} prop the attribute
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @param {string[]} [clearedWhenOn] fields of the same element that no longer apply once the box is ticked
 * @returns {import('../panel-types.js').EntryComponent} the component, for `component` of an entry
 */
export function makeCheckboxEntry(type, prop, label, clearedWhenOn = []) {
  return function Entry(props) {
    const { element, id } = props;
    const edit = useEdit(element);
    const translate = useService('translate');

    const getValue = () => {
      const config = getExtension(element, type);
      return config ? !!config.get(prop) : false;
    };

    const setValue = (value) => edit((changes) => {
      const config = ensureExtension(element, type, changes);
      const cleared = value ? Object.fromEntries(clearedWhenOn.map((field) => [field, undefined])) : {};
      updateExtension(element, config, { [prop]: !!value, ...cleared }, changes);
    });

    return CheckboxEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue });
  };
}
