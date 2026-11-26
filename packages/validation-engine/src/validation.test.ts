import pack from '@ss/content/check-digits.json';
import { runProgram, compile } from '@ss/pseudocode-engine';
import { validateContentPack, type CheckDigitAlgorithm } from '@ss/question-engine';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  checkGiven,
  classify,
  classifySet,
  computeCheckDigit,
  describeMask,
  detectionStats,
  makeValidationGenerators,
  validate,
  validationPseudocode,
  verifyCode,
  type Check,
  type TestRule,
} from './index';

const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const ALGS = parsed.pack.items.filter((i): i is CheckDigitAlgorithm & { kind: 'check-digit-algorithm' } => i.kind === 'check-digit-algorithm');
const alg = (id: string) => ALGS.find((a) => a.id === id) as CheckDigitAlgorithm;

describe('validation checks', () => {
  const age: Check[] = [{ kind: 'presence' }, { kind: 'type', dataType: 'integer' }, { kind: 'range', min: 11, max: 18 }];

  it('accepts valid data and says which check rejects invalid data', () => {
    expect(validate('15', age).valid).toBe(true);
    expect(validate('', age).results.map((r) => [r.check.kind, r.passed])).toEqual([['presence', false]]);
    expect(validate('ten', age).results.filter((r) => !r.passed).map((r) => r.check.kind)).toEqual(['type', 'range']);
    expect(validate('25', age).results.find((r) => !r.passed)?.message).toBe('25 is above the range 11 to 18.');
  });

  it('skips other checks on an optional empty field', () => {
    expect(validate('', [{ kind: 'length', min: 2, max: 5 }]).valid).toBe(true);
  });

  it('checks formats from a mask, and describes the mask in words', () => {
    const fmt: Check[] = [{ kind: 'format', mask: 'LLNNNN' }];
    expect(validate('ab1234', fmt).valid).toBe(true);
    expect(validate('AB123', fmt).valid).toBe(false);
    expect(validate('1B1234', fmt).valid).toBe(false);
    expect(describeMask('LLNNNN')).toBe('2 letters, then 4 digits');
    expect(describeMask('NN/NN/NNNN')).toBe('2 digits, then "/", then 2 digits, then "/", then 4 digits');
  });

  it('runs a check-digit check', () => {
    const c: Check[] = [{ kind: 'check-digit', algorithm: alg('isbn-13') }];
    expect(validate('978-0-306-40615-7', c).valid).toBe(true);
    expect(validate('978-0-306-40651-7', c).results[0]?.message).toMatch(/should be/);
  });
});

describe('pseudocode export', () => {
  it('writes a validation loop that compiles cleanly and works in the interpreter', () => {
    const src = validationPseudocode('Age', [{ kind: 'type', dataType: 'integer' }, { kind: 'range', min: 11, max: 18 }], 'integer');
    expect(compile(src).diagnostics).toEqual([]);
    const run = runProgram(src, ['25', '9', '15']);
    expect(run.error).toBeUndefined();
    expect(run.output.filter((l) => l.startsWith('Age must'))).toHaveLength(2);
    expect(run.output.at(-1)).toBe('Accepted: 15');
  });

  it('handles presence, length and format checks on text', () => {
    const src = validationPseudocode('Student code', [{ kind: 'presence' }, { kind: 'length', min: 6, max: 6 }, { kind: 'format', mask: 'LLNNNN' }]);
    expect(compile(src).diagnostics).toEqual([]);
    const run = runProgram(src, ['', 'AB123', '12ABCD', 'ab1234']);
    expect(run.error).toBeUndefined();
    expect(run.output.at(-1)).toBe('Accepted: ab1234');
    expect(run.output.filter((l) => l.includes('must')).length).toBeGreaterThanOrEqual(4);
  });
});

