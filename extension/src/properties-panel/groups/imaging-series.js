/**
 * The section "Imaging Series" (`synthea:ImagingStudySeries`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { patternError } from '../../fieldValidation.js';
import { makeTextEntry } from '../entries/text.js';
import { snomedCode } from '../validation.js';

const SERIES_TYPE = typeName('ImagingStudySeries');

const SeriesBodySiteCodeEntry = makeTextEntry(SERIES_TYPE, 'bodySiteCode', 'Body site code (SNOMED CT)', { check: snomedCode });
const SeriesBodySiteDisplayEntry = makeTextEntry(SERIES_TYPE, 'bodySiteDisplay', 'Body site display text');
const SeriesModalityCodeEntry = makeTextEntry(SERIES_TYPE, 'modalityCode', 'Modality code (DICOM, e.g. CT)', { check: (v) => patternError(v, 'dicomModality') });
const SeriesModalityDisplayEntry = makeTextEntry(SERIES_TYPE, 'modalityDisplay', 'Modality display text');
const SeriesInstanceTitleEntry = makeTextEntry(SERIES_TYPE, 'instanceTitle', 'Image title');
const SeriesSopClassCodeEntry = makeTextEntry(SERIES_TYPE, 'sopClassCode', 'SOP class code (DICOM)', { check: (v) => patternError(v, 'sopClass') });
const SeriesSopClassDisplayEntry = makeTextEntry(SERIES_TYPE, 'sopClassDisplay', 'SOP class display text');
const SeriesMinInstancesEntry = makeTextEntry(SERIES_TYPE, 'minInstances', 'Min. number of instances (optional)', { parse: parseInt });
const SeriesMaxInstancesEntry = makeTextEntry(SERIES_TYPE, 'maxInstances', 'Max. number of instances (optional)', { parse: parseInt });

/**
 * One series with one kind of image; further series can be added in the XML.
 *
 * @param {import('bpmn-js/lib/model/Types').Element} element the diagram element
 * @returns {import('../panel-types.js').Section} the section
 */
export function createImagingSeriesGroup(element) {
  const edited = isTextFieldEntryEdited;
  return {
    id: 'synthea-imaging-series',
    label: 'Imaging Series',
    entries: [
      { id: 'synthea-series-body-site-code', element, component: SeriesBodySiteCodeEntry, isEdited: edited },
      { id: 'synthea-series-body-site-display', element, component: SeriesBodySiteDisplayEntry, isEdited: edited },
      { id: 'synthea-series-modality-code', element, component: SeriesModalityCodeEntry, isEdited: edited },
      { id: 'synthea-series-modality-display', element, component: SeriesModalityDisplayEntry, isEdited: edited },
      { id: 'synthea-series-instance-title', element, component: SeriesInstanceTitleEntry, isEdited: edited },
      { id: 'synthea-series-sop-class-code', element, component: SeriesSopClassCodeEntry, isEdited: edited },
      { id: 'synthea-series-sop-class-display', element, component: SeriesSopClassDisplayEntry, isEdited: edited },
      { id: 'synthea-series-min', element, component: SeriesMinInstancesEntry, isEdited: edited },
      { id: 'synthea-series-max', element, component: SeriesMaxInstancesEntry, isEdited: edited }
    ]
  };
}
