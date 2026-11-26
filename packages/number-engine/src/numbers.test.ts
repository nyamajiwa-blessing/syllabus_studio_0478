import { generateSet, type Generator } from '@ss/question-engine';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addBinary,
  binaryAddition,
  CONVERSIONS,
  denaryToTwos,
  denaryToTwosSteps,
  divisionSteps,
  fromTwos,
  hexTerms,
  logicalShift,
  logicalShiftQuestion,
  negate,
  nibbleSteps,
  NUMBER_GENERATORS,
  parseBinary,
  parseHex,
  subtractionSteps,
  toBinary,
  toHex,
  toTwos,
  twosToDenary,
} from './index';

const byte = fc.integer({ min: 0, max: 255 });
const word = fc.integer({ min: 0, max: 65535 });
const signedByte = fc.integer({ min: -128, max: 127 });

describe('conversions (property tests over the full range)', () => {
  it('denary ↔ binary for every 16-bit value, with subtraction working that adds up', () => {
    fc.assert(
      fc.property(word, (n) => {
        const bin = toBinary(n, 16);
        expect(bin).toHaveLength(16);
        expect(parseBinary(bin)?.value).toBe(n);
        const steps = subtractionSteps(n, 16);
        expect(steps.map((s) => s.bit).join('')).toBe(bin);
        expect(steps.at(-1)?.remaining).toBe(0);
      }),
    );
  });

  it('denary ↔ hex for every 16-bit value, by division and by place values', () => {
    fc.assert(
      fc.property(word, (n) => {
        const hex = toHex(n, 4);
        expect(parseHex(hex)).toBe(n);
        const fromDivision = divisionSteps(n, 16).map((s) => toHex(s.remainder)).reverse().join('');
        expect(parseInt(fromDivision, 16)).toBe(n);
        expect(hexTerms(hex).reduce((s, t) => s + t.product, 0)).toBe(n);
      }),
    );
  });

  it('binary ↔ hex one nibble at a time', () => {
    fc.assert(
      fc.property(word, (n) => {
        const steps = nibbleSteps(toBinary(n, 16));
        expect(steps.map((s) => s.hex).join('')).toBe(toHex(n, 4));
        expect(steps.map((s) => s.nibble).join('')).toBe(toBinary(n, 16));
      }),
    );
  });

  it('accepts hex answers with prefixes, spaces and any case', () => {
    expect(parseHex('0x1f')).toBe(31);
    expect(parseHex('#FF')).toBe(255);
    expect(parseHex('a b')).toBe(171);
    expect(parseHex('G1')).toBeNull();
    expect(parseBinary('0101 1010')).toEqual({ bits: '01011010', value: 90 });
  });
});

describe('binary addition', () => {
  it('matches ordinary addition and flags overflow exactly when the total is over 255', () => {
    fc.assert(
      fc.property(byte, byte, (a, b) => {
        const r = addBinary(toBinary(a, 8), toBinary(b, 8));
        expect(r.overflow).toBe(a + b > 255);
        expect(parseInt(r.sum, 2)).toBe((a + b) % 256);
        expect(r.trueSum).toBe(a + b);
        // Each column's carry out is the next column's carry in.
        r.columns.slice(1).forEach((c, i) => expect(c.carryIn).toBe(r.columns[i]?.carryOut));
      }),
    );
  });
});

describe('logical shifts', () => {
  it('left shifts multiply by 2^n and right shifts divide, exactly when no 1 is lost', () => {
    fc.assert(
      fc.property(byte, fc.integer({ min: 0, max: 8 }), fc.constantFrom('left' as const, 'right' as const), (n, places, dir) => {
        const s = logicalShift(toBinary(n, 8), dir, places);
        const expected = dir === 'left' ? (n << places) & 255 : n >> places;
        expect(s.actual).toBe(expected);
        expect(s.steps).toHaveLength(places);
        expect(s.lost).toHaveLength(places);
        expect(s.accurate).toBe(dir === 'left' ? n * 2 ** places <= 255 : n % 2 ** places === 0);
        if (s.accurate) expect(s.actual).toBe(s.exact);
      }),
    );
  });

  it('shows bits falling off and zeros filling in', () => {
    const s = logicalShift('10110011', 'left', 2);
    expect(s.steps).toEqual(['01100110', '11001100']);
    expect(s.lost).toBe('10');
    expect(s.accurate).toBe(false);
  });
});

