import { toBinary, type Bit } from './convert';

export interface AdditionColumn {
  /** Place value of this column (1, 2, 4, …). */
  placeValue: number;
  a: Bit;
  b: Bit;
  carryIn: Bit;
  /** a + b + carry in (0 to 3). */
  total: number;
  bit: Bit;
  carryOut: Bit;
}

export interface AdditionResult {
  a: string;
  b: string;
  /** The result, the same width as the inputs (anything carried out of the last column is lost). */
  sum: string;
  /** Columns from right (least significant) to left. */
  columns: AdditionColumn[];
  /** A 1 carried out of the most significant column: the result doesn't fit. */
  overflow: boolean;
  /** The real total, which needs more bits than the register has when there is overflow. */
  trueSum: number;
}

/** Binary addition column by column, as in syllabus 1.1.4. */
export function addBinary(a: string, b: string): AdditionResult {
  if (a.length !== b.length || !/^[01]+$/.test(a + b)) throw new Error('Add two binary numbers of the same length');
  const width = a.length;
  const columns: AdditionColumn[] = [];
  let carry: Bit = 0;
  for (let i = width - 1; i >= 0; i--) {
    const x = Number(a[i]) as Bit;
    const y = Number(b[i]) as Bit;
    const total = x + y + carry;
    const column: AdditionColumn = { placeValue: 2 ** (width - 1 - i), a: x, b: y, carryIn: carry, total, bit: (total % 2) as Bit, carryOut: total >= 2 ? 1 : 0 };
    columns.push(column);
    carry = column.carryOut;
  }
  const sum = columns.map((c) => c.bit).reverse().join('');
  return { a, b, sum, columns, overflow: carry === 1, trueSum: parseInt(a, 2) + parseInt(b, 2) };
}

export type Direction = 'left' | 'right';

export interface ShiftResult {
  input: string;
  direction: Direction;
  places: number;
  result: string;
  /** The register after each single-place shift. */
  steps: string[];
  /** Bits that fell off the end, in the order they were lost. */
  lost: string;
  /** Left: multiply by 2^places. Right: divide by 2^places. */
  factor: number;
  /** The exact value the shift is meant to give (may not be a whole number, or may not fit). */
  exact: number;
  actual: number;
  /** No 1s were lost, so the result equals the exact multiplication or division. */
  accurate: boolean;
}

/** Logical shift (syllabus 1.1.5): bits move, those shifted out are lost, and 0s fill the gaps. */
export function logicalShift(bits: string, direction: Direction, places: number): ShiftResult {
  if (!/^[01]+$/.test(bits)) throw new Error('Shift a binary number');
  if (!Number.isInteger(places) || places < 0 || places > bits.length) throw new RangeError('Shift between 0 and the register width');
  const steps: string[] = [];
  let lost = '';
  let current = bits;
  for (let i = 0; i < places; i++) {
    if (direction === 'left') {
      lost += current[0];
      current = current.slice(1) + '0';
    } else {
      lost += current[current.length - 1];
      current = '0' + current.slice(0, -1);
    }
    steps.push(current);
  }
  const value = parseInt(bits, 2);
  const factor = 2 ** places;
  const exact = direction === 'left' ? value * factor : value / factor;
  const actual = parseInt(current, 2);
  return { input: bits, direction, places, result: current, steps, lost, factor, exact, actual, accurate: !lost.includes('1') };
}

/** Invert every bit. */
export function flip(bits: string): string {
  return bits.replace(/[01]/g, (b) => (b === '0' ? '1' : '0'));
}

/** Add 1 to a binary number (dropping any carry out), as used in two's complement. */
export function addOne(bits: string): AdditionResult {
  return addBinary(bits, toBinary(1, bits.length));
}
