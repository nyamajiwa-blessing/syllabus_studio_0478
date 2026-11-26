import type { BugProgram, TraceProgram } from '@ss/question-engine';
import { buildTrace, checkFix, checkRow, runTests, type FixCheck, type RowCheck, type TestRun } from '@ss/trace-engine';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../shared/app-store';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { HowToTrace, InputsLine, ItemPicker, MarkOptionsControls, recordAttempt, useMarkOptions } from './common';
import { BUG_PROGRAMS, TRACE_PROGRAMS } from './content';
import { ProgramListing } from './ProgramListing';
import { StatusKey, TraceGrid } from './TraceGrid';

type Activity = 'guided' | 'bug';

/** M2 Practise: guided trace tables (7.7) and spot-the-bug (7.8). */
export default function TracePractise() {
  const [activity, setActivity] = useState<Activity>('guided');
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Activity" className="flex gap-2">
        {(
          [
            ['guided', 'Guided trace table', '7.7'],
            ['bug', 'Spot the bug', '7.8'],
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
      {activity === 'guided' ? <GuidedPicker /> : <BugPicker />}
    </div>
  );
}

// ---- Guided trace table ------------------------------------------------------------------

function GuidedPicker() {
  const [programId, setProgramId] = useState(TRACE_PROGRAMS[0]?.id ?? '');
  const [inputSet, setInputSet] = useState(0);
  const program = TRACE_PROGRAMS.find((p) => p.id === programId) ?? TRACE_PROGRAMS[0];
  if (!program) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <ItemPicker
          label="Program"
          items={TRACE_PROGRAMS}
          value={program.id}
          onChange={(id) => {
            setProgramId(id);
            setInputSet(0);
          }}
        />
        {program.inputSets.length > 1 && (
          <button type="button" onClick={() => setInputSet((i) => (i + 1) % program.inputSets.length)} className="text-sm text-accent hover:underline">
            Try different input values
          </button>
        )}
      </div>
      <Guided key={`${program.id}:${inputSet}`} program={program} inputSet={inputSet} />
    </div>
  );
}

function Guided({ program, inputSet }: { program: TraceProgram; inputSet: number }) {
  const profileId = useApp((s) => s.activeProfileId);
  const [markOptions, setMarkOptions] = useMarkOptions();
  const inputs = useMemo(() => program.inputSets[inputSet] ?? [], [program, inputSet]);
  const trace = useMemo(() => buildTrace(program.source, inputs, { columns: program.columns }), [program, inputs]);
  const { columns, rows } = trace.table;

  const [done, setDone] = useState<string[][]>([]);
  const [current, setCurrent] = useState<string[]>(() => columns.map(() => ''));
  const [check, setCheck] = useState<RowCheck | null>(null);
  const [tries, setTries] = useState(0);
  const [firstTime, setFirstTime] = useState(0);
  const [startedAt] = useState(() => Date.now());
  const row = done.length;
  const finished = row >= rows.length;

  const advance = (values: string[], right: boolean) => {
    const nextDone = [...done, values];
    const nextFirst = firstTime + (right && tries === 0 ? 1 : 0);
    setDone(nextDone);
    setFirstTime(nextFirst);
    setCurrent(columns.map(() => ''));
    setCheck(null);
    setTries(0);
    if (nextDone.length >= rows.length) {
      void recordAttempt({
        profileId,
        syllabusRef: '7.7',
        mode: 'practise',
        itemId: program.id,
        seed: inputSet,
        score: nextFirst,
        maxScore: rows.length,
        durationMs: Date.now() - startedAt,
      });
    }
  };

  const onCheck = (e: FormEvent) => {
    e.preventDefault();
    const result = checkRow(trace.table, row, current, markOptions);
    if (result.correct) advance(current, true);
    else {
      setCheck(result);
      setTries((t) => t + 1);
    }
  };

  const reveal = () => advance(columns.map((_, c) => rows[row]?.[c]?.value ?? ''), false);

  // Lines behind the values the learner got wrong, as hints.
  const hintLines = new Set<number>();
  const hints: string[] = [];
  check?.cells.forEach((cell, c) => {
    if (cell.status !== 'wrong' && cell.status !== 'missing') return;
    if (cell.line) {
      hintLines.add(cell.line);
      hints.push(`${columns[c]}: look at line ${cell.line}.`);
    } else {
      hints.push(`${columns[c]} doesn’t change in this row; leave it blank.`);
    }
  });

  const values = finished ? done : [...done, current];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="space-y-3">
        {program.description && <p>{program.description}</p>}
        <InputsLine inputs={inputs} />
        <ProgramListing source={program.source} highlight={hintLines} />
        <HowToTrace />
      </section>

      <section className="space-y-3">
        <form onSubmit={onCheck} className="space-y-3">
          <TraceGrid
            columns={columns}
            values={values}
            editable={(r) => !finished && r === row}
            onChange={(_r, c, v) => setCurrent((cur) => cur.map((x, i) => (i === c ? v : x)))}
            statuses={check ? [...done.map(() => undefined), check.cells.map((x) => x.status)] : undefined}
            caption={finished ? 'Completed trace table' : `Row ${row + 1} of ${rows.length}: fill in the values that change, then check.`}
          />
          {!finished && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
                Check row
              </button>
              {tries >= 2 && (
                <button type="button" onClick={reveal} className="rounded-md border border-line px-3 py-1.5 text-sm">
                  Show this row
                </button>
              )}
              <MarkOptionsControls options={markOptions} onChange={setMarkOptions} />
            </div>
          )}
        </form>

        {check && !check.correct && (
          <div role="status" className="space-y-1 rounded-md border border-bad/40 bg-bad/5 p-3 text-sm">
            <p className="font-semibold text-bad">Not quite. The highlighted lines in the program are where these values change.</p>
            <ul className="list-disc pl-5">
              {hints.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </div>
        )}
        {check && <StatusKey />}

        {finished && (
          <div role="status" className="space-y-2 rounded-md border border-good/40 bg-good/5 p-3">
            <p className="font-semibold text-good">
              Table complete: {firstTime} of {rows.length} rows right first time.
            </p>
            <p className="text-sm">
              <span className="text-muted">Output: </span>
              <span className="font-code">{trace.output.join(' / ') || '(none)'}</span>
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

// ---- Spot the bug ------------------------------------------------------------------------

function BugPicker() {
  const [bugId, setBugId] = useState(BUG_PROGRAMS[0]?.id ?? '');
  const program = BUG_PROGRAMS.find((p) => p.id === bugId) ?? BUG_PROGRAMS[0];
  if (!program) return null;
  return (
    <div className="space-y-3">
      <ItemPicker label="Program" items={BUG_PROGRAMS} value={program.id} onChange={setBugId} />
      <SpotTheBug key={program.id} program={program} />
    </div>
  );
}

function SpotTheBug({ program }: { program: BugProgram }) {
  const profileId = useApp((s) => s.activeProfileId);
  const lines = program.source.split('\n');
  const [line, setLine] = useState<number | null>(null);
  const [replacement, setReplacement] = useState('');
  const [result, setResult] = useState<FixCheck | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [outcome, setOutcome] = useState<'solved' | 'revealed' | null>(null);
  const [startedAt] = useState(() => Date.now());
  const original = useMemo(() => runTests(program.source, program.tests), [program]);

  const select = (n: number) => {
    if (outcome) return;
    setLine(n);
    setReplacement(lines[n - 1]?.trim() ?? '');
    setResult(null);
  };

  const finish = (how: 'solved' | 'revealed') => {
    setOutcome(how);
    void recordAttempt({
      profileId,
      syllabusRef: '7.8',
      mode: 'practise',
      itemId: program.id,
      seed: 0,
      score: how === 'solved' && !showHint ? 1 : 0,
      maxScore: 1,
      durationMs: Date.now() - startedAt,
    });
  };

  const test = (e: FormEvent) => {
    e.preventDefault();
    if (line === null || outcome) return;
    const r = checkFix(program.source, line, replacement, program.tests);
    setResult(r);
    setAttempts((a) => a + 1);
    if (r.passed) finish('solved');
  };

  const runs: readonly TestRun[] = result?.runs.length ? result.runs : original;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="space-y-3">
        <p>{program.description}</p>
        <p className="text-sm text-muted">There is one error in this program. Click the line you think is wrong, then correct it.</p>
        <ProgramListing
          source={program.source}
          selected={outcome === 'revealed' ? program.bugLine : line}
          onSelectLine={outcome ? undefined : select}
        />
        {program.hint && !outcome && (
          <button type="button" onClick={() => setShowHint(true)} disabled={showHint} className="text-sm text-accent hover:underline disabled:no-underline">
            {showHint ? `Hint: ${program.hint}` : 'Show a hint'}
          </button>
        )}
      </section>

      <section className="space-y-4">
        <form onSubmit={test} className="space-y-2">
          <label htmlFor="fix" className="block text-sm font-medium">
            {line === null ? 'Choose a line first' : `Corrected line ${line}`}
          </label>
          <div className="flex gap-2">
            <input
              id="fix"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value.replace(/<-/g, '←'))}
              disabled={line === null || outcome !== null}
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-md border border-line bg-bg px-3 py-1.5 font-code"
            />
            <button type="submit" disabled={line === null || outcome !== null} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg disabled:opacity-40">
              Test my fix
            </button>
          </div>
          {result && result.diagnostics.length > 0 && (
            <p className="text-sm text-bad">That line doesn’t compile: {result.diagnostics[0]?.message}</p>
          )}
        </form>

        <TestTable runs={runs} label={result?.runs.length ? 'With your fix' : 'The program as written'} />

        {outcome === 'solved' && (
          <div role="status" className="rounded-md border border-good/40 bg-good/5 p-3 text-sm">
            <p className="font-semibold text-good">All tests pass. Well done!</p>
            {line !== program.bugLine && (
              <p className="mt-1">
                Your change works. The planted error was on line {program.bugLine}; the model fix is{' '}
                <code className="font-code">{program.fix.trim()}</code>.
              </p>
            )}
          </div>
        )}
        {outcome === 'revealed' && (
          <div role="status" className="rounded-md border border-line bg-surface-2 p-3 text-sm">
            The error is on line {program.bugLine}. It should be <code className="font-code font-bold">{program.fix.trim()}</code>.
          </div>
        )}
        {!outcome && attempts >= 3 && (
          <button type="button" onClick={() => finish('revealed')} className="rounded-md border border-line px-3 py-1.5 text-sm">
            Show the answer
          </button>
        )}
      </section>
    </div>
  );
}

function TestTable({ runs, label }: { runs: readonly TestRun[]; label: string }) {
  return (
    <table className="w-full border-collapse text-sm">
      <caption className="mb-1 text-left text-muted">Tests: {label}</caption>
      <thead>
        <tr className="bg-surface-2 text-left">
          <th scope="col" className="border border-line px-2 py-1">Input</th>
          <th scope="col" className="border border-line px-2 py-1">Expected output</th>
          <th scope="col" className="border border-line px-2 py-1">Actual output</th>
          <th scope="col" className="border border-line px-2 py-1"><span className="sr-only">Result</span></th>
        </tr>
      </thead>
      <tbody className="font-code">
        {runs.map((r, i) => (
          <tr key={i} className="align-top">
            <td className="border border-line px-2 py-1">{r.inputs.join(', ') || '—'}</td>
            <td className="border border-line px-2 py-1 whitespace-pre-line">{r.expected.join('\n')}</td>
            <td className="border border-line px-2 py-1 whitespace-pre-line">
              {r.actual.slice(0, 8).join('\n')}
              {r.actual.length > 8 && `\n… (${r.actual.length - 8} more lines)`}
              {r.error && <div className="font-sans text-bad">{r.error}</div>}
            </td>
            <td className={`border border-line px-2 py-1 text-center font-sans font-bold ${r.passed ? 'text-good' : 'text-bad'}`}>
              {r.passed ? '✓' : '✗'}
              <span className="sr-only">{r.passed ? 'passed' : 'failed'}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
