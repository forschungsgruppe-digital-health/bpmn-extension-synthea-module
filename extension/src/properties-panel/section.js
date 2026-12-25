/**
 * A section of the group "Synthea": the collapsible entry of the properties panel.
 */
import { CollapsibleEntry } from '@bpmn-io/properties-panel';
import { cloneElement } from '@bpmn-io/properties-panel/preact';
import { useLayoutEffect, useRef } from '@bpmn-io/properties-panel/preact/hooks';
import { useService } from 'bpmn-js-properties-panel';

/**
 * The component of a section. Once drawn, it tells the service that remembers the open sections
 * (section-state.js) where it is.
 *
 * @param {object} props the entry, as `CollapsibleEntry` takes it
 * @returns {any} the section
 */
export function SectionEntry(props) {
  const sectionState = useService('syntheaSectionState');
  const ref = useRef(null);

  useLayoutEffect(() => {
    sectionState.watch(ref.current);
  }, [sectionState]);

  return cloneElement(CollapsibleEntry(props), { ref });
}
