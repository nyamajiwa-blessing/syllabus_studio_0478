/**
 * Conversions between denary, binary and hexadecimal (syllabus 1.1.2), with the
 * working a learner writes down. Both papers are calculator-free, so each
 * method is shown step by step.
 */

export type Bit = 0 | 1;

/** Unsigned binary of `n`, padded to `bits` bits. */
export function toBinary(n: number, bits: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 2 ** bits) throw new RangeError(`${n} doesn't fit in ${bits} bits`);
  return n.toString(2).padStart(bits, '0');
}

/** Hex in capitals, padded to at least `digits` digits. */
export function toHex(n: number, digits = 1): string {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`${n} isn't a whole number of 0 or more`);
  return n.toString(16).toUpperCase().padStart(digits, '0');
}

/** Parse a binary answer, ignoring spaces. Returns the bits as typed (for checking length) and their value. */
export function parseBinary(s: string): { bits: string; value: number } | null {
  const bits = s.replace(/\s+/g, '');
  return /^[01]+$/.test(bits) ? { bits, value: parseInt(bits, 2) } : null;
}

/** Parse a hex answer, ignoring spaces and an optional 0x, # or & prefix; case doesn't matter. */
export function parseHex(s: string): number | null {
  const t = s.replace(/\s+/g, '').replace(/^(0x|#|&)/i, '');
  return /^[0-9a-f]+$/i.test(t) ? parseInt(t, 16) : null;
}

export function parseDenary(s: string): number | null {
  const t = s.trim();
  return /^[+-]?\d+$/.test(t) ? Number(t) : null;
}

/** Place values for an unsigned register, most significant first: 128 64 32 16 8 4 2 1. */
export function placeValues(bits: number): number[] {
  return Array.from({ length: bits }, (_, i) => 2 ** (bits - 1 - i));
}

/** Split binary into groups of four (nibbles), padding on the left. */
export function nibbles(bin: string): string[] {
  const padded = bin.padStart(Math.ceil(bin.length / 4) * 4, '0');
  return padded.match(/.{4}/g) ?? [];
}

/** "01011010" → "0101 1010", for readability. */
export function spaced(bin: string): string {
  return nibbles(bin).join(' ');
}

// ---- working -------------------------------------------------------------------------

export interface SubtractionStep {
  placeValue: number;
  bit: Bit;
  /** What is left after this column. */
  remaining: number;
}

/** Denary → binary by place values: write 1 under each place value that fits, and subtract it. */
export function subtractionSteps(n: number, bits: number): SubtractionStep[] {
  let remaining = n;
  return placeValues(bits).map((pv) => {
    const bit: Bit = pv <= remaining ? 1 : 0;
    if (bit) remaining -= pv;
    return { placeValue: pv, bit, remaining };
  });
}

export interface DivisionStep {
  dividend: number;
  quotient: number;
  remainder: number;
}

/** Denary → base 2 or 16 by repeated division; the answer is the remainders read from bottom to top. */
export function divisionSteps(n: number, base: 2 | 16): DivisionStep[] {
  const steps: DivisionStep[] = [];
  let d = n;
  do {
    steps.push({ dividend: d, quotient: Math.floor(d / base), remainder: d % base });
    d = Math.floor(d / base);
  } while (d > 0);
  return steps;
}

export interface NibbleStep {
  nibble: string;
  value: number;
  hex: string;
}

/** Binary ↔ hex one nibble (hex digit) at a time. */
export function nibbleSteps(bin: string): NibbleStep[] {
  return nibbles(bin).map((nibble) => {
    const value = parseInt(nibble, 2);
    return { nibble, value, hex: toHex(value) };
  });
}

export interface HexTerm {
  digit: string;
  value: number;
  placeValue: number;
  product: number;
}

/** Hex → denary: each digit times its place value (1, 16, 256, 4096). */
export function hexTerms(hex: string): HexTerm[] {
  const digits = hex.toUpperCase().split('');
  return digits.map((digit, i) => {
    const value = parseInt(digit, 16);
    const placeValue = 16 ** (digits.length - 1 - i);
    return { digit, value, placeValue, product: value * placeValue };
  });
}
