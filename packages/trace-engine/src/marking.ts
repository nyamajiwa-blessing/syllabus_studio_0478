import { columnKey, currentValue, OUTPUT_COLUMN, type TraceTable } from './trace';

/**
 * Leniency settings, so the app can match how a teacher (or a mark scheme) marks.
 * Teachers can change these; the defaults follow common Cambridge practice.
 */
export interface MarkOptions {
  /** Accept a value written again where it hasn't changed (expected: blank). */
  allowRepeats: boolean;
  /** Accept an OUTPUT value written one row above or below where it is expected. */
  outputRowTolerance: boolean;
}

export const DEFAULT_MARK_OPTIONS: MarkOptions = { allowRepeats: true, outputRowTolerance: true };

export type CellStatus =
  /** Matches the expected value. */
  | 'correct'
  /** A value where a different value (or nothing) was expected. */
  | 'wrong'
  /** Blank where a value was expected. */
  | 'missing'
  /** Blank, and blank was expected. */
  | 'blank'
  /** An unchanged value written again; accepted when repeats are allowed. */
  | 'repeat';

export interface ColumnMark {
  column: string;
  correct: boolean;
  /** The column's values in order, as the mark scheme lists them. */
  expected: string[];
  given: string[];
}

export interface TraceMark {
  /** One mark per fully correct column. */
  score: number;
  maxScore: number;
  columns: ColumnMark[];
  /** Status of every cell in the response, row by row. */
  cells: CellStatus[][];
}

/**
 * Compare two trace-table entries the way a marker would: ignore spaces at the
 * ends and quotes around text, treat 5 and 5.0 as equal, and TRUE/true as equal.
 */
export function sameValue(a: string, b: string): boolean {
  const x = normalise(a);
  const y = normalise(b);
  if (x === y) return true;
  if (isNumber(x) && isNumber(y)) return Number(x) === Number(y);
  if (/^(true|false)$/i.test(x) && /^(true|false)$/i.test(y)) return x.toLowerCase() === y.toLowerCase();
  return false;
}

function normalise(s: string): string {
  let t = s.trim().replace(/\s+/g, ' ');
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))) {
    t = t.slice(1, -1);
  }
  return t;
}

function isNumber(s: string): boolean {
  return /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s);
}

/** Drop consecutive duplicates, so a value written twice in a row counts once. */
function collapse(values: string[]): string[] {
  return values.filter((v, i) => i === 0 || !sameValue(v, values[i - 1] as string));
}

/**
 * Mark a completed trace table. Each column earns a mark when its values appear
 * in the right order (rows needn't line up exactly). Cells are also classified,
 * so the UI can show the learner where they went wrong.
 */
export function markTable(expected: TraceTable, response: readonly (readonly string[])[], options: MarkOptions = DEFAULT_MARK_OPTIONS): TraceMark {
  const columns: ColumnMark[] = expected.columns.map((column, c) => {
    let exp = expected.rows.flatMap((row) => (row[c] ? [row[c].value] : []));
    let given = response.flatMap((row) => {
      const v = (row[c] ?? '').trim();
      return v ? [v] : [];
    });
    if (options.allowRepeats) {
      exp = collapse(exp);
      given = collapse(given);
    }
    const correct = exp.length === given.length && exp.every((v, i) => sameValue(v, given[i] as string));
    return { column, correct, expected: exp, given };
  });

  const outputCol = expected.columns.findIndex((c) => columnKey(c) === columnKey(OUTPUT_COLUMN));
  const cells = response.map((row, r) =>
    expected.columns.map((_, c): CellStatus => {
      const given = (row[c] ?? '').trim();
      const exp = expected.rows[r]?.[c]?.value;
      if (!given) return exp === undefined ? 'blank' : columns[c]?.correct ? 'blank' : 'missing';
      if (columns[c]?.correct) return 'correct';
      if (exp !== undefined && sameValue(given, exp)) return 'correct';
      if (c === outputCol && options.outputRowTolerance) {
        const near = [expected.rows[r - 1]?.[c]?.value, expected.rows[r + 1]?.[c]?.value];
        if (near.some((v) => v !== undefined && sameValue(given, v))) return 'correct';
      }
      if (exp === undefined && options.allowRepeats && c !== outputCol) {
        const held = currentValue(expected, r, c);
        if (held !== undefined && sameValue(given, held)) return 'repeat';
      }
      return 'wrong';
    }),
  );

  const score = columns.filter((c) => c.correct).length;
  return { score, maxScore: columns.length, columns, cells };
}

export interface RowCheck {
  correct: boolean;
  cells: { status: CellStatus; expected?: string; line?: number }[];
}

/** Check one row against the expected table, for guided, row-by-row practice. */
export function checkRow(expected: TraceTable, row: number, given: readonly string[], options: MarkOptions = DEFAULT_MARK_OPTIONS): RowCheck {
  const cells = expected.columns.map((column, c) => {
    const exp = expected.rows[row]?.[c];
    const value = (given[c] ?? '').trim();
    let status: CellStatus;
    if (!value) status = exp ? 'missing' : 'blank';
    else if (exp && sameValue(value, exp.value)) status = 'correct';
    else if (!exp && options.allowRepeats && columnKey(column) !== columnKey(OUTPUT_COLUMN)) {
      const held = currentValue(expected, row - 1, c);
      status = held !== undefined && sameValue(value, held) ? 'repeat' : 'wrong';
    } else status = 'wrong';
    return { status, expected: exp?.value, line: exp?.line };
  });
  return { correct: cells.every((c) => c.status !== 'wrong' && c.status !== 'missing'), cells };
}
