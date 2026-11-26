import {
  createRng,
  DIFFICULTY_LABELS,
  deriveSeed,
  randomSetSeed,
  type Difficulty,
  type Generator,
  type MarkResult,
  type Question,
} from '@ss/question-engine';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnswerInputs, modelAnswer, partsOf, QuestionText, toResponse } from './answers';
import { useApp } from './app-store';
import { recordAttempt } from './attempts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyGenerator = Generator<any, any>;

interface Props {
  moduleId: string;
  generators: readonly AnyGenerator[];
  /** Questions per set. */
  count?: number;
}

/**
 * Challenge mode for any module with question generators: a timed set of mixed
 * questions from one set number, no hints, marked at the end.
 */
export function GeneratorChallenge({ moduleId, generators, count = 8 }: Props) {
  const [setSeed, setSetSeed] = useState(randomSetSeed);
  const [setInput, setSetInput] = useState(String(setSeed));
  const [difficulty, setDifficulty] = useState<Difficulty>(2);
  const [round, setRound] = useState(0);

  const start = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(setInput);
    if (!Number.isInteger(n) || n < 0) return;
    setSetSeed(n);
    setRound((r) => r + 1);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={start} className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1 text-muted">
          Set number
          <input
            value={setInput}
            onChange={(e) => setSetInput(e.target.value.replace(/\D/g, ''))}
            inputMode="numeric"
            className="w-24 rounded-md border border-line bg-surface px-2 py-1 font-code text-fg"
          />
        </label>
        <label className="flex flex-col gap-1 text-muted">
          Difficulty
          <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value) as Difficulty)} className="rounded-md border border-line bg-surface px-2 py-1 text-fg">
            {([1, 2, 3] as const).map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md border border-line px-3 py-1 hover:bg-surface-2">
          Start set
        </button>
        <span className="pb-1 text-muted">Same set number and difficulty = same {count} questions for everyone.</span>
      </form>
      <ChallengeRun key={`${setSeed}:${difficulty}:${round}`} moduleId={moduleId} generators={generators} count={count} setSeed={setSeed} difficulty={difficulty} />
    </div>
  );
}

function ChallengeRun({ moduleId, generators, count, setSeed, difficulty }: Required<Props> & { setSeed: number; difficulty: Difficulty }) {
  const profileId = useApp((s) => s.activeProfileId);
  const items = useMemo(() => {
    // A shuffled mix of topics, cycling through every generator.
    const order = createRng(setSeed).shuffle(generators);
    return Array.from({ length: count }, (_, i) => {
      const generator = order[i % order.length] as AnyGenerator;
      return { generator, question: generator.generate(deriveSeed(setSeed, i), difficulty) as Question };
    });
  }, [generators, count, setSeed, difficulty]);

  const [answers, setAnswers] = useState<Record<string, string>[]>(() => items.map(() => ({})));
  const [index, setIndex] = useState(0);
  const [marks, setMarks] = useState<MarkResult[] | null>(null);
  const [startedAt] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (marks) return;
    const t = window.setInterval(() => setElapsed(Date.now() - startedAt), 1000);
    return () => window.clearInterval(t);
  }, [marks, startedAt]);

  const finish = () => {
    const duration = Date.now() - startedAt;
    setElapsed(duration);
    const m = items.map(({ generator, question }, i) => generator.mark(toResponse(question, answers[i] ?? {}), question.expected));
    setMarks(m);
    items.forEach(({ generator, question }, i) => {
      const r = m[i] as MarkResult;
      void recordAttempt({
        profileId,
        moduleId,
        syllabusRef: question.syllabusRef,
        mode: 'challenge',
        itemId: generator.id,
        seed: question.seed,
        score: r.score,
        maxScore: r.maxScore,
        durationMs: Math.round(duration / items.length),
      });
    });
  };

  const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

  if (marks) {
    const total = marks.reduce((s, m) => s + m.score, 0);
    const max = marks.reduce((s, m) => s + m.maxScore, 0);
    return (
      <div className="space-y-3" role="status">
        <p className="text-xl font-bold">
          {total} / {max} marks <span className="ml-2 text-base font-normal text-muted">in {mmss(elapsed)}</span>
        </p>
        <ol className="space-y-3">
          {items.map(({ question }, i) => {
            const m = marks[i] as MarkResult;
            const full = m.score === m.maxScore;
            const given = partsOf(question)
              .map((p) => (answers[i]?.[p.id] ?? '').trim())
              .filter(Boolean)
              .join('; ');
            return (
              <li key={i} className="rounded-md border border-line bg-surface p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <p>
                    <span className="mr-2 font-bold">{i + 1}.</span>
                    {question.prompt}
                    {question.display && <span className="ml-2 font-code whitespace-pre">{question.display.replace(/\n/g, '  ')}</span>}
                  </p>
                  <span className={`shrink-0 font-bold ${full ? 'text-good' : m.score > 0 ? 'text-warn' : 'text-bad'}`}>
                    {m.score} / {m.maxScore}
                  </span>
                </div>
                <p className="mt-1">
                  <span className="text-muted">Your answer: </span>
                  <span className="font-code">{given || '(blank)'}</span>
                  {!full && (
                    <>
                      <span className="ml-4 text-muted">Answer: </span>
                      <span className="font-code font-bold">{modelAnswer(question)}</span>
                    </>
                  )}
                </p>
                {!full && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-muted">Worked solution</summary>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                      {question.workedSolution.map((s, j) => (
                        <li key={j}>{s}</li>
                      ))}
                    </ol>
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  const item = items[index];
  if (!item) return null;
  return (
    <article className="space-y-4 rounded-lg border border-line bg-surface p-5">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>
          Question {index + 1} of {items.length} · {item.generator.title}
        </span>
        <span className="font-code" aria-label="Time taken">
          ⏱ {mmss(elapsed)}
        </span>
      </div>
      <QuestionText question={item.question} />
      <AnswerInputs
        key={index}
        idPrefix={`challenge-${index}`}
        question={item.question}
        values={answers[index] ?? {}}
        onChange={(v) => setAnswers((all) => all.map((a, i) => (i === index ? v : a)))}
      />
      <div className="flex gap-3">
        <button type="button" disabled={index === 0} onClick={() => setIndex((i) => i - 1)} className="rounded-md border border-line px-3 py-1.5 text-sm disabled:opacity-40">
          Previous
        </button>
        {index < items.length - 1 ? (
          <button type="button" onClick={() => setIndex((i) => i + 1)} className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-accent-fg">
            Next question
          </button>
        ) : (
          <button type="button" onClick={finish} className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-accent-fg">
            Finish and mark
          </button>
        )}
      </div>
    </article>
  );
}
