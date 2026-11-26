import type { TraceProgram } from '@ss/question-engine';
import { buildTrace, markTable, type TraceMark } from '@ss/trace-engine';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../shared/app-store';
import { HowToTrace, InputsLine, ItemPicker, MarkOptionsControls, recordAttempt, useMarkOptions } from './common';
import { TRACE_PROGRAMS } from './content';
import { ProgramListing } from './ProgramListing';
import { StatusKey, TraceGrid } from './TraceGrid';

/** Extra blank rows, as on an exam paper, so the number of rows doesn't give the answer away. */
const SPARE_ROWS = 2;

/** M2 Challenge: complete the whole trace table, then it's marked column by column, like a mark scheme. */
export default function TraceChallenge() {
  const [programId, setProgramId] = useState(TRACE_PROGRAMS[0]?.id ?? '');
  const [round, setRound] = useState(0);
  const program = TRACE_PROGRAMS.find((p) => p.id === programId) ?? TRACE_PROGRAMS[0];
  if (!program) return null;
  // Use a different set of input values each time the learner tries again.
  const inputSet = round % program.inputSets.length;
  return (
    <div className="space-y-3">
      <ItemPicker
        label="Program"
        items={TRACE_PROGRAMS}
        value={program.id}
        onChange={(id) => {
          setProgramId(id);
          setRound(0);
        }}
      />
      <Exam key={`${program.id}:${round}`} program={program} inputSet={inputSet} onAgain={() => setRound((r) => r + 1)} />
    </div>
  );
}

function Exam({ program, inputSet, onAgain }: { program: TraceProgram; inputSet: number; onAgain(): void }) {
  const profileId = useApp((s) => s.activeProfileId);
  const [markOptions, setMarkOptions] = useMarkOptions();
  const inputs = useMemo(() => program.inputSets[inputSet] ?? [], [program, inputSet]);
  const trace = useMemo(() => buildTrace(program.source, inputs, { columns: program.columns }), [program, inputs]);
  const { columns, rows } = trace.table;
  const rowCount = rows.length + SPARE_ROWS;

  const [values, setValues] = useState<string[][]>(() => Array.from({ length: rowCount }, () => columns.map(() => '')));
  const [mark, setMark] = useState<TraceMark | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);
  const [taken, setTaken] = useState(0);

  useEffect(() => {
    if (mark) return;
    const t = window.setInterval(() => setElapsed(Date.now() - startedAt), 1000);
    return () => window.clearInterval(t);
  }, [mark, startedAt]);

  const submit = () => {
    const m = markTable(trace.table, values, markOptions);
    const duration = Date.now() - startedAt;
    setTaken(duration);
    setMark(m);
    void recordAttempt({
      profileId,
      syllabusRef: '7.7',
      mode: 'challenge',
      itemId: program.id,
      seed: inputSet,
      score: m.score,
      maxScore: m.maxScore,
      durationMs: duration,
    });
  };

  const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  const expectedValues = rows.map((r) => r.map((c) => c?.value ?? ''));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="space-y-3">
        {program.description && <p>{program.description}</p>}
        <InputsLine inputs={inputs} />
        <ProgramListing source={program.source} />
        <HowToTrace />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">Complete the trace table. No hints; it is marked when you submit.</span>
          <span className="font-code" aria-label="Time taken">
            ⏱ {mmss(mark ? taken : elapsed)}
          </span>
        </div>
        <TraceGrid
          columns={columns}
          values={values}
          editable={() => !mark}
          onChange={(r, c, v) => setValues((prev) => prev.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)))}
          statuses={mark?.cells}
        />

        {!mark ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={submit} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
              Submit for marking
            </button>
            <MarkOptionsControls options={markOptions} onChange={setMarkOptions} />
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <p className="text-lg font-semibold">
              {mark.score} / {mark.maxScore} marks
              <span className="ml-2 text-sm font-normal text-muted">(one mark for each column with every value correct, in order)</span>
            </p>
            <ul className="space-y-1 text-sm">
              {mark.columns.map((c) => (
                <li key={c.column} className="flex gap-2">
                  <span className={`w-5 font-bold ${c.correct ? 'text-good' : 'text-bad'}`}>{c.correct ? '✓' : '✗'}</span>
                  <span className="w-28 font-code font-bold">{c.column}</span>
                  {!c.correct && (
                    <span className="text-muted">
                      expected <span className="font-code">{c.expected.join(', ') || '(nothing)'}</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <StatusKey />
            <div className="flex gap-3">
              <button type="button" onClick={() => setShowAnswer((s) => !s)} className="rounded-md border border-line px-3 py-1.5 text-sm">
                {showAnswer ? 'Hide' : 'Show'} the model answer
              </button>
              <button type="button" onClick={onAgain} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
                Try again{program.inputSets.length > 1 ? ' with new values' : ''}
              </button>
            </div>
            {showAnswer && <TraceGrid columns={columns} values={expectedValues} caption="Model answer" />}
          </div>
        )}
      </section>
    </div>
  );
}
