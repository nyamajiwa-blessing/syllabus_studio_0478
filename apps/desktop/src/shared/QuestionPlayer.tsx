import {
  DIFFICULTY_LABELS,
  deriveSeed,
  randomSetSeed,
  type Difficulty,
  type Generator,
  type MarkResult,
} from '@ss/question-engine';
import { useMemo, useState, type FormEvent } from 'react';
import { AnswerInputs, hasAnswer, QuestionText, toResponse } from './answers';
import { useApp } from './app-store';
import { recordAttempt } from './attempts';
import { SyllabusBadge } from './SyllabusBadge';

interface Props {
  moduleId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  generators: readonly Generator<any, any>[];
}

/**
 * Practise-mode player: one generated question at a time, hints on request,
 * instant marking, worked solution, and every attempt logged to progress.
 * Questions come from a set number, so a teacher can give the class "Set 4271".
 */
export function QuestionPlayer({ moduleId, generators }: Props) {
  const profileId = useApp((s) => s.activeProfileId);
  const [generatorId, setGeneratorId] = useState(generators[0]?.id ?? '');
  const [setSeed, setSetSeed] = useState(randomSetSeed);
  const [setInput, setSetInput] = useState(String(setSeed));
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [index, setIndex] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [hintsShown, setHintsShown] = useState(0);
  const [result, setResult] = useState<MarkResult | null>(null);
  const [startedAt, setStartedAt] = useState(() => Date.now());

  const generator = generators.find((g) => g.id === generatorId) ?? generators[0];
  const question = useMemo(
    () => generator?.generate(deriveSeed(setSeed, index), difficulty),
    [generator, setSeed, index, difficulty],
  );

  const restart = (nextIndex = 0) => {
    setIndex(nextIndex);
    setValues({});
    setHintsShown(0);
    setResult(null);
    setStartedAt(Date.now());
  };

  if (!generator || !question) return null;

  const applySet = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(setInput);
    if (Number.isInteger(n) && n >= 0) {
      setSetSeed(n);
      restart();
    }
  };

  const check = (e: FormEvent) => {
    e.preventDefault();
    if (result || !hasAnswer(question, values)) return;
    const marked = generator.mark(toResponse(question, values), question.expected);
    setResult(marked);
    void recordAttempt({
      profileId,
      moduleId,
      syllabusRef: question.syllabusRef,
      mode: 'practise',
      itemId: generator.id,
      seed: question.seed,
      score: marked.score,
      maxScore: marked.maxScore,
      durationMs: Date.now() - startedAt,
    });
  };

  const correct = result !== null && result.score === result.maxScore;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4 text-sm">
        {generators.length > 1 && (
          <label className="flex flex-col gap-1 text-muted">
            Topic
            <select
              value={generator.id}
              onChange={(e) => {
                setGeneratorId(e.target.value);
                restart();
              }}
              className="rounded-md border border-line bg-surface px-2 py-1 text-fg"
            >
              {generators.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.syllabusRefs[0]} · {g.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-muted">
          Difficulty
          <select
            value={difficulty}
            onChange={(e) => {
              setDifficulty(Number(e.target.value) as Difficulty);
              restart();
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
        <span className="ml-auto text-muted">
          Set {setSeed} · Question {index + 1}
        </span>
      </div>

      <article className="space-y-4 rounded-lg border border-line bg-surface p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{generator.title}</h2>
          <SyllabusBadge refs={[question.syllabusRef]} />
        </div>
        <QuestionText question={question} />

        <form onSubmit={check} className="space-y-3">
          <AnswerInputs question={question} values={values} onChange={setValues} disabled={result !== null} />
          {result === null ? (
            <button type="submit" className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg">
              Check
            </button>
          ) : (
            <button type="button" onClick={() => restart(index + 1)} className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg">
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
            <p className={`font-semibold ${correct ? 'text-good' : result.score > 0 ? 'text-warn' : 'text-bad'}`}>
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
          </div>
        )}
      </article>
    </div>
  );
}
