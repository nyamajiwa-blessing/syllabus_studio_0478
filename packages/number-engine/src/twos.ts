import { addOne, flip, type AdditionResult } from './arithmetic';
import { placeValues, toBinary } from './convert';

/** Range of an n-bit two's complement register: -2^(n-1) to 2^(n-1) - 1. */
export function twosRange(bits = 8): { min: number; max: number } {
  return { min: -(2 ** (bits - 1)), max: 2 ** (bits - 1) - 1 };
}

/** Place values with the most significant bit negative: -128 64 32 16 8 4 2 1. */
export function twosPlaceValues(bits = 8): number[] {
  return placeValues(bits).map((pv, i) => (i === 0 ? -pv : pv));
}

export function toTwos(n: number, bits = 8): string {
  const { min, max } = twosRange(bits);
  if (!Number.isInteger(n) || n < min || n > max) throw new RangeError(`${n} doesn't fit in ${bits}-bit two's complement (${min} to ${max})`);
  return toBinary(n < 0 ? n + 2 ** bits : n, bits);
}

export function fromTwos(bits: string): number {
  return twosPlaceValues(bits.length).reduce((sum, pv, i) => sum + (bits[i] === '1' ? pv : 0), 0);
}

export interface NegationSteps {
  /** Starting pattern. */
  from: string;
  flipped: string;
  plusOne: AdditionResult;
  result: string;
}

/** "Flip the bits, add 1": turns n into -n (and back again). */
export function negate(bits: string): NegationSteps {
  const flipped = flip(bits);
  const plusOne = addOne(flipped);
  return { from: bits, flipped, plusOne, result: plusOne.sum };
}

/** Denary to two's complement for a negative number: write the positive value in binary, then flip and add 1. */
export function denaryToTwosSteps(n: number, bits = 8): { positive: string; negation: NegationSteps | null; result: string } {
  const result = toTwos(n, bits);
  if (n >= 0) return { positive: result, negation: null, result };
  // -128 has no positive partner in 8 bits; its magnitude, 128, still flips to the same pattern.
  const positive = toBinary(-n, bits);
  return { positive, negation: negate(positive), result };
}
