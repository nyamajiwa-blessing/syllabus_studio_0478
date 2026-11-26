/**
 * Logic expressions as written in 0478 (syllabus 10.3), e.g. X = (A AND B) OR NOT C.
 *
 * Rules, matching Cambridge mark schemes:
 * - NOT has the highest precedence and applies to the next input or bracket.
 * - Different binary operators must be separated by brackets: A AND B OR C is rejected.
 * - A chain of the same associative operator (AND, OR, XOR) is allowed: A AND B AND C.
 *   NAND and NOR are not associative, so chains of them need brackets.
 */

export type GateType = 'NOT' | 'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR';
export type BinaryGate = Exclude<GateType, 'NOT'>;
export const BINARY_GATES: readonly BinaryGate[] = ['AND', 'OR', 'NAND', 'NOR', 'XOR'];
export const GATE_TYPES: readonly GateType[] = ['NOT', 'AND', 'OR', 'NAND', 'NOR', 'XOR'];

export type Expr =
  | { k: 'input'; name: string }
  | { k: 'not'; operand: Expr }
  | { k: 'gate'; op: BinaryGate; left: Expr; right: Expr };

export type Bit = 0 | 1;

export class ExpressionError extends Error {
  constructor(
    message: string,
    /** 0-based position in the text. */
    readonly at: number,
  ) {
    super(message);
    this.name = 'ExpressionError';
  }
}

export interface ParsedExpression {
  /** Output name from "X = …", if given. */
  output?: string;
  expr: Expr;
}

const ASSOCIATIVE = new Set<BinaryGate>(['AND', 'OR', 'XOR']);

interface Tok {
  t: 'name' | 'op' | 'not' | '(' | ')' | '=' | 'end';
  text: string;
  at: number;
}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /\s*(?:([A-Za-z]+)|([()=]))/y;
  let i = 0;
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) {
      const at = i + (src.slice(i).length - src.slice(i).trimStart().length);
      throw new ExpressionError(`Unexpected "${src[at]}"`, at);
    }
    const at = m.index + m[0].length - (m[1] ?? m[2] ?? '').length;
    if (m[1]) {
      const upper = m[1].toUpperCase();
      if (upper === 'NOT') out.push({ t: 'not', text: upper, at });
      else if ((BINARY_GATES as readonly string[]).includes(upper)) out.push({ t: 'op', text: upper, at });
      else if (m[1].length === 1) out.push({ t: 'name', text: upper, at });
      else throw new ExpressionError(`"${m[1]}" isn't an input or a gate. Inputs are single letters such as A, B, C.`, at);
    } else {
      out.push({ t: m[2] as '(' | ')' | '=', text: m[2] as string, at });
    }
    i = re.lastIndex;
  }
  out.push({ t: 'end', text: '', at: src.length });
  return out;
}

export function parseExpression(src: string): ParsedExpression {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos] as Tok;
  const next = () => toks[pos++] as Tok;

  let output: string | undefined;
  if (peek().t === 'name' && toks[pos + 1]?.t === '=') {
    output = next().text;
    next();
  }

  const operand = (): Expr => {
    const tok = next();
    if (tok.t === 'not') return { k: 'not', operand: operand() };
    if (tok.t === 'name') return { k: 'input', name: tok.text };
    if (tok.t === '(') {
      const inner = binary();
      const close = next();
      if (close.t !== ')') throw new ExpressionError('Missing )', close.at);
      return inner;
    }
    if (tok.t === 'end') throw new ExpressionError('The expression ends too early', tok.at);
    throw new ExpressionError(`Expected an input such as A, NOT, or (, but found "${tok.text}"`, tok.at);
  };

  const binary = (): Expr => {
    let left = operand();
    let first: BinaryGate | null = null;
    while (peek().t === 'op') {
      const opTok = next();
      const op = opTok.text as BinaryGate;
      if (first && op !== first) {
        throw new ExpressionError(`Use brackets when mixing ${first} and ${op}, e.g. (A ${first} B) ${op} C`, opTok.at);
      }
      if (first && !ASSOCIATIVE.has(op)) {
        throw new ExpressionError(`Use brackets with more than one ${op}, e.g. (A ${op} B) ${op} C`, opTok.at);
      }
      first = op;
      left = { k: 'gate', op, left, right: operand() };
    }
    return left;
  };

  const expr = binary();
  const end = peek();
  if (end.t !== 'end') {
    throw new ExpressionError(end.t === ')' ? 'There is a ) without a matching (' : `Unexpected "${end.text}"`, end.at);
  }
  return { output, expr };
}

