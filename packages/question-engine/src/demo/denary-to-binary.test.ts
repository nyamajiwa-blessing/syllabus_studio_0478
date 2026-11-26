import { describe, expect, it } from 'vitest';
import { generateSet } from '../sets';
import { denaryToBinary } from './denary-to-binary';

describe('denaryToBinary demo generator', () => {
  it('produces the same set for the same set number', () => {
    const a = generateSet(denaryToBinary, 4271, 10, 2).map((q) => q.prompt);
    const b = generateSet(denaryToBinary, 4271, 10, 2).map((q) => q.prompt);
    expect(a).toEqual(b);
  });

  it('keeps values in range for each difficulty and gives an 8-bit answer', () => {
    for (const difficulty of [1, 2, 3] as const) {
      for (const q of generateSet(denaryToBinary, 1, 200, difficulty)) {
        expect(q.expected.denary).toBeGreaterThan(0);
        expect(q.expected.denary).toBeLessThanOrEqual({ 1: 31, 2: 127, 3: 255 }[difficulty]);
        expect(q.expected.binary).toMatch(/^[01]{8}$/);
        expect(parseInt(q.expected.binary, 2)).toBe(q.expected.denary);
        expect(q.workedSolution.at(-1)).toBe(`Answer: ${q.expected.binary}`);
      }
    }
  });

  it('marks answers with mark-scheme style feedback', () => {
    const expected = { denary: 13, binary: '00001101' };
    expect(denaryToBinary.mark('0000 1101', expected).score).toBe(1);
    expect(denaryToBinary.mark('1101', expected).perPartFeedback[0]?.message).toMatch(/8 bits/);
    expect(denaryToBinary.mark('00001111', expected).perPartFeedback[0]?.message).toMatch(/15 in denary/);
    expect(denaryToBinary.mark('13', expected).perPartFeedback[0]?.message).toMatch(/only the digits 0 and 1/);
  });
});
