import { deriveSeed } from './rng';
import type { Difficulty, Generator, MarkResult, Question } from './types';

/** Generate `count` questions reproducibly from one set number. */
export function generateSet<E, R>(
  generator: Generator<E, R>,
  setSeed: number,
  count: number,
  difficulty: Difficulty,
): Question<E>[] {
  return Array.from({ length: count }, (_, i) => generator.generate(deriveSeed(setSeed, i), difficulty));
}

/** Combine several marked parts into one result. */
export function combineResults(results: readonly MarkResult[]): MarkResult {
  return {
    score: results.reduce((sum, r) => sum + r.score, 0),
    maxScore: results.reduce((sum, r) => sum + r.maxScore, 0),
    perPartFeedback: results.flatMap((r) => r.perPartFeedback),
  };
}
