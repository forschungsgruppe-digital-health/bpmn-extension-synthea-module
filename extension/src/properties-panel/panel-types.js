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
 * A section of the group "Synthea" as it is drawn for one element. The id is part of the
 * `data-entry-id` of the section, and SyntheaDiagnostics.js names the entries by theirs.
 *
 * @typedef {{ id: string, label: string, entries: Entry[] }} Section
 */

/** Only the types above. */
export {};
