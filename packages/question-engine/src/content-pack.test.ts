import { describe, expect, it } from 'vitest';
import { parseContentPack } from './content-pack';

const validPack = {
  schemaVersion: 1,
  id: 'sample.pack',
  title: 'Sample pack',
  version: '1.0.0',
  items: [
    {
      kind: 'question',
      id: 'q1',
      syllabusRefs: ['1.1.1'],
      prompt: 'How many bits are in a nibble?',
      acceptedAnswers: ['4', 'four'],
    },
    {
      kind: 'sql-dataset',
      id: 'library',
      syllabusRefs: ['9.4'],
      tableName: 'Books',
      fields: [
        { name: 'BookID', type: 'text' },
        { name: 'Pages', type: 'integer' },
      ],
      primaryKey: 'BookID',
      rows: [
        ['B001', 320],
        ['B002', 150],
      ],
    },
    {
      kind: 'logic-problem',
      id: 'alarm',
      syllabusRefs: ['10.3(a)'],
      statement: 'The alarm sounds when the door is open and the system is armed.',
      inputs: ['A', 'B'],
      expression: 'X = A AND B',
    },
    {
      kind: 'check-digit-algorithm',
      id: 'isbn13',
      syllabusRefs: ['2.2.3'],
      name: 'ISBN-13',
      weights: [1, 3],
      modulus: 10,
      method: 'complement',
      dataLength: 12,
    },
  ],
};

describe('parseContentPack', () => {
  it('accepts a valid pack and applies defaults', () => {
    const result = parseContentPack(JSON.stringify(validPack));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const q = result.pack.items[0];
    expect(q?.kind).toBe('question');
    if (q?.kind === 'question') {
      expect(q.marks).toBe(1);
      expect(q.caseSensitive).toBe(false);
    }
  });

  it('reports invalid JSON without throwing', () => {
    const result = parseContentPack('{ not json');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/Not valid JSON/);
  });

  it('explains packs from a newer schema version', () => {
    const result = parseContentPack(JSON.stringify({ ...validPack, schemaVersion: 2 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/Update the app/);
  });

  it('rejects duplicate item ids', () => {
    const items = [...validPack.items, validPack.items[0]];
    const result = parseContentPack(JSON.stringify({ ...validPack, items }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join('\n')).toMatch(/Duplicate item id "q1"/);
  });

  it('rejects SQL rows with the wrong number of values and unknown primary keys', () => {
    const dataset = { ...validPack.items[1], rows: [['B001']], primaryKey: 'Isbn' };
    const result = parseContentPack(JSON.stringify({ ...validPack, items: [dataset] }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const text = result.errors.join('\n');
      expect(text).toMatch(/Row has 1 values/);
      expect(text).toMatch(/No field called "Isbn"/);
    }
  });

  it('rejects logic problems with more than three inputs', () => {
    const problem = { ...validPack.items[2], inputs: ['A', 'B', 'C', 'A'] };
    const result = parseContentPack(JSON.stringify({ ...validPack, items: [problem] }));
    expect(result.ok).toBe(false);
  });
});
