import { createRng } from '../rng';
import type { Difficulty, Generator } from '../types';

/**
 * Foundations demo: denary → 8-bit binary (1.1.2).
 * Exercises the whole question pipeline end to end. The full Number Systems
 * Suite (Phase 4) replaces this with generators in number-engine.
 */

const PLACE_VALUES = [128, 64, 32, 16, 8, 4, 2, 1] as const;
const MAX_BY_DIFFICULTY: Record<Difficulty, number> = { 1: 31, 2: 127, 3: 255 };

export interface DenaryToBinaryExpected {
  denary: number;
  binary: string;
}

export const denaryToBinary: Generator<DenaryToBinaryExpected, string> = {
  id: 'demo.denary-to-binary-8bit',
  title: 'Denary to 8-bit binary',
  syllabusRefs: ['1.1.2'],

  generate(seed, difficulty) {
    const rng = createRng(seed);
    const denary = rng.int(difficulty === 1 ? 1 : 16, MAX_BY_DIFFICULTY[difficulty]);
    const binary = denary.toString(2).padStart(8, '0');

    const workedSolution = ['Write the 8-bit place values: 128 64 32 16 8 4 2 1.'];
    let remaining = denary;
    for (const value of PLACE_VALUES) {
      if (value <= remaining) {
        workedSolution.push(`${value} fits into ${remaining}: write 1, leaving ${remaining - value}.`);
        remaining -= value;
      } else {
        workedSolution.push(`${value} does not fit into ${remaining}: write 0.`);
      }
    }
    workedSolution.push(`Answer: ${binary}`);

    return {
      generatorId: this.id,
      seed,
      difficulty,
      syllabusRef: '1.1.2',
      prompt: `Convert the denary number ${denary} into an 8-bit binary number.`,
      inputs: { denary },
      expected: { denary, binary },
      markScheme: [{ id: 'value', description: `${binary} (all 8 bits)`, marks: 1 }],
      hints: [
        'Start with the place values 128 64 32 16 8 4 2 1.',
        'Working from the left, write 1 under each place value that fits into what is left, and subtract it.',
      ],
      workedSolution,
    };
  },

  mark(response, expected) {
    const answer = response.replace(/\s+/g, '');
    let awarded = 0;
    let message: string;

    if (!/^[01]+$/.test(answer)) {
      message = 'A binary number uses only the digits 0 and 1.';
    } else if (answer === expected.binary) {
      awarded = 1;
      message = 'Correct.';
    } else if (parseInt(answer, 2) === expected.denary) {
      message = `Right value, but the question asks for 8 bits: ${expected.binary}.`;
    } else {
      message = `Not quite. ${answer} is ${parseInt(answer, 2)} in denary, not ${expected.denary}.`;
    }

    return { score: awarded, maxScore: 1, perPartFeedback: [{ partId: 'value', awarded, max: 1, message }] };
  },
};
