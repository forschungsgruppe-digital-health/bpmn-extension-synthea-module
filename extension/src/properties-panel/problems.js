/**
 * The list "Problems" above the sections: what the lint and the converter found on the element
 * (SyntheaDiagnostics.js).
 */
import { useService } from 'bpmn-js-properties-panel';
import { jsx, jsxs } from '@bpmn-io/properties-panel/preact/jsx-runtime';

const SEVERITY_CLASS = { error: 'bio-properties-panel-error', warning: 'bio-properties-panel-warning', info: 'bio-properties-panel-info' };
const SOURCE_LABEL = { lint: 'Lint', converter: 'Converter' };

/**
 * The component of the list, most severe first. Messages that belong to one field are also shown
 * under that field (SyntheaDiagnostics.js). It shows nothing while there is nothing.
 *
 * @param {{ element: any, id: string }} props the entry
 * @returns {any} the list, or null
 */
export function ProblemsEntry(props) {
  const { element, id } = props;
  const diagnostics = useService('syntheaDiagnostics');
  const translate = useService('translate');
  const rank = { error: 2, warning: 1, info: 0 };
  const messages = [...(diagnostics ? diagnostics.messagesFor(element.id) : [])].sort((a, b) => rank[b.severity] - rank[a.severity]);
  if (!messages.length) return null;
  return jsxs('div', {
    class: 'bio-properties-panel-entry synthea-problems',
    'data-entry-id': id,
    children: [
      jsx('div', { class: 'bio-properties-panel-label', children: `${translate('Problems')} (${messages.length})` }),
      ...messages.map((m) => jsx('div', {
        class: SEVERITY_CLASS[m.severity] || SEVERITY_CLASS.error,
        children: jsx('span', {
          class: 'bio-properties-panel-error-message bio-properties-panel-diagnostic-message',
          title: m.code,
          children: `${translate(SOURCE_LABEL[m.source] || m.source)}: ${m.message}`
        })
      }))
    ]
  });
}
