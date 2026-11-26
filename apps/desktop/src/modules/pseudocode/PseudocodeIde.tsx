import { EXAMPLES, type Example, type RunMode } from '@ss/pseudocode-engine';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { openStore } from '../../platform/kv';
import { useApp } from '../../shared/app-store';
import { ConsolePanel, FilesPanel, ProblemsPanel, VariablesPanel } from './panels';
import { PseudocodeEditor, type EditorHandle } from './PseudocodeEditor';
import { useRunner } from './useRunner';

const STARTER = `// Write your pseudocode here, then press Run (F5) or Step (F10).
DECLARE Name : STRING
OUTPUT "What is your name?"
INPUT Name
OUTPUT "Hello, ", Name
`;

interface Draft {
  source: string;
  files: Record<string, string[]>;
  requireDeclarations: boolean;
}

const STORE = 'pseudocode.json';

/** M1 Explore mode: write, run, step through and debug exam-style pseudocode. */
export default function PseudocodeIde() {
  const profileId = useApp((s) => s.activeProfileId) ?? 'guest';
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    let cancelled = false;
    openStore(STORE)
      .then((store) => store.get<Draft>(`draft:${profileId}`))
      .then((saved) => {
        if (!cancelled) setDraft(saved ?? { source: STARTER, files: {}, requireDeclarations: true });
      })
      .catch(() => !cancelled && setDraft({ source: STARTER, files: {}, requireDeclarations: true }));
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  // Save the learner's work shortly after they stop typing.
  useEffect(() => {
    if (!draft) return;
    const t = window.setTimeout(() => {
      void openStore(STORE).then((store) => store.set(`draft:${profileId}`, draft));
    }, 500);
    return () => window.clearTimeout(t);
  }, [draft, profileId]);

  if (!draft) return <p className="text-muted">Loading…</p>;
  return <Ide draft={draft} setDraft={setDraft} />;
}

