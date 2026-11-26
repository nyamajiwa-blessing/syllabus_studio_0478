import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addGate,
  circuitToExpression,
  connect,
  createsCycle,
  emptyCircuit,
  evaluate,
  evaluateCircuit,
  expressionToCircuit,
  formatExpression,
  inputRows,
  inputsOf,
  markLogicTask,
  parseExpression,
  randomExpression,
  removeGate,
  structureKey,
  unusedGates,
  type BinaryGate,
  type Bit,
  type Expr,
  type LogicTask,
} from './index';

const parse = (s: string) => parseExpression(s).expr;
const table = (e: Expr, inputs = inputsOf(e)) => inputRows(inputs).map((r) => evaluate(e, r.values));

describe('expressions', () => {
  it('parses the exam form with an output name', () => {
    const p = parseExpression('X = (A AND B) OR NOT C');
    expect(p.output).toBe('X');
    expect(formatExpression(p.expr, p.output)).toBe('X = (A AND B) OR NOT C');
  });

  it('gives NOT the highest precedence', () => {
    expect(table(parse('NOT A AND B'))).toEqual(table(parse('(NOT A) AND B')));
    expect(formatExpression(parse('NOT (A OR B)'))).toBe('NOT (A OR B)');
  });

  it('rejects mixed operators without brackets, with a hint', () => {
    expect(() => parse('A AND B OR C')).toThrow('Use brackets when mixing AND and OR, e.g. (A AND B) OR C');
  });

  it('allows chains of AND, OR and XOR but not NAND or NOR', () => {
    expect(formatExpression(parse('A AND B AND C'))).toBe('A AND B AND C');
    expect(() => parse('A NAND B NAND C')).toThrow(/Use brackets with more than one NAND/);
  });

  it('reports bad input', () => {
    expect(() => parse('A AND')).toThrow(/ends too early/);
    expect(() => parse('(A AND B')).toThrow(/Missing \)/);
    expect(() => parse('A AND B)')).toThrow(/without a matching/);
    expect(() => parse('A PLUS B')).toThrow(/isn't an input or a gate/);
  });

  it('computes the six gates correctly', () => {
    const rows = (op: string) => table(parse(`A ${op} B`), ['A', 'B']);
    expect(rows('AND')).toEqual([0, 0, 0, 1]);
    expect(rows('OR')).toEqual([0, 1, 1, 1]);
    expect(rows('NAND')).toEqual([1, 1, 1, 0]);
    expect(rows('NOR')).toEqual([1, 0, 0, 0]);
    expect(rows('XOR')).toEqual([0, 1, 1, 0]);
    expect(table(parse('NOT A'), ['A'])).toEqual([1, 0]);
  });

  it('lists truth-table rows in the standard order 000 to 111', () => {
    expect(inputRows(['A', 'B', 'C']).map((r) => r.inputs.join(''))).toEqual(['000', '001', '010', '011', '100', '101', '110', '111']);
  });

  it('treats swapped inputs, regrouped chains and NAND = NOT AND as the same structure', () => {
    expect(structureKey(parse('B AND A'))).toBe(structureKey(parse('A AND B')));
    expect(structureKey(parse('(A AND B) AND C'))).toBe(structureKey(parse('A AND (B AND C)')));
    expect(structureKey(parse('A NAND B'))).toBe(structureKey(parse('NOT (A AND B)')));
    expect(structureKey(parse('A AND (B OR C)'))).not.toBe(structureKey(parse('(A AND B) OR (A AND C)')));
  });
});

describe('circuits', () => {
  it('evaluates a hand-built circuit and reads it back as an expression', () => {
    let c = emptyCircuit(['A', 'B']);
    c = addGate(c, 'AND', 100, 100);
    c = addGate(c, 'NOT', 220, 100);
    const [and, not] = c.gates;
    c = connect(c, { kind: 'input', name: 'A' }, { kind: 'gate', id: and!.id, index: 0 });
    c = connect(c, { kind: 'input', name: 'B' }, { kind: 'gate', id: and!.id, index: 1 });
    c = connect(c, { kind: 'gate', id: and!.id }, { kind: 'gate', id: not!.id, index: 0 });
    c = connect(c, { kind: 'gate', id: not!.id }, { kind: 'output' });
    expect(evaluateCircuit(c, { A: 1, B: 1 }).output).toBe(0);
    expect(evaluateCircuit(c, { A: 1, B: 0 }).output).toBe(1);
    const read = circuitToExpression(c);
    expect(read.ok && formatExpression(read.expr)).toBe('NOT (A AND B)');
    expect(c.gates.map((g) => g.label)).toEqual(['P', 'Q']);
  });

  it('explains what is missing from an incomplete circuit', () => {
    let c = addGate(emptyCircuit(['A', 'B']), 'OR', 100, 100);
    expect(circuitToExpression(c)).toEqual({ ok: false, problem: "The output X isn't connected to anything" });
    c = connect(c, { kind: 'gate', id: 'g1' }, { kind: 'output' });
    c = connect(c, { kind: 'input', name: 'A' }, { kind: 'gate', id: 'g1', index: 0 });
    expect(circuitToExpression(c)).toEqual({ ok: false, problem: "The bottom input of gate P (OR) isn't connected" });
    expect(evaluateCircuit(c, { A: 1, B: 0 }).output).toBeNull();
  });

  it('detects loops and unused gates, and removes wires with a gate', () => {
    let c = addGate(addGate(emptyCircuit(), 'NOT', 0, 0), 'NOT', 0, 0);
    c = connect(c, { kind: 'gate', id: 'g1' }, { kind: 'gate', id: 'g2', index: 0 });
    expect(createsCycle(c, { kind: 'gate', id: 'g2' }, 'g1')).toBe(true);
    c = connect(c, { kind: 'gate', id: 'g2' }, { kind: 'output' });
    expect(unusedGates(addGate(c, 'AND', 0, 0)).map((g) => g.id)).toEqual(['g3']);
    expect(removeGate(c, 'g2').output).toBeNull();
  });
});

