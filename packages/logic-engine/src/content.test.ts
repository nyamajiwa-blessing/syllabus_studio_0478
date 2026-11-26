import pack from '@ss/content/logic-problems.json';
import { validateContentPack } from '@ss/question-engine';
import { describe, expect, it } from 'vitest';
import { evaluate, inputRows, inputsOf, parseExpression } from './index';

const parsed = validateContentPack(pack);

describe('bundled logic problems', () => {
  it('is a valid content pack with enough problems', () => {
    expect(parsed.ok ? [] : parsed.errors).toEqual([]);
    if (parsed.ok) expect(parsed.pack.items.length).toBeGreaterThanOrEqual(12);
  });

  const items = parsed.ok ? parsed.pack.items : [];
  for (const item of items) {
    if (item.kind !== 'logic-problem') continue;
    it(`${item.id}: model expression parses, uses exactly the listed inputs and isn't constant`, () => {
      const p = parseExpression(item.expression);
      expect(p.output ?? 'X').toBe(item.output);
      expect(inputsOf(p.expr)).toEqual([...item.inputs].sort());
      const outputs = new Set(inputRows(item.inputs).map((r) => evaluate(p.expr, r.values)));
      expect(outputs.size).toBe(2);
    });
  }
});
