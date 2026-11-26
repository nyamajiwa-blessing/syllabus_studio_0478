import type { CheckDigitAlgorithm } from '@ss/question-engine';

export type { CheckDigitAlgorithm };

export interface CheckDigitWorking {
  digits: number[];
  /** The weight used for each digit (repeating the pattern from the left). */
  weights: number[];
  products: number[];
  sum: number;
  remainder: number;
  /** The check digit as a number (0 to modulus − 1). */
  value: number;
  /** The check digit as written (e.g. "X" for 10). */
  char: string;
  /** The method, step by step. */
  steps: string[];
}

export function weightsFor(alg: CheckDigitAlgorithm, length: number): number[] {
  return Array.from({ length }, (_, i) => alg.weights[i % alg.weights.length] as number);
}

export function describeAlgorithm(alg: CheckDigitAlgorithm): string {
  const w = alg.weights.join(', ');
  const repeat = alg.weights.length < alg.dataLength ? ' (repeating)' : '';
  return alg.method === 'remainder'
    ? `Multiply the digits by the weights ${w}${repeat}, add the results, and divide by ${alg.modulus}. The remainder is the check digit.`
    : `Multiply the digits by the weights ${w}${repeat}, add the results, and divide by ${alg.modulus}. Take the remainder away from ${alg.modulus}; if the answer is ${alg.modulus}, use 0.`;
}

/** Work out the check digit for `data` (digits only). */
export function computeCheckDigit(alg: CheckDigitAlgorithm, data: string): CheckDigitWorking {
  if (!/^\d+$/.test(data)) throw new Error('The data must be digits only');
  const digits = [...data].map(Number);
  const weights = weightsFor(alg, digits.length);
  const products = digits.map((d, i) => d * (weights[i] as number));
  const sum = products.reduce((a, b) => a + b, 0);
  const remainder = sum % alg.modulus;
  const value = alg.method === 'remainder' ? remainder : (alg.modulus - remainder) % alg.modulus;
  const char = value === 10 ? (alg.tenSymbol ?? '10') : String(value);
  const steps = [
    `Weights: ${weights.join(' ')}`,
    `Multiply each digit by its weight: ${products.join(' + ')} = ${sum}.`,
    `${sum} ÷ ${alg.modulus} = ${Math.floor(sum / alg.modulus)} remainder ${remainder}.`,
    alg.method === 'remainder'
      ? `The check digit is the remainder: ${char}.`
      : `${alg.modulus} − ${remainder} = ${alg.modulus - remainder}${remainder === 0 ? ', which becomes 0' : ''}. The check digit is ${char}.`,
  ];
  return { digits, weights, products, sum, remainder, value, char, steps };
}

export interface CodeCheck {
  valid: boolean;
  /** The check digit the data should have. */
  expected?: string;
  given?: string;
  /** Why the code can't be checked (wrong length, not digits). */
  error?: string;
}

/** Verify a full code: data digits followed by the check digit. Spaces and hyphens are ignored. */
export function verifyCode(alg: CheckDigitAlgorithm, code: string): CodeCheck {
  const clean = code.replace(/[\s-]/g, '').toUpperCase();
  if (clean.length !== alg.dataLength + 1) {
    return { valid: false, error: `A ${alg.name} code has ${alg.dataLength + 1} characters (${alg.dataLength} digits and a check digit); this has ${clean.length}.` };
  }
  const data = clean.slice(0, -1);
  const given = clean.slice(-1);
  if (!/^\d+$/.test(data)) return { valid: false, error: `The first ${alg.dataLength} characters must be digits.` };
  const expected = computeCheckDigit(alg, data).char;
  return { valid: given === expected, expected, given };
}

export interface DetectionStats {
  single: { total: number; detected: number };
  transpositions: { total: number; detected: number; missed: string[] };
}

/**
 * Try every single-digit error and every swap of two neighbouring digits on a valid
 * code, and count how many the check digit catches.
 */
export function detectionStats(alg: CheckDigitAlgorithm, data: string): DetectionStats {
  const right = computeCheckDigit(alg, data).char;
  const caught = (d: string) => computeCheckDigit(alg, d).char !== right;
  let single = 0;
  let singleCaught = 0;
  for (let i = 0; i < data.length; i++) {
    for (let digit = 0; digit <= 9; digit++) {
      if (String(digit) === data[i]) continue;
      single++;
      if (caught(data.slice(0, i) + digit + data.slice(i + 1))) singleCaught++;
    }
  }
  let swaps = 0;
  let swapsCaught = 0;
  const missed: string[] = [];
  for (let i = 0; i + 1 < data.length; i++) {
    if (data[i] === data[i + 1]) continue;
    swaps++;
    const swapped = data.slice(0, i) + data[i + 1] + data[i] + data.slice(i + 2);
    if (caught(swapped)) swapsCaught++;
    else missed.push(`${data[i]}${data[i + 1]} → ${data[i + 1]}${data[i]} (positions ${i + 1} and ${i + 2})`);
  }
  return { single: { total: single, detected: singleCaught }, transpositions: { total: swaps, detected: swapsCaught, missed } };
}
