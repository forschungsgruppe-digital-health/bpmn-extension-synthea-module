// The JSDoc types of the extension's elements (extension/src/core/element-types.mjs) say the same as
// the descriptor (extension/model/synthea.json): a type or property that is only in one of them fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const descriptor = JSON.parse(readFileSync(join(root, 'extension/model/synthea.json'), 'utf8'));
const source = readFileSync(join(root, 'extension/src/core/element-types.mjs'), 'utf8');

// Every `@typedef {{ name?: type, ... }} Name` of a source text, as { Name: { name: type } }.
function objectTypes(text) {
  const types = {};
  for (const [, body, name] of text.matchAll(/@typedef \{\{([^}]*)\}\} (\w+)/g)) {
    const properties = body.replace(/^\s*\*/gm, '').split(',').map((p) => p.trim()).filter(Boolean);
    types[name] = Object.fromEntries(properties.map((p) => {
      const [, key, type] = /^'?([\w:]+)'?\?: (\S+)$/.exec(p) ?? assert.fail(`${name}: cannot read "${p}"`);
      return [key, type];
    }));
  }
  return types;
}

test('the reader finds the properties of a type on one line and on several', () => {
  assert.deepEqual(objectTypes('/** @typedef {{ a?: string, b?: C[] }} One */\n/**\n * @typedef {{\n *   \'x:Y\'?: Y[],\n *   c?: number\n * }} Two\n */\n/** @typedef {{ }} None */'), {
    One: { a: 'string', b: 'C[]' },
    Two: { 'x:Y': 'Y[]', c: 'number' },
    None: {}
  });
  assert.throws(() => objectTypes('/** @typedef {{ a: string }} One */'), /One: cannot read "a: string"/);
});

test('element-types.mjs has the types and properties of the descriptor', () => {
  const PRIMITIVES = { String: 'string', Boolean: 'boolean', Real: 'NumberValue', Integer: 'NumberValue' };
  const enumerations = descriptor.types.filter((t) => t.isEnum).map((t) => t.name);
  const typeOf = ({ type, isMany }) => `${enumerations.includes(type) ? 'string' : PRIMITIVES[type] ?? type}${isMany ? '[]' : ''}`;

  const elements = descriptor.types.filter((t) => !t.isEnum);
  const expected = Object.fromEntries(elements.map((t) => [t.name, Object.fromEntries((t.properties ?? []).map((p) => [p.name, typeOf(p)]))]));
  expected.ExtensionElements = Object.fromEntries(elements.map((t) => [`${descriptor.prefix}:${t.name}`, `${t.name}[]`]));
  assert.deepEqual(objectTypes(source), expected);
});
