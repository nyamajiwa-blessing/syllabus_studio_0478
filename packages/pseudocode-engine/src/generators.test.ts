import type { Difficulty } from '@ss/question-engine';
import { describe, expect, it } from 'vitest';
import { completeProgram, PSEUDOCODE_GENERATORS, predictOutput } from './index';

describe('M1 question generators', () => {
  it('generate runnable programs at every difficulty, and model answers score full marks', () => {
    for (const g of PSEUDOCODE_GENERATORS) {
      for (const d of [1, 2, 3] as Difficulty[]) {
        for (let seed = 1; seed <= 40; seed++) {
          const q = g.generate(seed, d);
          expect(q.syllabusRef).toMatch(/^[78]\.\d/);
          const response = Object.fromEntries(q.markScheme.map((m) => [m.id, m.description]));
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = (g as any).mark(response, q.expected);
          expect(r.score, `${g.id} seed ${seed} d${d}: ${JSON.stringify(r.perPartFeedback)}`).toBe(r.maxScore);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          expect((g as any).mark({}, q.expected).score).toBe(0);
        }
      }
    }
  });

  it('is reproducible from the seed', () => {
    for (const g of PSEUDOCODE_GENERATORS) expect(g.generate(4271, 2)).toEqual(g.generate(4271, 2));
  });

  it('gives a mark per correct output line, minus extra lines', () => {
    const q = predictOutput.generate(3, 1);
    const lines = q.expected.output;
    expect(predictOutput.mark({ output: lines.join('\n') }, q.expected).score).toBe(lines.length);
    expect(predictOutput.mark({ output: [...lines, 'extra'].join('\n') }, q.expected).score).toBe(lines.length - 1);
  });

  it('accepts any line that makes the program work, and rejects ones that don’t', () => {
    for (let seed = 1; seed < 60; seed++) {
      const q = completeProgram.generate(seed, 1);
      if (!q.prompt.includes('total')) continue;
      expect(completeProgram.mark({ line: 'Total ← Number + Total' }, q.expected).score).toBe(1);
      expect(completeProgram.mark({ line: 'Total ← Number' }, q.expected).score).toBe(0);
      expect(completeProgram.mark({ line: 'Total = Total + Number' }, q.expected).perPartFeedback[0]?.message).toMatch(/doesn't work here/);
      return;
    }
    throw new Error('no totalling question generated');
  });

  it('catches a linear search that never sets Found', () => {
    for (let seed = 1; seed < 200; seed++) {
      const q = completeProgram.generate(seed, 3);
      if (!q.prompt.includes('search')) continue;
      expect(completeProgram.mark({ line: 'Found ← FALSE' }, q.expected).score).toBe(0);
      expect(completeProgram.mark({ line: 'Found ← TRUE' }, q.expected).score).toBe(1);
      return;
    }
    throw new Error('no search question generated');
  });
});
