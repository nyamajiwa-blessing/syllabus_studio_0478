import { circuitToExpression, type Circuit } from './circuit';
import {
  evaluate,
  ExpressionError,
  formatExpression,
  gateCounts,
  inputsOf,
  parseExpression,
  structureKey,
  type Bit,
  type Expr,
  type GateType,
} from './expression';
import { describeRow, inputRows } from './truth-table';

/** The four ways a logic problem can be given (syllabus 10.3). */
export type Representation = 'statement' | 'expression' | 'circuit' | 'table';
export type Target = Exclude<Representation, 'statement'>;

export interface LogicTask {
  source: Representation;
  target: Target;
  inputs: string[];
  outputName: string;
  /** The model answer. */
  expected: Expr;
  /** Problem statement, when the source is a statement. */
  statement?: string;
}

export type LogicAnswer =
  | { kind: 'expression'; text: string }
  | { kind: 'circuit'; circuit: Circuit }
  | { kind: 'table'; outputs: readonly (Bit | null)[] };

export interface LogicMark {
  score: number;
  maxScore: number;
  /** Gives the same output as the model answer for every row. */
  equivalent: boolean;
  /** Has the same gate structure as the model answer (null when structure isn't marked). */
  faithful: boolean | null;
  feedback: string[];
  /** Rows (by index) where the answer's output is wrong. */
  wrongRows: number[];
}

/**
 * Structure is marked when converting from a statement, expression or circuit
 * into a circuit or expression: the syllabus asks for the circuit "as given",
 * without simplifying. From a truth table any correct answer is fine.
 */
export function structureMarked(task: Pick<LogicTask, 'source' | 'target'>): boolean {
  return task.source !== 'table' && task.target !== 'table';
}

export function maxScoreFor(task: Pick<LogicTask, 'source' | 'target'>): number {
  return structureMarked(task) ? 2 : 1;
}

export function markLogicTask(task: LogicTask, answer: LogicAnswer): LogicMark {
  const maxScore = maxScoreFor(task);
  const rows = inputRows(task.inputs);
  const expectedOut = rows.map((r) => evaluate(task.expected, r.values));
  const fail = (feedback: string[], wrongRows: number[] = []): LogicMark => ({
    score: 0,
    maxScore,
    equivalent: false,
    faithful: structureMarked(task) ? false : null,
    feedback,
    wrongRows,
  });

  if (answer.kind === 'table') {
    const wrongRows = rows.flatMap((_, i) => (answer.outputs[i] === expectedOut[i] ? [] : [i]));
    const blanks = answer.outputs.filter((o) => o === null || o === undefined).length;
    if (wrongRows.length === 0) return { score: maxScore, maxScore, equivalent: true, faithful: null, feedback: ['Every row is correct.'], wrongRows };
    const feedback = [`${wrongRows.length} of ${rows.length} rows ${wrongRows.length === 1 ? 'is' : 'are'} wrong or blank.`];
    if (blanks > 0) feedback.push(`Fill in every row of the ${task.outputName} column.`);
    return fail(feedback, wrongRows);
  }

  let given: Expr;
  if (answer.kind === 'expression') {
    if (!answer.text.trim()) return fail(['Write an expression first.']);
    try {
      const parsed = parseExpression(answer.text);
      if (parsed.output && parsed.output !== task.outputName) {
        return fail([`The output is called ${task.outputName}, not ${parsed.output}.`]);
      }
      given = parsed.expr;
    } catch (e) {
      if (e instanceof ExpressionError) return fail([e.message]);
      throw e;
    }
  } else {
    const read = circuitToExpression(answer.circuit);
    if (!read.ok) return fail([read.problem]);
    given = read.expr;
  }

  const unknown = inputsOf(given).filter((n) => !task.inputs.includes(n));
  if (unknown.length > 0) {
    return fail([`This problem only has the inputs ${task.inputs.join(', ')}; ${unknown.join(', ')} isn't one of them.`]);
  }

  const givenOut = rows.map((r) => evaluate(given, r.values));
  const wrongRows = rows.flatMap((_, i) => (givenOut[i] === expectedOut[i] ? [] : [i]));
  const what = answer.kind === 'circuit' ? 'circuit' : 'expression';

  if (wrongRows.length > 0) {
    const examples = wrongRows.slice(0, 3).map((i) => {
      const row = rows[i];
      return row ? `${describeRow(task.inputs, row)}: should give ${expectedOut[i]}, yours gives ${givenOut[i]}` : '';
    });
    return fail([`Your ${what} gives the wrong output for ${wrongRows.length} of ${rows.length} rows, for example:`, ...examples], wrongRows);
  }

  if (!structureMarked(task)) {
    return { score: maxScore, maxScore, equivalent: true, faithful: null, feedback: [`Correct: your ${what} gives the right output for every row.`], wrongRows };
  }

  const faithful = structureKey(given) === structureKey(task.expected);
  if (faithful) {
    return { score: maxScore, maxScore, equivalent: true, faithful, feedback: [`Correct: your ${what} matches the ${sourceName(task.source)} gate for gate.`], wrongRows };
  }
  return {
    score: 1,
    maxScore,
    equivalent: true,
    faithful,
    feedback: [
      `Your ${what} gives the right output for every row, but it isn't built the way the ${sourceName(task.source)} describes.`,
      `The exam asks for it exactly as given, without simplifying. Yours uses ${describeGates(given)}; the ${sourceName(task.source)} needs ${describeGates(task.expected)}.`,
    ],
    wrongRows,
  };
}

function sourceName(r: Representation): string {
  return r === 'statement' ? 'statement' : r === 'expression' ? 'expression' : r === 'circuit' ? 'circuit' : 'truth table';
}

export function describeGates(e: Expr): string {
  const counts = gateCounts(e);
  const parts = (Object.entries(counts) as [GateType, number][]).filter(([, n]) => n > 0).map(([t, n]) => `${n} ${t}`);
  return parts.length ? parts.join(', ') : 'no gates';
}

/** The model answer as text, e.g. "X = (A AND B) OR NOT C". */
export function modelAnswer(task: LogicTask): string {
  return formatExpression(task.expected, task.outputName);
}
