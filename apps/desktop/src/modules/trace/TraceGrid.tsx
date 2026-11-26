import type { CellStatus } from '@ss/trace-engine';

const STATUS_CLASS: Record<CellStatus, string> = {
  correct: 'bg-good/15 border-good',
  wrong: 'bg-bad/15 border-bad',
  missing: 'bg-bad/10 border-bad border-dashed',
  repeat: 'bg-surface-2',
  blank: '',
};

const STATUS_LABEL: Record<CellStatus, string> = {
  correct: 'correct',
  wrong: 'wrong',
  missing: 'a value is missing here',
  repeat: 'unchanged value, accepted',
  blank: '',
};

/** A trace table: column headings, then rows of cells that can be typed into or shown read-only. */
export function TraceGrid({
  columns,
  values,
  editable = () => false,
  onChange,
  statuses,
  onCellClick,
  caption,
}: {
  columns: readonly string[];
  values: readonly (readonly string[])[];
  editable?(row: number): boolean;
  onChange?(row: number, col: number, value: string): void;
  statuses?: readonly (readonly CellStatus[] | undefined)[];
  onCellClick?(row: number, col: number): void;
  caption?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="border-collapse font-code text-sm">
        {caption && <caption className="mb-1 text-left font-sans text-sm text-muted">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col" className="border border-line bg-surface-2 px-2 py-1 font-bold whitespace-nowrap">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {values.map((row, r) => (
            <tr key={r}>
              {columns.map((column, c) => {
                const status = statuses?.[r]?.[c] ?? 'blank';
                const cls = `border border-line ${STATUS_CLASS[status]}`;
                const value = row[c] ?? '';
                if (editable(r)) {
                  return (
                    <td key={c} className={`${cls} p-0`}>
                      <input
                        value={value}
                        onChange={(e) => onChange?.(r, c, e.target.value)}
                        aria-label={`${column}, row ${r + 1}${status !== 'blank' ? `: ${STATUS_LABEL[status]}` : ''}`}
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full min-w-20 bg-transparent px-2 py-1 font-code focus:bg-surface"
                      />
                    </td>
                  );
                }
                return (
                  <td
                    key={c}
                    className={`${cls} h-8 min-w-20 px-2 py-1 whitespace-nowrap ${onCellClick && value ? 'cursor-pointer hover:bg-accent/10' : ''}`}
                    onClick={value && onCellClick ? () => onCellClick(r, c) : undefined}
                    title={status !== 'blank' ? STATUS_LABEL[status] : undefined}
                  >
                    {value}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatusKey() {
  return (
    <p className="flex flex-wrap gap-3 text-xs text-muted">
      <span><span className="mr-1 inline-block h-3 w-3 border border-good bg-good/15 align-middle" />correct</span>
      <span><span className="mr-1 inline-block h-3 w-3 border border-bad bg-bad/15 align-middle" />wrong</span>
      <span><span className="mr-1 inline-block h-3 w-3 border border-dashed border-bad bg-bad/10 align-middle" />missing</span>
      <span><span className="mr-1 inline-block h-3 w-3 border border-line bg-surface-2 align-middle" />unchanged value, accepted</span>
    </p>
  );
}
