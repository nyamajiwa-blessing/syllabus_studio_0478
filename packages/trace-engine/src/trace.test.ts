import { describe, expect, it } from 'vitest';
import { applyFix, buildTrace, checkFix, checkRow, markTable, sameValue, type TraceTable } from './index';

const TOTALLING = `DECLARE Total : INTEGER
DECLARE Count : INTEGER
DECLARE Number : INTEGER
Total ← 0
FOR Count ← 1 TO 4
    INPUT Number
    Total ← Total + Number
NEXT Count
OUTPUT Total`;

/** Table as plain strings ('' for blank), for readable expectations. */
const grid = (t: TraceTable) => t.rows.map((r) => r.map((c) => c?.value ?? ''));

describe('buildTrace', () => {
  it('builds a Cambridge-style table: values only when they change, OUTPUT column', () => {
    const { table, status, output } = buildTrace(TOTALLING, ['5', '12', '3', '8'], {
      columns: ['Count', 'Number', 'Total', 'OUTPUT'],
    });
    expect(status).toBe('finished');
    expect(output).toEqual(['28']);
    expect(grid(table)).toEqual([
      ['', '', '0', ''],
      ['1', '5', '5', ''],
      ['2', '12', '17', ''],
      ['3', '3', '20', ''],
      ['4', '8', '28', '28'],
    ]);
  });

  it('records the line that wrote each value', () => {
    const { table } = buildTrace(TOTALLING, ['5', '12', '3', '8'], { columns: ['Count', 'Number', 'Total', 'OUTPUT'] });
    expect(table.rows[1]?.map((c) => c?.line)).toEqual([5, 6, 7, undefined]);
  });

  it('can start rows only on repeats', () => {
    const { table } = buildTrace(TOTALLING, ['5', '12', '3', '8'], {
      columns: ['Count', 'Number', 'Total', 'OUTPUT'],
      newRow: 'repeat',
    });
    expect(grid(table)[0]).toEqual(['1', '5', '0', '']);
  });

  it('orders columns by first change when none are given, and shows array elements', () => {
    const { table } = buildTrace('DECLARE A : ARRAY[1:2] OF INTEGER\nA[2] ← 4\nA[1] ← A[2] * 2\nOUTPUT A[1]', []);
    expect(table.columns).toEqual(['A[2]', 'A[1]', 'OUTPUT']);
  });

  it('matches column names regardless of case and spaces', () => {
    const { table } = buildTrace('DECLARE G : ARRAY[1:2, 1:2] OF INTEGER\nG[1, 2] ← 3', [], { columns: ['g[1, 2]'] });
    expect(grid(table)).toEqual([['3']]);
  });

  it('reports programs that need more input', () => {
    const result = buildTrace(TOTALLING, ['5']);
    expect(result.status).toBe('awaiting-input');
  });
});

describe('marking', () => {
  const { table } = buildTrace(TOTALLING, ['5', '12', '3', '8'], { columns: ['Count', 'Number', 'Total', 'OUTPUT'] });

  it('compares values like a marker', () => {
    expect(sameValue(' 5 ', '5.0')).toBe(true);
    expect(sameValue('"Dara"', 'Dara')).toBe(true);
    expect(sameValue('true', 'TRUE')).toBe(true);
    expect(sameValue('dara', 'Dara')).toBe(false);
  });

  it('gives full marks for a perfect table', () => {
    const m = markTable(table, grid(table));
    expect(m.score).toBe(4);
    expect(m.cells.flat().every((s) => s === 'correct' || s === 'blank')).toBe(true);
  });

  it('marks each column on its sequence of values, even when rows are shifted', () => {
    const response = [
      ['', '', '0', ''],
      ['1', '5', '', ''],
      ['', '', '5', ''],
      ['2', '12', '17', ''],
      ['3', '3', '20', ''],
      ['4', '8', '28', ''],
      ['', '', '', '28'],
    ];
    const m = markTable(table, response);
    expect(m.score).toBe(4);
  });

  it('accepts repeated unchanged values when allowed', () => {
    const response = grid(table).map((r) => [...r]);
    (response[2] as string[])[0] = '2';
    (response[0] as string[])[0] = '';
    (response[3] as string[])[1] = '3';
    expect(markTable(table, response).score).toBe(4);
    const repeated = grid(table).map((r) => [...r]);
    (repeated[2] as string[])[3] = '';
    (repeated[1] as string[])[2] = '5';
    (repeated[2] as string[])[2] = '5';
    (repeated[2] as string[])[2] = '17';
    expect(markTable(table, repeated).score).toBe(4);
  });

  it('loses the mark for a column with a wrong value and flags the cell', () => {
    const response = grid(table).map((r) => [...r]);
    (response[3] as string[])[2] = '21';
    const m = markTable(table, response);
    expect(m.score).toBe(3);
    expect(m.columns.find((c) => c.column === 'Total')?.correct).toBe(false);
    expect(m.cells[3]?.[2]).toBe('wrong');
    expect(m.cells[4]?.[2]).toBe('correct');
  });

  it('flags missing values', () => {
    const response = grid(table).map((r) => [...r]);
    (response[4] as string[])[3] = '';
    const m = markTable(table, response);
    expect(m.cells[4]?.[3]).toBe('missing');
    expect(m.score).toBe(3);
  });

  it('accepts OUTPUT one row out, unless tolerance is off', () => {
    const response = grid(table).map((r) => [...r]);
    (response[4] as string[])[3] = '';
    (response[3] as string[])[3] = '28';
    expect(markTable(table, response).cells[3]?.[3]).toBe('correct');
    expect(markTable(table, response, { allowRepeats: true, outputRowTolerance: false }).cells[3]?.[3]).toBe('correct');
  });

  it('checks a single row for guided practice and gives the line behind each value', () => {
    expect(checkRow(table, 1, ['1', '5', '5', '']).correct).toBe(true);
    const wrong = checkRow(table, 1, ['1', '5', '0', '']);
    expect(wrong.correct).toBe(false);
    expect(wrong.cells[2]).toEqual({ status: 'wrong', expected: '5', line: 7 });
    expect(checkRow(table, 1, ['1', '5', '', '']).cells[2]?.status).toBe('missing');
  });
});

describe('fixing bugs', () => {
  const BUGGY = 'DECLARE Total : INTEGER\nDECLARE I : INTEGER\nTotal ← 0\nFOR I ← 1 TO 3\n    Total ← Total + 1\nNEXT I\nOUTPUT Total';
  const tests = [{ inputs: [], expectedOutput: ['6'] }];

  it('keeps indentation when the fix is typed without it', () => {
    expect(applyFix(BUGGY, 5, 'Total ← Total + I').split('\n')[4]).toBe('    Total ← Total + I');
  });

  it('passes a correct fix and fails a wrong one', () => {
    expect(checkFix(BUGGY, 5, 'Total ← Total + I', tests).passed).toBe(true);
    const wrong = checkFix(BUGGY, 5, 'Total ← Total + 3', tests);
    expect(wrong.passed).toBe(false);
    expect(wrong.runs[0]?.actual).toEqual(['9']);
  });

  it('reports a fix that does not compile', () => {
    const result = checkFix(BUGGY, 5, 'Total = Total + I', tests);
    expect(result.passed).toBe(false);
    expect(result.diagnostics[0]?.message).toMatch(/not =/);
  });
});
