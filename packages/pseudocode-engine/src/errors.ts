export type Severity = 'error' | 'warning';

/** A problem found while compiling or running a program. Lines and columns are 1-based. */
export interface Diagnostic {
  severity: Severity;
  message: string;
  line: number;
  col?: number;
  endCol?: number;
  /** Where the problem was found. */
  source: 'syntax' | 'check' | 'runtime';
}

/** Thrown by the lexer and parser; compile() turns it into a Diagnostic. */
export class CompileError extends Error {
  constructor(
    message: string,
    readonly line: number,
    readonly col?: number,
    readonly endCol?: number,
  ) {
    super(message);
    this.name = "CompileError";
  }
}

/** Thrown while a program runs; the session reports it as a Diagnostic. */
export class RuntimeError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(message);
    this.name = 'PseudocodeRuntimeError';
  }
}
