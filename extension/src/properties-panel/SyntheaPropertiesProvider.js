/**
 * The provider of the properties panel: one group "Synthea" with a collapsible section per
 * `synthea:` type, showing only the fields that fit the chosen state type and that the converter
 * accepts. The sections and their order are in groups/index.js; the short explanations under the
 * fields are in ../descriptions.js.
 */
import { PROBLEMS_ENTRY_ID } from '../SyntheaDiagnostics.js';
import { groupsFor } from './groups/index.js';
import { ProblemsEntry } from './problems.js';
import { SectionEntry } from './section.js';

const LOW_PRIORITY = 500;

// The panel marks the group as edited when a section has a value: a text, a ticked box or a
// chosen option. It hands over the first input of the section, from which the whole section is read.
function isSectionEdited(input) {
  const section = input && input.closest('.bio-properties-panel-collapsible-entry');

  if (!section) {
    return false;
  }

  return [...section.querySelectorAll('input, select, textarea')].some(
    (field) => (field.type === 'checkbox' ? field.checked : !!field.value)
  );
}

// A section as an entry of the group "Synthea" that opens and closes on its own. The id contains the
// id of the element, so every element has sections of its own and starts with the first one open until
// the user opens or closes one (section-state.js).
function sectionEntry(group, element, index, sectionState) {
  const id = `synthea-section-${group.id}@${element.id}`;
  return {
    id,
    component: SectionEntry,
    label: typeof group.label === 'function' ? group.label(element) : group.label,
    open: sectionState.isOpen(id) ?? index === 0,
    entries: group.entries(element),
    isEdited: isSectionEdited
  };
}

/**
 * Registers the provider with the properties panel. Its `getGroups` adds the group "Synthea" for
 * the selected element, so the panel shows a single entry instead of a long list; which sections it
 * holds depends on the BPMN type of the element and on the state type that is already set. Above them
 * is the list "Problems" of what the lint and the converter found on the element. An element without
 * sections gets the group only when it has problems already when the panel draws it.
 *
 * @param {{ registerProvider: (priority: number, provider: { getGroups: (element: import('bpmn-js/lib/model/Types').Element) => (groups: object[]) => object[] }) => void }} propertiesPanel
 *   the properties panel service (injected)
 * @param {import('didi').Injector} injector the bpmn-js injector (injected), to ask for the services a section needs
 * @param {{ isOpen: (id: string) => boolean|undefined }} sectionState which sections were left open (injected, section-state.js)
 */
export default function SyntheaPropertiesProvider(propertiesPanel, injector, sectionState) {
  this.getGroups = (element) => (groups) => {
    const sections = groupsFor(element, injector).map((group, index) => sectionEntry(group, element, index, sectionState));
    const diagnostics = injector.get('syntheaDiagnostics', false);
    const hasProblems = !!(diagnostics && diagnostics.messagesFor(element.id).length);

    if (sections.length || hasProblems) {
      groups.push({
        id: 'synthea',
        label: 'Synthea',
        shouldOpen: true,
        entries: [{ id: PROBLEMS_ENTRY_ID, element, component: ProblemsEntry }, ...sections]
      });
    }

    return groups;
  };

  propertiesPanel.registerProvider(LOW_PRIORITY, this);
}

SyntheaPropertiesProvider.$inject = ['propertiesPanel', 'injector', 'syntheaSectionState'];
