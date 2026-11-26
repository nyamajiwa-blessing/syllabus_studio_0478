import pack from '@ss/content/trace-tables.json';
import { validateContentPack, type BugProgram, type TraceProgram } from '@ss/question-engine';
import { importedItems, withImported } from '../../platform/content';

// The bundled pack is checked by the trace-engine tests; this guards against a broken build.
const parsed = validateContentPack(pack);
if (!parsed.ok) throw new Error(`Bundled trace-table content is invalid: ${parsed.errors.join('; ')}`);

export const TRACE_PROGRAMS: readonly TraceProgram[] = withImported(
  parsed.pack.items.filter((i): i is TraceProgram => i.kind === 'trace-program'),
  importedItems('trace-program'),
);

export const BUG_PROGRAMS: readonly BugProgram[] = withImported(
  parsed.pack.items.filter((i): i is BugProgram => i.kind === 'bug-program'),
  importedItems('bug-program'),
);
