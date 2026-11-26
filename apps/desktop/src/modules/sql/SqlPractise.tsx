import { DIFFICULTY_LABELS, randomSetSeed, type Difficulty, type SqlFieldType } from '@ss/question-engine';
import {
  checkGaps,
  formatCell,
  gapTask,
  keyCheck,
  predictTask,
  sameCell,
  TYPE_LABELS,
  typeReason,
  type GapTask,
  type ResultSet,
  type Table,
} from '@ss/sql-engine';
import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../../shared/app-store';
import { recordAttempt } from '../../shared/attempts';
import { DataTable } from '../../shared/DataTable';
import { QuestionPlayer } from '../../shared/QuestionPlayer';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { SQL_GENERATORS, SQL_TABLES } from './content';
import { TableView } from './TableView';

type Activity = 'questions' | 'predict' | 'complete' | 'design';

const ACTIVITIES: { value: Activity; label: string; refs: string[] }[] = [
  { value: 'questions', label: 'Questions', refs: ['9.1–9.4'] },
  { value: 'predict', label: 'Predict the output', refs: ['9.4'] },
  { value: 'complete', label: 'Complete the script', refs: ['9.4'] },
  { value: 'design', label: 'Table designer', refs: ['9.1–9.3'] },
];

/** M7 Practise: generated questions plus three hands-on SQL activities. */
export default function SqlPractise() {
  const [activity, setActivity] = useState<Activity>('questions');
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Activity" className="flex flex-wrap gap-2">
        {ACTIVITIES.map((a) => (
          <button
            key={a.value}
            type="button"
            role="radio"
            aria-checked={activity === a.value}
            onClick={() => setActivity(a.value)}
            className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm font-medium aria-checked:border-accent aria-checked:bg-accent/10"
          >
            {a.label} <SyllabusBadge refs={a.refs} />
          </button>
        ))}
      </div>
      {activity === 'questions' && <QuestionPlayer moduleId="sql" generators={SQL_GENERATORS} />}
      {activity === 'predict' && <Rounds render={(seed, d, next) => <Predict key={`${seed}:${d}`} seed={seed} difficulty={d} onNext={next} />} />}
      {activity === 'complete' && <Rounds render={(seed, d, next) => <Complete key={`${seed}:${d}`} seed={seed} difficulty={d} onNext={next} />} />}
      {activity === 'design' && <Designer />}
    </div>
  );
}

/** Difficulty picker and a fresh seed for each new task. */
function Rounds({ render }: { render(seed: number, difficulty: Difficulty, next: () => void): ReactNode }) {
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
          New task
        </button>
      </div>
      {render(seed, difficulty, () => setSeed(randomSetSeed()))}
    </div>
  );
}

function ResultGrid({ result, caption }: { result: ResultSet; caption: string }) {
  return <DataTable caption={caption} columns={result.columns} rows={result.rows.map((r) => r.map((c, i) => formatCell(c, result.types[i])))} />;
}

function Feedback({ score, max, children }: { score: number; max: number; children?: ReactNode }) {
  const full = score === max;
  return (
    <div role="status" className={`space-y-1 rounded-md border p-3 text-sm ${full ? 'border-good/40 bg-good/5' : score > 0 ? 'border-warn/40 bg-warn/5' : 'border-bad/40 bg-bad/5'}`}>
      <p className={`font-semibold ${full ? 'text-good' : score > 0 ? 'text-warn' : 'text-bad'}`}>
        {score} / {max} mark{max === 1 ? '' : 's'}
      </p>
      {children}
    </div>
  );
}

// ---- Predict the output ----------------------------------------------------------------

type RowStatus = 'right' | 'wrong' | 'extra' | '';

