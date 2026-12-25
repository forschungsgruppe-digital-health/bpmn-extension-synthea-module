/**
 * A field with a fixed choice for one attribute of a `synthea:` element.
 */
import { SelectEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { ensureExtension, getExtension } from '../extension-elements.js';
import { stableValidator } from '../validation.js';
import { translateDescription } from './description.js';

/**
 * Makes the component of a select field. Call it once per field, when the module loads.
 *
 * @param {string} type the type of the element, e.g. `synthea:DelayConfig`
 * @param {string} prop the attribute
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @param {readonly (string|{ value: string, label: string })[]} values the choices; `<none>` comes first on its own
 * @param {Record<string, string[]>} [clears] maps a chosen value to the fields of the same element that no longer
 *   apply and are cleared with it (a high value on an exact value, for example)
 * @param {import('../validation.js').FieldOptions} [options] what the field checks
 * @returns {(props: { element: any, id: string }) => any} the component, for `component` of an entry
 */
export function makeSelectEntry(type, prop, label, values, clears = {}, options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const config = getExtension(element, type);
      return config ? config.get(prop) || '' : '';
    };

    const setValue = (value) => {
      const cleared = Object.fromEntries((clears[value || ''] ?? []).map((field) => [field, undefined]));
      if (!value) {
        const config = getExtension(element, type);
        if (config) {
          modeling.updateModdleProperties(element, config, { [prop]: undefined, ...cleared });
        }
        return;
      }
      const config = ensureExtension(element, type, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, config, { [prop]: value, ...cleared });
    };

    const getOptions = () => [
      { value: '', label: translate('<none>') },
      ...values.map((v) => (typeof v === 'string' ? { value: v, label: v } : v))
    ];

    const validate = options.check || options.required ? stableValidator(validators, element, options, () => getExtension(element, type)) : undefined;

    return SelectEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, getOptions, validate });
  };
}
