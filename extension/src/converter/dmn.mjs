/**
 * DMN decision tables as the logic of a business rule task. Synthea does not run DMN, so each rule of
 * the table becomes a branch of a `conditional_transition` to a `SetAttribute` state with the rule's
 * output. Supported: one output, hit policy FIRST or UNIQUE (overlapping UNIQUE rules are not
 * detected), and the simple unary tests listed in `testsFor`.
 */
import { DmnModdle } from 'dmn-moddle';
import { first } from './ir.mjs';
import { whereOf } from './diagnostics.mjs';

/**
 * A `dmn:Decision` as dmn-moddle gives it, with the properties the converter reads.
 *
 * @typedef {object} DmnDecision
 * @property {string} id its id, which `synthea:decisionConfig` names
 * @property {DmnTable} [decisionLogic] what decides; only a `dmn:DecisionTable` can be converted
 */

/**
 * A `dmn:DecisionTable`.
 *
 * @typedef {object} DmnTable
 * @property {string} $type the kind of decision logic
 * @property {string} [hitPolicy] which of the matching rules counts, `UNIQUE` when it is not set
 * @property {{label?: string, inputExpression?: {text?: string}}[]} [input] the input columns
 * @property {{name?: string}[]} [output] the output columns
 * @property {{inputEntry?: {text?: string}[], outputEntry?: {text?: string}[]}[]} [rule] the rows
 */

/**
 * Reads the decisions of the DMN files.
 *
 * @param {{path: string, xml: string}[]} inputs the `.dmn` files
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages
 * @returns {Promise<Map<string, DmnDecision>>} the `dmn:Decision` elements by id
 */
export async function readDecisions(inputs, diag) {
  const decisions = new Map();
  for (const { path, xml } of inputs) {
    let root;
    try {
      ({ rootElement: root } = await new DmnModdle().fromXML(xml));
    } catch (err) {
      diag.error('DMN_PARSE_FAILED', `${path}: ${err.message}`);
      continue;
    }
    for (const element of root.drgElement ?? []) {
      if (element.$type !== 'dmn:Decision') continue;
      if (decisions.has(element.id)) diag.error('DMN_DECISION_DUPLICATE', `The decision id "${element.id}" exists in more than one place (${path}).`);
      decisions.set(element.id, element);
    }
  }
  return decisions;
}

const NUMBER = '-?\\d+(?:\\.\\d+)?';
const literal = (text) => {
  if (new RegExp(`^(${NUMBER}|true|false)$`).test(text)) return text;
  return /^"[^"]*"$/.test(text) ? text.slice(1, -1) : null;
};

// One input entry (a FEEL unary test) -> synthea:Condition-like objects, all of which must hold.
// Returns null when the test is not supported.
function testsFor(input, text, label) {
  if (text === '' || text === '-') return [];
  const comparison = text.match(new RegExp(`^(<=|>=|<|>)\\s*(${NUMBER})$`));
  const range = text.match(new RegExp(`^([\\[\\(])\\s*(${NUMBER})\\s*\\.\\.\\s*(${NUMBER})\\s*([\\]\\)])$`));
  const bounds = comparison
    ? [[comparison[1], comparison[2]]]
    : range && [[range[1] === '[' ? '>=' : '>', range[2]], [range[4] === ']' ? '<=' : '<', range[3]]];

  if (input === 'gender') {
    const gender = literal(text);
    return ['F', 'M'].includes(gender) ? [{ conditionType: 'Gender', gender }] : null;
  }
  // a lab value or vital sign, named by its LOINC code; the input label is the display text
  const loinc = input?.match(/^LOINC (\d+-\d)$/);
  if (loinc) {
    const observation = { conditionType: 'Observation', codeSystem: 'http://loinc.org', code: loinc[1], codeDisplay: label };
    return bounds && label ? bounds.map(([operator, value]) => ({ ...observation, operator, value })) : null;
  }
  if (input === 'age') {
    return bounds ? bounds.map(([operator, quantity]) => ({ conditionType: 'Age', operator, quantity, unit: 'years' })) : null;
  }
  const test = (operator, value) => ({ conditionType: 'Attribute', attribute: input, operator, value });
  if (text === 'null') return [test('is nil')];
  if (text === 'not(null)') return [test('is not nil')];
  if (bounds) return bounds.map(([operator, value]) => test(operator, value));
  const value = literal(text);
  return value === null ? null : [test('==', value)];
}

