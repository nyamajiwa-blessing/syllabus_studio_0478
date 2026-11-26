import { KEYWORDS, LIBRARY_ROUTINES } from '@ss/pseudocode-engine';

const TYPE_WORDS = new Set(['INTEGER', 'REAL', 'CHAR', 'STRING', 'BOOLEAN', 'ARRAY', 'OF']);
const TOKEN = /("[^"]*"?|'[^']*'?|\/\/.*$|[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?)/;

function colour(token: string): string | undefined {
  if (token.startsWith('//')) return 'var(--code-comment)';
  if (token.startsWith('"') || token.startsWith("'")) return 'var(--code-string)';
  if (/^\d/.test(token) || token === 'TRUE' || token === 'FALSE') return 'var(--code-number)';
  if (TYPE_WORDS.has(token)) return 'var(--code-type)';
  if (KEYWORDS.has(token)) return 'var(--code-keyword)';
  if (LIBRARY_ROUTINES.has(token)) return 'var(--code-builtin)';
  return undefined;
}

function Highlighted({ line }: { line: string }) {
  const parts = line.split(TOKEN);
  return (
    <>
      {parts.map((p, i) => {
        const c = i % 2 === 1 ? colour(p) : undefined;
        if (!c) return p;
        const bold = KEYWORDS.has(p) && !/^\d/.test(p) && p !== 'TRUE' && p !== 'FALSE';
        return (
          <span key={i} style={{ color: c, fontWeight: bold ? 700 : undefined }}>
            {p}
          </span>
        );
      })}
    </>
  );
}

/** Read-only program with line numbers, optional highlighted lines and clickable lines. */
export function ProgramListing({
  source,
  highlight,
  selected,
  onSelectLine,
}: {
  source: string;
  highlight?: ReadonlySet<number>;
  selected?: number | null;
  onSelectLine?(line: number): void;
}) {
  const lines = source.split('\n');
  return (
    <ol className="overflow-auto rounded-lg border border-line bg-surface py-2 font-code text-[0.95rem] leading-relaxed" aria-label="Program">
      {lines.map((text, i) => {
        const n = i + 1;
        const isSelected = selected === n;
        const isHighlighted = highlight?.has(n);
        const content = (
          <>
            <span className="inline-block w-9 shrink-0 pr-3 text-right text-muted select-none">{n}</span>
            <span className="whitespace-pre">
              <Highlighted line={text} />
            </span>
          </>
        );
        const cls = `flex w-full text-left ${isSelected ? 'bg-accent/20 outline outline-2 -outline-offset-2 outline-accent' : isHighlighted ? 'bg-[var(--run-current)]' : ''}`;
        return (
          <li key={n}>
            {onSelectLine ? (
              <button type="button" onClick={() => onSelectLine(n)} className={`${cls} hover:bg-surface-2`} aria-pressed={isSelected} aria-label={`Line ${n}: ${text.trim()}`}>
                {content}
              </button>
            ) : (
              <div className={cls}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
