import pack from '@ss/content/trace-tables.json';
import { validateContentPack, type BugProgram, type TraceProgram } from '@ss/question-engine';

// The bundled pack is checked by the trace-engine tests; this guards against a broken build.
const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(`Bundled trace-table content is invalid: ${parsed.errors.join('; ')}`);

export const TRACE_PROGRAMS: readonly TraceProgram[] = parsed.pack.items.filter(
  (i): i is TraceProgram => i.kind === 'trace-program',
);

export const BUG_PROGRAMS: readonly BugProgram[] = parsed.pack.items.filter((i): i is BugProgram => i.kind === 'bug-program');
