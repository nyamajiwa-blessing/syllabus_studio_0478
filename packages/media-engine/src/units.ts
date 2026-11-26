/**
 * Data storage units (syllabus 1.3.1). The syllabus uses 1024, with the names
 * bit, nibble, byte, KiB, MiB, GiB, TiB, PiB and EiB.
 */
export const SIZE_UNITS = ['bit', 'byte', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'] as const;
export type SizeUnit = (typeof SIZE_UNITS)[number];

/** Every unit in order, including the nibble (4 bits). */
export const ALL_UNITS = ['bit', 'nibble', 'byte', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'] as const;
export type AnyUnit = (typeof ALL_UNITS)[number];

export const UNIT_NAMES: Record<AnyUnit, string> = {
  bit: 'bit',
  nibble: 'nibble',
  byte: 'byte',
  KiB: 'kibibyte (KiB)',
  MiB: 'mebibyte (MiB)',
  GiB: 'gibibyte (GiB)',
  TiB: 'tebibyte (TiB)',
  PiB: 'pebibyte (PiB)',
  EiB: 'exbibyte (EiB)',
};

/** Bits in one of each unit. */
export function bitsIn(unit: AnyUnit): number {
  if (unit === 'bit') return 1;
  if (unit === 'nibble') return 4;
  if (unit === 'byte') return 8;
  return 8 * 1024 ** (SIZE_UNITS.indexOf(unit) - 1);
}

/** A number for display: thousands separated with commas, up to `dp` decimal places. */
export function fmt(n: number, dp = 2): string {
  return n.toLocaleString('en-GB', { maximumFractionDigits: dp });
}

/** Plural-aware unit label: "1 byte", "3 bytes", "2 KiB". */
export function unitLabel(n: number, unit: AnyUnit): string {
  return unit === 'bit' || unit === 'byte' || unit === 'nibble' ? `${unit}${n === 1 ? '' : 's'}` : unit;
}

export interface Conversion {
  value: number;
  /** Each step, e.g. "96,000 bits ÷ 8 = 12,000 bytes". */
  steps: string[];
}

/** Convert a size in bits to a unit, one division at a time (÷ 8, then ÷ 1024 for each step up). */
export function convertBits(bits: number, to: SizeUnit): Conversion {
  const steps: string[] = [];
  let value = bits;
  let unit: SizeUnit = 'bit';
  for (const next of SIZE_UNITS.slice(1, SIZE_UNITS.indexOf(to) + 1)) {
    const by = next === 'byte' ? 8 : 1024;
    const result = value / by;
    steps.push(`${fmt(value)} ${unitLabel(value, unit)} ÷ ${fmt(by)} = ${fmt(result)} ${unitLabel(result, next)}`);
    value = result;
    unit = next;
  }
  return { value, steps };
}

/** The largest unit in which the size is at least 1, for a readable size. */
export function bestUnit(bits: number): SizeUnit {
  let best: SizeUnit = 'bit';
  for (const u of SIZE_UNITS) if (bits >= bitsIn(u)) best = u;
  return best;
}

export function readableSize(bits: number): string {
  const u = bestUnit(bits);
  const v = bits / bitsIn(u);
  return `${fmt(v)} ${unitLabel(v, u)}`;
}

/** Parse a learner's number: allows commas or spaces between thousands. Null if not a number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/[,\s]/g, ''); // \s also matches no-break spaces
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
}

/** Does `given` match `expected`, exactly or correctly rounded to 1 or 2 decimal places? */
export function sameNumber(given: string, expected: number): boolean {
  const g = parseNumber(given);
  if (g === null) return false;
  if (Math.abs(g - expected) < 1e-9) return true;
  const decimals = (given.trim().split('.')[1] ?? '').length;
  if (decimals < 1 || decimals > 2) return false;
  return Math.abs(g - Number(expected.toFixed(decimals))) < 1e-9;
}
