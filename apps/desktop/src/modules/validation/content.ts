import pack from '@ss/content/check-digits.json';
import { validateContentPack, type CheckDigitAlgorithm } from '@ss/question-engine';
import { makeValidationGenerators } from '@ss/validation-engine';

const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(`Bundled check-digit algorithms are invalid: ${parsed.errors.join('; ')}`);

export const CHECK_DIGIT_ALGORITHMS: readonly (CheckDigitAlgorithm & { id: string })[] = parsed.pack.items.flatMap((i) =>
  i.kind === 'check-digit-algorithm' ? [i] : [],
);

export const VALIDATION_GENERATORS = makeValidationGenerators(CHECK_DIGIT_ALGORITHMS);
