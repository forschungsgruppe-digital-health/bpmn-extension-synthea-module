// ESLint for the JavaScript of this repository (`npm run lint:js`, a step of `npm run validate`).
//
// The rules are the ones of bpmn.io (eslint-plugin-bpmn-io): what is almost certainly a bug (an
// unused import or variable, an undefined name, an import that does not resolve) and the formatting
// of the bpmn.io projects. Where this repository has formatted its code differently from the start,
// the rule is set to what the code does (see "the style of this repository" below), so the check
// keeps one style instead of asking for another one.
import bpmnIo from 'eslint-plugin-bpmn-io';
import globals from 'globals';

const NODE_FILES = [
  'tools/**',
  'extension/test/**',
  'extension/src/converter/cli.mjs',
  'extension/src/converter/write.mjs',
  'extension/lint/bpmnlint-plugin-synthea/**',
  'demo/vite.config.js',
  '*.config.mjs'
];
const BROWSER_FILES = [ 'extension/src/*.js', 'extension/src/properties-panel/**', 'demo/src/**', 'examples/consumer/src/**' ];
const COMMONJS_FILES = [ 'extension/lint/bpmnlint-plugin-synthea/**/*.js' ];

// The formatting rules of the bpmn.io configuration, to switch them off as a group.
const FORMATTING = [
  'array-bracket-spacing', 'indent', 'keyword-spacing', 'lines-around-comment', 'no-multi-spaces',
  'no-trailing-spaces', 'object-curly-spacing', 'quotes', 'semi', 'space-before-blocks',
  'space-before-function-paren', 'space-in-parens', 'space-infix-ops', 'spaced-comment'
];
const off = (rules) => Object.fromEntries(rules.map((rule) => [ rule, 'off' ]));

export default [
  {
    ignores: [
      'extension/lint/lint-config.js', // generated (npm run lint:pack)
      'site/**',
      '**/dist/**',
      'out/**',
      'docs-site/**' // a project of its own, with its own dependencies
    ]
  },

  // The code runs in Node and in the browser unless a block below says otherwise
  // (extension/src/converter and extension/src/core must not use the globals of either).
  ...bpmnIo.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' }
  },
  { files: NODE_FILES, languageOptions: { globals: globals.node } },
  { files: BROWSER_FILES, languageOptions: { globals: globals.browser } },

  // The modeler tests run in Node with the DOM of jsdom (extension/test/modeler/modeler.mjs).
  { files: [ 'extension/test/modeler/**' ], languageOptions: { globals: globals.browser } },

  // The test of the modeler page runs in Node; the functions it hands to the browser run in the page.
  { files: [ 'demo/test/**' ], languageOptions: { globals: { ...globals.node, ...globals.browser } } },

  // demo/vite.config.js defines it (`define`).
  { files: [ 'demo/src/**' ], languageOptions: { globals: { __SYNTHEA_VERSION__: 'readonly' } } },

  // ES modules: every import resolves and names its file with the extension.
  ...bpmnIo.configs.esm.map((config) => ({ ...config, ignores: COMMONJS_FILES })),
  {
    ignores: COMMONJS_FILES,
    rules: {
      // `virtual:` modules are made by demo/vite.config.js.
      'import-x/no-unresolved': [ 'error', { ignore: [ '^virtual:' ] } ],

      // Two heuristics about the name of a default import; they report `dagre.layout()` and a
      // variable called `config`.
      'import-x/no-named-as-default': 'off',
      'import-x/no-named-as-default-member': 'off'
    }
  },

  // bpm-plus-diagnostics is an optional dependency that needs Node.js 24: on Node.js 22 npm leaves it
  // out, and demo/vite.config.js then takes src/no-diagnostics.js in place of this file.
  {
    files: [ 'demo/src/diagnostics.js' ],
    rules: { 'import-x/no-unresolved': [ 'error', { ignore: [ '^@forschungsgruppe-digital-health/bpm-plus-diagnostics/' ] } ] }
  },

  // The consumer example imports the package by its name, which resolves once it is installed
  // there (npm run test:consumer).
  {
    files: [ 'examples/consumer/src/**' ],
    rules: { 'import-x/no-unresolved': [ 'error', { ignore: [ '^@forschungsgruppe-digital-health/bpmn-extension-synthea-module(/|$)' ] } ] }
  },

  // bpmnlint and its resolver are CommonJS without an export map; these files load them with
  // createRequire.
  {
    files: [ 'extension/test/lint-helper.mjs', 'extension/test/lint-config.test.mjs', 'tools/pack-lint-config.mjs' ],
    rules: { 'import-x/no-commonjs': 'off' }
  },

  // The lint plugin is CommonJS, as bpmnlint loads it.
  { files: COMMONJS_FILES, languageOptions: { sourceType: 'commonjs' } },

  // The style of this repository, where it differs from bpmn.io's: no blanks inside array
  // brackets, comments directly above the code they explain, `case` indented below `switch`.
  {
    rules: {
      'array-bracket-spacing': [ 'error', 'never' ],
      'lines-around-comment': 'off',
      'indent': [ 'error', 2, { SwitchCase: 1 } ]
    }
  },

  // tools/ comes from the template for the most part (tools/lib/template-files.json) and gets its
  // later changes from there (npm run template:update). Its formatting is the template's business:
  // a file must not be changed here to satisfy the linter. What can be a bug is still checked.
  { files: [ 'tools/**' ], rules: { ...off(FORMATTING), 'no-bitwise': 'off' } },

  // This file is written in the style of bpmn.io, whose configuration it uses.
  { files: [ 'eslint.config.mjs' ], rules: { 'array-bracket-spacing': [ 'error', 'always' ] } }
];
