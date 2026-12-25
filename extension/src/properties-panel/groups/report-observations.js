/**
 * The section "Report Observations": the single values a lab report (DiagnosticReport) contains
 * (`synthea:ReportObservation`). There can be a dozen or more, each with code, category, unit and a
 * value, so the panel only lists them; they are maintained as repeated synthea:reportObservation
 * elements in the XML (modeling guide, section 6). The values are a modeling decision and cannot be
 * derived from the LOINC code of the panel.
 */
import { getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { TextAreaEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';
import { typeName } from '../../core/enums.mjs';
import { canHoldDetails } from '../elements.js';
import { readsConfig } from '../state-type.js';

const REPORT_OBSERVATION_TYPE = typeName('ReportObservation');

function reportObservationSummary(element) {
  const values = getBusinessObject(element).extensionElements?.values ?? [];
  return values
    .filter((v) => v.$type === REPORT_OBSERVATION_TYPE)
    .map((o) => {
      const value = o.valueCode
        ? o.valueCodeDisplay
        : o.vitalSign
          ? `vital sign "${o.vitalSign}"`
          : o.valueShape === 'RANGE' ? `${o.value}–${o.valueHigh}` : o.value;
      return `${o.code} ${o.codeDisplay ?? ''} | ${o.unit ?? ''} | ${value ?? ''}`;
    });
}

function ReportObservationsEntry(props) {
  const { element, id } = props;
  const translate = useService('translate');
  const debounce = useService('debounceInput');

  const lines = reportObservationSummary(element);

  return TextAreaEntry({
    element,
    id,
    label: translate(`Contained observations (${lines.length}) — read-only, edit synthea:reportObservation in the XML`),
    getValue: () => lines.join('\n'),
    setValue: () => {},
    debounce,
    rows: Math.min(Math.max(lines.length, 3), 12),
    disabled: true
  });
}

/**
 * The list of the values, read-only.
 *
 * @type {import('../panel-types.js').Group}
 */
export const reportObservationsGroup = {
  id: 'synthea-report-observations',
  label: 'Report Observations',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'ReportObservation'),
  entries: (element) => [{ id: 'synthea-report-observations-list', element, component: ReportObservationsEntry }]
};