// ---- property tests --------------------------------------------------------------------

const exprArb: fc.Arbitrary<Expr> = fc.letrec<{ expr: Expr }>((tie) => ({
  expr: fc.oneof(
    { depthSize: 'small', withCrossShrink: true },
    fc.constantFrom<Expr>({ k: 'input', name: 'A' }, { k: 'input', name: 'B' }, { k: 'input', name: 'C' }),
    fc.record({ k: fc.constant('not' as const), operand: tie('expr') }),
    fc.record({
      k: fc.constant('gate' as const),
      op: fc.constantFrom<BinaryGate>('AND', 'OR', 'NAND', 'NOR', 'XOR'),
      left: tie('expr'),
      right: tie('expr'),
    }),
  ),
})).expr;

describe('round trips (property tests)', () => {
  const inputs = ['A', 'B', 'C'];

  it('expression → text → expression keeps the structure and truth table', () => {
    fc.assert(
      fc.property(exprArb, (e) => {
        const back = parse(formatExpression(e));
        expect(structureKey(back)).toBe(structureKey(e));
        expect(table(back, inputs)).toEqual(table(e, inputs));
      }),
      { numRuns: 500 },
    );
  });

  it('expression → circuit → truth table → expression gives the same truth table and structure', () => {
    fc.assert(
      fc.property(exprArb, (e) => {
        const circuit = expressionToCircuit(e, inputs);
        const fromCircuit = inputRows(inputs).map((r) => evaluateCircuit(circuit, r.values).output);
        expect(fromCircuit).toEqual(table(e, inputs));
        const read = circuitToExpression(circuit);
        expect(read.ok).toBe(true);
        if (read.ok) expect(structureKey(read.expr)).toBe(structureKey(e));
      }),
      { numRuns: 500 },
    );
  });

  it('lays circuits out inside the canvas, left to right', () => {
    fc.assert(
      fc.property(exprArb, (e) => {
        const c = expressionToCircuit(e, inputs);
        for (const g of c.gates) {
          expect(g.x).toBeGreaterThanOrEqual(0);
          expect(g.y).toBeGreaterThanOrEqual(0);
          for (const s of g.inputs) {
            if (s?.kind === 'gate') expect(c.gates.find((x) => x.id === s.id)!.x).toBeLessThan(g.x);
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  it('random practice expressions use every input and are never constant', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const d of [1, 2, 3] as const) {
        const { inputs: ins, expr } = randomExpression(seed, d);
        expect(inputsOf(expr)).toEqual(ins);
        expect(new Set(table(expr, ins)).size).toBe(2);
      }
    }
  });
});

describe('marking', () => {
  const task = (source: LogicTask['source'], target: LogicTask['target'], expression: string): LogicTask => ({
    source,
    target,
    inputs: ['A', 'B', 'C'],
    outputName: 'X',
    expected: parse(expression),
  });

  it('gives full marks for a faithful answer', () => {
    const m = markLogicTask(task('statement', 'expression', '(A AND NOT B) OR C'), { kind: 'expression', text: 'X = C OR (NOT B AND A)' });
    expect(m).toMatchObject({ score: 2, maxScore: 2, equivalent: true, faithful: true });
  });

  it('gives one mark, with feedback, for a correct but simplified answer', () => {
    const t = task('statement', 'circuit', '(A AND NOT B) OR (C AND NOT B)');
    const m = markLogicTask(t, { kind: 'circuit', circuit: expressionToCircuit(parse('(A OR C) AND NOT B'), t.inputs) });
    expect(m).toMatchObject({ score: 1, equivalent: true, faithful: false });
    expect(m.feedback.join(' ')).toMatch(/without simplifying/);
  });

  it('gives no marks for a wrong answer and lists example rows', () => {
    const m = markLogicTask(task('expression', 'expression', 'A AND B'), { kind: 'expression', text: 'A OR B' });
    expect(m.score).toBe(0);
    expect(m.wrongRows.length).toBeGreaterThan(0);
    expect(m.feedback[1]).toMatch(/A = 0, B = 0, C = 1: should give 0, yours gives 1|A = 0, B = 1/);
  });

  it('accepts any correct answer when working from a truth table', () => {
    const t = task('table', 'expression', '(A AND NOT B) OR (C AND NOT B)');
    expect(markLogicTask(t, { kind: 'expression', text: '(A OR C) AND NOT B' })).toMatchObject({ score: 1, maxScore: 1, faithful: null });
  });

  it('marks a truth-table answer row by row', () => {
    const t = task('expression', 'table', 'A AND B');
    const correct = table(t.expected, t.inputs);
    expect(markLogicTask(t, { kind: 'table', outputs: correct }).score).toBe(1);
    const oneWrong = correct.map((v, i) => (i === 7 ? ((1 - v) as Bit) : v));
    expect(markLogicTask(t, { kind: 'table', outputs: oneWrong }).wrongRows).toEqual([7]);
  });

  it('explains expression errors and wrong output names', () => {
    expect(markLogicTask(task('statement', 'expression', 'A AND B'), { kind: 'expression', text: 'A AND B OR C' }).feedback[0]).toMatch(/brackets/);
    expect(markLogicTask(task('statement', 'expression', 'A AND B'), { kind: 'expression', text: 'Y = A AND B' }).feedback[0]).toMatch(/called X/);
  });
});
