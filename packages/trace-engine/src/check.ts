/**
 * Checks for authored trace-table and spot-the-bug programs. Used by the tests
 * on the bundled pack and when a teacher imports a content pack, so imported
 * programs meet the same standard.
 */
import { compile } from '@ss/pseudocode-engine';
import type { BugProgram, TraceProgram } from '@ss/question-engine';
import { checkFix, runTests } from './fix';
import { buildTrace } from './trace';

/** Problems with a trace program; empty if it is usable. */
export function checkTraceProgram(p: TraceProgram): string[] {
  const problems: string[] = [];
  const diagnostics = compile(p.source).diagnostics;
  if (diagnostics.length) return diagnostics.map((d) => `Line ${d.line}: ${d.message}`);
  p.inputSets.forEach((inputs, i) => {
    const result = buildTrace(p.source, inputs, { columns: p.columns });
    const set = p.inputSets.length > 1 ? `Input set ${i + 1}: ` : '';
    if (result.error) problems.push(`${set}line ${result.error.line}: ${result.error.message}`);
    else if (result.status !== 'finished') problems.push(`${set}the program didn't finish (it may need more inputs, or loop forever).`);
    else if (result.table.rows.length === 0) problems.push(`${set}the trace table is empty.`);
    else if (result.table.rows.length > 30) problems.push(`${set}the trace table has ${result.table.rows.length} rows; keep it to 30 or fewer.`);
    else
      result.table.columns.forEach((name, c) => {
        if (!result.table.rows.some((r) => r[c] !== null)) problems.push(`${set}column ${name} never gets a value. Is the name right?`);
      });
  });
  return problems;
}

/** Problems with a spot-the-bug program; empty if it is usable. */
export function checkBugProgram(b: BugProgram): string[] {
  const diagnostics = compile(b.source).diagnostics;
  if (diagnostics.length) return diagnostics.map((d) => `Line ${d.line}: ${d.message}`);
  const problems: string[] = [];
  if (runTests(b.source, b.tests).every((r) => r.passed)) problems.push('The program passes every test as written, so the planted error is never caught. Add a test that fails.');
  const line = b.source.split('\n')[b.bugLine - 1];
  if (line === undefined) problems.push(`bugLine ${b.bugLine} is past the end of the program.`);
  else if (line.trim() === b.fix.trim()) problems.push(`The fix is the same as line ${b.bugLine}.`);
  const fixed = checkFix(b.source, b.bugLine, b.fix, b.tests);
  if (fixed.diagnostics.length) problems.push(...fixed.diagnostics.map((d) => `With the fix, line ${d.line}: ${d.message}`));
  else
    fixed.runs.forEach((r, i) => {
      if (!r.passed) problems.push(`With the fix, test ${i + 1} fails: expected ${r.expected.join(' / ')}, got ${r.error ?? r.actual.join(' / ')}.`);
    });
  return problems;
}
