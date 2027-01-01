// White text on a color: the status of the conversion in the toolbar of the demo, the badge on the canvas
// (part of the package) and the headers in the graph. WCAG 2.2, criterion 1.4.3, asks for 4.5:1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderGraph } from '../../demo/src/gmf-graph.js';
import { STATE_TYPES } from '../src/core/state-types.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const channel = (hex) => {
  const c = parseInt(hex, 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (color) => {
  const [r, g, b] = color.slice(1).match(/../g).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastToWhite = (color) => 1.05 / (luminance(color) + 0.05);

/** Background colors of the rules whose selector starts with `prefix`, with the variables of the file filled in. */
function backgrounds(css, prefix) {
  const found = [];
  for (const [, selector, body] of css.matchAll(/^([^\n{]+?)\s*\{([^}]*)\}/gm)) {
    const value = selector.startsWith(prefix) && /background:\s*([^;]+);/.exec(body)?.[1].trim();
    if (!value) continue;
    const variable = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    const colors = variable ? [...css.matchAll(new RegExp(`${variable}:\\s*([^;]+);`, 'g'))].map((m) => m[1]) : [value];
    for (const color of colors) found.push([selector, color]);
  }
  return found;
}

function check(place, color) {
  assert.match(color, /^#[0-9a-f]{6}$/i, `${place}: a color this test can read`);
  const contrast = contrastToWhite(color);
  assert.ok(contrast >= 4.5, `${place}: white text on ${color} has ${contrast.toFixed(2)}:1`);
}

test('the formula: known values', () => {
  assert.equal(contrastToWhite('#ffffff'), 1);
  assert.equal(contrastToWhite('#000000'), 21);
  assert.equal(contrastToWhite('#767676').toFixed(2), '4.54');
});

test('status in the toolbar and badge on the canvas: white text has at least 4.5:1', () => {
  const status = backgrounds(read('demo/src/style.css'), '.toolbar .live-status');
  const badge = backgrounds(read('extension/src/converter-feedback.css'), '.synthea-issue-badge');
  assert.deepEqual([status.length, badge.length], [4, 2], 'every state of the two is found');
  for (const [selector, color] of [...status, ...badge]) check(selector, color);
});

test('header of every state type in the graph: white text has at least 4.5:1', () => {
  for (const type of Object.keys(STATE_TYPES)) {
    const { svg } = renderGraph({ states: { State: { type } } });
    const header = /height="14" rx="8" fill="([^"]+)"\/><text [^>]*fill="#fff"/.exec(svg);
    assert.ok(header, `${type} has a header with white text`);
    check(`header of ${type}`, header[1]);
  }
});
