import { compile } from '@ss/pseudocode-engine';
import { buildTrace, type NewRowRule, type TraceResult } from '@ss/trace-engine';
import { useMemo, useRef, useState } from 'react';
import { PseudocodeEditor, type EditorHandle } from '../pseudocode/PseudocodeEditor';
import { TRACE_PROGRAMS } from './content';
import { TraceGrid } from './TraceGrid';

const NO_BREAKPOINTS: ReadonlySet<number> = new Set();

/** M2 Explore: build the trace table for any program and input values. Click a value to see the line that wrote it. */
export default function TraceExplore() {
  const first = TRACE_PROGRAMS[0];
  const [source, setSource] = useState(first?.source ?? '');
  const [inputsText, setInputsText] = useState((first?.inputSets[0] ?? []).join('\n'));
  const [columnsText, setColumnsText] = useState((first?.columns ?? []).join(', '));
  const [rule, setRule] = useState<NewRowRule>('repeat-or-leftward');
  const [result, setResult] = useState<TraceResult | null>(null);
  const editor = useRef<EditorHandle | null>(null);

  const diagnostics = useMemo(() => compile(source).diagnostics, [source]);
  const canRun = !diagnostics.some((d) => d.severity === 'error');

  const load = (id: string) => {
    const p = TRACE_PROGRAMS.find((x) => x.id === id);
    if (!p) return;
    setSource(p.source);
    setInputsText((p.inputSets[0] ?? []).join('\n'));
    setColumnsText((p.columns ?? []).join(', '));
    setResult(null);
  };

  const build = () => {
    const inputs = inputsText.split('\n').filter((l, i, all) => l !== '' || i < all.length - 1);
    const columns = columnsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    setResult(buildTrace(source, inputs, { columns: columns.length ? columns : undefined, newRow: rule }));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="flex min-h-0 flex-col gap-2">
        <select
          aria-label="Load a program"
          value=""
          onChange={(e) => load(e.target.value)}
          className="self-start rounded-md border border-line bg-surface px-2 py-1 text-sm"
        >
          <option value="">Load a program…</option>
          {TRACE_PROGRAMS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
        <div className="h-[26rem]">
          <PseudocodeEditor
            value={source}
            onChange={(v) => {
              setSource(v);
              setResult(null);
            }}
            readOnly={false}
            diagnostics={diagnostics}
            currentLine={null}
            currentLineKind="paused"
            breakpoints={NO_BREAKPOINTS}
            onToggleBreakpoint={() => undefined}
            handle={editor}
          />
        </div>
      </section>

      <section className="space-y-3">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-muted">INPUT values, one per line</span>
            <textarea
              value={inputsText}
              onChange={(e) => setInputsText(e.target.value)}
              rows={4}
              spellCheck={false}
              className="rounded-md border border-line bg-bg p-2 font-code"
            />
          </label>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-muted">Columns (blank = automatic)</span>
              <input
                value={columnsText}
                onChange={(e) => setColumnsText(e.target.value)}
                placeholder="e.g. Count, Total, OUTPUT"
                spellCheck={false}
                className="rounded-md border border-line bg-bg px-2 py-1 font-code"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted">Start a new row when</span>
              <select value={rule} onChange={(e) => setRule(e.target.value as NewRowRule)} className="rounded-md border border-line bg-surface px-2 py-1">
                <option value="repeat-or-leftward">a column repeats, or the next write is further left</option>
                <option value="repeat">a column repeats</option>
              </select>
            </label>
          </div>
        </div>
        <button
          type="button"
          onClick={build}
          disabled={!canRun}
          className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg disabled:opacity-40"
          title={canRun ? undefined : 'Fix the errors in the program first'}
        >
          Build trace table
        </button>

        {result && (
          <div className="space-y-2">
            {result.error && <p className="text-sm text-bad">Line {result.error.line}: {result.error.message}</p>}
            <TraceGrid
              columns={result.table.columns}
              values={result.table.rows.map((r) => r.map((c) => c?.value ?? ''))}
              onCellClick={(r, c) => {
                const line = result.table.rows[r]?.[c]?.line;
                if (line) editor.current?.focusLine(line);
              }}
              caption="Click a value to see the line that wrote it."
            />
            <p className="text-sm">
              <span className="text-muted">Output: </span>
              <span className="font-code">{result.output.join(' / ') || '(none)'}</span>
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
