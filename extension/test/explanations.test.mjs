// Every note and warning the converter can emit has a plain-language explanation,
// so the demo and the result page never show an unexplained message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { EXPLANATIONS } from '../src/converter/explanations.mjs';
import { offered } from '../src/core/state-types.mjs';

const dir = new URL('../src/converter/', import.meta.url);
const sources = readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== 'explanations.mjs');
const codes = new Set();
for (const f of sources) {
  const text = readFileSync(new URL(f, dir), 'utf8');
  for (const m of text.matchAll(/\b(?:diag|d)\.(?:warn|note)\(\s*'([A-Z_]+)'/g)) codes.add(m[1]);
}

test('the converter emits notes and warnings', () => {
  assert.ok(codes.size >= 10);
});

for (const code of codes) {
  test(`explanation for ${code}`, () => {
    const e = EXPLANATIONS[code];
    assert.ok(e, `add an entry for ${code} to extension/src/converter/explanations.mjs`);
    for (const k of ['what', 'why', 'fix']) assert.ok(e[k]?.length > 10, `${code}.${k}`);
  });
}

test('no explanation for a code the converter does not emit', () => {
  for (const code of Object.keys(EXPLANATIONS)) assert.ok(codes.has(code), `${code} is unused`);
});

test('the pages under docs/ call a message an error, a warning or a note as the converter does', () => {
  const levels = new Map();
  for (const f of sources) {
    for (const [, level, code] of readFileSync(new URL(f, dir), 'utf8').matchAll(/\.(error|warn|note)\(\s*'([A-Z_]+)'/g)) {
      levels.set(code, [...(levels.get(code) ?? []), level === 'warn' ? 'warning' : level]);
    }
  }
  const docs = new URL('../../docs/', import.meta.url);
  const wrong = [];
  for (const page of readdirSync(docs, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'))) {
    for (const [, level, code] of readFileSync(new URL(page, docs), 'utf8').matchAll(/\b(error|warning|note)\s+`([A-Z_]+)`/gi)) {
      const known = levels.get(code); // undefined for a code the converter passes on in a variable
      if (known && !known.includes(level.toLowerCase())) wrong.push(`docs/${page}: ${code} is no ${level}`);
    }
  }
  assert.deepEqual(wrong, []);
});

// `Encounter` and `EncounterEnd` are derived from the encounter fields and never drawn (ADR-0003).
test('no explanation asks to draw a state the modeler does not offer', () => {
  const drawable = offered();
  for (const [code, { fix }] of Object.entries(EXPLANATIONS)) {
    for (const [, state] of fix.matchAll(/\b(?:Put|Add|Draw|Insert|Place) (?:an?|the) ([A-Z][A-Za-z]+)\b/g)) {
      assert.ok(drawable.includes(state), `${code}: "${state}" is not a state type of the list State Type`);
    }
    assert.doesNotMatch(fix, /\*\*/, `${code}: the texts are shown as plain text`);
  }
});

test('TERMINAL_SYNTHESIZED says what the converter did: the note is only raised when it added the state', () => {
  assert.match(EXPLANATIONS.TERMINAL_SYNTHESIZED.why, /^The converter added one/);
});
