/**
 * The properties panel of the extension: the provider that adds the group "Synthea", and the service
 * that remembers which of its sections are open.
 */
export { default } from './SyntheaPropertiesProvider.js';

/** The service `syntheaSectionState`, which the provider needs. */
export { default as SyntheaSectionState } from './section-state.js';