function markGrid(expected: ResultSet, grid: string[][], ordered: boolean): { score: number; status: RowStatus[]; missing: number } {
  const matches = (g: string[], row: number) => (expected.rows[row] ?? []).every((cell, j) => sameCell(g[j] ?? '', cell, expected.types[j]));
  const status: RowStatus[] = grid.map(() => '');
  const used = new Set<number>();
  let filledIndex = 0;
  grid.forEach((g, i) => {
    if (!g.some((c) => c.trim())) return;
    const k = filledIndex++;
    if (k >= expected.rows.length) {
      status[i] = 'extra';
      return;
    }
    if (ordered) status[i] = matches(g, k) ? 'right' : 'wrong';
    else {
      const hit = expected.rows.findIndex((_, r) => !used.has(r) && matches(g, r));
      if (hit >= 0) used.add(hit);
      status[i] = hit >= 0 ? 'right' : 'wrong';
    }
  });
  const right = status.filter((s) => s === 'right').length;
  const extra = status.filter((s) => s === 'extra').length;
  return { score: Math.max(0, right - extra), status, missing: Math.max(0, expected.rows.length - filledIndex) };
}

function Predict({ seed, difficulty, onNext }: { seed: number; difficulty: Difficulty; onNext(): void }) {
  const profileId = useApp((s) => s.activeProfileId);
  const task = useMemo(() => predictTask(seed, difficulty, SQL_TABLES), [seed, difficulty]);
  const width = task.result.columns.length;
  const [grid, setGrid] = useState<string[][]>(() => Array.from({ length: task.result.rows.length + 2 }, () => Array.from({ length: width }, () => '')));
  const [mark, setMark] = useState<ReturnType<typeof markGrid> | null>(null);
  const [startedAt] = useState(() => Date.now());
  const ordered = !!task.query.orderBy;

  const check = () => {
    const m = markGrid(task.result, grid, ordered);
    setMark(m);
    void recordAttempt({ profileId, moduleId: 'sql', syllabusRef: '9.4', mode: 'practise', itemId: 'predict-output', seed, score: m.score, maxScore: task.result.rows.length, durationMs: Date.now() - startedAt });
  };

  const rowTint: Record<RowStatus, string> = { right: 'bg-good/10', wrong: 'bg-bad/10', extra: 'bg-bad/10', '': '' };
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="space-y-3">
        <p className="font-medium">Write the output of this query in the table. Use one row per record.</p>
        <pre className="rounded-md bg-surface-2 px-4 py-2 font-code text-base leading-relaxed">{task.sql}</pre>
        <TableView table={task.table} />
      </section>
      <section className="space-y-3">
        <table className="border-collapse font-code text-sm">
          <thead>
            <tr>
              {task.result.columns.map((c) => (
                <th key={c} scope="col" className="border border-line bg-surface-2 px-2 py-1">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, r) => (
              <tr key={r} className={mark ? rowTint[mark.status[r] ?? ''] : ''}>
                {row.map((v, c) => (
                  <td key={c} className="border border-line p-0">
                    <input
                      value={v}
                      disabled={!!mark}
                      onChange={(e) => setGrid((g) => g.map((x, i) => (i === r ? x.map((y, j) => (j === c ? e.target.value : y)) : x)))}
                      aria-label={`${task.result.columns[c]}, row ${r + 1}`}
                      className="w-full min-w-24 bg-transparent px-2 py-1"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!mark ? (
          <button type="button" onClick={check} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
            Check
          </button>
        ) : (
          <>
            <Feedback score={mark.score} max={task.result.rows.length}>
              <p>One mark for each record written correctly{ordered ? ', in the right order' : ''}.</p>
              {mark.missing > 0 && <p>{mark.missing} record{mark.missing === 1 ? ' is' : 's are'} missing.</p>}
              {mark.status.includes('extra') && <p>There are rows that shouldn’t be there (a mark is taken off for each).</p>}
              {ordered && <p>This query has ORDER BY, so the records must be in that order.</p>}
            </Feedback>
            <ResultGrid result={task.result} caption="Correct output" />
            <button type="button" onClick={onNext} className="rounded-md border border-line px-3 py-1.5 text-sm">
              Next task
            </button>
          </>
        )}
      </section>
    </div>
  );
}

// ---- Complete the script ------------------------------------------------------------------

function Complete({ seed, difficulty, onNext }: { seed: number; difficulty: Difficulty; onNext(): void }) {
  const profileId = useApp((s) => s.activeProfileId);
  const task: GapTask = useMemo(() => gapTask(seed, difficulty, SQL_TABLES), [seed, difficulty]);
  const gaps = task.segments.filter((s): s is { gap: number; answer: string } => 'gap' in s);
  const [answers, setAnswers] = useState<string[]>(() => gaps.map(() => ''));
  const [check, setCheck] = useState<ReturnType<typeof checkGaps> | null>(null);
  const [checks, setChecks] = useState(0);
  const [showModel, setShowModel] = useState(false);
  const [startedAt] = useState(() => Date.now());

  const [blank, setBlank] = useState(false);
  const submit = () => {
    if (answers.some((a) => !a.trim())) {
      setBlank(true);
      return;
    }
    setBlank(false);
    const c = checkGaps(task, answers, SQL_TABLES);
    setCheck(c);
    if (checks === 0) {
      void recordAttempt({ profileId, moduleId: 'sql', syllabusRef: '9.4', mode: 'practise', itemId: 'complete-script', seed, score: c.correct ? 1 : 0, maxScore: 1, durationMs: Date.now() - startedAt });
    }
    setChecks((n) => n + 1);
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="space-y-3">
        <p className="font-medium">{task.description}</p>
        <p className="text-sm text-muted">Fill in the gaps so the query gives exactly the output shown.</p>
        <TableView table={task.table} />
      </section>
      <section className="space-y-3">
        <pre className="rounded-md bg-surface-2 px-4 py-3 font-code text-base leading-loose whitespace-pre-wrap">
          {task.segments.map((s, i) =>
            'text' in s ? (
              <span key={i}>{s.text}</span>
            ) : (
              <input
                key={i}
                value={answers[s.gap] ?? ''}
                onChange={(e) => {
                  setAnswers((a) => a.map((x, j) => (j === s.gap ? e.target.value : x)));
                  setCheck(null);
                }}
                aria-label={`Gap ${s.gap + 1}`}
                spellCheck={false}
                style={{ width: `${Math.max(9, (answers[s.gap] ?? '').length + 2)}ch` }}
                className={`mx-0.5 rounded border-b-2 bg-surface px-1 font-code ${check ? (check.correct ? 'border-good' : 'border-bad') : 'border-accent'}`}
              />
            ),
          )}
        </pre>
        <ResultGrid result={task.result} caption="Target output" />
        {blank && <p className="text-sm text-bad">Fill in every gap first.</p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={submit} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
            Run and check
          </button>
          {checks > 0 && !check?.correct && (
            <button type="button" onClick={() => setShowModel((s) => !s)} className="rounded-md border border-line px-3 py-1.5 text-sm">
              {showModel ? 'Hide' : 'Show'} the answers
            </button>
          )}
          {check?.correct && (
            <button type="button" onClick={onNext} className="rounded-md border border-line px-3 py-1.5 text-sm">
              Next task
            </button>
          )}
        </div>
        {check && (
          <Feedback score={check.correct ? 1 : 0} max={1}>
            {check.correct ? <p>Your query gives exactly the target output.</p> : check.error ? <p>Your query can’t run: {check.error}</p> : <p>Your query runs, but its output is different:</p>}
          </Feedback>
        )}
        {check && !check.correct && check.result && <ResultGrid result={check.result} caption="Your query’s output" />}
        {showModel && (
          <p className="text-sm">
            <span className="text-muted">Gaps: </span>
            {gaps.map((g) => (
              <span key={g.gap} className="mr-3 font-code font-bold">
                {g.gap + 1}. {g.answer}
              </span>
            ))}
          </p>
        )}
      </section>
    </div>
  );
}

// ---- Table designer ------------------------------------------------------------------------

const TYPES = Object.entries(TYPE_LABELS) as [SqlFieldType, string][];

function Designer() {
  const designs = SQL_TABLES.filter((t) => t.description);
  const [name, setName] = useState(designs[designs.length - 1]?.name ?? '');
  const table = designs.find((t) => t.name === name) ?? designs[0];
  if (!table) return null;
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm text-muted">
        Scenario
        <select value={table.name} onChange={(e) => setName(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1 text-fg">
          {designs.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <Design key={table.name} table={table} />
    </div>
  );
}

function Design({ table }: { table: Table }) {
  const profileId = useApp((s) => s.activeProfileId);
  const [types, setTypes] = useState<(SqlFieldType | '')[]>(() => table.fields.map(() => ''));
  const [key, setKey] = useState('');
  const [checked, setChecked] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const typeOk = (i: number) => types[i] === table.fields[i]?.type;
  const keyOk = key === table.primaryKey;
  const score = table.fields.filter((_, i) => typeOk(i)).length + (keyOk ? 1 : 0);
  const max = table.fields.length + 1;

  const check = () => {
    setChecked(true);
    const durationMs = Date.now() - startedAt;
    const typeScore = table.fields.filter((_, i) => typeOk(i)).length;
    void recordAttempt({ profileId, moduleId: 'sql', syllabusRef: '9.2', mode: 'practise', itemId: `design-${table.name}`, seed: 0, score: typeScore, maxScore: table.fields.length, durationMs });
    void recordAttempt({ profileId, moduleId: 'sql', syllabusRef: '9.3', mode: 'practise', itemId: `design-key-${table.name}`, seed: 0, score: keyOk ? 1 : 0, maxScore: 1, durationMs });
  };

  const keyFeedback = () => {
    if (keyOk) return `${key} is unique for every record, so it is a good primary key.`;
    if (!key) return `Choose a primary key: ${table.primaryKey} is unique for every record.`;
    const c = keyCheck(table, key);
    return `${c.unique ? `${key} happens to be different in this sample, but two records could share it in future.` : `${key} isn’t unique: “${c.repeated?.value}” appears ${c.repeated?.count} times.`} ${table.primaryKey} is the primary key.`;
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="space-y-3">
        <p>{table.description}</p>
        <p className="text-sm text-muted">Design the table {table.name}: choose a data type for each field, and choose the primary key. Sample data:</p>
        <TableView table={table} showTypes={false} showKey={false} />
      </section>
      <section className="space-y-3">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-surface-2 text-left">
              <th scope="col" className="border border-line px-2 py-1">Field</th>
              <th scope="col" className="border border-line px-2 py-1">Data type</th>
              <th scope="col" className="border border-line px-2 py-1 text-center">Primary key</th>
            </tr>
          </thead>
          <tbody>
            {table.fields.map((f, i) => (
              <tr key={f.name} className={checked ? (typeOk(i) ? 'bg-good/10' : 'bg-bad/10') : ''}>
                <th scope="row" className="border border-line px-2 py-1 text-left font-code">
                  {f.name}
                </th>
                <td className="border border-line px-2 py-1">
                  <select
                    value={types[i] ?? ''}
                    disabled={checked}
                    onChange={(e) => setTypes((t) => t.map((x, j) => (j === i ? (e.target.value as SqlFieldType) : x)))}
                    aria-label={`Data type for ${f.name}`}
                    className="rounded border border-line bg-surface px-1 py-0.5"
                  >
                    <option value="">Choose…</option>
                    {TYPES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                  {checked && !typeOk(i) && <div className="mt-1 text-xs">{typeReason(f.name, f.type)}</div>}
                </td>
                <td className="border border-line px-2 py-1 text-center">
                  <input type="radio" name="primary-key" checked={key === f.name} disabled={checked} onChange={() => setKey(f.name)} aria-label={`${f.name} is the primary key`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!checked ? (
          <button type="button" onClick={check} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
            Check design
          </button>
        ) : (
          <>
            <Feedback score={score} max={max}>
              <p>One mark for each correct data type, and one for the primary key.</p>
              <p>{keyFeedback()}</p>
            </Feedback>
            <button
              type="button"
              onClick={() => {
                setChecked(false);
                setTypes(table.fields.map(() => ''));
                setKey('');
              }}
              className="rounded-md border border-line px-3 py-1.5 text-sm"
            >
              Try again
            </button>
          </>
        )}
      </section>
    </div>
  );
}
