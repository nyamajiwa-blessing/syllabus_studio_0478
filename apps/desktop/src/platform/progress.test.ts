import { describe, expect, it } from 'vitest';
import { createMemoryStore, masteryByRef, type NewAttempt } from './progress';

const attempt = (syllabusRef: string, score: number, maxScore = 1, profileId = 'p1'): NewAttempt => ({
  profileId,
  moduleId: 'numbers',
  syllabusRef,
  mode: 'practise',
  generatorId: 'demo',
  seed: 1,
  score,
  maxScore,
  durationMs: 1000,
});

describe('progress', () => {
  it('computes mastery per syllabus reference in syllabus order', async () => {
    const store = createMemoryStore();
    for (const a of [attempt('1.1.10', 1), attempt('1.1.2', 1), attempt('1.1.2', 0), attempt('7.7', 3, 4)]) {
      await store.record(a);
    }
    await store.record(attempt('1.1.2', 1, 1, 'someone-else'));

    const mastery = masteryByRef(await store.attempts('p1'));
    expect(mastery.map((m) => m.syllabusRef)).toEqual(['1.1.2', '1.1.10', '7.7']);
    expect(mastery[0]).toMatchObject({ attempts: 2, score: 1, maxScore: 2, percent: 50 });
    expect(mastery[2]).toMatchObject({ percent: 75 });
  });

  it('deletes only the given profile’s attempts', async () => {
    const store = createMemoryStore();
    await store.record(attempt('1.1.2', 1, 1, 'a'));
    await store.record(attempt('1.1.2', 1, 1, 'b'));
    await store.deleteForProfile('a');
    expect(await store.attempts('a')).toEqual([]);
    expect(await store.attempts('b')).toHaveLength(1);
  });
});
