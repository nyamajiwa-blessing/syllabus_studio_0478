import pack from '@ss/content/trace-tables.json';
import { compile } from '@ss/pseudocode-engine';
import { validateContentPack, type BugProgram, type TraceProgram } from '@ss/question-engine';
import { describe, expect, it } from 'vitest';
import { buildTrace, checkFix, runTests } from './index';

const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const traces = parsed.pack.items.filter((i): i is TraceProgram => i.kind === 'trace-program');
const bugs = parsed.pack.items.filter((i): i is BugProgram => i.kind === 'bug-program');

describe('bundled trace-table content', () => {
  it('is a valid content pack', () => {
    expect(traces.length).toBeGreaterThanOrEqual(15);
    expect(bugs.length).toBeGreaterThanOrEqual(8);
  });

  for (const p of traces) {
    describe(`trace: ${p.title}`, () => {
      it('compiles with no errors or warnings', () => {
        expect(compile(p.source).diagnostics).toEqual([]);
      });

      it.each(p.inputSets.map((inputs, i) => [i, inputs] as const))('input set %i gives a usable table', (_i, inputs) => {
        const result = buildTrace(p.source, inputs, { columns: p.columns });
        expect(result.error).toBeUndefined();
        expect(result.status).toBe('finished');
        expect(result.table.rows.length).toBeGreaterThan(0);
        expect(result.table.rows.length).toBeLessThanOrEqual(30);
        // Every listed column gets at least one value, so none is a typo.
        result.table.columns.forEach((_, c) => {
          expect(result.table.rows.some((r) => r[c] !== null), `column ${result.table.columns[c]}`).toBe(true);
        });
      });
    });
  }

  for (const b of bugs) {
    describe(`bug: ${b.title}`, () => {
      it('compiles with no errors or warnings', () => {
        expect(compile(b.source).diagnostics).toEqual([]);
      });

      it('fails at least one test as written', () => {
        expect(runTests(b.source, b.tests).some((r) => !r.passed)).toBe(true);
      });

      it('passes every test with the model fix on the bug line', () => {
        const line = b.source.split('\n')[b.bugLine - 1];
        expect(line?.trim()).not.toBe(b.fix.trim());
        const result = checkFix(b.source, b.bugLine, b.fix, b.tests);
        expect(result.diagnostics).toEqual([]);
        expect(result.runs.filter((r) => !r.passed)).toEqual([]);
      });
    });
  }
});
