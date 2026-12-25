/**
 * Lets the diagram break long names after an underscore. Synthea state names are identifiers such as
 * `Procedure: Brief_Examination` or `probability_of_lung_cancer`; the text layout of bpmn-js breaks
 * lines only at spaces and hyphens, so such a name was cut in the middle of a word
 * (`Brief_Examinat` / `ion`). This module puts a hair space (U+200A, a break opportunity that is
 * almost invisible) after every underscore in the text the diagram draws. It changes only what is
 * drawn: the names in the model, the XML and the converted modules stay as they are.
 */

const HAIR_SPACE = ' ';

/**
 * The text as drawn: a hair space after each underscore that is followed by more of the word.
 *
 * @param {string} text a name or the text of an annotation
 * @returns {string} the text with break opportunities after underscores (anything else unchanged)
 */
export function breakAfterUnderscores(text) {
  return typeof text === 'string' ? text.replace(/_(?=[^\s_])/g, `_${HAIR_SPACE}`) : text;
}

/**
 * Wraps the text renderer of bpmn-js, so labels, task names and annotations can break after an
 * underscore. The same text goes into the size of new external labels and annotations, so they fit.
 *
 * @param {import('bpmn-js/lib/draw/TextRenderer').default} textRenderer the bpmn-js text renderer (injected)
 */
export default function SyntheaLabelBreaks(textRenderer) {
  const textArgument = { createText: 0, getExternalLabelBounds: 1, getTextAnnotationBounds: 1 };
  for (const [name, index] of Object.entries(textArgument)) {
    const original = textRenderer[name];
    if (typeof original !== 'function') continue;
    textRenderer[name] = (...args) => {
      args[index] = breakAfterUnderscores(args[index]);
      return original.apply(textRenderer, args);
    };
  }
}

SyntheaLabelBreaks.$inject = ['textRenderer'];
