import { progressStore, type Mode } from '../platform/progress';

/** Save one marked attempt to the learner's progress. Failures are logged, not shown: practice carries on. */
export async function recordAttempt(a: {
  profileId: string | null;
  moduleId: string;
  syllabusRef: string;
  mode: Mode;
  itemId: string;
  seed: number;
  score: number;
  maxScore: number;
  durationMs: number;
}): Promise<void> {
  if (!a.profileId) return;
  try {
    await (await progressStore()).record({
      profileId: a.profileId,
      moduleId: a.moduleId,
      syllabusRef: a.syllabusRef,
      mode: a.mode,
      generatorId: `${a.moduleId}:${a.itemId}`,
      seed: a.seed,
      score: a.score,
      maxScore: a.maxScore,
      durationMs: a.durationMs,
    });
  } catch (e) {
    console.error('Could not save attempt', e);
  }
}
