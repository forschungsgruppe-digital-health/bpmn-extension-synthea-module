/**
 * The field that chooses between alternatives that exclude each other ("Value as", "Probability
 * as"). The fields that belong to each choice are in core/choices.mjs.
 */
import { SelectEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { ensureExtension, getExtension } from '../extension-elements.js';
import { translateDescription } from './description.js';

/**
 * The choice of an element: the stored kind, or the one whose fields are set.
 *
 * @param {import('bpmn-js/lib/model/Types').ModdleElement|null} config the `synthea:` element, null when it is not there
 * @param {string} kindProp the attribute that holds the kind
 * @param {Record<string, string[]>} fieldsByKind the fields of each kind
 * @param {string} fallback the kind when nothing is set
 * @returns {string} the kind
 */
export function kindOf(config, kindProp, fieldsByKind, fallback) {
  if (!config) return fallback;
  const stored = config.get(kindProp);
  if (stored) return stored;
  const set = (name) => { const v = config.get(name); return v !== undefined && v !== null && v !== '' && v !== false; };
  return Object.keys(fieldsByKind).find((kind) => fieldsByKind[kind].some(set)) ?? fallback;
}

/**
 * The options of the field for a table of core/choices.mjs.
 *
 * @param {Readonly<Record<string, { label: string }>>} choices e.g. `PROBABILITY_KINDS`
 * @returns {{ value: string, label: string }[]} one option per choice
 */
export const choiceOptions = (choices) => Object.entries(choices).map(([value, choice]) => ({ value, label: choice.label }));

/**
 * Makes the component of the field. A choice clears the fields of the others. Call it once per field,
 * when the module loads.
 *
 * @param {string} type the type of the element, e.g. `synthea:ProbabilityConfig`
 * @param {string} kindProp the attribute that holds the kind
 * @param {string} label the label, which is also the key of the description (descriptions.js)
 * @param {{ value: string, label: string }[]} options the kinds
 * @param {Record<string, string[]>} fieldsByKind the fields of each kind
 * @param {string} fallback the kind when nothing is set
 * @returns {(props: { element: any, id: string }) => any} the component, for `component` of an entry
 */
export function makeKindSelectEntry(type, kindProp, label, options, fieldsByKind, fallback) {
  return function Entry(props) {
    const { element, id } = props;
    const modeling = useService('modeling');
    const bpmnFactory = useService('bpmnFactory');
    const translate = useService('translate');

    const getValue = () => kindOf(getExtension(element, type), kindProp, fieldsByKind, fallback);

    const setValue = (value) => {
      const config = ensureExtension(element, type, bpmnFactory, modeling);
      const cleared = {};
      for (const [kind, fields] of Object.entries(fieldsByKind)) {
        if (kind !== value) for (const field of fields) cleared[field] = undefined;
      }
      modeling.updateModdleProperties(element, config, { ...cleared, [kindProp]: value });
    };

    const getOptions = () => options.map((o) => ({ value: o.value, label: translate(o.label) }));

    return SelectEntry({ element, id, label: translate(label), description: translateDescription(translate, label), getValue, setValue, getOptions });
  };
}