function Ide({ draft, setDraft }: { draft: Draft; setDraft(update: (d: Draft | null) => Draft | null): void }) {
  const [breakpoints, setBreakpoints] = useState<ReadonlySet<number>>(new Set());
  const [sideTab, setSideTab] = useState<'variables' | 'files'>('variables');
  const [bottomTab, setBottomTab] = useState<'console' | 'problems'>('console');
  const [pendingExample, setPendingExample] = useState<Example | null>(null);
  const editor = useRef<EditorHandle | null>(null);

  const update = useCallback((patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d)), [setDraft]);
  const onFilesChanged = useCallback((files: Record<string, string[]>) => update({ files }), [update]);

  const runner = useRunner({
    source: draft.source,
    files: draft.files,
    breakpoints,
    requireDeclarations: draft.requireDeclarations,
    onFilesChanged,
  });
  const { session, compiled, problems } = runner;
  const status = session?.status ?? 'ready';
  const running = status === 'running';
  const awaiting = status === 'awaiting-input';
  const errorCount = problems.filter((p) => p.severity === 'error').length;
  const warningCount = problems.length - errorCount;

  const run = useCallback(
    (mode: RunMode) => {
      if (!runner.active && !compiled.canRun) {
        setBottomTab('problems');
        return;
      }
      setBottomTab('console');
      runner.start(mode);
    },
    [runner, compiled.canRun],
  );

  const onSourceChange = (source: string) => {
    if (session?.done) runner.reset();
    update({ source });
  };

  const toggleBreakpoint = useCallback((line: number) => {
    setBreakpoints((prev) => {
      const next = new Set(prev);
      if (!next.delete(line)) next.add(line);
      return next;
    });
  }, []);

  const loadExample = (example: Example) => {
    runner.reset();
    setBreakpoints(new Set());
    update({ source: example.source, files: { ...draft.files, ...(example.files ?? {}) } });
    setPendingExample(null);
  };

  // Keyboard shortcuts, as in most IDEs.
  const keys = useRef({ run, pause: runner.pause, stop: runner.stop, running, awaiting, active: runner.active, depth: session?.depth ?? 0 });
  useEffect(() => {
    keys.current = { run, pause: runner.pause, stop: runner.stop, running, awaiting, active: runner.active, depth: session?.depth ?? 0 };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      const step = (mode: RunMode) => {
        e.preventDefault();
        if (!k.running && !k.awaiting) k.run(mode);
      };
      if (e.key === 'F5' && e.shiftKey) {
        e.preventDefault();
        k.stop();
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (k.running) k.pause();
        else if (!k.awaiting) k.run('run');
      } else if (e.key === 'F10') step('step-over');
      else if (e.key === 'F11' && e.shiftKey) {
        if (k.depth > 0) step('step-out');
      } else if (e.key === 'F11') step('step-into');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const statusText = useMemo(() => {
    switch (status) {
      case 'ready':
        return compiled.canRun ? 'Ready' : `${errorCount} error${errorCount === 1 ? '' : 's'} to fix before running`;
      case 'running':
        return `Running… (${session?.steps.toLocaleString('en-GB')} steps)`;
      case 'paused':
        return `Paused before line ${session?.currentLine}`;
      case 'awaiting-input':
        return `Waiting for INPUT on line ${session?.currentLine}`;
      case 'finished':
        return `Finished after ${session?.steps.toLocaleString('en-GB')} steps`;
      case 'error':
        return `Stopped by an error on line ${session?.error?.line}`;
    }
    // revision makes this recompute as the session changes underneath
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, session, compiled.canRun, errorCount, runner.revision]);

  const files = session ? session.files() : Object.entries(draft.files).map(([name, lines]) => ({ name, lines }));
  const canStep = !running && !awaiting;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Run controls">
        {running ? (
          <ToolButton onClick={runner.pause} shortcut="F5" primary>
            ❚❚ Pause
          </ToolButton>
        ) : (
          <ToolButton onClick={() => run('run')} disabled={awaiting} shortcut="F5" primary>
            ▶ {runner.active ? 'Continue' : 'Run'}
          </ToolButton>
        )}
        <ToolButton onClick={() => run('step-over')} disabled={!canStep} shortcut="F10">
          Step
        </ToolButton>
        <ToolButton onClick={() => run('step-into')} disabled={!canStep} shortcut="F11">
          Step into
        </ToolButton>
        <ToolButton onClick={() => run('step-out')} disabled={!canStep || !session || session.depth === 0} shortcut="Shift+F11">
          Step out
        </ToolButton>
        <ToolButton onClick={runner.stop} disabled={!runner.active} shortcut="Shift+F5">
          ■ Stop
        </ToolButton>
        <span className="ml-2 text-sm text-muted" role="status">
          {statusText}
        </span>

        <div className="ml-auto flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5 text-muted" title="When off, undeclared variables are warnings and get their type from the first value stored">
            <input
              type="checkbox"
              checked={draft.requireDeclarations}
              disabled={runner.active}
              onChange={(e) => update({ requireDeclarations: e.target.checked })}
            />
            Require DECLARE
          </label>
          <select
            aria-label="Load an example"
            value=""
            disabled={runner.active}
            onChange={(e) => {
              const ex = EXAMPLES.find((x) => x.id === e.target.value);
              if (ex) setPendingExample(ex);
            }}
            className="rounded-md border border-line bg-surface px-2 py-1"
          >
            <option value="">Examples…</option>
            {[...new Set(EXAMPLES.map((x) => x.category))].map((cat) => (
              <optgroup key={cat} label={cat}>
                {EXAMPLES.filter((x) => x.category === cat).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {pendingExample && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-accent bg-accent/10 px-3 py-2 text-sm" role="alert">
          Replace your program with the “{pendingExample.title}” example?
          <button type="button" onClick={() => loadExample(pendingExample)} className="rounded bg-accent px-3 py-1 font-semibold text-accent-fg">
            Replace
          </button>
          <button type="button" onClick={() => setPendingExample(null)} className="rounded border border-line px-3 py-1">
            Cancel
          </button>
          {pendingExample.inputs.length > 0 && (
            <span className="text-muted">Try the inputs: {pendingExample.inputs.join(', ')}</span>
          )}
        </div>
      )}

      <div className="grid min-h-[32rem] grid-cols-[minmax(0,1fr)_20rem] gap-3" style={{ height: 'calc(100vh - 21rem)' }}>
        <div className="flex min-h-0 flex-col gap-3">
          <div className="min-h-0 flex-1">
            <PseudocodeEditor
              value={draft.source}
              onChange={onSourceChange}
              readOnly={runner.active}
              diagnostics={problems}
              currentLine={session?.currentLine ?? null}
              currentLineKind={status === 'error' ? 'error' : 'paused'}
              breakpoints={breakpoints}
              onToggleBreakpoint={toggleBreakpoint}
              handle={editor}
            />
          </div>
          <div className="flex h-44 shrink-0 flex-col overflow-hidden rounded-lg border border-line bg-surface">
            <Tabs<'console' | 'problems'>
              label="Output"
              value={bottomTab}
              onChange={setBottomTab}
              tabs={[
                { value: 'console', label: 'Console' },
                {
                  value: 'problems',
                  label: `Problems${problems.length ? ` (${errorCount ? `${errorCount} error${errorCount > 1 ? 's' : ''}` : ''}${errorCount && warningCount ? ', ' : ''}${warningCount ? `${warningCount} warning${warningCount > 1 ? 's' : ''}` : ''})` : ''}`,
                },
              ]}
            />
            <div className="min-h-0 flex-1 overflow-hidden">
              {bottomTab === 'console' ? (
                <ConsolePanel
                  lines={session?.console ?? []}
                  awaitingInput={awaiting}
                  inputTarget={session?.inputTarget ?? null}
                  onSubmit={runner.submitInput}
                />
              ) : (
                <ProblemsPanel problems={problems} onSelect={(line) => editor.current?.focusLine(line)} />
              )}
            </div>
          </div>
        </div>

        <aside className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-line bg-surface">
          <Tabs<'variables' | 'files'>
            label="Inspect"
            value={sideTab}
            onChange={setSideTab}
            tabs={[
              { value: 'variables', label: 'Variables' },
              { value: 'files', label: `Files (${files.length})` },
            ]}
          />
          <div className="min-h-0 flex-1 overflow-auto">
            {sideTab === 'variables' ? (
              <VariablesPanel
                variables={session?.variables() ?? []}
                lastAssigned={session?.lastAssigned ?? null}
                stack={session?.callStack() ?? []}
              />
            ) : (
              <FilesPanel files={files} editable={!runner.active} onChange={(f) => update({ files: f })} />
            )}
          </div>
        </aside>
      </div>
      <p className="text-xs text-muted">
        Click in the left margin to set a breakpoint. Type <kbd className="font-code">&lt;-</kbd> for ←. Step runs one line at a
        time; Step into also enters procedures and functions.
      </p>
    </div>
  );
}

function ToolButton({
  children,
  onClick,
  disabled,
  shortcut,
  primary,
}: {
  children: ReactNode;
  onClick(): void;
  disabled?: boolean;
  shortcut: string;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={`${shortcut}`}
      aria-keyshortcuts={shortcut}
      className={`rounded-md px-3 py-1.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
        primary ? 'bg-accent text-accent-fg' : 'border border-line bg-surface hover:bg-surface-2'
      }`}
    >
      {children}
    </button>
  );
}

function Tabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
}: {
  label: string;
  value: T;
  onChange(v: T): void;
  tabs: { value: T; label: string }[];
}) {
  return (
    <div role="tablist" aria-label={label} className="flex shrink-0 border-b border-line bg-surface-2">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className="border-b-2 border-transparent px-3 py-1.5 text-sm text-muted aria-selected:border-accent aria-selected:font-semibold aria-selected:text-fg"
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