describe("two's complement", () => {
  it('round-trips every value from -128 to 127', () => {
    fc.assert(
      fc.property(signedByte, (n) => {
        const bits = toTwos(n);
        expect(bits).toHaveLength(8);
        expect(fromTwos(bits)).toBe(n);
        expect(bits[0]).toBe(n < 0 ? '1' : '0');
      }),
    );
  });

  it('"flip the bits and add 1" negates, and the steps give the right pattern', () => {
    fc.assert(
      fc.property(fc.integer({ min: -127, max: 127 }), (n) => {
        expect(fromTwos(negate(toTwos(n)).result)).toBe(0 - n + 0);
      }),
    );
    fc.assert(
      fc.property(fc.integer({ min: -128, max: -1 }), (n) => {
        expect(denaryToTwosSteps(n).result).toBe(toTwos(n));
      }),
    );
    expect(denaryToTwosSteps(-45)).toMatchObject({ positive: '00101101', result: '11010011' });
    expect(toTwos(-128)).toBe('10000000');
  });

  it('rejects values outside the 8-bit range', () => {
    expect(() => toTwos(128)).toThrow(RangeError);
    expect(() => toTwos(-129)).toThrow(RangeError);
  });
});

// ---- generators ---------------------------------------------------------------------------

/** The model answer for a question, built from its mark scheme. */
function modelResponse(g: Generator<unknown, unknown>, seed: number, d: 1 | 2 | 3) {
  const q = g.generate(seed, d);
  const response = q.parts ? Object.fromEntries(q.markScheme.map((m) => [m.id, m.description])) : q.markScheme[0]?.description;
  return { q, response };
}

describe('question generators', () => {
  it('have unique ids and syllabus refs in topic 1.1', () => {
    expect(new Set(NUMBER_GENERATORS.map((g) => g.id)).size).toBe(NUMBER_GENERATORS.length);
    for (const g of NUMBER_GENERATORS) expect(g.syllabusRefs.every((r) => r.startsWith('1.1.'))).toBe(true);
  });

  it('are reproducible from a set number', () => {
    for (const g of NUMBER_GENERATORS) {
      expect(generateSet(g, 4271, 5, 2).map((q) => q.prompt)).toEqual(generateSet(g, 4271, 5, 2).map((q) => q.prompt));
    }
  });

  it('give full marks to their own model answers, at every difficulty', () => {
    for (const g of NUMBER_GENERATORS) {
      for (const d of [1, 2, 3] as const) {
        for (let seed = 1; seed <= 60; seed++) {
          const { q, response } = modelResponse(g, seed, d);
          const m = g.mark(response, q.expected);
          expect(m.score, `${g.id} seed ${seed}: ${q.prompt}`).toBe(m.maxScore);
          expect(q.workedSolution.length).toBeGreaterThan(1);
        }
      }
    }
  });

  it('explain common mistakes', () => {
    const toBin = CONVERSIONS[0]!;
    const q = toBin.generate(7, 1);
    const short = (q.expected as { value: number }).value.toString(2);
    expect(toBin.mark(short, q.expected).perPartFeedback[0]?.message).toMatch(/write all 8 bits/);

    const twos = denaryToTwos.generate(3, 2);
    const positive = toBinary(-(twos.expected.value), 8);
    expect(denaryToTwos.mark(positive, twos.expected).perPartFeedback[0]?.message).toMatch(/flip the bits and add 1/);

    const back = twosToDenary.generate(3, 2);
    expect(twosToDenary.mark(String(parseInt(back.expected.bits, 2)), back.expected).perPartFeedback[0]?.message).toMatch(/unsigned/);
  });

  it('marks the parts of an addition question separately', () => {
    const q = binaryAddition.generate(11, 3);
    const m = binaryAddition.mark({ sum: q.expected.sum, overflow: q.expected.overflow ? 'No' : 'Yes' }, q.expected);
    expect(m).toMatchObject({ score: 1, maxScore: 2 });
  });

  it('makes the hardest shift questions lose a 1', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const q = logicalShiftQuestion.generate(seed, 3);
      const { bits, direction, places } = q.inputs as { bits: string; direction: 'left' | 'right'; places: number };
      expect(logicalShift(bits, direction, places).accurate).toBe(false);
    }
  });
});
