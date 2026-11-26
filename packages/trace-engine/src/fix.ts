import { compile, runProgram, type Diagnostic } from '@ss/pseudocode-engine';

export interface BugTest {
  inputs: readonly string[];
  expectedOutput: readonly string[];
}

export interface TestRun {
  inputs: readonly string[];
  expected: readonly string[];
  actual: string[];
  /** Runtime or compile error, if the run didn't finish. */
  error?: string;
  passed: boolean;
}

export interface FixCheck {
  /** Errors that stop the edited program compiling. */
  diagnostics: Diagnostic[];
  runs: TestRun[];
  /** Every test passed. */
  passed: boolean;
}

const sameLines = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((line, i) => line.trimEnd() === (b[i] ?? '').trimEnd());

/** Run a program against each test's inputs and compare its output. */
export function runTests(source: string, tests: readonly BugTest[]): TestRun[] {
  return tests.map((t) => {
    const result = runProgram(source, t.inputs, { maxSteps: 100_000, maxOutputLines: 200 });
    let error: string | undefined;
    if (result.error) error = `Line ${result.error.line}: ${result.error.message}`;
    else if (result.status === 'awaiting-input') error = 'The program asked for more input than this test gives';
    return {
      inputs: t.inputs,
      expected: t.expectedOutput,
      actual: result.output,
      error,
      passed: !error && sameLines(result.output, t.expectedOutput),
    };
  });
}

/**
 * Replace one line of the program. If the replacement isn't indented, the
 * original line's indentation is kept, so learners can just type the statement.
 */
export function applyFix(source: string, line: number, replacement: string): string {
  const lines = source.split('\n');
  const original = lines[line - 1];
  if (original === undefined) throw new RangeError(`There is no line ${line}`);
  const indent = /^\s/.test(replacement) ? '' : (/^\s*/.exec(original)?.[0] ?? '');
  lines[line - 1] = indent + replacement;
  return lines.join('\n');
}

/** Apply a learner's fix and run the tests against the result. */
export function checkFix(source: string, line: number, replacement: string, tests: readonly BugTest[]): FixCheck {
  const fixed = applyFix(source, line, replacement);
  const compiled = compile(fixed);
  const errors = compiled.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length > 0) return { diagnostics: errors, runs: [], passed: false };
  const runs = runTests(fixed, tests);
  return { diagnostics: [], runs, passed: runs.every((r) => r.passed) };
}
