import type { ConsoleLine, Diagnostic, FileView, Session, StackEntry, VariableView } from '@ss/pseudocode-engine';
import { useEffect, useRef, useState, type FormEvent } from 'react';

// ---- Console ---------------------------------------------------------------------

export function ConsolePanel({
  lines,
  awaitingInput,
  inputTarget,
  onSubmit,
}: {
  lines: readonly ConsoleLine[];
  awaitingInput: boolean;
  inputTarget: string | null;
  onSubmit(text: string): void;
}) {
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [lines.length, awaitingInput]);

  useEffect(() => {
    if (awaitingInput) input.current?.focus();
  }, [awaitingInput]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(text);
    setText('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col font-code text-sm" aria-label="Console">
      <div className="min-h-0 flex-1 overflow-auto px-3 py-2" role="log" aria-live="polite">
        {lines.length === 0 && !awaitingInput && <p className="text-muted">Output appears here when the program runs.</p>}
        {lines.map((l, i) => (
          <div
            key={i}
            className={
              l.kind === 'input'
                ? 'text-accent'
                : l.kind === 'error'
                  ? 'font-bold text-bad'
                  : l.kind === 'info'
                    ? 'text-muted italic'
                    : ''
            }
          >
            {l.kind === 'input' ? `> ${l.text}` : l.text || ' '}
          </div>
        ))}
        <div ref={end} />
      </div>
      {awaitingInput && (
        <form onSubmit={submit} className="flex items-center gap-2 border-t border-line bg-surface-2 px-3 py-2">
          <label htmlFor="console-input" className="font-sans text-xs font-semibold text-muted">
            INPUT {inputTarget}
          </label>
          <input
            id="console-input"
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded border border-line bg-bg px-2 py-1"
          />
          <button type="submit" className="rounded bg-accent px-3 py-1 font-sans text-xs font-semibold text-accent-fg">
            Enter
          </button>
        </form>
      )}
    </div>
  );
}

// ---- Variables ---------------------------------------------------------------------

