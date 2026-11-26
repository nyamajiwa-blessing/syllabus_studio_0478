import type { BaseType, Program } from './ast';
import { RuntimeError, type Diagnostic } from './errors';
import { Evaluator, MAIN_PROGRAM, type Exec, type ExecEvent } from './evaluator';
import { VirtualFileSystem, type FileView } from './files';
import { formatValue } from './values';

export type RunMode = 'run' | 'step-into' | 'step-over' | 'step-out';
export type SessionStatus = 'ready' | 'running' | 'paused' | 'awaiting-input' | 'finished' | 'error';

export interface ConsoleLine {
  kind: 'output' | 'input' | 'info' | 'error';
  text: string;
}

export interface SessionOptions {
  /** Initial virtual files: name → lines. */
  files?: Record<string, readonly string[]>;
  random?: () => number;
  implicitDeclarations?: boolean;
  /** Stop with an error after this many statements (catches infinite loops). */
  maxSteps?: number;
  maxOutputLines?: number;
  /** Every event, in order: used by the trace engine. */
  onEvent?: (event: ExecEvent) => void;
}

export interface VariableView {
  scope: string;
  name: string;
  type: BaseType;
  kind: 'variable' | 'constant' | 'array';
  /** Formatted value; undefined when declared but not yet given a value. */
  value?: string;
  bounds?: { lower: number; upper: number }[];
  /** Array elements in row-major order. */
  cells?: (string | undefined)[];
}

export interface StackEntry {
  routine: string;
  /** Line the routine was called from (0 for the main program). */
  callLine: number;
}

export const DEFAULT_MAX_STEPS = 1_000_000;
export const DEFAULT_MAX_OUTPUT_LINES = 5_000;

/**
 * One run of a program. Wraps the evaluator's generator so the UI can Run,
 * Step, Step Over, Step Out, Pause at breakpoints and answer INPUT prompts.
 * Execution is synchronous: resume() runs until something stops it or its
 * step budget runs out, so the UI can run long programs in small chunks.
 */
export class Session {
  status: SessionStatus = 'ready';
  /** Line of the statement about to run (while paused) or last run. */
  currentLine: number | null = null;
  readonly console: ConsoleLine[] = [];
  error: Diagnostic | null = null;
  steps = 0;
  readonly breakpoints = new Set<number>();
  /** The most recent assignment, for highlighting in the variables panel. */
  lastAssigned: { scope: string; name: string; indices?: number[] } | null = null;
  /** Name of the variable INPUT is waiting to fill. */
  inputTarget: string | null = null;
  lastMode: RunMode = 'run';

  private readonly evaluator: Evaluator;
  private readonly gen: Exec;
  private readonly maxSteps: number;
  private readonly maxOutputLines: number;
  private readonly onEvent?: (event: ExecEvent) => void;
  private pendingInput: string | undefined;
  private outputLines = 0;

  constructor(program: Program, options: SessionOptions = {}) {
    this.evaluator = new Evaluator({
      files: new VirtualFileSystem(options.files),
      random: options.random,
      implicitDeclarations: options.implicitDeclarations,
    });
    this.gen = this.evaluator.run(program);
    this.maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
    this.maxOutputLines = options.maxOutputLines ?? DEFAULT_MAX_OUTPUT_LINES;
    this.onEvent = options.onEvent;
  }

  get done(): boolean {
    return this.status === 'finished' || this.status === 'error';
  }

  get depth(): number {
    return this.evaluator.depth;
  }

