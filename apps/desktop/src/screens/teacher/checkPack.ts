import { parseExpression } from '@ss/logic-engine';
import { parseContentPack, type ContentItem, type ContentPack } from '@ss/question-engine';
import { tableFromDataset } from '@ss/sql-engine';
import { checkBugProgram, checkTraceProgram } from '@ss/trace-engine';

export const ITEM_KIND_NAMES: Record<ContentItem['kind'], string> = {
  question: 'Short-answer question',
  'trace-program': 'Trace table program (M2)',
  'bug-program': 'Spot-the-bug program (M2)',
  'sql-dataset': 'SQL table (M7)',
  'logic-problem': 'Logic problem (M3)',
  'check-digit-algorithm': 'Check-digit method (M8)',
};

export type PackCheck = { ok: true; pack: ContentPack; counts: Partial<Record<ContentItem['kind'], number>> } | { ok: false; problems: string[] };

/** Beyond the schema: does each item actually work in the app? */
function itemProblems(item: ContentItem): string[] {
  try {
    switch (item.kind) {
      case 'trace-program':
        return checkTraceProgram(item);
      case 'bug-program':
        return checkBugProgram(item);
      case 'logic-problem':
        parseExpression(item.expression);
        return [];
      case 'sql-dataset':
        tableFromDataset(item);
        return [];
      default:
        return [];
    }
  } catch (e) {
    return [e instanceof Error ? e.message : String(e)];
  }
}

/** Check a pack the teacher wants to import: the schema first, then that every item works. */
export function checkPack(text: string): PackCheck {
  const parsed = parseContentPack(text);
  if (!parsed.ok) return { ok: false, problems: parsed.errors };
  const problems = parsed.pack.items.flatMap((item) => itemProblems(item).map((p) => `${item.id}: ${p}`));
  if (problems.length) return { ok: false, problems };
  const counts: Partial<Record<ContentItem['kind'], number>> = {};
  for (const i of parsed.pack.items) counts[i.kind] = (counts[i.kind] ?? 0) + 1;
  return { ok: true, pack: parsed.pack, counts };
}
