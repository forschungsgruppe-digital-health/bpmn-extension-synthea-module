/**
 * The enumerations and the type names of the extension, read from the moddle descriptor
 * (extension/model/synthea.json). The descriptor is the one place where a value is written down:
 * the properties panel, the converter and the lint rules ask this module and keep no list of their
 * own, so a value that is added to the descriptor is offered and accepted everywhere at once.
 *
 * No bpmn-js and no DOM: it runs in Node, in the browser and in the bundled lint configuration.
 */
import descriptor from '../../model/synthea.json' with { type: 'json' };

const ENUMERATIONS = new Map(
  descriptor.types.filter((t) => t.isEnum).map((t) => [t.name, Object.freeze(t.literalValues.map((v) => v.name))])
);
const TYPES = descriptor.types.filter((t) => !t.isEnum).map((t) => t.name);

/**
 * The values of an enumeration of the descriptor, in the order the descriptor lists them.
 *
 * @param {string} name the name of the enumeration, e.g. `EncounterClass`
 * @returns {readonly string[]} its values, e.g. `['wellness', 'ambulatory', ...]`
 * @throws {Error} when the descriptor has no enumeration of that name
 */
export function enumValues(name) {
  const values = ENUMERATIONS.get(name);
  if (!values) throw new Error(`The descriptor has no enumeration "${name}" (extension/model/synthea.json).`);
  return values;
}

/**
 * A table with one entry per value of an enumeration of the descriptor. This is how code keeps
 * something for each value (the fields of a condition type, the emitter of a state type): the keys
 * are compared with the descriptor when the module loads, so a value that is added to or removed
 * from the descriptor fails there, in every test and at the first use, and not later as a value
 * nobody handles.
 *
 * @template T
 * @param {string} name the name of the enumeration, e.g. `ConditionType`
 * @param {Record<string, T>} table one entry per value
 * @returns {Readonly<Record<string, T>>} the table, in the order of the descriptor
 * @throws {Error} when a value has no entry, or an entry is no value of the enumeration
 */
export function byValue(name, table) {
  const values = enumValues(name);
  const difference = [
    ...values.filter((value) => !Object.hasOwn(table, value)).map((value) => `"${value}" has no entry`),
    ...Object.keys(table).filter((key) => !values.includes(key)).map((key) => `"${key}" is not one of its values`)
  ];
  if (difference.length) {
    throw new Error(`A table with one entry per value of the enumeration ${name} differs from the descriptor (extension/model/synthea.json): ${difference.join(', ')}.`);
  }
  return Object.freeze(Object.fromEntries(values.map((value) => [value, table[value]])));
}

/**
 * The names of the types of the descriptor that are elements (not enumerations), in its order.
 *
 * @returns {string[]} e.g. `['DelayConfig', 'Condition', ...]`
 */
export const typeNames = () => [...TYPES];

/**
 * The qualified name of a type of the descriptor, as moddle and bpmn-js use it.
 *
 * @param {string} name the name of the type, e.g. `DelayConfig`
 * @returns {string} the name with the prefix of the extension, e.g. `synthea:DelayConfig`
 * @throws {Error} when the descriptor has no such type
 */
export function typeName(name) {
  if (!TYPES.includes(name)) throw new Error(`The descriptor has no type "${name}" (extension/model/synthea.json).`);
  return `${descriptor.prefix}:${name}`;
}
