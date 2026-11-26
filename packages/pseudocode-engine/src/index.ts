import type { Program } from './ast';
import { check, type CheckOptions } from './checker';
import { CompileError, type Diagnostic } from './errors';
import { lex, normaliseSource } from './lexer';
import { parse } from './parser';
import { Session, type SessionOptions } from './session';

export * from './ast';
export * from './errors';
export { lex, normaliseSource, KEYWORDS, LIBRARY_ROUTINES, type Token, type TokenType } from './lexer';
export { parse } from './parser';
export { check, walkStatements, type CheckOptions } from './checker';
export { Evaluator, MAIN_PROGRAM, type ExecEvent, type EvaluatorOptions } from './evaluator';
export { VirtualFileSystem, type FileView, type FileMode } from './files';
export * from './session';
export { formatValue, type Value } from './values';
export { EXAMPLES, type Example } from './examples';

export interface CompileResult {
  /** Present when the source parsed; check `canRun` before running it. */
  program?: Program;
  diagnostics: Diagnostic[];
  /** True when there are no errors (warnings are allowed). */
  canRun: boolean;
}

export function compile(source: string, options: CheckOptions = {}): CompileResult {
  let program: Program;
  try {
    program = parse(lex(normaliseSource(source)));
  } catch (e) {
    if (e instanceof CompileError) {
      return {
        diagnostics: [{ severity: 'error', message: e.message, line: e.line, col: e.col, endCol: e.endCol, source: 'syntax' }],
        canRun: false,
      };
    }
    throw e;
  }
  const diagnostics = check(program, options);
  return { program, diagnostics, canRun: !diagnostics.some((d) => d.severity === 'error') };
}

export interface RunResult {
  output: string[];
  status: 'finished' | 'error' | 'awaiting-input';
  error?: Diagnostic;
  files: Record<string, string[]>;
  steps: number;
}

/**
 * Compile and run a whole program with scripted INPUT values. Used by tests,
 * the example library and (later) auto-marking.
 */
export function runProgram(
  source: string,
  inputs: readonly string[] = [],
  options: SessionOptions & CheckOptions = {},
): RunResult {
  const compiled = compile(source, options);
  if (!compiled.program || !compiled.canRun) {
    const error = compiled.diagnostics.find((d) => d.severity === 'error');
    return { output: [], status: 'error', error, files: { ...(options.files ?? {}) } as Record<string, string[]>, steps: 0 };
  }
  const session = new Session(compiled.program, options);
  let next = 0;
  for (;;) {
    const status = session.resume('run');
    if (status === 'awaiting-input') {
      if (next >= inputs.length) break;
      session.provideInput(inputs[next++] as string);
      continue;
    }
    if (status === 'finished' || status === 'error') break;
  }
  return {
    output: session.output(),
    status: session.status as RunResult['status'],
    error: session.error ?? undefined,
    files: session.fileContents(),
    steps: session.steps,
  };
}

export { PSEUDOCODE_GENERATORS, predictOutput, completeProgram, concepts as pseudocodeConcepts, fillGap } from './generators';
