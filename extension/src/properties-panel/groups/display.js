/**
 * The section "Display" of the process: the view of the whole diagram, shown when nothing is
 * selected.
 */
import { is } from 'bpmn-js/lib/util/ModelUtil';
import { ToggleSwitchEntry } from '@bpmn-io/properties-panel';
import { useService } from 'bpmn-js-properties-panel';

// Shows or hides the text annotations on the canvas (SyntheaAnnotationVisibility.js); the file keeps them.
// The switch reads the service when the panel draws it. Hiding changes no model data, so the panel
// is asked to draw again (propertiesPanel.providersChanged); otherwise the switch would keep its old look.
function ShowAnnotationsEntry(props) {
  const { element, id } = props;
  const translate = useService('translate');
  const eventBus = useService('eventBus');
  const visibility = useService('syntheaAnnotationVisibility');
  return ToggleSwitchEntry({
    element,
    id,
    label: translate('Show text annotations'),
    description: translate('Hides the text annotations and their dotted lines on the canvas. Only the view changes: the file keeps them, and the converter ignores them anyway.'),
    inline: true,
    getValue: () => visibility.isVisible(),
    setValue: (value) => {
      visibility.setVisible(value);
      eventBus.fire('propertiesPanel.providersChanged');
    }
  });
}

/**
 * The switch for the text annotations.
 *
 * @type {import('../panel-types.js').Group}
 */
export const displayGroup = {
  id: 'synthea-display',
  label: 'Display',
  appliesTo: (element, injector) => (is(element, 'bpmn:Process') || is(element, 'bpmn:Collaboration')) && !!injector.get('syntheaAnnotationVisibility', false),
  entries: (element) => [{ id: 'synthea-display-annotations', element, component: ShowAnnotationsEntry }]
};
