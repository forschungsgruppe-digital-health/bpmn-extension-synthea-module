/**
 * A checkbox for one attribute of a `synthea:` element.
 */
import { CheckboxEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { ensureExtension, getExtension } from '../extension-elements.js';
import { translateDescription } from './description.js';

/**
 * Makes the component of a checkbox. Call it once per field, when the module loads.
 *
 * @param {string} type the type of the element, e.g. `synthea:EncounterContext`
 * @param {string} prop the attribute
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @param {string[]} [clearedWhenOn] fields of the same element that no longer apply once the box is ticked
 * @returns {(props: { element: any, id: string }) => any} the component, for `component` of an entry
 */
export function makeCheckboxEntry(type, prop, label, clearedWhenOn = []) {
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const config = getExtension(element, type);
      return config ? !!config.get(prop) : false;
    };

    const setValue = (value) => {
      const config = ensureExtension(element, type, bpmnFactory, modeling);
      const cleared = value ? Object.fromEntries(clearedWhenOn.map((field) => [field, undefined])) : {};
      modeling.updateModdleProperties(element, config, { [prop]: !!value, ...cleared });
    };

    return CheckboxEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue });
  };
}