describe('test data', () => {
  const rule: TestRule = { kind: 'range', field: 'Mark', min: 1, max: 100 };

  it('classifies values, allowing for extreme/boundary overlap', () => {
    expect(classify(rule, '50').categories).toEqual(['normal']);
    expect(classify(rule, '1').categories).toEqual(['extreme', 'boundary']);
    expect(classify(rule, '101').categories).toEqual(['boundary', 'abnormal']);
    expect(classify(rule, '-20').categories).toEqual(['abnormal']);
    expect(classify(rule, 'ten').categories).toEqual(['abnormal']);
    expect(classify(rule, '7.5').categories).toEqual(['abnormal']);
  });

  it('is consistent for every whole-number range (property test)', () => {
    fc.assert(
      fc.property(fc.integer({ min: -50, max: 50 }), fc.integer({ min: 2, max: 60 }), fc.integer({ min: -120, max: 120 }), (min, width, v) => {
        const r: TestRule = { kind: 'range', field: 'X', min, max: min + width };
        const c = classify(r, String(v));
        expect(c.accepted).toBe(v >= r.min && v <= r.max);
        expect(c.categories.includes('extreme')).toBe(v === r.min || v === r.max);
        expect(c.categories.includes('boundary')).toBe([r.min - 1, r.min, r.max, r.max + 1].includes(v));
        expect(c.categories.includes('normal')).toBe(v > r.min && v < r.max);
      }),
    );
  });

  it('checks suggested test data, including boundary pairs', () => {
    expect(checkGiven(rule, 'boundary', '0, 1').ok).toBe(true);
    expect(checkGiven(rule, 'boundary', '100 and 101').ok).toBe(true);
    expect(checkGiven(rule, 'boundary', '1').message).toMatch(/pair/);
    expect(checkGiven(rule, 'extreme', '50').ok).toBe(false);
    expect(checkGiven(rule, 'abnormal', 'ten').ok).toBe(true);
    expect(checkGiven({ kind: 'length', field: 'Password', min: 8, max: 12 }, 'boundary', 'abcdefg, abcdefgh').ok).toBe(true);
  });

  it('builds classify sets that cover every category', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { rule: r, values } = classifySet(seed, 3);
      const mains = new Set(values.map((v) => classify(r, v).main));
      expect(mains.has('normal') && mains.has('extreme') && mains.has('boundary') && mains.has('abnormal')).toBe(true);
      expect(values.every((v) => v.trim() !== '')).toBe(true);
    }
  });
});

describe('check digits', () => {
  it('matches published ISBN-13, ISBN-10 and EAN-13 check digits', () => {
    expect(computeCheckDigit(alg('isbn-13'), '978030640615').char).toBe('7');
    expect(computeCheckDigit(alg('isbn-10'), '030640615').char).toBe('2');
    expect(computeCheckDigit(alg('isbn-10'), '080442957').char).toBe('X');
    expect(computeCheckDigit(alg('ean-13'), '400638133393').char).toBe('1');
    expect(verifyCode(alg('isbn-10'), '0-8044-2957-X').valid).toBe(true);
    expect(verifyCode(alg('isbn-13'), '97803064061').error).toMatch(/13 characters/);
  });

  it('shows working that adds up', () => {
    const w = computeCheckDigit(alg('product-mod-11'), '3472');
    expect(w.products).toEqual([15, 16, 21, 4]);
    expect(w.sum).toBe(56);
    expect(w.steps.at(-1)).toMatch(/check digit is 10|check digit is X|0\./);
  });

  it('modulus 11 catches every single error and neighbour swap; modulus 10 with 1,3 misses some swaps', () => {
    const isbn10 = detectionStats(alg('isbn-10'), '030640615');
    expect(isbn10.single.detected).toBe(isbn10.single.total);
    expect(isbn10.transpositions.detected).toBe(isbn10.transpositions.total);
    const isbn13 = detectionStats(alg('isbn-13'), '978030640615');
    expect(isbn13.single.detected).toBe(isbn13.single.total);
    const swaps = detectionStats(alg('isbn-13'), '161616050505');
    expect(swaps.transpositions.missed.length).toBeGreaterThan(0);
  });
});

describe('question generators', () => {
  const generators = makeValidationGenerators(ALGS);

  it('give full marks to their model answers at every difficulty', () => {
    for (const g of generators) {
      for (const d of [1, 2, 3] as const) {
        for (let seed = 1; seed <= 40; seed++) {
          const q = g.generate(seed, d);
          const response = q.parts
            ? Object.fromEntries(q.markScheme.map((m) => [m.id, m.description.split(' or ')[0]]))
            : q.markScheme[0]?.description;
          const m = g.mark(response, q.expected);
          expect(m.score, `${g.id} seed ${seed} d${d}: ${q.prompt}`).toBe(m.maxScore);
        }
      }
    }
  });
});
