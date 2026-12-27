// Where the undo history of the modeler stands. No DOM in here, so that
// extension/test/modeler/demo-unsaved.test.mjs can test it.

/**
 * The last change that is not undone, or -1 if there is none. Two calls give the same value only if the
 * diagram is the same. The index in the history would not do: after an undo, another change takes the
 * same index.
 *
 * @param {object} commandStack the service `commandStack` of the modeler
 * @returns {object | -1}
 */
export const historyPosition = (commandStack) => commandStack._stack[commandStack._stackIdx] ?? -1;
