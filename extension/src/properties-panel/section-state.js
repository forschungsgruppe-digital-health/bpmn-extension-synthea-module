/**
 * Remembers which sections of the group "Synthea" are open, per element, while the diagram is open.
 * It is not saved, and an import starts over. Every modeler has a service of its own, so two modelers
 * on one page do not share it, even when their elements have the same ids.
 *
 * The collapsible entry of the panel keeps its state to itself and reports no change, so the clicks
 * on its header are read in the container of the panel.
 */
const CONTAINER = '.bio-properties-panel-container';
const HEADER = '.bio-properties-panel-collapsible-entry-header';
const SECTION = '[data-entry-id^="synthea-section-"]';

/**
 * The service `syntheaSectionState`.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 */
export default function SyntheaSectionState(eventBus) {
  const open = new Map();
  let container = null;

  const onClick = (event) => {
    const section = event.target.closest?.(HEADER)?.closest(SECTION);
    if (!section) return;
    // the panel flips its state after this click handler ran
    setTimeout(() => open.set(section.getAttribute('data-entry-id'), section.classList.contains('open')), 0);
  };

  const listenTo = (next) => {
    if (next === container) return;
    container?.removeEventListener('click', onClick);
    container = next;
    container?.addEventListener('click', onClick);
  };

  /**
   * Was the section left open or closed?
   *
   * @param {string} id the `data-entry-id` of the section, which contains the id of the element
   * @returns {boolean|undefined} undefined while nobody has opened or closed it
   */
  this.isOpen = (id) => open.get(id);

  /**
   * Listens to the clicks in the panel a section is drawn in. The panel service does not give its
   * container away, so a section names it (section.js); a panel that is attached to another place
   * takes its container along.
   *
   * @param {Element} section the section
   */
  this.watch = (section) => listenTo(section.closest(CONTAINER));

  // A listener must not return a value: the event bus would stop the event there.
  eventBus.on('import.done', () => {
    open.clear();
  });
  eventBus.on('diagram.destroy', () => {
    listenTo(null);
  });
}

SyntheaSectionState.$inject = ['eventBus'];
