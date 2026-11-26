import { compile, Session, type CompileResult, type Diagnostic, type RunMode } from '@ss/pseudocode-engine';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

/** Statements per chunk while running, between UI updates. */
const CHUNK = 2_000;

export interface RunnerOptions {
  source: string;
  files: Record<string, string[]>;
  breakpoints: ReadonlySet<number>;
  requireDeclarations: boolean;
  /** Called when a run ends, with the file contents it left behind. */
  onFilesChanged(files: Record<string, string[]>): void;
}

export interface Runner {
  compiled: CompileResult;
  session: Session | null;
  /** Bumped whenever the session's state changes, so views can re-read it. */
  revision: number;
  /** A session exists and hasn't ended: the editor should be read-only. */
  active: boolean;
  start(mode: RunMode): void;
  pause(): void;
  stop(): void;
  /** Discard the current run so the console and variables are empty again. */
  reset(): void;
  submitInput(text: string): void;
  /** Problems to show: compile diagnostics plus any runtime error. */
  problems: Diagnostic[];
}

export function useRunner(options: RunnerOptions): Runner {
  const { source, breakpoints, requireDeclarations } = options;
  const [revision, bump] = useReducer((n: number) => n + 1, 0);
  const [session, setSession] = useState<Session | null>(null);
  const current = useRef<Session | null>(null);
  const timer = useRef<number | null>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const compiled = useMemo(
    () => compile(source, { undeclared: requireDeclarations ? 'error' : 'warning' }),
    [source, requireDeclarations],
  );

  const clearTimer = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const replaceSession = useCallback((s: Session | null) => {
    current.current = s;
    setSession(s);
  }, []);

  const afterStop = useCallback((s: Session) => {
    if (s.done) latest.current.onFilesChanged(s.fileContents());
    bump();
  }, []);

  const drive = useCallback(
    (s: Session, mode: RunMode) => {
      clearTimer();
      if (mode !== 'run') {
        s.resume(mode);
        afterStop(s);
        return;
      }
      const chunk = () => {
        timer.current = null;
        if (current.current !== s) return;
        const status = s.resume('run', CHUNK);
        if (status === 'running') {
          bump();
          timer.current = window.setTimeout(chunk, 0);
        } else {
          afterStop(s);
        }
      };
      chunk();
    },
    [afterStop, clearTimer],
  );

  const start = useCallback(
    (mode: RunMode) => {
      let s = current.current;
      if (!s || s.done) {
        if (!compiled.program || !compiled.canRun) return;
        s = new Session(compiled.program, {
          files: latest.current.files,
          implicitDeclarations: !latest.current.requireDeclarations,
        });
        for (const b of latest.current.breakpoints) s.breakpoints.add(b);
        replaceSession(s);
      }
      if (s.status === 'awaiting-input') return;
      drive(s, mode);
    },
    [compiled, drive, replaceSession],
  );

  const pause = useCallback(() => {
    clearTimer();
    current.current?.pause();
    bump();
  }, [clearTimer]);

  const stop = useCallback(() => {
    clearTimer();
    const s = current.current;
    if (s && !s.done) {
      s.stop();
      afterStop(s);
    }
  }, [afterStop, clearTimer]);

  const reset = useCallback(() => {
    clearTimer();
    current.current?.stop();
    replaceSession(null);
  }, [clearTimer, replaceSession]);

  const submitInput = useCallback(
    (text: string) => {
      const s = current.current;
      if (!s || s.status !== 'awaiting-input') return;
      s.provideInput(text);
      drive(s, s.lastMode);
    },
    [drive],
  );

  // Keep the running session's breakpoints in step with the editor.
  useEffect(() => {
    const s = current.current;
    if (!s) return;
    s.breakpoints.clear();
    for (const b of breakpoints) s.breakpoints.add(b);
  }, [breakpoints]);

  useEffect(() => clearTimer, [clearTimer]);

  const runtimeError = session?.error ?? null;
  const problems = useMemo(
    () => (runtimeError ? [...compiled.diagnostics, runtimeError] : compiled.diagnostics),
    [compiled, runtimeError],
  );

  return {
    compiled,
    session,
    revision,
    active: !!session && !session.done,
    start,
    pause,
    stop,
    reset,
    submitInput,
    problems,
  };
}
