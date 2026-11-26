import { markLogicTask, modelAnswer, type LogicMark, type LogicTask, type Representation, type Target } from '@ss/logic-engine';
import { DIFFICULTY_LABELS, randomSetSeed, type Difficulty } from '@ss/question-engine';
import { useMemo, useState } from 'react';
import { useApp } from '../../shared/app-store';
import { recordAttempt } from '../../shared/attempts';
import { AnswerEditor, initialAnswer, instruction, label, makeTask, REPRESENTATIONS, TaskSource, toAnswer, type AnswerState } from './tasks';

const TARGETS: Target[] = ['circuit', 'table', 'expression'];

/** M3 Practise: convert between statements, expressions, circuits and truth tables, with instant feedback. */
export default function LogicPractise() {
  const [source, setSource] = useState<Representation>('statement');
  const [target, setTarget] = useState<Target>('circuit');
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [seed, setSeed] = useState(randomSetSeed);
  const task = useMemo(() => makeTask(source, target, seed, difficulty), [source, target, seed, difficulty]);

  const changeSource = (s: Representation) => {
    setSource(s);
    if (s === target) setTarget(TARGETS.find((t) => t !== s) ?? 'circuit');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4 text-sm">
        <label className="flex flex-col gap-1 text-muted">
          From
          <select value={source} onChange={(e) => changeSource(e.target.value as Representation)} className="rounded-md border border-line bg-surface px-2 py-1 text-fg">
            {REPRESENTATIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <span className="pb-1.5 text-muted">→</span>
        <label className="flex flex-col gap-1 text-muted">
          To
          <select value={target} onChange={(e) => setTarget(e.target.value as Target)} className="rounded-md border border-line bg-surface px-2 py-1 text-fg">
            {TARGETS.filter((t) => t !== source).map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        {source !== 'statement' && (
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
        )}
        <button type="button" onClick={() => setSeed(randomSetSeed())} className="rounded-md border border-line px-3 py-1.5 hover:bg-surface-2">
          New problem
        </button>
      </div>
      <PractiseTask key={`${source}-${target}-${seed}-${difficulty}`} task={task} seed={seed} onNext={() => setSeed(randomSetSeed())} />
    </div>
  );
}

function PractiseTask({ task, seed, onNext }: { task: LogicTask; seed: number; onNext(): void }) {
  const profileId = useApp((s) => s.activeProfileId);
  const [answer, setAnswer] = useState<AnswerState>(() => initialAnswer(task));
  const [mark, setMark] = useState<LogicMark | null>(null);
  const [checks, setChecks] = useState(0);
  const [showModel, setShowModel] = useState(false);
  const [startedAt] = useState(() => Date.now());

  const check = () => {
    const m = markLogicTask(task, toAnswer(task, answer));
    setMark(m);
    if (checks === 0) {
      void recordAttempt({
        profileId,
        moduleId: 'logic',
        syllabusRef: '10.3',
        mode: 'practise',
        itemId: `${task.source}-${task.target}`,
        seed,
        score: m.score,
        maxScore: m.maxScore,
        durationMs: Date.now() - startedAt,
      });
    }
    setChecks((c) => c + 1);
  };

  const full = mark && mark.score === mark.maxScore;
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="space-y-2">
        <p className="font-medium">{instruction(task)}</p>
        <TaskSource task={task} />
      </section>
      <section className="space-y-3">
        <AnswerEditor
          task={task}
          answer={answer}
          onChange={(a) => {
            setAnswer(a);
            setMark(null);
          }}
          live
          wrongRows={mark ? new Set(mark.wrongRows) : undefined}
        />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={check} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
            Check
          </button>
          {checks > 0 && !full && (
            <button type="button" onClick={() => setShowModel((s) => !s)} className="rounded-md border border-line px-3 py-1.5 text-sm">
              {showModel ? 'Hide' : 'Show'} the model answer
            </button>
          )}
          {full && (
            <button type="button" onClick={onNext} className="rounded-md border border-line px-3 py-1.5 text-sm">
              Next problem
            </button>
          )}
        </div>
        {mark && (
          <div role="status" className={`space-y-1 rounded-md border p-3 text-sm ${full ? 'border-good/40 bg-good/5' : mark.score > 0 ? 'border-warn/40 bg-warn/5' : 'border-bad/40 bg-bad/5'}`}>
            <p className={`font-semibold ${full ? 'text-good' : mark.score > 0 ? 'text-warn' : 'text-bad'}`}>
              {mark.score} / {mark.maxScore} mark{mark.maxScore > 1 ? 's' : ''}
            </p>
            {mark.feedback.map((f) => (
              <p key={f}>{f}</p>
            ))}
          </div>
        )}
        {showModel && (
          <p className="text-sm">
            <span className="text-muted">Model answer: </span>
            <span className="font-code font-bold">{modelAnswer(task)}</span>
          </p>
        )}
      </section>
    </div>
  );
}
