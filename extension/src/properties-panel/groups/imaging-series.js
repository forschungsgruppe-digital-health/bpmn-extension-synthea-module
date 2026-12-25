/**
 * The section "Imaging Series" (`synthea:ImagingStudySeries`).
 */
import { isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { typeName } from '../../core/enums.mjs';
import { patternError } from '../../fieldValidation.js';
import { canHoldDetails } from '../elements.js';
import { makeTextEntry } from '../entries/text.js';
import { readsConfig } from '../state-type.js';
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
 * @type {import('../panel-types.js').Group}
 */
export const imagingSeriesGroup = {
  id: 'synthea-imaging-series',
  label: 'Imaging Series',
  appliesTo: (element) => canHoldDetails(element) && readsConfig(element, 'ImagingStudySeries'),
  entries: (element) => [
    { id: 'synthea-series-body-site-code', element, component: SeriesBodySiteCodeEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-body-site-display', element, component: SeriesBodySiteDisplayEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-modality-code', element, component: SeriesModalityCodeEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-modality-display', element, component: SeriesModalityDisplayEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-instance-title', element, component: SeriesInstanceTitleEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-sop-class-code', element, component: SeriesSopClassCodeEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-sop-class-display', element, component: SeriesSopClassDisplayEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-min', element, component: SeriesMinInstancesEntry, isEdited: isTextFieldEntryEdited },
    { id: 'synthea-series-max', element, component: SeriesMaxInstancesEntry, isEdited: isTextFieldEntryEdited }
  ]
};
