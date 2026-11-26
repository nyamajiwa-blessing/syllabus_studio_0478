import { describe, expect, it } from 'vitest';
import { checkPack } from '../screens/teacher/checkPack';
import { withImported } from '../platform/content';
import { authoredGenerator, refsOverlap } from './authored';
import { csvField, toCsv } from './csv';

describe('CSV export', () => {
  it('quotes fields and guards against spreadsheet formulas', () => {
    expect(csvField('Ada')).toBe('Ada');
    expect(csvField('Smith, Jo')).toBe('"Smith, Jo"');
    expect(csvField('Say "hi"')).toBe('"Say ""hi"""');
    expect(csvField('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvField('-5')).toBe("'-5");
    expect(csvField(-5)).toBe('-5');
    const csv = toCsv([
      ['Name', 'Marks'],
      ['Ada', 3],
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe('Name,Marks\r\nAda,3\r\n');
  });
});

describe('teacher questions', () => {
  it('matches syllabus references at any level', () => {
    expect(refsOverlap('9.2', '9.2')).toBe(true);
    expect(refsOverlap('1.1', '1.1.6')).toBe(true);
    expect(refsOverlap('7.5(a)', '7.5')).toBe(true);
    expect(refsOverlap('1.1', '1.10')).toBe(false);
    expect(refsOverlap('2.2.1', '2.2.2')).toBe(false);
  });

  it('marks against any accepted answer, ignoring case and spacing unless told not to', () => {
    const g = authoredGenerator([
      { kind: 'question', id: 'q1', syllabusRefs: ['1.3.1'], prompt: 'How many bits in a nibble?', acceptedAnswers: ['4', 'four'], caseSensitive: false, marks: 1, hints: [], workedSolution: [] },
    ]);
    const q = g.generate(1, 1);
    expect(g.mark('  FOUR ', q.expected).score).toBe(1);
    expect(g.mark('8', q.expected).score).toBe(0);
  });
});

describe('content packs', () => {
  it('keeps bundled items when an import reuses an id', () => {
    expect(withImported([{ id: 'a', v: 1 }], [{ id: 'a', v: 2 }, { id: 'b', v: 3 }])).toEqual([
      { id: 'a', v: 1 },
      { id: 'b', v: 3 },
    ]);
  });

  const pack = (items: unknown[]) => JSON.stringify({ schemaVersion: 1, id: 'test.pack', title: 'Test', version: '1.0.0', items });

  it('accepts a pack whose items work, and counts them', () => {
    const r = checkPack(
      pack([
        { kind: 'logic-problem', id: 'l1', syllabusRefs: ['10.2'], statement: 'X is 1 if A and B are 1', inputs: ['A', 'B'], expression: 'X = A AND B' },
        { kind: 'trace-program', id: 't1', syllabusRefs: ['7.7'], title: 'Double', source: ['DECLARE N : INTEGER', 'INPUT N', 'N ← N * 2', 'OUTPUT N'], inputSets: [['3']] },
      ]),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.counts).toEqual({ 'logic-problem': 1, 'trace-program': 1 });
  });

  it('rejects a pack with a broken item, saying which one', () => {
    const r = checkPack(pack([{ kind: 'logic-problem', id: 'bad-logic', syllabusRefs: ['10.2'], statement: 's', inputs: ['A'], expression: 'X = A NAND' }]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0]).toMatch(/^bad-logic:/);
    expect(checkPack('not json').ok).toBe(false);
  });
});
