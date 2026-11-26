import type { BaseType, BinaryOp } from './ast';

/** A runtime value. Types are tracked, so 4.0 stays REAL and "/" always gives REAL. */
export type Value =
  | { type: 'INTEGER' | 'REAL'; v: number }
  | { type: 'STRING' | 'CHAR'; v: string }
  | { type: 'BOOLEAN'; v: boolean };

/** Thrown by value operations; the evaluator adds the line number. */
export class ValueError extends Error {}

export const int = (v: number): Value => ({ type: 'INTEGER', v });
export const real = (v: number): Value => ({ type: 'REAL', v });
export const str = (v: string): Value => ({ type: 'STRING', v });
export const bool = (v: boolean): Value => ({ type: 'BOOLEAN', v });

export function isNumeric(val: Value): val is { type: 'INTEGER' | 'REAL'; v: number } {
  return val.type === 'INTEGER' || val.type === 'REAL';
}

export function isText(val: Value): val is { type: 'STRING' | 'CHAR'; v: string } {
  return val.type === 'STRING' || val.type === 'CHAR';
}

/** How a value appears in OUTPUT, files and the variables panel. */
export function formatValue(val: Value): string {
  switch (val.type) {
    case 'INTEGER':
      return String(val.v);
    case 'REAL':
      // Hide binary floating-point noise: 0.1 + 0.2 shows as 0.3.
      return String(Number(val.v.toPrecision(12)));
    case 'BOOLEAN':
      return val.v ? 'TRUE' : 'FALSE';
    default:
      return val.v;
  }
}

/** A value as it would be written in pseudocode, for error messages. */
export function describeValue(val: Value): string {
  if (val.type === 'STRING') return `the STRING "${val.v}"`;
  if (val.type === 'CHAR') return `the CHAR '${val.v}'`;
  return `the ${val.type} ${formatValue(val)}`;
}

/**
 * Convert a value for storing in a variable of `type`.
 * Widening is allowed (INTEGER → REAL, CHAR → STRING); anything that would lose information is an error.
 */
export function convertForStore(val: Value, type: BaseType, name: string): Value {
  if (val.type === type) return val;
  if (type === 'REAL' && val.type === 'INTEGER') return real(val.v);
  if (type === 'STRING' && val.type === 'CHAR') return str(val.v);
  if (type === 'INTEGER' && val.type === 'REAL') {
    throw new ValueError(
      `Can't store ${describeValue(val)} in the INTEGER ${name}. Use DIV for whole-number division, or declare ${name} as REAL.`,
    );
  }
  if (type === 'CHAR' && val.type === 'STRING') {
    throw new ValueError(`Can't store ${describeValue(val)} in the CHAR ${name}: a CHAR holds one character, written in single quotes.`);
  }
  throw new ValueError(`Can't store ${describeValue(val)} in ${name}, which is ${article(type)} ${type}`);
}

/** Convert text typed at an INPUT prompt (or read from a file) to the target's type. */
export function parseInputAs(text: string, type: BaseType, name: string): Value {
  const t = text.trim();
  switch (type) {
    case 'INTEGER':
      if (/^[+-]?\d+$/.test(t)) return int(Number(t));
      throw new ValueError(`${name} is an INTEGER, so it needs a whole number, but the input was "${text}"`);
    case 'REAL':
      if (/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(t)) return real(Number(t));
      throw new ValueError(`${name} is a REAL, so it needs a number, but the input was "${text}"`);
    case 'BOOLEAN':
      if (/^true$/i.test(t)) return bool(true);
      if (/^false$/i.test(t)) return bool(false);
      throw new ValueError(`${name} is a BOOLEAN, so the input must be TRUE or FALSE, but it was "${text}"`);
    case 'CHAR':
      if ([...text].length === 1) return { type: 'CHAR', v: text };
      throw new ValueError(`${name} is a CHAR, so the input must be exactly one character, but it was "${text}"`);
    case 'STRING':
      return str(text);
  }
}

/** Best type for an undeclared variable given its first input (only used when declarations aren't required). */
export function inferInput(text: string): Value {
  const t = text.trim();
  if (/^[+-]?\d+$/.test(t)) return int(Number(t));
  if (/^[+-]?\d+\.\d+$/.test(t)) return real(Number(t));
  if (/^(true|false)$/i.test(t)) return bool(/^true$/i.test(t));
  return str(text);
}

export function binaryOp(op: BinaryOp, a: Value, b: Value): Value {
  switch (op) {
    case '+':
    case '-':
    case '*': {
      const [x, y] = numbers(op, a, b);
      const v = op === '+' ? x + y : op === '-' ? x - y : x * y;
      return a.type === 'INTEGER' && b.type === 'INTEGER' ? int(v) : real(v);
    }
    case '/': {
      const [x, y] = numbers(op, a, b);
      if (y === 0) throw new ValueError('Division by zero');
      return real(x / y);
    }
    case '^': {
      const [x, y] = numbers(op, a, b);
      const v = x ** y;
      return a.type === 'INTEGER' && b.type === 'INTEGER' && y >= 0 ? int(v) : real(v);
    }
    case 'DIV':
    case 'MOD': {
      if (a.type !== 'INTEGER' || b.type !== 'INTEGER') {
        throw new ValueError(`${op} works on whole numbers (INTEGER), not ${describeValue(a.type !== 'INTEGER' ? a : b)}`);
      }
      if (b.v === 0) throw new ValueError(`${op} by zero`);
      return int(op === 'DIV' ? Math.trunc(a.v / b.v) : a.v % b.v);
    }
    case 'AND':
    case 'OR': {
      if (a.type !== 'BOOLEAN' || b.type !== 'BOOLEAN') {
        throw new ValueError(`${op} joins two conditions (TRUE or FALSE), not ${describeValue(a.type !== 'BOOLEAN' ? a : b)}`);
      }
      return bool(op === 'AND' ? a.v && b.v : a.v || b.v);
    }
    default:
      return bool(compare(op, a, b));
  }
}

function compare(op: '=' | '<>' | '<' | '<=' | '>' | '>=', a: Value, b: Value): boolean {
  let x: number | string | boolean;
  let y: number | string | boolean;
  if (isNumeric(a) && isNumeric(b)) [x, y] = [a.v, b.v];
  else if (isText(a) && isText(b)) [x, y] = [a.v, b.v];
  else if (a.type === 'BOOLEAN' && b.type === 'BOOLEAN') {
    if (op !== '=' && op !== '<>') throw new ValueError(`TRUE and FALSE can only be compared with = or <>`);
    [x, y] = [a.v, b.v];
  } else {
    throw new ValueError(`Can't compare ${describeValue(a)} with ${describeValue(b)}`);
  }
  switch (op) {
    case '=':
      return x === y;
    case '<>':
      return x !== y;
    case '<':
      return x < y;
    case '<=':
      return x <= y;
    case '>':
      return x > y;
    case '>=':
      return x >= y;
  }
}

export function valuesEqual(a: Value, b: Value): boolean {
  try {
    return compare('=', a, b);
  } catch {
    return false;
  }
}

function numbers(op: string, a: Value, b: Value): [number, number] {
  if (isNumeric(a) && isNumeric(b)) return [a.v, b.v];
  const bad = isNumeric(a) ? b : a;
  if (op === '+' && isText(a) && isText(b)) {
    throw new ValueError('0478 pseudocode doesn\'t join strings with +. To output several values, separate them with commas.');
  }
  throw new ValueError(`${op} needs numbers, not ${describeValue(bad)}`);
}

function article(type: BaseType): string {
  return type === 'INTEGER' ? 'an' : 'a';
}
