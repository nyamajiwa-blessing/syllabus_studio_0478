import { DIFFICULTY_LABELS, randomSetSeed, type Difficulty } from '@ss/question-engine';
import { CATEGORIES, CATEGORY_LABELS, classify, classifySet, DEFINITIONS, describeRule, fits, type Category } from '@ss/validation-engine';
import { useMemo, useState } from 'react';
import { useApp } from '../../shared/app-store';
import { recordAttempt } from '../../shared/attempts';
import { QuestionPlayer } from '../../shared/QuestionPlayer';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { VALIDATION_GENERATORS } from './content';
import { CategoryChips } from './TestDataTool';

/** M8 Practise: generated questions, and classifying a whole set of test data. */
export default function ValidationPractise() {
  const [activity, setActivity] = useState<'questions' | 'classify'>('questions');
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Activity" className="flex flex-wrap gap-2">
        {(
          [
            ['questions', 'Questions', '7.5–7.6, 2.2.3'],
            ['classify', 'Classify test data', '7.6'],
          ] as const
        ).map(([value, label, ref]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={activity === value}
            onClick={() => setActivity(value)}
            className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm font-medium aria-checked:border-accent aria-checked:bg-accent/10"
          >
            {label} <SyllabusBadge refs={[ref]} />
          </button>
        ))}
      </div>
      {activity === 'questions' ? <QuestionPlayer moduleId="validation" generators={VALIDATION_GENERATORS} /> : <ClassifyRounds />}
    </div>
  );
}

function ClassifyRounds() {
  const [seed, setSeed] = useState(randomSetSeed);
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 text-sm">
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
        <button type="button" onClick={() => setSeed(randomSetSeed())} className="rounded-md border border-line px-3 py-1.5 hover:bg-surface-2">
          New rule
        </button>
      </div>
      <Classify key={`${seed}:${difficulty}`} seed={seed} difficulty={difficulty} onNext={() => setSeed(randomSetSeed())} />
    </div>
  );
}

function Classify({ seed, difficulty, onNext }: { seed: number; difficulty: Difficulty; onNext(): void }) {
  const profileId = useApp((s) => s.activeProfileId);
  const { rule, values } = useMemo(() => classifySet(seed, difficulty), [seed, difficulty]);
  const [answers, setAnswers] = useState<(Category | null)[]>(() => values.map(() => null));
  const [checked, setChecked] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const score = values.filter((v, i) => answers[i] && fits(rule, v, answers[i] as Category)).length;

  const check = () => {
    setChecked(true);
    void recordAttempt({ profileId, moduleId: 'validation', syllabusRef: '7.6', mode: 'practise', itemId: 'classify-set', seed, score, maxScore: values.length, durationMs: Date.now() - startedAt });
  };

  return (
    <div className="space-y-3">
      <p className="text-lg font-medium">{describeRule(rule)}</p>
      <p className="text-sm text-muted">Choose the type of test data for each value. Where a value fits two types, either is accepted.</p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-surface-2 text-left">
            <th scope="col" className="border border-line px-2 py-1">Value</th>
            <th scope="col" className="border border-line px-2 py-1">Type of test data</th>
            {checked && <th scope="col" className="border border-line px-2 py-1">Feedback</th>}
          </tr>
        </thead>
        <tbody>
          {values.map((v, i) => {
            const right = checked && answers[i] && fits(rule, v, answers[i] as Category);
            return (
              <tr key={v} className={checked ? (right ? 'bg-good/10' : 'bg-bad/10') : ''}>
                <td className="border border-line px-2 py-1 font-code">
                  {v}
                  {rule.kind === 'length' && <span className="ml-1 font-sans text-xs text-muted">({v.length} characters)</span>}
                </td>
                <td className="border border-line px-2 py-1">
                  <fieldset className="flex flex-wrap gap-3" disabled={checked}>
                    <legend className="sr-only">Type of test data for {v}</legend>
                    {CATEGORIES.map((c) => (
                      <label key={c} className="flex items-center gap-1">
                        <input type="radio" name={`value-${i}`} checked={answers[i] === c} onChange={() => setAnswers((a) => a.map((x, j) => (j === i ? c : x)))} />
                        {CATEGORY_LABELS[c]}
                      </label>
                    ))}
                  </fieldset>
                </td>
                {checked && (
                  <td className="border border-line px-2 py-1 text-xs">
                    <CategoryChips categories={classify(rule, v).categories} /> {classify(rule, v).explanation}
                    {!right && answers[i] && <div className="mt-1 text-muted">{DEFINITIONS[answers[i] as Category]}</div>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!checked ? (
        <button type="button" onClick={check} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
          Check
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className={`font-semibold ${score === values.length ? 'text-good' : 'text-warn'}`}>
            {score} / {values.length} correct
          </p>
          <button type="button" onClick={onNext} className="rounded-md border border-line px-3 py-1.5 text-sm">
            Next rule
          </button>
        </div>
      )}
    </div>
  );
}
