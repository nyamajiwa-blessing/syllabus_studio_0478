import { formatValue, runProgram, type Diagnostic, type ExecEvent } from '@ss/pseudocode-engine';

export const OUTPUT_COLUMN = 'OUTPUT';

/** A value written into a trace table, and the line of code that wrote it. */
export interface TraceCell {
  value: string;
  line: number;
}

export interface TraceTable {
  columns: string[];
  /** `null` is an empty cell: the variable didn't change at that point. */
  rows: (TraceCell | null)[][];
}

export type NewRowRule =
  /** Start a new row only when a column that already has a value in this row changes again. */
  | 'repeat'
  /** Also start a new row when writing to a column left of the last one written, so each row reads left to right in time. */
  | 'repeat-or-leftward';

export interface TraceOptions {
  /** Column order. When omitted, columns appear in the order variables first change, then OUTPUT. */
  columns?: readonly string[];
  newRow?: NewRowRule;
  /** Stop with an error if the table would be longer than this. */
  maxRows?: number;
}

export interface TraceResult {
  table: TraceTable;
  output: string[];
  /** 'finished', or why the trace is incomplete. */
  status: 'finished' | 'error' | 'awaiting-input';
  error?: Diagnostic | { message: string; line: number };
}

/** Normalised name used to match columns: case-insensitive, spaces ignored ("Num[1, 2]" = "num[1,2]"). */
export function columnKey(name: string): string {
  return name.replace(/\s+/g, '').toLowerCase();
}

function eventColumn(e: Extract<ExecEvent, { kind: 'assign' }>): string {
  return e.indices ? `${e.name}[${e.indices.join(',')}]` : e.name;
}

/**
 * Run a program with the given INPUT values and build its trace table, using the
 * convention in Cambridge mark schemes: a value is written only when it changes,
 * OUTPUT has its own column, and a new row starts when a column would be
 * written twice.
 */
export function buildTrace(source: string, inputs: readonly string[], options: TraceOptions = {}): TraceResult {
  const writes: { column: string; value: string; line: number }[] = [];
  const result = runProgram(source, inputs, {
    maxSteps: 50_000,
    maxOutputLines: 500,
    onEvent(e) {
      if (e.kind === 'assign') writes.push({ column: eventColumn(e), value: formatValue(e.value), line: e.line });
      else if (e.kind === 'output') writes.push({ column: OUTPUT_COLUMN, value: e.text, line: e.line });
    },
  });

  let columns: string[];
  if (options.columns) {
    columns = [...options.columns];
  } else {
    const seen = new Map<string, string>();
    for (const w of writes) {
      if (w.column !== OUTPUT_COLUMN && !seen.has(columnKey(w.column))) seen.set(columnKey(w.column), w.column);
    }
    columns = [...seen.values()];
    if (writes.some((w) => w.column === OUTPUT_COLUMN)) columns.push(OUTPUT_COLUMN);
  }

  const index = new Map(columns.map((c, i) => [columnKey(c), i]));
  const leftward = (options.newRow ?? 'repeat-or-leftward') === 'repeat-or-leftward';
  const maxRows = options.maxRows ?? 200;
  const rows: (TraceCell | null)[][] = [];
  let row: (TraceCell | null)[] | null = null;
  let last = -1;
  let tooLong = false;

  for (const w of writes) {
    const c = index.get(columnKey(w.column));
    if (c === undefined) continue;
    if (!row || row[c] || (leftward && c < last)) {
      if (rows.length >= maxRows) {
        tooLong = true;
        break;
      }
      row = new Array<TraceCell | null>(columns.length).fill(null);
      rows.push(row);
    }
    row[c] = { value: w.value, line: w.line };
    last = c;
  }

  const table = { columns, rows };
  if (tooLong) {
    return {
      table,
      output: result.output,
      status: 'error',
      error: { message: `The trace table would have more than ${maxRows} rows`, line: 1 },
    };
  }
  if (result.status === 'awaiting-input') {
    return {
      table,
      output: result.output,
      status: 'awaiting-input',
      error: { message: 'The program needs more INPUT values than were given', line: 1 },
    };
  }
  return { table, output: result.output, status: result.status, error: result.error };
}

/** The value a column holds at `row`: the most recent value written at or above it. */
export function currentValue(table: TraceTable, row: number, col: number): string | undefined {
  for (let r = Math.min(row, table.rows.length - 1); r >= 0; r--) {
    const cell = table.rows[r]?.[col];
    if (cell) return cell.value;
  }
  return undefined;
}