// The rules of a decision as {condition, attribute, value}, or null when the table cannot be converted.
function rulesOf(decision, report) {
  const table = decision.decisionLogic;
  if (table?.$type !== 'dmn:DecisionTable') return report('DMN_UNSUPPORTED', 'Only a decision table can be converted.');
  const hitPolicy = table.hitPolicy ?? 'UNIQUE';
  if (!['FIRST', 'UNIQUE'].includes(hitPolicy)) return report('DMN_UNSUPPORTED', `Hit policy ${hitPolicy} is not supported (FIRST or UNIQUE).`);
  if (table.output?.length !== 1 || !table.output[0].name) return report('DMN_UNSUPPORTED', 'The table needs exactly one output, with a name (the attribute to set).');
  const attribute = table.output[0].name;
  const inputs = (table.input ?? []).map((i) => i.inputExpression?.text?.trim());

  const rules = [];
  for (const [r, rule] of (table.rule ?? []).entries()) {
    const tests = [];
    for (const [i, entry] of (rule.inputEntry ?? []).entries()) {
      const text = entry.text?.trim() ?? '';
      const found = testsFor(inputs[i], text, table.input[i].label);
      if (!found) return report('DMN_UNSUPPORTED', `Rule ${r + 1}: the test "${text}" on "${inputs[i]}" is not supported.`);
      tests.push(...found);
    }
    const value = literal(rule.outputEntry?.[0]?.text?.trim() ?? '');
    if (value === null) return report('DMN_UNSUPPORTED', `Rule ${r + 1}: the output must be a number, true, false or a text in quotes.`);
    const condition = tests.length > 1 ? { conditionType: 'And', conditions: tests } : tests[0] ?? null;
    rules.push({ condition, attribute, value });
  }
  return rules.length ? rules : report('DMN_UNSUPPORTED', 'The table has no rules.');
}

/**
 * Replaces every business rule task that has a `synthea:decisionConfig` by a deciding state and one
 * `SetAttribute` state per rule. Changes `module` in place.
 *
 * @param {import('./ir.mjs').IrModule} module the IR module
 * @param {Map<string, DmnDecision>|undefined} decisions from `readDecisions`; undefined when the DMN files
 *   are not available (the lint), then the task only passes through
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages
 */
export function expandDecisions(module, decisions, diag) {
  for (const node of [...module.nodes.values()]) {
    const config = first(node.ext, 'synthea:DecisionConfig');
    if (!config || node.bpmnType !== 'bpmn:BusinessRuleTask') continue;
    const where = whereOf(module, node);
    const report = (code, message) => {
      diag.error(code, message, where);
      return null;
    };
    delete node.ext['synthea:DecisionConfig'];
    node.kind = 'gateway';

    if (!config.decisionRef) {
      report('DMN_DECISION_MISSING', 'synthea:decisionConfig needs a decisionRef (the id of the decision).');
      continue;
    }
    if (!decisions) continue;
    const decision = decisions.get(config.decisionRef);
    if (!decision) {
      report('DMN_DECISION_NOT_FOUND', `No decision "${config.decisionRef}" in the given files; pass the .dmn file along with the .bpmn files.`);
      continue;
    }
    if (node.outgoing.length !== 1) {
      report('DMN_TASK_FLOWS', 'A business rule task with a decision needs exactly one outgoing flow.');
      continue;
    }
    const rules = rulesOf(decision, report);
    if (!rules) continue;

    const [after] = node.outgoing;
    const successor = module.nodes.get(after.to);
    module.edges.splice(module.edges.indexOf(after), 1);
    successor.incoming = successor.incoming.filter((e) => e !== after);
    node.outgoing = [];

    const link = (from, to, data) => {
      const edge = { id: `${from.id}>${to.id}`, elementId: node.id, label: '', from: from.id, to: to.id, isDefault: false, condition: null, probability: null, ...data };
      module.edges.push(edge);
      from.outgoing.push(edge);
      to.incoming.push(edge);
    };

    let fallback = false;
    for (const [i, rule] of rules.entries()) {
      if (fallback) {
        diag.warn('DMN_RULE_UNREACHABLE', `Rule ${i + 1} and later can never match: an earlier rule matches every case.`, where);
        break;
      }
      const state = {
        id: `${node.id}_rule${i + 1}`, elementId: node.id, kind: 'task', bpmnType: 'bpmn:Task',
        label: `Rule ${i + 1}: ${rule.attribute} = ${rule.value}`,
        ext: {
          'synthea:StateTypeConfig': [{ stateType: 'SetAttribute' }],
          'synthea:SetAttributeConfig': [{ attribute: rule.attribute, value: rule.value }]
        },
        hasTimer: false, defaultFlow: null, incoming: [], outgoing: []
      };
      module.nodes.set(state.id, state);
      fallback = !rule.condition;
      link(node, state, { condition: rule.condition, isDefault: fallback });
      link(state, successor, {});
    }
    // no rule matches: go on without setting the attribute
    if (!fallback) link(node, successor, { isDefault: true });
  }
}
