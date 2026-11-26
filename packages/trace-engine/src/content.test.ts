import pack from '@ss/content/trace-tables.json';
import { validateContentPack, type BugProgram, type TraceProgram } from '@ss/question-engine';
import { describe, expect, it } from 'vitest';
import { checkBugProgram, checkTraceProgram } from './index';

const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const traces = parsed.pack.items.filter((i): i is TraceProgram => i.kind === 'trace-program');
const bugs = parsed.pack.items.filter((i): i is BugProgram => i.kind === 'bug-program');

describe('bundled trace-table content', () => {
  it('is a valid content pack', () => {
    expect(traces.length).toBeGreaterThanOrEqual(30);
    expect(bugs.length).toBeGreaterThanOrEqual(8);
  });

  for (const p of traces) {
    it(`trace: ${p.title} compiles, runs and fills every column`, () => {
      expect(checkTraceProgram(p)).toEqual([]);
    });
  }

  for (const b of bugs) {
    it(`bug: ${b.title} fails its tests until the model fix is applied`, () => {
      expect(checkBugProgram(b)).toEqual([]);
    });
  }
});

describe('checking authored programs', () => {
  it('explains what is wrong with a broken trace program', () => {
    const base = traces[0] as TraceProgram;
    expect(checkTraceProgram({ ...base, source: 'OUTPUT Missing' })[0]).toMatch(/Line 1/);
    expect(checkTraceProgram({ ...base, columns: ['OUTPUT', 'Nope'] }).join(' ')).toMatch(/column Nope never gets a value/);
  });

  it('explains what is wrong with a broken bug program', () => {
    const base = bugs[0] as BugProgram;
    expect(checkBugProgram({ ...base, tests: [] })[0]).toMatch(/passes every test/);
    expect(checkBugProgram({ ...base, fix: 'OUTPUT 0' }).join(' ')).toMatch(/With the fix/);
  });
});
