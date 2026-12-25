/**
 * The shapes the properties panel works with, for JSDoc. This file holds no code.
 */

/**
 * The component of a field, a preact component that gets its entry as props.
 *
 * @typedef {(props: { element: any, id: string }) => any} EntryComponent
 */

/**
 * A field of a section. `isEdited` tells the panel whether the field holds a value.
 *
 * @typedef {{
 *   id: string,
 *   element: import('bpmn-js/lib/model/Types').Element,
 *   component: EntryComponent,
 *   isEdited?: (input: any) => boolean
 * }} Entry
 */

/**
 * A section of the group "Synthea" (groups/): on which elements it shows and which fields it has.
 * The id is part of the `data-entry-id` of the section, and SyntheaDiagnostics.js names the entries
 * by theirs. `appliesTo` gets the bpmn-js injector for a section that depends on a service.
 *
 * @typedef {{
 *   id: string,
 *   label: string | ((element: import('bpmn-js/lib/model/Types').Element) => string),
 *   appliesTo: (element: import('bpmn-js/lib/model/Types').Element, injector: import('didi').Injector) => boolean,
 *   entries: (element: import('bpmn-js/lib/model/Types').Element) => Entry[]
 * }} Group
 */

/** Only the types above. */
export {};
