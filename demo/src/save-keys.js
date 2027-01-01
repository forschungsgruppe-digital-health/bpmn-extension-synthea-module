// Ctrl+S and Cmd+S. No DOM in here, so that extension/test/modeler/demo-save-keys.test.mjs can test it.

/** @param {KeyboardEvent} event */
export const isSaveKey = (event) => (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's';

/**
 * Saves while a name is typed on the canvas. That text field stops every key event, so this must listen
 * in the capture phase. It does nothing in all other cases: a field of the properties panel hands over
 * its text only after that phase.
 *
 * @param {KeyboardEvent} event
 * @param {object} directEditing the service `directEditing` of the modeler
 * @param {() => void} save
 */
export function saveWhileNaming(event, directEditing, save) {
  if (!isSaveKey(event) || !directEditing.isActive()) return;
  event.preventDefault();
  event.stopPropagation();
  directEditing.complete(); // the diagram takes the name
  save();
}
