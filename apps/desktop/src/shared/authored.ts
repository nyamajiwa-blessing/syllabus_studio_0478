import { createRng, type ContentItem, type Generator } from '@ss/question-engine';
import { importedItems } from '../platform/content';

type AuthoredQuestion = Extract<ContentItem, { kind: 'question' }>;

/** Do two syllabus references overlap? "9.2" covers "9.2.1"; "7.5" covers "7.5(a)". */
export function refsOverlap(a: string, b: string): boolean {
  const within = (x: string, y: string) => x === y || x.startsWith(`${y}.`) || x.startsWith(`${y}(`);
  return within(a, b) || within(b, a);
}

const normalise = (s: string, caseSensitive: boolean) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return caseSensitive ? t : t.toLowerCase();
};

/** A Practise/Challenge topic made from a teacher's imported short-answer questions. */
export function authoredGenerator(items: readonly AuthoredQuestion[]): Generator<{ item: AuthoredQuestion }, string> {
  return {
    id: 'teacher.questions',
    title: 'Your teacher’s questions',
    syllabusRefs: [...new Set(items.flatMap((i) => i.syllabusRefs))],
    generate(seed, difficulty) {
      const item = createRng(seed).pick(items);
      return {
        generatorId: 'teacher.questions',
        seed,
        difficulty,
        syllabusRef: item.syllabusRefs[0] as string,
        prompt: item.prompt,
        inputs: { id: item.id },
        expected: { item },
        markScheme: [{ id: 'answer', description: item.acceptedAnswers[0] as string, marks: item.marks }],
        hints: item.hints,
        workedSolution: item.workedSolution,
      };
    },
    mark(response, { item }) {
      const given = normalise(response, item.caseSensitive);
      const ok = item.acceptedAnswers.some((a) => normalise(a, item.caseSensitive) === given);
      return {
        score: ok ? item.marks : 0,
        maxScore: item.marks,
        perPartFeedback: [{ partId: 'answer', awarded: ok ? item.marks : 0, max: item.marks, message: ok ? 'Correct.' : `Accepted answer: ${item.acceptedAnswers[0]}.` }],
      };
    },
  };
}

/** The teacher's questions for a module, as a generator, or none if there are none. */
export function authoredFor(moduleRefs: readonly string[]): Generator<{ item: AuthoredQuestion }, string>[] {
  const items = importedItems('question').filter((q) => q.syllabusRefs.some((r) => moduleRefs.some((m) => refsOverlap(r, m))));
  return items.length ? [authoredGenerator(items)] : [];
}
