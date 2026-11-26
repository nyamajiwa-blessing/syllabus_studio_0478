import { describe, expect, it } from 'vitest';
import { createRng, deriveSeed } from './rng';

describe('createRng', () => {
  it('is reproducible from a seed', () => {
    const a = createRng(4271);
    const b = createRng(4271);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('gives different sequences for different seeds', () => {
    expect(createRng(1).next()).not.toEqual(createRng(2).next());
  });

  it('keeps next() in [0, 1) and int() within inclusive bounds', () => {
    const rng = createRng(99);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(-3, 3);
      expect(n).toBeGreaterThanOrEqual(-3);
      expect(n).toBeLessThanOrEqual(3);
      seen.add(n);
    }
    expect(seen.size).toBe(7);
  });

  it('rejects invalid ranges and empty picks', () => {
    const rng = createRng(1);
    expect(() => rng.int(5, 1)).toThrow(RangeError);
    expect(() => rng.pick([])).toThrow(RangeError);
  });

  it('shuffle returns a permutation without changing the input', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = createRng(7).shuffle(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(input);
  });
});

describe('deriveSeed', () => {
  it('is stable and distinct across indices', () => {
    const seeds = Array.from({ length: 100 }, (_, i) => deriveSeed(4271, i));
    expect(new Set(seeds).size).toBe(100);
    expect(deriveSeed(4271, 3)).toBe(seeds[3]);
  });
});
