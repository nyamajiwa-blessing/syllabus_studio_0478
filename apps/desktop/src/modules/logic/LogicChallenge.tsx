import { markLogicTask, modelAnswer, type LogicMark, type Representation, type Target } from '@ss/logic-engine';
import { deriveSeed, randomSetSeed } from '@ss/question-engine';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../shared/app-store';
import { recordAttempt } from '../../shared/attempts';
import { AnswerEditor, initialAnswer, instruction, label, makeTask, TaskSource, toAnswer, type AnswerState } from './tasks';

/** One of each kind of conversion the exam asks for. */
const PLAN: [Representation, Target][] = [
  ['statement', 'circuit'],
  ['expression', 'table'],
  ['circuit', 'expression'],
  ['table', 'expression'],
  ['statement', 'expression'],
];

/** M3 Challenge: five mixed conversions from one set number, with no feedback until the end. */
export default function LogicChallenge() {
  const [setSeed, setSetSeed] = useState(randomSetSeed);
  const [setInput, setSetInput] = useState(String(setSeed));
  const [round, setRound] = useState(0);

  const load = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(setInput);
    if (Number.isInteger(n) && n >= 0) {
      setSetSeed(n);
      setRound((r) => r + 1);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={load} className="flex items-end gap-2 text-sm">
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
          Start set
        </button>
        <span className="pb-1 text-muted">Everyone with the same set number gets the same five questions.</span>
      </form>
      <ChallengeSet key={`${setSeed}:${round}`} setSeed={setSeed} />
    </div>
  );
}

function ChallengeSet({ setSeed }: { setSeed: number }) {
  const profileId = useApp((s) => s.activeProfileId);
  const tasks = useMemo(() => PLAN.map(([s, t], i) => makeTask(s, t, deriveSeed(setSeed, i), 2)), [setSeed]);
  const [answers, setAnswers] = useState<AnswerState[]>(() => tasks.map(initialAnswer));
  const [index, setIndex] = useState(0);
  const [marks, setMarks] = useState<LogicMark[] | null>(null);
  const [startedAt] = useState(() => Date.now());

  const finish = () => {
    const m = tasks.map((t, i) => markLogicTask(t, toAnswer(t, answers[i] as AnswerState)));
    setMarks(m);
    void recordAttempt({
      profileId,
      moduleId: 'logic',
      syllabusRef: '10.3',
      mode: 'challenge',
      itemId: 'mixed-set',
      seed: setSeed,
      score: m.reduce((s, x) => s + x.score, 0),
      maxScore: m.reduce((s, x) => s + x.maxScore, 0),
      durationMs: Date.now() - startedAt,
    });
  };

  if (marks) {
    const total = marks.reduce((s, m) => s + m.score, 0);
    const max = marks.reduce((s, m) => s + m.maxScore, 0);
    return (
      <div className="space-y-3" role="status">
        <p className="text-xl font-bold">
          {total} / {max} marks
        </p>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-surface-2 text-left">
              <th scope="col" className="border border-line px-2 py-1">#</th>
              <th scope="col" className="border border-line px-2 py-1">Task</th>
              <th scope="col" className="border border-line px-2 py-1">Marks</th>
              <th scope="col" className="border border-line px-2 py-1">Feedback</th>
              <th scope="col" className="border border-line px-2 py-1">Model answer</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t, i) => {
              const m = marks[i] as LogicMark;
              return (
                <tr key={i} className="align-top">
                  <td className="border border-line px-2 py-1">{i + 1}</td>
                  <td className="border border-line px-2 py-1">
                    {label(t.source)} → {label(t.target)}
                  </td>
                  <td className={`border border-line px-2 py-1 font-bold ${m.score === m.maxScore ? 'text-good' : m.score > 0 ? 'text-warn' : 'text-bad'}`}>
                    {m.score} / {m.maxScore}
                  </td>
                  <td className="border border-line px-2 py-1">{m.feedback.join(' ')}</td>
                  <td className="border border-line px-2 py-1 font-code">{modelAnswer(t)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const task = tasks[index];
  if (!task) return null;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Question {index + 1} of {tasks.length} · {label(task.source)} → {label(task.target)}
      </p>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="space-y-2">
          <p className="font-medium">{instruction(task)}</p>
          <TaskSource task={task} />
        </section>
        <section className="space-y-3">
          <AnswerEditor
            key={index}
            task={task}
            answer={answers[index] as AnswerState}
            onChange={(a) => setAnswers((all) => all.map((x, i) => (i === index ? a : x)))}
            live={false}
          />
          <div className="flex gap-3">
            <button type="button" disabled={index === 0} onClick={() => setIndex((i) => i - 1)} className="rounded-md border border-line px-3 py-1.5 text-sm disabled:opacity-40">
              Previous
            </button>
            {index < tasks.length - 1 ? (
              <button type="button" onClick={() => setIndex((i) => i + 1)} className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-accent-fg">
                Next question
              </button>
            ) : (
              <button type="button" onClick={finish} className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-accent-fg">
                Finish and mark
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