/** Write an expression the way the exam does: binary sub-expressions in brackets, NOT before its operand. */
export function formatExpression(e: Expr, output?: string): string {
  const inner = (x: Expr, top: boolean): string => {
    switch (x.k) {
      case 'input':
        return x.name;
      case 'not':
        return `NOT ${x.operand.k === 'gate' ? `(${inner(x.operand, true)})` : inner(x.operand, false)}`;
      case 'gate': {
        // Same associative operator: no brackets needed, A AND B AND C.
        const side = (s: Expr) => {
          if (s.k !== 'gate') return inner(s, false);
          const chain = s === x.left && s.op === x.op && ASSOCIATIVE.has(x.op);
          return chain ? inner(s, true) : `(${inner(s, true)})`;
        };
        const text = `${side(x.left)} ${x.op} ${side(x.right)}`;
        return top ? text : `(${text})`;
      }
    }
  };
  const body = inner(e, true);
  return output ? `${output} = ${body}` : body;
}

export function evaluate(e: Expr, values: Readonly<Record<string, Bit>>): Bit {
  switch (e.k) {
    case 'input': {
      const v = values[e.name];
      if (v === undefined) throw new Error(`No value for input ${e.name}`);
      return v;
    }
    case 'not':
      return evaluate(e.operand, values) ? 0 : 1;
    case 'gate':
      return applyGate(e.op, evaluate(e.left, values), evaluate(e.right, values));
  }
}

export function applyGate(op: GateType, a: Bit, b: Bit = 0): Bit {
  switch (op) {
    case 'NOT':
      return a ? 0 : 1;
    case 'AND':
      return a && b ? 1 : 0;
    case 'OR':
      return a || b ? 1 : 0;
    case 'NAND':
      return a && b ? 0 : 1;
    case 'NOR':
      return a || b ? 0 : 1;
    case 'XOR':
      return a !== b ? 1 : 0;
  }
}

/** Inputs used, in alphabetical order. */
export function inputsOf(e: Expr): string[] {
  const set = new Set<string>();
  const walk = (x: Expr) => {
    if (x.k === 'input') set.add(x.name);
    else if (x.k === 'not') walk(x.operand);
    else {
      walk(x.left);
      walk(x.right);
    }
  };
  walk(e);
  return [...set].sort();
}

/** Number of gates, by type. */
export function gateCounts(e: Expr): Record<GateType, number> {
  const counts: Record<GateType, number> = { NOT: 0, AND: 0, OR: 0, NAND: 0, NOR: 0, XOR: 0 };
  const walk = (x: Expr) => {
    if (x.k === 'not') {
      counts.NOT++;
      walk(x.operand);
    } else if (x.k === 'gate') {
      counts[x.op]++;
      walk(x.left);
      walk(x.right);
    }
  };
  walk(e);
  return counts;
}

/**
 * A key that is equal for two expressions with the same structure: the same gates
 * connected the same way. Gate inputs may be swapped (every 0478 gate is
 * symmetric), chains of AND / OR / XOR may be grouped either way, and
 * NAND / NOR count the same as NOT (AND) / NOT (OR).
 */
export function structureKey(e: Expr): string {
  const key = (x: Expr): string => {
    switch (x.k) {
      case 'input':
        return x.name;
      case 'not':
        return `NOT(${key(x.operand)})`;
      case 'gate': {
        if (x.op === 'NAND') return `NOT(${key({ ...x, op: 'AND' })})`;
        if (x.op === 'NOR') return `NOT(${key({ ...x, op: 'OR' })})`;
        const operands: string[] = [];
        const collect = (y: Expr) => {
          if (y.k === 'gate' && y.op === x.op) {
            collect(y.left);
            collect(y.right);
          } else operands.push(key(y));
        };
        collect(x);
        return `${x.op}(${operands.sort().join(',')})`;
      }
    }
  };
  return key(e);
}