export function VariablesPanel({
  variables,
  lastAssigned,
  stack,
}: {
  variables: readonly VariableView[];
  lastAssigned: Session['lastAssigned'];
  stack: readonly StackEntry[];
}) {
  if (variables.length === 0) {
    return <p className="p-3 text-sm text-muted">Variables appear here when you run or step through the program.</p>;
  }
  const scopes = [...new Set(variables.map((v) => v.scope))].reverse();
  const isLast = (v: VariableView) => lastAssigned?.scope === v.scope && lastAssigned.name === v.name;

  return (
    <div className="space-y-4 p-3 text-sm">
      {stack.length > 1 && (
        <section>
          <h3 className="mb-1 text-xs font-bold tracking-wide text-muted uppercase">Call stack</h3>
          <ol className="space-y-0.5 font-code">
            {stack.map((f, i) => (
              <li key={i} className={i === 0 ? 'font-bold' : 'text-muted'}>
                {f.routine}
                {f.callLine > 0 && <span className="text-muted"> (called on line {f.callLine})</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {scopes.map((scope) => (
        <section key={scope}>
          <h3 className="mb-1 text-xs font-bold tracking-wide text-muted uppercase">
            {scope === 'Main program' ? 'Global' : `Local to ${scope}`}
          </h3>
          <table className="w-full font-code">
            <tbody>
              {variables
                .filter((v) => v.scope === scope && v.kind !== 'array')
                .map((v) => (
                  <tr key={v.name} className={`border-b border-line ${isLast(v) ? 'bg-accent/15' : ''}`}>
                    <th scope="row" className="py-1 pr-2 text-left font-bold">
                      {v.name}
                    </th>
                    <td className="py-1 pr-2 text-xs text-muted">
                      {v.kind === 'constant' ? 'CONSTANT ' : ''}
                      {v.type}
                    </td>
                    <td className="py-1 pr-1 text-right break-all">
                      {v.value === undefined ? <span className="text-muted">—</span> : formatForPanel(v)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {variables
            .filter((v) => v.scope === scope && v.kind === 'array')
            .map((v) => (
              <ArrayGrid key={v.name} array={v} highlight={isLast(v) ? lastAssigned?.indices : undefined} />
            ))}
        </section>
      ))}
    </div>
  );
}

function formatForPanel(v: VariableView): string {
  if (v.type === 'STRING') return `"${v.value}"`;
  if (v.type === 'CHAR') return `'${v.value}'`;
  return v.value ?? '';
}

function ArrayGrid({ array, highlight }: { array: VariableView; highlight?: number[] }) {
  const bounds = array.bounds ?? [];
  const cells = array.cells ?? [];
  const cell = (i: number) => {
    const value = cells[i];
    if (value === undefined) return <span className="text-muted">·</span>;
    return array.type === 'STRING' ? `"${value}"` : array.type === 'CHAR' ? `'${value}'` : value;
  };
  const range = (b: { lower: number; upper: number }) => Array.from({ length: b.upper - b.lower + 1 }, (_, i) => b.lower + i);
  const cellClass = (on: boolean) => `border border-line px-1.5 py-0.5 text-center ${on ? 'bg-accent/20 font-bold' : ''}`;

  return (
    <div className="mt-3">
      <div className="mb-1 font-code text-xs">
        <span className="font-bold">{array.name}</span>{' '}
        <span className="text-muted">
          ARRAY[{bounds.map((b) => `${b.lower}:${b.upper}`).join(', ')}] OF {array.type}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="border-collapse font-code text-xs">
          {bounds.length === 1 ? (
            <tbody>
              {range(bounds[0] as { lower: number; upper: number }).map((idx, i) => (
                <tr key={idx}>
                  <th scope="row" className="pr-1.5 text-right font-normal text-muted">
                    {idx}
                  </th>
                  <td className={`${cellClass(highlight?.[0] === idx)} min-w-16 text-left`}>{cell(i)}</td>
                </tr>
              ))}
            </tbody>
          ) : (
            <tbody>
              <tr>
                <td />
                {range(bounds[1] as { lower: number; upper: number }).map((c) => (
                  <th key={c} scope="col" className="px-1.5 text-center font-normal text-muted">
                    {c}
                  </th>
                ))}
              </tr>
              {range(bounds[0] as { lower: number; upper: number }).map((r, ri) => {
                const width = (bounds[1]?.upper ?? 0) - (bounds[1]?.lower ?? 0) + 1;
                return (
                  <tr key={r}>
                    <th scope="row" className="pr-1.5 text-right font-normal text-muted">
                      {r}
                    </th>
                    {range(bounds[1] as { lower: number; upper: number }).map((c, ci) => (
                      <td key={c} className={cellClass(highlight?.[0] === r && highlight[1] === c)}>
                        {cell(ri * width + ci)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          )}
        </table>
      </div>
    </div>
  );
}

// ---- Files ---------------------------------------------------------------------------

export function FilesPanel({
  files,
  editable,
  onChange,
}: {
  files: readonly FileView[];
  editable: boolean;
  onChange(files: Record<string, string[]>): void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const current = files.find((f) => f.name === selected) ?? files[0];

  const record = () => Object.fromEntries(files.map((f) => [f.name, f.lines]));

  const create = (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name || files.some((f) => f.name === name)) return;
    onChange({ ...record(), [name]: [] });
    setSelected(name);
    setNewName('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 text-sm">
      <div className="flex flex-wrap gap-1">
        {files.map((f) => (
          <button
            key={f.name}
            type="button"
            onClick={() => {
              setSelected(f.name);
              setConfirmDelete(false);
            }}
            aria-pressed={f.name === current?.name}
            className="rounded border border-line px-2 py-0.5 font-code text-xs aria-pressed:border-accent aria-pressed:bg-accent/15"
          >
            {f.name}
            {f.mode && <span className="ml-1 font-sans font-bold text-accent">({f.mode})</span>}
          </button>
        ))}
      </div>

      {current ? (
        <>
          {editable ? (
            <textarea
              aria-label={`Contents of ${current.name}`}
              value={current.lines.join('\n')}
              onChange={(e) => onChange({ ...record(), [current.name]: e.target.value === '' ? [] : e.target.value.split('\n') })}
              spellCheck={false}
              className="min-h-32 flex-1 resize-none rounded border border-line bg-bg p-2 font-code text-sm"
            />
          ) : (
            <ol className="min-h-32 flex-1 overflow-auto rounded border border-line bg-bg p-2 font-code text-sm">
              {current.lines.length === 0 && <li className="text-muted italic">(empty)</li>}
              {current.lines.map((line, i) => (
                <li key={i} className={current.cursor === i ? 'bg-accent/20' : ''}>
                  <span className="mr-2 inline-block w-6 text-right text-muted select-none">{i + 1}</span>
                  {line}
                </li>
              ))}
            </ol>
          )}
          <p className="text-xs text-muted">
            {editable ? 'One line per READFILE. ' : current.mode === 'READ' ? 'Highlighted: the next line READFILE will read. ' : ''}
            {current.lines.length} line{current.lines.length === 1 ? '' : 's'}.
          </p>
          {editable &&
            (confirmDelete ? (
              <div className="flex items-center gap-2 text-xs">
                Delete {current.name}?
                <button
                  type="button"
                  className="rounded bg-bad px-2 py-0.5 font-semibold text-surface"
                  onClick={() => {
                    const rest = record();
                    delete rest[current.name];
                    onChange(rest);
                    setConfirmDelete(false);
                  }}
                >
                  Delete
                </button>
                <button type="button" className="rounded border border-line px-2 py-0.5" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="self-start text-xs text-muted hover:text-bad">
                Delete file
              </button>
            ))}
        </>
      ) : (
        <p className="text-muted">No files yet. OPENFILE … FOR WRITE creates one, or add one here.</p>
      )}

      {editable && (
        <form onSubmit={create} className="flex gap-2 border-t border-line pt-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New file, e.g. Data.txt"
            aria-label="New file name"
            className="min-w-0 flex-1 rounded border border-line bg-bg px-2 py-1 font-code text-xs"
          />
          <button type="submit" className="rounded border border-line px-2 py-1 text-xs hover:bg-surface-2">
            Add file
          </button>
        </form>
      )}
    </div>
  );
}

// ---- Problems --------------------------------------------------------------------------

export function ProblemsPanel({ problems, onSelect }: { problems: readonly Diagnostic[]; onSelect(line: number): void }) {
  if (problems.length === 0) return <p className="px-3 py-2 text-sm text-muted">No problems found.</p>;
  return (
    <ul className="divide-y divide-line overflow-auto text-sm">
      {problems.map((p, i) => (
        <li key={i}>
          <button type="button" onClick={() => onSelect(p.line)} className="flex w-full gap-3 px-3 py-1.5 text-left hover:bg-surface-2">
            <span className={`w-16 shrink-0 font-semibold ${p.severity === 'error' ? 'text-bad' : 'text-warn'}`}>
              {p.severity === 'error' ? 'Error' : 'Warning'}
            </span>
            <span className="w-16 shrink-0 font-code whitespace-nowrap text-muted">line {p.line}</span>
            <span>
              {p.source === 'runtime' && <span className="font-semibold">While running: </span>}
              {p.message}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
