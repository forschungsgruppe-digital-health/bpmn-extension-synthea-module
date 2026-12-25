/**
 * The kinds of fields of a condition: like the ones in entries/, but for an attribute of a
 * `synthea:Condition`, which is not in the extension elements itself. Where it is stored comes from
 * a pair of functions (accessors.js).
 */
import { CheckboxEntry, SelectEntry, TextFieldEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { isNotStorable, nothingToRemove, stableValidator, storedValue } from '../validation.js';
import { translateDescription } from '../entries/description.js';

/**
 * Makes the component of a text field of a condition.
 *
 * @param {import('./accessors.js').GetCondition} getCondition reads the condition
 * @param {import('./accessors.js').EnsureCondition} ensureCondition creates the condition
 * @param {string} prop the attribute
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @param {import('../validation.js').FieldOptions} [options] what the field checks and stores
 * @returns {(props: { element: any, id: string }) => any} the component, for `component` of an entry
 */
export function makeNestedConditionTextEntry(getCondition, ensureCondition, prop, label, options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');
    const debounce = useService('debounceInput');

    const getValue = () => {
      const condition = getCondition(element);
      const value = condition ? condition.get(prop) : undefined;
      return value === undefined || value === null ? '' : String(value);
    };

    const validate = stableValidator(validators, element, options, () => getCondition(element));

    const setValue = (value) => {
      if (isNotStorable(options, value)) return;
      if (nothingToRemove(options, value, getCondition(element), prop)) return;
      const condition = ensureCondition(element, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, condition, { [prop]: storedValue(options, value) });
    };

    return TextFieldEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, validate, debounce });
  };
}

/**
 * Makes the component of a select field of a condition.
 *
 * @param {import('./accessors.js').GetCondition} getCondition reads the condition
 * @param {import('./accessors.js').EnsureCondition} ensureCondition creates the condition
 * @param {string} prop the attribute
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @param {readonly (string|{ value: string, label: string })[]} values the choices
 * @param {string} [noneLabel] the label of the empty choice, which comes first
 * @param {import('../validation.js').FieldOptions} [options] what the field checks
 * @returns {(props: { element: any, id: string }) => any} the component, for `component` of an entry
 */
export function makeNestedConditionSelectEntry(getCondition, ensureCondition, prop, label, values, noneLabel = '<none — falls back to inferred signals>', options = {}) {
  const validators = new WeakMap();
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const condition = getCondition(element);
      return condition ? condition.get(prop) || '' : '';
    };

    const setValue = (value) => {
      const condition = ensureCondition(element, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, condition, { [prop]: value || undefined });
    };

    const getOptions = () => [
      { value: '', label: translate(noneLabel) },
      ...values.map((v) => (typeof v === 'string' ? { value: v, label: v } : v))
    ];

    const validate = options.required ? stableValidator(validators, element, options, () => getCondition(element)) : undefined;

    return SelectEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, getOptions, validate });
  };
}

/**
 * Makes the component of a checkbox of a condition.
 *
 * @param {import('./accessors.js').GetCondition} getCondition reads the condition
 * @param {import('./accessors.js').EnsureCondition} ensureCondition creates the condition
 * @param {string} prop the attribute
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @returns {(props: { element: any, id: string }) => any} the component, for `component` of an entry
 */
export function makeNestedConditionCheckboxEntry(getCondition, ensureCondition, prop, label) {
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => {
      const condition = getCondition(element);
      return condition ? !!condition.get(prop) : false;
    };

    const setValue = (value) => {
      const condition = ensureCondition(element, bpmnFactory, modeling);
      modeling.updateModdleProperties(element, condition, { [prop]: !!value });
    };

    return CheckboxEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue });
  };
}
