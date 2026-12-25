/**
 * Shows or hides the text annotations of the diagram, and the dotted lines that tie them to their
 * elements. Only the view changes: the annotations stay in the model and in the saved file, and the
 * converter ignores them anyway. The switch "Show text annotations" sits in the properties panel of
 * the process (nothing selected). Hidden annotations cannot be clicked or selected.
 */

/** Marker on every text annotation and on the associations that end at one. */
export const ANNOTATION_MARKER = 'synthea-annotation';

/** Class on the canvas container while the annotations are hidden. */
export const HIDDEN_CLASS = 'synthea-hide-annotations';

/** Fired after the switch changed: `{ visible }`. */
export const ANNOTATIONS_CHANGED_EVENT = 'synthea.annotations.changed';

const STYLE_ID = 'synthea-annotation-visibility-style';

/**
 * Does the element belong to the annotations: a text annotation, or an association from or to one?
 *
 * @param {import('bpmn-js/lib/model/Types').Element|import('bpmn-js/lib/model/Types').Connection} element a diagram element
 * @returns {boolean} true for a text annotation and its association
 */
export function isAnnotationPart(element) {
  const type = element?.type;
  if (type === 'bpmn:TextAnnotation') return true;
  if (type !== 'bpmn:Association') return false;
  return element.source?.type === 'bpmn:TextAnnotation' || element.target?.type === 'bpmn:TextAnnotation';
}

/**
 * The service `syntheaAnnotationVisibility`.
 *
 * @param {import('diagram-js/lib/core/EventBus').default} eventBus the bpmn-js event bus (injected)
 * @param {import('diagram-js/lib/core/Canvas').default} canvas the bpmn-js canvas (injected)
 * @param {import('diagram-js/lib/core/ElementRegistry').default} elementRegistry the bpmn-js element registry (injected)
 * @param {import('diagram-js/lib/features/selection/Selection').default} selection the bpmn-js selection (injected)
 */
export default function SyntheaAnnotationVisibility(eventBus, canvas, elementRegistry, selection) {
  let visible = true;

  const doc = canvas.getContainer().ownerDocument;
  if (doc && !doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    // !important: diagram-js sets display: block inline on every element
    style.textContent = `.${HIDDEN_CLASS} .djs-element.${ANNOTATION_MARKER} { display: none !important; }`;
    doc.head.appendChild(style);
  }

  const mark = (element) => {
    if (isAnnotationPart(element)) canvas.addMarker(element, ANNOTATION_MARKER);
  };

  /**
   * Are the text annotations shown?
   *
   * @returns {boolean} true while they are shown
   */
  this.isVisible = () => visible;

  /**
   * Shows or hides the text annotations; a hidden one that was selected is deselected.
   *
   * @param {boolean} value true to show them
   */
  this.setVisible = (value) => {
    visible = !!value;
    canvas.getContainer().classList.toggle(HIDDEN_CLASS, !visible);
    if (!visible) {
      const rest = selection.get().filter((e) => !isAnnotationPart(e));
      if (rest.length !== selection.get().length) selection.select(rest);
    }
    eventBus.fire(ANNOTATIONS_CHANGED_EVENT, { visible });
  };

  // A listener must not return a value: the event bus would stop the event there.
  eventBus.on('import.done', () => {
    for (const element of elementRegistry.getAll()) mark(element);
  });
  eventBus.on(['shape.added', 'connection.added'], ({ element }) => {
    mark(element);
  });
  eventBus.on('connection.changed', ({ element }) => {
    if (isAnnotationPart(element)) canvas.addMarker(element, ANNOTATION_MARKER);
    else if (canvas.hasMarker(element, ANNOTATION_MARKER)) canvas.removeMarker(element, ANNOTATION_MARKER);
  });
}

SyntheaAnnotationVisibility.$inject = ['eventBus', 'canvas', 'elementRegistry', 'selection'];
