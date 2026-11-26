import type { Bit } from './expression';

export interface TruthRow {
  /** Input values in column order, e.g. [0, 1, 1] for A = 0, B = 1, C = 1. */
  inputs: Bit[];
  values: Record<string, Bit>;
}

/** Every combination of input values, in the standard order 000, 001, … 111. */
export function inputRows(inputs: readonly string[]): TruthRow[] {
  const n = inputs.length;
  return Array.from({ length: 2 ** n }, (_, i) => {
    const bits = inputs.map((_, j) => ((i >> (n - 1 - j)) & 1) as Bit);
    return { inputs: bits, values: Object.fromEntries(inputs.map((name, j) => [name, bits[j] as Bit])) };
  });
}

/** Output column for a function of the inputs. */
export function outputColumn(inputs: readonly string[], f: (values: Record<string, Bit>) => Bit | null): (Bit | null)[] {
  return inputRows(inputs).map((r) => f(r.values));
}

/** Describe a row for feedback: "A = 1, B = 0, C = 1". */
export function describeRow(inputs: readonly string[], row: TruthRow): string {
  return inputs.map((name, j) => `${name} = ${row.inputs[j]}`).join(', ');
}
