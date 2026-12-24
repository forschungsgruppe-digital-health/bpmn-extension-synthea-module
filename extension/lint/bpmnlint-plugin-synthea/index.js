module.exports = {
  configs: {
    all: {
      rules: {
        'synthea/probability-sum-valid': 'error',
        'synthea/negate-requires-condition': 'error',
        'synthea/guard-state-requires-guard-config': 'error',
        'synthea/guard-allow-requires-condition': 'error',
        'synthea/callsubmodule-requires-submodule-config': 'error',
        'synthea/delay-requires-shape': 'error',
        'synthea/encounter-reference-requires-condition-or-allergy-context': 'warn',
        'synthea/wellness-consistent-within-encounter': 'error',
        'synthea/counter-requires-action': 'error',
        'synthea/set-attribute-requires-attribute': 'error',
        'synthea/assign-to-attribute-requires-valid-state': 'warn',
        'synthea/delay-range-requires-high-value': 'error',
        'synthea/referenced-by-attribute-requires-valid-state': 'warn',
        'synthea/referenced-by-attribute-matches-assign': 'warn',
        'synthea/encounter-class-consistent-within-encounter': 'warn',
        'synthea/attribute-name-lower-snake-case': 'warn',
        'synthea/gateway-branches-require-condition-or-probability': 'warn',
        'synthea/encounter-code-complete-and-consistent': 'warn',
        'synthea/value-range-requires-high-value': 'warn',
        'synthea/careplan-activity-requires-code-and-display': 'warn',
        'synthea/state-code-complete': 'warn',
        'synthea/alternatives-not-mixed': 'warn',
        'synthea/inclusive-branches-require-condition-or-probability': 'warn',
        'synthea/unique-element-names': 'error',
        'synthea/exclusive-gateway-requires-default-flow': 'error',
        'synthea/time-unit-valid': 'error',
        'synthea/condition-values-valid': 'error',
        'synthea/number-ranges-plausible': 'warn',
        'synthea/number-ranges-valid': 'error',
        'synthea/code-format-plausible': 'warn',
        'synthea/no-delay-after-death': 'warn',
        'synthea/observation-condition-needs-observation': 'warn'
      }
    },
    // The converter's own checks (extension/src/converter), as lint. Needs this repository, so it is a config
    // of its own and not part of `all`; `.bpmnlintrc` here extends both.
    converter: {
      rules: {
        'synthea/converter-errors': 'error',
        'synthea/converter-warnings': 'warn'
      }
    }
  },
  rules: {
    'probability-sum-valid': './rules/probability-sum-valid',
    'negate-requires-condition': './rules/negate-requires-condition',
    'guard-state-requires-guard-config': './rules/guard-state-requires-guard-config',
    'guard-allow-requires-condition': './rules/guard-allow-requires-condition',
    'callsubmodule-requires-submodule-config': './rules/callsubmodule-requires-submodule-config',
    'delay-requires-shape': './rules/delay-requires-shape',
    'encounter-reference-requires-condition-or-allergy-context': './rules/encounter-reference-requires-condition-or-allergy-context',
    'wellness-consistent-within-encounter': './rules/wellness-consistent-within-encounter',
    'counter-requires-action': './rules/counter-requires-action',
    'set-attribute-requires-attribute': './rules/set-attribute-requires-attribute',
    'assign-to-attribute-requires-valid-state': './rules/assign-to-attribute-requires-valid-state',
    'delay-range-requires-high-value': './rules/delay-range-requires-high-value',
    'referenced-by-attribute-requires-valid-state': './rules/referenced-by-attribute-requires-valid-state',
    'referenced-by-attribute-matches-assign': './rules/referenced-by-attribute-matches-assign',
    'encounter-class-consistent-within-encounter': './rules/encounter-class-consistent-within-encounter',
    'attribute-name-lower-snake-case': './rules/attribute-name-lower-snake-case',
    'gateway-branches-require-condition-or-probability': './rules/gateway-branches-require-condition-or-probability',
    'encounter-code-complete-and-consistent': './rules/encounter-code-complete-and-consistent',
    'value-range-requires-high-value': './rules/value-range-requires-high-value',
    'careplan-activity-requires-code-and-display': './rules/careplan-activity-requires-code-and-display',
    'state-code-complete': './rules/state-code-complete',
    'alternatives-not-mixed': './rules/alternatives-not-mixed',
    'inclusive-branches-require-condition-or-probability': './rules/inclusive-branches-require-condition-or-probability',
    'unique-element-names': './rules/unique-element-names',
    'exclusive-gateway-requires-default-flow': './rules/exclusive-gateway-requires-default-flow',
    'time-unit-valid': './rules/time-unit-valid',
    'condition-values-valid': './rules/condition-values-valid',
    'number-ranges-plausible': './rules/number-ranges-plausible',
    'number-ranges-valid': './rules/number-ranges-valid',
    'code-format-plausible': './rules/code-format-plausible',
    'no-delay-after-death': './rules/no-delay-after-death',
    'observation-condition-needs-observation': './rules/observation-condition-needs-observation',
    'converter-errors': './rules/converter-errors',
    'converter-warnings': './rules/converter-warnings'
  }
};