  /**
   * Run until the mode's stopping point, a breakpoint, an INPUT, the end of
   * the program, or `budget` statements have run (status stays 'running').
   */
  resume(mode: RunMode = 'run', budget = Number.POSITIVE_INFINITY): SessionStatus {
    if (this.done || this.status === 'awaiting-input') return this.status;
    this.lastMode = mode;
    this.status = 'running';
    const baseDepth = this.evaluator.depth;
    let executed = 0;

    for (;;) {
      let result: IteratorResult<ExecEvent, void>;
      try {
        const input = this.pendingInput;
        this.pendingInput = undefined;
        result = this.gen.next(input);
      } catch (e) {
        return this.fail(e);
      }
      if (result.done) return this.finish();

      const event = result.value;
      this.onEvent?.(event);

      switch (event.kind) {
        case 'step': {
          this.steps++;
          this.currentLine = event.line;
          if (this.steps > this.maxSteps) {
            return this.fail(
              new RuntimeError(`Stopped after ${this.maxSteps.toLocaleString('en-GB')} steps. Is there a loop that never ends?`, event.line),
            );
          }
          const stop =
            mode === 'step-into' ||
            (mode === 'step-over' && event.depth <= baseDepth) ||
            (mode === 'step-out' && event.depth < baseDepth) ||
            this.breakpoints.has(event.line);
          if (stop) {
            this.status = 'paused';
            return this.status;
          }
          if (++executed >= budget) return this.status;
          break;
        }
        case 'input':
          this.currentLine = event.line;
          this.inputTarget = event.target;
          this.status = 'awaiting-input';
          return this.status;
        case 'output':
          this.console.push({ kind: 'output', text: event.text });
          if (++this.outputLines > this.maxOutputLines) {
            return this.fail(new RuntimeError(`Stopped after ${this.maxOutputLines} lines of output`, event.line));
          }
          break;
        case 'assign':
          this.lastAssigned = { scope: event.scope, name: event.name, indices: event.indices };
          break;
        default:
          break;
      }
    }
  }

  /** Answer the pending INPUT. Call resume() afterwards to carry on. */
  provideInput(text: string): void {
    if (this.status !== 'awaiting-input') return;
    this.console.push({ kind: 'input', text });
    this.pendingInput = text;
    this.inputTarget = null;
    this.status = 'paused';
  }

  /** Stop a running program at the next opportunity (the UI calls this between chunks). */
  pause(): void {
    if (this.status === 'running') this.status = 'paused';
  }

  stop(): void {
    if (this.done) return;
    this.gen.return();
    this.status = 'finished';
    this.console.push({ kind: 'info', text: 'Program stopped.' });
  }

  variables(): VariableView[] {
    const frames = this.evaluator.frames;
    const visible = frames.length > 1 ? [frames[0], frames[frames.length - 1]] : [frames[0]];
    const out: VariableView[] = [];
    for (const frame of visible) {
      if (!frame) continue;
      for (const b of frame.vars.values()) {
        if (b.kind === 'array') {
          out.push({
            scope: frame.routine,
            name: b.name,
            type: b.type,
            kind: 'array',
            bounds: b.bounds.map((x) => ({ ...x })),
            cells: Array.from(b.cells, (c) => (c ? formatValue(c) : undefined)),
          });
        } else {
          out.push({
            scope: frame.routine,
            name: b.name,
            type: b.type,
            kind: b.constant ? 'constant' : 'variable',
            value: b.value ? formatValue(b.value) : undefined,
          });
        }
      }
    }
    return out;
  }

  callStack(): StackEntry[] {
    return this.evaluator.frames.map((f) => ({ routine: f.routine, callLine: f.callLine })).reverse();
  }

  files(): FileView[] {
    return this.evaluator.files.list();
  }

  /** Current file contents, e.g. to save back to the Files panel after a run. */
  fileContents(): Record<string, string[]> {
    return this.evaluator.files.toRecord();
  }

  output(): string[] {
    return this.console.filter((l) => l.kind === 'output').map((l) => l.text);
  }

  private finish(): SessionStatus {
    this.status = 'finished';
    this.currentLine = null;
    for (const name of this.evaluator.files.openNames()) {
      this.console.push({ kind: 'info', text: `"${name}" was still open when the program ended. Close files with CLOSEFILE.` });
    }
    this.evaluator.files.closeAll();
    this.console.push({ kind: 'info', text: 'Program finished.' });
    return this.status;
  }

  private fail(e: unknown): SessionStatus {
    this.status = 'error';
    if (e instanceof RuntimeError) {
      this.currentLine = e.line;
      this.error = { severity: 'error', message: e.message, line: e.line, source: 'runtime' };
      this.console.push({ kind: 'error', text: `Line ${e.line}: ${e.message}` });
    } else {
      const message = e instanceof Error ? e.message : String(e);
      this.error = { severity: 'error', message: `Internal error: ${message}`, line: this.currentLine ?? 1, source: 'runtime' };
      this.console.push({ kind: 'error', text: `Internal error: ${message}` });
    }
    this.evaluator.files.closeAll();
    return this.status;
  }
}

export { MAIN_PROGRAM };
