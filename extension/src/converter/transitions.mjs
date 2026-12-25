/**
 * Table C of implicit-rules.md: outgoing sequence flows -> GMF transition.
 */
import { conditionToGmf, num } from './conditions.mjs';
import { elementOf, whereOf } from './diagnostics.mjs';

// 0.1 + 0.2 style float noise is not meaningful here.
const round = (n) => Math.round(n * 1e9) / 1e9;

/**
 * Table C of implicit-rules.md: turns the outgoing flows of a node into the GMF transition of its
 * state (`direct_transition`, `distributed_transition`, `conditional_transition`).
 *
 * @param {import('./ir.mjs').IrNode} node the IR node
 * @param {import('./ir.mjs').IrModule} module the IR module the node belongs to
 * @param {import('./diagnostics.mjs').Diagnostics} diag collects the messages (flows that mix probabilities and conditions, a missing default)
 * @returns {import('./emit.mjs').GmfTransition|null} the transition fields to merge into the state, null when the node has no outgoing flow
 */
export function buildTransition(node, module, diag) {
  const where = whereOf(module, node);
  const edges = node.outgoing;
  const target = (e) => module.nodes.get(e.to)?.stateName;

  if (edges.length === 0) return null;

  const withProb = edges.filter((e) => e.probability);
  const withCond = edges.filter((e) => e.condition);

  if (withProb.length && withCond.length) {
    diag.error(
      'TRANSITION_MIXED',
      'Outgoing flows mix probabilities and conditions; use one kind per element.',
      where
    );
    return null;
  }

  // distributed_transition ------------------------------------------------
  if (withProb.length) {
    const plain = edges.filter((e) => !e.probability);
    if (plain.length > 1) {
      diag.error('TRANSITION_PROBABILITY_MISSING', 'More than one outgoing flow has no probability.', where);
      return null;
    }
    // The last flow without a value receives the remainder (implicit-rules Table C).
    const ordered = [...withProb, ...plain];
    const fixedSum = withProb.reduce((s, e) => s + (num(e.probability.probability) ?? 0), 0);
    const distributed = ordered.map((e, i) => {
      const p = e.probability;
      let distribution;
      if (!p) distribution = round(1 - fixedSum);
      else {
        const hasFixed = p.probability !== undefined;
        const hasAttribute = !!p.probabilityAttribute;
        const kind = p.probabilityKind ?? (hasAttribute ? 'ATTRIBUTE' : 'FIXED');
        const here = { ...where, ...elementOf(e) };
        if (hasFixed && hasAttribute) {
          diag.error('TRANSITION_PROBABILITY_CONFLICT', 'probabilityConfig has both a probability and a probabilityAttribute; choose one.', here);
          distribution = 0;
        } else if (kind === 'ATTRIBUTE' && hasAttribute) {
          if (p.probabilityDefault === undefined) {
            diag.error('TRANSITION_PROBABILITY_DEFAULT', 'A probability read from an attribute needs a probabilityDefault (Synthea uses it when the attribute is not set).', here);
          }
          distribution = { attribute: p.probabilityAttribute, default: num(p.probabilityDefault) ?? 0 };
        } else if (kind === 'FIXED' && hasFixed) distribution = num(p.probability);
        else {
          diag.error('TRANSITION_PROBABILITY_EMPTY', `probabilityConfig (${kind}) has no ${kind === 'ATTRIBUTE' ? 'probabilityAttribute' : 'probability'}.`, here);
          distribution = 0;
        }
      }
      return { transition: target(e), distribution };
    });
    // With probabilities that come from attributes the sum is only known at run time. Synthea
    // gives whatever is left to the LAST branch, so the order of the flows matters, and a value
    // on the last branch itself is never used. Say so only then: a last branch without a value
    // is the remainder by design.
    const last = ordered[ordered.length - 1];
    const own = last.probability;
    if (ordered.some((e) => e.probability?.probabilityAttribute) && own) {
      const unused = own.probabilityAttribute ? `its own attribute "${own.probabilityAttribute}"` : `its own probability ${own.probability}`;
      diag.note(
        'DISTRIBUTION_REMAINDER',
        `Probabilities from attributes: the last branch (${target(last)}) receives whatever the others leave, so ${unused} is not used.`,
        where
      );
    }
    return { distributed_transition: distributed };
  }

  // conditional_transition ------------------------------------------------
  if (withCond.length) {
    const fallbacks = edges.filter((e) => !e.condition);
    const ordered = [...withCond];
    if (fallbacks.length > 1) {
      diag.error('TRANSITION_BRANCH_WITHOUT_CONDITION', 'More than one outgoing flow has no condition.', where);
      return null;
    }
    if (fallbacks.length === 1 && !fallbacks[0].isDefault) {
      diag.warn(
        'TRANSITION_FALLBACK_NOT_DEFAULT',
        `Flow ${fallbacks[0].id} has no condition and is not marked as the gateway's default flow; treated as the fallback.`,
        where
      );
    }
    ordered.push(...fallbacks); // fallback always last
    const out = ordered.map((e) => {
      if (!e.condition) return { transition: target(e) };
      const condition = conditionToGmf(e.condition, (msg, code = 'CONDITION_INVALID') =>
        diag.error(code, msg, { ...where, ...elementOf(e) })
      );
      return { condition, transition: target(e) };
    });
    if (!fallbacks.length) {
      diag.warn(
        'TRANSITION_NO_FALLBACK',
        'No fallback branch: if no condition matches, Synthea transitions to its default Terminal (lint rule exclusive-gateway-requires-default-flow).',
        where
      );
    }
    return { conditional_transition: out };
  }

  // direct_transition -------------------------------------------------------
  if (edges.length === 1) return { direct_transition: target(edges[0]) };

  diag.error(
    'TRANSITION_AMBIGUOUS',
    `${edges.length} outgoing flows without conditions or probabilities; add synthea:conditionConfig or synthea:probabilityConfig to each branch.`,
    where
  );
  return null;
}
