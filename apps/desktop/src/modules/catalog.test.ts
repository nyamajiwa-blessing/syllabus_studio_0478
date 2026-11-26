import { describe, expect, it } from 'vitest';
import { MODULES } from './catalog';

describe('module catalogue', () => {
  it('has the nine planned modules with unique ids and codes', () => {
    expect(MODULES).toHaveLength(9);
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(9);
    expect(MODULES.map((m) => m.code)).toEqual(['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9']);
  });

  it('only offers generators whose syllabus refs belong to the module', async () => {
    for (const m of MODULES) {
      for (const g of (await m.loadGenerators?.()) ?? []) {
        for (const ref of g.syllabusRefs) expect(m.syllabusRefs).toContain(ref);
      }
    }
  });

  it('gives every module all three modes (definition of done, plan §12)', () => {
    for (const m of MODULES) {
      const tools = m.tools ?? [];
      expect(tools, m.code).toContain('explore');
      expect(tools.includes('practise') || !!m.loadGenerators, `${m.code} practise`).toBe(true);
      expect(tools.includes('challenge') || !!m.loadGenerators, `${m.code} challenge`).toBe(true);
    }
  });
});
