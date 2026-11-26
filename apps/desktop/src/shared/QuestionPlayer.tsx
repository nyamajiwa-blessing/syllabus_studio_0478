import {
  DIFFICULTY_LABELS,
  deriveSeed,
  randomSetSeed,
  type Difficulty,
  type Generator,
  type MarkResult,
} from '@ss/question-engine';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { progressStore } from '../platform/progress';
import { useApp } from './app-store';
import { SyllabusBadge } from './SyllabusBadge';

interface Props {
  moduleId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  generator: Generator<any, string>;
}

/**
 * Practise-mode player: one generated question at a time, hints on request,
 * instant marking, worked solution, and every attempt logged to progress.
 * Questions come from a set number, so a teacher can give the class "Set 4271".
 */
export function QuestionPlayer({ moduleId, generator }: Props) {
  const profileId = useApp((s) => s.activeProfileId);
  const [setSeed, setSetSeed] = useState(randomSetSeed);
  const [setInput, setSetInput] = useState(String(setSeed));
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [hintsShown, setHintsShown] = useState(0);
  const [result, setResult] = useState<MarkResult | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const startedAt = useRef(0);

  const question = useMemo(
    () => generator.generate(deriveSeed(setSeed, index), difficulty),
    [generator, setSeed, index, difficulty],
  );

  useEffect(() => {
    startedAt.current = performance.now();
  }, [question]);

  const resetQuestion = () => {
    setAnswer('');
    setHintsShown(0);
    setResult(null);
    setSaveError(null);
  };

  const applySet = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(setInput);
    if (Number.isInteger(n) && n >= 0) {
      setSetSeed(n);
      setIndex(0);
      resetQuestion();
    }
  };

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (result || !answer.trim()) return;
    const marked = generator.mark(answer, question.expected);
    setResult(marked);
    if (!profileId) return;
    try {
      await (await progressStore()).record({
        profileId,
        moduleId,
        syllabusRef: question.syllabusRef,
        mode: 'practise',
        generatorId: generator.id,
        seed: question.seed,
        score: marked.score,
        maxScore: marked.maxScore,
        durationMs: Math.round(performance.now() - startedAt.current),
      });
    } catch (err) {
      console.error('Could not save attempt', err);
      setSaveError('This attempt could not be saved to your progress.');
    }
  };

  const correct = result !== null && result.score === result.maxScore;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4 text-sm">
        <form onSubmit={applySet} className="flex items-end gap-2">
          <label className="flex flex-col gap-1 text-muted">
            Set number
            <input
              value={setInput}
              onChange={(e) => setSetInput(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              className="w-24 rounded-md border border-line bg-surface px-2 py-1 font-code text-fg"
            />
          </label>
          <button type="submit" className="rounded-md border border-line px-3 py-1 hover:bg-surface-2">
            Load set
          </button>
        </form>
        <label className="flex flex-col gap-1 text-muted">
          Difficulty
          <select
            value={difficulty}
            onChange={(e) => {
              setDifficulty(Number(e.target.value) as Difficulty);
              setIndex(0);
              resetQuestion();
            }}
            className="rounded-md border border-line bg-surface px-2 py-1 text-fg"
          >
            {([1, 2, 3] as const).map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>
        </label>
        <span className="ml-auto text-muted">
          Set {setSeed} · Question {index + 1}
        </span>
      </div>

      <article className="space-y-4 rounded-lg border border-line bg-surface p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{generator.title}</h2>
          <SyllabusBadge refs={[question.syllabusRef]} />
        </div>
        <p className="text-lg">{question.prompt}</p>

        <form onSubmit={check} className="flex flex-wrap gap-2">
          <label htmlFor="answer" className="sr-only">
            Your answer
          </label>
          <input
            id="answer"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={result !== null}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-line bg-bg px-3 py-2 font-code text-lg"
          />
          {result === null ? (
            <button type="submit" className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg">
              Check
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIndex((i) => i + 1);
                resetQuestion();
              }}
              className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg"
            >
              Next question
            </button>
          )}
        </form>

        {result === null && hintsShown < question.hints.length && (
          <button type="button" onClick={() => setHintsShown((n) => n + 1)} className="text-sm text-accent hover:underline">
            {hintsShown === 0 ? 'Show a hint' : 'Show another hint'}
          </button>
        )}
        {hintsShown > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {question.hints.slice(0, hintsShown).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}

        {result && (
          <div role="status" className="space-y-3">
            <p className={`font-semibold ${correct ? 'text-good' : 'text-bad'}`}>
              {correct ? '✓' : '✗'} {result.score} / {result.maxScore} mark{result.maxScore === 1 ? '' : 's'}
            </p>
            <ul className="space-y-1 text-sm">
              {result.perPartFeedback.map((p) => (
                <li key={p.partId}>{p.message}</li>
              ))}
            </ul>
            <details open={!correct} className="rounded-md bg-surface-2 p-3 text-sm">
              <summary className="cursor-pointer font-medium">Worked solution</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                {question.workedSolution.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </details>
            {saveError && <p className="text-sm text-bad">{saveError}</p>}
          </div>
        )}
      </article>
    </div>
  );
}
