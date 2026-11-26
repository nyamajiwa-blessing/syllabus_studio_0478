import { createRng, type Difficulty } from '@ss/question-engine';
import { evaluate, type BinaryGate, type Expr } from './expression';
import { inputRows } from './truth-table';

export interface GeneratedExpression {
  inputs: string[];
  expr: Expr;
}

const SETTINGS: Record<Difficulty, { inputs: string[]; extraNots: [number, number]; ops: BinaryGate[] }> = {
  1: { inputs: ['A', 'B'], extraNots: [0, 1], ops: ['AND', 'OR'] },
  2: { inputs: ['A', 'B', 'C'], extraNots: [0, 1], ops: ['AND', 'OR', 'NAND', 'NOR'] },
  3: { inputs: ['A', 'B', 'C'], extraNots: [1, 2], ops: ['AND', 'OR', 'NAND', 'NOR', 'XOR'] },
};

/**
 * A random expression using every input once, with a few NOT gates, from a seed.
 * Expressions whose output is always 0 or always 1 are skipped: they make poor questions.
 */
export function randomExpression(seed: number, difficulty: Difficulty): GeneratedExpression {
  const rng = createRng(seed);
  const { inputs, extraNots, ops } = SETTINGS[difficulty];

  for (let attempt = 0; attempt < 50; attempt++) {
    let nodes: Expr[] = rng.shuffle(inputs).map((name) => ({ k: 'input', name }));
    let nots = rng.int(extraNots[0], extraNots[1]);

    const maybeNot = (e: Expr): Expr => {
      if (nots > 0 && e.k !== 'not' && rng.next() < 0.5) {
        nots--;
        return { k: 'not', operand: e };
      }
      return e;
    };

    nodes = nodes.map(maybeNot);
    while (nodes.length > 1) {
      const i = rng.int(0, nodes.length - 2);
      const left = nodes[i] as Expr;
      const right = nodes[i + 1] as Expr;
      nodes.splice(i, 2, maybeNot({ k: 'gate', op: rng.pick(ops), left, right }));
    }
    let expr = nodes[0] as Expr;
    if (nots > 0 && expr.k !== 'not') expr = { k: 'not', operand: expr };

    const outputs = new Set(inputRows(inputs).map((r) => evaluate(expr, r.values)));
    if (outputs.size === 2) return { inputs, expr };
  }
  return { inputs, expr: { k: 'gate', op: 'AND', left: { k: 'input', name: 'A' }, right: { k: 'input', name: 'B' } } };
}
